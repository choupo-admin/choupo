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
sVector stageKOnTrial(const columnState::ColumnEval& ev, std::size_t j, scalar Tj, const sVector& xj);

//  The kinetic extent of a stage on a Newton trial (kmol/(kg s)).
scalar rateOnTrial(const columnState::ColumnEval& ev, const sVector& xj, scalar Tj);

//  A state with a negative mole fraction is not a state: refused as an InfeasibleTrial.
void requireFractions(const columnState::ColumnEval& ev, const sVector& xj);

//  ONE HOME EACH (C566 S6c).  Both residuals call these; the arithmetic keeps the order the two
//  forms always had, so every residual is the same double as before.
//
//  The stage component balance (before the caller's balanceScale).  `L`, `V` are the stage
//  liquid and vapour flows of the residual in hand (CMO traffic, or the full MESH unknowns);
//  `Dist` the distillate flow, `Lbot` the liquid leaving the reboiler (the CMO's B, the full
//  MESH's L_N); `xReflux` the decanter's reflux composition (nullptr: no decanter) with
//  `RtD` = R D; `gen` applies the reaction generation nu_i xi_j (CMO: the stage has an extent
//  unknown; full MESH: xi_j != 0).  `refluxShare` (C587 S-B3a1; nullptr = the reflux returns
//  to stage 1, today's rows bit for bit): the share c_j of R D, in the composition y_1 of the
//  vapour the total condenser condenses, that enters stage j; stage 1 keeps c_1 of it.
scalar componentBalance(std::size_t j, std::size_t N, std::size_t i,
                        const sVector& L, const sVector& V, scalar Dist, scalar Lbot,
                        const sVector& Udraw, const sVector& Wdraw,
                        const sVector& Ffeed, const std::vector<sVector>& zfeed,
                        const std::vector<sVector>& x, const std::vector<sVector>& y,
                        scalar RtD, const sVector* xReflux,
                        bool gen, scalar nuI, scalar xi,
                        const sVector* refluxShare = nullptr);

//  The molar extent of a stage in force [kmol/s]: 0 when the reaction is not `active` or the
//  stage has no extent (`ext` < 0); kinetic: rate x catalyst mass x continuation; equilibrium:
//  the unknown `unk[base + ext]`.
scalar extentOf(const columnState::ColumnEval& ev, bool active, int ext,
                const sVector& xj, scalar Tj, const sVector& unk, std::size_t base);

//  The chemical-equilibrium row of a reactive stage:
//  sum_i nu_i ln(gamma_i x_i) - ln K_a(T) - (1 - s) lnOffset.
//  `boxed`: the bounded Newton's contract, gamma x <= 0 is a refused trial (C245 slice 2);
//  otherwise it is clamped at 1e-300 (the legacy Newton and the full MESH).  `lnXClosed`:
//  ln x_i is the closed-form part (C545), only gamma_i is logged here.  `who` names the
//  residual in the refusal.
scalar reactionEquilibriumRow(const columnState::ColumnEval& ev, scalar Tj, const sVector& xj,
                              scalar s, scalar lnOffset, bool boxed, bool lnXClosed,
                              const char* who);

//  The residual of the CMO MESH at the unknown vector `u`.  `yGiven` (C603 S3): the
//  stages' vapour handed in (already through the Murphree map); the K-values and the map
//  are then skipped and every row is priced on it.  nullptr: the residual as always.
sVector residualWith(const columnState::ColumnEval& ev, const sVector& u,
                     const SplitCtx* sctx, bool lnXClosed = false,
                     const std::vector<sVector>* yGiven = nullptr);

//  The residual of the full MESH (Naphtali-Sandholm) at the unknown vector `w` (C566 S6b).
//  `yGiven` as above.
sVector residualFullWith(const columnState::FullEval& fe, const sVector& w,
                         const SplitCtx* sctx, bool lnXClosed = false,
                         const std::vector<sVector>* yGiven = nullptr);

//  C603 S3: stage j's equilibrium vapour y*_j = K_j(T_j, x_j) x_j on its own block of the
//  unknowns, the stage-local part of the residual (no split context, no Murphree map).
//  The same calls, in the same order, as the residual's own loop.
sVector stageVapourStar(const columnState::ColumnEval& ev, const sVector& u, std::size_t j);
sVector stageVapourStarFull(const columnState::FullEval& fe, const sVector& w, std::size_t j);

} // namespace Choupo::columnResidual
