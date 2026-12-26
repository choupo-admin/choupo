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
    Choupo::OptimizationDriver

Description
    Minimise a scalar objective by varying design variables in the
    flowsheetDict.  Reads `system/outerDict`:

        type        optimization;
        method      nelderMead;        // | sqp | mads (C494)

        variables
        (
            //  `complement <path>;` on a variable writes 1 - x there with every x
            //  (the two fractions of a two-way split are ONE unknown).
            { path "units[0].operation.refluxRatio";  min 3.0; max 5.0;
                                                       initial 3.5; }
            { path "units[0].operation.feedStage";    min 6;   max 12;
                                                       initial 8;  }
        );

        objective
        {
            kind        kpi;           // kpi | stream | cost | costTotal | weightedSum
            path        column01.V_strip;
            // or, for any method (C587 S-B4o):
            //   kind weightedSum;
            //   terms ( { kpi column01.V_strip; weight 1; }
            //           { kpi F2.F;  weight [0 0 1 0 -1] 50; } );
            sense       minimise;      // minimise (default) | maximise
        }

        options
        {
            maxIter     200;
            tolX        1e-4;
            tolF        1e-4;
            simplexInit 0.10;
        }

        report
        {
            file        optimization_history.csv;
        }

    Per evaluation the driver:
        1. clones the flowsheet template;
        2. writes each design variable into its target path
           (box-clipped to [min, max]);
        3. runs the simulator (closure from main.cpp);
        4. optionally runs the post-processor chain if the objective
           kind is "cost" or "costTotal" and a postDict was supplied;
        5. extracts the objective scalar from the SimulationResult;
        6. returns it to the Nelder-Mead solver (multiplied by -1
           if sense == maximise).

    On termination the driver replays the simulator once at the best
    point and emits the structured result block on stdout (so the
    case directory ends with the final state of the optimised case).

    `cost` and `costTotal` objective kinds require the case to also
    have a `system/postDict` with a sizing + costing chain; without
    it, the driver throws at start.
\*---------------------------------------------------------------------------*/

#pragma once

#include "ConstraintSpec.H"
#include "EvaluationPool.H"
#include "OuterDriver.H"

#include <memory>
#include <set>
#include <string>
#include <vector>

namespace Choupo {

namespace solver { struct SQPResponse; struct IntegerTrial; }

class OptimizationDriver : public OuterDriver
{
public:
    //  `methodIfOmitted` is what an outerDict without `method` means to the
    //  CALLER: Nelder-Mead on its own, SQP for a pareto point (whose bound is a
    //  constraint).  One resolution, so the two cannot disagree.
    explicit OptimizationDriver(const DictPtr& outerDict,
                                const std::string& methodIfOmitted = "nelderMead");

    const std::string& type() const override { return type_; }
    //  Honoured in `run()` (both back-ends): per evaluation when the case
    //  ships a postDict or the objective is a cost, and on the replay at the
    //  optimum before `setFinalResult`.
    std::string postDictPolicy() const override
    { return "applied per evaluation AND on the REPRESENTATIVE pass (the"
             " replay at the optimum), before the reports"; }
    int                run () override;

    // ---- Programmatic hooks (the paretoSweep driver, forum #102.6/#103) --
    //  A pareto point is THIS optimizer plus one epsilon-bound constraint
    //  and a warm/cold start -- injected here after construction, never by
    //  dict surgery.  setInitialX is an EXECUTION optimisation only (the
    //  caller announces warm vs cold); values are in USER units, one per
    //  declared variable, clamped-checked against the bounds.
    //  Refused under a method that has no constraints, as a declared one is.
    void addConstraint(const ConstraintSpec& c);
    void setInitialX(const std::vector<scalar>& x0);
    void setReportFile(const std::string& f) { reportFile_ = f; }
    //  A parent driver (paretoSweep) emits ONE representative result JSON
    //  for the whole front; the per-point children must not also emit
    //  theirs (multiple result blocks in one log break every consumer's
    //  first-block parse).  The SQP trace stays visible -- only the JSON
    //  block is suppressed.
    void suppressResultJson() { emitJson_ = false; }
    //  C587 S-A5: an inner problem of a POOLED integer enumeration already
    //  runs in a forked child (or is the parent's replay): no nested pool.
    void disablePool() { madsPool_ = false; }
    //  Fix one declared variable at a value (the integer-enumeration outer
    //  loop, forum #102.6/#103: each integer is a NEW run with the value
    //  BAKED into every clone, never a late parameter mutation).  Removes
    //  it from the optimised set.
    void fixVariable(const std::string& path, scalar v);

