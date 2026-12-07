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
    Choupo::columnResidual

Description
    THE CMO RESIDUAL OF THE SIMULTANEOUS MESH AS A FREE FUNCTION (C566 S6a).

    `residualWith`, `stageKOnTrial` and `rateOnTrial` were lambdas inside
    DistillationColumn::solveSimultaneous; their bodies are moved here
    unchanged and read the state they captured through ColumnEval.
    S6b adds `residualFullWith`, the full MESH residual (state in FullEval).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "unitOperations/distillation/ColumnState.H"

#include <cstddef>
#include <vector>

namespace Choupo::columnResidual {

//  TWO LIQUIDS ON A STAGE (C538 P3a, `liquidPhases two;`): the stages in the split set carry
//  their lever-rule liquid I; the vapour leaves in equilibrium with it (K at x^I), while every
//  balance keeps the stage's OVERALL liquid x.  `nullptr` is every column's one-liquid path.
struct SplitCtx
{
    std::vector<char>             in;      // stage j is in the split set
    std::vector<sVector>          xI;      // liquid I of each split stage
    std::vector<sVector>          xII;
    std::vector<scalar>           beta;
};

//  K at a stage on a Newton trial; a refusal after the seed is priced is an InfeasibleTrial.
sVector stageKOnTrial(const columnState::ColumnEval& ev, scalar Tj, const sVector& xj);

//  The kinetic extent of a stage on a Newton trial (kmol/(kg s)).
scalar rateOnTrial(const columnState::ColumnEval& ev, const sVector& xj, scalar Tj);

//  A state with a negative mole fraction is not a state: refused as an InfeasibleTrial.
void requireFractions(const columnState::ColumnEval& ev, const sVector& xj);

//  The residual of the CMO MESH at the unknown vector `u`.
sVector residualWith(const columnState::ColumnEval& ev, const sVector& u,
                     const SplitCtx* sctx, bool lnXClosed = false);

//  The residual of the full MESH (Naphtali-Sandholm) at the unknown vector `w` (C566 S6b).
sVector residualFullWith(const columnState::FullEval& fe, const sVector& w,
                         const SplitCtx* sctx, bool lnXClosed = false);

} // namespace Choupo::columnResidual
