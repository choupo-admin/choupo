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
  The LIVE two-stage run of the plant room (C702 S3 + S4, live since 12-14).

  WHAT RUNS.  Run 1 is tutorials/batch/membrane/diafilter04_peg_nacl_concentrate_wash
  (concentration on the gel law) with the reader's area, sieving and an END TIME
  (the horizon below); run 2 is diafilter04b_peg_nacl_wash (constant-volume wash)
  whose 0/internalStates/retentate is WRITTEN from the engine's state of run 1 at
  the moment its polymer concentration crosses the reader's C_D (the amounts and the
  volume of the two bracketing trajectory rows, interpolated linearly: a copy of
  engine values, not physics), with the reader's wash end time.  `batchDiafilter`
  has one mode per unit and ends at an end time, never at a target, so the engine
  is run past the target and the page READS the trajectory where the target is
  crossed.  The two cases and their hand-over are described in their READMEs.

  WHAT IS NOT PHYSICS HERE.  The horizons are DECLARED ARITHMETIC (the hand
  quadrature of ufPlantModel.ts times a safety factor): they only decide how long
  the engine is run, never what is shown.  Every number the page shows (times,
  V(t), C(t), J(t), salt(t), diafiltrate, polymer loss) is an engine column or a
  unit conversion of one (molar masses from the case's records), or a ratio of
  two of them.  The one exception is the ideal washout, a hand law marked as such.
\*---------------------------------------------------------------------------*/

import { useMemo } from "react";
import type { EngineRun } from "../originKinds.js";
import type { TrajectoryData } from "../../../adapters/SolverAdapter.js";
import { applyDictOverride, useCaseFilesRun, type DictOverride } from "../../../case/methodRun.js";
import { filesToCaseFiles, tutorialByName } from "../../../cases/tutorials.js";
import type { CaseFiles } from "../../../case/types.js";
import { ENGINE_PLANT, type EnginePlantRun, type EnginePoint } from "./ufPlantEngine.js";
import { declaredCg, declaredK } from "./ufBenchModel.js";
import { PROTOCOL, plantDiavolumes, plantPlan, saltAfter } from "./ufPlantModel.js";

export const STAGE1_CASE = "diafilter04_peg_nacl_concentrate_wash";
export const STAGE2_CASE = "diafilter04b_peg_nacl_wash";
/** The engine's NaCl sieving declared by both cases (R_s = 1 - sieving). */
export const CASE_SIEVE_NACL = 0.99;

export interface LiveInputs {
  /** polymer concentration at which the concentration stage ends and the wash begins, g/L */
  CD_gL: number;
  /** salt target of the wash, ppm by mass */
  csf_ppm: number;
  /** NaCl rejection the reader asks of the membrane; the dict gets sieving = 1 - R_s */
  Rs: number;
  /** polymer sieving written into the dict (0 = fully retained, the case's value) */
  sievePEG: number;
  /** area written into both dicts, m2 (declared sizing, see declaredArea) */
  area_m2: number;
}

/** The report's hand design of the area (R_s = 0 route) for the time budget at C_D: DECLARED ARITHMETIC, not an engine result. */
export function declaredArea(CD_gL: number, csf_ppm: number, budget_h: number): number {
  const p = plantPlan({ ...PROTOCOL, csf_ppm, Rs: 0, extraN: 0, budget_h }, CD_gL);
  return Math.round(p.A_req_m2 * 1000) / 1000;
}

/** Safety factors on the declared hand times: the engine is run this much past them and READ where it crosses the target. */
const HORIZON1 = 1.1;
const HORIZON2 = 1.3;

/** Stage-1 end time (s): hand time at the area, times HORIZON1.  Arithmetic that sizes the run only. */
export function horizon1_s(i: LiveInputs): number {
  const k = declaredK(), cg = declaredCg();
  const m = PROTOCOL.C0_gL * PROTOCOL.V0_L;
  // t = (m/(A k)) * integral dC/(C^2 ln(cg/C)) by the trapezoid on 400 panels (sizing only)
  const f = (C: number): number => 1 / (C * C * Math.log(cg / C));
  const a = PROTOCOL.C0_gL, b = Math.min(Math.max(i.CD_gL, a), cg * 0.999), n = 400;
  let s = 0;
  for (let j = 0; j < n; j++) s += (f(a + ((b - a) * j) / n) + f(a + ((b - a) * (j + 1)) / n)) / 2 * ((b - a) / n);
  const loss = 1 + 3 * i.sievePEG;                       // polymer that passes slows the concentration (sizing only)
  return Math.ceil(HORIZON1 * loss * (m / (i.area_m2 * k)) * s * 3600);
}

/** Stage-2 end time (s) from the engine's start state of the wash (V in L, C in g/L, salt in ppm). */
export function horizon2_s(i: LiveInputs, start: { V_L: number; C_gL: number; cs_ppm: number }): number {
  const k = declaredK(), cg = declaredCg();
  const Nd = Math.log(Math.max(start.cs_ppm / i.csf_ppm, 1.0001)) / Math.max(1 - i.Rs, 1e-3);
  const J = k * Math.log(cg / Math.min(start.C_gL, cg * 0.999));
  return Math.ceil(HORIZON2 * ((Nd * start.V_L) / (i.area_m2 * J)) * 3600);
}

// ---- the dictionaries ------------------------------------------------------------------------

function sievingText(text: string, sieveNaCl: number, sievePEG: number): string {
  const re = /sieving[ \t]*\{[^}]*\}/;
  if (!re.test(text)) throw new Error("override: 'sieving { ... }' not found in system/flowsheetDict");
  return text.replace(re, `sieving   { PEG20000 ${sievePEG}; NaCl ${Number(sieveNaCl.toPrecision(10))}; }`);
}

