// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// Probe for bin/curate/check_flash_gibbs_hull.py: binary flashes against the
// convex hull of the two phases' Gibbs energies on a composition grid.
//   probe <data dir> <nT> <P Pa...>   with one "<model> <A> <B> [<C>]" per line on
//   stdin.  A ternary is held to the tangent plane of its published state: no
//   composition of a triangular grid may lie below it, on either phase's surface.

#include "core/Advisory.H"
#include "core/Dictionary.H"
#include "thermo/Database.H"
#include "thermo/ThermoPackageBuilder.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/phase/Phase.H"
#include "thermo/transport/ThermalConductivityModel.H"
#include "thermo/transport/TransportModel.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "unitOperations/flash/IsothermalFlash.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <sstream>

using namespace Choupo;

namespace
{

struct Node { double w, g; bool vapour; };

double xlnx(double v) { return v > 0.0 ? v * std::log(v) : 0.0; }

//  G/RT per mole, referred to the two pure liquids at (T, P): no iteration.
struct Surface
{
    const ThermoPackage& p;
    double T, P, l0, l1;
    Surface(const ThermoPackage& pk, double t, double pr) : p(pk), T(t), P(pr),
        l0(std::log(pr / pk.Psat(0, t))), l1(std::log(pr / pk.Psat(1, t))) {}
    double liquid(double w) const
    {
        const auto g = p.activity().gamma(T, {w, 1.0 - w});
        return xlnx(w) + xlnx(1.0 - w) + (w > 0 ? w * std::log(g[0]) : 0.0)
             + (w < 1 ? (1.0 - w) * std::log(g[1]) : 0.0);
    }
    double vapour(double w) const
    { return xlnx(w) + xlnx(1.0 - w) + w * l0 + (1.0 - w) * l1; }
};

std::vector<double> grid()
{
    std::vector<double> w{0.0, 1.0};
    for (int i = 1; i < 2000; ++i) w.push_back(i / 2000.0);
    for (int i = 0; i <= 600; ++i)                 // the dilute ends
    {
        const double e = std::pow(10.0, -9.0 + 6.3 * i / 600.0);
        w.push_back(e); w.push_back(1.0 - e);
    }
    std::sort(w.begin(), w.end());
    w.erase(std::unique(w.begin(), w.end()), w.end());
    return w;
}

std::vector<Node> hull(const Surface& s, const std::vector<double>& ws)
{
    std::vector<Node> h;
    for (double w : ws)
    {
        const double gl = s.liquid(w), gv = s.vapour(w);
        if (!std::isfinite(gl) || !std::isfinite(gv)) continue;
        const Node c{w, std::min(gl, gv), gv < gl};
        while (h.size() > 1)
        {
            const Node& a = h[h.size() - 2]; const Node& b = h.back();
            if ((b.g - a.g) * (c.w - a.w) >= (c.g - a.g) * (b.w - a.w)) h.pop_back();
            else break;
        }
        h.push_back(c);
    }
    return h;
}

double boiling(const ThermoPackage& p, int i, double P)
{
    double lo = 150.0, hi = 900.0;
    for (int k = 0; k < 60; ++k)
    {
        const double m = 0.5 * (lo + hi);
        double ps = 0.0;
        try { ps = p.Psat(i, m); } catch (const std::exception&) { ps = m > 400 ? 1e9 : 0.0; }
        (ps > P ? hi : lo) = m;
    }
    return 0.5 * (lo + hi);
}

//  The published phases share one set of chemical potentials, and no composition of
//  the grid lies below their plane.  A `phaseSet VL` answer is not asked about a
//  second liquid.
std::string planeFails(const ThermoPackage& p, double T, double P, const sVector& z,
                       const FlashSolution& r, bool vl)
{
    const std::size_t n = z.size();
    auto lnL = [&](const sVector& x) {
        const auto g = p.activity().gamma(T, x);
        sVector m(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) m[i] = std::log(g[i] * p.Psat(i, T) / P);
        return m;
    };
    std::vector<std::pair<sVector, bool>> phases;      // composition, vapour?
    std::vector<double> share;
    auto add = [&](double b, const sVector& x, bool v) { if (b > 0) { phases.push_back({x, v}); share.push_back(b); } };
    if (vl) { add(r.V_over_F, r.y, true); add(1.0 - r.V_over_F, r.x, false); }
    else
    {
        const auto q = vllePorts(r, n);
        add(q.vapour.beta, q.vapour.z, true); add(q.alpha.beta, q.alpha.z, false);
        add(q.beta.beta, q.beta.z, false);
    }
    sVector mu, sum(n, 0.0);
    bool liquid = false;
    for (std::size_t k = 0; k < phases.size(); ++k)
    {
        const auto& x = phases[k].first;
        const sVector l = phases[k].second ? sVector(n, 0.0) : lnL(x);
        liquid = liquid || !phases[k].second;
        sVector m(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) { m[i] = std::log(x[i]) + l[i]; sum[i] += share[k] * x[i]; }
        if (mu.empty()) mu = m;
        else for (std::size_t i = 0; i < n; ++i)
            if (std::fabs(m[i] - mu[i]) > 5e-3) return "unequalPotentials";
    }
    for (std::size_t i = 0; i < n; ++i) if (std::fabs(sum[i] - z[i]) > 1e-6) return "balance";
    constexpr int N = 48;
    for (int a = 0; a <= N; ++a) for (int b = 0; a + b <= N; ++b)
    {
        sVector w{double(a) / N, double(b) / N, double(N - a - b) / N};
        double s = 0.0;                                // the edges, not exactly zero
        for (auto& v : w) { v = std::max(v, 1e-5); s += v; }
        for (auto& v : w) v /= s;
        const sVector l = lnL(w);
        double dL = 0.0, dV = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        { dL += w[i] * (std::log(w[i]) + l[i] - mu[i]); dV += w[i] * (std::log(w[i]) - mu[i]); }
        std::ostringstream m;
        if (dV < -2e-3) m << "aVapourLiesLower " << dV;
        if (dL < -2e-3 && !(vl && liquid)) m << "aLiquidLiesLower " << dL;
        if (!m.str().empty()) { m << " at " << w[0] << " " << w[1] << " regime " << r.regime; return m.str(); }
    }
    return "";
}

void ternary(Database& db, const std::string& model, const std::string& a, const std::string& b,
             const std::string& c, int nT, int argc, char** argv, std::ostream& rep,
             long& asked, long& split, long& three)
{
    auto p = ThermoPackageBuilder::build(Dictionary::fromString(
        "recordType thermophysicalPropertySystem; schemaVersion 1; components ( " + a + " " + b
        + " " + c + " ); equilibrium { formulation gammaGamma; liquid { activityModel { model "
        + model + "; binaryParameters { " + a + "-" + b + " { } " + a + "-" + c + " { } " + b + "-"
        + c + " { } } } } liquidPhases ( { name alpha; } { name beta; } );"
        " vapour { fugacityModel idealGas; } }"), db);
    if (p.vapourAssociationPriced())
        throw std::runtime_error("the vapour associates: its Gibbs energy is not the probe's");
    for (int ip = 3; ip < argc; ++ip)
    {
        const double P = std::stod(argv[ip]);
        const double t[3] = {boiling(p, 0, P), boiling(p, 1, P), boiling(p, 2, P)};
        const double lo = *std::min_element(t, t + 3) - 25.0, hi = *std::max_element(t, t + 3) + 3.0;
        for (int k = 0; k < nT; ++k) for (const sVector& z : {sVector{.34, .33, .33},
             sVector{.8, .1, .1}, sVector{.1, .8, .1}, sVector{.1, .1, .8}, sVector{.49, .49, .02},
             sVector{.49, .02, .49}, sVector{.02, .49, .49}})
            for (const char* ps : {"VL", "VLLE"})
            {
                const double T = lo + (hi - lo) * (k + 0.5) / nT;
                const bool vl = ps[2] == '\0';
                std::string why;
                try
                {
                    const FlashInput in{1.0, T, P, z};
                    auto d = Dictionary::fromString(std::string("operation { phaseSet ") + ps + "; }");
                    FlashOptions o = IsothermalFlash::readOptions(d, p, in, 0);
                    o.verbosity = 0;
                    const auto r = IsothermalFlash::solveCore(in, p, o);
                    ++asked; three += r.threePhase;
                    split += r.converged && (r.threePhase || (r.V_over_F > 0 && r.V_over_F < 1));
                    why = r.converged ? planeFails(p, T, P, z, r, vl) : "notConverged: " + r.regime;
                }
                catch (const std::exception& e) { why = std::string("refused ") + e.what(); }
                if (why.empty()) continue;
                for (char& ch : why) if (ch == '\n') ch = ' ';
                rep << "bad " << model << " " << a << " " << b << " " << c << " " << ps << " P " << P << " T " << T
                    << " z " << z[0] << " " << z[1] << " " << why.substr(0, 400) << "\n";
            }
    }
}

} // namespace

