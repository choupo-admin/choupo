/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
-------------------------------------------------------------------------------
\*---------------------------------------------------------------------------*/
/*
c715_packed_reaction_source_check -- C715 R1b: the reaction SOURCE of the packed section
(packed::solveSection, thermal block, design 7b.2-7b.5) on a synthetic system whose every
number is written here: solutes A (formula X) and B (XY), solvent w (Y), carrier Z;
A + w -> B in the liquid, r = k (x_A x_w - x_B/Ka) per kg of catalyst, S = nu r m_cat dz/Z.

Checks (each prints its number; exit 1 on any failure):
  1  zero kinetics and zero catalyst: every outlet bit-identical to the physical section;
  2  catalyst mass under M = 20/40/80/160 sums to the mass (round-off); the conversion
     converges at order 2 (box scheme);
  3  an adiabatic liquid (no transfer, no gas heat): the outlet T equals an independent
     adiabatic reactor on the same extent (bisection on the same surface), and the
     boundary energy closes on formation enthalpies (no -dH_r r term anywhere);
  4  elements per cell and at the boundary to round-off;
  5  the equilibrium limit: max_k |ln(Q_k/Ka)| -> 0 as k grows.

C677 S1, the linear reactive film of one solute (rows S1:<name>, read by
bin/curate/check_packed_section.py arm 12, which holds them to the closed solution):
  6  the bed of test A with a first-order reaction in the film, the bulk or both, on four
     meshes; in every cell the two face fluxes are those of the film solved on its own;
  7  the row whose liquid inlet is consumed 24 times over in one cell: no answer, and it says so;
  8  a = b = 1 is the section without the film arrays, bit for bit.

Build and run (no library is needed; the gate does this):
    P=src/unitOperations/separation/packed
    g++ -std=c++17 -O1 -Wall -Wextra -Wpedantic -I src test/c715_packed_reaction_source_check.cpp \
        $P/PackedSection.cpp $P/LinearReactiveFilm.cpp -o /tmp/prs
    /tmp/prs
*/

#include "unitOperations/separation/packed/LinearReactiveFilm.H"
#include "unitOperations/separation/packed/PackedSection.H"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <map>
#include <string>
#include <vector>

using namespace Choupo;

