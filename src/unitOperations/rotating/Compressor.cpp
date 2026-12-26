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

#include "Compressor.H"
#include "IsentropicCore.H"
#include "core/Constants.H"
#include "unitOperations/HomogeneousVolume.H"
#include "unitOperations/flash/StreamEquilibrium.H"

#include <cmath>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo {

int Compressor::solve(const DictPtr& dict,
                      const ThermoPackage& thermo,
                      int verbosity)
{
    auto feedDict = dict->subDict("feed");
    auto operDict = dict->subDict("operation");
    auto compDict = dict->subDict("composition");

    const scalar F    = feedDict->lookupScalar("F", Dims::molarFlow);  // kmol/s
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

    // ---- LIQUID IN THE SUCTION IS REFUSED (DEV.md 4c, 2026-10-21) --------
    //
    //  A compressor is a vapour machine: `H_real` and `S_real` are the VAPOUR
    //  root at the OVERALL composition, so a two-phase feed was compressed as
    //  if it were all vapour, in silence, while the energy report resolved the
    //  same stream and found the latent heat of its liquid unaccounted
    //  (24.93 kW at the hydrogen compressor of the methanol benchmark, whose
    //  feed carries 3.4 % condensed water).  The rule is this unit's DECLARED
    //  acceptance (`Compressor::acceptance()` below, C188 item 5 slice D --
    //  the refusal moved there from this block, its remedies unchanged), read
    //  by what the suction MEANS (`resolvedInletVaporFraction`, inside
    //  `acceptanceInletOf`).  An authored suction was already judged before
    //  the first unit ran; a produced one is judged here.
    {
        const std::string unitName = dict->name().empty() ? type() : dict->name();
        const std::string inName   = feedDict->lookupWordOrDefault("streamName", "?");
        const std::string locus = "compressor '" + unitName + "' suction '"
                                + inName + "'";
        checkAcceptance(*this, acceptanceInletOf(feedDict, y, thermo, locus,
                        acceptance()), thermo, "compressor '" + unitName + "'");
    }

    // ---- Hardware --------------------------------------------------------
    //  eta plus EXACTLY ONE of W_shaft (the motor) and P_out (the header the
    //  machine discharges into).  The second form landed 2026-10-21 (DEV.md
    //  4c C123, on the pump's precedent): a flowsheet specifies most of its
    //  compressors by the pressure they must reach, and an outer DesignSpec
    //  per machine to find the W_shaft that lands there is an outer loop
    //  around a closed-form inversion.  With P_out given the isentropic
    //  path is ONE inner solve, S_real(T_s, P_out, y) = s_in, and the work
    //  follows; nothing is searched for.
    const scalar eta     = operDict->lookupScalar("eta");
    if (eta <= 0.0 || eta > 1.0)
        throw std::runtime_error(
            "Compressor: eta must satisfy 0 < eta <= 1 (got "
            + std::to_string(eta) + ")");
    const bool hasW = operDict->found("W_shaft");
    const bool hasP = operDict->found("P_out");
    if (hasW == hasP)
        throw std::runtime_error(
            "Compressor: give eta plus EXACTLY ONE of `W_shaft` (the motor"
            " power; P_out is then the result) and `P_out` (the discharge"
            " pressure; W_shaft is then the result).  Got "
            + std::string(hasW ? "both" : "neither") + ".");

    // ---- Inlet thermo state ---------------------------------------------
    const scalar F_mol_s = F * 1000.0;                  // mol/s
    const scalar h_in    = thermo.H_real(T_in, P_in, y, DensityPhase::Vapour);
    const scalar s_in    = thermo.S_real(T_in, P_in, y, DensityPhase::Vapour);

    scalar W_shaft = 0.0, P_out = 0.0;
    rotating::CompressionEnd isen, real;
    int    outerIter = 0;
    if (hasW)
    {
        W_shaft = operDict->lookupScalar("W_shaft", Dims::power);
        if (W_shaft <= 0.0)
            throw std::runtime_error(
                "Compressor: W_shaft must be positive (use a turbine block for "
                "expansion).  Got " + std::to_string(W_shaft) + " W");

        const scalar w_real_per_mol = W_shaft / F_mol_s;    // J/mol
        // Compressor convention: eta = w_isen / w_real  =>  w_isen = eta*w_real.
        const scalar w_isen_per_mol = eta * w_real_per_mol;

        // ---- Discharge solve (shared core) ------------------------------
        auto disc = rotating::solveDischarge(thermo, T_in, P_in, y, h_in, s_in,
            w_real_per_mol, w_isen_per_mol,
            /*expansion=*/false, verbosity);
        if (!disc.converged)
            throw std::runtime_error(
                "Compressor: discharge solve did not converge");
        P_out      = disc.P_out;
        isen       = disc.isen;
        real       = disc.real;
        outerIter  = disc.outerIters;
    }
    else
    {
        P_out = operDict->lookupScalar("P_out", Dims::pressure);
        if (P_out <= P_in)
            throw std::runtime_error(
                "Compressor: P_out must exceed the inlet pressure (got P_out "
                + std::to_string(P_out / 1.0e5) + " bar against P_in "
                + std::to_string(P_in / 1.0e5) + " bar; a let-down is a valve,"
                " an expansion a turbine).");
        //  The isentropic discharge: the same inner solve the W_shaft form
        //  runs inside its outer Newton, seeded from the ideal-gas
        //  isentrope with k = 1.3 (a seed, never an answer).
        const scalar T_seed = T_in * std::pow(P_out / P_in, 0.3 / 1.3);
        isen = rotating::isentropicEnd(thermo, s_in, P_out, y, T_seed);
        const scalar h_isen = isen.H;
        const scalar w_isen_per_mol = h_isen - h_in;
        if (w_isen_per_mol <= 0.0)
            throw std::runtime_error(
                "Compressor: the isentropic work to P_out came out non-positive"
                " (" + std::to_string(w_isen_per_mol) + " J/mol) -- the inlet"
                " state or the EoS is not what the spec assumes.");
        const scalar w_real_per_mol = w_isen_per_mol / eta;
        W_shaft = w_real_per_mol * F_mol_s;
        real    = rotating::realEnd(thermo, h_in + w_real_per_mol, P_out, y,
                                    isen.T);
        if (verbosity >= 2)
            std::cout << "  [compressor] P_out DECLARED (" << std::fixed
                      << std::setprecision(3) << (P_out / 1.0e5)
                      << " bar): the shaft power is the RESULT of the"
                         " isentropic path to that pressure, divided by eta\n";
    }
    recordResidual(0.0);    // mark a converged pass for the GUI

    // ---- Diagnostics -----------------------------------------------------
    const scalar T_out      = real.T;
    const scalar T_out_isen = isen.T;
    const scalar s_out_real = real.S;
    const scalar dS_gen     = s_out_real - s_in;
    const scalar ratio      = P_out / P_in;

    const scalar W_isen_kW  = (W_shaft * eta) / 1000.0;
    const scalar W_real_kW  = W_shaft / 1000.0;

    if (verbosity >= 2)
    {
        std::cout << "\n============================  Compressor Result  ====================\n"
                  << "  Converged:       yes  (outer Newton " << outerIter << " iters)\n"
                  << "  Hardware:        W_shaft = " << std::fixed << std::setprecision(3)
                  << W_real_kW << "  kW   |   eta = " << std::setprecision(4) << eta << "\n"
                  << "  P_in:            " << std::fixed << std::setprecision(3)
                  << (P_in / 1.0e5)  << "  bar     T_in:        "
                  << std::setprecision(2) << T_in   << "  K  ( " << (T_in - 273.15)  << " degC )\n"
                  << "  P_out:           " << std::fixed << std::setprecision(3)
                  << (P_out / 1.0e5) << "  bar     T_out:       "
                  << std::setprecision(2) << T_out  << "  K  ( " << (T_out - 273.15) << " degC )\n"
                  << "  Compression ratio:  " << std::fixed << std::setprecision(3)
                  << ratio << "\n"
                  << "  T_out_isen:      " << std::fixed << std::setprecision(2)
                  << T_out_isen << "  K   (isentropic discharge, vapour fraction "
                  << std::setprecision(4) << isen.phase.vf << ")\n"
                  << "  W_isen:          " << std::fixed << std::setprecision(3)
                  << W_isen_kW << "  kW   (eta * W_shaft)\n"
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
    //  C493: the suction is a vapour (acceptance above), the discharge may
    //  hold liquid; it is the equilibrium state `real` found, and a dry outlet
    //  keeps vf 1 bit for bit.
    const auto& outPh = real.phase;
    out.vf   = outPh.vf;
    rotating::announceWetIsentropic(dict->name().empty() ? type() : dict->name(),
                                    P_out, isen, outPh.vf);
    if (outPh.condenses)
        rotating::announceCondensing("compressor",
            dict->name().empty() ? type() : dict->name(), F, T_out, P_out, outPh);
    produced_.push_back(out);

    // ---- KPIs -----------------------------------------------------------
    kpis_.clear();
    kpis_["W_shaft"]    = W_shaft;
    kpis_["W_shaft_kW"] = W_real_kW;
    kpis_["W_isen"]     = W_shaft * eta;
    kpis_["W_isen_kW"]  = W_isen_kW;
    kpis_["eta_isen"]   = eta;
    kpis_["P_in"]       = P_in;
    kpis_["P_out"]      = P_out;
    kpis_["ratio"]      = ratio;
    kpis_["T_in"]       = T_in;
    kpis_["T_out"]      = T_out;
    kpis_["T_out_isen"] = T_out_isen;
    kpis_["vf_out_isen"] = isen.phase.vf;
    kpis_["dT"]         = T_out - T_in;
    kpis_["dT_isen"]    = T_out_isen - T_in;
    kpis_["dS_gen"]     = dS_gen;
    kpis_["F"]          = F;

    //  THE VOLUME (C1011 E2), under the valve's names.  The suction volume is
    //  what a machine is bought for, and the heat a cycle delivers per cubic
    //  meter of it is what tells two refrigerants apart.  A density that
    //  cannot be had is a missing number with its reason, never a guess.
    try
    {
        const auto in = homogeneousVolume::of("compressor", thermo, F, T_in, P_in,
                                              1.0, y, y);
        const auto ex = homogeneousVolume::of("compressor", thermo, F, T_out, P_out,
                                              outPh.vf, outPh.x, outPh.y);
        kpis_["massFlow"]    = in.m;
        kpis_["Q_in"]        = in.Q;
        kpis_["Q_out"]       = ex.Q;
        kpis_["rho_in"]      = in.rho();
        kpis_["rho_out"]     = ex.rho();
        kpis_["volumeRatio"] = ex.Q / in.Q;
        if (verbosity >= 2)
            std::cout << "  Volume (homogeneous, no slip):\n" << std::scientific
                      << std::setprecision(5)
                      << "    Q_in   = " << in.Q << " m3/s   rho_in  = " << std::fixed
                      << std::setprecision(3) << in.rho() << " kg/m3\n"
                      << std::scientific << std::setprecision(5)
                      << "    Q_out  = " << ex.Q << " m3/s   rho_out = " << std::fixed
                      << std::setprecision(3) << ex.rho() << " kg/m3\n\n";
    }
    catch (const std::exception& e)
    {
        std::cout << "  [compressor] volumetric flow NOT published: " << e.what()
                  << "\n\n";
    }

    return 0;
}

//  WHAT THE COMPRESSOR ACCEPTS (DEV.md 4c C188 item 5, slice D): a vapour, and
//  nothing else.  Every component it is handed is compressed as one mixture
//  priced by the package.
UnitAcceptance Compressor::acceptance() const
{
    UnitAcceptance a;
    a.declared = true;
    a.phases.liquid = false;
    a.phases.vapour = true;
    a.phases.why = "A compressor is a vapour machine: its isentropic path"
        " (`H_real`, `S_real`) is the VAPOUR root at the overall composition,"
        " so a liquid or two-phase suction would be compressed as if it were all"
        " vapour while the energy report, resolving the same stream, finds the"
        " latent heat of its liquid unaccounted (slugging, erosion and a broken"
        " valve plate in a real machine).";
    a.phases.remedy = "put a knock-out drum upstream -- a `flash` at the"
        " suction's T and P, its vapour to this compressor and its liquid out of"
        " the plant -- or, if the stream is meant to be a liquid, raise its"
        " pressure with a `pump` instead.";
    a.models.sentence = "every component of the suction, as one vapour mixture"
        " priced by the package's enthalpy and entropy";
    return a;
}

} // namespace Choupo
