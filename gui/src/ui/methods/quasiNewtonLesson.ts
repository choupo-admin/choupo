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
  The "Quasi-Newton methods: DFP and BFGS" lesson, as DATA (C641).

  THE TASK, in one sentence: how does an optimiser that is given no curvature
  come to know it, and what do the two classical rules, DFP and BFGS, do
  differently?  The owner's rules for this chapter (DEV.md 4c C652,
  addenda 3 and 4): the plain-words version IS the chapter; one picture
  before each equation; the worked example by hand; the questions BEFORE the
  engine; and a last section that names every device of the engine beyond the
  textbook formula, with the log line that announces it.

  WHERE THE NUMBERS COME FROM.  The arithmetic of the page is
  quasiNewtonMath.ts (origin: page), tested against the worked numbers of the
  Theory Guide, sec:sqp-dfp-bfgs paragraph (e), to the digits printed there;
  the engine's own counts on Rosenbrock are recorded in
  test/sqp_dfp_bfgs_check.cpp and cited (origin: reference); the engine runs
  of optim04 (BFGS) and optim16 (DFP) are read live (origin: engine).
  CITATIONS holds every file:line this chapter points at, and
  tests/quasiNewton.test.ts reads each one back.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import { A_EXAMPLE, X0_EXAMPLE, workedExample, secantIterates } from "./quasiNewtonMath.js";

/** The two shipped cases the engine section runs: the same problem, one word apart. */
export const QN_BFGS_CASE = "steady/optimisation/optim04_membrane_recovery_scaling";
export const QN_DFP_CASE = "steady/optimisation/optim16_sqp_dfp_vs_bfgs";

/** The Choupo side of every claim: file, line, and the fragment the line must contain. */
export interface Citation { id: string; file: string; line: number; contains: string; says: string }

export const CITATIONS: readonly Citation[] = [
  { id: "option", file: "src/outerDriver/OptimizationDriver.cpp", line: 492, contains: 'if (op->found("hessianUpdate"))',
    says: "the option hessianUpdate, bfgs (the default) or dfp, read in outerDict" },
  { id: "announce", file: "src/outerDriver/OptimizationDriver.cpp", line: 1898, contains: "[hessian update]  DFP",
    says: "the run announces DFP once, in a paragraph that begins [hessian update]" },
  { id: "methodLine", file: "src/outerDriver/OptimizationDriver.cpp", line: 1752, contains: '"damped-DFP"',
    says: "the method line reads damped-DFP or damped-BFGS" },
  { id: "tableHeader", file: "src/outerDriver/OptimizationDriver.cpp", line: 1905, contains: "[B update: DFP]",
    says: "under DFP the iteration table's header ends with [B update: DFP]" },
  { id: "identity", file: "src/solver/SQP.cpp", line: 898, contains: "B[i][i] = 1.0;   // B0 = I",
    says: "B starts as the identity matrix" },
  { id: "lagrangian", file: "src/solver/SQP.cpp", line: 890, contains: "STUDENT-ERROR ALERT",
    says: "the comment that the update uses the gradient of the Lagrangian, never of the objective" },
  { id: "yPair", file: "src/solver/SQP.cpp", line: 1660, contains: "y[j] = gLnew[j] - gLold[j]",
    says: "y is the change of the Lagrangian gradient, with the same multipliers at both points" },
  { id: "theta", file: "src/solver/SQP.cpp", line: 1670, contains: "theta = (sy >= 0.2 * sBs)",
    says: "Powell's damping factor theta: 1 when s'y is at least a fifth of s'Bs, else 0.8 s'Bs/(s'Bs - s'y)" },
  { id: "blend", file: "src/solver/SQP.cpp", line: 1674, contains: "r[j] = theta * y[j]",
    says: "the damped pair r = theta y + (1 - theta) B s replaces y in either update" },
  { id: "skipNote", file: "src/solver/SQP.cpp", line: 1725, contains: "t.note = std::string(opts.dfpUpdate",
    says: "a skipped update is noted in the table: BFGS skipped, or DFP skipped, with its likely cause" },
  { id: "armijo", file: "src/solver/SQP.cpp", line: 1565, contains: "if (phiT <= phi0 + opts.armijoC1",
    says: "the line search tests sufficient decrease of the merit function, nothing about the slope at the new point" },
  { id: "muRaise", file: "src/solver/SQP.cpp", line: 1512, contains: "if (muNeeded > mu) mu = muNeeded",
    says: "the penalty weight of the merit function is raised, never lowered" },
  { id: "watchdog", file: "src/solver/SQP.cpp", line: 1525, contains: "const bool watchdog =",
    says: "every few iterations the full step is accepted without the merit test (the watchdog)" },
  { id: "maratos", file: "src/solver/SQP.cpp", line: 1729, contains: "Maratos: full step",
    says: "the note printed when a full step improved feasibility but the merit rejected it" },
  { id: "restart", file: "src/solver/SQP.cpp", line: 1606, contains: "line search failed -- RESTART",
    says: "under fdMode auto, a failed line search resets B to the identity and differences centrally" },
  { id: "relax", file: "src/solver/SQP.cpp", line: 1103, contains: 'relaxNote = "Powell relaxation',
    says: "when the linearized constraints cannot all hold, the QP removes a fraction of the violation, and says so" },
  { id: "fdStep", file: "src/solver/SQP.cpp", line: 713, contains: "opts.fdStep * std::max(std::abs(x[j]), typX[j])",
    says: "the finite-difference step of a variable: fdStep times the larger of its size and its typical size" },
  { id: "fdHeader", file: "src/outerDriver/OptimizationDriver.cpp", line: 1783, contains: 'fd gradients:  "',
    says: "the header line fd gradients: forward or central, and the step" },
  { id: "noiseProbe", file: "src/outerDriver/OptimizationDriver.cpp", line: 1867, contains: "[noise-floor probe]",
    says: "the flowsheet is evaluated twice at the start; the difference is the noise the nudge must clear" },
  { id: "scaling", file: "src/outerDriver/OptimizationDriver.cpp", line: 1807, contains: "variable scaling (xs = x / s)",
    says: "the scale s of each variable is printed" },
  { id: "kkt", file: "src/solver/SQP.cpp", line: 1353, contains: "const bool kktOK =",
    says: "converged means four numbers inside their tolerances and a small step" },
  { id: "tolStat", file: "src/solver/SQP.H", line: 195, contains: "scalar  tolStat",
    says: "the tolerance on the stationarity ||grad L||, 1e-5" },
  { id: "certificate", file: "src/outerDriver/OptimizationDriver.cpp", line: 2075, contains: "KKT certificate (N&W 18.1)",
    says: "the five-line KKT certificate printed at the end" },
  { id: "dfpOption", file: "src/solver/SQP.H", line: 240, contains: "bool    dfpUpdate",
    says: "the solver's switch between damped BFGS and damped DFP" },
];

