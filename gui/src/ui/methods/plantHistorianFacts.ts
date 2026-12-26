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
  plantHistorianFacts -- what the chapter `plant-historian` (BACKLOG C132) says
  and draws.  THE ENGINE'S: plantHistorianTable.json, fourteen days of a water
  tank under two loops, chained runs recorded by
  bin/curate/c132_historian_rows.py, with the noise, the meter errors and the
  gaps that the recorder adds.  THE PAGE'S: the three balances on the stored
  half-hour means, their windows and their ordinary bands, and hand arithmetic,
  every function marked `page`.  Also the small store that the figures share:
  the time cursor and the reader's answers.
\*---------------------------------------------------------------------------*/

import { useSyncExternalStore } from "react";
import table from "./plantHistorianTable.json";
import { f, g } from "./plantTestFacts.js";

export { f, g };

// ---- the record -----------------------------------------------------------------------------------------

export type Col = readonly (number | null)[];
export const TAG_IDS = ["TT", "OP", "TI102", "TI100", "F100", "F102", "Q", "LT"] as const;
export type TagId = (typeof TAG_IDS)[number];
/** The tag as the historian writes it, what it is in plain words, its unit and the digits it is worth. */
export const TAGS: Record<TagId, { tag: string; name: string; unit: string; digits: number }> = {
  TT: { tag: "TT-101", name: "tank temperature", unit: "K", digits: 2 },
  OP: { tag: "TC-101.OP", name: "order of the controller", unit: "K", digits: 1 },
  TI102: { tag: "TI-102", name: "jacket temperature", unit: "K", digits: 1 },
  TI100: { tag: "TI-100", name: "feed temperature", unit: "K", digits: 1 },
  F100: { tag: "FI-100", name: "feed flow", unit: "mol/s", digits: 1 },
  F102: { tag: "FI-102", name: "outflow", unit: "mol/s", digits: 1 },
  Q: { tag: "QI-103", name: "steam duty", unit: "kW", digits: 1 },
  LT: { tag: "LT-100", name: "level", unit: "m", digits: 3 },
};
export type Tags = Record<TagId, Col>;
export const RECORD = table.tags as Tags;
export const TRUTH = table.truth, PLANT = table.plant, WINDOWS = table.windows, ENDS = table.extremes, ALARMS = table.alarms, SCANS = table.scans;
export const RIVALS = table.rivals, VALVE = table.valve, AGITATOR = table.agitator, MANUAL = table.manual, SIGMA = table.sigma, METERS = table.meters, GAPS = table.gaps, RESTART = table.restart;
export const RUNS = table.runs, SEED = table.seed;
export const DAYS = 14, PER_DAY = 86400 / table.point, POINTS = RECORD.TT.length, SCAN_DAYS = table.scan / 86400;
/** Middle of stored point i, in days. */
export const dayOf = (i: number): number => (i + 0.5) / PER_DAY;
/** The stored point whose half hour ends at `day`. */
export const pointAt = (day: number): number => Math.min(POINTS - 1, Math.max(0, Math.round(day * PER_DAY) - 1));

// ---- the page's balances ------------------------------------------------------------------------------------

