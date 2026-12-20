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
    Choupo::reporting  (SecondLawLedger)

Description
    The second law of every steady run (backlog C532 slice 1; design
    docs/design/laws-of-every-run.md sec. 2-5b).  Written by the energy
    balance report, which already holds each unit's streams, its declared
    energy items and the model-boundary verdict.

    Per unit, with every stream of the unit counted as MATERIAL (a utility
    medium too):

        S_gen = sum(F s)_out - sum(F s)_in - sum_k Q_k / T_k

    s from the package (`ThermoPackage::S_stream_formation`, each phase of
    a two-phase stream at its own composition); Q_k the unit's HEAT items
    (work carries no entropy).  The source temperature of a bare duty is
    not declared by a case, so each heat is taken at the STREAM temperature
    that favours the unit: a heat received at the hottest stream of the
    unit, a heat rejected at the coldest.  A real source is hotter and a
    real sink colder, so the S_gen printed is a LOWER BOUND and a negative
    value of it is a definite violation.  A unit that declares no heat item
    has the heat its first law implies (dH - W) taken the same way, and
    the row says so (`heat_basis`).

    Three outcomes, never two: HOLDS, VIOLATES, NOT_JUDGED with its reason
    by name.  Severity ALARM: printed and counted; the exit code and the
    convergence flag are never touched here.

    Files:
      reports/balances/entropyBalance_byUnit.csv (+ entropyBalance.meta)
      reports/balances/exergyBalance_byUnit.csv  (+ exergyBalance.meta)
      reports/laws/summary.csv, reports/laws/units.csv
      reports/balances/heatWires.csv (only with a heat wire: HeatWireLedger.H)

    A run the ledger cannot reach writes summary.csv all the same, every
    law NOT_JUDGED with the run-level reason (`writeLawsNotJudged`).
\*---------------------------------------------------------------------------*/

#pragma once

#include "Report.H"
#include "streams/ProcessStream.H"

#include <filesystem>
#include <string>
#include <vector>

namespace Choupo {
namespace reporting {

struct SecondLawUnit
{
    std::string name;
    std::string type;
    std::string sector;               // empty at the plant root
    int         kind = 0;             // 0 priced, 1 no elements-datum H, 2 no process stream
    bool        internalExchanger = false;
    std::string boundaryStatus;       // model-boundary ledger status ("" or "none": no boundary)
    std::vector<std::string>          inNames, outNames;
    std::vector<const ProcessStream*> ins, outs;
};

struct SecondLawCounts
{
    int holds = 0, violates = 0, notJudged = 0;
};

//  Relative tolerance on the unit's entropy THROUGHPUT, sum|F s| + R sum F
//  (the second term keeps the scale finite where s crosses zero on the
//  formation datum).  1e-5 is the noise a unit converged to 1e-6 in its own
//  balance leaves in a difference of entropy flows.
inline constexpr scalar kSecondLawRelTol = 1.0e-5;

SecondLawCounts writeSecondLaw(const ReportContext& ctx,
                               const std::filesystem::path& balancesDir,
                               const std::vector<SecondLawUnit>& units,
                               scalar T0_K);

//  A LAW THAT CANNOT BE JUDGED SAYS SO (C532 slice 2).  A run in which the
//  ledger above never ran -- a sweep with no representative pass, a pass
//  that did not converge, a case with nothing to simulate, an energy
//  balance that is disabled or failed -- still writes
//  `<reportsDir>/laws/summary.csv`: every law NOT_JUDGED, with the reason
//  by name and one sentence of detail.  Never throws.
//
//  `lawsDirFor` is the one rule for where that file lives (the same answer
//  ReportContext::outDir("laws", "laws") gives a report).
std::filesystem::path lawsDirFor(const std::filesystem::path& caseDir,
                                 bool postProcessingLayout, int instant);

void writeLawsNotJudged(const std::filesystem::path& lawsDir,
                        const std::string& reason,
                        const std::string& detail,
                        int verbosity = 2);

} // namespace reporting
} // namespace Choupo
