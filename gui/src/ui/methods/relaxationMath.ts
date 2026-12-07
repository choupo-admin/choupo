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
  relaxationMath -- the arithmetic of the `relaxation` EduTool (DEV.md 4c
  C246), the ENTRY page of the numerics path.  TWO PLANES, as in wegsteinMath.

  PLANE B (the transparent one) is a ONE-variable linear fixed point
  `x = G(x)` written in the error u = x - x*, so that one dimensionless number
  governs everything:

        u+ = a u            direct substitution
        u+ = (1 - w) u + w a u = (1 - w + w a) u        relaxation, factor w

  `a` is the loop gain (the slope of G).  The relaxed iteration is the same
  iteration on the map H(x) = (1 - w) x + w G(x), whose slope is the EFFECTIVE
  slope 1 - w + w a.  That is the whole lesson in three lines: the iteration
  converges iff |1 - w + w a| < 1, a w < 1 tames a < -1 (the oscillating
  loop), and no w <= 1 rescues a >= 1 (the runaway loop), because then
  1 - w + w a = 1 + w (a - 1) >= 1.

  THE OPTIMAL FACTOR.  Setting the effective slope to zero gives
  w* = 1 / (1 - a): the relaxed iteration then lands on the fixed point in one
  pass (for a linear G).  w* <= 1 only for a <= 0, so for 0 < a < 1 the optimal
  factor is an OVER-relaxation (w* > 1), which `recycleRelaxation` refuses
  (0 < w <= 1, src/unitOperations/flowsheet/Flowsheet.cpp) and which Wegstein
  reaches by itself.

  WEGSTEIN IS THIS SAME FORMULA with w = 1 - q chosen from the last two
  iterates: the engine's update x+ = q x + (1 - q) G(x)
  (src/solver/Wegstein.cpp:51-96) is (1 - w) x + w G(x) with w = 1 - q.  On a
  linear G the secant slope is a exactly, so the unclamped coefficient is
  q = a/(a - 1) and w = 1 - q = 1/(1 - a) = w*.  So an unclamped Wegstein IS
  the optimal relaxation, found by itself -- and the clamp [qMin, qMax] is a
  clamp on w.  Wegstein's step is driven here by the page's own transcription
  `wegsteinStep` (wegsteinMath.ts), not by a second copy.

  NEWTON is the limit where the whole slope is used: u+ = u - r(u)/r'(u) with
  r = G(x) - x, r' = a - 1, so u+ = 0 in ONE step for any a != 1 (and no step
  at a = 1, where r' = 0).  Its globalisation is not a fixed factor: the
  engine's line search shortens only the steps that need it
  (src/solver/NewtonND.cpp, Armijo), which is why a fixed factor is the wrong
  default for Newton and a step CAP is the honest knob.

  PLANE A is the engine: `recycleSolver directSubstitution; recycleRelaxation
  w;` on process03_recycle, the tear residual per pass read from three runs.
  This module contributes only the dict overrides that ask for them.
\*---------------------------------------------------------------------------*/

import type { DictOverride } from "../../case/methodRun.js";
import { wegsteinStep } from "./wegsteinMath.js";

// ---- The map ----------------------------------------------------------------

/** The loop gain's range on the controls.  |a| = 2 lies far outside what a
 *  plant has, so that both failures (overshoot and runaway) are drawn. */
export const GAIN_MIN = -2;
export const GAIN_MAX = 2;
/** The relaxation factor's range on the (a, w) map.  The engine's key is
 *  0 < w <= 1; the map continues to 2 so that the over-relaxed region, which
 *  Wegstein reaches, is drawn and labelled as outside the key's range. */
export const W_MIN = 0.05;
export const W_MAX = 2;
/** The engine's own bound on `recycleRelaxation`. */
export const ENGINE_W_MAX = 1;

/** Default clamp of the engine's recycle Wegstein
 *  (src/unitOperations/flowsheet/Flowsheet.cpp, recycleWegsteinQmin/Qmax). */
export const ENGINE_QMIN = -1;
export const ENGINE_QMAX = 0;
/** The open clamp of the Wegstein comparison (a clamp wide enough to leave q alone). */
export const OPEN_QMIN = -5;
export const OPEN_QMAX = 0.99;

/** The slope of the relaxed iteration, 1 - w + w a. */
export const effectiveSlope = (a: number, w: number): number => 1 - w + w * a;

