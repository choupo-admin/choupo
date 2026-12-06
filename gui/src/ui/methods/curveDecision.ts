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
  curveDecision -- the "Decide" check of the Curve chapter of Drying (C535 S6,
  docs/design/c535-drying-pilot.md section 5.3), built from a RECORDED engine
  run and from nothing typed.

  The recording is `curveDecisionRecorded.json`, written by
  bin/curate/c535_curve_decision.py: the sucrose tray of the chapter
  (batch/drying/dryer01_sucrose_tray) run as it stands, with the loading
  halved, and with the air's dry bulb raised; the target moisture and the
  deadline are the decision's declared assumptions.

  THE SHAPE:
    { case, engineCommit, target, deadline_s, loading{base_kg_m2, halved_kg_m2}, heat_K,
      runs: [ { id: "base"|"halve"|"heat", label, t[], X[],
                kpis{ R_constant, X_equilibrium, X_critical, t_critical } }, x3 ] }

  The first question orders the times to the target read off the recorded X(t)
  columns with `timeToReach`; the justification orders two engine kpis of the
  winner against the case as it stands.  Nothing here is physics.
\*---------------------------------------------------------------------------*/

import { timeToReach } from "./dryingBalance.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export interface CurveRun {
  id: "base" | "halve" | "heat";
  label: string;
  t: readonly number[];
  X: readonly number[];
  kpis: { R_constant: number; X_equilibrium: number; X_critical: number; t_critical: number };
}
export interface CurveDecisionRecord {
  case: string; engineCommit: string; target: number; deadline_s: number;
  loading: { base_kg_m2: number; halved_kg_m2: number }; heat_K: number;
  runs: readonly [CurveRun, CurveRun, CurveRun];
}

const FILES = import.meta.glob<CurveDecisionRecord>("./curveDecisionRecorded.json",
  { eager: true, import: "default" });

/** The recording, or null while the script has not produced it. */
export function loadCurveDecision(): CurveDecisionRecord | null {
  return FILES["./curveDecisionRecorded.json"] ?? null;
}

const g3 = (v: number): string => String(Number(v.toPrecision(3)));
/** Two engine numbers within this fraction are the same (a number is judged by its own precision). */
const SAME = 1e-3;

/** The time each change takes to reach the target, read off the recorded column. */
export function timesToTarget(rec: CurveDecisionRecord): { base: number | null; halve: number | null; heat: number | null } {
  const at = (r: CurveRun): number | null => timeToReach(r.t, r.X, rec.target);
  return { base: at(rec.runs[0]), halve: at(rec.runs[1]), heat: at(rec.runs[2]) };
}

/** The change that brings the tray to the target sooner, among those that
 *  meet the deadline: 0 = halve the loading, 1 = heat the air, 2 = neither meets it. */
export function sooner(rec: CurveDecisionRecord): 0 | 1 | 2 {
  const { halve, heat } = timesToTarget(rec);
  const okH = halve !== null && halve <= rec.deadline_s;
  const okT = heat !== null && heat <= rec.deadline_s;
  if (!okH && !okT) return 2;
  if (!okT) return 0;
  if (!okH) return 1;
  return halve! <= heat! ? 0 : 1;
}

/** How an engine number moved against the case as it stands. */
function moved(base: number, now: number, up: boolean): boolean {
  const d = (now - base) / Math.abs(base);
  return up ? d > SAME : d < -SAME;
}

