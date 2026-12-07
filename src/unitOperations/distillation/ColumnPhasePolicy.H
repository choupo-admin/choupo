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
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  ColumnPhasePolicy -- which stages of a column carry two liquids: the OUTER
  active-set policy, as a machine (C566 step 4, slice S11): plain data and
  callbacks, built and tested against scripted problems alone
  (test/column_phase_policy_check.cpp).  WIRED on the CMO problem of
  `model simultaneous` since S12 (DistillationColumn.cpp, runPhasePolicy);
  the fullMESH problem joins in S13a.

  The loop.  A SET of split stages is FROZEN for the whole of a Newton solve:
  the Newton, its line search and its Jacobian never see a set change.  An
  EMPTY set is the unpadded base problem, so a column that asks for two
  liquids and has no unstable stage IS the one-liquid column.

      solve with the set frozen
      converged      -> verdicts on that state:
                          a liquid of a split stage unstable   -> REFUSED by name
                          one-liquid stages that must enter    -> all at once
                          nothing asked                        -> ACCEPTED
      not converged  -> the PINNED EXIT; no stage may leave    -> FAILED
      the set changes; (set, start vector) seen before         -> FAILED by name
      budget spent                                             -> FAILED by name
      solve again

  ENTRY (a converged state, or the iterate a failed FIRST one-liquid solve
  leaves).  The tangent-plane verdict on the stage's OVERALL liquid:
      unstable   enters, when a split of it can be polished;
      marginal   enters only if CONFIRMED: the polished pair differs by more
                 than `confirmGap` in some mole fraction; otherwise the stage
                 stays one liquid and is announced as marginal;
      neither    stays.
  The lever fraction and the gap are read from the POLISHED pair.  A stage no
  candidate polishes does not enter this round (announced); when none of the
  round's stages could be initialised the solve fails by name.

  EXIT, one rule, tied to the entry test.  A stage leaves only when the
  tangent-plane test on its OVERALL composition is not `unstable`.  It is
  asked on a solve that did NOT converge, of each split stage PINNED at
  min(beta, 1 - beta) < `pinThreshold` (a phase that wants to vanish drives
  the Newton into the bound of beta, and it stalls).  This is a MOVE made on
  an unconverged iterate; acceptance still needs a converged round.  A stage
  that entered on a strict `unstable` with a tiny fraction therefore does NOT
  leave: entry and exit read the same number.  A converged split stage never
  leaves.

  ONE BIT OF MEMORY per stage: a stage that left by the pinned exit does not
  re-enter on a `marginal` verdict in the same column solve (it re-enters on
  `unstable`).  Derived, not shown by a case: without it a marginal stage the
  Newton pins would enter and leave for ever.

  REPETITION.  The history holds, per solve, the set AND the start vector.  A
  solve whose set and start vector both equal an earlier one's (max-norm
  difference under `repeatTol` of the unknown's scale) would repeat it:
  failed by name.  Returning to an earlier SET from another state is not a
  repetition (the pinned exit does that legitimately).

  BUDGET.  `setChangeBudget` set changes per column solve, ONE budget shared
  by the seed problem and the fullMESH problem (the same Policy object runs
  both; `handOff` tells the second where to start).  The pseudo-transient
  fallback of the padded solve is allowed at most ONCE per problem: `solve`
  is told, and reports whether it used it.

  NO UNIQUENESS PROMISE: an accepted run is "one stable solution found from
  this start".

  COUNTS (the reopening trigger of C550's complementarity candidate, printed
  by `report`): rounds ended by the pinned exit, solves that failed with a
  pinned stage that could not leave, budgets exhausted.

  Not here, on purpose (no shipped case shows the need): collapse memory,
  halving of a change, re-initialisation of a third liquid, a neighbour label
  rule.  Where a case could reach, a named refusal stands.
\*---------------------------------------------------------------------------*/

#pragma once

#include <functional>
#include <string>
#include <utility>
#include <vector>

#include "core/Types.H"
#include "solver/StabilityTest.H"

