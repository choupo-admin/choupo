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
  stiffChemistryLesson -- "Why is chemistry stiff, and how do solvers go fast?",
  a handbook chapter (C535) on the stiff ODE integrators of src/solver/ODE/.

  The chapter derives the stability limit of classical Runge-Kutta, the linear
  system of an implicit step, the step-size law of an embedded method and the
  interpolation error of the written output, and sets each beside the engine's
  own counts.  Two kinds of number appear and each is marked where it is drawn.

  LIVE: the ignition vessel ignition01_h2o2 runs in the browser under the
  integrator the controls name.  The counters it shows are read from the
  verbosity-3 log the integrators print at the end of every interval (steps,
  rejected steps, the Gershgorin bound on |lambda|, and for seulex the
  Jacobians, factorisations and right-hand sides) and from the Jacobian audit
  lines; readIntegration() below sums them.  The work counters of
  CHOUPO_ODE_STATS (AdaptiveTimeStep.H) need an environment variable a browser
  run cannot set, so the tables of the 52-species mechanism (nox03) are
  RECORDED runs of 2026-11-22 (docs/reviews/2026-11-22-*; CITATIONS names each
  line), marked as recorded with the case and the engine commit.

  THE CHOUPO SIDE IS CITED TO THE LINE.  CITATIONS lists each file:line and a
  fragment that line must contain; the test reads every one back.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { DictOverride } from "../../case/methodRun.js";

// ---- page arithmetic (the calculator of step 1) -----------------------------

/** R(z) of classical RK4 on y' = lambda y, z = h lambda (z negative for decay). */
export function rk4Amplification(z: number): number {
  return 1 + z + z * z / 2 + z ** 3 / 6 + z ** 4 / 24;
}

/** R(z) of one implicit Euler step: the L-stable bound every stiff method here shares. */
export function implicitEulerAmplification(z: number): number {
  return 1 / (1 - z);
}

/** The largest h|lambda| with |R_RK4(-x)| <= 1, by bisection (2.785). */
export function rk4StabilityLimit(): number {
  let lo = 1, hi = 4;
  for (let i = 0; i < 80; i += 1) {
    const mid = 0.5 * (lo + hi);
    if (Math.abs(rk4Amplification(-mid)) <= 1) lo = mid; else hi = mid;
  }
  return lo;
}

/** The size scale of the cubic-Hermite defect on a step: (lambda h)^4 / 384. */
export function hermiteDefect(lambdaH: number): number {
  return lambdaH ** 4 / 384;
}

export interface CalcRow {
  lambda: number;   // fastest rate, 1/s
  h: number;        // step, s
  z: number;        // h lambda
  rk4: number;      // |R_RK4(-z)|
  rk4Stable: boolean;
  implicit: number; // |R_IE(-z)|
  rk4Steps: number; // steps RK4 needs to cross the window at its stability limit
  hermite: number;
}

export function calc(lambda: number, h: number, window: number): CalcRow {
  const z = lambda * h;
  const rk4 = Math.abs(rk4Amplification(-z));
  return {
    lambda, h, z, rk4, rk4Stable: rk4 <= 1,
    implicit: Math.abs(implicitEulerAmplification(-z)),
    rk4Steps: Math.ceil(window * lambda / rk4StabilityLimit()),
    hermite: hermiteDefect(z),
  };
}


// ---- the live run: ignition01_h2o2 under a chosen integrator ----------------

/** Bundled identifier of the live witness (no `tutorials/` prefix). */
export const IGNITION_WITNESS = "batch/combustion/ignition01_h2o2";

/** Name of the reacting vessel in the witness (its trajectory columns are `bomb.T`, `bomb.n_<species>`). */
export const IGNITION_VESSEL = "bomb";

/** Interval of the witness's controlDict (deltaT = writeInterval), s: the explicit method is asked to cross it. */
export const IGNITION_DELTA_T = 1.0e-6;

/** The integrators the controls offer: the three stiff methods run, the two explicit or semi-implicit ones stop (recorded below). */
export const INTEGRATORS = ["Rosenbrock23", "Rodas4", "seulex", "RK4", "EulerSI"] as const;
export type IntegratorName = typeof INTEGRATORS[number];

/** The dict override that selects the integrator of the witness's reactor (one `integrator` line in system/flowsheetDict). */
export function integratorOverrides(name: IntegratorName): DictOverride[] {
  return [{ file: "system/flowsheetDict", key: "integrator", word: name }];
}

export interface IntegrationCounters {
  /** Intervals for which the integrator printed its verdict. */
  intervals: number;
  accepted: number;
  rejected: number;
  /** seulex only: summed over the intervals (null for the Rosenbrock methods, which print no such counters). */
  jacobians: number | null;
  factorisations: number | null;
  rhs: number | null;
  /** Largest Gershgorin bound on |lambda| over the run, 1/s (null when no line was printed). */
  lambdaMax: number | null;
  /** The Jacobian audits the engine printed: how many, and the worst disagreement with the finite difference (scaled to the column). */
  audits: number;
  auditWorst: number | null;
}