/** w* = 1/(1 - a): the factor that makes the effective slope zero.  Null at
 *  a >= 1, where no finite POSITIVE factor does: at a > 1 the zero-slope
 *  factor 1/(1 - a) exists but is negative (a reversed step, Wegstein's
 *  q = 1 - w > 1), off this page's w > 0 plane; at a = 1 none exists. */
export const optimalW = (a: number): number | null =>
  a < 1 ? 1 / (1 - a) : null;

/** True iff the relaxed iteration contracts: |1 - w + w a| < 1. */
export const converges = (a: number, w: number): boolean =>
  Math.abs(effectiveSlope(a, w)) < 1;

/** Passes to shrink the error by `factor` (default 1e-6), or null when the
 *  iteration does not contract.  slope 0 means one pass. */
export function passesToReduce(a: number, w: number, factor = 1e-6): number | null {
  const s = Math.abs(effectiveSlope(a, w));
  if (!(s < 1)) return null;
  if (s === 0) return 1;
  return Math.ceil(Math.log(factor) / Math.log(s));
}

/** The four regions of the (a, w) map, for the legend and the tests. */
export type Region = "converges" | "oscillates-out" | "runaway" | "neutral";
export function region(a: number, w: number): Region {
  const s = effectiveSlope(a, w);
  if (Math.abs(s) < 1) return "converges";
  if (a >= 1) return "runaway";
  return s <= -1 ? "oscillates-out" : "neutral";
}

// ---- Driving the four methods on the toy -----------------------------------

export type Method = "direct" | "relaxed" | "wegstein" | "newton";

export interface Run {
  /** |x_k - x*| per pass, starting at the seed error (1). */
  err: number[];
  /** The iterates u_k = x_k - x* (signed), for the cobweb. */
  u: number[];
  /** What the iteration did at the end. */
  stop: "converged" | "cap" | "diverged";
}

export interface DriveOpts {
  maxIter?: number;
  /** Stop when |u| < tol. */
  tol?: number;
  qMin?: number;
  qMax?: number;
}

const DIVERGED = 1e6;

/** One method on the linear toy.  The seed error is 1 (x0 = x* + 1).  G is
 *  G(x) = x* + a (x - x*), so with x* = 0 the iterate IS the error. */
export function drive(
  method: Method, a: number, w: number, o: DriveOpts = {},
): Run {
  const maxIter = o.maxIter ?? 30;
  const tol = o.tol ?? 1e-12;
  const qMin = o.qMin ?? ENGINE_QMIN, qMax = o.qMax ?? ENGINE_QMAX;
  const u: number[] = [1];
  let prev: { x: number[]; gx: number[] } | null = null;
  let stop: Run["stop"] = "cap";
  for (let k = 0; k < maxIter; ++k) {
    const x = u[k] as number;
    if (Math.abs(x) < tol) { stop = "converged"; break; }
    if (!Number.isFinite(x) || Math.abs(x) > DIVERGED) { stop = "diverged"; break; }
    const gx = a * x;
    let next: number;
    switch (method) {
      case "direct": next = gx; break;
      case "relaxed": next = (1 - w) * x + w * gx; break;
      case "wegstein": {
        const st = wegsteinStep([x], [gx], prev, qMin, qMax)[0];
        next = st ? st.next : gx;
        prev = { x: [x], gx: [gx] };
        break;
      }
      case "newton":
        //  r = G(x) - x, r' = a - 1 : exact for a linear G.
        next = Math.abs(a - 1) < 1e-12 ? x : x - (gx - x) / (a - 1);
        break;
    }
    u.push(next);
  }
  return { err: u.map(Math.abs), u, stop };
}

// ---- Plane A: the engine half ----------------------------------------------

/** The recycle witness the engine half runs; the same case the Wegstein page
 *  uses, so the two pages agree on what a real recycle looks like. */
export const RELAXATION_WITNESS = "steady/flowsheets/process03_recycle";
/** The three factors the engine half compares. */
export const ENGINE_W_VALUES = [0.3, 0.6, 1.0] as const;

const SOLVER_DICT = "system/solverDict";

/** The overrides that put the witness on direct substitution with factor w:
 *  the shipped `recycleSolver Newton;` becomes `directSubstitution`, and the
 *  one new key is appended (a knob can replace a declared value, not add a
 *  key, so the append is its own override kind).  Nothing else changes. */
