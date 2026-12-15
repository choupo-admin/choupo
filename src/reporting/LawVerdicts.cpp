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
\*---------------------------------------------------------------------------*/

#include "reporting/LawVerdicts.H"

#include <algorithm>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <sstream>

namespace Choupo {
namespace reporting {

namespace {

std::map<std::string, LawDecision>& registry()
{
    static std::map<std::string, LawDecision> r;
    return r;
}

std::string clean(std::string s)
{
    std::replace(s.begin(), s.end(), ',', ';');
    std::replace(s.begin(), s.end(), '\n', ' ');
    std::replace(s.begin(), s.end(), '"', '\'');
    return s;
}

std::string jesc(const std::string& s)
{
    std::string o;
    for (char c : s)
    {
        if (c == '"' || c == '\\') { o += '\\'; o += c; }
        else if (c == '\n') o += "\\n";
        else o += c;
    }
    return o;
}

const char* const kLaws[] = {"mass", "elements", "energy", "secondLaw", "exergy"};

std::string defaultSeverity(const std::string& law)
{
    return (law == "mass" || law == "elements") ? "GROSS" : "ALARM";
}

std::string numbersFile(const std::string& law)
{
    if (law == "mass")      return "balances/massBalance_byUnit.csv";
    if (law == "elements")  return "balances/elementBalance.csv";
    if (law == "energy")    return "balances/energyBalance_byUnit.csv";
    if (law == "secondLaw") return "balances/entropyBalance_byUnit.csv";
    return "balances/exergyBalance_byUnit.csv";
}

std::string countCell(int v) { return v < 0 ? std::string() : std::to_string(v); }

std::string rowOf(const LawDecision& d)
{
    std::ostringstream s;
    s << d.law << "," << (d.severity.empty() ? defaultSeverity(d.law) : d.severity)
      << "," << countCell(d.nHolds) << "," << countCell(d.nViolates) << ","
      << countCell(d.nNotJudged) << "," << d.verdict << ","
      << numbersFile(d.law) << "," << clean(d.reason) << "," << clean(d.detail)
      << "," << clean(d.value) << "," << clean(d.band) << "," << clean(d.scope)
      << ",laws/summary.csv#" << d.law;
    return s.str();
}

} // namespace

const char* lawSummaryHeader()
{
    return "law,severity,holds,violates,notJudged,verdict,numbers,reason,detail,"
           "value,band,scope,ref\n";
}

void recordLawDecision(LawDecision d)
{
    if (d.ref.empty()) d.ref = "laws/summary.csv#" + d.law;
    registry()[d.law] = std::move(d);
}

void clearLawDecisions() { registry().clear(); }

const std::map<std::string, LawDecision>& lawDecisions() { return registry(); }

bool energyClosureKnownOpen(const std::filesystem::path& caseDir)
{
    const char* home = std::getenv("CHOUPO_HOME");
    if (!home) return false;
    std::ifstream in(std::filesystem::path(home) / "etc" / "knownOpenEnergyClosure.txt");
    if (!in) return false;
    const std::string here = caseDir.lexically_normal().generic_string();
    std::string line;
    while (std::getline(in, line))
    {
        while (!line.empty() && (line.back() == '\r' || line.back() == ' ')) line.pop_back();
        if (line.empty() || line[0] == '#') continue;
        if (here.size() >= line.size()
            && here.compare(here.size() - line.size(), line.size(), line) == 0
            && (here.size() == line.size() || here[here.size() - line.size() - 1] == '/'))
            return true;
    }
    return false;
}

void writeLawVerdicts(const std::filesystem::path& lawsDir,
                      const std::string& reasonIfMissing, int verbosity)
{
    try
    {
        if (registry().empty()) return;
        std::filesystem::create_directories(lawsDir);
        //  Rows already there (the ledger's secondLaw / exergy): kept verbatim,
        //  padded to the new width.
        std::map<std::string, std::string> kept;
        {
            std::ifstream in(lawsDir / "summary.csv");
            std::string line;
            std::getline(in, line);   // header
            while (std::getline(in, line))
            {
                const auto c = line.find(',');
                if (c == std::string::npos) continue;
                std::string row = line;
                //  an old-width row (9 fields) gains four empty cells
                if (std::count(row.begin(), row.end(), ',') < 12) row += ",,,,";
                kept[line.substr(0, c)] = row;
            }
        }
        std::ofstream s(lawsDir / "summary.csv");
        s << lawSummaryHeader();
        for (const char* law : kLaws)
        {
            const auto it = registry().find(law);
            if (it != registry().end()) s << rowOf(it->second) << "\n";
            else if (kept.count(law))   s << kept[law] << "\n";
            else
            {
                LawDecision d;
                d.law = law; d.verdict = "NOT_JUDGED"; d.reason = reasonIfMissing;
                d.detail = "no decision was taken for this law in this run";
                s << rowOf(d) << "\n";
            }
        }
        if (verbosity >= 2)
        {
            std::cout << "  [laws] verdicts copied from the decisions taken:";
            for (const char* law : {"mass", "elements", "energy"})
            {
                const auto it = registry().find(law);
                if (it != registry().end())
                    std::cout << "  " << law << "=" << it->second.verdict;
            }
            std::cout << "  -> " << (lawsDir / "summary.csv").string() << "\n";
        }
    }
    catch (const std::exception& ex)
    {
        std::cout << "  [laws] the verdict rows could not be written: "
                  << ex.what() << "\n";
    }
}

std::string lawVerdictsJson()
{
    std::ostringstream o;
    o << "[";
    bool first = true;
    for (const char* law : kLaws)
    {
        const auto it = registry().find(law);
        if (it == registry().end()) continue;
        const LawDecision& d = it->second;
        if (!first) o << ",";
        first = false;
        o << "{\"law\":\"" << jesc(d.law) << "\",\"verdict\":\"" << jesc(d.verdict)
          << "\",\"severity\":\"" << jesc(d.severity.empty() ? defaultSeverity(d.law) : d.severity)
          << "\",\"value\":\"" << jesc(d.value) << "\",\"band\":\"" << jesc(d.band)
          << "\",\"scope\":\"" << jesc(d.scope) << "\",\"reason\":\"" << jesc(d.reason)
          << "\",\"detail\":\"" << jesc(d.detail) << "\",\"ref\":\"" << jesc(d.ref)
          << "\",\"binary\":\"" << jesc(d.binary) << "\"}";
    }
    o << "]";
    return o.str();
}

} // namespace reporting
} // namespace Choupo