/** Read the counters from the run's log.  Pure: the log's own lines, summed. */
export function readIntegration(log: string): IntegrationCounters {
  const out: IntegrationCounters = {
    intervals: 0, accepted: 0, rejected: 0, jacobians: null, factorisations: null, rhs: null,
    lambdaMax: null, audits: 0, auditWorst: null,
  };
  for (const m of log.matchAll(/steps:\s+(\d+) accepted,\s+(\d+) rejected(?:;\s+Jacobians (\d+), factorisations (\d+), right-hand sides (\d+))?/g)) {
    out.intervals += 1;
    out.accepted += Number(m[1]);
    out.rejected += Number(m[2]);
    if (m[3] !== undefined) {
      out.jacobians = (out.jacobians ?? 0) + Number(m[3]);
      out.factorisations = (out.factorisations ?? 0) + Number(m[4]);
      out.rhs = (out.rhs ?? 0) + Number(m[5]);
    }
  }
  for (const m of log.matchAll(/\|lambda\|_max ~ ([0-9.eE+-]+) 1\/s/g)) {
    const v = Number(m[1]);
    if (Number.isFinite(v)) out.lambdaMax = Math.max(out.lambdaMax ?? 0, v);
  }
  for (const m of log.matchAll(/worst column .*? ([0-9.]+e[+-]?\d+) of the column's scale/g)) {
    out.audits += 1;
    out.auditWorst = Math.max(out.auditWorst ?? 0, Number(m[1]));
  }
  return out;
}

/** The step at which classical RK4 stays stable for a rate bound, s: 2.785 / |lambda|max (derived in step 1). */
export function rk4StableStep(lambdaMax: number): number {
  return rk4StabilityLimit() / lambdaMax;
}

/** Steps RK4 needs to cross one interval at its stability limit. */
export function rk4StepsPerInterval(lambdaMax: number, interval: number): number {
  return Math.ceil(interval / rk4StableStep(lambdaMax));
}

// ---- arithmetic the examples print (the chapter's own, marked so where drawn) -

/** Multiply-adds of a dense LU of an n-row matrix, n^3 / 3 (step 3). */
export const denseLuMultiplyAdds = (n: number): number => n ** 3 / 3;

/** Factor by which the steps grow when the tolerance falls by `factor`, for the exponent 1/q of the step law (step 4). */
export const stepCountRatio = (factor: number, q: number): number => factor ** (1 / q);


// ---- recorded tables --------------------------------------------------------

/** ignition01 with each integrator, run on 2026-11-22 from the shipped cases. */
export interface IgnitionRow {
  id: string;
  integrator: string;
  case: string;
  outcome: string;
  tFinal: string;
  tauIgn: string;
  engineTime: string;
}

export const IGNITION_ROWS: readonly IgnitionRow[] = [
  { id: "rosenbrock23", integrator: "Rosenbrock23", case: "ignition01_h2o2",
    outcome: "finishes", tFinal: "3037 K", tauIgn: "8 us", engineTime: "not timed here" },
  { id: "rodas4", integrator: "Rodas4", case: "ignition01_h2o2 with integrator Rodas4",
    outcome: "finishes, same answer", tFinal: "3037 K", tauIgn: "8 us", engineTime: "0.018 s integrating" },
  { id: "seulex", integrator: "seulex", case: "ignition01_h2o2_seulex",
    outcome: "finishes, same answer", tFinal: "3037 K", tauIgn: "8 us", engineTime: "0.011 s integrating" },
  { id: "rk4", integrator: "RK4 (explicit)", case: "ignition01_h2o2_rk4",
    outcome: "stops with an error at t = 2 us: the step drove n_HO2 to -2.96e-5 kmol (clipped, with a warning), T became non-physical and NASA9Cp was asked for H at T <= 0 K",
    tFinal: "none", tauIgn: "none", engineTime: "stops within 0.03 s" },
  { id: "eulersi", integrator: "EulerSI (semi-implicit Euler)", case: "ignition01_h2o2_eulersi",
    outcome: "gives up inside the first 1 us step: a non-finite or negative state after one sub-step (stable, but only first order)",
    tFinal: "none", tauIgn: "none", engineTime: "stops within 0.03 s" },
];

export interface JacobianRow { id: string; name: string; how: string; cost: string; risk: string }

export const JACOBIAN_ROWS: readonly JacobianRow[] = [
  { id: "fd", name: "Finite differences",
    how: "perturb one unknown at a time and difference f, with a step of about the square root of machine epsilon times the size of y_j",
    cost: "about one right-hand side per column (fewer when columns that share no row are coloured together)",
    risk: "round-off noise on the fast radicals, and a cost that grows with the number of species" },
  { id: "analytic", name: "Choupo's analytic Jacobian",
    how: "the derivative of every rate law written out: mass action, third body, Lindemann, Troe, PLOG, the temperature column and the equilibrium constant",
    cost: "one sparse build per Jacobian, the pattern analysed once",
    risk: "a wrong column; so the engine audits it against a central difference at the 1st, 2nd, 4th, ... Jacobian and stops by name on disagreement. It is the default where every law has a derivative" },
  { id: "openfoam", name: "OpenFOAM's fast Jacobian",
    how: "always analytic, but the default keeps only the diagonal of dc/dY and the fall-off temperature and concentration terms are compiled out (as read in a Choupo review of its source)",
    cost: "cheap to build",
    risk: "approximate on fall-off and unchecked: a wrong Jacobian costs steps before the answer (Robertson: 8724 steps against 117, same y1 to 5e-9), but at about 50 % wrong the damping is lost and the run stops" },
];

export interface SparseRow { id: string; what: string; value: string }

export const SPARSE_ROWS: readonly SparseRow[] = [
  { id: "n", what: "nox03: rows of the matrix", value: "52" },
  { id: "fill", what: "entries in the pattern", value: "2145 of 2704 (79 % full)" },
  { id: "lu", what: "entries in L + U", value: "2530 (94 % of dense)" },
  { id: "ma", what: "multiply-adds per factor", value: "38 101 (dense n^3/3 would be 46.9 k)" },
  { id: "ir-before", what: "instructions per factor, indexed loop", value: "382.6 k" },
  { id: "ir-after", what: "instructions per factor, runs of consecutive rows", value: "273.0 k (bit-identical result)" },
  { id: "dense-nox03", what: "dense against sparse, whole nox03 run (seulex)", value: "1.07 times (sparse 7 % cheaper)" },
  { id: "dense-nox02", what: "dense against sparse, nox02 (17 vessels, seulex)", value: "9.9 times (block-diagonal)" },
];

export interface CountRow {
  id: string; integrator: string; rtol: string; cpu: string; accepted: string;
  jacobians: string; factors: string; rhs: string; stepEnd: string;
}

/** nox03, atol 1e-15, the controller as shipped (seulex README, fix round). */
export const COUNT_ROWS: readonly CountRow[] = [
  { id: "r4-6", integrator: "Rodas4", rtol: "1e-6", cpu: "0.155 s", accepted: "201", jacobians: "252", factors: "252", rhs: "-", stepEnd: "6.5e-5" },
  { id: "sx-6", integrator: "seulex", rtol: "1e-6", cpu: "0.148 s", accepted: "88", jacobians: "79", factors: "475", rhs: "-", stepEnd: "1.9e-2" },
  { id: "r4-8", integrator: "Rodas4", rtol: "1e-8", cpu: "0.278 s", accepted: "728", jacobians: "732", factors: "732", rhs: "5117", stepEnd: "2.4e-5" },
  { id: "sx-8", integrator: "seulex", rtol: "1e-8", cpu: "0.203 s", accepted: "95", jacobians: "92", factors: "635", rhs: "3065", stepEnd: "4.3e-5" },
  { id: "r4-10", integrator: "Rodas4", rtol: "1e-10", cpu: "1.196 s", accepted: "3568", jacobians: "3569", factors: "3569", rhs: "-", stepEnd: "4.1e-7" },
  { id: "sx-10", integrator: "seulex", rtol: "1e-10", cpu: "0.268 s", accepted: "113", jacobians: "111", factors: "872", rhs: "-", stepEnd: "3.9e-7" },
  { id: "ct-8", integrator: "CVODES / BDF (Cantera 3.2)", rtol: "1e-8", cpu: "0.040 s integrating", accepted: "2137", jacobians: "38", factors: "239", rhs: "3005 (+ 2052 in difference Jacobians)", stepEnd: "-" },
];

export interface CostRow { id: string; what: string; before: string; after: string }

export const COST_ROWS: readonly CostRow[] = [
  { id: "rhs-ir", what: "right-hand side of nox03, instructions per call", before: "277.6 k", after: "167.6 k" },
  { id: "rhs-us", what: "right-hand side, microseconds per call", before: "23.3", after: "14.0" },
  { id: "jac-us", what: "analytic Jacobian, microseconds per build", before: "60.0", after: "41.2" },
  { id: "ct-us", what: "Cantera 3.2 kinetics alone on the same state, microseconds", before: "-", after: "3.0" },
];

export interface SplitRow { id: string; part: string; share: string }

/** Where the instructions of the seulex run on nox03 (rtol 1e-8) went (callgrind, fair-timing). */
export const SPLIT_ROWS: readonly SplitRow[] = [
  { id: "integrate", part: "integration (everything inside the stepper)", share: "997 M of 1396 M instructions (71 %)" },
  { id: "rhs", part: "right-hand side, 3065 calls", share: "519.5 M (37 %), of it the 235 reactions' rates 298.8 M (21 %)" },
  { id: "factor", part: "SparseLU factor, 635 calls", share: "243 M (17 %) before the run kernels, 173.3 M after" },
  { id: "startup", part: "start-up: 825 dictionary files parsed, pins hashed", share: "about a third of this run before the later start-up work" },
];

export interface TimingRow {
  id: string; what: string; choupo: string; cantera: string; ratio: string;
}

/** Like with like (fair-timing, merged tree): integration only, then end to end. */
export const TIMING_ROWS: readonly TimingRow[] = [
  { id: "int-nox03-sx", what: "integration only, nox03 seulex rtol 1e-8", choupo: "0.103 s", cantera: "0.046 s", ratio: "2.25" },
  { id: "e2e-nox03-sx", what: "end to end, nox03 seulex rtol 1e-8 (process against python3)", choupo: "0.212 s", cantera: "0.251 s", ratio: "0.84" },
  { id: "int-nox02-r4", what: "integration only, nox02 (17 vessels) Rodas4 rtol 1e-8", choupo: "1.576 s", cantera: "0.043 s", ratio: "36" },
];

export interface JourneyRow { id: string; when: string; lesson: string }

export const JOURNEY_ROWS: readonly JourneyRow[] = [
  { id: "measure", when: "morning", lesson: "Choupo was far slower than Cantera (the first tables, quoted from the project log, gave about 300 times on the large case). No code was changed before a profile had located the time." },
  { id: "profile", when: "midday", lesson: "A profile of one run: the right-hand side, the Jacobian and the linear algebra each took a share. The matrix was 79 % full, so a sparse factorisation gained little on that case; the measurement set the order of the work." },
  { id: "identity", when: "every speedup", lesson: "Before and after each change, every shipped case was run and every output byte compared: 666 cases, 44 091 files, 0 moved. A change that moves a result is excluded from the speed-up." },
  { id: "like", when: "evening", lesson: "The comparison itself was corrected: integration only, then end to end. Python's import cantera alone costs 0.15 s. Integration is 2.25 times Cantera on nox03; end to end it is level." },
];

export interface VesselRow {
  id: string; integrator: string; rtol: string; coupled: string;
  one: string; two: string; four: string;
}

/** nox02, integration only: wall of the vessels' integration, times Cantera (fair-timing, pervessel). */
export const VESSEL_ROWS: readonly VesselRow[] = [
  { id: "r4-8", integrator: "Rodas4", rtol: "1e-8", coupled: "35.9x", one: "5.8x", two: "3.9x", four: "3.2x" },
  { id: "r4-10", integrator: "Rodas4", rtol: "1e-10", coupled: "64.5x", one: "22.6x", two: "12.2x", four: "10.6x" },
  { id: "sx-8", integrator: "seulex", rtol: "1e-8", coupled: "20.1x", one: "3.3x", two: "1.7x", four: "1.1x" },
  { id: "sx-10", integrator: "seulex", rtol: "1e-10", coupled: "14.5x", one: "3.8x", two: "1.7x", four: "1.7x" },
];

/** The accuracy that goes with the table: separate steps leave the cold vessels less accurate at equal rtol. */
export const VESSEL_ACCURACY_NOTE =
  "Accuracy goes the other way: with every vessel on its own step the cold vessels no longer ride the hot vessels' small steps, so at equal rtol they are less accurate (Rodas4 1e-8: 3.5e-4 per vessel against 1.7e-4 coupled, as the Cantera reactors are). What decides it on the shipped case is atol: at rtol 1e-10 the worst deviation from Cantera over every species and write time is 1.7e-3 coupled at atol 1e-17, 2.0e-3 per vessel at 1e-17 and 5.7e-4 per vessel at the case's atol of 1e-19 kmol. A species that starts at zero is error-controlled only above atol.";

/** True when the key `denseOutput` is in the engine tree; the test holds this to the source. */
export const DENSE_OUTPUT_LANDED = true;

export interface DenseRow { id: string; method: string; construction: string; before: string; after: string }

/** The grid against a tight reference on nox03, before and after the integrators' own dense output. */
export const DENSE_ROWS: readonly DenseRow[] = [
  { id: "seulex", method: "seulex", construction: "extrapolated polynomial through the sub-steps (Hairer and Wanner IV.9)", before: "4.0e-2", after: "6.8e-5" },
  { id: "rodas4", method: "Rodas4", construction: "CONTRO of rodas.f: a cubic from the stage vectors (Hairer and Wanner IV.7)", before: "1.9e-4", after: "6.1e-5" },
  { id: "rosenbrock23", method: "Rosenbrock23", construction: "ntrp23s of Shampine and Reichelt, second order, from the two stage increments", before: "level", after: "level (the step end dominates)" },
];


// ---- the opening paragraph and the sections ---------------------------------

export const SC_OPENING = "A system \\(\\mathrm{d}y/\\mathrm{d}t = f(y)\\) is stiff when the eigenvalues \\(\\lambda\\) of its Jacobian "
  + "\\(J = \\partial f/\\partial y\\) span many decades: an explicit method must keep \\(h|\\lambda|_{\\max}\\) below its stability "
  + "limit (2.785 for classical Runge-Kutta of order four) long after the fast modes have decayed, so the step follows the fastest "
  + "mode and not the accuracy.  Combustion kinetics is the standard case: radicals relax in nanoseconds while the temperature "
  + "moves in milliseconds.  A linearly implicit method (Rosenbrock23, Rodas4) or an extrapolation method (seulex) is stable at "
  + "any \\(h|\\lambda|\\); its run time is then the number of right-hand sides, Jacobians and factorisations, each multiplied by "
  + "its price.  The chapter derives the stability limit, the linear system of an implicit step, the step-size law of an embedded "
  + "method and the interpolation error of the written output, and sets each beside the engine's counts: a live ignition run in "
  + "this browser and recorded runs of the 52-species NOx mechanism.";

/** Section ids of the chapter, in the order of the steps. */
export const SC_STEP_IDS: Readonly<Record<number, string>> = {
  1: "stability", 2: "jacobian", 3: "linear-algebra", 4: "step-control", 5: "cost", 6: "vessels", 7: "dense-output", 8: "profiling",
};

export const SC_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Stiffness and the stability function",
    body: "For the test equation \\(\\mathrm{d}y/\\mathrm{d}t = \\lambda y\\) a one-step method multiplies \\(y\\) by a stability function \\(R(z)\\) per step, \\(z = h\\lambda\\). For a system the \\(\\lambda\\) are the eigenvalues of \\(J\\), and a decaying mode is reproduced as decaying only while \\(|R(-z)| \\le 1\\). For classical Runge-Kutta of order four that holds up to \\(z = 2.785\\), so the largest \\(|\\lambda|\\) fixes the step even after its mode has died. Implicit Euler has \\(R = 1/(1+z)\\) on a decaying mode, below one for every \\(z\\), and \\(R \\to 0\\) as \\(z \\to \\infty\\) (L-stability): its step is set by accuracy. Source: Hairer and Wanner, Solving Ordinary Differential Equations II, Sections IV.1 and IV.2.",
    formula: String.raw`|R_{\mathrm{RK4}}(-z)| \le 1 \;\Rightarrow\; h \le \frac{2.785}{|\lambda|_{\max}}, \qquad R_{\mathrm{IE}}(-z) = \frac{1}{1 + z}`,
    where: [
      { sym: "R_{\\mathrm{RK4}}", means: "factor by which one classical RK4 step multiplies a mode of the test equation" },
      { sym: "R_{\\mathrm{IE}}", means: "the same factor for one implicit Euler step" },
      { sym: "z", means: "step times the size of the eigenvalue, \\(h|\\lambda|\\)", unit: "dimensionless" },
      { sym: "h", means: "step size", unit: "s" },
      { sym: "\\lambda", means: "an eigenvalue of the {@jacobian|Jacobian}; chemistry spans about 1e9 1/s for radicals to 1e3 1/s for NOx formation", unit: "1/s" },
      { sym: "|\\lambda|_{\\max}", means: "the largest eigenvalue size of the Jacobian", unit: "1/s" },
      { sym: "y_{n}", means: "the state at the start of the step" },
      { sym: "y_{n+1}", means: "the state at the end of the step" },
    ],
    derivation: [
      { step: "The four stages of classical Runge-Kutta, applied to the test equation, reproduce the Taylor polynomial of the exponential through order four.", eq: String.raw`R_{\mathrm{RK4}}(z) = 1 + z + \frac{z^{2}}{2} + \frac{z^{3}}{6} + \frac{z^{4}}{24}` },
      { step: "On a decaying mode, \\(z\\) is replaced by \\(-z\\). The boundary of stability on the negative real axis is \\(R_{\\mathrm{RK4}}(-z) = 1\\); the constant terms cancel and the factor \\(z/24\\) leaves a cubic.", eq: String.raw`-z + \frac{z^{2}}{2} - \frac{z^{3}}{6} + \frac{z^{4}}{24} = 0 \;\Rightarrow\; z^{3} - 4z^{2} + 12z - 24 = 0 \;\Rightarrow\; z = 2.785` },
      { step: "Implicit Euler solves \\(y_{n+1} = y_n + h\\lambda y_{n+1}\\), so on a decaying mode \\(\\lambda = -|\\lambda|\\):", eq: String.raw`y_{n+1} = \frac{y_n}{1 + z}` },
    ],
    note: "In the engine: RK4.cpp, Rosenbrock23.cpp, Seulex.cpp. The verbosity-3 log prints the largest |lambda| as the Gershgorin row-sum bound of J and the explicit-stable step as 2.8 divided by it (2.785 rounded).",
  },
  {
    n: 2,
    title: "Jacobian of the rate equations",
    body: "A stiff method needs \\(J_{ij} = \\partial f_i/\\partial y_j\\). A finite difference perturbs one unknown at a time; its truncation error grows with \\(\\delta\\) and its round-off error falls with it, so the sum has a minimum near \\(\\delta = \\sqrt{\\varepsilon_{\\mathrm{mach}}}\\,|y_j|\\), which leaves a relative error of about 1.5e-8. The analytic Jacobian writes every rate-law derivative out and removes both errors; it is audited against a central difference.",
    formula: String.raw`J_{ij} \approx \frac{f_i(y + \delta\,e_j) - f_i(y)}{\delta}, \qquad \delta \approx \sqrt{\varepsilon_{\mathrm{mach}}}\,|y_j|`,
    where: [
      { sym: "E", means: "the total error of the finite-difference derivative, truncation plus round-off", unit: "-" },
      { sym: "\\delta_{\\mathrm{opt}}", means: "the perturbation that minimises E", unit: "-" },
      { sym: "J_{ij}", means: "derivative of the rate of change of unknown i with respect to unknown j", unit: "1/s" },
      { sym: "f_i", means: "right-hand side: the rate of change of unknown i" },
      { sym: "y", means: "the whole state vector: species amounts and the temperature" },
      { sym: "y_j", means: "unknown j" },
      { sym: "\\delta", means: "perturbation of one unknown in the difference" },
      { sym: "e_j", means: "unit vector that is 1 in position j and 0 elsewhere" },
      { sym: "\\varepsilon_{\\mathrm{mach}}", means: "double-precision machine epsilon, 2.2e-16" },
    ],
    derivation: [
      { step: "The forward difference carries a truncation error proportional to the second derivative and a round-off error proportional to \\(\\varepsilon_{\\mathrm{mach}}|f|\\) divided by the perturbation.", eq: String.raw`E(\delta) \approx \frac{\delta}{2}\,\left|\frac{\partial^{2} f_i}{\partial y_j^{2}}\right| + \frac{\varepsilon_{\mathrm{mach}}\,|f_i|}{\delta}` },
      { step: "Setting \\(\\mathrm{d}E/\\mathrm{d}\\delta = 0\\); with \\(|f_i|/|\\partial^2 f_i/\\partial y_j^2|\\) of the order of \\(y_j^2\\) the optimum is proportional to \\(|y_j|\\).", eq: String.raw`\delta_{\mathrm{opt}} = \sqrt{\frac{2\,\varepsilon_{\mathrm{mach}}\,|f_i|}{|\partial^{2} f_i/\partial y_j^{2}|}} \sim \sqrt{\varepsilon_{\mathrm{mach}}}\,|y_j|` },
    ],
    note: "In the engine: Jacobian.cpp (kSqrtEps), BatchReactor.cpp (analytic by default where every law has a derivative), ODEJacobianAudit.H (central-difference audit at the 1st, 2nd, 4th, ... build; the run stops on disagreement).",
  },
  {
    n: 3,
    title: "Linear system of an implicit step",
    body: "Linearising implicit Euler, \\(y_{n+1} = y_n + h f(y_{n+1})\\), about \\(y_n\\) gives \\((I - hJ)\\Delta = h f(y_n)\\); the Rosenbrock methods replace \\(h\\) by \\(h\\gamma\\) with a method constant. Dense LU costs \\(n^3/3\\) multiply-adds, because step \\(k\\) updates an \\((n-k)\\times(n-k)\\) block and \\(\\sum_k (n-k)^2 \\approx n^3/3\\); sparse LU skips the zeros and gains in proportion to them.",
    formula: String.raw`(I - h\,\gamma\,J)\,x = b, \qquad C_{\mathrm{LU}} \approx \frac{n^{3}}{3}`,
    where: [
      { sym: "I", means: "identity matrix" },
      { sym: "h", means: "step size", unit: "s" },
      { sym: "\\gamma", means: "method constant: 1/4 for Rodas4, 1 divided by (2 + square root of 2) for Rosenbrock23" },
      { sym: "J", means: "the Jacobian of step 2", unit: "1/s" },
      { sym: "x", means: "the unknown increment of the state" },
      { sym: "b", means: "right-hand side built from f" },
      { sym: "C_{\\mathrm{LU}}", means: "multiply-adds of one dense LU factorisation" },
      { sym: "n", means: "number of unknowns, the rows of J" },
    ],
    note: "In the engine: Rosenbrock23.cpp (d = 1/4 or 1/(2 + sqrt 2)), SparseLU, BatchReactor.H (sparse from 100 rows, kSparseAutoRows). A factorisation is reused for the solves of its step.",
  },
  {
    n: 4,
    title: "Step-size control and the work counts",
    body: "An embedded pair estimates the local error \\(e \\approx C h^{p+1}\\). A step is accepted when the scaled norm is at most one, and the next step solves \\(C h_{\\mathrm{new}}^{p+1} = 1\\). Rodas4 estimates at order 3, so its error is O(\\(h^4\\)) and the exponent is 1/4. With \\(e\\) proportional to \\(h^4/\\mathrm{tol}\\), the steps taken scale as \\(\\mathrm{tol}^{-1/4}\\): two decades of tolerance multiply them by \\(100^{1/4} = 3.16\\). seulex raises its order instead, so its count barely moves. Source: Hairer and Wanner II, Sections IV.7 (Rodas4) and IV.9 (seulex).",
    formula: String.raw`h_{\mathrm{new}} = \sigma\,h\,e^{-1/4}, \qquad N \propto \mathrm{tol}^{-1/4}`,
    where: [
      { sym: "h_{\\mathrm{new}}", means: "the next step proposed by Rodas4", unit: "s" },
      { sym: "\\sigma", means: "safety factor, 0.9 for Rodas4 and 0.8 for Rosenbrock23" },
      { sym: "h", means: "the step just taken", unit: "s" },
      { sym: "e", means: "scaled error norm of that step; at most 1 is accepted" },
      { sym: "N", means: "accepted steps over the run" },
      { sym: "\\mathrm{tol}", means: "relative tolerance of the integrator" },
    ],
    note: "In the engine: Rosenbrock23.cpp (pw = 1/4 for Rodas4, 1/3 for Rosenbrock23). The log of each interval prints accepted and rejected steps; seulex adds Jacobians, factorisations and right-hand sides.",
  },
  {
    n: 5,
    title: "Cost of one evaluation",
    body: "A run costs counts times prices. For the 52-species mechanism the recorded right-hand side fell from 23.3 to 14.0 microseconds per call and the analytic Jacobian from 60.0 to 41.2; the kinetics of Cantera 3.2 alone take 3.0 on the same state. Outside the integrator the run reads and hashes its data files.",
    formula: String.raw`t_{\mathrm{run}} \approx N_{f}\,c_{f} + N_{J}\,c_{J} + N_{\mathrm{LU}}\,c_{\mathrm{LU}} + t_{\mathrm{start}}`,
    where: [
      { sym: "t_{\\mathrm{run}}", means: "wall time of the whole process", unit: "s" },
      { sym: "N_{f}", means: "number of right-hand side evaluations" },
      { sym: "c_{f}", means: "cost of one right-hand side evaluation", unit: "s" },
      { sym: "N_{J}", means: "number of Jacobian builds" },
      { sym: "c_{J}", means: "cost of one Jacobian build", unit: "s" },
      { sym: "N_{\\mathrm{LU}}", means: "number of factorisations" },
      { sym: "c_{\\mathrm{LU}}", means: "cost of one factorisation with its solves", unit: "s" },
      { sym: "t_{\\mathrm{start}}", means: "start-up: reading and hashing the data files", unit: "s" },
    ],
    note: "In the engine: the work counters print when CHOUPO_ODE_STATS is set (AdaptiveTimeStep.H); a browser run cannot set it, so these tables are recorded.",
  },
  {
    n: 6,
    title: "Many vessels in one run",
    body: "nox02 holds 17 isothermal vessels in one system. Their Jacobian is block-diagonal, so a sparse LU costs a tenth of a dense one. A coupled run takes one step for all vessels, the smallest any vessel needs; with a step per vessel each takes its own, and the vessels can run on threads. The coupled step cannot exceed the smallest of the individual steps.",
    formula: String.raw`J = \mathrm{diag}(J_{1},\,J_{2},\,\ldots,\,J_{m}), \qquad h_{\mathrm{coupled}} = \min_{k}\,h_{k}`,
    where: [
      { sym: "J", means: "Jacobian of the whole system", unit: "1/s" },
      { sym: "J_{k}", means: "Jacobian of vessel k alone, with zero blocks between vessels", unit: "1/s" },
      { sym: "\\mathrm{diag}", means: "block-diagonal matrix: the listed blocks on the diagonal, zeros elsewhere" },
      { sym: "J_{m}", means: "Jacobian of the last vessel, number m", unit: "1/s" },
      { sym: "m", means: "number of independent vessels (17 in nox02)" },
      { sym: "h_{\\mathrm{coupled}}", means: "the single step of the coupled run", unit: "s" },
      { sym: "h_{k}", means: "the step vessel k would take alone", unit: "s" },
      { sym: "k", means: "vessel index" },
    ],
    note: "In the engine: BatchReactor.cpp (threads key); the accuracy of the cold vessels at equal tolerance depends on atol (recorded below).",
  },
  {
    n: 7,
    title: "Dense output between steps",
    body: "An adaptive run takes long steps, but the file needs a fine write grid. The cubic Hermite through the two step ends and their slopes has an interpolation error proportional to the fourth derivative; on a mode with \\(z = \\lambda h\\) it reaches \\(z^4/384\\) of the solution at mid-step, and because the slope enters multiplied by \\(h\\), a 1e-8 difference at the step ends became 1e-2 inside a stiff step. Each integrator now supplies its own polynomial, built from its stages.",
    formula: String.raw`\varepsilon_{\mathrm{H}} \approx \frac{(\lambda h)^{4}}{384}\,|y|`,
    where: [
      { sym: "t", means: "the time at which the interpolant is evaluated", unit: "s" },
      { sym: "\\varepsilon_{\\mathrm{H}}", means: "largest error of the cubic Hermite interpolant on one step" },
      { sym: "\\lambda", means: "the eigenvalue of the mode", unit: "1/s" },
      { sym: "h", means: "the step", unit: "s" },
      { sym: "y", means: "the solution on that mode" },
      { sym: "t_{n}", means: "start of the step", unit: "s" },
      { sym: "t_{n+1}", means: "end of the step", unit: "s" },
      { sym: "\\xi", means: "a point inside the step" },
      { sym: "p", means: "the cubic Hermite interpolant" },
    ],
    derivation: [
      { step: "Hermite interpolation through two points with their slopes leaves an error that is the fourth derivative at an interior point times a polynomial of degree four.", eq: String.raw`y(t) - p(t) = \frac{y^{(4)}(\xi)}{4!}\,(t - t_{n})^{2}\,(t - t_{n+1})^{2}` },
      { step: "The polynomial is largest at the midpoint, where each factor is \\(h/2\\), so its square is \\(h^4/16\\).", eq: String.raw`\max_{t}\,(t - t_{n})^{2}(t - t_{n+1})^{2} = \frac{h^{4}}{16}` },
      { step: "For \\(y = e^{\\lambda t}\\) the fourth derivative is \\(\\lambda^4 y\\); dividing \\(h^4/16\\) by 24 gives 1/384.", eq: String.raw`\varepsilon_{\mathrm{H}} = \frac{\lambda^{4} h^{4}}{24 \cdot 16}\,|y| = \frac{(\lambda h)^{4}}{384}\,|y|` },
    ],
    note: "In the engine: choupoBatch main.cpp (the cubic, used with solver { denseOutput hermite; }), BatchReactor.cpp (denseOutput key, default integrator). The own polynomials are not error-controlled: the step size does not see them.",
  },
  {
    n: 8,
    title: "Profiling and verification of a speed-up",
    body: "A speed-up is established by three measurements: a profile that locates the time before any code changes, a byte comparison of every output of every shipped case before and after each change, and a timing of like against like (integration only, then whole process). The sequence of 2026-11-22 below is the record of those steps for the 52-species mechanism.",
    note: "In the engine: the profile was taken with callgrind; the verification compared 666 cases and 44 091 files with 0 moved (docs/reviews/2026-11-22-fair-timing).",
  },
];

