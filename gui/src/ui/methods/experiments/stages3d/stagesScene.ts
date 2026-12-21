// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The numbers the glass turbine and compressor are drawn from (C1004 S3): a
 *  PURE mapping from a row of the recorded table (machineStagesTable.json,
 *  read through machineStagesFacts.ts) to the state the kit tweens.  Written
 *  to be shared: the heat-pump chapter (C1010) draws its compressor from the
 *  same layout, ramp and instrument rules.
 *
 *  ENGINE: every dial, every thermometer, every tint and every line of the
 *  stage card is a row of one recorded run (P_in, P_out, T_in, T_out, the
 *  isentropic outlet T, the shaft work, the entropy made, the station's vapour
 *  fraction and enthalpy, the cooler duty).  NO PHYSICS HERE.
 *  ILLUSTRATIVE: the scales and the tint ramp, the taper of the casing, the
 *  number, the shape and the speed of the blades, the width given to a stage.
 */
import { rampPosition } from "../../../../case/glassColumn.js";
import { chooseView } from "../../../glassLab/webglProbe.js";
import type { RunRow, Station } from "../../machineStagesFacts.js";

export { chooseView };

export type SceneMachine = "compressor" | "turbine";

/** The most stages the table records (a slot of the state per stage). */
export const MAX_STAGES = 12;
/** Drawing scales: the gas tint ramp and the thermometers (K), the pressure dials (bar). */
export const T_SCALE = { lo: 250, hi: 1250 } as const;
export const P_MAX_BAR = 20;
export const GAUGE_ARC = { from: -0.75 * Math.PI, to: 0.75 * Math.PI } as const;
/** Geometry, metres, bench at y = 0: the machine lies along x at height axisY, over a length `len`. */
export const STAGES_DRAW = {
  axisY: 0.12, len: 1.0, hubR: 0.03, rSmall: 0.06, rLarge: 0.11, wall: 0.006, gap: 0.1, blades: 18,
  rowThick: 0.004, dialLift: 0.36, dialR: 0.055, thermoLen: 0.16,
} as const;

export const BANNER =
  "States computed by the engine (a recorded run of the case).  The blades, their number, their shape, the taper of the casing and the speed of rotation are a drawing, not to scale.  Each gas segment is tinted by the temperature at the outlet of its stage.";
/** The banner with the range the tint is scaled to (the run shown; the thermometers keep the fixed scale). */
export const bannerFor = (lo: number, hi: number): string => `${BANNER}  Tint scaled to this run's range, ${Number(lo.toPrecision(4))} K to ${Number(hi.toPrecision(4))} K.`;

/** The tint ramp, dark to light (a perceptually ordered sequential ramp): ONE table of sRGB stops. */
export const RAMP_STOPS: readonly (readonly [number, number, number])[] = [
  [68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37],
];
/** The ramp colour at x in [0, 1], sRGB 0..255 (linear between the stops). */
export function rampRgb(x: number): [number, number, number] {
  const u = Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0)) * (RAMP_STOPS.length - 1), i = Math.min(RAMP_STOPS.length - 2, Math.floor(u)), f = u - i;
  const a = RAMP_STOPS[i]!, b = RAMP_STOPS[i + 1]!;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
/** Relative luminance of an sRGB colour (the lightness the ramp must raise at every step). */
export function lightness(c: readonly [number, number, number]): number {
  const l = c.map((v) => { const t = v / 255; return t <= 0.04045 ? t / 12.92 : Math.pow((t + 0.055) / 1.055, 2.4); });
  return 0.2126 * l[0]! + 0.7152 * l[1]! + 0.0722 * l[2]!;
}
/** The lowest and highest temperature of a run's stages (the tint's range). */
export function runRange(run: RunRow): { lo: number; hi: number } {
  const T = run.stages.flatMap((s) => [s.T_in, s.T_out]);
  return { lo: Math.min(...T), hi: Math.max(...T) };
}

/** The state record the kit tweens: numbers only, one slot per stage (slots past `n` repeat the last stage). */
export type StagesSceneState = Record<string, number>;
export const slotKey = (name: "Ti" | "To" | "Pi" | "Po", k: number): string => `${name}${k}`;

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);
export const gaugeAngle = (bar: number): number => GAUGE_ARC.from + (GAUGE_ARC.to - GAUGE_ARC.from) * clamp01(bar / P_MAX_BAR);
export const thermoFraction = (T: number): number => clamp01((T - T_SCALE.lo) / (T_SCALE.hi - T_SCALE.lo));
/** The ramp position of a temperature over the range of the run shown. */
export const tintPosition = (T: number, lo: number, hi: number): number => rampPosition(T, lo, hi);

