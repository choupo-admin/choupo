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
  interiorPointLesson -- the text of "How does an interior-point method find
  the minimum?" (the optimizer of src/solver/ip/, used by the Gibbs reactor's
  `model interiorPoint;` and by the process optimiser's `method interiorPoint;`).

  THE CHAPTER (C535, handbook form): eight sections, each titled by its
  quantity or method: the barrier problem, the barrier parameter and the step
  length, the filter, the restoration phase, the inertia of the step system, the
  multipliers of the Gibbs reactor, the mixture without a barrier, and the
  published test optima.  The one relation the chapter rests on is derived in
  the first section: at a barrier minimiser the product of each slack and its
  multiplier equals the barrier parameter.

  WHERE EVERY NUMBER CAME FROM.  Every number is a RECORDED engine run, written
  by bin/curate/interior_point_edutool_table.py to
  gui/src/case/interiorPointRecorded.json: the live trace of the
  Hock-Schittkowski test binary (test/interior_point_hs.cpp, `--iterates` for
  the path in x) and the Gibbs reactor of tutorials/steady/gibbs/
  gibbs14_interior_point with its ipLog.csv; the finishing-correction table is
  the gate check_gibbs_interior_point's own `--table`.  The chapter does plain
  arithmetic on them only where it says so (a distance to a wall, a quotient, a
  maximum, a corner of the filter).  The test binary is not in the browser's
  bundle, so the traces are recorded, not live.

  WHAT THE TRACE DOES NOT HOLD: the line search's REJECTED trials.  A row
  records the accepted trial and `ls`, how many trials it took.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import recorded from "../../case/interiorPointRecorded.json";

// ---- the recorded runs, typed ------------------------------------------------

export interface IPEvent { kind: string; text?: string; dw?: number; dc?: number; got?: number[]; wanted?: number[] }
export interface IPRow {
  it: number; mu: number; phi: number; theta: number; infDu: number; compl: number; dx: number;
  dw: number; dc: number; inertia: number[]; aPr: number; aDu: number; ls: number; type: string;
  filter: number; events: IPEvent[];
}
export interface IPRun {
  rows: IPRow[]; start: number[] | null; path: number[][]; x: number[] | null;
  iterations?: number; inertiaCorrections?: number; restorations?: number; factorisations?: number;
  activeBound?: { variable: string; at: number; z: number };
  f?: number; fStar?: number;
}
export interface R1Row {
  case: string; variant: string; amount: number; species: string; pi: number; bridge: number;
  dT: number; it: number; polish: number;
}

const hs = recorded.hs as unknown as Record<string, IPRun>;
export const HS21: IPRun = hs["HS21"] as IPRun;
export const WB2000: IPRun = hs["WB2000"] as IPRun;
export const HS6: IPRun = hs["HS6"] as IPRun;
export const HS7: IPRun = hs["HS7"] as IPRun;
export const HS38: IPRun = hs["HS38"] as IPRun;
export const HS116 = recorded.hs116;
export const GIBBS = recorded.gibbs14 as unknown as {
  iterations: Record<string, number>[]; bridge: Record<string, number>;
  amounts: Record<string, number>; polish: Record<string, number>; kpis: Record<string, number>;
};
/** lambda_H of the recorded gibbs14 run, as the problem prints it (one home: the JSON). */
const LAMBDA_H_TXT = GIBBS.bridge.lambda_H!.toFixed(3);
export const R1_ROWS = (recorded.r1 as unknown as { rows: R1Row[] }).rows;
export const PROVENANCE = recorded.provenance;

// ---- the page's plain arithmetic on the recorded numbers ---------------------

/** The points of the path: iterate 0 (the start the run pushed inside its walls) then one per row. */
export function iterates(run: IPRun): number[][] {
  return [run.start ?? [], ...run.path];
}

/** HS21's wall is x1 >= 2; the distance of every iterate from it (page arithmetic: x1 - 2). */
export function wallDistances(run: IPRun): number[] {
  const wall = run.activeBound?.at ?? 0;
  return iterates(run).map((p) => (p[0] ?? 0) - wall);
}

/** The cushion's push at the last row: mu divided by the distance (page arithmetic). */
export function lastPush(run: IPRun): number {
  const d = wallDistances(run);
  const last = run.rows[run.rows.length - 1];
  return (last?.mu ?? 0) / (d[d.length - 1] ?? 1);
}

/** Rows where the run changed mu: the distinct mu values, in order. */
export function muLadder(run: IPRun): number[] {
  const out: number[] = [];
  for (const r of run.rows) if (out.length === 0 || out[out.length - 1] !== r.mu) out.push(r.mu);
  return out;
}

/** Page arithmetic: a filter corner is the iterate, a hair down and left (the two filter margins gamma_theta and gamma_phi of IPParameters.H). */
export const GAMMA = 1.0e-5;
export function corner(theta: number, phi: number): [number, number] {
  return [(1 - GAMMA) * theta, phi - GAMMA * theta];
}

/** The Algorithm IC attempts of a run: per iteration, the stiffness tried and the count it got. */
export function attemptRows(run: IPRun): { it: number; attempts: IPEvent[]; settled: number }[] {
  return run.rows
    .filter((r) => r.events.some((e) => e.kind === "attempt"))
    .map((r) => ({ it: r.it, attempts: r.events.filter((e) => e.kind === "attempt"), settled: r.dw }));
}

