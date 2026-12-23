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

/*---------------------------------------------------------------------------*\
  The chapter "From equations to a result", as DATA (tool id
  `equations-to-result`, the entry chapter of the branch "Equations,
  measurements and numerical results"; BACKLOG C747, design
  docs/design/c747-entry-chapters.md section 2, P11).

  THE TASK, in one sentence: say what a numerical answer is (a point where a
  residual is small), how iteration reaches it, how fast, to what tolerance,
  from which start, and what a measurement adds when the answer is judged.

  The chapter founds the concepts that every later chapter of the branch
  presupposes: the residual, the initial estimate, fixed-point iteration, the
  order of convergence, the convergence criterion and the uncertainty of a
  measurement.  Newton's method is homed in step 3 (the move M8 from the chapter on
  relaxation).

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  The tables are read from the
  logs of live runs of steady/flash/bubbleT01_ethanol_water (one unknown) and
  steady/flowsheets/process03_recycle (six unknowns on one tear stream), by
  equationsToResultFacts.ts; the comparison with a measurement is read from the
  anchor rows of props/electrolyte/borate01_felmyWeare.  The problems are
  arithmetic of the page on the numbers of their own statements.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const EQUATIONS_OPENING = "A numerical answer is a point at which a residual is small.  The model of a unit or of a "
  + "plant is a set of equations, written so that every one of them equals zero at the answer; the left-hand sides are the "
  + "residuals, and solving the model means finding the unknowns that make them vanish.  Few such sets can be solved in "
  + "closed form, so the unknowns are improved step by step from a first estimate, and the steps stop when a stated "
  + "tolerance is met.  Three questions follow every solved model: how quickly the steps approach the answer, whether the "
  + "tolerance that stopped them is a statement about the model or only about the arithmetic, and how the answer compares "
  + "with a measurement that carries an uncertainty of its own.  The smallest example is a bubble temperature, one "
  + "unknown and one residual; the next is a recycle loop, six unknowns and one residual vector.  Both are runs of the "
  + "engine, and the chapters that follow add one method or one kind of data at a time.";

export const EQUATIONS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "An equation as a residual",
    defines: [
      { id: "residual", name: "Residual",
        terms: ["residual", "residuals"],
        not: ["residual stress", "residual liquid", "residual curve", "residual curves", "residual moisture"] },
    ],
    body: "A residual is the amount by which an equation fails to hold at a trial value of the unknowns.  Every "
      + "equation is rewritten with its right-hand side moved to the left, \\(F(x) = 0\\), so that the residual \\(F\\) is "
      + "a function of the unknown \\(x\\) that vanishes at the answer \\(x^\\ast\\).  The bubble temperature of a liquid "
      + "of fixed composition at fixed pressure is one such answer: the sum of the vapour mole fractions the liquid "
      + "would make, less one, is the residual of the temperature, and the temperature at which it is zero is the "
      + "{@bubble-point|bubble point}.  With several unknowns the residual is a vector, one component per equation, and its size is "
      + "reported as a norm.  A residual is a quantity with the units of its equation, or a dimensionless "
      + "form of it; a relative residual divides by a scale so that its size does not depend on the units chosen.",
    formula: String.raw`F(x^\ast) = 0, \qquad F(T) = \sum_i K_i(T)\,x_i - 1`,
    where: [
      { sym: "F", means: "Residual: the left-hand side of the equation written as zero on the right; a number for one unknown, a vector for several.", unit: "-" },
      { sym: "x", means: "Unknown, or the vector of unknowns.", unit: "-" },
      { sym: "x^\\ast", means: "The answer: the value of the unknowns at which the residual vanishes.", unit: "-" },
      { sym: "T", means: "Temperature, the unknown of the bubble point.", unit: "K" },
      { sym: "K_i", means: "Equilibrium ratio of component \\(i\\) at the trial temperature.", unit: "-" },
      { sym: "x_i", means: "Mole fraction of component \\(i\\) in the liquid.", unit: "-" },
    ],
    note: "The residual of a balance is its own check: the closure of a mass balance is the residual of the balance "
      + "expressed as a percentage of the quantity that enters.",
  },
  {
    n: 2,
    title: "One unknown, solved by iteration",
    defines: [
      { id: "initial-estimate", name: "Initial estimate",
        terms: ["initial estimate", "initial estimates", "initial guess", "starting value", "first estimate"] },
    ],
    body: "An iteration starts from an initial estimate of the unknown and replaces it, step after step, by a better "
      + "one.  The engine's bubble-point routine prints every step: the temperature, the residual at that temperature, "
      + "the slope of the residual with temperature, and the correction.  The correction is the temperature at which "
      + "the tangent to the residual at the current point meets zero, and the next row begins there.  The table of the "
      + "live run shows the residual shrinking by a factor that itself grows: each row has many more correct digits than the "
      + "one before.  The last row is the answer to the tolerance of the routine, and the residual there is the "
      + "distance left to the answer, expressed in the units of the equation.",
    formula: String.raw`\Delta x_k = -\frac{F(x_k)}{F'(x_k)}, \qquad x_{k+1} = x_k + \Delta x_k`,
    where: [
      { sym: "x_k", means: "The estimate of the unknown at iteration \\(k\\); \\(x_0\\) is the initial estimate.", unit: "-" },
      { sym: "\\Delta x_k", means: "The correction of iteration \\(k\\).", unit: "-" },
      { sym: "F'", means: "The slope of the residual with the unknown.", unit: "-" },
      { sym: "\\Delta x", means: "A trial change of the unknown, for which the tangent approximates the residual.", unit: "-" },
      { sym: "x_{k+1}", means: "The estimate of iteration \\(k + 1\\): the next estimate.", unit: "-" },
    ],
    derivation: [
      { step: "Replace the residual near the current estimate by its tangent.",
        eq: String.raw`F(x_k + \Delta x) \approx F(x_k) + F'(x_k)\,\Delta x` },
      { step: "Set the tangent to zero and solve for the correction.",
        eq: String.raw`F(x_k) + F'(x_k)\,\Delta x_k = 0 \;\Rightarrow\; \Delta x_k = -\frac{F(x_k)}{F'(x_k)}` },
    ],
    note: "The estimate that starts the routine is chosen by the routine (a weighted boiling point in the example); "
      + "the section on the initial estimate returns to it.",
  },
  {
    n: 3,
    title: "Fixed point and Newton, scalar and vector",
    defines: [
      { id: "fixed-point-iteration", name: "Fixed-point iteration",
        terms: ["fixed-point iteration", "fixed point iteration", "direct substitution", "successive substitution"] },
      { id: "newton-method", name: "Newton's method",
        terms: ["Newton's method", "Newton method", "Newton-Raphson", "Newton iteration", "Newton step"],
        not: ["Gauss-Newton", "quasi-Newton"] },
    ],
    body: "Two families of iteration solve every model of the branch.  A fixed-point iteration rewrites the "
      + "equations as \\(x = G(x)\\), evaluates \\(G\\) at the current estimate and takes the result as the next one: the "
      + "recycle loop is its natural form, because the units of the loop, run once from a guessed {@tear-stream|tear stream}, "
      + "return the tear stream they imply.  The residual of the loop is \\(G(x) - x\\).  Newton's method "
      + "uses the slope of the residual: for one unknown the tangent of the previous section, for \\(n\\) unknowns the linear "
      + "system \\(J\\,\\Delta x = -F\\) with the {@jacobian|Jacobian matrix} of the residuals, solved at every iteration.  The "
      + "engine runs the same flowsheet under both families: Newton on the six unknowns of the tear stream "
      + "(the vector form), and direct substitution or Wegstein's acceleration (the fixed-point forms).  The three "
      + "runs of the page print each iteration's residual norm; the counts of iterations differ widely and the "
      + "engine's log states them.",
    formula: String.raw`x_{k+1} = G(x_k) \qquad\text{and}\qquad J(x_k)\,\Delta x_k = -F(x_k), \quad x_{k+1} = x_k + \Delta x_k`,
    where: [
      { sym: "G", means: "The map from the current estimate to the next: the units of the loop evaluated once.", unit: "-" },
      { sym: "J", means: "Jacobian matrix: the slopes \\(\\partial F_i / \\partial x_j\\) of every residual with every unknown.", unit: "-" },
      { sym: "F", means: "The residual vector, \\(F = G(x) - x\\) for a loop.", unit: "-" },
    ],
    note: "A matrix of slopes is a linear-algebra object, treated in the chapter on the Jacobian system; the "
      + "line search that shortens a Newton step is treated in the chapter on relaxation.",
    leadsTo: {
      tool: "run-log",
      toolLabel: "How a run's log is read",
      stepTitle: "Newton trace of a unit",
      body: "The log of a run carries these tables; the chapter on the run log explains how each kind of line is "
        + "recognised and what the verdict lines say.",
    },
  },
  {
    n: 4,
    title: "How fast: the order of convergence",
    defines: [
      { id: "order-of-convergence", name: "Order of convergence",
        terms: ["order of convergence", "rate of convergence", "convergence rate", "quadratic convergence", "linear convergence"] },
    ],
    body: "The order of convergence is the exponent \\(p\\) in the relation between the error of one iteration and the "
      + "error of the next, \\(e_{k+1} \\approx C\\,e_k^{\\,p}\\).  With \\(p = 1\\) the error shrinks by a fixed factor \\(C\\) "
      + "per iteration, so each iteration adds a fixed number of correct digits; with \\(p = 2\\) the number of correct "
      + "digits doubles.  Three successive errors give the order without knowing the answer, since the answer "
      + "cancels in the ratio of logarithms.  Where the residual is proportional to the error near the answer, the "
      + "residuals can replace the errors.  The scalar Newton table of the bubble point gives an order near two; the "
      + "direct-substitution run of the recycle loop gives a constant ratio between successive residual norms and an order near "
      + "one.  The numbers are the page's arithmetic on the engine's tables.",
    formula: String.raw`p_k = \frac{\ln\!\left(e_{k+1}/e_k\right)}{\ln\!\left(e_k/e_{k-1}\right)}`,
    where: [
      { sym: "e_k", means: "Error of iteration \\(k\\): the distance to the answer, or the residual where it is proportional to it.", unit: "-" },
      { sym: "e_{k+1}", means: "Error of the next iteration.", unit: "-" },
      { sym: "e_{k-1}", means: "Error of the previous iteration.", unit: "-" },
      { sym: "p_k", means: "Estimate of the order of convergence from three successive iterations.", unit: "-" },
      { sym: "C", means: "Asymptotic constant: for \\(p = 1\\), the factor by which each error is multiplied.", unit: "-" },
    ],
    note: "An estimate from the first rows of a table is rougher than one from the last: the relation holds "
      + "asymptotically, near the answer.  Rows that reach the floor of the arithmetic carry no information.",
  },
  {
    n: 5,
    title: "When to stop: tolerance and what \"converged\" says",
    defines: [
      { id: "convergence-criterion", name: "Convergence criterion",
        terms: ["convergence criterion", "convergence criteria", "tolerance", "convergence tolerance"] },
    ],
    body: "A convergence criterion is the test that stops an iteration: the norm of the residual, or of the "
      + "correction, falls below a tolerance chosen by the case.  The engine's recycle loop declares a tolerance in "
      + "its solver dictionary and prints the norm that met it.  A criterion on the residual states that the equations "
      + "hold to that size; it states nothing about the quality of the equations.  A criterion on the correction "
      + "states that the iteration has stopped moving, which a slow iteration can also do far from the answer.  The "
      + "independent check is {@balance-closure|the closure of a balance}, computed from the converged streams and "
      + "not from the solver: the page reads the closure of the mass balance of the same run.  A run that exhausts its "
      + "iterations without meeting the tolerance is reported as not converged, and no balance of it is "
      + "reported.",
    formula: String.raw`\|F(x_k)\| \le \varepsilon \quad\text{or}\quad \|\Delta x_k\| \le \varepsilon\,(1 + \|x_k\|)`,
    where: [
      { sym: "\\|\\cdot\\|", means: "A norm: the size of a vector, here the two-norm.", unit: "-" },
      { sym: "\\varepsilon", means: "Tolerance of the criterion: declared by the case, with the units or the scale of the quantity tested.", unit: "-" },
    ],
    note: "A tolerance far below the floor of the arithmetic cannot be met; one far above the uncertainty of the "
      + "data stops the iteration earlier than the data would justify, and one far below it spends iterations on "
      + "digits that no measurement supports.",
  },
  {
    n: 6,
    title: "The initial estimate, and a run stopped by its iteration limit",
    body: "The initial estimate decides which answer an iteration finds, and whether it finds one.  Newton's "
      + "method converges from a start close enough to the answer, and may leave the region of validity of the "
      + "model or settle at another root from a start far away; a fixed-point iteration converges only where the map "
      + "contracts, that is where the magnitude of the slope of \\(G\\) is below one, which the chapter on "
      + "relaxation measures on a recycle loop.  Good initial estimates come "
      + "from a simpler model of the same system, from the solution of a neighbouring case, or from the last "
      + "converged state of a sequence of runs.  The page shows what the engine reports when an iteration stops "
      + "short of its tolerance, on a live copy of the recycle case whose iteration limit is one: the loop runs one "
      + "pass, the tolerance is unmet, and the engine reports a run that did not converge instead of a result.  "
      + "That run is stopped by its limit alone.",
    leadsTo: {
      tool: "relaxation",
      toolLabel: "Relaxation (the first rung of recycle numerics)",
      stepTitle: "Direct substitution and the loop gain",
      body: "That chapter measures, on engine runs, where the iteration of a recycle contracts and what a relaxation factor changes.",
    },
    note: "Reading the limit of iterations from the case is part of the study of any divergent run; the chapter on "
      + "the run log lists the lines that announce it.",
  },
  {
    n: 7,
    title: "A measurement and its uncertainty",
    defines: [
      { id: "measurement-uncertainty", name: "Measurement uncertainty",
        terms: ["measurement uncertainty", "uncertainty of a measurement", "experimental uncertainty", "stated uncertainty"] },
    ],
    body: "The uncertainty of a measurement is the half-width of the interval that the measurement supports; "
      + "every measured value comes with one.  A computed result is compared with the measurement through the difference divided by that "
      + "uncertainty, and a difference far inside the uncertainty is not a defect of the model while one several "
      + "times larger is a finding.  The same arithmetic applies in the other direction: a tolerance of the "
      + "iteration far below the uncertainty of the data adds nothing.  The page compares the engine's concentration of "
      + "undissociated boric acid in seawater at {@ph|pH} 8.2 with the value implied by a published constant, "
      + "using the tolerance the case declares for it; the fitting of models to such data and the reconciliation of "
      + "data with balances are the chapters on least squares and on data reconciliation.",
    formula: String.raw`z = \frac{y_\mathrm{model} - y_\mathrm{meas}}{u}, \qquad \delta = \frac{y_\mathrm{model} - y_\mathrm{meas}}{y_\mathrm{meas}}`,
    where: [
      { sym: "y_\\mathrm{model}", means: "The value the engine computed.", unit: "-" },
      { sym: "y_\\mathrm{meas}", means: "The measured or published value.", unit: "-" },
      { sym: "u", means: "Uncertainty of the measurement, in the units of \\(y\\), or the tolerance the case declares for the row.", unit: "-" },
      { sym: "z", means: "The difference in units of the uncertainty.", unit: "-" },
      { sym: "\\delta", means: "Relative difference.", unit: "-" },
    ],
    note: "A published value that is itself the output of a fit is an agreement test of the implementation, "
      + "not a validation of the physics; the case records which of the two a row is.",
    leadsTo: {
      tool: "least-squares",
      toolLabel: "Least squares",
      stepTitle: "Sum of squared residuals",
      body: "The chapter on least squares takes the residuals of a model against data as the quantity to be minimised, "
        + "and reads them against the scatter of the data.",
    },
  },
  {
    n: 8,
    title: "Where the subject divides",
    body: "The residual, the iteration, the order, the tolerance and the uncertainty are the same in every "
      + "chapter of the branch; each chapter adds one thing.  The table names what each adds and where it is treated.",
  },
];

/** The variants, as data: the table of step 8 and a test read the cells. */
export interface EquationsVariant {
  id: string;
  variant: string;
  changes: string;
  chapters: readonly import("./registry.js").MethodToolId[];
  where: string;
}

