/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  The "Three ways to optimise a flowsheet" lesson, as DATA.

  THE TASK, in one sentence: I have a flowsheet and a target; which optimiser
  can I trust, and how do I read what it tells me?  (C494, 2026-11-24.)

  THE SPINE.  Three methods, one problem drawn whole.  Nelder-Mead only
  compares values, takes no constraint and can stop where nothing is optimal.
  SQP builds a quadratic model from finite-difference slopes, honours
  constraints and, at its answer, prints a Lagrange multiplier that is a PRICE:
  what relaxing the limit by one unit would gain.  MADS (Audet and Dennis)
  polls a mesh, needs no slope, keeps integers whole and has a convergence
  theory for functions that are not smooth.  The first two are in the engine
  (`method nelderMead;`, `method sqp;`, `method mads;`); the chapter's MADS is written from the
  papers and differs from the engine's in ways the card lists (poll directions, projection, barrier).

  WHERE THE NUMBERS COME FROM.  The two landscapes are toy functions declared
  as toys (optimizersMath.ts), the methods are this chapter's arithmetic (origin:
  page) and the optim06 table is the engine's own run (origin: engine), read
  back by tests/optimizers.test.ts from the run outputs the witness setup
  generates.  The Choupo side is cited to the line: CITATIONS lists each
  file, line and the text that line must contain, and the test reads every
  one back.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  SEARCH_EXAMPLE, activeStages, neighbourCounts, pollBlockExample, quadraticThrough,
} from "./optimizersMath.js";
import {
  MINLP_TABLE as T, MT1_PAPER, P2_INPUT, enumerationAgainstMads, f3, halfTray, integerCosts, mt1Counts, mt1Facts, mt1Split,
  mt1Start, integerSearchFacts, mt1Visited, optim06BoxValues, problemSplit, stageBlock, thousands,
} from "./optimizersMinlpFacts.js";

/** The Choupo side of every claim: file, line, and the fragment the line must
 *  contain.  `says` is what the chapter draws beside the citation. */
export interface Citation { id: string; file: string; line: number; contains: string; says: string }

export const CITATIONS: readonly Citation[] = [
  { id: "parse", file: "src/outerDriver/OptimizationDriver.cpp", line: 305, contains: 'lookupWordOrDefault("method", methodIfOmitted)',
    says: "the method is a word in outerDict; omitted, it is the caller's default, nelderMead for an optimisation" },
  { id: "parseMads", file: "src/outerDriver/OptimizationDriver.cpp", line: 308, contains: 'else if (method == "mads")',
    says: "mads is the third method word; it is chosen explicitly, never by a silent switch" },
  { id: "parseSqp", file: "src/outerDriver/OptimizationDriver.cpp", line: 307, contains: 'else if (method == "sqp")',
    says: "sqp is the second method word (mads and the opt-in bayesian follow it): no silent switch between methods" },
  { id: "unconstrained", file: "src/outerDriver/OptimizationDriver.cpp", line: 445, contains: "method_ == Method::NelderMead",
    says: "constraints with nelderMead throw" },
  { id: "unconstrainedMsg", file: "src/outerDriver/OptimizationDriver.cpp", line: 570, contains: "Nelder-Mead is unconstrained",
    says: "the message names the way out: add a penalty term, or switch to sqp or mads" },
  { id: "integer", file: "src/outerDriver/OptimizationDriver.cpp", line: 331, contains: "An integer variable is ENUMERATED",
    says: "an integer variable is enumerated, never handed to a gradient" },
  { id: "enumeration", file: "src/outerDriver/OptimizationDriver.cpp", line: 2378, contains: "Integer enumeration (Front 4c",
    says: "the integer enumeration: one full run per value, every value shown" },
  { id: "nmReflect", file: "src/solver/NelderMead.cpp", line: 181, contains: "sVector xr = vadd(xc, vsub(xc, X[iWorst]), opts.alpha)",
    says: "the reflection x_r = x_c + alpha (x_c - x_worst)" },
  { id: "nmExpand", file: "src/solver/NelderMead.cpp", line: 189, contains: "sVector xe = vadd(xc, vsub(xr, xc), opts.gamma)",
    says: "the expansion x_e = x_c + gamma (x_r - x_c), tried only when the reflection beat the best" },
  { id: "nmContract", file: "src/solver/NelderMead.cpp", line: 201, contains: "// --- contraction",
    says: "the contraction, outside or inside the simplex" },
  { id: "nmShrink", file: "src/solver/NelderMead.cpp", line: 213, contains: "// --- shrink toward best",
    says: "the shrink toward the best vertex, when the contraction also fails" },
  { id: "nmClip", file: "src/solver/NelderMead.cpp", line: 44, contains: "void clipInPlace(sVector& x",
    says: "bounds are met by clipping a trial point into the box" },
  { id: "nmTolX", file: "src/solver/NelderMead.cpp", line: 248, contains: "if (relDiameter < opts.tolX)",
    says: "stop when the simplex is small in every coordinate" },
  { id: "nmTolF", file: "src/solver/NelderMead.cpp", line: 253, contains: "if (fRange / fScale < opts.tolF)",
    says: "or when the values over the simplex agree: a flat function stops it too" },
  { id: "nmDefaults", file: "src/solver/NelderMead.H", line: 100, contains: "scalar  alpha           = 1.0",
    says: "the coefficients alpha 1, gamma 2, rho 0.5, sigma 0.5 (lines 100 to 103)" },
  { id: "madsRun", file: "src/outerDriver/OptimizationDriver.cpp", line: 1066, contains: "int OptimizationDriver::runMads()",
    says: "the MADS back-end of the driver" },
  { id: "madsCheck", file: "src/outerDriver/OptimizationDriver.cpp", line: 1088, contains: "solver::verifyMADS(0)",
    says: "before every MADS run the engine checks it against the published optima of a smooth constrained and a non-smooth problem" },
  { id: "madsDelta", file: "src/solver/MADS.cpp", line: 216, contains: "const scalar delta = std::min(Delta, Delta * Delta);",
    says: "the mesh size is min(poll size, poll size squared), as in this chapter" },
  { id: "madsDirections", file: "src/solver/MADS.cpp", line: 235, contains: "Directions: Householder of the Halton vector",
    says: "the poll directions: a Householder matrix of a Halton vector, +-2n of them, not this chapter's random ones" },
  { id: "madsProject", file: "src/solver/MADS.cpp", line: 136, contains: "auto project = [&](sVector x) {",
    says: "a trial point is rounded (integers) and projected onto the box; this chapter's version discards points outside it" },
  { id: "madsBarrier", file: "src/solver/MADS.cpp", line: 170, contains: "scalar hMax = kInf;",
    says: "the barrier threshold starts at infinity and falls by the three-way update of the papers, which this chapter simplifies" },
  { id: "optim07", file: "tutorials/steady/optimisation/optim07_mads_mixed_column/system/outerDict", line: 60, contains: "method  mads;",
    says: "optim07 solves the integer-stages problem of optim06 in one MADS run, the stage count integer" },
  { id: "audit", file: "docs/audits/2026-11-24-optimizer-comparison.md", line: 66, contains: "* ctrl16: MADS without a constraint found J = 6497",
    says: "the recorded comparison of the three methods on the shipped cases, and the ctrl16 finding" },
  { id: "closure", file: "src/outerDriver/OptimizationDriver.cpp", line: 246, contains: "void OptimizationDriver::checkReplayClosure",
    says: "after the run the best point is replayed and the driver throws, reporting no optimum, when it breaks conservation (ClosureGuard)" },
  { id: "closureMsg", file: "src/outerDriver/OptimizationDriver.cpp", line: 257, contains: "creates or loses matter; add the closure as a constraint",
    says: "the message tells the author to add the closure as a constraint or restrict the variable ranges" },
  { id: "sqpRun", file: "src/outerDriver/OptimizationDriver.cpp", line: 1690, contains: "int OptimizationDriver::runSqp()",
    says: "the SQP back-end of the driver" },
  { id: "selfCheck", file: "src/outerDriver/OptimizationDriver.cpp", line: 1702, contains: "solver::verifySQP(0)",
    says: "before every SQP run the engine proves the QP solver and the SQP loop on Hock-Schittkowski problems (lines 623 and 624)" },
  { id: "multipliers", file: "src/outerDriver/OptimizationDriver.cpp", line: 2034, contains: "Lagrange multipliers (shadow prices)",
    says: "the multipliers are printed, an active inequality marked ACTIVE" },
  { id: "fdStep", file: "src/solver/SQP.cpp", line: 713, contains: "opts.fdStep * std::max(std::abs(x[j]), typX[j])",
    says: "forward finite differences, a relative step of 1e-5, n + 1 evaluations per iteration" },
  { id: "bfgsInit", file: "src/solver/SQP.cpp", line: 898, contains: "B[i][i] = 1.0;",
    says: "the Hessian of the Lagrangian starts as the identity" },
  { id: "qp", file: "src/solver/SQP.cpp", line: 998, contains: "QP = activeSetQP(qp);",
    says: "each step is the solution of a QP by the active-set routine of the active-set QP chapter" },
  { id: "box", file: "src/solver/SQP.cpp", line: 970, contains: "Box bounds on the step folded in as inequality rows",
    says: "the box of the variables enters the QP as inequality rows" },
  { id: "merit", file: "src/solver/SQP.cpp", line: 880, contains: "auto merit = ",
    says: "the L1 merit function f + mu (violation) judges the step" },
  { id: "armijo", file: "src/solver/SQP.cpp", line: 1565, contains: "if (phiT <= phi0 + opts.armijoC1 * alpha * Dphi",
    says: "backtracking: the step is halved until the merit falls enough" },
  { id: "damped", file: "src/solver/SQP.cpp", line: 1670, contains: "theta = (sy >= 0.2 * sBs)",
    says: "Powell's damped BFGS keeps the Hessian positive definite" },
  //  ---- C587: MADS in blocks, its search step, column design by relaxation (read 2026-12-08) ----
  { id: "blockKeys", file: "src/outerDriver/OptimizationDriver.cpp", line: 435, contains: 'op->found("evaluationBlock")',
    says: "the pool is active when options declares evaluationBlock or threads; with neither, the poll runs one point at a time" },
  { id: "poolLine", file: "src/outerDriver/OptimizationDriver.cpp", line: 1304, contains: "[evaluation pool] mads: ",
    says: "the back end and the thread counts go to stderr, never to the results" },
  { id: "poolAnnounce", file: "src/outerDriver/OptimizationDriver.cpp", line: 1310, contains: "in the pool, block ",
    says: "the header line: evaluation in the pool, block b, records classified in list order, the history the same at any thread count" },
  { id: "serialBackend", file: "src/outerDriver/EvaluationPool.H", line: 51, contains: "Serial back end (__EMSCRIPTEN__",
    says: "in the browser (WebAssembly) and on Windows the same list runs in this process, one point after another" },
  { id: "runList", file: "src/solver/MADS.cpp", line: 318, contains: "auto runList = ",
    says: "one ordered list consumed in blocks of consecutive points, the block's results classified in list order" },
  { id: "firstDom", file: "src/solver/MADS.cpp", line: 285, contains: "the first dominating point, list order",
    says: "the point kept is the first dominating one in list order" },
  { id: "cacheHit", file: "src/solver/MADS.cpp", line: 330, contains: "bool hit = cache.count(x) > 0;",
    says: "a point already simulated is a cache hit, not simulated again" },
  { id: "cacheLine", file: "src/outerDriver/OptimizationDriver.cpp", line: 1398, contains: "cache hits (not re-simulated): ",
    says: "the end block prints the cache hits beside the simulations" },
  { id: "searchWord", file: "src/outerDriver/OptimizationDriver.cpp", line: 429, contains: 'else if (w == "quadratic")',
    says: "options search: none (the default), speculative or quadratic" },
  { id: "searchRadius", file: "src/solver/MADS.H", line: 194, contains: "scalar  searchRadius = 2.0;",
    says: "model points within 2 frames of the centre" },
  { id: "fewPoints", file: "src/solver/QuadraticModel.cpp", line: 171, contains: '" points < "',
    says: "fewer than n + 1 points: no model" },
  { id: "singular", file: "src/solver/QuadraticModel.cpp", line: 199, contains: "MFN system singular",
    says: "the minimum-Frobenius-norm system singular: no model" },
  { id: "pivot", file: "src/solver/QuadraticModel.cpp", line: 228, contains: "LS pivot below 1e-10",
    says: "least squares stops when the smallest pivot falls below 1e-10 of the largest" },
  { id: "subMads", file: "src/solver/MADS.cpp", line: 502, contains: "io.maxEval = 2000;",
    says: "the model is minimised by MADS itself, 2000 evaluations of the model, no simulation" },
  { id: "fallback", file: "src/solver/MADS.cpp", line: 537, contains: "no model point: speculative point instead",
    says: "when the models give no point, the speculative point stands in, and the line says so" },
  { id: "searchLine", file: "src/outerDriver/OptimizationDriver.cpp", line: 1353, contains: "search: ",
    says: "under the quadratic search every iteration prints a search: line" },
  { id: "searchSummary", file: "src/outerDriver/OptimizationDriver.cpp", line: 1400, contains: "search step:   ",
    says: "the end block counts the search points simulated and the iterations the search won" },
  { id: "pollStop", file: "src/solver/MADS.cpp", line: 676, contains: "poll size below tolerance",
    says: "the run stops when the poll size falls below the tolerance: the status line says so" },
  { id: "relaxLoose", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 906, contains: "LOOSE: the purity as declared",
    says: "the first interior-point step, the purity as declared" },
  { id: "relaxTight", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 915, contains: "TIGHT purity (Kraemer et al. 2009, eq. 17",
    says: "the second step, from the loose answer, with the vapour of the candidate stages weighted by the shares" },
  { id: "relaxShares", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 74, contains: "renormalised to sum 1",
    says: "the shares written into the case are renormalised to sum 1 and the gradients carry that map" },
  { id: "relaxCumulative", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 700, contains: "cumulative row(s)",
    says: "the header counts the rows that keep each feed below the reflux" },
  { id: "relaxTol", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 859, contains: "ipo.par.tol = ipTol_;",
    says: "the interior-point tolerance is the case's ipTol" },
  { id: "relaxMaxIter", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 860, contains: "ipo.par.maxIterations",
    says: "the interior-point iteration limit is the case's maxIter" },
  { id: "relaxFrac", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 940, contains: "largest fractional share",
    says: "the relaxed answer reports its largest fractional share" },
  { id: "relaxLocal", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 951, contains: "The relaxed optimum is a local one; nothing here proves it global.",
    says: "the run states that the relaxed optimum is local" },
  { id: "relaxStartA", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 1162, contains: '"stageProfile", seedA',
    says: "start A hands the relaxed stage profile to the neighbour column" },
  { id: "relaxSerial", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 1183, contains: "evaluated serially",
    says: "the neighbours are evaluated serially" },
  { id: "relaxInadm", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 1302, contains: "INADMISSIBLE, not run: ",
    says: "a neighbour outside the declared candidates is listed inadmissible, with the reason" },
  { id: "relaxReplay", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 1397, contains: "REPLAY fingerprint",
    says: "the best column is replayed and its fingerprint must equal its table row's" },
  { id: "relaxPool", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 283, contains: "evaluationBlock / threads are not served",
    says: "the column's relaxation stops on evaluationBlock or threads, and names the reason" },
  { id: "ipLimit", file: "src/solver/ip/InteriorPoint.cpp", line: 603, contains: "IPStatus::IterationLimit",
    says: "an interior-point step that reaches its iteration limit is finished with that status and the message \"iteration limit n reached with E_0 = ...\"" },
  { id: "severalIntegers", file: "src/outerDriver/OptimizationDriver.cpp", line: 709, contains: "return runIntegerSearch();",
    says: "with sqp, interiorPoint or nelderMead, two or more integer variables (or one with integerSearch declared) are searched together" },
  { id: "searchUpTo", file: "src/solver/IntegerSearch.H", line: 93, contains: "Auto: exhaustive up to this many z",
    says: "integerSearch auto tries every combination up to enumerateUpTo, 50 unless declared" },
  { id: "searchEvery", file: "src/outerDriver/OptimizationDriver.cpp", line: 2831, contains: "Every combination was tried",
    says: "the end of an exhaustive integer search" },
  { id: "searchNeighbours", file: "src/outerDriver/OptimizationDriver.cpp", line: 2834, contains: "No combination that differs by one in one or two integers is better",
    says: "the end of a neighbourhood integer search: a local optimum, said as such" },
  { id: "searchUnknown", file: "src/outerDriver/OptimizationDriver.cpp", line: 2840, contains: "of the combinations this rests on gave no state",
    says: "a combination with no state is counted as unknown, not as worse" },
  { id: "optim17", file: "tutorials/steady/optimisation/optim17_integer_search_column/system/outerDict", line: 54, contains: "integerSearch neighbourhood;",
    says: "optim17: the stage count, the feed stage and the reflux ratio of one column, two of them integers" },
  { id: "relaxSkip", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 1215, contains: "feed position(s) SKIPPED, not run",
    says: "the stage counts below a count that is infeasible at every feed position are not run, and the log calls that an assumption" },
  { id: "madsAxial", file: "src/solver/MADS.cpp", line: 608, contains: "x +- 1 along each integer is tried",
    says: "before MADS may stop, one unit up and down along each integer is tried" },
  { id: "madsFloor", file: "src/solver/MADS.cpp", line: 219, contains: "integers: floor of 1",
    says: "MADS: the mesh and the frame of an integer variable have a floor of one" },
  { id: "madsIntStop", file: "src/solver/MADS.cpp", line: 678, contains: "integer neighbourhood exhausted",
    says: "MADS on an all-integer problem stops when a poll at the mesh floor fails" },
  { id: "bayesRound", file: "src/solver/BayesOpt.cpp", line: 364, contains: "with integers rounded",
    says: "the Bayesian method rounds an integer variable before each simulation" },
  { id: "relaxCounts", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 1044, contains: "counts = { r - 1, r, r + 1 }",
    says: "the stage counts of the neighbourhood: three around an integral relaxed count, four around a fractional one" },
  { id: "relaxAdmissible", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 1092, contains: "const long kRefl = Nsup - N2 + 1;",
    says: "an ordinary column of the posed problem: its reflux and each feed on a declared candidate stage" },
  { id: "relaxBounds", file: "src/outerDriver/OptimizationDriverColumn.cpp", line: 1364, contains: "The relaxed value bounds nothing unless",
    says: "the run prints that the gap is no bound unless the relaxation found its global minimum" },
  { id: "stageCountRead", file: "src/unitOperations/distillation/DistillationColumn.cpp", line: 614, contains: 'static_cast<int>(operDict->lookupScalar("nStages"))',
    says: "the stage count is read as a number and its whole part kept" },
  { id: "optim11", file: "tutorials/steady/optimisation/optim11_mads_parallel_recycle/system/outerDict", line: 109, contains: "evaluationBlock  4;",
    says: "optim11 polls its ammonia loop in blocks of four, on four processes" },
  { id: "optim12", file: "tutorials/steady/optimisation/optim12_mads_search/system/outerDict", line: 105, contains: "search          quadratic;",
    says: "optim12 is optim07's problem with the quadratic search switched on" },
  { id: "optim13", file: "tutorials/steady/optimisation/optim13_column_relaxation_biegler/system/outerDict", line: 23, contains: "method  columnRelaxation;",
    says: "optim13: the feed tray of a benzene and toluene column by relaxation" },
  { id: "optim14", file: "tutorials/steady/optimisation/optim14_column_relaxation_mt1/system/outerDict", line: 19, contains: "method  columnRelaxation;",
    says: "optim14: the MT1 column, 114 continuous variables" },
  { id: "optim15", file: "tutorials/steady/optimisation/optim15_column_relaxation_optim06_twin/system/outerDict", line: 23, contains: "method  columnRelaxation;",
    says: "optim15: optim06's question by relaxation, a 14-stage superstructure" },
];

