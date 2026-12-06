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
  whyDidItNotDryDecision -- the prediction and the DECISION of the Diagnose
  chapter (C535 S7, docs/design/c535-drying-pilot.md sections 3.3 and 5.3),
  built from ENGINE numbers and nothing typed.

  THE PREDICTION is answered by the four verdict chips of the page: its
  observed option is an ORDERING of those verdicts (how many dryers are
  time-limited), never physics.

  THE DECISION is built from a RECORDED run: `whyDidItNotDryDecisionRecorded
  .json`, written by bin/curate/c535_diagnose_decision.py from the case
  steady/drying/convDryer01_sugar_curve.  Until that file exists the chapter
  draws the decision disabled with one sentence.  THE SHAPE:
    { case, engineCommit, specification,
      options: [ { id, label, unit, moved, kpis{ X_final, X_equilibrium_inlet_air,
                    Y_air_in, Y_air_out, T_air_out } }, ... ] }
  The option "asIs" is the co-current dryer unchanged; the others each move
  one input.  The right remedy is the one whose recorded X_final falls below
  the specification (exactly one must, or nothing is asked); the two numbers
  that explain it are an ordering of its recorded exhaust humidity and
  exhaust temperature against the unchanged dryer's.
\*---------------------------------------------------------------------------*/

import type { Verdict } from "./dryingBalance.js";
import type { QuizQuestion } from "./lessonQuiz.js";

// ---- the prediction ------------------------------------------------------------

export const WHY_PREDICTIONS = [
  {
    id: "why-time",
    q: "A dryer left its product wetter than the specification.  Will giving it twice the time fix it?",
    options: [
      "Yes: time dries any product as far as you like",
      "Only for some dryers: it depends on which limit stopped them",
      "No: time never changes how dry the product gets",
    ],
    why: "Ordered from the four chips of the card below: a dryer answers to time only where "
      + "its chip says time-limited; the others stopped on room, heat or the floor of the isotherm.",
  },
] as const;

/** Which option the four verdicts support: 0 when every classified dryer is
 *  time-limited, 2 when none is, 1 otherwise; null until all four are in. */
export function observedTime(verdicts: readonly (Verdict | null)[]): number | null {
  if (verdicts.length === 0 || verdicts.some((v) => v === null)) return null;
  const classified = verdicts.filter((v) => v !== "not-classified");
  if (classified.length === 0) return null;
  const timed = classified.filter((v) => v === "time-limited").length;
  if (timed === 0) return 2;
  return timed === classified.length ? 0 : 1;
}

// ---- the decision --------------------------------------------------------------

export interface RecordedOption {
  id: string; label: string; unit: string; moved: string;
  kpis: {
    X_final: number; X_equilibrium_inlet_air: number;
    Y_air_in: number; Y_air_out: number; T_air_out: number;
  };
}
export interface RecordedDiagnose {
  case: string; engineCommit: string; specification: number;
  options: readonly RecordedOption[];
}

const FILES = import.meta.glob<RecordedDiagnose>("./whyDidItNotDryDecisionRecorded.json",
  { eager: true, import: "default" });

/** The recording, or null while the script has not produced it. */
export function loadDiagnoseRecording(): RecordedDiagnose | null {
  return FILES["./whyDidItNotDryDecisionRecorded.json"] ?? null;
}

const g3 = (v: number): string => String(Number(v.toPrecision(3)));
const NONE = "None of them";

const asIsOf = (rec: RecordedDiagnose): RecordedOption | undefined =>
  rec.options.find((o) => o.id === "asIs");

/** The remedies offered (every option but the unchanged dryer). */
export const remediesOf = (rec: RecordedDiagnose): readonly RecordedOption[] =>
  rec.options.filter((o) => o.id !== "asIs");

/** The index (in `remediesOf`) of the one remedy below the specification, or null
 *  unless exactly one is. */
export function rightRemedy(rec: RecordedDiagnose): number | null {
  const hits = remediesOf(rec).map((o, i) => (o.kpis.X_final < rec.specification ? i : -1)).filter((i) => i >= 0);
  return hits.length === 1 ? hits[0]! : null;
}