    //  Solution of the LAST run() (both back-ends): x in USER units by
    //  variable order, the objective in the USER sense, and the solver's own
    //  converged/feasible verdicts.  (The Nelder-Mead path used to publish
    //  none of these, so an integer enumeration over a `nelderMead` child
    //  reported every value "converged NO" at objective 0 -- fixed with
    //  C186 (4), 2026-10-31.)
    const std::vector<scalar>& solutionX() const { return lastX_; }
    scalar solutionF()          const { return lastF_; }
    bool   solutionConverged()  const { return lastConverged_; }
    bool   solutionFeasible()   const { return lastFeasible_; }

    //  WHAT THE SIMULATOR ANSWERED, evaluation by evaluation, by cause
    //  (DEV.md 4c C186 (4); docs/design/a-failed-computation-is-not-a-result.md
    //  §6).  An evaluation whose flowsheet did NOT converge is a FAILED
    //  evaluation exactly as one whose simulator threw: it yields no number,
    //  it is counted here, and it is said at its site with the point named.
    //  The ledger is per run(); the integer enumeration sums its children's.
    struct EvaluationLedger
    {
        int total        = 0;   // simulator calls made
        int notConverged = 0;   // the flowsheet answered converged = false
        int threw        = 0;   // the simulator or the post chain threw
        int nonFinite    = 0;   // the objective / a constraint is not finite
        int closure      = 0;   // the run's OWN mass/element closure above the band
        int crashed      = 0;   // the forked evaluation died by a signal (pool only)
        int timedOut     = 0;   // the forked evaluation passed its CPU limit (pool only)
        int failed() const { return notConverged + threw + nonFinite + closure
                                  + crashed + timedOut; }
        std::string byCause() const;          // "did not converge 3, ..."
        void add(const EvaluationLedger& o);
    };
    const EvaluationLedger& evaluations() const { return ledger_; }

    // Objective specification (public so the free objective-extractor
    // can dispatch on it from the.cpp's anonymous namespace).
    enum class Sense { Minimise, Maximise };
    enum class Kind  { Kpi, Stream, Cost, CostTotal, WeightedSum };

    //  One term of `objective { kind weightedSum; terms (...); }` (C587 S-B4o):
    //  the grammar and the sum a constraint's `terms` shares (WeightedResponse.H).
    using ObjTerm = ResponseTerm;

private:
    inline static const std::string type_ = "optimization";

    struct Var
    {
        std::string path;
        scalar      lo;
        scalar      hi;
        scalar      x0 = 0;
        bool        hasX0 = false;   // else the case's value (C435)
        std::string x0Source;        // `case value` | `outerDict initial` ...
        bool        isInt = false;   // `integer;` -- enumerated, never relaxed
        std::string complement;      // C1012 E6: a path the driver sets to 1 - x
    };

    // A nonlinear constraint:  resp(kpi)  {<= | >= | ==}  rhs (canonical SI).
    // THE shared constraint grammar (ConstraintSpec.H) -- the sweep's
    // feasibility map parses the same block, so the two can never drift.
    using Constraint = ConstraintSpec;

    enum class Method { NelderMead, Sqp, Mads, Bayesian, InteriorPoint, ColumnRelaxation };

    std::vector<Var>        vars_;
    std::vector<Constraint> constraints_;
    Method                  method_    = Method::NelderMead;
    Kind                    objKind_   = Kind::Kpi;
    std::string             objPath_;            // "<unit>.<field>" depending on kind; for weightedSum the printed sum
    std::vector<ObjTerm>    objTerms_;           // kind weightedSum only
    Sense                   objSense_  = Sense::Minimise;

