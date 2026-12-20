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
  The active-set QP chapter (C535, handbook form), as DATA, so that the
  arithmetic it states can be recomputed against the tool's own
  `activeSetQpMath` in tests/activeSetQpLesson.test.ts.

  Seven sections, each titled by its quantity or method: the convex
  quadratic programme and its optimality conditions, the working set and the
  equality-constrained step, the step length and the blocking constraint,
  the multiplier and the release of a constraint, termination and degeneracy,
  the reconciliation of a laboratory analysis as a quadratic programme, and
  the multipliers of that reconciliation as corrections in standard
  deviations.  The questions of the earlier page close the chapter as
  problems (ids kept), with quantitative ones added.

  Sources: Nocedal and Wright, Numerical Optimization, 2nd ed. (2006),
  Chapter 16 (quadratic programming; Algorithm 16.3, the active-set method
  for convex QP, section 16.5) and Chapter 12 (optimality conditions).
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's opening paragraph: its summary. */
export const QP_OPENING = "A quadratic objective under linear constraints is a quadratic programme (QP). "
  + "When the Hessian \\(B\\) is positive definite, the minimum is unique, and it is characterised by "
  + "the Karush-Kuhn-Tucker conditions. If the set of constraints that are tight at the minimum were "
  + "known, the minimum would follow from one linear system. The active-set method searches for that "
  + "set, the working set: it takes the step that the current set allows, stops at the first constraint "
  + "that blocks it, and releases a constraint whose multiplier is negative. In exact arithmetic it "
  + "terminates after finitely many working-set changes. The multiplier of a constraint is its price, "
  + "the rate at which the optimum changes with the constraint's bound. Choupo uses this solver in the "
  + "inner problem of every SQP iteration and in the reconciliation of laboratory analyses, where each "
  + "law's multipliers split every correction into parts, in standard deviations, that add to the whole.";

