// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//  C538 P2: the stage liquid-split kernel and its implicit stage step, built against the solver only.
//   (1) a symmetric regular solution (ln gamma_1 = A x_2^2): the explicit-unknown polish finds the
//       analytic tie line (ln(x/(1-x)) = A(2x-1)) and the lever fraction, iso-activity < 1e-12;
//   (2) the implicit stage step with a GLOBAL dt and physical holdups against a hand integration of
//       one stage (nested bisection, no Newton, no kernel): x and T agree to 1e-9; dt -> infinity is
//       the steady stage; dt -> 0 leaves x at xOld;
//   (3) the same step on a SPLIT stage: three-phase fugacity equality (sum K(xII) xII = 1 = sum K(xI) xI),
//       0 < beta < 1, the lever identity.
#include "unitOperations/distillation/ColumnStageSplit.H"

#include <cmath>
#include <cstdio>
#include <functional>

using namespace Choupo;
namespace css = Choupo::columnStageSplit;

static int fails = 0;
static void check(bool ok, const char* what, double v = 0.0)
{
    std::printf("%s %s (%.3e)\n", ok ? "PASS" : "FAIL", what, v);
    if (!ok) ++fails;
}

//  Antoine-like pure-component K at the stage: Psat_i(T) = exp(a_i (1 - Tb_i/T)), P = 1.
static const double aA[2] = {9.0, 10.5};
static const double Tb[2] = {340.0, 375.0};
static double ksat(int i, double T) { return std::exp(aA[i] * (1.0 - Tb[i] / T)); }