/** The scene state of a recorded run: the machine kind, the stage count, the cooler flag, the picked stage and each stage's rows. */
export function sceneState(run: RunRow, machine: SceneMachine, sel: number): StagesSceneState {
  const n = run.stages.length;
  const s: StagesSceneState = { n, down: machine === "turbine" ? 1 : 0, cooled: run.intercooled ? 1 : 0, sel: Math.min(n, Math.max(1, sel)) };
  const r = runRange(run);
  s.tLo = r.lo; s.tHi = r.hi;
  for (let k = 1; k <= MAX_STAGES; k++) {
    const row = run.stages[Math.min(k, n) - 1]!;
    s[slotKey("Ti", k)] = row.T_in; s[slotKey("To", k)] = row.T_out;
    s[slotKey("Pi", k)] = row.P_in; s[slotKey("Po", k)] = row.P_out;
  }
  return s;
}

/** The stations that carry a dial and a thermometer: all of them up to four stages, else the feed, the picked stage's outlet and the discharge. */
export function stationsShown(n: number, sel: number): number[] {
  if (n <= 4) return Array.from({ length: n + 1 }, (_, i) => i);
  return [...new Set([0, Math.min(n, Math.max(1, sel)), n])].sort((a, b) => a - b);
}
/** The station's pressure (Pa) and temperature (K) in a scene state: station 0 is the feed, station k the outlet of stage k. */
export function stationOf(s: StagesSceneState, i: number): { P: number; T: number } {
  return i === 0 ? { P: s[slotKey("Pi", 1)]!, T: s[slotKey("Ti", 1)]! } : { P: s[slotKey("Po", i)]!, T: s[slotKey("To", i)]! };
}

/** Where each stage and each cooler sits along the machine (x, metres, centred on 0): stage k = 1..n, a cooler after every stage but the last when `cooled`. */
export function layout(n: number, cooled: boolean): { stages: [number, number][]; coolers: [number, number][] } {
  const { len, gap } = STAGES_DRAW;
  const g = cooled && n > 1 ? Math.min(gap, 0.35 / (n - 1)) : 0, w = (len - (n - 1) * g) / n;
  const stages: [number, number][] = [], coolers: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const x0 = -len / 2 + k * (w + g);
    stages.push([x0, x0 + w]);
    if (cooled && k < n - 1) coolers.push([x0 + w, x0 + w + g]);
  }
  return { stages, coolers };
}
/** The casing sections: one per stage between coolers (an intercooler is outside the machine), else one over the whole length. */
export function casingSections(n: number, cooled: boolean): [number, number][] {
  const { stages } = layout(n, cooled);
  return cooled ? stages : [[stages[0]![0], stages[n - 1]![1]]];
}
/** Where the exchanger of the cooler between x = a and b stands: beside the machine (off the rotor axis), its pipes leave section k at a and re-enter section k+1 at b. */
export function exchangerPlacement(a: number, b: number): { x: number; y: number; z: number; len: number; r: number } {
  return { x: (a + b) / 2, y: 0.04, z: 0.26, len: b - a + 0.02, r: Math.min(0.04, 0.6 * (b - a)) };
}
/** The casing's inner radius at x: it narrows along a compressor and widens along a turbine (a drawing, not to scale). */
export function casingRadius(x: number, down: boolean): number {
  const { len, rSmall, rLarge } = STAGES_DRAW, u = clamp01((x + len / 2) / len);
  const [a, b] = down ? [rSmall, rLarge] : [rLarge, rSmall];
  return a + (b - a) * u;
}

export interface CardRow { label: string; value: string; origin: "engine" }
const fmt = (n: number, d = 4): string => (Number.isFinite(n) ? String(Number(n.toPrecision(d))) : "—");
/** The station named for the outlet of stage k in the run's station list (null if absent). */
export function outletStation(run: RunRow, k: number): Station | null {
  return run.stations.find((s) => s.stream === `s${k}`) ?? null;
}
/** The card of stage k (1-based): every line a row of the run; the cooler after it when there is one. */
export function stageCard(run: RunRow, k: number): CardRow[] {
  const st = run.stages[k - 1];
  if (!st) return [];
  const out = outletStation(run, k);
  const rows: CardRow[] = [
    { label: "P in, P out", value: `${fmt(st.P_in / 1e5)} bar, ${fmt(st.P_out / 1e5)} bar`, origin: "engine" },
    { label: "T in, T out", value: `${fmt(st.T_in, 5)} K, ${fmt(st.T_out, 5)} K`, origin: "engine" },
    { label: "T out, isentropic", value: `${fmt(st.T_out_isen, 5)} K`, origin: "engine" },
    { label: "shaft work", value: `${fmt(st.W_shaft_kW)} kW`, origin: "engine" },
    { label: "isentropic work", value: `${fmt(st.W_isen_kW)} kW`, origin: "engine" },
    { label: "entropy made", value: `${fmt(st.S_gen_W_per_K)} W/K (${st.second_law})`, origin: "engine" },
  ];
  if (out) rows.push({ label: "outlet vapour fraction, h", value: `${fmt(out.vf)}, ${fmt(out.h_kJ_per_kg)} kJ/kg`, origin: "engine" });
  const c = run.coolers.find((x) => x.cooler === k);
  if (c) rows.push({ label: "cooler after it", value: `${fmt(c.Q_kW)} kW`, origin: "engine" });
  return rows;
}
