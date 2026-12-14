/* Copyright (C) 2026 Vítor Geraldes */
/*  SPDX-License-Identifier: GPL-3.0-or-later
    Part of Choupo (GPL-3.0-or-later); see NOTICE and AUTHORS.

    SideBySide -- C698 S5 (design 4.5).  Where a state is priced by `pitzerHMW`
    AND every major pair has a Bromley value, ONE table: pair, gamma(+-) of
    each family on the SAME speciated state, the difference, and the water
    activity of each.  The Pitzer number stays the reference; Bromley is the
    engineering family read beside it.

      * WARNING when the two differ by more than 25 % on a pair carrying more
        than 1 % of the ionic strength ("the two families disagree beyond the
        engineering family's stated band");
      * a sentence when T is not 25 C and a major pair's Pitzer record does not
        reach that T (no temperature terms, or T outside the window they were
        fitted for): Bromley is then the only one of the two with a stated T
        rule (Bromley 1973, eq. 33).

    ONE home: `speciate`, `scalingScan` and any unit report call
    reportSideBySide() and print THAT table.  Computed once per reported
    state, never inside an iteration.  OPT-IN: the operation says
    `compareWith bromley;` -- reading the Bromley records is a consumption a
    sealed or pinned case must declare (its manifest pins them), so a case
    that did not ask never reads them.  Nothing is printed when the active model
    is not pitzerHMW or when a major pair has no Bromley value.  Changes no
    number of the run.  */

#pragma once

#include "thermo/electrolyte/SpeciationSolver.H"

#include <iosfwd>
#include <string>
#include <vector>

namespace Choupo {
namespace electrolyte {

struct SideBySideRow
{
    std::string pair;          // "Na-Cl"
    double share    = 0.0;     // fraction of the ionic strength carried by the pair
    double gPitzer  = 1.0;     // gamma(+-), mixture, Pitzer HMW
    double gBromley = 1.0;     // gamma(+-), mixture, Bromley
    double diffPct  = 0.0;     // 100 (gB - gP)/gP
    bool   fitted   = true;    // Bromley B is a fitted salt value (else eq. 14)
    bool   warn     = false;
};

struct SideBySide
{
    bool   available = false;
    double T = 298.15, I = 0.0;
    double awPitzer = 1.0, awBromley = 1.0;
    std::vector<SideBySideRow> rows;     // pairs above 1 % of I, by share
    std::vector<std::string>   tNotes;   // the T-slot sentences (one per pair)
};

SideBySide compareFamilies(const SpeciationSolver& solver,
                           const SpeciationResult& res, double T);

//  Compute and print (to std::cout) when verbosity >= 2; returns the table.
SideBySide reportSideBySide(const SpeciationSolver& solver,
                            const SpeciationResult& res, double T,
                            int verbosity, const std::string& family = "bromley");

} // namespace electrolyte
} // namespace Choupo
