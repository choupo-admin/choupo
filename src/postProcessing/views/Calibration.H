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
    Choupo::views::calibration

Description
    THE CALIBRATION EVIDENCE OF A PROCESS CASE (DEV.md 4c C541).  A steady
    case may ASK, in `system/postDict`, to see the measured datasets that
    calibrate the thermophysical pair its units price with, drawn beside the
    model's own curve, with the deviations:

        calibration
        (
            {
                name   methanolWater;                     // a word: names the files
                unitOp flash;                             // a unit of the run: the folder
                pair   ( methanol water );                // order-free
                kind   txy;                               // txy | xy
                data   ( "constant/experiments/<f>.dat" );  // IN the case
            }
        );

    It EXPANDS into ordinary views (views::Reader::addViews) over tables this
    file publishes on the named unit -- no new chart type, no GUI drawing code.
    A case without the key is untouched, byte for byte.

    THE RESIDUAL.  The model is the case's own package (the one every unit of
    the case prices with), asked AT EACH MEASURED POINT: the bubble
    temperature at that point's own liquid composition and that point's own
    pressure (the dataset's `P` column, else its declared `pressure`) --
    never at the unit's pressure, never read off a grid.  The same definition
    as the Property Explorer's evidence view (evidence01_methanol_water_points).
    A deviation is information: it never fails the run.  A missing file, a
    pair not in the package, a dataset with no citation is refused by name.

    SCOPE OF v1: the case-level package (a unit's own variant is not read),
    binary pairs, txy and xy.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "postProcessing/views/Views.H"
#include "result/SimulationResult.H"

#include <string>
#include <vector>

namespace Choupo {
namespace views {
namespace calibration {

struct Request
{
    std::string name;
    std::string unitOp;
    std::string c1, c2;
    std::string kind;                 // txy | xy
    std::vector<std::string> data;    // dataset paths, relative to the case
};

//  Read and hold the `calibration ( ... )` list of the postDict BEFORE the
//  solve: a key nothing reads, a missing dataset file, a bad kind are refused
//  here, so a typo costs no run.
std::vector<Request> parse(const DictPtr& postDict);

//  The views the requests expand into, in the views grammar.
std::vector<DictPtr> expandedViews(const std::vector<Request>& reqs);

//  Evaluate the model at every measured point, print the evidence block, and
//  append the tables the views draw to the publication of each request's unit
//  (`unit:<unitOp>`, which must exist in `pubs`).
void publish(const std::vector<Request>& reqs, const SimulationResult& result,
             std::vector<Publication>& pubs, int verbosity);

} // namespace calibration
} // namespace views
} // namespace Choupo