/** The largest stiffness any iteration of the run settled on. */
export function largestDw(run: IPRun): number {
  return Math.max(...run.rows.map((r) => r.dw));
}

/** The finishing correction of one barrier variant (page arithmetic over the recorded rows):
 *  how many rows, how many are within the gate's 1e-6, the largest, and the rows above it. */
export function r1Summary(variant: string): { n: number; within: number; max: number; above: string[] } {
  const rows = R1_ROWS.filter((r) => r.variant === variant);
  return {
    n: rows.length,
    within: rows.filter((r) => r.polish <= 1e-6).length,
    max: Math.max(...rows.map((r) => r.polish)),
    above: rows.filter((r) => r.polish > 1e-6).map((r) => r.case),
  };
}

/** The case name without the variant tag. */
export const r1Case = (r: R1Row): string => r.case.replace(" [everyAmount]", "");

/** The barrier-parameter updates of a run, read from its trace events ("mu 1.000e-01 -> 2.000e-02 by (7): ..."). */
export function muUpdates(run: IPRun): { it: number; from: number; to: number }[] {
  const out: { it: number; from: number; to: number }[] = [];
  for (const r of run.rows)
    for (const e of r.events) {
      const m = /^mu ([0-9.e+-]+) -> ([0-9.e+-]+) by/.exec(e.text ?? "");
      if (m) out.push({ it: r.it, from: Number(m[1]), to: Number(m[2]) });
    }
  return out;
}

/** The monotone rule of the engine at mu (page arithmetic): min(kappa_mu mu, mu^theta_mu), floored at tol / 10. */
export function muRule(mu: number): { value: number; term: "linear" | "power" } {
  const lin = 0.2 * mu, pow = mu ** 1.5;
  return { value: Math.max(1.0e-9, Math.min(lin, pow)), term: lin < pow ? "linear" : "power" };
}

export const sci = (x: number): string => (x === 0 ? "0" : x.toExponential(1));

// ---- the chapter ------------------------------------------------------------

/** The chapter's opening paragraph: its summary. */
export const IP_OPENING = "An interior-point method solves a nonlinear programme, a minimum of \\(f(x)\\) under equalities "
  + "\\(c(x) = 0\\) and bounds, by solving a sequence of barrier problems in which each bound \\(s \\ge 0\\) is replaced by "
  + "the term \\(-\\mu \\ln s\\) added to f.  Every iterate stays strictly inside the bounds; the barrier "
  + "parameter \\(\\mu\\) is lowered stage by stage, superlinearly near the end, and the iterates approach the "
  + "bound at the rate \\(s \\approx \\mu / z\\), with \\(z\\) the multiplier of the bound.  A filter of "
  + "(constraint violation, barrier objective) pairs accepts or turns down each trial step; a restoration phase "
  + "reduces the violation alone when no step is acceptable; a count of the signs of the step system's "
  + "eigenvalues, with a stiffness added to the curvature until the count is the required one, keeps every "
  + "step a descent direction.  In the Gibbs reactor the multipliers of the atom balances are the element "
  + "potentials with the opposite sign.  Every number is a recorded run of the engine.";

