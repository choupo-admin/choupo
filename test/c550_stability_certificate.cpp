/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later

  c550_stability_certificate -- C550 slice S2b1: evidence for the engine's
  stability certifier (src/solver/StabilityCertificate.{H,cpp}, the interval
  type of src/core/Interval.H, NRTL::lnGammaInterval).

  What it shows, with the ENGINE's classes only (no arithmetic of its own
  beyond a plain-double D(y) from NRTL::gamma used as the witness):
   1. the table of the S2a measurement (test/c550_interval_tm_measure.cpp;
      two binaries and the ternary, eps 1e-4 / 1e-6 / 1e-8, centred and
      first-order bound) with the box counts S2a recorded beside each row;
   2. the unstable feed water/ethanol/benzene .55/.05/.40 returned with its
      point, and tm at that point recomputed in plain doubles;
   3. models without an interval enclosure refused BY NAME (the ideal
      solution; NRTL with ternaryTerms);
   4. the soundness tripwire: random points of random boxes are never below
      the bound of the box (evidence of inclusion, NOT a proof of rigour);
   5. the width of each bound against the box size about the feed.

  Parameters: the preferred (`binary`) sets of the catalogue records,
    data/standards/parameters/NRTL/ethanol-water.dat:62-68
    data/standards/parameters/NRTL/benzene-ethanol.dat:77-83
    data/standards/parameters/NRTL/benzene-water.dat:91-97
  (the same numbers as test/c550_interval_tm_measure.cpp).

  Build (after `make all`, project root; one job, low priority):
    nice -n 19 g++ -std=c++17 -O2 -I src test/c550_stability_certificate.cpp \
        -Lbuild/linux64Gcc -lchoupo -Wl,-rpath,$PWD/build/linux64Gcc \
        -o build/linux64Gcc/c550_stability_certificate
  Run:  build/linux64Gcc/c550_stability_certificate [budget=200000]
  Exit 0 when every check holds.
\*---------------------------------------------------------------------------*/
#include "core/Dictionary.H"
#include "solver/StabilityCertificate.H"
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
    return NRTL(Dictionary::fromString(s, "c550_stability_certificate"), names);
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

