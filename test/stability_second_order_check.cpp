// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//  C550 S1: the second-order finish of the tangent-plane test (StabilityTest.{H,cpp}), against
//  the solver only.  Michelsen & Mollerup (2007), Thermodynamic Models, 2nd ed., Ch. 10 sec. 9,
//  p. 269, eqs. (53)-(55); the stationary value tm = 1 - sum W is eq. (47), p. 268.
//
//  The liquid is the symmetric regular solution ln gamma_1 = A x_2^2, ln gamma_2 = A x_1^2, with
//  A = ln(9)/0.8, for which the binodal is x = 0.1 / 0.9 exactly (ln(x/(1-x)) = A(2x-1)).
//   (1) CLOSED FORM.  Feed z = (0.5, 0.5): by symmetry the tangent at z is the common tangent, so
//       the minima of tm are the two binodal liquids, and tm = 1 - 5 * 9^(-0.7) at both.
//   (2) THE HESSIAN OF (55) as this file's header derives it, against central differences of the
//       gradient (54) in alpha, with the analytic M of the model.
//   (3) THE SYMMETRIC TRAP.  Feed (0.3, 0.7), inside the binodal: no returned minimum is the feed;
//       the minimum equals an independent one-dimensional search of the normalised distance
//       (tm = 1 - exp(-tpd_min)).
//   (4) A STABLE FEED (0.05, 0.95): the finishes that reach y = z are refused and counted; the
//       verdict is stable; no negative minimum.
//   (5) THE DEFAULT PATH: without the option the result carries no second-order field, and the
//       option never raises tm_min.
//  The Phase here is not a LiquidPhase, so the test also exercises the difference fallback for M.
//
//  Build (from the repository root, after `make all`):
//    g++ -std=c++17 -O2 -Isrc -I. test/stability_second_order_check.cpp
//        -Lbuild/linux64Gcc -lchoupo -Wl,-rpath,$PWD/build/linux64Gcc -o <scratch>/ssoc
//    (one line), then run <scratch>/ssoc; exit 0 and "ALL PASS".
#include "solver/StabilityTest.H"

#include <cmath>
#include <cstdio>

using namespace Choupo;

static int fails = 0;
static void check(bool ok, const char* what, double v = 0.0)
{
    std::printf("%s %s (%.3e)\n", ok ? "PASS" : "FAIL", what, v);
    if (!ok) ++fails;
}

static const double A = std::log(9.0) / 0.8;

class RegularSolution : public Phase
{
public:
    const std::string& name() const override { return name_; }
    const std::string& typeName() const override { return name_; }
    sVector fEffective(scalar, scalar, const sVector& x) const override { return x; }
    sVector activityCoefficients(scalar, const sVector& x) const override
    {
        return sVector{std::exp(A * x[1] * x[1]), std::exp(A * x[0] * x[0])};
    }
private:
    std::string name_ = "regularSolution";
};

//  g of eq. (54) at alpha, for the feed's h.
static void gradient(const double al[2], const double h[2], double g[2])
{
    const double W[2] = {0.25 * al[0] * al[0], 0.25 * al[1] * al[1]};
    const double S = W[0] + W[1];
    const double w[2] = {W[0] / S, W[1] / S};
    const double lg[2] = {A * w[1] * w[1], A * w[0] * w[0]};
    for (int i = 0; i < 2; ++i) g[i] = std::sqrt(W[i]) * (std::log(W[i]) + lg[i] - h[i]);
}

