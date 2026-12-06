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
  The arithmetic of the chapter "Heating and cooling utilities" -- the page's
  own closed-form formulas.  Nothing here runs the engine.  Two tables are
  TRANSCRIBED from tracked records, each row naming its file, and
  gui/tests/utilitiesHeatQuality.test.ts reads the files and holds every
  number: REFRIGERANTS (Tb and Tc of data/standards/components/) and
  UTILITY_LEVELS (tier, mechanism, P, T_in, T_out of data/standards/utilities/).
  `canServe` and `pickForDuty` restate the engine's selection rule
  (src/thermo/utility/UtilityCatalogue.cpp) over that table.

    * Carnot factor of heat at T against an ambient T0;
    * ideal refrigeration work per unit of cold, and the same divided by a
      STUDENT-SUPPLIED fraction of the ideal (never a fact);
    * the saturation temperature of steam at a chosen pressure, by inverting
      the Wagner form of IAPWS SR1-86 that data/standards/components/water.dat
      carries (the coefficients are faultDiagnosisMath.WAGNER, one home);
    * the one counter-current exchanger of chapter 4: heat recovered,
      the heat left for cooling water, the area from Q = U A LMTD.

  Temperatures in this file are in kelvin unless a name says degrees C.
\*---------------------------------------------------------------------------*/

import { WAGNER, psatWater } from "./faultDiagnosisMath.js";

export const KELVIN = 273.15;
/** Critical point of water, IAPWS (Wagner & Pruss 2002): K and Pa. */
export const WATER_CRITICAL = { T: WAGNER.Tc, P: WAGNER.Pc } as const;

/** Carnot factor 1 - T0/T of heat taken at T (K) against ambient T0 (K).
 *  Positive above ambient, negative below (cold is worth work too). */
export function carnotFactor(T: number, T0: number): number {
  return 1 - T0 / T;
}

/** Work of an ideal (reversible) refrigerator per unit of cold removed at
 *  Tc (K) and rejected at T0 (K): (T0 - Tc)/Tc = 1/COP_ideal. */
export function idealWorkPerCold(Tc: number, T0: number): number {
  return (T0 - Tc) / Tc;
}

/** Ideal COP = Tc/(T0 - Tc); infinite at Tc = T0. */
export function idealCop(Tc: number, T0: number): number {
  return Tc / (T0 - Tc);
}

/** Work per unit of cold when the machine reaches only `fraction` of the
 *  ideal COP (the fraction is the student's input). */
export function realWorkPerCold(Tc: number, T0: number, fraction: number): number {
  return idealWorkPerCold(Tc, T0) / fraction;
}

/** A real refrigerator evaporates BELOW the cold it serves and condenses
 *  ABOVE its heat sink.  Carnot COP of that cycle, T_evap/(T_cond - T_evap);
 *  null when T_evap >= T_cond (no machine is needed, or the cycle is
 *  undefined), never a silent clamp.  Kelvin. */
export function cycleCarnotCop(tEvap: number, tCond: number): number | null {
  if (!(tEvap > 0) || !(tEvap < tCond)) return null;
  return tEvap / (tCond - tEvap);
}

export interface ColdPrice {
  /** evaporating temperature, K: the cold minus the evaporator difference */
  tEvap: number;
  carnotCop: number;
  /** COP at the student's fraction of Carnot */
  cop: number;
  /** kW of electricity per kW of cold */
  electricityPerCold: number;
}

/** The price of cold: cold at tCold (K), evaporator difference dTevap (K),
 *  heat rejected at tCond (K), the machine reaching `fraction` of Carnot.
 *  null when the evaporator is not below the condenser. */
export function coldPrice(tCold: number, dTevap: number, tCond: number, fraction: number): ColdPrice | null {
  const tEvap = tCold - dTevap;
  const carnotCop = cycleCarnotCop(tEvap, tCond);
  if (carnotCop === null || !(fraction > 0)) return null;
  const cop = carnotCop * fraction;
  return { tEvap, carnotCop, cop, electricityPerCold: 1 / cop };
}

export interface HeatPumpPrice {
  tEvap: number; tCond: number;
  carnotCop: number; cop: number;
  /** kW of heat delivered per kW of electricity (= cop) */
  heatPerWork: number;
  /** heat delivered = cold taken from the source + work, per kW of work */
  coldPerWork: number;
}

/** A heat pump that RAISES heat: it takes heat from a source at tSource and
 *  delivers it at tDelivered (K); the evaporator sits dTevap below the
 *  source and the condenser dTcond above the delivery.
 *  COP_heating = T_cond/(T_cond - T_evap).  null when T_evap >= T_cond. */
