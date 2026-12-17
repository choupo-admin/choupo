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

/*---------------------------------------------------------------------------*\
  SolventProperties -- temperature correlations of LIQUID WATER needed by the
  electrolyte models' Debye-Huckel / Born terms: the static relative
  permittivity epsilon_w(T) and the molar volume v_w(T).  Both are written in
  RELATIVE (anchored) form so that at the reference T = 25 C they return EXACTLY
  the values the 25 C electrolyte kernels were validated with
  (epsilon_w = 78.45, v_w = 1.807e-5 m3/mol) -- guaranteeing every 25 C golden
  master stays byte-identical while the off-25 C behaviour becomes physical.

  epsilon_w(T): Malmberg & Maryott, J. Res. NBS 56 (1956) 1 (US government, public
    domain): eps = 87.740 - 0.40008 t + 9.398e-4 t^2 - 1.410e-6 t^3  (t in C,
    0-100 C), used as a RATIO to the 25 C value and scaled to 78.45.
  rho_w(T):    Kell, J. Chem. Eng. Data 20 (1975) 97 (the standard public
    polynomial), used as a RATIO to anchor v_w to 1.807e-5 m3/mol at 25 C.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Advisory.H"

#include <cmath>
#include <iostream>
#include <sstream>
#include <string>

namespace Choupo {
namespace SolventProperties {

// Malmberg-Maryott static permittivity of water [-], t in degC.
inline double epsWaterMM(double t)
{
    return 87.740 - 0.40008 * t + 9.398e-4 * t * t - 1.410e-6 * t * t * t;
}

// Kell density of liquid water [kg/m^3], t in degC (0-100 C, 1 atm).
inline double rhoWaterKell(double t)
{
    const double num = 999.83952 + 16.945176 * t - 7.9870401e-3 * t * t
                     - 46.170461e-6 * t * t * t + 105.56302e-9 * t * t * t * t
                     - 280.54253e-12 * t * t * t * t * t;
    return num / (1.0 + 16.879850e-3 * t);
}

// epsilon_w(T) anchored to 78.45 at 25 C.  T in kelvin.
inline double epsWater(double T)
{
    const double t = T - 273.15;
    return 78.45 * epsWaterMM(t) / epsWaterMM(25.0);
}

// v_w(T) [m^3/mol] anchored to 1.807e-5 at 25 C.  T in kelvin.
inline double vWater(double T)
{
    const double t = T - 273.15;
    return 1.807e-5 * rhoWaterKell(25.0) / rhoWaterKell(t);
}

// Relative Debye-Huckel factor f(T) = (rho/rho25)^0.5 (eps25 T25 / (eps T))^1.5,
// = 1 at 25 C.  Multiplies the reference A_DH (eNRTL, mole-fraction) or A_phi
// (Pitzer, molality) so both stay byte-identical at 25 C and move physically off it.
// A_phi(T)/A_phi(298.15 K), CURATED against the evaluated Debye-Huckel
// table of Silvester & Pitzer, J. Phys. Chem. 81 (1977) 1822, Table II
// (0-300 C on the water saturation line).  Quintic in (T - 298.15) with the
// constant term pinned to EXACTLY 1 at 25 C (the reference surface every
// 25 C golden sits on); max |dev| vs the table 0.17 % over 0-300 C.
// The earlier closed form sqrt(rho)/(eps T)^1.5 was built on 0-100 C fits of
// eps(T)/rho(T) and drifted to +67 % at 300 C -- kept below for reference.
// Outside 273-573 K the polynomial is NOT data-backed: callers clamp to the
// endpoints (announce validity at the op level; a quintic extrapolates
// violently).
//  BELOW 273.15 K (lowT slice E1; Archer & Wang 1990).  The factor is the physical
//  water of Archer & Wang, J. Phys. Chem. Ref. Data 19 (1990) 371: A_phi = e^3
//  (2 pi N_A rho)^(1/2) / [3 (4 pi eps eps0 k T)^(3/2)] (Table 1) with eps from the
//  Kirkwood relation, eq. (1a) p. 373, and the correlation factor g from eq. (3)
//  p. 374 with the nine parameters of Table 2 (p. 375; b6 = -1246.311 K), at 0.1 MPa.
//  The density is Kell's polynomial extended below 0 C (rhoWaterKell); the paper used
//  Hill's equation above 250 K and Speedy & Angell below, neither of which is carried
//  here, and the extension reproduces Table 5 (p. 383) at 263.15, 268.15, 273.15 and
//  278.15 K to 3e-6 relative.  Valid 238.15-273.15 K; below 238.15 K the factor is
//  HELD at its 238.15 K value with zero slope and the run says so once
//  (`[aphi-span]`, category `validity`).  The branch is the ratio A_phi(T)/A_phi(298.15 K)
//  of the SAME formula, plus a smooth offset (c0 + (c1 - c0/tau) dT) exp(dT/tau),
//  dT = T - 273.15 K, tau = 10 K, that makes the factor and its slope continuous with
//  the quintic at 273.15 K (the raw jumps are 9.8e-4 in f and 5.3e-5 /K in df/dT,
//  0.1 % and 3.9 %).  Above 273.15 K the quintic is untouched.
//  Every electrolyte kernel (Davies, Pitzer, Bromley, Meissner, eNRTL, Edwards) reads
//  this one factor, so this is the one home of the announcement.
namespace aphiWater
{
inline double dRhoKellDT(double T)
{
    const double t = T - 273.15;
    const double num  = 999.83952 + 16.945176 * t - 7.9870401e-3 * t * t
                      - 46.170461e-6 * t * t * t + 105.56302e-9 * t * t * t * t
                      - 280.54253e-12 * t * t * t * t * t;
    const double dnum = 16.945176 - 2.0 * 7.9870401e-3 * t - 3.0 * 46.170461e-6 * t * t
                      + 4.0 * 105.56302e-9 * t * t * t - 5.0 * 280.54253e-12 * t * t * t * t;
    const double den = 1.0 + 16.879850e-3 * t;
    return (dnum * den - num * 16.879850e-3) / (den * den);
}

// A_phi [(kg/mol)^1/2] and dA_phi/dT [(kg/mol)^1/2 / K] of Archer & Wang at 0.1 MPa.
inline void evaluate(double T, double& A, double& dA)
{
    constexpr double b1 = -4.044525e-2, b2 = 103.6180, b3 = 75.32165, b4 = -23.23778,
                     b5 = -3.548184, b6 = -1246.311, b7 = 263307.7, b8 = -6.928953e-1,
                     b9 = -204.4473;
    constexpr double NA = 6.0221367e23, kB = 1.380658e-23, qe = 1.6021773e-19,
                     eps0 = 8.8541878e-12, alpha = 18.1458392e-30, mu = 6.1375776e-30,
                     Mw = 0.0180153, p = 0.1;
    const double pi = 3.14159265358979323846;
    const double x = T - 215.0;
    const double ex = std::exp(b6 / T + b7 / (T * T) + b8 * p / T + b9 * p / (T * T));
    const double dex = ex * (-b6 / (T * T) - 2.0 * b7 / (T * T * T) - b8 * p / (T * T)
                             - 2.0 * b9 * p / (T * T * T));
    const double s  = b1 * p / T + b2 / std::sqrt(T) + b3 / x + b4 / std::sqrt(x)
                    + b5 / std::pow(x, 0.25) + ex;
    const double ds = -b1 * p / (T * T) - 0.5 * b2 / (T * std::sqrt(T)) - b3 / (x * x)
                    - 0.5 * b4 / (x * std::sqrt(x)) - 0.25 * b5 / std::pow(x, 1.25) + dex;
    const double rho  = rhoWaterKell(T - 273.15);
    const double drho = dRhoKellDT(T);
    const double g  = 1.0 + s * rho / 1000.0;
    const double dg = (ds * rho + s * drho) / 1000.0;
    const double c  = mu * mu / (3.0 * eps0 * kB);               // g*c/T added to alpha
    const double k1 = NA / (3.0 * Mw);                           // R = k1 rho (alpha + g c/T)
    const double inner  = alpha + g * c / T;
    const double R  = k1 * rho * inner;
    const double dR = k1 * (drho * inner + rho * c * (dg / T - g / (T * T)));
    const double B  = 1.0 + 9.0 * R;
    const double eps = (B + std::sqrt(B * B + 8.0)) / 4.0;
    const double deps = dR * 9.0 / (2.0 + 1.0 / (eps * eps));  // F(eps) = (2 eps - 1 - 1/eps)/9
    const double pref = qe * qe * qe * std::sqrt(2.0 * pi * NA) / 3.0;
    const double den  = std::pow(4.0 * pi * eps0 * kB, 1.5);
    A = pref * std::sqrt(rho) / (den * std::pow(eps * T, 1.5));
    dA = A * (0.5 * drho / rho - 1.5 * (deps / eps + 1.0 / T));
}

inline double quintic(double T)
{
    const double x = T - 298.15;
    return 1.0 + x*(1.67320874e-03 + x*(7.92300440e-06
              + x*(3.05989121e-08 + x*(-2.51844044e-10 + x*7.57942218e-13))));
}

inline double dQuintic(double T)
{
    const double x = T - 298.15;
    return 1.67320874e-03 + x*(2.0*7.92300440e-06
              + x*(3.0*3.05989121e-08 + x*(4.0*-2.51844044e-10 + x*5.0*7.57942218e-13)));
}

// f(T) and df/dT for 238.15 K <= T <= 273.15 K (smooth join to the quintic).
inline void factor(double T, double& f, double& df)
{
    struct Ref { double A25, c0, c1; };
    static const Ref r = []
    {
        double A, dA;
        evaluate(298.15, A, dA);
        Ref q; q.A25 = A;
        double A0, dA0;
        evaluate(273.15, A0, dA0);
        q.c0 = quintic(273.15) - A0 / A;
        q.c1 = dQuintic(273.15) - dA0 / A;
        return q;
    }();
    constexpr double tau = 10.0;
    double A, dA;
    evaluate(T, A, dA);
    const double dT = T - 273.15;
    const double e = std::exp(dT / tau);
    const double lin = r.c0 + (r.c1 - r.c0 / tau) * dT;
    f  = A / r.A25 + lin * e;
    df = dA / r.A25 + (r.c1 - r.c0 / tau) * e + lin * e / tau;
}
} // namespace aphiWater

inline void announceDebyeHuckelClamp(double T)
{
    static const std::string key = "aphiSpan:below238";
    auto& log = AdvisoryLog::instance();
    if (log.passHas(key)) return;       // hot path: stop before building text
    std::ostringstream m;
    m << "Debye-Hueckel factor requested at T = " << T << " K, BELOW 238.15 K, the"
         " lower edge of the water dielectric correlation of Archer & Wang 1990"
         " (J. Phys. Chem. Ref. Data 19, 371; 238.15-823.15 K): A_phi is HELD at its"
         " 238.15 K value and its temperature slope is exactly ZERO, so the"
         " Debye-Hueckel enthalpy of dilution (A_L = 4 R T^2 dA_phi/dT) and its"
         " heat-capacity term are 0 here, and the activity coefficients carry the"
         " 238.15 K water; the clamp is the engine's, not a measurement";
    if (log.addAnnouncedOnce(key, "validity", "warning", "Debye-Hueckel factor (water)",
                             m.str()))
        std::cerr << "[aphi-span] " << m.str()
                  << ".  Read the result with that in mind.\n";
}

inline double debyeHuckelFactor(double T)
{
    if (T < 273.15)
    {
        if (T < 238.15) announceDebyeHuckelClamp(T);
        double f, df;
        aphiWater::factor(T < 238.15 ? 238.15 : T, f, df);
        return f;
    }
    const double Tc = (T > 573.15 ? 573.15 : T);
    return aphiWater::quintic(Tc);
}

// d debyeHuckelFactor / dT [1/K]: above 273.15 K the slope of the SAME fitted quintic
// (Horner); 238.15-273.15 K the slope of the Archer & Wang branch; zero outside
// 238.15-573.15 K, where the factor is held.
inline double dDebyeHuckelFactorDT(double T)
{
    if (T < 238.15 || T > 573.15) return 0.0;
    if (T < 273.15)
    {
        double f, df;
        aphiWater::factor(T, f, df);
        return df;
    }
    return aphiWater::dQuintic(T);
}

// the pre-2026-07-02 closed form (0-100 C fits; reference only)
inline double debyeHuckelFactorLowT(double T)
{
    constexpr double T25 = 298.15, eps25 = 78.45;
    const double rhoRatio = rhoWaterKell(T - 273.15) / rhoWaterKell(25.0);
    return std::sqrt(rhoRatio) * std::pow(eps25 * T25 / (epsWater(T) * T), 1.5);
}

} // namespace SolventProperties
} // namespace Choupo
