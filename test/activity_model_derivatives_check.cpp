// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
// C545 kernel test for the analytic UNIQUAC, Wilson, UNIFAC and UNIFAC-Dortmund derivatives (run by
// bin/curate/check_activity_model_derivatives.py, which builds it against
// libchoupo and runs it from the repository root).  The NRTL counterpart is
// test/nrtl_derivatives_check.cpp; this one takes the model as an argument.
//
//   usage: activity_model_derivatives_check <uniquac|wilson|unifac|unifacDortmund> <label> <nSamples> <seed> comp1 comp2 ...
//          activity_model_derivatives_check <uniquac|wilson> <label> <nSamples> <seed> --random comp1 comp2 ...
//
// Components come from the catalogue (r, q and molar volumes are read from
// their records, as the engine does).  With `--random` every pair carries
// random inline parameters instead of catalogue records (fully non-ideal).
// UNIFAC and UNIFAC-Dortmund take no pairs: the groups come from the component
// records through injectUnifacGroups, as in the engine; `--random` is refused.
// The two group-contribution models take no pairs: their groups come from the
// component records (injectUnifacGroups, as the engine does) and `--random` is refused.
//
// For nSamples random (T, x) it compares, entry by entry,
//   * the analytic M_ik = N d ln gamma_i / d n_k (mole-number form) and
//     d ln gamma_i / dT of lnGammaDerivatives against a 4th-order central
//     finite difference of ln gamma(T, x) (h = 1e-3 in the mole numbers, 0.1 K);
//   * the base class's default finite-difference implementation against the
//     analytic one;
//   * the Euler identity sum_k x_k M_ik = 0, the Gibbs-Duhem identity
//     sum_i x_i M_ik = 0 and the symmetry M_ik = M_ki.

#include "core/Dictionary.H"
#include "thermo/ApproximationAuthorisation.H"
#include "thermo/Database.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/activityCoefficient/IdealSolution.H"
#include "thermo/activityCoefficient/UNIFAC.H"
#include "thermo/activityCoefficient/UNIFACDortmund.H"
#include "thermo/activityCoefficient/UNIQUAC.H"
#include "thermo/activityCoefficient/Wilson.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/transport/LiquidViscosityModel.H"
#include "thermo/transport/LiquidConductivityModel.H"
#include "thermo/transport/LiquidDiffusivityModel.H"
#include "thermo/transport/ThermalConductivityModel.H"
#include "thermo/transport/DiffusivityModel.H"
#include "thermo/SurfaceTensionModel.H"
#include "thermo/liquidProperty/DensityMethod.H"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <iostream>
#include <memory>
#include <random>
#include <sstream>

using namespace Choupo;

