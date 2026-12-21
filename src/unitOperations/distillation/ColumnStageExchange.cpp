/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
-------------------------------------------------------------------------------
\*---------------------------------------------------------------------------*/

//  C1016 S1: heat on a stage of the rigorous column.  Contract in the header.

#include "unitOperations/distillation/ColumnStageExchange.H"

#include <cctype>
#include <cmath>
#include <cstdio>
#include <set>
#include <stdexcept>

namespace Choupo::columnStageExchange {

namespace {

//  A number in a sentence: up to 6 significant digits, no trailing zeros.
std::string num(scalar v)
{
    char b[40];
    std::snprintf(b, sizeof b, "%.6g", static_cast<double>(v));
    return b;
}

//  NAMES A CASE CANNOT TAKE (review F4).  `Q_<name>_kW` and `T_<name>` are the
//  KPIs of the entry and `<name>` the tag of its part and the port of its
//  duty: a user's word must not overwrite one the column, or a static energy
//  item, already owns.  `check_column_stage_heat` reads this list against the
//  KPI names the column's sources publish.
const std::set<std::string>& reservedNames()
{
    static const std::set<std::string> names = {
        //  duties and ports
        "reboiler", "condenser", "refluxHeater", "condenserCondensing",
        "condenserSubcooling", "reboiler_ownEnvelope", "removed",
        "regeneration", "adsorption", "adsorption_cooling", "adsorptionCooling",
        //  temperatures
        "top", "bottom", "reflux", "alpha_K", "out", "op",
        //  parts
        "shell", "refluxDrum", "decanter", "trays",
        //  words of the later blocks
        "loss", "feed", "distillate", "bottoms",
    };
    return names;
}

bool isWord(const std::string& s)
{
    if (s.empty() || !std::isalpha(static_cast<unsigned char>(s[0]))) return false;
    for (char c : s)
        if (!std::isalnum(static_cast<unsigned char>(c)) && c != '_') return false;
    return true;
}

} // namespace

std::vector<StageExchange> record(const Declarations& d, scalar scale, std::size_t N)
{
    std::vector<StageExchange> r(N);
    for (const auto& s : d.heat) r[s.j].Q += scale * s.duty_kW;
    return r;
}

scalar otherDuties_kW(const Declarations& d)
{
    scalar sum = 0.0;
    for (const auto& s : d.heat) sum += s.duty_kW;
    return sum;
}

std::string kpiOf(const StageDuty& s)     { return "Q_" + s.name + "_kW"; }
std::string tempKpiOf(const StageDuty& s) { return "T_" + s.name; }

Declarations read(const DictPtr& dict, const std::string& method)
{
    Declarations d;
    const DictPtr operDict = dict->subDict("operation");
    if (!operDict->found("stageHeat")) return d;
    const std::string who = "DistillationColumn '" + dict->name() + "': `stageHeat`";
    const bool full = (method == "fullMESH" || method == "MESH" || method == "NaphtaliSandholm");
    if (!full)
        throw std::runtime_error(who + " puts heat on a stage, and only `model fullMESH;` solves the"
            " energy balance of a stage.  This column runs `model " + method + ";`, where the heat"
            " would be read and lost.  Declare `model fullMESH;` or remove the block.");
    if (!operDict->hasDictList("stageHeat"))
        throw std::runtime_error(who + " is a list of blocks: `stageHeat ( { name intercooler;"
            " stage 3; duty -58.6 kW; } );`.");
    const std::size_t N = static_cast<std::size_t>(operDict->lookupScalar("nStages"));
    std::set<std::string> seen;
    for (const auto& e : operDict->lookupDictList("stageHeat"))
    {
        for (const auto& k : e->keys())
            if (k != "name" && k != "stage" && k != "duty" && k != "utility")
                throw std::runtime_error(who + ": an entry declares `" + k + "`, which is not a key of"
                    " this block.  It takes `name`, `stage`, `duty` and, if wanted, `utility`.");
        for (const char* k : {"name", "stage", "duty"})
            if (!e->found(k))
                throw std::runtime_error(who + ": an entry declares no `" + std::string(k) + "`.  Each"
                    " entry needs `name`, `stage` and `duty` (positive heats the stage).");
        StageDuty s;
        s.name = e->lookupWord("name");
        const std::string w = who + " '" + s.name + "'";
        if (!isWord(s.name))
            throw std::runtime_error(w + ": the name must start with a letter and hold only letters,"
                " digits and `_` (it names the result `Q_<name>_kW`).");
        if (reservedNames().count(s.name))
            throw std::runtime_error(w + ": this name is taken by the column itself (a duty, a"
                " temperature or a part it publishes).  Choose another, for example `"
                + (s.name == "reboiler" ? std::string("sideReboiler")
                   : s.name == "condenser" ? std::string("sideCondenser") : s.name + "1") + "`.");
        if (!seen.insert(s.name).second)
            throw std::runtime_error(w + " is declared twice.  Each entry needs its own name; two"
                " duties on one stage are allowed and add up.");
        const scalar st = e->lookupScalar("stage");
        if (!(st >= 1.0) || st > static_cast<scalar>(N) || st != std::floor(st))
            throw std::runtime_error(w + " names stage " + num(st) + "; the stages of this column are"
                " the whole numbers 1 to " + std::to_string(N) + ".");
        s.j = static_cast<std::size_t>(st) - 1;
        if (s.j == 0)
            throw std::runtime_error(w + " is on stage 1, and a duty there is refused.  With a partial"
                " condenser stage 1 IS the condenser, so its duty is the condenser's.  With a total or"
                " decanter condenser stage 1 is the tray the reflux enters, and its energy balance does"
                " not carry a stage duty.  Declare the duty on stage 2 or below.");
        if (s.j + 1 == N)
            throw std::runtime_error(w + " is on stage " + std::to_string(N) + ", the reboiler.  Its duty"
                " already closes the energy balance of the column, so a second heat there cannot be told"
                " apart from it.  Declare the duty on a stage above.");
        s.duty_kW = e->lookupScalar("duty", Dims::power) / 1000.0;
        if (!std::isfinite(s.duty_kW))
            throw std::runtime_error(w + ": the duty is not a finite number.");
        if (e->found("utility")) s.utility = e->lookupWord("utility");
        d.heat.push_back(std::move(s));
    }
    if (d.heat.empty())
        throw std::runtime_error(who + " is declared with no entry.  Add one, or remove the block.");
    return d;
}

std::string driedStage(const Declarations& d, scalar s,
                       const sVector& V0, const sVector& L0,
                       const sVector& V, const sVector& L)
{
    constexpr scalar kDry = 0.05;          // of the flow the stage had with no stage duty
    const std::size_t N = V0.size();
    if (d.empty() || N < 3 || L0.size() != N || V.size() != N || L.size() != N) return "";
    scalar best = kDry;
    std::size_t at = N;
    bool vapour = false;
    for (std::size_t j = 1; j < N; ++j)                    // V_1 is the condenser's link
        if (V0[j] > 0.0 && V[j] / V0[j] < best) { best = V[j] / V0[j]; at = j; vapour = true; }
    for (std::size_t j = 0; j + 1 < N; ++j)                // L_N is the bottoms specification
        if (L0[j] > 0.0 && L[j] / L0[j] < best) { best = L[j] / L0[j]; at = j; vapour = false; }
    if (at == N) return "";
    const StageDuty* near = nullptr;
    auto gap = [&](const StageDuty& q) { return q.j > at ? q.j - at : at - q.j; };
    for (const auto& q : d.heat)
        if (!near || gap(q) < gap(*near)
            || (gap(q) == gap(*near) && std::abs(q.duty_kW) > std::abs(near->duty_kW))) near = &q;
    const scalar f0 = (vapour ? V0[at] : L0[at]) * 3600.0, f = (vapour ? V[at] : L[at]) * 3600.0;
    const std::string phase = vapour ? "vapour" : "liquid";
    return "stage " + std::to_string(at + 1) + " runs dry: the " + phase + " leaving it falls from "
        + num(f0) + " kmol/h with no stage duty to " + num(f) + " kmol/h at " + num(100.0 * s)
        + " % of the declared duties, and no solution was found beyond that.  The nearest"
          " declared duty is `stageHeat` '" + near->name + "', " + num(near->duty_kW) + " kW on stage "
        + std::to_string(near->j + 1) + ": make it smaller, or give the column more "
        + phase + " (a larger reflux or boil-up)";
}

} // namespace Choupo::columnStageExchange
