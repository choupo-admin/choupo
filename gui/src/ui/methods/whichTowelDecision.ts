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
  whichTowelDecision -- Example 2 of the chapter "Equilibrium moisture
  content" (tool id `equilibrium-moisture`; C535 handbook form), built from
  a RECORDED engine run and from nothing typed.

  The recording is `twoRoomsDecisionRecorded.json`, written by
  bin/curate/c535_two_rooms_decision.py (the laptop, slice S4) from the case
  dryer04_two_rooms.  Until that file exists `loadRecordedDecision()` is null
  and the chapter says in one sentence that the example is unrecorded.  The
  code path is held by a fixture of the same SHAPE (tests/whichTowel.test.ts).

  THE SHAPE (the contract with the recording script):
    { case, engineCommit, target,            // target X, kg/kg, the declared spec
      rooms: [ { id, label, Y, k_Y, t[], X[], kpis{ R_constant, X_equilibrium } }, ...2 ] }
  Room A is the drier room, room B the humid one with the larger k_Y.

  Every statement of the example is built from those numbers: which room
  reaches the target first, by ordering the two times read off the recorded
  X(t) columns with `timeToReach`; which of the two engine numbers is on the
  winner's side, by ordering the two R_constant kpis and the two
  X_equilibrium kpis.  Nothing is physics; it is an ordering of engine numbers.
\*---------------------------------------------------------------------------*/

import { timeToReach } from "./dryingBalance.js";

export interface RecordedRoom {
  id: string;
  label: string;
  Y: number;
  k_Y: number;
  t: readonly number[];
  X: readonly number[];
  kpis: { R_constant: number; X_equilibrium: number };
}

export interface RecordedDecision {
  case: string;
  engineCommit: string;
  target: number;
  rooms: readonly [RecordedRoom, RecordedRoom];
}

const FILES = import.meta.glob<RecordedDecision>("./twoRoomsDecisionRecorded.json",
  { eager: true, import: "default" });

/** The recording, or null while the laptop's script has not produced it. */
export function loadRecordedDecision(): RecordedDecision | null {
  return FILES["./twoRoomsDecisionRecorded.json"] ?? null;
}

const g3 = (v: number): string => String(Number(v.toPrecision(3)));

export interface DecisionTimes { A: number | null; B: number | null }

/** The two times to the target, read off the recorded columns. */
export function decisionTimes(rec: RecordedDecision): DecisionTimes {
  const [a, b] = rec.rooms;
  return { A: timeToReach(a.t, a.X, rec.target), B: timeToReach(b.t, b.X, rec.target) };
}

/** The room that reaches the target first: 0 = A, 1 = B, 2 = neither reaches it. */
export function fasterRoom(rec: RecordedDecision): 0 | 1 | 2 {
  const { A, B } = decisionTimes(rec);
  if (A === null && B === null) return 2;
  if (B === null) return 0;
  if (A === null) return 1;
  return B < A ? 1 : 0;
}

/** The two facts that explain the order, as the winner's side of each:
 *  `rate` (its constant-rate flux is the higher) and `floor` (its floor is the lower). */
export function decidingFacts(rec: RecordedDecision, winner: 0 | 1): { rate: boolean; floor: boolean } {
  const w = rec.rooms[winner], l = rec.rooms[winner === 0 ? 1 : 0];
  return { rate: w.kpis.R_constant > l.kpis.R_constant, floor: w.kpis.X_equilibrium < l.kpis.X_equilibrium };
}

export interface RoomRow {
  label: string;
  Y: number;
  k_Y: number;
  R_constant: number;
  X_equilibrium: number;
  /** time to the target, s, read off the recorded X(t); null when the run ends above it */
  time: number | null;
}

export interface RoomsExample {
  target: number;
  rows: readonly [RoomRow, RoomRow];
  /** the room that reaches the target first */
  winner: 0 | 1;
  /** on the winner's side: the higher constant rate, the lower equilibrium moisture */
  facts: { rate: boolean; floor: boolean };
  /** the result, in sentences built from the recorded numbers */
  sentences: readonly string[];
}

/** A label at the head of a sentence. */
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Example 2 as rows and sentences, from the recording.  Null when neither
 *  room reaches the target within the recorded run (nothing to compare). */
export function buildRoomsExample(rec: RecordedDecision): RoomsExample | null {
  const win = fasterRoom(rec);
  if (win === 2) return null;
  const times = decisionTimes(rec);
  const tOf = [times.A, times.B] as const;
  const row = (r: RecordedRoom, i: 0 | 1): RoomRow => ({
    label: r.label, Y: r.Y, k_Y: r.k_Y, R_constant: r.kpis.R_constant,
    X_equilibrium: r.kpis.X_equilibrium, time: tOf[i],
  });
  const rows = [row(rec.rooms[0], 0), row(rec.rooms[1], 1)] as const;
  const lose = win === 0 ? 1 : 0;
  const W = rows[win], L = rows[lose];
  const facts = decidingFacts(rec, win);
  const sentences = [
    `${cap(W.label)} reaches X = ${g3(rec.target)} kg/kg first, at ${g3(W.time!)} s; ${L.label} `
      + (L.time === null ? "does not reach it within the recorded run." : `reaches it at ${g3(L.time)} s.`),
    `${cap(W.label)} has the ${facts.rate ? "higher" : "lower"} constant rate (${g3(W.R_constant)} against `
      + `${g3(L.R_constant)} kg/(m² s)) and the ${facts.floor ? "lower" : "higher"} equilibrium moisture content `
      + `(${g3(W.X_equilibrium)} against ${g3(L.X_equilibrium)} kg/kg).`,
    L.X_equilibrium >= rec.target
      ? `The target lies at or below the equilibrium moisture content of ${L.label}: no drying time brings the tray there in that gas.`
      : "The target lies above both equilibrium moisture contents, so both gases can reach it; the order is set by "
        + "the two rates and by the distance of the target from each equilibrium value.",
  ];
  return { target: rec.target, rows, winner: win, facts, sentences };
}
