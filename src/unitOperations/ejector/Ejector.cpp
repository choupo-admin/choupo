/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

#include "Ejector.H"

#include "core/Advisory.H"
#include "core/Constants.H"
#include "core/PropertySourceLog.H"
#include "solver/NewtonRaphson.H"
#include "thermo/LiquidPropertyDoor.H"
#include "thermo/PricedDensity.H"
#include "thermo/PropertyDomainError.H"
#include "unitOperations/flash/SpecifiedFlash.H"
#include "unitOperations/flash/StreamEquilibrium.H"

#include <algorithm>
#include <cmath>
#include <functional>
#include <iomanip>
#include <iostream>
#include <map>
#include <memory>
#include <optional>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

using flashState::SpecPair;
using flashState::SpecifiedState;

//  ---- THE TOLERANCES THE UNIT DECLARES -------------------------------------
//  On a stream of one component the entropy of a state inside the saturation
//  dome is closed in one step, and the first such state of a process can keep
//  a residual of about 1.1e-9 J/(mol K), just above the state door's default
//  of 1e-9.  The unit declares 1e-8 there.  A mixture keeps the default, and
//  a state found from its enthalpy keeps the default 1e-6 J/mol everywhere.
constexpr scalar entropyTolerancePure = 1.0e-8;    // J/(mol K)
//  The diffuser's enthalpy balance (Eq. 5) is closed to this.
constexpr scalar diffuserTolerance    = 1.0e-6;    // J/mol
//  A vapour fraction this near 1 is a dry state, this near 0 a liquid one.
constexpr scalar phaseEdge            = 1.0e-9;

//  The vapour's density is the package's equation of state, not a liquid
//  property: its own words in the run's table of property sources.
const NamedSource vapourVolumeEquationOfState
    { "kernel.vapourVolume.equationOfState",
      "property kernel: the molar volume of the vapour in the nozzle, from the case's equation of state (not a liquid property)" };

//  One inlet, read as the stream it is.
struct Inlet
{
    std::string name;
    scalar  F = 0.0;      // kmol/s
    scalar  T = 0.0;      // K
    scalar  P = 0.0;      // Pa
    sVector z;            // mole fractions
    scalar  M = 0.0;      // kg/mol
    scalar  m = 0.0;      // kg/s
    scalar  H = 0.0;      // J/mol
    scalar  S = 0.0;      // J/(mol K)
    scalar  h = 0.0;      // J/kg
    scalar  s = 0.0;      // J/(kg K)
};

//  The smallest section of the nozzle, by one of the two models.
struct Throat
{
    scalar P       = 0.0;    // Pa
    scalar G       = 0.0;    // kg/(m2 s), the mass flux there
    scalar A       = 0.0;    // m2
    scalar d       = 0.0;    // m
    scalar liquid  = 0.0;    // mass fraction of liquid
    bool   choked  = false;  // the flux has its maximum before the exit
};

//  ---- THE STATES THE EQUATIONS ASK FOR -------------------------------------
//  Everything the unit reads from the property package, in one place and
//  under the unit's name, so a state that cannot be priced says which it was.
class States
{
public:
    States(const ThermoPackage& thermo, std::string who, std::string unit,
           int verbosity)
        : thermo_(thermo), who_(std::move(who)), unit_(std::move(unit)),
          verbosity_(verbosity >= 4 ? 3 : 0) {}

    //  kg/mol (the records carry kg/kmol).
    scalar molarMass(const sVector& z) const
    {
        scalar kgPerKmol = 0.0;
        for (std::size_t i = 0; i < z.size(); ++i)
            kgPerKmol += z[i] * thermo_.comp(i).MW();
        return kgPerKmol * 1.0e-3;
    }

    //  The equilibrium state that carries `target` at P: an entropy
    //  [J/(mol K)] with SpecPair::PS, an enthalpy [J/mol] with SpecPair::PH.
    SpecifiedState at(SpecPair pair, scalar P, scalar target, const sVector& z,
                      scalar seedT, const std::string& what) const
    {
        flashState::FlashSpecification spec;
        spec.pair   = pair;
        spec.P      = P;
        spec.target = target;
        spec.seed   = seedT;
        spec.controls = flashState::FlashSpecification::defaultControls(pair);
        if (pair == SpecPair::PS && onePureComponent(z))
        {
            spec.controls.tolerance = entropyTolerancePure;
            spec.controlsDeclared   = true;
        }
        try
        {
            const SpecifiedState st =
                flashState::specifiedFlash(thermo_, z, spec, verbosity_, true);
            if (st.phases.liquidLiquid || st.phases.threePhase)
                throw std::runtime_error("the state holds a second liquid,"
                    " which this unit does not price");
            return st;
        }
        catch (const std::exception& e)
        {
            rethrowHardRefusal();
            std::ostringstream m;
            m << who_ << ": the property package cannot price " << what
              << " (P = " << P << " Pa): " << e.what();
            throw std::runtime_error(m.str());
        }
    }

    bool onePureComponent(const sVector& z) const
    {
        for (std::size_t i = 0; i < z.size(); ++i)
            if (ThermoPackage::isEffectivelyPure(z, i)) return true;
        return false;
    }

    //  Mass fraction of liquid in an equilibrium state.
    scalar liquidMassFraction(const SpecifiedState& st, const sVector& z) const
    {
        if (st.vaporFraction >= 1.0 - phaseEdge) return 0.0;
        return (1.0 - st.vaporFraction) * molarMass(st.phases.x) / molarMass(z);
    }

    //  Homogeneous density, both phases at one velocity:
    //      1/rho = [ beta M_y / rho_V + (1 - beta) M_x / rho_L ] / M
    //  `record`: the state is a published one, so the sources of its two
    //  densities enter the run's table (a search's trial states do not).
    scalar homogeneousDensity(const SpecifiedState& st, const sVector& z, bool record) const
    {
        const scalar beta = st.vaporFraction;
        const bool   dry  = beta >= 1.0 - phaseEdge;
        const sVector& y  = dry ? z : st.phases.y;
        scalar volume = 0.0;                                  // m3/mol
        volume += (dry ? 1.0 : beta) * molarMass(y)
                / vapourDensity(st.T, st.P, y, record);
        if (!dry)
            volume += (1.0 - beta) * molarMass(st.phases.x)
                    / liquidDensity(st.T, st.P, st.phases.x, record);
        const scalar rho = molarMass(z) / volume;
        if (!(rho > 0.0) || !std::isfinite(rho))
            throw std::runtime_error("the density is not a positive number");
        return rho;
    }