export const IPM_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Barrier problem and central path",
    body: "The problem is: minimise f(x) subject to c(x) = 0 and to bounds, each bound written as a slack "
      + "\\(s_i = g_i(x) \\ge 0\\).  The barrier problem replaces the inequalities by a logarithmic term that tends to "
      + "infinity at the bound, so that a minimiser of the barrier objective \\(\\varphi_{\\mu}\\) lies strictly "
      + "inside.  Stationarity of \\(\\varphi_{\\mu}\\) defines the multiplier \\(z_i = \\mu / s_i\\) of each bound, "
      + "and the whole family of barrier minimisers, one for each \\(\\mu > 0\\), is the central path.  The relation "
      + "\\(s_i z_i = \\mu\\) is the perturbed complementarity of the original problem, which at \\(\\mu = 0\\) is "
      + "\\(s_i z_i = 0\\): the bound is active (\\(s_i = 0\\)) or its multiplier vanishes.  For a convex problem "
      + "with m bounds the barrier minimiser is within \\(m\\mu\\) of the optimal value (Boyd and Vandenberghe, "
      + "section 11.2.2; Nocedal and Wright, chapter 19).  "
      + "Example 1 is HS21 of the Hock-Schittkowski collection: minimise \\(0.01\\,x_1^2 + x_2^2 - 100\\) with "
      + "\\(x_1 \\ge 2\\) and \\(10 x_1 - x_2 \\ge 10\\), whose answer \\(x = (2, 0)\\) lies on the bound "
      + "\\(x_1 = 2\\).  On the line \\(x_2 = 0\\) the barrier {@stationarity-condition|stationarity condition} is "
      + "\\(0.02\\,x_1 = \\mu / (x_1 - 2)\\), that is \\(s^2 + 2 s - 50 \\mu = 0\\) for \\(s = x_1 - 2\\), with the "
      + "root \\(s = \\sqrt{1 + 50 \\mu} - 1 \\approx 25 \\mu\\) for small \\(\\mu\\).  At the answer the multiplier "
      + "is the slope of f, \\(z = 0.02 \\cdot 2 = 0.04\\), and \\(s = \\mu / z = 25 \\mu\\) is the same statement.",
    formula: String.raw`\varphi_{\mu}(x) = f(x) - \mu \sum_{i} \ln s_i, \qquad s_i = g_i(x) > 0`,
    where: [
      { sym: "z_{i}", means: "the multiplier of bound i (its dual variable)", unit: "-" },
      { sym: "s", means: "the slack of the active bound of HS21 at the barrier minimiser", unit: "-" },
      { sym: "\\varphi_{\\mu}", means: "the barrier objective, the quantity a stage of the method lowers (column phi_mu of the trace)" },
      { sym: "x", means: "the unknowns of the problem" },
      { sym: "f", means: "the objective of the original problem" },
      { sym: "\\mu", means: "the barrier parameter, positive; it starts at 0.1 and is lowered stage by stage", unit: "same unit as f" },
      { sym: "\\sum", means: "sum over the bounds" },
      { sym: "\\ln", means: "the natural logarithm: it tends to minus infinity as its argument tends to zero, so the term tends to plus infinity at the bound" },
      { sym: "s_i", means: "the slack of bound i, its distance from the bound: \\(g_i(x)\\), kept positive", unit: "same unit as x" },
      { sym: "g_i", means: "the function whose positivity is bound i (for the bound \\(x_1 \\ge 2\\), \\(g = x_1 - 2\\))" },
    ],
    derivation: [
      { step: "Stationarity of the barrier objective in x, for a problem with only the bounds \\(g_i(x) \\ge 0\\)", eq: String.raw`\nabla f(x) - \mu \sum_{i} \frac{1}{s_i}\,\nabla g_i(x) = 0` },
      { step: "Defining the multiplier of bound i as \\(z_i = \\mu / s_i\\) turns it into the stationarity condition of the Lagrangian, and gives the perturbed complementarity", eq: String.raw`\nabla f(x) - \sum_{i} z_i\,\nabla g_i(x) = 0, \qquad s_i\, z_i = \mu` },
      { step: "On the HS21 line x2 = 0 the single bound has \\(\\nabla g = 1\\), \\(f' = 0.02\\,x_1\\), and \\(x_1 = 2 + s\\)", eq: String.raw`0.02\,(2 + s)\,s = \mu \;\Rightarrow\; s = \sqrt{1 + 50\mu} - 1` },
    ],
    note: "In the engine: the barrier objective is the column phi_mu of the trace (IPTrace.H in src/solver/ip/), the multiplier of the bound is printed as z, and the run's {@convergence-criterion|tolerance} is tol = 1e-8 (IPParameters.H).",
  },
  {
    n: 2,
    title: "Barrier parameter and step length",
    body: "The method holds \\(\\mu\\) fixed until the barrier problem is solved to a tolerance proportional to \\(\\mu\\), "
      + "then lowers it.  The monotone rule of Wächter and Biegler (eq. 7 of the preprint) takes the smaller of a "
      + "linear decrease and a superlinear one, with a floor of one tenth of the overall tolerance.  The two terms "
      + "are equal at \\(\\mu = \\kappa_{\\mu}^{1/(\\theta_{\\mu}-1)} = 0.2^{2} = 0.04\\): above it the linear term is "
      + "the smaller, below it the power.  The sequence therefore decreases by a factor of five at first and then "
      + "with exponent 1.5, which is the reason for the fast final stages.  Within a stage the step length is "
      + "limited by the fraction-to-the-boundary rule (eq. 15): the slack of the trial point may not fall below "
      + "\\((1 - \\tau)\\) of its present value, with \\(\\tau = \\max(\\tau_{\\min}, 1 - \\mu)\\).  For a slack "
      + "\\(s\\) and a direction \\(d_s < 0\\) the longest admissible step is \\(\\alpha_{\\max} = \\tau\\,s / (-d_s)\\).",
    formula: String.raw`\mu_{j+1} = \max\left\{ \frac{\varepsilon_{\mathrm{tol}}}{10},\ \min\left\{ \kappa_{\mu}\,\mu_{j},\ \mu_{j}^{\theta_{\mu}} \right\} \right\}`,
    where: [
      { sym: "\\mu_{j+1}", means: "the barrier parameter after the j-th reduction", unit: "same unit as f" },
      { sym: "\\mu_{j}", means: "the barrier parameter of stage j", unit: "same unit as f" },
      { sym: "\\varepsilon_{\\mathrm{tol}}", means: "the overall tolerance of the run, 1e-8" },
      { sym: "\\kappa_{\\mu}", means: "the linear decrease factor, 0.2" },
      { sym: "\\theta_{\\mu}", means: "the superlinear exponent, 1.5" },
      { sym: "\\tau", means: "the fraction-to-the-boundary parameter, \\(\\max(0.99,\\ 1-\\mu)\\)" },
      { sym: "\\tau_{\\min}", means: "the least value of \\(\\tau\\), 0.99" },
      { sym: "d_s", means: "the change of the slack along the step direction", unit: "same unit as s" },
      { sym: "\\alpha_{\\max}", means: "the longest step length that keeps the slack positive by the margin" },
      { sym: "s", means: "the slack of the bound", unit: "same unit as x" },
    ],
    note: "In the engine: MonotoneBarrierUpdate::next in BarrierUpdate.cpp (the floor is tol/10); the limit on the primal step is AlgorithmA::fractionToBoundaryPrimal in InteriorPoint.cpp; the constants are in IPParameters.H and printed in the run's header.",
  },
  {
    n: 3,
    title: "Filter acceptance",
    body: "A step can reduce the constraint violation \\(\\theta(x) = \\lVert c(x) \\rVert_1\\), reduce the barrier "
      + "objective \\(\\varphi_{\\mu}\\), both or neither.  The filter replaces a merit function that would weigh "
      + "the two: it stores pairs \\((\\theta, \\varphi)\\) of earlier iterates and turns down a trial point that is "
      + "no better than a stored pair in both measures.  A trial point is also required to improve on the current "
      + "iterate by a margin, \\(\\theta_{\\mathrm{trial}} \\le (1 - \\gamma_{\\theta})\\,\\theta_k\\) or "
      + "\\(\\varphi_{\\mathrm{trial}} \\le \\varphi_k - \\gamma_{\\varphi}\\,\\theta_k\\) (eq. 18 of the preprint).  "
      + "When the step is a descent step for \\(\\varphi_{\\mu}\\) that is long enough, "
      + "\\(\\alpha\\,(-\\nabla\\varphi_{\\mu}^{\\mathsf T} d)^{s_{\\varphi}} > \\delta\\,\\theta_k^{s_{\\theta}}\\) "
      + "(eq. 19), the Armijo decrease condition (eq. 20) is required and the filter is left unchanged; otherwise "
      + "the accepted point enters the filter as the corner below.  The filter is reset to the region "
      + "\\(\\theta \\ge \\theta_{\\max}\\) whenever \\(\\mu\\) is lowered, because \\(\\varphi_{\\mu}\\) is a different "
      + "function at the new \\(\\mu\\).  The engine differs from the preprint in two respects: the corner "
      + "is built from \\(\\varphi_{\\mu}\\) where the preprint's eq. (22) prints f, and the Armijo test carries an "
      + "allowance of \\(10\\,\\varepsilon_{\\mathrm{mach}} \\lvert\\varphi\\rvert\\), the round-off of \\(\\varphi\\) itself "
      + "(a Gibbs problem at 1800 K, with \\(\\lvert\\varphi\\rvert \\approx 10^{2}\\), has decreases of order 1e-16).",
    formula: String.raw`\big(\theta_{c},\ \varphi_{c}\big) = \big((1-\gamma_{\theta})\,\theta_{k},\ \ \varphi_{k} - \gamma_{\varphi}\,\theta_{k}\big)`,
    where: [
      { sym: "\\theta_{c}", means: "the constraint violation of the stored corner" },
      { sym: "\\varphi_{c}", means: "the barrier objective of the stored corner" },
      { sym: "\\gamma_{\\theta}", means: "the margin on the violation, 1e-5" },
      { sym: "\\theta_{k}", means: "the constraint violation of the current iterate, the one-norm of the equality {@residual|residuals}" },
      { sym: "\\gamma_{\\varphi}", means: "the margin on the barrier objective, 1e-5" },
      { sym: "\\varphi_{k}", means: "the barrier objective of the current iterate" },
    ],
    note: "In the engine: FilterGlobalization::augment, ::switching and ::test in Globalization.cpp; the constants gamma_theta, gamma_phi, delta, s_theta, s_phi are in IPParameters.H.  The trace holds the accepted trial of each iteration and the number of trials (ls); the rejected trials are not recorded.",
  },
  {
    n: 4,
    title: "Restoration phase",
    body: "When the line search cannot find an acceptable step, even the smallest one allowed (eq. 23), the "
      + "method stops reducing \\(\\varphi_{\\mu}\\) and reduces the violation \\(\\theta\\) alone, from the point "
      + "\\(x_R\\) where it stopped.  The restoration problem minimises the weighted sum of the violations "
      + "\\(p\\) and \\(n\\) of the equalities plus a proximity term that keeps the point near \\(x_R\\); the engine "
      + "solves it by the same method, with \\(\\rho = 1000\\) and \\(\\zeta = \\sqrt{\\mu}\\).  The phase ends at "
      + "the first point whose violation is a fraction \\(\\kappa_R = 0.9\\) of that of \\(x_R\\) and that the "
      + "filter accepts; the main iteration then resumes from it.  A restoration call at a point that is already "
      + "feasible (\\(\\theta \\le\\) tol) is reported as a failure, because no step then reduces "
      + "\\(\\varphi_{\\mu}\\).  The effect is read from the trace of WB2000, a three-variable problem of the "
      + "collection that needs restoration (Example 3).",
    formula: String.raw`\min_{x,\,p,\,n}\ \rho \sum_{j}(p_{j} + n_{j}) + \frac{\zeta}{2}\,\lVert D_{R}\,(x - x_{R})\rVert_{2}^{2} \quad \text{s.t.}\quad c(x) + p - n = 0,\ \ p, n \ge 0`,
    where: [
      { sym: "p_{j}", means: "the positive part of the violation of constraint j", unit: "-" },
      { sym: "n_{j}", means: "the negative part of the violation of constraint j", unit: "-" },
      { sym: "x", means: "the unknowns, as in the barrier problem" },
      { sym: "p", means: "the positive part of the residual of each equality" },
      { sym: "n", means: "the negative part of the residual of each equality" },
      { sym: "\\rho", means: "the weight of the violation, 1000" },
      { sym: "\\sum", means: "sum over the equalities" },
      { sym: "\\zeta", means: "the weight of the proximity term, \\(\\sqrt{\\mu}\\)" },
      { sym: "D_{R}", means: "a diagonal scaling of the unknowns" },
      { sym: "x_{R}", means: "the point where the restoration phase was entered" },
      { sym: "c", means: "the residuals of the equality constraints" },
    ],
    note: "In the engine: Restoration.cpp (the objective is RestorationProblem::value, with rho and zeta as above); the entry is InteriorPoint.cpp, where the trace prints \"restoration entered\" with the reason; kappaResto is in IPParameters.H.",
  },
  {
    n: 5,
    title: "Inertia of the step system and the stiffness correction",
    body: "A {@newton-method|Newton step} for the barrier problem solves a symmetric indefinite system whose matrix has the "
      + "curvature \\(H = W + \\Sigma\\) of the barrier objective in the upper left block and the {@jacobian|Jacobian} of the "
      + "n unknowns' m equalities beside it.  The step is a descent direction for \\(\\varphi_{\\mu}\\) when the "
      + "curvature is positive on the null space of the Jacobian, and that is equivalent to the matrix having "
      + "exactly n positive, m negative and no zero eigenvalues: its inertia is (n, m, 0) (Nocedal and Wright, "
      + "chapter 16, on the direct solution of the KKT system, and chapter 19).  The factorisation \\(LDL^{\\mathsf T}\\) "
      + "yields the count at no extra cost, by Sylvester's law of inertia.  When the count is wrong, Algorithm IC "
      + "(section 3.1 of the preprint) adds the stiffness \\(\\delta_w\\) to the curvature and refactors.  The "
      + "first trial is \\(\\delta_w = 0\\).  If it fails and no stiffness was needed at the previous iteration, "
      + "the next trial is \\(\\bar\\delta_{w0} = 10^{-4}\\), then each failure multiplies \\(\\delta_w\\) by "
      + "\\(\\bar\\kappa_{w}^{+} = 100\\); if a stiffness was needed before, the first trial is "
      + "\\(\\kappa_{w}^{-} = 1/3\\) of the last one and the growth factor is \\(\\kappa_{w}^{+} = 8\\).  "
      + "Example 4 shows the ladder 0, 1e-4, 1e-2, 1 on HS6.  For a feasible point (\\(A d = 0\\)) the first block "
      + "row gives \\(d^{\\mathsf T} H_{\\mathrm{used}}\\, d = -\\nabla\\varphi_{\\mu}^{\\mathsf T} d\\), so "
      + "positive curvature on the null space is the condition for the step to descend.",
    formula: String.raw`H_{\mathrm{used}} = H + \delta_{w}\, I, \qquad \text{required inertia } (n,\ m,\ 0)`,
    where: [
      { sym: "d", means: "the search direction", unit: "-" },
      { sym: "A", means: "the Jacobian of the equality constraints", unit: "-" },
      { sym: "\\lambda", means: "the multipliers of the equality constraints (λ⁺ the new estimate)", unit: "-" },
      { sym: "H_{\\mathrm{used}}", means: "the curvature the step is computed from" },
      { sym: "H", means: "the second derivatives of the barrier objective with the multipliers' contribution, \\(W + \\Sigma\\)" },
      { sym: "\\delta_{w}", means: "the stiffness added: zero when the inertia is already right, otherwise a ladder of growing trials" },
      { sym: "I", means: "the identity matrix" },
      { sym: "n", means: "the number of unknowns, the required count of positive eigenvalues" },
      { sym: "m", means: "the number of equalities, the required count of negative eigenvalues" },
    ],
    derivation: [
      { step: "The step d with multiplier \\(\\lambda^{+}\\) satisfies, in its first block row, \\(H_{\\mathrm{used}}\\,d + A^{\\mathsf T}\\lambda^{+} = -\\nabla\\varphi_{\\mu}\\), and in its second \\(A\\,d = 0\\) at a feasible point", eq: String.raw`H_{\mathrm{used}}\,d + A^{\mathsf T}\lambda^{+} = -\nabla\varphi_{\mu}, \qquad A\,d = 0` },
      { step: "Multiplying the first row by \\(d^{\\mathsf T}\\) and using \\(A\\,d = 0\\)", eq: String.raw`\nabla\varphi_{\mu}^{\mathsf T} d = -\,d^{\mathsf T} H_{\mathrm{used}}\, d < 0 \ \text{ when } H_{\mathrm{used}} \text{ is positive on } \{d : A d = 0\}` },
    ],
    note: "In the engine: the factorisation and its count are DenseLDLT::factor in DenseLDLT.cpp; the ladder is Algorithm IC in InertiaCorrection.cpp, which prints each failed try as an event (\"inertia ... wanted ...\"); the constants are in IPParameters.H.  The matrix algebra is the subject of the chapter on linear algebra.",
  },
  {
    n: 6,
    title: "Multipliers and element potentials of the Gibbs reactor",
    body: "In the Gibbs reactor the unknowns are the species amounts \\(n_i\\), the equalities are the element "
      + "balances \\(\\sum_i a_{ei} n_i = b_e\\), and the objective is the {@gibbs-energy|Gibbs energy}.  The Lagrangian condition for "
      + "species i, in units of RT, is \\(\\mu_i / RT + \\sum_e \\lambda_e a_{ei} = 0\\) in the optimiser's sign "
      + "convention.  The element-potential method writes the same condition as \\(\\mu_i / RT = \\sum_e \\pi_e a_{ei}\\), "
      + "so the multiplier of an {@element-balance|element balance} is the element potential with the opposite sign.  The interior-point "
      + "run therefore delivers the element potentials as a by-product, and the engine uses \\(-\\lambda\\) as the "
      + "start of the finishing Newton step of the element-potential method.  Example 5 gives the iteration log of the "
      + "gibbs14 run (CO + 3 H2O at 350 K and 1 bar, `model interiorPoint;`) and the two sets of values.  The "
      + "potentials are in the optimiser's scaled units, not in J/mol.",
    formula: String.raw`\pi_{e} = -\lambda_{e}`,
    where: [
      { sym: "n_{i}", means: "the amount of species i", unit: "mol/s" },
      { sym: "\\mu_{i}", means: "the {@chemical-potential|chemical potential} of species i", unit: "J/mol" },
      { sym: "R", means: "the gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "the temperature", unit: "K" },
      { sym: "a_{ei}", means: "the number of atoms of element e in species i", unit: "-" },
      { sym: "b_{e}", means: "the amount of element e in the feed", unit: "mol/s" },
      { sym: "\\pi_{e}", means: "the element potential of element e: the change of the scaled Gibbs energy at the minimum per additional atom of e" },
      { sym: "\\lambda_{e}", means: "the multiplier of the atom balance of element e, in the optimiser's sign convention" },
      { sym: "e", means: "an element of the reactor: C, H or O in gibbs14" },
    ],
    derivation: [
      { step: "Minimise the scaled Gibbs energy under the element balances", eq: String.raw`\min_{n}\ \sum_{i} n_{i}\,\frac{\mu_{i}}{RT} \quad \text{s.t.}\quad \sum_{i} a_{ei}\, n_{i} = b_{e}` },
      { step: "Stationarity in \\(n_i\\), the multiplier \\(\\lambda_e\\) entering with the optimiser's sign", eq: String.raw`\frac{\mu_{i}}{RT} + \sum_{e}\lambda_{e}\, a_{ei} = 0 \;\Rightarrow\; \frac{\mu_{i}}{RT} = \sum_{e}\pi_{e}\, a_{ei}, \quad \pi_{e} = -\lambda_{e}` },
    ],
    note: "In the engine: InteriorPointGibbs.cpp forms piIP = -lambda (the line marked THE BRIDGE) and the case's `interiorPoint { log ipLog.csv; }` writes the iteration table; Theory Guide, 'The interior-point method: model interiorPoint'.",
  },
  {
    n: 7,
    title: "Mixtures: where no barrier is placed",
    body: "A barrier is needed only on an amount that nothing else keeps positive.  In an ideal mixture the "
      + "chemical potential of species i contains \\(RT \\ln (n_i / N)\\), whose slope with respect to \\(n_i\\) "
      + "is unbounded below as \\(n_i \\to 0\\): a species that can be formed lowers the Gibbs energy ever more "
      + "steeply as its amount tends to zero, so the minimum has every present species at a positive amount and "
      + "the mixture supplies its own barrier.  A phase that can disappear (the liquid water of gibbs14) lacks "
      + "such a term at zero amount and receives the barrier.  The default `barrier condensedPhases` therefore places "
      + "the barrier on the condensed phase only and keeps the gas amounts positive by the step rule (guard only).  "
      + "The option `everyAmount` places it on every amount and then needs the element-potential finishing step.  "
      + "With a barrier on species i the stationarity condition holds with the extra force \\(\\mu_b / n_i\\) "
      + "(scaled amounts), so the amount found is off by a relative amount of about \\(\\mu_b / n_i\\) when "
      + "\\(n_i \\gg \\mu_b\\) and of order one or more when \\(n_i\\) is smaller than \\(\\mu_b\\): a trace species is "
      + "wrong by the barrier parameter's own size.  Example 6 tabulates the size of the finishing correction for the "
      + "recorded solves.",
    formula: String.raw`\frac{\partial}{\partial n_{i}} \sum_{k} n_{k}\ln\frac{n_{k}}{N} = \ln\frac{n_{i}}{N}`,
    where: [
      { sym: "F", means: "the mixing part of the reduced Gibbs energy, the sum of n_k ln(n_k/N) over the species", unit: "mol/s" },
      { sym: "n_{i}", means: "the amount of species i in the phase", unit: "mol/s" },
      { sym: "n_{k}", means: "the amount of species k in the phase", unit: "mol/s" },
      { sym: "N", means: "the total amount of the phase, \\(\\sum_k n_k\\)", unit: "mol/s" },
      { sym: "\\ln", means: "the natural logarithm, tending to minus infinity as the mole fraction tends to zero" },
    ],
    derivation: [
      { step: "With \\(F = \\sum_k n_k \\ln n_k - N \\ln N\\) and \\(\\partial N / \\partial n_i = 1\\)", eq: String.raw`\frac{\partial F}{\partial n_{i}} = (\ln n_{i} + 1) - (\ln N + 1) = \ln\frac{n_{i}}{N}` },
    ],
    note: "In the engine: the choice is the word barrier of the case's interiorPoint block, read in InteriorPointGibbs.cpp (default condensedPhases); GibbsNLP::isGuardOnly marks the gas amounts that carry a guard and no barrier.",
  },
  {
    n: 8,
    title: "Published test optima",
    body: "The engine's optimiser is checked against the Hock-Schittkowski collection of test problems "
      + "(test/interior_point_hs.cpp), each of which lists a known optimum.  The listed value of HS116 is "
      + "97.5884089805; the engine ends at 97.5875096, which is lower, and the listed point lies strictly inside "
      + "every {@active-constraint|active constraint} by about two parts in ten million, so it is feasible but not the minimum of the "
      + "problem as stated.  A tabulated optimum is a claim about a problem as transcribed, and a method is held to the "
      + "constraints and the tolerance of the problem as written; the Theory Guide, 'What was measured: the Hock-Schittkowski set', records "
      + "how the transcription was checked line by line.  Example 7 sets the recorded value of the engine beside the "
      + "listed one, and beside the listed optima of HS21 and WB2000.",
    note: "In the engine: test/interior_point_hs.cpp compares with 97.5875096, the rule stated in its HS116 comment.",
  },
];