/** The engine's recorded counts on Rosenbrock from (-1.2, 1), test/sqp_dfp_bfgs_check.cpp, as the
 *  Theory Guide's table of paragraph (f) prints them. */
export const ENGINE_ROSENBROCK = {
  file: "test/sqp_dfp_bfgs_check.cpp",
  forward: { bfgs: { iterations: 35, evaluations: 194 }, dfp: { iterations: 41, evaluations: 221 } },
  central: { bfgs: { iterations: 37, evaluations: 352 }, dfp: { iterations: 62, evaluations: 575 } },
} as const;

/** The four sentences of the box at the top and at the end. */
export const FOUR_SENTENCES: readonly string[] = [
  "A quasi-Newton method does not compute the curvature: it learns it from the steps already taken.",
  "Each step measures the curvature along one direction: the change in slope over the distance walked, the secant.",
  "DFP and BFGS are two rules for adding that measurement to the picture; BFGS corrects a wrong picture faster.",
  "Both keep the picture a bowl only while the slope grows along the step, \\(s^{\\mathsf T} y > 0\\); the engine damps the update, or skips it, when it does not.",
];

/** The chapter's opening paragraph: its summary. */
export const QN_OPENING = "An optimizer of a flowsheet needs, at the point where it stands, the slope of the cost (which way is "
  + "down) and its curvature (how far the bottom is).  The simulator returns neither: it returns a number.  The slope costs "
  + "one more run of the flowsheet per variable; the curvature would cost one per pair of variables and is lost in the noise "
  + "of a converged flowsheet.  A quasi-Newton method does not buy the curvature.  It learns it from the steps already "
  + "taken, by comparing how far the optimizer walked with how much the slope changed.  DFP (Davidon, Fletcher, Powell) "
  + "and BFGS (Broyden, Fletcher, Goldfarb, Shanno) are the two classical rules for adding each such measurement to the "
  + "picture.  The example of the chapter is the brackish-water reverse-osmosis problem of two shipped cases, optim04 "
  + "(BFGS, the default) and optim16 (DFP, one word changed): the same flowsheet, the same start and the same answer, "
  + "and why the answer is the same is itself the lesson.";

// ---- the numbers of the worked example, formatted from the arithmetic -------------------------------------

const n5 = (v: number): string => v.toFixed(5);
const m5 = (v: number): string => v.toFixed(5);
const WD = workedExample("dfp"), WB = workedExample("bfgs");

/** The first row of the worked example, as the text states it. */
export const WORKED_TEXT = {
  g0: `(${m5(WD[0]!.g[0]!)}, ${m5(WD[0]!.g[1]!)})`.replace(/\.?0+(?=[,)])/g, ""),
  alpha0: m5(WD[0]!.alpha),
  s0: `(${n5(WD[0]!.s[0]!)}, ${n5(WD[0]!.s[1]!)})`,
  y0: `(${n5(WD[0]!.y[0]!)}, ${n5(WD[0]!.y[1]!)})`,
  sy0: m5(WD[0]!.sy),
};

/** A (matrix, vector) pair as a LaTeX array, five decimals. */
export const texMat = (M: number[][], d = 5): string =>
  String.raw`\begin{bmatrix}${M.map((r) => r.map((v) => v.toFixed(d)).join(" & ")).join(String.raw` \\ `)}\end{bmatrix}`;

export { A_EXAMPLE, X0_EXAMPLE, secantIterates, WD as WORKED_DFP, WB as WORKED_BFGS };

