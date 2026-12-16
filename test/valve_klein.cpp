/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
  Standalone test of KLEIN'S MOVING-VALVE DRY HEAD in TrayHydraulics (C737 S2a),
  Perry 9th ed. p. 14-42 (Eqs 14-101, 14-104, 14-105, Table 14-11), Kister,
  Distillation Design (1992) Table 6.9 p. 312.  Header + the kernel's own cpp
  functions only (no thermodynamics).
  Build:  g++ -std=c++17 -Isrc test/valve_klein.cpp -o valve_klein
          (the kernel is inline in the header)
  Prints "VALVE_KLEIN_OK" at the end.  `./valve_klein sweep` prints the regime
  table of a vapour-load sweep.

  I1  the coded K_C, K_O(t), R_vw, rho_M equal Kister Table 6.9 converted
      (x 25.4/0.3048^2 = 273.4): catches a transcription slip or t_t in m.
  I2  the force balance at the closed balance point:
      K_C (rho_V/rho_L) U_CBP^2 = 1.3 t_u R_vw rho_M / rho_L  (1e-12 relative).
  I3  continuity at the open balance point: K_O U_OBP^2 = K_C U_CBP^2, and the
      three branches of h_d meet at both balance points.
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/TrayHydraulics.H"

#include <cmath>
#include <cstdio>
#include <cstring>
#include <functional>
#include <string>

using namespace Choupo;
using TH = TrayHydraulics;

static int failures = 0;
static void check(bool ok, const char* what)
{
    if (!ok) { std::printf("FAIL: %s\n", what); ++failures; }
}
static void rel(scalar a, scalar b, scalar tol, const char* what)
{
    const scalar r = std::fabs(a - b) / std::fabs(b);
    std::printf("  %-52s coded %.6g  reference %.6g  (%.3f %%)\n", what, a, b, 100.0 * r);
    if (!(r <= tol)) { std::printf("FAIL: %s (tol %.3g)\n", what, tol); ++failures; }
}
static bool refuses(const std::function<void()>& f, const char* needle)
{
    try { f(); } catch (const std::exception& e) { return std::string(e.what()).find(needle) != std::string::npos; }
    return false;
}

