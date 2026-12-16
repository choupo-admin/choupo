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

#pragma once
/*
    LawDecisions -- the DATA of the balance verdicts (C736 S0): the decision
    record, the registry of this run and its JSON form.  It lives in `result`
    because the result emitter reads it; the reports that take the decisions
    and the writer of laws/summary.csv (reporting/LawVerdicts.H) sit above it
    and fill it.  The namespace stays `reporting` for the callers' sake.
*/

#include <map>
#include <string>

namespace Choupo {
namespace reporting {

struct LawDecision
{
    std::string law;       // mass | elements | energy | secondLaw | exergy
    std::string verdict;   // the words above
    std::string severity;  // GROSS | ALARM
    std::string value;     // the number the decision read, as printed
    std::string band;      // the band it was held to
    std::string scope;     // what it was judged over
    std::string reason;    // NAME of a reason (NOT_JUDGED, NOT_APPLICABLE, PARTIAL ...)
    std::string detail;    // one sentence
    std::string ref;       // laws/summary.csv#<law>
    std::string binary;    // choupoSolve | choupoBatch | DynamicDriver
    int nHolds = -1, nViolates = -1, nNotJudged = -1;  // per-unit counts, -1 = none
};

//  The decision registry of THIS run (latest stamp of a law wins).
void recordLawDecision(LawDecision d);
void clearLawDecisions();
const std::map<std::string, LawDecision>& lawDecisions();

//  Default severity of a law (mass, elements GROSS; others ALARM).
std::string defaultSeverity(const std::string& law);

//  The registry as a JSON array (the result's `verdicts`), "[]" when empty.
std::string lawVerdictsJson();

} // namespace reporting
} // namespace Choupo
