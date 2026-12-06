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
    Choupo::views::ternary

Description
    THE TERNARY DIAGRAM OF A PROCESS CASE (DEV.md 4c C542, slice 1).  A steady
    case may ASK, in `system/postDict`, to see the triangle of three of its
    components: the residue curves of the package the columns priced with, the
    singular points (pure components and azeotropes) with their type, each
    named column's liquid stage profile as a path, and the lever lines of the
    column's feed, distillate and bottoms:

        ternary
        (
            {
                name          ethanolWaterGlycol;          // a word: names the files
                components    ( ethanol water ethyleneGlycol );   // corners: top, left, right
                pressure      1.01325 bar;                 // default: the first unit's distillate P
                units         ( extractiveColumn );        // columns whose path is drawn
                residueCurves on;                          // on | off
                grid          24;                          // optional: nodes per edge
                seeds         10;                          // optional: curve seeds per edge
            }
        );

    It EXPANDS into ordinary views (views::Reader::addViews) over tables this
    file publishes under `ternary:<name>` (postProcessing/ternary_<name>/):
    no new chart type.  A case without the key is untouched, byte for byte.

    THE FIELD.  The case's OWN package (never a second model): at every node
    of a triangular grid the bubble temperature and the equilibrium vapour
    y*(x).  THE CURVES: dx/dxi = x - y*(x), RK4 on a normalised step of
    0.25/grid, y* interpolated linearly between the nodes -- the arithmetic of
    gui/src/case/residueCurves.ts, so the two tools draw one curve for one
    field.  THE SINGULAR POINTS: the pure vertices, each binary azeotrope
    (sign change of y_a - x_a along an edge, then bisected on the package
    itself), each interior zero (Newton on the package), typed by the boiling
    temperatures on a ring around the point (a second reading from the
    eigenvalues of d(x - y*)/dx is printed beside it).

    REFUSED BY NAME: a binary case (use `profile` or `calibration txy`),
    more than three components (no projection rule in v1), a unit that is not
    a distillationColumn, `boundaries` and `decanter` (not built: slices S2
    and S4), an unknown key.

    ONE OR TWO LIQUIDS (C627).  `units` is optional: a request without it
    declares `pressure` and draws the map alone (no path, lever line, closure).
    A package whose liquid has an activity model is tested at every node's
    one-liquid bubble point (Michelsen tangent-plane test).  When the package
    declares two liquid phases an unstable node is solved as the HETEROGENEOUS
    bubble point (the package's liquid-liquid flash inside a secant on T; one
    vapour over two liquids) and the curve stays dx/dxi = x - y* on the
    OVERALL liquid; the publication gains the tables `liquids`, `binodal`
    (the boiling envelope) and `tielines`, and a two-liquid singular point is
    typed by the eigenvalues (T is flat along a tie line).  A one-liquid
    package with unstable nodes is announced in a WARNING and drawn as one
    liquid.  A node of a two-liquid package for which no stable PAIR exists
    (a third liquid, or a failed flash) is LEFT OUT of the field: curves stop
    there, the map marks it (table `nopair`) and a WARNING counts it.  A
    marginal tangent-plane verdict is one liquid.
    Theory Guide, sec:ternary-heterogeneous.

    SCOPE OF v1: the case-level package (a unit's own `thermo {}` is not read);
    the stage profile is the one-liquid VLE profile the column solved.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "postProcessing/views/Views.H"
#include "result/SimulationResult.H"

#include <string>
#include <vector>

namespace Choupo {
namespace views {
namespace ternary {

struct Request
{
    std::string name;
    std::vector<std::string> comps;   // exactly three
    scalar P = -1.0;                  // Pa; < 0 = the first unit's P
    std::vector<std::string> units;   // columns whose stage profile is drawn
    bool curves = true;
    int grid = 24;
    int seeds = 10;
};

//  Read the `ternary ( ... )` list BEFORE the solve: a typo costs no run.
std::vector<Request> parse(const DictPtr& postDict);

//  The views the requests expand into, in the views grammar.  With `pubs` (the
//  run's publications) a request whose publication holds the two-liquid tables
//  (C627) gains the binodal and tie-line series and tables; a request that names
//  no unit has no closure view.
std::vector<DictPtr> expandedViews(const std::vector<Request>& reqs,
                                   const std::vector<Publication>* pubs = nullptr);

//  Evaluate the field, curves, singular points, paths and lever lines, print
//  the block, and append the publication `ternary:<name>` to `pubs`.
//  When `reader` is given the expanded views are added to it here, AFTER the
//  publication exists (the two-liquid series are known only then).
void publish(const std::vector<Request>& reqs, const SimulationResult& result,
             std::vector<Publication>& pubs, int verbosity, Reader* reader = nullptr);

} // namespace ternary
} // namespace views
} // namespace Choupo
