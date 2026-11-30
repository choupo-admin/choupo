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
Application
    _stepMatrixProbe  (a curation probe, not a shipped binary)

Description
    THE MATRIX INSIDE THE PSEUDO-TRANSIENT STEP, AUDITED.  The kernel
    (src/solver/PseudoTransient.cpp) solves each step G = F + W (u - u_old)/dt
    with an analytic Jacobian of F that it completes with W/dt on the
    diagonal.  A caller's analytic bands are audited against finite
    differences of F; the SUM the step actually factorises was audited by
    nobody.  This probe recovers the matrix the step uses and compares it with
    a finite difference of G.

    METHOD.  F(u) = A u - b is LINEAR (A random, block tridiagonal, N blocks
    of nv unknowns, mixed dynamic and algebraic rows, different weights) and
    the analytic bands handed to the kernel are A's blocks.  For the unit
    vector e_j choose b so that G(w_old) = e_j (G has no time term at w_old,
    so b = A w_old - e_j); ONE inner Newton iteration of the first step then
    returns u_1 = w_old - J_step^{-1} e_j, i.e. column j of the inverse of the
    matrix the step factorised, EXACTLY (a linear system).  Inverting the
    assembled columns gives J_step; it is compared with a central finite
    difference of G at w_old (the oracle).  Both Jacobian paths are probed:
    the block-tridiagonal bands (`blockTri`) and the dense matrix (`dense`).

    Prints:  RESULT <path> n=<n> worstRel=<max |J_step - J_fd| / row max>
             steps=<accepted> rejected=<rejected> dtLast=<dt>
    The probe judges nothing; check_column_analytic_jacobian.py holds the limit.
\*---------------------------------------------------------------------------*/

#include "solver/PseudoTransient.H"
#include "solver/BlockTridiagonal.H"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <iostream>
#include <limits>
#include <random>
#include <string>
#include <vector>

using namespace Choupo;
using namespace Choupo::solver;