export const EQUATIONS_VARIANTS: readonly EquationsVariant[] = [
  { id: "relaxation", variant: "A loop that diverges: a fixed factor on the step",
    changes: "The iteration is damped, \\(x_{k+1} = x_k + w\\,(G(x_k) - x_k)\\), and the line search shortens a Newton step.",
    chapters: ["relaxation"], where: "" },
  { id: "acceleration", variant: "Acceleration of a fixed point",
    changes: "The secant slope of the loop is estimated per variable and the step is lengthened.",
    chapters: ["wegstein"], where: "" },
  { id: "tears", variant: "Which streams to cut",
    changes: "A loop of units needs one stream declared as the tear, and the choice sets the number of unknowns.",
    chapters: ["tear-streams"], where: "" },
  { id: "linear", variant: "The linear system inside every Newton step",
    changes: "The Jacobian system is solved by factorisation; its conditioning decides how far the step can be trusted.",
    chapters: ["linear-algebra-without-pain"], where: "" },
  { id: "log", variant: "Reading the tables of a run",
    changes: "Every table of this chapter is a kind of line of the log, with a marker and a verdict.",
    chapters: ["run-log"], where: "" },
  { id: "fits", variant: "Data and parameters",
    changes: "The unknowns are the parameters of a model and the residuals are the differences from the data.",
    chapters: ["least-squares", "data-reconciliation"], where: "" },
];

