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
  chartDecision -- the recorded run behind Example 4 of the chapter
  Psychrometrics ("Two intakes heated to one dryer temperature", C535,
  docs/design/c535-handbook-chapter.md), built from a RECORDED engine run and
  from nothing typed.  Until 2026-12-06 the same recording fed a "Decide"
  question behind a prediction; the comparison survives as a worked example.

  The recording is `chartDecisionRecorded.json`, written by
  bin/curate/c535_chart_decision.py from the props case
  psychro02_air_water: two intakes, each as drawn at its own dry bulb and
  RH, and each heated to the same dry bulb with no water added (the RH entered
  there is the one that keeps the engine's Y; the script says so).

  THE SHAPE:
    { case, engineCommit, dryerT_C,
      days: [ { id, label, intake{T_C,RH_pct,Y,dewPoint_C,wetBulb_C},
                           heated{T_C,RH_pct,Y,dewPoint_C,wetBulb_C} }, x2 ] }

  Every sentence of the example is an ORDERING of engine numbers, or a
  difference of two of them written out: which heated stream has the lower
  wet bulb, hence the larger wet-bulb depression at the dryer's temperature,
  and whether its humidity ratio and its intake relative humidity are each the
  lower.  No physics here.
\*---------------------------------------------------------------------------*/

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

/** The intake whose heated air has the lower wet bulb, hence the larger
 *  wet-bulb depression at the dryer's temperature (0 = first, 1 = second);
 *  2 when the two wet bulbs are the same to a tenth of a kelvin. */
export function roomierDay(rec: ChartDecisionRecord): 0 | 1 | 2 {
  const [a, b] = rec.days;
  if (Math.abs(a.heated.wetBulb_C - b.heated.wetBulb_C) < 0.1) return 2;
  return a.heated.wetBulb_C < b.heated.wetBulb_C ? 0 : 1;
}

/** One stream of the example: its recorded states and the page's one subtraction. */
export interface ChartExampleRow {
  id: string;
  intake: ChartState;
  heated: ChartState;
  /** Wet-bulb depression of the heated air, T - T_wb [K]: page arithmetic on two recorded numbers. */
  depression_K: number;
}

export interface ChartExample {
  dryerT_C: number;
  rows: readonly [ChartExampleRow, ChartExampleRow];
  /** The stream with the larger depression (index), or 2 on a tie. */
  larger: 0 | 1 | 2;
  /** The example's conclusions, each an ordering of recorded numbers. */
  sentences: readonly string[];
}

/** Example 4 as data: the rows of its table and its sentences, all read from the recording. */
export function buildChartExample(rec: ChartDecisionRecord): ChartExample {
  const rows = rec.days.map((d) => ({
    id: d.id, intake: d.intake, heated: d.heated, depression_K: d.heated.T_C - d.heated.wetBulb_C,
  })) as unknown as [ChartExampleRow, ChartExampleRow];
  const larger = roomierDay(rec);
  const [A, B] = rows;
  const sentences: string[] = [
    `Sensible heating adds no vapour: each stream keeps its humidity ratio, ${g3(A.heated.Y)} kg/kg dry air for `
      + `${A.id} and ${g3(B.heated.Y)} for ${B.id}, while its relative humidity falls from ${g3(A.intake.RH_pct)} % to `
      + `${g3(A.heated.RH_pct)} % for ${A.id} and from ${g3(B.intake.RH_pct)} % to ${g3(B.heated.RH_pct)} % for ${B.id}.`,
  ];
  if (larger === 2) {
    sentences.push(`At ${g3(rec.dryerT_C)} °C the two streams have the same wet-bulb temperature to a tenth of a kelvin.`);
    return { dryerT_C: rec.dryerT_C, rows, larger, sentences };
  }
  const W = rows[larger], L = rows[larger === 0 ? 1 : 0];
  sentences.push(
    `At ${g3(rec.dryerT_C)} °C stream ${W.id} has the lower wet-bulb temperature, ${g3(W.heated.wetBulb_C)} °C against `
    + `${g3(L.heated.wetBulb_C)} °C, and the ${W.heated.Y < L.heated.Y ? "lower" : "higher"} humidity ratio.  Its wet-bulb `
    + `depression, the difference between the dry-bulb and the wet-bulb temperature, is ${g3(W.depression_K)} K against `
    + `${g3(L.depression_K)} K: a wet surface in it is the colder, and the driving force for evaporation the larger.`);
  if (W.intake.RH_pct > L.intake.RH_pct) {
    sentences.push(
      `The relative humidity at intake orders the two streams the other way: stream ${W.id} enters at `
      + `${g3(W.intake.RH_pct)} % against ${g3(L.intake.RH_pct)} %.  The state of the heated gas is fixed by the humidity `
      + "ratio of the intake, which the relative humidity alone does not give.");
  }
  return { dryerT_C: rec.dryerT_C, rows, larger, sentences };
}
