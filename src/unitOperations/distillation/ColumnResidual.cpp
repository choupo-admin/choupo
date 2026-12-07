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
Namespace
    Choupo::columnResidual

Description
    THE CMO RESIDUAL OF THE SIMULTANEOUS MESH AS A FREE FUNCTION (C566 S6a).
    The bodies of `residualWith`, `stageKOnTrial`, `rateOnTrial` and
    `requireFractions`, moved unchanged from lambdas in
    DistillationColumn::solveSimultaneous; the state they captured is read
    through ColumnEval (ColumnState.H).
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/ColumnResidual.H"

#include "core/InfeasibleTrial.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/distillation/ColumnDecanter.H"
#include "unitOperations/distillation/ColumnInternal.H"
#include "unitOperations/distillation/ColumnWork.H"

#include <algorithm>
#include <atomic>
#include <cmath>
#include <exception>
#include <mutex>
#include <string>
#include <vector>

namespace Choupo::columnResidual {

using namespace columnInternal;

namespace {
constexpr scalar kFractionRoom = 0.05;     // see requireFractions
}

sVector stageKOnTrial(const columnState::ColumnEval& ev, scalar Tj, const sVector& xj)
{
    using namespace columnState;
    const ThermoPackage& thermo = ev.thermo;
    const scalar& P = ev.P;
    std::atomic<bool>& seedPriced = ev.rec.seedPriced;
    std::atomic<bool>& trialRefused = ev.rec.trialRefused;
    std::string& trialRefusal = ev.rec.trialRefusal;
    std::mutex& trialRefusalLock = ev.rec.trialRefusalLock;
    columnwork::countK();
    try
    {
        //  C245 3d: the incipient-vapour iteration's verdict is read; a
        //  trial whose vapour did not converge is REFUSED, not priced on
        //  the last iterate.  (No warm start from a shared "last accepted
        //  vapour": the MESH residual runs its FD columns in parallel and
        //  must stay a pure function of its argument.)
        bool vapOk = true;
        const sVector Kj = stageVapourK(thermo, Tj, P, xj, nullptr, &vapOk);
        if (!vapOk)
            throw InfeasibleTrial("DistillationColumn: the incipient-"
                "vapour iteration did not converge on this MESH trial");
        return Kj;                                    // at its own vapour (C169)
    }
    catch (const InfeasibleTrial&) { throw; }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
        if (!seedPriced.load()) throw;
        if (!trialRefused.exchange(true))
        {
            std::lock_guard<std::mutex> g(trialRefusalLock);
            const std::string w = e.what();
            trialRefusal = w.substr(0, w.find('\n'));
        }
        throw InfeasibleTrial(std::string("a stage could not price this"
            " MESH trial: ") + e.what());
    }
}

scalar rateOnTrial(const columnState::ColumnEval& ev, const sVector& xj, scalar Tj)
{
    using namespace columnState;
    const ThermoPackage& thermo = ev.thermo;
    std::atomic<bool>& seedPriced = ev.rec.seedPriced;
    std::atomic<bool>& trialRefused = ev.rec.trialRefused;
    std::string& trialRefusal = ev.rec.trialRefusal;
    std::mutex& trialRefusalLock = ev.rec.trialRefusalLock;
    const auto& rateAt = ev.rateAt;
    try { return rateAt(xj, Tj, thermo.activity().gamma(Tj, xj)); }
    catch (const InfeasibleTrial&) { throw; }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
        if (!seedPriced.load()) throw;
        if (!trialRefused.exchange(true))
        {
            std::lock_guard<std::mutex> g(trialRefusalLock);
            const std::string w = e.what();
            trialRefusal = w.substr(0, w.find('\n'));
        }
        throw InfeasibleTrial(std::string("the kinetic law has no value at"
            " this MESH trial: ") + e.what());
    }
}

void requireFractions(const columnState::ColumnEval& ev, const sVector& xj)
{
    const std::size_t n = ev.n;
    const bool meshBoxed = ev.meshBoxed;
    const bool refuseFractions = ev.cont.refuseFractions;
    if (!meshBoxed || !refuseFractions) return;
    for (std::size_t i = 0; i < n; ++i)
        if (!(xj[i] >= -kFractionRoom))
            throw InfeasibleTrial("DistillationColumn(simultaneous): a MESH"
                " trial has x_" + std::to_string(i) + " = "
                + std::to_string(xj[i]) + " < 0 (infeasible trial)");
}