/** The optim06 case this chapter reads, and the golden rows its typed numbers equal. */
export const OPTIM06 = "tutorials/steady/optimisation/optim06_integer_stages";

export interface RunRow {
  n: number;
  verdict: "failed" | "not converged" | "converged";
  /** V_strip, kmol/s, as the enumeration table prints it. */
  v: number | null;
  /** The optimal reflux ratio, or the box edge the run stopped on. */
  r: number | null;
  /** The multiplier of x_D_LK >= 0.98, reported by the run; null where the run did not converge. */
  lambda: number | null;
  why: string;
}

/** What the shipped optim06 prints, one row per stage count, recorded from a
 *  native run of this tree on 2026-11-24 (the test reads it back from the run
 *  the witness setup makes). */
export const RUN_ROWS: readonly RunRow[] = [
  { n: 8, verdict: "failed", v: null, r: null, lambda: null,
    why: "feedStage 8 must lie in 1..7: the column cannot be built with 8 stages and a feed stage of 8" },
  { n: 9, verdict: "not converged", v: 0.0778544, r: 6, lambda: null,
    why: "even R = 6, the top of its box, does not reach x_D_LK 0.98" },
  { n: 10, verdict: "not converged", v: 0.0778544, r: 6, lambda: null,
    why: "even R = 6, the top of its box, does not reach x_D_LK 0.98" },
  { n: 11, verdict: "not converged", v: 0.0778544, r: 6, lambda: null,
    why: "even R = 6, the top of its box, does not reach x_D_LK 0.98" },
  { n: 12, verdict: "converged", v: 0.0555833, r: 4.39648, lambda: 2.2797, why: "KKT satisfied" },
  { n: 13, verdict: "converged", v: 0.0417648, r: 3.401553, lambda: 1.2806, why: "KKT satisfied" },
  { n: 14, verdict: "converged", v: 0.03479, r: 2.899363, lambda: 0.83715, why: "KKT satisfied" },
];

/** The golden numbers the chapter types (tests/optimizers.test.ts holds each to
 *  the case's `expected`; bin/curate/check_lesson_typed_numbers.py holds the
 *  literals in this file). */
export const GOLDEN_TYPED = {
  vStrip: "0.03479", reflux: "2.8994", xDLK: "0.979999",
} as const;

/** The multiplier checked against the engine itself, recorded by hand on
 *  2026-11-24: optim06's variables block cut to 13 and 14 stages and the limit
 *  x_D_LK >= p moved in a scratch copy of the case; V_strip at 14 stages. */
export const SHADOW_CHECK = {
  /** [limit p, V_strip at 14 stages, kmol/s] */
  rows: [[0.979, 0.0339898], [0.9795, 0.0343811], [0.98, 0.03479], [0.9805, 0.0352188], [0.981, 0.0356679]] as const,
  lambdaPrinted: 0.83715,
};

/** The recorded answer of the decision card, one row per kind of problem. */
export const DECISION_ROWS: readonly { id: string; problem: string; method: string; gives: string; check: string }[] = [
  { id: "smooth", problem: "Smooth and differentiable, with constraints (a design with a purity limit and a duty budget)",
    method: "SQP (method sqp; in the engine)",
    gives: "The answer, the active constraints and a Lagrange multiplier on each: a shadow price. A KKT certificate with five numbers.",
    check: "The self-check line, the KKT block, and that the objective does not depend on a table or an integer the gradient cannot see." },
  { id: "integer", problem: "An integer decision (stages, a number of units) beside continuous ones",
    method: "Enumerate the integer, optimise the rest inside (integer true; in the engine)",
    gives: "One row per value, every failure shown, the best marked: the whole trade on one table.",
    check: "A row that failed or did not converge is a finding, not a gap: read its reason." },
  { id: "nonsmooth", problem: "Non-smooth, noisy or a black box: tables, piecewise correlations, regime switches, phase changes",
    method: "MADS (method mads; in the engine)",
    gives: "A point no poll direction improves on a mesh as fine as asked, with no slope computed and no multiplier.",
    check: "A repetition with other seeds tests it: it is a local method.  Constraints are met through a barrier, so many evaluations are used.  "
      + "The engine's recorded comparison on the shipped cases (the audit cited below) found that on the five smooth ones SQP "
      + "and Nelder-Mead reached the same optimum with fewer simulations, and holds no non-smooth flowsheet. On ctrl16, with no "
      + "constraint, MADS alone returned an objective twelve times the published one, at a point where the plant's mass balance "
      + "is broken. An optimiser refuses such a run: the driver replays the best point and stops, reporting no optimum, when "
      + "the model creates or loses matter (ClosureGuard); the closure is then added as a constraint." },
  { id: "first", problem: "A first look at an unconstrained problem of a few variables",
    method: "Nelder-Mead (the default word; in the engine)",
    gives: "A fast answer from values alone, and nothing about the constraints, which it does not take.",
    check: "Stopping is not proof: a restart from the answer; McKinnon's example shows why." },
];

export const OPT_LABELS: readonly string[] = ["ch:nelder-mead", "ch:sqp", "sec:sqp-shadow", "ch:active-set-qp"];
export const OPT_CASES: readonly string[] = [OPTIM06];

/** The chapter's opening paragraph: its summary. */
export const OPT_OPENING = "Optimising a flowsheet repeats the simulation at trial values of the decision variables and "
  + "compares the results.  Three methods are in use.  Nelder-Mead compares objective values only and takes no "
  + "constraint.  Sequential quadratic programming (SQP) models the cost by a quadratic and each limit by a straight "
  + "line, honours the limits and reports, for each active limit, a Lagrange multiplier, which is the shadow price of "
  + "that limit.  Mesh adaptive direct search (MADS) polls the points of a mesh, needs no slope, keeps integer "
  + "variables whole and has a convergence theory for functions that are not smooth.  The three are applied to one "
  + "problem of two variables, the stage count and the reflux ratio, in a smooth and a stepped version; the shipped "
  + "case optim06 then shows the enumeration of an integer variable, and a closing group reads the engine's MADS in parallel blocks, its search step and column design by relaxation, "
  + "with the largest case of the relaxation; a last group treats Bayesian "
  + "optimisation for the case in which one simulation is the expensive part.";


// ---- C587: the numbers of the worked examples, from the arithmetic -----------------------------------
const PB = pollBlockExample();
const SQ = quadraticThrough(SEARCH_EXAMPLE.fm, SEARCH_EXAMPLE.f0, SEARCH_EXAMPLE.fp);
const RC = { half: activeStages(14, [0.5, 0.5]), neigh: neighbourCounts(activeStages(14, [0.5, 0.5])) };
// ---- C1001: the numbers of optim14 and of the group on integer decisions, from optimizersMinlpFacts.ts ----
const M1 = mt1Facts();
const MC = mt1Counts();
const MV = mt1Visited();
const MS = mt1Split();
const MSTART = mt1Start();
const IS = integerSearchFacts();
const HT = halfTray();
const EM = enumerationAgainstMads();
const BOX6 = optim06BoxValues();
const SB = { lo: stageBlock(Math.trunc(HT.written)), hi: stageBlock(Math.trunc(HT.written) + 1) };
const P2 = problemSplit();
const pct = (x: number, d: number): string => x.toFixed(d);

