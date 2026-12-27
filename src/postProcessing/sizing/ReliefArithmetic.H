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
Namespace
    Choupo::reliefMath

Description
    THE RELIEF-SIZING ARITHMETIC, and nothing else: the published equations
    of API STD 520 Part I (gas or vapour, critical and subcritical; liquid),
    the API STD 521 fire heat input and the allowed accumulation of ASME
    VIII-1.  Pure functions of numbers: no
    dictionary, no thermodynamic package, no sizing record -- the sizer that
    calls them (`ReliefValveSize`) supplies every fluid property from the
    case's own package and says where each came from.

    THE SAME ARITHMETIC AS THE EDUTOOL, AND HELD TO IT.  The "Designing for
    overpressure" EduTool (DEV.md 4c C61) computes these equations in
    TypeScript (`gui/src/ui/methods/overpressure.ts`), and its test holds them
    to API 520's own worked Examples 1, 2 and 5.  Two implementations of one
    procedure drift unless something compares them, so
    `bin/curate/check_relief_valve.py` compiles a probe against THIS header,
    reproduces the same three examples to 1e-9 against the numbers the
    TypeScript test pins, and requires every constant below to equal its
    TypeScript twin.  Each function here mirrors one of that file's, and the
    names say which.

    WHERE EACH CONSTANT WAS READ -- the EduTool's own record, repeated here
    because a constant whose source is elsewhere is a constant nobody checks:
      * 0.03948, 17.9, 11.78, the critical-flow coefficient C(k), the
        subcritical F2 and the water reference density: API STD 520 Part I as
        the open-source `fluids` library implements it (C. Bell,
        fluids/safety_valve.py, MIT licence), which reproduces the standard's
        Examples 1, 2 and 5.  The standard itself was NOT read.
      * Q = C F A^0.82 with C = 21 000 or 34 500 (Btu/h, ft2): API STD 521
        6th ed. (2014) section 4.4.13.2.4.2 as the DIERS Users Group document
        "Fire Exposure of Low Volatility Liquids" (Rev. 9, 2018) quotes it.
        The standard itself was NOT read.  The SI form is converted here,
        exactly, from the US-customary one.
      * The accumulation (10 % or 3 psi for a single device, 21 % for fire):
        ASME BPVC VIII-1 UG-125(c) as a secondary summary quotes it.  The Code
        was NOT read.  The 16 % multiple-device allowance is not offered: the
        sizer models ONE device per protected item.
      * NO API STD 526 ORIFICE TABLE, deliberately (the commander's ruling,
        2026-10-11, DEV.md 4c C62): the lettered orifice areas are a TABLE of
        a no-grant standard, and a shipped table is not relicensed by its
        courier (CLAUDE.md, C16) -- the MIT licence of the library that
        carries them does not free them.  The equations are facts with a
        citation; the letter table is not reproduced, and
        `check_source_licence` refuses it anywhere in the tree.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <algorithm>
#include <cmath>

