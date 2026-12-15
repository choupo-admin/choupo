/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
  Standalone test of unitOperations/separation/packed/PackedSection (C715 S2a,
  design Revision 1.2 sections 4.1 and 4.2): the external note's test A (box
  scheme, M = 10..80, the discrete table pinned), the analytic limit and its
  order, l = m g, zero flux, stripping by sign, the Kremser correspondence,
  Geankoplis Example 22.5-3, and the full-versus-dilute defect.  Prints one
  line per quantity at 17 digits; bin/curate/check_packed_section.py reads them.
  Prints "PACKED_SECTION_OK" at the end.
  Build (standalone):
      g++ -std=c++17 -Isrc test/packed_section.cpp \
          src/unitOperations/separation/packed/PackedSection.cpp -o packed_section
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "unitOperations/separation/packed/PackedSection.H"

#include <cmath>
#include <cstdio>

using namespace Choupo::packed;

namespace
{

struct Prob
{
    double Z = 1.0, g = 20.0, l = 60.0, ky = 2.0, kx = 3.0, m = 1.5, ae = 40.0;
    double yZ = 0.003, x0 = 0.0002, area = 1.0;
    int M = 10;
    bool dilute = true;
};

struct Out { double y0, xZ, Wsum; SectionResult r; };

// Gas and liquid totals are g and l at the inlets (areas of 1 m2 unless stated).
Out run(const Prob& p)
{
    SectionInput in;
    in.nCells = p.M; in.nSpecies = 1; in.dilute = p.dilute;
    in.gasInlet = {p.yZ*p.g};    in.gasInert = p.g - p.yZ*p.g;
    in.liquidInlet = {p.x0*p.l}; in.liquidInert = p.l - p.x0*p.l;
    const double Ak = p.ae*p.area*p.Z/p.M;
    in.area.assign(p.M, Ak); in.ky.assign(p.M, p.ky); in.kx.assign(p.M, p.kx);
    in.m.assign(p.M, p.m);
    Out o;
    o.r = solveSection(in);
    const double G0 = o.r.G[0], LZ = o.r.L[p.M - 1];
    o.y0 = p.dilute ? G0/p.g : G0/(in.gasInert + G0);
    o.xZ = p.dilute ? LZ/p.l : LZ/(in.liquidInert + LZ);
    o.Wsum = 0.0;
    for (double w : o.r.W) o.Wsum += w;
    if (!o.r.converged) std::printf("NOT_CONVERGED %s\n", o.r.message.c_str());
    return o;
}

// The continuous solution of the linear two-film problem (test A), plug flow.
void analytic(const Prob& p, double& y0, double& xZ)
{
    const double Ky = 1.0/(1.0/p.ky + p.m/p.kx);
    const double ntu = Ky*p.ae*p.Z/p.g;
    const double al = p.m*p.g/p.l;
    if (std::fabs(1.0 - al) < 1e-14)
    {
        xZ = (p.x0 + ntu*p.yZ/p.m)/(1.0 + ntu);
    }
    else
    {
        const double E = std::exp(-ntu*(1.0 - al));
        xZ = ((E - 1.0)*p.yZ - p.m*p.x0*(1.0 - al)/al)/(p.m*(E - 1.0/al));
    }
    y0 = p.yZ - (p.l/p.g)*(xZ - p.x0);
}

} // namespace