export const OPT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Problem statement and test landscapes",
    body: "An optimisation problem of a flowsheet has decision variables, a cost to minimise and limits to respect.  "
      + "The test problem of this chapter has two decision variables, the number of stages s and the reflux ratio r, "
      + "one cost f and one limit, a {@purity|purity} specification.  The two functions are constructed for this chapter with "
      + "the shape of the shipped case optim06 (more stages, less reflux; a purity to reach); they are not a column "
      + "model.  In the smooth landscape the stage count is a real number, which no column can have and a gradient "
      + "method requires.  In the stepped landscape the stage count is rounded to a whole number, so that cost and "
      + "purity form a staircase in s with a jump at every half stage; a table look-up, a piecewise correlation or a "
      + "regime switch gives a flowsheet the same shape.  In the figure the shading is the cost (darker is dearer), "
      + "the dashed line is the limit g = 0 and the hatched side violates it.  A click on the plot reads the cost, "
      + "the purity and the limit at that point.",
    derivation: [
      { step: "Boil-up grows with the reflux ratio at a fixed distillate, and every stage is built and paid for, so "
          + "the cost is a reflux term plus a capital term per stage.",
        eq: String.raw`f(s,r) = (r+1) + c\,s_e` },
      { step: "More effective stages and more reflux separate better, with diminishing returns.  This purity is a "
          + "constructed function with that shape, not a derived law.",
        eq: String.raw`P(s,r) = 1-\exp\!\Big(-k\,(s_e-s_0)\,\frac{r}{r+1}\Big)` },
      { step: "The specification is written so that satisfied means a left-hand side at most zero, as the "
          + "engine writes every inequality.",
        eq: String.raw`g(s,r) = p_\mathrm{spec} - P(s,r) \le 0` },
    ],
    formula: String.raw`\begin{aligned}
\min_{s,\,r}\ & f(s,r) = (r+1) + c\,s_e\\
\text{subject to}\ & g(s,r) = p_\mathrm{spec} - P(s,r) \le 0,\qquad s_e = s\ \text{or}\ \text{round}(s)
\end{aligned}`,
    where: [
      { sym: "s", means: "the number of stages: real in the smooth landscape, rounded to a whole number in the stepped one, between 8 and 14" },
      { sym: "s_e", means: "the stage count the functions use: s itself (smooth) or s rounded to the nearest whole stage (stepped)" },
      { sym: "r", means: "the reflux ratio, between 1.5 and 6" },
      { sym: "f", means: "the cost to minimise, in arbitrary cost units: the boil-up r + 1 plus the capital c per stage" },
      { sym: "c", means: "the {@capital-cost|capital cost} of one stage in the same units, 1.6" },
      { sym: "P", means: "the purity reached, between 0 and 1; k = 0.6 and s_0 = 5 set how fast stages and reflux buy it" },
      { sym: "k", means: "the separation power of one stage at infinite reflux, 0.6" },
      { sym: "s_0", means: "the stage count below which the constructed function separates nothing, 5" },
      { sym: "g", means: "the limit written as g <= 0: the purity shortfall, positive where the specification is violated" },
      { sym: "p_\\mathrm{spec}", means: "the purity the design must reach, 0.98 (optim06 specifies 0.98 of x_D_LK)" },
    ],
    note: "Choupo does not hand an integer variable to a gradient method: the variable is enumerated, one full run "
      + "per value, which is the engine's treatment of the staircase in s.  The stepped landscape represents what "
      + "remains non-smooth after that.",
  },
  {
    n: 2,
    title: "Nelder-Mead simplex method",
    body: "Nelder-Mead keeps three points (a simplex) in two variables and computes no slope.  Each iteration reflects "
      + "the worst point through the centroid of the other two.  If the reflected point is better than the best, the "
      + "method tries twice the distance (expansion); if it is only better than the second, it is kept; otherwise the "
      + "worst point is pulled toward the centroid (contraction), and if that also fails every point moves toward "
      + "the best (shrink).  The method takes no constraint: the engine stops with a message when a case combines "
      + "constraints with it, and a penalty term is the author's decision.  Here the objective is f plus a penalty on "
      + "the violation, with a weight that is a guess.  Termination is decided on values, not on optimality: the "
      + "method reports convergence when the simplex is small or the values over it agree, so that on the stepped "
      + "landscape a flat step can end the search.",
    derivation: [
      { step: "The three points are ordered best, middle, worst, and the centroid of the best two is formed.",
        eq: String.raw`x_c = \tfrac12\,(x_b + x_m)` },
      { step: "The worst point is reflected through the centroid; the reflection is expanded if it beat the best.",
        eq: String.raw`x_r = x_c + \alpha\,(x_c - x_w),\qquad x_e = x_c + \gamma\,(x_r - x_c)` },
      { step: "Otherwise the worst point is contracted toward the centroid; if that fails every point is shrunk toward the best.",
        eq: String.raw`x_o = x_c + \rho\,(x_w - x_c),\qquad x_k \leftarrow x_b + \sigma\,(x_k - x_b)` },
    ],
    formula: String.raw`\phi(s,r) = f(s,r) + \mu\,\max\big(0,\,g(s,r)\big)`,
    where: [
      { sym: "\\phi", means: "the penalised objective Nelder-Mead minimises here: cost plus the weighted violation" },
      { sym: "\\mu", means: "the penalty weight, 1000 here, a guess; a small weight leaves the answer on the violating side of the limit, a large one turns the surface into a cliff" },
      { sym: "x_b", means: "the best point of the simplex" },
      { sym: "x_m", means: "the middle point" },
      { sym: "x_w", means: "the worst point" },
      { sym: "x_c", means: "the centroid of all points but the worst" },
      { sym: "x_r", means: "the reflected point" },
      { sym: "x_e", means: "the expanded point" },
      { sym: "x_o", means: "the contracted point" },
      { sym: "x_k", means: "any vertex, moved toward the best in a shrink" },
      { sym: "\\alpha", means: "the reflection coefficient, 1 (the engine's default)" },
      { sym: "\\gamma", means: "the expansion coefficient, 2" },
      { sym: "\\rho", means: "the contraction coefficient, 0.5" },
      { sym: "\\sigma", means: "the shrink coefficient, 0.5" },
    ],
    note: "The rules and defaults of the engine are written again in TypeScript for this chapter; the engine clips a "
      + "trial point into the box, and so does the chapter's version.",
  },
  {
    n: 3,
    title: "Termination of Nelder-Mead at a non-stationary point",
    body: "McKinnon (1998) gives a family of smooth, strictly convex functions of two variables on which Nelder-Mead, "
      + "with the standard coefficients and a specified initial simplex, contracts indefinitely toward (0, 0), where "
      + "the slope in y is not zero.  The engine's rules applied to the function end on the test of the function values and "
      + "report convergence.  A small simplex shows that the simplex became small, not that the point is stationary; "
      + "a restart from the answer is the check.",
    formula: String.raw`f(x,y) = \begin{cases} \theta\varphi\,|x|^{\tau} + y + y^{2} & x \le 0\\ \theta\,x^{\tau} + y + y^{2} & x \ge 0 \end{cases}`,
    where: [
      { sym: "f", means: "McKinnon's function, here with tau = 2, theta = 6 and phi = 60" },
      { sym: "x", means: "the first variable, the one whose second derivative of f jumps at x = 0" },
      { sym: "y", means: "the second variable: at x = 0 the function is y + y squared, which is lowest, minus one quarter, at y = minus one half" },
      { sym: "\\theta", means: "the coefficient of the right branch, 6" },
      { sym: "\\varphi", means: "the ratio of the two branches' coefficients, 60" },
      { sym: "\\tau", means: "the exponent of |x|, 2" },
    ],
    note: "McKinnon (1998) gives the function and the simplex; the proof is not reprinted.  The table of the example "
      + "is the engine's rules run on the function.",
  },
  {
    n: 4,
    title: "Sequential quadratic programming and the Lagrange multiplier",
    body: "SQP uses slopes.  At each point it measures the gradient of the cost and of the limit by forward finite "
      + "differences, builds a quadratic model of the cost (the Hessian of the Lagrangian, learnt by damped BFGS) and "
      + "a straight-line model of the limit, and solves that quadratic program for a step; the quadratic program is "
      + "the inner problem of the active-set QP chapter.  A merit function and a backtracking line search decide how "
      + "far to go.  At the answer the limit is active and carries a Lagrange multiplier, and the optimum satisfies the {@kkt-conditions|KKT conditions} that the group on optimality conditions states and the run's certificate checks.  The multiplier is the "
      + "rate at which the optimal cost rises as the limit is tightened, so that relaxing the limit by one unit gains "
      + "that much: a shadow price.  On the stepped landscape a finite-difference slope across a plateau is zero, the "
      + "quadratic program sees no reason to move the stage count, and the method reports a converged answer at the "
      + "plateau it started on.",
    derivation: [
      { step: "At the current point the cost is replaced by a quadratic model and the limit by its tangent line, in the step d.",
        eq: String.raw`\min_d\ \tfrac12\,d^{\mathsf T} B\, d + \nabla f^{\mathsf T} d\quad\text{subject to}\quad g + \nabla g^{\mathsf T} d \le 0` },
      { step: "At the optimum the gradient of the cost is balanced by the gradient of the active limit; the balance "
          + "factor is the multiplier (Nocedal and Wright, chapters 12 and 18).",
        eq: String.raw`\nabla f + \lambda\,\nabla g = 0,\qquad \lambda \ge 0` },
      { step: "The optimal cost equals the Lagrangian \\(f + \\lambda g\\) at the optimum.  The Lagrangian is stationary in "
          + "the variables there, so only its explicit dependence on the limit remains, and g contains p_spec with "
          + "unit coefficient (the envelope argument).",
        eq: String.raw`f^{*}(p_\mathrm{spec}) = \big(f + \lambda\,g\big)\big|_{x^{*}}\quad\Rightarrow\quad \frac{\mathrm{d}f^{*}}{\mathrm{d}\,p_\mathrm{spec}} = \lambda\,\frac{\partial g}{\partial p_\mathrm{spec}} = \lambda` },
    ],
    formula: String.raw`\lambda = \frac{\mathrm{d}f^{*}}{\mathrm{d}\,p_\mathrm{spec}}\qquad\quad\text{so}\quad \Delta f^{*} \approx \lambda\,\Delta p_\mathrm{spec}`,
    where: [
      { sym: "d", means: "the step the quadratic program proposes, from the current point" },
      { sym: "B", means: "the quadratic model's Hessian: an approximation of the Hessian of the Lagrangian, starting as the identity" },
      { sym: "\\nabla f", means: "the gradient of the cost, by forward finite differences" },
      { sym: "\\nabla g", means: "the gradient of the limit, by forward finite differences" },
      { sym: "\\lambda", means: "the Lagrange multiplier of the limit: zero when the limit is slack, positive when it is active", unit: "cost units per unit of purity" },
      { sym: "f^{*}", means: "the optimal cost, as a function of the purity limit" },
      { sym: "x^{*}", means: "the optimum" },
      { sym: "\\Delta f^{*}", means: "the change of the optimal cost when the limit moves" },
      { sym: "\\Delta p_\\mathrm{spec}", means: "the change of the purity limit" },
    ],
    note: "The SQP of this chapter follows the engine's structure, without the engine's Powell relaxation of an "
      + "infeasible QP and without its watchdog; on a landscape this small neither is needed, and the method stops "
      + "by name if the linearised limit cannot hold inside the box.  The multiplier is local: it prices the limit "
      + "at the optimum found.",
  },
  {
    n: 5,
    title: "Mesh adaptive direct search",
    body: "MADS (mesh adaptive direct search) needs no slope.  Around the current point it lays a mesh and polls a "
      + "few directions on it; if a poll point is better the method moves there and the mesh coarsens, if none is "
      + "it stays and the mesh refines.  The poll directions are random but complete (they positively span the "
      + "plane) and, as the mesh refines, become dense in every direction, which gives MADS a convergence theory on "
      + "functions that are not smooth.  An integer variable lives on a mesh no finer than one stage.  A constraint "
      + "is met through the progressive barrier: an infeasible point is accepted while its violation stays under a "
      + "threshold, and the threshold falls as the search proceeds.  Every poll point is drawn with a mark and "
      + "named in the table; the seed changes the random directions, and the table of twenty seeds shows that MADS "
      + "is a local method.",
    derivation: [
      { step: "The mesh size is tied to the poll size so that the mesh refines faster than the frame: this lets the "
          + "directions fill the space (Audet and Dennis 2006; NOMAD 4, Algorithm 2.1).",
        eq: String.raw`\delta_k = \min\big(\Delta_k,\ \Delta_k^{2}\big)` },
      { step: "The points of a frame around the current point are polled; a success enlarges the poll size, a failure "
          + "shrinks it by the factor tau.",
        eq: String.raw`P_k = \{\,x_k + \delta_k\,d\ :\ d \in D_k\,\},\qquad \Delta_{k+1} = \Delta_k/\tau\ \text{or}\ \tau\,\Delta_k` },
      { step: "The progressive barrier measures how much the limits are broken and discards any point above a "
          + "threshold that only falls (Audet and Dennis 2009).",
        eq: String.raw`h(x) = \max\big(0,\,g(x)\big)^2,\qquad h(x) \le h_\mathrm{max}` },
    ],
    formula: String.raw`\delta_k = \min\big(\Delta_k,\ \Delta_k^{2}\big),\qquad h(x) = \max\big(0,\,g(x)\big)^2 \le h_\mathrm{max}`,
    where: [
      { sym: "\\delta_k", means: "the mesh size at iteration k: the grid spacing on which every trial point lies" },
      { sym: "\\Delta_k", means: "the poll size (frame size): how far from the current point the poll reaches, never below the mesh size" },
      { sym: "P_k", means: "the poll set: the trial points of iteration k" },
      { sym: "x_k", means: "the current point (the poll centre) at iteration k" },
      { sym: "d", means: "a poll direction, an integer vector" },
      { sym: "D_k", means: "the set of poll directions of iteration k, four of them here: they positively span the plane" },
      { sym: "\\tau", means: "the mesh-size adjustment factor, 0.5: the poll size halves after a failure" },
      { sym: "h", means: "the aggregate violation of the limits, zero for a feasible point" },
      { sym: "g", means: "the limit, positive where violated" },
      { sym: "x", means: "a trial point" },
      { sym: "h_\\mathrm{max}", means: "the barrier threshold: an infeasible point above it is discarded; it only falls" },
    ],
    note: "Written from the papers, and differing from the engine's own `method mads;` (listed under the plot and in "
      + "Limits): the poll directions of the Audet-Custodio-Dennis erratum, the skeleton of Algorithm 2.1 of the "
      + "NOMAD 4 paper, and a simplified progressive barrier read from the survey of Larson, Menickelly and Wild.",
  },
  {
    n: 6,
    title: "Integer variables: the enumeration of optim06",
    body: "The shipped case optim06_integer_stages declares the number of stages integer: the driver runs the whole "
      + "SQP once for each value from 8 to 14, a new column each time, and prints every row, the failures included.  "
      + "The inner problem is to minimise the stripping boil-up V_strip over the reflux ratio R in [1.5, 6], subject "
      + "to x_D_LK >= 0.98.  Eight stages cannot be built with the case's feed stage.  Nine, ten and eleven stop at "
      + "the top of the reflux box without reaching the purity: not converged, with no multiplier of value.  Twelve, "
      + "thirteen and fourteen converge, and the cost falls as stages are added.  The multiplier of the purity "
      + "limit at 14 stages is the shadow price: tightening the purity by 0.001 costs about 0.001 times the "
      + "multiplier of boil-up, which the second table checks against the engine by moving the limit.",
    note: "The best row, 14 stages, is the stored result of the case: V_strip 0.03479 kmol/s at R 2.8994, x_D_LK 0.979999.  "
      + "Fourteen is also the largest stage count in the case's box, so the enumeration reports that more stages are "
      + "cheaper and stops where the box does; widening the box is a decision for the case's author.",
  },
  {
    n: 7,
    title: "Selection of a method",
    body: "The shape of the problem decides the method.  A smooth problem with constraints belongs to SQP, which "
      + "returns the answer and the shadow prices, and whose own certificate states whether they are to be believed.  "
      + "An integer is enumerated, with the remaining variables optimised inside each value.  A function with tables, "
      + "kinks, regime switches or noise belongs to MADS, at the price of many evaluations and a local answer.  "
      + "Nelder-Mead suits a first look at a small unconstrained problem, with the failure of McKinnon's function in mind.  "
      + "The no free lunch theorem of Wolpert and Macready (1997) states that, averaged over all objective functions "
      + "on a finite search space, every function equally likely, every search algorithm performs the same, random "
      + "search included.  A real problem is not drawn from all possible functions: it is smooth or not, "
      + "constrained, partly integer, noisy, and an algorithm is good for the class whose structure it exploits.  "
      + "The engine's recorded comparison on the shipped cases (cited below) agrees: where the problem is smooth, SQP "
      + "and Nelder-Mead do as well as MADS or better with fewer simulations, so that MADS pays for itself where "
      + "slopes cannot be trusted.  The table of the example runs the two landscapes of this chapter: SQP is exact "
      + "and cheapest on the smooth one and misled on the stepped one; MADS follows the steps but is slower and "
      + "local; Nelder-Mead does well on both, which are two variables with a penalty weight that happens to suit, "
      + "and pays elsewhere (the weight to be guessed, McKinnon's termination, growth with the number of variables).",
  },
];

/** C587 (2026-12-08): the closing group on MADS in parallel blocks, the search step and column relaxation.
 *  Numbered after the Bayesian card's steps (8-13), so the chapter's numbers run 1..19 without a gap. */
