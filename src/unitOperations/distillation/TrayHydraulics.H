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
Class
    Choupo::TrayHydraulics

    SIEVE-TRAY hydraulics, evaluated stage by stage AFTER the column has
    converged.  A converged MESH solution says WHAT separates.  It says nothing
    about whether the trays that do the separating can physically pass the
    traffic -- and a column that floods separates nothing at all.  This is the
    check that stands between a converged simulation and a column you could
    build.

    The stage equations never see any of this: hydraulics is a RATING pass on a
    converged profile, not a coupled unknown.  That is the honest scope.  (A
    column whose pressure drop shifts its own stage temperatures needs the
    pressure profile fed back into the MESH -- deliberately not done here.)

    TWO MODES, the same equations run in opposite directions -- as with the
    spray dryer:

      * `diameter` given   -> RATING.  How close to flood is each tray?
      * `diameter` absent  -> DESIGN.  What diameter keeps every tray at or
                              below `floodFraction` of its flood velocity?
                              (The widest tray sets the column.)

    THE CORRELATIONS, and their provenance.  Every constant below is
    transcribed from a named source; nothing is fitted here.

    Flooding -- Souders & Brown's form with Fair's capacity parameter:

        u_flood = C_SB . (sigma/20)^0.2 . sqrt( (rho_L - rho_V) / rho_V )

    on the NET area (tower area less one downcomer), with sigma in dyn/cm and
    the 20 dyn/cm baseline.  C_SB is a function of the flow parameter
    F_LV = (L/V) sqrt(rho_V/rho_L) (mass flows) and the tray spacing.  Fair
    published it as a CHART, so we use the algebraic representation of Lygeros
    & Magoulas:

        C_SB = 0.0105 + 8.127e-4 . TS^0.755 . exp(-1.463 . F_LV^0.842)   [m/s]

    with TS the tray spacing in mm.  This fit is KNOWN to misbehave at small
    F_LV (its slope turns the wrong way below F_LV ~ 0.03), so the pass says so
    out loud rather than quietly reporting a number it does not believe.

    Pressure drop -- as heads of clear liquid (mm), Sinnott's lineage, which
    folds aeration into a residual head rather than into a charted aeration
    factor:

        h_t   = h_d + (h_w + h_ow) + h_r                     total head
        h_d   = 51 (u_h / C_o)^2 (rho_V / rho_L)             dry tray, orifice
        h_ow  = 750 ( L_w / (rho_L l_w) )^{2/3}              Francis weir crest
        h_r   = 12.5e3 / rho_L                               residual

    Downcomer backup, and the flood criterion that closes the loop:

        h_dc  = 166 ( L_wd / (rho_L A_m) )^2                 loss under the apron
        h_b   = (h_w + h_ow) + h_t + h_dc
        h_b   <  0.5 (tray spacing + weir height)

    Weeping, OPTIONAL because its constant is a chart:

        u_h,min = ( K2 - 0.90 (25.4 - d_h) ) / sqrt(rho_V)

    K2 is read off a plot (the Eduljee 1959 weep-point chart as reproduced by
    Sinnott / Towler) against (h_w + h_ow); no published algebraic fit of that
    chart was found that could be cited, so none is shipped (E49).  Choupo will not invent it: give
    `K2` and the weep check runs; leave it out and the pass says the check was
    not performed.  The orifice coefficient C_o is a chart too (against
    A_h/A_p and plate-thickness/hole-diameter) -- it is a declared input with an
    announced default, never a silent constant.

    Primary sources:
      Souders, M. & Brown, G.G., Ind. Eng. Chem. 26 (1934) 98.
      Fair, J.R., "How to predict sieve tray entrainment and flooding",
        Petro/Chem Engineer 33(10) (1961) 45.
      Lygeros, A.I. & Magoulas, K.G., Hydrocarbon Processing 65(12) (1986) 43.
      Liebson, I., Kelley, R.E. & Bullington, L.A., Petroleum Refiner 36 (1957)
        [the C_o chart].
      Sinnott, R.K., Coulson & Richardson's Chemical Engineering, Vol. 6,
        Chemical Engineering Design [h_d, h_ow, h_r, h_dc, h_b, u_h,min].

    THE LIQUID DENSITY, AND A LIQUID THAT CARRIES A SUPERCRITICAL COMPONENT
    (2026-10-17, DEV.md 4c C79).  A tray liquid may carry a trace of a
    component above its critical temperature -- CO and dimethyl ether in the
    lights column of `aceticAcid02_plant`, at 403 K and 1.5 bar.  Such a
    component has no saturated-liquid molar volume: the Rackett closure takes
    (1 - T/Tc)^(2/7) of a negative number and returns NaN, and the
    mole-weighted mixture that `ThermoPackage::density` builds is NaN with
    it.  Before this date that NaN went through every head unseen: in DESIGN
    mode the required diameter came out NaN, `std::max(0, NaN)` kept 0, and
    the pass refused with "two downcomers leave no active area" about a
    column whose downcomers were 12 % of nothing; in RATING mode it printed
    "0.0 % of flood ... dP -nan" at exit 0.
    The density now comes from ONE door, `liquidDensity` below, which does
    not compute a density of its own: it asks `thermo/PricedDensity` (the
    one home of WHICH components a phase density can be asked over, the
    valve's and the storage tank's choice too) and then asks the package
    the same question over the components it can price, renormalised.  The
    MASS traffic still counts every component.  What was left out travels
    in the Result, so the caller announces it once with the unit's name.
    When nothing is left out the question is asked of the composition itself,
    so a column without such a component is unchanged to the bit.
    And every hydraulic number is REQUIRED to be finite: one that is not
    refuses by name, naming the tray and the quantity, rather than printing.

    NOT implemented, deliberately: the Kister & Haas (1990) entrainment-flood
    correlation.  It is the better-grounded model and it IS algebraic, but two
    of its constants could not be checked against a primary source, and a
    teaching tool does not ship numbers it has not read.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Constants.H"
