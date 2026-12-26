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
  optimalTemperatureFacts -- what the chapter `optimal-temperature` (BACKLOG
  C523) says and draws.  THE ENGINE'S: optimalTemperatureTable.json, native
  runs recorded by bin/curate/c523_temperature_rows.py (yields, temperatures,
  run counts, verdicts, rate constants, residence times).  THE PAGE'S: shares,
  the fraction kept as B, the nesting rule and the extrapolated limit, every
  function marked `page`.  The yield is shown as mol of B per 100 mol of A.
\*---------------------------------------------------------------------------*/

import table from "./optimalTemperatureTable.json";

/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
/** Significant digits, no trailing zeros. */
export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
/** A yield (mol/mol) as mol of B per 100 mol of A. */
export const pct = (v: number, d = 2): string => f(100 * v, d);
export const list = (v: readonly number[], d = 1): string => v.map((x) => f(x, d)).join(", ");

// ---- the engine's rows ------------------------------------------------------------------------------

export interface SingleRow { T: number; A: number; B: number; C: number; k1: number; k2: number; tau: number }
/** One program: J mol of B per mol of A at the exit, A and C the same, T in K from the entrance to the exit. */
export interface Program { n: number; J: number; A: number; C: number; T: number[] }
/** One answer of an optimizer, with its own words; exit is the exit code of the run. */
export interface Answer extends Program { word: string; why: string; certified: boolean; runs: number; exit: number }
export interface MarchPoint { v: number; a: number; b: number }
export interface Detail extends Program { k1: number[]; k2: number[]; tau: number[]; Q: number[]; march: MarchPoint[] }
export interface ShiftAnswer { n: number; X: number; T: number[]; runs: number; word: string }

export const KIN = table.kinetics;
export const SINGLE: readonly SingleRow[] = table.single;
export type Method = "nelderMead" | "sqp" | "interiorPoint";
export const PIECES = table.pieces as unknown as Record<Method, readonly Answer[]>;
export const DETAIL = table.detail as unknown as Record<"1" | "3" | "10", Detail>;
export type Start = "hot" | "hotChecked" | "cold" | "rising" | "hotSqp";
export const STARTS = table.starts as unknown as Record<Start, readonly Answer[]>;
export const LOOSE = table.loose as unknown as Record<"1e-3" | "1e-5", readonly Answer[]>;
export const FEEDS = table.feeds as unknown as Record<"0.5" | "2" | "4", readonly Answer[]>;
export const RATIOS = table.ratios as unknown as Record<"0.5" | "1" | "1.5" | "3", readonly Answer[]>;
export const EQUAL = table.equal as unknown as readonly Answer[];
export const EQUAL_TEN = table.equalTen as unknown as Answer;
export const ORDERS = table.orders as Record<"reversed" | "bumped" | "nested" | "nudged" | "repaired" | "hotFirst" | "hotMiddle", Program>;
export const RESTART = table.restart as unknown as Record<"tight" | "loose", Answer>;
export const REVERSE = table.reverse;
export const SHORT_BEST = table.reverse.shortBest as unknown as readonly Answer[];
export const SHIFT = table.shift;
export const SHIFT_PIECES = table.shift.pieces as unknown as readonly ShiftAnswer[];
export const BATCH = table.batch;
export const PLANT = table.plant;

export const COUNTS: readonly number[] = PIECES.nelderMead.map((r) => r.n);
const row = <Q extends { n: number }>(rows: readonly Q[], n: number): Q => rows.find((r) => r.n === n)!;
/** The recorded optimum with n pieces (Nelder-Mead, tight tolerance, from 350 K). */
export const best = (n: number): Answer => row(PIECES.nelderMead, n);
export const answer = (rows: readonly Answer[], n: number): Answer => row(rows, n);
export const singleAt = (T: number): SingleRow => SINGLE.find((r) => r.T === T)!;
export const shiftAt = (n: number): ShiftAnswer => row(SHIFT_PIECES, n);

// ---- the page's arithmetic -----------------------------------------------------------------------------

const R = 8.314462618;
/** page: rate constant (1/s) by the Arrhenius law of the case, from its value at 350 K and E in kJ/mol. */
export const arrhenius = (k: number, e: number, T: number): number => k * Math.exp(-1000 * e / R * (1 / T - 1 / KIN.tRef));
export const k1 = (T: number): number => arrhenius(KIN.k1, KIN.e1, T);
export const k2 = (T: number): number => arrhenius(KIN.k2, KIN.e2, T);
/** page: of each mole of A that reacts now, the net amount that stays as B, for a mixture with B/A = ratio. */
export const kept = (T: number, ratio: number): number => 1 - k2(T) / k1(T) * ratio;
/** page: B/A at the exit of the 10-piece optimum. */
export const EXIT_RATIO = best(10).J / best(10).A;
/** page: the temperature at which nothing of the reacting A stays as B, for B/A = ratio. */
export const breakEven = (ratio: number): number => 1 / (1 / KIN.tRef + R * Math.log(KIN.k2 / KIN.k1 * ratio) / (1000 * (KIN.e2 - KIN.e1)));

