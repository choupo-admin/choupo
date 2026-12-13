// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The numbers of the glass adiabatic piston (C679 P1), pure: no three.js.
 *
 *  ENGINE: T, P, v (m3/mol), u and S of every resting state, read from the
 *  PistonResult of pistonModel.ts and nothing else (the work and the entropy
 *  generated are the page's differences of them, as in the SVG bench).
 *  ILLUSTRATIVE (drawn, not computed): the motion between two resting states
 *  (an ease, no bounce: the engine publishes no dynamics), the fall of each
 *  lot of weights, the sand, the drawing scale, the thickness of each weight
 *  (proportional to its pressure step, an arithmetic of the page).
 */
import { chooseView } from "../../../glassLab/webglProbe.js";
import { rampPosition } from "../../../../case/glassColumn.js";
import { stepPressures, type PistonResult, type PistonState } from "../pistonModel.js";

export { chooseView };

/** The state record the kit tweens: numbers only. */
export type PistonSceneState = {
  /** K, Pa, m3/mol: the engine's state at rest */
  T: number; P: number; v: number;
  /** the largest volume of the run, m3/mol: sets the drawing scale */
  vmax: number;
  /** J/mol received by the gas since the start, and J/(mol K) generated */
  work: number; sgen: number;
  /** lots of weights already on the platform (fractional while one falls) */
  dropped: number;
};

export interface PistonFrame { state: PistonSceneState; caption: string }

export interface PistonPlan {
  frames: PistonFrame[];
  /** number of lots of weights (0: free expansion; the reversible way is one lot of sand) */
  lots: number;
  sand: boolean;
  /** relative thickness of each lot, summing to 1 */
  thickness: number[];
  /** the weights' pressure after each lot, Pa (the start first) and the volume at each rest */
  pext: number[]; volumes: number[];
  reversibleEnd: { v: number; P: number; T: number } | null;
  vmax: number; Pmax: number;
}

/** Geometry shared by the glass scene and the schematic, metres, bench at y = 0. */
export const DRAW = {
  ri: 0.04, wall: 0.009, baseY: 0.01, floorY: 0.024, rimY: 0.22, gasMax: 0.15,
  pistonH: 0.02, rod: 0.17, platformH: 0.008, weightR: 0.046, weightTotal: 0.045,
  shelfX: 0.17, shelfY: 0.52,
} as const;

export const T_RANGE = { lo: 200, hi: 1200 } as const;
export const P_GAUGE_MAX = 12e5;
export const GAUGE_ARC = { from: -0.75 * Math.PI, to: 0.75 * Math.PI } as const;

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** Needle angle (rad, clockwise from 12 o'clock) of a pressure: linear, 0 to 12 bar over the dial. */
export function gaugeAngle(P: number): number {
  return GAUGE_ARC.from + (GAUGE_ARC.to - GAUGE_ARC.from) * clamp01(P / P_GAUGE_MAX);
}

/** Fraction of the thermometer's scale of a temperature. */
export function thermoFraction(T: number): number {
  return clamp01((T - T_RANGE.lo) / (T_RANGE.hi - T_RANGE.lo));
}

/** The colour-ramp position of the gas tint: cold blue to hot amber. */
export function gasTintPosition(T: number): number {
  return rampPosition(T, T_RANGE.lo, T_RANGE.hi);
}

/** Height of the gas column, m. */
export function gasHeight(v: number, vmax: number): number {
  return DRAW.gasMax * clamp01(v / Math.max(vmax, 1e-12));
}

/** Underside of the piston, m. */
export const pistonY = (v: number, vmax: number): number => DRAW.floorY + gasHeight(v, vmax);
/** Top of the platform, m. */
export const platformTop = (yp: number): number => yp + DRAW.pistonH + DRAW.rod + DRAW.platformH;

const frame = (r: PistonResult, s: PistonState, vmax: number, dropped: number, caption: string): PistonFrame => ({
  state: { T: s.T, P: s.P, v: s.v, vmax, work: s.u - r.start.u, sgen: s.S - r.start.S, dropped },
  caption,
});

/** The resting states of the way the reader chose, in order, from one engine result. */
export function makePlan(r: PistonResult, reversible: boolean): PistonPlan {
  const free = r.spec.Pext <= 0;
  const path = reversible && r.reversible ? [r.start, r.reversible] : r.path;
  const vmax = Math.max(...path.map((s) => s.v), r.start.v);
  const lots = free ? 0 : reversible ? 1 : r.spec.steps;
  const Ps = free ? [] : stepPressures(r.spec.P1, r.spec.Pext, r.spec.steps);
  const dP = reversible || free ? [1] : Ps.map((p, k) => p - (k === 0 ? r.spec.P1 : Ps[k - 1]!));
  const sum = dP.reduce((a, b) => a + b, 0) || 1;
  const frames: PistonFrame[] = path.map((s, k) => frame(r, s, vmax, k,
    k === 0 ? "start" : free ? "after the pin is removed" : reversible ? "sand poured, end state"
      : lots === 1 ? "all the weights dropped" : `lot ${k} of ${lots} on the platform`));
  return {
    frames, lots, sand: reversible && !free, thickness: dP.map((d) => d / sum),
    pext: [r.start.P, ...path.slice(1).map((s) => s.P)], volumes: path.map((s) => s.v),
    reversibleEnd: r.reversible ? { v: r.reversible.v, P: r.reversible.P, T: r.reversible.T } : null,
    vmax, Pmax: Math.max(...path.map((s) => s.P), r.start.P) * 1.1,
  };
}

/** Thickness of each lot as drawn, m (the lots sum to DRAW.weightTotal; none thinner than 6 mm). */
export function lotThickness(plan: PistonPlan): number[] {
  return plan.thickness.map((f) => Math.max(0.006, f * DRAW.weightTotal));
}

export interface ReadoutRow { label: string; value: string }
export const fmt = (n: number, d = 4): string => (Number.isFinite(n) ? String(Number(n.toPrecision(d))) : "—");

/** The numbers of one resting state as the readout card prints them. */
export function readout(s: PistonSceneState): ReadoutRow[] {
  return [
    { label: "T", value: `${fmt(s.T, 5)} K` },
    { label: "P", value: `${fmt(s.P / 1e5)} bar` },
    { label: "V", value: `${fmt(s.v * 1000)} L/mol` },
    { label: "W received", value: `${fmt(s.work, 5)} J/mol` },
    { label: "S generated", value: `${fmt(s.sgen, 4)} J/(mol K)` },
  ];
}

export type PickId = "gas" | "gauge" | "thermometer" | "piston";
export function pickNote(id: PickId): string {
  switch (id) {
    case "gas": return "The gas: its tint is the engine's temperature (Augmented); nitrogen itself is colourless (Real glass).";
    case "gauge": return "Gauge: the needle reads the engine's pressure of the resting state, linear 0 to 12 bar.";
    case "thermometer": return "Thermometer: the column reads the engine's temperature of the resting state, 200 to 1200 K.";
    case "piston": return "Piston height is the engine's molar volume times a drawing scale; the weights' thickness follows each lot's pressure step.";
  }
}