#include "core/Dictionary.H"
#include "core/Types.H"

#include <algorithm>
#include <cmath>
#include <cstddef>
#include <stdexcept>
#include <string>
#include <vector>

namespace Choupo
{

class ThermoPackage;

class TrayHydraulics
{
public:

    // Tray geometry + the two charted constants, all declared.
    struct Geometry
    {
        scalar diameter      = 0.0;      // m; 0 => DESIGN the diameter
        scalar traySpacing   = 0.50;     // m
        scalar weirHeight    = 0.050;    // m
        scalar holeDiameter  = 5.0e-3;   // m
        scalar holeAreaFrac  = 0.10;     // A_h / A_active
        scalar downcomerFrac = 0.12;     // A_d / A_tower
        scalar weirLengthFrac= 0.77;     // l_w / D  (goes with A_d/A_T = 0.12)
        scalar orificeCoeff  = 0.84;     // C_o -- Liebson chart; declared
        scalar floodFraction = 0.80;     // design target
        scalar K2            = 0.0;      // weep chart; 0 => no weep check
        //  E47: round a DESIGNED diameter UP to a multiple of this (m; 0 = no
        //  rounding, the default).  The pass then RATES every tray at the
        //  rounded diameter in the same run.
        scalar roundTo       = 0.0;
        //  E48: the geometry keys the case did NOT write (names, ", "-
        //  separated); the report prints each as `assumed (default)`.
        std::string assumed;
        //  Tray pressure-drop route (C329): false = Sinnott (the default,
        //  h_d + h_w + h_ow + h_r); true = Bolles & Fair as printed by Perry
        //  9th ed. Eqs. 14-100..14-109, h_d + beta (h_w + h_ow), the aeration
        //  factor beta read from the hole F-factor and the weir load.
        bool   bollesFair    = false;
        //  C734 S5 / C737 S1-S2.  A MOVING-VALVE tray is rated by Klein (dry head, regime; wet head
        //  and backup when `aerationFactor` is declared).  A two-pass tray (sieve or valve) is rated
        //  per pass (C737 S1, Perry p. 14-36, Kister 1992 pp. 337-352): each outlet weir and apron
        //  carries q/2, the downcomer backup pairs the tray above with the tray below.
        bool   valve         = false;
        int    passes        = 1;
        scalar flowPathPerPass  = 0.0;   // Z per pass, m (passes >= 2)
        scalar activeAreaTotal  = 0.0;   // A_a of the whole tray, m2 (passes >= 2)
        scalar sideWeirLength   = 0.0;   // ONE side weir, m (passes >= 2)
        scalar centreWeirLength = 0.0;   // ONE centre weir, m (passes >= 2)
        //  The SUM of the TWO side downcomers' areas, and the one centre downcomer's, m2.  Zero when
        //  not declared: the efficiency does not need them, the hydraulics refuse without them.
        scalar sideDowncomerArea   = 0.0;
        scalar centreDowncomerArea = 0.0;
        //  Apron clearance, m; 0 = the rule h_w - 10 mm (Sinnott), as before.
        scalar downcomerClearance  = 0.0;
        //  C737 S2a: the MOVING-VALVE grammar (Klein's dry head, Perry 9th p. 14-42).  Read only
        //  on `trayType valve`; every key is optional HERE (the computed efficiency reads a valve
        //  tray without them) and REQUIRED by `requireValveRating` before the dry head is asked for.
        bool   holeAreaFracDeclared = false;   // `holeAreaFraction` was written (not the 0.10 default)
        bool   holeDiameterDeclared = false;   // `holeDiameter` is the valve ORIFICE: no 5 mm default
        scalar deckThickness   = 0.0;      // t_t, m: K_O of a sharp orifice (NOT the valve thickness)
        scalar valveThickness  = 0.0;      // t_u, m
        std::string valveLegs;             // threeLegs | fourLegs | caged ("" = not declared)
        bool   valveVenturi    = false;    // valveOrifice venturi (sharp when absent, ASSUMED)
        bool   valveOrificeDeclared = false;
        std::string valveMaterial;         // Kister Table 6.9 word ("" when a density is declared)
        scalar valveMetalDensity = 0.0;    // rho_M, kg/m3
        scalar numberOfValves  = 0.0;      // N; holeAreaFrac is derived from it when declared
        scalar openSlotAreaFrac = 0.0;     // A_SO/A_a (Perry p. 14-27); 0 = not declared
        //  C737 S2b: Klein's aeration factor beta (Perry Fig. 14-38b, UPPER curve), DECLARED, one
        //  value for the column, no default (the K2 precedent: a chart constant the author reads and
        //  owns).  0 = not declared: dry head and regime are computed, total dP and downcomer backup
        //  are NOT COMPUTED.
        scalar aerationFactor = 0.0;
    };