const ALL: readonly TagId[] = ["TT", "TI102", "TI100", "F100", "F102", "Q"];
/** page: sums over the stored points a..z-1 in which every meter of the balances spoke. */
function sums(r: Tags, a: number, z: number): { n: number; Q: number; drop: number; heat: number; in: number; out: number } {
  const s = { n: 0, Q: 0, drop: 0, heat: 0, in: 0, out: 0 };
  for (let i = Math.max(0, a); i < z; i++) {
    const [TT, Tj, Tf, F, Fo, Q] = ALL.map((k) => r[k][i]) as (number | null | undefined)[];
    if (TT == null || Tj == null || Tf == null || F == null || Fo == null || Q == null) continue;
    s.n++; s.Q += Q; s.drop += Tj - TT; s.heat += (F * (TT - Tf)) / 1000; s.in += F; s.out += Fo;
  }
  return s;
}
/** page: moles of water in the tank, and their heat capacity in kJ/K. */
export const HOLDUP = 1000 * PLANT.holdup;
export const STORE = PLANT.holdup * PLANT.cp;
const span = (a: number, z: number): [number, number] => [Math.round(a * PER_DAY), Math.round(z * PER_DAY)];
/** page: molar heat capacity that the meters agree on over the first ordinary day, J/(mol K): it carries their errors. */
export const CP = ((): number => { const s = sums(RECORD, ...span(SCANS.from, SCANS.to)); return s.Q / s.heat; })();
/** page: conductance read back, W/K, between two days. */
export const uaOf = (a: number, z: number, r: Tags = RECORD): number => { const s = sums(r, ...span(a, z)); return (1000 * s.Q) / s.drop; };
/** page: energy residual, kW: what the feed took up and the tank stored, less what the steam gave. */
export function energyOf(a: number, z: number, r: Tags = RECORD): number {
  const s = sums(r, ...span(a, z)), [i, j] = span(a, z), first = r.TT[Math.max(0, i - 1)]!, last = r.TT[j - 1]!;
  return (CP * s.heat - s.Q) / s.n + (PLANT.holdup * CP * (last - first)) / ((z - a) * 86400);
}
/** page: mass residual, % of the feed: what came in less what went out. */
export const massOf = (a: number, z: number, r: Tags = RECORD): number => { const s = sums(r, ...span(a, z)); return (100 * (s.in - s.out)) / s.in; };
/** page: mean of one tag between two days, over the points that exist. */
export const meanOf = (k: TagId, a: number, z: number, r: Tags = RECORD): number => { const [i, j] = span(a, z), v = r[k].slice(i, j).filter((x): x is number => x !== null); return v.reduce((p, q) => p + q, 0) / v.length; };

export const BALANCES = ["ua", "energy", "mass"] as const;
export type BalanceId = (typeof BALANCES)[number];
export const BALANCE: Record<BalanceId, { name: string; unit: string; digits: number; hours: number; of: (a: number, z: number, r?: Tags) => number }> = {
  ua: { name: "conductance of the wall", unit: "W/K", digits: 0, hours: 6, of: uaOf },
  energy: { name: "energy residual", unit: "kW", digits: 2, hours: 24, of: energyOf },
  mass: { name: "mass residual", unit: "%", digits: 1, hours: 24, of: massOf },
};
/** page: a balance over the window that ends with each stored point; null before the first window is full. */
export function rolling(id: BalanceId, r: Tags = RECORD): (number | null)[] {
  const b = BALANCE[id], n = b.hours * PER_DAY / 24;
  return Array.from({ length: POINTS }, (_, i) => (i + 1 < n ? null : b.of((i + 1 - n) / PER_DAY, (i + 1) / PER_DAY, r)));
}
export const ROLLED: Record<BalanceId, (number | null)[]> = { ua: rolling("ua"), energy: rolling("energy"), mass: rolling("mass") };
/** The days that serve as the ordinary band of the balances. */
export const BASE_DAYS = 4;
/** page: lowest and highest value of a balance over the first days. */
export const BAND: Record<BalanceId, [number, number]> = Object.fromEntries(BALANCES.map((b) => {
  const v = ROLLED[b].slice(0, BASE_DAYS * PER_DAY).filter((x): x is number => x !== null);
  return [b, [Math.min(...v), Math.max(...v)]];
})) as Record<BalanceId, [number, number]>;
/** page: first moment, in days, after `from` at which a balance is outside its band by more than the width of the band. */
export function leaves(b: BalanceId, from: number, r: (number | null)[] = ROLLED[b]): number | undefined {
  const [lo, hi] = BAND[b], m = hi - lo, i = r.findIndex((v, k) => (k + 1) / PER_DAY > from && v !== null && (v < lo - m || v > hi + m));
  return i < 0 ? undefined : (i + 1) / PER_DAY;
}
/** page: the record with a stretch replaced by the run of the other story. */
export function told(k: keyof typeof RIVALS): Tags {
  const s = RIVALS[k], a = Math.round(s.from * PER_DAY), out = { ...RECORD } as Record<TagId, (number | null)[]>;
  for (const id of ALL) { const c = [...RECORD[id]], q = s.tags[id as "TT"] as Col; q.forEach((v, i) => { c[a + i] = v; }); out[id] = c; }
  return out;
}
/** page: conductance day by day, W/K; day n runs from n - 1 to n. */
export const DAILY_UA = Array.from({ length: DAYS }, (_, d) => uaOf(d, d + 1));

// ---- hand arithmetic --------------------------------------------------------------------------------------------

