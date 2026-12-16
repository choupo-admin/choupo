/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
  Standalone test of the TWO-PASS SIEVE rating kernel of TrayHydraulics
  (C737 S1): the one tray layout, the per-pass flow parameter, the weir crest
  and apron loss, and the PAIRED downcomer backup.  Header-only: needs no
  thermodynamics.
  Build:  g++ -std=c++17 -Isrc test/two_pass_sieve.cpp -o two_pass_sieve
  Prints "TWO_PASS_SIEVE_OK" at the end.

  I5  two-pass reduces to a single-pass tray at half the liquid.
  I7  Kister, Distillation Design (1992), Example 6.1, pp. 337-352: the BOTTOM
      section of the two-pass depropanizer, second trial (6.0 ft).  Kister's
      printed values are in inches of liquid; the assembly (the pairing, q/2,
      the sums) is held to his printed rounding (0.005 in), and where Choupo's
      OWN correlation (Sinnott crest, orifice coefficient 0.84) differs from
      his (Francis with his weir correction, Liebson-type C_o) the difference
      is printed, not hidden.
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/TrayHydraulics.H"

#include <cmath>
#include <cstdio>
#include <cstdlib>

using namespace Choupo;
using TH = TrayHydraulics;

static int failures = 0;
static void check(bool ok, const char* what)
{
    if (!ok) { std::printf("FAIL: %s\n", what); ++failures; }
}
static void near(scalar a, scalar b, scalar tol, const char* what)
{
    if (!(std::fabs(a - b) <= tol))
    {
        std::printf("FAIL: %s: %.9g vs %.9g (tol %.3g)\n", what, a, b, tol);
        ++failures;
    }
}