export const OPT_MADS_STEPS: readonly LessonStep[] = [
  {
    n: 14,
    title: "MADS in parallel: blocks of poll points",
    body: "A poll of MADS tries 2n points around the best point found, n being the number of variables, and keeps the first "
      + "that is better.  The poll points do not depend on each other, so their simulations can run together.  The engine "
      + "writes the poll as one list before any simulation starts: direction 1 plus and minus, direction 2 plus and minus, and so on, "
      + "then the reduced poll of the second centre.  The list is consumed in blocks of b consecutive points "
      + "(`evaluationBlock`, 1 by default).  Every point of a block is simulated, on up to p processes (`threads`), and the "
      + "results are read back in list order, whatever the order in which they finished.  The first dominating point in "
      + "list order is kept, and the list stops after its block.  The history is therefore a function of b and of the list; "
      + "the number of processes changes the clock and nothing else.  The worked example is the poll of "
      + `a two-variable cost from the centre (0.5, 0.5) with poll size 0.25: the four points are (0.75, 0.5), (0.25, 0.5), (0.5, 0.75) and (0.5, 0.25), `
      + `with costs ${PB.values.map((v) => v.toFixed(4)).join(", ")} against ${PB.fCentre.toFixed(4)} at the centre, so the third point is the first to improve.  `
      + `With b = 1 the poll simulates ${PB.rows[0]!.simulations} points in ${PB.rows[0]!.rounds} rounds; with b = 2, ${PB.rows[1]!.simulations} points in ${PB.rows[1]!.rounds} rounds; `
      + `with b = 4, ${PB.rows[2]!.simulations} points in ${PB.rows[2]!.rounds} round.  The point kept is the third in all three, and the 4th point, which `
      + "b = 2 and b = 4 simulate and b = 1 skips, is the price of waiting for fewer rounds.",
    formula: String.raw`T_{\mathrm{block}} = \left\lceil \frac{b}{p} \right\rceil t_{\mathrm{sim}},\qquad K = \left\lceil \frac{m}{b} \right\rceil`,
    where: [
      { sym: "T_{\\mathrm{block}}", means: "the waiting time of one block of poll points" },
      { sym: "b", means: "the block size: poll points started together (evaluationBlock)" },
      { sym: "p", means: "the number of processes running at once (threads)" },
      { sym: "t_{\\mathrm{sim}}", means: "the time of one simulation of the flowsheet" },
      { sym: "K", means: "the number of blocks the poll list can need, at most" },
      { sym: "m", means: "the number of points of the poll list" },
    ],
    derivation: [
      { step: "A block of b independent simulations on p processes needs as many rounds as p goes into b, rounded up; each round lasts one simulation.",
        eq: String.raw`T_{\mathrm{block}} = \lceil b/p \rceil\, t_{\mathrm{sim}}` },
      { step: "A list of m points is cut into blocks of b; the poll stops after the block that holds the first improvement, so the number of blocks is at most the quotient rounded up.",
        eq: String.raw`K \le \lceil m/b \rceil` },
    ],
    note: "Theory Guide, 'Evaluating the poll in blocks', with the self-check that block 1 equals the one-point poll and that block 4 gives the same history on one and on four threads.",
  },
  {
    n: 15,
    title: "The search step: speculative and quadratic",
    body: "Before the poll, an iteration may run a search: any rule that names points on the mesh.  A success ends the iteration and "
      + "skips the poll; a failure has spent the search's own simulations.  The engine has two rules, both opt-in (`search none` is the default, "
      + "and then no number of the run moves).  The speculative rule simulates one point further along the last successful step.  The "
      + "quadratic rule fits, around the best point, a quadratic model of the cost and of each limit through the points already simulated "
      + "within 2 frames, and simulates the model's minimiser, rounded to the mesh.  In one variable the model through three values is "
      + `m(u) = c + g u + h u^2/2.  With the values ${SEARCH_EXAMPLE.fm}, ${SEARCH_EXAMPLE.f0} and ${SEARCH_EXAMPLE.fp} at u = -1, 0 and 1: `
      + `c = ${SQ.c}, g = (${SEARCH_EXAMPLE.fp} - ${SEARCH_EXAMPLE.fm})/2 = ${SQ.g.toFixed(2)}, h = ${SEARCH_EXAMPLE.fp} - 2(${SEARCH_EXAMPLE.f0}) + ${SEARCH_EXAMPLE.fm} = ${SQ.h.toFixed(2)}, `
      + `so the minimiser is u* = ${SQ.u.toFixed(2)} and the model predicts ${SQ.m.toFixed(3)}.  That point lies beyond the three simulated ones: the search steps where the bowl says the bottom is, and one simulation tells whether the bowl was right.`,
    formula: String.raw`m(u) = c + g\,u + \tfrac12 h\,u^{2},\qquad u^{*} = -\frac{g}{h},\qquad c = f_{0},\; g = \frac{f_{+} - f_{-}}{2},\; h = f_{+} - 2 f_{0} + f_{-}`,
    where: [
      { sym: "m", means: "the model: a quadratic through the three simulated values" },
      { sym: "u", means: "the position along the direction, in frames from the centre" },
      { sym: "c", means: "the model's value at the centre" },
      { sym: "g", means: "the slope of the model at the centre" },
      { sym: "h", means: "the curvature of the model, positive for a bowl" },
      { sym: "u^{*}", means: "the minimiser of the model" },
      { sym: "f_{-}", means: "the simulated cost one frame before the centre" },
      { sym: "f_{0}", means: "the simulated cost at the centre" },
      { sym: "f_{+}", means: "the simulated cost one frame after the centre" },
    ],
    derivation: [
      { step: "Matching the three values fixes the three coefficients: the centre gives c, the difference of the outer values gives the slope, and their second difference gives the curvature.",
        eq: String.raw`m(0) = f_{0},\quad \frac{m(1) - m(-1)}{2} = g,\quad m(1) - 2m(0) + m(-1) = h` },
      { step: "The slope of the model vanishes at its minimiser, which exists as a minimum only where the curvature is positive.",
        eq: String.raw`m'(u^{*}) = g + h\,u^{*} = 0` },
    ],
    note: "Theory Guide, 'The search step'; the engine's models are in several variables (least squares when enough points, minimum Frobenius norm when fewer) and of each limit as well.",
  },
  {
    n: 16,
    title: "Column design by relaxation: stages as a continuous variable",
    body: "The number of stages is an integer, and the enumeration of optim06 pays one whole optimisation per value.  Relaxation makes the count "
      + "a real number.  A column of N stages becomes a superstructure: the liquid returned from the condenser may enter at any of the first few "
      + "stages by shares c_k, and the stages above the return are dry.  Returned all at stage 1, all N stages work; returned all at stage 2, "
      + "N - 1 work.  Returned in halves at stages 1 and 2 of a 14-stage superstructure, "
      + `${RC.half.toFixed(1)} stages work.  A feed is spread the same way over its candidate stages.  The shares are continuous variables, `
      + "one smooth problem results, and an interior-point method solves it.  Its answer can be fractional: a column that does not exist.  The engine then builds the ordinary columns next to it "
      + `(for a relaxed count of ${RC.half.toFixed(1)}: ${RC.neigh.join(", ")} stages, and each feed one stage either side), solves each and keeps the best.`,
    formula: String.raw`N_{\mathrm{active}} = \sum_{k} c_k\,(N - k + 1),\qquad \sum_{k} c_k = 1,\qquad 0 \le c_k \le 1`,
    where: [
      { sym: "N_{\\mathrm{active}}", means: "the number of stages that carry liquid: the relaxed stage count" },
      { sym: "c_k", means: "the share of the reflux returned at candidate stage k" },
      { sym: "N", means: "the number of stages of the superstructure" },
      { sym: "k", means: "the candidate stage, counted from the top: stage 1 is directly under the condenser" },
    ],
    derivation: [
      { step: "Liquid returned at stage k reaches stages k to N, so the reflux part c_k feeds N - k + 1 working stages.",
        eq: String.raw`N_{\mathrm{active}} = \sum_{k} c_k\,\big(N - k + 1\big)` },
      { step: "The Theory Guide's example, an eight-stage column with shares 0.408, 0.592 and 0 on stages 1 to 3, reproduces its printed count.",
        eq: String.raw`0.408 \cdot 8 + 0.592 \cdot 7 = 7.408` },
    ],
    note: "Kraemer, Kossack and Marquardt (2009), superstructure (a), p. 6752; Theory Guide, 'The relaxed column design problem'.  The relaxed value bounds the integer optimum only if the relaxed problem was solved to its global optimum, which nothing in the run proves.",
  },
  {
    n: 17,
    title: "The engine's runs: optim11, optim12, optim15 and optim13",
    body: "Four shipped cases carry the group.  optim11 polls an ammonia loop in blocks on a pool of processes; its wall times are quoted from its header, because one run takes tens of seconds on a laptop.  "
      + "optim12 is optim07's problem with the quadratic search switched on, and is run in the page.  optim15 and optim13 are the two relaxation cases that finish in about a second, and are run in the page too.  "
      + "optim15 asks optim06's question by relaxation: the least reboiler duty for a benzene purity of 0.98, on a 14-stage superstructure with the reflux returned over stages 1 to 7 and the feed fixed on stage 8.  "
      + "The loose step begins at 11 active stages, passes through fractional counts while the interior-point iterations cut the objective, and ends with all the reflux on stage 1: 14 stages, shares integral to 8e-8.  "
      + "The neighbourhood tries 13, 14 and 15 stages; 15 is inadmissible, because no reflux candidate lies above stage 1.  The best column is the 14-stage one, and its fingerprint equals its table row's bit for bit.  "
      + "optim13 is the book problem of Biegler, Grossmann and Westerberg (Table 17.4): the feed tray of an eight-stage column, six candidates.  The relaxed shares come out integral on one stage and the neighbouring feed stages are worse.  "
      + "Both runs are comparisons, not checks: the book's pressures and vapour pressures differ from the case's, and the stored results of the case hold what the run prints, which is not a proof that it is right.  The engine runs below are executed in the page.",
    note: "Theory Guide, 'The witnesses as tutorials'; the headers of optim13 and optim15.",
  },
  {
    n: 18,
    title: "The largest witness: optim14 and the MT1 problem",
    body: "optim14 is problem MT1 of Viswanathan and Grossmann (1993): a three-component column with two feeds, at most 40 trays, the objective r plus the number of trays.  "
      + `The relaxation spreads the reflux over ${MC.refluxCandidates} candidate stages and each feed over ${MC.feedCandidates[0]}: ${MC.relaxationVariables} variables with R and D.  The tight relaxed step converges to ${pct(M1.relaxed.nActive, 2)} active stages with fractional shares, and the ordinary columns around it are solved.  `
      + `The best has ${M1.nStages} active stages, feeds ${M1.feedsFromBottom.join(" and ")} from the bottom and R = ${M1.R.toFixed(4)}: an objective of ${f3(M1.objectivePaperForm)} in the paper's form (${f3(M1.objectiveEngine)} as the engine counts, the reboiler included).  The paper's design has ${MT1_PAPER.stages} stages and ${MT1_PAPER.objective}.  `
      + `The two problems are not identical: the case has one pressure where the paper has four.  The paper's design solved in the case's model needs R = ${M1.paperDesign.R.toFixed(4)} against the printed ${MT1_PAPER.reflux}, so the models nearly agree there; whether fewer than ${MT1_PAPER.stages} trays are feasible in the paper's own model is not determined.  `
      + "With the damped BFGS estimate of the curvature the same relaxed problem did not converge in 300 iterations.  The case keeps one secant estimate per response instead (options hessian rowSecant).  The run takes over ten minutes natively, so the page quotes it as recorded.",
    note: "Theory Guide, 'The witnesses as tutorials', the table of optim14; Viswanathan and Grossmann, Ind. Eng. Chem. Res. 32 (1993) 2942-2949, Tables VIII, XV and XVI.",
  },
  {
    n: 19,
    title: "The tricks nobody mentions: parallel MADS, its search and the relaxation",
    body: "Every device that the engine adds beyond the textbook formulas of this group is listed here, named, in one plain sentence, with why it is needed, what it can hide and the line of the run that announces it.  "
      + "A device that no log line announces says so.  The numbers are those of the engine runs of the group above.",
  },
];

export const OPT_LIMITS: readonly LessonLimit[] = [
  { id: "toy", title: "Constructed landscapes",
    body: "Two functions of two variables built for the figure.  They show how each method behaves on a smooth "
      + "surface and on a staircase, and state nothing about how many evaluations any of them needs on a real "
      + "flowsheet, where one evaluation is a recycle converging." },
  { id: "sqp", title: "SQP of this chapter",
    body: "Same pieces as the engine (finite-difference gradients, damped BFGS of the Lagrangian, the active-set QP, "
      + "an L1 merit and backtracking), written again in TypeScript, without Powell's relaxation of an infeasible QP "
      + "and without the watchdog.  The optim06 table is the engine's own run; the paths on the constructed "
      + "landscapes are not." },
  { id: "mads", title: "MADS of this chapter",
    body: "The MADS of this chapter follows the papers named in the references and is not the engine's `method mads;`.  "
      + "It differs in the poll directions (random LTMADS here, a Householder matrix of a Halton vector in the engine), "
      + "in polling every point (the engine ends the poll at the first dominating trial), in discarding a point "
      + "outside the box (the engine projects it onto the box and rounds integers) and in the barrier (simplified "
      + "here, the papers' three-way threshold update in the engine).  The seed table therefore describes these "
      + "directions only.  The mesh rule, the success and failure update and the integer mesh floor of one agree." },
  { id: "local", title: "Local methods",
    body: "None of the three finds the global optimum of a non-convex problem.  On the stepped landscape SQP ends on "
      + "the plateau it started on, and MADS ends on 13 stages, where 14 is cheaper, for most seeds (the table under "
      + "the MADS plot counts them); where a method ends depends on the start." },
  { id: "multiplier", title: "Local meaning of a multiplier",
    defines: [
      { id: "lagrange-multiplier", name: "Lagrange multiplier",
        terms: ["Lagrange multiplier", "Lagrange multipliers", "KKT multiplier", "KKT multipliers", "shadow price", "shadow prices"] },
    ],
    body: "The Lagrange multiplier, the shadow price, is the slope of the optimal cost against the limit at the optimum found, for a small "
      + "move: when the limit moves a lot, the active set or the curvature changes and the price with it.  It is "
      + "meaningful only at an answer that converged." },
  { id: "parallel-record", title: "The parallel timings are one recorded laptop",
    body: "The wall times of optim11 are the case header's table: one run per cell, on a laptop that other sessions were loading, so the shape is read and not the second digit.  "
      + "The browser runs the same list in one process, one point after another: the history is the same, the wall time is not shortened." },
  { id: "search-four-seeds", title: "Four seeds of one problem",
    body: "The search table of optim12 is four seeds of one problem of two variables, one of them an integer at its bound.  The quadratic search needed fewer simulations at every seed and stopped coarser at one of them; "
      + "on the two analytic problems of the self-check it needed more.  Both searches stay opt-in, and no rule follows from the table." },
  { id: "relaxation-local", title: "The relaxed optimum is local",
    body: "The run states that the relaxed optimum is a local one.  The neighbourhood of ordinary columns reaches stage counts within one of the relaxed count, so an integer optimum farther away is outside what the method looks at." },
  { id: "mt1-open", title: "optim14 does not settle the paper's problem",
    body: `The case finds ${M1.nStages} active stages where the paper prints ${MT1_PAPER.stages}, in a model with one pressure instead of four.  It is a better design of the case's problem; the paper's own was not solved here.  `
      + `The ${MV.skippedCounts.join(", ")}-stage columns were skipped because every ${MV.infeasibleCounts.join(", ")}-stage one that was run is infeasible, an assumption that the run announces.` },
  { id: "relaxation-scope", title: "What the relaxation stops on",
    body: "The method stops by name on more than one unit, a column model other than the full MESH, side draws, a postDict, integer variables and an evaluation pool; the neighbours are evaluated serially." },
];