export const SC_LIMITS: readonly LessonLimit[] = [
  { id: "recorded", title: "Live run and recorded runs",
    body: "Example 1 runs ignition01_h2o2 in this browser. The tables of the 52-row mechanism (nox03) and of nox02 are recorded native runs of 2026-11-22, because the engine's work counters need the environment variable CHOUPO_ODE_STATS, which a browser run cannot set. Each recorded table carries its case and engine commit." },
  { id: "live-log", title: "Counters read from the log",
    body: "The live counters are the sums of the lines the integrators print at verbosity 3, one verdict per write interval. The Rosenbrock methods print steps and rejections only; seulex adds Jacobians, factorisations and right-hand sides." },
  { id: "lambda-bound", title: "Gershgorin bound on the eigenvalues",
    body: "The printed |lambda|max is the largest absolute row sum of J, which bounds the spectral radius from above; the explicit-stable step derived from it uses 2.8 for 2.785 and is a lower bound of the true limit." },
  { id: "one-mechanism", title: "One large mechanism",
    body: "The counts are for one 52-row mechanism at one temperature history (nox03). Another mechanism, with a sparser matrix, can move the dense and sparse comparison and the best integrator." },
  { id: "load", title: "Timings on a shared machine",
    body: "Instruction counts are exact; seconds carry 10 to 20 % of noise from other work on the machine. Ratios are the quantity to compare." },
  { id: "morning", title: "Quoted figure of the first measurement",
    body: "The 300-fold figure of the first day comes from the project log, before the tables were kept; it is quoted from the project log and cannot be reproduced from this tree." },
  { id: "per-vessel", title: "Accuracy at equal tolerance",
    body: "With every vessel on its own step, the cold vessels are less accurate at the same rtol than when coupled; accuracy is compared at the case's own atol, not the tolerance alone." },
];

