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
    This file is part of Choupo.  GNU GPL-3.0-or-later, see LICENSE.
    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
-------------------------------------------------------------------------------
File
    sqp_dfp_bfgs_check.cpp

Description
    C649.  Two things, both printed at 17 digits:

    PART A -- the worked example of Theory Guide sec:sqp-dfp-bfgs, by machine.
      f(x) = 1/2 x^T A x, A = [[4,1],[1,3]], x0 = (1,1), H0 = I, EXACT line
      search (alpha = -g^T p / p^T A p).  Two steps of DFP on H and two of
      BFGS on H.  Every number the guide writes as a fraction is checked
      against the floating-point run to 1e-12; both methods must reach x = 0
      in two steps and end with H2 = A^-1 (quadratic termination).  The DFP
      update of H is also checked to equal the inverse of the engine's
      direct DFP form on B (the formula in SQP.cpp) to 1e-12.

    PART B -- the engine's solver::sqp on Rosenbrock from (-1.2, 1), no
      constraints, wide box, default fixed-step forward differences, once
      with the damped BFGS (default) and once with `dfpUpdate = true`, under
      forward (default) and central differences.  Prints iterations,
      evaluations, f*, x*.  No pass mark: a measurement.  (Forward
      differences stop near (0.997, 0.994): the O(h) bias of the gradient,
      h f''/2, moves the point where the DIFFERENCED gradient vanishes.)

    Compile (from the repository root):
      g++ -std=c++17 -O1 -Wall -Wextra -I src test/sqp_dfp_bfgs_check.cpp \
          src/solver/SQP.cpp src/solver/ActiveSetQP.cpp src/solver/NewtonND.cpp \
          src/solver/ParallelFor.cpp src/solver/LU.cpp \
          src/solver/BlockTridiagonal.cpp -o /tmp/sqp_dfp_bfgs_check
    Exit 0 when every Part A check holds.
\*---------------------------------------------------------------------------*/

#include "solver/SQP.H"

#include <array>
#include <cmath>
#include <cstdio>
#include <iostream>
#include <limits>

using namespace Choupo;
using namespace Choupo::solver;

