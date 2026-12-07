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

/** The Choupo side of every claim: file, line, and the fragment the line must
 *  contain.  `says` is what the chapter draws beside the citation. */
export interface Citation { id: string; file: string; line: number; contains: string; says: string }

export const CITATIONS: readonly Citation[] = [
  { id: "parse", file: "src/outerDriver/OptimizationDriver.cpp", line: 222, contains: 'lookupWordOrDefault("method", "nelderMead")',
    says: "the method is a word in outerDict, and the default is nelderMead" },
  { id: "parseMads", file: "src/outerDriver/OptimizationDriver.cpp", line: 225, contains: 'else if (method == "mads")',
    says: "mads is the third method word; it is chosen explicitly, never by a silent switch" },
  { id: "parseSqp", file: "src/outerDriver/OptimizationDriver.cpp", line: 224, contains: 'else if (method == "sqp")',
    says: "sqp is the second method word (mads and the opt-in bayesian follow it): no silent switch between methods" },
  { id: "unconstrained", file: "src/outerDriver/OptimizationDriver.cpp", line: 325, contains: "method_ == Method::NelderMead",
    says: "constraints with nelderMead throw" },
  { id: "unconstrainedMsg", file: "src/outerDriver/OptimizationDriver.cpp", line: 327, contains: "Nelder-Mead is unconstrained",
    says: "the message names the way out: add a penalty term, or switch to sqp or mads" },
  { id: "integer", file: "src/outerDriver/OptimizationDriver.cpp", line: 246, contains: "An integer variable is ENUMERATED",
    says: "an integer variable is enumerated, never handed to a gradient" },
  { id: "enumeration", file: "src/outerDriver/OptimizationDriver.cpp", line: 1728, contains: "Integer enumeration (Front 4c",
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
  { id: "madsRun", file: "src/outerDriver/OptimizationDriver.cpp", line: 705, contains: "int OptimizationDriver::runMads()",
    says: "the MADS back-end of the driver" },
  { id: "madsCheck", file: "src/outerDriver/OptimizationDriver.cpp", line: 710, contains: "solver::verifyMADS(0)",
    says: "before every MADS run the engine checks it against the published optima of a smooth constrained and a non-smooth problem" },
  { id: "madsDelta", file: "src/solver/MADS.cpp", line: 208, contains: "const scalar delta = std::min(Delta, Delta * Delta);",
    says: "the mesh size is min(poll size, poll size squared), as in this chapter" },
  { id: "madsDirections", file: "src/solver/MADS.cpp", line: 227, contains: "Directions: Householder of the Halton vector",
    says: "the poll directions: a Householder matrix of a Halton vector, +-2n of them, not this chapter's random ones" },
  { id: "madsProject", file: "src/solver/MADS.cpp", line: 133, contains: "auto project = [&](sVector x) {",
    says: "a trial point is rounded (integers) and projected onto the box; this chapter's version discards points outside it" },
  { id: "madsBarrier", file: "src/solver/MADS.cpp", line: 167, contains: "scalar hMax = kInf;",
    says: "the barrier threshold starts at infinity and falls by the three-way update of the papers, which this chapter simplifies" },
  { id: "optim07", file: "tutorials/steady/optimisation/optim07_mads_mixed_column/system/outerDict", line: 60, contains: "method  mads;",
    says: "optim07 solves the integer-stages problem of optim06 in one MADS run, the stage count integer" },
  { id: "audit", file: "docs/audits/2026-11-24-optimizer-comparison.md", line: 66, contains: "* ctrl16: MADS without a constraint found J = 6497",
    says: "the recorded comparison of the three methods on the shipped cases, and the ctrl16 finding" },
  { id: "closure", file: "src/outerDriver/OptimizationDriver.cpp", line: 200, contains: "void OptimizationDriver::checkReplayClosure",
    says: "after the run the best point is replayed and the driver throws, reporting no optimum, when it breaks conservation (ClosureGuard)" },
  { id: "closureMsg", file: "src/outerDriver/OptimizationDriver.cpp", line: 211, contains: "creates or loses matter; add the closure as a constraint",
    says: "the message tells the author to add the closure as a constraint or restrict the variable ranges" },
  { id: "sqpRun", file: "src/outerDriver/OptimizationDriver.cpp", line: 1088, contains: "int OptimizationDriver::runSqp()",
    says: "the SQP back-end of the driver" },
  { id: "selfCheck", file: "src/outerDriver/OptimizationDriver.cpp", line: 1100, contains: "solver::verifySQP(0)",
    says: "before every SQP run the engine proves the QP solver and the SQP loop on Hock-Schittkowski problems (lines 623 and 624)" },
  { id: "multipliers", file: "src/outerDriver/OptimizationDriver.cpp", line: 1394, contains: "Lagrange multipliers (shadow prices)",
    says: "the multipliers are printed, an active inequality marked ACTIVE" },
  { id: "fdStep", file: "src/solver/SQP.cpp", line: 682, contains: "opts.fdStep * std::max(std::abs(x[j]), typX[j])",
    says: "forward finite differences, a relative step of 1e-5, n + 1 evaluations per iteration" },
  { id: "bfgsInit", file: "src/solver/SQP.cpp", line: 866, contains: "B[i][i] = 1.0;",
    says: "the Hessian of the Lagrangian starts as the identity" },
  { id: "qp", file: "src/solver/SQP.cpp", line: 966, contains: "QP = activeSetQP(qp);",
    says: "each step is the solution of a QP by the active-set routine of the active-set QP chapter" },
  { id: "box", file: "src/solver/SQP.cpp", line: 938, contains: "Box bounds on the step folded in as inequality rows",
    says: "the box of the variables enters the QP as inequality rows" },
  { id: "merit", file: "src/solver/SQP.cpp", line: 848, contains: "auto merit = ",
    says: "the L1 merit function f + mu (violation) judges the step" },
  { id: "armijo", file: "src/solver/SQP.cpp", line: 1533, contains: "if (phiT <= phi0 + opts.armijoC1 * alpha * Dphi",
    says: "backtracking: the step is halved until the merit falls enough" },
  { id: "damped", file: "src/solver/SQP.cpp", line: 1638, contains: "theta = (sy >= 0.2 * sBs)",
    says: "Powell's damped BFGS keeps the Hessian positive definite" },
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
    gives: "The answer, the active constraints and a Lagrange multiplier on each: a shadow price. A KKT certificate with four numbers.",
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
  + "case optim06 then shows the enumeration of an integer variable, and a last section treats Bayesian "
  + "optimisation for the case in which one simulation is the expensive part.";

export const OPT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Problem statement and test landscapes",
    body: "An optimisation problem of a flowsheet has decision variables, a cost to minimise and limits to respect.  "
      + "The test problem of this chapter has two decision variables, the number of stages s and the reflux ratio r, "
      + "one cost f and one limit, a purity specification.  The two functions are constructed for this chapter with "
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
      { sym: "c", means: "the capital cost of one stage in the same units, 1.6" },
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
      + "the slope in y is not zero.  The engine's rules applied to the function end on the simplex-size test and "
      + "report convergence.  A small simplex shows that the simplex became small, not that the point is stationary; "
      + "a restart from the answer is the check.",
    formula: String.raw`f(x,y) = \begin{cases} \theta\varphi\,|x|^{\tau} + y + y^{2} & x \le 0\\ \theta\,x^{\tau} + y + y^{2} & x \ge 0 \end{cases}`,
    where: [
      { sym: "f", means: "McKinnon's function, here with tau = 2, theta = 6 and phi = 60" },
      { sym: "x", means: "the first variable, the one the function is not smooth in" },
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
      + "far to go.  At the answer the limit is active and carries a Lagrange multiplier.  The multiplier is the "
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
      { step: "The optimal cost equals the Lagrangian f + \\lambda g at the optimum.  The Lagrangian is stationary in "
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
    note: "The best row, 14 stages, is the case's golden: V_strip 0.03479 kmol/s at R 2.8994, x_D_LK 0.979999.  "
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
      + "Nelder-Mead suits a first look at a small unconstrained problem, with the failure of the previous section.  "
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
    body: "The shadow price is the slope of the optimal cost against the limit at the optimum found, for a small "
      + "move: when the limit moves a lot, the active set or the curvature changes and the price with it.  It is "
      + "meaningful only at an answer that converged." },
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
];
