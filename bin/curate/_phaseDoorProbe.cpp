// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//  Driver for check_phase_transitions.py arm (d) -- asks the pure-phase door
//  (thermo/phase/PurePhase.H) for h, s and g of every catalogue record in
//  each phase word, at a few temperatures and at the two ends of a central
//  difference, and PRINTS them.  The gate reads what is printed; no
//  judgement lives here.  One line per (record, phase, T, side):
//
//      D <name> <phase> <anchor> <T> <dT> <h_m> <s_m> <g_m> <h_0> <s_0> <g_0> <h_p> <s_p> <g_p>
//
//  A point where a law leaves its declared range prints `X <name> <phase> <T>`
//  and is skipped (extrapolation is not judged).
//  A quantity the door REFUSES by name prints `R <name> <phase> <T> <what>`
//  once per (record, phase, quantity) and the point is skipped: a refusal is
//  the door's answer, not a gate failure.
//
//  CHOUPO_HOME must name the repository root.
#include "core/Advisory.H"
#include "core/Dictionary.H"
#include "thermo/Component.H"
#include "thermo/phase/PurePhase.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include <cstdio>
#include <cstdlib>
#include <exception>
#include <filesystem>
#include <iostream>
#include <algorithm>
#include <set>
#include <string>
#include <vector>

using namespace Choupo;
namespace fs = std::filesystem;

int main()
{
    const char* h = std::getenv("CHOUPO_HOME");
    const std::string home(h ? h : ".");
    const std::vector<double> grid = {262.0, 310.0, 365.0, 430.0, 520.0};
    const double dT = 0.001;
    VaporPressureModel::registerBuiltins();
    HeatCapacityModel::registerBuiltins();
    std::vector<std::string> names;
    for (const auto& e : fs::directory_iterator(home + "/data/standards/components"))
        if (e.path().extension() == ".dat") names.push_back(e.path().stem().string());
    std::sort(names.begin(), names.end());
    for (const auto& name : names)
    {
        Component c;
        try
        {
            c.readFromDict(Dictionary::fromFile(
                home + "/data/standards/components/" + name + ".dat"));
        }
        catch (const std::exception& ex) { std::fprintf(stderr, "skip %s: %.100s\n", name.c_str(), ex.what()); continue; }
        for (const char* ph : {"gas", "liquid", "solid"})
        {
            PurePhase p = PurePhase::of(c, ph);
            std::set<std::string> told;
            for (double T : grid)
            {
                double v[3][3];
                AdvisoryLog::instance().clear();
                bool ok = true;
                for (int k = 0; k < 3 && ok; ++k)
                {
                    const double Tk = T + (k - 1) * dT;
                    const char* q = "h";
                    try
                    {
                        q = "h"; v[k][0] = p.h(Tk);
                        q = "s"; v[k][1] = p.s(Tk);
                        q = "g"; v[k][2] = p.g(Tk);
                    }
                    catch (const std::exception& ex)
                    {
                        ok = false;
                        if (told.insert(q).second)
                        {
                            std::string m = ex.what();
                            for (char& ch : m) if (ch == '\n' || ch == '\t') ch = ' ';
                            std::printf("R\t%s\t%s\t%s\t%.2f\t%s\n", name.c_str(), ph, q, T,
                                        m.substr(0, 90).c_str());
                        }
                    }
                }
                if (!ok) continue;
                //  A point where the record's own laws are EXTRAPOLATED (an
                //  advisory fired: a Cp or vapour-pressure law left its
                //  declared range) is not a point the record vouches for; a
                //  polynomial run out of its fit has no identity to hold.
                //  Nor is a LIQUID at or above its critical temperature.
                if (!AdvisoryLog::instance().entries().empty()
                    || (std::string(ph) == "liquid" && c.Tc() > 0.0 && T >= c.Tc()))
                {
                    std::printf("X\t%s\t%s\t%.2f\n", name.c_str(), ph, T);
                    continue;
                }
                std::printf("D\t%s\t%s\t%s\t%.2f\t%.4f", name.c_str(), ph, p.anchor(), T, dT);
                for (int k = 0; k < 3; ++k)
                    for (int j = 0; j < 3; ++j) std::printf("\t%.17g", v[k][j]);
                std::printf("\n");
            }
        }
    }
    return 0;
}