namespace {

using M2 = std::array<std::array<double, 2>, 2>;
using V2 = std::array<double, 2>;

V2 mv(const M2& M, const V2& v) { return {M[0][0]*v[0] + M[0][1]*v[1], M[1][0]*v[0] + M[1][1]*v[1]}; }
double dot(const V2& a, const V2& b) { return a[0]*b[0] + a[1]*b[1]; }

M2 dfpH(const M2& H, const V2& s, const V2& y)
{
    // H+ = H - (H y y^T H)/(y^T H y) + (s s^T)/(s^T y)
    const V2 Hy = mv(H, y);
    const double yHy = dot(y, Hy), sy = dot(s, y);
    M2 R = H;
    for (int i = 0; i < 2; ++i)
        for (int j = 0; j < 2; ++j)
            R[i][j] += -Hy[i]*Hy[j]/yHy + s[i]*s[j]/sy;
    return R;
}

M2 bfgsH(const M2& H, const V2& s, const V2& y)
{
    // H+ = (I - rho s y^T) H (I - rho y s^T) + rho s s^T
    const double rho = 1.0 / dot(s, y);
    const V2 Hy = mv(H, y);
    const double yHy = dot(y, Hy);
    M2 R = H;
    for (int i = 0; i < 2; ++i)
        for (int j = 0; j < 2; ++j)
            R[i][j] += -rho*(s[i]*Hy[j] + Hy[i]*s[j]) + (rho*rho*yHy + rho)*s[i]*s[j];
    return R;
}

M2 dfpBdirect(const M2& B, const V2& s, const V2& r)
{
    // the engine's form (SQP.cpp): B - rho (r Bs^T + Bs r^T) + (rho^2 s^T B s + rho) r r^T
    const V2 Bs = mv(B, s);
    const double rho = 1.0 / dot(s, r), sBs = dot(s, Bs);
    M2 R = B;
    for (int i = 0; i < 2; ++i)
        for (int j = 0; j < 2; ++j)
            R[i][j] += -rho*(r[i]*Bs[j] + Bs[i]*r[j]) + (rho*rho*sBs + rho)*r[i]*r[j];
    return R;
}

M2 inv(const M2& M)
{
    const double d = M[0][0]*M[1][1] - M[0][1]*M[1][0];
    return {{{M[1][1]/d, -M[0][1]/d}, {-M[1][0]/d, M[0][0]/d}}};
}

int nFail = 0;
void check(const char* what, double got, double want)
{
    const bool ok = std::abs(got - want) <= 1e-12 * std::max(1.0, std::abs(want));
    std::printf("  %-4s %-28s %+.17g   (exact %+.17g)\n", ok ? "ok" : "FAIL", what, got, want);
    if (!ok) ++nFail;
}

void partA(bool dfp)
{
    const M2 A = {{{4, 1}, {1, 3}}};
    M2 H = {{{1, 0}, {0, 1}}};
    M2 B = H;
    V2 x = {1, 1};
    std::printf("\n%s on H, exact line search\n", dfp ? "DFP" : "BFGS");
    for (int k = 0; k < 2; ++k)
    {
        const V2 g = mv(A, x);
        const V2 Hg = mv(H, g);
        const V2 p = {-Hg[0], -Hg[1]};
        const double alpha = -dot(g, p) / dot(p, mv(A, p));
        const V2 s = {alpha*p[0], alpha*p[1]};
        const V2 xn = {x[0] + s[0], x[1] + s[1]};
        const V2 y = mv(A, s);
        std::printf(" step %d: g = (%.17g, %.17g)  alpha = %.17g\n", k, g[0], g[1], alpha);
        std::printf("         s = (%.17g, %.17g)  y = (%.17g, %.17g)  s'y = %.17g\n",
                    s[0], s[1], y[0], y[1], dot(s, y));
        std::printf("         x%d = (%.17g, %.17g)\n", k + 1, xn[0], xn[1]);
        const M2 Hn = dfp ? dfpH(H, s, y) : bfgsH(H, s, y);
        std::printf("         H%d = [[%.17g, %.17g], [%.17g, %.17g]]\n",
                    k + 1, Hn[0][0], Hn[0][1], Hn[1][0], Hn[1][1]);
        if (dfp)
        {
            //  the engine's direct DFP form on B must be the inverse of DFP on H
            B = dfpBdirect(B, s, y);
            const M2 Bi = inv(B);
            for (int i = 0; i < 2; ++i)
                for (int j = 0; j < 2; ++j)
                    check("inv(B_direct) == H_DFP", Bi[i][j], Hn[i][j]);
        }
        //  the guide's fractions
        if (k == 0)
        {
            check("alpha0 = 41/188", alpha, 41.0/188.0);
            check("x1[0] = -17/188", xn[0], -17.0/188.0);
            check("x1[1] = 6/47", xn[1], 6.0/47.0);
            check("y0[0] = -246/47", y[0], -246.0/47.0);
            check("y0[1] = -697/188", y[1], -697.0/188.0);
            if (dfp)
            {
                check("H1_DFP[0][0] = 75957/162620", Hn[0][0], 75957.0/162620.0);
                check("H1_DFP[0][1] = -14851/40655", Hn[0][1], -14851.0/40655.0);
                check("H1_DFP[1][1] = 30532/40655", Hn[1][1], 30532.0/40655.0);
            }
            else
            {
                check("H1_BFGS[0][0] = 16549/35344", Hn[0][0], 16549.0/35344.0);
                check("H1_BFGS[0][1] = -1621/4418", Hn[0][1], -1621.0/4418.0);
                check("H1_BFGS[1][1] = 1664/2209", Hn[1][1], 1664.0/2209.0);
            }
        }
        else
        {
            check("x2[0] = 0", xn[0], 0.0);
            check("x2[1] = 0", xn[1], 0.0);
            const M2 Ai = inv(A);   // [[3, -1], [-1, 4]] / 11
            for (int i = 0; i < 2; ++i)
                for (int j = 0; j < 2; ++j)
                    check("H2 == A^-1", Hn[i][j], Ai[i][j]);
            if (dfp) check("alpha1 (DFP) = 865/2068", alpha, 865.0/2068.0);
            else     check("alpha1 (BFGS) = 188/451", alpha, 188.0/451.0);
        }
        x = xn;
        H = Hn;
    }
}

void partB(bool dfp, bool central)
{
    const SQPEvaluator eval = [](const sVector& x) {
        SQPResponse r;
        r.ok = true;
        r.f = 100.0 * (x[1] - x[0]*x[0]) * (x[1] - x[0]*x[0]) + (1.0 - x[0]) * (1.0 - x[0]);
        return r;
    };
    SQPOptions o;
    o.maxIter = 500;
    o.dfpUpdate = dfp;
    o.central = central;
    int thetaLess = 0, skips = 0;
    o.onIter = [&](const SQPTrace& t) { if (t.theta < 1.0) ++thetaLess; if (t.bfgsSkipped) ++skips; };
    const sVector lo = {-5.0, -5.0}, hi = {5.0, 5.0};
    const SQPResult R = sqp(eval, {-1.2, 1.0}, lo, hi, 0, 0, o);
    std::printf("\nRosenbrock from (-1.2, 1), engine solver::sqp, update %s, %s differences\n",
                dfp ? "DFP" : "BFGS", central ? "central" : "forward");
    std::printf("  converged %d  iterations %d  evaluations %d  theta<1 on %d steps, skipped %d\n",
                R.converged ? 1 : 0, R.iterations, R.evaluations, thetaLess, skips);
    std::printf("  f* = %.6e   x* = (%.9f, %.9f)   ||gradL||inf = %.3e\n",
                R.f, R.x[0], R.x[1], R.kktStat);
    std::printf("  reason: %s\n", R.reason.c_str());
}

} // namespace

int main()
{
    std::printf("PART A: Theory Guide worked example (sec:sqp-dfp-bfgs)\n");
    partA(true);
    partA(false);
    std::printf("\nPART A: %s (%d failed checks)\n", nFail ? "FAIL" : "ALL PASS", nFail);
    std::printf("\nPART B: the engine's SQP on Rosenbrock\n");
    partB(false, false);
    partB(true, false);
    partB(false, true);
    partB(true, true);
    return nFail ? 1 : 0;
}
