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
\*---------------------------------------------------------------------------*/

//  C566 S16: moved from DistillationColumn::solveSimultaneous (the publication region); the body
//  below is the old text with the stage vapour read from `stageVapours`.

#include "unitOperations/distillation/ColumnPublish.H"
#include "unitOperations/distillation/ColumnTrayEfficiency.H"
#include "unitOperations/distillation/DistillationColumn.H"
#include "unitOperations/distillation/ColumnInternal.H"
#include "unitOperations/distillation/ColumnDiagnosis.H"
#include "unitOperations/distillation/TrayHydraulics.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "core/Advisory.H"
#include "core/Formula.H"

#include <algorithm>
#include <cmath>
#include <functional>
#include <iomanip>
#include <iostream>
#include <limits>
#include <map>
#include <optional>
#include <stdexcept>
#include <sstream>
#include <string>
#include <vector>

namespace Choupo
{
using namespace columnInternal;

namespace columnPublish {

sVector normalisedY(const sVector& y)
{
    sVector v = y;
    scalar s = 0.0;
    for (std::size_t i = 0; i < v.size(); ++i) s += v[i];
    if (s > 0.0) for (auto& e : v) e /= s;
    return v;
}

Vapours stageVapours(const ThermoPackage& thermo, const sVector& Pstage, const sVector& T,
                     const std::vector<sVector>& x, bool splitRan, const std::vector<char>& splitIn,
                     const columnResidual::SplitCtx& splitCtx, bool murphreeMesh,
                     const std::function<void(std::vector<sVector>&)>& applyMurphree)
{
    const std::size_t N = x.size();
    const std::size_t n = thermo.n();
    Vapours v;
    v.K.assign(N, sVector());
    v.y.assign(N, sVector(n, 0.0));
    for (std::size_t j = 0; j < N; ++j)
    {
        bool okj = true;
        if (splitRan && splitIn[j])
        {
            //  the vapour is in equilibrium with liquid I (equal activities: liquid II gives the
            //  same y); K_eff = y / x_overall keeps every published `K x` the true vapour
            const sVector KI = stageVapourK(thermo, T[j], Pstage[j], splitCtx.xI[j], nullptr, &okj);
            v.K[j].assign(n, 0.0);
            for (std::size_t i = 0; i < n; ++i)
            {
                v.y[j][i] = KI[i] * splitCtx.xI[j][i];
                v.K[j][i] = KI[i] * splitCtx.xI[j][i] / x[j][i];
            }
        }
        else
        {
            v.K[j] = stageVapourK(thermo, T[j], Pstage[j], x[j], nullptr, &okj);
            for (std::size_t i = 0; i < n; ++i) v.y[j][i] = v.K[j][i] * x[j][i];
        }
        v.allOk = v.allOk && okj;
    }
    v.Keq = v.K;
    //  Under a Murphree efficiency: the EFFECTIVE vapour of the trays (the same fold the
    //  Wang-Henke path publishes).  A component absent from a stage's liquid keeps its
    //  equilibrium K and y there (y ~ 0 either way).
    //  C734 S3: the fold is the ONE tray-vapour builder's (ColumnTrayEfficiency, trayVapour).
    if (murphreeMesh)
    {
        const std::vector<sVector> yM = columnTrayEfficiency::trayVapour(v.y, x, &applyMurphree);
        for (std::size_t j = 0; j < N; ++j)
            for (std::size_t i = 0; i < n; ++i)
                if (x[j][i] > 1.0e-12)
                {
                    v.K[j][i] = yM[j][i] / x[j][i];
                    v.y[j][i] = yM[j][i];
                }
    }
    return v;
}

}   // namespace columnPublish

int DistillationColumn::publishSimultaneous(const DictPtr& dict, const ThermoPackage& thermo,
                                            int verbosity, const columnPublish::In& in)
{
    const auto& n = in.n;
    const auto& N = in.N;
    const auto& NF = in.NF;
    const auto& nDraws = in.nDraws;
    const auto& nRx = in.nRx;
    //  C765: every stage's own pressure; the condenser's streams (distillate, reflux, decanter,
    //  the top envelope) are at the TOP's, Pstage[0] (no condenser drop).
    const auto& Pstage = in.Pstage;
    const scalar Ptop = Pstage[0];
    const auto& R = in.R;
    const auto& D = in.D;
    const auto& Bf = in.Bf;
    const auto& EmvMesh = in.EmvMesh;
    const auto& EmvStage = in.EmvStage;
    const auto& kaTmin = in.kaTmin;
    const auto& kaTmax = in.kaTmax;
    const auto& mCatPerStage = in.mCatPerStage;
    const auto& bannerResid = in.bannerResid;
    const auto& splitIsoMax = in.splitIsoMax;
    const auto& splitLeverMax = in.splitLeverMax;
    const auto& splitBetaMin = in.splitBetaMin;
    const auto& splitBetaMax = in.splitBetaMax;
    const auto& murphreeMesh = in.murphreeMesh;
    const auto& partialCond = in.partialCond;
    const auto& decant = in.decant;
    const auto& fullMeshWord = in.fullMeshWord;
    const auto& reactive = in.reactive;
    const auto& kinetic = in.kinetic;
    const auto& adsorption = in.adsorption;
    const auto& kineticExpr = in.kineticExpr;
    const auto& splitRan = in.splitRan;
    const auto& bannerFull = in.bannerFull;
    const auto& evidenceFrozen = in.evidenceFrozen;
    const auto& bannerIters = in.bannerIters;
    const auto& retryHistoryMark = in.retryHistoryMark;
    const auto& splitIters = in.splitIters;
    const auto& condenser = in.condenser;
    const auto& kaForm = in.kaForm;
    const auto& nu = in.nu;
    const auto& T = in.T;
    const auto& xiFinal = in.xiFinal;
    const auto& x = in.x;
    const auto& zfeed = in.zfeed;
    const auto& V = in.V;
    const auto& L = in.L;
    const auto& Ffeed = in.Ffeed;
    const auto& Udraw = in.Udraw;
    const auto& Wdraw = in.Wdraw;
    const auto& splitIn = in.splitIn;
    const auto& splitCtx = in.splitCtx;
    const auto& feedRecords = in.feedRecords;
    const auto& extentOf = in.extentOf;
    const auto& rxStages = in.rxStages;
    const auto& feedQualityPublished = in.feedQualityPublished;
    const auto& decSpec = in.decSpec;
    const auto& decSeed = in.decSeed;
    const auto& hs = in.hs;
    const auto& operDict = in.operDict;
    const auto& applyMurphree = in.applyMurphree;
    const auto& lnKaAt = in.lnKaAt;
    const auto& rateAt = in.rateAt;
    const auto& decanterReflux = in.decanterReflux;
    struct { bool converged; int iterations; scalar residual; } res{in.resConverged, in.resIterations, in.resResidual};
    using columnPublish::normalisedY;

    //  ONE K PER STAGE for everything published below -- the profile, the
    //  distillate, the side draws, the duties and the hydraulics -- at the
    //  stage's own vapour (C169 item 2).
    //  C566 S16: ONE body for "which liquid the vapour leaves, and Murphree" (stageVapours); the
    //  published K is derived from the vapour y once, and every `K x` below reads y itself.
    const columnPublish::Vapours pv = columnPublish::stageVapours(thermo, Pstage, T, x, splitRan, splitIn,
                                                                  splitCtx, murphreeMesh, applyMurphree);
    if (!pv.allOk) announceUnconvergedVapour(dict->name());
    const std::vector<sVector>& Keq = pv.Keq;      // THE EQUILIBRIUM K (what the key choice reads)
    const std::vector<sVector>& yPub = pv.y;       // the vapour the trays send up, as published
    //  C734 S2: E_MV per tray.  The trays the map covers are stages jTop..N-1 (1-based);
    //  a vector equal on all of them is published as today's one number, word for word.
    const std::size_t trayFirst = partialCond ? 1 : 0;      // 0-based first tray of the map
    bool EmvUniform = true;
    scalar EmvMax = 0.0;                                     // read only when not uniform
    for (std::size_t j = trayFirst; j + 1 < N && j < EmvStage.size(); ++j)
    {
        EmvUniform = EmvUniform && EmvStage[j] == EmvMesh;
        EmvMax = std::max(EmvMax, EmvStage[j]);
    }
    if (murphreeMesh)
    {
        if (verbosity >= 1)
        {
            const std::size_t jTop = partialCond ? 2 : 1;
            std::cout << "  [column] Murphree vapour efficiency E_MV = ";
            if (EmvUniform) std::cout << EmvMesh;
            else
            {
                std::cout << "per tray (stage:E)";
                for (std::size_t j = trayFirst; j + 1 < N; ++j)
                    std::cout << (j == trayFirst ? " " : ", ") << (j + 1) << ":" << EmvStage[j];
            }
            std::cout << " in the MESH rows: y_j = y_{j+1} + E_MV (K_j x_j - y_{j+1})"
                         " on stages " << jTop << " to " << (N - 1) << " (REAL trays,"
                         " counted from the top); the reboiler (stage " << N << ")"
                      << (partialCond ? " and the partial condenser (stage 1) are"
                                        " equilibrium devices" : " is an equilibrium device")
                      << ".  The vapour of a tray depends on every stage below it,"
                         " so the Newton used " << in.murphreeJacobianRan << ".\n";
            if (splitRan)
                std::cout << "  [column] Murphree on a stage with two liquids: y* is the"
                             " vapour in equilibrium with BOTH liquids (equal activities,"
                             " K^I x^I = K^II x^II); the overall liquid has no K of its"
                             " own and is not used (a modelling choice).\n";
            announceMurphreeAboveOne(EmvUniform ? EmvMesh : EmvMax, verbosity);
        }
    }
    sVector xD(n);
    { scalar s = 0.0;
      for (std::size_t i = 0; i < n; ++i)
      {
          //  C732: a component no feed carries is published as exactly zero, never as the
          //  Newton's +-1e-16 round-off (a negative fraction a bubble point refuses).
          xD[i] = (decant && decSpec.isAbsent(i)) ? 0.0 : yPub[0][i];
          s += xD[i];
      }
      if (s > 0.0) for (auto& v : xD) v /= s; }

    // Profile.
    profile_ = UnitProfile{};
    profile_.xAxis = "stage";
    for (std::size_t j = 0; j < N; ++j) {
        profile_.columns["stage"].push_back(static_cast<scalar>(j + 1));
        profile_.columns["T"].push_back(T[j]);
        for (std::size_t i = 0; i < n; ++i) {
            profile_.columns["x_" + thermo.comp(i).name()].push_back(x[j][i]);
            profile_.columns["y_" + thermo.comp(i).name()].push_back(yPub[j][i]);
        }
    }
    //  C765 S1b: the pressure per stage [kPa], ONLY when the column declares a profile (a column
    //  without the block publishes exactly what it did before).
    if (in.pressureProfile)
        for (std::size_t j = 0; j < N; ++j) profile_.columns["P"].push_back(Pstage[j] * 1.0e-3);
    profile_.markers.push_back({static_cast<scalar>(NF), "feed"});
    if (splitRan)
    {
        //  What a stage with two liquids holds: beta (the lever fraction of liquid II, 0 elsewhere),
        //  and the two liquids (the overall liquid where the stage is one liquid).
        for (std::size_t j = 0; j < N; ++j)
        {
            const bool sp = splitIn[j] != 0;
            profile_.columns["beta"].push_back(sp ? splitCtx.beta[j] : 0.0);
            for (std::size_t i = 0; i < n; ++i)
            {
                profile_.columns["xI_" + thermo.comp(i).name()].push_back(sp ? splitCtx.xI[j][i] : x[j][i]);
                profile_.columns["xII_" + thermo.comp(i).name()].push_back(sp ? splitCtx.xII[j][i] : x[j][i]);
            }
        }
    }

    //  THE REACTIVE FULL MESH PUBLISHES WHAT ITS EQUILIBRIUM ROW IS MADE OF
    //  (C231): the activity coefficient of every reacting species, the
    //  ln K_a(T) the row was closed against, and the extent of each stage, so
    //  a reader (and `check_reactive_mesh`) can recompute
    //  sum nu_i ln(gamma_i x_i) - ln K_a(T) from the published numbers alone.
    if (reactive && fullMeshWord && !kinetic)
    {
        std::vector<std::vector<scalar>> gcol(n);
        std::vector<scalar> lnk(N, 0.0), xic(N, 0.0);
        for (std::size_t j = 0; j < N; ++j)
        {
            const sVector gam = thermo.activity().gamma(T[j], x[j]);
            for (std::size_t i = 0; i < n; ++i)
                if (nu[i] != 0.0) gcol[i].push_back(gam[i]);
            lnk[j] = lnKaAt(T[j]);
            if (extentOf[j] >= 0)
                xic[j] = xiFinal[static_cast<std::size_t>(extentOf[j])] * 3600.0;
        }
        for (std::size_t i = 0; i < n; ++i)
            if (nu[i] != 0.0) profile_.columns["gamma_" + thermo.comp(i).name()] = gcol[i];
        profile_.columns["lnKa"]          = lnk;
        profile_.columns["extent_kmol_h"] = xic;
    }
    //  THE KINETIC FULL MESH PUBLISHES WHAT ITS EXTENT IS MADE OF (C233): the
    //  activity coefficient and the activity a_i = gamma_i x_i of every
    //  reacting species, the rate r [mol/(g_cat s)] the law returned and the
    //  extent r x m_cat of each stage, so a reader (and `check_kinetic_mesh`)
    //  can recompute the law from T, x and gamma alone and read the activities
    //  the law was evaluated at against the range it was fitted over.
    if (reactive && fullMeshWord && kinetic)
    {
        std::vector<std::vector<scalar>> gcol(n), acol(n);
        std::vector<scalar> rcol(N, 0.0), xic(N, 0.0);
        for (std::size_t j = 0; j < N; ++j)
        {
            const sVector gam = thermo.activity().gamma(T[j], x[j]);
            for (std::size_t i = 0; i < n; ++i)
                if (nu[i] != 0.0)
                { gcol[i].push_back(gam[i]); acol[i].push_back(gam[i] * x[j][i]); }
            if (extentOf[j] >= 0)
            {
                rcol[j] = rateAt(x[j], T[j], gam);
                xic[j]  = rcol[j] * mCatPerStage / 1000.0 * 3600.0;
            }
        }
        for (std::size_t i = 0; i < n; ++i)
            if (nu[i] != 0.0)
            {
                profile_.columns["gamma_" + thermo.comp(i).name()] = gcol[i];
                profile_.columns["a_" + thermo.comp(i).name()]     = acol[i];
            }
        profile_.columns["r_mol_gcat_s"]  = rcol;
        profile_.columns["extent_kmol_h"] = xic;
    }

    if (verbosity >= 2)
    {
        std::cout << (bannerFull ? "\n=============  DistillationColumn (full MESH)  ============\n"
                                    : "\n=============  DistillationColumn (simultaneous MESH)  ============\n")
                  << "  Converged:   " << (res.converged ? "yes" : "NO")
                  << "   Newton iters: " << (bannerFull ? bannerIters : res.iterations)
                  << "   ||F|| = " << std::scientific << std::setprecision(3) << (bannerFull ? bannerResid : res.residual)
                  << (!res.converged && (bannerFull ? bannerResid : res.residual) <= 1.0e-8
                          ? "   (residual below tolerance: refused by a post-Newton check, named above)" : "")
                  << "\n\n"
                  << "  Stage-by-stage profile  (T, x_i, y_i):\n"
                  << "    stage      T [K]   ";
        for (std::size_t i = 0; i < n; ++i)
            std::cout << "  x(" << thermo.comp(i).name() << ")";
        for (std::size_t i = 0; i < n; ++i)
            std::cout << "  y(" << thermo.comp(i).name() << ")";
        std::cout << "\n";
        for (std::size_t j = 0; j < N; ++j)
        {
            std::cout << "    " << std::setw(4) << (j+1) << "    "
                      << std::fixed << std::setprecision(2) << std::setw(8) << T[j] << "  ";
            for (std::size_t i = 0; i < n; ++i)
                std::cout << " " << std::setw(7) << std::setprecision(4) << x[j][i];
            for (std::size_t i = 0; i < n; ++i)
                std::cout << " " << std::setw(7) << std::setprecision(4) << yPub[j][i];
            if (j+1 == NF) std::cout << "  <- feed";
            if (j+1 == 1)  std::cout << "  (top)";
            if (j+1 == N)  std::cout << "  (reboiler)";
            std::cout << "\n";
        }
        std::cout << "\n";
    }

    produced_.clear();
    ProcessStream dStream = makeDistillate(thermo, xD, D, Ptop, T[0], condenser);
    bool   subcooledReflux = false;
    scalar T_bubReflux = 0.0, T_Reflux = 0.0;
    //  C603 S1: SUBCOOLED REFLUX ON THE FULL MESH.  Stage 1's energy row priced the reflux
    //  at T_R; the reflux and the distillate leave the same drum, so the distillate is
    //  published at T_R too, and the condenser duty (Tcond = dStream.T below) removes the
    //  sensible heat of the whole condensate: one state for the residual, Q_c and H_D.
    //  Judged on the converged state only, as the Wang-Henke path does.
    if (fullMeshWord && operDict->found("refluxTemperature"))
    {
        const scalar T_reflux = operDict->lookupScalar("refluxTemperature", Dims::temperature);
        const scalar T_bub = dStream.T;
        if (!dStream.phasePinned)
            throw std::runtime_error("DistillationColumn '" + dict->name()
                + "': `refluxTemperature` needs the distillate's bubble point,"
                  " and it was not solved for this package (see the"
                  " [distillate] announcement).  Remove the key.");
        if (T_reflux > T_bub)
            throw std::runtime_error("DistillationColumn '" + dict->name()
                + "': refluxTemperature " + std::to_string(T_reflux)
                + " K is ABOVE the distillate's bubble point "
                + std::to_string(T_bub) + " K at the column pressure; a total"
                  " condenser cannot return a liquid hotter than that.");
        dStream.T = T_reflux;
        subcooledReflux = true;  T_bubReflux = T_bub;  T_Reflux = T_reflux;
    }
    //  THE DECANTER (C538 B4): the condensate xD is split at the decanter T; the
    //  reflux actually returned is the declared liquid, and the distillate is
    //  what is left of the condensate, a liquid at the decanter temperature.
    columnDecanter::Result decRes;
    sVector xDist = xD;
    scalar  decC  = (R + 1.0) * D;
    if (decant)
    {
        decRes = decanterReflux(xD, decC, R * D);
        //  REFUSALS ONLY ON A CONVERGED STATE (C566 S13b).  `Result::feasible` is the one test; on a
        //  solve that did not converge the iterate is not the state a declared product is judged on,
        //  so the same observation goes to the diagnosis as evidence and the run ends not converged.
        if (!decRes.feasible)
        {
            const std::string o = decSpec.other();
            std::ostringstream m;
            if (!decRes.split && decSpec.mode == columnDecanter::Spec::SplitMode::product)
            {
                const scalar wWs = (decSpec.word == "organic") ? decSeed.layers.wOrg : decSeed.layers.wAq;
                m << "DistillationColumn '" << dict->name() << "': decanter: `" << o << " { product "
                  << D * 3600.0 << " kmol/h; }` with `refluxRatio " << decSpec.Rspec << "` cannot be met: the solve ended"
                     " with a condensate that is ONE liquid, which is what a product LARGER than the " << o
                  << " layer leaves.  The reflux ratio must be at least the lever ratio of the two layers ("
                  << wWs / (1.0 - wWs) << " at the heteroazeotrope's start; there the whole " << o
                  << " layer is the product); raise `refluxRatio` above it or lower the product.";
            }
            else if (!decRes.split)
                m << "DistillationColumn '" << dict->name() << "': decanter: the condensate is"
                     " ONE liquid at " << decSpec.T << " K, so there is no layer to return:"
                     " `type decanter` with a whole-layer reflux needs a condensate inside the miscibility gap."
                     "  Use `type total`, or a lower decanter T.";
            else
            {
                //  A SPEC THAT CANNOT BE MET IS REFUSED BY NAME: the product exceeds the layer.
                const scalar wS = (decSpec.word == "organic") ? decRes.wAq : decRes.wOrg;
                m << "DistillationColumn '" << dict->name() << "': decanter: `" << o << " { product "
                  << D * 3600.0 << " kmol/h; }` is LARGER than the " << o << " layer the condensate makes ("
                  << wS * decC * 3600.0 << " kmol/h at refluxRatio " << R << "): the layer cannot supply it."
                     "  The reflux ratio must be at least the lever ratio of the layers, "
                  << (1.0 - wS) / wS << " (there the whole " << o << " layer is the product); raise"
                     " `refluxRatio` above it or lower the product.";
            }
            if (!res.converged)
            {
                const std::string ev = columnDiagnosis::decanterEvidence(dict->name(), m.str());
                std::cerr << ev;
                AdvisoryLog::instance().add("solver", "warning", "distillationColumn",
                    "column '" + dict->name() + "' did not converge; decanter evidence: " + m.str());
                return 1;
            }
            std::cerr << m.str() << "\n";
            AdvisoryLog::instance().add("model", "error", "distillationColumn", m.str());
            decanterOneLiquid_ = !decRes.split;
            return 1;
        }
        decanterR_ = R;
        decanterRnew_ = (decSpec.word == "organic") ? decRes.wOrg / decRes.wAq
                                                    : decRes.wAq / decRes.wOrg;
        for (std::size_t i = 0; i < n; ++i)
            xDist[i] = decSpec.isAbsent(i) ? 0.0                        // C732
                     : (decC * xD[i] - R * D * decRes.xReflux[i]) / D;
        dStream.z           = xDist;
        dStream.T           = decSpec.T;
        dStream.vf          = 0.0;
        dStream.phasePinned = true;
        if (verbosity >= 1)
            columnDecanter::print(thermo, decSpec, Ptop, decRes, decC, R * D, D, xDist);
    }
    if (verbosity >= 2)
    {
        //  C726: the summary prints the DRAWN streams, the rows of the stream table; the
        //  overhead vapour (top tray, T[0], xD) is named as such when it is not the product.
        std::cout << "  Products:\n"
                  << "    Distillate  D = " << std::fixed << std::setprecision(4) << (D*3600.0)
                  << " kmol/h  T = " << std::setprecision(2) << dStream.T << " K   x_D("
                  << thermo.comp(0).name() << ") = " << std::setprecision(5) << dStream.z[0] << "\n";
        if (decant || std::abs(dStream.T - T[0]) > 0.005 || std::abs(dStream.z[0] - xD[0]) > 5.0e-6)
            std::cout << "      (overhead vapour of the top tray: T = " << std::setprecision(2) << T[0]
                      << " K, y_1(" << thermo.comp(0).name() << ") = " << std::setprecision(5) << xD[0] << ")\n";
        std::cout << "    Bottoms     B = " << std::setprecision(4) << (Bf*3600.0)
                  << " kmol/h  T = " << std::setprecision(2) << T[N-1] << " K   x_B("
                  << thermo.comp(n-1).name() << ") = " << std::setprecision(5) << x[N-1][n-1] << "\n"
                  << "==================================================================\n\n";
    }
    produced_.push_back(dStream);
    ProcessStream bStream;
    bStream.name = "bottoms"; bStream.F = Bf; bStream.T = T[N-1]; bStream.P = Pstage[N-1];
    bStream.z = x[N-1]; bStream.vf = 0.0;
    bStream.phasePinned = true;          // equilibrium stage -- see makeDistillate
    produced_.push_back(bStream);
    // side draws (in stage order): a liquid draw leaves at x[j], a vapour draw at y[j].
    for (std::size_t j = 0; j < N; ++j)
    {
        if (Udraw[j] > 0.0)
        {
            ProcessStream s; s.name = "liquidDraw_" + std::to_string(j + 1);
            s.F = Udraw[j]; s.T = T[j]; s.P = Pstage[j]; s.z = x[j]; s.vf = 0.0;
            produced_.push_back(s);
        }
        if (Wdraw[j] > 0.0)
        {
            const auto& yK = yPub[j];
            sVector yj(n, 0.0); scalar sy = 0.0;
            for (std::size_t i = 0; i < n; ++i) { yj[i] = yK[i]; sy += yj[i]; }
            if (sy > 0.0) for (auto& v : yj) v /= sy;
            ProcessStream s; s.name = "vaporDraw_" + std::to_string(j + 1);
            s.F = Wdraw[j]; s.T = T[j]; s.P = Pstage[j]; s.z = yj; s.vf = 1.0;
            produced_.push_back(s);
        }
    }

    kpis_.clear();
    //  one number when the trays share it; a profile is not one number (C734 S2)
    if (murphreeMesh && EmvUniform) kpis_["murphreeEfficiency"] = EmvMesh;
    for (const auto& pf : feedQualityPublished)
    {
        kpis_["feed_" + pf.first + "_q"]          = pf.second.q;
        kpis_["feed_" + pf.first + "_T_dew"]      = pf.second.Tdew;
        kpis_["feed_" + pf.first + "_T_bubble"]   = pf.second.Tbubble;
    }
    kpis_["nStages"]    = static_cast<scalar>(N);
    kpis_["feedStage"]  = static_cast<scalar>(NF);
    kpis_["R"]          = R;
    kpis_["D"]          = D;
    //  WHERE THE PUBLISHED CONVERGENCE HISTORY CHANGES RUN: when the answer is the
    //  retry's, the history holds the first attempt's trace and then the retry's,
    //  and this is the index of the retry's first entry (absent without a rescue).
    if (retryHistoryMark >= 0 && !evidenceFrozen)
        kpis_["retryHistoryStartsAt"] = static_cast<scalar>(retryHistoryMark);
    kpis_["B"]          = Bf;
    kpis_["T_top"]      = T[0];
    //  The DECLARED condenser kind, published for the sizer (C589 S1): present (1) only for `partial`.
    if (condenser == CondenserType::partial) kpis_["condenserPartial"] = 1.0;
    kpis_["T_bottom"]   = T[N-1];
    if (in.pressureProfile)
    {
        kpis_["P_top_bar"]    = Pstage[0] * 1.0e-5;
        kpis_["P_bottom_bar"] = Pstage[N-1] * 1.0e-5;
        if (verbosity >= 1)
            std::cout << "  [pressure] pressureProfile: stage 1 at " << std::setprecision(8) << Pstage[0] * 1.0e-3
                      << " kPa, the reboiler (stage " << N << ") at " << Pstage[N-1] * 1.0e-3 << " kPa = "
                      << Pstage[N-1] * 1.0e-5 << " bar (column drop " << (Pstage[N-1] - Pstage[0]) * 1.0e-3
                      << " kPa); the distillate leaves at stage 1's pressure (no condenser drop)\n"
                      << std::setprecision(6);
    }
    publishKeyKpis(kpis_, thermo, operDict, dict->name(), xD, x[N-1], Keq, &keyNames_);
    kpis_["iterations"] = static_cast<scalar>(res.iterations);
    if (splitRan)
    {
        //  TWO LIQUIDS ON STAGES (C538 P3a): what the logic gates read.  Absent on a column
        //  with no split stage, so `liquidPhases two;` on a stable column moves no published number.
        scalar nSplit = 0.0, demix = 0.0;
        for (std::size_t j = 0; j < N; ++j)
            if (splitIn[j])
            {
                nSplit += 1.0;
                const scalar hSplit = (1.0 - splitCtx.beta[j]) * hs.hLat(splitCtx.xI[j], T[j], Pstage[j])
                                    + splitCtx.beta[j] * hs.hLat(splitCtx.xII[j], T[j], Pstage[j]);
                demix += L[j] * (hSplit - hs.hLat(x[j], T[j], Pstage[j]));
            }
        kpis_["stagesTwoLiquids"]      = nSplit;
        kpis_["twoLiquidIterations"]   = static_cast<scalar>(splitIters);
        kpis_["splitIsoActivityMax"]   = splitIsoMax;
        kpis_["splitLeverMax"]         = splitLeverMax;
        kpis_["splitBetaMin"]          = splitBetaMin;
        kpis_["splitBetaMax"]          = splitBetaMax;
        kpis_["demixingHeat_kW"]       = demix;
    }

    // Reactive distillation: total extent + conversion of the limiting reactant.
    if (reactive)
    {
        if (kaForm == KaForm::formula && kaTmax > kaTmin)
        {
            scalar lo = 1e9, hi = 0.0;
            for (std::size_t k = 0; k < nRx; ++k)
            { lo = std::min(lo, T[rxStages[k]]); hi = std::max(hi, T[rxStages[k]]); }
            if (lo < kaTmin || hi > kaTmax)
            {
                const std::string msg = "column '" + dict->name() + "': the"
                    " declared ln K_a(T) is valid over " + std::to_string(kaTmin)
                    + "-" + std::to_string(kaTmax) + " K (the range it was"
                    " measured over) and the reactive stages run at "
                    + std::to_string(lo) + "-" + std::to_string(hi)
                    + " K: K_a is EXTRAPOLATED there.";
                if (AdvisoryLog::instance().addAnnouncedOnce(
                        "ka-extrapolated:" + dict->name(), "approximation",
                        "warning", "distillationColumn '" + dict->name() + "' K_a(T)", msg))
                    std::cerr << "  [reaction] " << msg << "\n";
            }
        }
        scalar extentTot = 0.0;
        for (std::size_t k = 0; k < nRx; ++k)
        {
            const std::size_t j = rxStages[k];
            if (kinetic)                                   // recompute from the converged profile
                extentTot += rateAt(x[j], T[j], thermo.activity().gamma(T[j], x[j]))
                             * mCatPerStage / 1000.0;
            else
                extentTot += xiFinal[k];
        }
        // limiting reactant = the fed reactant (nu<0) with the least feed.
        std::size_t iLim = n; scalar fedLim = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            if (nu[i] >= 0.0) continue;
            scalar fed = 0.0;
            for (std::size_t j = 0; j < N; ++j) fed += Ffeed[j] * zfeed[j][i];
            if (iLim == n || fed < fedLim) { iLim = i; fedLim = fed; }
        }
        const scalar consumed = (iLim < n) ? -nu[iLim] * extentTot : 0.0;
        kpis_["reactionExtent"]   = extentTot;                       // kmol/s
        kpis_["conversion"]       = (fedLim > 0.0) ? consumed / fedLim : 0.0;
        if (verbosity >= 2 && iLim < n)
            std::cout << "  Reaction: Σξ = " << std::scientific << std::setprecision(3)
                      << (extentTot*3600.0) << " kmol/h,  conversion of "
                      << thermo.comp(iLim).name() << " = " << std::fixed
                      << std::setprecision(1) << (100.0 * consumed / std::max(fedLim,1e-30))
                      << " %  ("
                      << (kinetic ? (kineticExpr ? "expression kinetics (the case's own law)"
                                                 : adsorption ? "adsorption (LHHW) kinetics"
                                                : "pseudo-homogeneous kinetics")
                                  : "equilibrium")
                      << ", " << nRx << " reactive stages)\n";
    }

