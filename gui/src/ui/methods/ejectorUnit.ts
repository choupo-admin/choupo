// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  ejectorUnit -- the engine's ejector unit beside the perfect-gas ejector of `laval-nozzle` (C777): what the chapters
 *  `laval-nozzle` and `cold-from-heat` read of ejectorPageVsUnit.json, written by bin/curate/c777_ejector_rows.py.
 *
 *  ENGINE (recorded): the columns `unit`.  The unit `ejector` (Theory Guide sec:ejector-unit) on two duties: the case
 *  ejector01_steam_jet_air_load, and the steam jet of `cold-from-heat`, a temporary case on the streams and the steam
 *  tables of heatPump02_water_vacuum_cycle.
 *  PAGE: the columns `page`, the functions of lavalNozzle.ts on the same duty.  The recorder repeats them;
 *  gui/tests/ejectorPageVsUnit.test.ts computes them again with the functions themselves.
 *  No measured ejector is behind either column, and nothing is computed here.
 */
import raw from "./ejectorPageVsUnit.json";

/** The state of the two streams (Pa, K) and the efficiencies of nozzle and mixing. */
export interface EjectorDuty { Pm: number; Tm: number; Ps: number; Ts: number; etaN: number; etaM: number }
/** One quantity by the two models. */
export interface TwoModels { key: string; label: string; page: number; unit: number }
/** The same with the diffuser efficiency of the page (`page85`, `unit85`) beside that of the case (`page`, `unit`). */
export interface FourColumns extends TwoModels { page85: number; unit85: number }

export interface EjectorTable {
  duty: EjectorDuty;
  /** Heat-capacity ratio and molar mass (kg/kmol) of the page's one gas. */ k: number; MW: number;
  /** Entrainment ratio and compression ratio of the case; compression ratio to 1 atm. */ omega: number; cr: number; crAtmosphere: number;
  /** Diffuser efficiency of the case and of the page. */ etaD: number; etaDPage: number;
  /** Mass fraction of liquid in the unit's jet. */ wetExit: number;
  rows: FourColumns[];
  /** Two stages with a condenser between them (ejector02): kg of steam per kg of load, and the pressure between, Pa. */
  train: { steamPerLoad: number; between: number };
  /** The steam jet of `cold-from-heat`. */
  cold: { duty: EjectorDuty; k: number; MW: number; cr: number; etaD: number; wetExit: number; rows: TwoModels[] };
}
export const EJECTOR_TABLE: EjectorTable = raw;

export const EJECTOR_CASE = "steady/hydraulics/ejector01_steam_jet_air_load";
export const EJECTOR_UNIT_THEORY = "sec:ejector-unit";

function pick<R extends TwoModels>(rows: readonly R[], key: string): R {
  const r = rows.find((x) => x.key === key);
  if (!r) throw new Error(`ejectorPageVsUnit.json: unknown row ${key}`);
  return r;
}
/** A row of the table on the duty of ejector01: drop, jet, jetT, cr, omega, steam or zero. */
export const jetRow = (key: string): FourColumns => pick(EJECTOR_TABLE.rows, key);
/** A row of the table on the duty of `cold-from-heat`: drop, jet, jetT or omega. */
export const coldJetRow = (key: string): TwoModels => pick(EJECTOR_TABLE.cold.rows, key);
