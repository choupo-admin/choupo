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
  layersOfProtectionFacts -- what the chapter `layers-of-protection` (BACKLOG
  C1062) says and draws.  THE ENGINE'S: layersOfProtectionTable.json, times and
  temperatures of a reactor that loses its cooling, recorded by
  bin/curate/c1062_layers_rows.py.  THE PAGE'S: differences of those times, the
  first law by hand, and the products of declared frequencies and probabilities,
  every function marked `page`.  No reactor is computed here.
\*---------------------------------------------------------------------------*/

import table from "./layersOfProtectionTable.json";

/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");

// ---- the engine's rows ------------------------------------------------------------------------------

export const DECLARED = table.declared, BATCH = table.batch, DOSED = table.dosed, TANK = table.tank;
export type Dosed = (typeof DOSED)[number];
export const INTERVALS: readonly number[] = DOSED.map((d) => d.interval);
export const dosed = (interval: number): Dosed => DOSED.find((d) => d.interval === interval)!;
/** The three curves that the runs of one dosing interval give after the failure. */
export const curveOf = (c: { every: number; T: readonly number[] }): [number, number][] => c.T.map((T, i) => [i * c.every, T]);

// ---- the case's own numbers, for the hand checks --------------------------------------------------------

/** Rate constant of the shipped reaction at 330 K, 1/s; heat, J per mol of B; the charge and its heat capacities. */
export const REACTION = { A: 1.0e8, Ea: 7.0e4, heat: 60000, moles: 5, cpS: 170 };
/** page */
export const rateConstant = (T: number): number => REACTION.A * Math.exp(-REACTION.Ea / (8.314462618 * T));
/** page: rise of the temperature at the instant of the failure, K/s. */
export const firstSlope = (): number => (rateConstant(DECLARED.T0) * REACTION.moles * REACTION.heat) / BATCH.heatCapacity;
/** page: final temperature of a quenched batch by the first law, K. */
export const quenchEnd = (mol: number, Tq = DECLARED.coldSolvent): number =>
  (BATCH.heatCapacity * BATCH.end + REACTION.cpS * mol * Tq) / (BATCH.heatCapacity + REACTION.cpS * mol);
/** page: boiling point of the batch with `mol` of cold solvent added, on the straight line between two recorded points. */
export function quenchBoils(mol: number): number {
  const p = [{ mol: 0, T: BATCH.boilingPoint }, ...BATCH.quenchedBoilingPoint], i = Math.max(1, p.findIndex((q) => q.mol >= mol)), a = p[i - 1]!, b = p[i]!;
  return a.T + ((mol - a.mol) / (b.mol - a.mol)) * (b.T - a.T);
}
/** page: least solvent that leaves `margin` K below the boiling point, mol. */
export function leastQuench(margin: number): number {
  let lo = 0, hi = 30;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (quenchBoils(m) - quenchEnd(m) < margin) lo = m; else hi = m; }
  return hi;
}

// ---- the page's arithmetic: time ----------------------------------------------------------------------------

/** page: seconds from the alarm to the boiling point of the batch; no stop of a feed helps there. */
export const BATCH_WINDOW = BATCH.boils - BATCH.alarm;
/** page: seconds between the trip setting and the last instant at which its action still helps. */
export const tripSpare = (d: Dosed): number => d.deadline - d.trip;
/** The response times that the regulator's report quotes, s. */
export const TEN_MINUTES = 600, FORTY_MINUTES = 2400;
/** page: probability that the operator fails, declared 0.1 where ten minutes are there and 1 where they are not. */
export const operatorFails = (window: number): number => (window >= TEN_MINUTES ? 0.1 : 1);

// ---- the page's arithmetic: devices that sleep ------------------------------------------------------------------

/** page: chance of having failed unseen after t years at a constant rate, 1/year. */
export const failedBy = (rate: number, t: number): number => 1 - Math.exp(-rate * t);
/** page: average probability of failure on demand of one device tested every T years, for rate x T much below 1. */
export const averagePfd = (rate: number, T: number): number => (rate * T) / 2;
/** page: the same without the approximation. */
export const averagePfdExact = (rate: number, T: number): number => 1 - (1 - Math.exp(-rate * T)) / (rate * T);
/** page: two equal devices in parallel, tested together, that share no cause. */
export const averagePairPfd = (rate: number, T: number): number => (rate * T) ** 2 / 3;

// ---- the declared numbers of the ladder ------------------------------------------------------------------------------

