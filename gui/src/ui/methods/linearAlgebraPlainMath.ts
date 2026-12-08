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
  linearAlgebraPlainMath -- the numbers behind the plain-words schematics
  (LinearAlgebraPlainFigures, DEV.md 4c C652).  Nothing a figure shows is typed:
  the Newton step, the two valley steps, the contours and eigen-directions of a
  2x2 table, the Jacobian patterns and the BFGS iterates are computed here.
\*---------------------------------------------------------------------------*/

export type V2 = [number, number];
export type M2 = [[number, number], [number, number]];

/** One Newton step in one unknown: x - f(x)/f'(x). */
export const newtonStep1D = (f: (x: number) => number, df: (x: number) => number, x: number): number =>
  x - f(x) / df(x);

/** The tangent of f at x as a function: f(x) + f'(x) (t - x). */
export const tangentAt = (f: (x: number) => number, df: (x: number) => number, x: number) =>
  (t: number): number => f(x) + df(x) * (t - x);

/** A minimum in one unknown of a parabola g = k/2 (x - xs)^2: slope, curvature, step -g'/g''. */
export function parabolaStep(k: number, xs: number, x: number): { slope: number; curvature: number; step: number } {
  const slope = k * (x - xs);
  return { slope, curvature: k, step: -slope / k };
}

/** Jacobian sparsity of an n-tray column: a band (each tray sees itself and its neighbours). */
export const bandPattern = (n: number): boolean[][] =>
  Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => Math.abs(i - j) <= 1));

/** With Murphree each tray's vapour sees every tray below: the upper part fills in. */
export const murphreePattern = (n: number): boolean[][] =>
  Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => j >= i - 1));

/** Eigen-decomposition of a symmetric 2x2, eigenvalues descending, unit eigenvectors. */
export function eig2(A: M2): { val: V2; vec: [V2, V2] } {
  const a = A[0][0], b = A[0][1], d = A[1][1];
  const m = (a + d) / 2, r = Math.hypot((a - d) / 2, b);
  const l1 = m + r, l2 = m - r;
  const th = 0.5 * Math.atan2(2 * b, a - d);
  const v1: V2 = [Math.cos(th), Math.sin(th)];
  const v2: V2 = [-Math.sin(th), Math.cos(th)];
  return { val: [l1, l2], vec: [v1, v2] };
}

/** The level set 1/2 x'Ax = c as polylines (bowl: ellipse, saddle: hyperbola, ridge: lines), |coordinate| <= ext. */
export function contourPolylines(A: M2, c: number, ext: number, n = 90): V2[][] {
  const { val: [l1, l2], vec: [e1, e2] } = eig2(A);
  const tol = 1e-12;
  const toXY = (u: number, v: number): V2 => [u * e1[0] + v * e2[0], u * e1[1] + v * e2[1]];
  const out: V2[][] = [];
  const span = ext * 1.5;
  const line = (f: (t: number) => V2): V2[] => Array.from({ length: n + 1 }, (_, i) => f(-span + (2 * span * i) / n));
  if (l1 > tol && l2 > tol) {
    if (c > 0) {
      const ru = Math.sqrt(2 * c / l1), rv = Math.sqrt(2 * c / l2);
      out.push(Array.from({ length: n + 1 }, (_, i) => {
        const t = (2 * Math.PI * i) / n;
        return toXY(ru * Math.cos(t), rv * Math.sin(t));
      }));
    }
  } else if (l1 > tol && l2 < -tol) {
    // l1 u^2 + l2 v^2 = 2c
    if (c >= 0) {
      for (const s of [1, -1]) out.push(line((v) => toXY(s * Math.sqrt((2 * c + (-l2) * v * v) / l1), v)));
    }
    if (c <= 0) {
      for (const s of [1, -1]) out.push(line((u) => toXY(u, s * Math.sqrt((-2 * c + l1 * u * u) / -l2))));
    }
  } else if (l1 > tol && Math.abs(l2) <= tol) {
    if (c > 0) for (const s of [1, -1]) out.push(line((v) => toXY(s * Math.sqrt(2 * c / l1), v)));
  }
  return out;
}

/** Direction of each eigenvector with the sign of the curvature along it: up (+), down (-), flat (0). */
export function eigenDirections(A: M2): { dir: V2; val: number; kind: "up" | "down" | "flat" }[] {
  const { val, vec } = eig2(A);
  const kindOf = (v: number): "up" | "down" | "flat" => (Math.abs(v) < 1e-12 ? "flat" : v > 0 ? "up" : "down");
  return [
    { dir: vec[0], val: val[0], kind: kindOf(val[0]) },
    { dir: vec[1], val: val[1], kind: kindOf(val[1]) },
  ];
}

const mv = (A: M2, x: V2): V2 => [A[0][0] * x[0] + A[0][1] * x[1], A[1][0] * x[0] + A[1][1] * x[1]];
const dot = (a: V2, b: V2): number => a[0] * b[0] + a[1] * b[1];
const solve2 = (B: M2, g: V2): V2 => {
  const det = B[0][0] * B[1][1] - B[0][1] * B[1][0];
  return [(B[1][1] * g[0] - B[0][1] * g[1]) / det, (-B[1][0] * g[0] + B[0][0] * g[1]) / det];
};

/** The true bowl of the Theory Guide worked example (sec:sqp-dfp-bfgs (e)). */
export const BFGS_A: M2 = [[4, 1], [1, 3]];
export const BFGS_X0: V2 = [1, 1];

/**
 * BFGS on f = 1/2 x'Ax from x0, B0 = I, exact line search (the Theory Guide's
 * worked example).  Returns the iterates and B_0..B_steps.  Plain BFGS update
 *   B+ = B - B s s'B / (s'Bs) + y y' / (s'y),  y = A s on a quadratic.
 */
export function bfgsOnQuadratic(A: M2, x0: V2, steps: number): { x: V2[]; B: M2[] } {
  let x = x0;
  let B: M2 = [[1, 0], [0, 1]];
  const xs: V2[] = [x], Bs: M2[] = [B];
  for (let k = 0; k < steps; k++) {
    const g = mv(A, x);
    const p0 = solve2(B, g);
    const p: V2 = [-p0[0], -p0[1]];
    const alpha = -dot(g, p) / dot(p, mv(A, p));
    const s: V2 = [alpha * p[0], alpha * p[1]];
    const y = mv(A, s);
    const Bsv = mv(B, s);
    const sBs = dot(s, Bsv), sy = dot(s, y);
    if (!(sy > 1e-14) || !(sBs > 1e-14)) break;
    B = [
      [B[0][0] - (Bsv[0] * Bsv[0]) / sBs + (y[0] * y[0]) / sy, B[0][1] - (Bsv[0] * Bsv[1]) / sBs + (y[0] * y[1]) / sy],
      [B[1][0] - (Bsv[1] * Bsv[0]) / sBs + (y[1] * y[0]) / sy, B[1][1] - (Bsv[1] * Bsv[1]) / sBs + (y[1] * y[1]) / sy],
    ];
    x = [x[0] + s[0], x[1] + s[1]];
    xs.push(x); Bs.push(B);
  }
  return { x: xs, B: Bs };
}