    scalar vapourDensity(scalar T, scalar P, const sVector& y, bool record) const
    {
        const scalar rho = thermo_.density(T, P, y, DensityPhase::Vapour);
        if (record)
            PropertySourceLog::instance().useHere("vapourVolume",
                vapourVolumeEquationOfState, "kernel",
                took(molarMass(y) / rho, T, P, compositionKey(y)), "applied");
        return rho;
    }

    //  The one door for a liquid density, over the components that have one
    //  (a gas dissolved above its critical temperature has none).
    scalar liquidDensity(scalar T, scalar P, const sVector& x, bool record) const
    {
        const auto sel = pricedDensity::select(thermo_, T, P, x,
                                               DensityPhase::Liquid);
        if (!(sel.keptFraction > 0.0))
            throw std::runtime_error("no component of the liquid has a liquid"
                                     " density");
        const liquidProperty::Consumer consumer{ "ejector", unit_ };
        return liquidProperty::evaluate(thermo_,
            liquidProperty::Property::density, T, P, sel.zPriced,
            record ? &consumer : nullptr, sel.dropped).value;
    }

    //  The temperature at which the package's VAPOUR branch carries `target`
    //  at P, no flash: the vapour a nozzle holds before it condenses.
    //  Entropy with SpecPair::PS, enthalpy with SpecPair::PH; both rise with T.
    scalar dryTemperature(SpecPair pair, scalar P, scalar target,
                          const sVector& z, scalar seedT, scalar upperT) const
    {
        const auto property = [&](scalar T)
        {
            return pair == SpecPair::PS
                ? thermo_.S_real(T, P, z, DensityPhase::Vapour)
                : thermo_.H_real(T, P, z, DensityPhase::Vapour);
        };
        const scalar step = 1.0e-2;                                      // K
        solver::NROptions o;
        o.tolerance = pair == SpecPair::PS ? 1.0e-9 : 1.0e-6;
        o.lower     = flashState::FlashSpecification().Tmin;
        o.upper     = upperT;
        o.monotoneIncreasing = true;
        const auto r = solver::newton1D(
            [&](scalar T) { return property(T) - target; },
            [&](scalar T)
            { return (property(T + step) - property(T - step)) / (2.0 * step); },
            seedT, o);
        if (!r.converged || !std::isfinite(r.x))
            throw std::runtime_error("the dry vapour's temperature was not"
                                     " found");
        return r.x;
    }

    scalar dryEnthalpy(scalar T, scalar P, const sVector& z) const
    { return thermo_.H_real(T, P, z, DensityPhase::Vapour); }

    //  LIQUID WATER BELOW 273.16 K IS NOT THE EQUILIBRIUM PHASE, and the
    //  package would go on pricing it (R6).  Every component the liquid holds
    //  is judged by its own record; one without a triple point is not judged,
    //  and its name is returned so that the run can say so.
    std::string refuseLiquidBelowTriplePoint(const SpecifiedState& st,
                                             const std::string& what) const
    {
        if (st.vaporFraction >= 1.0 - phaseEdge) return {};
        std::string unjudged;
        for (std::size_t i = 0; i < st.phases.x.size(); ++i)
        {
            if (!(st.phases.x[i] > 0.0)) continue;
            const auto& c = thermo_.comp(i);
            if (!(c.subTripleT() > 0.0))
            {
                unjudged += (unjudged.empty() ? "" : ", ") + c.name();
                continue;
            }
            if (st.T < c.subTripleT())
            {
                std::ostringstream m;
                m << who_ << ": liquid below the triple point of " << c.name()
                  << "\n  " << what << " is at " << std::fixed
                  << std::setprecision(2) << st.T << " K and "
                  << std::setprecision(1) << st.P << " Pa with "
                  << 100.0 * (1.0 - st.vaporFraction)
                  << " mol % liquid; the triple point of " << c.name()
                  << " is " << std::setprecision(2) << c.subTripleT()
                  << " K.  The equilibrium phase there is ice (the solid),"
                     " which this unit does not model.\n  REMEDY: raise the"
                     " suction pressure (" << c.name() << ": above "
                  << std::setprecision(3) << c.subTripleP() << " Pa).";
                throw std::runtime_error(m.str());
            }
        }
        return unjudged;
    }

    //  A liquid jet, or a condensed discharge, is another machine (R8).
    void refuseCondensed(const SpecifiedState& st, const std::string& what) const
    {
        if (st.vaporFraction > phaseEdge) return;
        std::ostringstream m;
        m << who_ << ": " << what << " is fully condensed (" << st.T << " K, "
          << st.P << " Pa).  An ejector of this type moves a vapour; a liquid"
             " jet is another machine.  REMEDY: superheat the motive stream,"
             " or take less of the pressure drop in this stage.";
        throw std::runtime_error(m.str());
    }

private:
    const ThermoPackage& thermo_;
    std::string          who_;       // "ejector 'stage1'"
    std::string          unit_;      // "stage1"
    int                  verbosity_;
};

//  ---- (Eq. 5): THE PRESSURE THE DIFFUSER REACHES ----------------------------
//  h(P_d, s_x) = h_x + eta_d V_x^2/2, one unknown, the left side rising with
//  P_d.  Solved in u = ln(P_d / P_s) by a bracketed Newton whose slope is
//  thermodynamics, not a difference of two states: at constant entropy
//  dh = v dP, so dh/du = P v.  The liquid's own volume is left out of v; that
//  touches the slope, never the root.
struct Diffused
{
    SpecifiedState isentrope;      // the state (P_d, s_x)
    int            iterations = 0;
    scalar         residual   = 0.0;    // J/mol
};

