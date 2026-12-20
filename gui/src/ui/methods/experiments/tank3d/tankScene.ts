// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The numbers the glass sealed tank is drawn from (C679, the sealed tank): the
 *  engine's resting state, the scales of the gauge and the thermometer, the
 *  liquid height.  ENGINE: T, p and the liquid volume fraction of a state of
 *  tankModel.ts (the level is the page's lever rule on engine rows).
 *  ILLUSTRATIVE: the drawing scale and the motion between two rests.
 */
import { rampPosition } from "../../../../case/glassColumn.js";
import type { TankState } from "../tankModel.js";

/** The state record the kit tweens: numbers only. */
export type TankSceneState = {
  /** K, Pa */
  T: number; P: number;
  /** liquid volume fraction; -1 where no meniscus exists (one phase of a critical or supercritical fluid) */
  level: number;
  /** 1 when the contents are one phase and the glass is filled by it (drawn without a meniscus) */
  single: number;
};

export const T_SCALE = { lo: 350, hi: 800 } as const;
export const P_GAUGE_MAX = 25e6;
export const GAUGE_ARC = { from: -0.75 * Math.PI, to: 0.75 * Math.PI } as const;
/** Geometry, metres, bench at y = 0. */
export const TANK_DRAW = { ri: 0.04, wall: 0.009, baseY: 0.01, floorY: 0.024, height: 0.2 } as const;

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

export function gaugeAngle(P: number): number {
  return GAUGE_ARC.from + (GAUGE_ARC.to - GAUGE_ARC.from) * clamp01(P / P_GAUGE_MAX);
}
export const thermoFraction = (T: number): number => clamp01((T - T_SCALE.lo) / (T_SCALE.hi - T_SCALE.lo));
export const tintPosition = (T: number): number => rampPosition(T, T_SCALE.lo, T_SCALE.hi);

/** Height of the liquid column, m; the whole glass when the contents are one liquid, none when one vapour. */
export function liquidHeight(level: number): number {
  return TANK_DRAW.height * clamp01(level < 0 ? 0 : level);
}

/** The scene state of an engine state of the tank. */
export function sceneState(s: TankState): TankSceneState {
  const single = s.phase === "two-phase" ? 0 : 1;
  return { T: s.T, P: s.p, level: s.level === null ? -1 : s.level, single };
}

export interface ReadoutRow { label: string; value: string }
const fmt = (n: number, d = 4): string => (Number.isFinite(n) ? String(Number(n.toPrecision(d))) : "—");
export function readout(s: TankSceneState): ReadoutRow[] {
  return [
    { label: "T", value: `${fmt(s.T, 5)} K` },
    { label: "P", value: `${fmt(s.P / 1e6)} MPa` },
    { label: "liquid level", value: s.level < 0 ? "no meniscus" : `${fmt(s.level * 100, 3)} % of the height` },
  ];
}
