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

#include "IsentropicCore.H"
#include "core/Constants.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "solver/NewtonRaphson.H"
#include "unitOperations/flash/StreamEquilibrium.H"
#include "unitOperations/flash/PureSaturationPlateau.H"
#include "unitOperations/flash/SpecifiedFlash.H"
#include "thermo/PureSaturation.H"

#include "core/Advisory.H"

#include <cmath>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace rotating {

namespace {

//  The equilibrium split of the discharge state, or nullopt when it is dry
//  (single phase) or the working fluid is a pure-fluid package.
std::optional<FlashSolution> outletEquilibrium(const ThermoPackage& thermo,
                                               scalar T, scalar P_Pa,
                                               const sVector& y)
{
    std::size_t dom = 0;
    for (std::size_t i = 1; i < y.size(); ++i) if (y[i] > y[dom]) dom = i;
    if (thermo.hasPureFluid(dom) && ThermoPackage::isEffectivelyPure(y, dom))
        return std::nullopt;
    //  A DRY DISCHARGE SKIPS THE FLASH (C493 cost).  The flash's own first
    //  question (`IsothermalFlash::solveCore`, the "incipient liquid" seed) is
    //  the dew sum  S = sum z_i / K_i  on the package's ideal K (Psat/P, or the
    //  Wilson estimate under phi-phi -- the very seeds that block builds).  A
    //  state far on the dry side of it, S < kDryDewSum, cannot be a split, so
    //  the flash is not run and the answer is the one it would have returned:
    //  single-phase vapour.  Anything the screen cannot price (a K that is not
    //  finite and positive, a refusal) falls through to the flash.
    {
        constexpr scalar kDryDewSum = 0.5;
        bool   priced = true;
        //  The screen prices K by Raoult (gamma = 1).  Under gamma-phi with a
        //  non-ideal activity model that K can be wrong by a factor gamma
        //  (NRTL tau = -3: gamma = 0.12, a true dew sum 2.8 against a screened
        //  0.3), so the screen is not applied: the flash is run.
        if (thermo.vleWorld() != "phiPhi" && thermo.hasActivity()
            && thermo.activity().modelName() != "ideal")
            priced = false;
        sVector K0(thermo.n(), 1.0);
        try
        {
            if (thermo.vleWorld() == "phiPhi")
            {
                for (std::size_t i = 0; i < thermo.n(); ++i)
                {
                    if (y[i] <= 0.0) continue;
                    const auto& c = thermo.comp(i);
                    if (!(c.Tc() > 0.0 && c.Pc() > 0.0)) { priced = false; break; }
                    K0[i] = (c.Pc() * 1.0e5 / P_Pa)
                          * std::exp(5.373 * (1.0 + c.omega())
                                     * (1.0 - c.Tc() / T));
                }
            }
            else
            {
                K0 = thermo.Kvec_Raoult(T, P_Pa, &y);
            }
        }
        catch (const std::exception&) { priced = false; }
        if (priced)
        {
            scalar S = 0.0;
            for (std::size_t i = 0; i < thermo.n(); ++i)
            {
                if (y[i] <= 0.0) continue;
                if (!(std::isfinite(K0[i]) && K0[i] > 0.0)) { priced = false; break; }
                S += y[i] / K0[i];
            }
            if (priced && S < kDryDewSum) return std::nullopt;
        }
    }
    std::string deferred;     // advisories belong to the converged state
    return flashState::equilibriumAt(T, P_Pa, y, /*pinned=*/false,
                                     /*vfCarried=*/1.0, thermo,
                                     "rotating outlet", "model", &deferred);
}

//  The two-phase split of the discharge (nullopt: dry, pure fluid, or all
//  liquid -- the last is refused at the converged state, see
//  `refuseFullyCondensed`).
std::optional<FlashSolution> outletSplit(const ThermoPackage& thermo,
                                         scalar T, scalar P_Pa,
                                         const sVector& y)
{
    auto fs = outletEquilibrium(thermo, T, P_Pa, y);
    if (fs && flashState::isSplit(*fs)) return fs;
    return std::nullopt;
}

//  Entirely liquid: V/F = 0, no vapour, not a two-liquid or three-phase split.
bool allLiquid(const FlashSolution& fs)
{
    return !flashState::isSplit(fs) && !fs.threePhase && !fs.liquidLiquid
        && fs.V_over_F <= 1.0e-9;
}

bool outletFullyLiquid(const ThermoPackage& thermo, scalar T, scalar P_Pa,
                       const sVector& y)
{
    auto fs = outletEquilibrium(thermo, T, P_Pa, y);
    return fs && allLiquid(*fs);
}

void refuseFullyCondensed(const char* machine, scalar T, scalar P_Pa,
                          const char* which)
{
    std::ostringstream m;
    m << "rotating: the " << which << " discharge would be fully condensed ("
      << "subcooled liquid at " << std::fixed << std::setprecision(2) << T
      << " K, " << std::setprecision(4) << (P_Pa / 1.0e5) << " bar): a "
      << machine << " prices a vapour or a vapour-liquid discharge and "
         "does not model a liquid outlet (it would be published as dry "
         "vapour at exit 0).  Declare a "
      << (std::string(machine) == "turbine"
              ? "smaller shaft work or a higher outlet pressure"
              : "smaller shaft work or a lower outlet pressure (a machine "
                "that moves liquid is a pump)");
    throw std::runtime_error(m.str());
}

OutletPhase phaseOf(const ThermoPackage& thermo, const FlashSolution& split)
{
    OutletPhase ph;
    ph.condenses = true;
    ph.vf = split.V_over_F;
    ph.x  = split.x;
    ph.y  = split.y;
    scalar mw = 0.0, sx = 0.0;
    for (std::size_t i = 0; i < split.x.size() && i < thermo.n(); ++i)
    {
        mw += split.x[i] * thermo.comp(i).MW();
        sx += split.x[i];
    }
    ph.condMW = sx > 0.0 ? mw / sx : 0.0;
    return ph;
}

//  THE STATE-INVERSION DOOR of both machines: the equilibrium state at P that
//  carries `target` (H for PH, S for PS).  `tight`: a mixture's isentropic
//  machine must close S_out = S_in to far below the report's digits (PH in
//  J/mol, PS in J/(mol K)).
flashState::SpecifiedState doorState(const ThermoPackage& thermo, const sVector& y,
                                     flashState::SpecPair pair, scalar P_Pa,
                                     scalar target, scalar seedT, bool tight)
{
    flashState::FlashSpecification spec;
    spec.pair   = pair;
    spec.P      = P_Pa;
    spec.target = target;
    spec.seed   = seedT;
    if (tight)
    {
        spec.controls = flashState::FlashSpecification::defaultControls(pair);
        spec.controls.tolerance = (pair == flashState::SpecPair::PH)
                                ? 1.0e-9 : 1.0e-10;
        spec.controls.maxIter   = 200;
        spec.controlsDeclared   = true;
    }
    return flashState::specifiedFlash(thermo, y, spec, 0, /*wantS=*/true);
}

//  ONE fluid whose target lies below its saturated vapour at P: the door's
//  state (see `isentropicEnd`).  Nothing when it is not that case.
std::optional<CompressionEnd> domeEnd(const ThermoPackage& thermo,
                                      flashState::SpecPair pair, scalar target,
                                      scalar P_Pa, const sVector& y, scalar T_guess)
{
    const auto sole = flashState::soleComponent(y);
    if (!sole || thermo.isHenrySolute(*sole) || thermo.isMixedHenrySolute(*sole)
        || thermo.comp(*sole).isNonvolatile())
        return std::nullopt;
    const auto Tsat = pureSaturationTemperature(thermo, *sole, P_Pa).value;
    if (!Tsat) return std::nullopt;            // at or above the critical pressure
    const bool PS = pair == flashState::SpecPair::PS;
    const auto legs = PS ? flashState::pureSaturationEntropyLegs(*Tsat, P_Pa, y, thermo)
                         : flashState::pureSaturationLegs(*Tsat, P_Pa, y, thermo);
    if (!(target < legs.hVapour)) return std::nullopt;

    const auto st = doorState(thermo, y, pair, P_Pa, target, T_guess, false);
    if (st.vaporFraction <= 1.0e-9)
        refuseFullyCondensed("compressor", st.T, P_Pa, PS ? "isentropic" : "real");
    CompressionEnd e;
    e.T = st.T;  e.H = st.H;  e.S = st.S;
    e.phase.vf        = st.vaporFraction;
    e.phase.condenses = st.vaporFraction < 1.0 - 1.0e-12;
    e.phase.condMW    = thermo.comp(*sole).MW();
    e.phase.x = e.phase.y = y;
    return e;
}

//  The end state of a compression: the (T, P) search while its answer is a dry
//  vapour, the door otherwise.  A mixture's search can pass its narrow dome and
//  stop on the vapour root of a point that is all liquid (isobutane + butane to
//  4 bar: 305.4 K, below the bubble point, called dry), or cycle on the kink at
//  the dew point; both are the door's.
CompressionEnd compressionEnd(const ThermoPackage& thermo, flashState::SpecPair pair,
                              scalar target, scalar P_Pa, const sVector& y,
                              scalar T_guess, scalar tol)
{
    if (auto e = domeEnd(thermo, pair, target, P_Pa, y, T_guess)) return *e;
    const bool PS   = pair == flashState::SpecPair::PS;
    const bool sole = flashState::soleComponent(y).has_value();
    CompressionEnd e;
    bool dry = false;
    try
    {
        e.T = PS ? solveT_for_S(thermo, target, P_Pa, y, T_guess, tol)
                 : solveT_for_H(thermo, target, P_Pa, y, T_guess);
        const auto fs = sole ? std::nullopt : outletEquilibrium(thermo, e.T, P_Pa, y);
        dry = !fs || !(flashState::isSplit(*fs) || allLiquid(*fs));
    }
    catch (const std::exception&) { if (sole) throw; }
    if (dry)
    {
        e.H = PS ? outletH(thermo, e.T, P_Pa, y) : target;
        e.S = PS ? target : outletS(thermo, e.T, P_Pa, y);
        e.phase.x = e.phase.y = y;
        return e;
    }
    const auto st = doorState(thermo, y, pair, P_Pa, target, T_guess, /*tight=*/true);
    if (st.vaporFraction <= 1.0e-9)
        refuseFullyCondensed("compressor", st.T, P_Pa, PS ? "isentropic" : "real");
    e.T = st.T;  e.H = st.H;  e.S = st.S;
    if (flashState::isSplit(st.phases)) e.phase = phaseOf(thermo, st.phases);
    else                                e.phase.x = e.phase.y = y;
    return e;
}

} // namespace