    //  The Klein keys of a valve tray that the case did not write, ", "-separated ("" = all there):
    //  what `requireValveRating` would refuse.  A valve tray the case declares for the computed
    //  efficiency alone (no Klein keys) is not asked to be rated.
    static std::string valveKeysMissing(const Geometry& g)
    {
        std::string m;
        const auto add = [&](const char* k) { m += (m.empty() ? "" : ", "); m += k; };
        if (!g.holeDiameterDeclared) add("holeDiameter");
        if (!(g.valveThickness > 0.0)) add("valveThickness");
        if (g.valveLegs.empty()) add("valveLegs");
        if (!(g.valveMetalDensity > 0.0)) add("valveMaterial");
        if (!g.valveVenturi && !(g.deckThickness > 0.0)) add("deckThickness");
        if (!(g.numberOfValves > 0.0) && !g.holeAreaFracDeclared) add("numberOfValves");
        return m;
    }

    //  Chart units of Klein's F-factor: ft/s (lb/ft3)^0.5 per m/s (kg/m3)^0.5 (3.2808 x 0.062428^0.5).
    static constexpr scalar fFactorToChart = 0.8197;


    //  ---- KLEIN'S MOVING-VALVE DRY HEAD (C737 S2a) --------------------------
    //  Perry 9th ed. p. 14-42, Eqs 14-101, 14-104, 14-105 and Table 14-11; the same correlation
    //  in its primary's English units is Kister, Distillation Design (1992) Eqs 6.42-6.46 and
    //  Table 6.9 (p. 312), from Klein, Chem. Eng., May 3, 1982, p. 81.  U_h is the gas velocity
    //  through the TOTAL HOLE area (the orifice in the deck), not the slot area.
    //      h_d = K (rho_G/rho_L) U_h^2                                  (14-101), mm liquid
    //      U_CBP = sqrt( C_vw t_u R_vw rho_M / (K_C rho_G) )            (14-104), C_vw = 1.3 (1.14^2)
    //      U_OBP = U_CBP sqrt( K_C / K_O )                              (14-105)
    //  Closed below U_CBP (h_d = K_C ...), a constant plateau between the balance points (the
    //  valve weight per hole area as liquid head, C_vw t_u R_vw rho_M / rho_L), open beyond U_OBP.
    //  K in s2 mm/m2, t_u in mm.  Kister Table 6.9 (lb/ft3 x 16.0185 for the metal densities;
    //  K_C 6.154 / 3.077 and K_O 0.821 / 0.931 / 1.104 (t = 3.40 / 2.64 / 1.88 mm) / 0.448 times
    //  273.4 give Perry's metric 1683 / 841, 254.5 (2.64/t)^0.5, 122).
    static constexpr scalar kleinCvw = 1.3;
    static scalar kleinKC(bool venturi) { return venturi ? 841.0 : 1683.0; }
    static scalar kleinKO(bool venturi, scalar deckThickness_mm)
    {
        return venturi ? 122.0 : 254.5 * std::sqrt(2.64 / deckThickness_mm);
    }
    //  R_vw, Perry Table 14-11 (Kister Table 6.9).  Throws on an unknown legs word.
    static scalar kleinRvw(const std::string& legs, bool venturi);
    //  rho_M, kg/m3, from the Kister Table 6.9 material word.  Throws on an unknown word.
    static scalar valveMaterialDensity(const std::string& material);
    //  Kister tabulates K_O only for 14 to 10 gauge decks (1.88 to 3.40 mm); outside, a sharp
    //  orifice's K_O is the 1/sqrt(t) law EXTRAPOLATED (Eq. 6.45) and the run says so.
    static bool deckOutsideKisterRange(scalar deckThickness_mm)
    {
        return deckThickness_mm < 1.87 || deckThickness_mm > 3.41;
    }
    struct ValveDry
    {
        scalar K_C = 0, K_O = 0, R_vw = 0, rhoM = 0;
        scalar U_CBP = 0, U_OBP = 0;       // m/s through the total hole area
        scalar h_plateau = 0;              // mm liquid, the closed-to-open plateau
        scalar h_d = 0;                    // mm liquid at the asked U_h
        int    regime = 0;                 // 0 all closed, 1 partly open (plateau), 2 all open
        scalar uOverCBP = 0;
    };
    //  The dry head of a valve tray at hole velocity `u_h` (m/s), phase densities in kg/m3.
    static ValveDry kleinDry(const Geometry& g, scalar rhoV, scalar rhoL, scalar u_h);
    //  Refuse, by name, a valve tray whose Klein inputs are not all declared.
    static void requireValveRating(const Geometry& g);