namespace
{
int failures = 0;
void check(bool ok, const std::string& what)
{
    std::printf("%s  %s\n", ok ? "PASS" : "FAIL", what.c_str());
    if (!ok) ++failures;
}

//  index 0 A, 1 B, 2 w (solvent), 3 Z (inert); formation enthalpies of the ideal gas, latent heats
const double hfV[4] = {-100.0e3, -424.0e3, -240.0e3, 0.0};
const double lam[4] = {30.0e3, 40.0e3, 44.0e3, 0.0};
const double cpV = 30.0, cpL = 75.0, Tref = 298.15, Rg = 8.314462618;
const double nu[3] = {-1.0, 1.0, -1.0};   // A, B, w
const double Ka = 50.0, Ea = 40.0e3, T0r = 320.0;

double hGas(double T, const std::vector<double>& z)
{ double h = 0.0; for (int i = 0; i < 4; ++i) h += z[i]*(hfV[i] + cpV*(T - Tref)); return h; }
double hLiq(double T, const std::vector<double>& z)
{ double h = 0.0; for (int i = 0; i < 4; ++i) h += z[i]*(hfV[i] - lam[i] + cpL*(T - Tref)); return h; }

struct Setup
{
    int M = 40;
    double k = 1.0e-2;          // kmol/(kg s) at T0r
    double mcat = 50.0;         // kg
    bool withSource = true;
    bool adiabaticLiquid = false;   // no transfer, no gas heat: the liquid alone reacts
};

packed::SectionInput input(const Setup& s)
{
    packed::SectionInput in;
    const int M = s.M, n = 2;
    in.nCells = M; in.nSpecies = n; in.thermal = true; in.dilute = false;
    in.tol = 1.0e-10; in.maxIter = 80;
    const double tiny = 1.0e-12;
    if (s.adiabaticLiquid)
    {
        in.gasInlet = {0.0, 0.0}; in.liquidInlet = {0.002, 0.0};
        in.gasSolventInlet = 0.0; in.liquidSolventInlet = 0.05;
    }
    else
    {
        in.gasInlet = {0.0005, 0.0}; in.liquidInlet = {0.0, 0.0};
        in.gasSolventInlet = 0.0002; in.liquidSolventInlet = 0.05;
    }
    in.gasInert = 0.01; in.liquidInert = 0.0;
    in.gasInletT = 330.0; in.liquidInletT = 315.0;
    in.area.assign(M*n, 10.0/M); in.ky.assign(M*n, 0.01); in.kx.assign(M*n, 0.05); in.m.assign(M*n, 1.0);
    in.areaSolvent.assign(M, 10.0/M); in.kySolvent.assign(M, 0.01);
    in.gamV.assign(M, s.adiabaticLiquid ? 0.0 : 0.05/M); in.gamL.assign(M, 0.5/M);
    in.hGas = hGas; in.hLiq = hLiq;
    in.hBarGas = [](int i, double T) { return hfV[i] + cpV*(T - Tref); };
    const bool ad = s.adiabaticLiquid;
    in.kValue = [ad, tiny](int i, double, const std::vector<double>&)
    { return ad ? tiny : (i == 0 ? 2.0 : (i == 1 ? 0.5 : 0.1)); };
    if (s.withSource)
    {
        const double k = s.k, share = s.mcat/M;
        in.source = [k, share](int, double T, const std::vector<double>& xb, std::vector<double>& S)
        {
            const double kT = k*std::exp(-Ea/Rg*(1.0/T - 1.0/T0r));
            const double r = kT*(xb[0]*xb[2] - xb[1]/Ka);
            for (int q = 0; q < 3; ++q) S[q] = nu[q]*r*share;
        };
    }
    return in;
}

double extentOf(const packed::SectionResult& r, int M)
{ double x = 0.0; for (int k = 0; k < M; ++k) x += r.source[k*3 + 1]; return x; }   // S_B = xi

bool same(const std::vector<double>& a, const std::vector<double>& b)
{ return a.size() == b.size() && (a.empty() || std::memcmp(a.data(), b.data(), a.size()*sizeof(double)) == 0); }

//  ---- C677 S1: the linear reactive film of one solute, on the bed of the external note's test A
//  (Z 1 m, g 20, l 60, ky 2, kx 3 mol/(m2 s), m 1.5, a_e 40 1/m), film share of the liquid 0.05.
//  The thermal block at one temperature: both phases of one heat capacity, no latent heat, a dry
//  gas and K_w = 0, so nothing but A moves.  Both inlets are the note's times 1e-6: the running
//  totals the block carries then differ from the note's frozen ones by 3e-9, and the recovery and
//  the two consumptions over what is absorbed do not depend on the scale.
struct FilmRow { std::string name; double Ha; bool film, bulk; double x0; int M0; };
packed::SectionInput filmInput(const FilmRow& r, int M)
{
    const double Z = 1.0, g = 20.0, l = 60.0, ky = 2.0, kx = 3.0, m = 1.5, ae = 40.0, phi = 0.05, sc = 1.0e-6;
    packed::SectionInput in;
    in.nCells = M; in.nSpecies = 1; in.thermal = true; in.dilute = false; in.tol = 1.0e-13; in.maxIter = 60;
    const double yZ = 0.003*sc, x0 = r.x0*sc;
    in.gasInlet = {g*yZ}; in.gasInert = g*(1.0 - yZ); in.gasSolventInlet = 0.0;
    in.liquidInlet = {l*x0}; in.liquidSolventInlet = l*(1.0 - x0); in.liquidInert = 0.0;
    in.gasInletT = in.liquidInletT = Tref;
    const double A = ae*Z/M;
    in.area.assign(M, A); in.ky.assign(M, ky); in.kx.assign(M, kx); in.m.assign(M, m);
    in.areaSolvent.assign(M, A); in.kySolvent.assign(M, ky);
    in.gamV.assign(M, 1.0); in.gamL.assign(M, 1.0);
    in.hGas = in.hLiq = [](double T, const std::vector<double>&) { return cpL*(T - Tref); };
    in.hBarGas = [](int, double T) { return cpL*(T - Tref); };
    in.kValue = [m](int i, double, const std::vector<double>&) { return i == 0 ? m : 0.0; };
    if (r.film)
    {
        const packed::FilmCoefficients c = packed::filmCoefficients(r.Ha);
        in.filmSolute = 0;
        in.filmA.assign(M, c.a); in.filmB.assign(M, c.b);
        in.filmNu = {-1.0, 1.0};                      // A -> solvent: the moles are kept
    }
    if (r.bulk)
    {
        const double kb = r.Ha*r.Ha*kx*ae*(1.0/phi - 1.0)*Z/M;   // k' c_L times the cell's bulk volume
        in.source = [kb](int, double, const std::vector<double>& xb, std::vector<double>& S)
        { S[0] = -kb*xb[0]; S[1] = kb*xb[0]; };
    }
    return in;
}
void filmRows()
{
    const std::vector<FilmRow> rows = {
        {"A", 0.0, true, false, 2.0e-4, 20}, {"S1-a", 0.3, true, true, 2.0e-4, 20}, {"S1-a0", 0.3, false, true, 2.0e-4, 20},
        {"S1-c", 2.0, true, false, 2.0e-4, 20}, {"S1-b", 2.0, true, true, 2.0e-4, 80}, {"S1-b0", 2.0, false, true, 2.0e-4, 80},
        {"S1-d'", 10.0, true, true, 0.0, 20}, {"S1-e", 10.0, true, false, 2.0e-4, 20}};
    double worst = 0.0;
    for (const auto& r : rows)
        for (int M = r.M0; M <= 8*r.M0; M *= 2)
        {
            const packed::SectionInput in = filmInput(r, M);
            const auto q = packed::solveSection(in);
            double film = 0.0, bulk = 0.0, xMin = 1.0e300;
            for (int k = 0; k < M; ++k)
            {
                if (!q.filmExtent.empty()) film += q.filmExtent[k];
                if (!q.source.empty()) bulk -= q.source[2*k];
                xMin = std::min(xMin, q.L[k]);
                if (!r.film) continue;
                //  the cell's two face fluxes against the film solved on its own (LinearReactiveFilm)
                packed::LinearFilmInput fi;
                fi.D_A = 1.0; fi.kL = in.kx[k]; fi.kG = in.ky[k]; fi.kprime = r.Ha*r.Ha*in.kx[k]*in.kx[k];
                fi.mc = 1.5; fi.CGb = q.yBar[k]; fi.Cb = q.xBar[k];
                const auto f = packed::linearReactiveFilm(fi);
                const double N0 = -q.W[k]/in.area[k], Nd = N0 - q.filmExtent[k]/in.area[k];
                worst = std::max({worst, std::fabs(N0/f.J0 - 1.0), std::fabs((Nd - f.Jdelta)/f.J0),
                                  std::fabs((q.filmExtent[k]/in.area[k] - f.consumed)/f.J0)});
            }
            const double absorbed = in.gasInlet[0] - q.G[0];
            std::printf("S1:%s M=%d converged=%d newton=%d recovery=%.15e filmShare=%.15e bulkShare=%.15e xOut=%.9e"
                        " closure=%.2e Lmin=%.2e\n", r.name.c_str(), M, int(q.converged), q.iterations,
                        absorbed/in.gasInlet[0], film/absorbed, bulk/absorbed, q.L[M - 1]/60.0*1.0e6,
                        (absorbed + in.liquidInlet[0] - q.L[M - 1] - film - bulk)/absorbed, xMin);
        }
    std::printf("S1cell worst=%.3e\n", worst);
    check(worst < 1.0e-7, "6  N_0, N_delta and N_0 - N_delta = k_L (a - b)(C_I + C_b) of every cell are those of the film alone");
    //  a rich liquid inlet consumed many times over in the first cell: the box means drive the leaving
    //  flow below zero and the Newton, which keeps flows positive, cannot reach the root (the unit refuses first)
    {
        const FilmRow r = {"S1-d", 10.0, true, true, 2.0e-4, 160};
        const auto q = packed::solveSection(filmInput(r, 160));
        const auto c = packed::filmCoefficients(10.0);
        const double theta = (100.0*3.0*40.0*19.0 + 40.0*3.0*100.0/c.a)/160.0/60.0;
        std::printf("S1stiff theta=%.4f converged=%d %s\n", theta, int(q.converged), q.message.c_str());
        check(!q.converged && theta > 1.8, "7  S1-d (theta 23.9 at M 160): the kernel says it has no answer");
    }
    //  a = b = 1 is the inert film, bit for bit, with a source beside it
    {
        packed::SectionInput a = input(Setup()), b = a;
        b.filmSolute = 0; b.filmA.assign(b.nCells, 1.0); b.filmB.assign(b.nCells, 1.0); b.filmNu = {-1.0, 1.0, -1.0};
        const auto p = packed::solveSection(a), q = packed::solveSection(b);
        const bool bit = p.converged && q.converged && same(p.G, q.G) && same(p.L, q.L) && same(p.W, q.W) && same(p.GW, q.GW)
            && same(p.LW, q.LW) && same(p.TG, q.TG) && same(p.TL, q.TL) && same(p.TI, q.TI) && same(p.xI, q.xI) && same(p.source, q.source);
        std::printf("S1bit same=%d\n", int(bit));
        check(bit, "8  Ha = 0 (a = b = 1): bit-identical to the section without the film arrays");
    }
}
}

