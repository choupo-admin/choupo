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
    LawVerdicts -- the balance verdicts each binary ALREADY ACTS ON, written by
    ONE writer (C736 S0).

    A report that takes a conservation decision (a band, a scope, an alarm)
    stamps that decision here as a `LawDecision`; it never judges a second
    time and the writer never judges at all: it COPIES.  The writer runs after
    the report chain and after the driver's own `conservationBroken`, and
    writes the `mass`, `elements` and `energy` rows of
    `<reports>/laws/summary.csv` (the second-law ledger keeps its `secondLaw`
    and `exergy` rows; a row nobody judged is NOT_JUDGED with its OWN reason).

    Verdict words:  HOLDS | VIOLATES (severity GROSS fails the run, ALARM does
    not) | NOT_JUDGED (with a reason) | NOT_APPLICABLE | PARTIAL | CREDITED
    (a model-boundary step explains the residual) | KNOWN_OPEN (a pinned open
    closure, read from etc/knownOpenEnergyClosure.txt).

    The same function serves choupoSolve, choupoBatch and DynamicDriver; the
    result JSON carries the same rows as a `verdicts` array.
*/

#include "core/Types.H"

#include <filesystem>
#include <map>
#include <string>
#include <vector>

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

//  An energy residual that is a pinned open debt reads KNOWN_OPEN, not a fresh
//  violation: the list is etc/knownOpenEnergyClosure.txt (CHOUPO_HOME), the
//  case's path ending with one of its lines.
bool energyClosureKnownOpen(const std::filesystem::path& caseDir);

//  Write the mass/elements/energy rows of `<lawsDir>/summary.csv` from the
//  registry, keeping a secondLaw / exergy row already there (a law with no
//  decision and no row is NOT_JUDGED, reason `reasonIfMissing`).  Writes
//  nothing when the registry is empty.  Never throws.
void writeLawVerdicts(const std::filesystem::path& lawsDir,
                      const std::string& reasonIfMissing = "NO_REPORT",
                      int verbosity = 2);

//  The registry as a JSON array (the result's `verdicts`), "[]" when empty.
std::string lawVerdictsJson();

//  CSV helper shared with the ledger: the header every summary.csv carries.
const char* lawSummaryHeader();

} // namespace reporting
} // namespace Choupo
