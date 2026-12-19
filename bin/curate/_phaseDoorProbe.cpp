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
//  CHOUPO_HOME must name the repository root.  The catalogue is OPENED
//  (Database): a `dissolution` crystal reads its ions' records through it, and
//  without one every such crystal prints as refused.
#include "core/Advisory.H"
#include "core/Constants.H"
#include "core/Dictionary.H"
#include "thermo/Component.H"
#include "thermo/Database.H"
#include "thermo/phase/PurePhase.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include <cmath>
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

namespace
{

std::string num(double v)
{
    if (std::isnan(v)) return "NaN";
    if (std::isinf(v)) return v > 0 ? "Infinity" : "-Infinity";
    char b[40];
    std::snprintf(b, sizeof b, "%.15g", v);
    return b;
}

std::string esc(const std::string& s)
{
    std::string o;
    for (char ch : s)
    {
        if (ch == '"' || ch == '\\') { o += '\\'; o += ch; }
        else if (ch == '\n') o += ' ';
        else o += ch;
    }
    return o;
}

//  value-or-refusal, as a JSON token
template <class F> std::string ask(F f)
{
    try { return num(f()); }
    catch (const std::exception& e)
    { return "{\"err\": \"" + esc(e.what()).substr(0, 160) + "\"}"; }
}

std::string key(const std::string& k, const std::string& v)
{ return "\"" + k + "\": " + v; }

//  ARM (e): the Cp of the phase over [lo, hi]; the minimum is what is gated.
std::string cpScan(const PurePhase& p, double lo, double hi)
{
    try
    {
        double mn = 1e300;
        for (int k = 0; k <= 20; ++k)
            mn = std::min(mn, p.cp(lo + (hi - lo) * k / 20.0));
        return "{" + key("min", num(mn)) + ", " + key("lo", num(lo)) + ", "
             + key("hi", num(hi)) + "}";
    }
    catch (const std::exception& e)
    { return "{\"err\": \"" + esc(e.what()).substr(0, 160) + "\"}"; }
}

}

