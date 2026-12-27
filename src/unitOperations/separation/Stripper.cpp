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

#include "Stripper.H"
#include "KremserStageEnergy.H"
#include "thermo/henrysLaw/HenrysLawRegistry.H"
#include "KremserAcceptance.H"
#include "core/Advisory.H"
#include "thermo/ThermoPackage.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include "thermo/heatCapacity/HeatCapacityModel.H"

namespace Choupo {

// Thomas algorithm for a tridiagonal system a_j x_{j-1} + b_j x_j +
// c_j x_{j+1} = d_j  (a_0 and c_{N-1} unused).  No library.
static std::vector<scalar> thomasSolve(std::vector<scalar> a,
                                       std::vector<scalar> b,
                                       std::vector<scalar> c,
                                       std::vector<scalar> d)
{
    const int N = static_cast<int>(b.size());
    for (int j = 1; j < N; ++j)
    {
        const scalar m = a[j] / b[j - 1];
        b[j] -= m * c[j - 1];
        d[j] -= m * d[j - 1];
    }
    std::vector<scalar> x(N, 0.0);
    x[N - 1] = d[N - 1] / b[N - 1];
    for (int j = N - 2; j >= 0; --j)
        x[j] = (d[j] - c[j] * x[j + 1]) / b[j];
    return x;
}

int Stripper::solve(const DictPtr& dict,
                    const ThermoPackage& thermo,
                    int verbosity)
{
    // ---- Two inputs: rich liquid (top) + lean stripping gas (bottom) ----
    auto ins = dict->lookupDictList("inputStreams");
    if (ins.size() != 2)
        throw std::runtime_error("Stripper: expected exactly 2 input streams"
            " (rich liquid + stripping gas); got " + std::to_string(ins.size())
            + ".  Declare in flowsheetDict as  inputs (liquidName gasName );");
    const std::size_t n = thermo.n();

    auto readStream = [&](const DictPtr& sd, sVector& z,
                          scalar& F, scalar& T, scalar& P)
    {
        F = sd->lookupScalar("F", Dims::molarFlow);
        T = sd->lookupScalar("T", Dims::temperature);
        P = sd->lookupScalar("P", Dims::pressure);
        z.assign(n, 0.0);
        auto cd = sd->subDict("composition");
        scalar s = 0.0;
        for (const auto& k : cd->keys()) { z[thermo.indexOf(k)] = cd->lookupScalar(k); }
        for (auto v : z) s += v;
        if (s > 0.0) for (auto& v : z) v /= s;
    };

    sVector x_in(n), y_in(n);
    scalar L_in = 0, T_liq = 0, P_liq = 0, V_in = 0, T_gas = 0, P_gas = 0;
    readStream(ins[0], x_in, L_in, T_liq, P_liq);   // rich liquid (top)
    readStream(ins[1], y_in, V_in, T_gas, P_gas);   // stripping gas (bottom)
    if (L_in <= 0.0) throw std::runtime_error("Stripper: liquid feed F must be > 0");
    if (V_in <= 0.0) throw std::runtime_error("Stripper: stripping gas F must be > 0");

    auto oper = dict->subDict("operation");
    const int N = oper->lookupCount("stages");
    if (N < 1) throw std::runtime_error("Stripper: `stages` must be >= 1");
    const scalar P = P_liq;

    // ---- Classify components (same as the absorber) --------------------
    thermo.refuseMixedHenryGroup("Stripper",                       // C729 S2
        "the Kremser cascade assumes ONE Henry solvent (`formulation"
        " diluteSolution`: the solvent stays in the liquid, each solute moves by"
        " its H against that solvent); it does not read a mixed-solvent group.");
    const std::string& solv = thermo.solventName();
    const std::size_t iSolv = solv.empty() ? n : thermo.indexOf(solv);
    std::vector<bool> isSolute(n, false);
    for (std::size_t i = 0; i < n; ++i)
        isSolute[i] = (thermo.comp(i).role() == "solute" && !solv.empty()
                    && HenrysLawRegistry::has(thermo.comp(i).name(), solv));

    //  ---- WHAT THIS UNIT ACCEPTS IS ITS CONTRACT (C188 item 5, slice D) ---
    //
    //  The refusals that used to stand here -- a package with no SOLVENT, a
    //  liquid with no SOLUTE, the solvent arriving in the STRIPPING GAS (live
    //  steam: 91.807 % mass closure, exit 0) and a non-solute arriving in the
    //  RICH LIQUID (96.986 %, exit 0), both found by the C131 review -- and the
    //  new ones (a `role solute` with no Henry pair, which fell through to the
    //  inert branch in silence; a vapour fed to the liquid port or a liquid to
    //  the gas port) are CONDITIONS of `kremserAcceptance(false)`
    //  (KremserAcceptance.cpp), written by the one function that writes an
    //  acceptance refusal, and reported before any unit runs when the inlet is
    //  authored.  A produced stream is judged here, at the solve.
    {
        const std::string locus = "stripper '"
            + (dict->name().empty() ? type() : dict->name()) + "'";
        checkAcceptance(*this, acceptanceInletOf(ins[0], x_in, thermo, locus,
                        acceptance(), 0), thermo, locus);
        checkAcceptance(*this, acceptanceInletOf(ins[1], y_in, thermo, locus,
                        acceptance(), 1), thermo, locus);
    }

    // ---- Energy: does the door price every species present? -----------
    //  The stage energy rows close on `H_stream_formation`, the surface the
    //  energy report prices (C707 S2).  The column is isothermal at T0 only
    //  when that door cannot price a present species at T0.
    const scalar T0 = 0.5 * (T_liq + T_gas);
    bool nonIso = false;
    {
        try
        {
            const scalar hl = thermo.H_stream_formation(T0, P, 0.0, x_in);
            const scalar hv = thermo.H_stream_formation(T0, P, 1.0, y_in);
            nonIso = std::isfinite(hl) && std::isfinite(hv);
        }
        catch (const std::exception&) { nonIso = false; }
    }

    // ---- Coupled mass (solutes only) + energy, stage by stage ----------
    //  Stage 1 = top (rich liquid in, rich gas out), N = bottom (lean gas
    //  in, stripped liquid out).  Liquid feed enters at the top, gas feed at
    //  the bottom; the solvent stays liquid and a trace of it in the gas
    //  stays gas (the refusals above).
    std::vector<scalar> Tprof(N, T0);
    std::vector<std::vector<scalar>> xs(n, std::vector<scalar>(N, 0.0)); // solute liquid frac (rel.)
    std::vector<std::vector<scalar>> ys(n, std::vector<scalar>(N, 0.0)); // solute gas frac (rel.)
    std::vector<std::vector<scalar>> gasMol(n, std::vector<scalar>(N, 0.0));
    std::vector<std::vector<scalar>> liqMol(n, std::vector<scalar>(N, 0.0));
    std::vector<std::vector<scalar>> xprof(n, std::vector<scalar>(N, 0.0));
    std::vector<std::vector<scalar>> yprof(n, std::vector<scalar>(N, 0.0));
    const int    maxIt = nonIso ? 200 : 1;
    const scalar relax = 0.7;
    int iters = 0;
    scalar energyResidual_W = 0.0;
    bool energyConverged = !nonIso;

    //  Stage flows from the SOLVED solute rows (C707 S2 review point 4 (i)):
    //  solute transfer is added to the liquid and removed from the gas stage
    //  by stage, so the stage sum telescopes to the outlet balance.
    auto buildFlows = [&]()
    {
        for (int j = 0; j < N; ++j)
        {
            scalar Vj = 0.0, Lj = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                gasMol[i][j] = 0.0; liqMol[i][j] = 0.0;
                if (isSolute[i]) { gasMol[i][j] = V_in * ys[i][j]; liqMol[i][j] = L_in * xs[i][j]; }
                else if (i == iSolv)  { liqMol[i][j] = L_in * x_in[i];
                                        gasMol[i][j] = V_in * y_in[i]; }
                else             { gasMol[i][j] = V_in * y_in[i];            // inert stays gas
                                   liqMol[i][j] = L_in * x_in[i]; }          // ...and a trace (above) in the liquid
                Vj += gasMol[i][j]; Lj += liqMol[i][j];
            }
            for (std::size_t i = 0; i < n; ++i)
            {
                yprof[i][j] = (Vj > 0.0) ? gasMol[i][j] / Vj : 0.0;
                xprof[i][j] = (Lj > 0.0) ? liqMol[i][j] / Lj : 0.0;
            }
        }
    };

