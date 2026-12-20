// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// Probe for bin/curate/check_optimisation_answers.py: the real outer drivers on
// a synthetic simulator of known solution,
//     f = (x - 0.8)^2 + (i - 2)^2,  x in [0, 1],  i in {0, 1, 2}.
//   probe <run|failed|drift|pareto> <outerDict text> <i of the case> [call that drifts]
//   probe mads
// One `key value...` line per answer.

#include "outerDriver/EvaluationPool.H"
#include "outerDriver/OptimizationDriver.H"
#include "outerDriver/ParetoSweepDriver.H"
#include "solver/MADS.H"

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

} // namespace

int main(int argc, char** argv)
{
    const std::string mode = argc > 1 ? argv[1] : "";
    if (mode == "mads") return madsGrid();
    if (argc < 4) return 2;
    std::ofstream("probeCase.dict") << "x 0.1;\ni " << argv[3] << ";\n";
    EvaluationPool::setHost("choupoSolve", false);
    int calls = 0;
    auto sim = [&](const DictPtr& d, const auto&)
    {
        SimulationResult r;
        const double x = d->lookupScalar("x"), i = d->lookupScalar("i");
        auto& u = r.kpis["u"];
        u["x"] = x; u["i"] = i;
        u["f"] = (x - 0.8) * (x - 0.8) + (i - 2) * (i - 2);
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
            std::cerr << "state " << u["x"] << " " << u["i"] << " " << u["f"] << "\n";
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