/** Closed-form values of the constructed smooth landscape, for the problems:
 *  s* = s0 + L + sqrt(L / c), L = -ln(1 - p) / k; recomputed by tests/optimizers.test.ts. */
export const PROBLEM_VALUES = {
  /** p_spec = 0.95: s*, r*, f* */
  p95: { s: "11.76", r: "2.83", f: "22.64" },
  /** tightening 0.98 to 0.981: lambda dp and the exact change of f* */
  price: { predicted: "0.175", exact: "0.179" },
} as const;

export const OPT_QUIZ: readonly QuizQuestion[] = [
  {
    id: "q-nfl",
    q: "What follows from the no free lunch theorem for the choice of an optimiser for a flowsheet?",
    options: [
      "All optimisers give the same result on a flowsheet, so the cheapest is used",
      "No optimiser is best on every problem: the method is matched to the structure of the problem (smooth, constrained, integer, noisy)",
      "Random search is as good as SQP on a smooth constrained design",
      "The newest optimiser dominates the older ones",
    ],
    correct: 1,
    feedback: "The theorem averages over every possible function, equally weighted; a flowsheet belongs to a class "
      + "with structure, and a method that exploits that structure (SQP on a smooth problem, MADS on a non-smooth one) "
      + "does better than one that does not.  What is lost is the universal winner, not the value of choosing.",
    steps: [7],
    origins: ["reference"],
  },
  {
    id: "q-stepped-sqp",
    q: "On the stepped landscape the SQP of this chapter, started at 13.2 stages, reports KKT satisfied at 13 stages although 14 stages is cheaper.  What is the reason?",
    options: [
      "The active-set QP solver is wrong on discontinuous functions",
      "The penalty weight is too small",
      "The finite-difference slope of cost and limit along s is zero on a plateau, so nothing in the quadratic program moves s",
      "SQP cannot handle an inequality constraint",
    ],
    correct: 2,
    feedback: "A forward difference with a step of 1e-5 stays inside the plateau, so the measured slope in s is "
      + "exactly zero: the optimality conditions are satisfied in s, and the certificate holds for what the method "
      + "measured, not for the function.  This is why the engine enumerates an integer instead of handing it to a "
      + "gradient.",
    steps: [4],
    origins: ["page"],
  },
  {
    id: "q-shadow",
    q: "optim06 prints a Lagrange multiplier of 0.83715 on x_D_LK >= 0.98 at 14 stages.  What does it state?",
    options: [
      "The purity reached is 83.7 %",
      "Each extra stage costs 0.837 units",
      "Lowering the purity limit by 0.001 saves about 0.00084 kmol/s of stripping boil-up",
      "The limit is violated by 0.837",
    ],
    correct: 2,
    feedback: "The multiplier is the slope of the optimal boil-up against the purity limit, in kmol/s per unit of "
      + "x_D_LK.  Moving the limit by 0.001 and re-running the engine saved 0.00080 kmol/s: a price, valid for a "
      + "small move.",
    steps: [4, 6],
    origins: ["engine"],
  },
  {
    id: "q-nm-constraint",
    q: "A purity limit is added to a case that says method nelderMead.  What happens?",
    options: [
      "Nelder-Mead treats the limit as a bound and clips to it",
      "The run switches to SQP",
      "The limit is ignored with a warning",
      "The driver stops with a message: constraints need method sqp or mads, or a penalty term in the objective",
    ],
    correct: 3,
    feedback: "The driver stops when constraints meet Nelder-Mead; nothing switches and nothing is dropped.  The "
      + "penalty is the author's decision, with a weight to be chosen.",
    steps: [2],
    origins: ["engine"],
  },
  {
    id: "q-mads-mesh",
    q: "In MADS with mesh size min(Delta, Delta squared), a series of failed polls has brought the poll size Delta to 0.125 (level l = 3, halved at each failure).  What is the mesh size, and what does the next failure do?",
    options: [
      "Mesh size 0.125; the next failure leaves it unchanged",
      "Mesh size 0.0156; the next failure halves the poll size to 0.0625 and the mesh size falls to 0.0039",
      "Mesh size 0.0156; the next success halves the poll size",
      "Mesh size 0.25; the next failure doubles the poll size",
    ],
    correct: 1,
    feedback: "The mesh size is min(0.125, 0.125 squared) = 0.015625.  A failed poll marks the current point as a "
      + "minimum at this resolution, so the frame shrinks: Delta = 0.0625 and the mesh size is 0.0625 squared = "
      + "0.00390625.  A success enlarges the frame.",
    steps: [5],
    origins: ["page"],
  },
  {
    id: "q-which",
    q: "The boil-up of a flowsheet comes from a table look-up with a kink near the optimum, and the purity has a limit.  Which method fits?",
    options: [
      "SQP: its finite-difference slopes bridge the kink",
      "Nelder-Mead: constraints are not a problem for it",
      "None: a table cannot be optimised",
      "MADS: no slope is needed and constraints are met through the barrier",
    ],
    correct: 3,
    feedback: "SQP trusts slopes measured across a kink, Nelder-Mead takes no constraint, and a table is a function "
      + "like another.  MADS is built for this shape, at the price of many evaluations.",
    steps: [5, 7],
    origins: ["page"],
  },
  {
    id: "q-mckinnon",
    q: "Nelder-Mead stops with a small simplex and reports convergence.  Is the point a minimum?",
    options: [
      "Yes: a small simplex means the gradient is zero",
      "Not necessarily: on McKinnon's function it stops where the slope in y is not zero",
      "Yes, if the penalty weight is large enough",
      "Only if it expanded at least once",
    ],
    correct: 1,
    feedback: "A shrinking simplex shows that the simplex shrank.  McKinnon's smooth function makes the standard "
      + "rules contract toward (0, 0) indefinitely while f is lower just below that point (f(0, -0.5) = -0.25 "
      + "against f(0, 0) = 0), so the stop test reports convergence at a point that is not stationary.  A restart "
      + "from the answer checks it.",
    steps: [3],
    origins: ["page"],
  },
  {
    id: "q-closed-form",
    q: "On the smooth landscape the active limit gives s* = s_0 + L + sqrt(L / c) with L = -ln(1 - p_spec) / k.  For p_spec = 0.95 (s_0 = 5, k = 0.6, c = 1.6), what are s*, r* and f*?",
    options: [
      "s* = 13.54, r* = 3.23, f* = 25.89",
      "s* = 11.76, r* = 2.83, f* = 22.64",
      "s* = 10.00, r* = 2.83, f* = 19.83",
      "s* = 11.76, r* = 3.23, f* = 22.64",
    ],
    correct: 1,
    feedback: "L = ln 20 / 0.6 = 4.993 and sqrt(L / c) = 1.766, so s* = 5 + 4.993 + 1.766 = 11.76.  Then "
      + "a = L / (s* - s_0) = 0.7384, r* = a / (1 - a) = 2.83 and f* = r* + 1 + c s* = 22.64.  The first option is the "
      + "optimum for p_spec = 0.98.",
    steps: [1],
    origins: ["page"],
  },
  {
    id: "q-price",
    q: "At p_spec = 0.98 the multiplier of the smooth landscape is 174.6 cost units per unit of purity.  The limit is tightened to 0.981.  What change of the optimal cost does the multiplier predict, and how does it compare with the exact change?",
    options: [
      "0.175, against an exact change of 0.179: the multiplier is the slope at 0.98, and the optimal cost is convex in the limit",
      "0.175, against an exact change of 0.175: the price is exact for any move",
      "17.5, against an exact change of 0.179",
      "0.0017, against an exact change of 0.179",
    ],
    correct: 0,
    feedback: "Delta f* = lambda * Delta p = 174.6 * 0.001 = 0.175.  The exact optima are 25.892 at 0.98 and 26.071 at "
      + "0.981, a change of 0.179: the price grows as the limit tightens (183.5 at 0.981), so the slope at the start "
      + "of the move underestimates the change by 2 %.",
    steps: [4],
    origins: ["page"],
  },
  {
    id: "q-fd-cost",
    q: "A flowsheet with 20 decision variables takes 5 minutes to simulate.  SQP with forward finite differences needs n + 1 evaluations per iteration.  How long does one gradient take, and how much longer would central differences (2n evaluations) take?",
    options: [
      "20 evaluations, 100 min; central differences 200 min",
      "105 min; central differences 200 min",
      "21 evaluations, 105 min; central differences 40 evaluations, 200 min",
      "41 evaluations, 205 min; central differences 400 min",
    ],
    correct: 2,
    feedback: "Forward differences need the base point and one perturbed point per variable: 21 evaluations, "
      + "21 * 5 = 105 min per iteration (the engine's convention, cited under the SQP example).  Central "
      + "differences need 2 * 20 = 40 evaluations, 200 min.  The count of evaluations, not the arithmetic of the "
      + "optimiser, is the cost: the case for Bayesian optimisation below.",
    steps: [4, 8],
    origins: ["page"],
  },
  {
    id: "q-block-count",
    q: "A poll list has four points; the third is the first to improve.  The engine runs it with evaluationBlock 2.  How many simulations does the poll spend, and in how many rounds of waiting on two or more processes?",
    options: ["3 simulations, 3 rounds", "4 simulations, 2 rounds", "4 simulations, 1 round", "2 simulations, 1 round"],
    correct: 1,
    feedback: "The blocks are (1, 2) and (3, 4).  Block (1, 2) holds no improvement, so the list continues; block (3, 4) holds the third point, "
      + "the first dominating one in list order, and the fourth is simulated with it.  Four simulations in two rounds.  With evaluationBlock 1 the same poll "
      + "spends 3 simulations in 3 rounds; with 4, four simulations in one round.  The point kept is the third in every case.",
    steps: [14],
    origins: ["page"],
  },
  {
    id: "q-search-model",
    q: "The search step has simulated the cost at u = -1, 0 and 1 (frames from the centre) and found 3.0, 1.0 and 1.0.  Where does the quadratic model through the three values have its minimum?",
    options: ["u = 0", "u = 0.5", "u = 1", "u = -0.5"],
    correct: 1,
    feedback: "c = 1.0, g = (1.0 - 3.0)/2 = -1.0, h = 1.0 - 2(1.0) + 3.0 = 2.0, so u* = -g/h = 0.5 and the model predicts 1 - 0.5 + 0.25 = 0.75.  The minimum lies between the centre and the point at u = 1, "
      + "where the simulations read the same value: the bowl is symmetric about 0.5.",
    steps: [15],
    origins: ["page"],
  },
  {
    id: "q-active-stages",
    q: "A 14-stage superstructure returns the reflux over stages 1 and 2 with shares 0.25 and 0.75.  How many stages work, and which ordinary columns does the neighbourhood try?",
    options: ["13.75 stages; 12 to 15", "13.5 stages; 13 and 14", "13.25 stages; 12 to 15", "13.25 stages; 13 and 14 only"],
    correct: 2,
    feedback: "N_active = 0.25 (14) + 0.75 (13) = 3.5 + 9.75 = 13.25.  The neighbourhood tries the floor and the ceiling, 13 and 14, and one more each side, 12 and 15; "
      + "a stage count outside the declared reflux candidates is listed inadmissible and not run.",
    steps: [16],
    origins: ["page"],
  },
];

// ---- C587: records and plain-words paragraphs (origin: reference) ---------------------------------------

/** optim11's wall-time table, as its outerDict header prints it (laptop, 10 cores, machine not idle, one run per cell).
 *  Rows: evaluationBlock; columns: wall seconds on 1, 4 and 8 threads; simulations. */
export const PARALLEL_RECORD = {
  file: "tutorials/steady/optimisation/optim11_mads_parallel_recycle/system/outerDict",
  rows: [
    { block: 1, wall: [27.5, 26.5, 24.4], simulations: 77 },
    { block: 4, wall: [27.5, 21.5, 18.6], simulations: 106 },
    { block: 8, wall: [24.5, 18.0, 16.4], simulations: 110 },
  ],
  perEvaluation: "one simulation of the ammonia loop takes about 0.3 s, against 4 ms for optim07's column; a forked evaluation costs about 9 ms more than an in-process one",
} as const;

/** optim12's search table, as its outerDict header prints it: simulations and the final V_strip (kmol/s) by seed. */
export const SEARCH_RECORD = {
  file: "tutorials/steady/optimisation/optim12_mads_search/system/outerDict",
  /** [simulations, final V_strip above optim06's optimum, in 1e-6 kmol/s] as the header prints them */
  seeds: [
    { seed: 0, none: [127, 31], speculative: [109, 31], quadratic: [102, 1] },
    { seed: 1, none: [147, 11], speculative: [120, 31], quadratic: [96, 28] },
    { seed: 2, none: [150, 4], speculative: [133, 4], quadratic: [108, 11] },
    { seed: 3, none: [174, 1], speculative: [187, 1], quadratic: [88, 62] },
  ],
  mean: { none: 149.5, speculative: 137.3, quadratic: 98.5 },
  optim06: 0.034790,
} as const;

/** optim14 (MT1): the paper's column beside the recorded run and the paper's design in the case's model
 *  (optimizersMinlpFacts.ts); the same table as docs/theoryGuide.tex, sec:column-relaxation-witnesses. */
export const MT1_RECORD = {
  file: "docs/theoryGuide.tex (sec:column-relaxation-witnesses)",
  rows: [
    { what: "relaxed NLP (paper's form)", paper: "18.647 (fractional)", choupo: `${f3(M1.relaxedPaperForm)} (fractional)`, same: "-" },
    { what: "best design, active stages", paper: String(MT1_PAPER.stages), choupo: String(M1.nStages), same: `${M1.paperDesign.stages} (fixed)` },
    { what: "feeds, from the bottom", paper: MT1_PAPER.feedsFromBottom.join(", "), choupo: M1.feedsFromBottom.join(", "), same: `${T.mt1PaperDesign.feedsFromBottom.join(", ")} (fixed)` },
    { what: "reflux ratio r", paper: String(MT1_PAPER.reflux), choupo: M1.R.toFixed(4), same: M1.paperDesign.R.toFixed(4) },
    { what: "objective in the paper's form (r + trays)", paper: String(MT1_PAPER.objective), choupo: f3(M1.objectivePaperForm), same: f3(M1.paperDesign.objectivePaperForm) },
    { what: "distillate, kmol/h", paper: String(MT1_PAPER.distillate_kmol_h), choupo: f3(MS.goldenD), same: f3(M1.paperDesign.D_kmol_h) },
  ],
} as const;

