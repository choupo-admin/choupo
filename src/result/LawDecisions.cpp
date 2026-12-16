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

#include "result/LawDecisions.H"

#include <map>
#include <sstream>

namespace Choupo {
namespace reporting {

namespace {

std::map<std::string, LawDecision>& registry()
{
    static std::map<std::string, LawDecision> r;
    return r;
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

} // namespace

std::string defaultSeverity(const std::string& law)
{
    return (law == "mass" || law == "elements") ? "GROSS" : "ALARM";
}


void recordLawDecision(LawDecision d)
{
    if (d.ref.empty()) d.ref = "laws/summary.csv#" + d.law;
    registry()[d.law] = std::move(d);
}

void clearLawDecisions() { registry().clear(); }

const std::map<std::string, LawDecision>& lawDecisions() { return registry(); }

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