int main(int argc, char** argv)
{
    if (argc < 4) return 2;
    VaporPressureModel::registerBuiltins();
    HeatCapacityModel::registerBuiltins();
    ActivityModel::registerBuiltins();
    EquationOfState::registerBuiltins();
    Phase::registerBuiltins();
    TransportModel::registerBuiltins();
    ThermalConductivityModel::registerBuiltins();
    Database db(argv[1]);
    const int nT = std::stoi(argv[2]);
    const auto ws = grid();
    std::ostringstream quiet;                      // the engine's own narration
    std::streambuf* out = std::cout.rdbuf();
    std::streambuf* err = std::cerr.rdbuf();
    std::string line;
    while (std::getline(std::cin, line))
    {
        std::istringstream is(line);
        std::string model, a, b, c;
        if (!(is >> model >> a >> b)) continue;
        is >> c;
        std::ostringstream rep; rep << std::setprecision(10);
        long asked = 0, split = 0, three = 0;
        std::cout.rdbuf(quiet.rdbuf()); std::cerr.rdbuf(quiet.rdbuf());
        try
        {
            if (!c.empty()) ternary(db, model, a, b, c, nT, argc, argv, rep, asked, split, three);
            else
            {
            auto p = ThermoPackageBuilder::build(Dictionary::fromString(
                "recordType thermophysicalPropertySystem; schemaVersion 1; components ( "
                + a + " " + b + " ); equilibrium { formulation gammaGamma; liquid {"
                " activityModel { model " + model + "; binaryParameters { " + a + "-" + b
                + " { } } } } liquidPhases ( { name alpha; } { name beta; } );"
                " vapour { fugacityModel idealGas; } }"), db);
            if (p.vapourAssociationPriced())
                throw std::runtime_error("the vapour associates: its Gibbs energy is not the probe's");
            for (int ip = 3; ip < argc; ++ip)
            {
                const double P = std::stod(argv[ip]);
                const double t0 = boiling(p, 0, P), t1 = boiling(p, 1, P);
                const double lo = std::min(t0, t1) - 35.0, hi = std::max(t0, t1) + 3.0;
                for (int k = 0; k < nT; ++k)
                {
                    const double T = lo + (hi - lo) * (k + 0.5) / nT;
                    const Surface s(p, T, P);
                    const auto h = hull(s, ws);
                    if (h.size() < 2) continue;
                    for (double z : {0.03, 0.1, 0.3, 0.5, 0.7, 0.9, 0.97})
                    {
                        std::size_t j = 1;
                        while (j + 1 < h.size() && h[j].w < z) ++j;
                        const Node& A = h[j - 1]; const Node& B = h[j];
                        const double best = A.g + (B.g - A.g) * (z - A.w) / (B.w - A.w);
                        const bool twoLiquids = !A.vapour && !B.vapour && B.w - A.w > 2e-3;
                        if (B.w - A.w > 2e-3) ++split;
                        for (const char* ps : {"VL", "VLLE"})
                        {
                            const bool vl = ps[2] == '\0';
                            if (vl && twoLiquids) continue;    // a narrower question
                            ++asked;
                            std::string why;
                            double G = 0.0;
                            try
                            {
                                const FlashInput in{1.0, T, P, {z, 1.0 - z}};
                                auto d = Dictionary::fromString(std::string(
                                    "operation { phaseSet ") + ps + "; }");
                                FlashOptions o = IsothermalFlash::readOptions(d, p, in, 0);
                                o.verbosity = 0;
                                const auto r = IsothermalFlash::solveCore(in, p, o);
                                if (!r.converged) why = "notConverged: " + r.regime;
                                else if (r.threePhase)
                                {
                                    ++three;
                                    const auto v = vllePorts(r, 2);
                                    G = v.vapour.beta * s.vapour(v.vapour.z[0])
                                      + v.alpha.beta * s.liquid(v.alpha.z[0])
                                      + v.beta.beta  * s.liquid(v.beta.z[0]);
                                    const double w = v.vapour.beta * v.vapour.z[0] + v.alpha.beta * v.alpha.z[0]
                                                   + v.beta.beta * v.beta.z[0];
                                    if (std::fabs(w - z) > 1e-6) why = "balance";
                                }
                                else
                                {
                                    const double f = r.V_over_F;
                                    auto second = [&](double w) { return r.liquidLiquid ? s.liquid(w) : s.vapour(w); };
                                    G = (f < 1.0 ? (1.0 - f) * s.liquid(r.x[0]) : 0.0)
                                      + (f > 0.0 ? f * second(r.y[0]) : 0.0);
                                    const double w = (f < 1.0 ? (1.0 - f) * r.x[0] : 0.0)
                                                   + (f > 0.0 ? f * r.y[0] : 0.0);
                                    if (std::fabs(w - z) > 1e-6) why = "balance";
                                }
                                if (why.empty() && !(G <= best + 1e-5)) why = "higherGibbs: " + r.regime;
                                if (why.empty() && !(G >= best - 1e-3)) why = "belowTheHull";
                            }
                            catch (const std::exception& e) { why = std::string("refused ") + e.what(); }
                            if (!why.empty())
                            {
                                for (char& c : why) if (c == '\n') c = ' ';
                                rep << "bad " << model << " " << a << " " << b << " " << ps << " P " << P
                                    << " T " << T << " z " << z << " dG " << G - best << " hull "
                                    << (A.vapour ? "V" : "L") << A.w << "-" << (B.vapour ? "V" : "L")
                                    << B.w << " " << why.substr(0, 160) << "\n";
                            }
                        }
                    }
                }
            }
            }
        }
        catch (const std::exception& e)
        {
            std::string m = e.what(); for (char& c : m) if (c == '\n') c = ' ';
            rep << "skip " << model << " " << a << " " << b << " " << m.substr(0, 160) << "\n";
        }
        quiet.str("");
        std::cout.rdbuf(out); std::cerr.rdbuf(err);
        std::cout << rep.str() << "pair " << model << " " << a << " " << b << (c.empty() ? "" : "+" + c) << " " << asked << " "
                  << split << " " << three << std::endl;
    }
    return 0;
}