/** optim14 as the generator recorded it (bin/curate/c1001_minlp_runs.py; native, hessian rowSecant): the lines of the log the
 *  page quotes.  Not run by a test: the run is too long for the witness setup. */
export const MT1_LOG = {
  looseLine: T.mt1Head.looseLine,
  tightLine: T.mt1Head.tightLine,
  relaxed: { objective: T.mt1Head.relaxed.objective, nActive: T.mt1Head.relaxed.nActive, fractional: T.mt1Head.relaxed.largestFractionalShare, solves: T.mt1Head.relaxed.columnSolves },
  best: { stages: T.mt1Neighbourhood.best.stages, objective: T.mt1Neighbourhood.best.objective, gap: -T.mt1Neighbourhood.gap,
    neighbourhoodSolves: T.mt1Neighbourhood.columnSolves, replayIdentical: T.mt1Neighbourhood.replayIdentical },
} as const;

export const PARALLEL_PARAS: readonly string[] = [
  "A direct search polls: it tries a few points around the best one found and keeps the first that is better.  Each try is one run of the flowsheet.  The runs of one poll do not depend on each other, so they can be started together, as several cooks can start several dishes at once.",
  "Starting them together carries one risk: the answer must not depend on which run finishes first.  The rule that removes the risk is a list.  The poll points are written in a fixed order before any run starts, the runs of a block are started together, and the results are read back in list order, whatever the order in which they finished.  The same case on one process and on eight then gives the same history, line for line.",
  "What does change the history is the size of the block.  A block of one is the ordinary poll, one point at a time.  A block of four starts four runs at once and reads them in order: the search may spend simulations on points that the block of one would have skipped, and waits for fewer rounds.  That is a different search, not the same search made faster.",
];

export const SEARCH_PARAS: readonly string[] = [
  "A poll looks around the best point in a fixed pattern: a step forward and a step back along each direction.  A search may look anywhere on the mesh before the poll starts.  If the search finds a better point, the poll is skipped and its simulations are saved; if not, the poll runs as usual and only the search's own simulations were spent.",
  "The first rule, speculative, is the walker's habit: when the last step was a success, take the same step again.  One point, one simulation.",
  "The second rule, quadratic, fits a bowl through the points already simulated near the best one, a bowl for the cost and one for each limit, and goes to the bottom of the bowl.  The bowl is drawn from simulations already paid for; its bottom is found by running MADS on the bowl, which costs no simulation.  Only the one point it names is simulated.",
  "When no bowl can be fitted, because the points are too few or lie on a line, the log says so and the speculative point stands in.",
];

export const RELAX_PARAS: readonly string[] = [
  "An integer variable such as the number of stages cannot be handed to a gradient.  The enumeration of optim06 runs the whole optimisation once for each value.  Relaxation takes the other road: it lets the count be a real number, solves one smooth problem, and rounds afterwards.",
  "A column of 14 stages becomes a superstructure.  The liquid returned from the condenser may enter at stage 1, and then all 14 stages work, or at stage 2, and then stage 1 is dry and 13 work.  Returned half at one and half at the other, 13.5 stages work: the count has become a number that can move smoothly.  The feed is treated the same way, a share on each candidate stage.",
  "The smooth problem is solved by an interior-point method, and its answer may be a column that does not exist, with fractional shares.  The engine then builds the ordinary columns next to it, one stage more and one fewer, the feed one stage up and down, solves each and keeps the best.  The relaxed answer is a guide to where to look; the design is an ordinary column.",
];

export const MT1_PARAS: readonly string[] = [
  `The third case, MT1, is the largest of the page: ${MC.relaxationVariables} continuous variables, two feeds, ${MC.nSuperstructure} stages.  The relaxed answer stays fractional, ${pct(M1.relaxed.nActive, 2)} stages, and the ordinary columns on either side of it decide: every ${MV.infeasibleCounts.join(", ")}-stage column that was run fails the purities within the reflux limit, and the ${M1.nStages}-stage ones meet them.  Each stage removed costs less than 0.1 in reflux ratio and saves one, so the least objective is that of the shortest column found to meet the purities.`,
];

/** One device of the engine beyond the textbook formula: named, in one plain sentence, why, what it can hide, and the line that announces it. */
export interface Trick {
  n: number; group: "parallel" | "search" | "relaxation";
  name: string; plain: string; why: string; hides: string; log: string; cites: readonly string[];
}

export const TRICKS: readonly Trick[] = [
  { n: 1, group: "parallel", name: "Processes, not threads",
    plain: "The key threads starts forked child processes, one per simulation; in the browser the same list runs one point after another in the page's process.",
    why: "A simulation keeps its state in the process that runs it, and a fork gives every trial a private copy.",
    hides: "A gain in wall time appears only where one simulation is slow: optim11's loop takes about 0.3 s, and on optim07's 4 ms column the pool is slower (13 ms against 4 ms per evaluation).  A thread count above the machine's is capped by CHOUPO_THREADS, so threads 4 is not a promise.",
    log: "The back end and the thread counts go to stderr (\"[evaluation pool] mads: ...\"), not to the results; in the browser the back end reads serial.",
    cites: ["blockKeys", "poolLine", "serialBackend"] },
  { n: 2, group: "parallel", name: "The block belongs to the search",
    plain: "A block above 1 simulates points that the block of one would have skipped, so a different block is a different algorithm.",
    why: "Without extra points there is nothing to run together.",
    hides: "More simulations for fewer rounds of waiting: on optim11, 77 simulations at block 1 and 106 at block 4, with the optimum differing by 0.04 % in the objective across the three blocks.",
    log: "The header line \"evaluation: in the pool, block b (records classified in list order; the history is the same at any thread count)\".",
    cites: ["poolAnnounce", "runList"] },
  { n: 3, group: "parallel", name: "Reading in list order",
    plain: "The results of a block are classified in the order of the list, and the first dominating point in that order is kept, even where a later point of the block is better.",
    why: "It makes the history independent of which process finished first.",
    hides: "A better point later in the block is in the cache and may be used by a later iteration, but it is not the step of this iteration.",
    log: "Announced in the header line \"evaluation: in the pool, block b (records classified in list order; ...)\"; the iteration table shows only the outcome.",
    cites: ["firstDom"] },
  { n: 4, group: "parallel", name: "The cache",
    plain: "A point simulated before is not simulated again; it is counted as a cache hit.",
    why: "A mesh is revisited whenever the poll size returns to a value it had.",
    hides: "The simulations counted exclude the hits: the live run of optim12 reports 102 simulations and 22 cache hits.  A budget counted in simulations is a budget of new points.",
    log: "The poll and cached columns of the iteration table, and \"cache hits (not re-simulated): n\" in the end block.",
    cites: ["cacheHit", "cacheLine"] },
  { n: 5, group: "search", name: "The search is its own block",
    plain: "The points of the search are always simulated as a block of their own before the poll, whatever evaluationBlock is.",
    why: "It keeps the history the same at any thread count.",
    hides: "A search point costs a simulation whether or not it wins: the live run simulated 13 search points and won 7 iterations with them.",
    log: "Each iteration ends \"found by search (search point simulated)\" or \"found by poll\"; the end block prints \"search step: quadratic; n point(s) simulated, k iteration(s) improved by the search\".",
    cites: ["searchWord", "searchSummary"] },
  { n: 6, group: "search", name: "A model fitted to the cache, in frames",
    plain: "The model uses the simulated points within 2 frames of the centre, in coordinates measured in frames; with too few points it is the minimum-Frobenius-norm model, with enough it is least squares.",
    why: "Late in a run a continuous frame is a tiny fraction of its range while an integer's is still a whole step; in range coordinates the pivot test would switch the model off exactly when the run closes in.",
    hides: "A model through four points of two variables is one of many that fit them.  Points on a line, or all integers at the mesh floor, give no model.",
    log: "The search: line names the model (\"LS 9\", \"MFN 4\") or why none: \"no model (none (2 points < 3))\", \"MFN system singular\", \"LS pivot below 1e-10\".",
    cites: ["searchRadius", "fewPoints", "singular", "pivot", "searchLine"] },
  { n: 7, group: "search", name: "A MADS inside the MADS",
    plain: "The minimiser of the model is found by running MADS on the model, up to 2000 evaluations of the model and no simulation of the flowsheet.",
    why: "The model can be non-convex, with a limit model beside it, and the same derivative-free routine already handles integers and the progressive barrier.",
    hides: "The point found is the minimiser of the model, inside the box and the radius, not of the flowsheet.",
    log: "Announced in no log line; the line shows only the predicted cost (\"-> predicted f ...\").",
    cites: ["subMads"] },
  { n: 8, group: "search", name: "The speculative stand-in",
    plain: "When the models give no point, the speculative point, one more step along the last success, is simulated instead.",
    why: "It keeps the search from idling when the models cannot be fitted.",
    hides: "A run labelled quadratic can be partly speculative: the live run used the stand-in in 7 of its 26 iterations.",
    log: "\"=> no model point: speculative point instead\" on the iteration, and \"speculative fallback n iteration(s)\" in the end block.",
    cites: ["fallback", "searchSummary"] },
  { n: 9, group: "search", name: "What stops the run",
    plain: "The run stops when the poll size falls below the tolerance, not when the model says the bottom is reached.",
    why: "It is the termination of MADS, and the search does not change it.",
    hides: "A shorter run is a coarser one: at seed 3 the quadratic search used 88 simulations and ended 0.18 % above optim06's optimum, the worst answer of the twelve.",
    log: "\"status: converged (poll size below tolerance)\" in the end block.",
    cites: ["pollStop"] },
  { n: 10, group: "relaxation", name: "Loose, then tight",
    plain: "The relaxed problem is solved twice: first with the purity as declared, then with the purity written on the vapour of the candidate stages weighted by the shares.",
    why: "On a fractional reflux distribution the declared purity is a weak bound: liquid returned below stage 1 lets the upper stages carry the distillate.  The tight row coincides with the loose one where the shares are integral.",
    hides: "The tight step starts from the loose answer, so it inherits that answer's region.  On MT1 the loose step converged to a fractional answer and the tight step, started there, converged to another fractional one.",
    log: "The headers \"---- LOOSE: the purity as declared ----\" and \"---- TIGHT: eq. 17 ----\", and for each step a line \"converged (E_0 = ... <= tol ...)\" with the iteration count.",
    cites: ["relaxLoose", "relaxTight"] },
  { n: 11, group: "relaxation", name: "Shares renormalised",
    plain: "The shares written into the column are scaled to sum exactly to 1, and the gradients carry that scaling.",
    why: "The column stops on a sum that is off by more than 1e-12.",
    hides: "The optimiser's coordinates are not the printed shares; a share is the coordinate divided by the sum.",
    log: "Announced in no log line.",
    cites: ["relaxShares", "relaxCumulative"] },
  { n: 12, group: "relaxation", name: "What converged means for the interior point",
    plain: "A step is converged when its scaled KKT error E_0 is at most ipTol, and it stops after maxIter iterations whether converged or not.",
    why: "It is the test of Choupo-IP, the interior-point driver, used here unchanged.",
    hides: "A step that ends without that line is not a solution: in the native run of optim13 the loose step ends with \"restoration failed\", just above its tolerance, and it is the ordinary columns around it that converge; on MT1 both steps converge.  How the scaling inside E_0 is chosen is not explained simply on this page.",
    log: "\"converged (E_0 = ... <= tol ...); n iterations\" per step, or \"iteration limit (iteration limit 100 reached with E_0 = ...)\" when the step stopped on maxIter; then the count of curvature updates, \"BFGS n updates, k damped, s skipped\" or \"row secants n updates, s skipped\".",
    cites: ["relaxTol", "relaxMaxIter", "ipLimit"] },
  { n: 13, group: "relaxation", name: "Ordinary columns around the answer, from two starts",
    plain: "Each neighbour is a plain column whose reflux and distillate are optimised again, from the relaxed profile (start A) and from the unit's own seed (start B).",
    why: "A neighbour solved from one start could sit on another branch of the column's equations unseen.",
    hides: "The answer is the best of a neighbourhood of one stage either side: an integer optimum beyond it is outside the search.  When a stage count is infeasible at every feed position, the counts below it are skipped, which is an assumption and not a proof.  The neighbours run one after another.",
    log: "The table of the neighbourhood: every row, both starts, the objective, the status, the fingerprint; \"two steady states\" is printed when the starts disagree, and \"SKIPPED, not run\" for a count that was not tried.",
    cites: ["relaxStartA", "relaxSerial", "relaxInadm", "relaxSkip", "relaxPool"] },
  { n: 14, group: "relaxation", name: "The replay",
    plain: "The best ordinary column is run again with its winning start, and its fingerprint must equal the table row's.",
    why: "It proves that the printed row is the column that was solved.",
    hides: "It checks the bookkeeping and nothing about whether the column is the best design.",
    log: "\"REPLAY fingerprint ..., its table row ...: IDENTICAL (bit for bit)\".",
    cites: ["relaxReplay"] },
  { n: 15, group: "relaxation", name: "The relaxed value bounds nothing",
    plain: "The gap between the relaxed objective and the best ordinary column is printed and not attributed.",
    why: "The relaxed value is a bound only if the relaxed problem was solved to its global optimum, and no run proves that.",
    hides: `On MT1 the relaxed value, ${f3(M1.relaxed.objective)}, lies below the best column's ${f3(M1.objectiveEngine)}, as a bound would.  The sign alone proves nothing: another local optimum of the relaxed problem may lie lower.`,
    log: "\"The relaxed optimum is a local one; nothing here proves it global.\" and the \"GAP:\" line.",
    cites: ["relaxLocal", "relaxFrac"] },
  { n: 16, group: "relaxation", name: "The fences and the counting of the case",
    plain: "The bounds on r and D are the case's own, to keep the search finite, and the engine counts the reboiler as a stage: the objective r + stages is the paper's plus one.",
    why: "A search needs a box, and the engine's stage count includes the kettle.",
    hides: "A fence can decide the answer: on MT1 the reflux sits at its bound in the relaxed steps.  A comparison with a paper needs the same counting.",
    log: "Announced in no log line; the case headers state them.",
    cites: ["optim13", "optim14", "optim15"] },
];

// ---- C1001 (2026-12-20): the group "Integer decisions (MINLP)" ------------------------------------------
//  Design docs/design/c1001-minlp-section.md.  Every number below is read through optimizersMinlpFacts.ts
//  (golden rows, the cases' own lists, the recorded runs of bin/curate/c1001_minlp_runs.py).