    for (iters = 0; iters <= maxIt; ++iters)
    {
        std::vector<sVector> Kstage(N);
        for (int j = 0; j < N; ++j) Kstage[j] = thermo.Kvec(Tprof[j], P, x_in, y_in);

        for (std::size_t i = 0; i < n; ++i)
        {
            if (!isSolute[i]) continue;
            bool ok = true;
            for (int j = 0; j < N && ok; ++j)
                if (!(Kstage[j][i] > 0.0) || !std::isfinite(Kstage[j][i])) ok = false;
            if (!ok) continue;
            std::vector<scalar> a(N, -L_in), b(N, 0.0), c(N, 0.0), d(N, 0.0);
            for (int j = 0; j < N; ++j)     b[j] = L_in + V_in * Kstage[j][i];
            for (int j = 0; j < N - 1; ++j) c[j] = -V_in * Kstage[j + 1][i];
            //  ACCUMULATE, never assign (D08, 2026-09-27): with ONE stage the
            //  top and the bottom are the same slot, and `d[N-1] = ...`
            //  overwrote the feed's solute -- the load vanished from both
            //  outlets at exit 0.
            d[0]     += L_in * x_in[i];     // liquid feed (top)
            d[N - 1] += V_in * y_in[i];     // gas feed (bottom)
            xs[i] = thomasSolve(a, b, c, d);
            for (int j = 0; j < N; ++j) ys[i][j] = Kstage[j][i] * xs[i][j];
        }
        buildFlows();

        if (!nonIso) break;

        KremserEnergyFeeds feed;
        feed.L = L_in; feed.T_L = T_liq; feed.x = &x_in;
        feed.V = V_in; feed.T_V = T_gas; feed.y = &y_in;
        std::vector<scalar> r, dLow, dDiag, dUp;
        scalar tolW = 0.0;
        energyResidual_W = kremserStageEnergy(thermo, P, liqMol, gasMol, Tprof,
                                              feed, r, dLow, dDiag, dUp, tolW);
        recordResidual(energyResidual_W / (tolW / 1.0e-3));      // K-equivalent
        if (energyResidual_W < tolW) { energyConverged = true; ++iters; break; }
        if (iters == maxIt) break;
        std::vector<scalar> rhs(N);
        for (int j = 0; j < N; ++j) rhs[j] = -r[j];
        const std::vector<scalar> dT = thomasSolve(dLow, dDiag, dUp, rhs);
        for (int j = 0; j < N; ++j) Tprof[j] += relax * dT[j];
    }
    if (!energyConverged)
        std::cerr << "WARNING: " << type() << ": the stage energy rows did not close in "
                  << maxIt << " iterations (|residual| " << energyResidual_W
                  << " W); the temperature profile is the last iterate.\n";


