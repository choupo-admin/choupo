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
  whichTowelDecision -- the "Decide" check of the Start chapter (C535 S5,
  docs/design/c535-drying-pilot.md sections 2.3 and 5.3), built from a
  RECORDED engine run and from nothing typed.

  The recording is `twoRoomsDecisionRecorded.json`, written by
  bin/curate/c535_two_rooms_decision.py (the laptop, slice S4) from the case
  dryer04_two_rooms.  Until that file exists `loadRecordedDecision()` is null
  and the chapter draws the decision disabled with one sentence.  The code
  path is held by a fixture of the same SHAPE (tests/whichTowel.test.ts).

  THE SHAPE (the contract with the recording script):
    { case, engineCommit, target,            // target X, kg/kg, the declared spec
      rooms: [ { id, label, Y, k_Y, t[], X[], kpis{ R_constant, X_equilibrium } }, ...2 ] }
  Room A is the drier room, room B the humid one with the assumed fan.

  Every option is built from those numbers: the first question (which room
  reaches the target first) by ordering the two times read off the recorded
  X(t) columns with `timeToReach`; the justification (which two engine
  numbers decided it) by ordering the two R_constant kpis and the two
  X_equilibrium kpis.  Nothing is physics; it is an ordering of engine numbers.
\*---------------------------------------------------------------------------*/

import { timeToReach } from "./dryingBalance.js";
import type { QuizQuestion } from "./lessonQuiz.js";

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

/** The decision as a quiz item with `justify` and `data`, from the recording.
 *  Null when neither room reaches the target (nothing to decide). */
export function buildDecision(rec: RecordedDecision): QuizQuestion | null {
  const win = fasterRoom(rec);
  if (win === 2) return null;
  const [A, B] = rec.rooms;
  const W = rec.rooms[win], L = rec.rooms[win === 0 ? 1 : 0];
  const times = decisionTimes(rec);
  const facts = decidingFacts(rec, win);
  const rateWord = (hi: boolean): string => (hi ? "the higher constant rate" : "the lower constant rate");
  const floorWord = (lo: boolean): string => (lo ? "the lower floor" : "the higher floor");
  // The four combinations, in a fixed order; the right one is the one the numbers show.
  const combos: readonly { rate: boolean; floor: boolean }[] = [
    { rate: true, floor: true }, { rate: true, floor: false },
    { rate: false, floor: true }, { rate: false, floor: false },
  ];
  const options = combos.map((c) => `${W.label} has ${rateWord(c.rate)} and ${floorWord(c.floor)}`);
  const correct = combos.findIndex((c) => c.rate === facts.rate && c.floor === facts.floor);
  const dataRow = (r: RecordedRoom): string => `${r.label}: air Y ${g3(r.Y)}, k_Y ${g3(r.k_Y)}`;
  return {
    id: "decide", steps: [2, 3],
    q: `${A.label} and ${B.label} hold the same wet tray.  ${B.label} has the more humid air but a fan, so its gas-film coefficient is larger.  Which room brings the tray to X = ${g3(rec.target)} kg/kg first?`,
    options: [`${A.label}`, `${B.label}`, "Neither reaches it"],
    correct: win,
    feedback: `${W.label} reaches X = ${g3(rec.target)} first (${g3(times[win === 0 ? "A" : "B"]!)} s against ${times[win === 0 ? "B" : "A"] === null ? "never within the run" : `${g3(times[win === 0 ? "B" : "A"]!)} s`}): read from the stored run's X(t) columns.`,
    hint: "Read the two curves in the first plot again: which room's air leaves the larger gap to the wet surface, and where does each curve level off?",
    hintStep: 2,
    data: [
      { label: dataRow(A), value: `${A.label}, ${B.label}`, origin: "assumption",
        note: `the rooms are declared, and the fan is assumed to raise k_Y` },
      { label: "target X", value: `${g3(rec.target)} kg/kg`, origin: "assumption" },
      { label: `R_constant, ${A.label} / ${B.label}`, value: `${g3(A.kpis.R_constant)} / ${g3(B.kpis.R_constant)} kg/(m2 s)`, origin: "engine",
        note: `stored run of ${rec.case} (engine ${rec.engineCommit})` },
      { label: `X_equilibrium, ${A.label} / ${B.label}`, value: `${g3(A.kpis.X_equilibrium)} / ${g3(B.kpis.X_equilibrium)} kg/kg`, origin: "engine",
        note: `stored run of ${rec.case} (engine ${rec.engineCommit})` },
    ],
    justify: {
      q: `Which two engine numbers explain why ${W.label} wins?  Compare ${W.label} with ${L.label} in the table above.`,
      options, correct,
      feedback: `${W.label} has R_constant ${g3(W.kpis.R_constant)} against ${g3(L.kpis.R_constant)} kg/(m2 s) (${rateWord(facts.rate)}) and a floor X_equilibrium of ${g3(W.kpis.X_equilibrium)} against ${g3(L.kpis.X_equilibrium)} kg/kg (${floorWord(facts.floor)}): the two numbers together set the order.`,
      hint: "Look at the two engine rows of the table: the rate while the surface is wet, and the floor.",
    },
  };
}