export function buildCurveDecision(rec: CurveDecisionRecord): QuizQuestion | null {
  const win = sooner(rec);
  if (win === 2) return null;
  const [base, halve, heat] = rec.runs;
  const W = win === 0 ? halve : heat;
  const times = timesToTarget(rec);
  const tW = win === 0 ? times.halve! : times.heat!, tL = win === 0 ? times.heat! : times.halve!;
  const rateUp = moved(base.kpis.R_constant, W.kpis.R_constant, true);
  const floorDown = moved(base.kpis.X_equilibrium, W.kpis.X_equilibrium, false);
  const combos = [
    { r: true, f: true }, { r: true, f: false }, { r: false, f: true }, { r: false, f: false },
  ] as const;
  const words = (c: { r: boolean; f: boolean }): string =>
    `${c.r ? "R_constant is higher" : "R_constant is unchanged"} and ${c.f ? "X_equilibrium is lower" : "X_equilibrium is unchanged"}`;
  const note = `stored run of ${rec.case} (engine ${rec.engineCommit})`;
  const mins = (s: number): string => g3(s / 60);
  return {
    id: "decide", steps: [3, 5, 6],
    q: `The tray must reach X = ${g3(rec.target)} kg/kg within ${mins(rec.deadline_s)} minutes.  Two changes are on the table, each alone: halve the loading from ${g3(rec.loading.base_kg_m2)} to ${g3(rec.loading.halved_kg_m2)} kg/m2, or heat the air by ${g3(rec.heat_K)} K.  Which brings the tray to the target sooner?`,
    options: ["Halve the loading", `Heat the air by ${g3(rec.heat_K)} K`, "Neither meets the deadline"],
    correct: win,
    feedback: `${win === 0 ? "Halving the loading" : "Heating the air"} reaches X = ${g3(rec.target)} at ${g3(tW)} s, against ${g3(tL)} s for the other change and ${times.base === null ? "never" : g3(times.base) + " s"} as it stands: read from the stored runs' X(t) columns.`,
    hint: "Compare the break time and the floor of the three runs in the table, and where each curve crosses the target on its X(t) column (step 5).",
    hintStep: 5,
    data: [
      { label: "target X", value: `${g3(rec.target)} kg/kg`, origin: "assumption", note: "the specification is declared" },
      { label: "deadline", value: `${mins(rec.deadline_s)} minutes`, origin: "assumption" },
      { label: "the two changes", value: `loading ${g3(rec.loading.base_kg_m2)} to ${g3(rec.loading.halved_kg_m2)} kg/m2; air +${g3(rec.heat_K)} K`, origin: "assumption" },
      { label: "R_constant, as it stands / halved / heated",
        value: `${g3(base.kpis.R_constant)} / ${g3(halve.kpis.R_constant)} / ${g3(heat.kpis.R_constant)} kg/(m2 s)`, origin: "engine", note },
      { label: "t_critical, as it stands / halved / heated",
        value: `${g3(base.kpis.t_critical)} / ${g3(halve.kpis.t_critical)} / ${g3(heat.kpis.t_critical)} s`, origin: "engine", note },
      { label: "X_equilibrium, as it stands / halved / heated",
        value: `${g3(base.kpis.X_equilibrium)} / ${g3(halve.kpis.X_equilibrium)} / ${g3(heat.kpis.X_equilibrium)} kg/kg`, origin: "engine", note },
    ],
    justify: {
      q: `Which two engine numbers changed in the winner's run, against the tray as it stands?`,
      options: combos.map(words),
      correct: combos.findIndex((c) => c.r === rateUp && c.f === floorDown),
      feedback: `${win === 0 ? "Halving the loading" : "Heating the air"}: R_constant ${g3(base.kpis.R_constant)} to ${g3(W.kpis.R_constant)} kg/(m2 s) and X_equilibrium ${g3(base.kpis.X_equilibrium)} to ${g3(W.kpis.X_equilibrium)} kg/kg; the break time went from ${g3(base.kpis.t_critical)} to ${g3(W.kpis.t_critical)} s.`,
      hint: "Read the R_constant row and the X_equilibrium row of the table, as it stands against the winner.",
    },
  };
}

/** Two engine rates within this fraction of R_c are the same (a tie, not a change). */
const PACE_TIE = 0.05;

/** The prediction's observed option, from the engine's R column and its kpi R_constant:
 *  0 = one steady pace to the end, 1 = steady at first and then slower,
 *  2 = slower from the very start.  An ordering of engine numbers, no physics. */
export function observedPace(R: readonly number[], Rc: number): number | null {
  if (R.length === 0 || !(Rc > 0)) return null;
  const near = (r: number): boolean => Math.abs(r - Rc) <= PACE_TIE * Rc;
  if (near(R[R.length - 1]!)) return 0;
  return near(R[0]!) ? 1 : 2;
}