/** The plain-words paragraphs of the first section, drawn under the figure and before the step. */
export const FOG_PARAS: readonly string[] = [
  "A walker stands on a hillside in thick fog and wants the lowest point of the valley.  Only the ground under the feet is visible.  Two questions decide the next step.  Which way is down?  The slope of the ground answers it; with several variables it is the gradient.  How far is the bottom?  The shape of the ground answers it: in a narrow valley the bottom is near and a short step is right, in a wide valley a long step is.  That shape is the curvature, written for several variables as the Hessian.  Newton's method uses both facts and reaches the bottom of a bowl in one step.",
  "A process simulator hands an optimizer neither fact.  It returns a number, the cost, for a set of inputs.  The slope can be bought: the flowsheet is run once more for each variable with that variable nudged (a finite difference).  The curvature cannot be bought cheaply: it would cost one run for each pair of variables, and the noise of a converged flowsheet drowns it.",
  "The walker can still feel the shape of the valley by walking it.  One look gives the slope.  A second look, one step further on, gives the slope again, and the change of slope divided by the distance walked measures how the ground curves along that step.",
];

// ---- the steps ------------------------------------------------------------------------------------------------

export const QN_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Curvature learned from the steps taken",
    body: "A walker in thick fog who wants the lowest point of a valley can feel the shape of the ground by walking it: "
      + "the slope at one look, the slope again a step further, and the change of slope over the distance walked.  "
      + "Nothing is bought; the steps taken anyway are the measurements.  After steps in several directions the walker "
      + "has a fair picture of the whole valley.  That is a quasi-{@newton-method|Newton method}: it does not compute the curvature, it "
      + "learns it from the steps already taken.  The chapter follows the walker from one variable to many, states the "
      + "two rules by which the picture is updated, works one example by hand, and then reads what the engine does.",
  },
  {
    n: 2,
    title: "One variable: the secant",
    body: "In one variable the walker's measurement is a single number.  Take \\(f(x) = x^4/4\\), whose slope is "
      + "\\(f'(x) = x^3\\) and whose true curvature is \\(f''(x) = 3x^2\\).  Standing at \\(x = 1\\) the slope is 1; a step "
      + "to \\(x = 2\\) shows a slope of 8.  The change of slope over the distance walked is the secant curvature, 7.  It "
      + "is the curvature at neither end (3 at one, 12 at the other); it is exactly the average of \\(3x^2\\) over the "
      + "step, \\(\\int_1^2 3x^2\\,\\mathrm{d}x = 7\\).  A Newton step with this number from \\(x = 2\\) goes to "
      + "\\(2 - 8/7 = 0.857\\).  In one variable there is one measurement for one unknown, and nothing to choose.",
    formula: String.raw`B = \frac{f'(x_{+}) - f'(x)}{x_{+} - x}`,
    where: [
      { sym: "B", means: "the estimate of the curvature, the secant slope of the slope" },
      { sym: "f'", means: "the slope of the ground, the first derivative of the cost f" },
      { sym: "x", means: "the position before the step" },
      { sym: "x_{+}", means: "the position after the step" },
      { sym: "t", means: "the position variable of the integral, running from x to x_+" },
    ],
    derivation: [
      { step: "The curvature is the rate at which the slope changes: the derivative of f'.", eq: String.raw`f''(x) = \frac{\mathrm{d}f'}{\mathrm{d}x}` },
      { step: "Without the second derivative, the slope measured at two points gives its average rate of change along the step.",
        eq: String.raw`B = \frac{1}{x_{+} - x}\int_{x}^{x_{+}} f''(t)\,\mathrm{d}t = \frac{f'(x_{+}) - f'(x)}{x_{+} - x}` },
    ],
    note: "Theory Guide, 'Learning quasi-Newton', paragraph (b).  The page evaluates the numbers of the figure and of the table below it.",
  },
  {
    n: 3,
    title: "Many variables: the secant condition",
    body: "With several variables the walker's two looks give two vectors: the step \\(s\\), how far each variable moved, "
      + "and the change \\(y\\) of the slope, how much each component of the gradient changed.  The one-variable rule "
      + "\"curvature times distance walked equals change of slope\" becomes the secant condition: the new curvature "
      + "matrix \\(B\\) must turn the step into the change of slope.  Multiplying by the step shows what is measured: "
      + "the curvature along the step, \\(s^{\\mathsf T}Bs = s^{\\mathsf T}y\\).  That number must be positive for any "
      + "bowl to fit the measurement (the curvature condition).  The difficulty is that one step measures one direction "
      + "only.  A symmetric matrix of \\(n\\) variables holds \\(n(n+1)/2\\) numbers, the condition supplies \\(n\\) "
      + "equations, and infinitely many matrices obey it.  A rule has to choose one.  Both DFP and BFGS choose the same "
      + "way: keep what was known and change it as little as possible to obey the new measurement.",
    formula: String.raw`B_{+}\,s = y,\qquad s = x_{+} - x,\qquad y = \nabla f(x_{+}) - \nabla f(x)`,
    where: [
      { sym: "B_{+}", means: "the new curvature matrix, the Hessian approximation after the step" },
      { sym: "s", means: "the step: the vector of changes of the variables" },
      { sym: "y", means: "the change of the slope: the vector of changes of the components of the gradient (in the SQP, of the Lagrangian)" },
      { sym: "x", means: "the vector of the variables before the step" },
      { sym: "x_{+}", means: "the vector of the variables after the step" },
      { sym: "\\nabla f", means: "the gradient of the cost: the vector of its slopes" },
    ],
    derivation: [
      { step: "Multiplying the condition by the step from the left isolates the measured curvature along the step.",
        eq: String.raw`s^{\mathsf T} B_{+} s = s^{\mathsf T} y` },
      { step: "A bowl curves upward in every direction, so the curvature along the step must be positive, and the measurement must satisfy the curvature condition.",
        eq: String.raw`s^{\mathsf T} y > 0` },
    ],
    note: "Nocedal and Wright (2006), eqs. 6.6 and 6.7, p. 137; Theory Guide, 'Learning quasi-Newton', paragraph (c).",
  },
  {
    n: 4,
    title: "Two rules: DFP and BFGS",
    body: "Both rules answer \"the smallest change of what?\"  The size of a change is measured by a weighted sum of the "
      + "squared entries of the matrix, the weight chosen so that the answer does not depend on the units of the "
      + "variables.  DFP keeps the curvature matrix \\(B\\) as near the old one as the secant condition allows.  BFGS keeps "
      + "its inverse \\(H = B^{-1}\\) as near the old one as the condition allows.  (The easy mistake is to remember it the "
      + "other way round, because DFP's simplest formula is the one for \\(H\\) and BFGS's simplest is the one for \\(B\\).)  "
      + "Each formula is two rank-one pieces, a matrix \\(uu^{\\mathsf T}/c\\) that acts only along one direction: one "
      + "piece removes what the old matrix said along the step, the other writes in what the step measured.  The "
      + "two rules are duals: swapping \\(s \\leftrightarrow y\\) and \\(B \\leftrightarrow H\\) turns one into the other.  "
      + "Both keep the matrix a bowl whenever \\(s^{\\mathsf T}y > 0\\): for any direction \\(z\\) the new quadratic form is "
      + "a non-negative term plus \\((s^{\\mathsf T}z)^2/s^{\\mathsf T}y\\), and the two cannot vanish together "
      + "(Fletcher and Powell 1963, Section 4, p. 164).",
    formula: String.raw`\begin{aligned}
H_{+} &= H - \frac{H y\,y^{\mathsf T} H}{y^{\mathsf T} H y} + \frac{s\,s^{\mathsf T}}{s^{\mathsf T} y} &&\text{(DFP, on } H\text{)}\\[4pt]
B_{+} &= B - \frac{B s\,s^{\mathsf T} B}{s^{\mathsf T} B s} + \frac{y\,y^{\mathsf T}}{s^{\mathsf T} y} &&\text{(BFGS, on } B\text{)}
\end{aligned}`,
    where: [
      { sym: "H", means: "the inverse of the curvature matrix B; the matrix that turns a slope into a step" },
      { sym: "H_{+}", means: "the inverse curvature matrix after the update" },
      { sym: "B", means: "the curvature matrix before the update" },
      { sym: "B_{+}", means: "the curvature matrix after the update" },
      { sym: "s", means: "the step, as in the secant condition" },
      { sym: "y", means: "the change of the slope, as in the secant condition" },
      { sym: "I", means: "the identity matrix" },
      { sym: "\\rho", means: "the reciprocal of the measured curvature along the step, 1 divided by s'y" },
    ],
    derivation: [
      { step: "Check the DFP piece against the secant condition H+ y = s: multiplying by y, the removed piece gives minus H y, which cancels the first H y, and the added piece gives s.  It holds whatever H was.",
        eq: String.raw`H_{+} y = Hy - Hy + s\,\frac{s^{\mathsf T}y}{s^{\mathsf T}y} = s` },
      { step: "The same three lines for the BFGS piece, multiplying by s, give B+ s = y.",
        eq: String.raw`B_{+} s = Bs - Bs + y\,\frac{y^{\mathsf T}s}{s^{\mathsf T}y} = y` },
      { step: "The engine carries B under both options because its quadratic program needs B, not H; for DFP it applies the sandwich form, which needs no inversion.  The scalar rho is the reciprocal of the measured curvature.",
        eq: String.raw`B_{+} = (I - \rho\,y s^{\mathsf T})\,B\,(I - \rho\,s y^{\mathsf T}) + \rho\,y y^{\mathsf T},\qquad \rho = \frac{1}{s^{\mathsf T} y}` },
    ],
    note: "Nocedal and Wright (2006), eqs. 6.13, 6.15, 6.17 and 6.19, pp. 139-140; Fletcher and Powell (1963), eq. (7), p. 164; Theory Guide, 'Learning quasi-Newton', paragraph (d).",
  },
  {
    n: 5,
    title: "A worked example by hand",
    body: "Minimize \\(f(x) = \\tfrac12 x^{\\mathsf T}Ax\\) with \\(A = [[4, 1], [1, 3]]\\) from \\(x_0 = (1, 1)\\), starting both rules "
      + "from the identity (\"no knowledge\": the first step is steepest descent).  The gradient is \\(g = Ax\\); on a "
      + "quadratic the best step length along a direction \\(p\\) is the exact line search \\(\\alpha = -g^{\\mathsf T}p / p^{\\mathsf T}Ap\\).  "
      + `The first step is identical for both rules: \\(g_0 = ${WORKED_TEXT.g0}\\), \\(p_0 = -g_0\\), \\(\\alpha_0 = ${WORKED_TEXT.alpha0}\\), `
      + `\\(s_0 = ${WORKED_TEXT.s0}\\), \\(y_0 = As_0 = ${WORKED_TEXT.y0}\\), \\(s_0^{\\mathsf T}y_0 = ${WORKED_TEXT.sy0} > 0\\): the update may proceed.  `
      + "The tables below hold the updated matrices; the two rules agree along the measured direction and differ by about a "
      + "thousandth elsewhere, the freedom that the secant condition left open and that each rule fills in its own way.  "
      + "After the second update both hold the exact \\(A^{-1}\\), because each update keeps the earlier secant pairs, and "
      + "both land on the minimum: two steps for two variables (Fletcher and Powell prove termination in \\(n\\) steps on "
      + "any quadratic, Section 5, pp. 164-165).",
    formula: String.raw`\alpha = -\,\frac{g^{\mathsf T}p}{p^{\mathsf T}A\,p},\qquad p = -H\,g,\qquad y = A\,s`,
    where: [
      { sym: "\\alpha", means: "the step length along the direction, from the exact line search" },
      { sym: "g", means: "the gradient of the quadratic at the current point, A times x" },
      { sym: "p", means: "the search direction: minus the inverse curvature picture applied to the slope" },
      { sym: "A", means: "the true curvature matrix of the quadratic, [[4, 1], [1, 3]]" },
      { sym: "H", means: "the inverse curvature picture, the identity at the start" },
      { sym: "y", means: "the change of the slope over the step; on a quadratic exactly A times s" },
      { sym: "s", means: "the step, alpha times p" },
    ],
    note: "Theory Guide, 'Learning quasi-Newton', paragraph (e).  Every number is reproduced to 1e-12 by test/sqp_dfp_bfgs_check.cpp; this page recomputes them and agrees with the guide's printed digits.",
  },
  {
    n: 6,
    title: "When it works, and when it fails",
    body: "The learned picture is good when the ground is smooth, the slopes are accurate and the line search is "
      + "adequate.  Three things spoil it.  First, noise: a slope measured by finite differences carries an error, and a "
      + "step shorter than that error can show a change of slope of the wrong sign (\\(s^{\\mathsf T}y \\le 0\\)), which no "
      + "bowl can fit.  Second, a ground that is not a bowl: where the real curvature along the step is negative the "
      + "slope falls instead of rising, and the same sign appears.  Third, the engine's line search tests only that its "
      + "merit function (the cost plus a penalty for the violation of the constraints) fell enough; it does not look at the slope at the new point, so the search does not guarantee "
      + "\\(s^{\\mathsf T}y > 0\\).  The engine's remedy is Powell's damping: when the measured curvature is less than a "
      + "fifth of what the current picture predicts, \\(y\\) is blended with \\(Bs\\) until it reaches that fraction; if "
      + "the blend itself lacks positive curvature the update is skipped.  Between the two rules, an exact line search makes them "
      + "visit the same points (Nocedal and Wright, p. 151); with the cheaper, inexact searches used in practice "
      + "BFGS repairs a wrong picture within a few steps and DFP can stay wrong for many (p. 142).",
    formula: String.raw`\theta = \begin{cases} 1 & s^{\mathsf T}y \ge 0.2\,s^{\mathsf T}Bs\\[2pt] \dfrac{0.8\,s^{\mathsf T}Bs}{s^{\mathsf T}Bs - s^{\mathsf T}y} & \text{otherwise}\end{cases}\qquad r = \theta\,y + (1 - \theta)\,Bs`,
    where: [
      { sym: "\\theta", means: "the damping factor: 1 means the measurement is used as it is, a smaller value blends in the old picture" },
      { sym: "s", means: "the step" },
      { sym: "y", means: "the measured change of the slope" },
      { sym: "B", means: "the current curvature picture" },
      { sym: "r", means: "the damped pair, used in place of y in either update; the curvature it measures along the step is never below a fifth of the old picture's" },
    ],
    derivation: [
      { step: "Where theta is below 1, the blend makes the curvature along the step exactly a fifth of the old picture's.",
        eq: String.raw`s^{\mathsf T} r = \theta\,s^{\mathsf T}y + (1 - \theta)\,s^{\mathsf T}Bs = 0.2\,s^{\mathsf T}Bs` },
    ],
    note: "Powell (1978), eqs. 3.5-3.7, p. 149; the factor 0.2 is Powell's empirical choice.  The engine applies the damping to DFP as well as BFGS: Choupo's choice, so that the two options differ in the update and in nothing else (Theory Guide, 'Learning quasi-Newton', paragraphs (f) and (g)).",
  },
  {
    n: 7,
    title: "Try the two rules on two variables",
    body: "The page runs DFP and BFGS from the same start on a function of two variables and draws both paths over the "
      + "contours.  The matrix each rule has learned at the end is printed beside the true curvature at the minimum.  The "
      + "runs are the page's own arithmetic with analytic slopes; the engine's finite-difference runs are in the next "
      + "section.  With an exact line search the two paths coincide for many steps; with the engine's backtracking search "
      + "and Powell's damping they part after the first step.",
  },
  {
    n: 8,
    title: "The engine's DFP and BFGS: optim16 beside optim04",
    body: "The shipped case optim04 maximizes the water {@recovery|recovery} of a brackish-water reverse-osmosis stage over the feed "
      + "pressure and the module count, subject to a gypsum and a calcite scaling limit; the SQP's default update is BFGS.  "
      + "optim16 is the same problem with one word changed, `hessianUpdate dfp;`.  The two runs below are the engine's, "
      + "executed in the page.  Both take the same number of iterations and simulations and end at the same point.  The "
      + "reason is the active set: the pressure sits on its lower bound and the calcite limit is active, so the "
      + "constraints, not the curvature, fix both variables.  The Hessian only shapes the path: the two runs differ only in "
      + "the damping factor and the gradient norm at iteration 1, the first update, as the table below shows.  The two updates part "
      + "company only when two or more variables are free at once and curvature, not a bound, decides the optimum.",
    note: "Theory Guide, 'Learning quasi-Newton', paragraphs (g) and (h); the header of tutorials/steady/optimisation/optim16_sqp_dfp_vs_bfgs/system/outerDict.",
  },
  {
    n: 9,
    title: "Beyond the textbook",
    body: "Three results sit behind the claim that BFGS is the better default.  Under an exact line search every member "
      + "of the Broyden family (the updates between DFP and BFGS) generates the same iterates on any smooth function "
      + "(Nocedal and Wright, p. 151).  Byrd and Nocedal (1989, Theorem 2.1, pp. 729-730) prove that BFGS, from any "
      + "positive definite start and while the measured curvatures stay bounded, spends any chosen fraction of its "
      + "iterations on well-scaled, useful directions; the paper states it for BFGS only, and Nocedal and Wright's notes "
      + "record that the global convergence results extend to the family except DFP (p. 161).  The measure of a bad "
      + "picture there is the trace of \\(B\\) minus the logarithm of its determinant, the sum over the eigenvalues of "
      + "\\(\\lambda - \\ln\\lambda\\), smallest where every eigenvalue is 1.  The engine stores the full \\(n\\)-by-\\(n\\) matrix "
      + "\\(B\\), which suits the few variables of a flowsheet optimization; the limited-memory variants that store only "
      + "the last few pairs \\((s, y)\\) are for problems of thousands of variables and are not in the engine.",
  },
  {
    n: 10,
    title: "The tricks nobody mentions",
    body: "The formulas of the textbook are not all that runs.  Every device the engine adds is listed here, named, "
      + "in one plain sentence, with why it is needed, what it can hide and the line of the run that announces it, "
      + "when there is one.  The numbers are those of the loop drawn below.  A device that the page cannot explain "
      + "simply is marked so, and not left out.",
  },
];

