// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
// C538 P1: the pseudo-transient kernel (src/solver/PseudoTransient.cpp) on problems
// whose answer is known by construction.  Built and run by
// bin/curate/check_pseudo_transient.py (nothing is written in the tree).
//
//  (a) ONE RELAXATION STEP REDUCES THE ERROR, AND BY THE IMPLICIT-EULER FACTOR.
//      F(x) = A (x - x*), A = diag(a_k) > 0, rows k in the dynamic set.  One
//      step G = F + (1/dt) D (x - x_old) = 0 gives e_new = (I + dt A)^-1 e_old
//      EXACTLY (linear: the inner Newton is exact).  The sign error the
//      independent review found (G = F - r(x - x_old), a time-reversed,
//      anti-dissipative step) gives e_new = (I - dt A)^-1 e_old: larger than
//      e_old at small dt.  Checked per component at three dt.
//  (b) AN ALGEBRAIC ROW (weight 0) carries no time term: its component lands on
//      its root in one step whatever dt.
//  (c) THE FIXED POINT IS NOT MOVED: a nonlinear system marched from far away to
//      a tiny hand-off tolerance reaches the root the steady Newton finds.
#include "solver/PseudoTransient.H"

#include <cmath>
#include <cstdio>

using namespace Choupo;
using namespace Choupo::solver;

static int fails = 0;
static void check(bool ok, const char* what, double v = 0.0)
{
    std::printf("%s %s (%.3e)\n", ok ? "PASS" : "FAIL", what, v);
    if (!ok) ++fails;
}

int main()
{
    const double a[3] = {1.0, 2.0, 5.0};
    const double xs[3] = {0.3, -1.0, 2.0};
    auto F = [&](const sVector& x) { sVector f(3); for (int k = 0; k < 3; ++k) f[k] = a[k] * (x[k] - xs[k]); return f; };
    const sVector x0 = {1.0, 1.0, -1.0};
    const std::vector<scalar> w3 = {1.0, 1.0, 1.0};
    NDOptions inner;
    for (double dt : {0.01, 0.1, 1.0})
    {
        PTOptions o; o.dt0 = dt; o.maxSteps = 1; o.handOffTol = 0.0; o.acceptRatio = 1.0;
        const PTResult r = pseudoTransient(F, x0, w3, inner, o);
        double worst = 0.0; bool down = (r.steps == 1);
        for (int k = 0; k < 3; ++k)
        {
            const double e0 = x0[k] - xs[k];
            const double e1 = r.x[k] - xs[k];
            worst = std::max(worst, std::fabs(e1 - e0 / (1.0 + dt * a[k])));
            down = down && std::fabs(e1) < std::fabs(e0);
        }
        check(down, "one relaxation step reduces every component's error", dt);
        check(worst < 1e-10, "the step equals the implicit-Euler factor 1/(1 + dt a)", worst);
    }
    {
        const std::vector<scalar> w = {1.0, 0.0, 1.0};
        PTOptions o; o.dt0 = 0.01; o.maxSteps = 1; o.handOffTol = 0.0; o.acceptRatio = 1.0;
        const PTResult r = pseudoTransient(F, x0, w, inner, o);
        check(std::fabs(r.x[1] - xs[1]) < 1e-10, "an algebraic row (weight 0) lands on its root at once", std::fabs(r.x[1] - xs[1]));
    }
    {
        auto Fn = [&](const sVector& x) { sVector f(2); f[0] = x[0] * x[0] * x[0] - 8.0 + 0.1 * x[1]; f[1] = std::exp(x[1]) - 2.0 * x[0]; return f; };
        const sVector s0 = {20.0, 5.0};
        NDOptions ni; ni.tolerance = 1e-12; ni.maxIter = 200;
        const std::vector<scalar> w2 = {1.0, 1.0};
        PTOptions o; o.handOffTol = 1e-13; o.maxSteps = 500; o.dt0 = 0.5;
        const PTResult r = pseudoTransient(Fn, s0, w2, ni, o);
        const NDResult ref = newtonND(Fn, {2.0, 0.5}, ni);
        double d = 0.0; for (int k = 0; k < 2; ++k) d = std::max(d, std::fabs(r.x[k] - ref.x[k]));
        check(r.handedOff && ref.converged && d < 1e-9, "the march reaches the root the steady Newton finds", d);
    }
    std::printf(fails ? "PSEUDO_TRANSIENT_FAIL\n" : "PSEUDO_TRANSIENT_OK\n");
    return fails ? 1 : 0;
}