    // Energy items [kW] (see the Wang-Henke path): the condenser's own duty,
    // the reboiler closes the column energy balance.
    {
        //  Under the full MESH the traffic V, L is the solver's own and a TOTAL
        //  condenser's reflux entered stage 1 at the condensate's bubble
        //  point, so the duty is that envelope exactly and Q_reboiler then
        //  equals the reboiler's own balance.  Under CMO the traffic is
        //  (R+1) D, and the condensate leaves at the same bubble point.
        const bool fullMesh = fullMeshWord;
        CondenserTop top;
        top.D = D;  top.yD = xD;  top.T1 = T[0];
        top.Tcond = dStream.T;                  // the condensate's bubble point
        top.Vtop  = fullMesh ? V[0] : (R + 1.0) * D;
        const scalar Hdist = distillateEnthalpy(dStream, hs, thermo);
        if (!partialCond && !dStream.phasePinned)
        {
            top.distillateCarried = true;
            top.Hdist = Hdist;
        }
        if (decant)
        {
            top.decanter = true;  top.Lr = R * D;
            top.xR = decRes.xReflux;  top.xDist = xDist;
            if (decSpec.byParts())
            {
                top.decParts = true;  top.aW = decRes.aW;
                top.xW = (decSpec.word == "organic") ? decRes.xOrg : decRes.xAq;
                top.xS = (decSpec.word == "organic") ? decRes.xAq  : decRes.xOrg;
            }
        }
        if (partialCond)
        {
            top.Vin = V[1];
            top.y2  = normalisedY(yPub[1]);
            top.T2  = T[1];
            top.L1  = L[0];
            top.x1  = x[0];
        }
        const scalar Q_cond = condenserDuty(hs, condenser, top);
        //  C603 S2: THE SUBCOOLED REFLUX, SPLIT FROM INDEPENDENT TERMS.  Condensing: the
        //  solver's own top vapour V_1 down to the condensate's bubble point; subcooling:
        //  the whole condensate (R+1) D from the bubble point to T_R.  Their sum is
        //  Q_condenser (the envelope above, V_1 [hV - hL(T_R)]); the difference is
        //  printed, and is zero exactly when the solver's V_1 equals (R+1) D.
        if (subcooledReflux)
        {
            const scalar Qcnd = -top.Vtop * (hs.hV(xD, T[0]) - hs.hL(xD, T_bubReflux));
            const scalar Qsub = -(R + 1.0) * D * (hs.hL(xD, T_bubReflux) - hs.hL(xD, T_Reflux));
            const scalar phi  = (R * D > 0.0) ? L[0] / (R * D) - 1.0 : 0.0;
            kpis_["refluxSubcooling_K"]        = T_bubReflux - T_Reflux;
            kpis_["Q_condenserCondensing_kW"]  = Qcnd;
            kpis_["Q_condenserSubcooling_kW"]  = Qsub;
            kpis_["refluxInternalToExternal"]  = 1.0 + phi;
            if (verbosity >= 1)
                std::cout << std::setprecision(6)
                          << "  [subcooled reflux] fullMESH: T_R = " << T_Reflux << " K, "
                          << (T_bubReflux - T_Reflux) << " K below the bubble point "
                          << T_bubReflux << " K, inside stage 1's energy row (no phi loop);"
                             " internal/external reflux L_1/(R D) = " << 1.0 + phi
                          << " (phi = " << phi << ").\n"
                          << "  [subcooled reflux] condenser duty: condensing " << Qcnd
                          << " kW + subcooling " << Qsub << " kW = " << Qcnd + Qsub
                          << " kW against Q_condenser " << Q_cond << " kW; difference "
                          << Qcnd + Qsub - Q_cond << " kW.\n";
        }
        auto H = [&](scalar Fx, scalar Tx, scalar vfx, const sVector& zx, scalar Px) {
            return Fx * hs.hQualityAt(vfx, zx, Tx, Px);       // C765: at the stream's stage
        };
        // products out (distillate + bottoms + every side draw) minus feeds in.
        //  The DISTILLATE at the temperature this column PUBLISHES it at --
        //  `makeDistillate`'s bubble point, not the top tray's dew point.  See
        //  the twin comment on the Wang-Henke duty block; one defect, two
        //  transcriptions, and a fix applied to either alone would have been
        //  right on half the corpus.
        scalar Hout = Hdist + H(Bf, T[N-1], 0.0, x[N-1], Pstage[N-1]);
        for (std::size_t j = 0; j < N; ++j)
        {
            if (Udraw[j] > 0.0) Hout += H(Udraw[j], T[j], 0.0, x[j], Pstage[j]);
            if (Wdraw[j] > 0.0)
            {
                const auto& yK = yPub[j];
                sVector yj(n, 0.0); scalar sy = 0.0;
                for (std::size_t i = 0; i < n; ++i) { yj[i] = yK[i]; sy += yj[i]; }
                if (sy > 0.0) for (auto& v : yj) v /= sy;
                Hout += H(Wdraw[j], T[j], 1.0, yj, Pstage[j]);
            }
        }
        scalar Hin = 0.0;
        //  FEED BY FEED (C131 review): a feed RESOLVED from its stream (both
        //  branches) is priced at its own resolution -- the equilibrium
        //  compositions when it splits, the rule `reporting/BalanceMath.H`
        //  prices the same stream by -- and an inline feed at its declared q.
        //  Two feeds on one stage are two terms, never one blend at a merged
        //  composition and a molar-average temperature.
        for (const auto& r : feedRecords)
        {
            if (r.F <= 0.0) continue;
            if (r.state)
                Hin += feedEnthalpy(*r.state, r.F, r.T, r.P > 0.0 ? r.P : Pstage[r.j], r.z, thermo, hs);
            else
                Hin += H(r.F, r.T, 1.0 - r.q, r.z, Pstage[r.j]);
        }
        const scalar dH = Hout - Hin;
        //  decanter-split: the heat that warms a return from the decanter T to its `returnT`
        //  is a NAMED duty, apart from the condenser's.
        scalar Q_refluxHeater = 0.0;
        if (decant && decSpec.hasReturnT)
        {
            Q_refluxHeater = top.Lr * (
                  top.aW * (hs.hL(top.xW, decSpec.returnTWhole) - hs.hL(top.xW, decSpec.T))
                + (1.0 - top.aW) * (hs.hL(top.xS, decSpec.returnTSplit) - hs.hL(top.xS, decSpec.T)));
            kpis_["Q_refluxHeater_kW"] = Q_refluxHeater;
            //  the heater's hot end: the warmer of the two returns (what its utility must exceed)
            kpis_["T_refluxHeater"] = std::max(decSpec.returnTWhole, decSpec.returnTSplit);
            if (verbosity >= 1)
                std::cout << "  [decanter] return heater: " << std::setprecision(6) << Q_refluxHeater
                          << " kW warms the return from " << decSpec.T << " K (" << decSpec.word << " layer to "
                          << decSpec.returnTWhole << " K, " << decSpec.other() << " recycle to "
                          << decSpec.returnTSplit << " K); a duty of its own, `Q_refluxHeater_kW`.\n";
        }
        if (decant && decRes.split)
            columnDecanter::announceRefluxBoundary(dict->name(), thermo, decSpec, Ptop / 1.0e5, T[0], decRes.xReflux, verbosity);
        //  THE REBOILER CLOSES THE COLUMN: one expression, read by the KPI and by the closure below.
        //  C1016: the heat declared on the stages is not the reboiler's; its sum has one home
        //  (columnStageExchange::otherDuties_kW).  Nothing declared: the same double as before.
        scalar Q_reb = decant && decSpec.hasReturnT ? dH - Q_cond - Q_refluxHeater : dH - Q_cond;
        if (in.exchange) Q_reb -= columnStageExchange::otherDuties_kW(*in.exchange);
        kpis_["Q_condenser_kW"] = Q_cond;
        kpis_["Q_reboiler_kW"]  = Q_reb;
        std::vector<columnStageExchange::StageExchange> exchanged;     // per stage, as the rows took it
        if (in.exchange)
        {
            exchanged = columnStageExchange::record(*in.exchange, 1.0, N);
            parts_.parts.clear();              // a recovery search publishes more than once
            for (const auto& s : in.exchange->heat)
            {
                kpis_[columnStageExchange::kpiOf(s)]     = s.duty_kW;
                kpis_[columnStageExchange::tempKpiOf(s)] = T[s.j];
                ColumnPart p;
                p.kind = "stageExchanger";  p.tag = s.name;
                p.dutyKpi = columnStageExchange::kpiOf(s);
                p.tempKpi = columnStageExchange::tempKpiOf(s);
                p.stage   = static_cast<int>(s.j) + 1;
                parts_.parts.push_back(std::move(p));      // solve() keeps them beside the condenser's graph
                if (verbosity >= 1)
                {
                    std::ostringstream m;                      // leave std::cout's format as found
                    m << std::setprecision(6) << "  [stage heat] " << s.name << ": " << s.duty_kW << " kW "
                      << (s.duty_kW < 0.0 ? "(removed from" : "(added to") << " stage " << s.j + 1 << ", at "
                      << T[s.j] << " K), inside that stage's energy balance.\n";
                    std::cout << m.str();
                }
            }
            //  EVERY INTERIOR STAGE'S HEAT, READ BACK from the solved state: what leaves the stage minus
            //  what enters it, on the published vapour and the duty's own enthalpies.  It must be the
            //  declared duty where one is declared and zero elsewhere (`check_column_stage_heat`).  Stage 1
            //  and the reboiler have their own duties and read NaN here.
            const auto hLst = [&](std::size_t j) {
                return splitRan && splitIn[j]
                    ? (1.0 - splitCtx.beta[j]) * hs.hLat(splitCtx.xI[j], T[j], Pstage[j])
                      + splitCtx.beta[j] * hs.hLat(splitCtx.xII[j], T[j], Pstage[j])
                    : hs.hLat(x[j], T[j], Pstage[j]);
            };
            std::vector<scalar> Qst(N, std::numeric_limits<scalar>::quiet_NaN()), Vk(N), Lk(N);
            for (std::size_t j = 0; j < N; ++j) { Vk[j] = V[j] * 3600.0;  Lk[j] = L[j] * 3600.0; }
            for (std::size_t j = 1; j + 1 < N; ++j)
            {
                scalar hIn = L[j-1] * hLst(j-1)
                           + V[j+1] * hs.hVat(normalisedY(yPub[j+1]), T[j+1], Pstage[j+1]);
                for (const auto& r : feedRecords)
                {
                    scalar Fj = (r.split.empty() && r.j == j) ? r.F : 0.0;
                    for (const auto& [js, phi] : r.split) if (js == j) Fj += phi * r.F;
                    if (Fj <= 0.0) continue;
                    hIn += r.state
                        ? feedEnthalpy(*r.state, Fj, r.T, r.P > 0.0 ? r.P : Pstage[j], r.z, thermo, hs)
                        : Fj * hs.hQualityAt(1.0 - r.q, r.z, r.T, Pstage[j]);
                }
                if (in.refluxShare) hIn += (*in.refluxShare)[j] * R * D * hs.hL(xD, dStream.T);
                Qst[j] = (L[j] + Udraw[j]) * hLst(j)
                       + (V[j] + Wdraw[j]) * hs.hVat(normalisedY(yPub[j]), T[j], Pstage[j]) - hIn;
            }
            profile_.columns["V_kmol_h"]   = Vk;
            profile_.columns["L_kmol_h"]   = Lk;
            profile_.columns["Q_stage_kW"] = Qst;
        }
        //  THE TOP'S INTERNAL STREAMS (C589): the numbers this site holds,
        //  handed to the one helper; the sizer and the layout read the result.
        {
            ColumnTopStates ts;
            ts.variant = partialCond ? "partial" : (decant ? "decanter" : "total");
            ts.P = Ptop;  ts.D = D;  ts.R = R;  ts.xD = xD;
            ts.Vtop = top.Vtop;  ts.T1 = T[0];  ts.Tcond = dStream.T;
            if (partialCond)
            {
                ts.Vin = V[1];  ts.y2 = top.y2;  ts.T2 = T[1];
                ts.L1 = L[0];   ts.x1 = x[0];
            }
            if (decant)
            {
                ts.decC = decC;  ts.Tdec = decSpec.T;  ts.wOrg = decRes.wOrg;
                ts.split = decRes.split;  ts.xOrg = decRes.xOrg;
                ts.xReflux = decRes.xReflux;
                if (decSpec.hasReturnT)
                {
                    ts.hasReturn = true;  ts.aW = top.aW;
                    ts.TWhole = decSpec.returnTWhole;  ts.TSplit = decSpec.returnTSplit;
                    ts.Q_heater_kW = Q_refluxHeater;  ts.xW = top.xW;  ts.xS = top.xS;
                }
            }
            publishColumnTop(parts_, ts);
        }
        //  BOIL-UP, READ FROM THE SOLVED STAGE TRAFFIC: V leaving stage N and
        //  its ratio to the bottoms stream.
        kpis_["V_boilup_kmol_h"] = V[N-1] * 3600.0;
        kpis_["boilupRatio"]     = (Bf > 0.0) ? V[N-1] / Bf : 0.0;
        if (decant)
        {
            kpis_["decanterT_K"]        = decSpec.T;
            kpis_["decanterSplit"]      = decRes.split ? 1.0 : 0.0;
            kpis_["decanterLLclosure"]  = columnDecanter::closure(thermo, decSpec, decRes);
            kpis_["decanterOrganicFraction"] = decRes.wOrg;
            kpis_["decanterRefluxRatio"]     = R;
            //  the decanter's flows, as the column solved them (kmol/h): condensate (R+1) D,
            //  the returned layer R D, the drawn layer D; the GUI draws these, never derives them.
            kpis_["decanterCondensate_kmol_h"] = decC * 3600.0;
            kpis_["decanterReflux_kmol_h"]     = R * D * 3600.0;
            kpis_["decanterDraw_kmol_h"]       = D * 3600.0;
            scalar lev = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                const std::string c = thermo.comp(i).name();
                kpis_["decanterY1_" + c]  = xD[i];
                kpis_["decanterXorg_" + c] = decRes.xOrg[i];
                kpis_["decanterXaq_" + c]  = decRes.xAq[i];
                kpis_["decanterXreflux_" + c] = decRes.xReflux[i];   // the returned liquid
                kpis_["decanterXdraw_" + c]   = (decC * xD[i] - R * D * decRes.xReflux[i]) / D;   // the drawn liquid
                lev = std::max(lev, std::abs(xD[i] - decRes.wOrg*decRes.xOrg[i] - decRes.wAq*decRes.xAq[i]));
            }
            kpis_["decanterLeverResidual"] = lev;
        }

