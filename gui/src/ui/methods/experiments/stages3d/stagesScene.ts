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
import { RAMP_STOPS, clamp01, lightness, rampRgb, tintPosition } from "../sceneKit.js";
import { chooseView } from "../../../glassLab/webglProbe.js";
import type { RunRow, Station } from "../../machineStagesFacts.js";

export { chooseView, RAMP_STOPS, lightness, rampRgb, tintPosition };

export type SceneMachine = "compressor" | "turbine" | "steamTurbine";

/** The most stages the table records (a slot of the state per stage). */
export const MAX_STAGES = 12;
/** Drawing scales: the gas tint ramp and the thermometers (K), the pressure dials (bar). */
export const T_SCALE = { lo: 250, hi: 1250 } as const;
export const P_MAX_BAR = 20;
/** The pressure dials of the steam turbine read three decades on a logarithmic scale (bar): equal pressure ratios are equal steps of the needle. */
export const P_LOG_BAR = { lo: 0.1, hi: 100 } as const;
export const P_LOG_TICKS: readonly { v: number; major: boolean }[] = [0.1, 1, 10].flatMap((d) =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].map((m) => ({ v: Number((m * d).toPrecision(3)), major: m === 1 }))).concat({ v: 100, major: true });
/** Drops drawn in a machine whose steam is all liquid, their radius (m) and the least number in a wet stage: a drawing. */
export const DROPS = { full: 4800, max: 1000, r: 0.0034, least: 5, dryUntil: 0.74 } as const;
export const GAUGE_ARC = { from: -0.75 * Math.PI, to: 0.75 * Math.PI } as const;
/** Geometry, metres, bench at y = 0: the machine lies along x at height axisY, over a length `len`. */
export const STAGES_DRAW = {
  axisY: 0.3, len: 1.0, hubR: 0.04, rSmall: 0.09, rLarge: 0.17, wall: 0.006, gap: 0.1, blades: 18,
  rowThick: 0.006, dialLift: 0.3, dialR: 0.055, thermoLen: 0.16,
} as const;

export const BANNER =
  "States computed by the engine (a recorded run of the case), each gas segment tinted by the temperature at the outlet of its stage.  The blades, the casing, the sizes and the speed of rotation are a drawing, not to scale.";
/** What the steam turbine adds: where its drops come from and what of them is a drawing. */
export const STEAM_BANNER = `${BANNER}  Drops are drawn only where the computed steam is wet, and more of them where its liquid fraction is larger; their number, size and motion are a drawing too.  The pressure dials are logarithmic.`;
export const bannerOf = (s: StagesSceneState): string => (s.steam! > 0.5 ? STEAM_BANNER : BANNER);
/** The lowest and highest temperature of a run's stages (the tint's range). */
export function runRange(run: RunRow): { lo: number; hi: number } {
  const T = run.stages.flatMap((s) => [s.T_in, s.T_out]);
  return { lo: Math.min(...T), hi: Math.max(...T) };
}

/** The state record the kit tweens: numbers only, one slot per stage (slots past `n` repeat the last stage). */
export type StagesSceneState = Record<string, number>;
export const slotKey = (name: "Ti" | "To" | "Pi" | "Po" | "Xo", k: number): string => `${name}${k}`;

export const gaugeAngle = (bar: number): number => GAUGE_ARC.from + (GAUGE_ARC.to - GAUGE_ARC.from) * clamp01(bar / P_MAX_BAR);
/** The needle of a steam dial: the logarithm of the pressure over the decades of the scale. */
export const gaugeAngleLog = (bar: number): number =>
  GAUGE_ARC.from + (GAUGE_ARC.to - GAUGE_ARC.from) * clamp01(Math.log10(Math.max(bar, 1e-9) / P_LOG_BAR.lo) / Math.log10(P_LOG_BAR.hi / P_LOG_BAR.lo));
export const thermoFraction = (T: number): number => clamp01((T - T_SCALE.lo) / (T_SCALE.hi - T_SCALE.lo));

/** The scene state of a recorded run: the machine kind, the stage count, the cooler flag, the picked stage and each stage's rows. */
export function sceneState(run: RunRow, machine: SceneMachine, sel: number): StagesSceneState {
  const n = run.stages.length;
  const s: StagesSceneState = { n, down: machine === "compressor" ? 0 : 1, steam: machine === "steamTurbine" ? 1 : 0, cooled: run.intercooled ? 1 : 0, sel: Math.min(n, Math.max(1, sel)) };
  const r = runRange(run);
  s.tLo = r.lo; s.tHi = r.hi;
  for (let k = 1; k <= MAX_STAGES; k++) {
    const row = run.stages[Math.min(k, n) - 1]!;
    s[slotKey("Ti", k)] = row.T_in; s[slotKey("To", k)] = row.T_out;
    s[slotKey("Pi", k)] = row.P_in; s[slotKey("Po", k)] = row.P_out;
    s[slotKey("Xo", k)] = outletStation(run, Math.min(k, n))?.vf ?? 1;
  }
  return s;
}