int main(int argc, char** argv)
{
    if (argc < 6) { std::cerr << "usage error\n"; return 2; }
    const std::string kind = argv[1];
    const std::string label = argv[2];
    const int nSamples = std::atoi(argv[3]);
    std::mt19937 rng(static_cast<unsigned>(std::atoi(argv[4])));
    std::uniform_real_distribution<double> U(0.0, 1.0);
    //  `ideal` (Raoult): gamma = 1, so every derivative is EXACTLY zero.  The model must REPORT
    //  analytic derivatives (the column's analytic MESH Jacobian refuses a model that does not),
    //  return n*n and n entries, and satisfy the identities trivially.  Names only give n.
    if (kind == "ideal")
    {
        const std::size_t ni = static_cast<std::size_t>(argc - 6);
        IdealSolution ideal(ni);
        double worst = 0.0;
        bool analytic = ideal.hasAnalyticDerivatives();
        bool sized = true;
        for (int s = 0; s < nSamples; ++s)
        {
            sVector x(ni);
            double sx = 0.0;
            for (auto& v : x) { v = 0.05 + U(rng); sx += v; }
            for (auto& v : x) v /= sx;
            const double T = 280.0 + 120.0 * U(rng);
            sVector dn, dT;
            ideal.lnGammaDerivatives(T, x, dn, dT);
            if (dn.size() != ni * ni || dT.size() != ni) sized = false;
            for (double v : dn) worst = std::max(worst, std::fabs(v));
            for (double v : dT) worst = std::max(worst, std::fabs(v));
        }
        std::printf("RESULT ideal %s n=%zu samples=%d analytic=%d sized=%d maxAbs=%.2e\n",
                    label.c_str(), ni, nSamples, analytic ? 1 : 0, sized ? 1 : 0, worst);
        return (analytic && sized && worst == 0.0) ? 0 : 1;
    }
    const bool groupModel = (kind == "unifac" || kind == "unifacDortmund");
    if (kind != "uniquac" && kind != "wilson" && !groupModel)
    { std::cerr << "model must be uniquac, wilson, unifac or unifacDortmund\n"; return 2; }

    int first = 5;
    const bool random = std::string(argv[5]) == "--random";
    //  `--groupless`: every named component without a `unifac` decomposition is AUTHORISED
    //  (approximations { componentOutsideActivityModel }), as a case does for H2 (C552).
    const bool grouplessSystem = std::string(argv[5]) == "--groupless";
    if (random || grouplessSystem) first = 6;
    std::vector<std::string> names;
    for (int a = first; a < argc; ++a) names.push_back(argv[a]);
    const std::size_t n = names.size();
    if (groupModel && random) { std::cerr << "--random is refused for " << kind << " (no inline parameters)\n"; return 2; }

    //  Component records name their property models: install the factories as the binaries do.
    VaporPressureModel::registerBuiltins();
    HeatCapacityModel::registerBuiltins();
    LiquidViscosityModel::registerBuiltins();
    LiquidConductivityModel::registerBuiltins();
    LiquidDiffusivityModel::registerBuiltins();
    ThermalConductivityModel::registerBuiltins();
    DiffusivityModel::registerBuiltins();
    SurfaceTensionModel::registerBuiltins();
    liquidProperty::DensityMethod::registerBuiltins();
    Database db("data");                  // sets the catalogue root the pair lookup reads
    std::vector<Component> comps;
    for (const auto& nm : names) comps.push_back(db.loadComponent(nm));

    std::vector<std::size_t> groupless;
    if (grouplessSystem)
    {
        std::string block;
        for (std::size_t i = 0; i < n; ++i)
            if (!comps[i].hasGroups("unifac")) { groupless.push_back(i); block += names[i] + " "; }
        if (groupless.empty() || kind != "unifac")
        { std::cerr << "--groupless needs unifac and a component without groups\n"; return 2; }
        ApproximationAuthorisation::instance().readFrom(Dictionary::fromString(
            "approximations { componentOutsideActivityModel { components ( " + block
            + "); reason \"gate: a permanent gas outside the group table\"; } }"));
    }
    std::ostringstream text;
    text << "model " << (kind == "uniquac" ? "UNIQUAC" : kind == "wilson" ? "Wilson"
                          : kind == "unifac" ? "UNIFAC" : "UNIFACDortmund") << ";\n";
    if (random)
    {
        text << "pairs\n(\n";
        for (std::size_t i = 0; i < n; ++i)
            for (std::size_t j = i + 1; j < n; ++j)
            {
                text << "{ i " << names[i] << "; j " << names[j] << "; ";
                if (kind == "uniquac")
                    text << "a_ij " << (U(rng) * 600 - 300) << "; a_ji " << (U(rng) * 600 - 300)
                         << "; b_ij " << (U(rng) * 2 - 1) << "; b_ji " << (U(rng) * 2 - 1)
                         << "; c_ij " << (U(rng) * 2e-3 - 1e-3) << "; c_ji " << (U(rng) * 2e-3 - 1e-3);
                else
                    text << "A_ij " << (U(rng) * 6000 - 2000) << "; A_ji " << (U(rng) * 6000 - 2000);
                text << "; }\n";
            }
        text << ");\n";
    }
    auto dict = Dictionary::fromString(text.str());
    std::unique_ptr<ActivityModel> model;
    if (kind == "uniquac")
    {
        injectUniquacRQ(dict, names, comps);
        model = std::make_unique<UNIQUAC>(dict, names);
    }
    else if (kind == "unifac")
    {
        dict = injectUnifacGroups(dict, names, comps);
        model = std::make_unique<UNIFAC>(dict, names);
    }
    else if (kind == "unifacDortmund")
    {
        dict = injectUnifacGroups(dict, names, comps);
        model = std::make_unique<UNIFACDortmund>(dict, names);
    }
    else
        model = std::make_unique<Wilson>(dict, comps);
    if (!model->hasAnalyticDerivatives()) { std::cerr << "no analytic override\n"; return 3; }

    auto lng = [&](double T, const sVector& x)
    {
        const sVector g = model->gamma(T, x);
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
        model->lnGammaDerivatives(T, x, D, dT);
        sVector Dd, dTd;
        model->ActivityModel::lnGammaDerivatives(T, x, Dd, dTd);

        for (double v : D) maxD = std::max(maxD, std::fabs(v));
        const double h = 1.0e-3;
        for (std::size_t j = 0; j < n; ++j)
        {
            sVector xp = x;
            auto at = [&](double d)
            {
                xp = x; xp[j] += d;
                double sm = 0; for (double v : xp) sm += v;
                for (auto& v : xp) v /= sm;
                return lng(T, xp);
            };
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
    //  Witness arm (C552): the grouped components' gamma is INDEPENDENT of the groupless mole
    //  fraction at fixed grouped composition x', and a groupless component is exactly 1.
    double worstInert = 0.0;
    if (!groupless.empty())
    {
        std::vector<char> isGl(n, 0);
        for (auto i : groupless) isGl[i] = 1;
        for (int s = 0; s < 20; ++s)
        {
            sVector xg(n, 0.0);
            double sg = 0;
            for (std::size_t i = 0; i < n; ++i) if (!isGl[i]) { xg[i] = 0.05 + U(rng); sg += xg[i]; }
            for (auto& v : xg) v /= sg;                                  // x' on the simplex
            const double T = 280.0 + 120.0 * U(rng);
            const sVector g0 = model->gamma(T, xg);
            for (double f : { 1.0e-3, 0.01, 0.1, 0.3, 0.6, 0.9 })
            {
                sVector xf = xg;
                for (auto& v : xf) v *= (1.0 - f);
                const double each = f / static_cast<double>(groupless.size());
                for (auto i : groupless) xf[i] = each;
                const sVector g = model->gamma(T, xf);
                for (std::size_t i = 0; i < n; ++i)
                    worstInert = std::max(worstInert, isGl[i] ? std::fabs(g[i] - 1.0)
                                                              : std::fabs(g[i] - g0[i]) / g0[i]);
            }
        }
    }
    std::printf("RESULT %s %s n=%zu samples=%d dx_rel=%.2e dT_rel=%.2e default_vs_analytic=%.2e "
                "euler=%.2e gibbsDuhem=%.2e symmetry=%.2e inert=%.2e maxD=%.3f\n",
                kind.c_str(), label.c_str(), n, nSamples, worstX, worstT, worstDef, worstEuler,
                worstGD, worstSym, worstInert, maxD);
    return 0;
}