    // ---- Outlet streams: stripped liquid (bottom), rich gas (top) ------
    sVector gasOut(n, 0.0), liqOut(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        gasOut[i] = gasMol[i][0];        // rich gas leaves the TOP (stage 1)
        liqOut[i] = liqMol[i][N - 1];    // stripped liquid leaves the BOTTOM
    }
    scalar V_out = 0.0, L_out = 0.0;
    for (std::size_t i = 0; i < n; ++i) { V_out += gasOut[i]; L_out += liqOut[i]; }
    sVector y_out(n, 0.0), x_out(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        if (V_out > 0.0) y_out[i] = gasOut[i] / V_out;
        if (L_out > 0.0) x_out[i] = liqOut[i] / L_out;
    }

    // ---- Recovery (fraction stripped FROM THE LIQUID), KPIs -----------
    const sVector Kref = thermo.Kvec(T_liq, P, x_in, y_in);
    sVector frac(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        const scalar in_i = L_in * x_in[i];
        if (in_i > 0.0) frac[i] = (in_i - liqOut[i]) / in_i;
    }
    const scalar T_top = Tprof.front(), T_bot = Tprof.back();
    const sVector Ktop = thermo.Kvec(T_top, P, x_in, y_in);
    const sVector Kbot = thermo.Kvec(T_bot, P, x_in, y_in);

