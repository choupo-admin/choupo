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
    The kernel of the rate-based packed bed (RateBasedKernel.H): rows, seed,
    outer fixed point.  The equations are the header of RateBasedSegment.H.

    THE NEWTON NEVER SEES A CORRELATION.  The film coefficients, the
    effective area, the heat-transfer coefficients and the pressure profile
    are evaluated on a converged profile and held FIXED inside the next
    Newton (an outer fixed point, announced with its count), exactly as the
    record's coupling C1 prescribes for the computed tray efficiency: the
    packing model's holdup is itself an implicit solve, and a nested solve
    under a finite-difference Jacobian is noise.
\*---------------------------------------------------------------------------*/

#include "RateBasedKernel.H"

#include <algorithm>
#include <cmath>
#include <map>
#include <stdexcept>
#include <utility>

namespace Choupo {
namespace rateBased {

namespace {

scalar relChange(scalar a, scalar b)
{
    const scalar s = std::max({std::abs(a), std::abs(b), 1.0e-300});
    return std::abs(a - b) / s;
}

} // namespace

SegmentedBed::SegmentedBed(const Physics& physics, std::string who)
: ph_(physics), who_(std::move(who)), lay_{physics.n}
{
}

void SegmentedBed::grid(int M, scalar height, scalar Ptop)
{
    M_    = M;
    dz_   = height / M;
    Ptop_ = Ptop;
}

sVector SegmentedBed::composition(scalar zlk) const
{
    sVector v(ph_.n, 0.0);
    v[ph_.lk] = zlk; v[1 - ph_.lk] = 1.0 - zlk;
    return v;
}

//  ---- The state of segment k's inlets and its mid-state ---------------
Mid SegmentedBed::mid(const sVector& X, int k) const
{
    const std::size_t n = ph_.n, B = lay_.block();
    Mid s;
    const std::size_t b = static_cast<std::size_t>(k) * B;
    if (k == M_ - 1)
    { s.yin = bottom_.y; s.TVin = bottom_.T; s.vin = bottom_.v; s.PVin = Pface_[M_]; }
    else
    {
        const std::size_t bn = b + B;
        s.yin.assign(X.begin() + bn + lay_.y(), X.begin() + bn + lay_.y() + n);
        s.TVin = X[bn + lay_.TV()]; s.vin = X[bn + lay_.v()]; s.PVin = Pface_[k + 1];
    }
    if (k == 0)
    {
        const sVector y0(X.begin() + lay_.y(), X.begin() + lay_.y() + n);
        LiquidIn in = top(y0, X[lay_.v()], X[lay_.TV()]);
        s.xin = std::move(in.x); s.lin = in.l; s.TLin = in.T; s.PLin = in.P;
    }
    else
    {
        const std::size_t bp = b - B;
        s.xin.assign(X.begin() + bp + lay_.x(), X.begin() + bp + lay_.x() + n);
        s.TLin = X[bp + lay_.TL()]; s.lin = X[bp + lay_.l()]; s.PLin = Pface_[k];
    }
    s.ym.resize(n); s.xm.resize(n);
    for (std::size_t i = 0; i < n; ++i)
    {
        s.ym[i] = 0.5 * (s.yin[i] + X[b + lay_.y() + i]);
        s.xm[i] = 0.5 * (s.xin[i] + X[b + lay_.x() + i]);
    }
    s.TVm = 0.5 * (s.TVin + X[b + lay_.TV()]);
    s.TLm = 0.5 * (s.TLin + X[b + lay_.TL()]);
    s.vm  = 0.5 * (s.vin + X[b + lay_.v()]);
    s.lm  = 0.5 * (s.lin + X[b + lay_.l()]);
    return s;
}

//  ---- THE RESIDUAL: 5n + 5 rows per segment (RateBasedSegment.H) ------
sVector SegmentedBed::residual(const sVector& X) const
{
    const std::size_t n = ph_.n, lk = ph_.lk, B = lay_.block();
    sVector R(X.size(), 0.0);
    for (int k = 0; k < M_; ++k)
    {
        const std::size_t b = static_cast<std::size_t>(k) * B;
        const Mid s = mid(X, k);
        const SegmentCoefficients& c = coef_[k];
        const scalar Pm = 0.5 * (Pface_[k] + Pface_[k + 1]);
        const scalar* y  = &X[b + lay_.y()];
        const scalar* x  = &X[b + lay_.x()];
        const scalar* yI = &X[b + lay_.yI()];
        const scalar* xI = &X[b + lay_.xI()];
        const scalar* w  = &X[b + lay_.w()];
        const scalar TV = X[b + lay_.TV()], TL = X[b + lay_.TL()], TI = X[b + lay_.TI()];
        const scalar v = X[b + lay_.v()], l = X[b + lay_.l()];
        scalar wt = 0.0, sy = 0.0, sx = 0.0, syI = 0.0, sxI = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        { wt += w[i]; sy += y[i]; sx += x[i]; syI += yI[i]; sxI += xI[i]; }
        std::size_t r = b;
        //  Bulk component balances (2n).
        for (std::size_t i = 0; i < n; ++i) R[r++] = v * y[i] - s.vin * s.yin[i] - w[i];
        for (std::size_t i = 0; i < n; ++i) R[r++] = l * x[i] - s.lin * s.xin[i] + w[i];
        //  Summations of the bulk (2).
        R[r++] = sy - 1.0;
        R[r++] = sx - 1.0;
        //  Interface equilibrium (n).
        const sVector yIv(yI, yI + n), xIv(xI, xI + n);
        if (!ph_.limitMode)
        {
            const sVector K = ph_.K(TI, Pm, xIv, yIv);
            for (std::size_t i = 0; i < n; ++i) R[r++] = yI[i] - K[i] * xI[i];
        }
        else
        {
            //  THE LIMIT: linear over the segment about the bulk liquid,
            //  and T_I the bubble point of the interface liquid.
            scalar ys = 0.0, m = 0.0;
            (void)ph_.equilibrium(s.xm[lk], Pm, s.TLm, ys, m);
            const sVector K = ph_.K(TI, Pm, xIv, xIv);
            scalar sKx = 0.0;
            for (std::size_t i = 0; i < n; ++i) sKx += K[i] * xI[i];
            for (std::size_t i = 0; i < n; ++i)
                R[r++] = (i == lk) ? yI[lk] - (ys + m * (xI[lk] - s.xm[lk])) : sKx - 1.0;
        }
        //  Summations at the interface (2).
        R[r++] = syI - 1.0;
        R[r++] = sxI - 1.0;
        //  The two films (n - 1 each; binary: the light key).
        R[r++] = w[lk] - (c.betaV * (yI[lk] - s.ym[lk]) + 0.5 * (yI[lk] + s.ym[lk]) * wt);
        R[r++] = w[lk] - (c.betaL * (s.xm[lk] - xI[lk]) + 0.5 * (xI[lk] + s.xm[lk]) * wt);
        //  Energy (3).
        if (!ph_.limitMode)
        {
            scalar eV = c.gamV * (TI - s.TVm), eL = c.gamL * (s.TLm - TI);
            const sVector HbarL = ph_.partialL(TI, Pm, xIv);
            const sVector HbarV = ph_.partialV(TI, Pm);
            for (std::size_t i = 0; i < n; ++i)
            {
                eV += w[i] * HbarV[i];
                eL += w[i] * HbarL[i];
            }
            const sVector yo(y, y + n), xo(x, x + n);
            R[r++] = (v * ph_.hV(yo, TV, Pface_[k]) - s.vin * ph_.hV(s.yin, s.TVin, s.PVin) - eV) / ph_.lamRef;
            R[r++] = (l * ph_.hL(xo, TL, Pface_[k + 1]) - s.lin * ph_.hL(s.xin, s.TLin, s.PLin) + eL) / ph_.lamRef;
            R[r++] = (eV - eL) / ph_.lamRef;
        }
        else
        {
            //  THE LIMIT: each bulk at the saturation temperature of its
            //  own composition (the transfer-unit bed's section), and
            //  equimolar counter-diffusion.
            const sVector yo(y, y + n), xo(x, x + n);
            const sVector KV = ph_.K(TV, Pface_[k], yo, yo);
            const sVector KL = ph_.K(TL, Pface_[k + 1], xo, xo);
            scalar sV = 0.0, sL = 0.0;
            for (std::size_t i = 0; i < n; ++i) { sV += KV[i] * y[i]; sL += KL[i] * x[i]; }
            R[r++] = sV - 1.0;
            R[r++] = sL - 1.0;
            R[r++] = wt;
        }
    }
    return R;
}

//  ---- THE SEED: a crude transfer-unit march at the top pressure, with
//  the coefficients of the reboiler's vapour on every segment -----------
void SegmentedBed::seedTotalReflux()
{
    const std::size_t n = ph_.n, lk = ph_.lk, hk = 1 - lk, B = lay_.block();
    X_.assign(static_cast<std::size_t>(M_) * B, 0.0);
    const SegmentCoefficients c0 = ph_.coefficients(bottom_.y, bottom_.y, bottom_.T, bottom_.T,
                                                    1.0, 1.0, Ptop_, dz_);
    std::vector<scalar> yface(M_ + 1);
    yface[M_] = bottom_.y[lk];
    scalar Tg = bottom_.T;
    for (int k = M_ - 1; k >= 0; --k)
    {
        scalar ys = 0.0, m = 0.0;
        Tg = ph_.equilibrium(yface[k + 1], Ptop_, Tg, ys, m);
        const scalar rr = 1.0 / (1.0 / c0.betaV + c0.m / c0.betaL);
        yface[k] = std::min(0.999999, yface[k + 1] + rr * (ys - yface[k + 1]));
    }
    for (int k = 0; k < M_; ++k)
    {
        const std::size_t b = static_cast<std::size_t>(k) * B;
        const sVector yk = composition(yface[k]), xk = composition(yface[k + 1]);
        const sVector xm = composition(0.5 * (yface[k] + yface[k + 1]));
        const scalar TVk = ph_.bubble(yk, Ptop_, bottom_.T), TLk = ph_.bubble(xk, Ptop_, bottom_.T);
        scalar ys = 0.0, m = 0.0;
        const scalar Tm = ph_.equilibrium(xm[lk], Ptop_, bottom_.T, ys, m);
        const scalar wl = (ys - xm[lk]) / (1.0 / c0.betaV + m / c0.betaL);
        const sVector yI = composition(xm[lk] + wl / c0.betaV);
        const sVector xI = composition(xm[lk] - wl / c0.betaL);
        for (std::size_t i = 0; i < n; ++i)
        {
            X_[b + lay_.y() + i] = yk[i];  X_[b + lay_.x() + i] = xk[i];
            X_[b + lay_.yI() + i] = yI[i]; X_[b + lay_.xI() + i] = xI[i];
        }
        X_[b + lay_.w() + lk] = wl; X_[b + lay_.w() + hk] = -wl;
        X_[b + lay_.TV()] = TVk; X_[b + lay_.TL()] = TLk;
        X_[b + lay_.TI()] = ph_.bubble(xI, Ptop_, Tm);
        X_[b + lay_.v()] = 1.0; X_[b + lay_.l()] = 1.0;
    }
}

//  ---- Coefficients and the pressure profile from a profile ------------
void SegmentedBed::evaluateAll(const sVector& Xs, std::vector<SegmentCoefficients>& cs,
                               std::vector<scalar>& Pf) const
{
    cs.assign(M_, SegmentCoefficients{});
    //  The bed's pressure falls upward by its own drop; the TOP is the
    //  declared pressure, so the faces are built from the top down.
    std::vector<scalar> Pnew(M_ + 1, Ptop_);
    for (int k = 0; k < M_; ++k)
    {
        const Mid s = mid(Xs, k);
        cs[k] = ph_.coefficients(s.ym, s.xm, s.TVm, s.TLm, s.vm, s.lm,
                                 0.5 * (Pf[k] + Pf[k + 1]), dz_);
        Pnew[k + 1] = Pnew[k] + dz_ * cs[k].dP;
    }
    Pf = Pnew;
}

//  ---- ONE SOLVE OF THE BED on the current grid -------------------------
SolveReport SegmentedBed::solve()
{
    const std::size_t n = ph_.n, B = lay_.block();
    SolveReport rep;
    const scalar newtonTol = newtonTolerance;
    //  INEXACT INNER SOLVE.  While the coefficients are still moving, solving
    //  the segment rows to newtonTol on rows that the next pass will rewrite
    //  is wasted work: pass p solves to max(newtonTol, kInexactFactor x the
    //  relative coefficient change of pass p-1), capped at kInexactCap (the
    //  first pass, whose seed is a crude march, has no previous change).  A
    //  pass that would end the outer loop on a loose tolerance does not: the
    //  loop ends only on a pass solved at the full newtonTol.
    const scalar kInexactFactor = 1.0e-3;
    const scalar kInexactCap    = 1.0e-6;

    Pface_.assign(M_ + 1, Ptop_);
    bottom_ = bottomAt(Ptop_);
    seedTotalReflux();

    //  ---- THE OUTER FIXED POINT around the Newton ------------------------
    evaluateAll(X_, coef_, Pface_);
    bottom_ = bottomAt(Pface_[M_]);
    const std::size_t nX = nUnknowns();
    scalar lastChange = std::numeric_limits<scalar>::infinity();
    const int maxPasses = 60;
    for (; rep.passes < maxPasses; )
    {
        ++rep.passes;
        solver::NDOptions o;
        o.tolerance = std::min(kInexactCap, std::max(newtonTol, kInexactFactor * lastChange));
        const bool fullTol = (o.tolerance <= newtonTol);
        o.maxIter   = 80;
        o.globalisation = solver::Globalisation::armijo;
        o.blockTri.nBlocks   = static_cast<std::size_t>(M_);
        o.blockTri.blockSize = B;
        //  The structure is a property of the code, not of the case: the
        //  dense audit (about one column evaluation per unknown) runs ONCE
        //  PER PROCESS for each (segments, block size) shape, on the first
        //  Newton of its first solve, when the dense Jacobian is
        //  affordable.  Later solves of the same shape (every point of a
        //  sweep) declare it and say so in the report.
        static std::map<std::pair<int, std::size_t>, scalar> auditedShapes;
        const std::pair<int, std::size_t> shape{M_, B};
        const auto seen = auditedShapes.find(shape);
        o.blockTri.audit = (rep.passes == 1 && nX <= 3000 && seen == auditedShapes.end());
        if (rep.passes == 1 && seen != auditedShapes.end())
        { rep.verifiedEarlierAt = M_; rep.offBand = seen->second; }
        o.lower.assign(nX, -std::numeric_limits<scalar>::infinity());
        for (int k = 0; k < M_; ++k)
        {
            const std::size_t b = static_cast<std::size_t>(k) * B;
            for (std::size_t i = 0; i < 4 * n; ++i) o.lower[b + i] = 0.0;
            o.lower[b + lay_.v()] = 1.0e-6;
            o.lower[b + lay_.l()] = 1.0e-6;
        }
        o.upper.assign(nX, std::numeric_limits<scalar>::infinity());
        const solver::NDResult res = solver::newtonND(
            [this](const sVector& X) { return residual(X); }, X_, o);
        rep.newtonIts += res.iterations;
        if (o.blockTri.audit && std::isfinite(res.offBandMax))
        { rep.offBand = res.offBandMax; rep.auditedAt = M_; auditedShapes[shape] = rep.offBand; }
        if (!res.converged)
            throw std::runtime_error(who_ + "the Newton on the segments did not"
                " converge (outer pass " + std::to_string(rep.passes) + ", ||F|| "
                + std::to_string(res.residual) + (res.stopReason.empty() ? std::string()
                : "; " + res.stopReason) + ").");
        X_ = res.x;
        std::vector<SegmentCoefficients> cNew;
        std::vector<scalar> Pnew = Pface_;
        evaluateAll(X_, cNew, Pnew);
        scalar ch = 0.0;
        for (int k = 0; k < M_; ++k)
        {
            ch = std::max({ch, relChange(cNew[k].betaV, coef_[k].betaV),
                           relChange(cNew[k].betaL, coef_[k].betaL)});
            if (!ph_.limitMode)
                ch = std::max({ch, relChange(cNew[k].gamV, coef_[k].gamV),
                               relChange(cNew[k].gamL, coef_[k].gamL)});
        }
        for (int k = 0; k <= M_; ++k) ch = std::max(ch, relChange(Pnew[k], Pface_[k]));
        lastChange = ch;
        //  X solves the rows written on `coef` -- to newtonTol, or the
        //  pass is repeated on the new coefficients at the full tolerance
        if (ch < 1.0e-10 && fullTol) break;
        coef_ = cNew;
        Pface_ = Pnew;
        bottom_ = bottomAt(Pface_[M_]);
    }
    if (lastChange >= 1.0e-10)
        throw std::runtime_error(who_ + "the coefficients did not settle in "
            + std::to_string(maxPasses) + " outer passes (last relative change "
            + std::to_string(lastChange) + ").");
    return rep;
}

} // namespace rateBased
} // namespace Choupo