namespace Choupo::columnPhasePolicy {

//  The constants of the policy: here, and printed by `report`.
constexpr int    setChangeBudget = 8;                           // set changes per column solve
constexpr scalar pinThreshold    = 1.0e-4;                      // min(beta, 1 - beta) of a pinned stage
constexpr scalar confirmGap      = solver::tmMarginalDistinct;  // marginal entry: max_i |xI_i - xII_i|
constexpr scalar repeatTol       = 1.0e-10;                     // same start vector, per unknown's scale

//  One char per stage (top to bottom): 1 = the stage carries two liquids.
using StageSet = std::vector<char>;
bool        empty(const StageSet& s);
int         count(const StageSet& s);
std::string text(const StageSet& s, int base = 0);              // "{3, 4, 5}" or "{}"; printed j + base

//  A tangent-plane verdict, in the three classes of solver::StabilityResult.
enum class Tm { stable, marginal, unstable };
struct Verdict
{
    Tm     kind = Tm::stable;
    scalar tm   = 0.0;
};
inline Verdict verdictOf(const solver::StabilityResult& r)
{
    return {r.unstable ? Tm::unstable : (r.marginal ? Tm::marginal : Tm::stable), r.tmMin};
}
const char* name(Tm k);

//  The POLISHED pair offered for an entering stage (the caller's ladder: the
//  liquid-liquid flash, then the mirrored trial, each through `polish`; first
//  success wins).  `beta` is the polished lever fraction of liquid II.
struct Candidate
{
    bool        ok   = false;
    sVector     xI, xII;
    scalar      beta = 0.0;
    std::string reason;                                         // why not, when !ok
};
scalar gapOf(const Candidate& c);                               // max_i |xI_i - xII_i|

struct Entry { int stage = -1; Verdict verdict; Candidate pair; };
struct Exit  { int stage = -1; Verdict verdict; scalar beta = 0.0; };

struct SolveResult
{
    bool    converged           = false;
    sVector u;                                                  // the packed end vector (converged or not)
    long    residualEvals       = 0;
    bool    usedPseudoTransient = false;
};

//  One problem (the CMO seed, or the fullMESH) as the policy sees it.
struct Problem
{
    std::string name;                                           // printed: "seed", "fullMESH"
    int         nStages = 0;
    //  Stages that are never entered (today: the reboiler and the stage above it).  Such a stage
    //  still `unstable` at a converged round that would otherwise be accepted refuses the run.
    std::vector<char> neverEnters;
    //  Optional scale of each unknown for the repetition test; empty: max(1, |u_i|).
    //  Used only when its size equals the start vector's.
    sVector scale;