/** Winner against the unchanged dryer: does its exhaust carry more water, and
 *  does it leave hotter?  (Two orderings of engine numbers.) */
export function decidingNumbers(win: RecordedOption, base: RecordedOption): { wetter: boolean; hotter: boolean } {
  return { wetter: win.kpis.Y_air_out > base.kpis.Y_air_out, hotter: win.kpis.T_air_out > base.kpis.T_air_out };
}

export function buildDiagnoseDecision(rec: RecordedDiagnose): QuizQuestion | null {
  const base = asIsOf(rec);
  const rem = remediesOf(rec);
  const right = rightRemedy(rec);
  if (!base || right === null) return null;
  const win = rem[right]!;
  const src = `stored run of ${rec.case} (engine ${rec.engineCommit})`;
  const d = decidingNumbers(win, base);
  const wetWord = (w: boolean): string => (w ? "its exhaust carries more water" : "its exhaust carries less water");
  const heatWord = (h: boolean): string => (h ? "leaves hotter" : "leaves cooler");
  const combos = [
    { wetter: true, hotter: false }, { wetter: true, hotter: true },
    { wetter: false, hotter: false }, { wetter: false, hotter: true },
  ];
  const justOptions = combos.map((c) => `${wetWord(c.wetter)} and the gas ${heatWord(c.hotter)}`);
  const justCorrect = combos.findIndex((c) => c.wetter === d.wetter && c.hotter === d.hotter);
  const data = [
    { label: "specification X_spec", value: `${g3(rec.specification)} kg/kg`, origin: "assumption" as const,
      note: "the specification is declared by the page, not computed" },
    { label: `${base.label}: X_final`, value: `${g3(base.kpis.X_final)} kg/kg`, origin: "engine" as const, note: src },
    ...rem.map((o) => ({ label: `${o.label}: X_final`, value: `${g3(o.kpis.X_final)} kg/kg`,
      origin: "engine" as const, note: `${src}; moved: ${o.moved}` })),
    { label: "floor X_eq of the air as fed", value: `${g3(base.kpis.X_equilibrium_inlet_air)} kg/kg`,
      origin: "engine" as const, note: src },
    { label: `${base.label}: exhaust Y, T`, value: `${g3(base.kpis.Y_air_out)} kg/kg, ${g3(base.kpis.T_air_out)} K`,
      origin: "engine" as const, note: src },
    { label: `${win.label}: exhaust Y, T`, value: `${g3(win.kpis.Y_air_out)} kg/kg, ${g3(win.kpis.T_air_out)} K`,
      origin: "engine" as const, note: src },
  ];
  return {
    id: "decide-remedy", steps: [2, 4],
    q: `The co-current sugar dryer leaves X = ${g3(base.kpis.X_final)} kg/kg and the specification is X = ${g3(rec.specification)}.  The floor X_eq of its air is far below both.  Which remedy brings it below the specification?`,
    options: [...rem.map((o) => o.label), NONE],
    correct: right,
    feedback: `${win.label} leaves X = ${g3(win.kpis.X_final)} against ${g3(rec.specification)}; the other remedies leave ${rem.filter((_, i) => i !== right).map((o) => `${g3(o.kpis.X_final)} (${o.label.toLowerCase()})`).join(", ")}: read from the stored runs.`,
    hint: "Read each remedy's X_final in the table against the specification, and the floor X_eq beside them: which limit of step 2 is the dryer at?",
    hintStep: 2,
    data,
    justify: {
      q: `Which two engine numbers explain why ${win.label.toLowerCase()} works?  Compare its exhaust with the unchanged dryer's in the table above.`,
      options: justOptions, correct: justCorrect,
      feedback: `${win.label} gives exhaust Y ${g3(win.kpis.Y_air_out)} against ${g3(base.kpis.Y_air_out)} kg/kg and T ${g3(win.kpis.T_air_out)} against ${g3(base.kpis.T_air_out)} K (${wetWord(d.wetter)}, and the gas ${heatWord(d.hotter)}): the same floor, a gas used further.`,
      hint: "Look at the two exhaust rows of the table: how much water, and how hot.",
    },
  };
}
