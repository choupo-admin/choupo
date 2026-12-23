// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The numbers the ultrafiltration bench is drawn from (C702 S6): a PURE mapping
 *  from one point of the recorded run (ufBenchRun.json, read through the one
 *  accessor file ufBenchModel.ts) to the state the glass kit tweens.
 *
 *  RUN: both gauges (the transmembrane pressure of the point), the salt meter,
 *  the PEG concentration of the tank, the temperature, the flux.
 *  PAGE: the volume in the cylinder (permeate flow times the seconds of the
 *  stopwatch), the salt of the permeate, the concentration at the wall below
 *  the knee (C exp(J/k), capped at c_g); on the plateau the wall is at the
 *  declared c_g.
 *  DRAWING: the position of the valve's wheel, the level of the tank, the speed
 *  of the streaks and the dots, the thickness of the layer at the wall, sizes.
 *  UF_VISUALS lists every visual with where its number comes from; the test
 *  goes through it row by row.
 */
import { clamp01, type TintScale } from "../sceneKit.js";
import type { VoiceName, VoiceSet } from "../../../glassLab/labSound.js";
import {
  CYLINDER_ML, RUN, declaredCg, declaredK, fluxLMH, isOnPlateau, permeateMLs, readings, rejectionNaClPct, solutionOf, type UfRun,
} from "../ufBenchModel.js";

/** The state record the kit tweens: numbers only. */
export type UfSceneState = {
  /** what the two gauges read, bar */
  Pf: number; Pr: number;
  /** permeate flow, mL/s, and flux, L/(m2 h) */
  q: number; J: number;
  /** PEG in the tank and at the membrane wall, g/L (0: no PEG) */
  C: number; Cw: number;
  /** NaCl in the tank and in the permeate, g/L (0: no salt) */
  cs: number; cp: number;
  /** 1 when the flux is on the gel plateau */
  gel: number;
  /** tank temperature, deg C */
  T: number;
  /** what the stopwatch shows when the cylinder reaches its mark, s */
  dt: number;
};

/** Drawing scales: the gauges (bar), the thermometer (deg C), the tank (L) and the stock it holds. */
export const GAUGE_MAX_BAR = 8;
export const GAUGE_ARC = { from: -0.75 * Math.PI, to: 0.75 * Math.PI } as const;
export const T_SCALE = { lo: 0, hi: 50 } as const;
export const TANK_L = { full: 2, held: 1.5 } as const;
/** Seconds the full cylinder is held before it is poured back into the tank (a drawing). */
export const HOLD_S = 4;

export const gaugeAngle = (bar: number): number => GAUGE_ARC.from + (GAUGE_ARC.to - GAUGE_ARC.from) * clamp01(bar / GAUGE_MAX_BAR);
export const thermoFraction = (T: number): number => clamp01((T - T_SCALE.lo) / (T_SCALE.hi - T_SCALE.lo));
export const pegConcentrations = (run: UfRun = RUN): number[] => run.solutions.map((s) => s.c_PEG_gL).filter((c) => c > 0).sort((a, b) => a - b);

/** Place of a PEG concentration on the tint, logarithmic from the most dilute solution to c_g; null without PEG. */
export function pegTint(C: number, run: UfRun = RUN): number | null {
  if (!(C > 0)) return null;
  const lo = Math.log(pegConcentrations(run)[0]!), hi = Math.log(declaredCg(run));
  return clamp01((Math.log(C) - lo) / (hi - lo));
}
/** PEG concentration at the wall: c_g on the plateau, the film model C exp(J/k) below it. */
export const wallConcentration = (id: string, tmp: number, run: UfRun = RUN): number => {
  const C = solutionOf(id, run).c_PEG_gL, cg = declaredCg(run);
  if (!(C > 0)) return 0;
  return isOnPlateau(id, tmp, run) ? cg : Math.min(cg, C * Math.exp(fluxLMH(id, tmp, run) / declaredK(run)));
};

export function sceneState(id: string, tmp: number, run: UfRun = RUN): UfSceneState {
  const r = readings(id, tmp, run), R = rejectionNaClPct(id, tmp, run), cs = R === null ? 0 : run.c_NaCl_gL;
  return {
    Pf: r.Pf_bar, Pr: r.Pr_bar, q: permeateMLs(id, tmp, run), J: fluxLMH(id, tmp, run),
    C: solutionOf(id, run).c_PEG_gL, Cw: wallConcentration(id, tmp, run),
    cs, cp: cs * (1 - (R ?? 0) / 100), gel: isOnPlateau(id, tmp, run) ? 1 : 0, T: r.T_C, dt: r.dt_s,
  };
}

/** The cylinder `t` seconds after the collection began, in real time: it fills at the permeate flow to its mark, is held, and starts again. */
export function collection(s: Pick<UfSceneState, "q" | "dt">, t: number): { mL: number; s: number; full: boolean } {
  const cycle = s.dt + HOLD_S, u = Math.max(0, t) % cycle;
  return u >= s.dt ? { mL: CYLINDER_ML, s: s.dt, full: true } : { mL: Math.min(CYLINDER_ML, s.q * u), s: u, full: false };
}
/** Length of the permeate arrows of the enlarged channel, relative to the largest flux of the run. */
export const fluxArrow = (J: number, run: UfRun = RUN): number => clamp01(J / largest(run, fluxLMH));
const largest = (run: UfRun, f: (id: string, tmp: number, r: UfRun) => number): number =>
  Math.max(...run.solutions.flatMap((s) => run.tmp_bar.map((t) => f(s.id, t, run))));

