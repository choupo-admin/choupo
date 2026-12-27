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

#include "Turbine.H"
#include "IsentropicCore.H"
#include "unitOperations/flash/PureSaturationPlateau.H"   // soleComponent
#include "core/Advisory.H"

#include <cmath>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo {

int Turbine::solve(const DictPtr& dict,
                   const ThermoPackage& thermo,
                   int verbosity)
{
    auto feedDict = dict->subDict("feed");
    auto operDict = dict->subDict("operation");
    auto compDict = dict->subDict("composition");

    const scalar F    = feedDict->lookupScalar("F", Dims::molarFlow);
    const scalar T_in = feedDict->lookupScalar("T", Dims::temperature);
    const scalar P_in = feedDict->lookupScalar("P", Dims::pressure);

    const std::size_t n = thermo.n();
    sVector y(n, 0.0);
    scalar zsum = 0.0;
    for (const auto& key : compDict->keys())
    {
        y[thermo.indexOf(key)] = compDict->lookupScalar(key);
        zsum += y[thermo.indexOf(key)];
    }
    for (auto& v : y) v /= zsum;

    // ---- THE INLET MUST BE A VAPOUR, OR WET AS THE CASE DECLARES ----------
    //  A dry inlet is priced below with `H_real` / `S_real`, the VAPOUR root at
    //  the overall composition; a liquid priced that way would be expanded as
    //  if it were all vapour, in silence.  A wet inlet is therefore refused
    //  unless `operation { minInletQuality q; }` admits it (C1004 E1) and it is
    //  one pure fluid on its saturation line: it is then priced on its own
    //  equilibrium state, the lever rule the reports use.  The rule is this
    //  unit's DECLARED acceptance (`Turbine::acceptance()` below), read on the
    //  inlet as it MEANS; an authored inlet was judged before any unit ran.
    const std::string unitName = dict->name().empty() ? type() : dict->name();
    const AcceptanceInlet inlet = acceptanceInletOf(feedDict, y, thermo,
        "turbine '" + unitName + "' inlet", acceptance(), -1, dict);
    checkAcceptance(*this, inlet, thermo, "turbine '" + unitName + "'");
    //  A wet inlet that is not one pure fluid was refused on the line above.
    const bool wet_inlet = inlet.vf < 1.0 && isOnePureFluid(inlet.z, thermo);

    // ---- Hardware --------------------------------------------------------
    //  EXACTLY ONE of W_shaft | P_out (the pump's grammar): W_shaft -> the
    //  discharge pressure is the result (outer Newton, legacy); P_out -> the
    //  shaft work is the result, a LOCAL closed-form inversion (isentropic
    //  state at (P_out, s_in), h_out = h_in - eta (h_in - h_s)).
    const std::string who = dict->name().empty() ? type() : dict->name();
    const bool hasW = operDict->found("W_shaft");
    const bool hasP = operDict->found("P_out");
    if ((hasW ? 1 : 0) + (hasP ? 1 : 0) != 1)
        throw std::runtime_error(
            "Turbine '" + who + "': specify EXACTLY ONE of 'W_shaft' or "
            "'P_out' in operation (got "
            + std::to_string((hasW ? 1 : 0) + (hasP ? 1 : 0)) + ").  "
            "W_shaft -> the discharge pressure is the result; P_out -> the "
            "shaft power is the result.  Both are one-shot -- no DesignSpec "
            "needed.");
    const scalar eta     = operDict->lookupScalar("eta");
    if (eta <= 0.0 || eta > 1.0)
        throw std::runtime_error(
            "Turbine: eta must satisfy 0 < eta <= 1 (got "
            + std::to_string(eta) + ")");
    scalar P_spec = -1.0;
    scalar W_shaft = 0.0;
    if (hasP)
    {
        P_spec = operDict->lookupScalar("P_out", Dims::pressure);
        if (P_spec <= 0.0 || P_spec >= P_in)
            throw std::runtime_error(
                "Turbine '" + who + "': P_out must satisfy 0 < P_out < P_in "
                "(a turbine lowers pressure; use a compressor or pump to "
                "raise it).  Got P_out = " + std::to_string(P_spec / 1.0e5)
                + " bar, P_in = " + std::to_string(P_in / 1.0e5) + " bar");
    }
    else
    {
        W_shaft = operDict->lookupScalar("W_shaft", Dims::power);
        if (W_shaft >= 0.0)
            throw std::runtime_error(
                "Turbine: W_shaft must be NEGATIVE (work is extracted from the "
                "gas).  Use a compressor block for compression.  Got "
                + std::to_string(W_shaft) + " W");
    }

    // ---- Inlet thermo state ---------------------------------------------
    const scalar F_mol_s = F * 1000.0;                  // mol/s
    const scalar h_in = wet_inlet ? thermo.H_stream_formation(T_in, P_in, inlet.vf, y)
                                  : thermo.H_real(T_in, P_in, y, DensityPhase::Vapour);
    const scalar s_in = wet_inlet ? thermo.S_stream_formation(T_in, P_in, inlet.vf, y)
                                  : thermo.S_real(T_in, P_in, y, DensityPhase::Vapour);
    const scalar w_real_per_mol = hasP ? 0.0 : W_shaft / F_mol_s;  // J/mol (negative)
    // eta = w_real / w_isen  =>  w_isen = w_real / eta (both < 0, |w_isen| > |w_real|).
    const scalar w_isen_per_mol = w_real_per_mol / eta;

    // ---- Discharge solve (shared core, expansion branch) ----------------
    auto disc = rotating::solveDischarge(thermo, T_in, P_in, y, h_in, s_in,
        w_real_per_mol, w_isen_per_mol,
        /*expansion=*/true, verbosity, P_spec, eta);
    if (!disc.converged)
        throw std::runtime_error(
            "Turbine: discharge solve did not converge");
    if (hasP) W_shaft = disc.W_real_per_mol * F_mol_s;   // RESULT (negative)

    const scalar P_out      = disc.P_out;
    const scalar T_out      = disc.T_out;
    const scalar T_out_isen = disc.T_out_isen;
    const int    outerIter  = disc.outerIters;
    recordResidual(0.0);

    // ---- Diagnostics -----------------------------------------------------
    const scalar s_out_real = disc.pureFluidState
        ? disc.s_out : rotating::outletS(thermo, T_out, P_out, y);
    const scalar dS_gen     = s_out_real - s_in;
    const scalar ratio      = P_in / P_out;            // expansion ratio
    const scalar W_gen_kW   = -W_shaft / 1000.0;        // positive: generated
    const scalar W_isen_kW  = -(W_shaft / eta) / 1000.0;

    if (verbosity >= 2)
    {
        std::cout << "\n=============================  Turbine Result  ======================\n"
                  << "  Converged:       yes  (outer Newton " << outerIter << " iters)\n"
                  << "  Hardware:        W_shaft = " << std::fixed << std::setprecision(3)
                  << (W_shaft / 1000.0) << "  kW (extracted)  |   eta = "
                  << std::setprecision(4) << eta << "\n"
                  << "  P_in:            " << std::fixed << std::setprecision(3)
                  << (P_in / 1.0e5)  << "  bar     T_in:        "
                  << std::setprecision(2) << T_in   << "  K  ( " << (T_in - 273.15)  << " degC )\n"
                  << "  P_out:           " << std::fixed << std::setprecision(3)
                  << (P_out / 1.0e5) << "  bar     T_out:       "
                  << std::setprecision(2) << T_out  << "  K  ( " << (T_out - 273.15) << " degC )\n"
                  << "  Expansion ratio:    " << std::fixed << std::setprecision(3)
                  << ratio << "\n"
                  << "  T_out_isen:      " << std::fixed << std::setprecision(2)
                  << T_out_isen << "  K   (isentropic discharge --- diagnostic)\n"
                  << "  W_generated:     " << std::fixed << std::setprecision(3)
                  << W_gen_kW << "  kW   (W_isen would be "
                  << W_isen_kW << " kW)\n"
                  << "  dT:              " << std::fixed << std::setprecision(2)
                  << (T_out - T_in) << "  K          dT_isen: "
                  << (T_out_isen - T_in) << "  K\n"
                  << "  dS_gen:          " << std::scientific << std::setprecision(4)
                  << dS_gen << "  J/(mol*K)   (entropy generated by the irreversibility)\n"
                  << "=====================================================================\n\n";
    }

    // ---- Produced stream -------------------------------------------------
    produced_.clear();
    ProcessStream out;
    out.name = "out";
    out.F    = F;
    out.T    = T_out;
    out.P    = P_out;
    out.z    = y;
    //  C493: the discharge is resolved on its equilibrium state; a dry outlet
    //  keeps vf 1 (bit for bit), a condensing one is announced and published
    //  with its vapour fraction.
    auto outPh = rotating::outletPhase(thermo, T_out, P_out, y);
    if (disc.pureFluidState)
    {
        //  pure fluid: the discharge state is the door's, not (T, P)'s
        outPh = rotating::OutletPhase();
        outPh.vf        = disc.vf;
        outPh.condenses = disc.wet;
        scalar mw = 0.0;
        for (std::size_t i = 0; i < n; ++i) mw += y[i] * thermo.comp(i).MW();
        outPh.condMW    = mw;
    }
    out.vf   = outPh.vf;
    if (outPh.condenses)
        rotating::announceCondensing("turbine",
            dict->name().empty() ? type() : dict->name(), F, T_out, P_out, outPh);
    //  Exhaust moisture (liquid MASS fraction, 1 - quality).  ANNOUNCED only:
    //  an advisory above the declared erosion limit, no number changes.
    if (outPh.condenses)
    {
        scalar mwMix = 0.0;
        for (std::size_t i = 0; i < n; ++i) mwMix += y[i] * thermo.comp(i).MW();
        const scalar moisture = mwMix > 0.0
            ? (1.0 - outPh.vf) * outPh.condMW / mwMix : 0.0;
        const scalar limit = operDict->lookupScalarOrDefault(
            "maxExhaustMoisture", 0.12);
        if (limit <= 0.0 || limit >= 1.0)
            throw std::runtime_error(
                "Turbine: maxExhaustMoisture must satisfy 0 < limit < 1 "
                "(a liquid mass fraction; got " + std::to_string(limit) + ")");
        const std::string who = dict->name().empty() ? type() : dict->name();
        if (moisture > limit)
        {
            std::ostringstream m;
            m << "exhaust moisture " << std::fixed << std::setprecision(1)
              << 100.0 * moisture << " % above the " << 100.0 * limit
              << " % erosion limit of the last stages: real designs reheat"
                 " (a second heater and turbine section) or drain the"
                 " liquid between stages; the numbers here are the ideal"
                 " equilibrium expansion and are NOT changed by this"
                 " advisory";
            if (AdvisoryLog::instance().addAnnouncedOnce(
                    "turbineMoisture:" + who, "model", "warning",
                    "turbine '" + who + "'", m.str()))
                std::cout << "  [turbine] '" << who << "': " << m.str()
                          << ".\n";
        }
    }
    //  A WET INLET is announced: the fact, the declared limit and what the
    //  model leaves out.  No state number: the stream table is their home.
    if (wet_inlet)
    {
        const UnitAcceptance acc = acceptance();
        std::ostringstream m;
        m << "the inlet is WET, admitted because the case declares `"
          << acc.phases.wetDownToKey << " " << inlet.minVapourFraction
          << "`.  " << acc.phases.wetWhy;
        if (AdvisoryLog::instance().addAnnouncedOnce(
                "turbineWetInlet:" + unitName, "model", "info",
                "turbine '" + unitName + "'", m.str()))
            std::cout << "  [turbine] '" << unitName << "': " << m.str()
                      << "\n";
    }
    produced_.push_back(out);

    // ---- KPIs -----------------------------------------------------------
    kpis_.clear();
    kpis_["W_shaft"]     = W_shaft;            // signed (negative)
    // Boundary energy ITEM: the shaft work this turbine takes OUT of its
    // process stream (signed, NEGATIVE = energy leaving the fluid).  This is
    // the energy-balance counterpart of the compressor's / pump's positive
    // `W_shaft_kW` (work added to the fluid).  Without it the work the turbine
    // extracts from the gas is invisible to the global first-law ledger and the
    // combined-cycle boundary cannot close.  The downstream electricLoad
    // generator converts this SAME work to electricity; it carries NO process
    // stream, so its KPI is excluded from the stream-boundary sum (it would
    // double-count the energy already removed here).
    kpis_["W_shaft_kW"]  = W_shaft / 1000.0;   // signed (negative): work removed from fluid
    kpis_["W_generated"] = -W_shaft;           // positive
    kpis_["W_gen_kW"]    = W_gen_kW;
    kpis_["eta_isen"]    = eta;
    kpis_["P_in"]        = P_in;
    kpis_["P_out"]       = P_out;
    kpis_["ratio"]       = ratio;
    kpis_["T_in"]        = T_in;
    kpis_["T_out"]       = T_out;
    kpis_["T_out_isen"]  = T_out_isen;
    kpis_["dT"]          = T_out - T_in;
    kpis_["dT_isen"]     = T_out_isen - T_in;
    kpis_["dS_gen"]      = dS_gen;
    kpis_["F"]           = F;

    return 0;
}

