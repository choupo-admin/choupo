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

#include "solver/PseudoTransient.H"
#include "solver/BlockTridiagonal.H"

#include <algorithm>
#include <cmath>
#include <exception>
#include <functional>

namespace Choupo::solver {

namespace
{
scalar norm2(const sVector& v)
{
    scalar s = 0.0;
    for (scalar a : v) s += a * a;
    return std::sqrt(s);
}
} // namespace

PTResult pseudoTransient(
    const std::function<sVector(const sVector&)>& F,
    const sVector& w0,
    const std::vector<scalar>& timeWeight,
    const NDOptions& inner,
    const PTOptions& pt,
    const std::function<sVector(const sVector&)>& initialise)
{
    PTResult r;
    sVector w = w0;
    scalar Fn = norm2(F(w));
    if (initialise)
    {
        try
        {
            const sVector wc = initialise(w);
            const scalar Fc = norm2(F(wc));
            if (std::isfinite(Fc) && Fc < Fn) { w = wc; Fn = Fc; }
        }
        catch (const std::exception&) { /* the raw start stands */ }
    }
    r.residual0 = Fn;
    scalar dt = pt.dt0;
    bool first = true;

    NDOptions oi = inner;
    //  The step's system is F plus the time term, not the caller's F: a
    //  closed-form part declared for F (NDOptions::fdResidual) is not taken.
    oi.fdResidual = nullptr;  oi.closedFormJacobian = nullptr;
    oi.maxIter   = pt.nInner;
    oi.tolerance = 1.0e-12;
    oi.onIter    = nullptr;
    oi.auditLedger = nullptr;    // the step's G is not the caller's F: each march audits its own
    //  An ANALYTIC Jacobian of F is not the Jacobian of the step's G = F + W (u - u_old)/dt:
    //  the time weights are added on its diagonal, at the step's own dt.
    scalar invDtNow = 0.0;
    if (inner.blockTri.jacobian)
        oi.blockTri.jacobian = [&](const sVector& u, BlockBands& B)
        {
            inner.blockTri.jacobian(u, B);
            const std::size_t nv = oi.blockTri.blockSize;
            for (std::size_t k = 0; k < u.size(); ++k)
                if (timeWeight[k] > 0.0) B.b[k / nv][1][k % nv][k % nv] += timeWeight[k] * invDtNow;
        };
    if (inner.denseJacobian)
        oi.denseJacobian = [&](const sVector& u, std::vector<sVector>& J)
        {
            inner.denseJacobian(u, J);
            for (std::size_t k = 0; k < u.size(); ++k)
                if (timeWeight[k] > 0.0) J[k][k] += timeWeight[k] * invDtNow;
        };

    while (Fn > pt.handOffTol)
    {
        if (r.steps >= pt.maxSteps) { r.stopReason = "maxSteps reached"; break; }
        if (r.rejected > pt.maxRejected) { r.stopReason = "too many rejected steps"; break; }
        const sVector wold = w;
        const scalar invDt = 1.0 / dt;
        invDtNow = invDt;
        auto G = [&](const sVector& u) -> sVector
        {
            sVector g = F(u);
            for (std::size_t k = 0; k < g.size(); ++k)
                if (timeWeight[k] > 0.0) g[k] += timeWeight[k] * invDt * (u[k] - wold[k]);
            return g;
        };
        bool ok = false;
        NDResult s;
        scalar Fnew = 0.0;
        try
        {
            s = newtonND(G, wold, oi);
            Fnew = norm2(F(s.x));
            //  The verdict is on the STEP's own residual G (as measured in P0):
            //  |F| may rise for a step while the transient overshoots.
            const scalar Gn = norm2(G(s.x));
            ok = std::isfinite(Fnew) && std::isfinite(Gn)
                && (Gn < pt.acceptRatio * Fn || s.converged);
        }
        catch (const std::exception&) { ok = false; }
        if (!ok)
        {
            dt *= 0.5;
            ++r.rejected;
            continue;
        }
        w = s.x;
        r.innerIterations += s.iterations;
        ++r.steps;
        r.dtLast = dt;
        const scalar ratio = first ? pt.growthMax
            : std::pow(Fn / std::max(Fnew, 1.0e-300), pt.serExponent);
        first = false;
        Fn = Fnew;
        dt = std::min(pt.dtMax, dt * std::min(pt.growthMax, std::max(pt.shrinkMin, ratio)));
    }
    r.x = w;
    r.residual = Fn;
    r.handedOff = (Fn <= pt.handOffTol);
    return r;
}

} // namespace Choupo::solver
