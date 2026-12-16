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
Description
    The closed-form pair of a column's Newton, one builder (C566 S9a); see
    ColumnJacobian.H.
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/ColumnJacobian.H"

#include "core/InfeasibleTrial.H"
#include "core/PropertySourceLog.H"
#include "thermo/activityCoefficient/ActivityModel.H"

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdlib>
#include <functional>
#include <iomanip>
#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

namespace Choupo::columnJacobian {

namespace {
//  A GATE'S SABOTAGE, never a setting: a wrong factor on the nu_i/x_i terms, said aloud once.
scalar sabotageFactor()
{
    static const scalar f = []
    {
        const char* e = std::getenv("CHOUPO_COLUMN_LNQ_SABOTAGE");
        if (!(e && std::string(e) == "1")) return 1.0;
        std::cout << "  [solver] SABOTAGED closed-form ln x term (CHOUPO_COLUMN_LNQ_SABOTAGE=1:"
                     " the nu_i/x_i terms times 1.02, a gate's planted wrong factor; this run"
                     " is not a result)\n";
        return 1.02;
    }();
    return f;
}
}  // namespace

void lnQClosedForm(const LnQProblem& p, const sVector& xj, std::size_t row, std::size_t col0,
                   std::vector<sVector>& J)
{
    const sVector& nu = *p.nu;
    const std::size_t n = p.n;
    const scalar f = sabotageFactor();
    const scalar last = (nu[n-1] != 0.0 && xj[n-1] > 0.0) ? f * nu[n-1] / xj[n-1] : 0.0;
    for (std::size_t i = 0; i + 1 < n; ++i)
        J[row][col0 + i] += ((nu[i] != 0.0 && xj[i] > 0.0) ? f * nu[i] / xj[i] : 0.0) - last;
}

ClosedFormPair lnQPair(const LnQProblem& p,
                       std::function<sVector(const sVector&)> smooth,
                       std::function<bool()> active,
                       std::function<void(const sVector&, std::size_t, sVector&)> stageX,
                       std::size_t rowBase, std::size_t stride)
{
    ClosedFormPair pr;
    pr.fdResidual = std::move(smooth);
    pr.closedFormJacobian = [p, active = std::move(active), stageX = std::move(stageX),
                             rowBase, stride](const sVector& u, std::vector<sVector>& J)
    {
        if (!active()) return;                               // the row is xi_k
        sVector xj;
        for (std::size_t k = 0; k < p.rxStages->size(); ++k)
        {
            stageX(u, (*p.rxStages)[k], xj);
            lnQClosedForm(p, xj, rowBase + k, (*p.rxStages)[k]*stride, J);
        }
    };
    return pr;
}

void install(solver::NDOptions& opts, const ClosedFormPair& pair)
{
    opts.fdResidual = pair.fdResidual;
    opts.closedFormJacobian = pair.closedFormJacobian;
}

solver::NDOptions clearForPadded(const solver::NDOptions& base)
{
    if (base.fdResidual || base.closedFormJacobian)
        throw std::logic_error("columnJacobian::clearForPadded: the base options carry the"
            " closed-form pair of the equilibrium rows; the padded system has another residual"
            " and is correct only while a reaction and two liquids are refused together");
    solver::NDOptions ob = base;
    ob.fdResidual = nullptr;  ob.closedFormJacobian = nullptr;   // another residual: all finite-difference
    return ob;
}

void lnQAudit(const LnQProblem& p,
              const std::function<sVector(const sVector&)>& full,
              const std::function<sVector(const sVector&)>& smooth,
              const std::function<void(const sVector&, std::vector<sVector>&)>& closed,
              const sVector& u, std::size_t row0, std::size_t stride, const char* tag)
{
    if (!std::getenv("CHOUPO_COLUMN_LNQ_AUDIT")) return;
    const sVector& nu = *p.nu;
    const std::size_t n = p.n;
    const std::vector<std::size_t>& rxStages = *p.rxStages;
    std::vector<sVector> Jc(u.size(), sVector(u.size(), 0.0));
    closed(u, Jc);
    scalar worst = 0.0, worstOwn = 0.0, xMin = 1.0;  long entries = 0;
    for (std::size_t k = 0; k < rxStages.size(); ++k)
    {
        const std::size_t r = row0 + k;
        sVector ref(n, 0.0), mix(n, 0.0);
        scalar rowMax = 0.0;
        for (std::size_t i = 0; i + 1 < n; ++i)
        {
            const std::size_t c = rxStages[k]*stride + i;
            //  the step on the scale of the smaller of the two fractions it moves
            scalar xn = 1.0;
            for (std::size_t m = 0; m + 1 < n; ++m) xn -= u[rxStages[k]*stride + m];
            const scalar h = 1.0e-4 * ((nu[n-1] != 0.0 && xn > 0.0) ? std::min(u[c], xn) : u[c]);
            if (!(h > 0.0)) continue;
            sVector up = u, dn = u;  up[c] += h;  dn[c] -= h;
            ref[i] = (full(up)[r] - full(dn)[r]) / (2.0*h);
            mix[i] = (smooth(up)[r] - smooth(dn)[r]) / (2.0*h) + Jc[r][c];
            rowMax = std::max(rowMax, std::abs(ref[i]));
            xMin = std::min(xMin, u[c]);  ++entries;
        }
        if (!(rowMax > 0.0)) continue;
        for (std::size_t i = 0; i + 1 < n; ++i)
        {
            worst = std::max(worst, std::abs(mix[i] - ref[i]) / rowMax);
            if (nu[i] != 0.0 && ref[i] != 0.0)       // a reacting species: on its own entry
                worstOwn = std::max(worstOwn, std::abs(mix[i] - ref[i]) / std::abs(ref[i]));
        }
    }
    std::cout << "  [audit] " << tag << " equilibrium row, closed-form ln x term + FD of"
                 " the rest against a central difference of the whole row (h = 1e-4 x): "
              << entries << " entries, smallest fraction " << xMin
              << ", max difference " << worst << " of the row's largest entry, "
              << worstOwn << " of a reacting species' own entry\n";
}

void JacobianSink::offBand(std::size_t r, std::size_t c)
{
    throw std::logic_error("columnJacobian::JacobianSink: a term at (" + std::to_string(r) + ", "
        + std::to_string(c) + ") lies outside the three block bands; a system with a tail takes"
          " the dense sink");
}

//  THE ANALYTIC JACOBIAN OF THE HARD COLUMNS (two liquids on a stage, the decanter inside
//  the Newton), by the same chain rule on the same derivatives.  One assembler for the CMO
//  MESH in its general layout: N stage blocks of `bs` unknowns [x_0..x_{n-2}, T] or, padded
//  for `liquidPhases two;`, [x_0..x_{n-2}, T, xII_0..xII_{n-2}, beta], then the decanter's
//  tail [R, w, x_org, x_aq].  `in` names the split set (nullptr: blocks not padded).
//    * A split stage's vapour is y_i = gamma_i(T, xI) R_i(T) xI_i with the lever identity
//      xI = (x - beta xII)/(1 - beta): every unknown of the block moves xI along a direction d
//      on the simplex (x_m: (e_m - e_n)/(1-beta); xII_m: -beta (e_m - e_n)/(1-beta); beta:
//      (xI - xII)/(1-beta)), and d y_i = K_i d_i + y_i sum_k M_ik d_k (M = N d ln gamma / d n).
//    * The equal-activity rows ln(gamma x)^I_i - ln(gamma x)^II_i: d_i/xI_i + sum_k M^I_ik d_k
//      minus the same of liquid II along its own direction, and d ln gamma^I/dT - d ln gamma^II/dT.
//    * The decanter: R shifts every L_j and V_j by (R - R_seed) D (a column of the tail in every
//      component row), the reflux composition enters stage 1's rows, the lever rows read y_1
//      (stage 1's block), the layers' equal-activity rows are at the decanter's own T; the
//      continuation weight s and the frozen rows are differentiated as written.
//  The matrix is dense (the tail couples to every stage); a padded column with no tail hands
//  its three bands to the block solver.  The first iteration's finite-difference Jacobian
//  measures it (NDResult::analyticMismatch), announced.
void cmoBalanceTerms(const CmoTerms& ctx, const sVector& u, std::size_t bs,
                     const std::vector<char>* in, JacobianSink& J)
{
    const std::size_t N = ctx.N, n = ctx.n, nv = ctx.nv, nDec = ctx.nDec;
    const ThermoPackage& thermo = *ctx.thermo;
    const sVector& Pstage = *ctx.Pstage;            // C765: stage j's pressure, never a top scalar
    const std::vector<scalar>& L = *ctx.L;
    const std::vector<scalar>& V = *ctx.V;
    const std::vector<scalar>& Udraw = *ctx.Udraw;
    const std::vector<scalar>& Wdraw = *ctx.Wdraw;
    const scalar D = *ctx.D, Bf = *ctx.Bf, R = *ctx.R, Rseed = ctx.Rseed;
    const scalar balanceScale = ctx.balanceScale;
    const bool decant = ctx.decant, psatOnlyR = ctx.psatOnlyR;
    const columnDecanter::Spec& decSpec = *ctx.decSpec;
    const scalar decHomS = *ctx.decHomS;
    const std::size_t off = N * bs;
    const std::size_t tot = off + nDec;
    J.clear(tot);
    const ActivityModel& am = thermo.activity();
    std::vector<sVector> xs(N), ys(N);
    std::vector<std::vector<sVector>> dY(N);          // [j][i][c]: d y_i / d (unknown c of block j)
    sVector Kone(n, 1.0);
    for (std::size_t j = 0; j < N; ++j)
    {
        sVector& x = xs[j];
        x.assign(n, 0.0);
        scalar sx = 0.0;
        for (std::size_t i = 0; i + 1 < n; ++i) { x[i] = u[j*bs + i]; sx += x[i]; }
        x[n-1] = 1.0 - sx;
        const scalar Tj = u[j*bs + (n-1)];
        ctx.requireFractions(x);
        const bool sp = in && (*in)[j];
        //  A split stage: xII is the EXPLICIT liquid and beta its lever fraction, xLev the liquid the
        //  lever rule derives.  The vapour is priced on liquid I (xe): the lever liquid, or -- where
        //  the stage carries liquid I explicitly (splitExplicitI) -- the explicit one.
        const bool eI = sp && ctx.splitExplicitI->size() == N && (*ctx.splitExplicitI)[j];
        sVector xe = x, xII, xLev;
        scalar beta = 0.0;
        if (sp)
        {
            xII.assign(n, 0.0);  xLev.assign(n, 0.0);
            scalar s2 = 0.0;
            for (std::size_t i = 0; i + 1 < n; ++i) { xII[i] = u[j*bs + nv + i]; s2 += xII[i]; }
            xII[n-1] = 1.0 - s2;
            beta = u[j*bs + nv + n - 1];
            if (!(beta > 0.0 && beta < 1.0))
                throw InfeasibleTrial("stage split: beta outside (0, 1) (infeasible trial)");
            for (std::size_t i = 0; i < n; ++i)
            {
                xLev[i] = (x[i] - beta * xII[i]) / (1.0 - beta);
                if (!(xLev[i] > 0.0) || !(xII[i] > 0.0))
                    throw InfeasibleTrial("stage split: a liquid has a component <= 0 (infeasible trial)");
            }
            xe = eI ? xII : xLev;
        }
        const sVector gam = thermo.gammaForK(Tj, xe);
        const sVector Rr  = thermo.KvecAtGamma(Tj, Pstage[j], xe, xe, Kone);
        const scalar hT = 0.01;                        // K (forward step where ln R is differenced)
        sVector Rp;
        if (!psatOnlyR) Rp = thermo.KvecAtGamma(Tj + hT, Pstage[j], xe, xe, Kone);
        sVector Dg, dlg;
        am.lnGammaDerivatives(Tj, xe, Dg, dlg);
        ys[j].assign(n, 0.0);
        dY[j].assign(n, sVector(bs, 0.0));
        sVector Kj(n, 0.0);
        for (std::size_t i = 0; i < n; ++i)
        {
            if (!(gam[i] > 0.0) || !(Rr[i] > 0.0))
                throw InfeasibleTrial("DistillationColumn(simultaneous): analytic"
                    " Jacobian: a trial with gamma or R <= 0 (infeasible trial)");
            Kj[i] = gam[i] * Rr[i];
            ys[j][i] = Kj[i] * xe[i];
            const scalar dlnRdT = psatOnlyR
                ? thermo.dlnPsatdT(i, Tj)
                : (std::log(Rp[i]) - std::log(Rr[i])) / hT;
            dY[j][i][n-1] = ys[j][i] * (dlg[i] + dlnRdT);
        }
        //  d y along a direction d of the equilibrium liquid (sum d = 0), into block column c
        const auto addY = [&](std::size_t c, const sVector& d)
        {
            for (std::size_t i = 0; i < n; ++i)
            {
                scalar sm = 0.0;
                for (std::size_t k = 0; k < n; ++k) sm += Dg[i*n + k] * d[k];
                dY[j][i][c] = Kj[i] * d[i] + ys[j][i] * sm;
            }
        };
        sVector d(n, 0.0);
        const scalar fx = sp ? 1.0 / (1.0 - beta) : 1.0;
        for (std::size_t m = 0; m + 1 < n && !eI; ++m)   // explicit liquid I: the vapour does not read x
        {
            std::fill(d.begin(), d.end(), 0.0);
            d[m] = fx;  d[n-1] = -fx;
            addY(m, d);
        }
        if (sp)
        {
            //  the rows are ln(gamma x) of the LEVER liquid minus that of the EXPLICIT one (splitRows)
            const ActivityModel& lm = *ctx.liquidRowsActivity;
            sVector DI, dlgI, DII, dlgII;
            lm.lnGammaDerivatives(Tj, xLev, DI,  dlgI);
            lm.lnGammaDerivatives(Tj, xII,  DII, dlgII);
            const std::size_t r0 = j*bs + nv;          // the n equal-activity rows
            const auto addI = [&](std::size_t c, const sVector& dd)
            {
                for (std::size_t i = 0; i < n; ++i)
                {
                    scalar sm = 0.0;
                    for (std::size_t k = 0; k < n; ++k) sm += DI[i*n + k] * dd[k];
                    J[r0 + i][j*bs + c] += dd[i] / xLev[i] + sm;
                }
            };
            const auto subII = [&](std::size_t c, const sVector& dd)
            {
                for (std::size_t i = 0; i < n; ++i)
                {
                    scalar sm = 0.0;
                    for (std::size_t k = 0; k < n; ++k) sm += DII[i*n + k] * dd[k];
                    J[r0 + i][j*bs + c] -= dd[i] / xII[i] + sm;
                }
            };
            for (std::size_t m = 0; m + 1 < n; ++m)
            {
                std::fill(d.begin(), d.end(), 0.0);
                d[m] = fx;  d[n-1] = -fx;
                addI(m, d);                            // x_m moves liquid I
                d[m] = -beta * fx;  d[n-1] = beta * fx;
                if (!eI) addY(nv + m, d);              // the explicit fraction moves the lever liquid ...
                addI(nv + m, d);
                d[m] = 1.0;  d[n-1] = -1.0;
                if (eI) addY(nv + m, d);               // (explicit liquid I: the vapour reads it directly)
                subII(nv + m, d);                      // ... and the explicit liquid itself
            }
            for (std::size_t i = 0; i < n; ++i) d[i] = (xLev[i] - xII[i]) * fx;
            if (!eI) addY(nv + n - 1, d);              // beta
            addI(nv + n - 1, d);
            for (std::size_t i = 0; i < n; ++i) J[r0 + i][j*bs + (n-1)] = dlgI[i] - dlgII[i];
        }
        else if (in)                                   // padded, not split: the identity rows
        {
            const std::size_t r0 = j*bs + nv;
            for (std::size_t i = 0; i + 1 < n; ++i)
            { J[r0 + i][j*bs + nv + i] = 1.0;  J[r0 + i][j*bs + i] = -1.0; }
            J[r0 + n - 1][j*bs + nv + n - 1] = 1.0;
        }
        ctx.countEvaluations(sp ? 3 : 1);
    }
    //  the decanter's trial (as columnDecanter::unpack reads it) and the shifted traffic
    std::vector<scalar> Lc = L, Vc = V;
    scalar Rt = R, wO = 0.0, sy0 = 0.0;
    sVector xO, xA, yy, xRefl;
    const scalar sH = decHomS;
    const bool organic = decSpec.word == "organic";
    if (decant)
    {
        Rt = u[off];  wO = u[off + 1];
        xO.assign(n, 0.0);  xA.assign(n, 0.0);
        scalar so = 0.0, sa = 0.0;
        for (std::size_t i = 0; i + 1 < n; ++i)
        {
            xO[i] = u[off + 2 + i];            so += xO[i];
            xA[i] = u[off + 2 + (n - 1) + i];  sa += xA[i];
        }
        xO[n-1] = 1.0 - so;  xA[n-1] = 1.0 - sa;
        if (!(Rt > 0.0))
            throw InfeasibleTrial("DistillationColumn(simultaneous): decanter trial with R <= 0");
        const scalar dRD = (Rt - Rseed) * D;
        for (auto& v : Lc) v += dRD;
        for (auto& v : Vc) v += dRD;
        yy = ys[0];
        for (auto v : yy) sy0 += v;
        for (auto& v : yy) v /= sy0;
        const sVector& lay = organic ? xO : xA;
        xRefl.assign(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) xRefl[i] = (1.0 - sH) * yy[i] + sH * lay[i];
    }
    for (std::size_t j = 0; j < N; ++j)
    {
        scalar a, b, c = 0.0, dd = 0.0;
        if (j == 0)          { a = Lc[0];            b = D + (decant ? Rt * D : 0.0); dd = Vc[1]; }
        else if (j == N - 1) { a = Bf + Udraw[j];    b = Vc[j] + Wdraw[j];            c = Lc[j-1]; }
        else                 { a = Lc[j] + Udraw[j]; b = Vc[j] + Wdraw[j];            c = Lc[j-1]; dd = Vc[j+1]; }
        for (std::size_t i = 0; i + 1 < n; ++i)
        {
            auto row = J[j*bs + i];
            row[j*bs + i] += a * balanceScale;
            for (std::size_t cc = 0; cc < bs; ++cc) row[j*bs + cc] += b * dY[j][i][cc] * balanceScale;
            if (j > 0) row[(j-1)*bs + i] += -c * balanceScale;
            if (j + 1 < N)
                for (std::size_t cc = 0; cc < bs; ++cc)
                    row[(j+1)*bs + cc] += -dd * dY[j+1][i][cc] * balanceScale;
            if (!decant) continue;
            //  R: the traffic shift of every stage, and stage 1's reflux term
            scalar dR;
            if (j == 0)          dR = D * (xs[0][i] - ys[1][i]) + D * (ys[0][i] - xRefl[i]);
            else if (j == N - 1) dR = D * (ys[j][i] - xs[j-1][i]);
            else                 dR = D * (xs[j][i] + ys[j][i] - xs[j-1][i] - ys[j+1][i]);
            row[off] += dR * balanceScale;
            if (j == 0)
            {
                //  the reflux composition: (1 - s) the normalised condensate + s the layer
                if (sH < 1.0)
                    for (std::size_t cc = 0; cc < bs; ++cc)
                    {
                        scalar sAll = 0.0;
                        for (std::size_t k = 0; k < n; ++k) sAll += dY[0][k][cc];
                        row[cc] += -Rt * D * (1.0 - sH) * (dY[0][i][cc] - yy[i] * sAll) / sy0 * balanceScale;
                    }
                row[off + 2 + (organic ? 0 : n - 1) + i] += -Rt * D * sH * balanceScale;
            }
        }
        auto er = J[j*bs + (n-1)];                 // E_j = sum y - 1
        for (std::size_t cc = 0; cc < bs; ++cc)
        {
            scalar sm = 0.0;
            for (std::size_t i = 0; i < n; ++i) sm += dY[j][i][cc];
            er[j*bs + cc] = sm;
        }
    }
    if (decant)
    {
        const ActivityModel& lm = *ctx.decanterRowsActivity;
        sVector DO, DA, tO, tA;
        lm.lnGammaDerivatives(decSpec.T, xO, DO, tO);
        lm.lnGammaDerivatives(decSpec.T, xA, DA, tA);
        const bool blend = sH < 1.0;                   // columnDecanter::rows: frozen rows blended in
        const scalar sc = blend ? sH : 1.0;
        const std::size_t cO = off + 2, cA = off + 2 + (n - 1);
        for (std::size_t i = 0; i < n; ++i)
        {
            if (decSpec.isAbsent(i))             // C732: the identity row x_org,i - x_aq,i
            {
                for (std::size_t m = 0; m + 1 < n; ++m)
                {
                    const scalar e = (i == m ? 1.0 : 0.0) - (i == n - 1 ? 1.0 : 0.0);
                    J[off + i][cO + m] +=  sc * e;
                    J[off + i][cA + m] += -sc * e;
                }
                continue;
            }
            if (!(xO[i] > 0.0) || !(xA[i] > 0.0))
                throw InfeasibleTrial("decanter: a layer trial has a component <= 0 (infeasible trial)");
            for (std::size_t m = 0; m + 1 < n; ++m)
            {
                const scalar e = (i == m ? 1.0 : 0.0) - (i == n - 1 ? 1.0 : 0.0);
                J[off + i][cO + m] +=  sc * (e / xO[i] + DO[i*n + m] - DO[i*n + (n-1)]);
                J[off + i][cA + m] += -sc * (e / xA[i] + DA[i*n + m] - DA[i*n + (n-1)]);
            }
        }
        for (std::size_t i = 0; i + 1 < n; ++i)
        {
            auto row = J[off + n + i];             // y_1,i - w x_org,i - (1 - w) x_aq,i
            for (std::size_t cc = 0; cc < bs; ++cc) row[cc] += sc * dY[0][i][cc];
            row[off + 1] += sc * (xA[i] - xO[i]);
            row[cO + i]  += -sc * wO;
            row[cA + i]  += -sc * (1.0 - wO);
        }
        J[off + 2*n - 1][off]     += sc * (organic ? (1.0 - wO) : wO);
        J[off + 2*n - 1][off + 1] += sc * (organic ? -(Rt + 1.0) : (Rt + 1.0));
        if (blend)
        {
            for (std::size_t i = 0; i + 1 < n; ++i)
            {
                J[off + i][cO + i]     += 1.0 - sH;
                J[off + n + i][cA + i] += 1.0 - sH;
            }
            J[off + n - 1][off + 1]   += 1.0 - sH;
            J[off + 2*n - 1][off]     += 1.0 - sH;
        }
    }
    //  A SABOTAGE THE GATE PLANTS (check_column_analytic_jacobian): one wrong derivative term.
    if (ctx.sabotage && (decant || in))
        for (std::size_t j = 0; j < N; ++j) J[j*bs + (n-1)][j*bs + (n-1)] *= 1.02;
}

bool bandsAuditAsked()
{
    static const bool asked = [] {
        const char* e = std::getenv("CHOUPO_COLUMN_CMO_AUDIT");
        return e && std::string(e) == "1"; }();
    return asked;
}

void bandsAudit(const std::function<sVector(const sVector&)>& residual, const sVector& u,
                const solver::BlockBands& B, const char* tag)
{
    const std::size_t N = B.N, bs = B.nv, tot = u.size();
    if (tot != N*bs) return;
    //  the dense central difference, column by column; a step that leaves the feasible
    //  set (a trace fraction) is not taken and the column is counted as skipped
    std::vector<sVector> Jc(tot, sVector(tot, 0.0));
    std::vector<char> have(tot, 0);
    long skipped = 0;
    for (std::size_t col = 0; col < tot; ++col)
    {
        const scalar h = 6.0e-6 * std::max<scalar>(std::abs(u[col]), 0.1);
        sVector up = u, dn = u;  up[col] += h;  dn[col] -= h;
        try
        {
            const sVector Fp = residual(up), Fm = residual(dn);
            for (std::size_t r = 0; r < tot; ++r) Jc[r][col] = (Fp[r] - Fm[r]) / (2.0*h);
            have[col] = 1;
        }
        catch (const InfeasibleTrial&) { ++skipped; }
    }
    scalar worst[3] = {0.0, 0.0, 0.0};
    for (std::size_t r = 0; r < tot; ++r)
    {
        scalar rowMax = 0.0;
        for (std::size_t col = 0; col < tot; ++col)
            if (have[col]) rowMax = std::max(rowMax, std::abs(Jc[r][col]));
        if (!(rowMax > 0.0)) continue;
        const std::size_t jr = r / bs;
        for (std::size_t w = 0; w < 3; ++w)
        {
            if ((w == 0 && jr == 0) || (w == 2 && jr + 1 == N)) continue;
            const std::size_t jc = jr + w - 1;
            for (std::size_t cc = 0; cc < bs; ++cc)
            {
                if (!have[jc*bs + cc]) continue;
                worst[w] = std::max(worst[w],
                    std::abs(B.b[jr][w][r - jr*bs][cc] - Jc[r][jc*bs + cc]) / rowMax);
            }
        }
    }
    std::string type, unit;
    PropertySourceLog::instance().current(type, unit);
    std::cout << "  [audit] " << tag << " '" << unit << "' analytic bands against a dense central difference of the"
                 " same residual (h = 6e-6 max(|u|, 0.1); relative to the row's largest entry): sub "
              << std::scientific << std::setprecision(3) << worst[0] << ", diag " << worst[1]
              << ", sup " << worst[2] << std::defaultfloat << "; " << skipped << " of " << tot
              << " columns skipped (step outside the feasible set)\n";
}

}  // namespace Choupo::columnJacobian