int main()
{
    Prob A;
    double ya, xa;
    analytic(A, ya, xa);
    std::printf("A_analytic y0=%.17g xZ=%.17g\n", ya, xa);
    double prevErr = 0.0;
    for (int M : {10, 20, 40, 80})
    {
        A.M = M;
        const Out o = run(A);
        const double err = o.y0 - ya;
        std::printf("A_box M=%d y0=%.17g xZ=%.17g err=%.6e order=%.4f iterations=%d residual=%.3e\n",
                    M, o.y0, o.xZ, err, prevErr != 0.0 ? std::log2(prevErr/err) : 0.0,
                    o.r.iterations, o.r.residual);
        prevErr = err;
    }
    {
        // Richardson extrapolation of M = 40 and 80 (second order)
        A.M = 40; const Out a = run(A);
        A.M = 80; const Out b = run(A);
        const double rich = (4.0*b.y0 - a.y0)/3.0;
        std::printf("A_richardson y0=%.17g diff=%.3e\n", rich, rich - ya);
    }
    // l = m g (alpha = 1): the profile is linear and the box scheme exact at every M
    for (int M : {1, 3, 10, 80})
    {
        Prob p; p.l = p.m*p.g; p.M = M;
        double y0, xZ;
        analytic(p, y0, xZ);
        const Out o = run(p);
        std::printf("alpha1 M=%d y0=%.17g xZ=%.17g y0_analytic=%.17g diff=%.3e\n",
                    M, o.y0, o.xZ, y0, o.y0 - y0);
    }
    // zero flux: yZ = m x0
    for (int M : {1, 10, 80})
    {
        Prob p; p.yZ = p.m*p.x0; p.M = M;
        const Out o = run(p);
        double wmax = 0.0, dy = 0.0;
        for (int k = 0; k < M; ++k)
        {
            wmax = std::fmax(wmax, std::fabs(o.r.W[k]));
            dy = std::fmax(dy, std::fabs(o.r.yBar[k] - p.yZ));
        }
        std::printf("zeroflux M=%d y0=%.17g xZ=%.17g Wmax=%.3e ydev=%.3e\n", M, o.y0, o.xZ, wmax, dy);
    }
    // stripping by sign reversal: same code, yZ < m x0
    {
        Prob p; p.yZ = 0.0001;
        double y0, xZ;
        analytic(p, y0, xZ);
        double e0 = 0.0, e = 0.0, minW = 1e300;
        for (int M : {10, 20, 40, 80})
        {
            p.M = M;
            const Out o = run(p);
            e = std::fabs(o.y0 - y0);
            double mw = 1e300;
            for (double w : o.r.W) mw = std::fmin(mw, w);
            minW = std::fmin(minW, mw);
            std::printf("strip M=%d y0=%.17g xZ=%.17g err=%.6e order=%.4f Wsum=%.6e Wmin=%.6e\n",
                        M, o.y0, o.xZ, o.y0 - y0, e0 != 0.0 ? std::log2(e0/e) : 0.0, o.Wsum, mw);
            e0 = e;
        }
        std::printf("strip_analytic y0=%.17g xZ=%.17g\n", y0, xZ);
    }
    // Kremser: N whole, Z = N HETP, HETP = H_OG ln(1/alpha)/(1 - alpha)
    {
        Prob p;
        const double Ky = 1.0/(1.0/p.ky + p.m/p.kx);
        const double al = p.m*p.g/p.l, HOG = p.g/(Ky*p.ae);
        const int N = 3;
        const double HETP = HOG*std::log(1.0/al)/(1.0 - al);
        p.Z = N*HETP;
        const double Phi = (1.0 - al)*std::pow(al, N)/(1.0 - std::pow(al, N + 1));
        const double yK = p.m*p.x0 + Phi*(p.yZ - p.m*p.x0);
        double y0, xZ;
        analytic(p, y0, xZ);
        std::printf("kremser_ref N=%d HETP=%.17g Z=%.17g y0_kremser=%.17g y0_continuous=%.17g\n",
                    N, HETP, p.Z, yK, y0);
        for (int M : {20, 40, 80, 160})
        {
            p.M = M;
            const Out o = run(p);
            std::printf("kremser_box M=%d y0=%.17g diff=%.6e\n", M, o.y0, o.y0 - yK);
        }
    }
    // Geankoplis 5th ed Example 22.5-3 (pp. 999-1001): V = 3.852e-3, L = 1.260e-2 kmol/s,
    // y1 = 0.026, y2 = 0.005, x2 = 0, m = 1.186, S = 0.186 m2, K'ya = 2.183e-2 kmol/(s m3 mol
    // frac) as printed (p. 1000), k'ya = 3.78e-2; the liquid coefficient is the one that gives
    // the printed K'ya.  Design: bisect Z until the outlet is y2.
    {
        const double V = 3.852e-3, L = 1.260e-2, m = 1.186, S = 0.186;
        const double kya = 3.78e-2, Kya = 2.183e-2;
        const double kxa = m/(1.0/Kya - 1.0/kya);
        Prob p;
        p.g = V; p.l = L; p.ky = kya; p.kx = kxa; p.m = m; p.ae = 1.0; p.area = S;
        p.yZ = 0.026; p.x0 = 0.0; p.M = 200;
        double lo = 0.5, hi = 4.0;
        for (int i = 0; i < 80; ++i)
        {
            p.Z = 0.5*(lo + hi);
            const Out o = run(p);
            (o.y0 > 0.005 ? lo : hi) = p.Z;
        }
        const double A = L/(m*V);
        const double Nog = std::log((1.0 - 1.0/A)*(0.026/0.005) + 1.0/A)/(1.0 - 1.0/A);
        const double Hog = V/(Kya*S);
        std::printf("geankoplis z=%.17g book_z=1.939 A=%.6f Nog=%.6f Hog=%.6f z_book_formula=%.6f\n",
                    p.Z, A, Nog, Hog, Hog*Nog);
    }
    // full running totals against the dilute limit, same equilibrium state, y and x scaled by 10^-k
    for (int k = 0; k <= 3; ++k)
    {
        Prob p; p.M = 40;
        const double f = std::pow(10.0, -k);
        p.yZ *= f; p.x0 *= f;
        const Out d = run(p);
        p.dilute = false;
        const Out full = run(p);
        std::printf("defect k=%d yZ=%.6e y0_dilute=%.17g y0_full=%.17g defect=%.6e iterations=%d\n",
                    k, p.yZ, d.y0, full.y0, std::fabs(full.y0 - d.y0)/d.y0, full.r.iterations);
    }
    std::printf("PACKED_SECTION_OK\n");
    return 0;
}