    //  THE SOLVENT DOES NOT EVAPORATE IN THIS UNIT, and a gas that leaves a
    //  wet column is wet.  What that leaves out is one line of arithmetic:
    //  the vapour the leaving gas would hold at equilibrium with the liquid
    //  at the top, y = K x, and the heat its evaporation would take from the
    //  liquid.  Said on every run.
    std::string dryGas;
    if (iSolv < n && Ktop[iSolv] > 0.0 && std::isfinite(Ktop[iSolv]))
    {
        const scalar ySat = Ktop[iSolv] * xprof[iSolv].front();
        std::ostringstream m;
        m << "the solvent " << thermo.comp(iSolv).name() << " does not evaporate in"
             " this unit: the gas leaves without it, and the liquid is not cooled"
             " by it.  At the top (" << std::fixed << std::setprecision(1) << T_top
          << " K) the gas could hold a mole fraction of ";
        const scalar solventFed = L_in * x_in[iSolv];
        if (ySat < 1.0)
        {
            const scalar carried = V_out * ySat / (1.0 - ySat);
            m << std::setprecision(4) << ySat;
            if (solventFed > 0.0)
                m << ", that is " << std::setprecision(2) << 100.0 * carried / solventFed << " % of the solvent fed";
        }
        else m << "1: the liquid would boil there";
        m << ".  A `distillationColumn` solves the solvent too (stripper01_sour_water)";
        dryGas = m.str();
        AdvisoryLog::instance().add("model", "warning", "stripper '"
            + (dict->name().empty() ? type() : dict->name()) + "'", dryGas);
    }

    produced_.clear();
    ProcessStream sl; sl.name = "strippedLiquid";
    sl.F = L_out; sl.T = T_bot; sl.P = P; sl.z = x_out; sl.vf = 0.0;
    produced_.push_back(sl);
    ProcessStream rg; rg.name = "richGas";
    rg.F = V_out; rg.T = T_top; rg.P = P; rg.z = y_out; rg.vf = 1.0;
    produced_.push_back(rg);

    kpis_.clear();
    kpis_["stages"]          = static_cast<scalar>(N);
    kpis_["L_in"]            = L_in;
    kpis_["V_in"]            = V_in;
    kpis_["V_over_L"]        = V_in / L_in;
    kpis_["F_strippedLiquid"]= L_out;
    kpis_["F_richGas"]       = V_out;
    kpis_["T_top"]           = T_top;
    kpis_["T_bottom"]        = T_bot;
    kpis_["dT_drop"]         = T_liq - T_bot;       // endothermic cooling of the liquid
    kpis_["energyResidual_W"] = energyResidual_W;
    kpis_["energyIterations"] = static_cast<scalar>(iters);
    kpis_["nonIsothermal"]   = nonIso ? 1.0 : 0.0;

    for (std::size_t i = 0; i < n; ++i)
    {
        if (L_in * x_in[i] <= 0.0) continue;
        const std::string& nm = thermo.comp(i).name();
        kpis_["recovery_" + nm] = frac[i];                       // fraction stripped
        kpis_["K_" + nm]        = Kref[i];                       // at the feed liquid's T
        kpis_["K_top_" + nm]    = Ktop[i];                       // at the two ends of the
        kpis_["K_bottom_" + nm] = Kbot[i];                       // solved temperature profile
        kpis_["S_" + nm]        = (L_in > 0.0) ? Kref[i] * V_in / L_in : 0.0;  // stripping factor
    }