int main()
{
    RegularSolution liq;
    const double T = 300.0;
    solver::StabilityStarts second;
    second.secondOrder = true;

    //  (1) closed form
    {
        const sVector z = {0.5, 0.5};
        const auto r = solver::michelsenTPD(liq, T, 1.0, z, -1.0e-3, 100, 1.0e-6, second);
        std::printf("%s\n", solver::secondOrderWorkLine(r).c_str());
        const double tmExact = 1.0 - 5.0 * std::pow(9.0, -0.7);
        check(r.minima.size() == 2, "two minima at the symmetric feed", double(r.minima.size()));
        double eTm = 0.0, eY = 0.0, gM = 0.0;
        for (const auto& m : r.minima)
        {
            eTm = std::max(eTm, std::abs(m.tm - tmExact));
            eY  = std::max(eY, std::abs(std::min(m.y[0], m.y[1]) - 0.1));
            gM  = std::max(gM, m.gradient);
        }
        check(eTm < 1e-12, "tm at both minima equals 1 - 5*9^(-0.7)", eTm);
        check(eY < 1e-9, "the minima are the binodal liquids 0.1 / 0.9", eY);
        check(gM < 1e-10, "gradient (54) below 1e-10 at the minima", gM);
        check(std::abs(r.tmMin - tmExact) < 1e-12 && r.unstable, "tm_min is the closed form, verdict unstable",
              std::abs(r.tmMin - tmExact));
        check(r.tmMin <= r.tmMinFirstOrder, "the finish does not raise tm_min", r.tmMin - r.tmMinFirstOrder);
        std::printf("     tm exact %.15e  substitution %.15e  finish %.15e\n", tmExact, r.tmMinFirstOrder, r.tmMin);
    }

    //  (2) the Hessian of (55) against differences of (54)
    {
        const double z[2] = {0.3, 0.7};
        const double h[2] = {std::log(z[0]) + A * z[1] * z[1], std::log(z[1]) + A * z[0] * z[0]};
        const double W[2] = {0.21, 0.83};
        const double al[2] = {2.0 * std::sqrt(W[0]), 2.0 * std::sqrt(W[1])};
        const double S = W[0] + W[1], w[2] = {W[0] / S, W[1] / S};
        //  M_ik = N d ln gamma_i / d n_k of ln gamma_1 = A n_2^2 / N^2
        const double M[2][2] = {{-2.0 * A * w[1] * w[1], 2.0 * A * w[0] * w[1]},
                                { 2.0 * A * w[0] * w[1], -2.0 * A * w[0] * w[0]}};
        double g[2];
        gradient(al, h, g);
        double worst = 0.0;
        for (int i = 0; i < 2; ++i)
            for (int j = 0; j < 2; ++j)
            {
                const double Hij = (i == j ? 1.0 + g[i] / al[i] : 0.0) + std::sqrt(w[i] * w[j]) * M[i][j];
                double ap[2] = {al[0], al[1]}, am[2] = {al[0], al[1]}, gp[2], gm[2];
                const double e = 1.0e-5;
                ap[j] += e; am[j] -= e;
                gradient(ap, h, gp); gradient(am, h, gm);
                worst = std::max(worst, std::abs(Hij - (gp[i] - gm[i]) / (2.0 * e)));
            }
        check(worst < 1e-8, "Hessian (55) equals the differences of the gradient (54)", worst);
    }

    //  (3) the symmetric trap
    {
        const sVector z = {0.3, 0.7};
        const auto r0 = solver::michelsenTPD(liq, T, 1.0, z);
        const auto r  = solver::michelsenTPD(liq, T, 1.0, z, -1.0e-3, 100, 1.0e-6, second);
        std::printf("%s\n", solver::secondOrderWorkLine(r).c_str());
        double dMin = 1.0;
        for (const auto& m : r.minima)
            dMin = std::min(dMin, std::abs(m.y[0] - z[0]));
        check(!r.minima.empty() && dMin > 1.0e-3, "no returned minimum is the feed", dMin);
        //  independent: minimise the normalised distance tpd(y) on a grid, then by golden section
        const double h[2] = {std::log(z[0]) + A * z[1] * z[1], std::log(z[1]) + A * z[0] * z[0]};
        auto tpd = [&](double y) {
            return y * (std::log(y) + A * (1 - y) * (1 - y) - h[0])
                 + (1 - y) * (std::log(1 - y) + A * y * y - h[1]);
        };
        double yb = 0.5, fb = 1e9;
        for (int k = 1; k < 20000; ++k) { const double y = k / 20000.0; const double f = tpd(y); if (f < fb) { fb = f; yb = y; } }
        double lo = yb - 1e-4, hi = yb + 1e-4;
        const double gr = 0.5 * (std::sqrt(5.0) - 1.0);
        for (int k = 0; k < 200; ++k)
        {
            const double a = hi - gr * (hi - lo), b = lo + gr * (hi - lo);
            (tpd(a) < tpd(b) ? hi : lo) = (tpd(a) < tpd(b) ? b : a);
        }
        const double yStar = 0.5 * (lo + hi), tmStar = 1.0 - std::exp(-tpd(yStar));
        check(std::abs(r.tmMin - tmStar) < 1e-12, "tm_min equals 1 - exp(-min tpd) of the 1-D search", std::abs(r.tmMin - tmStar));
        check(std::abs(r.trialY[0] - yStar) < 1e-6, "trial composition equals the 1-D search", std::abs(r.trialY[0] - yStar));
        check(r.tmMin <= r0.tmMin && r0.tmMin < 0.0, "the finish deepens a proven instability", r.tmMin - r0.tmMin);
        std::printf("     substitution tm %.12e at y1 %.8f; finish tm %.12e at y1 %.8f; 1-D search %.12e at %.8f\n",
                    r0.tmMin, r0.trialY[0], r.tmMin, r.trialY[0], tmStar, yStar);
    }

    //  (4) a stable feed
    {
        const sVector z = {0.05, 0.95};
        const auto r0 = solver::michelsenTPD(liq, T, 1.0, z);
        const auto r  = solver::michelsenTPD(liq, T, 1.0, z, -1.0e-3, 100, 1.0e-6, second);
        std::printf("%s\n", solver::secondOrderWorkLine(r).c_str());
        check(r.refusedTrivial >= 1, "finishes that reach y = z are refused and counted", double(r.refusedTrivial));
        bool anyNeg = false, anyFeed = false;
        for (const auto& m : r.minima)
        {
            anyNeg  = anyNeg || m.tm < 0.0;
            anyFeed = anyFeed || std::abs(m.y[0] - z[0]) <= 1.0e-3;
        }
        check(!anyNeg && !anyFeed, "no negative minimum and the feed is not returned", double(r.minima.size()));
        check(!r.unstable && !r.marginal && r.unstable == r0.unstable, "verdict stable, as by substitution", r.tmMin);
    }

    //  (5) the default path
    {
        const sVector z = {0.3, 0.7};
        const auto r0 = solver::michelsenTPD(liq, T, 1.0, z);
        check(!r0.secondOrder && r0.minima.empty() && r0.newtonIterations == 0
              && solver::secondOrderWorkLine(r0).empty(), "without the option no second-order field is filled");
        double worst = -1.0;
        for (int k = 1; k < 100; ++k)
        {
            const sVector zz = {k / 100.0, 1.0 - k / 100.0};
            const auto a = solver::michelsenTPD(liq, T, 1.0, zz);
            const auto b = solver::michelsenTPD(liq, T, 1.0, zz, -1.0e-3, 100, 1.0e-6, second);
            worst = std::max(worst, b.tmMin - a.tmMin);
            if (a.unstable && !b.unstable) worst = 1.0;
        }
        check(worst <= 0.0, "99 feeds: the option never raises tm_min nor loses an instability", worst);
    }

    std::printf("%s (%d failures)\n", fails ? "FAILED" : "ALL PASS", fails);
    return fails ? 1 : 0;
}