export const MINLP_GROUP_TITLE = "Integer decisions (MINLP)";

export const OPT_MINLP_STEPS: readonly LessonStep[] = [
  {
    n: 20,
    title: "What a mixed-integer nonlinear program is",
    defines: [
      { id: "mixed-integer-program", name: "Mixed-integer nonlinear program",
        terms: ["mixed-integer nonlinear program", "mixed-integer nonlinear programme", "mixed-integer program", "MINLP"] },
      { id: "integer-variable", name: "Integer variable",
        terms: ["integer variable", "integer variables", "integer decision", "integer decisions"] },
    ],
    body: "A mixed-integer nonlinear program (MINLP) is an optimisation whose decision vector holds two kinds of entries, continuous variables and integer variables, tied by nonlinear equations.  "
      + "A continuous entry, such as the reflux ratio or the distillate rate, moves by any amount, however small.  An integer entry, such as the number of stages or the feed stage, moves by whole units, and each of its values is a different set of equations.  "
      + "Four shipped cases of this chapter are of this class, and the table under this step splits each into its two kinds of decision and names the method the case declares.  "
      + `optim06 and optim07 pose the same problem: one integer, the stage count in a box of ${BOX6} values, beside one continuous variable, the reflux ratio.  `
      + `optim14, the column of 1993, has three integer decisions (the stage count and the stage of each of its two feeds) beside two continuous ones; as posed, its integer space holds ${thousands(MC.columns)} different columns, counted under the table.  `
      + `optim17 has two, the stage count and the feed stage, beside the reflux ratio: ${IS.combinations} combinations.`,
    formula: String.raw`\min_{x,\,y}\; f(x, y)\quad \text{subject to}\quad g(x, y) \le 0,\qquad x_{\mathrm{lo}} \le x \le x_{\mathrm{hi}},\qquad \text{every entry of } y \text{ a whole number}`,
    where: [
      { sym: "x", means: "the continuous decisions (a reflux ratio, a distillate rate)" },
      { sym: "y", means: "the integer decisions (a number of stages, a feed stage)" },
      { sym: "f", means: "the objective, a number the simulation returns" },
      { sym: "g", means: "the limits, written so that satisfied means at most zero" },
      { sym: "x_{\\mathrm{lo}}", means: "the lower edge of the box of the continuous decisions" },
      { sym: "x_{\\mathrm{hi}}", means: "the upper edge of that box" },
    ],
    note: "Theory Guide, 'Integer decisions: the problem class and what a run certifies'.  The class is named mixed because of the two kinds of variable and nonlinear because of the column's equations; with linear equations it would be a mixed-integer linear program.",
  },
  {
    n: 21,
    title: "Why half a tray cannot be simulated",
    body: "The integer of a column is a count of equations, and that is why it cannot be handed to a gradient.  A column of N stages is N copies of the block of one {@equilibrium-stage|equilibrium stage}: "
      + "the material balances, the equilibrium relations, the summations and the enthalpy balance.  "
      + `For the two components of optim06 one stage carries ${SB.lo.perStage} unknowns and as many equations, so ${Math.trunc(HT.written)} stages are a system of ${SB.lo.unknowns} equations and ${Math.trunc(HT.written) + 1} stages a system of ${SB.hi.unknowns}.  `
      + `The two are systems of different size, and ${HT.written} names neither.  A parameter inside the equations, such as the reflux ratio, can be moved by a small amount and the answer followed; the number of equations moves by whole blocks.  `
      + `The recorded run under this step writes nStages ${HT.written} into a copy of optim06: the engine reads the whole part of the count, builds a column of ${HT.nStages} stages and ends with exit code ${HT.exitCode}; ${HT.linesNamingTheCount} lines of its output name the fraction.  `
      + "The enumeration of the engine treats the count in the same spirit: each integer value is a new unit, built again from the case's dictionary, never a sized column altered afterwards.",
    formula: String.raw`n_{\mathrm{eq}}(N) = N\,(2c + 3)`,
    where: [
      { sym: "n_{\\mathrm{eq}}", means: "the number of equations, and of unknowns, of the stage blocks of one column" },
      { sym: "N", means: "the number of stages, a whole number" },
      { sym: "c", means: "the number of components" },
    ],
    derivation: [
      { step: "One stage holds c liquid fractions, c vapour fractions, a temperature, a liquid flow and a vapour flow.",
        eq: String.raw`c + c + 3 = 2c + 3` },
      { step: "It is closed by c material balances, c equilibrium relations, two summations and one enthalpy balance, the same number.",
        eq: String.raw`c + c + 2 + 1 = 2c + 3` },
    ],
    note: "The count per stage is the textbook count of the MESH equations, the page's arithmetic.  Choupo reads only the whole part of a stage count, without saying so: write stage counts as whole numbers.",
  },
  {
    n: 22,
    title: "A continuous stand-in: the relaxation",
    defines: [
      { id: "continuous-relaxation", name: "Continuous relaxation",
        terms: ["continuous relaxation", "relaxed problem"] },
    ],
    body: "A continuous relaxation replaces the integer by continuous variables of a larger, different problem whose integer corners are the real columns.  "
      + "It never simulates a fractional column of the original model: it simulates a superstructure with split streams, each of which could be built.  "
      + "The engine's relaxation is the superstructure of the earlier section on column design by relaxation: the reflux and each feed are spread over candidate stages by shares, and the relaxed stage count is the weighted sum given there.  "
      + `A fractional count can be computed by hand before any optimisation.  optim14 starts with equal reflux shares on stages 1 to ${MC.refluxCandidates} of a ${MC.nSuperstructure}-stage superstructure, so its relaxed count at the start is ${pct(MSTART.activeStages, 1)}, `
      + `and with the reflux ratio the run lists as its start, ${MSTART.refluxStart}, the objective is ${pct(MSTART.objective, 1)}.  `
      + `A corner can be trusted because it is an ordinary column: the Theory Guide records that an eight-stage superstructure at an integer vertex equals the ordinary seven-stage column to the printed digits.  `
      + `Two of the shipped relaxations end on such a corner, with integral shares: optim15 on ${T.golden.optim15.nStages} stages with the feed on stage ${T.golden.optim15.feedStage}, and optim13 on ${T.golden.optim13.nStages} stages with the feed on stage ${T.golden.optim13.feedStage}.  `
      + `optim14 ends fractional, at ${M1.relaxed.nActive} active stages, and the next sections follow what the engine does from there.`,
    note: "Kraemer, Kossack and Marquardt (2009), superstructure (a); Theory Guide, 'The relaxed column design problem', paragraph 'Measured', for the corner identity.  The relaxed runs of optim15 and optim13 are executed in the page in the section on the engine's runs.",
  },
  {
    n: 23,
    title: "Searching several integer variables",
    defines: [
      { id: "integer-enumeration", name: "Exhaustive enumeration", terms: ["exhaustive enumeration", "integer enumeration"] },
      { id: "integer-neighbourhood", name: "Integer neighbourhood",
        terms: ["integer neighbourhood", "integer neighbourhoods", "neighbourhood of ordinary columns"] },
    ],
    body: "Exhaustive enumeration and the search of an integer neighbourhood are the two ends of the choice: the first solves the continuous problem once for every combination of the integers, the second only for the combinations next to a point already in hand.  "
      + "Between them stand a relaxation followed by rounding to neighbours and a surrogate that rounds before each simulation; {@branch-and-bound|branch and bound} and outer approximation are the two families of the literature that carry bounds.  "
      + "The table under this step gives, for each family, what it evaluates, what it costs in simulations, what its end states and where the engine runs it.  "
      + `The cost separates them.  With p integer variables of ${BOX6} values each, the exhaustive product costs ${BOX6} to the power p inner optimisations: ${[1, 2, 3].map((p) => integerCosts(p, BOX6).product).join(", ")} for one, two and three variables.  `
      + `A neighbourhood of radius one on the integer lattice has 3 to the power p, less one, neighbours: ${[1, 2, 3].map((p) => integerCosts(p, BOX6).neighbours).join(", ")}.  `
      + "With sqp, interiorPoint or nelderMead the engine makes either search over several integers, and each combination is one whole optimisation of the continuous variables.  "
      + "It tries every combination when the case asks for it, or when the box holds at most 50.  Otherwise it moves to the best neighbour in steps that halve down to one, and at a step of one it also changes two integers at a time.  "
      + `optim17 shows both.  Its stage count from ${IS.stages.min} to ${IS.stages.max} and its feed stage from ${IS.feeds.min} to ${IS.feeds.max} make ${IS.combinations} combinations.  `
      + `The neighbourhood search tried ${IS.near.subproblems} of them from ${IS.near.starts} starts, with ${thousands(IS.near.simulations)} simulations; the exhaustive search tried all ${IS.all.subproblems}, with ${thousands(IS.all.simulations)}, of which ${IS.all.byStatus.solved} were solved, ${IS.all.byStatus.infeasible} ended infeasible and ${IS.all.unknown} gave no state.  `
      + `Both end on the same design: ${IS.all.best.stages} stages, the feed on stage ${IS.all.best.feed}, R = ${IS.all.best.R.toFixed(4)}.  The agreement was measured on this column and is not a property of the search.  `
      + `On the one-integer problem both ends are in the stored results: one MADS run (optim07) ends on the same ${T.golden.optim07.nStages} stages as the enumeration (optim06), with a boil-up ${pct(EM.percentAbove, 3)} % above it.`,
    formula: String.raw`n_{\mathrm{product}} = v^{\,p},\qquad n_{\mathrm{neighbours}} = 3^{\,p} - 1`,
    where: [
      { sym: "n_{\\mathrm{product}}", means: "the number of inner optimisations of an exhaustive product" },
      { sym: "v", means: "the number of values of each integer variable" },
      { sym: "p", means: "the number of integer variables" },
      { sym: "n_{\\mathrm{neighbours}}", means: "the number of lattice points one unit away in at least one variable" },
    ],
    note: "Theory Guide, 'Several integer decisions', 'Integer decisions: the problem class and what a run certifies', 'The neighbourhood of ordinary columns' and 'Bounds, integers, failures'.  The simulation counts of the enumeration and of MADS on this problem are in the recorded comparison cited in the section on the selection of a method.",
  },
  {
    n: 24,
    title: "The column of 1993: how much of the space was visited",
    body: `On MT1 the tight relaxed step converges to ${M1.relaxed.nActive} active stages.  That is no column, so the ordinary columns around it decide.  `
      + `The posed space first.  An ordinary column of N stages inside the ${MC.nSuperstructure}-stage superstructure has N - 2 admissible positions for each feed, for N from ${MC.stageCountMin} to ${MC.stageCountMax}, so the space holds ${thousands(MC.columns)} columns, the sum of the squares from 1 to ${MC.stageCountMax - 2}.  `
      + `The engine's rule around the fractional count gives the counts ${MV.counts.join(", ")}, each with three positions of each feed: ${MV.tuples} columns, two starts each.  `
      + `The run takes them in the order ${T.mt1Neighbourhood.order.join(", ")}.  Every column of ${MV.feasibleCounts.join(" and ")} stages that it ran meets the purities, and none of those of ${MV.infeasibleCounts.join(" and ")} stages does within the reflux limit of ${M1.refluxMax}.  `
      + `The engine then skips the ${MV.skipped} columns of ${MV.skippedCounts.join(" and ")} stages, on the assumption that a shorter column does no better; it prints that this is not a proof.  So ${MV.ran} columns were run, ${pct(MV.percentOfSpace, 2)} % of the space.  `
      + `The best has ${M1.nStages} stages, the least count found to meet the purities, with its feeds on stages ${M1.feedsFromTop.join(" and ")} from the top, which are ${M1.feedsFromBottom.join(" and ")} from the bottom; the paper has ${MT1_PAPER.feedsFromBottom.join(" and ")}.  `
      + `Its objective, the reflux ratio plus the stage count, is ${f3(M1.objectiveEngine)} as the engine counts and ${f3(M1.objectivePaperForm)} in the paper's form, ${pct(M1.percentBelowPaper, 1)} % below the paper's ${MT1_PAPER.objective}.  `
      + `This is an answer to the case's problem and not a better answer to the paper's: the case has one pressure where the paper has four.  The paper's design of ${MT1_PAPER.stages} stages, solved in the case's model, needs R = ${M1.paperDesign.R.toFixed(4)} and costs ${f3(M1.paperDesign.objectiveEngine)} as the engine counts.  Whether fewer than ${MT1_PAPER.stages} trays are feasible in the paper's own model is not determined.  `
      + `The distillate is no evidence either way: the two purities and the feeds fix it, ${f3(MS.byBalance.D)} kmol/h by the balance and ${f3(MS.goldenD)} in the case's stored result, so the whole search is over the stage count, the feed stages and the reflux ratio.`,
    formula: String.raw`D = F\,\frac{z - x_B}{x_D - x_B},\qquad n_{\mathrm{columns}} = \sum_{m=1}^{N_{\max} - 2} m^{2}`,
    where: [
      { sym: "D", means: "the distillate rate", unit: "kmol/h" },
      { sym: "F", means: "the sum of the feeds", unit: "kmol/h" },
      { sym: "z", means: "the mole fraction of the light component in the summed feeds" },
      { sym: "x_B", means: "the mole fraction of the light component in the bottoms, at its limit" },
      { sym: "x_D", means: "the mole fraction of the light component in the distillate, at its limit" },
      { sym: "n_{\\mathrm{columns}}", means: "the number of ordinary columns of the posed problem" },
      { sym: "N_{\\max}", means: "the number of stages of the superstructure" },
      { sym: "m", means: "the number of admissible positions of one feed, N - 2 for a column of N stages" },
    ],
    note: "The stored results are those of the earlier section on optim14.  Viswanathan and Grossmann (1993), Tables XV and XVI, for the paper's column.  The assumption behind the skipped counts is stated in Theory Guide, 'The neighbourhood of ordinary columns'.",
  },
  {
    n: 25,
    title: "What the end of a run certifies",
    defines: [
      { id: "global-optimum", name: "Global optimum", terms: ["global optimum", "global minimum", "globally optimal"] },
      { id: "local-optimum", name: "Local optimum", terms: ["local optimum", "local minimum", "local optima"] },
    ],
    body: "A global optimum and a local optimum are different statements, and the end of a run makes one of three, in order of strength.  "
      + "The first, a global optimum, needs the whole integer space exhausted with each continuous subproblem solved to its own global optimum, or a bounding method on a convex problem.  A column's equations are nonconvex, "
      + "so the enumeration of optim06 states this much: the best of the local optima that the SQP found, one for each stage count, all of them on the table.  "
      + `The exhaustive search of optim17 states the same for the ${IS.combinations - IS.all.unknown} of its ${IS.combinations} combinations that gave a state.  `
      + "The second is a local optimum inside a declared integer neighbourhood.  The neighbourhood search states that no combination that differs by one in one or two integers is better.  MADS on an all-integer problem stops when a poll at its mesh floor of one fails, and one unit along each integer fails too; the column relaxation prints the best row of the columns that it ran.  "
      + "The integer search prints which of the two it proved, every combination or only the neighbours.  "
      + "The third is a feasible design with its balances closed and its replay identical to its table row, which every run of the engine checks, pass or fail.  "
      + `The relaxed value is a lower bound only when the relaxed problem was solved to its global optimum.  On MT1 the relaxed objective, ${f3(M1.relaxed.objective)}, lies below the ${f3(M1.objectiveEngine)} of the best column found, as a lower bound must.  `
      + "The run shows that the relaxed point is a local optimum and no more, so the gap between the two is printed and proves nothing; the engine prints that sentence itself.",
    note: "Theory Guide, 'Integer decisions: the problem class and what a run certifies'.  The {@kkt-conditions|KKT conditions} that each inner optimisation reports, and the {@lagrange-multiplier|Lagrange multiplier} it prints, hold for the continuous variables at one integer value; they say nothing across integer values.",
  },
  {
    n: 26,
    title: "Recall, and what the integer answers are worth",
    body: "Four questions close the group, to be answered from memory before the answers are opened; two open problems follow, with worked solutions.  "
      + "The limits at the foot of the chapter state what every integer answer of the engine is: the best of what was visited, and the run says whether that was everything.",
  },
];