/** page: the yield of a program of very many pieces, if the gap halves when the number of pieces doubles: 2 J(20) - J(10). */
export const LIMIT = 2 * best(20).J - best(10).J;
/** page: part of the whole gain, from one temperature to the limit, that n pieces take. */
export const share = (n: number): number => (best(n).J - best(1).J) / (LIMIT - best(1).J);
export const gap = (n: number): number => LIMIT - best(n).J;
/** page: the numbers of pieces in the table that divide n, n itself left out. */
export const divisors = (n: number): number[] => COUNTS.filter((d) => d < n && n % d === 0);
/** page: the nesting rule.  Among `rows` (one optimizer, one setting) the divisors of n that did better than n. */
export const beatenBy = (rows: readonly { n: number; J: number }[], n: number): number[] =>
  rows.filter((r) => r.n < n && n % r.n === 0 && r.J > row(rows, n).J).map((r) => r.n);
export const CHAINS: readonly (readonly number[])[] = [[1, 2, 4, 8, 16], [1, 5, 10, 20]];

/** page: the best yield over time at ONE temperature with constants a and b: (a/b)^(b/(b - a)). */
export const bestInTime = (a: number, b: number): number => (a / b) ** (b / (b - a));
/** page: the time (s) at which it is reached. */
export const timeOfBest = (a: number, b: number): number => Math.log(a / b) / (a - b);

// ---- the problems with other activation energies ----------------------------------------------------------

export interface Family { id: string; e1: number; e2: number; rows: readonly Answer[] }
export const FAMILIES: readonly Family[] = [
  { id: "0.5", e1: 100, e2: 50, rows: RATIOS["0.5"] }, { id: "1", e1: 50, e2: 50, rows: RATIOS["1"] }, { id: "1.5", e1: 50, e2: 75, rows: RATIOS["1.5"] },
  { id: "2", e1: KIN.e1, e2: KIN.e2, rows: [1, 3, 10].map(best) }, { id: "3", e1: 50, e2: 150, rows: RATIOS["3"] },
];
export const family = (id: string): Family => FAMILIES.find((q) => q.id === id)!;
/** page: gain of ten pieces over one temperature, in percent of the yield at one temperature. */
export const gain = (rows: readonly Answer[], n = 10): number => 100 * (answer(rows, n).J / answer(rows, 1).J - 1);
export const GAIN_LIMIT = 100 * (LIMIT / best(1).J - 1);
export const FEED_ROWS: readonly { feed: number; rows: readonly Answer[] }[] = [
  { feed: 0.5, rows: FEEDS["0.5"] }, { feed: KIN.feed, rows: [1, 3, 10].map(best) }, { feed: 2, rows: FEEDS["2"] }, { feed: 4, rows: FEEDS["4"] },
];

/** page: the gains of ten pieces in the problems whose second activation energy is the larger one. */
export const GAINS: readonly number[] = [...FEED_ROWS.map((q) => gain(q.rows)), ...FAMILIES.filter((q) => q.e2 > q.e1).map((q) => gain(q.rows))];

/** The four starts of section 6, ten pieces, Nelder-Mead with the tight tolerance. */
export const START_CHOICES: readonly { id: string; name: string; T0: string; row: Answer }[] = [
  { id: "flat", name: "350 K", T0: "all pieces at 350 K", row: best(10) }, { id: "hot", name: "395 K", T0: "all pieces at 395 K", row: answer(STARTS.hot, 10) },
  { id: "cold", name: "305 K", T0: "all pieces at 305 K", row: answer(STARTS.cold, 10) }, { id: "rising", name: "335 to 360 K", T0: "a ramp that rises from 335 to 360 K", row: answer(STARTS.rising, 10) },
];
/** The answer that says "converged" and is wrong, and its pieces at the lower bound (counted from 1).
 *  A run of the engine of before 2026-12-26, kept; CHECKED is the same start since the driver checks its answer (C1067). */
export const STUCK = answer(STARTS.hot, 10);
export const CHECKED = answer(STARTS.hotChecked, 10);
export const STUCK_PIECES = STUCK.T.map((t, i) => (t < KIN.tLo + 0.5 ? i + 1 : 0)).filter((i) => i > 0);