export function relaxationOverrides(w: number): DictOverride[] {
  return [
    { file: SOLVER_DICT, key: "recycleSolver", word: "directSubstitution" },
    { file: SOLVER_DICT, append: `recycleRelaxation ${w};` },
  ];
}

// ---- Inexact inner solves on the same toy (step 8) -------------------------
//
//  Each outer pass needs G(x), and G is itself the answer of an inner
//  iteration that gains INNER_DECADES decades of accuracy per inner
//  iteration (a declared assumption, not a Choupo number).  Stopping the
//  inner solve at tolerance tau leaves an error of up to tau in G, so the
//  relaxed outer pass is
//
//      u+ = (1 - w) u + w (a u + tau).
//
//  Exact: tau = INEXACT_TIGHT on every pass.  Inexact: tau_k = min(cap,
//  max(tight, eta |u_k|)), the engine's rule with the outer mistake in place
//  of the previous coefficient change (the rate-based segment's inner tolerance); and the
//  outer loop ends only on a pass whose tolerance was the tight one (the
//  engine's `fullTol`).  The inner solve starts from the
//  previous pass's result, so it must close the gap between the last two
//  iterates: its work is max(1, ceil(log10(gap / tau))) inner iterations,
//  the seed gap being 1.

export const INNER_DECADES = 1;
export const INEXACT_TIGHT = 1e-10;
export const INEXACT_CAP = 1e-3;
export const INEXACT_OUTER_TOL = 1e-6;

// ---- Reading the engine's own recycle log ----------------------------------

/** The change of the tear vector per pass, |G(x) - x|_2, as the engine prints
 *  it in its "Recycle outer loop" table (rows `it  |Δtear|2  |F_tear|  unit`).
 *  Empty when the log carries no such table. */
export function tearDeltas(log: string | null | undefined): number[] {
  const out: number[] = [];
  let inTable = false;
  for (const raw of (log ?? "").split("\n")) {
    if (/^Recycle outer loop/.test(raw)) { inTable = true; continue; }
    if (!inTable) continue;
    if (/^Recycle converged|^WARNING: recycle/.test(raw)) break;
    const m = /^\s*(\d+)\s+([0-9]+(?:\.[0-9]+)?(?:e[+-]?\d+)?)\s+[0-9.]+\s+\S+\s*$/.exec(raw);
    if (m && Number(m[1]) === out.length) out.push(Number(m[2]));
  }
  return out;
}

/** The pass count the engine reports in its verdict line, or null. */
export function passCount(log: string | null | undefined): number | null {
  const m = /Recycle converged in (\d+) /.exec(log ?? "");
  return m ? Number(m[1]) : null;
}

/** The geometric mean of the last `n` ratios of successive entries: the
 *  asymptotic decay ratio of a series, or null when it is too short or
 *  holds a non-positive entry. */
export function asymptoticRatio(series: readonly number[], n = 3): number | null {
  if (series.length < n + 1) return null;
  const tail = series.slice(series.length - n - 1);
  if (tail.some((v) => !(v > 0))) return null;
  return Math.pow((tail[n] as number) / (tail[0] as number), 1 / n);
}

export interface InexactRun {
  outer: number;
  inner: number;
  tau: number[];
  stop: "converged" | "cap" | "diverged";
}

/** The relaxed toy with each pass's inner solve stopped at tau_k.  eta = 0
 *  is the exact (always tight) run. */
export function inexactDrive(a: number, w: number, eta: number): InexactRun {
  const maxOuter = 200;
  let u = 1, gap = 1;
  let inner = 0;
  const tau: number[] = [];
  for (let k = 0; k < maxOuter; ++k) {
    const t = eta <= 0 ? INEXACT_TIGHT
      : Math.min(INEXACT_CAP, Math.max(INEXACT_TIGHT, eta * Math.abs(u)));
    tau.push(t);
    inner += Math.max(1, Math.ceil(Math.log10(gap / t) / INNER_DECADES));
    const next = (1 - w) * u + w * (a * u + t);
    gap = Math.abs(next - u);
    u = next;
    if (!Number.isFinite(u) || Math.abs(u) > 1e6)
      return { outer: k + 1, inner, tau, stop: "diverged" };
    if (Math.abs(u) < INEXACT_OUTER_TOL && t <= INEXACT_TIGHT)
      return { outer: k + 1, inner, tau, stop: "converged" };
  }
  return { outer: maxOuter, inner, tau, stop: "cap" };
}
