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
    Choupo::ReliefScenarioWriter

Description
    Writes `reports/equipment/reliefScenarios.csv`: one row per relief valve
    and cause of overpressure, the causes the case did not declare included
    (`postProcessing/sizing/ReliefTable`), so a cause left off is on paper.
    Written after the equipment list, which rebuilds the directory whole, and
    only when the run sized a relief valve.
\*---------------------------------------------------------------------------*/

#pragma once

#include "result/SimulationResult.H"

#include <cstddef>
#include <string>

namespace Choupo {
namespace ReliefScenarioWriter {

//  Returns the number of rows written.
std::size_t write(const std::string&      caseRoot,
                  const SimulationResult& result,
                  int                     verbosity);

} // namespace ReliefScenarioWriter
} // namespace Choupo