    // Nelder-Mead options
    scalar                  tolX_       = 1.0e-4;
    scalar                  tolF_       = 1.0e-4;
    int                     maxIter_    = 200;
    scalar                  simplexInit_ = 0.10;

    // SQP options
    scalar                  fdStep_      = 1.0e-5;

    // MADS options (method mads; see solver/MADS.H)
    int                     madsMaxEval_ = 1000;
    int                     madsSeed_    = 0;
    scalar                  madsPoll0_   = 0.1;
    scalar                  madsTau_     = 0.5;
    int                     madsBlock_   = 1;       // evaluationBlock (C587 A.4/A.6)
    int                     madsThreads_ = 0;       // 0 = not declared
    scalar                  madsCpuLimit_ = 0.0;    // evaluationCpuLimit, s; 0 = none
    int                     madsSearch_  = 0;       // options.search: 0 none, 1 speculative, 2 quadratic (C587 A.5)
    bool                    madsPool_    = false;   // evaluationBlock or threads declared
    bool                    fdCentral_   = false;
    bool                    fdAuto_      = false;   // fdMode auto (C496)
    bool                    dfpUpdate_   = false;   // hessianUpdate dfp (C649); default bfgs

    // Interior-point options (method interiorPoint; solver/ip/InteriorPoint.H)
    scalar                  ipTol_       = 1.0e-5;  // tolerance on the KKT error E_0

    std::string             reportFile_ = "optimization_history.csv";

    bool                    emitJson_ = true;
    DictPtr                 outerDict_;   // kept for the enumeration children
    std::string             methodIfOmitted_;
    std::vector<std::pair<std::string, scalar>> fixedVars_;
    std::vector<std::pair<std::string, scalar>> fixedComplements_;   // 1 - x of a fixed variable's `complement`
    // The integer-enumeration outer loop (run() dispatches to it when a
    // declared variable carries `integer;`).
    int runIntegerEnumeration();
    //  The inner driver of one integer value: THIS problem (constraints injected
    //  after construction and warm starts included) with the value baked in.
    std::unique_ptr<OptimizationDriver> makeInner(const std::string& path, long v) const;
    std::unique_ptr<OptimizationDriver> makeInner(
        const std::vector<std::pair<std::string, scalar>>& fixed) const;
    //  Several integers (or one with `options { integerSearch ...; }`): every
    //  combination, or a search from neighbour to neighbour (solver/IntegerSearch.H);
    //  each combination is one run of this problem's method over the continuous
    //  variables, started where its neighbour ended.
    int runIntegerSearch();
    void solveIntegerTrial(const std::vector<std::size_t>& ints,
                           const std::vector<std::size_t>& conts,
                           const std::vector<scalar>& warmX, solver::IntegerTrial& t,
                           EvaluationLedger& L) const;
    std::string             intSearch_;             // "" = not declared
    long                    intEnumerateUpTo_ = 50;
    int                     intMaxSub_        = 200;
    int                     intStarts_        = 3;
    //  No free variable left: one evaluation, judged like any other.
    int runFixedPoint();
    // Last-run solution (both back-ends; see the public accessors).
    std::vector<scalar>     lastX_;
    scalar                  lastF_ = 0.0;
    bool                    lastConverged_ = false;
    bool                    lastFeasible_  = false;

    //  The failed-evaluation ledger of this run() and the one way an
    //  evaluation is marked failed: counted by cause, said with the point.
    enum class Fail { None, NotConverged, Threw, NonFinite, Closure, Crashed, TimedOut };
    EvaluationLedger        ledger_;
    void noteFailedEvaluation(Fail kind, const std::string& cause,
                              const std::vector<scalar>& xUser);
    std::string describePoint(const std::vector<scalar>& xUser) const;

