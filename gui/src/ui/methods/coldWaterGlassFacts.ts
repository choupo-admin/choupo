// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  coldWaterGlassFacts -- the numbers behind the glass machine of `cold-from-heat` (C1010): the vapour-compression cycle on
 *  WATER at each recorded pair of temperatures, and the volume of vapour it moves beside the same cycle on ammonia.
 *
 *  ENGINE (recorded): coldWaterTable.json, written by bin/curate/c1010_cold_water_rows.py, 16 pairs of temperatures on two
 *  fluids at 1 kg/s.  Each row has the shape of a run result, so the functions of heatPumpCycleFacts.ts read it.
 *  DECLARED: the cold both machines make (COLD_KW) and the speed of the vapour in both suction pipes (SPEED).
 *  PAGE: mass flow = cold / (cold per kg); volume flow = mass flow / vapour density at the evaporating pressure (the
 *  compressor takes in saturated vapour); pipe diameter from volume flow = speed x area; the edge of the cube that holds the
 *  vapour of one second.
 */
import type { RunResult } from "../../adapters/SolverAdapter.js";
import type { GripSpec } from "../glassLab/grips.js";
import type { Prediction } from "./lessonPredict.js";
import { EVAPORATOR, VALVE, energy, g3, g4, kpi, state } from "./heatPumpCycleFacts.js";
import raw from "./coldWaterTable.json";

export type Fluid = "water" | "ammonia";
interface Row { fluid: Fluid; Te: number; Tc: number; run: { streams: unknown[]; kpis: Record<string, Record<string, number>> } }
const TABLE = raw as unknown as { cases: Record<Fluid, string>; evaporating: number[]; condensing: number[]; rows: Row[] };

export const COLD_WATER_CASES = TABLE.cases;
export const EVAPORATING: readonly number[] = TABLE.evaporating;
export const CONDENSING: readonly number[] = TABLE.condensing;
/** The pair the shipped water case declares. */
export const DECLARED = { evapT: 278.15, condT: 313.15 } as const;
export type ColdKnobs = Record<"evapT" | "condT", number>;

/** The recorded run of a fluid at a pair of temperatures: a stored row or an error, never a value between two rows. */
export function recordedRun(fluid: Fluid, k: ColdKnobs): RunResult {
  const r = TABLE.rows.find((x) => x.fluid === fluid && x.Te === k.evapT && x.Tc === k.condT);
  if (!r) throw new Error(`no recorded cycle of ${fluid} at ${k.evapT} and ${k.condT} K`);
  return r.run as unknown as RunResult;
}
/** The recorded temperature nearest to an asked one. */
export const nearest = (list: readonly number[], v: number): number => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

export const COLD_KW = 100;
export const SPEED = 20;

export interface Suction {
  /** kPa at the compressor inlet, kJ of cold per kg, m3 of vapour per kg */
  P_kPa: number; coldPerKg: number; v: number;
  /** for COLD_KW: kg/s, m3/s, pipe diameter (m) at SPEED, edge (m) of the cube of one second of vapour, compressor kW */
  m: number; V: number; d: number; edge: number; W: number;
}
export function suction(fluid: Fluid, k: ColdKnobs): Suction {
  const r = recordedRun(fluid, k), e = energy(r), s = state(r, EVAPORATOR.outlet);
  const coldPerKg = e.Qe! / s.m!, v = 1 / kpi(r, VALVE.unit, "rho_V_out")!;
  const m = COLD_KW / coldPerKg, V = m * v;
  return { P_kPa: s.P! / 1000, coldPerKg, v, m, V, d: Math.sqrt((4 * V) / (Math.PI * SPEED)), edge: Math.cbrt(V), W: (e.W! / e.Qe!) * COLD_KW };
}
export interface Compared { water: Suction; ammonia: Suction; volume: number; diameter: number; pressure: number; cold: number }
export function compare(k: ColdKnobs): Compared {
  const water = suction("water", k), ammonia = suction("ammonia", k);
  return { water, ammonia, volume: water.V / ammonia.V, diameter: water.d / ammonia.d, pressure: ammonia.P_kPa / water.P_kPa, cold: water.coldPerKg / ammonia.coldPerKg };
}
/** A volume as it is said: liters under a tenth of a cubic meter. */
export const volumeText = (V: number): string => (V < 0.1 ? `${g3(V * 1000)} L` : `${g3(V)} m³`);
export const lengthText = (d: number): string => `${g3(d * 1000)} mm`;

