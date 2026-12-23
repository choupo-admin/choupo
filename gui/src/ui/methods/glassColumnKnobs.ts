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

/** THE COLUMN AT TOTAL REFLUX (C1023, case totalReflux03_glass_pilot): no reflux ratio and no feed; the heater sets the
 *  boil-up, the charge the composition of the flask.  Ranges measured 2026-12-22 (the case's header). */
export interface TotalKnobs { boilupRate: number; nStages: number; benzene: number }
export interface TotalKnobSpec { id: keyof TotalKnobs; label: string; unit: string; min: number; max: number; step: number }
export const TOTAL_KNOBS: readonly TotalKnobSpec[] = [
  { id: "boilupRate", label: "Boil-up (the heater)", unit: "kmol/h", min: 0.8, max: 2.6, step: 0.1 },
  { id: "nStages", label: "Number of stages (the last is the flask)", unit: "1", min: 6, max: 20, step: 1 },
  { id: "benzene", label: "Benzene in the flask, mole fraction", unit: "mol/mol", min: 0.02, max: 0.5, step: 0.02 },
];
export const TOTAL_CASE_KNOBS: TotalKnobs = { boilupRate: 1.7, nStages: 10, benzene: 0.1 };

export function totalKnobsFromValues(values: { [id: string]: number }): TotalKnobs {
  const pick = (id: keyof TotalKnobs): number => {
    const v = values[id], s = TOTAL_KNOBS.find((k) => k.id === id)!;
    return v === undefined || !Number.isFinite(v) ? TOTAL_CASE_KNOBS[id] : Number(Math.min(s.max, Math.max(s.min, v)).toFixed(3));
  };
  return { boilupRate: pick("boilupRate"), nStages: Math.round(pick("nStages")), benzene: pick("benzene") };
}

/** The overrides of a total-reflux state; a knob at the case's own value writes nothing, out of range refuses.
 *  The mole fraction of toluene is the rest, so that the case states a composition that sums to one. */
export function totalOverrides(k: TotalKnobs): DictOverride[] {
  for (const s of TOTAL_KNOBS)
    if (!(k[s.id] >= s.min && k[s.id] <= s.max) || (s.id === "nStages" && !Number.isInteger(k.nStages)))
      throw new Error(`glassColumn: ${s.id} lies in ${s.min} to ${s.max}, not ${k[s.id]}`);
  const out: DictOverride[] = [];
  if (k.nStages !== TOTAL_CASE_KNOBS.nStages) out.push({ file: FS, key: "nStages", value: k.nStages });
  if (k.boilupRate !== TOTAL_CASE_KNOBS.boilupRate) out.push({ file: FS, key: "boilupRate", value: k.boilupRate });
  if (k.benzene !== TOTAL_CASE_KNOBS.benzene) out.push(
    { file: FS, key: "benzene", value: k.benzene }, { file: FS, key: "toluene", value: Number((1 - k.benzene).toFixed(3)) });
  return out;
}

/** The sound references of the cases: twice the default run's reboiler duty (kW) and reflux flow (kmol/h),
 *  rounded.  Illustrative scales (the timbre is synthesised); held to the recorded runs by tests/glassColumnKnobs.test.ts.
 *  The pilot's 16.5 kW and 1.23 kmol/h sounded at 1.6 % and 1.2 % of the old fixed 1000 kW and 100 kmol/h. */
export const COLUMN_SOUND_REF: Readonly<Record<"pilot" | "industrial" | "totalReflux", { QR_kW: number; reflux_kmolh: number }>> = {
  pilot: { QR_kW: 33, reflux_kmolh: 2.47 },
  industrial: { QR_kW: 2650, reflux_kmolh: 200 },
  totalReflux: { QR_kW: 32, reflux_kmolh: 3.68 },
};

export const COLUMN_TRANSITION_BANNER = "Moving between two steady states (interpolated, not simulated): the engine is solving the new one.";