        //  THE PLUG IS NOT EVIDENCE (C174): the reboiler's own envelope on
        //  the solver's stage traffic, feed by feed on its stage priced by
        //  the ONE home the stage rows and the duty use (`feedEnthalpy`).
        //  Under the full MESH the bottoms row is L_N = B, so the envelope's
        //  liquid out IS the bottoms; under CMO B is the overall balance's.
        {
            std::optional<scalar> Q_own;
            scalar terms = 0.0;
            if (N >= 2)
            {
                const std::size_t r = N - 1;
                const sVector yN = normalisedY(yPub[r]);
                //  C765: the reboiler's streams at P_N; the sump liquid L_{N-1} from the bottom tray at ITS P.
                const scalar hVN = V[r]  * hs.hVat(yN, T[r], Pstage[r]);
                const scalar hBN = Bf    * hs.hLat(x[r], T[r], Pstage[r]);
                const scalar hLN = L[r-1] * hs.hLat(x[r-1], T[r-1], Pstage[r-1]);
                scalar hDr = 0.0;
                if (Udraw[r] > 0.0) hDr += Udraw[r] * hs.hLat(x[r], T[r], Pstage[r]);
                if (Wdraw[r] > 0.0) hDr += Wdraw[r] * hs.hVat(yN, T[r], Pstage[r]);
                scalar hFr = 0.0;
                for (const auto& fr : feedRecords)
                {
                    if (fr.j != r || fr.F <= 0.0) continue;
                    hFr += fr.state
                        ? feedEnthalpy(*fr.state, fr.F, fr.T, fr.P > 0.0 ? fr.P : Pstage[r], fr.z, thermo, hs)
                        : fr.F * hs.hQualityAt(1.0 - fr.q, fr.z, fr.T, Pstage[r]);
                }
                Q_own = hVN + hBN + hDr - hLN - hFr;
                terms = std::abs(hVN) + std::abs(hBN) + std::abs(hDr)
                      + std::abs(hLN) + std::abs(hFr);
            }
            closures_.clear();
            closures_.push_back(reboilerClosure(Q_reb, Q_own, fullMesh,
                                                terms,
                                                "a column of fewer than two stages"));
            if (in.exchange)
                closures_.back().rule = "Q_reboiler = dH(streams) - Q_condenser - the declared stage duties:"
                                        " the column's whole first law, closed by the reboiler";
            if (Q_own) kpis_["Q_reboiler_ownEnvelope_kW"] = *Q_own;
            //  THE BOTTOM'S INTERNAL STREAMS (C589 slice 3a): only where the
            //  reboiler stage has no feed and no draw of its own, so that
            //  sumpLiquid = boilup + bottoms is the envelope; otherwise none.
            if (N >= 2)
            {
                bool extra = Udraw[N-1] > 0.0 || Wdraw[N-1] > 0.0;
                for (const auto& fr : feedRecords)
                    if (fr.j == N - 1 && fr.F > 0.0) extra = true;
                if (!extra)
                {
                    ColumnBottomStates bs;
                    bs.Psump = Pstage[N-2];  bs.Pboil = Pstage[N-1];  bs.Lsump = L[N-2];  bs.Tsump = T[N-2];  bs.xsump = x[N-2];
                    bs.Vb = V[N-1];  bs.Tb = T[N-1];
                    bs.yb = normalisedY(yPub[N-1]);
                    bs.Q_env_kW = Q_own;
                    publishColumnBottom(parts_, bs);
                }
            }
        }
        if (splitRan)
        {
            //  THE TWO-LIQUID ENERGY CLOSURE, NAMED (rule 4b, C538 P3a).  Each split stage's liquid
            //  is priced as the lever-weighted enthalpy of its two liquids (the heat of demixing is
            //  inside it).  Under the full MESH the stage energy rows were solved with that price;
            //  here the same rows are re-read from the PUBLISHED profile (x, T, V, L, beta, xI, xII,
            //  the vapour of K_eff) and must close to the row tolerance.  Under CMO no stage energy
            //  row exists (the approximation it declares): the demixing heat the one-liquid price
            //  would have missed is published, and the closure over the column stays the plug's.
            ClosureVariable c;
            c.balance  = "energy";
            c.variable = "stageEnergyTwoLiquid_kW";
            c.rule     = "the stage energy balance of every split stage, its liquid priced as (1-beta) h(xI) + beta h(xII)";
            c.blindTo  = "a wrong split (the equal-activity rows are held by the logic gates, not by this balance)";
            if (!fullMesh)
                c.note = "CMO solves no stage energy balance; the demixing heat of the split stages (the"
                         " enthalpy a one-liquid price would have missed) is published as demixingHeat_kW";
            else
            {
                const auto hLsp = [&](std::size_t j) {
                    return splitIn[j]
                        ? (1.0 - splitCtx.beta[j]) * hs.hLat(splitCtx.xI[j], T[j], Pstage[j])
                          + splitCtx.beta[j] * hs.hLat(splitCtx.xII[j], T[j], Pstage[j])
                        : hs.hLat(x[j], T[j], Pstage[j]);
                };
                scalar worst = 0.0, terms = 0.0;
                for (std::size_t j = 1; j + 1 < N; ++j)
                {
                    if (!splitIn[j] && !splitIn[j-1] && !(j + 1 < N && splitIn[j+1])) continue;
                    scalar hf = 0.0;
                    for (const auto& fr : feedRecords)
                        if (fr.j == j && fr.F > 0.0)
                            hf += fr.state ? feedEnthalpy(*fr.state, fr.F, fr.T, fr.P > 0.0 ? fr.P : Pstage[j], fr.z, thermo, hs)
                                           : fr.F * hs.hQualityAt(1.0 - fr.q, fr.z, fr.T, Pstage[j]);
                    const sVector yj = normalisedY(yPub[j]);
                    const sVector yp = normalisedY(yPub[j+1]);
                    const scalar a = L[j-1] * hLsp(j-1), b = V[j+1] * hs.hVat(yp, T[j+1], Pstage[j+1]);
                    const scalar d = (L[j] + Udraw[j]) * hLsp(j), e = (V[j] + Wdraw[j]) * hs.hVat(yj, T[j], Pstage[j]);
                    const scalar q = exchanged.empty() ? 0.0 : exchanged[j].Q;      // C1016
                    worst = std::max(worst, std::abs(q == 0.0 ? a + b + hf - d - e : a + b + hf + q - d - e));
                    terms = std::max(terms, std::abs(a) + std::abs(b) + std::abs(hf) + std::abs(d) + std::abs(e));
                }
                c.check      = "the stage energy rows re-read from the published profile with the two-liquid price";
                c.hasCheck   = true;
                c.checkValue = worst;
                c.gap        = worst;
                c.tolerance  = 1.0e-5 + 1.0e-8 * terms;
                c.mustAgree  = true;
                c.verified   = std::abs(c.gap) <= c.tolerance;
                if (!c.verified)
                    c.note = "a split stage's energy row does not close on the published two-liquid profile";
            }
            closures_.push_back(c);
        }
        kpis_["nFeeds"]         = static_cast<scalar>(
            std::count_if(Ffeed.begin(), Ffeed.end(), [](scalar v){ return v > 0.0; }));
        kpis_["nSideDraws"]     = static_cast<scalar>(nDraws);
    }

    // ---- PER-TRAY CHEMISTRY, when the package resolves one --------------
    //  A reacting column's profile is incomplete without it.  The whole
    //  reason the separation and the speciation are the same problem is
    //  that ammonia's volatility follows the pH -- and a profile that
    //  prints x, y and T and NOT the pH shows the consequence while hiding
    //  the cause.  A student cannot check the mechanism they were taught.
    //
    //  This is a REPORT, and it costs one reactive flash per stage, ONCE,
    //  after convergence -- not one per residual.  It is computed on the
    //  same composition the stage's own K-value was: the tray liquid at the
    //  tray's (T, P).  The unit implements no chemistry (the ratified
    //  contract): it asks the package to equilibrate and reads back what
    //  the package resolved.
    //
    //  A stage whose chemistry cannot be resolved leaves NaN in its row
    //  rather than a plausible zero -- an unsolved pH is not pH 0, and a
    //  column that quietly printed one would be lying in the one place
    //  this report exists to tell the truth.
    //
    //  SPECIATED AS A LIQUID, not flashed (2026-08-23).  The first version
    //  ran the full two-phase equilibrate on each tray liquid -- but a
    //  converged tray liquid sits EXACTLY at its bubble point (the MESH's
    //  own residual pins sum y = 1 there), which is the two-phase Newton's
    //  degenerate corner: V/F = 0 on the boundary.  On stripper01 at reflux
    //  0.5 it stalled on five trays of eight and this report printed NaN
    //  for chemistry the package resolves without difficulty -- the
    //  question was merely posed to the wrong tool.  The report wants the
    //  LIQUID's speciation, and speciateReactiveAsLiquid asks exactly that
    //  (no phase split posed at all).  NaN still stands for a tray whose
    //  SPECIATION fails, which is what it was meant for.
    if (thermo.hasReactiveEquilibrium())
    {
        std::vector<scalar> pHcol(N, std::numeric_limits<scalar>::quiet_NaN());
        std::map<std::string, std::vector<scalar>> mSpecies;
        scalar Iany = 0.0;
        std::vector<scalar> Icol(N, std::numeric_limits<scalar>::quiet_NaN());
        for (std::size_t j = 0; j < N; ++j)
        {
            try
            {
                const auto sr = thermo.speciateReactiveAsLiquid(T[j], x[j]);
                pHcol[j] = sr.pH;
                Icol[j]  = sr.I;
                Iany     = std::max(Iany, sr.I);
                for (const auto& row : sr.rows)
                {
                    auto& col = mSpecies[row.name];
                    if (col.empty())
                        col.assign(N, std::numeric_limits<scalar>::quiet_NaN());
                    col[j] = row.molality;
                }
            }
            catch (const std::exception&) { /* NaN stands, see above */ }
        }
        //  A SOLVED TRAY WITH AN EMPTY FAMILY IS A ZERO, NOT A NaN.  A
        //  species column is discovered on whichever tray first reports it,
        //  and a tray whose family total converged to numerical zero has
        //  that family EXCLUDED at the speciation intake -- so its cells
        //  stayed at the NaN the column was initialised with.  But this
        //  report's NaN is a CLAIM ("this tray's chemistry could not be
        //  resolved"), and on a tray whose speciation SOLVED (its pH is a
        //  number) the truth about an absent family is exact: no atoms, so
        //  every one of its species is 0.  Found by the three-family
        //  sour-water prototype (2026-08-23): the top tray had stripped its
        //  H2S to -3e-25, and the sulfide columns read NaN beside a solved
        //  pH of 8.49.  NaN stays exactly where it was meant: a tray whose
        //  own speciation failed keeps NaN in EVERY chemistry column, pH
        //  included, so the two states cannot be confused.
        for (auto& kv : mSpecies)
            for (std::size_t j = 0; j < N; ++j)
                if (kv.second[j] != kv.second[j] && pHcol[j] == pHcol[j])
                    kv.second[j] = 0.0;
        profile_.columns["pH"]            = pHcol;
        profile_.columns["ionicStrength"] = Icol;
        for (auto& kv : mSpecies)
            profile_.columns["m_" + kv.first] = std::move(kv.second);
        if (verbosity >= 2)
        {
            std::cout << "\n  Per-tray chemistry (the package's own"
                         " speciation of each tray liquid):\n"
                      << "    stage      T [K]        pH     I [mol/kg]\n";
            for (std::size_t j = 0; j < N; ++j)
                std::cout << "    " << std::setw(4) << (j + 1) << "    "
                          << std::fixed << std::setprecision(2)
                          << std::setw(8) << T[j] << "  "
                          << std::setprecision(4) << std::setw(8) << pHcol[j]
                          << "  " << std::setw(10) << Icol[j] << "\n";
            std::cout << "\n";
        }
    }

    // ---- Optional sieve-tray hydraulics ------------------------------
    //  Here V[j] and L[j] are the solver's own per-stage traffic.  V[0] = 0
    //  identifies a PARTIAL condenser (stage 1 is the condenser); under a
    //  total condenser V[0] = (R+1) D and stage 1 is the top tray, as on the
    //  Wang-Henke path.  The reboiler is the last stage.  The non-trays drop
    //  out of the tray list on their own.
    {
        //  C734 S3: the PROPERTY vapour of the one builder (clipped at zero, renormalised), the
        //  vector a computed efficiency's kernel and flood approach read: one Phi, one value.
        columnTrayEfficiency::NegativeTrace negHyd;
        const std::vector<sVector> yAll = columnTrayEfficiency::propertyVapour(yPub, &negHyd);
        if (negHyd.stages > 0 && verbosity >= 1)
            std::cout << "  [column] " << negHyd.stages << " stage(s) had a negative trace vapour"
                         " (worst: " << thermo.comp(negHyd.comp).name() << ", stage "
                      << negHyd.stage + 1 << ", " << std::scientific << std::setprecision(3)
                      << negHyd.worst << std::defaultfloat << "); the hydraulics read it as zero"
                         " (the MESH rows are not clipped).\n";
        std::vector<scalar> Vs = V, Ls = L;
        Vs[N-1] = 0.0;                     // the reboiler is not a tray
        //  C574: the split stages hand their two liquids to the rating pass.
        TrayHydraulics::TwoLiquids two;
        const bool haveSplit = splitCtx.in.size() == N;
        if (haveSplit)
        {
            two.in = splitCtx.in;  two.xI = splitCtx.xI;  two.xII = splitCtx.xII;
            two.beta = splitCtx.beta;
        }
        hydraulicsPass(operDict, dict->name(), thermo, Ptop, T, x, yAll, Vs, Ls, NF, verbosity,   // one P until S3
                       haveSplit ? &two : nullptr);
    }

    return res.converged ? 0 : 1;
}