int main(int argc, char** argv)
{
    const long budget = argc > 1 ? std::atol(argv[1]) : 200000;
    const double T = 298.15, P = 101325.0;
    int fail = 0;

    const Pair EW{"ethanol", "water",   -2.30868844,  804.73962627, 5.12458889, -1255.41078574, 0.30000000};
    const Pair EB{"ethanol", "benzene",  0.0,         158.84169614, 0.0,          529.37627733, 0.30000000};
    const Pair BW{"benzene", "water",   -4.81337487, 2998.99064462, 1.73792402,  1556.88047758, 0.32352424};

    const NRTL binEW = nrtl({"ethanol", "water"}, {EW});
    const NRTL binEB = nrtl({"ethanol", "benzene"}, {EB});
    const NRTL tern  = nrtl({"water", "ethanol", "benzene"}, {EW, EB, BW});

    std::printf("C550 S2b1 -- the stability certifier (solver::certifyLiquidStability), NRTL, %.2f K\n", T);
    std::printf("%s\nBudget %ld boxes.\n\n", solver::StabilityCertificate::assumptions().c_str(), budget);

    // ---- 1. the S2a table with the engine class
    //  S2a's counts (S2a-MEASURE.md, budget 200 000): -1 = UNDECIDED there.
    struct Case { const NRTL* m; sVector z; const char* label; long s2a[3][2]; };
    //  The pinned counts are those of C655 slice "budget" (the dependent
    //  component is the feed's largest; the term y ln y + a y is enclosed whole;
    //  a box on a face keeps the centred form in its other coordinates).  The
    //  counts of S2a, before it, were 1423/61, 15505/85, 159803/109, 3235/89,
    //  30679/141, 201, 1741, 2511, 3283; every verdict is unchanged.
    const std::vector<Case> cases = {
        {&binEW, {0.5, 0.5},      "ethanol/water .5/.5",            {{1411, 57}, {15493, 81}, {159791, 105}}},
        {&binEB, {0.5, 0.5},      "ethanol/benzene .5/.5",          {{3199, 87}, {30645, 139}, {-1, 199}}},
        {&tern,  {0.3, 0.6, 0.1}, "water/ethanol/benzene .3/.6/.1", {{-1, 969}, {-1, 1479}, {-1, 2001}}}};
    const double epsList[3] = {1.0e-4, 1.0e-6, 1.0e-8};
    std::printf("1. verdicts (boxes = bounds evaluated; S2a = the count the measurement recorded at budget 200000)\n");
    std::printf("   %-32s %-6s %-11s %-14s %8s %8s %-5s %8s\n",
                "feed", "eps", "bound", "verdict", "boxes", "S2a", "same", "wall s");
    for (const auto& c : cases)
        for (int e = 0; e < 3; ++e)
            for (int centred = 0; centred < 2; ++centred)
            {
                solver::StabilityCertificateOptions o;
                o.eps = epsList[e]; o.maxBoxes = budget; o.centredForm = centred != 0;
                const auto t0 = std::chrono::steady_clock::now();
                const auto r = solver::certifyLiquidStability(*c.m, T, P, c.z, o);
                const double sec = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
                const long want = c.s2a[e][centred];
                bool same;
                if (want < 0) same = budget != 200000 || r.verdict == StabilityVerdict::Undecided;
                else          same = r.verdict == StabilityVerdict::ProvenStable && r.boxes == want;
                if (want >= 0 && budget < want) same = r.verdict == StabilityVerdict::Undecided;
                char w[32];
                if (want < 0) std::snprintf(w, sizeof w, "undecided"); else std::snprintf(w, sizeof w, "%ld", want);
                std::printf("   %-32s %-6.0e %-11s %-14s %8ld %8s %-5s %8.3f\n", c.label, o.eps,
                            centred ? "centred" : "first order", r.verdictWord(), r.boxes, w,
                            same ? "yes" : "NO", sec);
                if (!same) ++fail;
            }
    {
        solver::StabilityCertificateOptions o;          // the defaults: eps 1e-4, 200 000 boxes, centred
        const auto r = solver::certifyLiquidStability(tern, T, P, {0.3, 0.6, 0.1}, o);
        std::printf("   the sentence: %s\n\n", r.sentence().c_str());
        if (r.verdict != StabilityVerdict::ProvenStable) ++fail;
    }

    // ---- 2. the unstable feed
    std::printf("2. the unstable feed water/ethanol/benzene .55/.05/.40\n");
    for (int centred = 0; centred < 2; ++centred)
    {
        const sVector z{0.55, 0.05, 0.40};
        solver::StabilityCertificateOptions o;
        o.maxBoxes = budget; o.centredForm = centred != 0;
        const auto r = solver::certifyLiquidStability(tern, T, P, z, o);
        std::printf("   %-11s %s\n", centred ? "centred" : "first order", r.sentence().c_str());
        if (r.verdict != StabilityVerdict::Unstable || r.point.size() != 3) { ++fail; continue; }
        const double D = DPoint(tern, T, r.point, z);
        const double tm = 1.0 - std::exp(-D);
        const bool in = D >= r.DLower - 1e-13 && D <= r.DUpper + 1e-13 && tm < -o.eps;
        std::printf("               witness in plain doubles (NRTL::gamma): D = %.10e, tm = 1 - exp(-D) = %.10e, "
                    "inside the enclosure: %s; S2a: %d boxes\n", D, tm, in ? "yes" : "NO", centred ? 104 : 106);
        if (!in) ++fail;
    }
    std::printf("\n");

    // ---- 3. refusals by name
    std::printf("3. models with no interval enclosure\n");
    {
        const IdealSolution ideal(3);
        const auto r = solver::certifyLiquidStability(ideal, T, P, {0.3, 0.6, 0.1});
        std::printf("   %s\n", r.sentence().c_str());
        if (r.verdict != StabilityVerdict::NotCertifiable
            || r.reason.find("'" + ideal.modelName() + "'") == std::string::npos) ++fail;

        const NRTL tt = nrtl({"water", "ethanol", "benzene"}, {EW, EB, BW},
                             "ternaryTerms ( { i ethanol; j water; k benzene; dg 100.0; } );\n");
        const auto r2 = solver::certifyLiquidStability(tt, T, P, {0.3, 0.6, 0.1});
        std::printf("   %s\n", r2.sentence().c_str());
        if (r2.verdict != StabilityVerdict::NotCertifiable
            || r2.reason.find("ternaryTerms") == std::string::npos) ++fail;

        const auto r3 = solver::certifyLiquidStability(tern, T, P, {0.4, 0.6, 0.0});
        std::printf("   %s\n\n", r3.sentence().c_str());
        if (r3.verdict != StabilityVerdict::NotCertifiable) ++fail;
    }

    // ---- 4. soundness tripwire (sampling; not a proof)
    {
        std::mt19937 rng(11);
        std::uniform_real_distribution<double> U(0.0, 1.0);
        const sVector z{0.3, 0.6, 0.1};
        long viol = 0, tested = 0, boxes = 0;
        double closest = 1.0e300;
        for (int it = 0; it < 20000; ++it)
        {
            const double w = std::pow(10.0, -4.0 + 3.7 * U(rng));
            double c0 = U(rng), c1 = U(rng);
            if (c0 + c1 > 1.0) { c0 = 1.0 - c0; c1 = 1.0 - c1; }
            const std::vector<Interval> b{Interval(std::max(0.0, c0 - w), std::min(1.0, c0 + w)),
                                          Interval(std::max(0.0, c1 - w), std::min(1.0, c1 + w))};
            double lbN = 0.0, lbC = 0.0;
            if (!solver::stabilityBoxBound(tern, T, z, b, false, lbN)) continue;
            solver::stabilityBoxBound(tern, T, z, b, true, lbC);
            ++boxes;
            for (int s = 0; s < 20; ++s)
            {
                const double y0 = b[0].lo + U(rng) * b[0].width();
                const double y1 = b[1].lo + U(rng) * b[1].width();
                if (y0 + y1 >= 1.0) continue;
                const double D = DPoint(tern, T, {y0, y1, 1.0 - y0 - y1}, z);
                ++tested;
                closest = std::min(closest, D - std::max(lbN, lbC));
                if (D < lbN - 1e-13 || D < lbC - 1e-13) ++viol;
            }
        }
        std::printf("4. soundness tripwire: %ld sampled points in %ld random boxes (feed .3/.6/.1), %ld below a bound; "
                    "least (D - bound) seen %.3e\n\n", tested, boxes, viol, closest);
        if (viol) ++fail;
    }

    // ---- 5. width against box size
    {
        const sVector z{0.3, 0.6, 0.1};
        std::printf("5. lower bound of D on a box of half-width w about the feed .3/.6/.1 (D = 0 at the feed)\n");
        std::printf("   %-9s %-14s %-14s\n", "w", "first order", "centred");
        for (double w : {1e-1, 3e-2, 1e-2, 3e-3, 1e-3, 1e-4, 1e-5})
        {
            const std::vector<Interval> b{Interval(z[0] - w, z[0] + w), Interval(z[1] - w, z[1] + w)};
            double lbN = 0.0, lbC = 0.0;
            solver::stabilityBoxBound(tern, T, z, b, false, lbN);
            solver::stabilityBoxBound(tern, T, z, b, true, lbC);
            std::printf("   %-9.0e %-14.4e %-14.4e\n", w, lbN, lbC);
        }
    }

    std::printf("\n%s\n", fail ? "FAIL" : "ALL CHECKS HOLD");
    return fail ? 1 : 0;
}
