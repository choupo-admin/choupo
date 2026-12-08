/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later

  c655_uniquac_enclosure_check -- C655: evidence for UNIQUAC::lnGammaInterval
  (src/thermo/activityCoefficient/UNIQUAC.cpp).

  Shows, with the ENGINE's classes only:
   1. random boxes of the simplex (some touching a face, some with a
      component absent as an exact zero interval, as
      PresentComponentsCertificate pads it): every point value of ln gamma_i
      (std::log of UNIQUAC::gamma) at random simplex points inside the box
      lies inside the enclosure, and g^E/RT = Sum x_i ln gamma_i lies inside
      Sum x_i e_i's enclosure;
   2. the enclosure of a degenerate box (a point) contains the point value
      within round-off;
   3. the certifier proves the water/n-butanol liquids and refuses the
      unstable one with a point.

  Parameter sets (the same numbers the catalogue records carry):
    water/nButanol  vlle01_waterButanol/constant/parameters/UNIQUAC/nButanol-water.dat
                    (Winkelman et al. 2009, a + b T + c T^2)
    ethanol/nButanol/benzene
                    data/standards/parameters/UNIQUAC/{ethanol-nButanol,
                    benzene-ethanol,benzene-nButanol}.dat; r, q from the
                    components' uniquac blocks.

  Build (after `make all`, project root):
    nice -n 19 g++ -std=c++17 -O2 -I src test/c655_uniquac_enclosure_check.cpp \
        -Lbuild/linux64Gcc -lchoupo -Wl,-rpath,$PWD/build/linux64Gcc \
        -o build/linux64Gcc/c655_uniquac_enclosure_check
  Run:  build/linux64Gcc/c655_uniquac_enclosure_check
  Exit 0 when every check holds.
\*---------------------------------------------------------------------------*/
#include "core/Dictionary.H"
#include "solver/StabilityCertificate.H"
#include "thermo/activityCoefficient/UNIQUAC.H"

#include <cmath>
#include <cstdio>
#include <random>
#include <string>
#include <vector>

using namespace Choupo;
using solver::StabilityVerdict;

struct RQ { const char* name; double r, q; };
struct Pair { const char* i; const char* j; double a_ij, b_ij, c_ij, a_ji, b_ji, c_ji; };

static UNIQUAC uniquac(const std::vector<RQ>& rq, const std::vector<Pair>& pairs)
{
    std::string s = "model UNIQUAC;\nrq {\n";
    char buf[512];
    std::vector<std::string> names;
    for (const auto& c : rq)
    {
        std::snprintf(buf, sizeof buf, "%s { r %.6f; q %.6f; }\n", c.name, c.r, c.q);
        s += buf;
        names.push_back(c.name);
    }
    s += "}\npairs (\n";
    for (const auto& p : pairs)
    {
        std::snprintf(buf, sizeof buf,
            "{ i %s; j %s; a_ij %.10g; b_ij %.10g; c_ij %.10g; a_ji %.10g; b_ji %.10g; c_ji %.10g; }\n",
            p.i, p.j, p.a_ij, p.b_ij, p.c_ij, p.a_ji, p.b_ji, p.c_ji);
        s += buf;
    }
    s += ");\n";
    return UNIQUAC(Dictionary::fromString(s, "c655_uniquac_enclosure_check"), names);
}

