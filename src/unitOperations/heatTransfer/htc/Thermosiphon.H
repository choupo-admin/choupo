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
Namespaces
    Choupo::flowBoiling, Choupo::thermosiphon

Description
    The VERTICAL THERMOSIPHON REBOILER (C565 slice 2): boiling INSIDE vertical
    tubes, the liquid driven round the loop column sump -> inlet line -> tubes
    -> return line -> column by the density difference alone.  Pure arithmetic
    on properties the caller priced; nothing here touches a thermo package.

    1.  CHEN'S FLOW-BOILING COEFFICIENT (flowBoiling::chen).

            h = h_mic + h_mac                               (Chen eq. 18)
            h_mac = 0.023 Re_L^0.8 Pr_L^0.4 (k_L/D) F       (Chen eq. 9)
            h_mic = S h_FZ                                  (Chen eq. 17)
            h_FZ  = 0.00122 k_L^0.79 cp_L^0.45 rho_L^0.49
                    / (sigma^0.5 mu_L^0.29 h_fg^0.24 rho_V^0.24)
                    dT_e^0.24 dP_sat^0.75                   (Forster-Zuber)

        Re_L = G (1 - x) D / mu_L is the LIQUID fraction flowing alone.  Chen
        printed F(1/X_tt) and S(Re_L F^1.25) as GRAPHS only (his Figs. 6 and
        7, p. 326).  The closed forms used here are LATER CURVE FITS of those
        two figures, as printed by Serth & Lestina eqs. (9.70)-(9.72):

            F = 2.35 (1/X_tt + 0.213)^0.736   (X_tt < 10),  1 otherwise
            S = 1 / (1 + 2.53e-6 Re^1.17),    Re = Re_L F^1.25
            X_tt = ((1-x)/x)^0.9 (rho_V/rho_L)^0.5 (mu_L/mu_V)^0.1   (9.37)

        Checked against Chen's own curves read off a 300 dpi render of p. 326
        (reading uncertainty about 5 %):  F at 1/X_tt 13.6: 16.1 read, 16.2
        fit; F at 1/X_tt 1: 2.6 read, 2.71 fit; S at Re 7.4e4: 0.46 read,
        0.444 fit; S at Re 1.5e4: 0.84 read, 0.837 fit.  At the far end of
        Fig. 7 the fit FALLS BELOW the curve (Re 8e5: 0.09 read, 0.047 fit).

    2.  THE CIRCULATION LOOP, Fair's method as printed by Serth & Lestina
        sec. 10.5 (thermosiphon::solveLoop).  The pressure balance round the
        loop (eq. 10.14), SI:

            g (rho_L L_AC - rho_tp L_CD)
              = [G_ex^2 (gamma + 1) - G_t^2] / rho_L
              + f_in L_in G_in^2 / (2 D_in rho_L)
              + f_t  L_BC G_t^2  / (2 D_t  rho_L)
              + f_t  L_CD G_t^2 phi_LO^2    / (2 D_t  rho_L)
              + f_ex L_ex G_ex^2 phi_LO,ex^2 / (2 D_ex rho_L)

        which is eq. (10.15) solved for the circulation rate (its SI constant
        1234 is pi^2/8 x 1000 = 1233.7, carried here unrounded).  With Fair's
        averages: rho_tp at x_e/3 (Chisholm slip eq. 9.63, void eq. 9.59,
        eq. 9.54), phi_LO^2 at 2 x_e/3 in the tubes and at x_e in the return
        line (Mueller-Steinhagen & Heck, eq. 9.53, Chisholm's Y eq. 9.42),
        gamma from the exit void (eq. 10.12), Darcy friction factors
        0.4137 Re^-0.2585 in exchanger tubes (eq. 5.2) and 0.3673 Re^-0.2314
        in pipe (eq. 4.8), the sump level at the upper tubesheet (L_AC =
        L_CD), and the sensible zone's fraction of the tube (eq. 10.20)

            L_BC / L = s / (s + (dT/L)/(dP/L)),   s = (dT/dP)_sat,
            dP/L = rho_L g,   dT/L = n_t pi D_o U dT_m / (mdot_i cp_L)

        with U on the all-liquid film 0.023 Re^0.8 Pr^(1/3) k/D.  The exit
        vapour fraction x_e = mdot_V / mdot_i is the RESULT: the root of
        (10.15) in x_e.

    2b. A BOILING MIXTURE (flowBoiling::chenOnFlux; `mixtureCorrection
        Palen;`).  Forster-Zuber is a pure-fluid correlation and a mixture's
        nucleate coefficient is LOWER (the light component is depleted at the
        bubble wall).  Serth & Lestina sec. 9.5.2 (p. 342) and sec. 9.5.5
        (p. 343) prescribe Palen's conservative route: Chen's h_FZ is
        REPLACED by Mostinski's coefficient with Palen's pressure factor and
        his mixture factor,

            h = S h_nb F_m + F h_L                           (eq. 9.69)
            h_nb = 0.00417 Pc^0.69 q^0.7 F_P                 (eq. 9.2b)
            F_m  = 1 / (1 + 0.023 q^0.15 BR^0.75)            (eq. 9.17b)
            F_P  = 2.1 P_r^0.27 + (9 + 1/(1 - P_r^2)) P_r^2  (eq. 9.5; 1.8
                   P_r^0.17 above P_r 0.2 on a mixture, eq. 9.18)

        with q = h dT_e the TOTAL flux at the wall (Example 9.7 b: "for
        convective boiling q = h_nb dT_e is replaced by q = h_b dT_e"), Pc
        in kPa the mole-fraction pseudo-critical pressure and BR = T_dew -
        T_bubble [K].  One scalar root in q at each dT_e (nucleateFlux::root,
        the kettle's).  F_m is calibrated on Mostinski ONLY (their p. 324), so
        it is never applied to Forster-Zuber.  VALIDITY, as the source states
        it: conservative for the NUCLEATE term; "the end result may not be
        conservative if the convective contribution or the suppression factor
        is overestimated by Chen's method" (p. 343).  No mixture flow-boiling
        measurement anchors it here; the anchor is the formula's (Example
        9.7 b, a pure fluid: q 45 826 W/m2, h 2829 W/m2/K).

    3.  THE TWO LIMITS: Fair's mist-flow mass flux G_mist = 2.44e3 X_tt
        kg/s/m2 at the exit (eq. 10.23b) and Palen's critical heat flux of a
        vertical thermosiphon q_c = 23660 (D^2/L)^0.35 Pc^0.61 P_r^0.25
        (1 - P_r) W/m2, Pc in kPa (eq. 9.84b).

    References:
      * Chen, J. C. (1966) "Correlation for boiling heat transfer to saturated
        fluids in convective flow", Ind. Eng. Chem. Process Des. Dev. 5,
        322-329 -- eq. 18 and Figs. 6, 7 on p. 326 READ; eqs. 9 and 17 as
        printed in the secondary below.
      * Serth, R. W. & Lestina, T. G. (2014) Process Heat Transfer, 2nd ed.,
        Academic Press: sec. 9.5.2 pp. 341-342 (Chen, the fits), Example 9.7
        pp. 343-344, eq. 9.84 (Palen's critical flux), sec. 10.5 pp. 383-387
        (Fair's method) and Example 10.4 pp. 387-394 -- READ; the equations
        as implemented and the anchors of the two verify functions.
      * Same book, sec. 9.2.2 pp. 323-324 (eqs. 9.16-9.18, the mixture
        factors and their restriction to Mostinski), p. 342 and p. 343
        (Palen's route on Chen for mixtures), Example 9.7 (b) p. 344 -- READ.
        Palen, J. W. (1988) "Shell-and-tube reboilers", Heat Exchanger Design
        Handbook 3.6 -- the primary of F_m; NOT READ.
      * Fair, J. R. (1960) "What you need to design thermosyphon reboilers",
        Pet. Refiner 39(2), 105-123 -- the primary of the method; NOT READ.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "Mostinski.H"

#include <cmath>
#include <functional>
#include <limits>

namespace Choupo {

namespace flowBoiling {

//  Lockhart-Martinelli parameter, turbulent-turbulent (Serth eq. 9.37).
inline scalar Xtt(scalar x, scalar rhoL, scalar rhoV, scalar muL, scalar muV)
{
    return std::pow((1.0 - x) / x, 0.9) * std::sqrt(rhoV / rhoL)
         * std::pow(muL / muV, 0.1);
}

//  The fits of Chen's Figs. 6 and 7 (Serth eqs. 9.70-9.71).
inline scalar chenF(scalar X)
{ return X < 10.0 ? 2.35 * std::pow(1.0 / X + 0.213, 0.736) : 1.0; }
inline scalar chenS(scalar ReTwoPhase)
{ return 1.0 / (1.0 + 2.53e-6 * std::pow(ReTwoPhase, 1.17)); }

//  Forster-Zuber nucleate coefficient (Chen eq. 17 without S; Serth eq. 9.1).
inline scalar forsterZuber(scalar kL, scalar cpL, scalar rhoL, scalar sigma,
                           scalar muL, scalar hfg, scalar rhoV, scalar dTe,
                           scalar dPsat)
{
    return 0.00122 * std::pow(kL, 0.79) * std::pow(cpL, 0.45)
         * std::pow(rhoL, 0.49)
         / (std::sqrt(sigma) * std::pow(muL, 0.29) * std::pow(hfg, 0.24)
            * std::pow(rhoV, 0.24))
         * std::pow(dTe, 0.24) * std::pow(dPsat, 0.75);
}

struct ChenInput
{
    scalar G = 0.0, x = 0.0, D = 0.0;                  // kg/s/m2, -, m
    scalar rhoL = 0.0, rhoV = 0.0, muL = 0.0, muV = 0.0;
    scalar cpL = 0.0, kL = 0.0, sigma = 0.0, hfg = 0.0;
    scalar dTe = 0.0, dPsat = 0.0;                     // K, Pa
};

struct ChenResult
{
    scalar ReL = 0.0, PrL = 0.0, hL = 0.0, Xtt = 0.0, F = 1.0;
    scalar ReTwoPhase = 0.0, S = 1.0, hFZ = 0.0;
    scalar h_mic = 0.0, h_mac = 0.0, h = 0.0;
};

inline ChenResult chen(const ChenInput& c)
{
    ChenResult r;
    r.ReL = c.G * (1.0 - c.x) * c.D / c.muL;
    r.PrL = c.cpL * c.muL / c.kL;
    r.hL  = 0.023 * (c.kL / c.D) * std::pow(r.ReL, 0.8) * std::pow(r.PrL, 0.4);
    r.Xtt = Xtt(c.x, c.rhoL, c.rhoV, c.muL, c.muV);
    r.F   = chenF(r.Xtt);
    r.ReTwoPhase = r.ReL * std::pow(r.F, 1.25);
    r.S   = chenS(r.ReTwoPhase);
    r.hFZ = forsterZuber(c.kL, c.cpL, c.rhoL, c.sigma, c.muL, c.hfg, c.rhoV,
                         c.dTe, c.dPsat);
    r.h_mic = r.S * r.hFZ;
    r.h_mac = r.F * r.hL;
    r.h = r.h_mic + r.h_mac;
    return r;
}

//  Serth & Lestina Example 9.7 (a): h_b = 3784 W/m2/K.  Returns the relative
//  deviation; `h` receives the computed coefficient.
inline scalar verifyChen(scalar& h)
{
    ChenInput c;
    c.G = 300.0;  c.x = 0.2;  c.D = 0.0212;
    c.rhoL = 567.0;  c.rhoV = 18.09;  c.muL = 156.0e-6;  c.muV = 7.11e-6;
    c.cpL = 2730.0;  c.kL = 0.086;  c.sigma = 8.2e-3;  c.hfg = 272000.0;
    c.dTe = 16.2;  c.dPsat = 106300.0;
    h = chen(c).h;
    return std::abs(h - 3784.0) / 3784.0;
}

//  Chen on a FLUX-FORM nucleate term h_nb = a q^n F_c(q, h_nb) in place of
//  Forster-Zuber (Serth & Lestina eq. 9.69 with eq. 9.2b; description 2b).
//  `c.dTe` is the wall superheat; q, h_nb and F_c at the root are returned.
//  `hFZ` keeps Forster-Zuber's value, for the sheet to show beside it.
template <class MixtureFactor>
inline ChenResult chenOnFlux(const ChenInput& c, scalar a, scalar n,
                             const MixtureFactor& Fc, scalar& q,
                             scalar& h_nb, scalar& F_c)
{
    ChenResult r = chen(c);
    q    = nucleateFlux::root(a, n, c.dTe, r.S, r.h_mac, Fc);
    h_nb = a * std::pow(q, n);
    F_c  = Fc(q, h_nb);
    r.h_mic = r.S * h_nb * F_c;
    r.h = r.h_mic + r.h_mac;
    return r;
}

//  Serth & Lestina Example 9.7 (b): Chen with Mostinski's nucleate term and
//  Palen's F_P on the fluid of Example 9.7 (a): q = 45 826 W/m2, h_b = 2829
//  W/m2/K.  The book's part (b) carries Pc as 2500 kPa (Example 9.1 prints
//  2550) with F_P 1.3375 (which is 2550's): its arithmetic is reproduced AS
//  PRINTED, a = 0.00417 x 2500^0.69 x 1.3375 = 1.2331.  Returns the relative
//  deviation; `h` receives the computed coefficient.
inline scalar verifyChenMostinski(scalar& h)
{
    ChenInput c;
    c.G = 300.0;  c.x = 0.2;  c.D = 0.0212;
    c.rhoL = 567.0;  c.rhoV = 18.09;  c.muL = 156.0e-6;  c.muV = 7.11e-6;
    c.cpL = 2730.0;  c.kL = 0.086;  c.sigma = 8.2e-3;  c.hfg = 272000.0;
    c.dTe = 16.2;  c.dPsat = 106300.0;
    scalar q = 0.0, h_nb = 0.0, F_c = 1.0;
    h = chenOnFlux(c, Mostinski::prefactor(2500.0e3, 1.3375), 0.7,
                   [](scalar, scalar) { return 1.0; }, q, h_nb, F_c).h;
    return std::abs(h - 2829.0) / 2829.0;
}

} // namespace flowBoiling

namespace thermosiphon {

//  Chisholm's slip ratio (Serth eq. 9.63) and the void fraction (eq. 9.59).
inline scalar voidFraction(scalar x, scalar rhoL, scalar rhoV, scalar muL,
                           scalar muV)
{
    const scalar X = flowBoiling::Xtt(x, rhoL, rhoV, muL, muV);
    const scalar rhoHom = 1.0 / (x / rhoV + (1.0 - x) / rhoL);
    const scalar SR = X > 1.0 ? std::sqrt(rhoL / rhoHom)
                              : std::pow(rhoL / rhoV, 0.25);
    return x / (x + SR * (1.0 - x) * rhoV / rhoL);
}

//  Mueller-Steinhagen & Heck two-phase multiplier on the all-liquid pressure
//  gradient (Serth eq. 9.53), Y Chisholm's parameter (eq. 9.42) with the
//  friction factor's Reynolds exponent n.
inline scalar phiLO2(scalar x, scalar rhoL, scalar rhoV, scalar muL,
                     scalar muV, scalar n)
{
    const scalar Y2 = (rhoL / rhoV) * std::pow(muV / muL, n);
    return Y2 * x * x * x + (1.0 + 2.0 * x * (Y2 - 1.0)) * std::cbrt(1.0 - x);
}

inline scalar tubeFriction(scalar Re) { return 0.4137 * std::pow(Re, -0.2585); }
inline scalar pipeFriction(scalar Re) { return 0.3673 * std::pow(Re, -0.2314); }

//  Palen's critical heat flux of a vertical thermosiphon (Serth eq. 9.84b).
inline scalar palenCriticalFlux(scalar D, scalar L, scalar Pc, scalar P)
{
    const scalar Pr = P / Pc;
    return 23660.0 * std::pow(D * D / L, 0.35) * std::pow(Pc / 1000.0, 0.61)
         * std::pow(Pr, 0.25) * (1.0 - Pr);
}

struct LoopInput
{
    scalar rhoL = 0.0, rhoV = 0.0, muL = 0.0, muV = 0.0, cpL = 0.0, kL = 0.0;
    scalar Dt = 0.0, Do = 0.0, L = 0.0;        // tube ID, OD, length [m]
    int    nt = 0;
    scalar Din = 0.0, Lin = 0.0;               // inlet line ID, equivalent length
    scalar Dex = 0.0, Lex = 0.0;               // return line
    scalar mV = 0.0;                           // vapour generated [kg/s]
    scalar dTdPsat = 0.0;                      // slope of the saturation line [K/Pa]
    scalar dTmSensible = 0.0;                  // driving force, sensible zone [K]
    std::function<scalar(scalar)> U_of;        // overall U (outside area) from
                                               //  the tube-side film coefficient
    scalar g = 9.81;
};

struct LoopResult
{
    bool   circulates = false;
    scalar xe = 0.0, mi = 0.0;                 // exit vapour fraction, circulation
    scalar Gt = 0.0, Gin = 0.0, Gex = 0.0;
    scalar Re_t = 0.0, Re_in = 0.0, Re_ex = 0.0;
    scalar f_t = 0.0, f_in = 0.0, f_ex = 0.0;
    scalar hLO = 0.0, U_sensible = 0.0, dTdL = 0.0;
    scalar sensibleFraction = 0.0, LBC = 0.0, LCD = 0.0;
    scalar dT_BC = 0.0, q_BC = 0.0;            // sensible rise [K], duty [W]
    scalar rho_tp = 0.0, phi2 = 0.0, phi2_ex = 0.0;
    scalar Xtt_e = 0.0, void_e = 0.0, gamma = 0.0;
    scalar dP_liquidLeg = 0.0, dP_staticTwoPhase = 0.0, dP_acceleration = 0.0;
    scalar dP_frictionInlet = 0.0, dP_frictionSensible = 0.0;
    scalar dP_frictionBoiling = 0.0, dP_frictionReturn = 0.0;
    scalar dP_residual = 0.0;                  // the balance's residual [Pa]
    scalar G_mist = 0.0;
    scalar miFromBalance = 0.0;                // eq. 10.15 at this x_e
};

//  Every term of the loop at ONE exit vapour fraction; `miFromBalance` is
//  eq. (10.15)'s circulation rate there (infinite when the losses vanish).
inline LoopResult loopAt(const LoopInput& in, scalar xe)
{
    const scalar pi = 3.14159265358979323846;
    LoopResult r;
    r.xe = xe;
    r.mi = in.mV / xe;
    const scalar At = in.nt * 0.25 * pi * in.Dt * in.Dt;
    r.Gt  = r.mi / At;
    r.Gin = r.mi / (0.25 * pi * in.Din * in.Din);
    r.Gex = r.mi / (0.25 * pi * in.Dex * in.Dex);
    r.Re_t  = r.Gt  * in.Dt  / in.muL;
    r.Re_in = r.Gin * in.Din / in.muL;
    r.Re_ex = r.Gex * in.Dex / in.muL;
    r.f_t  = tubeFriction(r.Re_t);
    r.f_in = pipeFriction(r.Re_in);
    r.f_ex = pipeFriction(r.Re_ex);

    //  the sensible zone (eqs. 10.20-10.22)
    const scalar Pr = in.cpL * in.muL / in.kL;
    r.hLO = 0.023 * (in.kL / in.Dt) * std::pow(r.Re_t, 0.8) * std::cbrt(Pr);
    r.U_sensible = in.U_of(r.hLO);
    r.dTdL = in.nt * pi * in.Do * r.U_sensible * in.dTmSensible
           / (r.mi * in.cpL);
    const scalar dPdL = in.rhoL * in.g;
    r.sensibleFraction = in.dTdPsat / (in.dTdPsat + r.dTdL / dPdL);
    r.LBC = r.sensibleFraction * in.L;
    r.LCD = in.L - r.LBC;
    r.dT_BC = r.dTdL * r.LBC;
    r.q_BC = r.mi * in.cpL * r.dT_BC;

    //  Fair's averages
    const scalar eV3 = voidFraction(xe / 3.0, in.rhoL, in.rhoV, in.muL, in.muV);
    r.rho_tp  = eV3 * in.rhoV + (1.0 - eV3) * in.rhoL;
    r.phi2    = phiLO2(2.0 * xe / 3.0, in.rhoL, in.rhoV, in.muL, in.muV, 0.2585);
    r.phi2_ex = phiLO2(xe, in.rhoL, in.rhoV, in.muL, in.muV, 0.2314);
    r.Xtt_e   = flowBoiling::Xtt(xe, in.rhoL, in.rhoV, in.muL, in.muV);
    r.void_e  = voidFraction(xe, in.rhoL, in.rhoV, in.muL, in.muV);
    r.gamma   = (1.0 - xe) * (1.0 - xe) / (1.0 - r.void_e)
              + in.rhoL * xe * xe / (in.rhoV * r.void_e) - 1.0;
    r.G_mist  = 2.44e3 * r.Xtt_e;

    //  the terms of eq. (10.14), Pa, at the circulation mV/xe
    r.dP_liquidLeg       = in.rhoL * in.g * r.LCD;       // L_AC = L_CD
    r.dP_staticTwoPhase  = r.rho_tp * in.g * r.LCD;
    r.dP_acceleration    = (r.Gex * r.Gex * (r.gamma + 1.0) - r.Gt * r.Gt)
                         / in.rhoL;
    r.dP_frictionInlet   = r.f_in * in.Lin * r.Gin * r.Gin
                         / (2.0 * in.Din * in.rhoL);
    r.dP_frictionSensible = r.f_t * r.LBC * r.Gt * r.Gt
                         / (2.0 * in.Dt * in.rhoL);
    r.dP_frictionBoiling = r.f_t * r.LCD * r.Gt * r.Gt * r.phi2
                         / (2.0 * in.Dt * in.rhoL);
    r.dP_frictionReturn  = r.f_ex * in.Lex * r.Gex * r.Gex * r.phi2_ex
                         / (2.0 * in.Dex * in.rhoL);
    const scalar losses = r.dP_acceleration + r.dP_frictionInlet
        + r.dP_frictionSensible + r.dP_frictionBoiling + r.dP_frictionReturn;
    const scalar head = r.dP_liquidLeg - r.dP_staticTwoPhase;
    r.dP_residual = head - losses;
    //  every loss goes as mdot_i^2 at fixed friction factors: eq. (10.15)
    r.miFromBalance = losses > 0.0 ? r.mi * std::sqrt(head / losses)
                                   : std::numeric_limits<scalar>::infinity();
    return r;
}

//  The exit vapour fraction at which eq. (10.15) returns the circulation it
//  was evaluated on: the smallest root in (1e-4, 0.98).  `circulates` false
//  when there is none (the head never carries the vapour rate asked).
inline LoopResult solveLoop(const LoopInput& in)
{
    auto res = [&](scalar xe)
    { const LoopResult r = loopAt(in, xe); return r.miFromBalance - r.mi; };
    scalar lo = 1.0e-4, hi = 0.0;
    if (res(lo) >= 0.0) return LoopResult{};
    for (scalar x = lo * 1.1; x < 0.98; x *= 1.1)
    {
        if (res(x) >= 0.0) { hi = x; break; }
        lo = x;
    }
    if (!(hi > 0.0)) return LoopResult{};
    for (int it = 0; it < 200 && hi - lo > 1.0e-13; ++it)
    {
        const scalar mid = 0.5 * (lo + hi);
        (res(mid) >= 0.0 ? hi : lo) = mid;
    }
    LoopResult r = loopAt(in, 0.5 * (lo + hi));
    r.circulates = true;
    return r;
}

//  Serth & Lestina Example 10.4 (cyclohexane, 106 one-inch 14 BWG tubes 8 ft
//  long, 100 ft of 6-in and 50 ft of 10-in schedule-40 line, 15 000 lb/h of
//  vapour), its English data converted to SI.  The book closes at x_e 0.132,
//  mdot_i 113 814 lbm/h = 14.340 kg/s, L_BC/L 0.364.  Returns the relative
//  deviation of the circulation rate.
inline scalar verifyLoop(LoopResult& r)
{
    const scalar ft = 0.3048, in_ = 0.0254, lb = 0.45359237;
    const scalar hU = 5.678263;                 // Btu/h/ft2/F -> W/m2/K
    LoopInput in;
    in.rhoL = 45.0 * 16.018463;   in.rhoV = 0.200 * 16.018463;
    in.muL  = 0.40e-3;            in.muV  = 0.0086e-3;
    in.cpL  = 0.45 * 4186.8;      in.kL   = 0.086 * 1.730735;
    in.Dt = 0.834 * in_;  in.Do = 1.0 * in_;  in.L = 8.0 * ft;  in.nt = 106;
    in.Din = 6.065 * in_;  in.Lin = 100.0 * ft;
    in.Dex = 10.02 * in_;  in.Lex = 50.0 * ft;
    in.mV = 15000.0 * lb / 3600.0;
    in.dTdPsat = (3.61 / 1.8) / 6894.757;
    in.dTmSensible = 40.0 / 1.8;
    const scalar Do = in.Do, Dt = in.Dt;
    in.U_of = [=](scalar h)
    {
        //  step (h)(iii): steam film 1500 with fouling, R_Di 0.001, k 26
        return 1.0 / ((Do / Dt) * (1.0 / h + 0.001 / hU)
                    + Do * std::log(Do / Dt) / (2.0 * 26.0 * 1.730735)
                    + 1.0 / (1500.0 * hU));
    };
    r = solveLoop(in);
    const scalar mi_book = 113814.0 * lb / 3600.0;
    return r.circulates ? std::abs(r.mi - mi_book) / mi_book : 1.0;
}

} // namespace thermosiphon

} // namespace Choupo
