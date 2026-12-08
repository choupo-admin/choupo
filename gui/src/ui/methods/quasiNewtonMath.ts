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
  quasiNewtonMath -- the arithmetic of the chapter "Quasi-Newton methods: DFP
  and BFGS" (C641), as pure functions.  Origin of every number drawn from it:
  "page" (this file's arithmetic), never the engine's.

  WHAT IS HERE.
    * the one-variable secant (Theory Guide sec:sqp-dfp-bfgs, paragraph b);
    * the two updates in the forms of paragraph (d): DFP and BFGS on the
      curvature matrix B and on its inverse H, each checked against the
      secant condition B+ s = y by the tests;
    * Powell's damping and the skip rule, written as the engine writes them
      (src/solver/SQP.cpp, the update after the line search) so that the
      page's inexact runs use the engine's rule;
    * the worked example of paragraph (e): A = [[4,1],[1,3]], x0 = (1,1),
      exact line search, both updates from the identity;
    * a quasi-Newton run on a two-variable function with an exact or a
      backtracking line search (the paths of the Rosenbrock figure);
    * the drawing helpers: contour lines (marching squares) and the shape of
      a 2x2 curvature matrix (an ellipse, or two lines when one direction has
      no curvature).

  WHAT IS NOT HERE.  The engine's SQP (constraints, merit function, finite
  differences, the QP).  The page's runs differentiate analytically and have
  no constraint; the engine's counts on Rosenbrock are recorded in
  test/sqp_dfp_bfgs_check.cpp and are cited, not recomputed.
\*---------------------------------------------------------------------------*/

export type Vec = number[];
export type Mat = number[][];

export const dot = (a: Vec, b: Vec): number => a.reduce((t, v, i) => t + v * b[i]!, 0);
export const axpy = (a: number, x: Vec, y: Vec): Vec => x.map((v, i) => a * v + y[i]!);
export const matVec = (M: Mat, v: Vec): Vec => M.map((row) => dot(row, v));
export const matAdd = (A: Mat, B: Mat): Mat => A.map((row, i) => row.map((v, j) => v + B[i]![j]!));
export const matSub = (A: Mat, B: Mat): Mat => A.map((row, i) => row.map((v, j) => v - B[i]![j]!));
export const matScale = (c: number, A: Mat): Mat => A.map((row) => row.map((v) => c * v));
export const outer = (a: Vec, b: Vec): Mat => a.map((v) => b.map((w) => v * w));
export const identity = (n: number, c = 1): Mat => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? c : 0)));
export const norm2 = (v: Vec): number => Math.sqrt(dot(v, v));
export const normInf = (v: Vec): number => v.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
export const frobenius = (A: Mat): number => Math.sqrt(A.reduce((t, r) => t + r.reduce((u, v) => u + v * v, 0), 0));

/** Inverse of a 2x2 matrix. */
export function inv2(M: Mat): Mat {
  const [a, b] = M[0]!, [c, d] = M[1]!;
  const det = a! * d! - b! * c!;
  return [[d! / det, -b! / det], [-c! / det, a! / det]];
}

