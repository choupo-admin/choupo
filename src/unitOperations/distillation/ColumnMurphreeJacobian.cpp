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
    Choupo::columnMurphree

Description
    The chain-rule MESH Jacobian of a Murphree column (C603 S3); see the header.
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/ColumnMurphreeJacobian.H"

#include <algorithm>
#include <cmath>
#include <exception>
#include <limits>
#include <ostream>
#include <stdexcept>
#include <string>

namespace Choupo::columnMurphree {

void applyMap(std::vector<sVector>& y, const sVector& E, std::size_t jTop)
{
    //  the residual's own loop (DistillationColumn.cpp, applyMurphree), operation for operation
    const std::size_t Ns = y.size();
    if (Ns < 2) return;
    if (E.size() != Ns)
        throw std::logic_error("columnMurphree::applyMap: " + std::to_string(E.size())
            + " tray efficiencies for " + std::to_string(Ns) + " stages");
    for (std::size_t j = Ns - 1; j-- > jTop; )
        for (std::size_t i = 0; i < y[j].size(); ++i)
            y[j][i] = y[j+1][i] + E[j] * (y[j][i] - y[j+1][i]);
}

namespace {

scalar stepOf(const ChainProblem& p, std::size_t idx, scalar v)
{
    if (p.typX && !p.typX->empty())
        return std::sqrt(std::numeric_limits<scalar>::epsilon()) * std::max(std::abs(v), (*p.typX)[idx]);
    return p.h0 * std::max(std::abs(v), 1.0);
}

//  0 central, +1 forward (v - h would leave the box), -1 backward: the solver's rule.
int sideOf(const ChainProblem& p, std::size_t idx, scalar v, scalar h)
{
    const bool downOut = p.lower && !p.lower->empty() && v - h < (*p.lower)[idx];
    const bool upOut   = p.upper && !p.upper->empty() && v + h > (*p.upper)[idx];
    if (downOut && !upOut) return +1;
    if (upOut && !downOut) return -1;
    return 0;
}

//  The perturbed values of one unknown for a side: {up, down} (one of them the base).
void sidePair(scalar v, scalar h, int side, scalar& up, scalar& dn)
{
    up = (side >= 0) ? v + h : v;
    dn = (side <= 0) ? v - h : v;
}

void bump(std::atomic<long>* sweeps, int k) { if (sweeps) sweeps[k].fetch_add(1, std::memory_order_relaxed); }

} // namespace

void jacobian(const ChainProblem& p, const sVector& u, std::vector<sVector>& J,
              std::atomic<long>* sweeps)
{
    const std::size_t N = p.N, bs = p.bs, n = p.n, NU = N * bs;
    if (p.E.size() != N)
        throw std::logic_error("columnMurphree::jacobian: " + std::to_string(p.E.size())
            + " tray efficiencies for " + std::to_string(N) + " stages");
    J.assign(NU, sVector(NU, 0.0));

    //  (1) the base vapour, y* and y = M(y*)
    std::vector<sVector> ys0(N);
    for (std::size_t k = 0; k < N; ++k) ys0[k] = p.yStarStage(u, k);
    bump(sweeps, 0);
    std::vector<sVector> y0 = ys0;
    applyMap(y0, p.E, p.jTop);

    //  (2) Y*_u: dy*_k/du_{k,m}, stage-local, each stage its own probe and side
    std::vector<std::vector<sVector>> Ys(N, std::vector<sVector>(bs, sVector(n, 0.0)));
    sVector w = u;
    for (std::size_t m = 0; m < bs; ++m)
    {
        for (std::size_t k = 0; k < N; ++k)
        {
            const std::size_t idx = k*bs + m;
            const scalar v = u[idx], h = stepOf(p, idx, v);
            int side = sideOf(p, idx, v, h);
            //  the ladder: the box's side, then forward, then backward (a refused trial)
            const int tries[3] = {side, side == 0 ? +1 : 2, side == 0 ? -1 : 2};
            bool done = false;
            for (int t : tries)
            {
                if (t == 2) break;
                scalar up, dn;  sidePair(v, h, t, up, dn);
                try
                {
                    w[idx] = up;  const sVector a = (t >= 0) ? p.yStarStage(w, k) : ys0[k];
                    w[idx] = dn;  const sVector b = (t <= 0) ? p.yStarStage(w, k) : ys0[k];
                    w[idx] = v;
                    const scalar den = up - dn;
                    for (std::size_t i = 0; i < n; ++i) Ys[k][m][i] = (a[i] - b[i]) / den;
                    done = true;  break;
                }
                catch (const std::exception&) { w[idx] = v; }
            }
            if (!done)
                throw std::runtime_error("columnMurphree: no feasible probe of stage "
                    + std::to_string(k + 1) + " unknown " + std::to_string(m)
                    + " for the equilibrium vapour");
        }
        bump(sweeps, 0);
    }

    //  (3) H_u with y held: rows of stage j read stages j-1, j, j+1 (3 colours)
    //  Hu[R][d][m] = dH_R/du_{j-1+d, m}
    std::vector<std::vector<sVector>> Hu(NU, std::vector<sVector>(3, sVector(bs, 0.0)));
    auto attributeU = [&](std::size_t k, std::size_t m, const sVector& Fa, const sVector& Fb,
                          scalar den)
    {
        for (std::size_t j = (k == 0 ? 0 : k - 1); j <= std::min(N - 1, k + 1); ++j)
            for (std::size_t r = 0; r < bs; ++r)
            {
                const std::size_t R = j*bs + r;
                Hu[R][k + 1 - j][m] = (Fa[R] - Fb[R]) / den;
            }
    };
    for (std::size_t c = 0; c < 3; ++c)
        for (std::size_t m = 0; m < bs; ++m)
        {
            std::vector<scalar> up(N, 0.0), dn(N, 0.0);
            sVector wa = u, wb = u;
            for (std::size_t k = c; k < N; k += 3)
            {
                const std::size_t idx = k*bs + m;
                const scalar v = u[idx], h = stepOf(p, idx, v);
                sidePair(v, h, sideOf(p, idx, v, h), up[k], dn[k]);
                wa[idx] = up[k];  wb[idx] = dn[k];
            }
            bool colourOk = true;
            sVector Fa, Fb;
            try { Fa = p.rowsGivenY(wa, y0);  bump(sweeps, 1);
                  Fb = p.rowsGivenY(wb, y0);  bump(sweeps, 1); }
            catch (const std::exception&) { colourOk = false; }
            if (colourOk)
            {
                for (std::size_t k = c; k < N; k += 3)
                    attributeU(k, m, Fa, Fb, up[k] - dn[k]);
                continue;
            }
            //  a refused coloured probe: each stage alone, by the ladder
            for (std::size_t k = c; k < N; k += 3)
            {
                const std::size_t idx = k*bs + m;
                const scalar v = u[idx], h = stepOf(p, idx, v);
                const int side = sideOf(p, idx, v, h);
                const int tries[3] = {side, side == 0 ? +1 : 2, side == 0 ? -1 : 2};
                bool done = false;
                for (int t : tries)
                {
                    if (t == 2) break;
                    scalar a, b;  sidePair(v, h, t, a, b);
                    try
                    {
                        sVector ua = u, ub = u;  ua[idx] = a;  ub[idx] = b;
                        const sVector Ga = p.rowsGivenY(ua, y0);  bump(sweeps, 1);
                        const sVector Gb = p.rowsGivenY(ub, y0);  bump(sweeps, 1);
                        attributeU(k, m, Ga, Gb, a - b);
                        done = true;  break;
                    }
                    catch (const std::exception&) {}
                }
                if (!done)
                    throw std::runtime_error("columnMurphree: no feasible probe of stage "
                        + std::to_string(k + 1) + " unknown " + std::to_string(m));
            }
        }

    //  (4) H_y at u: rows of stage j read y_{j-1}, y_j, y_{j+1} (3 colours).
    //  THE VAPOUR'S IDEAL-GAS ENTHALPY HAS A KINK AT y_i = 0: H_ig skips an entry y_i <= 0
    //  (ThermoPackage.cpp:1912, `if (y[i] <= 0.0) continue;`), so the energy row's slope in
    //  y_i is h_i^ig on the positive side and 0 on the negative side.  With E > 1 the map's
    //  (1 - E)^{k-l} alternates in sign and a trace component's vapour is driven across zero
    //  by the dense difference itself (measured on column14: a one-sided H_y gave 14 where the
    //  dense difference gave -0.95, a central one 7.9 where it gave 48).  So each entry is
    //  stored as its TWO one-sided slopes, the right one sR (y > 0) and the left one sL
    //  (y < 0), recovered exactly from the central pair and the base row on the assumption
    //  that the kink is at zero and the branches are linear over the probe (the H_ig term is
    //  linear in y_i); away from zero (|y| >= h) the pair is the plain central slope and
    //  sR = sL.  Step (5) then prices each contribution by the displacement the composite's
    //  own difference makes (one side, or across the kink).
    std::vector<std::vector<sVector>> HyR(NU, std::vector<sVector>(3, sVector(n, 0.0)));
    std::vector<std::vector<sVector>> HyL(NU, std::vector<sVector>(3, sVector(n, 0.0)));
    const sVector F0 = p.rowsGivenY(u, y0);  bump(sweeps, 1);
    for (std::size_t c = 0; c < 3; ++c)
        for (std::size_t i = 0; i < n; ++i)
        {
            std::vector<sVector> ya = y0, yb = y0;
            sVector hl(N, 0.0);
            for (std::size_t l = c; l < N; l += 3)
            {
                const scalar v = y0[l][i];
                hl[l] = p.h0 * std::max(std::abs(v), 1.0);
                //  a probe that crosses zero crosses it by at least h/2, so the side slope
                //  recovered below is never a difference divided by a vanishing (h - |v|)
                if (std::abs(v) < hl[l] && std::abs(v) > 0.5 * hl[l]) hl[l] = 2.0 * std::abs(v);
                ya[l][i] = v + hl[l];  yb[l][i] = v - hl[l];
            }
            const sVector Fa = p.rowsGivenY(u, ya);  bump(sweeps, 1);
            const sVector Fb = p.rowsGivenY(u, yb);  bump(sweeps, 1);
            for (std::size_t l = c; l < N; l += 3)
            {
                const scalar v = y0[l][i], h = hl[l];
                for (std::size_t j = (l == 0 ? 0 : l - 1); j <= std::min(N - 1, l + 1); ++j)
                    for (std::size_t r = 0; r < bs; ++r)
                    {
                        const std::size_t R = j*bs + r, d = l + 1 - j;
                        const scalar up = Fa[R] - F0[R], dn = F0[R] - Fb[R];
                        scalar sR, sL;
                        if (std::abs(v) >= h)  { sR = sL = (up + dn) / (2.0 * h); }
                        else if (v >= 0.0)     { sR = up / h;  sL = (dn - sR * v) / (h - v); }
                        else                   { sL = dn / h;  sR = (up + sL * v) / (h + v); }
                        HyR[R][d][i] = sR;  HyL[R][d][i] = sL;
                    }
            }
        }

    //  (5) J = H_u + H_y M Y*_u.  dy_l/du_{k,m} = c(l,k) dy*_k/du_{k,m}:
    //  c(k,k) = E_k on a tray the map covers (1 on the reboiler, k = N-1, or above jTop);
    //  c(l,k) = [prod_{m=l}^{k-1} (1 - E_m)] c(k,k) for jTop <= l < k; 0 otherwise.
    //  The product is accumulated INCREMENTALLY in the k loop below, from 1.0 at k = l, one
    //  factor (1 - E_{k-1}) per step: with every E_m equal it is the left-to-right product
    //  pw[d] = pw[d-1] (1 - E) of the scalar code it replaces, the same doubles (C734 S2).
    //  Never a prefix-product division or a table built in another order.  The reboiler's
    //  entry is never a factor (k - 1 <= N - 2).
    const sVector& E = p.E;
    auto cDiag = [&](std::size_t k) { return (k + 1 == N || k < p.jTop) ? 1.0 : E[k]; };
    //  G[l][k][m] = sum_i Hy[R][d(l)][i] Ys[k][m][i] is formed per row
    for (std::size_t j = 0; j < N; ++j)
        for (std::size_t r = 0; r < bs; ++r)
        {
            const std::size_t R = j*bs + r;
            sVector& JR = J[R];
            for (std::size_t d = 0; d < 3; ++d)                 // the banded part
            {
                if (j + d < 1 || j + d - 1 >= N) continue;
                const std::size_t k = j + d - 1;
                for (std::size_t m = 0; m < bs; ++m) JR[k*bs + m] += Hu[R][d][m];
            }
            for (std::size_t d = 0; d < 3; ++d)                 // through the vapour y_l
            {
                if (j + d < 1 || j + d - 1 >= N) continue;
                const std::size_t l = j + d - 1;
                const sVector& sR = HyR[R][d];
                const sVector& sL = HyL[R][d];
                bool any = false, kink = false;
                for (std::size_t i = 0; i < n; ++i)
                {
                    any  = any  || sR[i] != 0.0 || sL[i] != 0.0;
                    kink = kink || sR[i] != sL[i];
                }
                if (!any) continue;
                scalar prod = 1.0;      // prod_{m=l}^{k-1} (1 - E_m), running
                for (std::size_t k = l; k < N; ++k)
                {
                    if (k > l) prod = prod * (1.0 - E[k-1]);
                    scalar c;
                    if (k == l)            c = cDiag(k);
                    else if (l < p.jTop)   c = 0.0;
                    else                   c = prod * cDiag(k);
                    if (c == 0.0) continue;
                    for (std::size_t m = 0; m < bs; ++m)
                    {
                        const sVector& ysk = Ys[k][m];
                        scalar s = 0.0;
                        if (!kink)
                            for (std::size_t i = 0; i < n; ++i) s += sR[i] * ysk[i];
                        else
                        {
                            //  the displacement the composite's own difference gives y_{l,i}:
                            //  dy = c Ys h_u on the u-probe's side (the dense rule, stepOf/sideOf)
                            const std::size_t idx = k*bs + m;
                            const scalar hu = stepOf(p, idx, u[idx]);
                            const int side = sideOf(p, idx, u[idx], hu);
                            for (std::size_t i = 0; i < n; ++i)
                            {
                                if (sR[i] == sL[i]) { s += sR[i] * ysk[i]; continue; }
                                const scalar v = y0[l][i], dy = c * ysk[i] * hu;
                                if (dy == 0.0) continue;
                                //  the probe does not reach zero: the slope of v's own side
                                //  (and v + dy may round to v: (1 - E)^{k-l} reaches 1e-50)
                                const bool reaches = side == 0 ? std::abs(dy) >= std::abs(v)
                                                   : side > 0  ? (v > 0.0) != (v + dy > 0.0)
                                                               : (v > 0.0) != (v - dy > 0.0);
                                if (!reaches)
                                {
                                    s += (v > 0.0 ? sR[i] : sL[i]) * ysk[i];   // y <= 0 is the left branch (H_ig)
                                    continue;
                                }
                                auto f = [&](scalar y) { return y > 0.0 ? sR[i] * y : sL[i] * y; };
                                const scalar a = side >= 0 ? v + dy : v;
                                const scalar b = side <= 0 ? v - dy : v;
                                //  the effective slope times Ys: (f(a) - f(b)) / (a - b) * ysk,
                                //  a - b taken as the displacement itself (it dominates v here)
                                s += (f(a) - f(b)) / ((side == 0 ? 2.0 : 1.0) * dy) * ysk[i];
                            }
                        }
                        JR[k*bs + m] += c * s;
                    }
                }
            }
        }
}

void auditWorst(const ChainProblem& p, const sVector& u, const std::vector<sVector>& J, std::ostream& os)
{
    const std::size_t N = p.N, bs = p.bs, NU = N * bs;
    auto F = [&](const sVector& w) {
        std::vector<sVector> y(N);
        for (std::size_t k = 0; k < N; ++k) y[k] = p.yStarStage(w, k);
        applyMap(y, p.E, p.jTop);
        return p.rowsGivenY(w, y);
    };
    std::vector<sVector> Jd(NU, sVector(NU, 0.0));
    sVector w = u;
    for (std::size_t c = 0; c < NU; ++c)
    {
        const scalar v = u[c], h = stepOf(p, c, v);
        scalar a, b;  sidePair(v, h, sideOf(p, c, v, h), a, b);
        w[c] = a;  const sVector Fa = F(w);
        w[c] = b;  const sVector Fb = F(w);
        w[c] = v;
        for (std::size_t r = 0; r < NU; ++r) Jd[r][c] = (Fa[r] - Fb[r]) / (a - b);
    }
    struct Worst { scalar mis = 0; std::size_t r = 0, c = 0; scalar jc = 0, jd = 0, rowMax = 0; };
    std::vector<Worst> byRowVar(bs);
    for (std::size_t r = 0; r < NU; ++r)
    {
        scalar rowMax = 0.0;
        for (std::size_t c = 0; c < NU; ++c) rowMax = std::max(rowMax, std::abs(Jd[r][c]));
        if (!(rowMax > 0.0)) continue;
        for (std::size_t c = 0; c < NU; ++c)
        {
            const scalar m = std::abs(J[r][c] - Jd[r][c]) / rowMax;
            Worst& W = byRowVar[r % bs];
            if (m > W.mis) W = {m, r, c, J[r][c], Jd[r][c], rowMax};
        }
    }
    for (std::size_t q = 0; q < bs; ++q)
    {
        const Worst& W = byRowVar[q];
        for (scalar f : {1.0e-2, 1.0, 1.0e2, 1.0e4})
        {
            const std::size_t c = W.c;
            const scalar v = u[c], h = f * stepOf(p, c, v);
            scalar a, b;  sidePair(v, h, sideOf(p, c, v, h), a, b);
            w[c] = a;  const sVector Fa = F(w);
            w[c] = b;  const sVector Fb = F(w);
            w[c] = v;
            os << "  [murphree audit]   step x" << f << " (u " << v << ", h " << h << "): dense "
               << (Fa[W.r] - Fb[W.r]) / (a - b) << "\n";
        }
        os << "  [murphree audit] row var " << q << ": worst " << W.mis << " at row stage " << W.r / bs + 1
           << " col stage " << W.c / bs + 1 << " var " << W.c % bs << ": chain " << W.jc << " dense " << W.jd
           << " rowMax " << W.rowMax << "\n";
    }
}

} // namespace Choupo::columnMurphree
