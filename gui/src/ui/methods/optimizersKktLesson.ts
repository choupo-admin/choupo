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
  optimizersKktLesson -- the group "Optimality conditions (KKT)" of the chapter
  `optimizers`: steps 21 to 26 (BACKLOG C1012, slice S1; design
  docs/design/c1012-optimisation-kkt-global-networks.md section 1 and the
  architect's decisions R1-R11 of its section 10).

  Every number below is read through optimizersKktFacts.ts: SQP runs of
  copies of optim04 parsed from what the engine prints, and plain runs
  of the same copy (origin: engine), with the sums, quotients and means of
  them (origin: page).  Step 23 is a NAMED SLOT: the objective gradient and the
  bound multipliers are not printed yet (requests E1 and E2a of the design),
  and the step shows what is printed.  A run that stopped is shown as stopped:
  its objective is never read.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  CALCITE, GYPSUM, KKT_TABLE as T, backwardStep, complementarityRows, convergedOf, f4, f5, insidePiece, largestProduct,
  multiplierOf, plateauAt, prediction, priceOver, runOf, secondPlateauStep, sci, variablesOnBounds,
} from "./optimizersKktFacts.js";

const SHIPPED = convergedOf("shipped");
const ROWS = complementarityRows();
const SLACK = ROWS.find((r) => r.path === GYPSUM)!;
const ACTIVE = ROWS.find((r) => r.path === CALCITE)!;
const BOUND = variablesOnBounds()[0]!;
const FORWARD = priceOver("shipped", "plus001");
const PRED = prediction("plus002");
const BACK = backwardStep();
const P6 = plateauAt(6);
const P7 = plateauAt(7);
const INSIDE = insidePiece();
const SECOND = secondPlateauStep();
const STOPPED = runOf("minus002");
const PRED5 = prediction("plus005");

export const KKT_GROUP_TITLE = "Optimality conditions (KKT)";
/** The first step number of the group; the earlier sections end at 20. */
export const KKT_FIRST_STEP = 21;