export const QP_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Convex quadratic programme and its optimality conditions",
    defines: [
      { id: "kkt-conditions", name: "KKT conditions",
        terms: ["KKT conditions", "Karush-Kuhn-Tucker conditions", "Karush-Kuhn-Tucker"], not: ["KKT system", "KKT multiplier", "KKT multipliers"] },
    ],
    body: "The problem is the minimisation of a quadratic function of the vector \\(d\\) subject to linear "
      + "equalities and inequalities. All constraints are written with the constant on the left, so that "
      + "an inequality is satisfied when its left-hand side is at most zero. With \\(B\\) symmetric and "
      + "positive definite the objective is strictly convex: the minimum is unique, and a {@local-optimum|local minimum} "
      + "is the global one. The Lagrangian of the problem gives the Karush-Kuhn-Tucker (KKT) conditions that characterise it. "
      + "Because the problem is convex, the conditions are necessary and sufficient, and the active-set "
      + "method is a procedure for finding a point that satisfies them (Nocedal and Wright, Chapter 16, "
      + "section 16.1 for the problem and Chapter 12 for the conditions). A floating-point "
      + "implementation still needs tolerances: a feasibility slack, a dead band on the sign of a "
      + "multiplier and a test for a zero step. The engine certifies \"KKT satisfied\" only when every "
      + "row, active or not, is feasible, and a QP whose rows cannot all hold is reported infeasible.",
    derivation: [
      { step: "The Lagrangian attaches a multiplier to each row: \\(\\lambda\\) to the equalities, "
          + "\\(\\mu\\) to the inequalities.",
        eq: String.raw`L = \tfrac{1}{2} d' B d + g' d + \lambda' (A_\mathrm{eq}\, d + b_\mathrm{eq}) + \mu' (A_\mathrm{in}\, d + b_\mathrm{in})` },
      { step: "Stationarity: the gradient of the Lagrangian in \\(d\\) vanishes.",
        eq: String.raw`B d + g + A_\mathrm{eq}'\, \lambda + A_\mathrm{in}'\, \mu = 0` },
      { step: "Feasibility of every row, a non-negative multiplier for each inequality, and complementarity: "
          + "an inequality has a positive multiplier only where it is tight.",
        eq: String.raw`\mu_k \ge 0, \qquad \mu_k \left( a_k \cdot d + b_k \right) = 0` },
      { step: "Without constraints the conditions reduce to one linear system.",
        eq: String.raw`B d + g = 0` },
    ],
    formula: String.raw`\begin{aligned}
\min\ & \tfrac{1}{2} d' B d + g' d\\
\text{s.t.}\ & A_\mathrm{eq}\, d + b_\mathrm{eq} = 0, \qquad A_\mathrm{in}\, d + b_\mathrm{in} \le 0
\end{aligned}`,
    where: [
      { sym: "d", means: "the vector of unknowns; in an SQP method it is a step away from the current point. "
        + "A prime, as in d', marks the transpose" },
      { sym: "B", means: "the Hessian of the objective, symmetric and positive definite" },
      { sym: "g", means: "the linear part of the objective, the gradient at the origin; the unconstrained minimum solves B d = -g" },
      { sym: "A_\\mathrm{eq}", means: "the coefficient rows of the equality constraints" },
      { sym: "b_\\mathrm{eq}", means: "the constant of each equality row" },
      { sym: "A_\\mathrm{in}", means: "the coefficient rows of the inequality constraints" },
      { sym: "b_\\mathrm{in}", means: "the constant of each inequality row" },
      { sym: "L", means: "the Lagrangian of the problem" },
      { sym: "\\lambda", means: "the multipliers of the equality rows, of either sign" },
      { sym: "\\mu \\,/\\, \\mu_k", means: "the multipliers of the inequality rows, and the one of row k" },
      { sym: "a_k", means: "the coefficient row of inequality k" },
      { sym: "b_k", means: "the constant of inequality k" },
    ],
    note: "In the engine: src/solver/ActiveSetQP.cpp is Nocedal and Wright, Algorithm 16.3, written out "
      + "from the book. The book writes its inequalities as a_i' x >= b_i; the engine writes "
      + "A d + b <= 0, and in both a multiplier of an active inequality is non-negative at the optimum.",
  },
  {
    n: 2,
    title: "Working set and the equality-constrained step",
    body: "Equality constraints hold at every solution, so they belong to the working set always. An "
      + "inequality belongs to it when it is treated as tight. For a given working set \\(W\\) and a "
      + "current point \\(x\\), the best step that stays on every row of \\(W\\) solves an "
      + "equality-constrained QP, which is one symmetric linear system, the KKT system (Nocedal and "
      + "Wright, eq. 16.4). With \\(B\\) positive definite and the rows of \\(W\\) linearly independent "
      + "the matrix is nonsingular, so the step and the multipliers of the working set are unique.",
    derivation: [
      { step: "Write the new point as the current point plus a step, \\(d = x + p\\). The objective in \\(p\\) has "
          + "the gradient of the objective at \\(x\\) as its linear term.",
        eq: String.raw`\tfrac{1}{2} p' B p + \mathrm{grad}' p + \text{const}, \qquad \mathrm{grad} = B x + g` },
      { step: "The rows of the working set must be satisfied at the new point; \\(c_W\\) is their value at \\(x\\).",
        eq: String.raw`A_W\, p + c_W = 0, \qquad c_W = A_W\, x + b_W` },
      { step: "Stationarity of the Lagrangian of this sub-problem in \\(p\\) gives the first block row; the "
          + "constraint gives the second.",
        eq: String.raw`B p + \mathrm{grad} + A_W' \lambda = 0` },
    ],
    formula: String.raw`\begin{bmatrix} B & A_W' \\ A_W & 0 \end{bmatrix}
\begin{bmatrix} p \\ \lambda \end{bmatrix}
= \begin{bmatrix} -\mathrm{grad} \\ -c_W \end{bmatrix}`,
    where: [
      { sym: "W", means: "the working set: every equality row and the inequality rows treated as tight" },
      { sym: "A_W", means: "the coefficient rows of the working set, stacked" },
      { sym: "b_W", means: "the constants of the working-set rows, stacked" },
      { sym: "p", means: "the step from the current point that stays on every working-set row" },
      { sym: "\\lambda", means: "the multiplier of each working-set row" },
      { sym: "x", means: "the current point, the running total of the steps taken, which starts at the origin" },
      { sym: "\\mathrm{grad}", means: "the gradient of the objective at the current point, B x + g" },
      { sym: "c_W", means: "the value of each working-set row at the current point; zero once the point lies on it" },
    ],
    note: "In the engine: the solver keeps the running point x and solves this system for a sub-step p from "
      + "wherever x is. A primal active-set method needs a start that is feasible for the inequalities, "
      + "and the origin need not be one. Before each solve the most violated inequality joins the working "
      + "set, so that the KKT solve drives it onto its bound as it does an equality; the table shows this "
      + "as an admit step. Without this check the solver once certified the minimum of x^2/2 with x >= 1 "
      + "at x = 0.",
  },
  {
    n: 3,
    title: "Step length and blocking constraint",
    body: "The step \\(p\\) of the working set can run into an inequality that is not in the working set. "
      + "Such a row blocks the step only if its value increases along \\(p\\). For each blocking row the "
      + "fraction of the step at which the row reaches zero is its current value divided by its rate of "
      + "increase. The step is cut at the smallest of these fractions, or at one when none is smaller, and "
      + "the row that set the fraction joins the working set (Nocedal and Wright, eq. 16.41).",
    derivation: [
      { step: "Along the step, row \\(k\\) has the value \\(a_k \\cdot (x + \\alpha p) + b_k\\); it rises when "
          + "its slope is positive.",
        eq: String.raw`\mathrm{slope}_k = a_k \cdot p > 0` },
      { step: "It reaches zero at the fraction",
        eq: String.raw`\alpha_k = -\frac{a_k \cdot x + b_k}{\mathrm{slope}_k}` },
      { step: "The step is cut at the smallest of them, and not longer than the full step.",
        eq: String.raw`\alpha = \min\left( 1,\ \min_{\text{blocking } k} \alpha_k \right)` },
    ],
    formula: String.raw`\begin{aligned}
\mathrm{slope}_k &= a_k \cdot p &\qquad \alpha_k &= -\frac{a_k \cdot x + b_k}{\mathrm{slope}_k}\\[4pt]
\alpha &= \min\left( 1,\ \min_{\text{blocking } k} \alpha_k \right)
\end{aligned}`,
    where: [
      { sym: "a_k", means: "the coefficient row of inequality k" },
      { sym: "b_k", means: "the constant of inequality k" },
      { sym: "\\mathrm{slope}_k", means: "the rate at which the value of row k rises along the step; a row with zero or negative slope cannot block" },
      { sym: "\\alpha_k", means: "the fraction of the step at which row k is reached exactly" },
      { sym: "\\alpha", means: "the fraction of the step taken: 1 when nothing blocks" },
      { sym: "x", means: "the current point" },
      { sym: "p", means: "the step proposed by the working set" },
    ],
    note: "In the engine: ActiveSetQP.cpp judges the feasibility of a row against a {@convergence-criterion|tolerance} scaled to the "
      + "terms the row balances, and a step shorter than a fixed threshold counts as zero.",
  },
  {
    n: 4,
    title: "Multipliers and release of a constraint",
    body: "A zero step means that the current point minimises the objective over the working set. The point "
      + "is the answer only if every inequality of the working set has a non-negative multiplier. The "
      + "multiplier of an inequality is its price: the derivative of the optimal objective with respect to "
      + "the constant of the row. A negative multiplier shows that the objective decreases when the point "
      + "moves from the bound into the interior; the constraint obstructs the minimum instead of "
      + "holding it, and the row with the most negative multiplier is released from the working set. "
      + "Equality multipliers have either sign and are never released.",
    derivation: [
      { step: "At a zero step the stationarity of step 2 reads grad + the sum of the multipliers times their rows = 0.",
        eq: String.raw`\mathrm{grad} + \sum_{i \in W} \lambda_i\, a_i = 0` },
      { step: "Let \\(s\\) be a direction that leaves the other working-set rows at their bounds and moves row "
          + "\\(k\\) into the interior: \\(a_i \\cdot s = 0\\) for \\(i \\ne k\\) and \\(a_k \\cdot s = -1\\). "
          + "The slope of the objective along \\(s\\) is then the multiplier of row \\(k\\).",
        eq: String.raw`\mathrm{grad} \cdot s = -\sum_{i \in W} \lambda_i\, a_i \cdot s = \lambda_k` },
      { step: "A negative \\(\\lambda_k\\) therefore lowers the objective when the constraint is left; "
          + "if every inequality multiplier is non-negative, the conditions of step 1 hold.",
        eq: String.raw`\text{all } \lambda_k \ge 0 \;\Rightarrow\; \text{optimal}; \qquad \lambda_k < 0 \;\Rightarrow\; \text{release row } k` },
    ],
    formula: String.raw`\begin{aligned}
p = 0 \ \text{ and all } \lambda_k \ge 0 \quad &\Rightarrow \quad \text{optimal}\\
p = 0 \ \text{ and some } \lambda_k < 0 \quad &\Rightarrow \quad \text{release the most negative}
\end{aligned}`,
    where: [
      { sym: "k", means: "the index of a constraint in the working set", unit: "-" },
      { sym: "\\lambda_k", means: "the multiplier of working-set inequality k, its price. Zero means tight at no cost; negative means obstructing" },
      { sym: "\\lambda_i", means: "the multiplier of working-set row i" },
      { sym: "a_i", means: "the coefficient row of working-set row i" },
      { sym: "a_k", means: "the coefficient row of inequality k" },
      { sym: "s", means: "a direction that moves row k into the interior and keeps the other working-set rows on their bounds" },
      { sym: "\\mathrm{grad}", means: "the gradient of the objective at the current point" },
      { sym: "p", means: "the step of the working set" },
    ],
    note: "In the engine: when the step is zero the loop scans the working-set inequalities, chooses the most "
      + "negative multiplier below a dead band of 1e-12, and drops that row.",
  },
  {
    n: 5,
    title: "Termination and degeneracy",
    body: "From a feasible start every step of non-zero length strictly reduces the objective, because the "
      + "sub-problem over each working set has a unique minimum. The number of working sets is finite, "
      + "so the method terminates after finitely many steps if no step is degenerate (Nocedal and Wright, "
      + "section 16.5). A degenerate step has length zero because a row blocks at the point where the "
      + "step starts: the working set changes and the objective does not, and a run of such steps can "
      + "cycle. The engine starts at the origin and may take an equality step first, so the objective can "
      + "rise on those first steps; the termination argument rests on the finite number of working sets "
      + "and on the unique minimum of each sub-problem.",
    note: "In the engine: two nearly parallel active rows make the KKT matrix singular (loss of linear "
      + "independence of the constraint gradients, LICQ). The solver detects this before the solve by "
      + "orthogonalising the working-set rows, drops the dependent inequality and forbids it from "
      + "re-entering, which breaks the add and drop cycle; a forbidden row is still checked at the end, "
      + "and the QP is reported infeasible if it is violated. A cap on working-set changes stops a "
      + "cycle with an error. The engine also asserts, to 1e-9, the answer to the check problem of "
      + "this chapter before every constrained optimisation, and stops with the words \"ActiveSetQP is "
      + "BROKEN -- nothing downstream is trustworthy\" if it differs.",
  },
  {
    n: 6,
    title: "Reconciliation of a laboratory analysis as a quadratic programme",
    body: "A laboratory water analysis lists calcium, chloride, alkalinity and total hardness, each from "
      + "its own instrument with its own uncertainty. The listed values do not balance on charge; in the "
      + "case of this chapter the cations exceed the anions by 1.58 %, a charge-balance error of 0.78 % "
      + "of their sum, and no solution carries a net charge. The measurements are moved by the least "
      + "amount, in units of their declared uncertainties, that satisfies the laws the case declares and "
      + "keeps every concentration non-negative. The objective is a weighted sum of squares, so a "
      + "precise measurement is expensive to move and a loose one is cheap.",
    derivation: [
      { step: "The objective is half the sum of squared corrections measured in standard deviations. The "
          + "factor one half makes the Hessian the identity in the scaled variable \\(u_r = (x_r - m_r)/\\sigma_r\\), "
          + "as the engine writes it.",
        eq: String.raw`\min\ \tfrac{1}{2}\sum_r \left( \frac{x_r - m_r}{\sigma_r} \right)^{\!2}` },
      { step: "The declared laws are linear equalities in the reconciled values.",
        eq: String.raw`C x = t` },
      { step: "Concentrations cannot be negative; the engine always adds these rows.",
        eq: String.raw`x \ge 0` },
    ],
    formula: String.raw`\begin{aligned}
\min\ & \tfrac{1}{2}\sum_r \left( \frac{x_r - m_r}{\sigma_r} \right)^{\!2}\\
\text{s.t.}\ & C x = t, \qquad x \ge 0
\end{aligned}`,
    where: [
      { sym: "\\sum_r", means: "a sum over the measured quantities of the sheet" },
      { sym: "x_r", means: "the reconciled value of measured quantity r" },
      { sym: "m_r", means: "the value the laboratory reported for quantity r" },
      { sym: "\\sigma_r", means: "the declared standard uncertainty of measurement r, in the units of the measurement" },
      { sym: "u_r", means: "the correction to row r in units of its own standard uncertainty" },
      { sym: "C", means: "the coefficient rows of the enforced laws: charge per mole for {@electroneutrality|electroneutrality}, atoms per mole for conservation of an element" },
      { sym: "x", means: "the vector of reconciled values" },
      { sym: "t", means: "the value each law requires: zero net charge, the measured element total" },
    ],
    note: "In the engine: src/streams/AnalysisReconciler.cpp builds this QP and calls the solver of this "
      + "chapter. The non-negativity rows are ordinary inequality rows, so a measurement pinned at zero "
      + "is a working-set member with a multiplier like any other.",
  },
  {
    n: 7,
    title: "Multipliers of the reconciliation as corrections in standard deviations",
    body: "In scaled variables the stationarity condition of the reconciliation states that the correction "
      + "of each row is a sum of one part per enforced law, each part being the law's multiplier times the "
      + "law's coefficient in that row, plus the multiplier of the row's non-negativity bound. The parts "
      + "add to the correction exactly: the decomposition is the stationarity condition itself, an "
      + "identity, not an attribution scheme. The multiplier of a law is its price in standard deviations. "
      + "The law's coefficients are first scaled by \\(\\sigma\\) and normalised to unit length, and the "
      + "multipliers the report publishes belong to these normalised rows, not to the raw \\(C\\).",
    derivation: [
      { step: "The scaled variable gives the identity as Hessian.",
        eq: String.raw`u_r = \frac{x_r - m_r}{\sigma_r}` },
      { step: "Each law is written in the scaled variable and normalised to unit length: its coefficient "
          + "in row \\(r\\) is multiplied by \\(\\sigma_r\\) and the row is divided by the length of the result.",
        eq: String.raw`\tilde{C}_{kr} = \frac{C_{kr}\, \sigma_r}{\lVert C_{k\cdot}\, \sigma \rVert}` },
      { step: "Stationarity of the Lagrangian, as in step 1, with the identity as Hessian and no linear term.",
        eq: String.raw`u + \tilde{C}' \lambda + A_\mathrm{in}' \mu = 0` },
      { step: "One row of it gives the decomposition.",
        eq: String.raw`u_r = -\sum_k \lambda_k\, \tilde{C}_{kr} + \mu_r` },
    ],
    formula: String.raw`u_r = -\sum_k \lambda_k\, \tilde{C}_{kr} + \mu_r`,
    where: [
      { sym: "u", means: "the vector of scaled corrections, one per measurement" },
      { sym: "u_r", means: "the correction to row r in units of its own standard uncertainty, the number the report publishes" },
      { sym: "\\sum_k", means: "a sum over the enforced laws" },
      { sym: "C_{kr}", means: "the coefficient of measured quantity r in law k, as the case declares it" },
      { sym: "\\tilde{C}_{kr} \\,/\\, \\tilde{C}", means: "the same coefficient after multiplication by sigma and normalisation of the law to unit length, and the matrix of them" },
      { sym: "\\lVert C_{k\\cdot}\\, \\sigma \\rVert", means: "the length of law k's row after each coefficient is multiplied by its sigma" },
      { sym: "\\lambda \\,/\\, \\lambda_k", means: "the multipliers of the normalised laws, and law k's" },
      { sym: "A_\\mathrm{in}", means: "the non-negativity rows, one per measurement" },
      { sym: "\\mu \\,/\\, \\mu_r", means: "the multiplier of a non-negativity bound, row r's; zero unless that measurement is pinned at zero" },
    ],
    note: "In the engine: AnalysisReconciler.cpp asserts that the parts reconstruct each correction before it "
      + "publishes them, because an attribution that does not add up is worse than none.",
  },
];