int main()
{
    //  (1) tie line of the regular solution
    const double A = 2.5;
    css::LiquidModel reg;
    reg.gamma = [&](scalar, const sVector& x) { return sVector{std::exp(A * x[1] * x[1]), std::exp(A * x[0] * x[0])}; };
    reg.K = [&](std::size_t, scalar T, const sVector& x) {
        const sVector g = reg.gamma(T, x);
        return sVector{ksat(0, T) * g[0], ksat(1, T) * g[1]};
    };
    double lo = 0.5001, hi = 0.99999;                       // ln(x/(1-x)) - A(2x-1) = 0, x > 1/2
    auto f = [&](double x) { return std::log(x / (1.0 - x)) - A * (2.0 * x - 1.0); };
    for (int k = 0; k < 200; ++k) { const double m = 0.5 * (lo + hi); (f(lo) * f(m) <= 0 ? hi : lo) = m; }
    const double xs = 0.5 * (lo + hi);
    const sVector x0 = {0.4, 0.6};
    const double betaExact = (xs - 0.4) / (2.0 * xs - 1.0);      // lever fraction of II (x0_II = 1 - xs)
    css::Split seed;
    seed.xI = {0.75, 0.25}; seed.xII = {0.25, 0.75}; seed.beta = 0.4;
    const auto pol = css::polish(reg, 350.0, x0, seed);
    check(pol.ok, "split polish converged", pol.residual);
    check(std::abs(pol.s.xI[0] - xs) < 1e-10, "xI equals the analytic tie line", std::abs(pol.s.xI[0] - xs));
    check(std::abs(pol.s.beta - betaExact) < 1e-10, "lever fraction equals the analytic one", std::abs(pol.s.beta - betaExact));
    {
        sVector xI;
        const sVector r = css::splitRows(reg, 350.0, x0, pol.s.xII, pol.s.beta, xI);
        double m = 0.0; for (auto v : r) m = std::max(m, std::abs(v));
        check(m < 1e-12, "iso-activity below 1e-12", m);
        double lev = 0.0;
        for (int i = 0; i < 2; ++i)
            lev = std::max(lev, std::abs(x0[i] - (1 - pol.s.beta) * pol.s.xI[i] - pol.s.beta * pol.s.xII[i]));
        check(lev < 1e-12, "lever rule below 1e-12", lev);
    }

    //  (2) the one-liquid stage step against a hand integration
    css::LiquidModel ideal;
    ideal.gamma = [](scalar, const sVector&) { return sVector{1.0, 1.0}; };
    ideal.K = [](std::size_t, scalar T, const sVector&) { return sVector{ksat(0, T), ksat(1, T)}; };
    css::StepIn in;
    in.M = 5.0; in.dt = 2.0;
    in.xOld = {0.3, 0.7};
    in.L = 1.0; in.V = 1.2; in.Lin = 1.1; in.Vin = 1.2; in.F = 0.1;
    in.xin = {0.4, 0.6}; in.yin = {0.55, 0.45}; in.z = {0.5, 0.5};
    auto handStep = [&](double dt, double& Tout) -> double
    {
        auto Tof = [&](double x0v) {                            // bubble point by bisection
            double a = 250.0, b = 600.0;
            for (int k = 0; k < 200; ++k) {
                const double m = 0.5 * (a + b);
                const double s = ksat(0, m) * x0v + ksat(1, m) * (1 - x0v);
                (s > 1.0 ? b : a) = m;
            }
            return 0.5 * (a + b);
        };
        auto g = [&](double x0v) {
            const double T = Tof(x0v);
            const double y0 = ksat(0, T) * x0v;
            const double r = dt > 0 ? in.M / dt : 0.0;
            return r * (x0v - in.xOld[0]) + in.L * x0v + in.V * y0 - in.Lin * in.xin[0]
                 - in.Vin * in.yin[0] - in.F * in.z[0];
        };
        double a = 1e-6, prev = g(a), root = -1.0;
        for (int k = 1; k <= 4000 && root < 0.0; ++k)
        {
            const double b = 1e-6 + (1.0 - 2e-6) * k / 4000.0, gb = g(b);
            if (prev * gb <= 0.0)
            {
                double lo2 = a, hi2 = b;
                for (int q = 0; q < 200; ++q) { const double m = 0.5 * (lo2 + hi2); (g(lo2) * g(m) <= 0 ? hi2 : lo2) = m; }
                root = 0.5 * (lo2 + hi2);
            }
            a = b; prev = gb;
        }
        Tout = root < 0 ? 0.0 : Tof(root);
        return root;
    };
    {
        double Th = 0.0;
        const double xh = handStep(in.dt, Th);
        const auto o = css::implicitStageStep(ideal, in, 360.0);
        check(o.converged, "implicit stage step converged", o.residual);
        check(std::abs(o.x[0] - xh) < 1e-9, "global dt, holdup 5 kmol: x equals the hand integration", std::abs(o.x[0] - xh));
        check(std::abs(o.T - Th) < 1e-7, "global dt, holdup 5 kmol: T equals the hand integration", std::abs(o.T - Th));
        css::StepIn tiny = in; tiny.dt = 1e-9;
        const auto ot = css::implicitStageStep(ideal, tiny, 360.0);
        check(ot.converged && std::abs(ot.x[0] - in.xOld[0]) < 1e-6, "dt -> 0 leaves the stage at xOld", std::abs(ot.x[0] - in.xOld[0]));
        css::StepIn big = in; big.dt = 0.0;                    // steady: no accumulation
        double Ts = 0.0;
        const double xsd = handStep(0.0, Ts);
        const auto ob = css::implicitStageStep(ideal, big, 360.0);
        check(ob.converged && std::abs(ob.x[0] - xsd) < 1e-9, "dt <= 0 is the steady stage", std::abs(ob.x[0] - xsd));
    }

    //  (3) the step on a split stage
    {
        css::StepIn sp;
        sp.M = 4.0; sp.dt = 1.0;
        sp.xOld = {0.4, 0.6};
        sp.L = 1.0; sp.V = 1.1; sp.Lin = 1.0; sp.Vin = 1.1; sp.F = 0.0;
        sp.xin = {0.4, 0.6}; sp.yin = {0.6, 0.4}; sp.z = {0.5, 0.5};
        sp.split = true;
        css::Split sd; sd.xI = {0.89, 0.11}; sd.xII = {0.11, 0.89}; sd.beta = 0.45;
        const auto o = css::implicitStageStep(reg, sp, 350.0, &sd);
        check(o.converged, "split stage step converged", o.residual);
        const sVector KI = reg.K(sp.stage, o.T, o.s.xI), KII = reg.K(sp.stage, o.T, o.s.xII);
        double sI = 0.0, sII = 0.0;
        for (int i = 0; i < 2; ++i) { sI += KI[i] * o.s.xI[i]; sII += KII[i] * o.s.xII[i]; }
        check(std::abs(sI - 1.0) < 1e-10 && std::abs(sII - 1.0) < 1e-10,
              "three-phase fugacity equality: both liquids make the same vapour", std::abs(sII - sI));
        check(o.s.beta > 0.0 && o.s.beta < 1.0, "0 < beta < 1 on the split stage", o.s.beta);
        double lev = 0.0;
        for (int i = 0; i < 2; ++i)
            lev = std::max(lev, std::abs(o.x[i] - (1 - o.s.beta) * o.s.xI[i] - o.s.beta * o.s.xII[i]));
        check(lev < 1e-12, "lever identity on the stage", lev);
    }
    std::printf(fails == 0 ? "COLUMN_STAGE_SPLIT_OK\n" : "COLUMN_STAGE_SPLIT_FAILED\n");
    return fails == 0 ? 0 : 1;
}
