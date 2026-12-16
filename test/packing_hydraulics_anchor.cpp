/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  Standalone test of the packed-bed HYDRAULICS of the engine (pressure drop,
  liquid holdup, loading and flooding) against the measurements of Wang 2015,
  Appendix C Table C.1 (C715 S4g).  Read by bin/curate/check_packing_hydraulics.py.
  Build (standalone):
      g++ -std=c++17 -Isrc test/packing_hydraulics_anchor.cpp \
          src/unitOperations/distillation/PackingRBF.cpp \
          src/unitOperations/distillation/PackingBS.cpp \
          src/unitOperations/distillation/PackingGPDC.cpp -o packing_hydraulics_anchor
  Reads, from stdin, one line per request (SI, L in m3/m2 h):
    H model pack L uG rhoL muL sigma rhoG muG dPflood [dCol]
        -> "H model pack L uG dPdry dP hL flooded uVS uVFl" (flooded 1: no dP, the model's flood)
    F model pack L rhoL muL sigma rhoG muG dPcrit
        -> "F model pack L FGcrit FGload FGflood": the gas F-factor sqrt(rhoG) uG [Pa^0.5] at which
           the model's dP reaches dPcrit (RBF: its flooded flag with dPflood = dPcrit; BS: the
           pressure-drop crossing), and, for BS only, the loading and flooding points (31)-(40).
  model RBF (Rocha-Bravo-Fair 1993, MP250Y geometry of data/standards/assets/Mellapak-250Y.dat),
  BS (Billet-Schultes, d_S 0.428 m, Wang's column; constants of Billet 1999 Table 2a, as in
  packing_anchor.cpp); GPDC (C715 S4h: Wang 2015 Eq 6-22 with Perry 9th Table 14-14's
  F_P = 66 1/m for MP250Y; H with the flood criterion dPflood, F: FGcrit at dPcrit and,
  in the FGflood slot, the F_G of the Kister-Gill flood drop, Perry Eq 14-142);
  pack MP250Y, RSR0.3, RSR0.5.
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/PackingBS.H"
#include "unitOperations/distillation/PackingGPDC.H"
#include "unitOperations/distillation/PackingRBF.H"

#include <cmath>
#include <cstdio>
#include <iostream>
#include <sstream>
#include <string>

using namespace Choupo;

static bool bsGeometry(const std::string& pack, PackingBS::Geometry& g, double dcol = 0.428)
{
    g.colDiameter = dcol;
    if (pack == "RSR0.3") { g.ap = 315; g.eps = 0.96; g.CS = 3.56; g.CFl = 2.34; g.Ch = 0.75; g.CP0 = 0.76; g.CL = 1.5; g.CV = 0.45; return true; }
    if (pack == "RSR0.5") { g.ap = 250; g.eps = 0.975; g.CS = 3.35; g.CFl = 2.2; g.Ch = 0.62; g.CP0 = 0.78; g.CL = 1.45; g.CV = 0.43; return true; }
    return false;
}

static PackingRBF::Geometry rbfGeometry(scalar dPflood)
{
    PackingRBF::Geometry g;
    g.ap = 250.0; g.eps = 0.95; g.theta = 45.0 * M_PI / 180.0; g.S = 0.017;
    g.gauze = false; g.FSE = 0.350; g.dPflood = dPflood;
    return g;
}

//  Perry 9th ed. Table 14-14, p. 14-60: Mellapak 250Y, normal F_P 66 1/m.
static bool gpdcFp(const std::string& pack, double& Fp)
{
    if (pack == "MP250Y") { Fp = 66.0; return true; }
    return false;
}

static PackingRBF::State state(scalar L, scalar uG, scalar rhoL, scalar muL, scalar sigma, scalar rhoG, scalar muG)
{
    PackingRBF::State s;
    s.rhoL = rhoL; s.muL = muL; s.sigma = sigma; s.UGs = uG; s.ULs = L / 3600.0;
    s.rhoG = rhoG; s.muG = muG; s.DG = 1.6e-5; s.DL = 1.0e-9; s.lambda = 1.0;   // films are not read here
    return s;
}

