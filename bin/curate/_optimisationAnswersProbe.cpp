// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// Probe for bin/curate/check_optimisation_answers.py: the real outer drivers on
// a synthetic simulator of known solution,
//     f = (x - 0.8)^2 + (i - 2)^2,  x in [0, 1],  i in {0, 1, 2}.
//   probe <run|failed|drift|pareto> <outerDict text> <i of the case> [call that drifts]
//   probe mads
//   probe minlp <problem> <method> <options text>
// One `key value...` line per answer.

#include "outerDriver/EvaluationPool.H"
#include "outerDriver/OptimizationDriver.H"
#include "outerDriver/ParetoSweepDriver.H"
#include "solver/MADS.H"

#include <algorithm>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <string>

using namespace Choupo;

namespace
{

//  Every target, every start, seeds 0..4 on {0..4}^2: a run that declares itself
//  converged above 0 has a better neighbour one step away along an axis.
int madsGrid()
{
    solver::verifyMADS(0, true);       // throws on a miss
    int runs = 0, wrong = 0;
    for (int block : {1, 8})
        for (int target = 0; target < 25; ++target)
            for (int start = 0; start < 25; ++start)
                for (int seed = 0; seed < 5; ++seed)
                {
                    const double a = target / 5, b = target % 5;
                    solver::MADSOptions o;
                    o.isInt = {true, true};
                    o.seed = seed;
                    o.block = block;
                    auto f = [&](const sVector& x)
                    {
                        solver::MADSResponse r;
                        r.f = (x[0] - a) * (x[0] - a) + (x[1] - b) * (x[1] - b);
                        return r;
                    };
                    const auto R = solver::mads(f, {double(start / 5), double(start % 5)},
                                                {0.0, 0.0}, {4.0, 4.0}, o);
                    ++runs;
                    if (R.converged && R.f > 0.0) ++wrong;
                }
    std::cerr << "mads " << runs << " " << wrong << "\n";
    return 0;
}

//  Published mixed-integer problems (the gate's docstring names each source).
struct Minlp
{
    std::string variables;     // x1..  continuous, y1.. integer
    int         nx, ny, ng;    // g <= 0
    void (*f)(const double* x, const double* y, double& obj, double* g);
};

Minlp minlpProblem(const std::string& name)
{
    auto X = [](const std::string& n, double lo, double hi)
    { return "{ path " + n + "; min " + std::to_string(lo) + "; max " + std::to_string(hi) + "; } "; };
    auto Y = [](const std::string& n, int lo, int hi)
    { return "{ path " + n + "; min " + std::to_string(lo) + "; max " + std::to_string(hi)
           + "; integer true; } "; };
    if (name == "kocis")
        return { X("x1", 0, 1.6) + Y("y1", 0, 1), 1, 1, 2,
            [](const double* x, const double* y, double& f, double* g)
            { f = 2 * x[0] + y[0]; g[0] = 1.25 - x[0] * x[0] - y[0]; g[1] = x[0] + y[0] - 1.6; } };
    if (name == "floudas")
        return { X("x1", 0.2, 1) + X("x2", -2.22554, -1) + Y("y1", 0, 1), 2, 1, 3,
            [](const double* x, const double* y, double& f, double* g)
            {
                f = -0.7 * y[0] + 5 * (x[0] - 0.5) * (x[0] - 0.5) + 0.8;
                g[0] = -std::exp(x[0] - 0.2) - x[1];
                g[1] = x[1] + 1.1 * y[0] + 1;
                g[2] = x[0] - 1.2 * y[0] - 0.2;
            } };
    if (name == "yuan")
        return { X("x1", 0, 1.2) + X("x2", 0, 1.8) + X("x3", 0, 2.5) + Y("y1", 0, 1) + Y("y2", 0, 1)
                 + Y("y3", 0, 1) + Y("y4", 0, 1), 3, 4, 9,
            [](const double* x, const double* y, double& f, double* g)
            {
                auto q = [](double v) { return v * v; };
                f = q(y[0] - 1) + q(y[1] - 1) + q(y[2] - 1) - std::log(y[3] + 1)
                  + q(x[0] - 1) + q(x[1] - 2) + q(x[2] - 3);
                g[0] = y[0] + y[1] + y[2] + x[0] + x[1] + x[2] - 5;
                g[1] = q(y[2]) + q(x[0]) + q(x[1]) + q(x[2]) - 5.5;
                g[2] = y[0] + x[0] - 1.2; g[3] = y[1] + x[1] - 1.8; g[4] = y[2] + x[2] - 2.5;
                g[5] = y[3] + x[0] - 1.2; g[6] = q(y[1]) + q(x[1]) - 1.64;
                g[7] = q(y[2]) + q(x[2]) - 4.25; g[8] = q(y[1]) + q(x[2]) - 4.64;
            } };
    if (name == "vessel")
        return { X("x1", 10, 200) + X("x2", 10, 200) + Y("y1", 1, 99) + Y("y2", 1, 99), 2, 2, 3,
            [](const double* x, const double* y, double& f, double* g)
            {
                const double pi = 3.14159265358979323846;
                const double s = 0.0625 * y[0], h = 0.0625 * y[1], r = x[0], l = x[1];
                f = 0.6224 * s * r * l + 1.7781 * h * r * r + 3.1661 * s * s * l + 19.84 * s * s * r;
                g[0] = 0.0193 * r - s; g[1] = 0.00954 * r - h;
                g[2] = 1.0 - (pi * r * r * l + 4.0 / 3.0 * pi * r * r * r) / 1296000.0;
            } };
    throw std::runtime_error("no such problem");
}

int minlp(const std::string& name, const std::string& method, const std::string& options)
{
    const Minlp m = minlpProblem(name);
    auto read = [&](const DictPtr& d, const char* s, int k)
    { return d->lookupScalar(s + std::to_string(k + 1)); };
    {
        std::ofstream o("minlpCase.dict");
        const double x0[][3] = {{1.0}, {0.6, -1.5}, {0.5, 0.5, 1.0}, {50, 100}};
        const int which = name == "kocis" ? 0 : name == "floudas" ? 1 : name == "yuan" ? 2 : 3;
        for (int k = 0; k < m.nx; ++k) o << "x" << k + 1 << " " << x0[which][k] << ";\n";
        for (int k = 0; k < m.ny; ++k) o << "y" << k + 1 << " 1;\n";
    }
    int calls = 0;
    auto sim = [&](const DictPtr& d, const auto&)
    {
        double x[4], y[4], g[9], f = 0.0;
        for (int k = 0; k < m.nx; ++k) x[k] = read(d, "x", k);
        for (int k = 0; k < m.ny; ++k) y[k] = read(d, "y", k);
        m.f(x, y, f, g);
        SimulationResult r;
        auto& u = r.kpis["u"];
        u["f"] = f;
        for (int k = 0; k < m.ng; ++k) u["g" + std::to_string(k + 1)] = g[k];
        ++calls;
        return r;
    };
    std::string cons;
    for (int k = 0; k < m.ng; ++k)
        cons += "{ kpi u.g" + std::to_string(k + 1) + "; atMost 0; } ";
    EvaluationPool::setHost("choupoSolve", false);
    OptimizationDriver o(Dictionary::fromString("variables ( " + m.variables
        + "); objective { kind kpi; path u.f; } method " + method + "; constraints ( " + cons
        + "); options { " + options + " }"));
    o.setFlowsheetDict(Dictionary::fromFile("minlpCase.dict"));
    o.setSimulator(sim);
    o.suppressResultJson();
    const int rc = o.run();
    std::cerr << std::setprecision(10) << "rc " << rc << "\ncalls " << calls << "\nf "
              << o.solutionF() << "\nx";
    for (double v : o.solutionX()) std::cerr << " " << v;
    std::cerr << "\n";
    if (o.hasFinalResult() && o.finalResult().kpis.count("integerSearch"))
    {
        auto k = o.finalResult().kpis.at("integerSearch");
        std::cerr << "search " << k["subproblems"] << " " << k["combinations"] << " "
                  << k["exhaustive"] << " " << k["neighbourhood_done"] << " " << k["unknown"] << "\n";
    }
    return 0;
}

} // namespace