sVector residualWith(const columnState::ColumnEval& ev, const sVector& u,
                     const SplitCtx* sctx, bool lnXClosed)
{
    using namespace columnState;
    const ThermoPackage& thermo = ev.thermo;
    std::atomic<bool>& seedPriced = ev.rec.seedPriced;
    const std::size_t N = ev.N, n = ev.n, nv = ev.nv, nU = ev.nU, iDec = ev.iDec,
                      nDec = ev.nDec, nRx = ev.nRx;
    const scalar& R = ev.R;
    const scalar& Rseed = ev.Rseed;
    const scalar& balanceScale = ev.balanceScale;
    const bool meshBoxed = ev.meshBoxed;
    const std::vector<scalar>& L = ev.traffic.L;
    const std::vector<scalar>& V = ev.traffic.V;
    const scalar& D = ev.traffic.D;
    const scalar& Bf = ev.traffic.Bf;
    const std::vector<scalar>& Ffeed = ev.Ffeed;
    const std::vector<sVector>& zfeed = ev.zfeed;
    const std::vector<scalar>& Udraw = ev.Udraw;
    const std::vector<scalar>& Wdraw = ev.Wdraw;
    const bool murphreeMesh = ev.murphreeMesh;
    const bool decant = ev.decant;
    const columnDecanter::Spec& decSpec = ev.decSpec;
    const bool reactive = ev.reactive, kinetic = ev.kinetic;
    const std::vector<int>& extentOf = ev.extentOf;
    const std::vector<std::size_t>& rxStages = ev.rxStages;
    const sVector& nu = ev.nu;
    const scalar mCatPerStage = ev.mCatPerStage;
    const bool rxnActive = ev.cont.rxnActive;
    const scalar mCatScale = ev.cont.mCatScale;
    const scalar homotopyS = ev.cont.homotopyS;
    const sVector& lnOffset = ev.cont.lnOffset;
    const scalar decHomS = ev.cont.decHomS;
    const columnDecanter::Trial& decFrozen = ev.cont.decFrozen;
    const auto& lnKaAt = ev.lnKaAt;
    auto applyMurphree = [&](std::vector<sVector>& yy) { ev.applyMurphree(yy); };
    auto unpack = [&](const sVector& uu, std::size_t j, sVector& xj, scalar& Tj) {
        ev.lay.unpackStage(uu, j, xj, Tj);
    };
    auto requireFractions = [&](const sVector& xj) { columnResidual::requireFractions(ev, xj); };
    auto stageKOnTrial = [&](scalar Tj, const sVector& xj) { return columnResidual::stageKOnTrial(ev, Tj, xj); };
    auto rateOnTrial = [&](const sVector& xj, scalar Tj) { return columnResidual::rateOnTrial(ev, xj, Tj); };
    std::vector<sVector> x(N), y(N), K(N);
    sVector T(N);
    for (std::size_t j = 0; j < N; ++j) {
        unpack(u, j, x[j], T[j]);
        requireFractions(x[j]);
        const bool sp = sctx && sctx->in[j];
        const sVector& xe = sp ? sctx->xI[j] : x[j];
        K[j] = stageKOnTrial(T[j], xe);
        y[j].assign(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) y[j][i] = K[j][i] * xe[i];
    }
    if (murphreeMesh) applyMurphree(y);                // C538: trays at E_MV, see the top
    //  THE DECANTER INSIDE THE NEWTON: R is an unknown, the CMO traffic moves with it
    //  (every L_j and V_j shifts by (R - R_seed) D), the layers are unknowns.
    std::vector<scalar> Lc = L, Vc = V;
    columnDecanter::Trial dt;
    if (decant)
    {
        dt = columnDecanter::unpack(decSpec, n, u, iDec, y[0], decHomS);
        if (!(dt.R > 0.0))
            throw InfeasibleTrial("DistillationColumn(simultaneous): decanter trial with R <= 0");
        const scalar dRD = (dt.R - Rseed) * D;
        for (auto& v : Lc) v += dRD;
        for (auto& v : Vc) v += dRD;
        for (std::size_t j = 1; j < N; ++j)
            if (Vc[j] <= 0.0 || Lc[j] < 0.0)
                throw InfeasibleTrial("DistillationColumn(simultaneous): decanter trial whose"
                    " reflux leaves a stage with no vapour or negative liquid (infeasible trial)");
    }
    const scalar Rt = decant ? dt.R : R;
    sVector g(nU, 0.0);
    for (std::size_t j = 0; j < N; ++j) {
        const int ext = reactive ? extentOf[j] : -1;
        scalar xi = 0.0;                               // molar extent on stage j [kmol/s]
        if (ext >= 0 && rxnActive)
        {
            if (kinetic)                               // computed from the rate × catalyst mass
            {
                xi = rateOnTrial(x[j], T[j]) * mCatPerStage * mCatScale / 1000.0;
            }
            else
                xi = u[N*nv + ext];                    // equilibrium: a free unknown
        }
        for (std::size_t i = 0; i + 1 < n; ++i) {       // M_{j,i}  (out − in − generation)
            scalar m;
            if (j == 0)                                  // stage 1 (see readCondenserType)
            {
                m = Lc[0]*x[0][i] + D*y[0][i] - Vc[1]*y[1][i];
                if (decant) m += Rt*D*(y[0][i] - dt.xReflux[i]);   // the reflux is not x_D
            }
            else if (j == N-1)                           // partial reboiler
                m = Vc[N-1]*y[N-1][i] + Bf*x[N-1][i]
                    + Udraw[N-1]*x[N-1][i] + Wdraw[N-1]*y[N-1][i]
                    - Lc[N-2]*x[N-2][i] - Ffeed[N-1]*zfeed[N-1][i];
            else                                         // any interior stage
                m = (Lc[j] + Udraw[j])*x[j][i] + (Vc[j] + Wdraw[j])*y[j][i]
                    - Lc[j-1]*x[j-1][i] - Vc[j+1]*y[j+1][i] - Ffeed[j]*zfeed[j][i];
            if (ext >= 0) m -= nu[i] * xi;              // reaction generation ν_i·ξ_j
            g[j*nv + i] = m * balanceScale;             // a fraction of the feed
        }
        scalar sy = 0.0;                                // E_j: Σ y − 1
        for (std::size_t i = 0; i < n; ++i) sy += y[j][i];
        g[j*nv + (n-1)] = sy - 1.0;
    }
    // Reactive-stage equilibrium residuals:  Σ_i ν_i ln(γ_i x_i) − ln K_a = 0.
    // (Kinetic mode has no extent unknowns -- the extent is computed above.)
    if (reactive && !kinetic)
        for (std::size_t k = 0; k < nRx; ++k)
        {
            if (!rxnActive) { g[N*nv + k] = u[N*nv + k]; continue; }   // phase 1: ξ_k -> 0
            const std::size_t j = rxStages[k];
            const sVector gam = thermo.activity().gamma(T[j], x[j]);
            scalar lnQ = 0.0;
            for (std::size_t i = 0; i < n; ++i)
                if (nu[i] != 0.0)
                {
                    //  gamma x <= 0 has no logarithm: a refused trial, not
                    //  ln(1e-300) = -690.8 with a flat Jacobian column
                    //  (C245 slice 2; the seed floor keeps the start > 0)
                    const scalar a = gam[i] * x[j][i];
                    if (meshBoxed && !(a > 0.0))
                        throw InfeasibleTrial("DistillationColumn(simultaneous):"
                            " a reactive-stage trial has gamma x <= 0 for '"
                            + thermo.comp(i).name() + "' (infeasible trial)");
                    if (lnXClosed && x[j][i] > 0.0)      // ln x_i is the closed-form part
                        lnQ += nu[i] * std::log(std::max(gam[i], 1.0e-300));
                    else
                        lnQ += nu[i] * std::log(meshBoxed ? a : std::max(a, 1.0e-300));
                }
            g[N*nv + k] = lnQ - lnKaAt(T[j])
                        - (1.0 - homotopyS) * lnOffset[k];
        }
    if (decant)
    {
        const sVector gd = columnDecanter::rows(thermo, decSpec, dt, y[0], decHomS, &decFrozen);
        for (std::size_t k = 0; k < nDec; ++k) g[iDec + k] = gd[k];
    }
    seedPriced.store(true);
    return g;
}

