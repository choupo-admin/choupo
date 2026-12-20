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
    Can the heat of a heat wire flow?  One row per wire of `kind heat`
    (backlog C1008).  The per-unit second law cannot see this: each end is
    judged alone, at its own temperatures.

    The test is on the END TEMPERATURES of the giver and the taker:

        hot inlet  - cold outlet >= 0     (the hot end)
        hot outlet - cold inlet  >= 0     (the cold end)

    These are the two ends of a counter-current exchange, and they are
    necessary for EVERY arrangement: no giver can be cooled below the
    coldest point of the taker, and no taker can be heated above the hottest
    point of the giver.  So a wire that declares no arrangement is judged
    counter-current, and a crossing there VIOLATES whatever the arrangement.
    When only a co-current exchange would cross, the row holds and says so.
    `arrangement coCurrent;` on the wire asks for the co-current ends:
    hot inlet >= cold inlet and hot outlet >= cold outlet.

    Between the ends, the two temperatures are compared along the duty where
    each side is a pure fluid or keeps one phase (the plateau of a boiling
    fluid crosses first at its liquid end).  Elsewhere the row says the
    inside was not checked.

    The entropy made by the pair is printed beside, never judged: it stays
    positive with the temperatures already crossed at one end.

    Outcomes, files and severity are those of SecondLawLedger.H: an ALARM,
    the exit code never moves.  Numbers: reports/balances/heatWires.csv.
\*---------------------------------------------------------------------------*/

#pragma once

#include "SecondLawLedger.H"

#include <limits>
#include <map>
#include <string>
#include <vector>

namespace Choupo {
namespace reporting {

//  Two end temperatures closer than this are the same temperature [K].
inline constexpr scalar kHeatWireTolK = 0.01;

struct HeatWireRow
{
    static constexpr scalar none = std::numeric_limits<scalar>::quiet_NaN();
    std::string label;                // <unit>.<port>-><unit>
    std::string giver, taker;         // by the direction the heat flows
    std::string arrangement;          // counterCurrent | coCurrent
    bool        declared = false;
    std::string outcome = "NOT_JUDGED";
    std::string reason, detail;
    std::string inside;               // how the inside was judged
    scalar Q = 0.0;                   // kW, >= 0
    scalar hotIn = none, hotOut = none, coldIn = none, coldOut = none;   // K
    scalar approach = none;           // K, the smallest difference judged
    scalar Sgen = none;               // kW/K, the pair
    std::string SgenBasis;
};

//  `dS`: entropy change of the streams of each unit the ledger priced [kW/K].
std::vector<HeatWireRow> judgeHeatWires(const ReportContext& ctx,
                                        const std::vector<SecondLawUnit>& units,
                                        const std::map<std::string, scalar>& dS);

void writeHeatWires(const std::filesystem::path& file,
                    const std::vector<HeatWireRow>& rows);

} // namespace reporting
} // namespace Choupo
