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
    Harness of the rate-based bed's kernel (C677 D0, D1): the kernel alone, no
    package and no packing law, on a fluid whose bed is known in closed form.
    Run by bin/curate/check_ratebased_segment.py, which judges what is printed.

    THE FLUID.  A binary of constant relative volatility 2,
        K_1 = 2 g(T), K_2 = g(T), g = exp(0.03 (T - 350)),
    so y* = 2x/(1 + x), slope 2/(1 + x)^2, and the bubble point is explicit.
    THE PACKING.  Constant heights of a transfer unit, H_G and H_L:
        beta_V = v dz/H_G, beta_L = l dz/H_L.

    TOTAL REFLUX (limit `transferUnits`).  y = x, lambda = m, and
        dz = (H_G + m H_L) dy/(y* - y)
    integrates in closed form (a = alpha - 1):
        N_OG = (1/a) ln[y/(1-y)] - ln(1-y)
        Z    = H_G N_OG + H_L (alpha/a) [ln y - ln(1-y)/alpha - (a/alpha) ln(1 + a y)]
    between the reboiler's vapour y*(x_R) and the reflux.

    A FEED AND TWO PRODUCTS (C677 D1).  F 1 at z 0.5, reflux ratio 2.5, D = B =
    0.5, x_D 0.95, x_B 0.05, constant molar overflow.  The two heights that
    give those products come from the quadrature of
        dy (H_G + lambda H_L)/(y* - y)      (the limit)
        dy H_G/(y*(x_I) - y)                (the true interface)
    along the operating lines, the feed at their intersection; the gate does
    the quadrature again and holds the constants below to it.  The kernel is
    given the heights and must return the compositions.  Three beds:
      LQ  the limit, a saturated-liquid feed;
      TP  the limit, a feed 40 % vapour (its two parts enter two sections);
      RT  the rate mode on the true interface.  Both components have the same
          latent heat and the films conduct nothing, so the energy rows
          themselves give equimolar transfer; the bulks then keep their
          temperature but for the feed, which enters 30 K colder than the
          reflux: the liquid leaving the bed must be at the mixing
          temperature of the two, (L T_reflux + F T_F)/(L + F), a number no
          row of the code states.
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/RateBasedKernel.H"

#include <cmath>
#include <cstdio>
#include <functional>
#include <utility>
#include <vector>

using namespace Choupo;
using namespace Choupo::rateBased;

