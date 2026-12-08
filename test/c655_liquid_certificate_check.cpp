/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later

  c655_liquid_certificate_check -- C655 slice 1a: the liquid certificate by
  default in the isothermal flash (src/unitOperations/flash/LiquidCertificate,
  src/solver/PresentComponentsCertificate).  All at eps = -tmRefusalThreshold
  (1e-3), the band the flash refuses on:
   1. ethanol/water .5/.5 at 298.15 K is PROVEN STABLE;
   2. water/ethanol/benzene .3/.6/.1 is PROVEN STABLE;
   3. the unstable feed .55/.05/.40 (stability02's second feed) is UNSTABLE;
   4. the present-components adaptor: a feed with absent components at zero
      is certified on the present ones (PROVEN, UNSTABLE with the point on
      the full component list, one present component NOT CERTIFIABLE).

  Parameters: the preferred sets of the catalogue records
    data/standards/parameters/NRTL/ethanol-water.dat, benzene-ethanol.dat,
    benzene-water.dat (the numbers of test/c550_stability_certificate.cpp);
  the dummy component carries zero pair parameters.

  Build (after `make all`, project root):
    nice -n 19 g++ -std=c++17 -O2 -I src test/c655_liquid_certificate_check.cpp \
        -Lbuild/linux64Gcc -lchoupo -Wl,-rpath,$PWD/build/linux64Gcc \
        -o build/linux64Gcc/c655_liquid_certificate_check
  Run:  build/linux64Gcc/c655_liquid_certificate_check   (exit 0 when all hold)
\*---------------------------------------------------------------------------*/
#include "core/Dictionary.H"
#include "solver/PresentComponentsCertificate.H"
#include "solver/StabilityTest.H"
#include "thermo/activityCoefficient/IdealSolution.H"
#include "thermo/activityCoefficient/NRTL.H"

#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <random>
#include <string>
#include <vector>

using namespace Choupo;
using solver::StabilityVerdict;

struct Pair { const char* i; const char* j; double a_ij, b_ij, a_ji, b_ji, alpha; };

static NRTL nrtl(const std::vector<std::string>& names, const std::vector<Pair>& pairs,
                 const std::string& extra = "")
{
    std::string s = "pairs ( ";
    char buf[512];
    for (const auto& p : pairs)
    {
        std::snprintf(buf, sizeof buf,
            "{ i %s; j %s; a_ij %.10f; b_ij %.10f; a_ji %.10f; b_ji %.10f; alpha %.10f; } ",
            p.i, p.j, p.a_ij, p.b_ij, p.a_ji, p.b_ji, p.alpha);
        s += buf;
    }
    s += ");\n" + extra;
    return NRTL(Dictionary::fromString(s, "c655_liquid_certificate_check"), names);
}

//  D(y) in plain doubles from the engine's gamma: the witness.
static double DPoint(const NRTL& m, double T, const sVector& y, const sVector& z)
{
    const sVector gy = m.gamma(T, y), gz = m.gamma(T, z);
    double d = 0.0;
    for (std::size_t i = 0; i < y.size(); ++i)
        if (y[i] > 0.0)
            d += y[i] * (std::log(y[i]) + std::log(gy[i]) - std::log(z[i]) - std::log(gz[i]));
    return d;
}

int main()
{
    const double T = 298.15, P = 101325.0;
    int fail = 0;
    auto check = [&](bool ok, const char* what, const solver::StabilityCertificate& r)
    {
        std::printf("   %-58s %-14s %6ld boxes  %s\n", what, r.verdictWord(), r.boxes,
                    ok ? "ok" : "FAILED");
        if (!ok) ++fail;
    };
    solver::StabilityCertificateOptions o;
    o.eps = -solver::tmRefusalThreshold;
    std::printf("C655 slice 1a -- eps = %.0e (= -tmRefusalThreshold), budget %ld\n", o.eps, o.maxBoxes);

    const Pair EW{"ethanol", "water",   -2.30868844,  804.73962627, 5.12458889, -1255.41078574, 0.30000000};
    const Pair EB{"ethanol", "benzene",  0.0,         158.84169614, 0.0,          529.37627733, 0.30000000};
    const Pair BW{"benzene", "water",   -4.81337487, 2998.99064462, 1.73792402,  1556.88047758, 0.32352424};
    const Pair ED{"ethanol", "dummy",    0.0, 0.0, 0.0, 0.0, 0.3};
    const Pair WD{"water",   "dummy",    0.0, 0.0, 0.0, 0.0, 0.3};
    const Pair BD{"benzene", "dummy",    0.0, 0.0, 0.0, 0.0, 0.3};

    const NRTL binEW = nrtl({"ethanol", "water"}, {EW});
    const NRTL tern  = nrtl({"water", "ethanol", "benzene"}, {EW, EB, BW});
    const NRTL quad  = nrtl({"water", "ethanol", "benzene", "dummy"}, {EW, EB, BW, ED, WD, BD});

    check(solver::certifyLiquidStability(binEW, T, P, {0.5, 0.5}, o).verdict
              == StabilityVerdict::ProvenStable, "binary ethanol/water .5/.5 PROVEN",
          solver::certifyLiquidStability(binEW, T, P, {0.5, 0.5}, o));
    check(solver::certifyLiquidStability(tern, T, P, {0.3, 0.6, 0.1}, o).verdict
              == StabilityVerdict::ProvenStable, "ternary water/ethanol/benzene .3/.6/.1 PROVEN",
          solver::certifyLiquidStability(tern, T, P, {0.3, 0.6, 0.1}, o));
    const auto u = solver::certifyLiquidStability(tern, T, P, {0.55, 0.05, 0.40}, o);
    check(u.verdict == StabilityVerdict::Unstable && u.tmUpper < -o.eps,
          "ternary .55/.05/.40 (stability02, 2nd feed) UNSTABLE", u);

    //  the adaptor: absent components at zero
    const auto a = solver::certifyPresentLiquidStability(quad, T, P, {0.5, 0.5, 0.0, 0.0}, o);
    check(a.verdict == StabilityVerdict::ProvenStable,
          "adaptor: ethanol/water inside a 4-component model PROVEN", a);
    const auto au = solver::certifyPresentLiquidStability(quad, T, P, {0.55, 0.05, 0.40, 0.0}, o);
    check(au.verdict == StabilityVerdict::Unstable && au.point.size() == 4
              && au.point[3] == 0.0, "adaptor: unstable feed UNSTABLE, point on the full list", au);
    const auto one = solver::certifyPresentLiquidStability(quad, T, P, {1.0, 0.0, 0.0, 0.0}, o);
    check(one.verdict == StabilityVerdict::NotCertifiable, "adaptor: one present component NOT CERTIFIABLE", one);
    std::printf("%s\n", fail ? "FAILED" : "all hold");
    return fail ? 1 : 0;
}
