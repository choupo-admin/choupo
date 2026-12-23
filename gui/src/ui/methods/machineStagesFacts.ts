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
  machineStagesFacts -- what the chapter on a turbine or a compressor "stage
  by stage" (BACKLOG C1004, design docs/design/c1004-turbine-compressor-stages-3d.md,
  decisions R1-R12 of its section 10) reads from its engine runs.  NO PHYSICS.

  ENGINE.  Native runs of the three shipped cases under
  tutorials/steady/rotating/stages0{1,2,3}_*, recorded by
  bin/curate/c1004_stage_runs.py into gui/src/case/machineStagesTable.json
  (one table, `--check` re-runs it): per stage the unit KPIs (P, T, W_shaft_kW),
  the second-law ledger's entropy rows, the `whole` reference unit, the engine's
  own energy residual row.

  PAGE ARITHMETIC (marked `page`; one function each; the generator holds the
  twin of the first two and a test holds them equal on every recorded row):
    chainWorkKW    the sum of the stage W_shaft_kW rows (the `whole` unit is not a stage);
    equalRatioPressures / equalRatioOverrides   the rule P_k = P_in (P_out/P_in)^(k/N),
                   written once for a live run; it writes NOTHING at the case's own ratio (R7).
\*---------------------------------------------------------------------------*/

import type { ScalarOverride } from "../../case/methodRun";
import table from "../../case/machineStagesTable.json";

export type MachineKey = "compressor" | "compressorIntercooled" | "turbine";

export interface StageRow {
  stage: number; P_in: number; P_out: number; ratio: number;
  T_in: number; T_out: number; T_out_isen: number;
  W_shaft_kW: number; W_isen_kW: number;
  S_in_W_per_K: number; S_out_W_per_K: number; S_gen_W_per_K: number; second_law: string;
}
export interface Station {
  stream: string; T: number; P: number; vf: number; h_kJ_per_kg: number; s_kJ_per_kgK: number;
}
export interface RunRow {
  n: number; eta_stage: number; intercooled: boolean; P_out_spec_Pa: number[];
  molar_mass_kg_per_mol: number;
  stages: StageRow[];
  coolers: { cooler: number; Q_kW: number; T_in: number }[];
  whole: { P_out: number; T_out: number; W_shaft_kW: number; W_isen_kW: number; S_gen_W_per_K: number };
  stations: Station[];
  chain: {
    W_shaft_kW: number; cooler_Q_kW: number; sum_stage_isentropic_kW: number;
    engine_energy_residual_kW: number; engine_energy_residual_pct: number; engine_energy_residual_basis_kW: number;
  };
  overall: { eta: number; factor: number } | null;
  laws: Record<string, string>;
}

const T = table as unknown as {
  constants: { overall_ratio: number; eta_stage: number; P_small_Pa: number; P_big_Pa: number; T_cool_K: number;
    stage_counts: number[]; eta_sweep: number[]; interstage_bar: number[] };
  runs: Record<MachineKey, Record<string, RunRow>>;
  etaSweepN4: Record<"compressor" | "turbine", Record<string, RunRow>>;
  intercoolingSweep: { rows: Record<string, { interstage_bar: number; W_shaft_kW: number; cooler_Q_kW: number; ratios: number[] }> };
};

export const CONSTANTS = T.constants;
export const STAGE_COUNTS: readonly number[] = T.constants.stage_counts;

/** The recorded chain of N stages (null when N was not recorded). */
export function recordedRun(machine: MachineKey, n: number): RunRow | null {
  return T.runs[machine][String(n)] ?? null;
}
/** The recorded N = 4 chain at a stage efficiency of the sweep (key like "0.85"). */
export function etaSweepRun(machine: "compressor" | "turbine", eta: number): RunRow | null {
  return T.etaSweepN4[machine][eta.toFixed(2)] ?? null;
}
/** The intercooling sweep, in interstage-pressure order. */
export function intercoolingRows(): { interstage_bar: number; W_shaft_kW: number; cooler_Q_kW: number; ratios: number[] }[] {
  return Object.values(T.intercoolingSweep.rows).sort((a, b) => a.interstage_bar - b.interstage_bar);
}
/** The interstage pressure of least work in the recorded sweep (an ENGINE reading: the row of least W_shaft_kW). */
export function intercoolingMinimum(): { interstage_bar: number; W_shaft_kW: number } {
  const r = intercoolingRows().reduce((m, x) => (x.W_shaft_kW < m.W_shaft_kW ? x : m));
  return { interstage_bar: r.interstage_bar, W_shaft_kW: r.W_shaft_kW };
}

// ---- page arithmetic ----------------------------------------------------------------

/** `page`: the chain total, the sum of the stage W_shaft_kW rows as the engine prints them (signed:
 *  negative for a turbine).  The `whole` reference unit is not a stage.  Twin of `chain_work_kw`. */
export function chainWorkKW(stages: readonly { W_shaft_kW: number }[]): number {
  let s = 0;
  for (const x of stages) s += x.W_shaft_kW;
  return s;
}

/** `page`: the equal-ratio rule, the outlet pressure of stage k = 1..n, P_in (P_out/P_in)^(k/n), the last
 *  exactly P_out, each rounded to 1e-6 Pa.  Twin of `equal_ratio_pressures`. */
export function equalRatioPressures(pIn: number, pOut: number, n: number): number[] {
  const out: number[] = [];
  for (let k = 1; k <= n; k++) out.push(Math.round(pIn * Math.pow(pOut / pIn, k / n) * 1e6) / 1e6);
  out[n - 1] = pOut;
  return out;
}

/** The case's own chain: N stages over the ratio below (what the shipped dictionaries declare). */
export const OWN_CHAIN = { stages: 4, ratio: 16 } as const;

/** Scalar overrides that set the N `P_out` values of a live run for an overall ratio.  Writes NOTHING at the
 *  case's own ratio (R7: the dictionary already says it) and refuses a count other than the case's own
 *  (a unit cannot be added by a scalar override; other counts are the recorded rows).  `down` for a turbine. */
export function equalRatioOverrides(
  file: string, pInPa: number, ratio: number, down: boolean, n: number = OWN_CHAIN.stages,
): ScalarOverride[] {
  if (n !== OWN_CHAIN.stages) throw new Error(`a live run has ${OWN_CHAIN.stages} stages; N = ${n} is one of the computed cases`);
  if (!(ratio > 1)) throw new Error("the overall pressure ratio must exceed 1");
  if (ratio === OWN_CHAIN.ratio) return [];
  const pOut = down ? pInPa / ratio : pInPa * ratio;
  return equalRatioPressures(pInPa, pOut, n).map((value, i) => ({ file, key: "P_out", value, occurrence: i + 1, unit: "Pa" }));
}