// ---- the tricks --------------------------------------------------------------------------------------------------

export interface Trick {
  n: number;
  name: string;
  /** The device in one plain sentence. */
  plain: string;
  why: string;
  hides: string;
  /** The line of the run that announces it, or the statement that none does. */
  log: string;
  cites: readonly string[];
}

export const TRICKS: readonly Trick[] = [
  { n: 1, name: "Powell damping",
    plain: "When the measured curvature along the step is less than a fifth of what the current picture predicts, the engine mixes the measurement with the old picture before updating.",
    why: "Noise or a ground that is not a bowl can make the measured curvature small or negative; an update with it would leave a picture that is not a bowl, and the quadratic problem of the step would stop being convex.",
    hides: "A run of damping factors far below 1 means the update no longer records what the step measured: the picture is partly the old one.  The cost can still fall while the picture is wrong.",
    log: "The theta column of the iteration table (1.0000 means no damping); under either option.",
    cites: ["theta", "blend"] },
  { n: 2, name: "The skipped update",
    plain: "If even the damped measurement shows no positive curvature, or the step is negligible, the picture is left as it was.",
    why: "It keeps the picture a bowl when nothing positive was measured.",
    hides: "The picture stops learning.  Repeated skips mean the slopes are mostly noise; the run can still end at a point where the slope looks small.",
    log: "A note in the iteration table: \"BFGS skipped -- curvature condition violated, likely gradient noise\", or \"DFP skipped\" under DFP.",
    cites: ["skipNote"] },
  { n: 3, name: "The identity start, and the restart",
    plain: "The picture begins as the identity matrix, a round bowl, so the first step is steepest descent; under fdMode auto a failed line search throws the picture away and starts from the identity again.",
    why: "At the start nothing is known, and the identity is a bowl.  A restart forgets a picture that has led the search wrong.",
    hides: "The first steps are only as good as steepest descent, and the identity means the same in every variable only after the variables are scaled (device 9).  A restart discards every earlier measurement.",
    log: "The identity start is announced in no log line.  A restart prints \"line search failed -- RESTART: B reset to I, central differences, fresh noise estimate\" in the table.",
    cites: ["identity", "restart"] },
  { n: 4, name: "The line search and the merit function",
    plain: "The quadratic problem gives a direction and a full step; the engine tries the full step and halves it until a merit function, the cost plus a weight times the violation of the constraints, has fallen by a small fraction of what the slope promised; every few iterations it accepts the full step without the test.",
    why: "Far from the answer the quadratic picture is wrong and the full step overshoots; the merit function balances lowering the cost against meeting the constraints.",
    hides: "A short step means the picture is wrong there.  The weight of the merit function is raised and never lowered, so it can over-penalize.  The test looks at the cost only, not at the slope at the new point, so it does not guarantee a positive measured curvature: that is the work of device 1.  Why a step that improves feasibility can still raise the merit function (the Maratos effect, the reason for the every-few-iterations rule) is not explained simply on this page.",
    log: "The alpha column of the table (the step length taken); the note \"Maratos: full step improved feasibility but the merit rejected it\" when it applies.",
    cites: ["armijo", "muRaise", "watchdog", "maratos"] },
  { n: 5, name: "Finite-difference slopes",
    plain: "The slope is measured by running the flowsheet again with each variable nudged, forward (one extra run per variable) or central (two); the nudge is a fixed fraction of the variable, or, under fdMode auto, chosen for each variable from the measured noise.",
    why: "The simulator offers no derivatives.",
    hides: "The nudge must clear the noise of the converged flowsheet and stay small against the curvature.  A forward difference carries an error of the order of the nudge: on Rosenbrock both rules stop at (0.997, 0.994) with forward differences, where the differenced slope vanishes, and within 3e-7 of the minimum with central ones (Theory Guide, paragraph f).",
    log: "The header line \"fd gradients: central (2n/iter) step ...\" and the \"[noise-floor probe]\" line at the start; under fdMode auto the choices are noted in the table.",
    cites: ["fdStep", "fdHeader", "noiseProbe"] },
  { n: 6, name: "The Lagrangian, not the cost",
    plain: "The change of slope y is the change of the gradient of the Lagrangian (the cost plus the multiplier-weighted constraints), with the same multipliers at both ends of the step; it is not the change of the cost's gradient.",
    why: "The quadratic model of an SQP is a model of the Lagrangian; using the cost alone silently solves the wrong problem and stalls on active constraints (the engine's own comment).",
    hides: "In a constrained run the learned picture describes the curvature of the Lagrangian, which can differ much from that of the cost.",
    log: "Announced in no log line.  The ||gradL|| column of the table shows the Lagrangian's gradient norm, but nothing says that y is built from it.",
    cites: ["lagrangian", "yPair"] },
  { n: 7, name: "What the run says about the update",
    plain: "With hessianUpdate dfp the run prints a paragraph that begins [hessian update], the method line reads damped-DFP and the table header ends [B update: DFP]; with bfgs or no word the method line reads damped-BFGS and nothing else is added.",
    why: "A log can then be read without the case beside it.",
    hides: "A default run prints no sentence that says BFGS was chosen; only the method line shows it.",
    log: "The three lines named: \"[hessian update]  DFP ...\", \"method: sqp (line-search, damped-DFP ...\", and the header \"[B update: DFP]\".",
    cites: ["option", "announce", "methodLine", "tableHeader"] },
  { n: 8, name: "What converged means",
    plain: "The run stops when four numbers are inside their tolerances and the step is small: the size of the gradient of the Lagrangian (1e-5), the violation of the equalities (1e-6) and of the inequalities (1e-6), and the complementarity of each multiplier with its constraint (1e-6).",
    why: "These are the first-order optimality conditions (KKT): they say the point is a stationary point of the constrained problem.",
    hides: "None of the four numbers looks at the learned picture B: a poor picture still ends with \"KKT satisfied\" if the measured slopes are small.  The statement is about the measured slopes, whose error is not among the four numbers (fdMode auto estimates it).  It is a first-order statement: it does not say the point is a minimum rather than a saddle.",
    log: "The note \"<- KKT satisfied\" on the last row of the table, and the five-line KKT certificate at the end of the run.",
    cites: ["kkt", "tolStat", "certificate"] },
  { n: 9, name: "Scaling the variables",
    plain: "The SQP works in the variable divided by a scale, the larger of its starting value and a quarter of its range, so that the identity start means the same in every variable.",
    why: "A pressure in pascal and a count of modules differ by five orders of magnitude; an identity picture in the raw variables would be round in no useful sense.",
    hides: "A variable that starts far from its typical size gets a poor scale; the learned picture is in scaled units, not in the units of the case.",
    log: "The lines \"variable scaling (xs = x / s):\" with the scale of each variable.",
    cites: ["scaling"] },
  { n: 10, name: "Relaxing the linearized constraints",
    plain: "When no step inside the box can satisfy every linearized constraint, the quadratic problem removes a fraction of the violation instead of failing.",
    why: "It lets a run that starts infeasible keep moving.",
    hides: "A step that cuts only part of the violation is a compromise; the constraint is still violated afterwards.",
    log: "The note \"Powell relaxation: the linearized constraints cannot all hold inside the box; the QP removes theta = ...\" in the table.",
    cites: ["relax"] },
];