function liveCase(witness: string, i: LiveInputs, overrides: readonly DictOverride[]): CaseFiles {
  const entry = tutorialByName(witness);
  if (!entry?.files.rawFiles) throw new Error(`method witness '${witness}' is not in the bundled corpus`);
  const raw: { [rel: string]: string } = { ...entry.files.rawFiles };
  for (const o of overrides) {
    const body = raw[o.file];
    if (body === undefined) throw new Error(`override: file '${o.file}' not in witness '${witness}'`);
    raw[o.file] = applyDictOverride(body, o);
  }
  raw["system/flowsheetDict"] = sievingText(raw["system/flowsheetDict"]!, 1 - i.Rs, i.sievePEG);
  return filesToCaseFiles(witness, raw);
}

const num = (x: number): number => Number(x.toPrecision(15));

export function stage1Overrides(i: LiveInputs): DictOverride[] {
  return [
    { file: "system/flowsheetDict", key: "area", value: i.area_m2, unit: "" },
    { file: "system/controlDict", key: "endTime", value: horizon1_s(i), unit: "" },
  ];
}
export const stage1Files = (i: LiveInputs): CaseFiles => liveCase(STAGE1_CASE, i, stage1Overrides(i));

/** An engine state, read from a trajectory row (amounts in kmol, volume in m3). */
export interface EngineState { n_water: number; n_NaCl: number; n_PEG20000: number; V_m3: number; }

export function stage2Overrides(i: LiveInputs, s: EngineState, end_s: number): DictOverride[] {
  const total = s.n_water + s.n_NaCl + s.n_PEG20000;
  const f = "0/internalStates/retentate";
  return [
    { file: "system/flowsheetDict", key: "area", value: i.area_m2, unit: "" },
    { file: "system/controlDict", key: "endTime", value: end_s, unit: "" },
    { file: f, key: "V", value: num(s.V_m3), unit: "" },
    { file: f, key: "totalMoles", value: num(total), unit: "" },
    { file: f, key: "water", value: num(s.n_water / total), unit: "" },
    { file: f, key: "NaCl", value: num(s.n_NaCl / total), unit: "" },
    { file: f, key: "PEG20000", value: num(s.n_PEG20000 / total), unit: "" },
  ];
}
export const stage2Files = (i: LiveInputs, s: EngineState, end_s: number): CaseFiles =>
  liveCase(STAGE2_CASE, i, stage2Overrides(i, s, end_s));

// ---- reading the trajectories ----------------------------------------------------------------

export interface Row {
  t_s: number; V_L: number; C_gL: number; J_LMH: number; cs_ppm: number; diavolumes: number;
  V_perm_L: number; R_obs_NaCl: number; TMP_bar: number; state: EngineState;
}
type MW = { water: number; NaCl: number; PEG20000: number };

/** Rows of a trajectory with amounts converted to the reader's units (molar masses of the case's records). */
export function readRows(tr: TrajectoryData, mw: MW = ENGINE_PLANT.MW as MW): Row[] {
  const v = (k: string): number[] => {
    const col = tr.vars[`retentate.${k}`];
    if (!col) throw new Error(`trajectory lacks the column retentate.${k}`);
    return col;
  };
  const nw = v("n_water"), ns = v("n_NaCl"), np = v("n_PEG20000"), V = v("V_m3"), J = v("J_w_LMH");
  const dv = v("diavolumes"), vp = v("V_perm_m3"), R = v("R_obs_NaCl"), P = v("TMP_bar");
  return tr.t.map((t, j) => {
    const mass = nw[j]! * mw.water + ns[j]! * mw.NaCl + np[j]! * mw.PEG20000;
    return {
      t_s: t, V_L: V[j]! * 1e3, C_gL: (np[j]! * mw.PEG20000) / V[j]!, J_LMH: J[j]!,
      cs_ppm: ((ns[j]! * mw.NaCl) / mass) * 1e6, diavolumes: dv[j]!, V_perm_L: vp[j]! * 1e3,
      R_obs_NaCl: R[j]!, TMP_bar: P[j]!, state: { n_water: nw[j]!, n_NaCl: ns[j]!, n_PEG20000: np[j]!, V_m3: V[j]! },
    };
  });
}