scalar outletH(const ThermoPackage& thermo, scalar T, scalar P_Pa,
               const sVector& y)
{
    if (auto sp = outletSplit(thermo, T, P_Pa, y))
        return flashState::hOfState(*sp, T, P_Pa, y, thermo);
    return thermo.H_real(T, P_Pa, y);
}

scalar outletS(const ThermoPackage& thermo, scalar T, scalar P_Pa,
               const sVector& y)
{
    if (auto sp = outletSplit(thermo, T, P_Pa, y))
        return flashState::sOfState(*sp, T, P_Pa, y, thermo);
    return thermo.S_real(T, P_Pa, y);
}

OutletPhase outletPhase(const ThermoPackage& thermo, scalar T, scalar P_Pa,
                        const sVector& y)
{
    if (auto sp = outletSplit(thermo, T, P_Pa, y)) return phaseOf(thermo, *sp);
    OutletPhase ph;
    ph.x = ph.y = y;
    return ph;
}

void announceCondensing(const std::string& machine, const std::string& unit,
                        scalar F_kmol_s, scalar T, scalar P_Pa,
                        const OutletPhase& ph)
{
    if (!ph.condenses) return;
    const scalar kg_s = F_kmol_s * (1.0 - ph.vf) * ph.condMW;
    std::ostringstream m;
    m << "the discharge CONDENSES at " << std::fixed << std::setprecision(2)
      << T << " K, " << std::setprecision(4) << (P_Pa / 1.0e5)
      << " bar: V/F = " << ph.vf << ", condensate " << std::scientific
      << std::setprecision(4) << kg_s << " kg/s (the values of the pass that"
         " first raised this; a recycle re-solves them and the stream table"
         " carries the converged state).  The outlet is priced on its"
         " equilibrium phases, the surface the energy report uses, and"
         " published as a two-phase stream (DEV.md 4c C493)";
    if (AdvisoryLog::instance().addAnnouncedOnce(
            "rotatingCondenses:" + machine + ":" + unit, "model", "info",
            machine + " '" + unit + "'", m.str()))
        std::cout << "  [" << machine << "] '" << unit << "': " << m.str()
                  << ".\n";
}