Diffused diffuserPressure(const States& states, const ThermoPackage& thermo,
                          const std::string& who, const std::string& what,
                          const SpecifiedState& x, const sVector& z_x,
                          scalar h_stop, scalar P_s, scalar P_m)
{
    AdvisoryFrame walk("the search for the diffuser's pressure (Eq. 5) of "
                       + who, /*trial=*/true);
    Diffused       d;
    SpecifiedState st;
    scalar         seedT = x.T;
    const auto residual = [&](scalar u)
    {
        st = states.at(SpecPair::PS, P_s * std::exp(u), x.S, z_x, seedT,
                       "the diffuser's isentrope" + what);
        seedT = st.T;
        return st.H - h_stop;     // the search is in P; each state comes from specifiedFlash
    };

    //  The interval's upper end is the motive pressure itself, and it can be
    //  the answer: three efficiencies of 1 and no load.
    //  At a small motive flow the mixture compressed that far can be hotter
    //  than the package allows, while the answer lies well inside: the end is
    //  then walked down, by halves, to a pressure the package prices where
    //  the balance is already past zero.
    scalar      u_max = std::log(P_m / P_s);
    std::string refusal;
    const auto  priced = [&](scalar u, scalar& balance)
    {
        try { balance = residual(u); return true; }
        catch (const std::runtime_error& e)
        {
            if (refusal.empty()) refusal = e.what();
            return false;
        }
    };
    scalar at_max = 0.0;
    if (!priced(u_max, at_max))
    {
        scalar low = 0.0, high = u_max;
        bool   found = false;
        while (!found && high - low > 1.0e-6)
        {
            u_max = 0.5 * (low + high);
            seedT = x.T;
            if (!priced(u_max, at_max)) high = u_max;
            else if (at_max < 0.0)      low  = u_max;
            else                        found = true;
        }
        if (!found)
            throw std::runtime_error(who + ": the discharge pressure" + what
                + " was not found: the package refuses the diffuser's isentrope"
                  " before its enthalpy balance closes.  The refusal at the"
                  " motive pressure: " + refusal);
    }
    d.isentrope = st;
    d.residual  = std::abs(at_max);
    if (d.residual <= diffuserTolerance) return d;
    if (at_max < 0.0)
    {
        std::ostringstream m;
        m << who << ": the discharge pressure" << what << " is not between the"
             " suction pressure (" << P_s << " Pa) and the motive pressure ("
          << P_m << " Pa): at the motive pressure the diffuser's enthalpy"
             " balance still lacks " << -at_max << " J/mol.  Check the two"
             " inlet states.";
        throw std::runtime_error(m.str());
    }

    solver::NROptions o;
    o.tolerance = diffuserTolerance;
    o.maxIter   = 60;
    o.lower     = 0.0;
    o.upper     = u_max;
    o.monotoneIncreasing = true;
    seedT = x.T;
    const auto r = solver::newton1D(residual,
        [&](scalar)                      // called right after residual(u)
        {
            const bool     dry = st.vaporFraction >= 1.0 - phaseEdge;
            const sVector& y   = dry ? z_x : st.phases.y;
            return st.P * st.vaporFraction * states.molarMass(y)
                 / thermo.density(st.T, st.P, y, DensityPhase::Vapour);
        },
        0.0, o);
    if (!r.converged)
    {
        std::ostringstream m;
        m << who << ": the discharge pressure" << what << " was not found: the"
             " diffuser's enthalpy balance is still " << r.residual
          << " J/mol after " << r.iterations << " iterations (tolerance "
          << diffuserTolerance << " J/mol).";
        throw std::runtime_error(m.str());
    }
    d.isentrope  = st;             // the state at the converged pressure
    d.iterations = r.iterations;
    d.residual   = r.residual;
    return d;
}

//  ---- WHERE THE MASS FLUX IS LARGEST ----------------------------------------
//  Golden section on ln P in [P_low, P_high).  Not a Newton on the slope: the
//  maximum can sit at the corner where the isentrope meets the dew line.
//  When the flux at P_low is the largest of all, the exit itself is the
//  smallest section and the nozzle is not choked.
struct FluxMaximum { scalar P = 0.0; bool atExit = false; };

FluxMaximum largestFlux(const std::function<scalar(scalar)>& flux,
                        scalar P_low, scalar P_high, bool lowIsExit)
{
    const scalar golden = 0.5 * (std::sqrt(5.0) - 1.0);
    scalar a = std::log(P_low), b = std::log(P_high);
    scalar u1 = b - golden * (b - a), u2 = a + golden * (b - a);
    scalar G1 = flux(std::exp(u1)),   G2 = flux(std::exp(u2));
    while (b - a > 1.0e-5)
    {
        if (G1 > G2)
        {
            b = u2;  u2 = u1;  G2 = G1;
            u1 = b - golden * (b - a);  G1 = flux(std::exp(u1));
        }
        else
        {
            a = u1;  u1 = u2;  G1 = G2;
            u2 = a + golden * (b - a);  G2 = flux(std::exp(u2));
        }
    }
    FluxMaximum best;
    best.P = std::exp(G1 > G2 ? u1 : u2);
    if (lowIsExit && flux(P_low) >= std::max(G1, G2))
    {
        best.P      = P_low;
        best.atExit = true;
    }
    return best;
}

void finishThroat(Throat& t, scalar m_m)
{
    t.A = m_m / t.G;
    t.d = std::sqrt(4.0 * t.A / constant::pi);
}

//  A declared efficiency, or a refusal by name (R2).  No default exists.
scalar declaredEfficiency(const DictPtr& oper, const std::string& key,
                          const std::string& meaning, const std::string& who)
{
    if (!oper->found(key))
        throw std::runtime_error(who + ": `operation { " + key + " ...; }` is"
            " REQUIRED and absent.  It is " + meaning + ", a number in (0, 1]."
            "  No default is applied: declare it, and say where it comes"
            " from.");
    const scalar eta = oper->lookupScalar(key);
    if (!(eta > 0.0 && eta <= 1.0))
        throw std::runtime_error(who + ": `" + key + "` must satisfy 0 < "
            + key + " <= 1; got " + std::to_string(eta) + ".  It is " + meaning
            + ".");
    return eta;
}

std::string percent(scalar fraction, int digits)
{
    std::ostringstream os;
    os << std::fixed << std::setprecision(digits) << 100.0 * fraction;
    return os.str();
}

} // namespace

