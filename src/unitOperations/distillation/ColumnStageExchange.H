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
    Choupo::columnStageExchange

Description
    WHAT A STAGE OF THE COLUMN EXCHANGES BESIDE ITS TRAFFIC (C1016).

    Two objects, kept apart on purpose:

      Declarations    what the case declares (`operation.stageHeat`): constant
                      during the solve.  The residual holds a const pointer to
                      it (ColumnEval::exchange); nullptr = nothing declared,
                      and every row is then the same double as without it.
      StageExchange   the record of ONE stage.  It is BUILT by the residual for
                      each trial, as a local: the finite-difference Jacobian
                      evaluates residuals on several threads, so a shared
                      record would be a data race.

    Today the record carries the heat Q [kW] only.  Later slices add the
    material a pumparound or a side stripper takes and returns.

    THE SIGNS AS CODED (ColumnResidual.cpp).  The rows are NOT written in one
    sense, so a term copied from one to another has the wrong sign:

      row                     where                        sense      Q enters
      component balance       componentBalance             out - in   -
      total balance           residualFullWith, g[+n]      out - in   -
      energy, stages 2..N-1   residualFullWith, g[+n+1]    in - out   + Q
      energy, stage 1         five variants by condenser   in - out   refused
      stage N                 the bottoms specification    (no energy row)  refused

    The interior energy row has two variants (with and without reflux shares);
    the term is added ONCE, after both.  A duty on stage 1 or on stage N is
    refused at read time (`read`), under every condenser type.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Dictionary.H"
#include "core/Types.H"

#include <cstddef>
#include <string>
#include <vector>

namespace Choupo::columnStageExchange {

//  One entry of `operation.stageHeat ( { name; stage; duty; utility; } ... )`.
struct StageDuty
{
    std::string name;            // names the KPIs Q_<name>_kW, T_<name> and the part
    std::size_t j = 0;           // 0-based stage
    scalar      duty_kW = 0.0;   // + heats the stage
    std::string utility;         // "" = the allocation picks one
};

struct Declarations
{
    std::vector<StageDuty> heat;
    bool empty() const { return heat.empty(); }
};

struct StageExchange
{
    scalar Q = 0.0;              // heat added to the stage [kW]
};

//  The record of every stage (size N) from the declarations, at a fraction
//  `scale` of the declared duties (1 = the declared column).
std::vector<StageExchange> record(const Declarations& d, scalar scale, std::size_t N);

//  THE ONE HOME of the heat the column takes beside its condenser and its
//  reboiler [kW]: the reboiler's closure reads it, and it is the sum of the
//  named duties the energy report reads as KPIs.
scalar otherDuties_kW(const Declarations& d);

std::string kpiOf(const StageDuty& s);       // Q_<name>_kW
std::string tempKpiOf(const StageDuty& s);   // T_<name>

//  Reads and checks `operation.stageHeat`.  `method` is the column's model
//  word: every model but the full MESH refuses the key by name (it has no
//  stage energy balance).  Absent key: empty declarations.
Declarations read(const DictPtr& dict, const std::string& method);

//  A FAILED SOLVE READ FOR A DRIED STAGE.  `V`, `L` are the flows at the last
//  fraction `s` of the declared duties that still solved, `V0`, `L0` those of
//  the same column with no stage duty.  When a flow has fallen to almost
//  nothing the sentence names the flow, its stage and the declared duty
//  nearest to it; otherwise it is empty.
std::string driedStage(const Declarations& d, scalar s,
                       const sVector& V0, const sVector& L0,
                       const sVector& V, const sVector& L);

} // namespace Choupo::columnStageExchange