namespace
{

constexpr double alpha = 2.0;

double g(double T)          { return std::exp(0.03*(T - 350.0)); }
double yStar(double x)      { return alpha*x/(1.0 + (alpha - 1.0)*x); }
double slopeOf(double x)    { const double d = 1.0 + (alpha - 1.0)*x; return alpha/(d*d); }
double bubbleOf(double x)   { return 350.0 - std::log(1.0 + (alpha - 1.0)*x)/0.03; }

//  The limit asks for no enthalpy: hV, hL and the partial molar ones stay empty,
//  so a row that read one would throw here.
Physics fluid(double HG, double HL, bool limit = true)
{
    Physics p;
    p.limitMode = limit;
    if (!limit)
    {
        //  One latent heat, one liquid and one vapour heat capacity.
        const auto liquid = [](scalar T) { return 150.0*(T - 350.0); };
        const auto vapour = [](scalar T) { return 30000.0 + 100.0*(T - 350.0); };
        p.lamRef = 30000.0;
        p.hL = [liquid](const sVector& z, scalar T, scalar) { return (z[0] + z[1])*liquid(T); };
        p.hV = [vapour](const sVector& z, scalar T, scalar) { return (z[0] + z[1])*vapour(T); };
        p.partialL = [liquid](scalar T, scalar, const sVector&) { return sVector{liquid(T), liquid(T)}; };
        p.partialV = [vapour](scalar T, scalar) { return sVector{vapour(T), vapour(T)}; };
    }
    p.K = [](scalar T, scalar, const sVector&, const sVector&) { return sVector{alpha*g(T), g(T)}; };
    p.equilibrium = [](scalar x, scalar, scalar, scalar& ys, scalar& m)
    { ys = yStar(x); m = slopeOf(x); return bubbleOf(x); };
    p.bubble = [](const sVector& x, scalar, scalar) { return bubbleOf(x[0]/(x[0] + x[1])); };
    p.coefficients = [HG, HL](const sVector&, const sVector& xm, scalar, scalar,
                              scalar vm, scalar lm, scalar, scalar dz)
    {
        SegmentCoefficients c;
        c.m = slopeOf(xm[0]);
        c.HG = HG; c.HL = HL; c.HOG = HG + c.m*vm/lm*HL;
        c.betaV = vm*dz/HG;
        c.betaL = lm*dz/HL;
        return c;
    };
    return p;
}

//  Total reflux between a reboiler liquid xR and a reflux yT.
double unitsG(double y) { const double a = alpha - 1.0; return std::log(y/(1.0 - y))/a - std::log(1.0 - y); }
double unitsL(double y)
{
    const double a = alpha - 1.0;
    return alpha/a*(std::log(y) - std::log(1.0 - y)/alpha - a/alpha*std::log(1.0 + a*y));
}

void totalReflux()
{
    const double HG = 0.3, HL = 0.2, xR = 0.05, yT = 0.95;
    const double yb = yStar(xR);
    const double NOG = unitsG(yT) - unitsG(yb);
    const double Z   = HG*NOG + HL*(unitsL(yT) - unitsL(yb));
    //  Fenske over the bed alone: the reboiler is the stage below it.
    const double Nt  = std::log(yT/(1.0 - yT)*(1.0 - yb)/yb)/std::log(alpha);
    std::printf("TR closed N_OG %.10f Z %.10f Fenske %.10f HETP %.10f\n", NOG, Z, Nt, Z/Nt);
    const Physics p = fluid(HG, HL);
    SegmentedBed bed(p, "harness: ");
    bed.top = [](const sVector& y, scalar v, scalar) { return LiquidIn{y, v, bubbleOf(y[0]), 1.0}; };
    bed.bottomAt = [&](scalar P) { return VapourIn{{yb, 1.0 - yb}, 1.0, bubbleOf(xR), P}; };
    for (int M : {20, 40, 80, 160, 320})
    {
        bed.grid(M, Z, 1.0);
        const SolveReport r = bed.solve();
        const sVector& X = bed.X();
        const double y0 = X[bed.layout().y()];
        const double nt = std::log(y0/(1.0 - y0)*(1.0 - yb)/yb)/std::log(alpha);
        std::printf("TR M %d reflux %.14f HETP %.14f offBand %.3e passes %d\n", M, y0, Z/nt, r.offBand, r.passes);
    }
}

struct Bed { const char* name; bool limit; double vf, Zrect, Zstrip; };

void withFeed(const Bed& w)
{
    const double HG = 0.3, HL = 0.2, z = 0.5, R = 2.5, D = 0.5, B = 0.5;
    //  The feed's own split: (1 - vf) x + vf y*(x) = z.
    double lo = 0.0, hi = 1.0;
    for (int i = 0; i < 200; ++i)
    { const double m = 0.5*(lo + hi); ((1.0 - w.vf)*m + w.vf*yStar(m) > z ? hi : lo) = m; }
    const double xF = 0.5*(lo + hi), yF = yStar(xF);
    const double Treflux = 340.0, Tfeed = w.limit ? bubbleOf(xF) : 310.0;
    std::printf("%s closed vf %.2f xF %.10f yF %.10f Zrect %.12f Zstrip %.12f\n", w.name, w.vf, xF, yF,
                w.Zrect, w.Zstrip);

    const Physics p = fluid(HG, HL, w.limit);
    SegmentedBed bed(p, "harness: ");
    FaceFeed f;
    f.l = 1.0 - w.vf; f.v = w.vf;
    f.x = {xF, 1.0 - xF}; f.y = {yF, 1.0 - yF};
    f.T = Tfeed;
    if (!w.limit) { f.hl = p.hL(f.x, Tfeed, 1.0); f.hv = p.hV(f.y, Tfeed, 1.0); }
    bed.traffic.d = D; bed.traffic.b = B;
    bed.traffic.v = {(R + 1.0)*D, (R + 1.0)*D - w.vf};
    bed.traffic.l = {R*D, R*D + 1.0 - w.vf};
    bed.reboiler.active = true;

    //  The six pairs of specifications a case may declare: one row at each end.
    const double vb = bed.traffic.v[1];
    const TopEnd byRatio = [&](const sVector& y, scalar v, scalar)
    { return LiquidIn{y, R/(R + 1.0)*v, w.limit ? bubbleOf(y[0]) : Treflux, 1.0}; };
    const TopEnd byDistillate = [&](const sVector& y, scalar v, scalar)
    { return LiquidIn{y, v - D, w.limit ? bubbleOf(y[0]) : Treflux, 1.0}; };
    using Row = std::function<scalar(const sVector&, scalar, scalar, scalar, scalar)>;
    const Row byBottoms = [&](const sVector&, scalar, scalar, scalar b, scalar) { return b - B; };
    const Row byRatioB  = [&](const sVector&, scalar, scalar v, scalar b, scalar) { return v - vb/B*b; };
    const Row byBoilup  = [&](const sVector&, scalar, scalar v, scalar, scalar) { return v - vb; };

    auto solveOn = [&](int M)
    {
        bed.grid({{M, w.Zrect}, {M, w.Zstrip}}, 1.0, {f});
        const SolveReport r = bed.solve();
        const sVector& X = bed.X();
        const auto reb = bed.reboilerState(X);
        const std::size_t last = static_cast<std::size_t>(bed.M() - 1)*bed.layout().block();
        const double v0 = X[bed.layout().v()], y0 = X[bed.layout().y()];
        const double d = v0 - bed.top({y0, 1.0 - y0}, v0, X[bed.layout().TV()]).l;
        std::printf("%s M %d xD %.14f xB %.14f component %.3e TLout %.12f offBand %.3e", w.name, 2*M, y0, reb.x[0],
                    std::fabs(z - d*y0 - reb.b*reb.x[0]), X[last + bed.layout().TL()], r.offBand);
        //  The transfer units each section holds, from the converged segments.
        double units[2] = {0.0, 0.0};
        for (int k = 0; k < bed.M(); ++k)
        {
            const Mid s = bed.mid(X, k);
            const double out = X[static_cast<std::size_t>(k)*bed.layout().block() + bed.layout().y()];
            units[bed.sectionOf(k)] += (out - s.yin[0])/(yStar(s.xm[0]) - s.ym[0]);
        }
        std::printf(" D %.12f B %.12f NOG %.12f %.12f\n", d, reb.b, units[0], units[1]);
    };
    bed.top = byRatio;
    bed.reboiler.specification = byBottoms;
    for (int M : {20, 40, 80, 160}) solveOn(M);
    for (const auto& pair : {std::make_pair(byRatio, byRatioB), std::make_pair(byRatio, byBoilup),
                             std::make_pair(byDistillate, byRatioB), std::make_pair(byDistillate, byBoilup)})
    {
        bed.top = pair.first; bed.reboiler.specification = pair.second;
        std::printf("PAIR ");
        solveOn(20);
    }
    if (!w.limit) std::printf("%s mixing %.12f\n", w.name, (R*D*Treflux + f.l*Tfeed)/(R*D + f.l));
}

} // namespace

int main()
{
    try
    {
        totalReflux();
        withFeed({"LQ", true,  0.0, 3.642508895236, 3.521161625096});
        withFeed({"TP", true,  0.4, 4.543338979561, 3.755268951403});
        withFeed({"RT", false, 0.0, 3.663169098134, 3.546714098257});
    }
    catch (const std::exception& e)
    {
        std::printf("RATEBASED_KERNEL_FAILED %s\n", e.what());
        return 1;
    }
    std::printf("RATEBASED_KERNEL_OK\n");
    return 0;
}