int Ejector::solve(const DictPtr& dict,
                   const ThermoPackage& thermo,
                   int verbosity)
{
    const std::string unit = dict->name().empty() ? type() : dict->name();
    const std::string who  = type() + " '" + unit + "'";
    const States      states(thermo, who, unit, verbosity);

    // ---- What the case declares ------------------------------------------
    const std::vector<DictPtr> ins = dict->found("inputStreams")
        ? dict->lookupDictList("inputStreams") : std::vector<DictPtr>();
    if (ins.size() != 2)                                               // R1
        throw std::runtime_error(who + ": needs exactly two inlets, inputs"
            " ( <motive> <suction> ), in that order (got "
            + std::to_string(ins.empty() ? 1 : ins.size()) + ").");

    const DictPtr oper = dict->found("operation")
        ? dict->subDict("operation") : std::make_shared<Dictionary>("operation");
    if (oper->found("P_out"))                                          // R10
        throw std::runtime_error(who + ": `P_out` inside operation {}: the"
            " discharge pressure is a result; to ask for one, manipulate the"
            " motive flow with a designSpec (system/outerDict).");
    const scalar eta_n = declaredEfficiency(oper, "eta_nozzle",
        "the kinetic energy of the jet over the isentropic enthalpy drop", who);
    const scalar eta_x = declaredEfficiency(oper, "eta_mixing",
        "the kinetic energy kept by the mixing over that of"
        " momentum-conserving mixing", who);
    const scalar eta_d = declaredEfficiency(oper, "eta_diffuser",
        "the isentropic enthalpy rise over the kinetic energy entering the"
        " diffuser", who);

    // ---- The two inlets ---------------------------------------------------
    const std::size_t n = thermo.n();
    const auto readInlet = [&](const DictPtr& sd)
    {
        Inlet in;
        in.name = sd->lookupWordOrDefault("streamName", sd->name());
        in.F = sd->lookupScalar("F", Dims::molarFlow);
        in.T = sd->lookupScalar("T", Dims::temperature);
        in.P = sd->lookupScalar("P", Dims::pressure);
        in.z.assign(n, 0.0);
        scalar sum = 0.0;
        const auto comp = sd->subDict("composition");
        for (const auto& key : comp->keys())
            in.z[thermo.indexOf(key)] = comp->lookupScalar(key);
        for (const scalar v : in.z) sum += v;
        if (sum > 0.0) for (auto& v : in.z) v /= sum;
        return in;
    };
    Inlet motive = readInlet(ins[0]);
    Inlet load   = readInlet(ins[1]);

    if (!(motive.F > 0.0))                                             // R5
        throw std::runtime_error(who + ": no motive steam: the stream '"
            + motive.name + "' carries no flow, and nothing entrains the"
            " load.");
    if (!(load.F > 0.0))
        throw std::runtime_error(who + ": no load: the stream '" + load.name
            + "' carries no flow; read P_out_zeroLoad of a run with a load.");
    if (!(motive.P > load.P))                                          // R3
    {
        std::ostringstream m;
        m << who << ": the motive stream must arrive at the higher pressure:"
             " '" << motive.name << "' (first in inputs) is at " << motive.P
          << " Pa and '" << load.name << "' (second) at " << load.P
          << " Pa.  The order is inputs ( <motive> <suction> ).";
        throw std::runtime_error(m.str());
    }
    //  R4: each port accepts a vapour only (`acceptance()` below).
    const UnitAcceptance accepts = acceptance();
    for (int port = 0; port < 2; ++port)
        checkAcceptance(*this, acceptanceInletOf(ins[port],
            port == 0 ? motive.z : load.z, thermo, who, accepts, port),
            thermo, who);

    //  (Eq. 1)  The inlets, on the surfaces the energy report and the
    //  second-law ledger price the same two streams on.  Both are all vapour.
    const auto priceInlet = [&](Inlet& in, const DictPtr& sd)
    {
        const bool pinned =
            sd->lookupScalarOrDefault("phasePinned", 0.0) > 0.5;
        in.M = states.molarMass(in.z);
        in.m = in.F * 1.0e3 * in.M;
        in.H = flashState::priceState(in.T, in.P, in.z, 1.0, pinned, 1.0,
                                      thermo, who + " inlet '" + in.name + "'",
                                      nullptr);
        in.S = thermo.S_stream_formation(in.T, in.P, 1.0, in.z);
        in.h = in.H / in.M;
        in.s = in.S / in.M;
    };
    priceInlet(motive, ins[0]);
    priceInlet(load,   ins[1]);

    const scalar P_m = motive.P, P_s = load.P;
    const scalar h_m = motive.h, s_m = motive.s;
    const scalar h_s = load.h,   s_s = load.s;
    const scalar m_m = motive.m, m_s = load.m;
    const scalar omega = m_s / m_m;             // on MASS, never on moles

    //  (Eq. 2)  The nozzle.
    const SpecifiedState ns = states.at(SpecPair::PS, P_s, motive.S, motive.z,
        motive.T, "the isentropic end of the motive's expansion");
    const scalar h_ns      = ns.H / motive.M;
    const scalar drop      = h_m - h_ns;
    const scalar ke_jet    = eta_n * drop;              // V_j^2 / 2
    const scalar V_j       = std::sqrt(2.0 * ke_jet);
    const scalar h_n       = h_m - ke_jet;
    const SpecifiedState nozzle = states.at(SpecPair::PH, P_s,
        h_n * motive.M, motive.z, ns.T, "the nozzle's exit");
    std::string unjudged =
        states.refuseLiquidBelowTriplePoint(nozzle, "the nozzle's exit");
    states.refuseCondensed(nozzle, "the nozzle's exit");
    const scalar s_n = nozzle.S / motive.M;

    //  (Eq. 3)  Mixing at P_s, the load at rest: the efficiency multiplies the
    //  kinetic energy that mixing would keep if momentum were conserved.
    const scalar V_x  = std::sqrt(eta_x) * V_j / (1.0 + omega);
    const scalar ke_x = 0.5 * V_x * V_x;

    //  (Eq. 4)  Energy, adiabatic, no work.  The composition is the
    //  MOLE-weighted one, and its own molar mass converts V_x^2/2.
    const scalar F_x = motive.F + load.F;
    sVector z_x(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
        z_x[i] = (motive.F * motive.z[i] + load.F * load.z[i]) / F_x;
    const scalar M_x = states.molarMass(z_x);
    const scalar H_0 = (motive.F * motive.H + load.F * load.H) / F_x;   // J/mol
    const scalar h_0 = H_0 / M_x;          // = (h_m + omega h_s)/(1 + omega)
    const scalar h_x = h_0 - ke_x;
    const SpecifiedState mixed = states.at(SpecPair::PH, P_s, h_x * M_x, z_x,
        nozzle.T, "the mixed stream before the diffuser");
    {
        const std::string more = states.refuseLiquidBelowTriplePoint(mixed,
            "the mixed stream");
        if (unjudged.size() < more.size()) unjudged = more;
    }
    states.refuseCondensed(mixed, "the mixed stream");
    const scalar s_x = mixed.S / M_x;

    //  (Eq. 5)  The diffuser.
    const Diffused diffuser = diffuserPressure(states, thermo, who, "", mixed,
        z_x, (h_x + eta_d * ke_x) * M_x, P_s, P_m);
    const scalar P_d  = diffuser.isentrope.P;
    const scalar h_ds = diffuser.isentrope.H / M_x;
    recordResidual(diffuser.residual);

    //  (Eq. 6)  The discharge, its velocity neglected.
    const SpecifiedState discharge = states.at(SpecPair::PH, P_d, H_0, z_x,
        diffuser.isentrope.T, "the discharge");
    states.refuseCondensed(discharge, "the discharge");
    const scalar s_d = discharge.S / M_x;
    const scalar energyIn  = motive.F * 1.0e3 * motive.H
                           + load.F   * 1.0e3 * load.H;             // W
    const scalar energyOut = F_x * 1.0e3 * discharge.H;             // W
    const scalar energyIdentity = energyOut - energyIn;             // W

    //  (Eq. 7)  Kinetic energy of the jet that the mixing keeps.
    const scalar kineticKept = eta_x / (1.0 + omega);

    //  (Eq. 8)  Zero load, on the motive's own composition.
    const SpecifiedState mixedZero = states.at(SpecPair::PH, P_s,
        (h_m - eta_x * ke_jet) * motive.M, motive.z, nozzle.T,
        "the jet before the diffuser at zero load");
    const Diffused diffuserZero = diffuserPressure(states, thermo, who,
        " at zero load", mixedZero, motive.z,
        (h_m - eta_x * ke_jet + eta_d * eta_x * ke_jet) * motive.M, P_s, P_m);
    const scalar P_zero = diffuserZero.isentrope.P;

    //  ---- THE THROAT, TWICE -------------------------------------------------
    //  G(P) = rho(P) sqrt(2 [h_m - h(P)]) along the isentrope s = s_m; the
    //  throat is where G is largest.  Two models of the same steam.
    const auto speed = [&](scalar h) { return std::sqrt(2.0 * std::max<scalar>(h_m - h, 0.0)); };
    const scalar P_low     = std::max(P_s, 0.3 * P_m);
    const bool   lowIsExit = P_s >= 0.3 * P_m;

    //  `_dryVapour`: the package's vapour alone, no flash.  A pure-fluid
    //  method holds no vapour beyond its saturation line, so the row is absent.
    std::optional<Throat> dry;
    std::string           dryAbsent;
    for (std::size_t i = 0; i < n; ++i)
        if (motive.z[i] > 0.0 && thermo.hasPureFluid(i))
            dryAbsent = "the pure-fluid method of " + thermo.comp(i).name()
                      + " has no vapour beyond the saturation line";
    try
    {
        if (!dryAbsent.empty()) throw std::runtime_error(dryAbsent);
        AdvisoryFrame walk("the search for the nozzle's throat (dry vapour) of "
                           + who, /*trial=*/true);
        scalar     T    = motive.T;
        const scalar T_top = motive.T + 1.0;
        const auto flux = [&](scalar P)
        {
            T = states.dryTemperature(SpecPair::PS, P, motive.S, motive.z, T, T_top);
            return states.vapourDensity(T, P, motive.z, false)
                 * speed(states.dryEnthalpy(T, P, motive.z) / motive.M);
        };
        const FluxMaximum best = largestFlux(flux, P_low, P_m, lowIsExit);
        Throat t;
        t.P = best.P;  t.choked = !best.atExit;
        t.G = flux(t.P);
        if (!t.choked)
        {
            //  The exit is the smallest section, and it carries the nozzle's
            //  whole loss: its state is the real one, not the isentropic one.
            const scalar h_e = h_m - eta_n
                * (h_m - states.dryEnthalpy(T, P_s, motive.z) / motive.M);
            const scalar T_e = states.dryTemperature(SpecPair::PH, P_s,
                h_e * motive.M, motive.z, T, T_top);
            t.G = states.vapourDensity(T_e, P_s, motive.z, false) * speed(h_e);
        }
        finishThroat(t, m_m);
        dry = t;
    }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();
        dryAbsent = e.what();
    }

    //  `_equilibrium`: the states of the door, homogeneous density.
    std::optional<Throat> equilibrium;
    std::string           equilibriumAbsent;
    scalar                areaRatio = 0.0;
    try
    {
        AdvisoryFrame walk("the search for the nozzle's throat (equilibrium) of "
                           + who, /*trial=*/true);
        SpecifiedState st;
        scalar         T = motive.T;
        const auto flux = [&](scalar P)
        {
            st = states.at(SpecPair::PS, P, motive.S, motive.z, T,
                           "a state of the nozzle's isentrope");
            T = st.T;
            return states.homogeneousDensity(st, motive.z, false) * speed(st.H / motive.M);
        };
        const FluxMaximum best = largestFlux(flux, P_low, P_m, lowIsExit);
        walk.close();
        Throat t;
        t.P = best.P;  t.choked = !best.atExit;
        const scalar rho_n = states.homogeneousDensity(nozzle, motive.z, true);
        const scalar A_e   = m_m / (rho_n * V_j);
        //  One decision for both rows: the dry one's, where there is one.
        if (dry) t.choked = dry->choked;
        if (t.choked)
        {
            t.G      = flux(t.P);
            t.liquid = states.liquidMassFraction(st, motive.z);
            states.homogeneousDensity(st, motive.z, true);
        }
        else
        {
            t.P      = P_s;
            t.G      = rho_n * V_j;
            t.liquid = states.liquidMassFraction(nozzle, motive.z);
        }
        finishThroat(t, m_m);
        areaRatio   = A_e / t.A;
        equilibrium = t;
    }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();
        equilibriumAbsent = e.what();
    }

    //  ---- TWO FIGURES OF MERIT ----------------------------------------------
    //  Mach number of the mixed stream: c^2 = dP/drho at constant entropy,
    //  from the door's own density one per cent on each side of P_s.
    std::optional<scalar> mach;
    std::string           machAbsent;
    try
    {
        const scalar P_a = 0.99 * P_s, P_b = 1.01 * P_s;
        const SpecifiedState a = states.at(SpecPair::PS, P_a, mixed.S, z_x,
            mixed.T, "the mixed stream 1 % below the suction pressure");
        const SpecifiedState b = states.at(SpecPair::PS, P_b, mixed.S, z_x,
            mixed.T, "the mixed stream 1 % above the suction pressure");
        const scalar c2 = (P_b - P_a) / (states.homogeneousDensity(b, z_x, false)
                                       - states.homogeneousDensity(a, z_x, false));
        mach = V_x / std::sqrt(c2);
    }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();
        machAbsent = e.what();
    }

    //  omega over that of a reversible turbine driving a reversible compressor
    //  between the same states.
    const scalar turbineWork = h_m - states.at(SpecPair::PS, P_d, motive.S,
        motive.z, motive.T, "the reversible turbine's exhaust").H / motive.M;
    const scalar compressorWork = states.at(SpecPair::PS, P_d, load.S,
        load.z, load.T, "the reversible compressor's discharge").H / load.M - h_s;
    const scalar omegaOverReversible = omega * compressorWork / turbineWork;

    //  ---- THE SECOND LAW, PART BY PART [W/K] --------------------------------
    const scalar Sgen_nozzle   = m_m * (s_n - s_m);
    const scalar Sgen_mixing   = (m_m + m_s) * s_x - m_m * s_n - m_s * s_s;
    const scalar Sgen_diffuser = (m_m + m_s) * (s_d - s_x);
    const scalar Sgen_total    = (m_m + m_s) * s_d - m_m * s_m - m_s * s_s;

    const scalar CR       = P_d / P_s;
    const scalar ofZero   = P_d / P_zero;
    const scalar wetExit  = states.liquidMassFraction(nozzle, motive.z);
    const scalar wetThroat = equilibrium ? equilibrium->liquid : 0.0;
    const bool   chokedKnown = dry || equilibrium;
    const bool   choked   = dry ? dry->choked
                                : (equilibrium && equilibrium->choked);

    // ---- What the run says ------------------------------------------------
    //  A sentence without a number of this pass is printed once per run; one
    //  that carries numbers is printed by the report below, at every pass, and
    //  recorded with the numbers of the pass.
    auto& log = AdvisoryLog::instance();
    const auto sayOnce = [&](const std::string& key, const std::string& severity,
                             const std::string& text)
    {
        if (log.addAnnouncedOnce("ejector." + key + ":" + unit, "model",
                                 severity, who, text))
            std::cout << "[ejector] '" << unit << "': " << text << "\n";
    };
    const auto record = [&](const std::string& text)
    { log.add("model", "info", who, text); };

    sayOnce("hypothesis", "info",                                      // M1
        "a balance with three DECLARED efficiencies (nozzle, mixing,"
        " diffuser); the load is taken at rest and mixes at the suction"
        " pressure; every state at homogeneous phase equilibrium; no geometry."
        "  P_out is what these efficiencies imply, not the performance of a"
        " built ejector.  Held to no measured ejector.");
    {
        std::size_t main = 0;
        for (std::size_t i = 1; i < n; ++i)
            if (motive.z[i] > motive.z[main]) main = i;
        if (!thermo.hasPureFluid(main))                                // M2
            sayOnce("generic", "info", "motive '" + motive.name + "': "
                + thermo.comp(main).name() + " priced as the package's vapour"
                " with equilibrium condensation, not by a pure-fluid method"
                " (for steam: not a steam table).");
    }
    {
        std::ostringstream m;                                          // M5
        m << "declared tolerances: a state found from its entropy, "
          << entropyTolerancePure << " J/(mol K) on a stream of one component"
             " (a mixture keeps the state door's "
          << flashState::FlashSpecification::defaultControls(SpecPair::PS).tolerance
          << "); the diffuser's balance (Eq. 5), " << diffuserTolerance
          << " J/mol.";
        sayOnce("tolerances", "info", m.str());
    }
    if (!unjudged.empty())
        sayOnce("triplePoint", "info", "the liquid in the nozzle or in the"
            " mixed stream also holds " + unjudged + ", without a triple point"
            " in the record: not judged for freezing.");

    std::string wetText;                                               // M3
    if (wetThroat > 0.0 || wetExit > 0.0)
    {
        wetText = "at equilibrium the steam is "
            + (equilibrium ? percent(wetThroat, 1) : std::string("(unknown)"))
            + " % liquid at the throat and " + percent(wetExit, 1)
            + " % at the nozzle exit.  A real nozzle condenses late: at the"
              " throat it is nearer "
            + (dry ? "the _dryVapour row" : "dry vapour")
            + ", at the exit nearer equilibrium; the difference is inside"
              " eta_nozzle.";
        record(wetText);
    }
    std::string zeroText;                                              // M6
    {
        std::ostringstream m;
        m << "P_out is " << percent(ofZero, 1) << " % of this model's"
             " zero-load pressure (" << std::fixed << std::setprecision(0)
          << P_zero << " Pa).  The steam per kg of load rises steeply as this"
             " approaches 100 %; stages in series with a condenser between"
             " them are the usual answer.";
        zeroText = m.str();
        record(zeroText);
    }
    std::string convergingText;                                        // M7
    if (chokedKnown && !choked)
    {
        convergingText = "converging nozzle: the exit is the smallest section."
            "  The suction pressure is above the pressure of the largest flux,"
            " so the nozzle is not choked and the throat rows carry the values"
            " at the exit.";
        record(convergingText);
    }

    if (verbosity >= 2)
    {
        std::ostringstream os;
        const auto fix = [&](int digits) -> std::ostream&
        { return os << std::fixed << std::setprecision(digits); };
        const auto row = [&](const char* label, scalar P, scalar T, scalar vf,
                             scalar h, scalar s)
        {
            os << "    " << std::left << std::setw(27) << label << std::right;
            fix(1) << std::setw(11) << P;
            fix(3) << std::setw(10) << T;
            fix(5) << std::setw(9)  << vf;
            fix(3) << std::setw(13) << h * 1.0e-3;
            fix(5) << std::setw(10) << s * 1.0e-3 << "\n";
        };
        os << "\n=============================  Ejector Result  ======================\n"
           << "  Declared:  eta_nozzle = " << eta_n << ",  eta_mixing = " << eta_x
           << ",  eta_diffuser = " << eta_d << "\n";
        fix(4) << "  Motive '" << motive.name << "':  " << m_m * 3600.0
               << " kg/h      Load '" << load.name << "':  " << m_s * 3600.0
               << " kg/h\n";
        os << "  States                              P/Pa       T/K   vapour"
              "      h/kJ/kg  s/kJ/(kg K)\n";
        row("motive",                      P_m, motive.T, 1.0, h_m, s_m);
        row("nozzle, isentropic end",      P_s, ns.T, ns.vaporFraction, h_ns, s_m);
        row("nozzle exit",                 P_s, nozzle.T, nozzle.vaporFraction, h_n, s_n);
        row("load",                        P_s, load.T, 1.0, h_s, s_s);
        row("mixed, before the diffuser",  P_s, mixed.T, mixed.vaporFraction, h_x, s_x);
        row("diffuser, isentropic end",    P_d, diffuser.isentrope.T,
            diffuser.isentrope.vaporFraction, h_ds, s_x);
        row("discharge",                   P_d, discharge.T, discharge.vaporFraction, h_0, s_d);
        os << "  (Eq. 2) nozzle:    V_j^2/2 = eta_n (h_m - h_ns) = ";
        fix(4) << eta_n << " x ";
        fix(3) << drop * 1.0e-3 << " = " << ke_jet * 1.0e-3 << " kJ/kg,  V_j = "
               << V_j << " m/s\n";
        fix(5) << "  (Eq. 3) mixing:    omega = " << omega
               << " kg of load per kg of motive (" << 1.0 / omega
               << " kg of motive per kg of load)\n"
               << "                     V_x = sqrt(eta_x) V_j / (1 + omega) = ";
        fix(3) << V_x << " m/s\n"
               << "  (Eq. 4) energy:    h_x = h_0 - V_x^2/2 = " << h_0 * 1.0e-3
               << " - " << ke_x * 1.0e-3 << " = " << h_x * 1.0e-3 << " kJ/kg\n"
               << "  (Eq. 5) diffuser:  h(P_d, s_x) = h_x + eta_d V_x^2/2 = "
               << h_ds * 1.0e-3 << " kJ/kg  ->  P_out = ";
        fix(2) << P_d << " Pa,  compression ratio = ";
        fix(5) << CR << "  (" << diffuser.iterations << " iterations)\n"
               << "  (Eq. 6) identity:  discharge " << energyOut * 1.0e-3   // M4
               << " kW,  motive + load " << energyIn * 1.0e-3
               << " kW,  difference ";
        os << std::scientific << std::setprecision(1) << energyIdentity << " W\n";
        fix(4) << "  (Eq. 7) kinetic energy of the jet kept by the mixing: "
               << kineticKept << "\n";
        fix(2) << "  (Eq. 8) zero load: P_out_zeroLoad = " << P_zero
               << " Pa,  compression ratio " << P_zero / P_s << "\n";
        os << "  Throat                      P*/P_m   G/kg/(m2 s)   A/mm2     d/mm\n";
        const auto throatRow = [&](const char* label, const std::optional<Throat>& t,
                                   const std::string& absent)
        {
            os << "    " << std::left << std::setw(20) << label << std::right;
            if (!t) { os << "not published: " << absent << "\n"; return; }
            fix(4) << std::setw(10) << t->P / P_m;
            fix(2) << std::setw(13) << t->G;
            fix(4) << std::setw(10) << t->A * 1.0e6;
            fix(4) << std::setw(9)  << t->d * 1.0e3 << "\n";
        };
        throatRow("_equilibrium", equilibrium, equilibriumAbsent);
        throatRow("_dryVapour",   dry,         dryAbsent);
        if (equilibrium)
            fix(3) << "    exit area over throat area (equilibrium): "
                   << areaRatio << "\n";
        if (mach) fix(3) << "  Mach number of the mixed stream (equilibrium): "
                         << *mach << "\n";
        else      os << "  Mach number of the mixed stream not published: "
                     << machAbsent << "\n";
        fix(4) << "  omega over that of a reversible turbine and compressor: "
               << omegaOverReversible << "\n";
        //  A part that rounds to zero is printed without a sign.
        const auto shown = [](scalar v)
        { return std::abs(v) < 5.0e-5 ? 0.0 : v; };
        fix(4) << "  Entropy production: nozzle " << shown(Sgen_nozzle)
               << " + mixing " << shown(Sgen_mixing) << " + diffuser "
               << shown(Sgen_diffuser) << " = " << shown(Sgen_total)
               << " W/K\n";
        for (const std::string& text : { wetText, convergingText, zeroText })
            if (!text.empty()) os << "  [ejector] " << text << "\n";
        os << "=====================================================================\n\n";
        std::cout << os.str();
    }

    // ---- The one outlet ---------------------------------------------------
    produced_.clear();
    ProcessStream out;
    out.name = "discharge";
    out.F    = F_x;
    out.T    = discharge.T;
    out.P    = P_d;
    out.z    = z_x;
    out.vf   = discharge.vaporFraction;
    //  A pure fluid between its saturation lines: (T, P) do not fix the
    //  vapour fraction, so the stream declares it.
    out.phasePinned = discharge.onSaturationPlateau;
    produced_.push_back(out);

    // ---- KPIs (SI; units in kpiUnits()) ------------------------------------
    kpis_.clear();
    kpis_["omega"]                 = omega;
    kpis_["steamPerLoad"]          = 1.0 / omega;
    kpis_["m_motive"]              = m_m;
    kpis_["m_suction"]             = m_s;
    kpis_["P_motive"]              = P_m;
    kpis_["P_suction"]             = P_s;
    kpis_["P_out"]                 = P_d;
    kpis_["compressionRatio"]      = CR;
    kpis_["expansionRatio"]        = P_m / P_s;
    kpis_["dh_nozzle_isentropic"]  = drop;
    kpis_["V_jet"]                 = V_j;
    kpis_["V_mixed"]               = V_x;
    kpis_["T_nozzleExit"]          = nozzle.T;
    kpis_["vf_nozzleExit"]         = nozzle.vaporFraction;
    kpis_["T_mixed"]               = mixed.T;
    kpis_["vf_mixed"]              = mixed.vaporFraction;
    kpis_["T_out_isen"]            = diffuser.isentrope.T;
    kpis_["T_out"]                 = discharge.T;
    kpis_["vf_out"]                = discharge.vaporFraction;
    kpis_["eta_nozzle"]            = eta_n;
    kpis_["eta_mixing"]            = eta_x;
    kpis_["eta_diffuser"]          = eta_d;
    kpis_["kineticFractionKept"]   = kineticKept;
    const auto publishThroat = [&](const Throat& t, const std::string& model)
    {
        kpis_["P_throat_" + model]              = t.P;
        kpis_["criticalPressureRatio_" + model] = t.P / P_m;
        kpis_["G_throat_" + model]              = t.G;
        kpis_["A_throat_" + model]              = t.A;
        kpis_["d_throat_" + model]              = t.d;
    };
    if (equilibrium)
    {
        publishThroat(*equilibrium, "equilibrium");
        kpis_["areaRatio_nozzle_equilibrium"] = areaRatio;
    }
    if (dry) publishThroat(*dry, "dryVapour");
    if (chokedKnown) kpis_["nozzleChoked"] = choked ? 1.0 : 0.0;
    kpis_["P_out_zeroLoad"]            = P_zero;
    kpis_["compressionRatio_zeroLoad"] = P_zero / P_s;
    kpis_["P_out_over_zeroLoad"]       = ofZero;
    if (mach) kpis_["machEquilibrium_mixed"] = *mach;
    kpis_["omega_over_reversible"] = omegaOverReversible;
    kpis_["Sgen_nozzle"]           = Sgen_nozzle;
    kpis_["Sgen_mixing"]           = Sgen_mixing;
    kpis_["Sgen_diffuser"]         = Sgen_diffuser;
    kpis_["Sgen_total"]            = Sgen_total;
    kpis_["energyIdentity_W"]      = energyIdentity;
    //  The states, per kilogram of the stream each belongs to.
    kpis_["h_motive"]              = h_m;
    kpis_["h_nozzleIsentropic"]    = h_ns;
    kpis_["h_nozzleExit"]          = h_n;
    kpis_["h_suction"]             = h_s;
    kpis_["h_mixedStagnation"]     = h_0;
    kpis_["h_mixed"]               = h_x;
    kpis_["h_diffuserIsentropic"]  = h_ds;
    kpis_["s_motive"]              = s_m;
    kpis_["s_nozzleExit"]          = s_n;
    kpis_["s_suction"]             = s_s;
    kpis_["s_mixed"]               = s_x;
    kpis_["s_out"]                 = s_d;

    return 0;
}

