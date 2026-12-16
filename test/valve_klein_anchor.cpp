/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
  C737 S5: KLEIN'S MOVING-VALVE DRY HEAD (TrayHydraulics::kleinDry) held to
  MEASURED data for the first time.  Standalone (header only), reads no file:
      g++ -std=c++17 -Isrc test/valve_klein_anchor.cpp -o valve_klein_anchor
  Prints the comparison tables and "VALVE_KLEIN_ANCHOR_OK".  The model's constants
  are NOT fitted to these data: the test pins what it predicts and by how much it
  misses (AAD pinned, band +-1 percentage point), so a change of the model that
  moves the verdict is seen.

  Sources (Choupo-Literature/Articles/Distillation):
    Wang et al., AIChE J. 59(7) (2013) 2694-2705: Glitsch V-1, four valve masses,
      air 25 C 101.325 kPa, orifice 39 mm, valve 48 mm.  Table 5 = orifice
      velocity at the closed (CBP) and open (OBP) balance points, Table 4 = Euler
      numbers (80 g fit), text p. 2699 = orifice coefficients 0.169 / 0.402.
    Brahem et al., Chem. Eng. Sci. 100 (2013) 23-32: Glitsch V-4, 27 valves of
      25 g, orifice 39 mm, valve 47.5 mm, Aa 0.18 m2, Ah 0.032 m2 (Table 1);
      Eq. 9 dP_dry = 1.5 Fa^1.7 mbar (fully open); Eq. 10 Fa_OBP^2 = 2.1 - 9e-3
      rho_L U_L^2 (L = 0: Fa_OBP = 1.449); Fig. 3/4 read at 200 dpi.
    Wang et al., Chem. Eng. Trans. 69 (2018) Table 1: Klein's constants.

  HYPOTHESES (stated, none tuned to the result):
    * valve thickness: the measured mass is attributed to the disc, t_u = m /
      (rho_M pi D^2/4), with R_vw = 1 (the legs are inside the measured mass).  Only
      the product t_u R_vw rho_M enters Klein's balance, so rho_M is immaterial.
    * deck thickness (K_O of the sharp orifice): not reported by either source; 12
      gauge, 2.64 mm, Kister's reference deck (a 14-gauge deck, 1.88 mm, is printed
      as a sensitivity).
    * air density ideal gas; Brahem at 20 C (Fa is independent of rho_G in Klein's
      balances: Fa_CBP, Fa_OBP do not move with it).
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/TrayHydraulics.H"

#include <cmath>
#include <cstdio>
#include <vector>

using namespace Choupo;
using TH = TrayHydraulics;

static int failures = 0;
static void pin(scalar value, scalar expected, scalar band, const char* what)
{
    const bool ok = std::fabs(value - expected) <= band;
    std::printf("  PIN %-58s %8.2f  (pinned %.1f +-%.1f)%s\n", what, value, expected, band, ok ? "" : "  FAIL");
    if (!ok) ++failures;
}

static const scalar g0 = 9.80665, pi = 3.14159265358979323846;

static TH::Geometry valveOfMass(scalar mass, scalar D, scalar deck_mm)
{
    TH::Geometry g;
    g.valve = true;  g.valveLegs = "caged";  g.valveVenturi = false;
    g.valveMetalDensity = 7850.0;                                  // immaterial, see HYPOTHESES
    g.valveThickness = mass / (g.valveMetalDensity * pi * D * D / 4.0);
    g.deckThickness = deck_mm * 1e-3;
    return g;
}

