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
  Geankoplis Example 22.5-3, and the full-versus-dilute defect.  S3a (design
  section 2.4): the interface partial molar enthalpy as the derivative of the
  surface (exact on a linear surface, against the analytic Hbar on a surface
  with an excess enthalpy, Euler's sum), and an adiabatic dilute probe on an
  analytic ideal-gas / Henry-liquid surface: Newton's residual history, the
  energy closure, and the heat of absorption that emerges from
  W (Hbar^V - Hbar^L) against the liquid's own temperature rise.  Prints one
  line per quantity at 17 digits; bin/curate/check_packed_section.py reads them.
  Prints "PACKED_SECTION_OK" at the end.
  Build (standalone):
      g++ -std=c++17 -Isrc test/packed_section.cpp \
          src/unitOperations/separation/packed/PackedSection.cpp -o packed_section
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "unitOperations/separation/packed/PackedSection.H"
#include "unitOperations/distillation/TransferUnits.H"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <vector>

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


// ---- S3a: an analytic surface.  Species [solute s, solvent w, inert c] ----
// Ideal gas: h_i^V = hf_i + cp_i (T - T0).  Ideal liquid: the solute at
// infinite dilution h_s^L = h_s^V - dHs, the solvent h_w^L = h_w^V - lam,
// plus an optional excess A x_s x_w.  K_s and K_w by van't Hoff / Clausius
// with the same dHs and lam (one surface, as the package's Henry rung).
struct Surf
{
    double T0 = 298.15, R = 8.314462618;
    double hf[3] = {-45900.0, -241826.0, 0.0};   // J/mol
    double cp[3] = {35.6, 33.6, 29.1};           // J/(mol K)
    double dHs = 34000.0, lam = 44000.0;          // J/mol
    double m0 = 0.8, Kw0 = 0.0313;               // at T0
    double hE = 0.0;                              // A of the excess enthalpy, J/mol
    double hv(int i, double T) const { return hf[i] + cp[i]*(T - T0); }
    double hl(int i, double T) const
    {
        return i == 0 ? hv(0, T) - dHs : (i == 1 ? hv(1, T) - lam : hv(2, T));
    }
    double hGas(double T, const std::vector<double>& z) const
    {
        return z[0]*hv(0, T) + z[1]*hv(1, T) + z[2]*hv(2, T);
    }
    double hLiq(double T, const std::vector<double>& z) const
    {
        return z[0]*hl(0, T) + z[1]*hl(1, T) + z[2]*hl(2, T) + hE*z[0]*z[1];
    }
    double K(int i, double T) const
    {
        const double inv = 1.0/T - 1.0/T0;
        return i == 0 ? m0*std::exp(-dHs/R*inv) : Kw0*std::exp(-lam/R*inv);
    }
};

void thermalTests()
{
    using Fn = std::function<double(double, const std::vector<double>&)>;
    // (a) Hbar^L by the derivative of the surface
    {
        Surf sf;
        const Fn h = [&sf](double T, const std::vector<double>& z) { return sf.hLiq(T, z); };
        for (double xs : {0.0, 1e-6, 0.05})
        {
            const std::vector<double> x = {xs, 1.0 - xs, 0.0};
            const double T = 310.0;
            const std::vector<double> hb = partialMolarEnthalpies(h, T, x, 1e-5);
            double sum = 0.0;
            for (int i = 0; i < 3; ++i) sum += x[i]*hb[i];
            std::printf("hbar_linear xs=%.1e rel_s=%.3e rel_w=%.3e euler_rel=%.3e\n", xs,
                        std::fabs(hb[0]/sf.hl(0, T) - 1.0), std::fabs(hb[1]/sf.hl(1, T) - 1.0),
                        std::fabs(sum/h(T, x) - 1.0));
        }
        sf.hE = -8000.0;
        for (double xs : {1e-6, 0.05})
        {
            const std::vector<double> x = {xs, 1.0 - xs, 0.0};
            const double T = 310.0;
            const std::vector<double> hb = partialMolarEnthalpies(h, T, x, 1e-5);
            const double a0 = sf.hl(0, T) + sf.hE*x[1]*x[1], a1 = sf.hl(1, T) + sf.hE*x[0]*x[0];
            double sum = 0.0;
            for (int i = 0; i < 3; ++i) sum += x[i]*hb[i];
            std::printf("hbar_excess xs=%.1e rel_s=%.3e rel_w=%.3e euler_rel=%.3e\n", xs,
                        std::fabs(hb[0]/a0 - 1.0), std::fabs(hb[1]/a1 - 1.0),
                        std::fabs(sum/h(T, x) - 1.0));
        }
    }
    // (b) the adiabatic dilute probe: 2 % solute in a carrier with 1 % solvent vapour,
    //     saturated with the solvent (y_w = K_w(T0)), both inlets at 298.15 K, 20 cells
    Surf sf;
    const int M = 20;
    const double Gt = 0.02, Lt = 0.5, ys = 0.02, yw = 0.0313;
    SectionInput in;
    in.thermal = true; in.dilute = false; in.nCells = M; in.nSpecies = 1;
    in.gasInlet = {ys*Gt}; in.gasSolventInlet = yw*Gt; in.gasInert = Gt*(1.0 - ys - yw);
    in.liquidInlet = {0.0}; in.liquidSolventInlet = Lt; in.liquidInert = 0.0;
    in.gasInletT = 298.15; in.liquidInletT = 298.15;
    in.area.assign(M, 4.0); in.ky.assign(M, 1.5e-3); in.kx.assign(M, 8e-3);
    in.m.assign(M, 0.0);
    in.areaSolvent.assign(M, 4.0); in.kySolvent.assign(M, 1.8e-3);
    in.gamV.assign(M, 0.12); in.gamL.assign(M, 20.0);        // kW/K
    in.hGas = [&sf](double T, const std::vector<double>& z) { return sf.hGas(T, z); };
    in.hLiq = [&sf](double T, const std::vector<double>& z) { return sf.hLiq(T, z); };
    in.hBarGas = [&sf](int i, double T) { return sf.hv(i, T); };
    in.kValue = [&sf](int i, double T, const std::vector<double>&) { return sf.K(i, T); };
    const SectionResult r = solveSection(in);
    if (!r.converged) std::printf("NOT_CONVERGED %s\n", r.message.c_str());
    for (std::size_t i = 0; i < r.newtonHistory.size(); ++i)
    {
        std::printf("adiabatic_newton it=%zu residual=%.3e\n", i, r.newtonHistory[i]);
    }
    double qAbs = 0.0, Ws = 0.0, Ww = 0.0, Tmax = 0.0;
    int kmax = 0;
    for (int k = 0; k < M; ++k)
    {
        qAbs += r.absorptionHeat[k]; Ws += r.W[k]; Ww += r.WW[k];
        if (r.TL[k] > Tmax) { Tmax = r.TL[k]; kmax = k; }
    }
    const double scale = std::fabs(r.energyIn);
    std::printf("adiabatic_energy in=%.17g out=%.17g rel=%.3e rel_to_qabs=%.3e\n", r.energyIn,
                r.energyOut, std::fabs(r.energyOut - r.energyIn)/scale,
                std::fabs(r.energyOut - r.energyIn)/std::fabs(qAbs));
    // The heat of absorption emerges: released in the liquid, sum W (Hbar^L - Hbar^V); at
    // these surfaces Hbar^L - Hbar^V = -dHs (solute) and -lam (solvent) exactly.
    const double qHand = -(Ws*sf.dHs + Ww*sf.lam);
    std::printf("adiabatic_heat qAbs=%.17g q_hand=%.17g rel=%.3e Ws=%.6e Ww=%.6e\n", qAbs, qHand,
                std::fabs(qAbs/qHand - 1.0), Ws, Ww);
    // independent books: sensible heat taken up by the four end streams at T0 datum
    //   gas out: sum G_i cp_i (T_G0 - T0); liquid out: sum L_i cp_i (T_L,M-1 - T0) with the
    //   liquid cp of each species equal to its gas cp here (hl = hv - const)
    const double Gc = in.gasInert, G0s = r.G[0], G0w = r.GW[0];
    const double Ls = r.L[M - 1], Lw = r.LW[M - 1];
    const double sensOut = (Gc*sf.cp[2] + G0s*sf.cp[0] + G0w*sf.cp[1])*(r.TG[0] - sf.T0)
                         + (Ls*sf.cp[0] + Lw*sf.cp[1])*(r.TL[M - 1] - sf.T0);
    std::printf("adiabatic_books sensible_out=%.17g released=%.17g rel=%.3e TG_top=%.6f TL_bottom=%.6f"
                " TL_max=%.6f at_cell=%d\n", sensOut, qAbs, std::fabs(sensOut/qAbs - 1.0), r.TG[0],
                r.TL[M - 1], Tmax, kmax);
    // Euler's sum on the converged interface states
    double eul = 0.0;
    for (int k = 0; k < M; ++k)
    {
        std::vector<double> x(r.xIfull.begin() + 3*k, r.xIfull.begin() + 3*k + 3);
        double t = 0.0, sum = 0.0;
        for (double v : x) t += v;
        for (int i = 0; i < 3; ++i) { x[i] /= t; }
        for (int i = 0; i < 3; ++i) sum += x[i]*r.hBarLiq[3*k + i];
        eul = std::max(eul, std::fabs(sum/sf.hLiq(r.TI[k], x) - 1.0));
    }
    std::printf("adiabatic_euler max_rel=%.3e\n", eul);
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
    {
        // the bed's stages counted cell by cell (TransferUnits.H BedStages) on the kernel's own
        // state, as the packed absorber counts them: lambda is constant here, so the count is the
        // closed form, H_OG = 0.25 + 0.5*0.5 = 0.5 m, HETP = 0.5 ln(0.5)/(0.5 - 1) = ln 2 m
        A.M = 80;
        const Out o = run(A);
        Choupo::transferUnits::BedStages st;
        for (int k = 0; k < A.M; ++k)
        {
            const double dz = A.Z/A.M, y0 = o.r.G[k]/A.g, y1 = (k + 1 < A.M) ? o.r.G[k + 1]/A.g : A.yZ;
            st.add(A.g*dz*(o.r.yI[k] - o.r.yBar[k])/o.r.W[k], A.l/(A.ae*A.area*A.kx), A.m*A.g/A.l,
                   (y1 - y0)/(o.r.yBar[k] - A.m*o.r.xBar[k]));
        }
        // Kremser's cascade of N_th stages at that A leaves the gas where the bed does
        const double Af = st.absorptionFactor(), Nth = st.stages();
        const double left = (Af - 1.0)/(std::pow(Af, Nth + 1.0) - 1.0);          // (y0 - m x0)/(yZ - m x0)
        std::printf("A_stages counts=%d N=%.17g A=%.17g Nth=%.17g HETP=%.17g share=%.17g bed_left=%.17g kremser_left=%.17g\n",
                    int(st.counts()), st.transferUnits(), Af, Nth, st.HETP(A.Z), st.liquidShare(),
                    (o.y0 - A.m*A.x0)/(A.yZ - A.m*A.x0), left);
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
    thermalTests();
    std::printf("PACKED_SECTION_OK\n");
    return 0;
}