/** Step 23: the families of search, as the table draws them.  `cites` are ids of CITATIONS; the last two rows are literature. */
export interface IntegerFamily {
  id: string; family: string; evaluates: string; cost: string; certifies: string; engine: string;
  origin: "engine" | "reference"; cites: readonly string[];
}
export const INTEGER_FAMILIES: readonly IntegerFamily[] = [
  { id: "enumeration", family: "exhaustive enumeration", origin: "engine", cites: ["integer", "enumeration", "severalIntegers", "searchUpTo", "searchEvery"],
    evaluates: "every combination of the integers; the continuous variables optimised inside each",
    cost: "one whole inner optimisation per combination: the product of the numbers of values",
    certifies: "the best of the inner optima found, with every row on the table",
    engine: "`integer;` on one variable with method sqp, interiorPoint or nelderMead: a new inner driver per value, the full table printed (optim06).  On several: integerSearch exhaustive, or auto up to enumerateUpTo combinations" },
  { id: "subproblems", family: "neighbourhood search with the continuous problem solved at each point", origin: "engine", cites: ["severalIntegers", "searchNeighbours", "searchUnknown", "optim17"],
    evaluates: "the combinations around the best one in hand, in steps that halve down to one, then two integers at a time; several starts",
    cost: "one whole inner optimisation per combination visited, within maxSubproblems",
    certifies: "no combination that differs by one in one or two integers is better: local",
    engine: "`integer;` on two or more variables with method sqp, interiorPoint or nelderMead: integerSearch neighbourhood (optim17)" },
  { id: "neighbourhood", family: "direct search on the integer lattice", origin: "engine", cites: ["madsFloor", "madsAxial", "madsIntStop", "optim07"],
    evaluates: "poll points around the best point in hand, on a mesh whose floor is one for an integer",
    cost: "a few simulations per poll, whatever the size of the box",
    certifies: "a point whose last poll at the mesh floor failed, one unit along each integer included: local",
    engine: "method mads: any number of integer variables, mixed with continuous ones (optim07)" },
  { id: "relaxation", family: "relaxation, then rounding to neighbours", origin: "engine", cites: ["relaxLoose", "relaxTight", "relaxCounts", "relaxInadm", "relaxSkip"],
    evaluates: "one smooth relaxed problem, then the ordinary columns next to its answer",
    cost: "two relaxed solves and two starts for each neighbouring column",
    certifies: "the best of the neighbouring columns that ran; the relaxed optimum is local",
    engine: "method columnRelaxation: three or four stage counts around the relaxed count, each moving feed one stage either side (optim13, optim14, optim15)" },
  { id: "surrogate", family: "rounding inside a surrogate", origin: "engine", cites: ["bayesRound"],
    evaluates: "points proposed by a statistical model of the objective, the integer rounded before each simulation",
    cost: "a declared budget of simulations",
    certifies: "the best point simulated within the budget",
    engine: "method bayesian: an integer variable is rounded before every simulation" },
  { id: "bounding", family: "branch and bound; outer approximation", origin: "reference", cites: [],
    evaluates: "a tree of relaxed subproblems cut by bounds; or continuous subproblems alternated with a linear master problem",
    cost: "set by how soon the bounds close",
    certifies: "the global optimum on a convex problem, between a lower and an upper bound",
    engine: "reference: Viswanathan and Grossmann solved MT1 with outer approximation" },
];

/** Step 26: recall, answers on demand. */
export const MINLP_RECALL: readonly { q: string; a: string }[] = [
  { q: `What changes between a column of ${Math.trunc(HT.written)} stages and one of ${Math.trunc(HT.written) + 1}?`,
    a: `The number of equations: one more block of material balances, equilibrium relations, summations and enthalpy balance, ${SB.lo.unknowns} against ${SB.hi.unknowns} for two components.` },
  { q: "What is a relaxed reflux share of 0.5 on stages 1 and 2?",
    a: "A real column with split reflux: half the reflux enters at each of the two stages of a superstructure.  It is a different column from the original model, and no stage is halved." },
  { q: "Why is a best row on the edge of a neighbourhood a warning?",
    a: "Nothing beyond the edge was tried, so the trend that led to the edge may continue past it.  The search has stopped where its list ended." },
  { q: "Which of the three statements does an `integer;` enumeration give?",
    a: "The first in form and the second in substance: every integer value was tried, and each inner optimum is the local one that the SQP found from its start." },
];

/** Step 26: two open problems, each with its worked solution (numbers by optimizersMinlpFacts). */
export const MINLP_PROBLEMS: readonly { id: string; title: string; statement: string; solution: readonly string[] }[] = [
  { id: "p1", title: "Cost of certainty on MT1",
    statement: `The posed integer space of MT1 holds ${thousands(MC.columns)} ordinary columns and the run solved ${MV.ran} of them.  Taking the cost of one continuous optimisation as equal for every column (an assumption), `
      + "how many times more work is the exhaustive enumeration than that run?  Which three reductions would a designer try first?",
    solution: [
      `Two starts for each column in both, so the ratio of the work is the ratio of the counts: ${thousands(MC.columns)} / ${MV.ran} = ${Math.round(MV.timesTheNeighbourhood)}.`,
      `The assumption is a rough one.  In the recorded run the infeasible columns took ${thousands(MV.infeasibleSolves)} of the ${thousands(MV.columnSolves)} column solves.`,
      "First, bound the stage count from a shortcut estimate of the minimum number of stages, which removes most of the low counts.",
      "Second, move the two feeds together, which turns the square of the feed positions into a line.",
      "Third, stop going down at the first stage count that is infeasible at every feed position, as the engine does.  That is an assumption and is to be stated with the answer.",
    ] },
  { id: "p2", title: "Read the split before the search",
    statement: `A two-feed column takes ${P2_INPUT.feeds[0].F} and ${P2_INPUT.feeds[1].F} kmol/h with light-component fractions ${P2_INPUT.feeds[0].z.toFixed(2)} and ${P2_INPUT.feeds[1].z.toFixed(2)}; `
      + `the light component is to be at least ${P2_INPUT.xD} in the distillate and at most ${P2_INPUT.xB} in the bottoms.  What is the distillate rate, and which decisions remain for the optimiser?`,
    solution: [
      `Light component fed: ${P2_INPUT.feeds[0].F} x ${P2_INPUT.feeds[0].z.toFixed(2)} + ${P2_INPUT.feeds[1].F} x ${P2_INPUT.feeds[1].z.toFixed(2)} = ${P2.lightFed.toFixed(0)} kmol/h of ${P2.F}, so z = ${P2.z.toFixed(2)}.`,
      `With both limits active, D = ${P2.F} x (${P2.z.toFixed(2)} - ${P2_INPUT.xB}) / (${P2_INPUT.xD} - ${P2_INPUT.xB}) = ${P2.D.toFixed(2)} kmol/h and B = ${P2.B.toFixed(2)} kmol/h.`,
      "The split is fixed by the balance.  What remains is the stage count and the two feed stages, which are integer, and the reflux ratio, which is continuous.",
    ] },
];

export const OPT_MINLP_LIMITS: readonly LessonLimit[] = [
  { id: "minlp-local", title: "Every integer answer is the best of what was visited",
    body: "An exhaustive search visits every combination of the integers and keeps a local optimum of the continuous variables at each; the neighbourhood search, MADS and the neighbourhood of the relaxation visit a part of the integer space.  "
      + "A run of the engine states a feasible design, closed and replayed, and which of the two searches it made.  It never states that a better design is excluded in the part that it did not visit." },
  { id: "minlp-truncation", title: "A stage count written with a fraction",
    body: `Choupo reads only the whole part of a stage count: nStages ${HT.written} runs as ${HT.nStages} stages, in silence (the recorded run of the group on integer decisions). A stage count is to be written as a whole number.` },
  { id: "minlp-unknown", title: "A combination with no state",
    body: "A combination of integers whose every simulation failed has an unknown value, and an unknown value is not a bad one.  The integer search counts such combinations beside its claim, "
      + `and the claim covers only the others.  In the exhaustive run of optim17 ${IS.all.unknown} of the ${IS.combinations} combinations gave no state.  Of these, ${IS.feedOutside} put the feed on the last stage or below it, where a column cannot be built; the other ${IS.all.unknown - IS.feedOutside} are columns whose value is not known.` },
];

const options4 = (key: number, others: readonly number[]): { options: string[]; correct: number } => {
  const all = [...others, key].sort((a, b) => a - b).map(String);
  return { options: all, correct: all.indexOf(String(key)) };
};
const Q1 = options4(integerCosts(2, BOX6).product, [2 * BOX6, integerCosts(3, BOX6).neighbours, integerCosts(3, BOX6).product]);

export const OPT_MINLP_QUIZ: readonly QuizQuestion[] = [
  {
    id: "q-minlp-product",
    q: `A column case declares nStages from ${T.declared.optim06.nStagesMin} to ${T.declared.optim06.nStagesMax} and a feed stage over ${BOX6} values, both integer.  How many inner optimisations does an exhaustive product cost?`,
    options: Q1.options,
    correct: Q1.correct,
    feedback: `${BOX6} values of each: ${BOX6} x ${BOX6} = ${integerCosts(2, BOX6).product}.  ${2 * BOX6} is the sum, ${integerCosts(3, BOX6).neighbours} is the number of lattice neighbours of three variables and ${integerCosts(3, BOX6).product} is the product for three.`,
    steps: [23],
    origins: ["page"],
  },
  {
    id: "q-minlp-edge",
    q: `The MT1 run ends with ${M1.nStages} stages.  Of the stage counts ${MV.lowest} to ${MV.highest}, none of the columns run with ${MV.infeasibleCounts.join(", ")} stages met the purities and those of ${MV.skippedCounts.join(", ")} were skipped.  What does the run show about shorter columns?`,
    options: [
      `${M1.nStages} stages is the least possible count, proved by the relaxation`,
      `Nothing, because the best is on the edge of what was run`,
      `The columns tried with one stage less fail within the reflux limit; that ${MV.skippedCounts.join(", ")} stages fail too is an assumption`,
      `A column of ${MV.skippedCounts.join(", ")} stages was run and is infeasible`,
    ],
    correct: 2,
    feedback: `The ${MV.infeasibleCounts.join(", ")}-stage columns were run at nine feed positions and all were infeasible with the reflux ratio held at or below ${M1.refluxMax}.  The engine then skips the shorter ones and prints that this is an assumption, not a proof.`,
    steps: [24],
    origins: ["engine", "page", "reference"],
  },
  {
    id: "q-minlp-bound",
    q: `The relaxed objective of the MT1 run is ${f3(M1.relaxed.objective)} and the best ordinary column found has ${f3(M1.objectiveEngine)}.  What follows?`,
    options: [
      "The best column is within the gap of the global optimum",
      "The relaxed value has the sign of a lower bound, but it is one only if the relaxed problem was solved to its global optimum, which the run does not prove",
      "The best column is infeasible",
      "The relaxation is always above the integer optimum",
    ],
    correct: 1,
    feedback: "A relaxation solved to its global optimum lies at or below every ordinary column.  This one lies below the best column found, which agrees with a bound and does not prove one: the interior-point method found a local optimum of a nonconvex problem, and the engine prints that the relaxed value bounds nothing unless the relaxation found its global minimum.",
    steps: [25],
    origins: ["engine", "page"],
  },
  {
    id: "q-minlp-split",
    q: `The distillate rate of the engine's ${M1.nStages}-stage design and of the paper's ${MT1_PAPER.stages}-stage design agree.  Why?`,
    options: [
      "The two designs are the same column",
      "The optimiser found the paper's reflux ratio",
      "The distillate rate is an integer variable",
      `The two purities and the feeds fix the split, ${MS.byBalance.D.toFixed(2)} kmol/h; it says nothing about the stage count`,
    ],
    correct: 3,
    feedback: `Benzene fed is ${MS.byBalance.lightFed.toFixed(0)} kmol/h of ${MS.byBalance.F.toFixed(0)}; with both purities at their limits D = ${f3(MS.byBalance.D)} kmol/h whatever the stage count (stored result ${f3(MS.goldenD)}, paper ${MT1_PAPER.distillate_kmol_h}).`,
    steps: [24],
    origins: ["engine", "page", "reference"],
  },
  {
    id: "q-minlp-share",
    q: "What is a relaxed reflux share of 0.5 on stages 1 and 2?",
    options: [
      "A column with half a stage",
      "A real column with split reflux: half the reflux enters at each of the two stages of a superstructure",
      "An average of two simulations",
      "A numerical error of the interior-point method",
    ],
    correct: 1,
    feedback: "The relaxed problem is a larger, different column that could be built, with the reflux divided between two stages.  The original model with a fractional stage count is never simulated.",
    steps: [22],
    origins: ["page"],
  },
  {
    id: "q-minlp-whole-box",
    q: "Which run of the chapter can state that its answer is the best over the whole integer box it was given?",
    options: [
      "The enumeration of optim06, for the local optimum that the SQP found at each count",
      "The MADS run of optim07",
      "The relaxation of optim14",
      "All three",
    ],
    correct: 0,
    feedback: `The enumeration tries every count of its box.  MADS (optim07) and the relaxation's neighbourhood visit a part: MADS ends at ${EM.vMads.toFixed(7)} kmol/s against the enumeration's ${EM.vEnumeration.toFixed(7)}, ${pct(EM.percentAbove, 3)} % above, on the same stage count.  optim17 as shipped tried ${IS.near.subproblems} of its ${IS.combinations} combinations and says that its answer is local.`,
    steps: [23, 25],
    origins: ["engine", "page"],
  },
];
