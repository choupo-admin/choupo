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
-------------------------------------------------------------------------------
Class
    Choupo::PackedAbsorber  (implementation; see PackedAbsorber.H)
\*---------------------------------------------------------------------------*/

#include "PackedAbsorber.H"
#include "PackedSection.H"
#include "unitOperations/separation/KremserAcceptance.H"
#include "unitOperations/distillation/PackingRecord.H"
#include "unitOperations/distillation/PackingBS.H"
#include "unitOperations/distillation/PackingDelft.H"
#include "unitOperations/distillation/PackingOnda.H"
#include "unitOperations/distillation/PackingRBF.H"
#include "unitOperations/distillation/RateBasedSegment.H"
#include "unitOperations/distillation/TrayHydraulics.H"
#include "thermo/LiquidPropertyDoor.H"
#include "thermo/ThermoPackage.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/henrysLaw/HenrysLawRegistry.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

constexpr scalar kLiquidDiluteLimit = 0.10;   // Geankoplis 5ed p. 997
constexpr scalar kGasTransferLimit  = 0.50;   // the Ackermann regime (design 2.6)

struct Bed
{
    int M = 0;
    std::vector<scalar> G, L, W;         // [k*ns + s], kmol/s
    std::vector<scalar> yBar, xBar, yI, xI;
    std::vector<scalar> ae, kG, kL, ky, kx, m;   // per cell and solute
    std::vector<scalar> P;               // faces 0..M, Pa
    std::vector<scalar> dP;              // per cell, Pa/m
    std::vector<scalar> flood, hold;     // per cell
    std::vector<int>    above;           // per cell: above loading
    int passes = 0;
    int newtonIterations = 0;
    scalar residual = 0.0;
};

} // namespace

UnitAcceptance PackedAbsorber::acceptance() const { return kremserAcceptance(true); }

int PackedAbsorber::solve(const DictPtr& dict, const ThermoPackage& thermo, int verbosity)
{
    const DictPtr resolved = packingRecord::resolveUnit(dict, verbosity);
    if (!resolved) packingRecord::checkInlineRanges(dict);
    const DictPtr& use = resolved ? resolved : dict;
    const int rc = solveResolved(use, thermo, verbosity);
    if (resolved)
    {
        auto pk = resolved->subDict("operation")->subDict("packing");
        kpis_["packing_specificArea_m2_m3"] = pk->lookupScalar("specificArea");
        kpis_["packing_voidFraction"]       = pk->lookupScalar("voidFraction");
        packingRecord::transferReads(*resolved, *dict);
    }
    return rc;
}