export const OPT_KKT_STEPS: readonly LessonStep[] = [
  {
    n: 21,
    title: "The Lagrangian and the four conditions",
    defines: [
      { id: "kkt-conditions", name: "KKT conditions",
        terms: ["KKT conditions", "Karush-Kuhn-Tucker conditions", "Karush-Kuhn-Tucker"], not: ["KKT system", "KKT multiplier", "KKT multipliers"] },
    ],
    body: "The KKT conditions of Karush, Kuhn and Tucker are the four conditions that hold together at a {@local-optimum|local optimum} of a problem with equality rows h and inequality rows g (Nocedal and Wright, chapter 12): "
      + "the gradient of the Lagrangian vanishes (stationarity), every row is satisfied (primal feasibility), the multiplier of an inequality is not negative (dual feasibility), "
      + "and a row that is slack carries a zero multiplier (complementarity).  The engine writes every inequality with the constant on the left, g at most zero: "
      + "an upper limit is g = response - limit, a lower limit g = limit - response, and an equality is divided by its {@convergence-criterion|tolerance}.  "
      + "The multipliers are written here as the active-set chapter writes them: λ for an equality row and μ for an inequality row.  "
      + "The engine prints both under the word lambda, with the kind of the row beside it, so a printed lambda of an inequality is a μ on this page.  "
      + `The engine prints five numbers for the four conditions, because primal feasibility is split into its equality part and its inequality part.  `
      + `For the shipped run of optim04 (${SHIPPED.iterations} iterations, ${SHIPPED.simulatorRuns} simulator runs, the {@recovery|water recovery} maximized under two scaling limits) the five lines are in the table, each against its tolerance.  `
      + "The case has two inequality rows, the two scaling limits, and no equality row.  Its objective is a maximum, and a positive μ means that the maximum rises as the limit is relaxed.",
    formula: String.raw`\begin{aligned}
\nabla f(x) + \sum_j \lambda_j\,\nabla h_j(x) + \sum_i \mu_i\,\nabla g_i(x) &= 0\\
h_j(x) = 0,\qquad g_i(x) &\le 0\\
\mu_i \ge 0,\qquad \mu_i\,g_i(x) &= 0
\end{aligned}`,
    where: [
      { sym: "x", means: "the vector of decision variables" },
      { sym: "f", means: "the objective, written as a function to minimize (a maximization is minimized with its sign changed, and the engine prints the multiplier with the sign of the objective as declared)" },
      { sym: "\\nabla", means: "the gradient with respect to x" },
      { sym: "h_j", means: "the equality row j, zero when satisfied; the engine divides it by its tolerance" },
      { sym: "g_i", means: "the inequality row i, at most zero when satisfied" },
      { sym: "\\lambda_j", means: "the multiplier of equality row j, of either sign" },
      { sym: "\\mu_i", means: "the multiplier of inequality row i, zero or positive" },
    ],
    note: "Nocedal and Wright, section 18.1 for the conditions of a constrained problem; the five lines are printed at src/outerDriver/OptimizationDriver.cpp:2075-2091 and computed at src/solver/SQP.cpp:1251-1270.  The multiplier rows of the table are the rows the engine prints at :1849-1861.  The symbol mapping (λ, μ) is stated here once.",
  },
  {
    n: 22,
    title: "Complementarity read on a run",
    defines: [
      { id: "complementary-slackness", name: "Complementary slackness",
        terms: ["complementary slackness", "complementarity condition", "complementarity conditions"] },
      { id: "active-constraint", name: "Active constraint",
        terms: ["active constraint", "active constraints"] },
    ],
    body: `Complementary slackness, the complementarity condition, pairs each inequality with its multiplier: either the row is slack and its multiplier is zero, or the multiplier is positive and the row holds with equality.  `
      + `Two rows of optim04 show both cases on the shipped run.  The gypsum row stands at g = ${f4(SLACK.g)}, well inside, and prints a multiplier of ${f4(SLACK.lambda)}: the limit is not what holds the optimum.  `
      + `The calcite row stands at g = ${sci(ACTIVE.g, 2)}, zero within the tolerance, and prints ${f4(ACTIVE.lambda)}: an active constraint, marked ACTIVE by the engine whenever the multiplier exceeds 1e-8.  `
      + `The product μ g of each row is the page's arithmetic on the two printed numbers: ${sci(SLACK.product, 2)} and ${sci(ACTIVE.product, 3)}.  `
      + `The largest product in magnitude, ${sci(largestProduct(), 3)}, is the engine's own complementarity line, ${sci(SHIPPED.certificate.complementarity, 3)}, to the digits of the printed multiplier.  `
      + "A row can also stand at g = 0 with a zero multiplier, a limit that touches the optimum and costs nothing; the product is zero and the row is active in position and inactive in price.",
    formula: String.raw`\mu_i\,g_i(x^{*}) = 0\quad\text{for every inequality row}\qquad\Rightarrow\qquad \max_i\,\left|\mu_i\,g_i\right| = \text{the printed complementarity}`,
    where: [
      { sym: "x^{*}", means: "the optimum returned by the run" },
    ],
    note: "OptimizationDriver.cpp:2034-2047 prints the multiplier rows and marks the active ones; the complementarity number is max |μ g| (SQP.cpp:1251-1270).  The constraint values are the last row of the history CSV the run writes (the columns g[...]).",
  },
  {
    n: 23,
    title: "Stationarity as a vector sum",
    defines: [
      { id: "stationarity-condition", name: "Stationarity condition",
        terms: ["stationarity condition", "stationarity conditions"] },
    ],
    body: `The stationarity condition is a balance of forces: the gradient of the objective is canceled by the gradients of the active rows, each weighted by its multiplier.  `
      + `The engine prints its size and nothing of its parts: ||∇L||∞ = ${sci(SHIPPED.certificate.stationarity, 3)} against a tolerance of ${sci(SHIPPED.certificate.stationarityTol, 0)}.  `
      + `The shipped optimum has a second force that the printed rows leave out.  The feed pressure stands at ${BOUND.value.toFixed(0)} Pa, the ${BOUND.bound === "min" ? "minimum" : "maximum"} of its declared box (read from the case's outerDict), `
      + "so a bound is active beside the calcite row.  The solver carries the bound's multiplier into the gradient of the Lagrangian and drops it from the multipliers it returns "
      + "(src/solver/SQP.cpp:1110-1112 and :1249-1256).  The {@residual|residual} printed is therefore the norm of a sum of three terms of which one multiplier is printed, "
      + "and the page can state the balance but not add it up.  The box under the table names what is needed to add it up.",
    formula: String.raw`\left\lVert\,\nabla f + \sum_i \mu_i\,\nabla g_i + \sum_k \nu_k\,e_k\,\right\rVert_\infty \le \varepsilon_{\mathrm{stat}}`,
    where: [
      { sym: "\\nu_k", means: "the multiplier of the active bound on variable k, of the sign that keeps the variable inside its box" },
      { sym: "e_k", means: "the unit vector of variable k" },
      { sym: "\\varepsilon_{\\mathrm{stat}}", means: "the stationarity tolerance of the run, printed beside the residual" },
    ],
    note: "The sign of a bound multiplier follows the row of the QP that carries it (SQP.cpp:1251-1258: the row r contributes its multiplier times its sign to component j).  The interior-point method prints its active bounds with their multipliers (OptimizationDriverIP.cpp:477-491).",
  },
  {
    n: 24,
    title: "The multiplier is a price",
    body: `A multiplier says how fast the optimal value moves with the right-hand side of its row.  The case maximizes, so relaxing the calcite limit raises the maximum, and the slope is +μ.  `
      + `Four more runs of the same case, each with the limit moved and everything else as shipped, are in the table; each prints its own multiplier.  `
      + `From the shipped limit to the next one, ${f4(FORWARD.dLimit)} higher, the recovery rises by ${f5(FORWARD.dObjective)}: a slope of ${f5(FORWARD.slope)} per unit of limit.  `
      + `The mean of the two multipliers printed at the ends of that step is ${f5(FORWARD.lambdaMean)}.  The two agree to ${(100 * FORWARD.relativeDifference).toFixed(4)} %.  `
      + `A prediction for a limit moved by ${f4(PRED.dLimit)} follows from the same rule.  The shipped multiplier alone gives ${f5(PRED.byShipped)}, the mean of the two end multipliers ${f5(PRED.byMean)}, `
      + `the run ${f5(PRED.run)}: the multiplier read at the far end corrects what the curvature of the response changes between the ends (${sci(Math.abs(PRED.errMean), 1)} against ${sci(Math.abs(PRED.errShipped), 1)}).`,
    formula: String.raw`\frac{\mathrm{d}f^{*}}{\mathrm{d}b} = +\,\mu\ \text{(a maximization)},\qquad \Delta f^{*} \approx \bar\mu\,\Delta b`,
    where: [
      { sym: "b", means: "the limit of the row, the constant it is written against" },
      { sym: "f^{*}", means: "the optimal value of the objective, as a function of the limit" },
      { sym: "\\mu", means: "the multiplier of the row at the optimum, printed as lambda by the engine" },
      { sym: "\\bar\\mu", means: "the mean of the multipliers at the two ends of the step" },
      { sym: "\\Delta b", means: "the change of the limit" },
      { sym: "\\Delta f^{*}", means: "the change of the optimal value over that step" },
    ],
    note: "For a minimization the optimal value falls as the limit is relaxed, and the slope is -μ (Theory Guide, eq:sensitivity of sec:sqp-shadow).  The step uses printed numbers only: the objective and the multiplier of each run's own certificate.",
  },
  {
    n: 25,
    title: "The price is local",
    body: `A price holds on the smooth piece of the response that the optimum rides on.  The step backward from the shipped limit to the one ${f4(Math.abs(BACK.dLimit))} below it gives a slope of ${f4(BACK.slope)}, ${BACK.excessPercent.toFixed(0)} % above the mean multiplier ${f4(BACK.lambdaMean)} of its two ends.  `
      + `The cause is in the response.  The calcite row is a maximum over the elements of the vessel, and the case marches the last element at a fraction of its length.  Plain runs of the case with the optimizer removed and the feed pressure at its minimum (the table) `
      + `show the response flat at ${sci(P6.level, 4)} from ${P6.flat[0]!.nMods.toFixed(2)} to ${P6.flat[P6.flat.length - 1]!.nMods.toFixed(2)} modules while the recovery keeps rising, and rising again from ${P6.rising.nMods.toFixed(2)}.  `
      + `For a limit at the plateau's value the optimum slides along it at no cost in the constraint, so the optimal value jumps: by a gain between ${f5(P6.gainAtLastFlat)} and ${f5(P6.gainAtRising)} (the two plain runs that bracket the end of the plateau).  `
      + `The step backward lost ${f5(BACK.dObjective)}; the price accounts for ${f5(BACK.pricePart)} and the rest, ${f5(BACK.rest)}, lies inside the bracket of the jump.  The limits of that step straddle the plateau's value ${sci(P6.level, 4)}.  `
      + `Inside one piece the price holds: the step between limits ${f4(convergedOf("minus006").limit)} and ${f4(convergedOf("minus004").limit)}, both below the plateau's value, has a slope of ${f5(INSIDE.slope)} against a mean multiplier of ${f5(INSIDE.lambdaMean)}.  `
      + `The step from ${f4(convergedOf("plus002").limit)} to ${f4(convergedOf("plus005").limit)} crosses the second whole element, where the plain runs show a second plateau at ${sci(P7.level, 4)}; the run gains ${f5(SECOND.missed)} more than the trapezoid of its two multipliers.  `
      + `A limit just below the plateau's value is no better chosen: the run at ${f4(STOPPED.limit)} stopped (${STOPPED.reason}), and a stopped run prints no certificate.`,
    note: "The reading of the maximum over elements is the page's, from the plain runs: the table shows the flat constraint and the rising recovery, and the engine prints no sentence about it.  The jump is a property of the case's membrane vessel, not a defect of the multiplier; a price says nothing across a change of the active element.",
  },
  {
    n: 26,
    title: "What the certificate says, and what it leaves open",
    body: `A run that prints the five lines has found a first-order point: stationary, feasible, with multipliers of the right sign and complementary.  Three statements stay open.  `
      + "First, the point is local: the conditions hold at every local minimum, at a saddle point and at a local maximum of a nonconvex problem alike, and a second point of the same problem may print its own certificate with another objective (the chapter Local optima and a bound shows such a pair).  "
      + `Second, the curvature is not read: the matrix the SQP stores is a damped quasi-Newton approximation kept positive definite by construction (src/solver/SQP.cpp:888-893 and :1623-1625), so it cannot witness that the point is a minimum.  `
      + `Third, a run that stopped carries no certificate.  The run at limit ${f4(STOPPED.limit)} ends with status ${STOPPED.status.toLowerCase()} after ${STOPPED.iterations} iterations; the engine prints "${T.sentences.noCertificate.text}" and its returned point is ${String(STOPPED.returnedPoint).toLowerCase()}.  `
      + "The table holds no objective for it: the line the engine prints as the best objective of such a run is the value at an iterate that may violate a constraint, and a reader takes it for a result.  "
      + "Problem 1 below closes the group on the numbers of the table.",
    note: "OptimizationDriver.cpp:2096-2107 prints the notice that withholds the certificate; the second-order check (a finite-difference Hessian of the Lagrangian on the null space of the active gradients) is not made by the engine.",
  },
];