// ---- the claims about Choupo, read back by the test -------------------------

const R = "docs/reviews/2026-11-22-";

/** Every file:line the page names, with a fragment that line must contain. */
export const CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/solver/ODE/ODEIntegrator.cpp", line: 101, contains: 'registerType("RK4"' },
  { file: "src/solver/ODE/ODEIntegrator.cpp", line: 107, contains: 'registerType("Rodas4"' },
  { file: "src/solver/ODE/ODEIntegrator.cpp", line: 110, contains: 'registerType("seulex"' },
  { file: "src/solver/ODE/Rosenbrock23.cpp", line: 611, contains: "const scalar pw     = rodas ? 0.25" },
  { file: "src/solver/ODE/Rosenbrock23.cpp", line: 620, contains: "= rodas ? 0.25 : 1.0 / (2.0 + std::sqrt(2.0))" },
  { file: "src/solver/ODE/Jacobian.cpp", line: 40, contains: "const scalar kSqrtEps" },
  { file: "src/solver/ODE/ODEJacobianAudit.H", line: 31, contains: "central difference" },
  { file: "src/unitOperations/batch/BatchReactor.cpp", line: 547, contains: "if (jacKey.empty()) jacobianAnalytic_ = allAnalytic;" },
  { file: "src/unitOperations/batch/BatchReactor.H", line: 384, contains: "kSparseAutoRows = 100" },
  { file: "src/solver/ODE/AdaptiveTimeStep.H", line: 259, contains: 'getenv("CHOUPO_ODE_STATS")' },
  { file: "src/solver/ODE/Seulex.H", line: 56, contains: "J is rebuilt only when theta" },
  { file: "src/applications/choupoBatch/main.cpp", line: 2373, contains: ": h00 * yPrev[u][i] + h10 * hTaken" },
  { file: "src/unitOperations/batch/BatchReactor.cpp", line: 149, contains: 'lookupScalarOrDefault("threads"' },
  { file: R + "seulex/README.md", line: 24, contains: "Cantera 2137 steps, 38 J, 239 factorisations" },
  { file: R + "seulex/README.md", line: 50, contains: "| Rodas4 | 1e-8 | 0.278" },
  { file: R + "seulex/README.md", line: 51, contains: "| seulex | 1e-8 | 0.203" },
  { file: R + "seulex/README.md", line: 30, contains: "A wrong Jacobian (80 %)" },
  { file: R + "sparselu-speed/README.md", line: 8, contains: "n = 52, 2145 of 2704 entries" },
  { file: R + "sparselu-speed/README.md", line: 39, contains: "| 382.6 k | 273.0 k |" },
  { file: R + "sparselu-speed/README.md", line: 58, contains: "| nox02 (17 vessels) | seulex | 7.41 G" },
  { file: R + "rhs-speed/README.md", line: 24, contains: "| base (c473-speed) | 277.6k | 23.3 | 60.0" },
  { file: R + "rhs-speed/README.md", line: 27, contains: "| 167.6k | 14.0 | 41.2" },
  { file: R + "rhs-speed/README.md", line: 29, contains: "kinetics alone 3.0 us" },
  { file: R + "fair-timing/README.md", line: 144, contains: "| nox03 | seulex | 1e-8 | 0.103 | 0.046 | 2.25 | 0.212 | 0.251 | 0.84" },
  { file: R + "fair-timing/README.md", line: 146, contains: "| nox02 | Rodas4 | 1e-8 | 1.576 | 0.043 | 36" },
  { file: R + "fair-timing/README.md", line: 168, contains: "| seulex | NEW | 1 396 M | 997 M | 519.5 M | 3065" },
  { file: R + "fair-timing/README.md", line: 183, contains: "`SparseLU::factor` (635 factorisations" },
  { file: R + "fair-timing/README.md", line: 209, contains: "| Rodas4 | 1e-8 | 1.181 (35.9x) | 0.202 (5.8x) | 0.122 (3.9x) | 0.101 (3.2x)" },
  { file: R + "fair-timing/README.md", line: 210, contains: "| Rodas4 | 1e-10 | 4.713 (64.5x) | 1.489 (22.6x) | 0.800 (12.2x)" },
  { file: R + "fair-timing/README.md", line: 211, contains: "| seulex | 1e-8 | 0.630 (20.1x) | 0.102 (3.3x) | 0.058 (1.7x) | 0.036 (1.1x)" },
  { file: R + "fair-timing/README.md", line: 212, contains: "| seulex | 1e-10 | 0.898 (14.5x) | 0.213 (3.8x) | 0.120 (1.7x) | 0.085 (1.7x)" },
  { file: R + "fair-timing/README.md", line: 217, contains: "Rodas4 1e-8 3.5e-4 (coupled 1.7e-4)" },
  { file: R + "fair-timing/README.md", line: 234, contains: "2.0e-3 per vessel at atol 1e-17 and 5.7e-4 per vessel at atol 1e-19" },
  { file: R + "dense-output/README.md", line: 32, contains: "Controlling it took 695 accepted" },
  { file: R + "dense-output/README.md", line: 44, contains: "| seulex 1e-8 | 4.0e-2 / 4.0e-2 | 2.4e-4 / 6.8e-5 |" },
  { file: R + "dense-output/README.md", line: 47, contains: "| Rodas4 1e-8 | 1.9e-4 / 6.1e-5 | 6.1e-5 / 6.1e-5 |" },
  { file: R + "dense-output/README.md", line: 75, contains: "4.0e-2 → 6.8e-5" },
  { file: "src/unitOperations/batch/BatchReactor.cpp", line: 172, contains: 'lookupWordOrDefault("denseOutput", "integrator")' },
  { file: R + "densesparse/README.md", line: 26, contains: "grid dev 7.67e-3" },
  { file: R + "densesparse/README.md", line: 29, contains: "seulex: dense grid 4.0e-2" },
  { file: R + "densesparse/README.md", line: 31, contains: "amplifies a round-off-size change by ~1e5" },
  { file: R + "densesparse/README.md", line: 66, contains: "The integrators' own dense output" },
  { file: "docs/reviews/2026-11-20-openfoam-chemistry-comparison/REPORT.md", line: 53, contains: "fall-off T and concentration terms compiled OUT" },
];

