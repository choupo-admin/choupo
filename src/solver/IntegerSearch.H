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
    Choupo::solver

Description
    Search over the INTEGER variables of a mixed problem

        minimise  f(z, x)   z integer in a box,  x continuous

    where the caller solves the continuous subproblem x*(z) of one z.  An
    integer of a flowsheet (stages, a feed stage, a number of modules) has no
    value between two whole numbers: the unit cannot be simulated at 12.5
    stages.  So nothing is relaxed here, and neither branch-and-bound nor
    outer approximation, which need the relaxation, applies.

    exhaustive     every z of the box.
    neighbourhood  a compass search on the integer lattice from each start:
                   around the incumbent every z +- s_j e_j is solved (a whole
                   block at once, so it may run in parallel) and the best one
                   taken; with no improvement the steps s_j halve.  At steps of
                   1 the neighbours that change TWO integers by one are solved
                   too; with no improvement there the start ends.  A z is
                   solved once.

    WHAT IS PROVED.  exhaustive: no other z of the box is better, given the
    subproblem solutions.  neighbourhood: no z that differs from the answer by
    one in one or two integers is better, given the same.  Neither is a global
    optimum of a nonconvex problem, because the subproblem solver is local; a
    neighbour whose subproblem failed is counted as UNKNOWN, never as worse.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <functional>
#include <string>
#include <vector>

namespace Choupo {
namespace solver {

using IntVector = std::vector<long>;

//  The answer of one subproblem.
struct IntegerTrial
{
    enum class Status { Solved,      // converged and feasible: f is comparable
                        Infeasible,  // a state, but not a feasible converged one
                        Failed };    // no state at all
    IntVector   z;
    Status      status    = Status::Failed;
    scalar      f         = 0.0;
    scalar      violation = 0.0;     // of the constraints; orders Infeasible ones
    sVector     x;                   // the continuous solution
};

//  Solves the subproblems of `zs`, in that order; `warmX` is the continuous
//  solution of the point they were reached from (empty: none).
using IntegerBlock = std::function<std::vector<IntegerTrial>(
    const std::vector<IntVector>& zs, const sVector& warmX)>;

struct IntegerSearchOptions
{
    enum class Mode { Auto, Exhaustive, Neighbourhood };
    Mode mode           = Mode::Auto;
    long enumerateUpTo  = 50;        // Auto: exhaustive up to this many z
    int  maxSubproblems = 200;
    int  starts         = 3;         // the caller's start, then Halton points
    //  Called after every block: the trials, why they were solved, the incumbent.
    std::function<void(const std::vector<IntegerTrial>&, const std::string&,
                       const IntegerTrial*)> onBlock;
};

struct IntegerSearchResult
{
    bool         found      = false;   // a Solved trial exists
    bool         exhaustive = false;
    bool         complete   = false;   // not stopped by the budget
    IntegerTrial best;
    double       combinations = 0.0;
    int          subproblems  = 0;
    int          unknown      = 0;     // Failed trials the claim rests beside
    std::vector<IntegerTrial> trials;  // every one, in the order solved
    std::string  reason;
};

IntegerSearchResult integerSearch(const IntegerBlock& solve, const IntVector& start,
                                  const IntVector& lo, const IntVector& hi,
                                  const IntegerSearchOptions& opts);

} // namespace solver
} // namespace Choupo