const STEPS = { min: EVAPORATING[0]!, max: EVAPORATING[EVAPORATING.length - 1]!, step: EVAPORATING[1]! - EVAPORATING[0]! };
const STEPS_C = { min: CONDENSING[0]!, max: CONDENSING[CONDENSING.length - 1]!, step: CONDENSING[1]! - CONDENSING[0]! };
/** The two parts the reader slides: every step is a recorded state, so the scene follows the hand. */
export const COLD_GRIPS: readonly GripSpec[] = [
  { id: "evapT", label: "evaporating at", unit: "K", ...STEPS, live: true, labelAt: "below", part: { kind: "slide", from: [0.15, 0.12, 0.09], to: [0.38, 0.12, 0.09] } },
  { id: "condT", label: "condensing at", unit: "K", ...STEPS_C, live: true, labelAt: "below", part: { kind: "slide", from: [-0.36, 0.6, 0.09], to: [-0.16, 0.6, 0.09] } },
];

const ORDERS = [3, 30, 300, 3000] as const;
export const nearestOrder = (ratio: number): number =>
  ORDERS.reduce((best, o, i) => (Math.abs(Math.log(ratio / o)) < Math.abs(Math.log(ratio / ORDERS[best]!)) ? i : best), 0);
/** The guess before the picture: the order of magnitude of the ratio of the two volumes, at the pair the case declares. */
export function volumePrediction(): Prediction {
  const c = compare(DECLARED);
  return {
    id: "cold-water-volume",
    q: `Two machines make the same ${COLD_KW} kW of cold between ${DECLARED.evapT} K and ${DECLARED.condT} K, one with water and one with ammonia.  How much more vapor, by volume, does the compressor of the water machine take in every second?`,
    options: ORDERS.map((o) => `about ${o} times more`),
    observed: nearestOrder(c.volume),
    why: `The ratio is ${g3(c.volume)}: ${volumeText(c.water.V)} of water vapor every second against ${volumeText(c.ammonia.V)} of ammonia.  The water vapor enters at ${g3(c.water.P_kPa)} kPa and the ammonia at ${g3(c.ammonia.P_kPa)} kPa.`,
  };
}

/** The lines by hand, for the card: from the cold asked for to the diameter of the pipe. */
export function handLines(s: Suction): string[] {
  return [
    `Mass of vapor: ${COLD_KW} kW divided by ${g4(s.coldPerKg)} kJ/kg = ${g3(s.m)} kg/s.`,
    `Volume of vapor: ${g3(s.m)} kg/s times ${g4(s.v)} m³/kg = ${g3(s.V)} m³/s.`,
    `Section of the pipe at ${SPEED} m/s: ${g3(s.V)} divided by ${SPEED} = ${g3(s.V / SPEED)} m², a circle of ${lengthText(s.d)} in diameter.`,
  ];
}

// ---- the scene of the two suction lines: one drawing scale for both ------------------------------
export const VV_DRAW = { scale: 5, waterPipe: { x0: -0.52, len: 0.22 }, ammoniaPipe: { x0: 0.3, len: 0.22 }, ruler: 1 } as const;
export type VaporState = Record<"dW" | "dA" | "eW" | "eA" | "VW" | "VA", number>;
export const vaporState = (c: Compared): VaporState => ({ dW: c.water.d, dA: c.ammonia.d, eW: c.water.edge, eA: c.ammonia.edge, VW: c.water.V, VA: c.ammonia.V });
export const VAPOR_BANNER =
  `Both machines at one scale, 1 to ${VV_DRAW.scale}: the diameter of each suction pipe and the box that holds the vapor of one second.  The length of the pipes and the moving beads are a drawing.`;
