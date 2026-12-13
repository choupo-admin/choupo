// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//  C682 S4: the tangent-plane test of an EQUATION-OF-STATE phase and the stability certificate of
//  a saturation point (solver/StabilityTest.H, unitOperations/flash/SaturationVerdict.H).
//
//  Peng-Robinson, CH4 + ethane, kij = 0 (the package of tutorials/steady/flash/
//  flash26_ch4_ethane_near_critical), x_CH4 = 0.65, 64 bar.  The reference numbers are those of
//  an independent prototype (the C682 study, section 0.2-0.3; Michelsen 1982 Part I for tm):
//
//    (1) THE TRUE BUBBLE POINT 236.0738 K is certified: residual met, Hessian of the liquid
//        positive definite, lowest tm >= -1e-10, "no negative distance found from N starts".
//    (2) THE TWO FALSE POINTS -- solutions of the fugacity equalities with K = 1.00001 at the
//        liquid's two spinodal temperatures, 240.1831 K and 249.0059 K -- are REFUSED BY NAME
//        with tm = -3.39e-3 and -4.87e-3 (to 1e-4), at w_CH4 = 0.7606 and 0.5122.
//    (3) A state between the spinodals (245 K) is refused with a NEGATIVE smallest eigenvalue.
//    (4) A single-phase liquid (200 K, 64 bar) and a single-phase vapour (270 K, 30 bar) are
//        certified: no negative distance, Hessian positive definite.
//    (5) THE ENGINE IS ONE: the activity door on a regular solution gives the minimum the
//        second-order check knows (tm = 1 - sum W at a stationary point), its substitution exit
//        now reads the stationarity residual, and no probe there had a small step with the
//        residual open (stepExitsContinued = 0): the path is the one it was.
//    (6) Every minimum the EoS door returns is STATIONARY (gradient < 1e-9), whatever the
//        substitution's step was: termination on the residual.
//
//  Build (from the repository root, after `make all`):
//    g++ -std=c++17 -O2 -Isrc -I. test/tpd_eos_check.cpp
//        -Lbuild/linux64Gcc -lchoupo -Wl,-rpath,$PWD/build/linux64Gcc -o <scratch>/tpd_eos_check
//    (one line), then run <scratch>/tpd_eos_check from the repository root; exit 0 and "ALL PASS".
#include "core/Dictionary.H"
#include "core/distribution/SizeDistribution.H"
#include "solver/StabilityTest.H"
#include "thermo/Database.H"
#include "thermo/SurfaceTensionModel.H"
#include "thermo/ThermoPackage.H"
#include "thermo/ThermoPackageBuilder.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/AqueousVolumetric.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/liquidProperty/DensityMethod.H"
#include "thermo/phase/Phase.H"
#include "thermo/pureFluid/PureFluidModel.H"
#include "thermo/transport/DiffusivityModel.H"
#include "thermo/transport/LiquidConductivityModel.H"
#include "thermo/transport/LiquidDiffusivityModel.H"
#include "thermo/transport/LiquidViscosityModel.H"
#include "thermo/transport/ThermalConductivityModel.H"
#include "thermo/transport/TransportModel.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "unitOperations/flash/SaturationVerdict.H"

#include <cmath>
#include <cstdio>
#include <filesystem>
#include <iostream>

using namespace Choupo;
namespace sv = Choupo::saturationVerdict;

static int fails = 0;
static void check(bool ok, const char* what, double v = 0.0)
{
    std::printf("%s %s (%.6e)\n", ok ? "PASS" : "FAIL", what, v);
    if (!ok) ++fails;
}

class RegularSolution : public Phase
{
public:
    explicit RegularSolution(double A) : A_(A) {}
    const std::string& name() const override { return name_; }
    const std::string& typeName() const override { return name_; }
    sVector fEffective(scalar, scalar, const sVector& x) const override { return x; }
    sVector activityCoefficients(scalar, const sVector& x) const override
    {
        return sVector{std::exp(A_ * x[1] * x[1]), std::exp(A_ * x[0] * x[0])};
    }
private:
    double      A_;
    std::string name_ = "regularSolution";
};

