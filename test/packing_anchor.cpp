/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  Standalone test of the Rocha-Bravo-Fair packing model on Mellapak 250Y:
  for one liquid and one gas velocity it prints, per liquid load B (m3/m2 h),
  the model's effective area a_e, liquid-film coefficient k_L and the
  product k_L a_e.  Read by bin/curate/check_packing_anchor.py, which compares
  them with the measurements of Valenz, Rejl, Sima & Linek (2011).
  Build (standalone):
      g++ -std=c++17 -Isrc test/packing_anchor.cpp \
          src/unitOperations/distillation/PackingRBF.cpp -o packing_anchor
  Usage: packing_anchor [--tsai] rhoL muL sigma DL uG B1 [B2 ...]   (SI, B in m/h)
  --tsai: the area of Tsai et al. 2011 Eq 21 (B 24.1 mm, h 11.9 mm, Table 2) with
  Rocha-Bravo-Fair's k_L (the combination of effectiveArea Tsai;).
  Geometry: data/standards/assets/Mellapak-250Y.dat (Tsai 2011 Table 2; Rocha
  1996 Table 1).
  --wang: reads, from stdin, one state per line (C715 S4d, Wang 2015 Appendix D):
      model pack L[m/h] uG[m/s] rhoL muL sigma DL rhoG muG DG
  model RBF (Rocha-Bravo-Fair), TSAI (Tsai area, B and h of Tsai 2011 Table 2 as in the
  record), TSAIW (the same area with B 0.03016 m and h 0.0111 m of Wang Table 5.1), BS
  (Billet-Schultes, d_S 0.428 m, Wang's column); pack MP250Y, RSR0.3, RSR0.5 (Billet 1999
  Table 2a sizes 0.3 and 0.5).  Prints "W model pack L uG ae kL kG flooded".
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/PackingBS.H"
#include "unitOperations/distillation/PackingRBF.H"

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <sstream>
#include <string>

using namespace Choupo;

static int wang()
{
    std::string line;
    while (std::getline(std::cin, line))
    {
        std::istringstream is(line);
        std::string model, pack;
        double L, uG, rhoL, muL, sigma, DL, rhoG, muG, DG;
        if (!(is >> model >> pack >> L >> uG >> rhoL >> muL >> sigma >> DL >> rhoG >> muG >> DG)) continue;
        PackingRBF::State s;
        s.rhoL = rhoL; s.muL = muL; s.sigma = sigma; s.DL = DL; s.UGs = uG; s.ULs = L / 3600.0;
        s.rhoG = rhoG; s.muG = muG; s.DG = DG;
        PackingRBF::Result r;
        if (model == "WANG")
        {
            //  Wang 2015 Eqs 5-16, 5-17; structured: Mi from Table 5.1 B, h, 45 deg; random: Mi = M_k/a_p^3, Table 5.3
            double ap, MiL, MiG;
            if (pack == "MP250Y") { ap = 250.0; MiL = MiG = PackingRBF::wangMixingNumber(250.0, 0.03016, 0.0111, M_PI / 4.0); }
            else if (pack == "RSR0.3") { ap = 315.0; MiL = 2.44e6 / (ap * ap * ap); MiG = 4.33e6 / (ap * ap * ap); }
            else if (pack == "RSR0.5") { ap = 250.0; MiL = 0.47e6 / (ap * ap * ap); MiG = 0.56e6 / (ap * ap * ap); }
            else if (pack == "RSR0.7") { ap = 180.0; MiL = 0.73e6 / (ap * ap * ap); MiG = 0.39e6 / (ap * ap * ap); }
            else { std::fprintf(stderr, "no Wang constants for %s\n", pack.c_str()); return 2; }
            r.ae = 0.0;
            r.kL = PackingRBF::wangKL(ap, MiL, s.rhoL, s.muL, s.DL, s.ULs);
            r.kG = PackingRBF::wangKG(ap, MiG, s.rhoG, s.muG, s.DG, s.UGs);
        }
        else if (model == "BS")
        {
            PackingBS::Geometry g;
            g.colDiameter = 0.428;
            if (pack == "RSR0.3") { g.ap = 315; g.eps = 0.96; g.CS = 3.56; g.CFl = 2.34; g.Ch = 0.75; g.CP0 = 0.76; g.CL = 1.5; g.CV = 0.45; }
            else if (pack == "RSR0.5") { g.ap = 250; g.eps = 0.975; g.CS = 3.35; g.CFl = 2.2; g.Ch = 0.62; g.CP0 = 0.78; g.CL = 1.45; g.CV = 0.43; }
            else { std::fprintf(stderr, "no Billet-Schultes constants for %s\n", pack.c_str()); return 2; }
            s.lambda = 1.0;
            r = PackingBS::evaluate(g, s);
        }
        else
        {
            PackingRBF::Geometry g;
            g.ap = 250.0; g.eps = 0.95; g.theta = 45.0 * M_PI / 180.0; g.S = 0.017;
            g.gauze = false; g.FSE = 0.350;
            g.tsaiArea = (model == "TSAI" || model == "TSAIW");
            g.B = (model == "TSAIW") ? 0.03016 : 0.0241; g.h = (model == "TSAIW") ? 0.0111 : 0.0119;
            r = PackingRBF::evaluate(g, s);
        }
        std::printf("W %s %s %.17g %.17g ae %.17g kL %.17g kG %.17g flooded %d\n", model.c_str(), pack.c_str(), L, uG,
                    r.ae, r.kL, r.kG, r.flooded ? 1 : 0);
    }
    std::puts("PACKING_ANCHOR_OK");
    return 0;
}

