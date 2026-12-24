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
  columnConvergenceFacts -- what the chapter `column-convergence` (BACKLOG
  C546) says and draws.  THE ENGINE'S: columnConvergenceTable.json, native runs
  recorded by bin/curate/c546_convergence_rows.py.  THE PAGE'S: norms of listed
  rows, ratios between iterations, step sizes and the two overall balances,
  every function marked `page`.
\*---------------------------------------------------------------------------*/

import table from "./columnConvergenceTable.json";
import type { PanelKnob } from "./knobPanel.js";

/** Significant digits, true minus sign. */
export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
/** A small number as 5.3e-2 is read on paper: 5.3·10⁻². */
export const e = (v: number, n = 2): string => {
  if (v >= 0.01 && v < 1000) return g(v, n);
  const [m, x] = v.toExponential(n - 1).split("e") as [string, string];
  return `${m === "1" ? "" : `${m}·`}10${[...String(Number(x))].map((c) => (c === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)]!)).join("")}`;
};

// ---- the engine's rows ------------------------------------------------------------------------------------

export type StartName = "default" | "thermodynamic" | "march" | "march-tight" | "neighbor";
/** One Newton solve of a run: its start, its iterations, the residual norm at its two ends; the march's steps where one came before it. */
export interface Attempt { start: string; iterations: number; first: number; last: number; converged: boolean; steps?: number; from?: number }
export interface Outcome { attempts: Attempt[]; iterations: number; converged: boolean; answer: string | null }
/** D kmol/h; T, K, stage 1 at the top; front, the stage at which the profile passes 470 K. */
export type SweepRow = Outcome & { D: number; T: number[]; front: number | null; xD: number; xB: number };
export interface Start { D: number; start: string | number; front0: number | null; front1: number | null; first: number; last: number; iterations: number; converged: boolean; total?: number; solved?: boolean }
export interface Iterate { x: number[]; T: number[]; rows: number[]; norm: number }

export const MODELS = table.models;
export const SMALL = table.small;
export const ITERATES: readonly Iterate[] = table.small.iterates;
export const SWEEP = table.sweep as readonly SweepRow[];
export const STALL = table.stall;
export const STARTS = table.starts as readonly Start[];
export const SEEDED51 = table.seeded51 as Outcome;
export const OTHER = table.other as readonly (Outcome & { D: number; what: string })[];
export const SWEEP_FLOOR = table.sweepFloor;
export const SHORTER = table.shorter as readonly (Outcome & { D: number })[];
export const ATTEMPTS25: readonly number[][] = table.attempts25;
export const CONDITION25 = table.condition25;
export const FULL = table.full;
export const LIQUIDS = table.liquids;
export const JACOBIAN = table.jacobian;

export const TOLERANCE = 1e-9;                   // of the stage equations, as every run above declares it
export const BUDGET = 80;                        // Newton iterations of one attempt, the engine's limit
export const FRONT_T = 470;                      // K, where the recorder reads the place of the front
export const FEED = 100, FEED_LIGHT = 50;        // kmol/h: all columns of the chapter are fed half and half

export const atD = (d: number): SweepRow => SWEEP.find((r) => r.D === d)!;
export const startAt = (d: number, start: string | number): Start => STARTS.find((r) => r.D === d && r.start === start)!;
export const other = (d: number, what: string): Outcome => OTHER.find((r) => r.D === d && r.what === what)!;
export const shorterAt = (d: number): Outcome => SHORTER.find((r) => r.D === d)!;

// ---- the two controls ---------------------------------------------------------------------------------------

/** The first control chooses a row of SWEEP by its place; it opens on 50 kmol/h. */
export const RATE_START = SWEEP.findIndex((r) => r.D === 50);
export const ITERATE_KNOB: PanelKnob & { def: number } = {
  id: "recordedIterate", label: "iteration", min: 0, max: STALL.T.length - 1, step: 1, def: 20,
  why: "every iterate of the first attempt; 0 is the start",
};

// ---- the page's arithmetic -----------------------------------------------------------------------------------

/** page: the norm, square root of the sum of the squares. */
export const norm = (rows: readonly number[]): number => Math.sqrt(rows.reduce((s, r) => s + r * r, 0));
/** page: the reboiler's benzene row of the first iterate, from flows (kmol/h) and compositions; out minus in, over the feed. */
export const reboilerRow = (): { y3: number; out: number; in: number; row: number } => {
  const s = SMALL.flows, x = ITERATES[0]!.x, y3 = SMALL.kBenzene * x[2]!, out = s.Vbelow * y3 + s.B * x[2]!, into = s.Lbelow * x[1]!;
  return { y3, out, in: into, row: (out - into) / FEED };
};
/** page: factor between successive norms, the mean over iterations i to j. */
export const ratio = (v: readonly number[], i: number, j: number): number => (v[j]! / v[i]!) ** (1 / (j - i));
/** page: iterations of a fixed ratio that take a norm from a to b. */
export const needed = (a: number, b: number, q: number): number => Math.log(b / a) / Math.log(q);
export const SMALL_RATIO = ratio(SMALL.sweeps, 1, SMALL.sweeps.length - 1);
export const LONG_RATIO = ratio(MODELS.sweeps, 20, MODELS.sweeps.length - 1);
/** page: product compositions (toluene) by the overall balance, one product taken as pure. */
export const byBalance = (d: number): { xD: number; xB: number } =>
  d <= FEED_LIGHT ? { xD: 1, xB: (FEED_LIGHT - d) / (FEED - d) } : { xD: FEED_LIGHT / d, xB: 0 };
/** page: largest change of a stage temperature between iterate k and the next, K. */
export const largestStep = (k: number): { dT: number; stage: number } => {
  const a = STALL.T[k]!, b = STALL.T[k + 1]; if (!b) return { dT: 0, stage: 0 };
  return a.reduce((best, t, j) => { const d = Math.abs(b[j]! - t); return d > best.dT ? { dT: d, stage: j + 1 } : best; }, { dT: 0, stage: 0 });
};
export const ANSWER = atD(50);
export const LAST = STALL.T.length - 1;
/** page: stages the front moves per iteration between iterates 20 and 80, and the iterations left to its place in the answer at that pace. */
export const CRAWL = (() => {
  const a = STALL.front[20]!, b = STALL.front[LAST]!, perIteration = (a - b) / (LAST - 20), left = b - ANSWER.front!;
  return { a, b, moved: a - b, perIteration, left, more: left / perIteration };
})();
/** page: stages between the front of a start and the front of the answer. */
export const travel = (s: Start): number | null => (s.front0 === null || s.front1 === null ? null : Math.abs(s.front0 - s.front1));
export const MOVES = STARTS.filter((s) => travel(s) !== null).map((s) => ({ ...s, move: travel(s)! }));
export const NEAR = MOVES.filter((s) => s.move < 0.15), FAR = MOVES.filter((s) => s.move > 0.5), BETWEEN = MOVES.filter((s) => s.move >= 0.15 && s.move <= 0.5);
/** The stalled start with the smallest norm and the converged one with the largest. */
export const SMALLEST_STALLED = MOVES.filter((s) => !s.converged).reduce((a, b) => (b.first < a.first ? b : a));
export const LARGEST_CONVERGED = MOVES.filter((s) => s.converged).reduce((a, b) => (b.first > a.first ? b : a));
export const START_WORDS: Record<string, string> = {
  default: "default start", thermodynamic: "thermodynamic profile", march: "march", "march-tight": "march to a tight hand-off", neighbor: "profile of a neighbor",
};
