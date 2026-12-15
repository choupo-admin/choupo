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
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/PackingRBF.H"

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <string>

using namespace Choupo;

int main(int argc, char** argv)
{
    bool tsai = false;
    if (argc > 1 && std::string(argv[1]) == "--tsai")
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
    g.tsaiArea = tsai; g.B = 0.0241; g.h = 0.0119;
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