sVector residualFullWith(const columnState::FullEval& fe, const sVector& w,
                         const SplitCtx* sctx, bool lnXClosed)
{
    using namespace columnState;
    const ColumnEval& ev = fe.ev;
    const ThermoPackage& thermo = ev.thermo;
    const scalar& P = ev.P;
    const columnInternal::ColumnEnthalpy& hs = fe.hs;
    const std::size_t N = ev.N, n = ev.n, nDec = ev.nDec, nRx = ev.nRx;
    const std::size_t mv = fe.mv, iXi = fe.iXi, iD = fe.iD, iDecF = fe.iDecF, mU = fe.mU;
    const scalar& R = ev.R;
    const scalar& balanceScale = ev.balanceScale;
    const scalar& D = ev.traffic.D;
    const std::vector<scalar>& Ffeed = ev.Ffeed;
    const std::vector<sVector>& zfeed = ev.zfeed;
    const std::vector<scalar>& Udraw = ev.Udraw;
    const std::vector<scalar>& Wdraw = ev.Wdraw;
    const bool murphreeMesh = ev.murphreeMesh;
    const bool decant = ev.decant;
    const columnDecanter::Spec& decSpec = ev.decSpec;
    const bool reactive = ev.reactive, kinetic = ev.kinetic;
    const std::vector<int>& extentOf = ev.extentOf;
    const std::vector<std::size_t>& rxStages = ev.rxStages;
    const sVector& nu = ev.nu;
    const scalar mCatPerStage = ev.mCatPerStage;
    const scalar mCatScale = ev.cont.mCatScale;
    const auto& lnKaAt = ev.lnKaAt;
    const bool rxnOnF = fe.sw.rxnOn;
    const scalar sF = fe.sw.s;
    const sVector& lnOffF = fe.sw.lnOff;
    const bool specBoil = fe.specBoil, partialCond = fe.partialCond;
    const scalar& Bspec = fe.Bspec;
    const scalar& boilup = fe.boilup;
    const scalar& totFeed = fe.totFeed;
    const scalar& sumNuAll = fe.sumNuAll;
    const scalar& totDrawF = fe.totDrawF;
    const scalar& energyScale = fe.energyScale;
    const std::vector<scalar>& stageFeedEnthalpy = fe.stageFeedEnthalpy;
    auto applyMurphree = [&](std::vector<sVector>& yy) { ev.applyMurphree(yy); };
    auto unpackF = [&](const sVector& ww, std::size_t j, sVector& xj,
                       scalar& Tj, scalar& Vj, scalar& Lj) {
        fe.lay.unpackStage(ww, j, xj, Tj, Vj, Lj);
    };
    auto stageKOnTrial = [&](scalar Tj, const sVector& xj) { return columnResidual::stageKOnTrial(ev, Tj, xj); };
    auto rateOnTrial = [&](const sVector& xj, scalar Tj) { return columnResidual::rateOnTrial(ev, xj, Tj); };
    std::vector<sVector> xs(N), ys(N);
    sVector Ts(N), Vs(N), Ls(N);
    for (std::size_t j = 0; j < N; ++j) {
        unpackF(w, j, xs[j], Ts[j], Vs[j], Ls[j]);
        const sVector& xe = (sctx && sctx->in[j]) ? sctx->xI[j] : xs[j];
        const auto Kj = stageKOnTrial(Ts[j], xe);
        ys[j].assign(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) ys[j][i] = Kj[i]*xe[i];
    }
    if (murphreeMesh) applyMurphree(ys);            // C538: trays at E_MV, see the top
    auto hL = [&](const sVector& xx, scalar TT){ return hs.hL(xx, TT); };
    //  The enthalpy of a stage's liquid: ONE liquid, or the lever-weighted enthalpy of the
    //  two (the heat of demixing is inside it) on a stage of the split set.
    //  Each stage's liquid and vapour enthalpy is priced ONCE per residual, on first
    //  use (stage j's enters the energy rows of j and of a neighbour): the same
    //  calls in the same order, the repeats answered from the trial's own memory.
    std::vector<char> hLsKnown(N, 0), hVsKnown(N, 0);
    sVector hLsOf(N, 0.0), hVsOf(N, 0.0);
    auto hLs = [&](std::size_t j) {
        if (hLsKnown[j]) return hLsOf[j];
        if (sctx && sctx->in[j])
            hLsOf[j] = (1.0 - sctx->beta[j]) * hs.hL(sctx->xI[j], Ts[j])
                             + sctx->beta[j] * hs.hL(sctx->xII[j], Ts[j]);
        else
            hLsOf[j] = hs.hL(xs[j], Ts[j]);
        hLsKnown[j] = 1;
        return hLsOf[j];
    };
    auto hVs = [&](std::size_t j) {
        if (!hVsKnown[j]) { hVsOf[j] = hs.hV(ys[j], Ts[j]); hVsKnown[j] = 1; }
        return hVsOf[j];
    };
    sVector g(mU, 0.0);
    columnDecanter::Trial dtF;                       // the decanter inside the Newton
    if (decant)
    {
        dtF = columnDecanter::unpack(decSpec, n, w, iDecF, ys[0], 1.0);
        if (!(dtF.R > 0.0))
            throw InfeasibleTrial("DistillationColumn(fullMESH): decanter trial with R <= 0");
        const sVector gd = columnDecanter::rows(thermo, decSpec, dtF, ys[0]);
        for (std::size_t k = 0; k < nDec; ++k) g[iDecF + k] = gd[k];
    }
    const scalar RtF = decant ? dtF.R : R;
    //  D: a declared constant, or an unknown (bottomsRate/boilupRatio).
    const scalar Dd = specBoil ? w[iD] : D;
    //  The stage extents in force, and the whole mole change they make.
    sVector xiKin(N, 0.0);                       // kinetic: xi_j = r(T_j, x_j, gamma_j) m_cat,j
    if (kinetic && rxnOnF)
        for (std::size_t k = 0; k < nRx; ++k)
        {
            const std::size_t jr = rxStages[k];
            xiKin[jr] = rateOnTrial(xs[jr], Ts[jr]) * mCatPerStage
                        * mCatScale / 1000.0;
        }
    auto xiOf = [&](std::size_t j) -> scalar {
        if (kinetic) return xiKin[j];
        const int e = reactive ? extentOf[j] : -1;
        return (e >= 0 && rxnOnF) ? w[iXi + static_cast<std::size_t>(e)] : 0.0;
    };
    scalar xiSum = 0.0;
    for (std::size_t j = 0; j < N; ++j) xiSum += xiOf(j);
    const scalar BfF = specBoil ? Bspec
        : (totFeed + sumNuAll*xiSum - Dd - totDrawF);
    for (std::size_t j = 0; j < N; ++j) {
        const scalar xij = xiOf(j);
        for (std::size_t i = 0; i + 1 < n; ++i) {        // component balances
            scalar m;
            if (j == 0)
            {
                m = Ls[0]*xs[0][i] + Dd*ys[0][i] - Vs[1]*ys[1][i];
                if (decant) m += RtF*D*(ys[0][i] - dtF.xReflux[i]);   // the reflux is not x_D
            }
            else if (j == N-1)
                m = Vs[N-1]*ys[N-1][i] + Ls[N-1]*xs[N-1][i]
                    + Udraw[N-1]*xs[N-1][i] + Wdraw[N-1]*ys[N-1][i]
                    - Ls[N-2]*xs[N-2][i] - Ffeed[N-1]*zfeed[N-1][i];
            else
                m = (Ls[j]+Udraw[j])*xs[j][i] + (Vs[j]+Wdraw[j])*ys[j][i]
                    - Ls[j-1]*xs[j-1][i] - Vs[j+1]*ys[j+1][i] - Ffeed[j]*zfeed[j][i];
            if (xij != 0.0) m -= nu[i] * xij;            // generation nu_i xi_j
            g[j*mv + i] = m * balanceScale;
        }
        scalar sy = 0.0; for (std::size_t i = 0; i < n; ++i) sy += ys[j][i];
        g[j*mv + (n-1)] = sy - 1.0;                       // summation
        if (j == 0)                                       // stage 1: its vapour
            g[j*mv + n] = (partialCond ? Vs[0]            // partial: none rises
                           : Vs[0] - (RtF + 1.0)*D)         // total: to the condenser
                          * balanceScale;
        else if (j == N-1)
            g[j*mv + n] = (Vs[N-1] + Ls[N-1] + Udraw[N-1] + Wdraw[N-1]
                        - Ls[N-2] - Ffeed[N-1] - sumNuAll*xij) * balanceScale;
        else
            g[j*mv + n] = (Ls[j] + Vs[j] + Udraw[j] + Wdraw[j]
                        - Ls[j-1] - Vs[j+1] - Ffeed[j] - sumNuAll*xij) * balanceScale;
        if (j == 0 && partialCond && specBoil)
            g[j*mv + n+1] = (Vs[N-1] - boilup*Bspec) * balanceScale;   // boil-up spec
        else if (j == 0 && partialCond)                    // energy / flow specs
            g[j*mv + n+1] = (Ls[0] - RtF*D) * balanceScale;  // reflux = condenser liquid
        else if (j == 0)
        {
            //  TOTAL CONDENSER: stage 1 is the TOP TRAY and balances its
            //  enthalpy like any tray.  The reflux R D enters it as the
            //  condensate of its own vapour, a saturated liquid at the
            //  bubble point of y_1 -- the state the distillate leaves
            //  in -- and (R+1) D leaves it as vapour; the liquid L_1 it
            //  sends down is what the balance makes it, not R D.
            sVector yD = ys[0];
            { scalar sy0 = 0.0; for (auto v : yD) sy0 += v;
              if (sy0 > 0.0) for (auto& v : yD) v /= sy0; }
            if (decant && decSpec.byParts())   //  decanter-split: two liquids, each at its return T
            {
                const sVector& xWl = (decSpec.word == "organic") ? dtF.xOrg : dtF.xAq;
                const sVector& xSl = (decSpec.word == "organic") ? dtF.xAq  : dtF.xOrg;
                g[j*mv + n+1] = energyScale * (
                      RtF*D*(dtF.aW * hL(xWl, decSpec.returnTWhole)
                             + (1.0 - dtF.aW) * hL(xSl, decSpec.returnTSplit))
                    + Vs[1]*hVs(1) - Ls[0]*hLs(0) - Vs[0]*hVs(0));
            }
            else if (decant)       //  the reflux leaves the decanter at ITS temperature
            {
                g[j*mv + n+1] = energyScale * (
                      RtF*D*hL(dtF.xReflux, decSpec.T) + Vs[1]*hVs(1)
                    - Ls[0]*hLs(0) - Vs[0]*hVs(0));
            }
            else
            {
            //  C245 3c: the reflux temperature is an INNER bubble
            //  point.  Its verdict was dropped, so a trial whose
            //  bubble point did not converge fed an arbitrary T into
            //  the energy row; now such a trial is refused.
            bool refluxOk = true;
            const scalar Treflux =
                bubbleTWithItsVapour(thermo, yD, P, Ts[0], 1.0e-12,
                                     &refluxOk);
            if (!refluxOk)
                throw InfeasibleTrial("DistillationColumn: the reflux"
                    " bubble point (total condenser) did not converge"
                    " on this MESH trial");
            g[j*mv + n+1] = energyScale * (
                  RtF*D*hL(yD, Treflux) + Vs[1]*hVs(1)
                - Ls[0]*hLs(0) - Vs[0]*hVs(0));
            }
        }
        else if (j == N-1)
            g[j*mv + n+1] = (Ls[N-1] - BfF) * balanceScale; // bottoms spec
        else {                                             // ENERGY balance (enthalpy residual)
            g[j*mv + n+1] = energyScale * (
                  Ls[j-1]*hLs(j-1) + Vs[j+1]*hVs(j+1)
                + stageFeedEnthalpy[j]
                - (Ls[j]+Udraw[j])*hLs(j) - (Vs[j]+Wdraw[j])*hVs(j));
        }
    }
    //  Rows beyond the stage blocks.
    //  (1) the distillate, closed by stage 1's total balance:
    //      L_1 + D - V_2 - sumNu xi_1 = 0   (bottomsRate/boilupRatio);
    if (specBoil)
        g[iD] = (Ls[0] + Dd - Vs[1] - sumNuAll*xiOf(0)) * balanceScale;
    //  (2) one equilibrium row per reactive stage:
    //      sum_i nu_i ln(gamma_i x_i) - ln K_a(T_j) = 0, K_a eased in
    //      by the homotopy; with the reaction OFF the extent is held 0.
    if (reactive && !kinetic)
        for (std::size_t k = 0; k < nRx; ++k)
        {
            if (!rxnOnF) { g[iXi + k] = w[iXi + k]; continue; }
            const std::size_t j = rxStages[k];
            const sVector gam = thermo.activity().gamma(Ts[j], xs[j]);
            scalar lnQ = 0.0;
            for (std::size_t i = 0; i < n; ++i)
                if (nu[i] != 0.0)
                    lnQ += nu[i] * std::log(std::max(
                        (lnXClosed && xs[j][i] > 0.0) ? gam[i]       // C545: ln x_i in closed form
                                                      : gam[i] * xs[j][i], 1.0e-300));
            g[iXi + k] = lnQ - lnKaAt(Ts[j]) - (1.0 - sF) * lnOffF[k];
        }
    return g;
}

} // namespace Choupo::columnResidual