//  The fluid whose quality IS its state on the saturation line: one component
//  present (the test the stream's own quality is read with) on a pure-fluid
//  method.  The wet price and the refusal of a wet mixture both ask it here.
bool Turbine::isOnePureFluid(const sVector& z, const ThermoPackage& thermo)
{
    const auto sole = flashState::soleComponent(z);
    return sole && thermo.hasPureFluid(*sole);
}

//  WHAT THE TURBINE ACCEPTS (DEV.md 4c C188 item 5, slice D; C1004 E1): a
//  vapour of any composition, and one pure fluid wet down to the quality the
//  case declares.
UnitAcceptance Turbine::acceptance() const
{
    UnitAcceptance a;
    a.declared = true;
    a.phases.liquid = false;
    a.phases.vapour = true;
    a.phases.why = "The turbine prices a dry inlet and its isentropic path with"
        " the VAPOUR root of the package at the overall composition;"
        " a liquid or two-phase inlet priced that way would be expanded"
        " as if it were all vapour, hiding the latent heat of its liquid.";
    a.phases.remedy = "superheat the stream (a `heater`) so it arrives as"
        " vapour, or separate the liquid first with a `flash` and expand only"
        " its vapour; a liquid that must lose pressure goes through a `valve`;"
        " wet steam (one fluid with a `pureFluids` method) is admitted down to"
        " a declared quality by `operation { minInletQuality <q>; }`.";
    a.phases.wetDownToKey = "minInletQuality";
    a.phases.wetWhy = "An admitted wet inlet is priced on its equilibrium state"
        " (the lever rule between saturated liquid and saturated vapour), and"
        " the expansion is an equilibrium one at the declared eta: no"
        " supersaturation and no moisture loss are modelled.";
    a.models.sentence = "every component of the inlet: a dry inlet as one"
        " vapour mixture priced by the package's enthalpy and entropy, an"
        " admitted wet inlet as one pure fluid on its saturation line";

    //  A quality is a STATE only for one fluid on its saturation line; a wet
    //  mixture would need its split.  Silent unless the case typed the key.
    UnitAcceptance::Condition onePure;
    onePure.id = "wetInletNeedsPureFluid";
    onePure.sentence = "The wet-inlet expansion is written for ONE fluid on its"
        " saturation line, on a `pureFluids` method, where the vapour fraction"
        " and the pressure name the state.";
    onePure.remedy = "separate the liquid with a `flash` and expand only its"
        " vapour; a single fluid that has a pure-fluid method (water: IF97) may"
        " declare it in `pureFluids { <fluid> { method <name>; } }`.";
    onePure.test = [](const AcceptanceInlet& in, const ThermoPackage& thermo)
        -> std::optional<std::string>
    {
        const bool wet = in.vf > 0.0 && in.vf < 1.0;
        if (!wet || !(in.minVapourFraction < 1.0)
            || isOnePureFluid(in.z, thermo)) return std::nullopt;
        std::ostringstream d;
        d << "carries liquid (vapour fraction " << in.vf << ") in ";
        if (const auto sole = flashState::soleComponent(in.z))
            d << "'" << thermo.comp(*sole).name()
              << "', which has no `pureFluids` method in this case";
        else d << "a mixture";
        return d.str();
    };
    a.refusesAlso.push_back(std::move(onePure));
    return a;
}

} // namespace Choupo