/** Case directories the page names; each must exist and carry a controlDict. */
export const SC_CASES: readonly string[] = [
  "tutorials/batch/combustion/ignition01_h2o2",
  "tutorials/batch/combustion/ignition01_h2o2_rk4",
  "tutorials/batch/combustion/ignition01_h2o2_eulersi",
  "tutorials/batch/combustion/ignition01_h2o2_seulex",
  "tutorials/batch/combustion/nox03_millerbowman_large",
  "tutorials/batch/combustion/nox02_millerbowman_denox",
];

/** Theory Guide labels the page names; each must exist in docs/theoryGuide.tex. */
export const SC_LABELS: readonly string[] = [
  "ch:stiff-ode", "sec:batch-vessels-separate", "sec:batch-analytic-jacobian", "sec:sparse-lu", "sec:seulex", "sec:batch-dense-output",
];

// ---- the problems -----------------------------------------------------------

/** Seven problems, each with its answer in the feedback.  A number a problem
 *  quotes is one the chapter prints: a recorded run (marked "engine") or the
 *  chapter's own arithmetic (marked "page").  The ids are those of the
 *  chapter's earlier questions. */
export const SC_QUIZ: readonly QuizQuestion[] = [
  {
    id: "rk4-limit", steps: [1],
    q: "A radical mode of the Jacobian has |λ| = 4e8 1/s. What is the largest step at which classical RK4 is stable on it?",
    options: ["1.4e-9 s", "1.0e-8 s", "7.0e-9 s", "2.5e-9 s"],
    correct: 2,
    feedback: "h ≤ 2.785/|λ| = 2.785/4e8 = 6.96e-9 s. Crossing a window of 3 ms at that step takes 3e-3/6.96e-9 = 4.3e5 steps, set by this mode alone; the factor of one implicit Euler step, 1/(1 + z), stays below one at any step (section 1).",
    origins: ["page"],
  },
  {
    id: "jacobian-wrong", steps: [2],
    q: "On Robertson's problem an approximate Jacobian leaves y1 unchanged to 5e-9 but the run takes 8724 steps against 117 with the exact one. By what factor do the steps grow?",
    options: ["7.5", "75", "750", "1.3"],
    correct: 1,
    feedback: "8724/117 = 74.6, about 75. The error control looks at the solution, not at the matrix, so a poor Jacobian slows the convergence of each step and the controller pays in smaller steps. Only when the matrix is about 50 % wrong is the damping lost and the run stops. The engine audits its analytic Jacobian against a central difference at the 1st, 2nd, 4th, ... build (section 2).",
    origins: ["engine"],
  },
  {
    id: "sparse-gain", steps: [3],
    q: "A dense LU of the 52-row nox03 matrix costs n³/3 multiply-adds; the recorded sparse factorisation used 38 101. What is the ratio dense to sparse?",
    options: ["1.07", "9.9", "0.81", "1.23"],
    correct: 3,
    feedback: "n³/3 = 52³/3 = 46 869, and 46 869/38 101 = 1.23. The whole-run gain is 1.07 because the factorisation is only part of the time. The same comparison on nox02, whose 17 independent vessels make a block-diagonal matrix, gives 9.9 (section 3).",
    origins: ["engine", "page"],
  },
  {
    id: "step-counts", steps: [4],
    q: "For Rodas4 on nox03 the tolerance falls from 1e-8 to 1e-10 and the accepted steps go from 728 to 3568. The law N ∝ tol^(-1/4) predicts which factor, and which factor was recorded?",
    options: ["10 and 4.9", "1.8 and 4.9", "3.2 and 3.2", "3.2 and 4.9"],
    correct: 3,
    feedback: "100^(1/4) = 3.16 is predicted and 3568/728 = 4.9 recorded. The recorded growth exceeds the asymptotic law by 1.5, and the law gives the order of magnitude. seulex raises its order instead: 95 steps at 1e-8 and 113 at 1e-10 (section 4).",
    origins: ["engine", "page"],
  },
  {
    id: "like-with-like", steps: [5, 8],
    q: "The nox03 run of Choupo (seulex, rtol 1e-8) takes 0.212 s end to end and 0.103 s in integration. How much of the end-to-end time lies outside the integration?",
    options: ["0.315 s", "0.109 s", "0.046 s", "0.251 s"],
    correct: 1,
    feedback: "0.212 − 0.103 = 0.109 s: start-up, mainly reading and hashing the data files. For Cantera, 0.251 − 0.046 = 0.205 s, of which Python's import alone costs 0.15 s. Integration alone is 2.25 times Cantera's; end to end the ratio is 0.84, so a comparison states which of the two it makes (sections 5 and 8).",
    origins: ["engine", "page"],
  },
  {
    id: "vessel-steps", steps: [6],
    q: "For nox02 (seulex, rtol 1e-8) the vessels take 3.3 times Cantera's time on one thread and 1.1 times on four. What is the speed-up of four threads over one?",
    options: ["4.0", "1.8", "3.0", "0.33"],
    correct: 2,
    feedback: "3.3/1.1 = 3.0, an efficiency of 75 % on four threads. Rodas4 at 1e-8 gives 5.8/3.2 = 1.8. The gain from one shared step to a step per vessel is larger: 20.1 against 3.3 (section 6).",
    origins: ["engine", "page"],
  },
  {
    id: "dense-output", steps: [7],
    q: "A mode with |λ| = 2e4 1/s is crossed by a step of 5e-5 s. By how much, relative to the solution, can the cubic Hermite interpolant differ inside the step?",
    options: ["2.6e-3", "1.6e-4", "1.0e-2", "6.5e-4"],
    correct: 0,
    feedback: "z = λh = 1, so the defect is z⁴/384 = 1/384 = 2.6e-3. With 1e4 1/s the same step gives z = 0.5 and 1.6e-4. The factor z⁴ is why the cubic is harmless on slow modes and large on a stiff step (section 7).",
    origins: ["page"],
  },
];

