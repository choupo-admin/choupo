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
  chartDecision -- the "Decide" check of the Chart chapter of Drying (C535 S6,
  docs/design/c535-drying-pilot.md section 5.3), built from a RECORDED engine
  run and from nothing typed.

  The recording is `chartDecisionRecorded.json`, written by
  bin/curate/c535_chart_decision.py from the props case
  psychro02_air_water: two intake days, each as drawn at its own dry bulb and
  RH, and each heated to the same dry bulb with no water added (the RH entered
  there is the one that keeps the engine's Y; the script says so).

  THE SHAPE:
    { case, engineCommit, dryerT_C,
      days: [ { id, label, intake{T_C,RH_pct,Y,dewPoint_C,wetBulb_C},
                           heated{T_C,RH_pct,Y,dewPoint_C,wetBulb_C} }, x2 ] }

  Every option is an ORDERING of engine numbers: which heated air has the
  lower wet bulb (the room it leaves for water at the dryer's temperature),
  and whether its Y and its wet bulb are each the lower.  No physics here.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";

export interface ChartState { T_C: number; RH_pct: number; Y: number; dewPoint_C: number; wetBulb_C: number }
export interface ChartDay { id: string; label: string; intake: ChartState; heated: ChartState }
export interface ChartDecisionRecord {
  case: string; engineCommit: string; dryerT_C: number;
  days: readonly [ChartDay, ChartDay];
}

const FILES = import.meta.glob<ChartDecisionRecord>("./chartDecisionRecorded.json",
  { eager: true, import: "default" });

/** The recording, or null while the script has not produced it. */
export function loadChartDecision(): ChartDecisionRecord | null {
  return FILES["./chartDecisionRecorded.json"] ?? null;
}

const g3 = (v: number): string => String(Number(v.toPrecision(3)));

/** The day that leaves more room for water at the dryer's temperature: the
 *  one whose heated air has the lower wet bulb (0 = first, 1 = second);
 *  2 when the two wet bulbs are the same to a tenth of a kelvin. */
export function roomierDay(rec: ChartDecisionRecord): 0 | 1 | 2 {
  const [a, b] = rec.days;
  if (Math.abs(a.heated.wetBulb_C - b.heated.wetBulb_C) < 0.1) return 2;
  return a.heated.wetBulb_C < b.heated.wetBulb_C ? 0 : 1;
}

/** The decision as a quiz item with `justify` and `data`; null on a tie. */
export function buildChartDecision(rec: ChartDecisionRecord): QuizQuestion | null {
  const win = roomierDay(rec);
  if (win === 2) return null;
  const W = rec.days[win], L = rec.days[win === 0 ? 1 : 0];
  const lowY = W.heated.Y < L.heated.Y, lowWb = W.heated.wetBulb_C < L.heated.wetBulb_C;
  const combos = [
    { y: true, wb: true }, { y: true, wb: false }, { y: false, wb: true }, { y: false, wb: false },
  ] as const;
  const words = (c: { y: boolean; wb: boolean }): string =>
    `${W.label} has ${c.y ? "the lower" : "the higher"} humidity ratio and ${c.wb ? "the lower" : "the higher"} wet bulb`;
  const note = `stored run of ${rec.case} (engine ${rec.engineCommit})`;
  const [A, B] = rec.days;
  return {
    id: "decide", steps: [1, 3, 4],
    q: `A dryer's heater takes its intake from ${A.label} or from ${B.label} and heats it to ${g3(rec.dryerT_C)} °C, adding no water.  Which intake leaves more room for water in the heated air?`,
    options: [A.label, B.label, "The same"],
    correct: win,
    feedback: `${W.label}: heated to ${g3(rec.dryerT_C)} °C its air has a wet bulb of ${g3(W.heated.wetBulb_C)} °C against ${g3(L.heated.wetBulb_C)} °C, and a humidity ratio of ${g3(W.heated.Y)} against ${g3(L.heated.Y)} kg/kg.  Read from the stored states.`,
    hint: "Heating moves the point sideways on the chart.  Compare what stays the same on that move (step 4), and the wet bulb each heated state sits on (step 3).",
    hintStep: 4,
    data: [
      ...rec.days.map((d) => ({
        label: `${d.label}: intake`, value: `${g3(d.intake.T_C)} °C, ${g3(d.intake.RH_pct)} % RH`,
        origin: "assumption" as const, note: "the two days are declared" })),
      { label: "dryer temperature", value: `${g3(rec.dryerT_C)} °C`, origin: "assumption" as const },
      ...rec.days.map((d) => ({
        label: `${d.label}: Y at intake`, value: `${g3(d.intake.Y)} kg/kg`, origin: "engine" as const, note })),
      ...rec.days.map((d) => ({
        label: `${d.label}: heated, RH / wet bulb`,
        value: `${g3(d.heated.RH_pct)} % / ${g3(d.heated.wetBulb_C)} °C`, origin: "engine" as const, note })),
    ],
    justify: {
      q: `Which two engine numbers show why ${W.label} leaves more room?  Compare ${W.label} with ${L.label} in the table above.`,
      options: combos.map(words),
      correct: combos.findIndex((c) => c.y === lowY && c.wb === lowWb),
      feedback: `${W.label} carries ${g3(W.heated.Y)} against ${g3(L.heated.Y)} kg of water per kg of dry air, and its heated wet bulb is ${g3(W.heated.wetBulb_C)} against ${g3(L.heated.wetBulb_C)} °C: heating moved neither Y, so the day's water decides, and a lower wet bulb is more room.`,
      hint: "Look at the engine rows of the table: the humidity ratio of each intake, and the wet bulb of each heated state.",
    },
  };
}