/** The closing problem: the page's arithmetic on the table, solved. */
export const KKT_PROBLEM: { id: string; title: string; statement: string; solution: readonly string[] } = {
  id: "p1",
  title: "A limit relaxed across a whole element",
  statement: `The calcite limit of optim04 is relaxed from the shipped value to ${f4(convergedOf("plus005").limit)}.  Predict the recovery from the shipped multiplier, then from the mean of the multipliers printed at the two ends, and say which prediction is nearer to the run and why neither is close.`,
  solution: [
    `Shipped multiplier: ${f5(SHIPPED.objective)} + ${f4(PRED5.dLimit)} x ${f4(multiplierOf("shipped", CALCITE).lambda)} = ${f5(PRED5.byShipped)}.  The run gives ${f5(PRED5.run)}, ${f5(Math.abs(PRED5.errShipped))} above.`,
    `Mean of the end multipliers: ${f5(SHIPPED.objective)} + ${f4(PRED5.dLimit)} x (${f4(multiplierOf("shipped", CALCITE).lambda)} + ${f4(multiplierOf("plus005", CALCITE).lambda)}) / 2 = ${f5(PRED5.byMean)}, ${f5(Math.abs(PRED5.errMean))} below the run.`,
    `The shipped multiplier is nearer, and neither is close, for one reason: the module count goes from ${SHIPPED.nMods.toFixed(3)} to ${convergedOf("plus005").nMods.toFixed(3)} and crosses the whole element ${P7.whole}.  There the constraint is flat (${sci(P7.level, 4)}) while the recovery rises, so the optimal value jumps by a gain between ${f5(P7.gainAtLastFlat)} and ${f5(P7.gainAtRising)}, which no multiplier carries.`,
    `The mean misses by ${f5(Math.abs(PRED5.errMean))}, about the size of the jump.  The shipped multiplier overstates the price along the step, and that error partly offsets the jump, so it misses by ${f5(Math.abs(PRED5.errShipped))} only; the step of ${f4(PRED.dLimit)} in the section on the multiplier as a price stays on one piece and is predicted to ${sci(Math.abs(PRED.errMean), 1)}.`,
  ],
};