int main()
{
    // ---- 1  zero kinetics / zero catalyst: bit-identical ---------------------------------
    {
        Setup ph; ph.withSource = false;
        Setup zk; zk.k = 0.0;
        Setup zc; zc.mcat = 0.0;
        const auto a = packed::solveSection(input(ph));
        const auto b = packed::solveSection(input(zk));
        const auto c = packed::solveSection(input(zc));
        std::printf("     converged: physical %d (%d steps), zero k %d, zero m_cat %d\n", int(a.converged), a.iterations,
                    int(b.converged), int(c.converged));
        check(a.converged && b.converged && c.converged, "1  the three sections converge");
        for (const auto* r : {&b, &c})
        {
            const bool bit = same(a.G, r->G) && same(a.L, r->L) && same(a.W, r->W) && same(a.GW, r->GW)
                && same(a.LW, r->LW) && same(a.TG, r->TG) && same(a.TL, r->TL) && same(a.TI, r->TI);
            check(bit, std::string("1  ") + (r == &b ? "zero kinetics" : "zero catalyst")
                  + ": G, L, W, solvent flows, T_G, T_L, T_I bit-identical to the physical section");
        }
    }
    // ---- 2  catalyst mass and order of convergence ---------------------------------------
    double X[4] = {0, 0, 0, 0};
    std::vector<packed::SectionResult> keep;
    {
        const int Ms[4] = {20, 40, 80, 160};
        for (int j = 0; j < 4; ++j)
        {
            Setup s; s.M = Ms[j];
            const auto r = packed::solveSection(input(s));
            double mSum = 0.0;
            for (int k = 0; k < s.M; ++k) mSum += s.mcat/s.M;
            const double rel = std::fabs(mSum - s.mcat)/s.mcat;
            std::printf("     M = %d: sum m_cat,k = %.17g kg (rel %.2e), Newton %d, extent %.12e kmol/s\n",
                        s.M, mSum, rel, r.iterations, r.converged ? extentOf(r, s.M) : 0.0);
            check(r.converged && rel <= 4.0*s.M*2.2e-16, "2  M = " + std::to_string(s.M) + ": converged, catalyst sums to the mass");
            X[j] = extentOf(r, s.M)/0.0005;   // conversion of the A fed
            keep.push_back(r);
        }
        const double p1 = std::log2(std::fabs(X[0] - X[1])/std::fabs(X[1] - X[2]));
        const double p = std::log2(std::fabs(X[1] - X[2])/std::fabs(X[2] - X[3]));
        std::printf("     conversion of A: %.10f %.10f %.10f %.10f; observed order %.3f (20/40/80), %.3f (40/80/160)\n",
                    X[0], X[1], X[2], X[3], p1, p);
        check(std::fabs(p - 2.0) < 0.15 && std::fabs(p - 2.0) <= std::fabs(p1 - 2.0),
              "2  conversion converges at order 2, approached as M grows (observed " + std::to_string(p) + ")");
        const auto& r = keep[1];
        const double gap = std::fabs(r.energyOut - r.energyIn)/std::fabs(r.energyIn);
        std::printf("     boundary energy (formation datum), M = 40: in %.9e kW, out %.9e kW, rel %.2e\n",
                    r.energyIn, r.energyOut, gap);
        check(gap < 1.0e-9, "3  the boundary energy closes on formation enthalpies with the source in");
    }
    // ---- 3  adiabatic liquid vs an independent adiabatic reactor on the same extent ------
    {
        Setup s; s.adiabaticLiquid = true; s.k = 5.0e-4;   // kinetic regime: 37 % of the A fed
        packed::SectionInput in = input(s);
        const auto r = packed::solveSection(in);
        if (!r.converged)
        {
            std::printf("     %s; history", r.message.c_str());
            for (double h : r.newtonHistory) std::printf(" %.2e", h);
            std::printf("\n");
        }
        check(r.converged, "3  the adiabatic-liquid section converges");
        const int M = s.M;
        const double xi = extentOf(r, M);
        //  the reactor: liquid in (A 0.002, w 0.05) at 315 K, extent xi, H_out = H_in, by bisection
        const std::vector<double> nIn = {0.002, 0.0, 0.05, 0.0};
        std::vector<double> nOut = {0.002 - xi, xi, 0.05 - xi, 0.0};
        auto tot = [](const std::vector<double>& v) { double t = 0; for (double q : v) t += q; return t; };
        auto frac = [&](std::vector<double> v) { const double t = tot(v); for (double& q : v) q /= t; return v; };
        const double Hin = tot(nIn)*hLiq(315.0, frac(nIn));
        double lo = 250.0, hi = 450.0;
        for (int it = 0; it < 200; ++it)
        {
            const double mid = 0.5*(lo + hi);
            ((tot(nOut)*hLiq(mid, frac(nOut)) - Hin) > 0.0 ? hi : lo) = mid;
        }
        const double Tcstr = 0.5*(lo + hi);
        std::printf("     extent %.9e kmol/s; T_L,out bed %.9f K, independent adiabatic reactor %.9f K, |dT| %.2e K"
                    " (rise %.4f K)\n", xi, r.TL[M - 1], Tcstr, std::fabs(r.TL[M - 1] - Tcstr), Tcstr - 315.0);
        check(std::fabs(r.TL[M - 1] - Tcstr) < 1.0e-6, "3  outlet T = the independent adiabatic reactor on the same extent");
    }
    // ---- 4  elements per cell and at the boundary ----------------------------------------
    {
        const auto& r = keep[1];
        const int M = 40;
        const packed::SectionInput in = input(Setup());
        //  atoms: X in A and B, Y in B and w, Z in the carrier
        auto atoms = [](double a, double b, double w, double z) { return std::vector<double>{a + b, b + w, z}; };
        auto gasFace = [&](int k) { return (k < M) ? atoms(r.G[k*2], r.G[k*2 + 1], r.GW[k], in.gasInert)
                                                    : atoms(in.gasInlet[0], in.gasInlet[1], in.gasSolventInlet, in.gasInert); };
        auto liqFace = [&](int k) { return (k >= 0) ? atoms(r.L[k*2], r.L[k*2 + 1], r.LW[k], in.liquidInert)
                                                     : atoms(in.liquidInlet[0], in.liquidInlet[1], in.liquidSolventInlet, in.liquidInert); };
        double cellMax = 0.0;
        for (int k = 0; k < M; ++k)
        {
            const auto gi = gasFace(k + 1), li = liqFace(k - 1), go = gasFace(k), lo = liqFace(k);
            for (int e = 0; e < 3; ++e)
                cellMax = std::max(cellMax, std::fabs(gi[e] + li[e] - go[e] - lo[e])/(gi[e] + li[e]));
        }
        const auto gi = gasFace(M), li = liqFace(-1), go = gasFace(0), lo = liqFace(M - 1);
        double bnd = 0.0;
        for (int e = 0; e < 3; ++e) bnd = std::max(bnd, std::fabs(gi[e] + li[e] - go[e] - lo[e])/(gi[e] + li[e]));
        std::printf("     element closure: cell max %.2e, boundary %.2e\n", cellMax, bnd);
        check(cellMax < 1.0e-9 && bnd < 1.0e-9, "4  elements close per cell and at the boundary");
    }
    // ---- 5  the equilibrium limit ---------------------------------------------------------
    {
        double prev = 1e300;
        bool falls = true;
        double last = 0.0;
        for (double k : {1.0e-1, 1.0e1, 1.0e3})
        {
            Setup s; s.k = k;
            const auto r = packed::solveSection(input(s));
            const int M = s.M;
            double worst = 0.0;
            for (int kc = 0; kc < M; ++kc)
            {
                //  the box means the rate reads
                auto face = [&](int j, double* x)
                {
                    const double a = (j >= 0) ? r.L[j*2] : 0.0, b = (j >= 0) ? r.L[j*2 + 1] : 0.0;
                    const double w = (j >= 0) ? r.LW[j] : 0.05;
                    const double t = a + b + w;
                    x[0] = a/t; x[1] = b/t; x[2] = w/t;
                };
                double xu[3], xl[3];
                face(kc - 1, xu); face(kc, xl);
                const double xa = 0.5*(xu[0] + xl[0]), xbB = 0.5*(xu[1] + xl[1]), xw = 0.5*(xu[2] + xl[2]);
                const double Q = xbB/(xa*xw);
                if (xa > 0.0 && xbB > 0.0) worst = std::max(worst, std::fabs(std::log(Q/Ka)));
            }
            std::printf("     k = %.0e: converged %d, max_k |ln(Q/Ka)| = %.3e\n", k, int(r.converged), worst);
            falls = falls && r.converged && worst < prev;
            prev = worst; last = worst;
        }
        check(falls && last < 1.0e-2, "5  ln(Q/Ka) -> 0 per cell as the rate constant grows");
    }
    filmRows();
    std::printf("%s: %d failure(s)\n", failures ? "FAIL" : "PASS", failures);
    return failures ? 1 : 0;
}
