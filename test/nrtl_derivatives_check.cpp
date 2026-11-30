// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
// C545 kernel test for the analytic NRTL derivatives (run by
// bin/curate/check_activity_derivatives.py, which builds it against
// libchoupo and runs it from the repository root).
//
//   usage: nrtl_derivatives_check <label> <nSamples> <seed> comp1 comp2 ...
//          nrtl_derivatives_check <label> <nSamples> <seed> --random n
//
// For nSamples random (T, x) it compares, entry by entry,
//   * the analytic M_ik = N d ln gamma_i / d n_k (mole-number form, C545) and d ln gamma_i / dT of
//     NRTL::lnGammaDerivatives against a 4th-order central finite difference
//     of ln gamma(T, x) (h = 1e-3 in x, 0.1 K in T);
//   * the base class's default finite-difference implementation against the
//     analytic one (the FD fallback every other model gets);
//   * the Euler identity sum_j x_j D_ij = 0 and the Gibbs-Duhem identity
//     (mole-number form) sum_i x_i D_ij = 0.
// With `--random n` the n-component system carries random pair parameters
// written inline (so a 5-component system is fully non-ideal).

#include "core/Dictionary.H"
#include "thermo/Database.H"
#include "thermo/activityCoefficient/NRTL.H"
#include "thermo/activityCoefficient/UNIQUAC.H"

#include <memory>

#include <algorithm>
#include <cmath>
#include <iostream>
#include <random>
#include <sstream>

using namespace Choupo;

