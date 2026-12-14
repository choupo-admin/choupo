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
#include "core/Constants.H"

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

    // ---- THE INLET MUST BE A VAPOUR (DEV.md 4c C188 item 5, slice D) ------
    //  The expansion below prices the inlet with `H_real` / `S_real`, which are
    //  the VAPOUR root at the overall composition (the OUTLET is priced on its
    //  equilibrium state, C493).  A liquid or two-phase inlet was therefore
    //  expanded as if it were all vapour, in silence -- the compressor's
    //  wet-suction defect (2026-10-21) one machine along.  The rule is this
    //  unit's DECLARED acceptance (`Turbine::acceptance()` below), read on the
    //  inlet as it MEANS; an authored inlet was already judged before the
    //  first unit ran.
    {
        const std::string unitName = dict->name().empty() ? type() : dict->name();
        checkAcceptance(*this, acceptanceInletOf(feedDict, y, thermo,
                        "turbine '" + unitName + "' inlet", acceptance()),
                        thermo, "turbine '" + unitName + "'");
    }

    // ---- Hardware --------------------------------------------------------
    //  eta plus EXACTLY ONE of W_shaft (the generator's side: P_out is then
    //  the result) and P_out (the exhaust header: W_shaft is then the result).
    //  The second form is the compressor's (Compressor.cpp) one: with P_out
    //  given there is no outer Newton, the isentropic state at (P_out, s_in)
    //  is ONE resolution and the work follows (C675).
    const scalar eta     = operDict->lookupScalar("eta");
    if (eta <= 0.0 || eta > 1.0)
        throw std::runtime_error(
            "Turbine: eta must satisfy 0 < eta <= 1 (got "
            + std::to_string(eta) + ")");
    const bool hasW = operDict->found("W_shaft");
    const bool hasP = operDict->found("P_out");
    if (hasW == hasP)
        throw std::runtime_error(
            "Turbine: give eta plus EXACTLY ONE of `W_shaft` (the work"
            " extracted, negative; P_out is then the result) and `P_out` (the"
            " exhaust pressure; W_shaft is then the result).  Got "
            + std::string(hasW ? "both" : "neither") + ".");
    scalar W_shaft = 0.0;
    if (hasW)
    {
        W_shaft = operDict->lookupScalar("W_shaft", Dims::power);
        if (W_shaft >= 0.0)
            throw std::runtime_error(
                "Turbine: W_shaft must be NEGATIVE (work is extracted from the "
                "gas).  Use a compressor block for compression.  Got "
                + std::to_string(W_shaft) + " W");
    }
    const scalar P_out_spec = hasP
        ? operDict->lookupScalar("P_out", Dims::pressure) : 0.0;
    if (hasP && P_out_spec >= P_in)
        throw std::runtime_error(
            "Turbine: P_out must be below the inlet pressure (got P_out "
            + std::to_string(P_out_spec / 1.0e5) + " bar against P_in "
            + std::to_string(P_in / 1.0e5) + " bar; a compression is a"
            " compressor, a let-down without work a valve).");

    // ---- Inlet thermo state ---------------------------------------------
    const scalar F_mol_s = F * 1000.0;                  // mol/s
    const scalar h_in    = thermo.H_real(T_in, P_in, y, DensityPhase::Vapour);
    const scalar s_in    = thermo.S_real(T_in, P_in, y, DensityPhase::Vapour);

    rotating::DischargeResult disc;
    if (hasW)
    {
        const scalar w_real_per_mol = W_shaft / F_mol_s;    // J/mol (negative)
        // Turbine convention: eta = w_real / w_isen  =>  w_isen = w_real / eta.
        // Both negative; |w_isen| > |w_real|.
        const scalar w_isen_per_mol = w_real_per_mol / eta;

        // ---- Discharge solve (shared core, expansion branch) ------------
        disc = rotating::solveDischarge(thermo, T_in, P_in, y, h_in, s_in,
            w_real_per_mol, w_isen_per_mol,
            /*expansion=*/true, verbosity);
        if (!disc.converged)
            throw std::runtime_error(
                "Turbine: discharge solve did not converge");
    }
    else
    {
        //  The isentropic enthalpy at (P_out, s_in) from the same door the
        //  W_shaft form ends in; real h_out = h_in + eta (h_isen - h_in).
        const scalar Cp_in = thermo.Cp_ig(T_in, y);
        const scalar gam   = Cp_in / (Cp_in - constant::R);
        const scalar T_seed = std::max(
            T_in * std::pow(P_out_spec / P_in, (gam - 1.0) / gam), 120.0);
        scalar w_isen_per_mol = 0.0;
        disc = rotating::dischargeAtPressure(thermo, y, s_in, P_out_spec,
            /*expansion=*/true,
            [&](scalar h_isen)
            {
                w_isen_per_mol = h_isen - h_in;
                return h_in + eta * w_isen_per_mol;
            },
            T_seed, 0);
        if (!disc.converged)
            throw std::runtime_error(
                "Turbine: discharge solve did not converge");
        if (w_isen_per_mol >= 0.0)
            throw std::runtime_error(
                "Turbine: the isentropic work to P_out came out non-negative"
                " (" + std::to_string(w_isen_per_mol) + " J/mol) -- the inlet"
                " state or the EoS is not what the spec assumes.");
        W_shaft = eta * w_isen_per_mol * F_mol_s;
        if (verbosity >= 2)
            std::cout << "  [turbine] P_out DECLARED (" << std::fixed
                      << std::setprecision(3) << (P_out_spec / 1.0e5)
                      << " bar): the shaft work is the RESULT of the"
                         " isentropic path to that pressure, times eta\n";
    }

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

//  WHAT THE TURBINE ACCEPTS (DEV.md 4c C188 item 5, slice D): a vapour, and
//  nothing else; every component is expanded as one mixture priced by the
//  package.
UnitAcceptance Turbine::acceptance() const
{
    UnitAcceptance a;
    a.declared = true;
    a.phases.liquid = false;
    a.phases.vapour = true;
    a.phases.why = "The turbine prices its inlet and its isentropic path with"
        " the VAPOUR root of the package at the overall composition;"
        " a liquid or two-phase inlet would be expanded"
        " as if it were all vapour, hiding the latent heat of its liquid.";
    a.phases.remedy = "superheat the stream (a `heater`) so it arrives as"
        " vapour, or separate the liquid first with a `flash` and expand only"
        " its vapour; a liquid that must lose pressure goes through a `valve`.";
    a.models.sentence = "every component of the inlet, as one vapour mixture"
        " priced by the package's enthalpy and entropy";
    return a;
}

} // namespace Choupo