export function heatPumpPrice(
  tSource: number, tDelivered: number, dTevap: number, dTcond: number, fraction: number,
): HeatPumpPrice | null {
  const tEvap = tSource - dTevap;
  const tCond = tDelivered + dTcond;
  if (!(tEvap > 0) || !(tEvap < tCond) || !(fraction > 0)) return null;
  const carnotCop = tCond / (tCond - tEvap);
  const cop = carnotCop * fraction;
  return { tEvap, tCond, carnotCop, cop, heatPerWork: cop, coldPerWork: cop - 1 };
}

export interface Refrigerant {
  name: string;
  /** normal boiling point, K, read from data/standards/components/<file> */
  tb: number;
  /** critical temperature, K, same record */
  tc: number;
  file: string;
}

/** The refrigerant ladder: the numbers are the catalogue records' own
 *  (Tb and Tc lines of each file), not a table of the page's. */
export const REFRIGERANTS: readonly Refrigerant[] = [
  { name: "ammonia", tb: 239.82, tc: 405.40, file: "NH3.dat" },
  { name: "propane", tb: 231.02, tc: 369.83, file: "propane.dat" },
  { name: "propylene", tb: 225.46, tc: 365.57, file: "propylene.dat" },
  { name: "ethane", tb: 184.55, tc: 305.32, file: "ethane.dat" },
  { name: "ethylene", tb: 169.42, tc: 282.34, file: "ethylene.dat" },
  { name: "methane", tb: 111.66, tc: 190.56, file: "CH4.dat" },
  { name: "nitrogen", tb: 77.35, tc: 126.20, file: "N2.dat" },
];

/** Rule (a): coldest evaporator at or above 1 atm (K): the normal boiling point. */
export function coldestEvaporator(r: Refrigerant): number { return r.tb; }

/** Rule (b): the fluid can reject its heat at tReject (K) only below its
 *  critical temperature. */
export function canCondenseAt(r: Refrigerant, tReject: number): boolean {
  return tReject < r.tc;
}

/** Saturation temperature (K) of water at P (Pa), by bisection on the Wagner
 *  vapour pressure; null outside the equation's range, 273.16 K to critical. */
export function tsatWater(P: number): number | null {
  const lo0 = 273.16;
  const hi0: number = WAGNER.Tc;
  const p = (T: number): number => psatWater(T - KELVIN);
  if (!(P >= p(lo0)) || P > WAGNER.Pc) return null;
  let lo: number = lo0;
  let hi: number = hi0;
  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi);
    if (p(mid) < P) lo = mid; else hi = mid;
  }
  return 0.5 * (lo + hi);
}

export interface ExchangerInput {
  /** hot stream: inlet and target temperature, K; heat-capacity flow, kW/K */
  thIn: number; thTarget: number; cph: number;
  /** cold process stream: inlet temperature, K; heat-capacity flow, kW/K */
  tcIn: number; cpc: number;
  dtMin: number;
  /** overall coefficient, kW/(m2 K) */
  u: number;
}

export interface ExchangerResult {
  qRecovered: number;   // kW
  qCooling: number;     // kW left to cooling water or air
  thOut: number; tcOut: number;   // K
  lmtd: number;         // K
  area: number;         // m2
  feasible: boolean;
}

/** Log-mean temperature difference of two end differences (the limit
 *  dT1 = dT2 is the arithmetic value). */
export function lmtd(dt1: number, dt2: number): number {
  if (!(dt1 > 0) || !(dt2 > 0)) return NaN;
  return Math.abs(dt1 - dt2) < 1e-9 * Math.max(dt1, dt2)
    ? dt1 : (dt1 - dt2) / Math.log(dt1 / dt2);
}

/** One counter-current exchanger between a hot stream and a cold process
 *  stream, run until the closer end reaches dtMin: the heat is that of the
 *  stream with the smaller heat-capacity flow, Q = CPmin (Th,in - Tc,in -
 *  dTmin).  The hot stream is never taken below its target (any heat past it
 *  is not recovered), so the remainder to cooling water is
 *  CPh (Th,out - Th,target). */
export function exchanger(i: ExchangerInput): ExchangerResult {
  const span = i.thIn - i.tcIn - i.dtMin;
  if (!(span > 0)) {
    return { qRecovered: 0, qCooling: i.cph * Math.max(0, i.thIn - i.thTarget),
      thOut: i.thIn, tcOut: i.tcIn, lmtd: NaN, area: 0, feasible: false };
  }
  const qPinch = Math.min(i.cph, i.cpc) * span;
  const qToTarget = i.cph * Math.max(0, i.thIn - i.thTarget);
  const q = Math.min(qPinch, qToTarget);
  const thOut = i.thIn - q / i.cph;
  const tcOut = i.tcIn + q / i.cpc;
  const l = lmtd(i.thIn - tcOut, thOut - i.tcIn);
  return {
    qRecovered: q, qCooling: i.cph * Math.max(0, thOut - i.thTarget),
    thOut, tcOut, lmtd: l, area: q / (i.u * l), feasible: true,
  };
}