    //  Solve with `set` FROZEN from `start`.  `allowPseudoTransient` is false once a solve of
    //  this problem has reported `usedPseudoTransient`.
    std::function<SolveResult(const StageSet& set, const sVector& start, bool allowPseudoTransient)> solve;
    //  The tangent-plane verdict on the OVERALL liquid of every stage of `u` (nStages entries).
    std::function<std::vector<Verdict>(const StageSet& set, const sVector& u)> overall;
    //  The lever fraction beta of every stage of `u` (nStages entries; read only for split stages).
    std::function<std::vector<scalar>(const StageSet& set, const sVector& u)> beta;
    //  The verdicts on EACH liquid of the split stage j, tested separately (liquid I, liquid II).
    std::function<std::pair<Verdict, Verdict>(const sVector& u, int stage)> liquids;
    //  The polished pair of an entering stage at its fixed (T, P, x).
    std::function<Candidate(const sVector& u, int stage, const Verdict& v)> initialise;
    //  The start vector of the next solve: `u` with every change applied at once.  Entering:
    //  the polished pair and its beta.  Leaving: xII := x, beta := 0, overall x untouched.
    //  Re-packs when the set goes empty <-> non-empty; otherwise the padded state carries over.
    std::function<sVector(const StageSet& from, const StageSet& to, const sVector& u,
                          const std::vector<Entry>& entering, const std::vector<Exit>& leaving)> restart;
};

enum class End
{
    accepted,           // converged, no stage unstable (marginal stages announced)
    notConverged,       // the Newton did not converge and no pinned stage may leave
    repeated,           // (set, start vector) equals an earlier solve's
    budgetExhausted,    // the set changes are spent
    notInitialised,     // stages must enter and none could be given a polished pair
    liquidUnstable,     // a liquid of a split stage is itself unstable (a third liquid; not built)
    structuralSplit     // a stage that is never entered splits (the reboiler or the stage above it)
};
const char* name(End e);

struct Round
{
    std::string        problem;
    StageSet           set;                                     // the set this solve was frozen at
    bool               converged     = false;
    long               residualEvals = 0;
    bool               pinnedExit    = false;                   // the round ended by the pinned exit
    std::vector<Entry> entering;                                // the change decided after it
    std::vector<Exit>  leaving;
    std::vector<int>   marginal;                                // announced: marginal, one liquid
    std::vector<int>   notInitialised;                          // announced: no candidate polished
    std::vector<Exit>  pinned;                                  // pinned stages seen on a failed solve
};

struct Outcome
{
    End         end = End::notConverged;
    std::string message;                                        // the verdict, by name
    StageSet    set;                                            // the set of the last solve
    sVector     u;                                              // its end vector
    std::vector<Verdict> overall;                               // the policy's LAST verdict per stage
                                                                // (the published one; empty if none taken)
    std::vector<int> marginal;                                  // stages announced marginal at the end
    int         firstRound = 0, nRounds = 0;                    // this run's rounds in Policy::rounds()
    //  What the hand-off reads.
    bool        anyConverged = false;
    StageSet    convergedSet;                                   // the LAST converged round's set
    sVector     convergedU;
    bool        haveOneLiquid = false;
    sVector     oneLiquidU;                                     // end vector of the last EMPTY-set solve
};

//  The reopening counts (cumulative over the Policy: seed and fullMESH together).
struct Counts
{
    int solves                 = 0;
    int setChanges             = 0;
    int roundsEndedByPinnedExit = 0;
    int failedWithPinnedStage  = 0;      // solves not converged with a pinned stage that could not leave
    int budgetsExhausted       = 0;
};

//  Seed to fullMESH.
struct HandOff
{
    enum class From { accepted, lastConverged, oneLiquid };
    From        from = From::oneLiquid;
    StageSet    set;                    // the set the fullMESH starts with (padded if not empty)
    sVector     u;                      // the SEED's vector to build the start from (the seed's layout)
    bool        announced = false;      // false only when the seed was accepted
    std::string note;                   // the advisory text when announced
};
const char* name(HandOff::From f);

class Policy
{
public:
    //  `stageBase` is added to every stage number PRINTED (the column counts its stages from 1,
    //  top to bottom; the data stay 0-based).
    explicit Policy(int budget = setChangeBudget, int stageBase = 0)
        : budget_(budget), budgetLeft_(budget), stageBase_(stageBase) {}

    //  Run the loop on one problem from (set, start).  May be called again on the next problem
    //  with the same object: budget, memory bits and counts carry over; the repetition history
    //  and the pseudo-transient allowance are per problem.
    Outcome run(const Problem& p, const StageSet& set, const sVector& start);

    //  The hand-off table (an unconverged split state is never handed over), and the grant that
    //  goes with it: the next problem continues with what is left of the budget, and at least
    //  one set change.
    HandOff handOff(const Outcome& seed);

    int                       budgetLeft() const { return budgetLeft_; }
    const Counts&             counts() const { return counts_; }
    const std::vector<Round>& rounds() const { return rounds_; }
    const std::vector<char>&  leftByPinnedExit() const { return left_; }

    //  The constants, one line per round (set, converged, evaluations, the change), the counts.
    std::string report() const;

private:
    int                budget_, budgetLeft_;
    int                stageBase_ = 0;
    std::vector<char>  left_;           // the one bit of memory per stage
    Counts             counts_;
    std::vector<Round> rounds_;
};

}