/** Sound: loudness follows the numbers of the run, the timbre is a drawing.  The pump turns at one speed (the recirculation is fixed). */
export function soundMap(s: UfSceneState, run: UfRun = RUN): Partial<Record<VoiceName, VoiceSet>> {
  const u = clamp01(s.q / largest(run, permeateMLs));
  return { pump: { level: 0.5, rate: 6, pitch: 1 }, trickle: { level: 0.25 * u }, drop: { rate: 8 * u, level: 0.5 }, hiss: { level: 0.12 * clamp01(s.Pr / GAUGE_MAX_BAR) } };
}

const g4 = (v: number): string => (Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "—");
const salt = (c: number): string => (c > 0 ? `${g4(c)} g/L` : "0 g/L");
/** How a solution is named on the bench. */
export const solutionName = (c: number): string => (c > 0 ? `PEG ${c} g/L + NaCl` : "distilled water");

/** The readings written on the picture, by instrument. */
export function sceneTags(s: UfSceneState): Record<string, string> {
  return {
    "gauge-in": `inlet gauge\n${g4(s.Pf)} bar`, "gauge-out": `outlet gauge\n${g4(s.Pr)} bar`,
    thermometer: `tank\n${g4(s.T)} °C`,
    "salt-tank": `tank\n${salt(s.cs)}`, "salt-permeate": `permeate\n${salt(s.cp)}`,
    channel: s.C > 0 ? `PEG in the channel: ${g4(s.C)} g/L` : "water in the channel",
    wall: s.C > 0 ? (s.gel > 0.5 ? `gel at the wall: ${g4(s.Cw)} g/L` : `PEG at the wall: ${g4(s.Cw)} g/L`) : "clean membrane",
    permeate: s.cp > 0 ? `permeate: NaCl ${g4(s.cp)} g/L` : "permeate: water",
  };
}
export const cylinderTag = (c: ReturnType<typeof collection>): string =>
  (c.full ? `${CYLINDER_ML} mL\nin ${g4(c.s)} s` : `${c.mL.toFixed(1)} mL\n${Math.floor(c.s)} s`);

export interface CardRow { label: string; value: string }
export function sceneCard(s: UfSceneState): CardRow[] {
  return [
    { label: "pressure across the membrane", value: `${g4(s.Pf)} bar, on both gauges (the drop along the channel lies outside the model)` },
    { label: "cylinder and stopwatch", value: `${CYLINDER_ML} mL in ${g4(s.dt)} s` },
    { label: "salt meter", value: s.cs > 0 ? `${g4(s.cs)} g/L of NaCl in the tank, ${g4(s.cp)} g/L in the permeate` : "distilled water: 0 g/L" },
    { label: "at the membrane wall", value: s.C > 0
      ? (s.gel > 0.5 ? `PEG at the gel concentration, ${g4(s.Cw)} g/L: more pressure buys no flux` : `PEG at ${g4(s.Cw)} g/L`)
      : "water only: the flux grows with the pressure" },
    { label: "tank", value: `${solutionName(s.C)}, ${g4(s.T)} °C` },
  ];
}
export const pegScale = (run: UfRun = RUN): TintScale =>
  ({ label: "tint: PEG concentration (log)", lo: `${g4(pegConcentrations(run)[0]!)} g/L`, hi: `${g4(declaredCg(run))} g/L, gel` });

export const BANNER =
  "Pressures, permeate flow and concentrations are a recorded run of the case; the cylinder fills in real time at the permeate flow.  The shapes, the level of the tank, the thickness of the layer at the wall, the streaks and the dots are a drawing, not to scale.";

/** Every visual and where its number comes from. */
export type VisualSource = "run" | "page" | "drawing";
export interface Visual { id: string; source: VisualSource; key?: keyof UfSceneState; note: string }
export const UF_VISUALS: readonly Visual[] = [
  { id: "cylinder level and stopwatch", source: "page", key: "q", note: "permeate flow times the seconds counted, up to the mark of the cylinder" },
  { id: "balance", source: "drawing", note: "switched off: its reading is the volume times the density of the permeate" },
  { id: "inlet gauge", source: "run", key: "Pf", note: "transmembrane pressure" },
  { id: "outlet gauge", source: "run", key: "Pr", note: "the same pressure: the drop along the channel lies outside the model" },
  { id: "valve wheel", source: "drawing", note: "its angle; the value beside it is the set pressure" },
  { id: "pump", source: "drawing", note: "one speed" },
  { id: "tank level", source: "drawing", note: "the working volume of the protocol" },
  { id: "salt meter, tank", source: "run", key: "cs", note: "a concentration in g/L" },
  { id: "salt meter, permeate", source: "page", key: "cp", note: "tank concentration times one minus the rejection of the run" },
  { id: "tint of the tank and the channel", source: "run", key: "C", note: "PEG in the solution" },
  { id: "tint of the wall layer", source: "page", key: "Cw", note: "c_g on the plateau, C exp(J/k) below it" },
  { id: "gel label at the wall", source: "run", key: "gel", note: "the flux is below the line of the clean membrane" },
  { id: "permeate arrows", source: "run", key: "J", note: "their length follows the flux" },
  { id: "thermometer", source: "run", key: "T", note: "temperature of the case" },
  { id: "wall layer thickness, streaks, dots of salt", source: "drawing", note: "" },
  { id: "hand pump, tie rods, frame, pipes", source: "drawing", note: "the apparatus" },
];