std::map<std::string, std::string> Ejector::kpiUnits() const
{
    std::map<std::string, std::string> u{
        {"omega", "kg/kg"}, {"steamPerLoad", "kg/kg"},
        {"m_motive", "kg/s"}, {"m_suction", "kg/s"},
        {"P_motive", "Pa"}, {"P_suction", "Pa"}, {"P_out", "Pa"},
        {"compressionRatio", "-"}, {"expansionRatio", "-"},
        {"dh_nozzle_isentropic", "J/kg"}, {"V_jet", "m/s"}, {"V_mixed", "m/s"},
        {"T_nozzleExit", "K"}, {"vf_nozzleExit", "-"}, {"T_mixed", "K"},
        {"vf_mixed", "-"}, {"T_out_isen", "K"}, {"T_out", "K"}, {"vf_out", "-"},
        {"eta_nozzle", "-"}, {"eta_mixing", "-"}, {"eta_diffuser", "-"},
        {"kineticFractionKept", "-"}, {"areaRatio_nozzle_equilibrium", "-"},
        {"nozzleChoked", "-"}, {"P_out_zeroLoad", "Pa"},
        {"compressionRatio_zeroLoad", "-"}, {"P_out_over_zeroLoad", "-"},
        {"machEquilibrium_mixed", "-"}, {"omega_over_reversible", "-"},
        {"Sgen_nozzle", "W/K"}, {"Sgen_mixing", "W/K"},
        {"Sgen_diffuser", "W/K"}, {"Sgen_total", "W/K"},
        {"energyIdentity_W", "W"} };
    for (const char* model : { "equilibrium", "dryVapour" })
    {
        const std::string m(model);
        u["P_throat_" + m]              = "Pa";
        u["criticalPressureRatio_" + m] = "-";
        u["G_throat_" + m]              = "kg/(m2 s)";
        u["A_throat_" + m]              = "m2";
        u["d_throat_" + m]              = "m";
    }
    for (const char* h : { "h_motive", "h_nozzleIsentropic", "h_nozzleExit",
                           "h_suction", "h_mixedStagnation", "h_mixed",
                           "h_diffuserIsentropic" })
        u[h] = "J/kg";
    for (const char* s : { "s_motive", "s_nozzleExit", "s_suction", "s_mixed",
                           "s_out" })
        u[s] = "J/(kg K)";
    return u;
}