/** Section ids of the chapter, in the order of the steps. */
export const IP_STEP_IDS: Readonly<Record<number, string>> = {
  1: "barrier", 2: "barrier-update", 3: "filter", 4: "restoration", 5: "inertia", 6: "gibbs", 7: "mixture", 8: "published",
};

export const IP_LIMITS: readonly LessonLimit[] = [
  { id: "recorded", title: "Recorded runs",
    body: "The traces are recorded from native runs of a test program (which is not in the browser's bundle); the level curves, the distances to the bound, the corners of the filter and the maxima are arithmetic on those numbers, and are marked so." },
  { id: "rejected-trials", title: "Accepted trials only",
    body: "The trace holds the accepted trial of each iteration and the number of trials the line search needed (ls); rejected trials are absent from the record, so the filter figure shows the accepted sequence and the corners it left." },
  { id: "small-problems", title: "Test problems of two and three unknowns",
    body: "The path and the filter are drawn on two problems of the collection and the Gibbs reactor on one case with four species.  A flowsheet problem follows the same steps with many more unknowns." },
  { id: "dense", title: "Dense linear algebra, monotone barrier",
    body: "The engine's interior point uses dense matrices and the monotone rule for the barrier parameter; it lacks the second-order correction and the adaptive barrier rule of the reference implementation of Wächter and Biegler." },
  { id: "sources", title: "Sources and numbering",
    body: "Equation numbers of Wächter and Biegler are those of the 2004 preprint that the engine's source cites; the journal's numbering is unchecked.  Boyd and Vandenberghe and Nocedal and Wright are cited by chapter and section." },
];