int census(const std::string& home, const std::vector<std::string>& names)
{
    for (const auto& name : names)
    {
        Component c;
        try
        {
            c.readFromDict(Dictionary::fromFile(
                home + "/data/standards/components/" + name + ".dat"));
        }
        catch (const std::exception& e)
        {
            std::cout << "PHASEDOOR {" << key("name", "\"" + name + "\"") << ", "
                      << key("readErr", "\"" + esc(e.what()).substr(0, 160) + "\"")
                      << "}\n";
            continue;
        }
        const PurePhase gas = PurePhase::of(c, "gas");
        const PurePhase liq = PurePhase::of(c, "liquid");
        const PurePhase sol = PurePhase::of(c, "solid");
        std::vector<std::string> f;
        f.push_back(key("name", "\"" + name + "\""));
        f.push_back(key("anchors", "{\"gas\": \"" + std::string(gas.anchor())
            + "\", \"liquid\": \"" + liq.anchor() + "\", \"solid\": \""
            + sol.anchor() + "\"}"));
        f.push_back(key("role", c.hasVaporPressure() ? "\"volatile\"" : "\"nonvolatile\""));
        f.push_back(key("Tb", num(c.Tb())));
        f.push_back(key("Tc", num(c.Tc())));
        f.push_back(key("hasSublimation", c.hasSublimation() ? "true" : "false"));
        f.push_back(key("tripleT", num(c.subTripleT())));
        f.push_back(key("tripleP", num(c.subTripleP())));
        f.push_back(key("Hfus", num(c.subHfus())));

        //  ARM (a) V-L: G_l(T) - [G_ig(T) + R T ln(Psat/Pref)] at Tb and at
        //  both ends of the vapour-pressure law's window.
        if (c.hasVaporPressure())
        {
            const auto& vp = c.vp();
            const auto rg = vp.range();
            f.push_back(key("vpRange", "[" + num(rg.first) + ", " + num(rg.second) + "]"));
            std::vector<std::pair<std::string, double>> pts;
            if (c.Tb() > 0.0) pts.push_back({"Tb", c.Tb()});
            if (rg.second > 0.0)
            {
                pts.push_back({"windowLo", rg.first});
                pts.push_back({"windowHi", rg.second});
            }
            std::string vl = "{";
            bool first = true;
            for (const auto& pt : pts)
            {
                const double T = pt.second;
                std::string r = ask([&]
                {
                    const double Ps = vp.Psat_Pa(T);
                    const double gv = gas.g(T, Ps)
                        + constant::R * T * std::log(Ps / constant::Pref);
                    return liq.g(T, Ps) - gv;
                });
                vl += std::string(first ? "" : ", ") + key(pt.first,
                    "{" + key("T", num(T)) + ", " + key("resid", r) + "}");
                first = false;
            }
            f.push_back(key("vl", vl + "}"));
            //  The triple point against the liquid's own Psat.
            if (c.subTripleT() > 0.0)
                f.push_back(key("tpPsat", ask([&]{ return vp.Psat_Pa(c.subTripleT()); })));
        }

        //  ARM (a) S-L: G_s - G_l at the triple temperature.
        if (c.hasSublimation() && c.subTripleT() > 0.0 && c.subHfus() > 0.0)
            f.push_back(key("sl", ask([&]
            { return sol.g(c.subTripleT()) - liq.g(c.subTripleT()); })));

        //  ARM (b) mineral bound: the door's H and S of the crystal at 298.15
        //  (and the liquid's, for water), read by the gate beside the ions.
        f.push_back(key("door298", "{"
            + key("solid_h", ask([&]{ return sol.h(298.15); })) + ", "
            + key("solid_s", ask([&]{ return sol.s(298.15); })) + ", "
            + key("liquid_h", ask([&]{ return liq.h(298.15); })) + ", "
            + key("liquid_s", ask([&]{ return liq.s(298.15); })) + "}"));

        //  ARM (e): Cp of each phase wherever the record carries one.
        std::string cps = "{";
        bool first = true;
        auto addCp = [&](const char* ph, const PurePhase& p, bool has, double lo, double hi)
        {
            if (!has) return;
            cps += std::string(first ? "" : ", ") + key(ph, cpScan(p, lo, hi));
            first = false;
        };
        {   // arm (d)'s KNOWN_OPEN census: the liquid Cp law's window top
            std::string tr = "null";
            if (c.hasCpLiquid())
            {
                tr = num(c.cpLiquid().windowTmax());
            }
            f.push_back(key("cpLiquidWindowTmax", tr));
        }
        const double Tlo = (c.hasVaporPressure() && c.Tb() > 0) ? std::max(0.5 * c.Tb(), 100.0) : 250.0;
        const double Thi = (c.Tc() > 0) ? std::max(c.Tc(), 400.0) : 600.0;
        addCp("gas", gas, c.hasCpIdealGas(), Tlo, Thi);
        addCp("liquid", liq, c.hasCpLiquid(), Tlo, std::max(c.Tb(), 300.0));
        addCp("solid", sol, c.hasCpSolid(), 298.15, 600.0);
        f.push_back(key("cp", cps + "}"));

        std::cout << "PHASEDOOR {";
        for (std::size_t i = 0; i < f.size(); ++i)
            std::cout << (i ? ", " : "") << f[i];
        std::cout << "}\n";
    }
    return 0;
}

int main(int argc, char** argv)
{
    const char* root = std::getenv("CHOUPO_HOME");
    const Database catalogue(std::string(root ? root : ".") + "/data");
    if (argc > 1 && std::string(argv[1]) == "--census")
    {
        const char* hh = std::getenv("CHOUPO_HOME");
        VaporPressureModel::registerBuiltins();
        HeatCapacityModel::registerBuiltins();
        return census(hh ? hh : ".", std::vector<std::string>(argv + 2, argv + argc));
    }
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
                //  An `info` entry (the dissolution anchor naming its route) is
                //  not an extrapolation.
                const auto said = AdvisoryLog::instance().entries();
                if (std::any_of(said.begin(), said.end(),
                        [](const auto& e) { return e.severity != "info"; })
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
