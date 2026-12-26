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
  refrigerantCyclesFacts -- the energy comparison of the working fluids in the
  chapter `heat-pump-cycle` (C1011 L2/L3; design
  docs/design/c1011-refrigerant-choice.md).

  ENGINE.  refrigerantCyclesTable.json, written by bin/curate/c1011_fluid_runs.py
  from one run per fluid of the cycle of heatPump01 (tutorials/steady/power/
  refrigerantNN_*).  The recorder refuses a row whose saturation temperatures
  disagree or whose ledger is negative.
  PAGE.  The coefficient of performance (copArithmetic, the one home), the
  Carnot share, the valve's share of the work, the reduced rejection temperature,
  heat per kmol and the suction volume per megawatt of heat.  The volumetric
  heating capacity is formed once, by the recorder.
\*---------------------------------------------------------------------------*/

import raw from "./refrigerantCyclesTable.json";
import { carnotHeating, copValue } from "./copArithmetic.js";
import { isFluorinated, passesGwp, gwpOf, row as lawRow } from "./refrigerantLawFacts.js";

export interface CycleRow {
  id: string; case: string; kind: "condensing" | "transcritical"; designation: string; name: string; surface: string;
  reviewStatus: string; molarMass: number; criticalT: number; T_cold: number; T_hot: number;
  P_low_Pa: number; P_high_Pa: number; pressureRatio: number; T_discharge: number; T_isentropic: number; vf_isentropic: number; isentropeInDome: boolean;
  massFlow_kgs: number; firstLaw_kW: number; W_kW: number; Q_evap_kW: number; Q_hot_kW: number; Q_sensible_hot_kW: number;
  vf_valve: number; rho_suction: number; vhc_kJ_m3: number; destroyed_kW: Record<string, number>;
}
export interface CondenseAnswer { case: string; asked: string; exit: number; sentence: string }

export const CYCLES: readonly CycleRow[] = (raw as unknown as { rows: CycleRow[] }).rows;
export const CONDENSE_ANSWER: CondenseAnswer = (raw as unknown as { condenseAnswer: CondenseAnswer }).condenseAnswer;

export const cycleRow = (id: string): CycleRow => {
  const r = CYCLES.find((x) => x.id === id);
  if (!r) throw new Error(`no recorded cycle ${id}`);
  return r;
};

/** The comparison of section 3 of the chapter: one declared lift, the cubic equation for every fluid. */
export const COMPARED_IDS = ["ammonia", "propane", "propene", "isobutane", "butane", "dimethyl-ether", "r134a", "r32", "r1234yf", "r1234ze"] as const;
export const compared = (): CycleRow[] => COMPARED_IDS.map(cycleRow);
export const AMMONIA_PAIR = ["ammonia-reference", "ammonia"] as const;
export const CO2_IDS = ["co2-subcritical", "co2-80", "co2-90", "co2-100"] as const;
export const transcriticalRows = (): CycleRow[] => CYCLES.filter((r) => r.kind === "transcritical");

/** PAGE: the coefficient of performance of heating, by the one function of the chapter. */
export const copHeating = (r: CycleRow): number => copValue(r.Q_hot_kW, r.W_kW)!;
/** PAGE: the share of the Carnot coefficient; a heat rejected over a glide has no single hot temperature (null). */
export const carnotShare = (r: CycleRow): number | null =>
  r.kind === "condensing" ? copHeating(r) / carnotHeating(r.T_cold, r.T_hot) : null;
/** PAGE: the exergy destroyed in the valve over the shaft work. */
export const valveShare = (r: CycleRow): number => r.destroyed_kW["expansionValve"]! / r.W_kW;
/** PAGE: the heat rejection temperature over the critical temperature of the record. */
export const reducedHot = (r: CycleRow): number => r.T_hot / r.criticalT;
/** PAGE: heat delivered per kilogram (kJ/kg) and per kmol (MJ/kmol). */
export const heatPerKg = (r: CycleRow): number => r.Q_hot_kW / r.massFlow_kgs;
export const heatPerKmol = (r: CycleRow): number => (heatPerKg(r) * r.molarMass) / 1000;
/** PAGE: the suction volume flow (m3/s) for one megawatt of heat delivered. */
export const suctionPerMW = (r: CycleRow): number => 1000 / r.vhc_kJ_m3;
/** The row of a list with the largest or smallest value of a column (page). */
export const best = (rows: readonly CycleRow[], f: (r: CycleRow) => number, largest = true): CycleRow =>
  rows.reduce((a, b) => ((largest ? f(b) > f(a) : f(b) < f(a)) ? b : a));

// ---- the law beside the energy -----------------------------------------------------------------

/** The fluid id of the dated reading for a recorded row; carbon dioxide is the reference substance and has no row. */
const LAW_FLUID: Record<string, string> = {
  "ammonia-reference": "ammonia", ammonia: "ammonia", propane: "propane", propene: "propene", isobutane: "isobutane", butane: "butane",
  "dimethyl-ether": "dimethyl-ether", r134a: "hfc-134a", r32: "hfc-32", r1234yf: "hfc-1234yf", r1234ze: "hfc-1234ze",
};
export interface LawColumns { gwp: number | null; fluorinated: boolean; belowLow: boolean; belowHigh: boolean }
/** The two thresholds are the ones the self-contained heat pump's row (Annex IV, point 8(b)) prints. */
export const thresholds = (): { low: number; high: number } => ({ low: lawRow("iv-8b").limit!.gwp!, high: lawRow("iv-8b").safetyGwp! });
export function lawColumns(r: CycleRow): LawColumns {
  const f = LAW_FLUID[r.id];
  if (!f) return { gwp: null, fluorinated: false, belowLow: true, belowHigh: true };
  const t = thresholds();
  return { gwp: gwpOf(f), fluorinated: isFluorinated(f), belowLow: passesGwp(f, t.low), belowHigh: passesGwp(f, t.high) };
}