/** The stations that carry a dial and a thermometer: all of them up to four stages, else the feed, the picked stage's outlet and the discharge. */
export function stationsShown(n: number, sel: number): number[] {
  if (n <= 4) return Array.from({ length: n + 1 }, (_, i) => i);
  return [...new Set([0, Math.min(n, Math.max(1, sel)), n])].sort((a, b) => a - b);
}
/** The station's pressure (Pa) and temperature (K) in a scene state: station 0 is the feed, station k the outlet of stage k. */
export function stationOf(s: StagesSceneState, i: number): { P: number; T: number; x: number } {
  return i === 0 ? { P: s[slotKey("Pi", 1)]!, T: s[slotKey("Ti", 1)]!, x: 1 } : { P: s[slotKey("Po", i)]!, T: s[slotKey("To", i)]!, x: s[slotKey("Xo", i)]! };
}
/** The stage whose outlet is the first wet one (1-based), 0 when every outlet is dry. */
export function firstWetStage(s: StagesSceneState): number {
  for (let k = 1; k <= s.n!; k++) if (stationOf(s, k).x < 1) return k;
  return 0;
}
/** How many drops are drawn in stage k: in proportion to the liquid fraction of its outlet and to its length in the drawing, none in a dry stage. */
export function dropCount(s: StagesSceneState, k: number): number {
  const wet = 1 - stationOf(s, k).x;
  return wet > 0 ? Math.max(DROPS.least, Math.round(DROPS.full * wet / s.n!)) : 0;
}
/** The stretch of stage k (0 its inlet, 1 its outlet) that carries drops: a stage fed dry shows them behind its moving blades only. */
export function dropStretch(s: StagesSceneState, k: number): [number, number] {
  return stationOf(s, k - 1).x < 1 ? [0, 1] : [DROPS.dryUntil, 1];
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
  return { x: (a + b) / 2, y: 0.09, z: 0.23, len: b - a + 0.02, r: Math.min(0.04, 0.6 * (b - a)) };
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
/** A vapor fraction as the page prints it: the number, or the word for a vapor without drops. */
export const vaporWord = (vf: number): string => (vf < 1 ? `x = ${fmt(vf)}` : "dry");
/** The label of station i of a scene state: its pressure and temperature (and, on steam, its vapor fraction), as the strip prints them. */
export function stationTag(s: StagesSceneState, i: number): string {
  const st = stationOf(s, i);
  return `${fmt(st.P / 1e5, 3)} bar\n${fmt(st.T, 5)} K${s.steam! > 0.5 ? `\n${vaporWord(st.x)}` : ""}`;
}
/** The engine's second-law word said in words. */
export const secondLawWords = (word: string): string =>
  word === "HOLDS" ? "second law holds" : word === "VIOLATES" ? "second law violated" : "second law not judged";
/** The card of stage k (1-based): every line a row of the run; the cooler after it when there is one. */
export function stageCard(run: RunRow, k: number): CardRow[] {
  const st = run.stages[k - 1];
  if (!st) return [];
  const out = outletStation(run, k);
  const steam = run.fluid === "water", xIn = run.stations[k - 1]?.vf ?? 1;
  const rows: CardRow[] = [
    { label: "P in, P out", value: `${fmt(st.P_in / 1e5)} bar, ${fmt(st.P_out / 1e5)} bar`, origin: "engine" },
    { label: "T in, T out", value: `${fmt(st.T_in, 5)} K, ${fmt(st.T_out, 5)} K`, origin: "engine" },
    { label: "T out, isentropic", value: `${fmt(st.T_out_isen, 5)} K`, origin: "engine" },
    //  the engine signs the shaft work (in positive) and gives the isentropic work as a size
    { label: "shaft work, isentropic", value: `${fmt(Math.abs(st.W_shaft_kW))} kW ${st.W_shaft_kW < 0 ? "out" : "in"}, ${fmt(Math.abs(st.W_isen_kW))} kW`, origin: "engine" },
    { label: "entropy made", value: `${steam ? `${fmt(st.S_gen_W_per_K, 3)} W/K` : `${fmt(st.S_gen_W_per_K / 1000, 3)} kW/K`} (${secondLawWords(st.second_law)})`, origin: "engine" },
  ];
  if (out && steam) {
    const ideal = st.vf_out_isen === undefined ? "" : `, ideal stage ${vaporWord(st.vf_out_isen)}`;
    rows.push({ label: "vapor fraction in, out", value: `${vaporWord(xIn)}, ${vaporWord(out.vf)}${ideal}`, origin: "engine" });
    rows.push({ label: "drops", value: out.vf < 1 ? (xIn < 1 ? "wet from inlet to outlet" : "the first drops appear in this stage") : "none, the steam is dry", origin: "engine" });
  } else if (out) rows.push({ label: "outlet vapor fraction, h", value: `${fmt(out.vf)}, ${fmt(out.h_kJ_per_kg)} kJ/kg`, origin: "engine" });
  const c = run.coolers.find((x) => x.cooler === k);
  if (c) rows.push({ label: "cooler after it", value: `${fmt(c.Q_kW)} kW`, origin: "engine" });
  return rows;
}
