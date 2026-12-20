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
    Choupo::columnState

Description
    THE STATE THE CMO RESIDUAL READS, NAMED (C566 S6a).

    Until S6a the simultaneous MESH's residual was a lambda that captured
    about forty locals of solveSimultaneous.  They are gathered here, by
    meaning, and the residual (ColumnResidual.{H,cpp}) takes them as an
    argument.  Nothing here owns a number a second time: the fields of
    `Traffic`, `Continuation` and `TrialRecorder` ARE the solve's variables
    (solveSimultaneous keeps its old names as references into them), and
    `ColumnEval` holds read-only references to the rest.  It moves no number.

      Traffic        the CMO flows: L[j], V[j] (the closure's profile), D, Bf
      Continuation   the homotopy switches the phases of the solve turn:
                     reaction on, K_a weight, ln offsets, catalyst scale,
                     decanter blend and the held decanter, fraction refusal
      TrialRecorder  what a Newton trial's refusal leaves behind (the seed
                     has been priced, a trial was refused, the first message)
      ColumnEval     the evaluation context: package, P, layout, the spec's
                     arrays, the reaction block, and the above
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "unitOperations/distillation/ColumnDecanter.H"
#include "unitOperations/distillation/ColumnLayout.H"
#include "unitOperations/distillation/ColumnStageExchange.H"

#include <atomic>
#include <cstddef>
#include <functional>
#include <mutex>
#include <string>
#include <vector>

namespace Choupo { class ThermoPackage; }
namespace Choupo::columnInternal { struct ColumnEnthalpy; }

namespace Choupo::columnState {

struct Traffic
{
    std::vector<scalar> L, V;      // liquid leaving, vapour leaving each stage (CMO closure)
    scalar D  = 0.0;               // distillate
    scalar Bf = 0.0;               // bottoms by the overall balance
};

struct Continuation
{
    bool    rxnActive = false;         // phase 1 solves with the reaction OFF
    scalar  mCatScale = 1.0;           // catalyst-mass continuation (kinetic mode)
    scalar  homotopyS = 1.0;           // K_a continuation: 1 = the declared column
    sVector lnOffset;                  // the quotient the seed started at, per extent
    scalar  decHomS = 1.0;             // reflux blend: 0 = total condenser, 1 = the decanter
    columnDecanter::Trial decFrozen;   // the held decanter of the first rung
    //  THE NEWTON CONTRACT THE RESIDUAL SERVES (C566 S10): two flags, set by the solve,
    //  where a `meshBoxed` word used to be read beside them.
    //  refuseFractions: a trial with a negative mole fraction is an InfeasibleTrial (the
    //    bounded contract).  Off under `newton legacy;` and while the rung
    //    "reaction-off seed" runs (columnLadder::reactionOffSeed).
    //  refuseQuotient: gamma x <= 0 in a reaction-equilibrium row is an InfeasibleTrial;
    //    off (the row is clamped at 1e-300) under `newton legacy;`.
    bool    refuseFractions = true;
    bool    refuseQuotient  = true;
    //  C1011: the fraction of the declared stage duties in force (1 = the declared column).
    //  Written only between Newtons, by the stage-duty rung.
    scalar  stageHeatScale  = 1.0;
};

struct TrialRecorder
{
    std::atomic<bool> seedPriced{false};
    std::atomic<bool> trialRefused{false};
    std::string       trialRefusal;          // first message, for the announcement
    std::mutex        trialRefusalLock;
};

//  The two stage models the Newton prices on a trial.
struct ColumnEval
{
    const ThermoPackage&          thermo;
    //  C765 S1a: the pressure of each stage [Pa] (ColumnSpec::Pstage, size N); the scalar P
    //  is gone so that every reader names its stage.
    const sVector&                Pstage;
    const columnLayout::Layout&   lay;
    TrialRecorder&                rec;
    Traffic&                      traffic;
    Continuation&                 cont;

    std::size_t N = 0, n = 0, nv = 0, nU = 0, iDec = 0, nDec = 0, nRx = 0;
    const scalar&                 R;          // the reflux ratio the body is at
    const scalar&                 Rseed;
    const scalar&                 balanceScale;

    const std::vector<scalar>&    Ffeed;
    const std::vector<sVector>&   zfeed;
    const std::vector<scalar>&    Udraw;
    const std::vector<scalar>&    Wdraw;

    bool                          murphreeMesh = false;
    std::function<void(std::vector<sVector>&)> applyMurphree;

    bool                          decant = false;
    const columnDecanter::Spec&   decSpec;

    bool                          reactive = false, kinetic = false;
    const std::vector<int>&       extentOf;
    const std::vector<std::size_t>& rxStages;
    const sVector&                nu;
    scalar                        mCatPerStage = 0.0;
    std::function<scalar(scalar)> lnKaAt;
    std::function<scalar(const sVector&, scalar, const sVector&)> rateAt;

    //  C587 S-B3a1: the reflux shares c_j (size N, c_{N-1} = 0, sum 1), read-only; nullptr =
    //  the whole reflux on stage 1, every site bit for bit as before.  Read by the CMO rows
    //  (S-B3a1) and the full MESH's component, total and energy rows (S-B3a2).
    const std::vector<scalar>*    refluxShare = nullptr;

    //  C603 S1: the declared reflux temperature T_R (`refluxTemperature`, full MESH only;
    //  ColumnSpec refuses it elsewhere).  nullptr = the reflux at the bubble point of y_D,
    //  every site bit for bit as before.  Read by the full MESH's stage-1 energy row only.
    const scalar*                 refluxT = nullptr;

    //  C1011: what the case DECLARES on the stages (`operation.stageHeat`), read-only; nullptr =
    //  nothing declared, every row bit for bit as before.  Read by the full MESH's interior
    //  energy rows only (the key is refused elsewhere); the per-stage record is the residual's own.
    const columnStageExchange::Declarations* exchange = nullptr;
};

//  The full MESH's own homotopy switches (C566 S6b): reaction on, K_a weight, ln offsets.
struct FullSwitches
{
    bool    rxnOn = false;
    scalar  s = 1.0;
    sVector lnOff;
};

//  What the full MESH residual reads beyond the ColumnEval (layout of the stage blocks,
//  the enthalpy surface, its scales); read-only references to the solve's values.
struct FullEval
{
    const ColumnEval&                    ev;
    const columnLayout::Layout&          lay;
    const columnInternal::ColumnEnthalpy& hs;
    const FullSwitches&                  sw;
    std::size_t mv, iXi, iD, iDecF, mU;
    bool        specBoil, partialCond;
    const scalar& Bspec;
    const scalar& boilup;
    const scalar& totFeed;
    const scalar& sumNuAll;
    const scalar& totDrawF;
    const scalar& energyScale;
    const std::vector<scalar>& stageFeedEnthalpy;
};

} // namespace Choupo::columnState