int PackedAbsorber::solveResolved(const DictPtr& dict, const ThermoPackage& thermo,
                                  int verbosity)
{
    const std::string who = "packedAbsorber '"
        + (dict->name().empty() ? type() : dict->name()) + "': ";
    const std::size_t n = thermo.n();

    // ---- Inputs: gas (bottom), liquid (top) --------------------------------
    auto ins = dict->lookupDictList("inputStreams");
    if (ins.size() != 2)
        throw std::runtime_error(who + "expected exactly 2 input streams (gas in +"
            " liquid in); got " + std::to_string(ins.size())
            + ".  Declare  inputs ( gasName liquidName );  in flowsheetDict.");
    auto readStream = [&](const DictPtr& sd, sVector& z, scalar& F, scalar& T, scalar& P)
    {
        F = sd->lookupScalar("F", Dims::molarFlow);
        T = sd->lookupScalar("T", Dims::temperature);
        P = sd->lookupScalar("P", Dims::pressure);
        z.assign(n, 0.0);
        auto cd = sd->subDict("composition");
        scalar s = 0.0;
        for (const auto& k : cd->keys()) z[thermo.indexOf(k)] = cd->lookupScalar(k);
        for (auto v : z) s += v;
        if (s > 0.0) for (auto& v : z) v /= s;
    };
    sVector y_in(n), x_in(n);
    scalar V_in = 0, T_gas = 0, P_gas = 0, L_in = 0, T_liq = 0, P_liq = 0;
    readStream(ins[0], y_in, V_in, T_gas, P_gas);
    readStream(ins[1], x_in, L_in, T_liq, P_liq);
    if (!(V_in > 0.0)) throw std::runtime_error(who + "the gas inlet flow F must be > 0");
    if (!(L_in > 0.0)) throw std::runtime_error(who + "the liquid inlet flow F must be > 0");

    auto oper = dict->subDict("operation");
    if (oper->found("reaction") || thermo.hasReactiveEquilibrium())
        throw std::runtime_error(who + "a reaction in the bed is not in this model (the"
            " package resolves reactive equilibrium or the case declares `reaction`);"
            " the isothermal physical absorber transfers molecular solutes only.");
    if (thermo.hasEos() && !thermo.eos().isIdeal())
        throw std::runtime_error(who + "the vapour is not an ideal gas (the package declares"
            " a non-ideal equation of state); the film model here is written for an"
            " ideal-gas vapour.  Declare `fugacityModel idealGas;`.");

    // ---- Classification (the package decides, nothing typed) ---------------
    const std::string& solv = thermo.solventName();
    if (solv.empty())
        throw std::runtime_error(who + "the package declares no solvent: the liquid is the"
            " solvent of a Henry package (`equilibrium { liquid { solvent { component ..; } } }`).");
    const std::size_t iSolv = thermo.indexOf(solv);
    std::vector<std::size_t> sol;                 // transferring solutes
    for (std::size_t i = 0; i < n; ++i)
        if (thermo.comp(i).role() == "solute" && HenrysLawRegistry::has(thermo.comp(i).name(), solv)
            && (y_in[i] > 0.0 || x_in[i] > 0.0))
            sol.push_back(i);
    if (sol.empty())
        throw std::runtime_error(who + "no transferring solute: a role-solute component with a"
            " Henry pair against the solvent '" + solv + "' must be present in the gas or"
            " liquid inlet.");
    const int ns = static_cast<int>(sol.size());
    std::vector<bool> isSol(n, false);
    for (auto i : sol) isSol[i] = true;

    {
        const std::string locus = "packedAbsorber '"
            + (dict->name().empty() ? type() : dict->name()) + "'";
        checkAcceptance(*this, acceptanceInletOf(ins[0], y_in, thermo, locus, acceptance(), 0),
                        thermo, locus);
        checkAcceptance(*this, acceptanceInletOf(ins[1], x_in, thermo, locus, acceptance(), 1),
                        thermo, locus);
    }

    // ---- The two inlets' concentration limits -----------------------------
    auto refuseLiquid = [&](scalar x, std::size_t i, const char* where)
    {
        std::ostringstream o;
        o << who << "concentrated liquid: the solute " << thermo.comp(i).name()
          << " reaches the liquid mole fraction " << x << " (" << where << "), above the"
          << " dilute limit " << kLiquidDiluteLimit << " the liquid film is written for"
          << " (Geankoplis 5ed p. 997).  Raise the solvent rate, or this model does not apply.";
        throw std::runtime_error(o.str());
    };
    auto gasFraction = [&](const sVector& y)
    { scalar t = 0.0; for (auto i : sol) t += y[i]; return t; };
    if (gasFraction(y_in) > kGasTransferLimit)
    {
        std::ostringstream o;
        o << who << "the transferring species are " << gasFraction(y_in)
          << " of the gas inlet, above " << kGasTransferLimit << ": the gas-side film"
          << " (drift 1/(1-y), heat and mass analogy) is written for a gas that is mostly"
          << " carrier; the Ackermann correction is not in this model.";
        throw std::runtime_error(o.str());
    }
    for (auto i : sol)
        if (x_in[i] > kLiquidDiluteLimit) refuseLiquid(x_in[i], i, "liquid inlet");

    // ---- Packing, transport, specification --------------------------------
    auto pk = oper->subDict("packing");
    const packingRecord::PackingBlock pb = packingRecord::readBlock(*pk, who, true);
    const bool bs = pb.bs, onda = pb.onda, delft = pb.delft;
    PackingRBF::Geometry pg = pb.pg;
    PackingDelft::Geometry dg = pb.dg;
    PackingBS::Geometry bg = pb.bg;
    const PackingOnda::Geometry og = pb.og;
    const scalar Dcol = pb.Dcol, Hbed = pb.Hbed;
    const scalar A_T = 0.25 * 3.14159265358979323846 * Dcol * Dcol;

    if (!thermo.hasLiquidViscosity())
        throw std::runtime_error(who + "the packing model needs a liquid viscosity --"
            " `transport { liquid { viscosity { } } }` in the package.");
    if (!thermo.hasTransport() || !thermo.hasDiffusivity() || !thermo.hasSurfaceTension())
        throw std::runtime_error(who + "the packing model needs the gas viscosity and"
            " diffusivity and the liquid surface tension from the package (`transport {}`).");

    const std::string limit = oper->lookupWordOrDefault("limit", "none");
    if (limit != "none" && limit != "dilute")
        throw std::runtime_error(who + "`limit` is `dilute` (the check mode) or absent; read '"
            + limit + "'.");
    const bool dilute = (limit == "dilute");
    const scalar segRead = pk->lookupScalarOrDefault("segments", 40.0);
    if (!std::isfinite(segRead) || segRead != std::floor(segRead))
        throw std::runtime_error(who + "`segments` must be a whole number; read "
            + std::to_string(segRead) + ".");
    const int Mdecl = static_cast<int>(segRead);
    if (Mdecl < rateBased::minSegments || Mdecl % 2 != 0)
        throw std::runtime_error(who + "`segments` must be an even whole number of at least "
            + std::to_string(rateBased::minSegments) + " (the bed is solved on M/2 and M to"
            " estimate the discretisation error); read " + std::to_string(Mdecl) + ".");

    const scalar T0 = 0.5 * (T_gas + T_liq);

    std::vector<scalar> MW(n);
    for (std::size_t i = 0; i < n; ++i) MW[i] = thermo.comp(i).MW();
    auto MWof = [&](const sVector& z)
    { scalar s = 0.0; for (std::size_t i = 0; i < n; ++i) s += z[i] * MW[i]; return s; };

    // gas inert (everything not transferring) and liquid inert (everything not transferring)
    scalar gasInert = 0.0, liqInert = 0.0;
    sVector gasInertFlow(n, 0.0), liqInertFlow(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        if (isSol[i]) continue;
        gasInertFlow[i] = V_in * y_in[i]; gasInert += gasInertFlow[i];
        liqInertFlow[i] = L_in * x_in[i]; liqInert += liqInertFlow[i];
    }
    std::vector<scalar> gIn(ns), lIn(ns);
    for (int s = 0; s < ns; ++s) { gIn[s] = V_in * y_in[sol[s]]; lIn[s] = L_in * x_in[sol[s]]; }

    // ---- ONE bed solve at M cells (outer passes over frozen coefficients) --
    int bsAbove = 0, bsFloored = 0;
    scalar maxFlood = 0.0;
    auto solveBed = [&](int M) -> Bed
    {
        Bed bed;
        bed.M = M;
        const scalar dz = Hbed / M;
        const std::size_t N = static_cast<std::size_t>(M) * ns;
        bed.G.assign(N, 0.0); bed.L.assign(N, 0.0); bed.W.assign(N, 0.0);
        for (int k = 0; k < M; ++k)
            for (int s = 0; s < ns; ++s) { bed.G[k * ns + s] = gIn[s]; bed.L[k * ns + s] = lIn[s]; }
        bed.P.assign(M + 1, P_gas);
        bed.dP.assign(M, 0.0);
        bed.flood.assign(M, 0.0); bed.hold.assign(M, 0.0); bed.above.assign(M, 0);
        bed.ae.assign(N, 0.0); bed.kG.assign(N, 0.0); bed.kL.assign(N, 0.0);
        bed.ky.assign(N, 0.0); bed.kx.assign(N, 0.0); bed.m.assign(N, 0.0);
        bed.yBar.assign(N, 0.0); bed.xBar.assign(N, 0.0); bed.yI.assign(N, 0.0); bed.xI.assign(N, 0.0);
        std::vector<scalar> drift;
        std::vector<scalar> lastW;
        const int maxPass = 40;
        bsAbove = 0; bsFloored = 0; maxFlood = 0.0;
        packed::SectionResult sr;
        for (int pass = 0; pass < maxPass; ++pass)
        {
            // pressures from the last dP: P(M) = P_gas, going up
            for (int k = M - 1; k >= 0; --k) bed.P[k] = bed.P[k + 1] - bed.dP[k] * dz;
            bsAbove = 0;
            packed::SectionInput in;
            in.nCells = M; in.nSpecies = ns; in.gasInlet = gIn; in.liquidInlet = lIn;
            in.gasInert = gasInert; in.liquidInert = liqInert;
            in.dilute = dilute;
            in.area.assign(N, 0.0); in.ky.assign(N, 0.0); in.kx.assign(N, 0.0); in.m.assign(N, 0.0);
            std::vector<scalar> newdP(M, 0.0);
            for (int k = 0; k < M; ++k)
            {
                const scalar Pm = 0.5 * (bed.P[k] + bed.P[k + 1]);
                // cell-mean flows: the cell's inlet and outlet
                sVector gbar = gasInertFlow, lbar = liqInertFlow;
                for (int s = 0; s < ns; ++s)
                {
                    const scalar gin = (k + 1 < M) ? bed.G[(k + 1) * ns + s] : gIn[s];
                    const scalar lin = (k > 0) ? bed.L[(k - 1) * ns + s] : lIn[s];
                    gbar[sol[s]] = 0.5 * (gin + bed.G[k * ns + s]);
                    lbar[sol[s]] = 0.5 * (lin + bed.L[k * ns + s]);
                }
                scalar Gt = 0.0, Lt = 0.0;
                for (std::size_t i = 0; i < n; ++i) { Gt += gbar[i]; Lt += lbar[i]; }
                sVector yv(n), xl(n);
                for (std::size_t i = 0; i < n; ++i) { yv[i] = gbar[i] / Gt; xl[i] = lbar[i] / Lt; }
                for (auto i : sol)
                    if (xl[i] > kLiquidDiluteLimit) refuseLiquid(xl[i], i, "inside the bed");
                const scalar rhoG = thermo.density(T0, Pm, yv, DensityPhase::Vapour);
                //  DILUTE LIQUID (x_solute < 0.10, refused above): the liquid's density,
                //  viscosity, surface tension and molar mass are the SOLVENT's, asked of
                //  the property door at the solvent alone (a Henry solute has no pure-liquid
                //  volume or viscosity to mix); announced in the report.
                sVector xs(n, 0.0); xs[iSolv] = 1.0;
                const scalar rhoL = TrayHydraulics::liquidDensity(thermo, T0, Pm, xs).rho;
                const scalar MV = MWof(yv), ML = MW[iSolv];
                const sVector K = thermo.Kvec(T0, Pm, xl, yv);
                PackingRBF::State st;
                st.UGs = Gt * MV / (rhoG * A_T);
                st.ULs = Lt * ML / (rhoL * A_T);
                st.rhoG = rhoG; st.rhoL = rhoL;
                st.muG = thermo.viscosityGas(T0, yv);
                st.muL = liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity,
                                                  T0, Pm, xs).value;
                st.sigma = liquidProperty::evaluate(thermo, liquidProperty::Property::surfaceTension,
                                                    T0, Pm, xs).value;
                const scalar cG = rhoG / MV, cL = rhoL / ML;
                scalar ae0 = 0, hL0 = 0, dP0 = 0, ff0 = 0;
                for (int s = 0; s < ns; ++s)
                {
                    const std::size_t i = sol[s];
                    if (!(K[i] > 0.0) || !std::isfinite(K[i]))
                        throw std::runtime_error(who + "the K-value of " + thermo.comp(i).name()
                            + " is not finite and positive (" + std::to_string(K[i]) + ") at T = "
                            + std::to_string(T0) + " K, P = " + std::to_string(Pm * 1e-5)
                            + " bar; the Henry surface does not price it here.");
                    // D of the solute in the gas: Blanc over every other gas species present
                    scalar inv = 0.0, w = 0.0;
                    for (std::size_t j = 0; j < n; ++j)
                    {
                        if (j == i || !(yv[j] > 0.0)) continue;
                        inv += yv[j] / thermo.diffusivityGas(T0, Pm, i, j);
                        w += yv[j];
                    }
                    if (!(w > 0.0))
                        throw std::runtime_error(who + "no carrier gas to diffuse "
                            + thermo.comp(i).name() + " through.");
                    st.DG = w / inv;
                    st.DL = liquidProperty::soluteDiffusivity(thermo, T0, i, iSolv).value;
                    st.lambda = K[i] * Gt / Lt;
                    PackingBS::Result rb; PackingRBF::Result r;
                    if (bs) { rb = PackingBS::evaluate(bg, st); r = rb; }
                    else r = delft ? PackingDelft::evaluate(dg, st) : PackingRBF::evaluate(pg, st);
                    if (onda)
                    {
                        const PackingOnda::Result ro = PackingOnda::evaluate(og, st);
                        r.ae = ro.aw; r.kL = ro.kL; r.kG = ro.kG;
                    }
                    if (r.flooded)
                    {
                        std::ostringstream o;
                        if (bs)
                            o << who << "the packed bed FLOODS (Billet-Schultes: u_V = " << st.UGs
                              << " m/s >= the flooding point u_V,Fl = " << rb.uVFl
                              << " m/s; loading point " << rb.uVS << " m/s) at F = "
                              << st.UGs * std::sqrt(rhoG) << " (m/s)(kg/m3)^0.5, P = "
                              << Pm * 1.0e-5 << " bar.  Widen the column or lower the gas rate.";
                        else
                            o << who << "the packed bed FLOODS at F = " << st.UGs * std::sqrt(rhoG)
                              << " (m/s)(kg/m3)^0.5, P = " << Pm * 1.0e-5 << " bar.";
                        throw std::runtime_error(o.str());
                    }
                    const scalar ff = bs ? rb.floodFraction : r.dP / pg.dPflood;
                    if (s == 0) { ae0 = r.ae; hL0 = r.hL; dP0 = r.dP; ff0 = ff;
                                  if (bs && rb.aboveLoading) { ++bsAbove; bed.above[k] = 1; }
                                  else bed.above[k] = 0; }
                    else if (!(r.ae == ae0 && r.hL == hL0 && r.dP == dP0 && ff == ff0))
                        throw std::runtime_error(who + "INTERNAL: the hydraulics (a_e, holdup,"
                            " dP, flood fraction) differ between two solutes' correlation"
                            " evaluations: the correlation leaks a diffusivity into the"
                            " hydraulics.");
                    const std::size_t idx = static_cast<std::size_t>(k) * ns + s;
                    bed.ae[idx] = r.ae; bed.kG[idx] = r.kG; bed.kL[idx] = r.kL;
                    bed.ky[idx] = cG * r.kG; bed.kx[idx] = cL * r.kL; bed.m[idx] = K[i];
                    in.area[idx] = r.ae * A_T * dz;
                    in.ky[idx] = bed.ky[idx]; in.kx[idx] = bed.kx[idx]; in.m[idx] = K[i];
                }
                newdP[k] = dP0;
                bed.flood[k] = ff0; bed.hold[k] = hL0;
                maxFlood = std::max(maxFlood, ff0);
            }
            // gas-side drift factor, frozen per pass, from the last pass's interface
            if (!dilute)
            {
                in.drift.assign(N, 1.0);
                if (pass > 0)
                    for (int k = 0; k < M; ++k)
                    {
                        scalar yb = 0.0, yi = 0.0;
                        for (int s = 0; s < ns; ++s) { yb += bed.yBar[k * ns + s]; yi += bed.yI[k * ns + s]; }
                        const scalar yt = 0.5 * (yb + yi);
                        if (yt > kGasTransferLimit)
                            throw std::runtime_error(who + "the transferring fraction in the gas film reaches "
                                + std::to_string(yt) + " (> 0.5): the Ackermann regime, not in this model.");
                        for (int s = 0; s < ns; ++s) in.drift[k * ns + s] = 1.0 / (1.0 - yt);
                    }
            }
            sr = packed::solveSection(in);
            if (!sr.converged)
                throw std::runtime_error(who + "the section Newton did not converge: " + sr.message);
            bed.G = sr.G; bed.L = sr.L; bed.W = sr.W;
            bed.yBar = sr.yBar; bed.xBar = sr.xBar; bed.yI = sr.yI; bed.xI = sr.xI;
            bed.newtonIterations += sr.iterations;
            bed.residual = sr.residual;
            bed.passes = pass + 1;
            // convergence of the outer pass: the transfer and the pressure profile
            scalar sumW = 0.0;
            for (std::size_t q = 0; q < N; ++q) sumW += std::fabs(bed.W[q]);
            scalar dPchange = 0.0;
            for (int k = 0; k < M; ++k) dPchange = std::max(dPchange, std::fabs(newdP[k] - bed.dP[k]) * dz);
            bed.dP = newdP;
            if (pass > 0 && lastW.size() == N)
            {
                scalar d = 0.0;
                for (std::size_t q = 0; q < N; ++q) d = std::max(d, std::fabs(bed.W[q] - lastW[q]));
                const scalar scale = std::max(sumW, 1.0e-300);
                if (d / scale < 1.0e-10 && dPchange < 1.0e-6 * P_gas) break;
            }
            lastW = bed.W;
        }
        for (int k = M - 1; k >= 0; --k) bed.P[k] = bed.P[k + 1] - bed.dP[k] * dz;
        return bed;
    };

    // ---- the bed on M/2 and M; the Richardson estimate --------------------
    const Bed half = solveBed(Mdecl / 2);
    const Bed bed = solveBed(Mdecl);
    const int M = Mdecl;
    const scalar dz = Hbed / M;
    const int aboveCells = bsAbove;
    const scalar Ptop = bed.P[0];
    if (P_liq < Ptop)
        throw std::runtime_error(who + "the liquid inlet pressure " + std::to_string(P_liq * 1e-5)
            + " bar is below the pressure at the top of the bed " + std::to_string(Ptop * 1e-5)
            + " bar (the gas inlet pressure less the bed's pressure drop): the liquid cannot"
            " enter.  Pump it.");
    scalar discErr = 0.0;
    for (int s = 0; s < ns; ++s)
    {
        const scalar tr = std::fabs(gIn[s] - bed.G[s]);
        if (!(tr > 1.0e-14 * std::max(gIn[s], 1.0e-300))) continue;
        discErr = std::max(discErr, std::fabs(bed.G[s] - half.G[s]) / 3.0 / tr);
    }
    if (discErr > rateBased::maxDiscretisationError)
    {
        const int need = static_cast<int>(std::ceil(M * std::sqrt(discErr / rateBased::maxDiscretisationError))) + 1;
        std::ostringstream o;
        o << who << "the discretisation error estimate " << discErr << " (|y_out(M) - y_out(M/2)|/3"
          << " relative to the transferred amount, M = " << M << ") exceeds "
          << rateBased::maxDiscretisationError << "; declare `segments " << need + (need % 2) << ";` or more.";
        throw std::runtime_error(o.str());
    }

    // ---- the faces, the outlets: ONE value each ---------------------------
    //  The component flows of the gas leaving cell k (upward) and of the liquid
    //  leaving it (downward), summed in the package's component order: the
    //  outlet streams and the profile read THESE, so the stream table equals
    //  the profile ends to the bit.
    auto gasFlows = [&](int k)
    { sVector g = gasInertFlow; for (int s = 0; s < ns; ++s) g[sol[s]] = bed.G[static_cast<std::size_t>(k) * ns + s]; return g; };
    auto liqFlows = [&](int k)
    { sVector l = liqInertFlow; for (int s = 0; s < ns; ++s) l[sol[s]] = bed.L[static_cast<std::size_t>(k) * ns + s]; return l; };
    auto total = [&](const sVector& f) { scalar t = 0.0; for (std::size_t i = 0; i < n; ++i) t += f[i]; return t; };
    const sVector gasOut = gasFlows(0), liqOut = liqFlows(M - 1);
    const scalar V_out = total(gasOut), L_out = total(liqOut);
    sVector y_out(n), x_out(n);
    for (std::size_t i = 0; i < n; ++i) { y_out[i] = gasOut[i] / V_out; x_out[i] = liqOut[i] / L_out; }
    for (auto i : sol)
        if (x_out[i] > kLiquidDiluteLimit) refuseLiquid(x_out[i], i, "liquid outlet");

    produced_.clear();
    ProcessStream go; go.name = "gasOut"; go.F = V_out; go.T = T0; go.P = Ptop; go.z = y_out; go.vf = 1.0;
    ProcessStream lo; lo.name = "liquidOut"; lo.F = L_out; lo.T = T0; lo.P = P_gas; lo.z = x_out; lo.vf = 0.0;
    produced_.push_back(go); produced_.push_back(lo);

    // ---- profile (faces: gas leaving cell k up, liquid leaving cell k down) -
    UnitProfile prof;
    prof.xAxis = "z_m";
    std::vector<scalar> zc(M), Pc(M), ffc(M), hc(M);
    for (int k = 0; k < M; ++k) { zc[k] = (k + 0.5) * dz; Pc[k] = 0.5 * (bed.P[k] + bed.P[k + 1]);
                                  ffc[k] = bed.flood[k]; hc[k] = bed.hold[k]; }
    prof.columns["z_m"] = zc;
    prof.columns["P_Pa"] = Pc;
    prof.columns["floodFraction"] = ffc;
    prof.columns["holdup"] = hc;
    {
        std::vector<scalar> Gt(M, 0.0), Lt(M, 0.0);
        std::vector<sVector> gk(M), lk(M);
        for (int k = 0; k < M; ++k) { gk[k] = gasFlows(k); lk[k] = liqFlows(k); Gt[k] = total(gk[k]); Lt[k] = total(lk[k]); }
        prof.columns["gasFlow_kmol_s"] = Gt;
        prof.columns["liquidFlow_kmol_s"] = Lt;
        for (int s = 0; s < ns; ++s)
        {
            const std::string nm = thermo.comp(sol[s]).name();
            std::vector<scalar> y(M), x(M), yI(M), xI(M), W(M), ae(M), ky(M), kx(M), m(M);
            for (int k = 0; k < M; ++k)
            {
                const std::size_t q = static_cast<std::size_t>(k) * ns + s;
                y[k] = gk[k][sol[s]] / Gt[k]; x[k] = lk[k][sol[s]] / Lt[k];
                yI[k] = bed.yI[q]; xI[k] = bed.xI[q]; W[k] = bed.W[q];
                ae[k] = bed.ae[q]; ky[k] = bed.ky[q]; kx[k] = bed.kx[q]; m[k] = bed.m[q];
            }
            prof.columns["y_" + nm] = y;      prof.columns["x_" + nm] = x;
            prof.columns["yI_" + nm] = yI;    prof.columns["xI_" + nm] = xI;
            prof.columns["W_" + nm + "_kmol_s"] = W;
            prof.columns["ae_" + nm] = ae;
            prof.columns["ky_" + nm] = ky;    prof.columns["kx_" + nm] = kx;
            prof.columns["m_" + nm] = m;
        }
    }
    profile_ = prof;

    // ---- KPIs: closures per species, recovery, transfer units -------------
    kpis_.clear();
    kpis_["height_m"] = Hbed; kpis_["diameter_m"] = Dcol; kpis_["segments"] = M;
    kpis_["T_K"] = T0; kpis_["P_gasIn_Pa"] = P_gas; kpis_["P_gasOut_Pa"] = Ptop;
    kpis_["dP_bed_Pa"] = P_gas - Ptop;
    kpis_["V_in"] = V_in; kpis_["L_in"] = L_in; kpis_["F_gasOut"] = V_out; kpis_["F_liquidOut"] = L_out;
    kpis_["L_over_V"] = L_in / V_in;
    kpis_["cellsAboveLoading"] = aboveCells;
    kpis_["floodFraction_max"] = maxFlood;
    kpis_["discretisationError"] = discErr;
    kpis_["outerPasses"] = bed.passes;
    kpis_["sectionResidual_kmol_s"] = bed.residual;
    scalar worst = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        const scalar in = V_in * y_in[i] + L_in * x_in[i];
        const scalar out = gasOut[i] + liqOut[i];
        const scalar c = (in > 0.0) ? std::fabs(in - out) / in : std::fabs(out);
        kpis_["closure_" + thermo.comp(i).name()] = c;
        worst = std::max(worst, c);
    }
    kpis_["closure_max"] = worst;
    for (int s = 0; s < ns; ++s)
    {
        const std::string nm = thermo.comp(sol[s]).name();
        scalar absorbed = 0.0;
        for (int k = 0; k < M; ++k) absorbed -= bed.W[static_cast<std::size_t>(k) * ns + s];
        kpis_["absorbed_" + nm + "_kmol_s"] = absorbed;
        kpis_["direction_" + nm] = (absorbed > 0.0) ? 1.0 : (absorbed < 0.0 ? -1.0 : 0.0);
        if (gIn[s] > 0.0) kpis_["recovery_" + nm] = (gIn[s] - bed.G[s]) / gIn[s];
        kpis_["y_out_" + nm] = y_out[sol[s]];
        kpis_["x_out_" + nm] = x_out[sol[s]];
        // overall gas-phase transfer units N_OG = sum dy / (y - y*), H_OG = Z / N_OG
        scalar nog = 0.0;
        for (int k = 0; k < M; ++k)
        {
            const std::size_t q = static_cast<std::size_t>(k) * ns + s;
            const scalar gin = (k + 1 < M) ? bed.G[q + ns] : gIn[s];
            scalar Gtin = gasInert, Gtout = gasInert;
            for (int t = 0; t < ns; ++t)
            {
                Gtin += (k + 1 < M) ? bed.G[(k + 1) * ns + t] : gIn[t];
                Gtout += bed.G[k * ns + t];
            }
            const scalar dy = gin / Gtin - bed.G[q] / Gtout;
            const scalar drive = bed.yBar[q] - bed.m[q] * bed.xBar[q];
            if (std::fabs(drive) > 0.0) nog += dy / drive;
        }
        if (nog > 0.0) { kpis_["N_OG_" + nm] = nog; kpis_["H_OG_" + nm + "_m"] = Hbed / nog; }
    }
    if (!dilute)
    {
        // the measured departure from the linear limit at the converged coefficients
        packed::SectionInput lin;
        lin.nCells = M; lin.nSpecies = ns; lin.gasInlet = gIn; lin.liquidInlet = lIn;
        lin.gasInert = gasInert; lin.liquidInert = liqInert; lin.dilute = true;
        const std::size_t N = static_cast<std::size_t>(M) * ns;
        lin.area.assign(N, 0.0); lin.ky = bed.ky; lin.kx = bed.kx; lin.m = bed.m;
        for (int k = 0; k < M; ++k)
            for (int s = 0; s < ns; ++s)
                lin.area[k * ns + s] = bed.ae[k * ns + s] * A_T * dz;
        const packed::SectionResult lr = packed::solveSection(lin);
        for (int s = 0; s < ns; ++s)
        {
            const scalar tr = std::fabs(gIn[s] - bed.G[s]);
            if (lr.converged && tr > 0.0)
                kpis_["dilutionDefect_" + thermo.comp(sol[s]).name()] = std::fabs(lr.G[s] - bed.G[s]) / tr;
        }
    }

    //  The heat that holds the bed isothermal, on the surface the energy report
    //  prices (Q = H_out - H_in, kW; negative = removed), and, as its CHECK,
    //  the heat of absorption of each solute through the Henry leg
    //  (h_inf - h_ig) times what it absorbed.
    try
    {
        scalar Hin = V_in * thermo.H_stream_formation(T0, P_gas, 1.0, y_in)
                   + L_in * thermo.H_stream_formation(T0, P_liq, 0.0, x_in);
        scalar Hout = V_out * thermo.H_stream_formation(T0, Ptop, 1.0, y_out)
                    + L_out * thermo.H_stream_formation(T0, P_gas, 0.0, x_out);
        kpis_["Q_kW"] = (Hout - Hin);     // kmol/s x J/mol = kW
        scalar Qh = 0.0;
        for (int s = 0; s < ns; ++s)
            Qh -= kpis_["absorbed_" + thermo.comp(sol[s]).name() + "_kmol_s"]
                * (thermo.henryLegEnthalpy(sol[s], T0) - thermo.comp(sol[s]).h_pure_ig(T0));
        kpis_["Q_henryLeg_kW"] = Qh;
    }
    catch (const std::exception&) {}

    // ---- Report ------------------------------------------------------------
    if (verbosity >= 2)
    {
        std::cout << "\n=====================  Packed absorber (two films, isothermal)  ====================\n"
                  << std::fixed << std::setprecision(3)
                  << "  Bed: D = " << Dcol << " m, Z = " << Hbed << " m, " << M << " cells ("
                  << (bs ? (onda ? "Billet-Schultes hydraulics, Onda films" : "Billet-Schultes")
                         : (delft ? "Delft" : "Rocha-Bravo-Fair")) << ")\n"
                  << "  Gas in  (bottom) V = " << std::scientific << std::setprecision(4) << V_in
                  << " kmol/s, " << std::fixed << std::setprecision(2) << T_gas << " K, "
                  << P_gas * 1e-5 << " bar\n"
                  << "  Liquid in (top)  L = " << std::scientific << std::setprecision(4) << L_in
                  << " kmol/s, " << std::fixed << std::setprecision(2) << T_liq << " K\n"
                  << "  Isothermal at T = " << T0 << " K (mean of the two inlets); the heat of"
                  << " absorption is removed, not priced.\n"
                  << "  Gas-side pressure drop " << std::setprecision(1) << (P_gas - Ptop)
                  << " Pa; flood fraction max " << std::setprecision(3) << maxFlood
                  << "; cells above loading " << aboveCells << " of " << M
                  << (aboveCells > 0 ? "  (REPORTED, not refused)" : "") << "\n"
                  << "  Outer passes " << bed.passes << ", section Newton steps " << bed.newtonIterations
                  << ", discretisation error " << std::scientific << std::setprecision(2) << discErr
                  << (dilute ? "  [limit dilute: the linear check mode]" : "") << "\n";
        for (int s = 0; s < ns; ++s)
        {
            const std::string nm = thermo.comp(sol[s]).name();
            std::cout << "  " << std::setw(8) << nm << ": y_in " << std::setprecision(5) << std::scientific
                      << y_in[sol[s]] << " -> y_out " << y_out[sol[s]] << ", x_out " << x_out[sol[s]]
                      << ", " << (kpis_["direction_" + nm] > 0 ? "absorbing" : kpis_["direction_" + nm] < 0 ? "stripping" : "no transfer");
            if (kpis_.count("recovery_" + nm))
                std::cout << ", recovery " << std::fixed << std::setprecision(4) << 100.0 * kpis_["recovery_" + nm] << " %";
            if (kpis_.count("N_OG_" + nm))
                std::cout << ", N_OG " << std::setprecision(3) << kpis_["N_OG_" + nm]
                          << ", H_OG " << kpis_["H_OG_" + nm + "_m"] << " m";
            std::cout << ", closure " << std::scientific << std::setprecision(1) << kpis_["closure_" + nm] << "\n";
        }
        std::cout << "  Assumptions: plug flow both phases, solvent and carrier do not transfer,"
                  << " ideal-gas vapour, no reaction,\n               liquid density, viscosity, surface tension and molar mass are the solvent's (dilute),\n               liquid solute < 0.10 mole"
                  << " fraction, gas drift 1/(1-y) frozen per pass, K from the package's Henry surface.\n";
        if (verbosity >= 3)
        {
            const int step = std::max(1, M / 10);
            std::cout << "  profile (gas leaving the cell upward / liquid leaving it downward):\n"
                      << "     z_mid[m]   P[bar]    ";
            for (int s = 0; s < ns; ++s) std::cout << "y_" << thermo.comp(sol[s]).name() << "         x_" << thermo.comp(sol[s]).name() << "         ";
            std::cout << "\n";
            for (int k = 0; k < M; k += step)
            {
                std::cout << "   " << std::fixed << std::setprecision(3) << std::setw(9) << zc[k]
                          << "  " << std::setprecision(4) << Pc[k] * 1e-5 << "   ";
                for (int s = 0; s < ns; ++s)
                    std::cout << std::scientific << std::setprecision(4)
                              << prof.columns["y_" + thermo.comp(sol[s]).name()][k] << "  "
                              << prof.columns["x_" + thermo.comp(sol[s]).name()][k] << "  ";
                std::cout << "\n";
            }
        }
        std::cout << "====================================================================================\n\n";
    }
    (void)bsFloored;
    return 0;
}

} // namespace Choupo