/** Solve M x = b by Gaussian elimination with partial pivoting (small n). */
export function solve(M: Mat, b: Vec): Vec {
  const n = b.length;
  const A = M.map((r, i) => [...r, b[i]!]);
  for (let k = 0; k < n; ++k) {
    let p = k;
    for (let i = k + 1; i < n; ++i) if (Math.abs(A[i]![k]!) > Math.abs(A[p]![k]!)) p = i;
    [A[k], A[p]] = [A[p]!, A[k]!];
    for (let i = k + 1; i < n; ++i) {
      const f = A[i]![k]! / A[k]![k]!;
      for (let j = k; j <= n; ++j) A[i]![j]! -= f * A[k]![j]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; --i) {
    let t = A[i]![n]!;
    for (let j = i + 1; j < n; ++j) t -= A[i]![j]! * x[j]!;
    x[i] = t / A[i]![i]!;
  }
  return x;
}

// ---- one variable: the secant -------------------------------------------------------------

/** The secant slope of f' between two points: the change in slope over the change in position. */
export const secantCurvature = (dfa: number, dfb: number, a: number, b: number): number => (dfb - dfa) / (b - a);

export interface SecantRow { k: number; x: number; slope: number; B: number; next: number }

/** The one-variable quasi-Newton iteration on f(x) = x^4/4 (slope x^3): each row holds the
 *  point, the slope there, the secant curvature from the previous two points and the next point. */
export function secantIterates(x0: number, x1: number, n: number): SecantRow[] {
  const df = (x: number): number => x * x * x;
  const rows: SecantRow[] = [];
  let a = x0, b = x1;
  for (let k = 1; k <= n; ++k) {
    const B = secantCurvature(df(a), df(b), a, b);
    const next = b - df(b) / B;
    rows.push({ k, x: b, slope: df(b), B, next });
    a = b; b = next;
  }
  return rows;
}

// ---- the updates -------------------------------------------------------------------------------

export type Update = "dfp" | "bfgs";

/** BFGS on B (Theory Guide eq. bfgs-dual; Nocedal and Wright eq. 6.19): B - Bs s'B/(s'Bs) + y y'/(s'y). */
export function bfgsB(B: Mat, s: Vec, y: Vec): Mat {
  const Bs = matVec(B, s);
  const sBs = dot(s, Bs), sy = dot(s, y);
  return matAdd(matSub(B, matScale(1 / sBs, outer(Bs, Bs))), matScale(1 / sy, outer(y, y)));
}

/** DFP on B in the direct form the engine uses (SQP.cpp, the update after the line search):
 *  B - rho (y (Bs)' + Bs y') + (rho^2 s'Bs + rho) y y', rho = 1/(s'y). */
export function dfpB(B: Mat, s: Vec, y: Vec): Mat {
  const Bs = matVec(B, s);
  const rho = 1 / dot(s, y), sBs = dot(s, Bs);
  const cross = matAdd(outer(y, Bs), outer(Bs, y));
  return matAdd(matSub(B, matScale(rho, cross)), matScale(rho * rho * sBs + rho, outer(y, y)));
}

/** DFP on the inverse H (Theory Guide eq. dfp-H): H - Hy y'H/(y'Hy) + s s'/(s'y). */
export function dfpH(H: Mat, s: Vec, y: Vec): Mat {
  const Hy = matVec(H, y);
  return matAdd(matSub(H, matScale(1 / dot(y, Hy), outer(Hy, Hy))), matScale(1 / dot(s, y), outer(s, s)));
}

/** BFGS on the inverse H, the sandwich form (Nocedal and Wright eq. 6.17). */
export function bfgsH(H: Mat, s: Vec, y: Vec): Mat {
  const n = s.length, rho = 1 / dot(s, y);
  const L = matSub(identity(n), matScale(rho, outer(s, y)));
  const R = matSub(identity(n), matScale(rho, outer(y, s)));
  const mm = (P: Mat, Q: Mat): Mat => P.map((row) => Q[0]!.map((_, j) => row.reduce((t, v, k) => t + v * Q[k]![j]!, 0)));
  return matAdd(mm(mm(L, H), R), matScale(rho, outer(s, s)));
}

/** The two pieces of the BFGS update of B, for the drawing: what is removed and what is added. */
export function bfgsPieces(B: Mat, s: Vec, y: Vec): { removed: Mat; added: Mat } {
  const Bs = matVec(B, s);
  return { removed: matScale(1 / dot(s, Bs), outer(Bs, Bs)), added: matScale(1 / dot(s, y), outer(y, y)) };
}

export interface Damped { theta: number; r: Vec; sBs: number; sy: number; sr: number; skipped: boolean }

/** Powell's damping and the skip rule, as the engine writes them (SQP.cpp, after the line search):
 *  theta = 1 when s'y >= 0.2 s'Bs, else 0.8 s'Bs/(s'Bs - s'y); r = theta y + (1 - theta) Bs;
 *  skipped when s'Bs <= 1e-14 or s'r <= 1e-14. */
export function powellDamp(B: Mat, s: Vec, y: Vec): Damped {
  const Bs = matVec(B, s);
  const sBs = dot(s, Bs), sy = dot(s, y);
  if (!(sBs > 1e-14)) return { theta: 1, r: y, sBs, sy, sr: sy, skipped: true };
  const theta = sy >= 0.2 * sBs ? 1 : (0.8 * sBs) / (sBs - sy);
  const r = y.map((v, i) => theta * v + (1 - theta) * Bs[i]!);
  const sr = dot(s, r);
  return { theta, r, sBs, sy, sr, skipped: !(sr > 1e-14) };
}

export interface Updated { B: Mat; theta: number; skipped: boolean; sy: number }

/** One update of B.  `damp` true is the engine's rule; false is the textbook (skip only when s'y <= 1e-14). */
export function updateB(B: Mat, update: Update, s: Vec, y: Vec, damp: boolean): Updated {
  const f = update === "dfp" ? dfpB : bfgsB;
  if (damp) {
    const d = powellDamp(B, s, y);
    return d.skipped ? { B, theta: d.theta, skipped: true, sy: d.sy } : { B: f(B, s, d.r), theta: d.theta, skipped: false, sy: d.sy };
  }
  const sy = dot(s, y);
  return sy > 1e-14 ? { B: f(B, s, y), theta: 1, skipped: false, sy } : { B, theta: 1, skipped: true, sy };
}

// ---- the worked example: a quadratic, exact line search -----------------------------------------

export const A_EXAMPLE: Mat = [[4, 1], [1, 3]];
export const X0_EXAMPLE: Vec = [1, 1];

export interface QuadStep {
  k: number; x: Vec; g: Vec; p: Vec; alpha: number; s: Vec; y: Vec; sy: number;
  /** The matrices after this step's update. */
  Bnext: Mat; Hnext: Mat;
}

/** The two iterations of paragraph (e) for one update, from B0 = H0 = I, exact line search on f = x'Ax/2. */
export function workedExample(update: Update, A: Mat = A_EXAMPLE, x0: Vec = X0_EXAMPLE, steps = 2): QuadStep[] {
  const out: QuadStep[] = [];
  let x = x0, B = identity(2), H = identity(2);
  for (let k = 0; k < steps; ++k) {
    const g = matVec(A, x);
    if (norm2(g) < 1e-14) break;
    const p = matVec(H, g).map((v) => -v);
    const alpha = -dot(g, p) / dot(p, matVec(A, p));
    const s = p.map((v) => alpha * v);
    const y = matVec(A, s);
    const sy = dot(s, y);
    H = update === "dfp" ? dfpH(H, s, y) : bfgsH(H, s, y);
    B = update === "dfp" ? dfpB(B, s, y) : bfgsB(B, s, y);
    x = axpy(1, s, x);
    out.push({ k, x, g, p, alpha, s, y, sy, Bnext: B, Hnext: H });
  }
  return out;
}

// ---- test functions --------------------------------------------------------------------------------

export interface Fn { id: string; label: string; f: (x: Vec) => number; grad: (x: Vec) => Vec; xStar: Vec; start: Vec;
  /** The window of the figure: [xmin, xmax, ymin, ymax] and the contour levels. */
  box: [number, number, number, number]; levels: number[] }

export const rosenbrock: Fn = {
  id: "rosenbrock", label: "Rosenbrock's valley",
  f: (x) => 100 * (x[1]! - x[0]! * x[0]!) ** 2 + (1 - x[0]!) ** 2,
  grad: (x) => [-400 * x[0]! * (x[1]! - x[0]! * x[0]!) - 2 * (1 - x[0]!), 200 * (x[1]! - x[0]! * x[0]!)],
  xStar: [1, 1], start: [-1.2, 1], box: [-1.6, 1.6, -0.6, 1.8],
  levels: [0.5, 2, 5, 10, 25, 50, 100, 200, 400],
};

export const quadratic: Fn = {
  id: "quadratic", label: "the quadratic bowl of the worked example",
  f: (x) => 0.5 * dot(x, matVec(A_EXAMPLE, x)),
  grad: (x) => matVec(A_EXAMPLE, x),
  xStar: [0, 0], start: [1, 1], box: [-1.4, 1.4, -1.2, 1.4],
  levels: [0.05, 0.2, 0.5, 1, 1.8, 3],
};

// ---- a quasi-Newton run -----------------------------------------------------------------------------

export type Search = "exact" | "backtracking";

export interface QnOptions { update: Update; search: Search; b0Scale?: number; damp?: boolean; maxIter?: number; tol?: number; c1?: number }

export interface QnRun {
  update: Update; search: Search;
  path: Vec[]; f: number[]; gnorm: number[];
  iterations: number; fEvals: number; gEvals: number;
  theta: number[]; skipped: number;
  B: Mat; converged: boolean; reason: string;
}

/** The exact line search: the first stationary point of phi(a) = f(x + a p) along the ray, found
 *  by doubling until the slope phi' turns non-negative and then bisecting. */
function exactStep(fn: Fn, x: Vec, p: Vec, counts: { g: number }): number {
  const dphi = (a: number): number => { counts.g += 1; return dot(fn.grad(axpy(a, p, x)), p); };
  let lo = 0, hi = 1e-6 / Math.max(1, norm2(p));
  let guard = 0;
  while (dphi(hi) < 0 && guard++ < 80) { lo = hi; hi *= 2; }
  for (let i = 0; i < 55; ++i) {
    const mid = 0.5 * (lo + hi);
    if (dphi(mid) < 0) lo = mid; else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** Run a quasi-Newton minimisation from B0 = b0Scale I.  `damp` defaults to the engine's rule for
 *  the backtracking search (where s'y > 0 is not guaranteed) and to none for the exact search. */
export function runQn(fn: Fn, x0: Vec, o: QnOptions): QnRun {
  const maxIter = o.maxIter ?? 300, tol = o.tol ?? 1e-6, c1 = o.c1 ?? 1e-4;
  const damp = o.damp ?? (o.search === "backtracking");
  let x = x0, B = identity(x0.length, o.b0Scale ?? 1);
  const counts = { g: 1 };
  let fEvals = 1;
  let g = fn.grad(x), fx = fn.f(x);
  const path = [x], f = [fx], gnorm = [normInf(g)], theta: number[] = [];
  let skipped = 0, it = 0, reason = "iteration limit";
  let converged = false;
  while (it < maxIter) {
    if (normInf(g) <= tol) { converged = true; reason = "the gradient is below the tolerance"; break; }
    const p = solve(B, g).map((v) => -v);
    let alpha: number;
    if (o.search === "exact") alpha = exactStep(fn, x, p, counts);
    else {
      alpha = 1;
      const gp = dot(g, p);
      for (let k = 0; k < 60; ++k) {
        fEvals += 1;
        if (fn.f(axpy(alpha, p, x)) <= fx + c1 * alpha * gp) break;
        alpha *= 0.5;
      }
    }
    const s = p.map((v) => alpha * v);
    const xn = axpy(1, s, x);
    const gn = fn.grad(xn); counts.g += 1;
    const y = gn.map((v, i) => v - g[i]!);
    const up = updateB(B, o.update, s, y, damp);
    B = up.B; theta.push(up.theta); if (up.skipped) skipped += 1;
    x = xn; g = gn; fx = fn.f(x); fEvals += o.search === "exact" ? 1 : 0;
    path.push(x); f.push(fx); gnorm.push(normInf(g));
    it += 1;
    if (norm2(s) < 1e-16) { reason = "the step vanished"; break; }
  }
  return { update: o.update, search: o.search, path, f, gnorm, iterations: it, fEvals, gEvals: counts.g, theta, skipped, B, converged, reason };
}

// ---- drawing helpers ---------------------------------------------------------------------------------

/** Marching squares: the segments of the level set f = c over a grid on the box. */
export function contourSegments(f: (x: Vec) => number, box: [number, number, number, number], c: number, n = 70): [number, number, number, number][] {
  const [x0, x1, y0, y1] = box;
  const xs = (i: number): number => x0 + ((x1 - x0) * i) / n;
  const ys = (j: number): number => y0 + ((y1 - y0) * j) / n;
  const v: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => f([xs(i), ys(j)]) - c));
  const segs: [number, number, number, number][] = [];
  const cross = (xa: number, ya: number, va: number, xb: number, yb: number, vb: number): [number, number] => {
    const t = va / (va - vb);
    return [xa + t * (xb - xa), ya + t * (yb - ya)];
  };
  for (let i = 0; i < n; ++i) for (let j = 0; j < n; ++j) {
    const c00 = v[i]![j]!, c10 = v[i + 1]![j]!, c11 = v[i + 1]![j + 1]!, c01 = v[i]![j + 1]!;
    const pts: [number, number][] = [];
    if ((c00 < 0) !== (c10 < 0)) pts.push(cross(xs(i), ys(j), c00, xs(i + 1), ys(j), c10));
    if ((c10 < 0) !== (c11 < 0)) pts.push(cross(xs(i + 1), ys(j), c10, xs(i + 1), ys(j + 1), c11));
    if ((c01 < 0) !== (c11 < 0)) pts.push(cross(xs(i), ys(j + 1), c01, xs(i + 1), ys(j + 1), c11));
    if ((c00 < 0) !== (c01 < 0)) pts.push(cross(xs(i), ys(j), c00, xs(i), ys(j + 1), c01));
    if (pts.length === 2) segs.push([pts[0]![0], pts[0]![1], pts[1]![0], pts[1]![1]]);
    else if (pts.length === 4) {
      segs.push([pts[0]![0], pts[0]![1], pts[1]![0], pts[1]![1]]);
      segs.push([pts[2]![0], pts[2]![1], pts[3]![0], pts[3]![1]]);
    }
  }
  return segs;
}

export interface Shape2 { kind: "ellipse" | "lines" | "open"; lam: [number, number]; vec: [Vec, Vec] }

/** The shape of the level set z'Mz = 1 of a symmetric 2x2 matrix: eigenvalues and eigenvectors,
 *  and whether it is an ellipse (a bowl), two parallel lines (no curvature along one direction)
 *  or open (a saddle or worse). */
export function shapeOf(M: Mat): Shape2 {
  const a = M[0]![0]!, b = 0.5 * (M[0]![1]! + M[1]![0]!), d = M[1]![1]!;
  const tr = a + d, det = a * d - b * b;
  const disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
  const l1 = tr / 2 + disc, l2 = tr / 2 - disc;
  const ev = (l: number, first: boolean): Vec => {
    if (Math.abs(b) <= 1e-14) return (a >= d) === first ? [1, 0] : [0, 1];   // diagonal: the axes, larger entry first
    const v = [l - d, b];
    const nv = norm2(v);
    return [v[0]! / nv, v[1]! / nv];
  };
  const eps = 1e-9 * Math.max(1, Math.abs(l1));
  const kind = l2 > eps ? "ellipse" : (Math.abs(l2) <= eps && l1 > eps ? "lines" : "open");
  return { kind, lam: [l1, l2], vec: [ev(l1, true), ev(l2, false)] };
}

/** Points of z'Mz = c for an ellipse (empty otherwise). */
export function ellipsePoints(M: Mat, c: number, n = 72): Vec[] {
  const sh = shapeOf(M);
  if (sh.kind !== "ellipse") return [];
  const r1 = Math.sqrt(c / sh.lam[0]), r2 = Math.sqrt(c / sh.lam[1]);
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = (2 * Math.PI * k) / n;
    return [r1 * Math.cos(t) * sh.vec[0][0]! + r2 * Math.sin(t) * sh.vec[1][0]!, r1 * Math.cos(t) * sh.vec[0][1]! + r2 * Math.sin(t) * sh.vec[1][1]!];
  });
}