int main(int argc, char** argv)
{
    if (argc < 6) { std::cerr << "usage error\n"; return 2; }
    const std::string label = argv[1];
    const int nSamples = std::atoi(argv[2]);
    std::mt19937 rng(static_cast<unsigned>(std::atoi(argv[3])));
    std::uniform_real_distribution<double> U(0.0, 1.0);
    std::vector<std::string> names;
    std::ostringstream text;
    //  `--uniquac n`: UNIQUAC with RANDOM r, q and the full a + b T + c T^2 pair form
    //  (the analytic derivatives of the model the two-liquid columns run on).
    const bool uniquac = std::string(argv[4]) == "--uniquac";
    text << (uniquac ? "model UNIQUAC;\n" : "model NRTL;\n");
    if (uniquac)
    {
        const int n = std::atoi(argv[5]);
        for (int i = 0; i < n; ++i) names.push_back("c" + std::to_string(i));
        text << "rq\n{\n";
        for (int i = 0; i < n; ++i)
            text << "c" << i << " { r " << (0.9 + 4.0 * U(rng)) << "; q " << (1.0 + 3.0 * U(rng)) << "; }\n";
        text << "}\npairs\n(\n";
        for (int i = 0; i < n; ++i)
            for (int j = i + 1; j < n; ++j)
                text << "{ i c" << i << "; j c" << j << "; a_ij " << (U(rng) * 900 - 300)
                     << "; a_ji " << (U(rng) * 900 - 300) << "; b_ij " << (U(rng) * 2 - 1)
                     << "; b_ji " << (U(rng) * 2 - 1) << "; c_ij " << (U(rng) * 2e-3 - 1e-3)
                     << "; c_ji " << (U(rng) * 2e-3 - 1e-3) << "; }\n";
        text << ");\n";
    }
    else if (std::string(argv[4]) == "--random")
    {
        const int n = std::atoi(argv[5]);
        for (int i = 0; i < n; ++i) names.push_back("c" + std::to_string(i));
        text << "pairs\n(\n";
        for (int i = 0; i < n; ++i)
            for (int j = i + 1; j < n; ++j)
                text << "{ i c" << i << "; j c" << j << "; a_ij " << (U(rng) * 4 - 2)
                     << "; b_ij " << (U(rng) * 1200 - 600) << "; a_ji " << (U(rng) * 4 - 2)
                     << "; b_ji " << (U(rng) * 1200 - 600) << "; alpha " << (0.1 + 0.4 * U(rng))
                     << "; }\n";
        text << ");\n";
    }
    else
        for (int a = 4; a < argc; ++a) names.push_back(argv[a]);
    const std::size_t n = names.size();
    Database db("data");                  // sets the catalogue root the pair lookup reads
    auto dict = Dictionary::fromString(text.str());
    std::unique_ptr<ActivityModel> modelPtr;
    if (uniquac) modelPtr = std::make_unique<UNIQUAC>(dict, names);
    else         modelPtr = std::make_unique<NRTL>(dict, names);
    ActivityModel& model = *modelPtr;
    if (!model.hasAnalyticDerivatives()) { std::cerr << "the model has no analytic derivatives\n"; return 2; }

    auto lng = [&](double T, const sVector& x)
    {
        const sVector g = model.gamma(T, x);
        sVector l(n);
        for (std::size_t i = 0; i < n; ++i) l[i] = std::log(g[i]);
        return l;
    };
    auto relErr = [](double a, double f) { return std::fabs(a - f) / std::max(std::fabs(f), 1.0e-2); };

    double worstX = 0, worstT = 0, worstDef = 0, worstEuler = 0, worstGD = 0, maxD = 0, worstSym = 0;
    for (int s = 0; s < nSamples; ++s)
    {
        sVector x(n);
        double sum = 0;
        for (auto& v : x) { v = 0.03 + U(rng); sum += v; }
        for (auto& v : x) v /= sum;
        const double T = 280.0 + 120.0 * U(rng);

        sVector D, dT;
        model.lnGammaDerivatives(T, x, D, dT);
        sVector Dd, dTd;
        model.ActivityModel::lnGammaDerivatives(T, x, Dd, dTd);

        for (double v : D) maxD = std::max(maxD, std::fabs(v));
        const double h = 1.0e-3;
        for (std::size_t j = 0; j < n; ++j)
        {
            sVector xp = x;
            auto at = [&](double d) { xp = x; xp[j] += d; double sm = 0; for (double v : xp) sm += v; for (auto& v : xp) v /= sm; return lng(T, xp); };
            const sVector f1 = at(h), f_1 = at(-h), f2 = at(2 * h), f_2 = at(-2 * h);
            for (std::size_t i = 0; i < n; ++i)
            {
                const double fd = (-f2[i] + 8 * f1[i] - 8 * f_1[i] + f_2[i]) / (12 * h);
                worstX = std::max(worstX, relErr(D[i * n + j], fd));
                worstDef = std::max(worstDef, relErr(Dd[i * n + j], D[i * n + j]));
            }
        }
        const double hT = 0.1;
        const sVector t1 = lng(T + hT, x), t_1 = lng(T - hT, x),
                      t2 = lng(T + 2 * hT, x), t_2 = lng(T - 2 * hT, x);
        for (std::size_t i = 0; i < n; ++i)
        {
            const double fd = (-t2[i] + 8 * t1[i] - 8 * t_1[i] + t_2[i]) / (12 * hT);
            worstT = std::max(worstT, relErr(dT[i], fd));
            worstDef = std::max(worstDef, relErr(dTd[i], dT[i]));
        }
        for (std::size_t i = 0; i < n; ++i)
        {
            double e = 0;
            for (std::size_t j = 0; j < n; ++j) e += x[j] * D[i * n + j];
            worstEuler = std::max(worstEuler, std::fabs(e));
        }
        for (std::size_t i = 0; i < n; ++i)
            for (std::size_t j = 0; j < n; ++j)
                worstSym = std::max(worstSym, std::fabs(D[i*n+j] - D[j*n+i]));
        for (std::size_t j = 0; j < n; ++j)
        {
            double e = 0;
            for (std::size_t i = 0; i < n; ++i) e += x[i] * D[i * n + j];
            worstGD = std::max(worstGD, std::fabs(e));
        }
    }
    std::printf("RESULT %s n=%zu samples=%d dx_rel=%.2e dT_rel=%.2e default_vs_analytic=%.2e "
                "euler=%.2e gibbsDuhem=%.2e symmetry=%.2e maxD=%.3f\n",
                label.c_str(), n, nSamples, worstX, worstT, worstDef, worstEuler, worstGD, worstSym, maxD);
    return 0;
}