    //  ---- THE ONE HOME OF THE TRAY AREAS (C737 S1, review S1-2) ------------
    //  Every area the hydraulics and the computed efficiency read is formed HERE, once, at a
    //  diameter.  Single pass: the expressions the hydraulics always used (`Aa = At - 2 Ad`).
    //  Two pass: A_a, the two weirs and the two downcomers are the declared layout.
    struct Layout
    {
        bool   twoPass = false;
        scalar At = 0.0;          // tower cross-section, m2
        scalar Ad = 0.0;          // one downcomer (single pass); the LARGER of the two kinds (two pass)
        scalar Anet = 0.0;        // At - Ad
        scalar Aa = 0.0;          // active (bubbling) area
        scalar Ah = 0.0;          // hole area
        scalar lw = 0.0;          // the weir (single pass); the mean of the two kinds (two pass)
        scalar AdSide = 0.0, AdCentre = 0.0;     // two pass: SUM of the two side downcomers; the centre one
        scalar lwSide = 0.0, lwCentre = 0.0;     // two pass: ONE weir of each kind
        scalar hap = 0.0;         // apron clearance, m
    };

    static Layout layout(const Geometry& g, scalar D)
    {
        Layout l;
        l.twoPass = g.passes > 1;
        l.At = 0.25 * constant::pi * D * D;
        if (!l.twoPass)
        {
            l.Ad   = g.downcomerFrac * l.At;
            l.Anet = l.At - l.Ad;
            l.Aa   = l.At - 2.0 * l.Ad;
            l.lw   = g.weirLengthFrac * D;
        }
        else
        {
            l.AdSide = g.sideDowncomerArea;  l.AdCentre = g.centreDowncomerArea;
            l.Ad   = std::max(l.AdSide, l.AdCentre);
            l.Anet = l.At - l.Ad;
            l.Aa   = g.activeAreaTotal;
            l.lwSide = g.sideWeirLength;  l.lwCentre = g.centreWeirLength;
            l.lw   = 0.5 * (l.lwSide + l.lwCentre);
        }
        l.Ah  = g.holeAreaFrac * l.Aa;
        l.hap = (g.downcomerClearance > 0.0) ? g.downcomerClearance
                                              : std::max(g.weirHeight - 0.010, 0.005);
        return l;
    }