int main(int argc, char** argv)
{
    //  ---- I1: Kister 1992 Table 6.9 (English) x (25.4 mm/in)/(0.3048 m/ft)^2 = 273.40 --------------
    const scalar conv = 25.4 / (0.3048 * 0.3048);
    std::printf("I1  Kister Table 6.9 converted (x %.2f) against the coded Perry values\n", conv);
    rel(TH::kleinKC(false), 6.154 * conv, 1e-3, "K_C sharp   (Table 6.9 6.154)");
    rel(TH::kleinKC(true),  3.077 * conv, 1e-3, "K_C venturi (Table 6.9 3.077)");
    rel(TH::kleinKO(false, 2.64), 0.931 * conv, 1e-3, "K_O sharp, 12 gauge 2.64 mm (0.931)");
    rel(TH::kleinKO(false, 1.88), 1.104 * conv, 1e-3, "K_O sharp, 14 gauge 1.88 mm (1.104)");
    rel(TH::kleinKO(false, 3.40), 0.821 * conv, 1e-3, "K_O sharp, 10 gauge 3.40 mm (0.821)");
    //  The venturi K_O: Perry prints 122, Kister 0.448 x 273.4 = 122.5: 0.4 %, the two sources'
    //  own rounding (Kister's third digit is 0.1 %); the Perry value is the one coded.
    rel(TH::kleinKO(true, 2.64), 0.448 * conv, 5e-3, "K_O venturi (0.448; Perry prints 122)");
    check(std::fabs(TH::kleinRvw("threeLegs", false) - 1.23) < 1e-12 && std::fabs(TH::kleinRvw("threeLegs", true) - 1.29) < 1e-12
       && std::fabs(TH::kleinRvw("fourLegs", false) - 1.34) < 1e-12 && std::fabs(TH::kleinRvw("fourLegs", true) - 1.45) < 1e-12
       && TH::kleinRvw("caged", false) == 1.0 && TH::kleinRvw("caged", true) == 1.0, "R_vw = Table 14-11 / 6.9");
    const struct { const char* m; scalar lb; } mat[] = { {"carbonSteel", 490}, {"stainless400", 484},
        {"stainless304", 501}, {"monel400", 551}, {"aluminium", 169}, {"titanium", 282} };
    for (const auto& m : mat)
        rel(TH::valveMaterialDensity(m.m), m.lb * 0.45359237 / (0.3048 * 0.3048 * 0.3048), 2e-4, m.m);
    check(!TH::deckOutsideKisterRange(1.88) && !TH::deckOutsideKisterRange(2.0) && !TH::deckOutsideKisterRange(3.40)
       && TH::deckOutsideKisterRange(1.5) && TH::deckOutsideKisterRange(4.0), "deck range 1.88-3.40 mm");

    //  ---- I2 / I3 on a grid of trays ------------------------------------------------------------------
    std::printf("I2/I3  force balance at the CBP, continuity at the OBP\n");
    scalar worst2 = 0, worst3 = 0;
    for (const char* legs : { "threeLegs", "fourLegs", "caged" })
        for (bool vent : { false, true })
            for (scalar tu : { 1.5e-3, 1.88e-3, 2.64e-3 })
                for (scalar rhoV : { 1.2, 16.7, 60.0 })
                    for (scalar rhoL : { 540.0, 1000.0 })
                    {
                        TH::Geometry g;
                        g.valve = true;  g.valveLegs = legs;  g.valveVenturi = vent;
                        g.valveThickness = tu;  g.deckThickness = 2.0e-3;
                        g.valveMetalDensity = TH::valveMaterialDensity("carbonSteel");
                        const TH::ValveDry v = TH::kleinDry(g, rhoV, rhoL, 1.0);
                        const scalar lhs2 = v.K_C * (rhoV / rhoL) * v.U_CBP * v.U_CBP;
                        const scalar rhs2 = 1.3 * (tu * 1000.0) * v.R_vw * v.rhoM / rhoL;
                        worst2 = std::max(worst2, std::fabs(lhs2 - rhs2) / rhs2);
                        const scalar lhs3 = v.K_O * v.U_OBP * v.U_OBP, rhs3 = v.K_C * v.U_CBP * v.U_CBP;
                        worst3 = std::max(worst3, std::fabs(lhs3 - rhs3) / rhs3);
                        //  the three branches meet at both balance points
                        const scalar e = 1e-9;
                        const scalar hA = TH::kleinDry(g, rhoV, rhoL, v.U_CBP * (1 - e)).h_d;
                        const scalar hB = TH::kleinDry(g, rhoV, rhoL, v.U_CBP * (1 + e)).h_d;
                        const scalar hC = TH::kleinDry(g, rhoV, rhoL, v.U_OBP * (1 - e)).h_d;
                        const scalar hD = TH::kleinDry(g, rhoV, rhoL, v.U_OBP * (1 + e)).h_d;
                        check(std::fabs(hA - v.h_plateau) < 1e-6 * v.h_plateau
                           && std::fabs(hB - v.h_plateau) < 1e-6 * v.h_plateau
                           && std::fabs(hC - v.h_plateau) < 1e-6 * v.h_plateau
                           && std::fabs(hD - v.h_plateau) < 1e-6 * v.h_plateau, "h_d continuous at CBP and OBP");
                        check(v.U_OBP > v.U_CBP, "U_OBP > U_CBP");
                    }
    std::printf("  I2 worst |K_C (rhoV/rhoL) U_CBP^2 / (1.3 t_u R_vw rho_M/rho_L) - 1| over 108 trays: %.2e\n", worst2);
    std::printf("  I3 worst |K_O U_OBP^2 / (K_C U_CBP^2) - 1|                             : %.2e\n", worst3);
    check(worst2 < 1e-12, "I2 force balance 1e-12");
    check(worst3 < 1e-12, "I3 continuity 1e-12");
    //  Perry's 14-104 prefactor is 1.14: 1.14^2 = 1.2996 vs C_vw = 1.3 (0.03 % in the head, 0.015 % in U_CBP)
    check(std::fabs(1.14 * 1.14 - TH::kleinCvw) < 5e-4, "C_vw = 1.14^2");

    //  ---- refusals, by name ---------------------------------------------------------------------------
    TH::Geometry g; g.valve = true;
    check(refuses([&]{ TH::requireValveRating(g); }, "holeDiameter"), "missing holeDiameter refused");
    g.holeDiameterDeclared = true;
    check(refuses([&]{ TH::requireValveRating(g); }, "valveThickness"), "missing valveThickness refused");
    g.valveThickness = 1.88e-3;
    check(refuses([&]{ TH::requireValveRating(g); }, "valveLegs"), "missing valveLegs refused");
    g.valveLegs = "threeLegs";
    check(refuses([&]{ TH::requireValveRating(g); }, "valveMaterial"), "missing material refused");
    g.valveMetalDensity = 7849.0;
    check(refuses([&]{ TH::requireValveRating(g); }, "deckThickness"), "sharp orifice needs deckThickness");
    g.deckThickness = 2e-3;
    check(refuses([&]{ TH::requireValveRating(g); }, "numberOfValves"), "needs a valve count or hole fraction");
    g.numberOfValves = 772.0;
    TH::requireValveRating(g);
    check(refuses([&]{ TH::kleinRvw("fiveLegs", false); }, "valveLegs"), "unknown legs refused");
    check(refuses([&]{ TH::valveMaterialDensity("gold"); }, "valveMaterial"), "unknown material refused");

    //  ---- the vapour-load sweep (a Ballast-type tray, column38's HYPOTHESES) ---------------------------
    {
        TH::Geometry c; c.valve = true; c.valveLegs = "threeLegs"; c.valveThickness = 1.88e-3;
        c.deckThickness = 2.0e-3; c.valveMetalDensity = TH::valveMaterialDensity("carbonSteel");
        const scalar rhoV = 16.7, rhoL = 528.0;
        const bool show = (argc > 1 && std::strcmp(argv[1], "sweep") == 0);
        if (show)
            std::printf("\nSweep: rho_V %.1f, rho_L %.1f kg/m3, t_u 1.88 mm, t_t 2.0 mm, three legs, carbon steel\n"
                        "  u_h  u_h/U_CBP  regime         h_d (mm liquid)\n", rhoV, rhoL);
        int last = -1;  int seen[3] = {0, 0, 0};
        TH::ValveDry v0 = TH::kleinDry(c, rhoV, rhoL, 1.0);
        for (scalar u = 0.2; u <= 3.61; u += 0.2)
        {
            const TH::ValveDry v = TH::kleinDry(c, rhoV, rhoL, u);
            ++seen[v.regime];
            if (v.regime < last) check(false, "regime never goes back as the load rises");
            last = v.regime;
            if (show)
                std::printf("  %.1f  %8.3f   %-13s  %8.2f\n", u, v.uOverCBP,
                            v.regime == 0 ? "closed" : v.regime == 1 ? "partly open" : "fully open", v.h_d);
        }
        std::printf("  U_CBP %.3f m/s, U_OBP %.3f m/s, plateau %.2f mm; trays in the sweep: closed %d, partly open %d, open %d\n",
                    v0.U_CBP, v0.U_OBP, v0.h_plateau, seen[0], seen[1], seen[2]);
        check(seen[0] > 0 && seen[1] > 0 && seen[2] > 0, "the sweep visits the three regimes");
    }
    if (failures == 0) std::printf("VALVE_KLEIN_OK\n");
    return failures == 0 ? 0 : 1;
}