//  Random boxes and points; returns the number of violations.
static int checkModel(const char* label, const UNIQUAC& m, double T, int boxes,
                      int samplesPerBox, unsigned seed, bool allowAbsent,
                      long& nPoints, double& maxWidth)
{
    const std::size_t n = m.n();
    std::mt19937 rng(seed);
    std::uniform_real_distribution<double> U(0.0, 1.0);
    int bad = 0;
    nPoints = 0; maxWidth = 0.0;
    for (int b = 0; b < boxes; ++b)
    {
        //  A centre on the simplex, a half-width on a log scale.
        std::vector<double> c(n);
        double s = 0.0;
        for (std::size_t i = 0; i < n; ++i) { c[i] = -std::log(U(rng) + 1e-12); s += c[i]; }
        for (auto& v : c) v /= s;
        std::size_t absent = n;
        if (allowAbsent && U(rng) < 0.3)
        {
            absent = std::size_t(U(rng) * n) % n;
            c[absent] = 0.0;
            s = 0.0; for (double v : c) s += v;
            for (auto& v : c) v /= s;
        }
        const double w = std::pow(10.0, -4.0 + 3.7 * U(rng));
        std::vector<Interval> box(n);
        for (std::size_t i = 0; i < n; ++i)
        {
            if (i == absent) { box[i] = Interval(0.0); continue; }
            box[i] = Interval(std::max(0.0, c[i] - w * U(rng) * 2.0),
                              std::min(1.0, c[i] + w * U(rng) * 2.0));
        }
        std::vector<Interval> lg, e;
        m.lnGammaInterval(T, box, lg, e);
        for (std::size_t i = 0; i < n; ++i) maxWidth = std::max(maxWidth, lg[i].width());
        for (int k = 0; k < samplesPerBox; ++k)
        {
            sVector x(n);
            double sum = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                x[i] = box[i].lo + (box[i].hi - box[i].lo) * U(rng);
                sum += x[i];
            }
            if (!(sum > 0.0)) continue;
            bool inside = true;
            for (std::size_t i = 0; i < n; ++i)
            {
                x[i] /= sum;
                if (x[i] < box[i].lo || x[i] > box[i].hi) inside = false;
            }
            if (!inside) continue;
            ++nPoints;
            const sVector g = m.gamma(T, x);
            double gE = 0.0;
            Interval eSum(0.0);
            for (std::size_t i = 0; i < n; ++i)
            {
                const double lgi = std::log(g[i]);
                gE += x[i] * lgi;
                eSum = eSum + Interval(x[i]) * e[i];
                if (!(lgi >= lg[i].lo && lgi <= lg[i].hi))
                {
                    if (bad++ < 5)
                        std::printf("  VIOLATION %s box %d comp %zu: ln gamma %.15g not in [%.15g, %.15g]\n",
                                    label, b, i, lgi, lg[i].lo, lg[i].hi);
                }
            }
            if (!(gE >= eSum.lo - 1e-12 && gE <= eSum.hi + 1e-12))
            {
                if (bad++ < 5)
                    std::printf("  VIOLATION %s box %d: gE/RT %.15g not in [%.15g, %.15g]\n",
                                label, b, gE, eSum.lo, eSum.hi);
            }
        }
    }
    return bad;
}

//  Degenerate boxes: the enclosure holds the point value, and is thin.
static int checkPoints(const char* label, const UNIQUAC& m, double T, int count,
                       unsigned seed, double& maxW)
{
    const std::size_t n = m.n();
    std::mt19937 rng(seed);
    std::uniform_real_distribution<double> U(0.0, 1.0);
    int bad = 0;
    maxW = 0.0;
    for (int k = 0; k < count; ++k)
    {
        sVector x(n);
        double s = 0.0;
        for (std::size_t i = 0; i < n; ++i) { x[i] = -std::log(U(rng) + 1e-12); s += x[i]; }
        for (auto& v : x) v /= s;
        std::vector<Interval> box(n), lg, e;
        for (std::size_t i = 0; i < n; ++i) box[i] = Interval(x[i]);
        m.lnGammaInterval(T, box, lg, e);
        const sVector g = m.gamma(T, x);
        for (std::size_t i = 0; i < n; ++i)
        {
            const double v = std::log(g[i]);
            maxW = std::max(maxW, lg[i].width());
            //  the box carries x as given (sum 1 up to round-off): allow 1e-12
            if (!(v >= lg[i].lo - 1e-12 && v <= lg[i].hi + 1e-12))
            {
                if (bad++ < 5)
                    std::printf("  POINT VIOLATION %s comp %zu: %.15g not in [%.15g, %.15g]\n",
                                label, i, v, lg[i].lo, lg[i].hi);
            }
        }
    }
    return bad;
}