    //  The net fraction DESIGN inverts (Pass 1: At = Anet / netFraction): single pass 1 - A_d/A_T as
    //  declared; two pass the declared layout's (A_T - max downcomer)/A_T at the declared diameter.
    static scalar netFraction(const Geometry& g)
    {
        if (g.passes > 1)
        {
            const scalar At = 0.25 * constant::pi * g.diameter * g.diameter;
            return 1.0 - std::max(g.sideDowncomerArea, g.centreDowncomerArea) / At;
        }
        return 1.0 - g.downcomerFrac;
    }

    //  The flow parameter F_LV = (L/V) sqrt(rho_V/rho_L), L per PASS (Perry 9th p. 14-36; Kister 1992
    //  p. 347-348).  `passes 1` divides by 1.0, exact.
    static scalar floodParameter(scalar mL, scalar mV, scalar rhoL, scalar rhoV, int passes)
    {
        return (mL / static_cast<scalar>(passes) / mV) * std::sqrt(rhoV / rhoL);
    }

    //  Weir crest, mm, for a liquid mass flow `mLweir` (kg/s) over ONE weir of length lw (Sinnott's
    //  mass form, 750).  Zero liquid, zero crest.
    static scalar crestSinnott(scalar mLweir, scalar rhoL, scalar lw)
    {
        return (mLweir > 0.0) ? 750.0 * std::pow(mLweir / (rhoL * lw), 2.0 / 3.0) : 0.0;
    }
    //  Loss under the apron, mm (Sinnott: 166 (q/(rho A_m))^2), q = the tray's whole liquid and A_m
    //  the clearance area of every apron of the downcomer kind.
    static scalar apronLoss(scalar mL, scalar rhoL, scalar Am)
    {
        return (mL > 0.0) ? 166.0 * std::pow(mL / (rhoL * Am), 2.0) : 0.0;
    }
    //  Downcomer backup of a TWO-PASS tray, mm, PAIRED (Kister 1992 pp. 351-352): each downcomer
    //  carries the head of the tray ABOVE it, the clear liquid on the tray BELOW it, and its apron.
    //    side   : h_t(C-S) + h_c(S-C) + h_da,side
    //    centre : h_t(S-C) + h_c(C-S) + h_da,centre
    struct Backup { scalar side, centre; };
    static Backup pairedBackup(scalar htCS, scalar hcCS, scalar htSC, scalar hcSC,
                               scalar hdaSide, scalar hdaCentre)
    {
        return { htCS + hcSC + hdaSide, htSC + hcCS + hdaCentre };
    }

    // One tray's verdict.
    struct Stage
    {
        std::size_t index = 0;           // 1-based stage number
        scalar F_LV = 0.0, C_SB = 0.0;
        scalar rhoL = 0.0, rhoV = 0.0, sigma = 0.0;
        scalar sigmaUnpriced = 0.0;      // mole fraction the surface tension left out (C398 A4)
        scalar uFlood = 0.0, uVapour = 0.0, floodApproach = 0.0;
        scalar diameterRequired = 0.0;   // m, design mode
        scalar h_d = 0.0, h_ow = 0.0, h_r = 0.0, h_t = 0.0;   // mm liquid
        scalar beta = 0.0;               // aeration factor (Bolles-Fair route only)
        scalar h_dc = 0.0, h_b = 0.0, h_bMax = 0.0;           // mm liquid
        scalar dP = 0.0;                 // Pa
        //  Valve tray (C737 S2a): Klein's regime (0 closed, 1 partly open, 2 fully open), u_h/U_CBP.
        int    valveRegime = -1;         // -1 = not a valve tray
        scalar uOverCBP = 0.0, U_CBP = 0.0, U_OBP = 0.0;
        scalar F_CBP = 0.0;              // C764: U_CBP sqrt(rho_V), Pa^0.5 on the TOTAL hole area (the closing point; constant in a column)
        scalar F_CBPactive = 0.0;        // C764: the same load on the ACTIVE area, Pa^0.5 (Brahem's Fa basis)
        scalar F_va = 0.0;               // valve F-factor u_a sqrt(rho_V), u_a on the active area, chart units (Fig. 14-38b)
        scalar h_wet = 0.0;              // mm liquid, beta (h_w + h_ow), valve tray with `aerationFactor`
        //  Two pass (C737 S1): the two tray kinds (C-S, S-C), the two downcomers, the one that governs.
        scalar h_tCS = 0.0, h_tSC = 0.0, hb_side = 0.0, hb_centre = 0.0, hda_side = 0.0, hda_centre = 0.0;
        scalar tRes_side = 0.0, tRes_centre = 0.0;
        bool   governsCentre = false;
        scalar u_h = 0.0, u_hMin = 0.0;  // m/s
        scalar tResidence = 0.0;         // s, downcomer
        bool   weeps = false, downcomerFloods = false;
    };

