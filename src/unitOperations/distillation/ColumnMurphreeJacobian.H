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
    Choupo::columnMurphree

Description
    THE MESH JACOBIAN OF A COLUMN WITH A MURPHREE EFFICIENCY, BY THE CHAIN
    RULE (C603 S3).

    With E_MV the tray vapour is y_j = E_j y*_j + (1 - E_j) y_{j+1} (y*_j =
    K_j(T_j, x_j) x_j; the reboiler and any stage above `jTop` keep y = y*;
    E_j per tray since C734 S2), so y_j depends on EVERY stage below j:
    dy_j/du_k = c(j,k) dy*_k/du_k for k >= j, with
    c(j,k) = [prod_{m=j}^{k-1} (1 - E_m)] E_k (E_k read as 1 on the reboiler).  The Jacobian of the residual F(u) = H(u, y(u)) is
    therefore dense in the upper (below-the-tray) triangle and no colouring of
    F itself is exact.  Its FACTORS are sparse:

        dF/du = H_u + H_y  M  Y*_u

      * Y*_u  block-diagonal (y*_k reads stage k only): bs coloured probes,
              every stage perturbed at once, each stage's K priced once a probe;
      * H_u   block-tridiagonal (with y held, the rows of stage j read stages
              j-1, j, j+1): 3 bs coloured probes;
      * H_y   rows of stage j read y_{j-1}, y_j, y_{j+1} (the balances and
              enthalpies read y_j and y_{j+1}; the third colour is room, not a
              claim): 3 n coloured probes, with no K-value priced;
      * M     the Murphree map's own derivative, in closed form (it is linear).

    Central differences with the Newton's own step rule (typX, the box's
    one-sided probes); the y probes are central at fdStep max(|y|, 1).
    H is NOT smooth in y at y_i = 0: the vapour's ideal-gas enthalpy prices an
    entry y_i <= 0 at nothing (ThermoPackage.cpp:1912), and with E > 1 the
    map's (1 - E) < 0 drives a trace component's vapour across zero within a
    single probe.  H_y is therefore kept as its two side slopes (exact for a
    branch linear in y_i, as the ideal-gas term is), and each contribution is
    priced by the displacement the composite's own difference gives y_{l,i}
    (c(l,k) dy*_k/du h_u): the side of y_{l,i} when it does not reach zero,
    the secant across the kink when it does -- what the dense difference
    itself computes.  The
    product is exact in STRUCTURE (no entry dropped): it differs from the dense
    finite-difference Jacobian by difference error only, measured by the
    solver's first-iteration audit (NDResult::analyticMismatch), by
    CHOUPO_MURPHREE_AUDIT=1 (auditWorst below) and by
    test/murphree_jacobian_check.cpp (case 4 is the kink).  The residual itself is untouched.
\*---------------------------------------------------------------------------*/

#ifndef CHOUPO_COLUMN_MURPHREE_JACOBIAN_H
#define CHOUPO_COLUMN_MURPHREE_JACOBIAN_H

#include "core/Types.H"

#include <atomic>
#include <cstddef>
#include <functional>
#include <iosfwd>
#include <vector>

namespace Choupo::columnMurphree {

struct ChainProblem
{
    std::size_t N  = 0;     // stages
    std::size_t bs = 0;     // unknowns per stage (the system is N*bs, no tail)
    std::size_t n  = 0;     // components (entries of y per stage)
    //  the Murphree vapour efficiency PER STAGE (C734 S2), size N: E[k] is read on the trays
    //  the map covers (jTop <= k <= N-2); the reboiler (k = N-1) and the stages above jTop
    //  keep y = y* whatever their entry holds.  A uniform vector is today's scalar E, bit
    //  for bit (the powers (1-E)^{k-l} are the running product, same order).
    sVector     E;
    std::size_t jTop = 0;   // first stage the map applies to (stages above keep y*)
    //  y*_k from stage k's block alone.
    std::function<sVector(const sVector&, std::size_t)> yStarStage;
    //  the residual with the stages' vapour handed in (already through the map).
    std::function<sVector(const sVector&, const std::vector<sVector>&)> rowsGivenY;
    //  the Newton's step rule (empty vectors: the legacy rule h = h0 max(|u|, 1))
    scalar         h0 = 1.0e-7;
    const sVector* typX  = nullptr;
    const sVector* lower = nullptr;
    const sVector* upper = nullptr;
};

//- The Murphree map y = M(y*), as the residual applies it: y_j = y_{j+1} + E_j (y*_j - y_{j+1})
//  for jTop <= j <= N-2, from the bottom up.  E has one entry per stage (E.size() == y.size()).
void applyMap(std::vector<sVector>& y, const sVector& E, std::size_t jTop);

//- Fill J (N bs x N bs, assigned here) at u.  `sweeps`, if given, counts the
//  probes: [0] stage-vapour sweeps (all stages' K once), [1] rowsGivenY calls.
void jacobian(const ChainProblem& p, const sVector& u, std::vector<sVector>& J,
              std::atomic<long>* sweeps = nullptr);

//- A DIAGNOSTIC (CHOUPO_MURPHREE_AUDIT=1): the dense central differences of the composite
//  F(u) = H(u, M(y*(u))) at u, and the worst departure of J from it for each row variable,
//  printed with its stage and column.  Costs one dense Jacobian; nothing reads it back.
void auditWorst(const ChainProblem& p, const sVector& u, const std::vector<sVector>& J,
                std::ostream& os);

} // namespace Choupo::columnMurphree

#endif
