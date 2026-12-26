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
    Harness of the rate-based bed's kernel (C677 D0): the kernel alone, no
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
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/RateBasedKernel.H"

#include <cmath>
#include <cstdio>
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
Physics fluid(double HG, double HL)
{
    Physics p;
    p.limitMode = true;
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

} // namespace

int main()
{
    try
    {
        totalReflux();
    }
    catch (const std::exception& e)
    {
        std::printf("RATEBASED_KERNEL_FAILED %s\n", e.what());
        return 1;
    }
    std::printf("RATEBASED_KERNEL_OK\n");
    return 0;
}
