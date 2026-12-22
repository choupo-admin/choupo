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
  steamCycleEquipmentFacts -- what the chapter on the boiler, the condensers and
  the deaerator reads from its engine runs (BACKLOG C1005, design
  docs/design/c1005-steam-cycle-equipment-3d.md, decisions R3, R4, R9-R11 of its
  "Architect's decisions").  NO PHYSICS.

  ENGINE.  Native runs of four shipped cases (boiler01_three_sections,
  condenser02_surface_vacuum, condenser03_air_in_steam, deaerator01_single_stage)
  recorded by bin/curate/c1005_steam_equipment_runs.py into
  gui/src/case/steamCycleEquipmentTable.json (`--check` re-runs it): section
  duties with Q_latent_kW and Q_sensible_kW, gas temperatures, the second-law
  ledger, the coolant-side and film resistances, the vent and hotwell streams,
  residual oxygen (mole fraction, and ug/kg divided in the generator, R10).

  PAGE ARITHMETIC (marked `page`; one function each):
    gasFlowOverrides, coolantOverrides, airFractionOverrides, steamOverrides
        the scalar overrides of a live run (0/ stream values and a dictionary
        key; the case's own value writes nothing);
    gasFlowOffered   the guard: no gas flow below the measured floor is a knob value (R4);
    residualVentProduct  residual x vent of a recorded deaerator row (R11).
\*---------------------------------------------------------------------------*/

import type { ScalarOverride } from "../../case/methodRun";
import table from "../../case/steamCycleEquipmentTable.json";

export interface BoilerSection { Q_kW: number; Q_latent_kW: number; Q_sensible_kW: number; T_in: number; T_out: number; Tsat: number }
export interface TQPoint { Q_kW: number; T: number }
export interface BoilerRow {
  gas_per_water: number; rc: number; feedwater_T_K: number;
  sections: Record<"economiser" | "evaporator" | "superheater", BoilerSection>;
  gas: Record<"economiser" | "evaporator" | "superheater", { Q_kW: number; T_in: number; T_out: number }>;
  stack_T_K: number; stack_above_feedwater: boolean; water_Q_kW: number;
  shares: Record<"economiser" | "evaporator" | "superheater", number>;
  tq: { water: TQPoint[]; gas: TQPoint[] };
  ledger: Record<string, { S_gen_W_per_K: number; second_law: string }>;
  laws: Record<string, string>;
  engine_energy_residual_kW: number; engine_energy_residual_pct: number;
}
export interface Condenser02Row {
  coolant_T_K: number; rc: number; message?: string;
  Q_kW: number; Q_UAdT_kW: number; Q_capacity_kW: number; U_overall: number; h_condensation: number;
  R_film: number; R_wall: number; R_coolant: number;
  resistance_shares: { R_film: number; R_wall: number; R_coolant: number };
  T_wall: number; Tsat: number; dT_film: number; area: number; controllingResistanceCode: number;
  vf_out: number; vf_in: number; laws: Record<string, string>;
}
export interface StreamRow { T: number; P: number; vf: number; F_kmol_s: number; composition: Record<string, number> }
export interface Condenser03Row {
  air_fraction: number; rc: number; message?: string;
  streams: Record<"exhaust" | "hotwell" | "airVent" | "ventCold" | "drain" | "ventOut", StreamRow>;
  steam_per_mole_air: { airVent: number | null; ventOut: number | null };
  O2_ug_per_kg: { hotwell: number; drain: number };
  O2_kmol_s: { hotwell: number; drain: number };
  Q_kW: { condenser: number; airCooler: number };
  laws: Record<string, string>;
}
export interface DeaeratorRow {
  steam_kmol_h: number; rc: number; message?: string; T_K: number; V_over_F: number; vent_kmol_h: number;
  vent_composition: Record<string, number>; deaerated_composition: Record<string, number>;
  residual_ug_per_kg: Record<"O2" | "N2" | "CO2", number>;
  residual_x_vent: Record<"O2" | "N2" | "CO2", number>;
  laws: Record<string, string>;
}

const T = table as unknown as {
  constants: { water_mol_s: number; gas_fractions: Record<string, number>; gas_step_per_water: number; gas_max_per_water: number; crossed_gas_per_water: number;
    coolant_T_K: number[]; air_fractions: number[]; air_split: Record<string, number>; steam_kmol_h: number[];
    molar_mass_kg_per_kmol: Record<string, number> };
  boiler: {
    feedwater_T_K: number; floor_gas_per_water: number; knob_floor_gas_per_water: number; grid_gas_per_water: number[];
    rows: Record<string, BoilerRow>;
    crossedExhibit: { label: string; row: BoilerRow };
    rankine05: { feedwater_T_K: number; golden_boiler_Q_kW: number; row: BoilerRow };
  };
  condenser02: { rows: Record<string, Condenser02Row> };
  condenser03: { rows: Record<string, Condenser03Row> };
  deaerator: { rows: Record<string, DeaeratorRow> };
};

export const CONSTANTS = T.constants;
/** The measured floor of the boiler's gas flow (mol of gas per mol of water): the stack stays at or above the feedwater from here up. */
export const GAS_FLOOR_PER_WATER = T.boiler.floor_gas_per_water;
/** The lowest gas flow a knob offers: the first grid step at or above the floor. */
export const GAS_KNOB_MIN_PER_WATER = T.boiler.knob_floor_gas_per_water;
export const GAS_GRID_PER_WATER: readonly number[] = T.boiler.grid_gas_per_water;
export const FEEDWATER_T_K = T.boiler.feedwater_T_K;
/** The case's own gas flow, in moles of gas per mole of water (8326.395 mol/s over 5550.93 mol/s). */
export const OWN_GAS_PER_WATER = 1.5;

export function boilerRow(gas: number): BoilerRow | null {
  return T.boiler.rows[String(gas)] ?? null;
}
/** The one recorded row BELOW the floor (stack under the feedwater), labelled as what the engine does not yet catch (C1008). */
export function crossedExhibit(): { label: string; row: BoilerRow } {
  return T.boiler.crossedExhibit;
}
/** The chain at rankine05's feedwater state with that case's golden boiler duty beside it (R9). */
export function rankine05Row(): { feedwater_T_K: number; golden_boiler_Q_kW: number; row: BoilerRow } {
  return T.boiler.rankine05;
}
export function condenser02Row(coolantK: number): Condenser02Row | null {
  return T.condenser02.rows[coolantK.toFixed(2)] ?? null;
}
/** The coolant temperatures the engine ran (rc 0); lower ones are recorded refusals and are not offered. */
export function coolantOffered(): number[] {
  return T.constants.coolant_T_K.filter((t) => condenser02Row(t)?.rc === 0);
}
export function condenser03Row(a: number): Condenser03Row | null {
  return T.condenser03.rows[String(a)] ?? null;
}
export function airFractionsOffered(): number[] {
  return T.constants.air_fractions.filter((a) => condenser03Row(a)?.rc === 0);
}
export function deaeratorRow(steamKmolH: number): DeaeratorRow | null {
  return T.deaerator.rows[String(steamKmolH)] ?? null;
}
export function deaeratorRows(): DeaeratorRow[] {
  return T.constants.steam_kmol_h.map((s) => deaeratorRow(s)!).filter((r) => r.rc === 0);
}

// ---- page arithmetic ----------------------------------------------------------------

/** `page`: THE guard of R4 -- a gas flow is a knob value only on the recorded grid at or above the measured floor. */
export function gasFlowOffered(gas: number): boolean {
  return gas >= GAS_KNOB_MIN_PER_WATER - 1e-9 && gas <= T.constants.gas_max_per_water + 1e-9;
}

/** `page`: the live gas-flow rule, each component = the case's fraction x ratio x the case's water flow (constants.water_mol_s), rounded to 9 digits
 *  (twin of `gas_edits`).  Writes NOTHING at the case's own flow; REFUSES a flow below the floor (R4). */
export function gasFlowOverrides(gas: number): ScalarOverride[] {
  if (!gasFlowOffered(gas)) throw new Error(`gas flow ${gas} mol/mol of water is below the measured floor ${GAS_KNOB_MIN_PER_WATER} mol/mol of water: the stack would leave below the feedwater`);
  if (gas === OWN_GAS_PER_WATER) return [];
  return Object.entries(T.constants.gas_fractions).map(([key, f]) => ({
    file: "0/flueHot", key, value: Math.round(f * gas * T.constants.water_mol_s * 1e9) / 1e9, unit: "mol/s",
  }));
}
/** `page`: the coolant inlet temperature of the geometry condenser (a dictionary key; nothing at the case's own 293.15 K). */
export function coolantOverrides(tK: number): ScalarOverride[] {
  if (!coolantOffered().some((t) => Math.abs(t - tK) < 1e-9) && tK < Math.min(...coolantOffered()))
    throw new Error(`coolant ${tK} K takes the whole feed with this number of tubes: the calculation stops there, outside the range of the control`);
  return tK === 293.15 ? [] : [{ file: "system/flowsheetDict", key: "T_in", value: tK, unit: "K" }];
}
/** `page`: the air fraction of the exhaust, O2 : N2 as the case (twin of the generator's edit); nothing at 1 %. */
export function airFractionOverrides(a: number): ScalarOverride[] {
  if (!(a > 0 && a < 1)) throw new Error("the air fraction must lie between 0 and 1 (an air fraction of 0 stops the run)");
  if (a === 0.01) return [];
  const w = T.constants.water_mol_s;
  const r = (x: number) => Math.round(x * w * 1e9) / 1e9;
  return [
    { file: "0/exhaust", key: "O2", value: r(T.constants.air_split.O2! * a), unit: "mol/s" },
    { file: "0/exhaust", key: "N2", value: r(T.constants.air_split.N2! * a), unit: "mol/s" },
    { file: "0/exhaust", key: "water", value: r(1 - a), unit: "mol/s" },
  ];
}
/** `page`: the steam flow of the deaerator, kmol/h of water in `0/steam` (nothing at the case's own 85). */
export function steamOverrides(kmolH: number): ScalarOverride[] {
  return kmolH === 85 ? [] : [{ file: "0/steam", key: "water", value: kmolH, unit: "kmol/h" }];
}
/** `page`: residual x vent of a recorded row, the product the lesson proves constant (R11), for one gas. */
export function residualVentProduct(r: DeaeratorRow, gas: "O2" | "N2" | "CO2" = "O2"): number {
  return r.residual_ug_per_kg[gas] * r.vent_kmol_h;
}

/** The ONE formatter of a power on this chapter's pages: MW from 1000 kW up (plant scale), kW below. */
export function fmtPower(kW: number): string {
  return Math.abs(kW) >= 1000 ? `${(kW / 1000).toPrecision(4)} MW` : `${kW.toPrecision(4)} kW`;
}
