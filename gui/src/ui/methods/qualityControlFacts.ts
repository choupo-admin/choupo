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
/*---------------------------------------------------------------------------*\
  qualityControlFacts -- what the chapter `quality-control` (BACKLOG C416) says
  and draws.  THE ENGINE'S: qualityControlTable.json, the CO content of some
  22 000 lots recorded by bin/curate/c416_quality_rows.py, with the four random
  inputs of each lot.  THE PAGE'S: statistics of those lots, every function
  marked `page`.  No reactor is computed here.
\*---------------------------------------------------------------------------*/

import table from "./qualityControlTable.json";
import { arl, chi2Quantile, normalWithin, shewhartExceed } from "./faultDiagnosisMath.js";
import type { PanelKnob } from "./knobPanel.js";

export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");

// ---- the engine's rows ------------------------------------------------------------------------------

export type InputId = "T" | "steam" | "P" | "activity";
export type SetId = keyof typeof table.sets;
export const INPUTS: readonly InputId[] = ["T", "steam", "P", "activity"];
export const INPUT_NAME: Record<InputId, string> = { T: "temperature", steam: "steam flow", P: "pressure", activity: "catalyst activity" };

/** CO of the dry product gas, mol %, one number per lot. */
export const SETS: Record<SetId, readonly number[]> = table.sets;
export const Z: Record<InputId, readonly number[]> = table.z;
export const BASE = table.base, SCATTER = table.scatter, CO_FEED = table.coFeed;
export const DRIFT = table.drift, DRIFT_SPEC = table.driftSpec;
export const TAMPER = table.tamper, TAMPER_SPEC = table.tamperSpec;
export const CURVE_T = table.curveT, CURVE_STEAM = table.curveSteam, CURVE_ACTIVITY = table.curveActivity;
export const SLOPES = table.slopes;
export const AS_RUN = SETS.asRun;

/** page: CO at temperature t on the recorded curve, on the straight line between two runs 2 K apart. */
export function coAt(t: number, of: readonly number[] = CURVE_T.co): number {
  const i = Math.max(1, CURVE_T.T.findIndex((q) => q >= t)), a = CURVE_T.T[i - 1]!, b = CURVE_T.T[i]!;
  return of[i - 1]! + ((t - a) / (b - a)) * (of[i]! - of[i - 1]!);
}

/** Declared by the chapter: the customer's limit, mol % CO in the dry gas. */
export const LIMIT = 6.5;
export const WIDER_LIMIT = 6.6;

/** The input that the engine received in lot i (from 0) of the process as run. */
export const inputOf = (k: InputId, i: number): number => (k === "T" ? BASE.T + SCATTER.T * Z.T[i]! : BASE[k] * (1 + SCATTER[k] * Z[k][i]!));
/** Activity of the catalyst in lot i (from 0) of the drift, without the scatter of the lot. */
export const driftActivity = (i: number): number => 1 - DRIFT_SPEC.perLot * Math.max(0, i + 1 - DRIFT_SPEC.steady);

// ---- the page's arithmetic: one sample ---------------------------------------------------------------

