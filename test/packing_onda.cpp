/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  Standalone test of unitOperations/distillation/PackingOnda (Onda, Takeuchi &
  Okumoto 1968): for one packing and one liquid it prints, per liquid mass
  velocity L (kg/m2 hr, the paper's unit), the wetted area a_w, k_L and the
  product k_L a_w in 1/hr -- the paper's Table 1 quantity k_L a = alpha L^n.
  Used by bin/curate/check_onda.py, which supplies the liquid's properties
  from a props case and compares with Table 1.
  Build (standalone):
      g++ -std=c++17 -Isrc test/packing_onda.cpp \
          src/unitOperations/distillation/PackingOnda.cpp -o packing_onda
  Usage: packing_onda rhoL muL sigma DL a_t d_p sigma_c L1 [L2 ...]   (SI, L in kg/m2 hr)
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "unitOperations/distillation/PackingOnda.H"

#include <cstdio>
#include <cstdlib>

using namespace Choupo;

int main(int argc, char** argv)
{
    if (argc < 9)
    {
        std::fprintf(stderr, "usage: packing_onda rhoL muL sigma DL a_t d_p sigma_c L1 [L2 ...]\n");
        return 2;
    }
    PackingRBF::State s;
    s.rhoL = std::atof(argv[1]); s.muL = std::atof(argv[2]); s.sigma = std::atof(argv[3]);
    s.DL = std::atof(argv[4]);
    s.rhoG = 1.2; s.muG = 1.8e-5; s.DG = 1.0e-5; s.UGs = 1.0;   // the gas film is not read here
    PackingOnda::Geometry g;
    g.ap = std::atof(argv[5]); g.dp = std::atof(argv[6]); g.sigmaC = std::atof(argv[7]);
    for (int i = 8; i < argc; ++i)
    {
        const double Lhr = std::atof(argv[i]);                   // kg/m2 hr
        s.ULs = Lhr / 3600.0 / s.rhoL;
        const PackingOnda::Result r = PackingOnda::evaluate(g, s);
        std::printf("L %.17g aw %.17g ReL %.17g kL %.17g kLa_per_hr %.17g\n",
                    Lhr, r.aw, r.ReL, r.kL, r.kL * 3600.0 * r.aw);
    }
    std::puts("PACKING_ONDA_OK");
    return 0;
}