int main(int argc, char** argv)
{
    const std::string mode = argc > 1 ? argv[1] : "";
    if (mode == "mads")
    {
        try { return madsGrid(); }
        catch (const std::exception& e) { std::cerr << "refused " << e.what() << "\n"; return 0; }
    }
    if (mode == "minlp" && argc > 4)
    {
        try { return minlp(argv[2], argv[3], argv[4]); }
        catch (const std::exception& e)
        {
            std::string s = e.what();
            for (char& c : s) if (c == '\n') c = ' ';
            std::cerr << "refused " << s << "\n";
            return 0;
        }
    }
    if (argc < 4) return 2;
    std::ofstream("probeCase.dict") << "x 0.1;\ny 0.9;\ni " << argv[3] << ";\n";
    double splitWorst = 0.0;      // largest |x + y - 1| any simulation was given
    EvaluationPool::setHost("choupoSolve", false);
    int calls = 0;
    auto sim = [&](const DictPtr& d, const auto&)
    {
        SimulationResult r;
        const double x = d->lookupScalar("x"), i = d->lookupScalar("i");
        auto& u = r.kpis["u"];
        u["x"] = x; u["i"] = i;
        u["f"] = (x - 0.8) * (x - 0.8) + (i - 2) * (i - 2);
        const double y = d->lookupScalar("y");
        u["y"] = y;
        splitWorst = std::max(splitWorst, std::fabs(x + y - 1.0));
        r.streams["S"].F = x;     // a response that carries dimensions
        ++calls;
        if (mode == "drift" && argc > 4 && calls == std::stoi(argv[4]))
        { u["x"] = 0.95; u["f"] = 999.0; }
        if (mode == "failed") r.converged = false;
        return r;
    };
    try
    {
        auto outer = Dictionary::fromString(argv[2]);
        auto fs    = Dictionary::fromFile("probeCase.dict");
        std::cerr << std::setprecision(10);
        if (mode == "pareto")
        {
            ParetoSweepDriver o(outer);
            o.setFlowsheetDict(fs);
            o.setSimulator(sim);
            const int rc = o.run();
        std::cerr << "rc " << rc << "\n";
            return 0;
        }
        OptimizationDriver o(outer);
        o.setFlowsheetDict(fs);
        o.setSimulator(sim);
        o.suppressResultJson();
        const int rc = o.run();
        std::cerr << "rc " << rc << "\n";
        std::cerr << "calls " << calls << "\nx";
        for (double v : o.solutionX()) std::cerr << " " << v;
        std::cerr << "\nf " << o.solutionF() << "\nverdict " << o.solutionConverged()
                  << " " << o.solutionFeasible() << "\n";
        if (o.hasFinalResult())
        {
            auto u = o.finalResult().kpis.at("u");
            std::cerr << "state " << u["x"] << " " << u["i"] << " " << u["f"] << "\n"
                      << "split " << u["x"] << " " << u["y"] << " " << splitWorst << "\n";
        }
    }
    catch (const std::exception& e)
    {
        std::string s = e.what();
        for (char& c : s) if (c == '\n') c = ' ';
        std::cerr << "refused " << s << "\n";
    }
    return 0;
}
