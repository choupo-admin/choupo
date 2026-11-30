/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later

  nrtl_ternary_check -- proof of the extended NRTL (ternary term) ln gamma.
  (a) analytic ln gamma against the central finite difference of n G^E/RT in
      the mole numbers, at random compositions and temperatures;
  (b) Gibbs-Duhem: sum x_i d ln gamma_i / d n_k = 0 (finite difference);
  (c) a declared-but-all-zero ternary block reproduces the plain NRTL.
  Parameters: Mueller & Marquardt 1997, Table 4 (p. 5418), b = (g_ij-g_jj)/R.
  Build (after `make all`, project root):
    g++ -std=c++17 -O2 -I src test/nrtl_ternary_check.cpp -Lbuild/linux64Gcc \
        -lchoupo -Wl,-rpath,$PWD/build/linux64Gcc -o build/linux64Gcc/nrtl_ternary_check
\*---------------------------------------------------------------------------*/
#include "core/Dictionary.H"
#include "thermo/activityCoefficient/NRTL.H"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <random>
using namespace Choupo;

static DictPtr make(int ternary)   // 0 none, 1 Table 4 values, 2 all zero
{
    const double R = 8.314462618;
    const double s = (ternary == 1) ? 1.0 : 0.0;
    char buf[4096];
    std::snprintf(buf, sizeof buf,
      "pairs ( "
      "{ i ethanol; j water; b_ij %.10g; b_ji %.10g; alpha 0.34750; } "
      "{ i ethanol; j cyclohexane; b_ij %.10g; b_ji %.10g; alpha 0.46261; } "
      "{ i water; j cyclohexane; b_ij %.10g; b_ji %.10g; alpha 0.21159; } );\n"
      "%s",
      241.824/R, 4634.91/R, 3663.26/R, 5966.76/R, 36767.0/R, 14036.3/R,
      ternary == 0 ? "" : (
      "ternaryTerms ( "
      "{ i ethanol; j water; k cyclohexane; dg " + std::to_string(5789.98*s) + "; } "
      "{ i ethanol; j cyclohexane; k water; dg " + std::to_string(2573.26*s) + "; } "
      "{ i water; j cyclohexane; k ethanol; dg " + std::to_string(17804.3*s) + "; } "
      "{ i water; j ethanol; k cyclohexane; dg " + std::to_string(-9645.53*s) + "; } "
      "{ i cyclohexane; j ethanol; k water; dg " + std::to_string(-6122.53*s) + "; } "
      "{ i cyclohexane; j water; k ethanol; dg " + std::to_string(151.907*s) + "; } );").c_str());
    return Dictionary::fromString(buf, "nrtl_ternary_check");
}

int main()
{
    const std::vector<std::string> names{"ethanol", "water", "cyclohexane"};
    NRTL m(make(1), names);
    std::mt19937 rng(42);
    std::uniform_real_distribution<double> U(0.02, 1.0), UT(280.0, 360.0);
    auto norm = [](sVector v){ double t = v[0]+v[1]+v[2]; for (auto& a : v) a /= t; return v; };
    double worstFD = 0, worstGD = 0;
    for (int it = 0; it < 200; ++it)
    {
        double T = UT(rng);
        sVector x = norm({U(rng), U(rng), U(rng)});
        sVector g = m.gamma(T, x);
        for (std::size_t l = 0; l < 3; ++l)
        {
            const double h = 1e-4;       // 4th-order five-point stencil
            auto F = [&](double d) { sVector v = x; v[l] += d; return m.nGE_RT(T, v); };
            double fd = (-F(2*h) + 8*F(h) - 8*F(-h) + F(-2*h)) / (12 * h);
            worstFD = std::max(worstFD, std::fabs(fd - std::log(g[l])));
        }
        for (std::size_t k = 0; k < 3; ++k)
        {
            const double h = 1e-6;
            double sum = 0;
            sVector np = x, nm = x;
            np[k] += h; nm[k] -= h;
            sVector gp = m.gamma(T, norm(np)), gm = m.gamma(T, norm(nm));
            for (std::size_t i = 0; i < 3; ++i)
                sum += x[i] * (std::log(gp[i]) - std::log(gm[i])) / (2 * h);
            worstGD = std::max(worstGD, std::fabs(sum));
        }
    }
    NRTL plain(make(0), names), zero(make(2), names);
    double worstZero = 0;
    for (int it = 0; it < 50; ++it)
    {
        double T = UT(rng);
        sVector x = norm({U(rng), U(rng), U(rng)});
        sVector a = plain.gamma(T, x), b = zero.gamma(T, x);
        for (int i = 0; i < 3; ++i) worstZero = std::max(worstZero, std::fabs(a[i]/b[i] - 1.0));
    }
    std::printf("hasTernaryTerms: extended %d, plain %d\n", (int)m.hasTernaryTerms(), (int)plain.hasTernaryTerms());
    std::printf("max |ln gamma_analytic - d(nGE/RT)/dn_FD| = %.3e (200 states)\n", worstFD);
    std::printf("max |sum x_i dln gamma_i/dn_k| (Gibbs-Duhem) = %.3e\n", worstGD);
    std::printf("max |gamma(dg=0 extended)/gamma(plain) - 1| = %.3e\n", worstZero);
    const bool ok = worstFD < 1e-8 && worstGD < 1e-6 && worstZero < 1e-12;
    std::printf("%s\n", ok ? "PASS" : "FAIL");
    return ok ? 0 : 1;
}