int main()
{
    std::string line;
    while (std::getline(std::cin, line))
    {
        std::istringstream is(line);
        std::string kind, model, pack;
        if (!(is >> kind >> model >> pack)) continue;
        try
        {
            if (kind == "H")
            {
                double L, uG, rhoL, muL, sigma, rhoG, muG, dPf;
                if (!(is >> L >> uG >> rhoL >> muL >> sigma >> rhoG >> muG >> dPf)) continue;
                double dcol = 0.428, dc;                    // optional last token: the column diameter (the bulletin's is 0.288 m)
                if (is >> dc) dcol = dc;
                PackingRBF::State s = state(L, uG, rhoL, muL, sigma, rhoG, muG);
                if (model == "GPDC")
                {
                    double Fp;
                    if (!gpdcFp(pack, Fp)) { std::fprintf(stderr, "no packing factor for %s\n", pack.c_str()); return 2; }
                    PackingGPDC::Result r = PackingGPDC::evaluate(Fp, uG, L / 3600.0, rhoG, rhoL, muL, dPf);
                    std::printf("H %s %s %g %g %.6g %.6g %.6g %d 0 0\n", model.c_str(), pack.c_str(), L, uG,
                                L > 0.011 ? r.dP : 0.0, r.dP, 0.0, r.flooded ? 1 : 0);
                }
                else if (model == "BS")
                {
                    PackingBS::Geometry g;
                    if (!bsGeometry(pack, g, dcol)) { std::fprintf(stderr, "no Billet-Schultes constants for %s\n", pack.c_str()); return 2; }
                    PackingBS::Result r = PackingBS::evaluate(g, s);
                    std::printf("H %s %s %g %g %.6g %.6g %.6g %d %.6g %.6g\n", model.c_str(), pack.c_str(), L, uG,
                                r.dPdry, r.dP, r.hL, r.flooded ? 1 : 0, r.uVS, r.uVFl);
                }
                else
                {
                    PackingRBF::Result r = PackingRBF::evaluate(rbfGeometry(dPf), s);
                    std::printf("H %s %s %g %g %.6g %.6g %.6g %d 0 0\n", model.c_str(), pack.c_str(), L, uG,
                                r.dPdry, r.dP, r.hL, r.flooded ? 1 : 0);
                }
            }
            else if (kind == "F")
            {
                double L, rhoL, muL, sigma, rhoG, muG, dPc;
                if (!(is >> L >> rhoL >> muL >> sigma >> rhoG >> muG >> dPc)) continue;
                double fgCrit = -1.0, fgLoad = -1.0, fgFlood = -1.0;
                double prevFG = 0.0, prevDP = 0.0;
                for (double fg = 0.02; fg < 12.0; fg += 0.01)
                {
                    PackingRBF::State s = state(L, fg / std::sqrt(rhoG), rhoL, muL, sigma, rhoG, muG);
                    double dP; bool fl;
                    if (model == "GPDC")
                    {
                        double Fp;
                        if (!gpdcFp(pack, Fp)) return 2;
                        PackingGPDC::Result r = PackingGPDC::evaluate(Fp, s.UGs, s.ULs, rhoG, rhoL, muL, dPc);
                        if (fgFlood < 0.0 && PackingGPDC::evaluate(Fp, s.UGs, s.ULs, rhoG, rhoL, muL).flooded)
                            fgFlood = fg;
                        fl = r.flooded; dP = r.dP;
                    }
                    else if (model == "BS")
                    {
                        PackingBS::Geometry g;
                        if (!bsGeometry(pack, g)) return 2;
                        PackingBS::Result r = PackingBS::evaluate(g, s);
                        fgLoad = r.uVS * std::sqrt(rhoG); fgFlood = r.uVFl * std::sqrt(rhoG);
                        fl = r.flooded; dP = r.dP;
                    }
                    else
                    {
                        PackingRBF::Result r = PackingRBF::evaluate(rbfGeometry(dPc), s);
                        fl = r.flooded; dP = r.dP;
                    }
                    if (fl || dP >= dPc)
                    {
                        fgCrit = (fl || dP == prevDP) ? fg : prevFG + (fg - prevFG) * (dPc - prevDP) / (dP - prevDP);
                        break;
                    }
                    prevFG = fg; prevDP = dP;
                }
                std::printf("F %s %s %g %.5g %.5g %.5g\n", model.c_str(), pack.c_str(), L, fgCrit, fgLoad, fgFlood);
            }
        }
        catch (const std::exception& e)
        {
            std::printf("E %s %s %s\n", model.c_str(), pack.c_str(), e.what());
        }
    }
    std::printf("PACKING_HYDRAULICS_OK\n");
    return 0;
}
