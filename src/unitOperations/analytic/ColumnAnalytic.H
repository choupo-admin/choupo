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
Class
    Choupo::analytic::ColumnAnalytic

Description
    The full-MESH distillation column (Naphtali-Sandholm, `model fullMESH;`)
    as an analytic unit at its SOLVED regime (C587 design B.2, B.3; slice
    S-B2).  An adapter over the residual C566 extracted
    (columnResidual::residualFullWith): no row is written a second time.

    State      the layout's unknowns (columnLayout::Layout, kind full):
               N stage blocks [x_0..x_{n-2}, T, V, L], then the equilibrium
               extents, then D under (bottomsRate, boilupRatio).
    Inlet      per accepted feed: f_i = F z_i [kmol/s] (n), T [K], P [Pa]
    Design     (refluxRatio, distillateRate), or (bottomsRate, boilupRatio)
               when that pair is the column's specification

    Rows       residualFullWith at the state, with the scales the column's
               own Newton computed (constants of the view: B.2).

    Outlets    functions of (State, Inlet, Design):
               distillate (n flows, T, P), bottoms (n flows, T, P),
               condenser duty [kW] (heat), reboiler duty [kW] (heat) -- the
               condenser's and the reboiler's own envelopes on the stage
               traffic and the column's one enthalpy surface.

    SHARES (C587 S-B3b).  A column that declares `refluxReturn` and/or a
    feed's `stages (...)` gains Design columns refluxShare[stage k] (every
    candidate k = 1..N-1: stage N, the reboiler, takes no reflux) and
    feedShare[<feed>][stage s] (every stage of the feed's split).  The rows
    are LINEAR in every share, so these columns are CLOSED FORM and declared
    analytic (derivativeOf): component -R D y_1,i, total -R D (stage 1: 0),
    energy +R D hR for c_k; component -F z_i, total -F, energy +F h_F for
    phi_{k,s}, each times the row's own scale (the reboiler row of a
    (refluxRatio, distillateRate) column also reads the total feed:
    -F, from B = sum F - D - draws).  The State block stays differenced
    (dense: the receiving-stage term is non-local) and so does the
    sensitivity J_s^{-1} J_d, which the ledger calls "design column closed
    form, State block differenced".  Extra outlets, only with shares:
    nStagesActive = N - sum_k k c_k (k from 0 at stage 1, the reboiler
    counted; the tray count is one less, printed beside it) and y_k, the
    normalised vapour of every candidate stage (Kraemer et al. 2009, eq. 17).
    The default view (no shares) is unchanged.

    Derivatives -- all finite differences EXCEPT the share columns above:
      State   central differences of residualFullWith with the Newton's own
              step, h = 1e-7 max(|x|, 1): three colours (6 (n + 2) residual
              evaluations) where the column's Newton declared the block-
              tridiagonal structure, dense (2 mU) otherwise (a reaction, a
              Murphree efficiency, D in the tail).
      Inlet, Design   central differences of residualFullWith (two residual
              evaluations per column).
      Outlets central differences of the outlet functions.
    So the sensitivities carry the differences' error through J_s^{-1}
    (C587 B.3): not exact until C566 step 3 gives the State block in closed
    form.

    LIFETIME.  The view reads the solve's own evaluation context
    (columnState::FullEval: references into the solve) and must not outlive
    it; what may be kept is the SensitivityResult, a value.  residual() moves
    the view's private copies of the feeds and the specification, so a view
    is NOT thread-safe.

    Refused by name (describes): a decanter, a split set of two-liquid
    stages, a column that did not converge, a homotopy not at its end.
    A feed port is refused by name when the feed is two-phase or carries a
    quality strictly between 0 and 1: its split re-resolves with (T, P, z),
    which this view does not do.
\*---------------------------------------------------------------------------*/

#pragma once

#include "unitOperations/analytic/AnalyticUnit.H"
#include "unitOperations/distillation/ColumnSpec.H"
#include "unitOperations/distillation/ColumnState.H"