export const EQUATIONS_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "two-cases",
    title: "Two cases, two kinds of table",
    body: "The scalar table belongs to the bubble-point routine and the vector table to the flowsheet's tear loop; "
      + "their columns differ, and each is read under the header the engine prints.  The three solver runs of the "
      + "recycle case are runs of one flowsheet with one dictionary word changed.",
  },
  {
    id: "order-three-points",
    title: "An order from three points",
    body: "The order of convergence of the page is an estimate from three printed values.  The recycle residual "
      + "of Newton has two printed rows and one verdict value, so its estimate is rough; the scalar table gives "
      + "three estimates that settle.",
  },
  {
    id: "residual-scale",
    title: "A residual depends on its scale",
    body: "A tolerance on a residual is a statement in the units of that residual.  The relative residual of the "
      + "recycle loop divides by a scale chosen by the engine; the page quotes the numbers the engine prints.",
  },
  {
    id: "in-sample",
    title: "A published value may be an output of a fit",
    body: "The comparison of Example 7 uses a constant published from measurements; the other rows of the same case "
      + "are the outputs of the paper's own model.  The anchor rows record which is which, and a row from a model "
      + "tests the implementation only.",
  },
  {
    id: "one-run",
    title: "One run of each case",
    body: "Each table is one run of one case.  The iteration counts belong to the run; the statements of the "
      + "chapter hold for any model that is solved by iteration.",
  },
];