// ---- the claims about Choupo, read back by the test -------------------------

/** Every file:line the page names, with a fragment that line must contain. */
export const CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/solver/ip/IPTrace.H", line: 40, contains: "phi_mu   barrier objective" },
  { file: "src/solver/ip/BarrierUpdate.cpp", line: 47, contains: "std::pow(mu, p_.thetaMu)" },
  { file: "src/solver/ip/Globalization.cpp", line: 63, contains: "corners_.emplace_back((1.0 - p_.gammaTheta) * theta" },
  { file: "src/solver/ip/IPParameters.H", line: 68, contains: "scalar gammaTheta" },
  { file: "src/solver/ip/IPParameters.H", line: 69, contains: "scalar gammaPhi" },
  { file: "src/solver/ip/InteriorPoint.cpp", line: 524, contains: 'trace_.event("restoration entered: "' },
  { file: "src/solver/ip/DenseLDLT.cpp", line: 73, contains: "Inertia DenseLDLT::factor" },
  { file: "src/solver/ip/InertiaCorrection.cpp", line: 88, contains: "if (r.inertia != wanted)" },
  { file: "src/solver/ip/InertiaCorrection.cpp", line: 129, contains: "const bool noneBefore = dwLast_ == 0.0;" },
  { file: "src/solver/ip/InertiaCorrection.cpp", line: 142, contains: "dw *= noneBefore ? p_.kappaWPlusBar : p_.kappaWPlus;" },
  { file: "src/unitOperations/reactor/gibbsMethod/InteriorPointGibbs.cpp", line: 99, contains: "bool isGuardOnly(std::size_t i) const override" },
  { file: "src/unitOperations/reactor/gibbsMethod/InteriorPointGibbs.cpp", line: 303, contains: "piIP[j] = -lambda[j];" },
  { file: "src/unitOperations/reactor/gibbsMethod/InteriorPointGibbs.cpp", line: 512, contains: 'lookupWordOrDefault("barrier", "condensedPhases")' },
  { file: "src/solver/ip/InteriorPoint.cpp", line: 377, contains: "scalar AlgorithmA::fractionToBoundaryPrimal" },
  { file: "test/interior_point_hs.cpp", line: 100, contains: "bool g_printIterates = false;" },
];