#include <cstddef>
#include <string>
#include <vector>

namespace Choupo::analytic
{

class ColumnAnalytic : public AnalyticUnit
{
public:
    //  `fe` is the solve's own evaluation context at the END of the solve,
    //  `w` the converged unknown vector, `feeds` the column's feed records,
    //  `blockTri` whether the Newton declared the block-tridiagonal structure.
    ColumnAnalytic(const columnState::FullEval& fe,
                   const std::vector<columnInternal::FeedRecord>& feeds,
                   const sVector& w, bool blockTri);

    //  The regime this view can describe; false names the reason.
    static bool describes(const columnState::FullEval& fe, bool converged,
                          bool splitSet, std::string& why);

    const std::vector<Variable>& variables() const override { return vars_; }
    const std::vector<Row>&      rows() const override { return rows_; }
    std::string regime() const override { return regime_; }
    Status residual(const sVector& v, sVector& r) const override;
    Status jacobian(const sVector& v, unsigned blocks,
                    std::vector<Entry>& J) const override;
    Derivative derivativeOf(std::size_t col) const override
    { return (shares_ && col >= iShare_ && col < iShareEnd_) ? Derivative::analytic
                                                              : Derivative::finiteDifference; }
    bool wantsCondition() const override { return shares_; }
    Derivative outletDerivative() const override
    { return Derivative::finiteDifference; }
    solver::BlockTri stateStructure() const override;
    Status outlet(const sVector& v, sVector& o) const override;
    Status outletJacobian(const sVector& v, std::vector<Entry>& G) const override;
    sVector solvedPoint() const override { return v0_; }
    std::vector<Port> inlets()  const override { return inPorts_; }
    std::vector<Port> outlets() const override;
    std::vector<std::string> outletNames() const override;

    //  Work spent so far: residual and outlet-function evaluations.
    std::size_t residualCalls() const override { return calls_; }
    std::size_t outletCalls()   const { return outletCalls_; }

private:
    void apply(const sVector& v) const;      // v's Inlet and Design -> the shadow
    //  The closed-form share columns, appended to J.
    Status shareColumns(const sVector& v, std::vector<Entry>& J) const;

    const columnState::FullEval&                    src_;
    const std::vector<columnInternal::FeedRecord>&  feeds_;
    std::size_t N_, n_, mv_, mU_;
    bool        blockTri_;
    bool        specBoil_, partial_;

    //  The view's own copies of what the Inlet and Design variables move;
    //  the shadow evaluation context refers to them (and to the solve's own
    //  values for everything else).
    mutable columnState::Traffic       traffic_;
    mutable columnState::TrialRecorder rec_;
    mutable scalar                     R_, Bspec_, boilup_, totFeed_;
    mutable std::vector<scalar>        Ffeed_;
    mutable std::vector<sVector>       zfeed_;
    mutable std::vector<scalar>        stageFeedH_;
    columnState::ColumnEval            ev_;
    columnState::FullEval              fe_;

    std::vector<Variable> vars_;
    std::vector<Row>      rows_;
    std::string           regime_;
    sVector               v0_;
    std::vector<Port>     inPorts_;
    //  Shares (S-B3b): the reflux candidates' columns [iShare_, iShare_ + N - 1), the feed
    //  shares' after them up to iShareEnd_; feedShareCol_[k][m] = the column of feed k's
    //  m-th split entry (empty when the feed is not split).
    bool                  shares_ = false;
    std::size_t           iShare_ = 0, iShareEnd_ = 0;
    std::vector<std::vector<long>> feedShareCol_;
    mutable sVector       cShare_;
    std::vector<long>     feedFirst_;        // local column of feed k, -1 refused
    std::size_t           iDesign_ = 0;      // first Design column
    mutable std::size_t   calls_ = 0, outletCalls_ = 0;
};

} // namespace Choupo::analytic