/** page: heat carried by the feed for each kelvin, W/K, with a flow in mol/s. */
export const wattsPerKelvin = (F: number): number => F * PLANT.cp;
/** page: time constant of the tank, hours. */
export const hoursFor = (F: number, UA: number = PLANT.UA): number => (1000 * STORE) / (wattsPerKelvin(F) + UA) / 3600;
/** page: conductance needed to give Q kW with the jacket at its limit, W/K. */
export const needed = (Q: number): number => (1000 * Q) / (PLANT.jacket[1]! - PLANT.setpoint);
/** page: temperature at which the tank ends with a jacket at Tj and a conductance UA. */
export const endOf = (F: number, Tf: number, UA: number, Tj: number): number => (wattsPerKelvin(F) * Tf + UA * Tj) / (wattsPerKelvin(F) + UA);

// ---- the five questions ---------------------------------------------------------------------------------------------

export const EVENT_IDS = ["A", "B", "C", "D", "E"] as const;
export type EventId = (typeof EVENT_IDS)[number];
const E = table.events;
export interface HiddenEvent { from: number; to: number; tolerance: number; correct: number }
/** When each begins and ends, how near an answer has to be (days), and which of its four causes is right. */
export const EVENTS: Record<EventId, HiddenEvent> = {
  A: { from: E.feed[0]!, to: E.feed[1]!, tolerance: 0.25, correct: 2 },
  B: { from: E.wall[0]!, to: E.wall[1]!, tolerance: 1, correct: 1 },
  C: { from: E.thermometer[0]!, to: E.thermometer[1]!, tolerance: 1, correct: 3 },
  D: { from: E.valve[0]!, to: E.valve[1]!, tolerance: 0.25, correct: 0 },
  E: { from: E.agitator[0]!, to: E.agitator[1]!, tolerance: 0.25, correct: 2 },
};

export interface Answer { when: number | null; why: number | null; checked: boolean; open: boolean }
export interface Desk { day: number; all: boolean; answers: Record<EventId, Answer> }
const blank = (): Answer => ({ when: null, why: null, checked: false, open: false });
const fresh = (): Desk => ({ day: 1, all: false, answers: { A: blank(), B: blank(), C: blank(), D: blank(), E: blank() } });
let desk: Desk = fresh();
const listeners = new Set<() => void>();
const set = (d: Desk): void => { desk = d; listeners.forEach((l) => l()); };
const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const timeRight = (id: EventId, a: Answer): boolean => a.when !== null && Math.abs(a.when - EVENTS[id].from) <= EVENTS[id].tolerance + 1e-9;
export const causeRight = (id: EventId, a: Answer): boolean => a.why === EVENTS[id].correct;
export const isOpen = (d: Desk, id: EventId): boolean => d.all || d.answers[id].open;
export const getDesk = (): Desk => desk;
export const resetDesk = (): void => set(fresh());
export const moveCursor = (day: number): void => set({ ...desk, day: Math.min(DAYS, Math.max(1 / PER_DAY, Math.round(day * PER_DAY) / PER_DAY)) });
export const showAll = (all: boolean): void => set({ ...desk, all });
export const answer = (id: EventId, part: Partial<Pick<Answer, "when" | "why">>): void => set({ ...desk, answers: { ...desk.answers, [id]: { ...desk.answers[id], ...part, checked: false } } });
/** Judges an answer; a right one opens the solution by itself. */
export function judge(id: EventId): void {
  const a = desk.answers[id];
  set({ ...desk, answers: { ...desk.answers, [id]: { ...a, checked: true, open: a.open || (timeRight(id, a) && causeRight(id, a)) } } });
}
export const giveUp = (id: EventId): void => set({ ...desk, answers: { ...desk.answers, [id]: { ...desk.answers[id], open: true } } });

/** One part of the desk; a component that reads only the answers does not draw again when the cursor moves. */
export const useDay = (): number => useSyncExternalStore(subscribe, () => desk.day, () => desk.day);
export const useAll = (): boolean => useSyncExternalStore(subscribe, () => desk.all, () => desk.all);
export const useAnswer = (id: EventId): Answer => useSyncExternalStore(subscribe, () => desk.answers[id], () => desk.answers[id]);
export const useOpen = (id: EventId): boolean => useSyncExternalStore(subscribe, () => isOpen(desk, id), () => isOpen(desk, id));