int main()
{
    int fail = 0;
    const RQ water{"water", 0.92, 1.40}, bu{"nButanol", 3.9243, 3.668};
    const RQ eth{"ethanol", 2.1055, 1.9720}, bz{"benzene", 3.1878, 2.4000};
    //  Winkelman 2009, water(3)/1-butanol(1): tau = exp(-(a + b T + c T^2)/T)
    const Pair bw{"nButanol", "water", 155.31, 1.0822, -43.711e-4, -579.36, 2.7517, -6.7700e-4};
    const UNIQUAC binary = uniquac({water, bu}, {bw});
    const UNIQUAC tern = uniquac({eth, bu, bz},
        {{"ethanol", "nButanol", 313.26886282, 0, 0, -191.07950330, 0, 0},
         {"ethanol", "benzene", -49.80626727, 0, 0, 371.08218143, 0, 0},
         {"benzene", "nButanol", 32.74789192, 0, 0, 103.56179854, 0, 0}});

    std::printf("C655 -- UNIQUAC::lnGammaInterval\n\n");
    std::printf("1. random boxes, random points inside, ln gamma and g^E/RT contained\n");
    std::printf("   %-22s %7s %5s %8s %10s %12s %-4s\n", "model", "T / K", "boxes", "points", "violations", "max width", "ok");
    struct Run { const char* label; const UNIQUAC* m; double T; unsigned seed; bool absent; };
    const Run runs[] = {
        {"water/nButanol", &binary, 298.15, 1, false}, {"water/nButanol", &binary, 330.0, 2, false},
        {"water/nButanol", &binary, 360.0, 3, true},
        {"ethanol/nBu/benzene", &tern, 298.15, 4, false}, {"ethanol/nBu/benzene", &tern, 350.0, 5, false},
        {"ethanol/nBu/benzene", &tern, 330.0, 6, true}};
    for (const auto& r : runs)
    {
        long np; double mw;
        const int bad = checkModel(r.label, *r.m, r.T, 4000, 40, r.seed, r.absent, np, mw);
        std::printf("   %-22s %7.2f %5d %8ld %10d %12.4g %-4s%s\n", r.label, r.T, 4000, np, bad, mw,
                    bad == 0 ? "yes" : "NO", r.absent ? "  (absent component)" : "");
        if (bad) ++fail;
    }

    std::printf("\n2. degenerate boxes (points on the simplex)\n");
    for (const auto& r : runs)
    {
        double mw;
        const int bad = checkPoints(r.label, *r.m, r.T, 2000, r.seed + 100, mw);
        std::printf("   %-22s %7.2f  2000 points  violations %d  max width %.3g  %s\n", r.label, r.T,
                    bad, mw, bad == 0 ? "yes" : "NO");
        if (bad) ++fail;
    }

    std::printf("\n3. the certifier on UNIQUAC\n");
    {
        solver::StabilityCertificateOptions o;
        for (double T : {298.15, 323.15})
        {
            const auto stable = solver::certifyLiquidStability(binary, T, 101325.0, {0.99, 0.01}, o);
            const auto mid = solver::certifyLiquidStability(binary, T, 101325.0, {0.85, 0.15}, o);
            std::printf("   %.2f K, water-rich 0.99/0.01       : %s (%ld boxes)\n", T, stable.verdictWord(), stable.boxes);
            std::printf("   %.2f K, feed 0.85/0.15 (in the gap)   : %s\n", T, mid.verdictWord());
            if (mid.verdict != StabilityVerdict::Unstable) ++fail;
        }
        const auto nb = solver::certifyLiquidStability(tern, 298.15, 101325.0, {0.3, 0.3, 0.4}, o);
        std::printf("   ethanol/nBu/benzene .3/.3/.4         : %s (%ld boxes)\n", nb.verdictWord(), nb.boxes);
        if (nb.verdict == StabilityVerdict::NotCertifiable) ++fail;
    }

    std::printf("\n%s\n", fail ? "FAILED" : "ALL CHECKS HOLD");
    return fail ? 1 : 0;
}
