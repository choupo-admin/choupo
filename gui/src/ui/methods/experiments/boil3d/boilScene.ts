// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The numbers the glass boiling charge is drawn from (C679 L5): a PURE
 *  mapping from the state BoilBench already holds.  ENGINE: T, the vapour
 *  fraction (moles of vapour per mole of charge) and the benzene fraction of
 *  each phase of a row of boilModel.ts.  ILLUSTRATIVE (a schematic, said so in
 *  the caption): the heights of the liquid and of the vapour follow the
 *  vapour fraction and are NOT to scale (a mole of vapour fills about three
 *  hundred times the volume of a mole of liquid), the bubbles, the scales.
 */
import { chooseView } from "../../../glassLab/webglProbe.js";
import { rampPosition } from "../../../../case/glassColumn.js";
import type { BoilRow } from "../boilModel.js";

export { chooseView };

/** The state record the kit tweens: numbers only. */
export type BoilSceneState = {
  /** K */ T: number;
  /** vapour fraction, mol/mol */ V: number;
  /** benzene fractions of the liquid and the vapour (the charge's where that phase is absent) */ x: number; y: number;
  /** overall benzene fraction */ z: number;
};

export const T_SCALE = { lo: 300, hi: 440 } as const;
/** Geometry, metres, bench at y = 0 (schematic heights, see the header). */
export const BOIL_DRAW = { ri: 0.04, wall: 0.009, plateH: 0.03, floorY: 0.045, height: 0.24, liqMax: 0.08, vapMax: 0.11, headspace: 0.005, pistonH: 0.012 } as const;

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);
export const thermoFraction = (T: number): number => clamp01((T - T_SCALE.lo) / (T_SCALE.hi - T_SCALE.lo));
export const tintPosition = (c: number): number => rampPosition(c, 0, 1);

/** Height of the liquid body: all of liqMax for a liquid charge, none for a vapour one. */
export const liquidHeight = (V: number): number => BOIL_DRAW.liqMax * (1 - clamp01(V));
/** Height of the vapour body under the piston: the headspace when none, vapMax when all vapour. */
export const vapourHeight = (V: number): number => BOIL_DRAW.headspace + (BOIL_DRAW.vapMax - BOIL_DRAW.headspace) * clamp01(V);
/** Underside of the piston, m above the floor of the glass: it rises with the vapour fraction. */
export const pistonRise = (V: number): number => liquidHeight(V) + vapourHeight(V);
/** Share of the bubble pool drawn: none in a single phase, some from the first bubble on. */
export function bubbleActivity(V: number): number {
  if (!Number.isFinite(V) || V <= 0 || V >= 1) return 0;
  return 0.3 + 0.7 * Math.sin(Math.PI * V);
}

/** The scene state of an engine row. */
export function sceneState(r: BoilRow): BoilSceneState {
  return { T: r.T, V: r.V, x: r.x ?? r.z, y: r.y ?? r.z, z: r.z };
}

export interface ReadoutRow { label: string; value: string }
const fmt = (n: number, d = 4): string => (Number.isFinite(n) ? String(Number(n.toPrecision(d))) : "—");
export function readout(s: BoilSceneState): ReadoutRow[] {
  const liq = s.V < 1, vap = s.V > 0;
  return [
    { label: "T", value: `${fmt(s.T, 5)} K` },
    { label: "vapour fraction", value: fmt(s.V) },
    { label: "x (benzene, liquid)", value: liq ? fmt(s.x) : "no liquid" },
    { label: "y (benzene, vapour)", value: vap ? fmt(s.y) : "no vapour" },
  ];
}
