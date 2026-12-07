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
    Choupo::columnJacobian

Description
    THE CLOSED-FORM PAIR OF A COLUMN'S NEWTON HAS ONE BUILDER (C566 S9a,
    ruling g).

    THE RULE: if a row is R = A + B and dA is supplied in closed form, the
    finite differences are taken on R - A, never on R.  Here A is the explicit
    composition term sum_i nu_i ln x_i of the equilibrium row (C545; Theory
    Guide sec:reactive-lnq-closed-form), whose derivative nu_i/x_i - nu_n/x_n
    is 1e8 .. 5e10 where a reactant is exhausted and no finite-difference step
    resolves it.

    What lives here, once, for the simultaneous MESH and the full MESH:
      lnQClosedForm   the term's derivative, added to one equilibrium row;
      lnQPair         the pair (fdResidual, closedFormJacobian) of a problem;
      install         assigns the pair to the Newton's options (the only place
                      the two members are assigned);
      clearForPadded  the padded solve's all-finite-difference options, with
                      the assertion that the base options carried none;
      lnQAudit        CHOUPO_COLUMN_LNQ_AUDIT=1: the pair measured against a
                      central difference of the whole row, with a step on the
                      fraction's own scale.
    CHOUPO_COLUMN_LNQ_SABOTAGE=1 (a gate's planted factor, never a setting)
    multiplies the nu_i/x_i terms by 1.02 and says so once; the audit must see it.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "solver/NewtonND.H"

#include <cstddef>
#include <functional>
#include <vector>

namespace Choupo::columnJacobian {

//  The equilibrium rows of a column: n components (n-1 carried fractions), the
//  reaction's stoichiometry, and the reactive stages.
struct LnQProblem
{
    std::size_t n = 0;
    const sVector* nu = nullptr;
    const std::vector<std::size_t>* rxStages = nullptr;
};

//  Adds d(sum nu_i ln x_i)/d(carried x_i) to J[row][col0 + i].  A fraction at or below
//  zero adds nothing (the clamped logarithm stays in the differenced residual).
void lnQClosedForm(const LnQProblem& p, const sVector& xj, std::size_t row, std::size_t col0,
                   std::vector<sVector>& J);

struct ClosedFormPair
{
    std::function<sVector(const sVector&)> fdResidual;
    std::function<void(const sVector&, std::vector<sVector>&)> closedFormJacobian;
};

//  The pair of a problem.  `smooth` is the residual WITHOUT the closed-form part;
//  `active` says whether the equilibrium rows are in force (false: the row is xi_k);
//  `stageX(u, stage, xj)` reads the stage's carried fractions; the equilibrium row k is
//  row `rowBase + k` and its columns start at `rxStages[k]*stride`.
ClosedFormPair lnQPair(const LnQProblem& p,
                       std::function<sVector(const sVector&)> smooth,
                       std::function<bool()> active,
                       std::function<void(const sVector&, std::size_t, sVector&)> stageX,
                       std::size_t rowBase, std::size_t stride);

//  The ONLY assignment of the pair to a Newton's options.
void install(solver::NDOptions& opts, const ClosedFormPair& pair);

//  Options for a padded system (another residual: all finite-difference).  Asserts
//  that `base` carried no pair, or none valid for the padded residual: the padded
//  solve is correct only while a reaction and two liquids are refused together
//  (DistillationColumn.cpp, the refusal ahead of the padded system).
solver::NDOptions clearForPadded(const solver::NDOptions& base);

//  CHOUPO_COLUMN_LNQ_AUDIT=1: silent otherwise.  `tag` names the phase in the line.
void lnQAudit(const LnQProblem& p,
              const std::function<sVector(const sVector&)>& full,
              const std::function<sVector(const sVector&)>& smooth,
              const std::function<void(const sVector&, std::vector<sVector>&)>& closed,
              const sVector& u, std::size_t row0, std::size_t stride, const char* tag);

}  // namespace Choupo::columnJacobian
