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
    Choupo::analytic::AnalyticUnit

Description
    A unit made of equations, seen through its residuals: variables, rows,
    block Jacobians (State, Inlet, Design), outlets as functions with their
    derivative entries, and typed ports.  PROVISIONAL (C587 design B.1,
    B.2): the interface is not frozen until the distillation column
    implements it.  Since S-B2 the full-MESH column does (ColumnAnalytic),
    and the interface is published in docs/ai/extending.md; it stays
    PROVISIONAL in what S-B2 could not settle: every derivative of the column
    is a finite difference until C566 step 3.  Its first consumer is the
    recycle loop (C587 S-C1, `recycleJacobian chain;`): the flash and the
    full-MESH column hand their d outlet / d inlet to the tear Jacobian as a
    ChainView (ChainJacobian.H), audited there against the unit differenced
    alone (Theory Guide sec:tear-newton).

    An ADAPTER beside UnitOperation, whose solve() stays the contract of
    every unit; nothing here changes what a unit solves.  A view is of ONE
    solved regime (regime()); a point that leaves it returns
    Status::leftRegime, never a smoothed answer.

    sensitivities() is the linking of B.3:
        d state / d (inlet, design)  = - J_s^{-1} [ J_inlet  J_design ]
        d outlet / d (inlet, design) = G_s (d state / d ...) + G_design
    one dense factorisation of the State block, one back-substitution per
    inlet or design column.
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "solver/NewtonND.H"

#include <cstddef>
#include <iosfwd>
#include <string>
#include <vector>

namespace Choupo::analytic
{

enum class VarKind { State, Inlet, Design };
enum class Status  { ok, cannotPrice, leftRegime };   // never thrown
enum Block : unsigned { StateBlock = 1, InletBlock = 2, DesignBlock = 4 };

struct Variable
{
    std::string name;      // "feed.F[toluene]", "T"
    VarKind     kind  = VarKind::State;
    bool        integer = false;   // a Design variable only
    scalar      lo = 0.0, hi = 0.0, typical = 0.0;
    std::string unit;
};

struct Row
{
    std::string name;      // "component balance benzene"
    std::string law;       // "material" | "equilibrium" | "summation" | "energy" | "specification"
    scalar      scale = 1.0;   // constant of the view (see C587 B.2 on scales)
};

struct Entry { std::size_t row = 0, col = 0; scalar value = 0.0; };
enum class Derivative { analytic, finiteDifference };

struct Port
{
    enum class Kind    { material, heat, work };
    enum class Thermal { T, H };
    std::string stream;
    Kind        kind    = Kind::material;
    Thermal     thermal = Thermal::T;   // T is today's tear vector
    std::string declaredPhase;          // the stream's pin, empty when none
    std::size_t first = 0, n = 0;       // material: n components + 2; heat, work: 1
    bool        sensitivitiesAvailable = true;  // false: refused by name
    std::string whyNot;
};

class AnalyticUnit
{
public:
    virtual ~AnalyticUnit() = default;

    // Local columns: [0, nState) State, then Inlet, then Design.
    // Rows: nState of them -- square in State.
    virtual const std::vector<Variable>& variables() const = 0;
    virtual const std::vector<Row>&      rows() const = 0;

    // WHICH solved regime this view is of: a name, printed.
    virtual std::string regime() const = 0;

    virtual Status residual(const sVector& v, sVector& r) const = 0;

    // d r / d v for the blocks ASKED (a mask of Block).
    virtual Status jacobian(const sVector& v, unsigned blocks,
                            std::vector<Entry>& J) const = 0;
    virtual Derivative derivativeOf(std::size_t col) const = 0;
    //  How the outlet functions' own derivative entries are obtained (S-B2:
    //  the column differences them; the flash's are constants).
    virtual Derivative outletDerivative() const { return Derivative::analytic; }
    virtual solver::BlockTri stateStructure() const { return {}; }
    //  True: sensitivities() also estimates the 1-norm condition number of the State block
    //  (S-B3b; false keeps a view's result and print exactly as before).
    virtual bool wantsCondition() const { return false; }

    // Outlets are FUNCTIONS of (State, Design) with their derivative
    // entries (row = outlet index, col = local variable column).
    virtual Status outlet(const sVector& v, sVector& o) const = 0;
    virtual Status outletJacobian(const sVector& v, std::vector<Entry>& G) const = 0;

    virtual sVector solvedPoint() const = 0;
    virtual std::vector<Port> inlets()  const = 0;
    virtual std::vector<Port> outlets() const = 0;

    //  One name per outlet function, in the order of outlet(); empty: the
    //  print falls back to the outlet's index (S-B2).
    virtual std::vector<std::string> outletNames() const { return {}; }
    //  Residual evaluations spent by this view so far (the meter of C587
    //  B.3: what a sensitivity really costs).  0: not counted.
    virtual std::size_t residualCalls() const { return 0; }
};

//  d outlet / d (Inlet and Design variables) at the unit's solved point.
struct SensitivityResult
{
    Status                    status = Status::ok;
    std::string               message;      // why not, when status != ok
    std::vector<std::string>  columnNames;  // the Inlet then Design variables
    std::size_t               nOutlets = 0;
    //  dOutlet[o][c]: outlet function o with respect to column c
    std::vector<sVector>      dOutlet;
    //  d state / d column: dState[s][c]
    std::vector<sVector>      dState;
    sVector                   outletValue;
    scalar                    residualNorm = 0.0;   // |r| at the solved point
    //  Hager-Higham estimate of cond_1(J_s) = |J_s|_1 |J_s^{-1}|_1 (a lower bound, seldom
    //  more than a factor 3 off); 0 = not asked (AnalyticUnit::wantsCondition).
    scalar                    condJs = 0.0;
    std::size_t               residualEvals = 0;    // spent by this call (0: not counted)
};

SensitivityResult sensitivities(const AnalyticUnit& u);

//  The matrix, named, with the regime and the derivative kinds.
void printSensitivities(std::ostream& os, const AnalyticUnit& u,
                        const SensitivityResult& s);

} // namespace Choupo::analytic