int main(int argc, char** argv)
{
    const std::string path = (argc > 1) ? argv[1] : "blockTri";
    if (path != "blockTri" && path != "dense") { std::cerr << "path must be blockTri or dense\n"; return 2; }

    const std::size_t N = 6, nv = 3, n = N * nv;
    std::mt19937 rng(20251130u);
    std::uniform_real_distribution<double> U(-1.0, 1.0);

    //  A: block tridiagonal, dominant diagonal (every step matrix well conditioned).
    std::vector<sVector> A(n, sVector(n, 0.0));
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = 0; j < n; ++j)
        {
            const long d = std::labs(long(i / nv) - long(j / nv));
            if (d <= 1) A[i][j] = U(rng);
            if (i == j) A[i][j] += 4.0;
        }
    //  Time weights: dynamic rows with different weights, every third row algebraic (0).
    std::vector<scalar> w(n, 0.0);
    for (std::size_t k = 0; k < n; ++k) w[k] = (k % 3 == 2) ? 0.0 : 0.5 + 0.37 * double(k % 5);

    sVector wold(n);
    for (auto& v : wold) v = U(rng);

    NDOptions inner;
    inner.tolerance = 1.0e-12;
    if (path == "blockTri")
    {
        inner.blockTri.nBlocks   = N;
        inner.blockTri.blockSize = nv;
        inner.blockTri.audit     = false;     // the audit of F's bands is not this probe's subject
        inner.blockTri.jacobian  = [&](const sVector&, BlockBands& B)
        {
            for (std::size_t i = 0; i < n; ++i)
                for (std::size_t j = 0; j < n; ++j)
                {
                    const long bi = long(i / nv), bj = long(j / nv);
                    if (std::labs(bi - bj) > 1) continue;
                    B.b[std::size_t(bi)][std::size_t(bj - bi + 1)][i % nv][j % nv] = A[i][j];
                }
        };
    }
    else
    {
        inner.denseJacobian = [&](const sVector&, std::vector<sVector>& J) { J = A; };
    }

    PTOptions pt;
    pt.dt0         = 0.37;
    pt.maxSteps    = 1;
    pt.nInner      = 1;
    pt.handOffTol  = 1.0e-30;
    pt.maxRejected = 0;

    //  Columns of inv(J_step).
    std::vector<sVector> Minv(n, sVector(n, 0.0));     // Minv[i][j]
    int stepsMax = 0, rejMax = 0;
    scalar dtLast = 0.0;
    bool allStepped = true;
    for (std::size_t j = 0; j < n; ++j)
    {
        sVector b(n, 0.0);
        for (std::size_t i = 0; i < n; ++i)
        {
            scalar s = 0.0;
            for (std::size_t k = 0; k < n; ++k) s += A[i][k] * wold[k];
            b[i] = s - (i == j ? 1.0 : 0.0);
        }
        auto F = [&](const sVector& u)
        {
            sVector f(n, 0.0);
            for (std::size_t i = 0; i < n; ++i)
            {
                for (std::size_t k = 0; k < n; ++k) f[i] += A[i][k] * u[k];
                f[i] -= b[i];
            }
            return f;
        };
        PTResult r = pseudoTransient(F, wold, w, inner, pt);
        stepsMax = std::max(stepsMax, r.steps);
        rejMax   = std::max(rejMax, r.rejected);
        dtLast   = r.dtLast;
        if (r.steps != 1 || r.rejected != 0) { allStepped = false; continue; }
        for (std::size_t i = 0; i < n; ++i) Minv[i][j] = wold[i] - r.x[i];
    }

    //  J_fd: central finite difference of G(u) = A u - b + W (u - w_old)/dt at w_old, dt = dt0.
    auto Gf = [&](const sVector& u)
    {
        sVector g(n, 0.0);
        for (std::size_t i = 0; i < n; ++i)
        {
            for (std::size_t k = 0; k < n; ++k) g[i] += A[i][k] * u[k];
            g[i] += w[i] / pt.dt0 * (u[i] - wold[i]);
        }
        return g;
    };
    std::vector<sVector> Jfd(n, sVector(n, 0.0));
    const double h = 1.0e-3;
    for (std::size_t j = 0; j < n; ++j)
    {
        sVector up = wold, um = wold;
        up[j] += h; um[j] -= h;
        const sVector gp = Gf(up), gm = Gf(um);
        for (std::size_t i = 0; i < n; ++i) Jfd[i][j] = (gp[i] - gm[i]) / (2.0 * h);
    }

    //  J_step = inv(Minv) by Gauss-Jordan with partial pivoting.
    std::vector<sVector> M = Minv, I(n, sVector(n, 0.0));
    for (std::size_t i = 0; i < n; ++i) I[i][i] = 1.0;
    for (std::size_t c = 0; c < n; ++c)
    {
        std::size_t p = c;
        for (std::size_t i = c + 1; i < n; ++i) if (std::abs(M[i][c]) > std::abs(M[p][c])) p = i;
        std::swap(M[c], M[p]); std::swap(I[c], I[p]);
        const double piv = M[c][c];
        if (!(std::abs(piv) > 1.0e-300))
        {
            std::printf("RESULT %s n=%zu worstRel=inf steps=%d rejected=%d dtLast=%g\n",
                        path.c_str(), n, stepsMax, rejMax, dtLast);
            return 1;
        }
        for (std::size_t j = 0; j < n; ++j) { M[c][j] /= piv; I[c][j] /= piv; }
        for (std::size_t i = 0; i < n; ++i)
        {
            if (i == c) continue;
            const double f = M[i][c];
            if (f == 0.0) continue;
            for (std::size_t j = 0; j < n; ++j) { M[i][j] -= f * M[c][j]; I[i][j] -= f * I[c][j]; }
        }
    }
    double worst = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        double rowMax = 0.0;
        for (std::size_t j = 0; j < n; ++j) rowMax = std::max(rowMax, std::abs(Jfd[i][j]));
        for (std::size_t j = 0; j < n; ++j) worst = std::max(worst, std::abs(I[i][j] - Jfd[i][j]) / rowMax);
    }
    if (!allStepped) worst = std::numeric_limits<double>::infinity();
    std::printf("RESULT %s n=%zu worstRel=%.3e steps=%d rejected=%d dtLast=%g\n",
                path.c_str(), n, worst, stepsMax, rejMax, dtLast);
    return 0;
}
