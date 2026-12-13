// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The mapping of the column model (case/glassColumn.ts, ColumnScene3d) to the
 *  numbers the 3D scene draws (C672 G4).  Pure: no three.js.  Every number
 *  here is the engine's, the page's balance on the engine's x, y, D, B (marked
 *  "page"), or an ILLUSTRATIVE drawing choice named as such.
 *
 *  DRAWING SCALE.  The model carries the DECLARED geometry of its case
 *  (column35: 0.50 m spacing, 50 mm weir, 1.35 m bore).  The scene draws a
 *  pilot glass column of 0.18 m bore at a plate spacing of DRAW.spacing; every
 *  length taken from the model (weir, backup) is a FRACTION of the declared
 *  spacing, carried over as the same fraction of the drawn spacing.  The
 *  pilot case itself (column36) is slice G2.
 */
import type { ColumnScene3d, Plate3d } from "../../../case/glassColumn.js";

export const DRAW = {
  /** inner radius of the column, m (0.18 m bore) */
  ri: 0.09, wall: 0.005, spacing: 0.3, plateT: 0.004, holeR: 0.0025, holePitch: 0.016,
  /** downcomer area as a fraction of the column area, drawn when the case declares none */
  downcomerFraction: 0.12,
  /** deck of the lowest plate above the bench, m */
  y0: 0.46,
  /** apron bottom clearance above the plate below, m */
  clearance: 0.02,
} as const;