// ---- the questions ----------------------------------------------------------------------------------------------------

export const QN_QUIZ: readonly QuizQuestion[] = [
  { id: "qn-secant",
    q: "The slope of the ground is 2 at x = 1 and 14 at x = 3. What curvature does the secant estimate?",
    options: ["4", "6", "7", "8"], correct: 1,
    feedback: "The change of slope over the distance walked: (14 - 2) / (3 - 1) = 6.  It is the average curvature along the step, not the curvature at either end.",
    steps: [2] },
  { id: "qn-condition",
    q: "A step s moves the variables and changes the slope by y.  What does the secant condition ask of the new curvature matrix B?",
    options: ["B y = s", "B s = y", "B = s y, the product of the two vectors", "B s = s"], correct: 1,
    feedback: "B must turn the step into the change of slope, B s = y: in one variable, curvature times distance equals change of slope.  B y = s is the condition on the inverse H.",
    steps: [3] },
  { id: "qn-sign",
    q: "A step s = (1, 0) produces a change of slope y = (-2, 0.5).  Can any matrix B that is a bowl obey B s = y?",
    options: ["Yes: any step can be fitted if B is large enough", "Yes, but only with BFGS", "No: s'y = -2 is negative, and a bowl needs the slope to rise along the step", "No: the step is too short"], correct: 2,
    feedback: "Multiplying B s = y by s from the left gives s'B s = s'y = -2, but a bowl has s'B s > 0 for every step.  This is the failure that the engine meets through noise or a ground that is not a bowl, and answers by damping the update or skipping it.",
    steps: [3, 6] },
  { id: "qn-least",
    q: "Which statement about the two rules is exact?",
    options: ["DFP changes the inverse H least, BFGS changes B least", "Both change B least, and differ only in the line search", "DFP changes B least, BFGS changes its inverse H least", "DFP is the update for constrained problems, BFGS for the unconstrained"], correct: 2,
    feedback: "DFP is the least change of the curvature matrix B, BFGS the least change of its inverse H, both subject to the secant condition and measured by the same weighted norm.  It is easy to remember the wrong way round because DFP's simplest formula is the one for H.",
    steps: [4] },
  { id: "qn-exact",
    q: "On a smooth function, from the same B0 = I, with every line search exact, how do the iterates of DFP and BFGS compare?",
    options: ["BFGS reaches the minimum first", "DFP reaches the minimum first", "BFGS wanders, DFP converges", "The same points: they differ in the matrices, not in the path"], correct: 3,
    feedback: "All the updates between DFP and BFGS generate the same iterates under exact line searches (Nocedal and Wright, p. 151); the page's own Rosenbrock runs agree to rounding for the first ten steps.  The two rules part company only through an inexact line search, noise or damping.",
    steps: [5, 6] },
  { id: "qn-active",
    q: "optim04 (BFGS) and optim16 (DFP) take the same number of iterations and simulations and end at the same point.  Why?",
    options: ["The engine ignores hessianUpdate", "The active constraints fix both variables, so the curvature only shapes the path", "DFP and BFGS are the same formula for two variables", "The learned matrices are identical at the end"], correct: 1,
    feedback: "The feed pressure sits on its lower bound and the calcite limit is active: two constraints for two variables fix the answer.  The option is read (the damping factor at iteration 1, the first update, differs between the runs, as the engine's table shows); the formulas differ for two or more free variables.",
    steps: [6, 8] },
  { id: "qn-theta",
    q: "At one step s'Bs = 10 and s'y = 1.  Which damping factor theta does the engine's rule give?",
    options: ["1", "0.2", "0.889", "0.8"], correct: 2,
    feedback: "Since s'y = 1 is less than 0.2 s'Bs = 2, theta = 0.8 s'Bs / (s'Bs - s'y) = 8 / 9 = 0.889.  The damped pair then has s'r = theta s'y + (1 - theta) s'Bs = 0.889 + 1.111 = 2, a fifth of s'Bs.",
    steps: [6] },
];

export const QN_LIMITS: readonly LessonLimit[] = [
  { id: "page-arithmetic", title: "The page's runs are not the engine's",
    body: "The paths and counts of the interactive section use analytic slopes, no constraint and a {@convergence-criterion|tolerance} of 1e-6 on the largest gradient component; the engine differentiates by finite differences, solves a quadratic program with a merit function and counts simulator runs.  The engine's own counts on Rosenbrock are those of test/sqp_dfp_bfgs_check.cpp, quoted with that origin." },
  { id: "one-problem", title: "One process problem, no difference",
    body: "optim04 and optim16 end at the same point by construction of the problem: its constraints fix both variables.  They show that the engine reads the option and that the two rules coincide when curvature does not decide the answer; they do not show which rule is faster on a problem where it does." },
  { id: "first-order", title: "A first-order result",
    body: "The engine's convergence statement is a first-order one (the KKT numbers).  It does not test the curvature of the final point; a second-order certificate is not part of the engine." },
  { id: "damping-dfp", title: "Powell's damping for DFP",
    body: "Powell designed the damping for BFGS.  The engine applies it to DFP unchanged so that the options differ in the update only; no convergence result of the literature is claimed for that combination." },
];
