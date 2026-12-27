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
-------------------------------------------------------------------------------
Namespace
    Choupo::reliefTable

Description
    EVERY CAUSE OF THE FAMILY, ON PAPER (C645).  A relief valve is sized on
    the causes its case declares, and the cause left off the list is the one
    that fails.  This completes the declared list with a row for every other
    word of the family and says what each is:

      notCredible     the case ruled it out, with its reason (`notCredible
                      ( { scenario <word>; reason "..."; } );`);
      NOT DECLARED    nobody said anything about it, with the facts of the
                      run that bear on it -- an inlet above the design
                      pressure, a condenser duty, an exchanger;
      does not apply  its load equation cannot be written for this unit: no
                      condenser duty, no exchanger, no reaction in the run.

    A fact of the run decides, never an opinion about the item; and no row
    here is an advisory: which causes are credible is the designer's judgement.

    The rows are kept on the item (`ReliefService::absent`), printed as a table
    in the log, written on the item's sheet and in
    `reports/equipment/reliefScenarios.csv` (io/ReliefScenarioWriter).
\*---------------------------------------------------------------------------*/

#pragma once

#include "ReliefScenarios.H"

#include <string>
#include <vector>

namespace Choupo {
namespace reliefTable {

//  The words of the family, in the order the table lists them.
const std::vector<std::string>& family();

//  The words a case declares in place of a computed row; refuses an unknown
//  word, a missing reason and a cause both declared and ruled out.
void complete(const reliefScenario::Context& c, ReliefService& r);

void print(const EquipmentSizing& valve, const std::string& unitName);

} // namespace reliefTable
} // namespace Choupo