scalar solveT_for_S(const ThermoPackage& thermo, scalar s_target,
                    scalar P_Pa, const sVector& y, scalar T_guess,
                    scalar tol)
{
    auto f  = [&](scalar T) { return outletS(thermo, T, P_Pa, y) - s_target; };
    auto df = [&](scalar T) {
        const scalar dT = 0.5;
        return (f(T + dT) - f(T - dT)) / (2.0 * dT);
    };
    solver::NROptions o;
    o.tolerance          = tol;          // J/(mol*K)
    o.maxIter            = 50;
    o.lower              = 100.0;
    o.upper              = 2500.0;
    o.bracket            = true;
    o.monotoneIncreasing = true;
    o.maxStep            = 200.0;
    auto r = solver::newton1D(f, df, T_guess, o);
    if (!r.converged)
        throw std::runtime_error(
            "rotating: inner Newton on T(S) did not converge "
            "(discharge state outside the EoS comfort range --- check "
            "W_shaft / F / eta are physically reasonable)");
    return r.x;
}

scalar solveT_for_H(const ThermoPackage& thermo, scalar h_target,
                    scalar P_Pa, const sVector& y, scalar T_guess)
{
    auto f  = [&](scalar T) { return outletH(thermo, T, P_Pa, y) - h_target; };
    auto df = [&](scalar T) {
        const scalar dT = 0.5;
        return (f(T + dT) - f(T - dT)) / (2.0 * dT);
    };
    // Inner h-Newton tolerance.  The legacy generic-EoS path keeps the
    // historical 1 J/mol (byte-stable goldens).  A PURE-FLUID (IF97) working
    // fluid -- the closed-power-cycle case -- gets a tighter 1e-3 J/mol so the
    // discharge enthalpy matches W_shaft closely enough that a closed loop
    // closes the first law to <1e-6 of the boiler duty.  Additive: no existing
    // turbine/compressor case routes through a pure-fluid kernel, so every
    // legacy golden is untouched.
    bool pureRoute = false;
    {
        std::size_t dom = 0;
        for (std::size_t i = 1; i < y.size(); ++i) if (y[i] > y[dom]) dom = i;
        pureRoute = thermo.hasPureFluid(dom)
                 && ThermoPackage::isEffectivelyPure(y, dom);
    }
    solver::NROptions o;
    o.tolerance          = pureRoute ? 1.0e-3 : 1.0;   // J/mol
    o.maxIter            = 50;
    o.lower              = 100.0;
    o.upper              = 2500.0;
    o.bracket            = true;
    o.monotoneIncreasing = true;
    o.maxStep            = 200.0;
    auto r = solver::newton1D(f, df, T_guess, o);
    if (!r.converged)
        throw std::runtime_error(
            "rotating: inner Newton on T(H) did not converge");
    return r.x;
}