/** page */
export const mean = (y: readonly number[]): number => y.reduce((s, v) => s + v, 0) / y.length;
/** page: standard deviation with n - 1. */
export function sd(y: readonly number[]): number { const m = mean(y); return Math.sqrt(y.reduce((s, v) => s + (v - m) ** 2, 0) / (y.length - 1)); }
/** page: third moment over the cube of the standard deviation; zero for a symmetric sample. */
export function skewness(y: readonly number[]): number {
  const m = mean(y), v2 = y.reduce((s, v) => s + (v - m) ** 2, 0) / y.length;
  return y.reduce((s, v) => s + (v - m) ** 3, 0) / y.length / v2 ** 1.5;
}
/** page */
export const above = (y: readonly number[], limit: number): number => y.filter((v) => v > limit).length;
export const below = (y: readonly number[], limit: number): number => y.filter((v) => v < limit).length;
/** page: standard error of a count of independent rare events. */
export const countError = (n: number): number => Math.sqrt(n);
/** page: capability index for one upper limit. */
export const cpkUpper = (m: number, s: number, limit: number): number => (limit - m) / (3 * s);
export const cpkOf = (y: readonly number[], limit: number): number => cpkUpper(mean(y), sd(y), limit);
/** page: Bissell's standard error of a one-sided capability index estimated from n lots. */
export const bissell = (c: number, n: number): number => Math.sqrt(1 / (9 * n) + (c * c) / (2 * (n - 1)));
/** page: probability that a Gaussian value lies more than z standard deviations above its mean. */
export const upperTail = (z: number): number => (z >= 0 ? 0.5 * (1 - normalWithin(z)) : 1 - 0.5 * (1 - normalWithin(-z)));
/** page: share of a Gaussian population with this index beyond the limit. */
export const gaussFails = (c: number): number => upperTail(3 * c);
/** page: 95 % range of s / sigma in samples of n Gaussian values, from the chi-square distribution. */
export const sRange = (n: number): [number, number] => [Math.sqrt(chi2Quantile(0.025, n - 1) / (n - 1)), Math.sqrt(chi2Quantile(0.975, n - 1) / (n - 1))];
/** page: consecutive samples of n lots. */
export const samples = (y: readonly number[], n: number): number[][] => Array.from({ length: Math.floor(y.length / n) }, (_, i) => y.slice(i * n, (i + 1) * n));
/** page: the values that hold the middle `share` of a list. */
export function middle(v: readonly number[], share = 0.95): [number, number] {
  const s = [...v].sort((a, b) => a - b), at = (p: number): number => { const x = p * (s.length - 1), i = Math.floor(x); return s[i]! + (x - i) * ((s[i + 1] ?? s[i]!) - s[i]!); };
  return [at((1 - share) / 2), at((1 + share) / 2)];
}
/** page: counts in bins of width w from lo. */
export function histogram(y: readonly number[], lo: number, hi: number, w: number): { x: number; n: number }[] {
  const bins = Array.from({ length: Math.round((hi - lo) / w) }, (_, i) => ({ x: lo + i * w, n: 0 }));
  for (const v of y) { const i = Math.floor((v - lo) / w + 1e-9); if (i >= 0 && i < bins.length) bins[i]!.n++; }
  return bins;
}
/** page: correlation coefficient. */
export function correlation(a: readonly number[], b: readonly number[]): number {
  const ma = mean(a), mb = mean(b);
  return a.reduce((s, v, i) => s + (v - ma) * (b[i]! - mb), 0) / Math.sqrt(a.reduce((s, v) => s + (v - ma) ** 2, 0) * b.reduce((s, v) => s + (v - mb) ** 2, 0));
}

// ---- the page's arithmetic: propagation -----------------------------------------------------------------

type SlopeRows = (typeof SLOPES)["537"];
export const slopeRows = (t: 537 | 550): SlopeRows => SLOPES[t === 537 ? "537" : "550"];
/** page: change of CO for one scatter of the input, central difference of two runs. */
export const slopeStep = (t: 537 | 550, k: InputId): number => (slopeRows(t)[k][1]! - slopeRows(t)[k][0]!) / 2;
/** page: how far the two runs lie on average above the run at the set point: the bend over one scatter. */
export const bend = (t: 537 | 550, k: InputId): number => (slopeRows(t)[k][1]! + slopeRows(t)[k][0]!) / 2 - slopeRows(t).base;
/** page: standard deviation by slopes, the squares added. */
export const sBySlopes = (t: 537 | 550, factor: Partial<Record<InputId, number>> = {}): number => Math.sqrt(INPUTS.reduce((s, k) => s + (slopeStep(t, k) * (factor[k] ?? 1)) ** 2, 0));

/** The four sets with one input free. */
export const ONLY: Record<InputId, SetId> = { T: "onlyT", steam: "onlySteam", P: "onlyP", activity: "onlyActivity" };
/** page: variance of the lots when all four inputs move. */
export const VARIANCE = sd(AS_RUN) ** 2;
/** page: variance made by one input alone over the variance made by all. */
export const share = (k: InputId): number => sd(SETS[ONLY[k]]) ** 2 / VARIANCE;
/** Lots (from 0) of the process as run beyond the customer's limit. */
export const FAILED: readonly number[] = AS_RUN.flatMap((v, i) => (v > LIMIT ? [i] : []));

/** page: lots that fail under one remedy and pass under the other, both ways.  Same random numbers in both sets. */
export function paired(a: SetId, b: SetId, limit = LIMIT): { onlyA: number; onlyB: number; both: number } {
  const A = SETS[a], B = SETS[b], n = Math.min(A.length, B.length), out = { onlyA: 0, onlyB: 0, both: 0 };
  for (let i = 0; i < n; i++) { const p = A[i]! > limit, q = B[i]! > limit; if (p && q) out.both++; else if (p) out.onlyA++; else if (q) out.onlyB++; }
  return out;
}
/** page: chance that a fair coin splits n tosses at least as unevenly as k to n - k, both sides counted. */
export function coin(k: number, n: number): number {
  const few = Math.min(k, n - k); let c = 1, sum = 0;
  for (let i = 0; i <= few; i++) { sum += c; c = (c * (n - i)) / (i + 1); }
  return Math.min(1, (2 * sum) / 2 ** n);
}