/** The size of the difference between a learnt matrix and the true one, relative to the true one. */
export const relativeError = (B: Mat, A: Mat): number => frobenius(matSub(B, A)) / frobenius(A);

// ---- reading the engine's own log ---------------------------------------------------------------------------

export interface SqpRow {
  iter: number; f: number; gradL: number; maxH: number; maxG: number; alpha: number; theta: number; mu: number; note: string;
}

export interface SqpLog {
  /** "BFGS" or "DFP", from the method line (`damped-BFGS` / `damped-DFP`); null when no method line was found. */
  update: "BFGS" | "DFP" | null;
  /** The paragraph that begins [hessian update], when the run printed one. */
  announce: string | null;
  /** The table header carried the suffix [B update: DFP]. */
  headerTag: boolean;
  rows: SqpRow[];
  iterations: number | null;
  simulatorRuns: number | null;
  status: string | null;
  objective: number | null;
  stationarity: number | null;
  /** (name, lambda) of each constraint of the multiplier block. */
  multipliers: { name: string; lambda: number; active: boolean }[];
}

const NUM = String.raw`[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?`;
const ROW = new RegExp(String.raw`^\s{2}(\d+)\s+(${NUM})\s+(${NUM})\s+(${NUM})\s+(${NUM})\s+(${NUM})\s+(${NUM})\s+(${NUM})\s*(.*)$`);

