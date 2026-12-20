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
  glassColumnKnobs (C672 G6): the three knobs of the glass column -- reflux
  ratio, feed stage and number of stages -- written as scalar overrides of the
  shown case's flowsheetDict (the mechanism of case/feedStage.ts
  `liveOverrides`).  A table of numbers and words: no physics.

  THE RANGES are the engine's answering range, measured 2026-12-12 on both
  cases and recorded in their flowsheetDict headers ("CONTROL RANGES"): every
  state exits 0 and the full MESH converges; D is fixed (0.6173 kmol/h pilot,
  50 kmol/h industrial), so R and N move the purity and the duty, not the split.
    refluxRatio  1.0 .. 5   (the flood approach passes 1 above R = 3..4)
    nStages      6 .. 20    (both cases; the industrial header measured to 30)
    feedStage    2 .. N-1   (the page clamps it to the stage count)
  A knob at the case's own value writes nothing, so the default run is the
  recorded one bit for bit.
\*---------------------------------------------------------------------------*/

import type { DictOverride } from "../../case/methodRun.js";

export interface ColumnKnobs { refluxRatio: number; feedStage: number; nStages: number }

export interface ColumnKnobSpec {
  id: "refluxRatio" | "nStages" | "feedStage";
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
}

/** The two bounds of the stage count and the reflux range; the feed stage's upper bound is N - 1. */
export const COLUMN_KNOBS: readonly ColumnKnobSpec[] = [
  { id: "refluxRatio", label: "Reflux ratio R", unit: "1", min: 1.0, max: 5.0, step: 0.1 },
  { id: "nStages", label: "Number of stages (the last is the reboiler)", unit: "1", min: 6, max: 20, step: 1 },
  { id: "feedStage", label: "Feed stage", unit: "1", min: 2, max: 19, step: 1 },
];

/** Each case's own scalars, held to the dictionary by tests/glassColumnKnobs.test.ts. */
export const COLUMN_CASE_KNOBS: Readonly<Record<"pilot" | "industrial", ColumnKnobs>> = {
  pilot: { refluxRatio: 2.0, feedStage: 5, nStages: 10 },
  industrial: { refluxRatio: 2.0, feedStage: 8, nStages: 15 },
};

const FS = "system/flowsheetDict";

/** Knob values from the sliders: each clamped into its range, N and the feed stage whole numbers,
 *  the feed stage inside 2 .. N - 1 (a feed on the reboiler or the top stage is not a column). */
export function knobsFromValues(base: ColumnKnobs, values: { [id: string]: number }): ColumnKnobs {
  const pick = (id: ColumnKnobSpec["id"], dflt: number): number => {
    const v = values[id];
    const s = COLUMN_KNOBS.find((k) => k.id === id)!;
    return v === undefined || !Number.isFinite(v) ? dflt : Math.min(s.max, Math.max(s.min, v));
  };
  const nStages = Math.round(pick("nStages", base.nStages));
  const feedStage = Math.min(nStages - 1, Math.max(2, Math.round(pick("feedStage", base.feedStage))));
  return { refluxRatio: Number(pick("refluxRatio", base.refluxRatio).toFixed(2)), feedStage, nStages };
}

/** The overrides of the three knobs.  A knob at the case's own value writes nothing.  Out of range
 *  refuses (a number the engine was never measured on is not sent). */
export function columnOverrides(caseKnobs: ColumnKnobs, k: ColumnKnobs): DictOverride[] {
  const spec = (id: ColumnKnobSpec["id"]) => COLUMN_KNOBS.find((s) => s.id === id)!;
  for (const id of ["refluxRatio", "nStages"] as const) {
    const s = spec(id);
    if (!(k[id] >= s.min && k[id] <= s.max))
      throw new Error(`glassColumn: ${id} lies in ${s.min} to ${s.max}, not ${k[id]}`);
  }
  if (!(Number.isInteger(k.nStages) && Number.isInteger(k.feedStage) && k.feedStage >= 2 && k.feedStage <= k.nStages - 1))
    throw new Error(`glassColumn: the feed stage lies in 2 to N-1 (whole numbers), not ${k.feedStage} with N = ${k.nStages}`);
  const out: DictOverride[] = [];
  if (k.nStages !== caseKnobs.nStages) out.push({ file: FS, key: "nStages", value: k.nStages });
  if (k.feedStage !== caseKnobs.feedStage) out.push({ file: FS, key: "feedStage", value: k.feedStage });
  if (k.refluxRatio !== caseKnobs.refluxRatio) out.push({ file: FS, key: "refluxRatio", value: k.refluxRatio });
  return out;
}

/** The sound references of the two cases: twice the default run's reboiler duty (kW) and reflux flow (kmol/h),
 *  rounded.  Illustrative scales (the timbre is synthesised); held to the recorded runs by tests/glassColumnKnobs.test.ts.
 *  The pilot's 16.5 kW and 1.23 kmol/h sounded at 1.6 % and 1.2 % of the old fixed 1000 kW and 100 kmol/h. */
export const COLUMN_SOUND_REF: Readonly<Record<"pilot" | "industrial", { QR_kW: number; reflux_kmolh: number }>> = {
  pilot: { QR_kW: 33, reflux_kmolh: 2.47 },
  industrial: { QR_kW: 2650, reflux_kmolh: 200 },
};

export const COLUMN_TRANSITION_BANNER = "Moving between two steady states (interpolated, not simulated): the engine is solving the new one.";
