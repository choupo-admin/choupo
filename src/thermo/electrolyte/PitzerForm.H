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
File
    Choupo::electrolyte::PitzerForm

Description
    The ONE Pitzer ion-interaction FORM, shared by the single-salt kernel
    (PitzerSingleSalt, the validation oracle) and the multi-ion HMW activity
    model (PitzerHMW).  Pure inline functions, NO state -- every term of the
    glass-box Pitzer surface lives here exactly once, so the two callers can
    never drift (the forum's single-source-of-math rule).

    THE BUILDING BLOCKS (Pitzer 1973; Pitzer 1991 "Activity Coefficients in
    Electrolyte Solutions" 2nd ed., ch. 3; Harvie, Moller & Weare 1984 for the
    HMW assembly):

      Universal constants:  b = 1.2 (the DH closest-approach), A_phi(25 C) =
      0.3915 (the osmotic Debye-Huckel slope on the molality scale; Pitzer &
      Mayorga 1973), scaled in T by SolventProperties::debyeHuckelFactor(T).
      The two Pitzer kernels (PitzerSingleSalt, PitzerHMW) use this value.

      ONE TEMPERATURE FACTOR, FOUR 25 C ANCHORS (stated, not unified).  Every
      aqueous electrolyte kernel scales its Debye-Huckel slope by the SAME
      debyeHuckelFactor(T), so the families agree about how the SOLVENT
      changes with T.  They do NOT share the 25 C value: each carries the
      anchor of its own source, which on the molality-scale A_phi reads
        Pitzer   0.3915                         (this file, aPhiRef25)
        eNRTL    A_DH 2.9127 x sqrt(Mw/1000) = 0.39094   (ENRTLSingleSalt.H,
                                                          ENRTLMultiSalt.H)
        Davies   A = 0.51 (log10) -> ln10 x 0.51/3 = 0.39144
                                                (AqueousActivity.cpp)
        Edwards  2.303 x 0.5108/3 = 0.39213     (EdwardsPitzer.cpp)
      -- a 0.3 % spread in the limiting slope (eNRTL -0.14 %, Davies
      -0.015 %, Edwards +0.16 % against Pitzer).  On a Pitzer Debye-Huckel
      term a 0.16 % slope moves gamma by ~0.1 % for a 1-1 salt at I = 1 and
      ~0.4 % for a 2-2 salt.  The eNRTL mixed-solvent kernel takes its A_phi
      from the case.  Unifying them is a decision (it moves every
      non-Pitzer golden in its last digits), not a correction made here.

      Debye-Huckel term of F (the long-range part of ln gamma):
        fGamma(I) = -A_phi [ sqrt(I)/(1 + b sqrt(I)) + (2/b) ln(1 + b sqrt(I)) ]

      Debye-Huckel term of the osmotic coefficient:
        fPhi(I)   = -A_phi sqrt(I)/(1 + b sqrt(I))

      The short-range g-functions (x = alpha sqrt(I)):
        g(x)  =  2 [1 - (1 + x) e^-x] / x^2
        gp(x) = -2 [1 - (1 + x + x^2/2) e^-x] / x^2     (Pitzer's g')
      used to build, for a (cation,anion) pair with virials beta0,beta1,beta2:
        B^gamma_ca = beta0 + beta1 g(a1 sqrt I) + beta2 g(a2 sqrt I)   [in 2B_ca]
        B'_ca      = [beta1 gp(a1 sqrt I) + beta2 gp(a2 sqrt I)] / I    [in F]
        B^phi_ca   = beta0 + beta1 e^{-a1 sqrt I} + beta2 e^{-a2 sqrt I}
        C^gamma_ca = C^phi_ca / (2 sqrt(|z_c z_a|))

    THE SINGLE-SALT REDUCTION (the oracle's anchor) ----------------------------
    For ONE salt the HMW double sums collapse to the closed single-salt kernel.
    The single-salt mean-activity B-term uses the grouping
        bGammaSingleSalt(alpha, beta, I)
          = (2 beta / (alpha^2 I)) [1 - (1 + alpha sqrt I - alpha^2 I / 2) e^{-alpha sqrt I}]
    which is ALGEBRAICALLY  beta (g(x) + e^-x)  with x = alpha sqrt(I) -- i.e.
    the HMW B^gamma combined with the I B' contribution for a single salt.  It is
    kept here in its ORIGINAL associativity (verbatim from the pre-refactor
    PitzerSingleSalt::lnGammaPM) so the refactor is BYTE-IDENTICAL: the enthalpy
    goldens (pitzer*, enthalpy_naoh_water, L_phi cases) do not move.  The HMW
    model instead uses g()/gp() directly; verify() proves the two agree to FP.
\*---------------------------------------------------------------------------*/

#pragma once

#include "thermo/electrolyte/SolventProperties.H"

#include <cmath>
#include <utility>

namespace Choupo {
namespace electrolyte {
namespace PitzerForm {

// Universal Pitzer constants (molality scale, 25 C base).
constexpr double bDH       = 1.2;     // Debye-Huckel closest-approach parameter
constexpr double aPhiRef25 = 0.3915;  // osmotic DH slope, water, 25 C

// A_phi(T): the 25 C osmotic Debye-Huckel slope scaled by the Born-Bjerrum
// factor eps_w(T), rho_w(T) (= 0.3915 at 25 C).  The Pitzer families' A_phi:
// PitzerHMW calls this; PitzerSingleSalt::aPhi(T) evaluates the same product
// from its own A_phi member (default 0.3915, the same value).  The eNRTL,
// Davies and Edwards kernels share the FACTOR, not the anchor -- see the
// header above.
inline double aPhi(double T)
{
    return aPhiRef25 * SolventProperties::debyeHuckelFactor(T);
}

// d A_phi / dT [1/K].  A_phi(T) is a fitted quintic clamped to 273.15-573.15 K
// (SolventProperties::debyeHuckelFactor), so this is that fit's slope, zero outside.
inline double daPhi_dT(double T)
{
    return aPhiRef25 * SolventProperties::dDebyeHuckelFactorDT(T);
}

// Long-range Debye-Huckel term of ln gamma:
//   fGamma = -A_phi [ sqrt(I)/(1 + b sqrt(I)) + (2/b) ln(1 + b sqrt(I)) ]
inline double fGamma(double I, double A)
{
    const double sI = std::sqrt(I);
    return -A * (sI / (1.0 + bDH * sI) + (2.0 / bDH) * std::log(1.0 + bDH * sI));
}

// Long-range Debye-Huckel term of the osmotic coefficient:
//   fPhi = -A_phi sqrt(I) / (1 + b sqrt(I))
inline double fPhi(double I, double A)
{
    const double sI = std::sqrt(I);
    return -A * sI / (1.0 + bDH * sI);
}

// Pitzer g(x) = 2[1 - (1 + x) e^-x] / x^2  (x = alpha sqrt(I)); -> 1 as x -> 0.
inline double g(double x)
{
    if (x <= 0.0) return 0.0;
    return 2.0 * (1.0 - (1.0 + x) * std::exp(-x)) / (x * x);
}

// Pitzer g'(x) = -2[1 - (1 + x + x^2/2) e^-x] / x^2  (x = alpha sqrt(I)).
inline double gp(double x)
{
    if (x <= 0.0) return 0.0;
    return -2.0 * (1.0 - (1.0 + x + 0.5 * x * x) * std::exp(-x)) / (x * x);
}

// B^gamma_ca = beta0 + beta1 g(a1 sqrt I) + beta2 g(a2 sqrt I)  (the term in 2B_ca).
inline double Bgamma(double I, double beta0, double beta1, double beta2,
                     double alpha1, double alpha2)
{
    const double sI = std::sqrt(I);
    double Bg = beta0 + beta1 * g(alpha1 * sI);
    if (beta2 != 0.0) Bg += beta2 * g(alpha2 * sI);
    return Bg;
}

// B'_ca = [beta1 g'(a1 sqrt I) + beta2 g'(a2 sqrt I)] / I  (the term entering F).
inline double Bprime(double I, double beta1, double beta2,
                     double alpha1, double alpha2)
{
    if (I <= 0.0) return 0.0;
    const double sI = std::sqrt(I);
    double Bp = beta1 * gp(alpha1 * sI);
    if (beta2 != 0.0) Bp += beta2 * gp(alpha2 * sI);
    return Bp / I;
}

// B^phi_ca = beta0 + beta1 e^{-a1 sqrt I} + beta2 e^{-a2 sqrt I}  (osmotic form).
inline double Bphi(double I, double beta0, double beta1, double beta2,
                   double alpha1, double alpha2)
{
    const double sI = std::sqrt(I);
    double bp = beta0 + beta1 * std::exp(-alpha1 * sI);
    if (beta2 != 0.0) bp += beta2 * std::exp(-alpha2 * sI);
    return bp;
}

// C^gamma_ca = C^phi_ca / (2 sqrt(|z_c z_a|)) -- the activity-coeff C-coefficient.
inline double Cgamma(double Cphi, double zc, double za)
{
    return Cphi / (2.0 * std::sqrt(std::fabs(zc * za)));
}

// ---- the higher-order electrostatic mixing functions J(x), J'(x), J''(x) ----
// (Pitzer 1975, "Thermodynamics of electrolytes. V. Effects of higher-order
//  electrostatic terms", J. Solution Chem. 4, 249; Pitzer 1991, "Activity
//  Coefficients in Electrolyte Solutions" 2nd ed., ch. 3.)
//
// For two ions of the SAME sign but DIFFERENT charge the mixing parameter gains
// an ionic-strength-dependent electrostatic term E_theta(I) built from
//   J(x) = x/4 - 1 + (1/x) Int_0^inf [1 - exp(q)] y^2 dy,  q = -(x/y) e^{-y}.
// The engine evaluates this integral EXACTLY (to double precision), two ways:
//
//  x <= 2: the convergent series of x J(x), from the Mellin transform
//      G(s) = -Gamma(s) Gamma(3+s) (-s)^{-(3+s)} closed over its double poles
//      at s = -n (n >= 3):
//        J(x) = sum_{n>=3} c_n x^{n-1} [A_n - ln x],
//        c_n = n^{n-3} / (n! (n-3)!),  A_n = psi(n+1) + psi(n-2) - ln n - (n-3)/n.
//      Leading term J ~ (x^2/6)(-ln x - 0.41970), so J -> 0 like x^2 ln x and
//      E_theta -> 0 at infinite dilution (the limiting law is untouched).
//  x > 2:  J = x/4 - 1 + R(x), R a 40-term Chebyshev series in z, linear in
//      u = x^{-0.1} over x in [2, 1e10] (Harvie's variable); its coefficients
//      jChebR are interpolated from 40-digit quadrature of the integral by
//      bin/curate/gen_pitzer_etheta_J.py.  Above 1e10, R < 1e-6 against
//      J > 2.5e9: J = x/4 - 1 to the last bit.
// J' and J'' are the exact derivatives of the same two representations.
//
// Verified (gen_pitzer_etheta_J.py --verify, 2026-12-16): J, J' and J'' against
// quadrature (J' and J'' by central differences of it) at 65 x in [1e-6, 1e3],
// worst relative departure printed in the Theory Guide (\label{sec:hmw-etheta}).
// verifyJ() below repeats eight spot values in every run.
//
// What it replaced (lowT E0, 2026-12-16): Pitzer's 1975 four-constant
// approximation x / (4 + 4.581 x^-0.7237 exp(0.0120 x^0.528)), low by 0.3-1.9 %
// over x = 0.1-50 (J(1) 0.11579 against 0.11644).  The geochemical program of
// Plummer et al. (1988, USGS WRI 88-4153, p. 197, DATA AK; p. 250, BDK) does NOT
// use it: it uses Harvie's 2 x 21-term Chebyshev fit, about 2e-9 relative in J,
// which the table here supersedes.
constexpr double jSeriesMaxX = 2.0;
constexpr double jChebXmax   = 1.0e10;
// generated by bin/curate/gen_pitzer_etheta_J.py (40 terms)
constexpr double jChebR[40] = {
    2.69794735196447144e-01, 4.08040519785987710e-01, 1.52572896362192317e-01,
    -6.74656702940750093e-03, -2.86628235653007858e-02, -5.38661557302106894e-03,
    3.68375141704619389e-03, 1.34880100124078954e-03, -3.22660229929425980e-04,
    -1.93366329151510238e-04, 1.38715952373838659e-05, 1.85288254002341565e-05,
    9.88896727822454652e-07, -1.06643486666930100e-06, -2.38940661050826645e-07,
    5.36924711379656792e-09, 1.73577597566491832e-08, 5.30804903034816250e-09,
    3.31462103173600179e-10, -3.61313368462690400e-10, -1.66476821584091795e-10,
    -2.64255485356794068e-11, 7.35777083133307989e-12, 5.81255950793941416e-12,
    1.48560935222206885e-12, -7.90648025004450276e-14, -2.10887509150959993e-13,
    -7.70518980691322825e-14, -5.41233805480954005e-15, 7.63868490206776498e-15,
    3.90970221777530812e-15, 6.29440531785633332e-16, -2.62985774549599453e-16,
    -1.97969869736267001e-16, -4.75435319947781286e-17, 7.69155804597600345e-18,
    1.00818629904351107e-17, 3.18812998779108327e-18, -1.31155979404475439e-19,
    -5.07647661944550649e-19,
};

// The series coefficients c_n and A_n, n = 3 .. 3+kJSeriesTerms-1, built once.
constexpr int kJSeriesTerms = 60;
struct JSeriesTable
{
    double c[kJSeriesTerms];
    double A[kJSeriesTerms];
    JSeriesTable()
    {
        const double euler = 0.57721566490153286061;
        for (int k = 0; k < kJSeriesTerms; ++k)
        {
            const int n = k + 3, m = n - 3;
            double Hn = 0.0, Hm = 0.0;                  // harmonic numbers
            for (int i = 1; i <= n; ++i) Hn += 1.0 / i;
            for (int i = 1; i <= m; ++i) Hm += 1.0 / i;
            c[k] = std::exp(m * std::log(double(n)) - std::lgamma(n + 1.0)
                            - std::lgamma(m + 1.0));
            A[k] = (Hn - euler) + (Hm - euler) - std::log(double(n))
                 - double(m) / n;
        }
    }
};
inline const JSeriesTable& jSeriesTable()
{
    static const JSeriesTable t;
    return t;
}

// {J, J', J''} at x > 0.  One home: Jfunc / Jprime / Jsecond read it.
struct JValues { double J, Jp, Jpp; };
inline JValues Jall(double x)
{
    if (!(x > 0.0)) return {0.0, 0.0, 0.0};
    if (x <= jSeriesMaxX)
    {
        // J   = sum c x^{n-1} (A - L)
        // J'  = sum c x^{n-2} [(n-1)(A - L) - 1]
        // J'' = sum c x^{n-3} [(n-2)((n-1)(A - L) - 1) - (n-1)],   L = ln x
        const JSeriesTable& t = jSeriesTable();
        const double L = std::log(x);
        double J = 0.0, Jp = 0.0, Jpp = 0.0, xp = 1.0;   // xp = x^{n-3}
        for (int k = 0; k < kJSeriesTerms; ++k)
        {
            const double n = k + 3.0;
            const double a = t.A[k] - L;
            const double b = (n - 1.0) * a - 1.0;
            const double cx = t.c[k] * xp;
            const double tJ = cx * x * x * a;
            J   += tJ;
            Jp  += cx * x * b;
            Jpp += cx * ((n - 2.0) * b - (n - 1.0));
            if (k > 4 && std::fabs(tJ) < 1.0e-18 * std::fabs(J)) break;
            xp *= x;
        }
        return {J, Jp, Jpp};
    }
    if (x >= jChebXmax) return {0.25 * x - 1.0, 0.25, 0.0};
    // Chebyshev series R(z) and its z-derivatives by Clenshaw (value, first
    // and second derivative recurrences), then the chain rule through
    // z = (2u - (ub + ua)) / (ub - ua),  u = x^{-0.1}.
    static const double ua = std::pow(jChebXmax, -0.1);
    static const double ub = std::pow(jSeriesMaxX, -0.1);
    const double u = std::pow(x, -0.1);
    const double z = (2.0 * u - (ub + ua)) / (ub - ua);
    double b0 = 0.0, b1 = 0.0, b2 = 0.0;      // value
    double d0 = 0.0, d1 = 0.0, d2 = 0.0;      // dR/dz
    double e0 = 0.0, e1 = 0.0, e2 = 0.0;      // d2R/dz2
    for (int k = 39; k >= 0; --k)
    {
        // T_k: b_k = 2z b_{k+1} - b_{k+2} + a_k; derivatives by differentiating
        // the recurrence: d_k = 2 b_{k+1} + 2z d_{k+1} - d_{k+2},
        //                 e_k = 4 d_{k+1} + 2z e_{k+1} - e_{k+2}.
        const double a = (k == 0) ? 0.0 : jChebR[k];
        b0 = 2.0 * z * b1 - b2 + a;
        d0 = 2.0 * b1 + 2.0 * z * d1 - d2;
        e0 = 4.0 * d1 + 2.0 * z * e1 - e2;
        if (k > 0) { b2 = b1; b1 = b0; d2 = d1; d1 = d0; e2 = e1; e1 = e0; }
    }
    // f = a_0 + (b_1' z - b_2') with the k = 0 step taken with a_0 = 0 above:
    // the standard closure f = b0 - z b1 (with b0 from the a_0 = 0 step) + a_0.
    const double R   = jChebR[0] + (b0 - z * b1);
    const double Rz  = d0 - (b1 + z * d1);
    const double Rzz = e0 - (2.0 * d1 + z * e1);
    const double dzdu  = 2.0 / (ub - ua);
    const double dudx  = -0.1 * u / x;
    const double d2udx = 0.11 * u / (x * x);
    const double zx  = dzdu * dudx;
    const double zxx = dzdu * d2udx;
    return {0.25 * x - 1.0 + R, 0.25 + Rz * zx, Rzz * zx * zx + Rz * zxx};
}

inline double Jfunc(double x)   { return Jall(x).J; }
inline double Jprime(double x)  { return Jall(x).Jp; }
inline double Jsecond(double x) { return Jall(x).Jpp; }

// ---- the unsymmetrical higher-order electrostatic mixing term E_theta -------
// For two like-sign ions i, j (charges z_i, z_j, SAME sign) at ionic strength I,
// with x_ij = 6 z_i z_j A_phi sqrt(I)  (note z_i z_j > 0 for like-sign):
//   E_theta_ij(I)  = (z_i z_j / 4I) [ J(x_ij) - 0.5 J(x_ii) - 0.5 J(x_jj) ]
//   E_theta'_ij(I) = -(E_theta_ij / I)
//                  + (z_i z_j / 8 I^2) [ x_ij J'(x_ij)
//                                        - 0.5 x_ii J'(x_ii) - 0.5 x_jj J'(x_jj) ]
// For z_i == z_j (SAME charge): x_ij == x_ii == x_jj so the bracket vanishes
// IDENTICALLY -> E_theta = E_theta' = 0 (this is why same-charge mixing, and
// every single salt, is untouched -- the constant-theta path for those pairs).
// Result returned as the pair {E_theta, E_theta'}.
inline std::pair<double, double> Etheta(double zi, double zj, double I, double A)
{
    if (I <= 0.0 || zi == zj) return {0.0, 0.0};
    const double sI   = std::sqrt(I);
    const double xij  = 6.0 * zi * zj * A * sI;
    const double xii  = 6.0 * zi * zi * A * sI;
    const double xjj  = 6.0 * zj * zj * A * sI;
    const double zz   = zi * zj;
    const double Et   = (zz / (4.0 * I))
                      * (Jfunc(xij) - 0.5 * Jfunc(xii) - 0.5 * Jfunc(xjj));
    const double Etp  = -Et / I
                      + (zz / (8.0 * I * I))
                        * (xij * Jprime(xij)
                           - 0.5 * xii * Jprime(xii) - 0.5 * xjj * Jprime(xjj));
    return {Et, Etp};
}

// {dE_theta/dA, dE_theta'/dA} at fixed I (A = A_phi): every x_ij = 6 z_i z_j A sqrt(I)
// is linear in A, so dx/dA = x/A and
//   dE/dA  = (zz/4I) [ x_ij J'(x_ij) - 0.5 x_ii J'(x_ii) - 0.5 x_jj J'(x_jj) ] / A
//   dE'/dA = -(dE/dA)/I + (zz/8I^2) [ h(x_ij) - 0.5 h(x_ii) - 0.5 h(x_jj) ] / A,
//   h(x) = x (J'(x) + x J''(x)) = d(x J')/d ln x.
// Times dA_phi/dT it gives the part of dPhi/dT that follows the Debye-Huckel slope.
inline std::pair<double, double> dEtheta_dA(double zi, double zj, double I, double A)
{
    if (I <= 0.0 || zi == zj || A == 0.0) return {0.0, 0.0};
    const double sI  = std::sqrt(I);
    const double xij = 6.0 * zi * zj * A * sI;
    const double xii = 6.0 * zi * zi * A * sI;
    const double xjj = 6.0 * zj * zj * A * sI;
    const double zz  = zi * zj;
    auto xJp  = [](double x) { return x * Jprime(x); };
    auto xJpp = [](double x) { return x * (Jprime(x) + x * Jsecond(x)); };
    const double dEt  = (zz / (4.0 * I * A))
                      * (xJp(xij) - 0.5 * xJp(xii) - 0.5 * xJp(xjj));
    const double dEtp = -dEt / I
                      + (zz / (8.0 * I * I * A))
                        * (xJpp(xij) - 0.5 * xJpp(xii) - 0.5 * xJpp(xjj));
    return {dEt, dEtp};
}

// Glass-box self-check on J(x) (called from PitzerHMW::verify): J against the
// 40-digit quadrature of its defining integral (gen_pitzer_etheta_J.py, j_quad)
// at eight x spanning both representations and the switch at x = 2.  Returns
// the max relative deviation; the caller refuses above 1e-12 (the exact J is
// good to about 1e-15; Pitzer's 1975 approximation it replaced was 5e-3 off at
// x = 1, Harvie's Chebyshev fit 2e-9).
inline double verifyJ()
{
    struct { double x, J; } tab[] = {
        {1.0e-6, 2.2326357301589423772e-12}, {1.0e-3, 1.0825416772670342959e-6},
        {0.1,    0.003602732728594017546},   {1.0,    0.11643721706446233743},
        {2.0,    0.29416078280453909722},    {10.0,   2.063284228772114701},
        {100.0,  24.238615153285567947},     {1000.0, 249.07100706609306587}
    };
    double maxDev = 0.0;
    for (const auto& t : tab)
    {
        const double dev = std::fabs(Jfunc(t.x) - t.J) / std::fabs(t.J);
        if (dev > maxDev) maxDev = dev;
    }
    return maxDev;
}

// ---- the single-salt reduction (oracle anchor; verbatim associativity) ------
// bGammaSingleSalt(alpha, beta, I) = (2 beta/(a^2 I)) [1 - (1 + a sqrt I -
//   a^2 I / 2) e^{-a sqrt I}].  Algebraically beta (g(x) + e^-x); kept in its
//   ORIGINAL form so PitzerSingleSalt stays byte-identical after the refactor.
inline double bGammaSingleSalt(double alpha, double beta, double I)
{
    if (beta == 0.0) return 0.0;        // 1:1 / 2:1 / 1:2: no second-range term
    const double sI = std::sqrt(I);
    const double aI = alpha * alpha * I;
    const double asI = alpha * sI;
    return (2.0 * beta / aI) * (1.0 - (1.0 + asI - 0.5 * aI) * std::exp(-asI));
}

} // namespace PitzerForm
} // namespace electrolyte
} // namespace Choupo