const lerp = (a: number, b: number, w: number): number => a + (b - a) * w;
function mixRows(a: Row, b: Row, w: number): Row {
  return {
    t_s: lerp(a.t_s, b.t_s, w), V_L: lerp(a.V_L, b.V_L, w), C_gL: lerp(a.C_gL, b.C_gL, w), J_LMH: lerp(a.J_LMH, b.J_LMH, w),
    cs_ppm: lerp(a.cs_ppm, b.cs_ppm, w), diavolumes: lerp(a.diavolumes, b.diavolumes, w), V_perm_L: lerp(a.V_perm_L, b.V_perm_L, w),
    R_obs_NaCl: lerp(a.R_obs_NaCl, b.R_obs_NaCl, w), TMP_bar: lerp(a.TMP_bar, b.TMP_bar, w),
    state: {
      n_water: lerp(a.state.n_water, b.state.n_water, w), n_NaCl: lerp(a.state.n_NaCl, b.state.n_NaCl, w),
      n_PEG20000: lerp(a.state.n_PEG20000, b.state.n_PEG20000, w), V_m3: lerp(a.state.V_m3, b.state.V_m3, w),
    },
  };
}

/** Where a column first crosses `target` (rising or falling): the rows up to it, and the interpolated crossing row.  null if never. */
export function crossing(rows: Row[], key: "C_gL" | "cs_ppm", target: number): { upTo: Row[]; at: Row } | null {
  for (let j = 1; j < rows.length; j++) {
    const a = rows[j - 1]![key], b = rows[j]![key];
    if ((a - target) * (b - target) <= 0 && a !== b) {
      const at = mixRows(rows[j - 1]!, rows[j]!, (target - a) / (b - a));
      return { upTo: [...rows.slice(0, j), at], at };
    }
  }
  return null;
}

const toPoint = (r: Row, t0_s: number, stage: "conc" | "DF"): EnginePoint =>
  ({ t_h: (t0_s + r.t_s) / 3600, V_L: r.V_L, C_gL: r.C_gL, J_LMH: r.J_LMH, cs_ppm: r.cs_ppm, diavolumes: r.diavolumes, stage });

/** The two runs as one EnginePlantRun (what the page reads).  null if a target was not crossed. */
export function assemblePlant(
  rows1: Row[], rows2: Row[], i: LiveInputs, commit = "live", mw: MW = ENGINE_PLANT.MW as MW,
): { run: EnginePlantRun } | { error: string } {
  const c1 = crossing(rows1, "C_gL", i.CD_gL);
  if (!c1) return { error: `the concentration stage did not reach C_D = ${i.CD_gL} g/L within its end time` };
  const c2 = crossing(rows2, "cs_ppm", i.csf_ppm);
  if (!c2) return { error: `the wash did not reach ${i.csf_ppm} ppm of salt within its end time` };
  const e1 = c1.at, e2 = c2.at, s2 = rows2[0]!, s1 = rows1[0]!;
  const ideal = saltAfter(1, e2.R_obs_NaCl, e2.diavolumes);       // hand law, marked on the page
  const run: EnginePlantRun = {
    cases: [STAGE1_CASE, STAGE2_CASE], commit, MW: mw, area_m2: i.area_m2, TMP_bar: e1.TMP_bar,
    t_conc_s: e1.t_s, t_DF_s: e2.t_s, V_r_L: e1.V_L, VCF: s1.V_L / e1.V_L, diavolumes: e2.diavolumes,
    V_DF_L: e2.V_perm_L, R_obs_NaCl: e2.R_obs_NaCl, recovery_PEG: e2.state.n_PEG20000 / s1.state.n_PEG20000,
    washoutActual: e2.cs_ppm / s2.cs_ppm, washoutIdeal: ideal,
    points: [...c1.upTo.map((r) => toPoint(r, 0, "conc")), ...c2.upTo.map((r) => toPoint(r, e1.t_s, "DF"))],
  };
  return { run };
}