CompressionEnd isentropicEnd(const ThermoPackage& thermo, scalar s_target,
                             scalar P_Pa, const sVector& y, scalar T_guess,
                             scalar tol)
{
    return compressionEnd(thermo, flashState::SpecPair::PS, s_target, P_Pa, y,
                          T_guess, tol);
}

CompressionEnd realEnd(const ThermoPackage& thermo, scalar h_target,
                       scalar P_Pa, const sVector& y, scalar T_guess)
{
    return compressionEnd(thermo, flashState::SpecPair::PH, h_target, P_Pa, y,
                          T_guess, 0.0);
}

void announceWetIsentropic(const std::string& unit, scalar P_Pa,
                           const CompressionEnd& isen, scalar vfReal)
{
    if (!isen.phase.condenses) return;
    std::ostringstream m;
    m << "WET ISENTROPIC COMPRESSION: at the entropy of the suction the outlet at "
      << std::fixed << std::setprecision(4) << (P_Pa / 1.0e5) << " bar holds liquid (T = "
      << std::setprecision(2) << isen.T << " K, vapour fraction "
      << std::setprecision(4) << isen.phase.vf << ").  The ideal work is priced on that"
         " two-phase state; the losses of the real machine leave its outlet at a vapour"
         " fraction of " << vfReal << ".  A machine with an efficiency near one would carry"
         " drops: superheat the suction";
    if (AdvisoryLog::instance().addAnnouncedOnce(
            "wetIsentropic:" + unit, "model", "info",
            "compressor '" + unit + "'", m.str()))
        std::cout << "  [compressor] '" << unit << "': " << m.str() << ".\n";
}