// ---- the page's arithmetic: charts ---------------------------------------------------------------------------

/** page: mean d2 and standard deviation d3 of the range R of n standard normal values: E[R^k] = int r^k f(r) dr with the
 *  density f(r) = n (n - 1) int phi(x) phi(x + r) [Phi(x + r) - Phi(x)]^(n - 2) dx, equal steps in x and Simpson's rule in r. */
export function rangeConstants(n: number): { n: number; d2: number; d3: number; A2: number; D3: number; D4: number } {
  const h = 0.05, N = 361, x = Array.from({ length: N }, (_, i) => (i - (N - 1) / 2) * h), F = x.map((v) => 1 - upperTail(v)), p = x.map((v) => Math.exp((-v * v) / 2) / Math.sqrt(2 * Math.PI));
  let r1 = 0, r2 = 0;
  for (let k = 1; k <= 240; k++) {
    let q = 0;
    for (let i = 0; i + k < N; i++) q += p[i]! * p[i + k]! * (F[i + k]! - F[i]!) ** (n - 2);
    const f = (n * (n - 1) * q * h * h * (k % 2 ? 4 : 2)) / 3; r1 += f * (k * h); r2 += f * (k * h) ** 2;
  }
  const d2 = r1, d3 = Math.sqrt(r2 - d2 * d2);
  return { n, d2, d3, A2: 3 / (d2 * Math.sqrt(n)), D3: Math.max(0, 1 - (3 * d3) / d2), D4: 1 + (3 * d3) / d2 };
}
export const CONSTANTS = [2, 3, 4, 5, 10].map(rangeConstants);
export const constantsFor = (n: number): (typeof CONSTANTS)[number] => CONSTANTS.find((c) => c.n === n)!;

export interface Limits { center: number; low: number; high: number }
/** page: chart of averages and ranges of consecutive subgroups of n. */
export function averagesAndRanges(y: readonly number[], n: number): { averages: number[]; ranges: number[]; rBar: number; sigma: number; average: Limits; range: Limits } {
  const s = samples(y, n), averages = s.map(mean), ranges = s.map((q) => Math.max(...q) - Math.min(...q)), c = constantsFor(n), center = mean(averages), rBar = mean(ranges);
  return { averages, ranges, rBar, sigma: rBar / c.d2, average: { center, low: center - c.A2 * rBar, high: center + c.A2 * rBar }, range: { center: rBar, low: c.D3 * rBar, high: c.D4 * rBar } };
}
/** page: limits of a chart of single lots from the mean moving range of those lots. */
export function singles(y: readonly number[]): Limits & { mr: number; sigma: number } {
  const mr = mean(y.slice(1).map((v, i) => Math.abs(v - y[i]!))), sigma = mr / constantsFor(2).d2, center = mean(y);
  return { center, mr, sigma, low: center - 3 * sigma, high: center + 3 * sigma };
}
/** page: chance that the average of n lots falls outside three-sigma limits when the mean has moved by `shift` standard deviations of one lot. */
export const signalChance = (shift: number, n = 1): number => shewhartExceed(shift * Math.sqrt(n));
/** page: average number of points to a signal. */
export const runLength = (shift: number, n = 1): number => arl(shift * Math.sqrt(n));
/** page: the first lot (from 1) that completes `length` lots in a row above the center line, counted from lot `from`. */
export function runAbove(y: readonly number[], center: number, length: number, from: number): number | undefined {
  let run = 0;
  for (let i = from - 1; i < y.length; i++) { run = y[i]! > center ? run + 1 : 0; if (run === length) return i + 1; }
  return undefined;
}

/** page: control limits of single lots, mean plus and minus three standard deviations of all of them. */
export const CONTROL = { low: mean(AS_RUN) - 3 * sd(AS_RUN), high: mean(AS_RUN) + 3 * sd(AS_RUN) };
/** First of the hundred lots drawn with both kinds of limits: a stretch that holds bad lots inside the control limits and beyond them. */
export const WINDOW = 1851;

// ---- controls -----------------------------------------------------------------------------------------------------

export const LIMIT_KNOB: PanelKnob & { def: number } = {
  id: "customerLimit", label: "customer's limit", unit: "% CO", min: 6.3, max: 6.7, step: 0.05, def: LIMIT,
  why: "the recorded lots are counted again; no run is added",
};