//  THE HEADLINE (C736 S1a), asked after solve(): built from what THIS model and
//  path published.  The purities are keys of the products' own streams (outputs
//  position 0 = distillate, 1 = bottoms, the order of produced_), never a
//  KPI copy; the duties are the unit's KPIs where the path published them.
std::vector<UnitOperation::HeadlinePointer> DistillationColumn::headline() const
{
    std::vector<HeadlinePointer> out;
    if (kpis_.count("x_D_LK") && kpis_.count("x_B_HK")
        && !keyNames_.first.empty() && !keyNames_.second.empty())
    {
        out.push_back(HeadlinePointer::ofOutlet(0, "distillate", "x_" + keyNames_.first,
                      "light key (" + keyNames_.first + ") in the distillate"));
        out.push_back(HeadlinePointer::ofOutlet(1, "bottoms", "x_" + keyNames_.second,
                      "heavy key (" + keyNames_.second + ") in the bottoms"));
    }
    if (kpis_.count("Q_reboiler_kW"))
        out.push_back(HeadlinePointer::ofKpi("Q_reboiler_kW", "reboiler duty"));
    if (kpis_.count("Q_condenser_kW"))
        out.push_back(HeadlinePointer::ofKpi("Q_condenser_kW", "condenser duty"));
    if (out.size() > kMaxHeadline) out.resize(kMaxHeadline);
    return out;
}

}   // namespace Choupo
