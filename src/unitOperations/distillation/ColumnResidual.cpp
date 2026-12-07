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

} // namespace Choupo::columnResidual
