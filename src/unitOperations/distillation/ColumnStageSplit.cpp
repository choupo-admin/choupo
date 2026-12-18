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
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/ColumnStageSplit.H"

#include <algorithm>
#include <cmath>
#include <stdexcept>

#include "core/InfeasibleTrial.H"
#include "solver/NewtonND.H"

namespace Choupo::columnStageSplit {

sVector splitRows(const LiquidModel& m, scalar T, const sVector& x,
                  const sVector& xII, scalar beta, sVector& xI)
{
    const std::size_t n = x.size();
    if (!(beta > 0.0 && beta < 1.0))
        throw InfeasibleTrial("stage split: beta outside (0, 1) (infeasible trial)");
    xI.assign(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        xI[i] = (x[i] - beta * xII[i]) / (1.0 - beta);
        if (!(xI[i] > 0.0) || !(xII[i] > 0.0))
            throw InfeasibleTrial("stage split: a liquid has a component <= 0 (infeasible trial)");
    }
    const sVector gI = m.gamma(T, xI), gII = m.gamma(T, xII);
    sVector r(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        const scalar aI = gI[i] * xI[i], aII = gII[i] * xII[i];
        if (!(aI > 0.0) || !(aII > 0.0))
            throw InfeasibleTrial("stage split: gamma x <= 0 (infeasible trial)");
        r[i] = std::log(aI) - std::log(aII);
    }
    return r;
}

sVector identityRows(const sVector& x, const sVector& xII, scalar beta)
{
    const std::size_t n = x.size();
    sVector r(n, 0.0);
    for (std::size_t i = 0; i + 1 < n; ++i) r[i] = xII[i] - x[i];
    r[n - 1] = beta;
    return r;
}

//  The lever fraction of II implied by a pair (xI, xII) and the overall x: the projection of
//  x - xI on xII - xI, held inside (0.02, 0.98).  A seed is a PAIR, never a guessed beta.
scalar betaOfPair(const sVector& x, const sVector& xI, const sVector& xII)
{
    scalar num = 0.0, den = 0.0;
    for (std::size_t i = 0; i < x.size(); ++i)
    {
        num += (x[i] - xI[i]) * (xII[i] - xI[i]);
        den += (xII[i] - xI[i]) * (xII[i] - xI[i]);
    }
    const scalar b = den > 0.0 ? num / den : 0.5;
    return std::min<scalar>(0.98, std::max<scalar>(0.02, b));
}

namespace {
//  (xII[0..n-2], beta) -> xII (n entries).
sVector expandXII(const sVector& u, std::size_t off, std::size_t n)
{
    sVector xII(n, 0.0);
    scalar s = 0.0;
    for (std::size_t i = 0; i + 1 < n; ++i) { xII[i] = u[off + i]; s += xII[i]; }
    xII[n - 1] = 1.0 - s;
    return xII;
}
}

Polished polish(const LiquidModel& m, scalar T, const sVector& x, const Split& seed,
                scalar tol, int maxIter)
{
    const std::size_t n = x.size();
    Polished out;
    sVector u(n, 0.0);
    for (std::size_t i = 0; i + 1 < n; ++i) u[i] = seed.xII[i];
    u[n - 1] = betaOfPair(x, seed.xI, seed.xII);
    auto F = [&](const sVector& v) -> sVector
    {
        sVector xI;
        return splitRows(m, T, x, expandXII(v, 0, n), v[n - 1], xI);
    };
    solver::NDOptions o;
    o.tolerance = tol;
    o.maxIter   = maxIter;
    solver::NDResult r;
    try { r = solver::newtonND(F, u, o); }
    catch (const std::exception& e) { out.reason = e.what(); return out; }
    out.iterations = r.iterations;
    out.residual   = 0.0;
    for (auto v : r.F) out.residual = std::max(out.residual, std::abs(v));
    out.s.xII  = expandXII(r.x, 0, n);
    out.s.beta = r.x[n - 1];
    sVector dummy;
    try { splitRows(m, T, x, out.s.xII, out.s.beta, out.s.xI); }
    catch (const std::exception& e) { out.reason = e.what(); return out; }
    scalar gap = 0.0;
    for (std::size_t i = 0; i < n; ++i) gap = std::max(gap, std::abs(out.s.xI[i] - out.s.xII[i]));
    out.ok = (out.residual <= tol) && gap > 1.0e-6;
    if (!out.ok && out.reason.empty())
        out.reason = out.residual > tol ? "the equal-activity rows did not converge"
                                        : "the two liquids collapsed onto one";
    return out;
}

Split label(const sVector& xA, const sVector& xB, scalar betaB, const sVector& MW)
{
    //  A PROPERTY OF THE LIQUIDS, never a position in the component list: until
    //  2026-12-01 liquid I was "the one richer in component 0", so writing
    //  `components ( nButanol water )` instead of `( water nButanol )` exchanged
    //  the two labels and published beta as 1 - beta (column29b: splitBetaMax
    //  0.9214 against 0.4865; found by the component-order proof, check_proofs T2).
    scalar mA = 0.0, mB = 0.0;
    for (std::size_t i = 0; i < xA.size(); ++i) { mA += xA[i] * MW[i];  mB += xB[i] * MW[i]; }
    Split s;
    if (mA <= mB) { s.xI = xA; s.xII = xB; s.beta = betaB; }
    else                { s.xI = xB; s.xII = xA; s.beta = 1.0 - betaB; }
    return s;
}

StepOut implicitStageStep(const LiquidModel& m, const StepIn& in, scalar Tguess,
                          const Split* splitSeed)
{
    const std::size_t n = in.xOld.size();
    const bool two = in.split;
    if (two && !splitSeed)
        throw std::runtime_error("implicitStageStep: a split stage needs a seed pair");
    //  unknowns: x[0..n-2], T, [xII[0..n-2], beta]
    const std::size_t nu = two ? 2 * n : n;
    sVector u(nu, 0.0);
    for (std::size_t i = 0; i + 1 < n; ++i) u[i] = in.xOld[i];
    u[n - 1] = Tguess;
    if (two)
    {
        for (std::size_t i = 0; i + 1 < n; ++i) u[n + i] = splitSeed->xII[i];
        u[2 * n - 1] = betaOfPair(in.xOld, splitSeed->xI, splitSeed->xII);
    }
    const scalar r = (in.dt > 0.0) ? in.M / in.dt : 0.0;     // M/dt: the time weight, from the caller
    //  Rows are divided by the stage's own traffic scale so the tolerance means the same at any dt.
    const scalar sc = 1.0 / (r + in.L + in.V + in.Lin + in.Vin + in.F);
    auto F = [&](const sVector& v) -> sVector
    {
        sVector x(n, 0.0);
        scalar s = 0.0;
        for (std::size_t i = 0; i + 1 < n; ++i) { x[i] = v[i]; s += x[i]; }
        x[n - 1] = 1.0 - s;
        const scalar T = v[n - 1];
        sVector xeq = x, xI;
        sVector rows;
        if (two)
        {
            const sVector xII = expandXII(v, n, n);
            rows = splitRows(m, T, x, xII, v[2 * n - 1], xI);
            xeq = xI;
        }
        const sVector K = m.K(in.stage, T, xeq);
        sVector g(nu, 0.0);
        scalar sy = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            const scalar y = K[i] * xeq[i];
            sy += y;
            if (i + 1 < n)
                g[i] = sc * (r * (x[i] - in.xOld[i]) + in.L * x[i] + in.V * y
                           - in.Lin * in.xin[i] - in.Vin * in.yin[i] - in.F * in.z[i]);
        }
        g[n - 1] = sy - 1.0;
        if (two) for (std::size_t i = 0; i < n; ++i) g[n + i] = rows[i];
        return g;
    };
    solver::NDOptions o;
    o.tolerance = 1.0e-12;
    o.maxIter   = 60;
    const solver::NDResult nr = solver::newtonND(F, u, o);
    StepOut out;
    out.converged  = nr.converged;
    out.iterations = nr.iterations;
    out.residual   = nr.residual;
    out.T          = nr.x[n - 1];
    out.x.assign(n, 0.0);
    scalar s = 0.0;
    for (std::size_t i = 0; i + 1 < n; ++i) { out.x[i] = nr.x[i]; s += out.x[i]; }
    out.x[n - 1] = 1.0 - s;
    sVector xeq = out.x;
    if (two)
    {
        out.s.xII  = expandXII(nr.x, n, n);
        out.s.beta = nr.x[2 * n - 1];
        splitRows(m, out.T, out.x, out.s.xII, out.s.beta, out.s.xI);
        xeq = out.s.xI;
    }
    const sVector K = m.K(in.stage, out.T, xeq);
    out.y.assign(n, 0.0);
    for (std::size_t i = 0; i < n; ++i) out.y[i] = K[i] * xeq[i];
    return out;
}

}