std::vector<UnitOperation::HeadlinePointer> Ejector::headline() const
{
    if (kpis_.empty()) return {};
    return { HeadlinePointer::ofKpi("omega", "Load per kg of motive"),
             HeadlinePointer::ofKpi("P_out", "Discharge pressure"),
             HeadlinePointer::ofKpi("compressionRatio", "Compression ratio"),
             HeadlinePointer::ofOutlet(0, "discharge", "T",
                                       "Discharge temperature") };
}

//  WHAT THE EJECTOR ACCEPTS: two vapours, the motive first.
UnitAcceptance Ejector::acceptance() const
{
    UnitAcceptance a;
    a.declared = true;
    UnitAcceptance::Phases vapourOnly;
    vapourOnly.liquid = false;
    vapourOnly.vapour = true;
    vapourOnly.why = "The motive's nozzle starts from a vapour.";
    vapourOnly.remedy = "superheat it, or take the liquid out in a flash"
        " first; a wet motive is outside this unit's scope.";
    a.ports.push_back({ "motive", vapourOnly });
    vapourOnly.why = "The load is entrained as a vapour.";
    vapourOnly.remedy = "superheat it, or take the liquid out in a flash"
        " first.";
    a.ports.push_back({ "suction", vapourOnly });
    vapourOnly.why = "Both inlets are entrained or expanded as a vapour.";
    a.phases = vapourOnly;
    a.models.sentence = "every component of the two inlets, mixed into one"
        " discharge and priced at phase equilibrium by the package";
    return a;
}

} // namespace Choupo