    struct Result
    {
        std::vector<Stage> stages;
        scalar diameter        = 0.0;    // m (given, designed, or designed and rounded)
        scalar diameterComputed = 0.0;   // m, before `roundTo` (0 when no rounding)
        scalar diameterRounded  = 0.0;   // m, the rounded diameter the trays were rated at

        //  THE TWO SECTIONS, SIZED SEPARATELY (2026-09-07).  `diameter` above
        //  is the widest tray in the WHOLE column; these are the widest tray
        //  ABOVE the feed and the widest tray AT OR BELOW it.  They need no
        //  new physics -- `Stage::diameterRequired` already exists per tray
        //  and only the global maximum used to survive.
        //
        //  WHY THEY DIFFER, and it is worth a student's attention: the
        //  flooding diameter follows the VAPOUR VOLUMETRIC flow, and the two
        //  sections differ in temperature, pressure, vapour molar mass and
        //  usually in the vapour molar flow itself.
        //
        //  WHETHER TO BUILD TWO DIAMETERS IS AN ECONOMIC QUESTION, NOT A
        //  THERMODYNAMIC ONE, and this pass does not answer it: it reports
        //  both and the ratio.  Below roughly 15-20 % difference the extra
        //  transition cone, its fabrication and its inspection cost more than
        //  the plate a swage saves, so the tower is built straight at the
        //  larger diameter.
        //
        //  Zero when the column has no tray in that section (both are zero
        //  when no feed stage was supplied).
        scalar diameterRectifying = 0.0; // m, widest tray above the feed
        scalar diameterStripping  = 0.0; // m, widest tray at or below the feed
        std::size_t feedStage     = 0;   // 1-based, as the stage indices are
        scalar floodApproachMax= 0.0;
        std::size_t floodStage = 0;
        scalar dPColumn        = 0.0;    // Pa
        scalar backupMax       = 0.0;    // mm liquid
        std::size_t nWeeping   = 0;
        std::size_t nDcFlood   = 0;
        bool   designed        = false;
        bool   lowFlowParam    = false;  // F_LV < 0.03 somewhere: fit unreliable
        bool   weepChecked     = false;

        //  THE COMPONENTS THE TRAY LIQUID DENSITY LEFT OUT (C79): the union
        //  of their names over every tray, ", "-separated, and the largest
        //  mole fraction of the liquid they made up on any one tray.  Empty
        //  and zero on every column whose liquid the package prices whole.
        std::string liquidDensityDropped;
        scalar      liquidDensityDroppedMax = 0.0;
        //  What the surface tension left out (C398 A4: the package's, over the
        //  components that have a liquid surface at the tray's T).
        std::string surfaceTensionDropped;
        scalar      surfaceTensionDroppedMax = 0.0;
        //  C574: trays whose liquid was priced as two layers, each at its own
        //  composition (first and last stage number, 1-based; 0 = none).
        std::size_t twoLiquidTrays = 0, twoLiquidFirst = 0, twoLiquidLast = 0;
        //  Valve tray (C737 S2a): trays in each Klein regime, and the smallest U_CBP.
        std::size_t valvesClosedStages = 0, valvesPartlyOpenStages = 0, valvesFullyOpenStages = 0;
        scalar      U_CBPmin = 0.0;
        scalar      uOverCBPmin = 0.0;   // C764: the smallest u_h/U_CBP over the trays (< 1 = all valves closed there)
        //  C737 S2b: the wet head ran (`aerationFactor` declared); the trays' F_va range, chart units,
        //  and how many sit below 0.4 where Klein's beta curve rises steeply.
        bool        wetComputed = false;
        scalar      FvaMin = 0.0, FvaMax = 0.0;
        std::size_t FvaBelow04 = 0;
        scalar      floodApproachMean = 0.0;   // mean of Fair's approach over the trays (net area)
    };