/** Read what the SQP printed: the method line, the [hessian update] paragraph, the iteration table
 *  between its header and the optimum block, the optimum block's numbers and multipliers.  Lines
 *  that the table interleaves (the speciation's [chain] lines) are ignored. */
export function parseSqpLog(log: string | null): SqpLog {
  const out: SqpLog = { update: null, announce: null, headerTag: false, rows: [], iterations: null, simulatorRuns: null,
    status: null, objective: null, stationarity: null, multipliers: [] };
  if (!log) return out;
  const lines = log.split("\n");
  let inTable = false, inOptimum = false, inMult = false;
  for (let i = 0; i < lines.length; ++i) {
    const L = lines[i]!;
    const m = /method:\s+sqp\s+\(line-search,\s+damped-(BFGS|DFP)/.exec(L);
    if (m) out.update = m[1] as "BFGS" | "DFP";
    if (L.includes("[hessian update]")) {
      const para = [L];
      for (let k = i + 1; k < lines.length && lines[k]!.trim() !== "" && !/^\s+iter\s+f\s/.test(lines[k]!); ++k) para.push(lines[k]!);
      out.announce = para.map((x) => x.trim()).join(" ").replace(/\s+/g, " ");
    }
    if (/iter\s+f\s+\|\|gradL\|\|/.test(L)) { inTable = true; out.headerTag = L.includes("[B update: DFP]"); continue; }
    if (L.includes("Optimum (SQP)")) { inTable = false; inOptimum = true; continue; }
    if (inTable) {
      const r = ROW.exec(L);
      if (r) out.rows.push({ iter: +r[1]!, f: +r[2]!, gradL: +r[3]!, maxH: +r[4]!, maxG: +r[5]!, alpha: +r[6]!, theta: +r[7]!, mu: +r[8]!, note: r[9]!.trim() });
    }
    if (inOptimum) {
      let q: RegExpExecArray | null;
      if ((q = /status:\s+(.*)$/.exec(L))) out.status = q[1]!.trim();
      if ((q = /iterations:\s+(\d+)\s+simulator runs:\s+(\d+)/.exec(L))) { out.iterations = +q[1]!; out.simulatorRuns = +q[2]!; }
      if ((q = new RegExp(String.raw`best objective:\s+(${NUM})`).exec(L))) out.objective = +q[1]!;
      if (L.includes("Lagrange multipliers")) inMult = true;
      else if (inMult && (q = new RegExp(String.raw`^\s+(\S+)\s+\((?:inequality|equality)\)\s+lambda\s*=\s*(${NUM})(.*)$`).exec(L)))
        out.multipliers.push({ name: q[1]!, lambda: +q[2]!, active: q[3]!.includes("ACTIVE") });
      else if (inMult && L.trim().startsWith("---")) inMult = false;
      if ((q = new RegExp(String.raw`stationarity\s+\|\|grad L\|\|inf\s*=\s*(${NUM})`).exec(L))) out.stationarity = +q[1]!;
    }
  }
  return out;
}

/** The Hessian of Rosenbrock's function, for the comparison at the minimum. */
export const rosenbrockHessian = (x: Vec): Mat => [[1200 * x[0]! * x[0]! - 400 * x[1]! + 2, -400 * x[0]!], [-400 * x[0]!, 200]];