export const OPT_KKT_LIMITS: readonly LessonLimit[] = [
  { id: "kkt-first-order", title: "The certificate is first order and local",
    body: "The five lines hold at a stationary point of any kind.  A run states a feasible point with its multipliers of the right sign and complementary; it never states that no better point exists, and it never reads the curvature." },
  { id: "kkt-one-case", title: "One case, recorded",
    body: `Every row of the group is a native run of a copy of ${T.case}, or a plain run of the same copy at a fixed module count.  The reading of the plateau (a maximum over elements) is the page's, from those plain runs; the engine prints no sentence about it.` },
  { id: "kkt-slot", title: "The parts of the stationarity sum are not printed",
    body: "The section on stationarity as a vector sum shows the balance and the residual's norm.  The objective gradient, each active row's gradient and the multiplier of an active bound are not printed by the engine, so their sum is not shown." },
  { id: "kkt-equality", title: "An equality's multiplier is per unit of the response",
    body: "An equality row enters the solver divided by its tolerance (OptimizationDriver.cpp:1548) and the multiplier is divided by that tolerance again before it is printed (OptimizationDriver.cpp:1922), so the printed value is per unit of the response, in the units of the inequalities' shadow prices.  This is a reading of the source; the shipped case of the group carries inequality rows only, so no run of the group shows it." },
];