    //  THE CLOSURE GUARD (C494 follow-up, CLAUDE.md rule 4b): an evaluation
    //  whose run publishes a mass/element closure above the conservation
    //  band is a FAILED evaluation, never a value.  Reads what the run
    //  itself published (ClosureGuard.H); recomputes nothing.
    //  `unpublished` non-null (a forked child): the 'publishes none' note is
    //  NOT printed, the flag is set for the parent, which says it once.
    bool closureViolated(const SimulationResult& r, std::string& cause,
                         bool* unpublished = nullptr);
    void sayClosureUnpublishedOnce();
    void checkReplayClosure(const SimulationResult& r) const;
    bool                    closureNoteDone_ = false;   // 'publishes none' said once
    std::set<std::string>   closureKeysSaid_;           // one line per cause
    std::string             closureKeyLast_;

    //  ONE place writes a point into a case (every evaluation and every replay):
    //  the variables fixed by an enumeration, then each free variable with its
    //  declared `complement` (1 - x) beside it.
    void writePoint(Dictionary& clone, StreamOverrides& ov, const sVector& xUser) const;
    //  A complement exists in the case and sums to one with its variable there.
    void checkComplements() const;
    //  C1012 E2b: what an equality's lambda means, printed under the multipliers.
    void printEqualitySign(const std::vector<std::size_t>& eqIdx, const sVector& lamUser) const;

    // The two solver back-ends.
    void resolveStarts();
    int runNelderMead();
    int runSqp();
    int runMads();
    int runBayesian();   // method bayesian (src/solver/BayesOpt.H, C499)
    int runInteriorPoint();   // method interiorPoint (OptimizationDriverIP.cpp)
    int runColumnRelaxation();   // method columnRelaxation (OptimizationDriverColumn.cpp, C587 S-B4a)
    bool                    relaxAudit_ = false;   // options.gradientAudit (columnRelaxation)
    bool                    relaxRowSecant_ = false;   // options.hessian rowSecant (columnRelaxation)

    //  One simulator pass -> objective and constraints (SQP sign convention),
    //  shared by runSqp and runInteriorPoint.
    solver::SQPResponse evaluateResponses(const sVector& xs, const sVector& s,
                                          const std::vector<std::size_t>& eqIdx,
                                          const std::vector<std::size_t>& ineqIdx,
                                          bool needPost, std::string& lastCause);
    //  C587 S-A5: the same evaluation split in the two halves the pool needs.
    //  responsesBody touches no member that the parent accounts (no ledger, no
    //  print): it is what a forked child runs.  responsesAccount is the
    //  parent's half, always called in list order.
    EvalRecord responsesBody(const sVector& xs, const sVector& s,
                             const std::vector<std::size_t>& eqIdx,
                             const std::vector<std::size_t>& ineqIdx, bool needPost);
    solver::SQPResponse responsesAccount(const EvalRecord& rec, const sVector& xs,
                                         const sVector& s, std::size_t nEq,
                                         std::size_t nIneq, std::string& lastCause);
    //  Every point of the list in the pool; responses in the order of the list.
    std::vector<solver::SQPResponse> evaluateResponsesPooled(
        EvaluationPool& pool, const std::vector<sVector>& xss, const sVector& s,
        const std::vector<std::size_t>& eqIdx, const std::vector<std::size_t>& ineqIdx,
        bool needPost, std::string& lastCause);
    //  The pool of a gradient-based run or of the integer enumeration: the
    //  refusals of A.3 (host binary, instants written), the thread rule of
    //  A.6 (`naturalBlock` = the points one fan-out carries), the stderr notice.
    std::unique_ptr<EvaluationPool> makeOuterPool(const std::string& who,
                                                  std::size_t naturalBlock);
    //  Largest per-child jacobianThreads seen in a pooled run (cap evidence).
    void noteChildThreads(const std::vector<EvalRecord>& recs);
    int  childJacobianThreadsMax_ = 0;
    std::size_t poolChildCap_ = 0;
    //  Rerun the simulator at xUser (and the post chain), check its closure,
    //  publish it as the final result.
    void replayAtOptimum(const std::vector<scalar>& xUser, bool needPost,
                         const std::string& method);
    //  The state published is the solution reported: the replay's objective and
    //  constraints against lastF_ / lastFeasible_; refused when they disagree.
    void checkReplayAnswer(const SimulationResult& r, const std::string& method) const;
};

} // namespace Choupo