    // ---- Profile: stage, T, x_i, y_i ----------------------------------
    UnitProfile prof;
    prof.xAxis = "stage";
    std::vector<scalar> stageAxis(N);
    for (int j = 0; j < N; ++j) stageAxis[j] = static_cast<scalar>(j + 1);
    prof.columns["stage"] = stageAxis;
    prof.columns["T_K"]   = Tprof;
    for (std::size_t i = 0; i < n; ++i)
    {
        if (L_in * x_in[i] <= 0.0 && V_in * y_in[i] <= 0.0) continue;
        const std::string& nm = thermo.comp(i).name();
        prof.columns["y_" + nm] = yprof[i];
        prof.columns["x_" + nm] = xprof[i];
    }
    profile_ = prof;

    // ---- Report --------------------------------------------------------
    if (verbosity >= 2)
    {
        std::cout << "\n========================  Stripper (Kremser)  ====================\n"
                  << "  Stages: N = " << N << "   (THEORETICAL equilibrium stages -- the case-declared hardware count)\n"
                  << "  Rich liquid  L = " << std::scientific << std::setprecision(4) << L_in
                  << " kmol/s  (top, " << std::fixed << std::setprecision(1) << T_liq << " K)\n"
                  << "  Stripping gas V = " << std::scientific << std::setprecision(4) << V_in
                  << " kmol/s  (bottom, lean, " << std::fixed << std::setprecision(1) << T_gas << " K)\n"
                  << "  V / L = " << std::setprecision(2) << (V_in / L_in)
                  << ",  P = " << std::setprecision(3) << (P / 1.0e5) << " bar\n";
        if (nonIso)
            std::cout << "  Energy balance ON: desorption is endothermic, the column cools.\n"
                      << "  T: top = " << std::setprecision(2) << T_top << " K,  bottom = "
                      << T_bot << " K  (liquid " << (T_bot - T_liq >= 0 ? "+" : "")
                      << (T_bot - T_liq) << " K)  [" << iters << " iters]\n";
        else
            std::cout << "  Isothermal (the enthalpy door cannot price a present species): T = "
                      << std::setprecision(2) << T0 << " K\n";
        std::cout << "  ------  per species in the liquid  ------\n";
        for (std::size_t i = 0; i < n; ++i)
        {
            if (L_in * x_in[i] <= 0.0) continue;
            const scalar Si = (L_in > 0.0) ? Kref[i] * V_in / L_in : 0.0;
            std::cout << "    " << std::setw(10) << thermo.comp(i).name()
                      << "   K = " << std::scientific << std::setprecision(3) << Ktop[i]
                      << " (top), " << Kbot[i] << " (bottom), " << Kref[i] << " (feed T)"
                      << "   S = " << std::fixed << std::setprecision(3) << Si;
            // The SOLVENT row's 0.0 % sits beside a Kremser S that would predict
            // ~17 % -- the 0 comes from the held-in-liquid assumption, not the
            // formula.  Say so.
            if (frac[i] <= 0.0 && Si > 0.0)
                std::cout << "   stripped = 0.0 %  (solvent -- held in the"
                             " liquid by assumption, NOT by Kremser)\n";
            else
                std::cout << "   stripped = " << std::setprecision(1)
                          << (100.0 * frac[i]) << " %\n";
        }
        std::cout << "  Assumptions: counter-current, constant L/V (dilute),\n"
                  << "               lean gas, solvent stays in the liquid.\n"
                  << (dryGas.empty() ? std::string() : "  NOTE: " + dryGas + ".\n")
                  << "==================================================================\n\n";
    }
    return 0;
}

} // namespace Choupo

namespace Choupo {

UnitAcceptance Stripper::acceptance() const { return kremserAcceptance(false); }

} // namespace Choupo
