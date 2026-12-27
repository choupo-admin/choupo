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
  The LIVE run of the plant room (C702 S3 + S4; one run since C709).

  WHAT RUNS.  One case, tutorials/batch/membrane/diafilter05_peg_nacl_one_run:
  ONE vessel concentrates on the gel law and then washes at constant volume,
  because its recipe sets `diafiltrateRatio` (make-up over permeate, by volume)
  from 0 to 1 while the vessel filters.  The page writes four things into it: the
  area, the sieving, the time of that recipe line and the end time.

  THE SWITCH IS A TIME.  A recipe line carries a clock, not a concentration, so
  the page works out beforehand when the polymer reaches the reader's C_D
  (switchTime_s: the gel law integrated over the volume, floored to a second)
  and then SHOWS the C_D the engine reached, which is the engine's own and not
  the one asked for.  The end is not planned that finely: the engine is run past
  the target and the page reads the trajectory where the salt crosses it (linear
  between two rows 60 s apart).  At the inputs of the case as shipped nothing is
  changed and nothing is cut: the run is the golden's, to its own last second.

  THE STATE OF THE SWITCH.  The trajectory has a row each 60 s and none at the
  switch; its volume, amounts and clock are the run's `arc1_...` values.  The
  stage of every other row is read from the column `diafiltrateRatio`.

  WHAT IS NOT PHYSICS HERE.  switchTime_s and endTime_s are DECLARED ARITHMETIC:
  they decide when the engine is told to turn the water on and how long it runs,
  never what is shown.  Every number the page shows (times, V(t), C(t), J(t),
  salt(t), make-up, polymer loss) is an engine column, an `arc1_...` value or a
  unit conversion of one (molar masses from the case's records), or a ratio of
  two of them.  The one exception is the ideal washout, a hand law marked as such.
\*---------------------------------------------------------------------------*/

import { useMemo } from "react";
import type { EngineRun } from "../originKinds.js";
import type { RunResult, TrajectoryData } from "../../../adapters/SolverAdapter.js";
import { applyDictOverride, useCaseFilesRun, type DictOverride } from "../../../case/methodRun.js";
import { filesToCaseFiles, tutorialByName } from "../../../cases/tutorials.js";
import type { CaseFiles } from "../../../case/types.js";
import { ENGINE_PLANT, enginePlantOrigin, type EnginePlantRun, type EnginePoint } from "./ufPlantEngine.js";
import { cgOverE, declaredCg, declaredK } from "./ufBenchModel.js";
import { PROTOCOL, plantDiavolumes, plantPlan, saltAfter } from "./ufPlantModel.js";

export const PLANT_CASE = "diafilter05_peg_nacl_one_run";
/** The engine's NaCl sieving declared by the case (R_s = 1 - sieving). */
export const CASE_SIEVE_NACL = 0.99;

export interface LiveInputs {
  /** polymer concentration at which the wash is asked to begin, g/L */
  CD_gL: number;
  /** salt target of the wash, ppm by mass */
  csf_ppm: number;
  /** NaCl rejection the reader asks of the membrane; the dict gets sieving = 1 - R_s */
  Rs: number;
  /** polymer sieving written into the dict (0 = fully retained, the case's value) */
  sievePEG: number;
  /** area written into the dict, m2 (declared sizing, see declaredArea) */
  area_m2: number;
}

/** The inputs the recorded run was made at (the case as shipped). */
export const RECORDED_INPUTS: LiveInputs = {
  CD_gL: cgOverE(declaredCg()), csf_ppm: PROTOCOL.csf_ppm, Rs: Number((1 - CASE_SIEVE_NACL).toPrecision(6)), sievePEG: 0, area_m2: ENGINE_PLANT.area_m2,
};
const sameInputs = (a: LiveInputs, b: LiveInputs): boolean =>
  Math.abs(a.CD_gL - b.CD_gL) < 1e-6 && a.csf_ppm === b.csf_ppm && a.Rs === b.Rs && a.sievePEG === b.sievePEG && a.area_m2 === b.area_m2;

/** The report's hand design of the area (R_s = 0 route) for the time budget at C_D: DECLARED ARITHMETIC, not an engine result. */
export function declaredArea(CD_gL: number, csf_ppm: number, budget_h: number): number {
  const p = plantPlan({ ...PROTOCOL, csf_ppm, Rs: 0, extraN: 0, budget_h }, CD_gL);
  return Math.round(p.A_req_m2 * 1000) / 1000;
}

// ---- the two times the case is given ----------------------------------------------------------

/** The highest polymer sieving at which the vessel still filters: above it a permeate of S c_g would be richer than the charge. */
export const maxSievePEG = (): number => ENGINE_PLANT.points[0]!.C_gL / declaredCg();

/**
 * When the recipe turns the wash water on (s), so that the polymer has reached C_D.  Declared arithmetic on the case's charge,
 * k and c_g: with the wall at c_g the permeate carries S c_g, so the polymer held is m = m_0 - S c_g (V_0 - V); then
 * V_D = V_0 (C_0 - S c_g)/(C_D - S c_g) and t = ∫ dV/(A J), J = k ln[c_g (1 - S)/(m/V - S c_g)], by Simpson's rule in ln V.
 * Floored to a second.  null when the concentration cannot rise.
 */
export function switchTime_s(i: LiveInputs): number | null {
  const k = declaredK(), cg = declaredCg(), p0 = ENGINE_PLANT.points[0]!;
  const V0 = p0.V_L, C0 = p0.C_gL, out = i.sievePEG * cg;
  if (!(C0 > out) || !(i.CD_gL > C0) || !(i.CD_gL < cg)) return null;
  const u0 = Math.log((V0 * (C0 - out)) / (i.CD_gL - out)), n = 400, h = (Math.log(V0) - u0) / n;
  const f = (u: number): number => {
    const V = Math.exp(u), C = (C0 * V0 - out * (V0 - V)) / V;
    return V / (k * Math.log((cg * (1 - i.sievePEG)) / (C - out)));
  };
  let s = 0;
  for (let j = 0; j <= n; j++) s += f(u0 + j * h) * (j === 0 || j === n ? 1 : j % 2 ? 4 : 2);
  return Math.floor(((s * h) / 3 / i.area_m2) * 3600);
}

/** The engine is run this much past the hand time of the wash and READ where the salt crosses the target. */
const PAST = 1.3;

/** The end time given to the case (s): the case's own at the inputs it ships with, else the switch plus PAST times the hand time of the wash. */
export function endTime_s(i: LiveInputs): number | null {
  if (sameInputs(i, RECORDED_INPUTS)) return ENGINE_PLANT.t_conc_s + ENGINE_PLANT.t_DF_s;
  const on = switchTime_s(i);
  if (on === null) return null;
  const V = (PROTOCOL.C0_gL * PROTOCOL.V0_L) / i.CD_gL, J = declaredK() * Math.log(declaredCg() / i.CD_gL);
  return on + Math.ceil(PAST * ((plantDiavolumes({ ...PROTOCOL, csf_ppm: i.csf_ppm, Rs: i.Rs, extraN: 0 }) * V) / (i.area_m2 * J)) * 3600);
}

// ---- the dictionary --------------------------------------------------------------------------

function replaceOnce(text: string, re: RegExp, by: string, what: string): string {
  if (!re.test(text)) throw new Error(`override: ${what} not found in system/flowsheetDict`);
  return text.replace(re, by);
}
const RECIPE_LINE = /\{\s*time\s+[0-9.]+\s*;(\s*action\s+setParameter;\s*unit\s+retentate;\s*key\s+diafiltrateRatio;)/;

/** The shipped case with the reader's area, sieving, switch and end written into it. */
export function plantFiles(i: LiveInputs): CaseFiles {
  const on = switchTime_s(i), end = endTime_s(i);
  if (on === null || end === null) throw new Error(NO_SWITCH(i));
  const entry = tutorialByName(PLANT_CASE);
  if (!entry?.files.rawFiles) throw new Error(`method witness '${PLANT_CASE}' is not in the bundled corpus`);
  const raw: { [rel: string]: string } = { ...entry.files.rawFiles };
  const overrides: DictOverride[] = [
    { file: "system/flowsheetDict", key: "area", value: i.area_m2, unit: "" },
    { file: "system/controlDict", key: "endTime", value: end, unit: "" },
  ];
  for (const o of overrides) raw[o.file] = applyDictOverride(raw[o.file]!, o);
  const f = "system/flowsheetDict";
  raw[f] = replaceOnce(raw[f]!, /sieving[ \t]*\{[^}]*\}/, `sieving   { PEG20000 ${i.sievePEG}; NaCl ${Number((1 - i.Rs).toPrecision(10))}; }`, "'sieving { ... }'");
  raw[f] = replaceOnce(raw[f]!, RECIPE_LINE, `{ time ${on};$1`, "the recipe line that sets diafiltrateRatio");
  return filesToCaseFiles(PLANT_CASE, raw);
}

const NO_SWITCH = (i: LiveInputs): string => i.sievePEG >= maxSievePEG()
  ? `a polymer sieving of ${i.sievePEG} lets the permeate carry ${Number((i.sievePEG * declaredCg()).toPrecision(3))} g/L, more than the ${PROTOCOL.C0_gL} g/L of the charge: the gel law gives zero flux there, and the vessel does not concentrate (the limit is ${Number(maxSievePEG().toPrecision(3))})`
  : `the vessel cannot go from ${PROTOCOL.C0_gL} to ${i.CD_gL} g/L`;

// ---- reading the run --------------------------------------------------------------------------

export interface Row {
  t_s: number; ratio: number; V_L: number; C_gL: number; J_LMH: number; cs_ppm: number; diavolumes: number;
  V_perm_L: number; R_obs_NaCl: number; TMP_bar: number; n_NaCl: number; n_PEG20000: number;
}
type MW = { water: number; NaCl: number; PEG20000: number };
type Kpis = { [key: string]: number };

/** Rows of a trajectory with amounts converted to the reader's units (molar masses of the case's records). */
export function readRows(tr: TrajectoryData, mw: MW = ENGINE_PLANT.MW): Row[] {
  const v = (k: string): number[] => {
    const col = tr.vars[`retentate.${k}`];
    if (!col) throw new Error(`trajectory lacks the column retentate.${k}`);
    return col;
  };
  const nw = v("n_water"), ns = v("n_NaCl"), np = v("n_PEG20000"), V = v("V_m3"), J = v("J_w_LMH"), a = v("diafiltrateRatio");
  const dv = v("diavolumes"), vp = v("V_perm_m3"), R = v("R_obs_NaCl"), P = v("TMP_bar");
  return tr.t.map((t, j) => ({
    t_s: t, ratio: a[j]!, V_L: V[j]! * 1e3, C_gL: (np[j]! * mw.PEG20000) / V[j]!, J_LMH: J[j]!,
    cs_ppm: ((ns[j]! * mw.NaCl) / (nw[j]! * mw.water + ns[j]! * mw.NaCl + np[j]! * mw.PEG20000)) * 1e6,
    diavolumes: dv[j]!, V_perm_L: vp[j]! * 1e3, R_obs_NaCl: R[j]!, TMP_bar: P[j]!, n_NaCl: ns[j]!, n_PEG20000: np[j]!,
  }));
}

/**
 * The state at the switch, from the run's `arc1_...` values: the volume and the clock are printed, an amount is the charge's times
 * the arc's recovery, and the mass is the charge's less what permeated.  The flux and the rejection are those of the first row of
 * the wash: at one volume and one polymer content they do not change.
 */
export function switchRow(rows: Row[], k: Kpis, m0_kg: number, mw: MW = ENGINE_PLANT.MW): Row {
  const on = k["arc1_tEnd_s"]!, V = k["arc1_V_final_m3"]!, first = rows[0]!;
  const wash = rows.find((r) => r.ratio > 0 && r.t_s > on);
  if (!wash) throw new Error("the run ended before its wash began");
  const ns = first.n_NaCl * k["arc1_recovery_NaCl"]!, np = first.n_PEG20000 * k["arc1_recovery_PEG20000"]!;
  return {
    t_s: on, ratio: wash.ratio, V_L: V * 1e3, C_gL: (np * mw.PEG20000) / V, J_LMH: wash.J_LMH,
    cs_ppm: ((ns * mw.NaCl) / (m0_kg - k["arc1_m_permeated_kg"]!)) * 1e6, diavolumes: k["arc1_diavolumes"]!, V_perm_L: k["arc1_V_permeated_m3"]! * 1e3,
    R_obs_NaCl: wash.R_obs_NaCl, TMP_bar: wash.TMP_bar, n_NaCl: ns, n_PEG20000: np,
  };
}

/** Where the salt first falls to `target`: the rows up to it, and the row interpolated there.  null if never. */
export function saltCrossing(rows: Row[], target: number): { upTo: Row[]; at: Row } | null {
  for (let j = 1; j < rows.length; j++) {
    const a = rows[j - 1]!, b = rows[j]!;
    if ((a.cs_ppm - target) * (b.cs_ppm - target) <= 0 && a.cs_ppm !== b.cs_ppm) {
      const w = (target - a.cs_ppm) / (b.cs_ppm - a.cs_ppm);
      const at = Object.fromEntries((Object.keys(a) as (keyof Row)[]).map((q) => [q, a[q] + (b[q] - a[q]) * w])) as unknown as Row;
      return { upTo: [...rows.slice(0, j), at], at };
    }
  }
  return null;
}

const toPoint = (r: Row, stage: "conc" | "DF"): EnginePoint =>
  ({ t_h: r.t_s / 3600, V_L: r.V_L, C_gL: r.C_gL, J_LMH: r.J_LMH, cs_ppm: r.cs_ppm, diavolumes: r.diavolumes, V_perm_L: r.V_perm_L, stage });

/** The run as an EnginePlantRun (what the page reads), or why it cannot be read. */
export function assemblePlant(tr: TrajectoryData, k: Kpis, i: LiveInputs, commit = "live", mw: MW = ENGINE_PLANT.MW): { run: EnginePlantRun } | { error: string } {
  const rows = readRows(tr, mw), on = k["arc1_tEnd_s"];
  if (on === undefined) return { error: "the run has one stage: its recipe did not turn the wash water on" };
  const first = rows[0]!;
  const m0 = ((first.n_NaCl * mw.NaCl) / first.cs_ppm) * 1e6;            // kg, from the amount and its mass fraction
  const at = switchRow(rows, k, m0, mw);
  const wash = [at, ...rows.filter((r) => r.ratio > 0 && r.t_s > on)];
  //  The case as shipped is read to its own last second, as its golden is.
  const cut = sameInputs(i, RECORDED_INPUTS) ? { upTo: wash, at: wash[wash.length - 1]! } : saltCrossing(wash, i.csf_ppm);
  if (!cut) return { error: `the wash did not reach ${i.csf_ppm} ppm of salt within its end time` };
  const end = cut.at;
  return { run: {
    case: PLANT_CASE, commit, MW: mw, area_m2: i.area_m2, TMP_bar: at.TMP_bar,
    t_conc_s: on, t_DF_s: end.t_s - on, V_r_L: at.V_L, VCF: first.V_L / at.V_L, diavolumes: end.diavolumes - at.diavolumes,
    V_DF_L: end.V_perm_L - at.V_perm_L, R_obs_NaCl: end.R_obs_NaCl, recovery_PEG: end.n_PEG20000 / first.n_PEG20000,
    washoutActual: end.n_NaCl / at.n_NaCl, washoutIdeal: saltAfter(1, at.R_obs_NaCl, end.diavolumes - at.diavolumes),   // hand law, marked on the page
    points: [...rows.filter((r) => r.ratio === 0 && r.t_s < on).map((r) => toPoint(r, "conc")), toPoint(at, "conc"), ...cut.upTo.map((r) => toPoint(r, "DF"))],
  } };
}

/** The three instants the page puts side by side: the charge, the switch and the end. */
export function threeInstants(r: EnginePlantRun): { start: EnginePoint; at: EnginePoint; end: EnginePoint } {
  return { start: r.points[0]!, at: r.points.find((p) => p.stage === "DF")!, end: r.points[r.points.length - 1]! };
}

// ---- the hook ----------------------------------------------------------------------------------

/** recorded: the live run of these inputs has not answered; recordedOnly: this browser's engine cannot make it. */
export type PlantState = "recorded" | "running" | "live" | "recordedOnly" | "error";
export interface UfPlantEngine {
  run: EnginePlantRun | null;
  /** the inputs the shown run was made at: the reader's, except when only the recorded run can be shown */
  inputs: LiveInputs | null;
  state: PlantState; err: string | null; origin: EngineRun; log: string | null;
}

/** What the page says when the engine published with it does not run the case (`err` is the run's own reason). */
export function fallbackSentence(err: string): string {
  return /diafiltrateRatio/.test(err)
    ? "The engine of this page is older than the case: diafiltrateRatio, the recipe key that turns the wash water on, came after it, so the recorded run is shown and it does not follow the controls"
    : `The engine did not run here (${err.replace(/\.$/, "")}), so the recorded run is shown and it does not follow the controls`;
}

/** The stored result belongs to these inputs: it switched and ended when they ask (a stale result did so at other times). */
function answers(r: RunResult | null, i: LiveInputs): boolean {
  const t = r?.trajectory?.t, on = r?.kpis?.["retentate"]?.["arc1_tEnd_s"], end = endTime_s(i);
  return !!t && t.length > 1 && end !== null && Math.abs(t[t.length - 1]! - end) < 1.5 && (on === undefined || on === switchTime_s(i));
}

export function useUfPlantEngine(i: LiveInputs | null): UfPlantEngine {
  const key = i ? JSON.stringify(i) : "";
  const stop = i && switchTime_s(i) === null ? NO_SWITCH(i) : null;
  const r = useCaseFilesRun(i && !stop ? () => plantFiles(i) : null, key, "choupoBatch");
  const out = useMemo(
    () => (i && !r.busy && r.result?.trajectory && answers(r.result, i) ? assemblePlant(r.result.trajectory, r.result.kpis?.["retentate"] ?? {}, i) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [r.result, r.busy, key]);
  const live: EngineRun = { mode: "live", case: PLANT_CASE, responds: ["C_D", "salt target", "R_s", "polymer sieving"], busy: r.busy, runKey: key };
  const recorded = enginePlantOrigin(), log = r.log;
  if (!i) return { run: null, inputs: null, state: "error", err: "these inputs ask for no run", origin: recorded, log };
  if (out && "run" in out) return { run: out.run, inputs: i, state: "live", err: null, origin: live, log };
  const no = stop ?? (out && "error" in out ? out.error : null);
  if (no) return { run: null, inputs: i, state: "error", err: no, origin: live, log };
  if (r.err) return { run: ENGINE_PLANT, inputs: RECORDED_INPUTS, state: "recordedOnly", err: fallbackSentence(r.err), origin: recorded, log };
  if (sameInputs(i, RECORDED_INPUTS)) return { run: ENGINE_PLANT, inputs: i, state: "recorded", err: null, origin: recorded, log };
  return { run: null, inputs: i, state: "running", err: null, origin: live, log };
}
