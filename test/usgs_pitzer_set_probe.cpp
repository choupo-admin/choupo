/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later
  Part of Choupo (GPL-3.0-or-later); see NOTICE and AUTHORS.
\*---------------------------------------------------------------------------*/
/*---------------------------------------------------------------------------*\
  usgs_pitzer_set_probe -- prints what the ENGINE makes of the shipped Pitzer
  set UsgsPitzer2025, for bin/curate/check_usgs_pitzer_set.py to hold against
  numbers it computes itself from the USGS file's own definitions.  The probe
  judges nothing; it reads the set through PitzerSet::load, prices single
  salts through PitzerHMW(set) and converts each solid through
  setSolidToAnalytic and logK_T, the engine's own routes.

  Input on stdin, one request per line:
    STATE <T K> <ion> <z> <m> <ion> <z> <m>      one cation, one anion
    MIX   <T K> <n> <ion> <z> <m> ...              n ions, a brine
    LOGK  <T K> <solid>
    APHI  <T K>
  Output, one line per request:
    STATE <T> <cation> <anion> <m_cation> lnGammaPM <v> phi <v>
    MIX   <T> phi <v> <ion> <ln gamma> ...
    LOGK  <T> <solid> <log10 K>
    APHI  <T> <A_phi>

  Run from the repository root with CHOUPO_HOME set to it.
\*---------------------------------------------------------------------------*/
#include "thermo/Database.H"
#include "thermo/electrolyte/PitzerHMW.H"
#include "thermo/electrolyte/PitzerSet.H"
#include "thermo/electrolyte/SetSolids.H"
#include "thermo/electrolyte/SpeciationSolver.H"

#include <cmath>
#include <cstdio>
#include <iostream>
#include <sstream>
#include <string>

using namespace Choupo;
using namespace Choupo::electrolyte;

int main()
{
    std::ostringstream quiet;
    auto* oldBuf = std::cerr.rdbuf(quiet.rdbuf());
    const Database db;                       // the record root (CHOUPO_HOME)
    const auto set = PitzerSet::load("UsgsPitzer2025");
    const PitzerHMW model(set);
    std::string line;
    while (std::getline(std::cin, line))
    {
        std::istringstream is(line);
        std::string what;
        double T = 0.0;
        is >> what >> T;
        if (what == "STATE")
        {
            std::string c, a;
            double zc = 0, mc = 0, za = 0, ma = 0;
            is >> c >> zc >> mc >> a >> za >> ma;
            IonState st;
            st.name = {c, a};
            st.molality = {mc, ma};
            st.charge = {zc, za};
            st.I = 0.5 * (mc * zc * zc + ma * za * za);
            st.T = T;
            const ActivityResult r = model.evaluate(st, T);
            const double nu_c = std::fabs(za), nu_a = std::fabs(zc);   // per formula unit
            const double lg = (nu_c * std::log(r.gammaNamed(c, zc))
                             + nu_a * std::log(r.gammaNamed(a, za))) / (nu_c + nu_a);
            std::printf("STATE %.2f %s %s %.6g lnGammaPM %.15e phi %.15e\n",
                        T, c.c_str(), a.c_str(), mc, lg, r.osmotic());
        }
        else if (what == "MIX")
        {
            int n = 0;
            is >> n;
            IonState st;
            st.T = T;
            for (int i = 0; i < n; ++i)
            {
                std::string ion;
                double z = 0, m = 0;
                is >> ion >> z >> m;
                st.name.push_back(ion);
                st.charge.push_back(z);
                st.molality.push_back(m);
                st.I += 0.5 * m * z * z;
            }
            const ActivityResult r = model.evaluate(st, T);
            std::printf("MIX %.2f phi %.15e", T, r.osmotic());
            for (int i = 0; i < n; ++i)
                std::printf(" %s %.15e", st.name[i].c_str(),
                            std::log(r.gammaNamed(st.name[i], st.charge[i])));
            std::printf("\n");
        }
        else if (what == "LOGK")
        {
            std::string solid;
            is >> solid;
            const SetSolid* s = set->solids.solid(solid);
            if (!s) { std::printf("LOGK %.2f %s MISSING\n", T, solid.c_str()); continue; }
            KTcorrection kt;
            double logK25 = 0.0;
            setSolidToAnalytic(set->solids, *s, {}, 0.0, kt, logK25);
            std::printf("LOGK %.2f %s %.15e\n", T, solid.c_str(),
                        SpeciationSolver::logK_T(logK25, false, 0.0, kt, T));
        }
        else if (what == "APHI")
            std::printf("APHI %.2f %.15e\n", T, set->aPhi(T));
    }
    std::cerr.rdbuf(oldBuf);
    return 0;
}