// ---- the catalogue's levels and the engine's choice ---------------------------

export type UtilityTier = "heating" | "cooling";

export interface UtilityLevel {
  /** the record's `utility` name */
  name: string;
  tier: UtilityTier;
  /** the record's `mechanism`: condensation, evaporation or sensible */
  mechanism: "condensation" | "evaporation" | "sensible";
  /** header or loop pressure, bar (the record's `P`) */
  pBar: number;
  /** supply and return temperature, K (the record's `T_in`, `T_out`) */
  tIn: number; tOut: number;
  /** heat delivered or absorbed per kilogram, J/kg (the record's `dutyPerKg`) */
  dutyPerKg: number;
  /** data/standards/utilities/<file> */
  file: string;
}

/** The nine heating and cooling records of data/standards/utilities/ (the
 *  tenth record, electricity, has tier `power` and no temperature).  Ordered
 *  from the hottest supply to the coldest. */
export const UTILITY_LEVELS: readonly UtilityLevel[] = [
  { name: "hitecSalt", tier: "heating", mechanism: "sensible", pBar: 1.5, tIn: 773.15, tOut: 673.15, dutyPerKg: 176000, file: "hitecSalt.dat" },
  { name: "dowthermA", tier: "heating", mechanism: "sensible", pBar: 5.0, tIn: 623.15, tOut: 543.15, dutyPerKg: 196000, file: "dowthermA.dat" },
  { name: "steamHP", tier: "heating", mechanism: "condensation", pBar: 41.0, tIn: 525.0, tOut: 525.0, dutyPerKg: 1714000, file: "steamHP.dat" },
  { name: "steamMP", tier: "heating", mechanism: "condensation", pBar: 11.0, tIn: 457.2, tOut: 457.2, dutyPerKg: 1991000, file: "steamMP.dat" },
  { name: "steamLP", tier: "heating", mechanism: "condensation", pBar: 2.5, tIn: 400.3, tOut: 400.3, dutyPerKg: 2186000, file: "steamLP.dat" },
  { name: "coolingWater", tier: "cooling", mechanism: "sensible", pBar: 3.0, tIn: 298.15, tOut: 308.15, dutyPerKg: 41800, file: "coolingWater.dat" },
  { name: "chilledWater", tier: "cooling", mechanism: "sensible", pBar: 3.0, tIn: 280.15, tOut: 285.15, dutyPerKg: 21000, file: "chilledWater.dat" },
  { name: "refrigerationPG", tier: "cooling", mechanism: "sensible", pBar: 3.0, tIn: 273.15, tOut: 278.15, dutyPerKg: 18900, file: "refrigerationPG.dat" },
  { name: "refrigerationNH3", tier: "cooling", mechanism: "evaporation", pBar: 1.013, tIn: 239.82, tOut: 239.82, dutyPerKg: 1369935, file: "refrigerationNH3.dat" },
];

/** The engine's default minimum temperature difference of the utility
 *  allocation, K (src/reporting/UtilityAllocationReport.cpp). */
export const ENGINE_DTMIN_DEFAULT = 10;

/** The engine's test (UtilityCatalogue::canServe), on temperature: a heating
 *  utility serves a duty at T (K) when T_in >= T + dTmin, a cooling utility
 *  when T_in <= T - dTmin.  Only the SUPPLY temperature is read. */
export function canServe(u: UtilityLevel, heating: boolean, T: number, dTmin: number): boolean {
  if (u.tier !== (heating ? "heating" : "cooling")) return false;
  if (!(T > 0)) return false;
  return heating ? !(u.tIn < T + dTmin) : !(u.tIn > T - dTmin);
}

/** Distance of the utility's supply temperature from the duty, K, in the
 *  sense that is positive for a utility that can serve it. */
export function levelMargin(u: UtilityLevel, heating: boolean, T: number): number {
  return heating ? u.tIn - T : T - u.tIn;
}

/** The engine's choice (UtilityCatalogue::pickForDuty): of the levels that
 *  pass `canServe`, the one whose supply temperature is CLOSEST to the duty.
 *  null when none serves.  No price is compared. */
export function pickForDuty(
  heating: boolean, T: number, dTmin: number, levels: readonly UtilityLevel[] = UTILITY_LEVELS,
): UtilityLevel | null {
  let best: UtilityLevel | null = null;
  let bestMargin = Infinity;
  for (const u of levels) {
    if (!canServe(u, heating, T, dTmin)) continue;
    const m = levelMargin(u, heating, T);
    if (m < bestMargin) { bestMargin = m; best = u; }
  }
  return best;
}
