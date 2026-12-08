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

void applyMap(std::vector<sVector>& y, scalar E, std::size_t jTop)
{
    //  the residual's own loop (DistillationColumn.cpp, applyMurphree), operation for operation
    const std::size_t Ns = y.size();
    if (Ns < 2) return;
    for (std::size_t j = Ns - 1; j-- > jTop; )
        for (std::size_t i = 0; i < y[j].size(); ++i)
            y[j][i] = y[j+1][i] + E * (y[j][i] - y[j+1][i]);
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

    //  (4) H_y at u: rows of stage j read y_{j-1}, y_j, y_{j+1} (3 colours, central)
    //  Hy[R][d][i] = dH_R/dy_{j-1+d, i}
    std::vector<std::vector<sVector>> Hy(NU, std::vector<sVector>(3, sVector(n, 0.0)));
    for (std::size_t c = 0; c < 3; ++c)
        for (std::size_t i = 0; i < n; ++i)
        {
            std::vector<sVector> ya = y0, yb = y0;
            sVector den(N, 0.0);
            for (std::size_t l = c; l < N; l += 3)
            {
                //  a fraction is not probed across zero: the vapour's pricing clamps a negative
                //  entry (ThermoPackage.cpp, kSimplexFloor), so its slope breaks there (measured
                //  on column14: a central probe through y = 0 gave the energy row's entry 7.9
                //  against the dense 48).  A probe that would cross stays on v's own side.
                const scalar v = y0[l][i], h = p.h0 * std::max(std::abs(v), 1.0);
                const bool fwd = v >= 0.0 && v - h < 0.0, bwd = v < 0.0 && v + h >= 0.0;
                ya[l][i] = bwd ? v : v + h;  yb[l][i] = fwd ? v : v - h;
                den[l] = ya[l][i] - yb[l][i];
            }
            const sVector Fa = p.rowsGivenY(u, ya);  bump(sweeps, 1);
            const sVector Fb = p.rowsGivenY(u, yb);  bump(sweeps, 1);
            for (std::size_t l = c; l < N; l += 3)
                for (std::size_t j = (l == 0 ? 0 : l - 1); j <= std::min(N - 1, l + 1); ++j)
                    for (std::size_t r = 0; r < bs; ++r)
                    {
                        const std::size_t R = j*bs + r;
                        Hy[R][l + 1 - j][i] = (Fa[R] - Fb[R]) / den[l];
                    }
        }

    //  (5) J = H_u + H_y M Y*_u.  dy_l/du_{k,m} = c(l,k) dy*_k/du_{k,m}:
    //  c(k,k) = E on a tray the map covers (1 on the reboiler, k = N-1, or above jTop);
    //  c(l,k) = (1-E)^{k-l} c(k,k) for jTop <= l < k; 0 otherwise.
    const scalar E = p.E;
    auto cDiag = [&](std::size_t k) { return (k + 1 == N || k < p.jTop) ? 1.0 : E; };
    sVector pw(N + 1, 1.0);
    for (std::size_t d = 1; d <= N; ++d) pw[d] = pw[d-1] * (1.0 - E);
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
                const sVector& hy = Hy[R][d];
                bool any = false;
                for (std::size_t i = 0; i < n; ++i) any = any || hy[i] != 0.0;
                if (!any) continue;
                for (std::size_t k = l; k < N; ++k)
                {
                    scalar c;
                    if (k == l)            c = cDiag(k);
                    else if (l < p.jTop)   c = 0.0;
                    else                   c = pw[k - l] * cDiag(k);
                    if (c == 0.0) continue;
                    for (std::size_t m = 0; m < bs; ++m)
                    {
                        const sVector& ysk = Ys[k][m];
                        scalar s = 0.0;
                        for (std::size_t i = 0; i < n; ++i) s += hy[i] * ysk[i];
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