int main()
{
    //  ================= Wang 2013 (Table 5, Table 4) =================
    const scalar rhoAir = 101325.0 * 0.028964 / (8.314462 * 298.15);
    const scalar D = 0.048;   // valve disc; the orifice is 0.039 m
    const scalar mass[4]    = { 0.080, 0.058, 0.045, 0.032 };
    const scalar wangCBP[4] = { 5.09, 4.33, 3.82, 3.22 };       // Table 5, m/s through the orifice
    const scalar wangOBP[4] = { 13.69, 11.66, 10.27, 8.66 };
    std::printf("Wang 2013, Glitsch V-1, air %.4f kg/m3, deck 2.64 mm: balance points (m/s through the orifice)\n", rhoAir);
    std::printf("  mass g  t_u mm  U_CBP pred  Table 5  dev %%   U_OBP pred  Table 5  dev %%\n");
    scalar sumC = 0, sumO = 0, sumRatio = 0;
    for (int i = 0; i < 4; ++i)
    {
        const TH::Geometry g = valveOfMass(mass[i], D, 2.64);
        const TH::ValveDry v = TH::kleinDry(g, rhoAir, 1000.0, 1.0);
        const scalar dc = 100.0 * (v.U_CBP / wangCBP[i] - 1.0), dO = 100.0 * (v.U_OBP / wangOBP[i] - 1.0);
        std::printf("  %5.0f  %6.3f  %9.3f  %7.2f  %+6.1f   %9.3f  %7.2f  %+6.1f\n", mass[i] * 1e3,
                    g.valveThickness * 1e3, v.U_CBP, wangCBP[i], dc, v.U_OBP, wangOBP[i], dO);
        sumC += std::fabs(dc);  sumO += std::fabs(dO);
        sumRatio += 100.0 * ((v.U_OBP / v.U_CBP) / (wangOBP[i] / wangCBP[i]) - 1.0);
    }
    const scalar aadC = sumC / 4.0, aadO = sumO / 4.0;
    std::printf("  AAD U_CBP %.2f %%, AAD U_OBP %.2f %%; OBP/CBP ratio: model %.3f, Wang %.3f (%+.1f %%)\n", aadC, aadO,
                std::sqrt(TH::kleinKC(false) / TH::kleinKO(false, 2.64)), wangOBP[0] / wangCBP[0], sumRatio / 4.0);
    {   //  sensitivity to the unreported deck thickness
        const TH::ValveDry v = TH::kleinDry(valveOfMass(0.080, D, 1.88), rhoAir, 1000.0, 1.0);
        std::printf("  sensitivity, 14-gauge deck 1.88 mm (80 g): U_OBP %.2f m/s (%+.1f %%)\n", v.U_OBP, 100.0 * (v.U_OBP / 13.69 - 1.0));
    }
    //  Euler numbers.  (a) FORCE basis, Wang's Eq. 21/22 reading Eu = 8 m g / (pi D^2 rho u^2) at the
    //  balance velocity: Wang's closed/open 28.69 / 3.96 (80 g fit) against the same expression at the
    //  engine's U_CBP / U_OBP.  (b) PRESSURE basis, dP / (rho u^2 / 2) = 2 K g 1e-3 (K in s2 mm/m2): the
    //  engine's K_C, K_O against Wang's 1/C_D^2 of his orifice coefficients 0.169 / 0.402.
    {
        const TH::ValveDry v = TH::kleinDry(valveOfMass(0.080, D, 2.64), rhoAir, 1000.0, 1.0);
        const scalar fc = 8.0 * 0.080 * g0 / (pi * D * D * rhoAir * v.U_CBP * v.U_CBP);
        const scalar fo = 8.0 * 0.080 * g0 / (pi * D * D * rhoAir * v.U_OBP * v.U_OBP);
        const scalar pc = 2.0 * v.K_C * 1e-3 * g0, po = 2.0 * v.K_O * 1e-3 * g0;
        std::printf("  Euler, force basis (80 g): closed %.2f vs Table 4 28.69 (%+.1f %%); open %.2f vs 3.96 (%+.1f %%)\n",
                    fc, 100.0 * (fc / 28.69 - 1.0), fo, 100.0 * (fo / 3.96 - 1.0));
        std::printf("  Euler, pressure basis: closed %.2f vs 1/0.169^2 = %.2f (%+.1f %%); open %.2f vs 1/0.402^2 = %.2f (%+.1f %%)\n",
                    pc, 1.0 / (0.169 * 0.169), 100.0 * (pc * 0.169 * 0.169 - 1.0), po, 1.0 / (0.402 * 0.402), 100.0 * (po * 0.402 * 0.402 - 1.0));
        pin(100.0 * (fc / 28.69 - 1.0), -11.5, 1.0, "closed force-basis Eu vs Table 4, %");
        pin(100.0 * (fo / 3.96 - 1.0), -3.0, 1.0, "open force-basis Eu vs Table 4, %");
        pin(100.0 * (pc * 0.169 * 0.169 - 1.0), -5.7, 1.0, "closed pressure-Eu vs 1/C_D^2, %");
        pin(100.0 * (po * 0.402 * 0.402 - 1.0), -19.3, 1.0, "open pressure-Eu vs 1/C_D^2, %");
    }
    pin(aadC, 5.5, 1.0, "Wang AAD U_CBP over 4 masses, %");
    pin(aadO, 0.9, 1.0, "Wang AAD U_OBP over 4 masses, %");

    //  ================= Brahem 2013 (Eq. 9, Eq. 10, Fig. 3/4) =================
    const scalar rhoB = 101325.0 * 0.028964 / (8.314462 * 293.15);
    const scalar Aa = 0.18, Ah = 0.032;
    const TH::Geometry gb = valveOfMass(0.025, 0.0475, 2.64);
    auto dpMbar = [&](scalar Fa, int* regime)
    {
        const scalar uh = Fa / std::sqrt(rhoB) * Aa / Ah;
        const TH::ValveDry v = TH::kleinDry(gb, rhoB, 1000.0, uh);
        if (regime) *regime = v.regime;
        return v.h_d * 1e-3 * 1000.0 * g0 / 100.0;                // mm liquid -> Pa -> mbar
    };
    const TH::ValveDry vb = TH::kleinDry(gb, rhoB, 1000.0, 1.0);
    const scalar faCBP = vb.U_CBP * Ah / Aa * std::sqrt(rhoB), faOBP = vb.U_OBP * Ah / Aa * std::sqrt(rhoB);
    std::printf("\nBrahem 2013, Glitsch V-4, 25 g, t_u %.3f mm, Fa on the active area (Pa^0.5), Ah/Aa = %.3f\n", gb.valveThickness * 1e3, Ah / Aa);
    std::printf("  Fa_CBP model %.3f, figure arrow 0.43 (+-0.03)  (%+.0f %%);  Fa_OBP model %.3f, Eq. 10 at L = 0 1.449 (%+.1f %%), figure arrow 1.53 (%+.1f %%)\n",
                faCBP, 100.0 * (faCBP / 0.43 - 1.0), faOBP, 100.0 * (faOBP / 1.449 - 1.0), 100.0 * (faOBP / 1.53 - 1.0));
    std::printf("  plateau model %.2f mbar vs Fig. 4 plateau 2.6-3.2 (mean 2.9)\n", dpMbar(0.5 * (faCBP + faOBP) * 1.0, nullptr));
    std::printf("  Fa    Eq. 9 mbar  model mbar  dev %%  regime\n");
    scalar sum9 = 0;  int n9 = 0;
    for (scalar Fa = 1.5; Fa <= 3.501; Fa += 0.25)
    {
        int rg = 0;
        const scalar e9 = 1.5 * std::pow(Fa, 1.7), m = dpMbar(Fa, &rg);
        std::printf("  %.2f  %9.2f  %10.2f  %+6.1f  %d\n", Fa, e9, m, 100.0 * (m / e9 - 1.0), rg);
        sum9 += std::fabs(m / e9 - 1.0) * 100.0;  ++n9;
    }
    //  Fig. 4 "This work" (V-4), read at 200 dpi: resolution +-0.03 in Fa, +-0.1 mbar.
    const scalar figFa[9] = { 0.17, 0.50, 0.82, 1.15, 1.80, 2.13, 2.47, 2.80, 3.12 };
    const scalar figDp[9] = { 0.8, 2.6, 2.9, 3.2, 4.1, 5.5, 7.1, 8.85, 10.5 };
    scalar sumF = 0, sumFopen = 0;  int nopen = 0;
    std::printf("  Fig. 4 (This work, Glitsch V-4), digitised by eye on a 200 dpi render:\n  Fa     fig mbar  model mbar  dev %%\n");
    for (int i = 0; i < 9; ++i)
    {
        const scalar m = dpMbar(figFa[i], nullptr);
        std::printf("  %.2f  %8.2f  %10.2f  %+6.1f\n", figFa[i], figDp[i], m, 100.0 * (m / figDp[i] - 1.0));
        sumF += std::fabs(m / figDp[i] - 1.0) * 100.0;
        if (figFa[i] > faOBP) { sumFopen += std::fabs(m / figDp[i] - 1.0) * 100.0; ++nopen; }
    }
    std::printf("  AAD vs Eq. 9 (Fa 1.5-3.5, %d pts) %.1f %%; AAD vs Fig. 4 (9 pts) %.1f %%; open points only (%d) %.1f %%\n",
                n9, sum9 / n9, sumF / 9.0, nopen, sumFopen / nopen);
    pin(100.0 * (faCBP / 0.43 - 1.0), 36.0, 5.0, "Brahem Fa_CBP vs figure arrow (+-0.03 reading), %");
    {   //  sensitivity to the unreported deck thickness
        const TH::Geometry g2 = valveOfMass(0.025, 0.0475, 1.88);
        const scalar uh = 3.0 / std::sqrt(rhoB) * Aa / Ah;
        const scalar m = TH::kleinDry(g2, rhoB, 1000.0, uh).h_d * g0 / 100.0;
        std::printf("  sensitivity, 14-gauge deck 1.88 mm: Fa 3.0 gives %.2f mbar vs Eq. 9 %.2f (%+.1f %%)\n", m, 1.5 * std::pow(3.0, 1.7), 100.0 * (m / (1.5 * std::pow(3.0, 1.7)) - 1.0));
    }
    pin(sum9 / n9, 31.1, 1.0, "Brahem AAD vs Eq. 9, Fa 1.5-3.5, %");
    pin(sumF / 9.0, 41.6, 1.0, "Brahem AAD vs Fig. 4, 9 points, %");
    pin(sumFopen / nopen, 32.3, 1.0, "Brahem AAD vs Fig. 4, fully open points, %");
    pin(100.0 * (faOBP / 1.449 - 1.0), 4.2, 1.0, "Brahem Fa_OBP vs Eq. 10 (L = 0), %");

    //  ================= Wang 2018 (FRI) Table 1: Klein's constants =================
    //  Klein: K_C 1.68, K_O 0.302 (printed "mH2O/(ft/s)^2"; read as m of liquid per (m/s)^2 they equal
    //  the Perry/Kister constants: 1.68 vs 1.683, 0.302 vs the 14-gauge Kister value 1.104 x 0.2734 = 0.3018),
    //  K (the C_vw) 1.3-1.7 against the engine's 1.3.
    std::printf("\nFRI constants (Wang 2018 Table 1, Klein column) against the engine's\n");
    std::printf("  K_C  1.68 vs engine %.3f m/(m/s)^2 (%+.2f %%)\n", TH::kleinKC(false) * 1e-3, 100.0 * (TH::kleinKC(false) * 1e-3 / 1.68 - 1.0));
    std::printf("  K_O  0.302 vs engine %.4f at 1.88 mm deck (%+.2f %%), %.4f at 2.64 mm\n", TH::kleinKO(false, 1.88) * 1e-3,
                100.0 * (TH::kleinKO(false, 1.88) * 1e-3 / 0.302 - 1.0), TH::kleinKO(false, 2.64) * 1e-3);
    std::printf("  K    1.3-1.7 vs engine C_vw %.2f (the lower end)\n", TH::kleinCvw);
    if (std::fabs(TH::kleinKC(false) * 1e-3 / 1.68 - 1.0) > 2e-3) { std::printf("FAIL: K_C vs FRI\n"); ++failures; }
    if (std::fabs(TH::kleinKO(false, 1.88) * 1e-3 / 0.302 - 1.0) > 5e-3) { std::printf("FAIL: K_O vs FRI\n"); ++failures; }
    if (!(TH::kleinCvw >= 1.3 && TH::kleinCvw <= 1.7)) { std::printf("FAIL: C_vw in FRI range\n"); ++failures; }

    if (failures == 0) std::printf("VALVE_KLEIN_ANCHOR_OK\n");
    return failures == 0 ? 0 : 1;
}