/** x of the chord of a circular segment of radius r whose area is `frac` of the circle's. */
export function chordForAreaFraction(r: number, frac: number): number {
  const area = (d: number) => r * r * Math.acos(d / r) - d * Math.sqrt(Math.max(0, r * r - d * d));
  const target = frac * Math.PI * r * r;
  let lo = 0, hi = r;
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (area(mid) > target) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

export interface ColumnLayout {
  nPlates: number;
  spacing: number;
  /** drawn weir height, m; null when the case declares no hydraulics (no liquid is drawn) */
  weir: number | null;
  chord: number;
  /** deck height of plate j (1-based) above the bench, m */
  y: number[];
  /** the side of plate j's downcomer: +1 right, -1 left (alternating, plate 1 on the right) */
  side: (1 | -1)[];
  /** drawn length per declared metre */
  scale: number;
}

export function columnLayout(scene: ColumnScene3d): ColumnLayout {
  const nPlates = scene.plates.filter((p) => !p.isReboiler).length;
  const declared = scene.geometry.traySpacing_m;
  const scale = declared ? DRAW.spacing / declared : 1;
  const weir = scene.geometry.weirHeight_m !== null && declared ? scene.geometry.weirHeight_m * scale : null;
  const y: number[] = [], side: (1 | -1)[] = [];
  for (let j = 1; j <= nPlates; j++) { y.push(DRAW.y0 + (nPlates - j) * DRAW.spacing); side.push(j % 2 === 1 ? 1 : -1); }
  return { nPlates, spacing: DRAW.spacing, weir, chord: chordForAreaFraction(DRAW.ri, DRAW.downcomerFraction), y, side, scale };
}

/** A changed recipe (not a changed number) rebuilds the scene: the key of the structure. */
export function layoutKey(scene: ColumnScene3d): string {
  const l = columnLayout(scene);
  return `${l.nPlates}|${l.weir ?? "none"}|${scene.plates.map((p) => (p.isFeed ? 1 : 0)).join("")}`;
}

/** Width of an arrow proportional to a flow: maxWidth at the largest flow, zero at none or at a pinch (null). */
export function arrowWidth(flow: number | null, maxFlow: number, maxWidth: number): number {
  if (flow === null || !(maxFlow > 0) || !Number.isFinite(flow)) return 0;
  return maxWidth * Math.max(0, flow) / maxFlow;
}

/** Strongly typed numeric state of the scene (the kit tweens a flat numeric record). */
export interface ColumnGlobals {
  QR: number; QC: number; TTop: number; TBot: number; reflux: number; boilup: number; D: number; B: number; Lmax: number; Vmax: number;
}
export type ColumnState = Record<string, number> & ColumnGlobals;

/** A per-stage entry of the state; absent reads as 0. */
export const at = (s: Record<string, number>, k: string): number => s[k] ?? 0;

export const K = {
  x: (j: number) => `x${j}`, y: (j: number) => `y${j}`, T: (j: number) => `T${j}`,
  L: (j: number) => `L${j}`, V: (j: number) => `V${j}`,
  froth: (j: number) => `fi${j}`, frothH: (j: number) => `fh${j}`, backup: (j: number) => `bk${j}`, flood: (j: number) => `fl${j}`,
} as const;

/** The flat state of a model.  A null (pinch, no hydraulics) becomes 0: no arrow, no bubbles. */
export function stateFromScene(scene: ColumnScene3d): ColumnState {
  const s = {
    QR: scene.reboiler.duty_kW, QC: scene.condenser.duty_kW, TTop: scene.condenser.T_top, TBot: scene.reboiler.T_bottom,
    reflux: scene.reflux_kmolh, boilup: scene.boilup_kmolh, D: scene.distillate_kmolh, B: scene.bottoms_kmolh,
    Lmax: maxOf(scene.plates.map((p) => p.downcomerFlow_kmolh)), Vmax: maxOf(scene.plates.map((p) => p.vapourFlow_kmolh)),
  } as ColumnState;
  for (const p of scene.plates) {
    const j = p.stage;
    s[K.x(j)] = p.xLight; s[K.y(j)] = p.yLight; s[K.T(j)] = p.T;
    s[K.L(j)] = p.downcomerFlow_kmolh ?? 0; s[K.V(j)] = p.vapourFlow_kmolh ?? 0;
    s[K.froth(j)] = p.frothIntensity ?? 0; s[K.frothH(j)] = p.frothHeightFraction ?? 0;
    s[K.backup(j)] = p.downcomerBackupFraction ?? 0; s[K.flood(j)] = p.flooded ? 1 : 0;
  }
  return s;
}

function maxOf(xs: (number | null)[]): number {
  return Math.max(0, ...xs.filter((v): v is number => v !== null && Number.isFinite(v)));
}

export const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

/** What the pick card shows for plate j: the model's numbers, each with its origin. */
export interface PickCard { title: string; rows: Array<{ label: string; value: string; origin: "engine" | "page" }>; note?: string }

export function pickCard(scene: ColumnScene3d, stage: number): PickCard | null {
  const p: Plate3d | undefined = scene.plates.find((q) => q.stage === stage);
  if (!p) return null;
  const k = scene.lightKey, origin = scene.trafficOrigin ?? "page";
  const fl = (v: number | null) => (v === null ? "no traffic (pinch or not derivable)" : `${v.toFixed(2)} kmol/h`);
  return {
    title: p.isReboiler ? `Stage ${p.stage}: reboiler` : `Stage ${p.stage}${p.isFeed ? " (feed)" : ""}`,
    rows: [
      { label: "T", value: `${p.T.toFixed(2)} K`, origin: "engine" },
      { label: `x ${k}`, value: p.xLight.toFixed(4), origin: "engine" },
      { label: `y ${k}`, value: p.yLight.toFixed(4), origin: "engine" },
      { label: "L leaving", value: fl(p.downcomerFlow_kmolh), origin },
      { label: "V leaving", value: fl(p.vapourFlow_kmolh), origin },
    ],
    note: origin === "page" ? "L and V: balance on the engine's x, y, D, B (page)" : undefined,
  };
}

/** The schematic's label of one stage. */
export function plateLabel(p: Plate3d): string {
  return `${p.stage}   ${p.T.toFixed(1)} K   x ${p.xLight.toFixed(3)}`;
}