// ---- the quiz: five questions, keys computed from the table ----------------------------------------------------------

const opts = (key: number, others: readonly number[], d: number): { options: string[]; correct: number } => {
  const all = [...others, key].sort((a, b) => a - b).map((x) => x.toFixed(d));
  return { options: all, correct: all.indexOf(key.toFixed(d)) };
};
const Q2 = opts(PRED.byMean, [PRED.byShipped, SHIPPED.objective - PRED.dLimit * multiplierOf("shipped", CALCITE).lambda, SHIPPED.objective + PRED.dLimit / multiplierOf("shipped", CALCITE).lambda], 5);

export const OPT_KKT_QUIZ: readonly QuizQuestion[] = [
  {
    id: "q-kkt-slack",
    q: `A scaling row of optim04 stands at g = ${f4(SLACK.g)}, strictly inside its limit.  What multiplier does complementarity require of it?`,
    options: [
      "Zero",
      `The same as the active row's, ${f4(ACTIVE.lambda)}`,
      "Any positive number, because the row is feasible",
      "A negative number, because the row is not binding",
    ],
    correct: 0,
    feedback: `A slack row exerts no force at the optimum, so μ g = 0 forces μ = 0: the engine prints ${f4(SLACK.lambda)} for it, while the active row, at g = ${sci(ACTIVE.g, 2)}, prints ${f4(ACTIVE.lambda)}.  A negative multiplier would violate dual feasibility.`,
    steps: [22],
    origins: ["engine"],
  },
  {
    id: "q-kkt-predict",
    q: `The calcite limit of the shipped case is raised by ${f4(PRED.dLimit)}.  Which recovery does the mean of the multipliers at the two ends of that step predict?`,
    options: Q2.options,
    correct: Q2.correct,
    feedback: `${f5(SHIPPED.objective)} + ${f4(PRED.dLimit)} x (${f4(multiplierOf("shipped", CALCITE).lambda)} + ${f4(multiplierOf("plus002", CALCITE).lambda)}) / 2 = ${f5(PRED.byMean)}; the run gives ${f5(PRED.run)}.  The case maximizes, so relaxing the limit adds μ per unit; the shipped multiplier alone gives ${f5(PRED.byShipped)}.`,
    steps: [24],
    origins: ["engine", "page"],
  },
  {
    id: "q-kkt-backward",
    q: `Between the limits ${f4(convergedOf("minus001").limit)} and ${f4(convergedOf("shipped").limit)} the recovery changes ${BACK.excessPercent.toFixed(0)} % faster than the printed multipliers say.  Why?`,
    options: [
      "One of the two runs printed a wrong multiplier",
      "The response of the constraint is flat for part of the module count, and the optimal value jumps across it",
      "The engine stopped the backward run early",
      "A multiplier is a price per unit of the objective, not of the limit",
    ],
    correct: 1,
    feedback: `Both runs converged with a certificate.  The plain runs show the constraint flat at ${sci(P6.level, 4)} from ${P6.flat[0]!.nMods.toFixed(2)} to ${P6.flat[P6.flat.length - 1]!.nMods.toFixed(2)} modules while the recovery rises: a limit straddling that value lets the optimum slide along the plateau for free.  The price holds on a piece, here ${f5(INSIDE.slope)} against ${f5(INSIDE.lambdaMean)}.`,
    steps: [25],
    origins: ["engine", "page"],
  },
  {
    id: "q-kkt-bound",
    q: "The shipped optimum has the feed pressure at the minimum of its declared box.  What follows for the printed multipliers?",
    options: [
      "Nothing: a bound never enters the conditions",
      "The residual of stationarity includes a bound multiplier that the printed rows omit, so the printed multipliers alone cannot add up the balance",
      "The feed pressure is infeasible",
      "The calcite multiplier is zero",
    ],
    correct: 1,
    feedback: "The solver adds the active bound's multiplier into the gradient of the Lagrangian (SQP.cpp:1251-1258) and drops it from what it returns (:1108-1110).  The certificate's stationarity number covers all three terms; the printed rows show one multiplier.",
    steps: [23],
    origins: ["engine"],
  },
  {
    id: "q-kkt-certifies",
    q: "A run prints the five lines of the certificate, all within tolerance.  What does that prove?",
    options: [
      "That the point is the global optimum",
      "That the point is a local minimum, because the curvature was checked",
      "That the point is stationary, feasible, with multipliers of the right sign and complementary: a first-order point",
      "That a better point exists only across an integer value",
    ],
    correct: 2,
    feedback: "The conditions are first-order.  They hold at local minima, saddle points and local maxima of a nonconvex problem alike, and the stored curvature is a quasi-Newton approximation kept positive definite, so it cannot say which.  A run that stopped prints no certificate at all.",
    steps: [26],
    origins: ["engine", "page"],
  },
];