DischargeResult solveDischarge(const ThermoPackage& thermo,
                               scalar T_in, scalar P_in, const sVector& y,
                               scalar h_in, scalar s_in,
                               scalar w_real_per_mol,
                               scalar w_isen_per_mol,
                               bool   expansion,
                               int    verbosity,
                               scalar P_out_given,
                               scalar eta_given)
{
    DischargeResult res;

    //  With `P_out_given` > 0 the discharge pressure is the SPECIFICATION and
    //  the work is the result (a turbine's `P_out`): no outer Newton, one
    //  closed-form pass -- isentropic state at (P_out, s_in), then
    //  h_out = h_in - eta (h_in - h_s), the real state at (P_out, h_out).
    const bool pressureGiven = P_out_given > 0.0;
    scalar h_out_isen_target = h_in + w_isen_per_mol;
    scalar h_out_real_target = h_in + w_real_per_mol;

    // Initial guess for P_out via the cold ideal-gas relation.
    const scalar Cp_in = thermo.Cp_ig(T_in, y);
    const scalar gamma = Cp_in / (Cp_in - constant::R);
    const scalar T_isen_guess0 = T_in + w_isen_per_mol / Cp_in;
    scalar P_out_guess0 =
        P_in * std::pow(std::max(T_isen_guess0 / T_in, 1.0e-3),
                        gamma / (gamma - 1.0));
    // Keep the guess on the right side of P_in.
    if (expansion && P_out_guess0 >= P_in) P_out_guess0 = 0.5 * P_in;
    if (!expansion && P_out_guess0 <= P_in) P_out_guess0 = 2.0 * P_in;

    scalar T_isen_warm = std::max(T_isen_guess0, 120.0);

    //  A PURE-FLUID EXPANSION is resolved on the saturation plateau by the one
    //  door (see DischargeResult): (P_out, S_in) for the isentropic discharge,
    //  (P_out, H_out) for the real one.  Before, T(S) was Newton-searched on
    //  the (T, P) surface, which has no state on the plateau: a wet exhaust
    //  (every condensing steam turbine) drove the search below the IF97 box.
    bool pureDoor = false;
    if (expansion)
    {
        std::size_t dom = 0;
        for (std::size_t i = 1; i < y.size(); ++i) if (y[i] > y[dom]) dom = i;
        pureDoor = thermo.hasPureFluid(dom)
                && ThermoPackage::isEffectivelyPure(y, dom);
    }
    //  EVERY EXPANSION (pure or mixture) takes its isentropic and real states
    //  through the same door.  On a mixture, S(T) at fixed P has a kink at the
    //  dew point (measured: 21 against 0.15 J/(mol K) per K) and the root can
    //  sit in the sliver of two-phase states just below it, where a Newton on
    //  T with a central difference straddling the kink 2-cycles to its limit.
    //  The door never differentiates across it.  A compressor is dry and
    //  smooth: it keeps the T(S) and T(H) searches.
    //  A single-component fluid that is not a pure-fluid package keeps its
    //  (T, P) search: smooth, no two-phase sliver, and the door would price it
    //  on another surface.
    bool singleComponent = false;
    {
        std::size_t dom1 = 0;
        for (std::size_t i = 1; i < y.size(); ++i) if (y[i] > y[dom1]) dom1 = i;
        singleComponent = ThermoPackage::isEffectivelyPure(y, dom1);
    }
    const bool mixDoor = expansion && !singleComponent;
    const bool door    = pureDoor || mixDoor;
    auto stateAt = [&](flashState::SpecPair pair, scalar P_out, scalar target,
                       scalar seedT)
    { return doorState(thermo, y, pair, P_out, target, seedT, /*tight=*/mixDoor); };

    auto outerResidual = [&](scalar P_out) {
        if (door)
        {
            const auto st = stateAt(flashState::SpecPair::PS, P_out, s_in,
                                      T_isen_warm);
            T_isen_warm = st.T;
            return st.H - h_out_isen_target;
        }
        if (!expansion)
        {
            const auto e = isentropicEnd(thermo, s_in, P_out, y, T_isen_warm);
            T_isen_warm = e.T;
            return e.H - h_out_isen_target;
        }
        T_isen_warm = solveT_for_S(thermo, s_in, P_out, y, T_isen_warm);
        return outletH(thermo, T_isen_warm, P_out, y) - h_out_isen_target;
    };
    auto outerDeriv = [&](scalar P_out) {
        const scalar dP = std::max(P_out * 1.0e-4, 100.0);
        return (outerResidual(P_out + dP) - outerResidual(P_out - dP))
             / (2.0 * dP);
    };

    solver::NROptions oo;
    //  The door answers to ~1e-9, so a mixture expansion is matched to 1e-6
    //  J/mol: an isentropic machine then reports dS_gen ~ 0, not the 0.2 J/mol
    //  (4e-4 J/(mol K)) the coarse stop could leave.  A pure fluid keeps 1.
    oo.tolerance = mixDoor ? 1.0e-9 : 1.0;   // J/mol
    oo.maxIter   = 60;
    oo.bracket   = true;
    if (expansion)
    {
        oo.lower              = 1.0e2;     // never below ~1 mbar
        oo.upper              = P_in;      // turbine: P_out < P_in
        oo.monotoneIncreasing = true;      // H(T_isen(P),P) rises with P
        oo.maxStep            = 0.5 * P_in;
    }
    else
    {
        oo.lower              = P_in;      // compressor: P_out > P_in
        oo.upper              = 1.0e9;     // 10000 bar ceiling
        oo.monotoneIncreasing = true;
        oo.maxStep            = P_in;
    }

    if (verbosity >= 3)
    {
        std::cout << (expansion ? "Turbine" : "Compressor")
                  << ": outer Newton on P_out (isentropic match):\n"
                  << "   it    P_out_trial [bar]    residual [J/mol]\n"
                  << "  ----  ---------------------  -----------------\n";
    }
    oo.onIter = [&](const solver::NRTrace& tr)
    {
        res.outerIters = tr.iteration;
        if (verbosity >= 3)
            std::cout << "  " << std::setw(4) << tr.iteration
                      << "  " << std::fixed << std::setprecision(4)
                      << std::setw(21) << (tr.x / 1.0e5)
                      << "  " << std::scientific << std::setprecision(5)
                      << std::setw(17) << tr.f << "\n";
    };

    solver::NRResult r;
    if (pressureGiven)
    {
        scalar h_s = 0.0;
        if (door)
            h_s = stateAt(flashState::SpecPair::PS, P_out_given, s_in,
                            T_isen_warm).H;
        else
        {
            T_isen_warm = solveT_for_S(thermo, s_in, P_out_given, y,
                                       T_isen_warm);
            h_s = outletH(thermo, T_isen_warm, P_out_given, y);
        }
        h_out_isen_target = h_s;
        h_out_real_target = h_in + eta_given * (h_s - h_in);
        res.W_real_per_mol = h_out_real_target - h_in;
        r.x = P_out_given;
        r.converged = true;
    }
    else
        r = solver::newton1D(outerResidual, outerDeriv, P_out_guess0, oo);
    if (!r.converged) return res;     // converged stays false

    res.P_out      = r.x;
    if (mixDoor)
    {
        //  A mixture: the states come from the door, the published stream is
        //  re-priced by the caller on (T, P, y) as before.
        const auto iso = stateAt(flashState::SpecPair::PS, res.P_out, s_in,
                                   T_isen_warm);
        const auto rl  = stateAt(flashState::SpecPair::PH, res.P_out,
                                   h_out_real_target, iso.T);
        res.T_out_isen = iso.T;
        res.T_out      = rl.T;
        if (outletFullyLiquid(thermo, res.T_out, res.P_out, y))
            refuseFullyCondensed("turbine", res.T_out, res.P_out, "real");
        if (outletFullyLiquid(thermo, res.T_out_isen, res.P_out, y))
            refuseFullyCondensed("turbine", res.T_out_isen, res.P_out,
                                 "isentropic");
        res.vf         = outletPhase(thermo, res.T_out, res.P_out, y).vf;
        res.converged  = true;
        return res;
    }
    if (pureDoor)
    {
        const auto iso = stateAt(flashState::SpecPair::PS, res.P_out, s_in,
                                   T_isen_warm);
        const auto rl  = stateAt(flashState::SpecPair::PH, res.P_out,
                                   h_out_real_target, iso.T);
        //  A fully liquid discharge is outside the model, refused by name.
        if (iso.vaporFraction <= 1.0e-9)
            refuseFullyCondensed("turbine", iso.T, res.P_out, "isentropic");
        if (rl.vaporFraction <= 1.0e-9)
            refuseFullyCondensed("turbine", rl.T, res.P_out, "real");
        res.T_out_isen    = iso.T;
        res.T_out         = rl.T;
        res.vf            = rl.vaporFraction;
        res.wet           = rl.vaporFraction < 1.0 - 1.0e-12;
        res.s_out         = rl.S;
        res.pureFluidState = true;
        res.converged     = true;
        return res;
    }
    if (!expansion)
    {
        //  (the re-solve at P_out and its reason: the note just below)
        res.isen = isentropicEnd(thermo, s_in, r.x, y, T_isen_warm, 1.0e-9);
        res.real = realEnd(thermo, h_out_real_target, res.P_out, y, res.isen.T);
        res.T_out_isen = res.isen.T;
        res.T_out      = res.real.T;
        res.vf        = res.real.phase.vf;
        res.converged = true;
        return res;
    }
    //  T_isen_warm holds the root at the LAST pressure the outer Newton
    //  evaluated, which is a finite-difference neighbour of P_out (the
    //  derivative's P +- dP), not P_out itself: published as is it satisfied
    //  S(T, P_out) = S_in only to ~0.01 J/(mol K).  Re-solve at P_out.
    T_isen_warm    = solveT_for_S(thermo, s_in, r.x, y, T_isen_warm, 1.0e-9);
    res.T_out_isen = T_isen_warm;
    res.T_out      = solveT_for_H(thermo, h_out_real_target, res.P_out, y,
                                  T_isen_warm);
    //  A fully condensed discharge (real or isentropic) is outside the model:
    //  refuse it by name rather than price it as dry vapour.
    if (outletFullyLiquid(thermo, res.T_out, res.P_out, y))
        refuseFullyCondensed("turbine", res.T_out, res.P_out, "real");
    if (outletFullyLiquid(thermo, res.T_out_isen, res.P_out, y))
        refuseFullyCondensed("turbine", res.T_out_isen, res.P_out, "isentropic");
    res.vf         = outletPhase(thermo, res.T_out, res.P_out, y).vf;
    res.converged  = true;
    return res;
}

} // namespace rotating
} // namespace Choupo
