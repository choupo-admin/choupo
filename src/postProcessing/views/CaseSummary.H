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
Namespace
    Choupo::summary

Description
    THE CASE SUMMARY (C736 S2a): the `summary` block of the result JSON and
    reports/summary/summary.json.  It is built LAST, from objects the run
    already made, and computes no physics: every number is a COPY of the
    published original its `ref` names (a stream key, a unit KPI, a props
    diagnostic, the boundary ledger), the verdicts are the LawDecisions the
    reports took (result/LawDecisions.H), the flags fold what the run already
    said.  `check_one_number` arm (d) proves the copies.

    WHICH NUMBERS (design section 2.2): (1) the `summary { headline ( ... ); }`
    block of postDict / propsDict -- POINTERS in the words of `views`
    (stream | unitOp | op, key, unit), at most 4; (2) the units' own
    headline() pointers, resolved by views::resolveHeadlines; (3) fixed rules:
    each product stream's mass flow and dominant mass fraction, then the
    boundary heat and work.  The first four go to `headline`, the rest to
    `more`; nothing is dropped.  A pointer a failed run did not publish is
    kept as state NOT_PUBLISHED with its reason.

    ONE FORMATTER: `display.text` is made here, once; the log and the GUI
    print it as it stands.  THE SENTENCE has slots {name} and refuses a
    NUMERIC TOKEN outside a slot (CO2, H2, C4, 1-butene pass; "stage 37",
    "7 bar", "-0.5", "1e-3" do not).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "postProcessing/views/Views.H"
#include "result/SimulationResult.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {
namespace summary {

//  A fresh id for THIS run (UTC time and process id); stamped in the summary
//  and printed in the log header so a reader can tell a stale summary.
std::string newRunId();

//  The words of an item's display: value in the author's unit, significant
//  figures by kind of quantity.  `unit` is "" for a bare number.
std::string formatDisplay(double value, const std::string& unit);

//  Refuses a numeric token outside a {slot}; throws std::runtime_error naming
//  the token.  Used on every sentence a case authors.
void checkSentence(const std::string& sentence, const std::string& where);

//  One word of a flag the driver adds (refusals, UNVERIFIED data ...).
struct Flag { std::string level; std::string text; std::string ref; };

struct SteadyInput
{
    const SimulationResult& result;
    DictPtr                 postDict;       // may be null
    std::string             description;
    std::string             runId;
    std::string             driver = "direct";
    std::string             failure = "";   // the engine's last ERROR line
    bool                    verdictsOnly = false;   // sweep / fit
    std::string             verdictsOnlyReason = "";
    //  when true a case pointer that names nothing published is refused (a
    //  converged direct pass); otherwise it is kept as NOT_PUBLISHED
    bool                    refuseUnpublished = true;
    //  receives the log form of the block (the sentence, each item with its
    //  display.text and ref, the flags): the log prints what the JSON holds
    std::string*            logOut = nullptr;
};

//  The block as a JSON object (no marker, no trailing newline).
std::string buildSteady(const SteadyInput& in);

struct PropsInput
{
    DictPtr                                propsDict;
    std::string                            description;
    std::string                            runId;
    std::string                            variant;        // "" = the base run
    std::string                            failure;
    bool                                   converged = true;
    bool                                   refuseUnpublished = true;
    std::string*                           logOut = nullptr;
    std::vector<views::Publication>        publications;   // the operations'
    //  each operation's headline diagnostics, in the order the case runs them
    std::vector<std::pair<std::string, std::vector<std::string>>> headlines;
    std::map<std::string, std::string>     opLabels;       // op -> its type word
};
std::string buildProps(const PropsInput& in);

//  Writes reports/summary/summary.json (and returns its path) under `dir`.
std::string writeFile(const std::string& dir, const std::string& json);

} // namespace summary
} // namespace Choupo