int main(int argc, char** argv)
{
    if (argc > 1 && std::string(argv[1]) == "--wang") return wang();
    bool tsai = false, wangf = false;
    if (argc > 1 && std::string(argv[1]) == "--tsai-wang")
    {
        tsai = true; wangf = true;     //  Tsai area x Wang k_L (the engine's `effectiveArea Tsai; filmCoefficients Wang;`)
        for (int i = 1; i + 1 < argc; ++i) argv[i] = argv[i + 1];
        --argc;
    }
    else if (argc > 1 && std::string(argv[1]) == "--tsai")
    {
        tsai = true;
        for (int i = 1; i + 1 < argc; ++i) argv[i] = argv[i + 1];
        --argc;
    }
    if (argc < 7)
    {
        std::fprintf(stderr, "usage: packing_anchor rhoL muL sigma DL uG B1 [B2 ...]\n");
        return 2;
    }
    PackingRBF::Geometry g;
    g.ap = 250.0; g.eps = 0.95; g.theta = 45.0 * M_PI / 180.0; g.S = 0.017;
    g.gauze = false; g.FSE = 0.350;
    g.tsaiArea = tsai; g.B = 0.0241; g.h = 0.0119; g.wangFilms = wangf;
    PackingRBF::State s;
    s.rhoL = std::atof(argv[1]); s.muL = std::atof(argv[2]); s.sigma = std::atof(argv[3]);
    s.DL = std::atof(argv[4]); s.UGs = std::atof(argv[5]);
    s.rhoG = 1.204; s.muG = 1.81e-5; s.DG = 1.6e-5;      // air, 20 C; the gas film is not read here
    for (int i = 6; i < argc; ++i)
    {
        const double B = std::atof(argv[i]);
        s.ULs = B / 3600.0;
        const PackingRBF::Result r = PackingRBF::evaluate(g, s);
        std::printf("B %.17g ae %.17g kL %.17g kLa %.17g flooded %d\n", B, r.ae, r.kL, r.kL * r.ae,
                    r.flooded ? 1 : 0);
    }
    std::puts("PACKING_ANCHOR_OK");
    return 0;
}
