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
  steamCycleEquipmentChapterFacts -- what the chapter "Inside the boiler, the
  condensers and the deaerator" (tool id `steam-cycle-equipment`; BACKLOG C1005,
  slice S2) selects from the recorded table read by steamCycleEquipmentFacts.ts.
  NO PHYSICS: every quantity is a row of the table; what is made here is a sum,
  a quotient, a difference or an ordering of rows, each marked `page`, one
  function each.

  PAGE ARITHMETIC
    sectionShares     Q of a water section over the sum of the three;
    waterDutyKW       the sum of the three water sections;
    gapAtBoiling      gas leaving the evaporator minus the drum's saturation temperature;
    stackMarginK      stack temperature minus the feedwater's;
    isBoiler          the comparison of those two engine temperatures (decision R4);
    rankineCheck      the chain at rankine05's feedwater against that case's golden duty,
                      scaled by the water flow of the table's constants (decision R9);
    dutyFraction      Q over the capacity of the feed (the engine's own row);
    controllingOf     the name behind the engine's `controllingResistanceCode`;
    airRatios         the quotients of the air sweep (steam per air, vent flow, hotwell oxygen);
    distribution      y/x of a gas between the vent and the deaerated water;
    productSpread     residual x vent over the rows, (max - min) / mean;
    problemRows       the quotients of the three worked problems.
\*---------------------------------------------------------------------------*/

import {
  CONSTANTS, FEEDWATER_T_K, GAS_GRID_PER_WATER, OWN_GAS_PER_WATER, airFractionsOffered, boilerRow, condenser02Row, condenser03Row, coolantOffered,
  crossedExhibit, deaeratorRow, deaeratorRows, rankine05Row, residualVentProduct,
  type BoilerRow, type Condenser02Row, type Condenser03Row, type DeaeratorRow,
} from "./steamCycleEquipmentFacts.js";

export type Section = "economiser" | "evaporator" | "superheater";
/** The order of the water path (and of every table of the chapter): feedwater side first. */
export const SECTIONS: readonly Section[] = ["economiser", "evaporator", "superheater"];

export const CASES = { boiler: "boiler01_three_sections", condenser: "condenser02_surface_vacuum", air: "condenser03_air_in_steam", deaerator: "deaerator01_single_stage" } as const;

export const SHIPPED_COOLANT_K = 293.15;
export const SHIPPED_AIR = 0.01;
export const SHIPPED_STEAM_KMOL_H = 85;

/** The recorded rows of the knobs; null where nothing was recorded. */
export function boilerAt(gas: number): BoilerRow | null { return boilerRow(gas); }
export const GAS_VALUES: readonly number[] = GAS_GRID_PER_WATER;
export const COOLANT_VALUES: readonly number[] = coolantOffered();
export const AIR_VALUES: readonly number[] = airFractionsOffered();
export const STEAM_VALUES: readonly number[] = deaeratorRows().map((r) => r.steam_kmol_h);
/** The two recorded steam flows the third problem reads (kmol/h): the shipped sweep's 80 and 100. */
const STEAM_VALUES_PAIR: readonly [number, number] = [80, 100];

/** `page`: the share of each water section in the sum of the three, Q_k over the sum. */
export function sectionShares(row: BoilerRow): Record<Section, number> {
  const t = waterDutyKW(row);
  return { economiser: row.sections.economiser.Q_kW / t, evaporator: row.sections.evaporator.Q_kW / t, superheater: row.sections.superheater.Q_kW / t };
}
/** `page`: the sum of the three water sections, in kW. */
export function waterDutyKW(row: BoilerRow): number {
  return SECTIONS.reduce((a, s) => a + row.sections[s].Q_kW, 0);
}
/** `page`: the latent part of the evaporator over its duty. */
export function latentFraction(row: BoilerRow): number {
  return row.sections.evaporator.Q_latent_kW / row.sections.evaporator.Q_kW;
}
/** `page`: the gas leaving the evaporator against the saturation temperature of the drum, in K (two rows of one run). */
export function gapAtBoiling(row: BoilerRow): number {
  return row.gas.evaporator.T_out - row.sections.evaporator.Tsat;
}
/** `page`: the stack temperature against the feedwater's, in K (two engine temperatures). */
export function stackMarginK(row: BoilerRow): number {
  return row.stack_T_K - row.feedwater_T_K;
}
/** `page`: THE test of decision R4 -- the comparison of two engine temperatures; a stack below the feedwater is not a boiler. */
export function isBoiler(row: BoilerRow): boolean {
  return stackMarginK(row) >= 0;
}
/** The page's own sentence for a crossed row (decision R4); the engine's second-law line of a heat wire reports it (lote 45). */
export const CROSSED_SENTENCE = "the gas leaves colder than the water enters: not a boiler";
export function crossedRow(): BoilerRow { return crossedExhibit().row; }

/** `page`: the chain at rankine05's feedwater against that case's golden boiler duty (the golden is for the case's own water flow; the
 *  chain runs at the plant scale, so the golden is multiplied by the ratio of the two water flows read from the table's constants:
 *  water_mol_s of the chain over one mole per second of the golden). */
export function rankineCheck(): { feedwaterK: number; chainKW: number; goldenScaledKW: number; relative: number } {
  const r = rankine05Row();
  const chainKW = waterDutyKW(r.row), goldenScaledKW = r.golden_boiler_Q_kW * CONSTANTS.water_mol_s;
  return { feedwaterK: r.feedwater_T_K, chainKW, goldenScaledKW, relative: Math.abs(chainKW - goldenScaledKW) / goldenScaledKW };
}

// ---- the condenser -----------------------------------------------------------------------------

export type Resistance = "R_film" | "R_wall" | "R_coolant";
export const RESISTANCES: readonly Resistance[] = ["R_film", "R_wall", "R_coolant"];
export const RESISTANCE_WORDS: Record<Resistance, string> = { R_film: "condensing film", R_wall: "tube wall", R_coolant: "coolant side" };
/** The name behind the engine's `controllingResistanceCode` (0 condensing film, 1 coolant, 2 wall). */
export function controllingOf(row: Condenser02Row): Resistance {
  return row.controllingResistanceCode === 0 ? "R_film" : row.controllingResistanceCode === 1 ? "R_coolant" : "R_wall";
}
/** `page`: the largest of the three resistances, read from the rows (the test that the engine's code agrees with the rows). */
export function largestResistance(row: Condenser02Row): Resistance {
  return RESISTANCES.reduce((a, b) => (row[b] > row[a] ? b : a));
}
/** `page`: the duty over the capacity of the feed (both engine rows); one means the whole feed condensed. */
export function dutyFraction(row: Condenser02Row): number {
  return -row.Q_kW / row.Q_capacity_kW;
}
/** `page`: the temperature difference the duty is read against, Tsat minus the coolant temperature, in K. */
export function overallDifferenceK(row: Condenser02Row): number {
  return row.Tsat - row.coolant_T_K;
}
/** `page`: U A (Tsat - T_coolant) in kW, the product the engine's own cross-check row prints as Q_UAdT_kW. */
export function uaDtKW(row: Condenser02Row): number {
  return row.U_overall * row.area * overallDifferenceK(row) / 1000;
}
/** The engine's stopping sentences of the coolant sweep, by temperature (rc 2 rows). */
export function stoppedCoolants(): { coolant_T_K: number; message: string }[] {
  return CONSTANTS.coolant_T_K.map((t) => ({ t, r: condenser02Row(t) })).filter((x) => x.r && x.r.rc !== 0)
    .map((x) => ({ coolant_T_K: x.t, message: x.r!.message ?? "" }));
}
/** `page`: the sentence's own number, "the area that already exhausts it is N m2", read from the engine's message (null if absent). */
export function exhaustingAreaM2(message: string): number | null {
  const m = /already exhausts it is ([0-9.]+) m2/.exec(message);
  return m ? Number(m[1]) : null;
}

// ---- air in the steam ----------------------------------------------------------------------------

/** `page`: quotients of the air sweep between two recorded fractions, a over b: vent flow, steam per air in the cold zone, hotwell oxygen. */
export function airRatios(a: number, b: number): { vent: number; steamPerAirCold: number; steamPerAirMain: number; hotwellO2: number; drainO2: number } | null {
  const x = condenser03Row(a), y = condenser03Row(b);
  if (!x || !y || x.rc !== 0 || y.rc !== 0) return null;
  return {
    vent: x.streams.ventOut.F_kmol_s / y.streams.ventOut.F_kmol_s,
    steamPerAirCold: x.steam_per_mole_air.ventOut! / y.steam_per_mole_air.ventOut!,
    steamPerAirMain: x.steam_per_mole_air.airVent! / y.steam_per_mole_air.airVent!,
    hotwellO2: x.O2_ug_per_kg.hotwell / y.O2_ug_per_kg.hotwell,
    drainO2: x.O2_ug_per_kg.drain / y.O2_ug_per_kg.drain,
  };
}
/** `page`: steam lost per mole of air after the main zone over that after the air-cooling zone (two rows of one run). */
export function zoneReduction(row: Condenser03Row): number {
  return row.steam_per_mole_air.airVent! / row.steam_per_mole_air.ventOut!;
}
/** `page`: the mole fraction of air (O2 plus N2) in a stream of the recorded run. */
export function airMoleFraction(row: Condenser03Row, stream: keyof Condenser03Row["streams"]): number {
  const c = row.streams[stream].composition;
  return (c.O2 ?? 0) + (c.N2 ?? 0);
}
/** `page`: the dissolved oxygen of the drain over that of the hotwell (the colder zone dissolves more per kilogram). */
export function drainOverHotwell(row: Condenser03Row): number {
  return row.O2_ug_per_kg.drain / row.O2_ug_per_kg.hotwell;
}

// ---- the deaerator ---------------------------------------------------------------------------------

/** `page`: y/x of one gas, its mole fraction in the vent over that in the deaerated water (two rows of one stream pair). */
export function distribution(r: DeaeratorRow, gas: "O2" | "N2" | "CO2"): number {
  return (r.vent_composition[gas] ?? NaN) / (r.deaerated_composition[gas] ?? NaN);
}
/** `page`: the spread of residual x vent over the recorded rows, (max - min) / mean (decision R11). */
export function productSpread(gas: "O2" | "N2" | "CO2" = "O2"): number {
  const p = deaeratorRows().map((r) => residualVentProduct(r, gas));
  const mean = p.reduce((a, b) => a + b, 0) / p.length;
  return (Math.max(...p) - Math.min(...p)) / mean;
}
/** `page`: the decade of a positive number, round(log10 x). */
export const decade = (x: number): number => Math.round(Math.log10(x));
/** `page`: the vent as a share of the steam fed (kmol/h over kmol/h), the vent stream's own flow over the steam row's flow. */
export function ventOverSteam(r: DeaeratorRow): number {
  return r.vent_kmol_h / r.steam_kmol_h;
}

// ---- the problems ----------------------------------------------------------------------------------

export interface ProblemRows {
  /** P1: the gas side of the three sections. */
  boiler: { gas: number; stackK: number; gapK: number; waterMW: number; sharesPct: number[]; floorGas: number; floorStackK: number; feedwaterK: number; stackAtLowest: number };
  /** P2: the surface condenser, duty from U A dT and the warm-coolant row. */
  condenser: { uaDtMW: number; engineMW: number; U: number; area: number; dTK: number; warmCoolantK: number; warmMW: number; warmVf: number; warmFraction: number; coldFraction: number };
  /** P3: the deaerator at two steam flows. */
  deaerator: { steamA: number; steamB: number; ventA: number; ventB: number; residualA: number; residualB: number; ventRatio: number; residualRatio: number; productA: number; productB: number; spreadPct: number };
}

/** `page`: the quotients of the problems' rows, in one function. */
export function problemRows(): ProblemRows {
  const b = boilerRow(OWN_GAS_PER_WATER)!, lo = boilerRow(GAS_VALUES[0]!)!;
  const c = condenser02Row(SHIPPED_COOLANT_K)!, warm = condenser02Row(COOLANT_VALUES[COOLANT_VALUES.length - 1]!)!;
  const dA = deaeratorRow(STEAM_VALUES_PAIR[0])!, dB = deaeratorRow(STEAM_VALUES_PAIR[1])!;
  const sh = sectionShares(b);
  return {
    boiler: { gas: OWN_GAS_PER_WATER, stackK: b.stack_T_K, gapK: gapAtBoiling(b), waterMW: waterDutyKW(b) / 1000, sharesPct: SECTIONS.map((s) => 100 * sh[s]),
      floorGas: GAS_VALUES[0]!, floorStackK: lo.stack_T_K, feedwaterK: FEEDWATER_T_K, stackAtLowest: lo.stack_T_K },
    condenser: { uaDtMW: uaDtKW(c) / 1000, engineMW: -c.Q_kW / 1000, U: c.U_overall, area: c.area, dTK: overallDifferenceK(c),
      warmCoolantK: warm.coolant_T_K, warmMW: -warm.Q_kW / 1000, warmVf: warm.vf_out, warmFraction: dutyFraction(warm), coldFraction: dutyFraction(c) },
    deaerator: { steamA: dA.steam_kmol_h, steamB: dB.steam_kmol_h, ventA: dA.vent_kmol_h, ventB: dB.vent_kmol_h,
      residualA: dA.residual_ug_per_kg.O2, residualB: dB.residual_ug_per_kg.O2, ventRatio: dB.vent_kmol_h / dA.vent_kmol_h,
      residualRatio: dA.residual_ug_per_kg.O2 / dB.residual_ug_per_kg.O2, productA: residualVentProduct(dA), productB: residualVentProduct(dB),
      spreadPct: 100 * productSpread() },
  };
}