export const TRIP_RATE = 0.02, TEST_EVERY = 1, LATE_TEST = 5, COMMON_SHARE = 0.1;
export const CAUSE = 0.1, RELIEF = 0.01, TARGET = 1e-5;
export const TRIP_PFD = averagePfd(TRIP_RATE, TEST_EVERY), LATE_PFD = averagePfd(TRIP_RATE, LATE_TEST);
/** Declared after section 5: the quench fails as often as the trip on the feed, because its size and its time pass. */
export const QUENCH_PFD = TRIP_PFD;

export interface Rung { name: string; pfd: number; why: string }
export interface Ladder { id: string; label: string; cause: string; rungs: readonly Rung[] }
const operator = (window: number, how: string): Rung => ({ name: "operator", pfd: operatorFails(window), why: `${f(window / 60, window < 6000 ? 1 : 0)} min after the alarm; ${how}` });
const relief = (pfd = RELIEF): Rung => ({ name: "relief", pfd, why: pfd < 1 ? "sized for the runaway" : "sized for normal operation: too small" });
const feedTrip = (d: Dosed, pfd = TRIP_PFD): Rung => ({ name: "feed trip", pfd, why: `peak ${f(d.stopOnTrip.peak, 1)} K against ${f(d.boilingPoint, 1)} K` });
const slow = dosed(900), fast = dosed(60);

export const LADDERS: readonly Ladder[] = [
  { id: "slow", label: "a portion every 900 s", cause: "cooling lost", rungs: [operator(slow.window, "time enough"), feedTrip(slow), relief()] },
  { id: "fast", label: "a portion every 60 s", cause: "cooling lost", rungs: [operator(fast.window, "too short"), feedTrip(fast), relief()] },
  { id: "batch", label: "batch, with a quench", cause: "cooling lost",
    rungs: [operator(BATCH_WINDOW, "too short"), { name: "quench", pfd: QUENCH_PFD, why: `peak ${f(BATCH.quenchOnTrip.peak, 1)} K against ${f(quenchBoils(DECLARED.quench), 1)} K` }, relief()] },
  { id: "batch-feed-trip", label: "batch, with only the feed trip", cause: "cooling lost",
    rungs: [operator(BATCH_WINDOW, "too short"), { name: "feed trip", pfd: 1, why: "all of B is already inside" }, relief()] },
  { id: "small-relief", label: "900 s, relief too small", cause: "cooling lost", rungs: [operator(slow.window, "time enough"), feedTrip(slow), relief(1)] },
  { id: "shared", label: "900 s, one shared thermometer", cause: "thermometer sticks",
    rungs: [{ name: "operator", pfd: 1, why: "the alarm reads the stuck thermometer" }, { name: "feed trip", pfd: 1, why: "the trip reads it too" }, relief()] },
  { id: "untested", label: "900 s, trip tested every 5 years", cause: "cooling lost", rungs: [operator(slow.window, "time enough"), feedTrip(slow, LATE_PFD), relief()] },
];
/** page: frequencies along the ladder, per year: the cause, then after each layer. */
export const descend = (l: Ladder): number[] => l.rungs.reduce<number[]>((a, r) => [...a, a[a.length - 1]! * r.pfd], [CAUSE]);
/** page: frequency at the foot of the ladder, per year. */
export const foot = (l: Ladder): number => descend(l).at(-1)!;
export const ladder = (id: string): Ladder => LADDERS.find((l) => l.id === id)!;

// ---- the regulator's worked example, as printed -------------------------------------------------------------------------

export const REGULATOR = {
  causes: [
    { name: "too much sent for the free volume", f: 0.052, gauge: 0.1 },
    { name: "wrong tank lined up", f: 0.0052, gauge: 0.1 },
    { name: "level gauge fails", f: 0.0006, gauge: 1 },
  ],
  alarm: 0.007, operator: 0.01, highAlarm: 0.017, modifiers: [0.4, 0.3, 0.05, 0.8], printed: 5.1e-7, criterion: 1e-6,
};
/** page: the frequency of each cause after both layers, per year. */
export const REGULATOR_ROWS = REGULATOR.causes.map((c) => c.f * c.gauge * REGULATOR.highAlarm);
/** page: their sum times the four modifiers, per year. */
export const REGULATOR_TOTAL = REGULATOR_ROWS.reduce((s, v) => s + v, 0) * REGULATOR.modifiers.reduce((s, v) => s * v, 1);

/** page: a power of ten as the text writes it: "1e-5" becomes 10⁻⁵, "5.2e-7" becomes 5.2 × 10⁻⁷. */
export function sci(v: number, n = 1): string {
  const [m, e] = v.toExponential(n).split("e") as [string, string], sup = String(Number(e)).replace(/[-\d]/g, (c) => (c === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)]!)), k = String(Number(m));
  return k === "1" ? `10${sup}` : `${k} × 10${sup}`;
}