/** The step of the volume and of the concentration between the two stages (C708): the last row of stage 1 and the first row of stage 2. */
export function densityStep(r: EnginePlantRun): { V_end1_L: number; V_start2_L: number; C_end1_gL: number; C_start2_gL: number; J_end1: number; J_start2: number; dV_rel: number } | null {
  const a = [...r.points].reverse().find((p) => p.stage === "conc"), b = r.points.find((p) => p.stage === "DF");
  if (!a || !b) return null;
  return { V_end1_L: a.V_L, V_start2_L: b.V_L, C_end1_gL: a.C_gL, C_start2_gL: b.C_gL, J_end1: a.J_LMH, J_start2: b.J_LMH, dV_rel: (a.V_L - b.V_L) / a.V_L };
}

// ---- the hook ----------------------------------------------------------------------------------

export type PlantState = "recorded" | "running" | "live" | "error";
export interface UfPlantEngine {
  run: EnginePlantRun | null; state: PlantState; err: string | null; origin: EngineRun; log: string | null;
}

const sameInputs = (a: LiveInputs, b: LiveInputs): boolean =>
  Math.abs(a.CD_gL - b.CD_gL) < 1e-6 && a.csf_ppm === b.csf_ppm && a.Rs === b.Rs && a.sievePEG === b.sievePEG && a.area_m2 === b.area_m2;

/** The inputs the recorded run was made at (the two cases as shipped). */
export const RECORDED_INPUTS: LiveInputs = {
  CD_gL: declaredCg() / Math.E, csf_ppm: PROTOCOL.csf_ppm, Rs: Number((1 - CASE_SIEVE_NACL).toPrecision(6)), sievePEG: 0, area_m2: ENGINE_PLANT.area_m2,
};

/** The stored result belongs to these inputs: its end time is the horizon they ask for (a stale result ends elsewhere). */
const endsAt = (rows: Row[] | null, end_s: number): boolean => !!rows && rows.length > 1 && Math.abs(rows[rows.length - 1]!.t_s - end_s) < 1.5;

export function useUfPlantEngine(i: LiveInputs | null): UfPlantEngine {
  const key1 = i ? JSON.stringify(i) : "";
  const r1 = useCaseFilesRun(i ? () => stage1Files(i) : null, key1, "choupoBatch");
  const rows1 = useMemo(() => (r1.result?.trajectory ? readRows(r1.result.trajectory) : null), [r1.result]);
  const fresh1 = i !== null && !r1.busy && endsAt(rows1, i ? horizon1_s(i) : 0);
  const c1 = useMemo(() => (fresh1 && i && rows1 ? crossing(rows1, "C_gL", i.CD_gL) : null), [fresh1, rows1, key1]);
  const end2 = i && c1 ? horizon2_s(i, c1.at) : 0;
  const key2 = c1 ? `${key1}|${c1.at.t_s}` : "";
  const r2 = useCaseFilesRun(i && c1 ? () => stage2Files(i, c1.at.state, end2) : null, key2, "choupoBatch");
  const rows2 = useMemo(() => (r2.result?.trajectory ? readRows(r2.result.trajectory) : null), [r2.result]);
  const fresh2 = !r2.busy && endsAt(rows2, end2);
  const assembled = useMemo(
    () => (i && fresh1 && fresh2 && rows1 && rows2 ? assemblePlant(rows1, rows2, i) : null),
    [fresh1, fresh2, rows1, rows2, key1]);
  const origin = (live: boolean): EngineRun => live
    ? { mode: "live", case: `${STAGE1_CASE} + ${STAGE2_CASE}`, responds: ["C_D", "salt target", "R_s", "polymer sieving"], busy: r1.busy || r2.busy, runKey: key2 }
    : { mode: "recorded", case: ENGINE_PLANT.cases.join(" + "), commit: ENGINE_PLANT.commit };
  const log = r2.log ?? r1.log;
  if (i && assembled && "run" in assembled) return { run: assembled.run, state: "live", err: null, origin: origin(true), log };
  const err = (i && assembled && "error" in assembled ? assembled.error : null) ?? r1.err ?? r2.err;
  if (err) return { run: i && sameInputs(i, RECORDED_INPUTS) ? ENGINE_PLANT : null, state: "error", err, origin: origin(false), log };
  if (i && sameInputs(i, RECORDED_INPUTS)) return { run: ENGINE_PLANT, state: "recorded", err: null, origin: origin(false), log };
  return { run: null, state: "running", err: null, origin: origin(true), log };
}

/** Hand-check bookkeeping used by the page (declared arithmetic on the reader's inputs). */
export const handN = (csf_ppm: number, Rs: number): number => plantDiavolumes({ ...PROTOCOL, csf_ppm, Rs, extraN: 0 });