int main()
try
{
    namespace fs = std::filesystem;
    SizeDistribution::registerBuiltins();
    VaporPressureModel::registerBuiltins();
    ActivityModel::registerBuiltins();
    electrolyte::AqueousActivity::registerBuiltins();
    electrolyte::AqueousVolumetricModel::registerBuiltins();
    PureFluidModel::registerBuiltins();
    liquidProperty::DensityMethod::registerBuiltins();
    EquationOfState::registerBuiltins();
    TransportModel::registerBuiltins();
    SurfaceTensionModel::registerBuiltins();
    ThermalConductivityModel::registerBuiltins();
    DiffusivityModel::registerBuiltins();
    LiquidViscosityModel::registerBuiltins();
    LiquidConductivityModel::registerBuiltins();
    LiquidDiffusivityModel::registerBuiltins();
    HeatCapacityModel::registerBuiltins();
    Phase::registerBuiltins();

    const fs::path root = fs::current_path();
    Database db((root / "data").string());
    fs::current_path(root / "tutorials/steady/flash/flash26_ch4_ethane_near_critical");
    auto thermoDict = Dictionary::fromFile("constant/thermoPhysPropDict");
    ThermoPackage thermo = ThermoPackageBuilder::build(thermoDict, db, nullptr);
    fs::current_path(root);

    const sVector x{0.65, 0.35};
    const scalar  P = 64.0e5;

    // ---- (1) the true bubble point -------------------------------------------------------
    {
        scalar  T = 236.0, Pw = P;
        sVector w{0.775, 0.225};
        const sv::Verdict v = sv::certify(thermo, sv::Incipient::vapour,
                                          sv::Unknown::temperature, x, T, Pw, w, 1.0e-11);
        std::printf("    true point: T = %.4f K, y_CH4 = %.6f, residual %.2e\n    %s\n",
                    T, w[0], v.residual, v.stability.line().c_str());
        check(std::abs(T - 236.0738) < 1.0e-3, "(1) bubble temperature 236.0738 K", T);
        check(std::abs(w[0] - 0.775503) < 1.0e-5, "(1) incipient vapour y_CH4 0.775503", w[0]);
        check(v.met && v.accepted(), "(1) the true bubble point is accepted", v.residual);
        check(v.stability.asked && !v.stability.refused, "(1) certificate ran and did not refuse");
        check(v.stability.tmMin >= -1.0e-10, "(1) lowest tm >= -1e-10", v.stability.tmMin);
        check(std::abs(v.stability.lambdaMin - 0.252) < 2.0e-3,
              "(1) smallest Hessian eigenvalue +0.252", v.stability.lambdaMin);
        check(v.stability.starts >= 6, "(1) Wilson pair, incipient, pure components, perturbed feed",
              v.stability.starts);
        check(v.stability.line().find("no negative distance found from") != std::string::npos,
              "(1) reported as a search, not a proof");
    }

    // ---- (2) the two false points --------------------------------------------------------
    struct False { scalar T, tm, wCH4; };
    for (const False& f : {False{240.1831, -3.39e-3, 0.7606}, False{249.0059, -4.87e-3, 0.5122}})
    {
        sVector w{x[0] * 1.00001, x[1] * 0.99997};
        const scalar s = w[0] + w[1];
        for (auto& c : w) c /= s;
        const scalar res = sv::residual(thermo, sv::Incipient::vapour, f.T, P, x, w);
        const sv::StabilityCertificate c =
            sv::certifyStability(thermo, sv::Incipient::vapour, f.T, P, x, w, 0.0);
        std::printf("    false point %.4f K: equation residual %.2e (K = 1.00001)\n    %s\n    %s\n",
                    f.T, res, c.line().c_str(), c.refusal().c_str());
        check(res < 1.0e-4, "(2) the false point satisfies the fugacity equalities closely", res);
        check(c.asked && c.refused, "(2) the false point is refused");
        check(std::abs(c.tmMin - f.tm) < 1.0e-4, "(2) tm of the refusal", c.tmMin);
        check(c.at.size() == 2 && std::abs(c.at[0] - f.wCH4) < 2.0e-3,
              "(2) the phase that lowers the Gibbs energy", c.at.empty() ? 0.0 : c.at[0]);
        check(std::abs(c.lambdaMin) < 2.0e-3, "(2) at a spinodal: eigenvalue near zero", c.lambdaMin);
        check(c.refusal().find("tm = ") != std::string::npos
              && c.refusal().find("UNSTABLE") != std::string::npos, "(2) refused by name with tm");
        //  The whole verdict, from that state: never accepted.
        scalar T = f.T, Pw = P;
        sVector ww = w;
        const sv::Verdict v = sv::certify(thermo, sv::Incipient::vapour,
                                          sv::Unknown::temperature, x, T, Pw, ww);
        check(!v.accepted(), "(2) certify() does not accept the false point", v.residual);
        std::printf("    certify(): %s\n", v.refusal().c_str());
    }

    // ---- (3) between the spinodals -------------------------------------------------------
    {
        const sv::StabilityCertificate c =
            sv::certifyStability(thermo, sv::Incipient::vapour, 245.0, P, x, x, 0.0);
        std::printf("    245 K: %s\n", c.line().c_str());
        check(c.asked && c.refused, "(3) inside the spinodal: refused");
        check(c.lambdaMin < 0.0, "(3) negative smallest eigenvalue", c.lambdaMin);
        check(c.tmMin < -1.0e-3, "(3) negative tm", c.tmMin);
    }

    // ---- (4) stable single phases --------------------------------------------------------
    {
        const sv::StabilityCertificate l =
            sv::certifyStability(thermo, sv::Incipient::vapour, 200.0, P, x, sVector{}, 0.0);
        std::printf("    liquid 200 K, 64 bar: %s\n", l.line().c_str());
        check(l.asked && !l.refused, "(4) single-phase liquid certified");
        check(l.tmMin >= -1.0e-10 && l.lambdaMin > 0.0, "(4) liquid: tm >= -1e-10, H > 0", l.tmMin);
        const sv::StabilityCertificate g =
            sv::certifyStability(thermo, sv::Incipient::liquid, 270.0, 30.0e5, x, sVector{}, 0.0);
        std::printf("    vapour 270 K, 30 bar: %s\n", g.line().c_str());
        check(g.asked && !g.refused, "(4) single-phase vapour certified");
        check(g.tmMin >= -1.0e-10 && g.lambdaMin > 0.0, "(4) vapour: tm >= -1e-10, H > 0", g.tmMin);
    }

    // ---- (6) the EoS door: every minimum is stationary -----------------------------------
    {
        const solver::EosTrialPhase ref(thermo.eos(), 244.0, P, solver::EosRoot::liquid);
        const solver::EosTrialPhase trial(thermo.eos(), 244.0, P, solver::EosRoot::lowerGibbs);
        solver::StabilityStarts st;
        const sVector Kw = wilsonK(thermo, 244.0, P);
        st.compositions.push_back(sVector{x[0] * Kw[0], x[1] * Kw[1]});
        st.compositions.push_back(sVector{x[0] / Kw[0], x[1] / Kw[1]});
        const solver::StabilityResult r = solver::michelsenTPD(ref, trial, x, st);
        std::printf("    %s\n", solver::secondOrderWorkLine(r).c_str());
        check(r.unstable && !r.minima.empty(), "(6) unstable liquid at 244 K: minima found", r.tmMin);
        scalar gmax = 0.0, defect = 0.0;
        for (const auto& m : r.minima)
        {
            gmax = std::max(gmax, m.gradient);
            //  tm = 1 - sum W at a stationary point: recompute it from the phase itself.
            sVector lnC, lnCz;
            trial.lnCoefficient(m.y, lnC);
            ref.lnCoefficient(x, lnCz);
            scalar S = 0.0;
            for (std::size_t i = 0; i < 2; ++i)
                S += std::exp(std::log(x[i]) + lnCz[i] - lnC[i]);
            defect = std::max(defect, std::abs(m.tm - (1.0 - S)));
        }
        check(gmax < 1.0e-9, "(6) every returned minimum has gradient < 1e-9", gmax);
        check(defect < 1.0e-9, "(6) tm = 1 - sum W at every minimum", defect);
        check(r.analyticDerivatives, "(6) the cubic's own d ln phi / d n");
    }

    // ---- (5) the activity door: one engine, the old path ---------------------------------
    {
        const double A = std::log(9.0) / 0.8;            // binodal at x = 0.1 / 0.9
        RegularSolution rs(A);
        const sVector z{0.3, 0.7};
        const solver::StabilityResult r1 = solver::michelsenTPD(rs, 300.0, 1.0e5, z);
        solver::StabilityStarts so; so.secondOrder = true;
        const solver::StabilityResult r2 = solver::michelsenTPD(rs, 300.0, 1.0e5, z, -1.0e-3, 100, 1.0e-6, so);
        check(r1.unstable && r2.unstable, "(5) regular solution, z = 0.3: unstable", r1.tmMin);
        check(r1.stepExitsContinued == 0 && r2.stepExitsContinued == 0,
              "(5) no substitution had a small step with the residual open", r1.stepExitsContinued);
        check(r1.residualMax < solver::tmStationarityTol,
              "(5) every substitution ended stationary to tmStationarityTol", r1.residualMax);
        check(!r2.minima.empty() && r2.minima.front().gradient < 1.0e-10,
              "(5) the finish's minimum is stationary");
        check(r2.tmMin <= r1.tmMin + 1.0e-15, "(5) the finish never raises tm_min", r2.tmMin - r1.tmMin);
        //  The same phase through the generic door (reference = trial = the activity model
        //  behind the interface) finds the same minimum.
        struct Act : solver::TrialPhase
        {
            const Phase& p;
            explicit Act(const Phase& ph) : p(ph) {}
            bool lnCoefficient(const sVector& w, sVector& l) const override
            {
                const auto g = p.activityCoefficients(300.0, w);
                l = sVector{std::log(g[0]), std::log(g[1])};
                return true;
            }
        } act(rs);
        const solver::StabilityResult r3 = solver::michelsenTPD(act, act, z);
        check(r3.unstable && std::abs(r3.tmMin - r2.tmMin) < 1.0e-9,
              "(5) generic door on the activity phase: the same tm_min", r3.tmMin - r2.tmMin);
        std::printf("    activity door tm_min %.12e (first order), %.12e (finish); generic door %.12e\n",
                    r1.tmMin, r2.tmMin, r3.tmMin);
    }

    std::printf(fails ? "FAILURES: %d\n" : "ALL PASS\n", fails);
    return fails ? 1 : 0;
}
catch (const std::exception& e)
{
    std::cerr << "tpd_eos_check: " << e.what() << "\n";
    return 2;
}