    //  A liquid density as the hydraulics ask for it (see the header): the
    //  package's own density over the components `pricedDensity::select`
    //  keeps, and what it left out.  Throws by name when no component of the
    //  liquid can be priced.
    struct LiquidDensity
    {
        scalar      rho             = 0.0;   // kg/m3
        scalar      droppedFraction = 0.0;   // mole fraction left out
        std::string dropped;                 // their names, ", "-separated
    };
    static LiquidDensity liquidDensity(const ThermoPackage& thermo,
                                       scalar T, scalar P, const sVector& x);

    //  THE SURFACE TENSION AS THE TRAYS ASK FOR IT (C398 A4, review row DG-01):
    //  the PACKAGE's, the one value the hydraulics and the computed efficiency
    //  both take, over the components that have a liquid surface at T -- a
    //  component above its critical temperature has none (Brock-Bird refuses
    //  it), so it is left out and the rest renormalised, as the density leaves
    //  it out (C79).  Nothing left out: the question is asked of x itself.
    static LiquidDensity surfaceTension(const ThermoPackage& thermo, scalar T, scalar P,
                                        const sVector& x);

    //  Merge one reading's left-out components into a running union
    //  (names, largest fraction) -- the one place the union is formed.
    static void noteDropped(const LiquidDensity& d, std::string& names,
                            scalar& maxFraction);

    //  `trayType valve` (MOVING valves) and `passes 2` are accepted; bubbleCap and fixedValve are
    //  refused by name (C737 S2a).  The valve keys are optional here: the computed efficiency
    //  reads a valve tray without them; `requireValveRating` asks for them.
    static Geometry readGeometry(const DictPtr& hyd);

    //  Fair's flood velocity multiplier for an open area below 10 % of the
    //  active area (Perry 9th ed. p. 14-36): 1 at >= 0.10, 0.9 at 0.08,
    //  0.8 at 0.06, linear between; refuses below 0.06.
    static scalar holeAreaFloodFactor(scalar holeAreaFrac);

    // T[j], x[j], y[j] per stage; V[j], L[j] in kmol/s.  Stage 0 is the
    // condenser and stage N-1 the reboiler: neither is a tray, both are skipped.
    //  `feedStage` is 1-based on the SAME indexing as `Stage::index`, and
    //  is what splits the rectifying section from the stripping one.  Pass 0
    //  when the caller has no single feed stage to name: the section
    //  diameters are then left at zero rather than guessed from where the
    //  traffic happens to step, which would be reading a declaration out of a
    //  profile.
    //  THE TWO LIQUIDS OF A SPLIT STAGE (C574).  A stage that holds two
    //  liquids (fullMESH / simultaneous, `liquidPhases two`) has no single
    //  liquid whose properties the package could price at the OVERALL
    //  composition: that composition lies inside the miscibility gap.  Each
    //  liquid is priced at ITS OWN composition, through the same door, and
    //  the tray reads
    //      rho_L  = total mass / total volume of the two layers
    //               (volumes additive between the layers),
    //      sigma  = the LOWER of the two surface tensions (the liquid that
    //               foams first sets the Fair capacity: sigma enters as
    //               (sigma/0.020)^0.2, so the lower value is the lower
    //               flooding velocity -- a convention on the safe side,
    //               not a measured two-liquid tray).
    //  `in[j]` false (or the pointer null): the stage is priced at x[j], as
    //  it always was.
    struct TwoLiquids
    {
        std::vector<char>    in;
        std::vector<sVector> xI, xII;
        std::vector<scalar>  beta;     // mole fraction of the liquid that is liquid II
    };

    static Result evaluate(const ThermoPackage&         thermo,
                           scalar                       P,
                           const std::vector<scalar>&   T,
                           const std::vector<sVector>&  x,
                           const std::vector<sVector>&  y,
                           const std::vector<scalar>&   V,
                           const std::vector<scalar>&   L,
                           const Geometry&              geo,
                           std::size_t                  feedStage,
                           const TwoLiquids*            split = nullptr);

