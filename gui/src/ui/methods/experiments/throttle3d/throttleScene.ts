// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The numbers the glass valve is drawn from (C679 L4): a PURE mapping from
 *  the state ThrottleBench already holds.  ENGINE: the upstream and the
 *  downstream temperature of the valve (flashSpec by pressure and enthalpy),
 *  the upstream pressure of the case, the outlet temperature of the
 *  reversible piston from its own pressure.  ILLUSTRATIVE: the scales of
 *  the gauges and the thermometers, the tint ramp, the size of the piston
 *  (its volume is not computed here and is drawn at one fixed height).
 */
import { chooseView } from "../../../glassLab/webglProbe.js";
import { rampPosition } from "../../../../case/glassColumn.js";
import type { PistonRow, ValveRow } from "../throttleModel.js";

export { chooseView };

/** The state record the kit tweens: numbers only. */
export type ThrottleSceneState = {
  /** K, Pa upstream of the valve */
  Tin: number; Pin: number;
  /** K, Pa downstream of the valve (the engine's outlet state) */
  Tout: number; Pout: number;
  /** K, outlet of the reversible piston, and Pa, its own starting pressure; meaningful where hasPiston is 1 */
  Tpis: number; Ppis: number; hasPiston: number;
};

export const T_SCALE = { lo: 100, hi: 350 } as const;
export const P_HIGH_MAX = 250e5;
export const P_LOW_MAX = 2e5;
export const GAUGE_ARC = { from: -0.75 * Math.PI, to: 0.75 * Math.PI } as const;
/** Geometry, metres, bench at y = 0: the tube lies along x at height axisY. */
export const THROTTLE_DRAW = { ri: 0.027, wall: 0.008, half: 0.34, axisY: 0.12, valveHalf: 0.02, pistonX: 0.62, pistonH: 0.2 } as const;

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** Needle angle (rad, clockwise from 12 o'clock) of a pressure on a dial that ends at `max` (Pa). */
export const gaugeAngle = (P: number, max: number): number => GAUGE_ARC.from + (GAUGE_ARC.to - GAUGE_ARC.from) * clamp01(P / max);
export const thermoFraction = (T: number): number => clamp01((T - T_SCALE.lo) / (T_SCALE.hi - T_SCALE.lo));
export const tintPosition = (T: number): number => rampPosition(T, T_SCALE.lo, T_SCALE.hi);

/** The scene state of an engine valve row (and of the reversible piston when the run has it). */
export function sceneState(v: ValveRow, piston: PistonRow | null, pOutBar: number): ThrottleSceneState {
  return {
    Tin: v.Tin, Pin: v.bar * 1e5, Tout: v.Tout, Pout: pOutBar * 1e5,
    Tpis: piston ? piston.Tout : v.Tin, Ppis: (piston ? piston.bar : v.bar) * 1e5, hasPiston: piston ? 1 : 0,
  };
}

export interface ReadoutRow { label: string; value: string }
const fmt = (n: number, d = 4): string => (Number.isFinite(n) ? String(Number(n.toPrecision(d))) : "—");
export function readout(s: ThrottleSceneState): ReadoutRow[] {
  const rows: ReadoutRow[] = [
    { label: "upstream", value: `${fmt(s.Tin, 5)} K, ${fmt(s.Pin / 1e5)} bar` },
    { label: "downstream, valve", value: `${fmt(s.Tout, 5)} K, ${fmt(s.Pout / 1e5)} bar` },
  ];
  if (s.hasPiston > 0.5) rows.push({ label: "reversible piston, outlet", value: `${fmt(s.Tpis, 5)} K, from ${fmt(s.Ppis / 1e5)} bar` });
  return rows;
}