/** Case directories the page names; each must exist and carry a controlDict. */
export const IP_CASES: readonly string[] = ["tutorials/steady/gibbs/gibbs14_interior_point"];

/** Theory Guide labels the page names; each must exist in docs/theoryGuide.tex. */
export const IP_LABELS: readonly string[] = [
  "sec:ip-barrier", "sec:ldlt-inertia", "sec:ip-inertia", "sec:ip-filter", "sec:ip-restoration",
  "sec:ip-barrier-update", "sec:gibbs-interior-point", "sec:ip-hs-own-rules",
];

// ---- the problems -----------------------------------------------------------

export const IPM_QUIZ: readonly QuizQuestion[] = [
  {
    id: "cushion-push", steps: [1],
    q: "On the HS21 line x2 = 0 the multiplier of the bound x1 >= 2 is z = 0.04 at the answer. By the relation s z = mu, how far from the bound is the barrier minimiser at mu = 1e-6?",
    options: [
      "2.5e-5",
      "4e-8",
      "2.5e-3",
      "1e-6",
    ],
    correct: 0,
    feedback: "s = mu / z = 1e-6 / 0.04 = 2.5e-5.  The exact root of s^2 + 2 s - 50 mu = 0 is sqrt(1 + 50 mu) - 1 = 2.49997e-5, which agrees to five figures; the recorded run ends 6.2e-8 from the bound at mu = 2.5e-9, the same relation.",
    origins: ["engine", "page"],
  },
  {
    id: "filter-corner", steps: [3],
    q: "An iterate with constraint violation theta = 8 and barrier objective phi = 5 is accepted into the filter (gamma_theta = gamma_phi = 1e-5). Which corner is stored?",
    options: [
      "(8.00008, 5.00008)",
      "(7.99992, 4.99992)",
      "(8, 4.99992)",
      "(7.99992, 5)",
    ],
    correct: 1,
    feedback: "The corner is ((1 - gamma_theta) theta, phi - gamma_phi theta) = (8 (1 - 1e-5), 5 - 1e-5 * 8) = (7.99992, 4.99992): a hair toward better in both measures, so a later point must beat the iterate by the margin.",
    origins: ["page"],
  },
  {
    id: "restoration", steps: [4],
    q: "The restoration phase is entered at a point with theta(x_R) = 0.994 and ends at the first filter-acceptable point with theta <= 0.9 theta(x_R). Which violation qualifies?",
    options: [
      "0.90",
      "0.60",
      "0.99",
      "1.0",
    ],
    correct: 1,
    feedback: "The limit is 0.9 * 0.994 = 0.895; of the four values only 0.60 lies below it.  In the recorded WB2000 run the iterate after restoration has theta = 0.381 and the next has 8e-5.",
    origins: ["engine", "page"],
  },
  {
    id: "bowl-saddle", steps: [5],
    q: "In HS6 the trial with stiffness 0 and the trial with 1e-4 both fail the inertia test, and the run was not stiffened at the previous iteration. What is the third trial?",
    options: [
      "1e-3",
      "2e-4",
      "1e-2",
      "8e-4",
    ],
    correct: 2,
    feedback: "With no stiffness at the previous iteration the growth factor is 100 (bar kappa_w+): 1e-4 * 100 = 1e-2.  The recorded events give 0, 1e-4, 1e-2 as failed tries, and the run settles on 1 after the next factor of 100.",
    origins: ["engine"],
  },
  {
    id: "prices", steps: [6],
    q: `The recorded gibbs14 run returns the multiplier lambda_H = ${LAMBDA_H_TXT} of the hydrogen balance. What element potential does the finishing Newton step start from?`,
    options: [
      `+${LAMBDA_H_TXT}`,
      `1 / ${LAMBDA_H_TXT}`,
      "0",
      `-${LAMBDA_H_TXT}`,
    ],
    correct: 3,
    feedback: `The engine forms pi = -lambda, so pi_H = -${LAMBDA_H_TXT}; the finishing Newton step of the element-potential method then returns ${GIBBS.bridge.pi_H!.toFixed(8)}, which agrees with -lambda_H to 2e-9 relative.`,
    origins: ["engine"],
  },
  {
    id: "no-cushion-mixture", steps: [7],
    q: "In an ideal mixture the chemical potential of a species contains RT ln(n_i / N). By how many units of RT is it lower at a mole fraction 1e-12 than at a mole fraction of 1?",
    options: [
      "27.6 (lower)",
      "12 (lower)",
      "1e-12 (lower)",
      "It is the same: the term does not depend on the mole fraction",
    ],
    correct: 0,
    feedback: "ln(1e-12) = -27.63: the term falls without limit as the mole fraction tends to zero, so the minimum never has a present species at zero and the mixture supplies its own barrier.",
    origins: ["page"],
  },
  {
    id: "book-answer", steps: [8],
    q: "The listed optimum of HS116 is 97.5884089805 and the engine ends at 97.5875096. What is the difference relative to the engine's value?",
    options: [
      "9.2e-4",
      "9.0e-4",
      "9.2e-6",
      "9.0e-8",
    ],
    correct: 2,
    feedback: "The absolute difference is 8.994e-4 and the relative one 8.994e-4 / 97.5875 = 9.2e-6.  The listed point lies inside every active constraint by about two parts in ten million, so it is feasible and not the minimum.",
    origins: ["engine", "reference"],
  },
];