// ---- the problems: new states, the worked solution apart from the statement ----

export const EQUATIONS_PROBLEM = {
  /** problem 1: Newton on a cubic */
  cubic: { a: 2, b: 5, x0: 2 },
  /** problem 2: a fixed-point iteration */
  fixed: { x0: 1, tol: 1e-6 },
  /** problem 3: a measurement against a model, and the tolerance of the iteration */
  meas: { Pmeas: 101.3, u: 0.5, Pmodel: 100.2, slope: 3.6, tolT: 1e-6 },
} as const;

export interface EquationsProblem { n: number; title: string; statement: string }

const P = EQUATIONS_PROBLEM;
export const EQUATIONS_PROBLEMS: readonly EquationsProblem[] = [
  {
    n: 1, title: "Three Newton steps by hand",
    statement: `The residual \\(F(x) = x^3 - ${P.cubic.a}x - ${P.cubic.b}\\) vanishes at one real value of \\(x\\).  Starting from `
      + `\\(x_0 = ${P.cubic.x0}\\), take three Newton steps and tabulate the estimate, the residual and the correction.  `
      + "Estimate the order of convergence from the errors of the successive estimates, taking the converged root as the answer, and state the number of correct digits gained "
      + "by each step.",
  },
  {
    n: 2, title: "A fixed point and its rate",
    statement: `The equation \\(x = \\cos x\\) is solved by direct substitution from \\(x_0 = ${P.fixed.x0}\\).  Calculate the factor by `
      + `which the error shrinks per iteration from the slope of the map at the answer, predict the number of `
      + `iterations needed to reach an error below ${P.fixed.tol}, and compare it with the count of the iteration.`,
  },
  {
    n: 3, title: "A model against a measurement, and a tolerance",
    statement: `A measured vapour pressure of ${P.meas.Pmeas} kPa carries an uncertainty of ${P.meas.u} kPa.  A model gives `
      + `${P.meas.Pmodel} kPa at the measured temperature, and its slope is ${P.meas.slope} kPa/K.  Calculate the difference in units of the `
      + "uncertainty, the temperature error that corresponds to the uncertainty of the pressure, and compare the "
      + `tolerance of ${P.meas.tolT} K asked of the iteration with it.`,
  },
];
