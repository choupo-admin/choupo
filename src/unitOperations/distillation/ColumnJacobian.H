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
      cmoBalanceTerms the ONE differentiated CMO balance (C566 S9b): the chain
                      rule of the simultaneous MESH (plain stage, split stage,
                      decanter tail), emitted to a JacobianSink (three block
                      bands, or a dense matrix);
      bandsAudit      CHOUPO_COLUMN_CMO_AUDIT=1: the analytic bands against a
                      dense central difference of the same residual, per band,
                      on the first three Jacobians of a unit's solve.
    CHOUPO_COLUMN_LNQ_SABOTAGE=1 (a gate's planted factor, never a setting)
    multiplies the nu_i/x_i terms by 1.02 and says so once; the audit must see it.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "solver/BlockTridiagonal.H"
#include "solver/NewtonND.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/distillation/ColumnDecanter.H"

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

//  ---------------------------------------------------------------------------
//  ONE DIFFERENTIATED CMO BALANCE (C566 S9b).  The chain rule of the CMO MESH
//  (component balances, the summation row, the equal-activity rows of a split
//  stage, the decanter's tail) is written once, in cmoBalanceTerms, and emits
//  each term to a sink: three block bands, or a dense matrix.
//  ---------------------------------------------------------------------------

//  Where the terms go.  Bands: entry (r, c) is block r/bs, band c/bs - r/bs + 1,
//  and a term outside the three bands is a logic error (said by name).
class JacobianSink
{
public:
    explicit JacobianSink(std::vector<sVector>& dense) : dense_(&dense) {}
    JacobianSink(solver::BlockBands& bands, std::size_t bs) : bands_(&bands), bs_(bs) {}

    //  Dense: a zero matrix of order `tot`.  Bands: the caller hands them zeroed.
    void clear(std::size_t tot) { if (dense_) dense_->assign(tot, sVector(tot, 0.0)); }

    scalar& at(std::size_t r, std::size_t c)
    {
        if (dense_) return (*dense_)[r][c];
        const std::size_t jr = r / bs_, jc = c / bs_;
        if (jc + 1 < jr || jc > jr + 1) offBand(r, c);
        return bands_->b[jr][jc + 1 - jr][r - jr*bs_][c - jc*bs_];
    }

    struct Row
    {
        JacobianSink* s;  std::size_t r;
        scalar& operator[](std::size_t c) const { return s->at(r, c); }
    };
    Row operator[](std::size_t r) { return Row{this, r}; }

private:
    [[noreturn]] static void offBand(std::size_t r, std::size_t c);
    std::vector<sVector>* dense_ = nullptr;
    solver::BlockBands*   bands_ = nullptr;
    std::size_t           bs_ = 1;
};

//  What the CMO balance reads.  Pointers are to the column's live state (the
//  continuation moves D, R, the traffic and the reflux blend between solves).
struct CmoTerms
{
    std::size_t N = 0, n = 0, nv = 0, nDec = 0;
    const ThermoPackage* thermo = nullptr;
    const sVector* Pstage = nullptr;     // C765: the pressure per stage (ColumnSpec::Pstage, size N)
    const std::vector<scalar>* L = nullptr;
    const std::vector<scalar>* V = nullptr;
    const std::vector<scalar>* Udraw = nullptr;
    const std::vector<scalar>* Wdraw = nullptr;
    const scalar* D = nullptr;
    const scalar* Bf = nullptr;
    const scalar* R = nullptr;
    scalar Rseed = 0.0;
    scalar balanceScale = 1.0;
    bool decant = false;
    const columnDecanter::Spec* decSpec = nullptr;
    const scalar* decHomS = nullptr;
    const std::vector<char>* splitExplicitI = nullptr;
    const ActivityModel* liquidRowsActivity = nullptr;     // the equal-activity rows of a split stage
    const ActivityModel* decanterRowsActivity = nullptr;   // the decanter's layers
    bool psatOnlyR = false;      // d ln R/dT is the vapour-pressure correlation's own derivative
    bool sabotage = false;       // CHOUPO_COLUMN_JACOBIAN_SABOTAGE=1 (a gate's planted term)
    std::function<void(const sVector&)> requireFractions;
    std::function<void(long)> countEvaluations;
};

//  The terms of the CMO MESH Jacobian at `u`, in blocks of `bs` unknowns; `in`
//  names the split stages of a padded system (nullptr: blocks not padded).
void cmoBalanceTerms(const CmoTerms& ctx, const sVector& u, std::size_t bs,
                     const std::vector<char>* in, JacobianSink& J);

//  CHOUPO_COLUMN_CMO_AUDIT=1: the analytic bands against a dense CENTRAL
//  difference of the same residual, per band, relative to the row's largest
//  entry.  Silent otherwise.
bool bandsAuditAsked();
void bandsAudit(const std::function<sVector(const sVector&)>& residual, const sVector& u,
                const solver::BlockBands& B, const char* tag);

}  // namespace Choupo::columnJacobian