int main()
{
    const scalar lb = 0.45359237, ft = 0.3048, in = 0.0254;
    const scalar gal = 3.785411784e-3;

    //  ---- I7: Kister Example 6.1, bottom section, second trial -------------
    //  Table 6.10 / p. 347: V 129,112 lb/h, L 92,701 lb/h PER PASS (so 185,402 lb/h),
    //  rho_V 3.614, rho_L 27.191 lb/ft3 (stage 19).
    const scalar rhoV = 3.614 * lb / (ft * ft * ft), rhoL = 27.191 * lb / (ft * ft * ft);
    const scalar mV = 129112.0 * lb / 3600.0, mL = 2.0 * 92701.0 * lb / 3600.0;
    const scalar Flv = TH::floodParameter(mL, mV, rhoL, rhoV, 2);
    std::printf("F_lv per pass: Choupo %.4f, Kister 0.26 (p. 348)\n", Flv);
    near(Flv, 0.26, 0.005, "F_lv per pass (Kister p. 348: 0.26)");
    check(std::fabs(TH::floodParameter(mL, mV, rhoL, rhoV, 1) - 0.5236) < 5e-4,
          "without the division by the passes F_lv would read 0.52");

    //  The paired backup, Kister p. 352 (inches of liquid): side DC 4.08 + 3.60 + 2.29 = 9.97,
    //  centre DC 3.89 + 3.92 + 0.97 = 8.78.  Tray kinds: C-S h_t 4.08, h_c 3.92; S-C h_t 3.89, h_c 3.60.
    const TH::Backup bk = TH::pairedBackup(4.08, 3.92, 3.89, 3.60, 2.29, 0.97);
    std::printf("backup: side %.2f in (Kister 9.97), centre %.2f in (Kister 8.78)\n", bk.side, bk.centre);
    near(bk.side,   9.97, 0.005, "side downcomer backup (p. 352)");
    near(bk.centre, 8.78, 0.005, "centre downcomer backup (p. 352)");
    //  The unpaired sum (a tray kind with itself, Rev 0 of the design) would read differently.
    const scalar selfSide = 4.08 + 3.92 + 2.29;
    check(std::fabs(selfSide - bk.side) > 0.3, "the cross-pairing is not the self-sum");

    //  The apron loss with Kister's own clearance areas (p. 352: 0.97 ft2 side, 1.49 ft2 centre) and q = 850 gpm:
    //  Choupo's Sinnott form 166 (q/(rho A))^2 against his Eq. 6.59 (2.29 and 0.97 in).
    const scalar mLsec = 850.0 * gal / 60.0 * rhoL;          // kg/s, the tray's whole liquid
    const scalar hdaSide   = TH::apronLoss(mLsec, rhoL, 0.97 * ft * ft) / (in * 1000.0);
    const scalar hdaCentre = TH::apronLoss(mLsec, rhoL, 1.49 * ft * ft) / (in * 1000.0);
    std::printf("apron loss: side Choupo %.3f in vs Kister 2.29; centre Choupo %.3f in vs Kister 0.97\n",
                hdaSide, hdaCentre);
    near(hdaSide, 2.29, 0.05, "side apron loss (Sinnott vs Kister Eq. 6.59)");
    near(hdaCentre, 0.97, 0.05, "centre apron loss (Sinnott vs Kister Eq. 6.59)");

    //  Crest: q/2 over one weir of each kind (Table 6.11: side weirs 113.4 in in all = 2 x 56.7,
    //  centre 140.5 in = 2 x 70.25).  Choupo's Sinnott crest against Kister's Francis (1.92, 1.60 in).
    const scalar owCS = TH::crestSinnott(0.5 * mLsec, rhoL, 56.7 * in) / (in * 1000.0);
    const scalar owSC = TH::crestSinnott(0.5 * mLsec, rhoL, 70.25 * in) / (in * 1000.0);
    std::printf("crest: C-S Choupo %.3f in vs Kister 1.92; S-C Choupo %.3f in vs Kister 1.60 "
                "(correlation difference: Sinnott 750 vs Francis with Kister's weir factor)\n", owCS, owSC);
    near(owCS, 1.92, 0.20, "C-S crest (correlation difference <= 0.2 in)");
    near(owSC, 1.60, 0.20, "S-C crest (correlation difference <= 0.2 in)");
    check(owCS > owSC, "the shorter side weir carries the higher crest");
    //  Dry head: orifice equation at Kister's hole velocity 6.56 ft/s (C-S) with his implied C_o and Choupo's 0.84.
    for (scalar Co : { 0.72, 0.84 })
    {
        const scalar uh = 5.94 * ft;       // S-C hole velocity, the one printed for the bottom section (p. 350)
        const scalar hd = 51.0 * std::pow(uh / Co, 2.0) * (rhoV / rhoL) / (in * 1000.0);
        std::printf("dry head S-C at C_o %.2f: %.3f in (Kister 1.69 with his C_o)\n", Co, hd);
    }

    //  ---- I5: two-pass reduces to single pass at half the liquid --------------
    {
        TH::Geometry g1, g2;
        g1.diameter = g2.diameter = 1.829;
        g2.passes = 2;
        const scalar At = 0.25 * constant::pi * g1.diameter * g1.diameter;
        g2.activeAreaTotal = 0.80 * At;
        g2.sideWeirLength = g2.centreWeirLength = 1.3;
        g2.sideDowncomerArea = g2.centreDowncomerArea = 0.1 * At;     // equal kinds
        g1.downcomerFrac = 0.1;                                       // the single pass: Ad = 0.1 At each
        g1.weirLengthFrac = 1.3 / g1.diameter;
        const TH::Layout l1 = TH::layout(g1, g1.diameter), l2 = TH::layout(g2, g2.diameter);
        near(l1.Aa, l2.Aa, 1e-12, "I5: equal active area (single At-2Ad = declared A_a)");
        near(l1.lw, l2.lw, 1e-12, "I5: one weir");
        near(TH::floodParameter(mL / 2.0, mV, rhoL, rhoV, 1), TH::floodParameter(mL, mV, rhoL, rhoV, 2),
             1e-15, "I5: F_LV");
        near(TH::crestSinnott(0.5 * mL, rhoL, l2.lwSide), TH::crestSinnott(0.5 * mL, rhoL, l1.lw), 1e-12,
             "I5: crest at q/2 over one weir");
        const scalar hap = l1.hap;
        check(std::fabs(hap - l2.hap) < 1e-15, "I5: the same apron clearance");
        near(TH::apronLoss(mL, rhoL, std::min(2.0 * hap * l2.lwSide, l2.AdSide)),
             TH::apronLoss(0.5 * mL, rhoL, std::min(hap * l1.lw, l1.Ad)), 1e-9, "I5: apron loss");
        //  one home: the single-pass expression is At - 2 Ad exactly
        check(l1.Aa == l1.At - 2.0 * l1.Ad, "single-pass A_a is At - 2 Ad to the bit");
        near(TH::netFraction(g1), 1.0 - g1.downcomerFrac, 0.0, "net fraction (single pass)");
        near(TH::netFraction(g2), 1.0 - 0.1, 1e-12, "net fraction (two pass, declared layout)");
    }

    if (failures == 0) std::printf("TWO_PASS_SIEVE_OK\n");
    return failures == 0 ? 0 : 1;
}