    static void report(const Result& r, const Geometry& geo, int verbosity);
};

//  ---- Klein's moving-valve kernel: inline, so the standalone test needs no thermodynamics ----
inline scalar TrayHydraulics::kleinRvw(const std::string& legs, bool venturi)
{
    //  Perry 9th Table 14-11 (Kister Table 6.9): sharp / venturi.
    if (legs == "threeLegs") return venturi ? 1.29 : 1.23;
    if (legs == "fourLegs")  return venturi ? 1.45 : 1.34;
    if (legs == "caged")     return 1.0;
    throw std::runtime_error("TrayHydraulics: valveLegs '" + legs + "' is not one of threeLegs, "
        "fourLegs, caged (Perry 9th ed. Table 14-11, R_vw)");
}

inline scalar TrayHydraulics::valveMaterialDensity(const std::string& m)
{
    //  Kister 1992 Table 6.9, lb/ft3 x 16.0185 (kg/m3).
    static const struct { const char* name; scalar lbft3; } table[] =
    {
        { "carbonSteel", 490.0 }, { "stainless400", 484.0 }, { "stainless304", 501.0 },
        { "monel400", 551.0 }, { "aluminium", 169.0 }, { "titanium", 282.0 }
    };
    for (const auto& t : table)
        if (m == t.name) return t.lbft3 * 16.0185;
    throw std::runtime_error("TrayHydraulics: valveMaterial '" + m + "' is not one of carbonSteel, "
        "stainless400, stainless304, monel400, aluminium, titanium (Kister 1992 Table 6.9); or "
        "declare `valveMetalDensity` (kg/m3)");
}

inline void TrayHydraulics::requireValveRating(const Geometry& g)
{
    if (!g.holeDiameterDeclared)
        throw std::runtime_error("TrayHydraulics: a valve tray needs `holeDiameter` (the valve ORIFICE "
            "in the deck, m): the 5 mm sieve default is not a valve's (Perry 9th p. 14-33: 39 mm common)");
    if (!(g.valveThickness > 0.0))
        throw std::runtime_error("TrayHydraulics: a valve tray needs `valveThickness` t_u (m): Klein's "
            "closed balance point is a force balance on the valve weight (Perry 14-104)");
    if (g.valveLegs.empty())
        throw std::runtime_error("TrayHydraulics: a valve tray needs `valveLegs` (threeLegs | fourLegs | "
            "caged): R_vw of Perry Table 14-11");
    if (!(g.valveMetalDensity > 0.0))
        throw std::runtime_error("TrayHydraulics: a valve tray needs `valveMaterial` (Kister Table 6.9 "
            "word) or `valveMetalDensity` (kg/m3)");
    if (!g.valveVenturi && !(g.deckThickness > 0.0))
        throw std::runtime_error("TrayHydraulics: a sharp-orifice valve tray needs `deckThickness` t_t (m): "
            "K_O = 254.5 (2.64/t_t)^0.5 (Perry p. 14-42; the DECK thickness, not the valve's)");
    if (!(g.numberOfValves > 0.0) && !g.holeAreaFracDeclared)
        throw std::runtime_error("TrayHydraulics: a valve tray needs `numberOfValves` or `holeAreaFraction` "
            "(the total hole area the gas velocity of Klein's equations is based on)");
}

inline TrayHydraulics::ValveDry TrayHydraulics::kleinDry(const Geometry& g, scalar rhoV, scalar rhoL, scalar u_h)
{
    ValveDry v;
    const scalar tu_mm = g.valveThickness * 1000.0;
    v.K_C  = kleinKC(g.valveVenturi);
    v.K_O  = kleinKO(g.valveVenturi, g.deckThickness * 1000.0);
    v.R_vw = kleinRvw(g.valveLegs, g.valveVenturi);
    v.rhoM = g.valveMetalDensity;
    v.U_CBP = std::sqrt(kleinCvw * tu_mm * v.R_vw * v.rhoM / (v.K_C * rhoV));      // (14-104)
    v.U_OBP = v.U_CBP * std::sqrt(v.K_C / v.K_O);                                  // (14-105)
    v.h_plateau = kleinCvw * tu_mm * v.R_vw * v.rhoM / rhoL;                       // = K_C (rhoV/rhoL) U_CBP^2
    v.uOverCBP = u_h / v.U_CBP;
    if (u_h <= v.U_CBP)      { v.regime = 0; v.h_d = v.K_C * (rhoV / rhoL) * u_h * u_h; }
    else if (u_h < v.U_OBP)  { v.regime = 1; v.h_d = v.h_plateau; }
    else                     { v.regime = 2; v.h_d = v.K_O * (rhoV / rhoL) * u_h * u_h; }   // (14-101)
    return v;
}

} // namespace Choupo