export const QP_LIMITS: readonly LessonLimit[] = [
  {
    id: "picture-is-two-d",
    title: "Two unknowns",
    body: "The drawing of the construction needs two unknowns: the objective is a set of circles and a "
      + "constraint is a line. The reconciliation has four unknowns and three families of constraints, "
      + "and the inner QP of the SQP driver has one unknown per design variable. The method is the same "
      + "in every dimension, with the same working set, blocking step and negative multiplier; only the "
      + "picture is confined to the plane.",
  },
  {
    id: "transcription",
    title: "Transcription of the engine's loop",
    body: "The engine returns the solution and the final active set, and the sequence of working sets is "
      + "recomputed here by a transcription of its loop, with the running point, the two tolerances and "
      + "the recovery from dependent rows. The anchor is the answer to the check problem, which the engine "
      + "asserts to 1e-9 before every constrained optimisation; the chapter prints the comparison with "
      + "the transcription's answer.",
  },
  {
    id: "no-sqp",
    title: "Outer SQP loop",
    body: "A non-linear problem needs the quadratic model first: a Hessian approximation updated by damped "
      + "BFGS, a merit function and a backtracking line search that sets how much of the QP step is "
      + "accepted. These surround the QP and are outside this chapter; it treats the inner problem that "
      + "each of those iterations solves exactly.",
  },
  {
    id: "reconciliation-is-not-chemistry",
    title: "Reconciliation and chemistry",
    body: "Every number of the reconciliation table is a measurement, or the distance a measurement is "
      + "moved to obtain an admissible inlet; none is a chemistry result. The ions, the solved {@ph|pH} and "
      + "the phase split are computed afterwards in a separate layer. The engine keeps the two apart: "
      + "a corrected row carries the value the laboratory reported, corrections are quoted in sigma, and "
      + "the two use different key spaces. The data flow is one way, analysis to reconciliation to "
      + "equilibrium, and the reconciler's translation unit cannot name the equilibrium surface.",
  },
  {
    id: "convex-only",
    title: "Convexity of the Hessian",
    body: "Finite termination and the global character of the answer rest on B being positive definite. "
      + "A positive semi-definite B is still convex, but its minimum can be non-unique, a whole edge or "
      + "face tying. An indefinite Hessian changes the problem: a local minimum need not be global, the "
      + "termination argument of the previous sections no longer holds, and a different method is "
      + "needed. The caller of the engine's solver supplies a convex Hessian, built by a damped BFGS "
      + "update that preserves positive definiteness.",
  },
];