// ---- recorded-run labels and the numbers the examples compute with ----------

/** Each recorded table names the case it was recorded on and the record it is read from (the engine commit where the record names one). */
export const RECORDED = {
  nox03Fair: { case: "batch/combustion/nox03_millerbowman_large", commit: "41506dbbb, docs/reviews/2026-11-22-fair-timing" },
  nox03Seulex: { case: "batch/combustion/nox03_millerbowman_large", commit: "docs/reviews/2026-11-22-seulex" },
  nox03Sparse: { case: "batch/combustion/nox03_millerbowman_large", commit: "docs/reviews/2026-11-22-sparselu-speed" },
  nox03Rhs: { case: "batch/combustion/nox03_millerbowman_large", commit: "docs/reviews/2026-11-22-rhs-speed" },
  nox02Fair: { case: "batch/combustion/nox02_millerbowman_denox", commit: "41506dbbb, docs/reviews/2026-11-22-fair-timing" },
  nox03Dense: { case: "batch/combustion/nox03_millerbowman_large", commit: "docs/reviews/2026-11-22-dense-output" },
  ignition: { case: "batch/combustion/ignition01_h2o2", commit: "recorded 2026-11-22 from the shipped ignition01 cases" },
} as const;

/** The recorded sparse factorisation of nox03: rows and multiply-adds per factor (SPARSE_ROWS prints both). */
export const NOX03_ROWS = 52;
export const NOX03_SPARSE_MULTIPLY_ADDS = 38101;

/** The window the calculator of section 1 assumes, s (an assumption of the chapter; the shipped nox03 runs to 3e-2 s). */
export const CALC_WINDOW = 3.0e-3;
