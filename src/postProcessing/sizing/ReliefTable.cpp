/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

#include "ReliefTable.H"

#include "ReliefArithmetic.H"
#include "core/RegistryRefusal.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <map>
#include <set>
#include <stdexcept>

namespace Choupo {
namespace reliefTable {

using reliefScenario::fmt;

const std::vector<std::string>& family()
{
    static const std::vector<std::string> words =
        { "blockedOutlet", "fire", "coolingFailure", "tubeRupture",
          "thermalExpansion", "controlValveFailure", "runawayReaction" };
    return words;
}

namespace {

//  An exchanger item of this unit that has been sized, by its tag.
std::string exchangersOf(const reliefScenario::Context& c)
{
    std::string s;
    for (const auto& [id, sz] : c.result.sizings)
        if (sz.unitName == c.unitName && sz.equipmentType == "shellTubeHX")
            s += (s.empty() ? "" : ", ")
               + (sz.equipmentTag.empty() ? sz.unitName : sz.equipmentTag);
    return s;
}

//  Does the unit make or consume a component in the run?  Read from the
//  streams that enter and leave it, never from the name of its type.
bool reacts(const reliefScenario::Context& c)
{
    std::vector<scalar> net;
    scalar total = 0.0;
    const auto add = [&](const std::vector<std::string>& names, scalar sign)
    {
        for (const auto& n : names)
        {
            const auto it = c.result.streams.find(n);
            if (it == c.result.streams.end()) return false;
            const auto& s = it->second;
            if (net.size() < s.z.size()) net.resize(s.z.size(), 0.0);
            for (std::size_t i = 0; i < s.z.size(); ++i)
                net[i] += sign * s.F * s.z[i];
            total += s.F;
        }
        return true;
    };
    if (!add(c.unit.ins, 1.0) || !add(c.unit.outs, -1.0)) return false;
    return std::any_of(net.begin(), net.end(),
        [&](scalar d) { return std::abs(d) > 1.0e-6 * total; });
}

//  What the run says about a control valve upstream: the inlets above the
//  design pressure, and the `valve` units that feed this one.
std::string upstreamPressures(const reliefScenario::Context& c)
{
    std::string s;
    for (const auto& in : c.unit.ins)
    {
        const auto it = c.result.streams.find(in);
        if (it != c.result.streams.end()
            && it->second.P - reliefMath::pAtmPa > c.Pset_g)
            s += (s.empty() ? "" : "; ") + std::string("inlet '") + in
               + "' arrives at " + fmt(it->second.P * 1e-5) + " bar abs, above"
                 " the design pressure " + fmt(c.Pset_g * 1e-5) + " bar g";
        for (const auto& u : c.result.topology)
        {
            if (u.type != "valve" || u.ins.empty()) continue;
            if (std::find(u.outs.begin(), u.outs.end(), in) == u.outs.end())
                continue;
            const auto up = c.result.streams.find(u.ins.front());
            if (up == c.result.streams.end()) continue;
            s += (s.empty() ? "" : "; ") + std::string("valve '") + u.name
               + "' feeds it from " + fmt(up->second.P * 1e-5) + " bar abs";
        }
    }
    return s.empty() ? "no inlet of the run is above the design pressure" : s;
}

} // anonymous namespace

void complete(const reliefScenario::Context& c, ReliefService& r)
{
    //  A blocked outlet is named by its stream: a cause per outlet.
    const auto key = [](const std::string& w, const std::string& outlet)
    { return w == "blockedOutlet" ? w + " " + outlet : w; };

    std::set<std::string> said;
    for (const auto& s : r.scenarios) said.insert(key(s.scenario, s.stream));

    if (c.rules->found("notCredible"))
        for (const auto& e : c.rules->lookupDictList("notCredible"))
        {
            if (!e->found("scenario"))
                throw std::runtime_error(c.who + ": a `notCredible` entry has"
                    " no `scenario <word>;`.");
            const std::string w = e->lookupWord("scenario");
            if (std::find(family().begin(), family().end(), w) == family().end())
                throw std::runtime_error(c.who + ": notCredible: "
                    + registryRefusal::message("relief scenario", w, family(),
                                               "Words of the family"));
            const std::string why = e->found("reason")
                ? e->lookupWord("reason") : std::string();
            if (why.empty())
                throw std::runtime_error(c.who + ": notCredible " + w
                    + " declares no `reason \"...\";`.  Ruling a cause of"
                      " overpressure out is a decision someone must be able to"
                      " read and to dispute.");
            std::vector<std::string> outs = { std::string() };
            if (w == "blockedOutlet")
            {
                outs = c.unit.outs;
                if (e->found("outlet"))
                {
                    const std::string o = e->lookupWord("outlet");
                    if (std::find(outs.begin(), outs.end(), o) == outs.end())
                        throw std::runtime_error(c.who + ": notCredible: "
                            + registryRefusal::message("outlet", o, outs,
                                                       "Outlets of this unit"));
                    outs = { o };
                }
            }
            for (const auto& o : outs)
            {
                if (!said.insert(key(w, o)).second)
                    throw std::runtime_error(c.who + ": scenario " + key(w, o)
                        + " is both declared and ruled out by `notCredible`"
                          " (or ruled out twice).");
                r.absent.push_back({ w, "notCredible",
                    (o.empty() ? std::string() : "outlet '" + o + "': ") + why });
            }
        }

    const auto absent = [&](const std::string& w, bool applies,
                            const std::string& reason)
    {
        if (said.count(w)) return;
        r.absent.push_back({ w, applies ? "NOT DECLARED" : "does not apply",
                             reason });
    };
    for (const auto& o : c.unit.outs)
        if (!said.count(key("blockedOutlet", o)))
            r.absent.push_back({ "blockedOutlet", "NOT DECLARED",
                                 "outlet '" + o + "'"
                                 + (c.result.streams.count(o)
                                    && c.result.streams.at(o).F > 0.0 ? ""
                                    : ", which carries nothing in the run") });

    bool liquid = false;
    for (const auto& h : c.item.inventory.phases)
        liquid = liquid || h.phase == "liquid";
    absent("fire", true, liquid
        ? "'" + c.item.itemId() + "' holds a liquid"
        : "'" + c.item.itemId() + "' declares no liquid it holds; only the"
          " vessel wetted by a liquid is computed");

    const auto kit = c.result.kpis.find(c.unit.name);
    const bool condenses = kit != c.result.kpis.end()
                        && kit->second.count("Q_condenser_kW");
    absent("coolingFailure", condenses, condenses
        ? "this unit has a condenser duty of "
          + fmt(std::abs(kit->second.at("Q_condenser_kW"))) + " kW"
        : "this unit publishes no condenser duty; cooling lost upstream"
          " reaches it as a hotter feed");

    const std::string hx = exchangersOf(c);
    absent("tubeRupture", !hx.empty(), hx.empty()
        ? "no exchanger item in this unit" : "exchanger items: " + hx);
    absent("thermalExpansion", !hx.empty(), hx.empty()
        ? "no exchanger of this unit heats a liquid that could be shut in"
        : "exchanger items: " + hx);
    absent("controlValveFailure", true, upstreamPressures(c));
    const bool r1 = reacts(c);
    absent("runawayReaction", r1, r1
        ? "components are made and consumed here; a runaway vents two phases,"
          " which this sizer names and does not compute"
        : "no component is made or consumed in this unit in the run");
}

void print(const EquipmentSizing& valve, const std::string& unitName)
{
    const auto& r = valve.relief;
    const auto cell = [](scalar v) { return v > 0.0 ? fmt(v) : std::string("--"); };
    std::cout << "\n  [relief] causes of overpressure, valve '" << unitName << "/"
              << valve.equipmentTag << "' on '" << r.protects << "'"
              << (r.side.empty() ? "" : ", " + r.side + " side") << ", set at "
              << fmt(r.Pset_g * 1e-5) << " bar g\n";
    if (!r.caveat.empty())
        std::cout << "    GOVERNS is the largest of the areas COMPUTED: "
                  << r.caveat << "\n";
    std::cout << std::left << "    " << std::setw(21) << "cause" << std::setw(24)
              << "status" << std::right << std::setw(10) << "W kg/h"
              << std::setw(9) << "phase" << std::setw(9) << "P1 bar a"
              << std::setw(9) << "T1 K" << std::setw(10) << "A mm2" << "  note\n";
    for (const auto& s : r.scenarios)
        std::cout << std::left << "    " << std::setw(21) << s.scenario
                  << std::setw(24)
                  << s.status + (s.bound.empty() ? "" : ", " + s.bound + " bound")
                  << std::right << std::setw(10) << cell(s.W_kg_h)
                  << std::setw(9) << (s.phase.empty() ? "--" : s.phase)
                  << std::setw(9) << cell(s.P1_Pa * 1e-5)
                  << std::setw(9) << cell(s.T1_K) << std::setw(10)
                  << cell(s.A_mm2) << "  " << s.stream << "\n";
    for (const auto& a : r.absent)
        std::cout << std::left << "    " << std::setw(21) << a.scenario
                  << std::setw(24) << a.status << std::right << std::setw(10)
                  << "--" << std::setw(9) << "--" << std::setw(9) << "--"
                  << std::setw(9) << "--" << std::setw(10) << "--" << "  "
                  << a.reason << "\n";
    std::cout << "\n";
}

} // namespace reliefTable
} // namespace Choupo