namespace Choupo {
namespace reliefMath {

//  ---- units and constants (each the twin of an overpressure.ts export) ----

//  Standard atmosphere [Pa]: gauge + this = absolute.             P_ATM_PA
constexpr scalar pAtmPa = 101325.0;
//  1 psi [Pa], exact from 0.45359237 kg, g_n and 0.0254 m.          PSI_PA
constexpr scalar psiPa = 0.45359237 * 9.80665 / (0.0254 * 0.0254);
//  1 Btu/h [W], International Table Btu.                       BTU_PER_H_W
constexpr scalar btuPerHourW = 1055.05585262 / 3600.0;
//  ft2 per m2 (1 ft = 0.3048 m exactly).                       FT2_PER_M2
constexpr scalar ft2PerM2 = 1.0 / (0.3048 * 0.3048);
//  The water density API 520's specific gravity is referred to, as the open
//  `fluids` implementation takes it to reproduce Example 5.  WATER_REF_DENSITY
constexpr scalar waterRefDensity = 999.0107539518483;

//  API 520 Part I, SI form (A mm2, W kg/h, P kPa, T K, M kg/kmol, Q L/min).
constexpr scalar api520C0          = 0.03948;     //  API520_C0
constexpr scalar api520Subcritical = 17.9;        //  API520_SUBCRITICAL
constexpr scalar api520Liquid      = 11.78;       //  API520_LIQUID

//  The fire coefficient as published (Btu/h with A in ft2).     FIRE_C_USC
constexpr scalar fireCAdequate   = 21000.0;
constexpr scalar fireCInadequate = 34500.0;
constexpr scalar fireExponent    = 0.82;          //  FIRE_EXPONENT

//  The allowed accumulation above the MAWP while relieving.    ACCUMULATION
//  A single non-fire device: 10 % or 3 psi, whichever is larger; fire: 21 %,
//  quoted with no psi floor and coded with none.
constexpr scalar accumulationSingle      = 0.10;
constexpr scalar accumulationSingleMinPsi = 3.0;
constexpr scalar accumulationFire         = 0.21;

//  ---- the pressure ladder ---------------------------------------------------

//  The highest gauge pressure [Pa g] the item may see while one device set at
//  its MAWP relieves.                                   maxAccumulatedGauge
inline scalar maxAccumulatedGauge(scalar mawpGaugePa, bool fire)
{
    if (fire) return mawpGaugePa * (1.0 + accumulationFire);
    return std::max(mawpGaugePa * (1.0 + accumulationSingle),
                    mawpGaugePa + accumulationSingleMinPsi * psiPa);
}

//  The relieving pressure P1 [Pa abs] the equations take.  relievingPressureAbs
inline scalar relievingPressureAbs(scalar mawpGaugePa, bool fire)
{
    return maxAccumulatedGauge(mawpGaugePa, fire) + pAtmPa;
}

//  ---- gas or vapour ----------------------------------------------------------

//  The critical-flow coefficient C(k); k = 1 is the L'Hopital limit.
//                                                         criticalCoefficient
inline scalar criticalCoefficient(scalar k)
{
    if (std::fabs(k - 1.0) < 1.0e-9) return api520C0 * std::sqrt(1.0 / std::exp(1.0));
    return api520C0 * std::sqrt(k * std::pow(2.0 / (k + 1.0), (k + 1.0) / (k - 1.0)));
}

//  The critical pressure ratio P_cf/P1 = (2/(k+1))^(k/(k-1)). criticalPressureRatio
inline scalar criticalPressureRatio(scalar k)
{
    if (std::fabs(k - 1.0) < 1.0e-9) return std::exp(-0.5);
    return std::pow(2.0 / (k + 1.0), k / (k - 1.0));
}

//  The subcritical coefficient F2(k, r), r = P2/P1.       subcriticalCoefficient
inline scalar subcriticalCoefficient(scalar k, scalar r)
{
    return std::sqrt((k / (k - 1.0)) * std::pow(r, 2.0 / k)
                     * ((1.0 - std::pow(r, (k - 1.0) / k)) / (1.0 - r)));
}

struct GasSizing
{
    bool   critical = true;
    scalar A_mm2       = 0.0;
    scalar rc          = 0.0;    // the critical pressure ratio
    scalar r           = 0.0;    // the actual P2/P1
    scalar coefficient = 0.0;    // C(k) critical, F2 subcritical
};

//  The required effective area of a gas or vapour relief.            gasArea
//  W kg/h, T K, M kg/kmol, P1 and P2 kPa ABSOLUTE.
inline GasSizing gasArea(scalar W_kg_h, scalar T_K, scalar Z, scalar M,
                         scalar k, scalar P1_kPa, scalar P2_kPa,
                         scalar Kd, scalar Kb, scalar Kc)
{
    GasSizing g;
    g.rc = criticalPressureRatio(k);
    g.r  = P2_kPa / P1_kPa;
    if (g.r <= g.rc)
    {
        g.critical    = true;
        g.coefficient = criticalCoefficient(k);
        g.A_mm2 = W_kg_h / (g.coefficient * Kd * P1_kPa * Kb * Kc)
                * std::sqrt(T_K * Z / M);
        return g;
    }
    g.critical    = false;
    g.coefficient = subcriticalCoefficient(k, g.r);
    g.A_mm2 = api520Subcritical * W_kg_h / (g.coefficient * Kd * Kc)
            * std::sqrt(T_K * Z / (M * P1_kPa * (P1_kPa - P2_kPa)));
    return g;
}

//  ---- liquid -----------------------------------------------------------------

//  The required effective area of a liquid relief [mm2].          liquidArea
//  Q L/min, G the specific gravity against `waterRefDensity`, and the
//  pressure DIFFERENCE P1 - P2 in kPa (gauge or absolute alike).
inline scalar liquidArea(scalar Q_L_min, scalar G, scalar dP_kPa,
                         scalar Kd, scalar Kw, scalar Kc, scalar Kv)
{
    return api520Liquid * Q_L_min / (Kd * Kw * Kc * Kv) * std::sqrt(G / dP_kPa);
}

//  ---- the same two equations, solved for the flow -------------------------------
//
//  What an opening of area A passes with a discharge coefficient Cd: the area
//  equations are linear in the flow, so the inverse is one division and holds
//  the forward equation's constants by construction (C645: a broken tube).

//  kg/h of a gas; pressures kPa ABSOLUTE.
inline scalar gasFlow(scalar A_mm2, scalar T_K, scalar Z, scalar M, scalar k,
                      scalar P1_kPa, scalar P2_kPa, scalar Cd)
{
    return A_mm2 / gasArea(1.0, T_K, Z, M, k, P1_kPa, P2_kPa, Cd, 1.0, 1.0).A_mm2;
}

//  L/min of a liquid.
inline scalar liquidFlow(scalar A_mm2, scalar G, scalar dP_kPa, scalar Cd)
{
    return A_mm2 / liquidArea(1.0, G, dP_kPa, Cd, 1.0, 1.0, 1.0);
}

//  ---- a control valve, wide open ---------------------------------------------
//
//  The sizing equations of a control valve solved for the flow (C645), with no
//  attached fittings (F_P = 1).  Control Valve Handbook, 6th ed.: N1 for m3/h
//  and bar, N8 for kg/h, bar and K, the Equation Constants table, p. 111; the
//  choked liquid drop and F_F, p. 113; F_gamma, x choked and Y, p. 117.

constexpr scalar valveN1 = 0.865;       // N1_M3H_BAR of controlValveMath.ts
constexpr scalar valveN8 = 94.8;

struct ValveGasFlow { scalar W_kg_h = 0.0, x = 0.0, xChoked = 0.0, Y = 0.0; };

//  kg/h of a gas; pressures bar ABSOLUTE, T and Z of the UPSTREAM state.
inline ValveGasFlow valveGasFlow(scalar Cv, scalar xT, scalar T_K, scalar Z,
                                 scalar M, scalar k, scalar Ph_bar, scalar P1_bar)
{
    ValveGasFlow f;
    f.xChoked = k / 1.4 * xT;
    f.x = std::min((Ph_bar - P1_bar) / Ph_bar, f.xChoked);
    f.Y = 1.0 - f.x / (3.0 * f.xChoked);
    f.W_kg_h = valveN8 * Cv * Ph_bar * f.Y * std::sqrt(f.x * M / (T_K * Z));
    return f;
}

//  The liquid's critical pressure ratio factor F_F.
inline scalar liquidFF(scalar Pv, scalar Pc) { return 0.96 - 0.28 * std::sqrt(Pv / Pc); }

//  The pressure drop above which a liquid's flow no longer grows, bar.
inline scalar valveLiquidChokedDrop(scalar FL, scalar Ph_bar, scalar Pv_bar, scalar Pc_bar)
{
    return FL * FL * (Ph_bar - liquidFF(Pv_bar, Pc_bar) * Pv_bar);
}

//  m3/h of a liquid of specific gravity G through a drop in bar.
inline scalar valveLiquidFlow(scalar Cv, scalar dP_bar, scalar G)
{
    return valveN1 * Cv * std::sqrt(dP_bar / G);
}

//  ---- the fire case ---------------------------------------------------------

//  The coefficient of Q = C F A^0.82 in W with A in m2.      fireCoefficientSI
inline scalar fireCoefficientSI(bool adequate)
{
    const scalar c = adequate ? fireCAdequate : fireCInadequate;
    return c * btuPerHourW * std::pow(ft2PerM2, fireExponent);
}

//  THE WETTED SURFACE OF A CYLINDER WITH FLAT HEADS [m2], filled to the
//  fraction f of its volume.  Standing: the wall up to the level f H and the
//  bottom head.  Lying: the liquid's cross-section is the circular segment of
//  central angle theta with (theta - sin theta)/(2 pi) = f, so the wetted arc
//  is D theta/2 along the length, and f of each of the two heads.  The heads
//  are taken flat in both, which is how the drum sizers publish D and H.
inline scalar wettedAreaStanding(scalar D, scalar H, scalar f)
{
    const scalar pi = 3.14159265358979323846;
    return pi * D * (f * H) + pi * D * D / 4.0;
}

//  The central angle [rad] of the liquid's segment in a lying cylinder.
//  Monotone in theta: bisection on [0, 2 pi].
inline scalar wettedAngle(scalar f)
{
    const scalar twoPi = 2.0 * 3.14159265358979323846;
    scalar lo = 0.0, hi = twoPi;
    for (int i = 0; i < 100; ++i)
    {
        const scalar mid = 0.5 * (lo + hi);
        ((mid - std::sin(mid)) / twoPi < f ? lo : hi) = mid;
    }
    return 0.5 * (lo + hi);
}

inline scalar wettedAreaLying(scalar D, scalar L, scalar f)
{
    const scalar pi = 3.14159265358979323846;
    return L * D * wettedAngle(f) / 2.0 + 2.0 * f * pi * D * D / 4.0;
}

//  The heat a pool fire puts into the wetted surface [W].       fireHeatInput
inline scalar fireHeatInput(scalar A_wet_m2, scalar F, bool adequate)
{
    return fireCoefficientSI(adequate) * F * std::pow(A_wet_m2, fireExponent);
}

} // namespace reliefMath
} // namespace Choupo

// ************************************************************************* //