/** The problems at the end of the chapter (DEV.md 4c C158): each tests a section and names it.
 *  The first four are the questions of the earlier page, their ids kept; the others are numerical,
 *  and tests/activeSetQpLesson.test.ts recomputes each answer with `activeSetQpMath`. */
export const QP_QUIZ: readonly QuizQuestion[] = [
  {
    id: "working-set", steps: [2],
    q: "Why is an inequality constraint harder to treat than an equality constraint in a quadratic programme?",
    options: [
      "Its coefficients are not linear",
      "Which inequalities are tight at the answer is unknown in advance",
      "It makes the objective non-convex",
      "It needs a different linear solver for every row",
    ],
    correct: 1,
    feedback: "Equalities are always tight and enter one linear system. An inequality is tight or slack, "
      + "and the answer decides which; once the tight ones are known they act as equalities and the slack "
      + "ones are ignored. The active-set method searches for that list (section 2).",
  },
  {
    id: "drop-sign", steps: [4],
    q: "The step over the working set is zero and one inequality has a negative multiplier. What does the method do?",
    options: [
      "It stops: a zero step means the answer is found",
      "It reports the problem infeasible",
      "It releases that row from the working set and solves again",
      "It adds every remaining inequality to the working set",
    ],
    correct: 2,
    feedback: "A zero step shows that the point is optimal for the working set only. A negative multiplier "
      + "shows that the objective decreases when the point moves off that bound, so the row obstructs the "
      + "minimum; the row with the most negative multiplier is released (section 4).",
  },
  {
    id: "blocking", steps: [3],
    q: "A proposed step would cross an inequality outside the working set. What is done?",
    options: [
      "The step is taken in full and the violation repaired afterwards",
      "The whole step is discarded and the problem restarted",
      "The step is cut at the smallest fraction that reaches a row, and that row joins the working set",
      "The inequality is turned into an equality for the rest of the run",
    ],
    correct: 2,
    feedback: "The fraction at which each row would be reached is computed, the smallest is taken, the "
      + "point moves that far, and the row joins the working set (section 3).",
  },
  {
    id: "multiplier-meaning", steps: [6, 7],
    q: "What does the multiplier of a law represent in the reconciliation of the water analysis?",
    options: [
      "The probability that the laboratory made an error",
      "A share of blame, only approximately attributed to each law",
      "The number of iterations the solver needed for that law",
      "The price of the law, here a number of standard deviations that it moves each measurement",
    ],
    correct: 3,
    feedback: "In scaled variables the stationarity condition makes the correction of each row a sum of "
      + "per-law parts, each a multiplier times a coefficient, and the parts add to the correction with no "
      + "residue: an identity, not an attribution scheme (section 7). The multiplier is the price of the "
      + "constraint (section 4).",
  },
  {
    id: "step-length", steps: [3],
    q: "At x = (0, 0) the working set proposes the step p = (1, 2). The row d1 + 2 d2 <= 1 is not in the "
      + "working set. What fraction of the step is taken?",
    options: ["1", "1/3", "1/5", "1/2"],
    correct: 2,
    feedback: "The slope of the row along p is 1 + 2 * 2 = 5 and its value at x is -1, so alpha = "
      + "-(-1)/5 = 0.2. The row joins the working set at (0.2, 0.4) (section 3).",
  },
  {
    id: "price-of-budget", steps: [1, 4],
    q: "In the check problem, min (d1^2 + d2^2)/2 - d1 - 2 d2 with d1 >= 0 and d2 >= 0, the budget row is "
      + "d1 + d2 <= 1.5 instead of d1 + d2 <= 1. What is the multiplier of the budget row?",
    options: ["1.5", "0.25", "1.25", "0.75"],
    correct: 3,
    feedback: "With the budget row active, stationarity gives d = (1 - mu, 2 - mu) and the row gives "
      + "3 - 2 mu = 1.5, so mu = 0.75 and d = (0.25, 1.25). Both bounds are slack (section 4).",
  },
  {
    id: "no-binding", steps: [2, 5],
    q: "With g = (-0.2, -0.3) in the check problem (budget d1 + d2 <= 1, d >= 0), how many working-set "
      + "changes occur, starting from an empty working set?",
    options: ["0", "1", "2", "3"],
    correct: 0,
    feedback: "The unconstrained minimum (0.2, 0.3) satisfies every row, so the first step reaches it with "
      + "no blocking row and the next iteration finds nothing to release (sections 2 and 5)."
  },
  {
    id: "normalised-row", steps: [7],
    q: "A law has the coefficients C = (1, -1) on two measurements with sigma = (2, 3). What is the "
      + "coefficient of the first measurement in the normalised row?",
    options: ["0.7071", "0.4000", "0.8321", "0.5547"],
    correct: 3,
    feedback: "The row multiplied by sigma is (2, -3), of length sqrt(13) = 3.606, so the normalised row "
      + "is (0.5547, -0.8321) (section 7).",
  },
  {
    id: "decomposition-sum", steps: [7],
    q: "Two laws with multipliers lambda = (1.2, -0.5) have the normalised coefficients (0.6, 0.8) in a "
      + "row whose bound is slack. What is the correction of that row in standard deviations?",
    options: ["0.32", "-1.12", "-0.32", "1.12"],
    correct: 2,
    feedback: "u = -(1.2 * 0.6 + (-0.5) * 0.8) = -(0.72 - 0.40) = -0.32; the multiplier of a slack bound is zero (section 7).",
  },
];
