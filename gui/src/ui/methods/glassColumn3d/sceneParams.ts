// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The mapping of the column model (case/glassColumn.ts, ColumnScene3d) to the
 *  numbers the 3D scene draws (C672 G4).  Pure: no three.js.  Every number
 *  here is the engine's, the page's balance on the engine's x, y, D, B (marked
 *  "page"), or an ILLUSTRATIVE drawing choice named as such.
 *
 *  DRAWING SCALE.  The model carries the DECLARED geometry of its case
 *  (column35: 0.50 m spacing, 50 mm weir, 1.35 m bore).  The scene draws every
 *  shell 0.18 m wide, and ONE scale (drawn bore over declared bore) sets the
 *  plate spacing, the weir and the downcomer level with it: the pilot stands at
 *  1 to 1, the industrial column at 1 to 7.5 with its own proportions (it was
 *  drawn 0.18 m wide at the pilot's spacing until C672 (2): a thread 20 px wide
 *  in the whole view).  A case with no declared bore keeps DRAW.spacing.
 *  The small parts that carry no declared length (joints, bubbles, clearances)
 *  shrink with the spacing (`fine`); the head and the flask are glassware.
 */
import { flowText, type ColumnScene3d, type Plate3d } from "../../../case/glassColumn.js";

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
  /** drawn spacing over the pilot's: the factor of every small part between two plates (1 for the pilot) */
  fine: number;
  /** heights above the top plate, m: the end of the shell, the end of the cone (the condenser's foot), the condenser's
   *  top, the return of the reflux.  Glassware, shorter over a column of closely drawn plates. */
  head: { shell: number; cone: number; top: number; reflux: number };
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
  const declared = scene.geometry.traySpacing_m, bore = scene.geometry.diameter_m;
  const scale = bore ? 2 * DRAW.ri / bore : declared ? DRAW.spacing / declared : 1;
  const spacing = declared ? declared * scale : DRAW.spacing, fine = spacing / DRAW.spacing;
  const head = fine < 0.5 ? { shell: 0.12, cone: 0.18, top: 0.44, reflux: 0.06 } : { shell: 0.2, cone: 0.27, top: 0.77, reflux: 0.1 };
  const weir = scene.geometry.weirHeight_m !== null && declared ? scene.geometry.weirHeight_m * scale : null;
  const y: number[] = [], side: (1 | -1)[] = [];
  for (let j = 1; j <= nPlates; j++) { y.push(DRAW.y0 + (nPlates - j) * spacing); side.push(j % 2 === 1 ? 1 : -1); }
  return { nPlates, spacing, fine, head, weir, chord: chordForAreaFraction(DRAW.ri, DRAW.downcomerFraction), y, side, scale };
}

/** A changed recipe (not a changed number) rebuilds the scene: the key of the structure. */
export function layoutKey(scene: ColumnScene3d): string {
  const l = columnLayout(scene);
  return `${scene.totalReflux ? "total|" : ""}${l.nPlates}|${l.spacing.toFixed(4)}|${l.weir ?? "none"}|${scene.plates.map((p) => (p.isFeed ? 1 : 0)).join("")}`;
}

/** Width of an arrow proportional to a flow: maxWidth at the largest flow, zero at none or at a pinch (null). */
export function arrowWidth(flow: number | null, maxFlow: number, maxWidth: number): number {
  if (flow === null || !(maxFlow > 0) || !Number.isFinite(flow)) return 0;
  return maxWidth * Math.max(0, flow) / maxFlow;
}

/** Strongly typed numeric state of the scene (the kit tweens a flat numeric record). */
export interface ColumnGlobals {
  QR: number; QC: number; TTop: number; TBot: number; reflux: number; boilup: number; D: number; B: number; Lmax: number; Vmax: number;
  /** the run's reflux ratio (engine KPI) and the feed flow (ColumnScene3d.feed_kmolh, with its origin there) */
  R: number; F: number;
}
export type ColumnState = Record<string, number> & ColumnGlobals;

/** A per-stage entry of the state; absent reads as 0. */
export const at = (s: Record<string, number>, k: string): number => s[k] ?? 0;

export const K = {
  x: (j: number) => `x${j}`, y: (j: number) => `y${j}`, T: (j: number) => `T${j}`,
  L: (j: number) => `L${j}`, V: (j: number) => `V${j}`,
  froth: (j: number) => `fi${j}`, frothH: (j: number) => `fh${j}`, backup: (j: number) => `bk${j}`, flood: (j: number) => `fl${j}`,
  /** the engine's flood approach of plate j, unclamped (the froth law reads it above 1) */
  approach: (j: number) => `fa${j}`,
} as const;

/** ILLUSTRATIVE froth law (design C672 3D, section 3.2).  The engine computes no froth height; the picture
 *  draws one as a DECLARED function of the engine's flood approach a of the plate:
 *    fill    = clamp(a, 0, 1)                    share of the free height above the liquid that the froth takes:
 *                                                it rises linearly and touches the plate above at a = 1;
 *    entrain = clamp((a - 1) / entrainSpan, 0, 1)  above 1, the share of the drawn carry-over: of the froth cells,
 *                                                entrainShare * entrain rise as drops through the plate above.
 *  Both constants are drawing choices with no measurement behind them. */
export const FROTH_LAW = { entrainSpan: 0.25, entrainShare: 0.35 } as const;
export function frothLaw(floodApproach: number): { fill: number; entrain: number } {
  const a = Number.isFinite(floodApproach) ? floodApproach : 0;
  return { fill: clamp01(a), entrain: clamp01((a - 1) / FROTH_LAW.entrainSpan) };
}
/** Top of the drawn froth above the deck, m: from the liquid level `lq` to the ceiling (the underside of the
 *  plate above), by the fill of frothLaw.  ILLUSTRATIVE. */
export function frothTop(floodApproach: number, lq: number, ceiling: number): number {
  return lq + frothLaw(floodApproach).fill * Math.max(0, ceiling - lq);
}

/** ILLUSTRATIVE condensate film on the condenser coil (design 3.2, row "condensate film on the coil").  The
 *  engine's condenser duty Q_C sets how much of it is drawn, as u = |Q_C| / ref clamped to [0, 1], with `ref` the
 *  duty drawn as a full film (the case's reference of soundMap.SoundRef.QR_kW: twice the default run's reboiler
 *  duty).  Thickness, number of running beads and their speed are linear in u; the millimetres are drawing choices. */
export const FILM = { min: 0.0006, max: 0.0024, beads: 44, drips: 8, speedMin: 0.012, speedMax: 0.06 } as const;
export interface CondensateFilm { u: number; thickness: number; beads: number; drips: number; speed: number }
export function condensateFilm(QC_kW: number, ref_kW: number): CondensateFilm {
  const q = Number.isFinite(QC_kW) ? Math.abs(QC_kW) : 0;
  const u = ref_kW > 0 ? clamp01(q / ref_kW) : 0;
  if (u === 0) return { u: 0, thickness: 0, beads: 0, drips: 0, speed: 0 };
  return {
    u, thickness: FILM.min + (FILM.max - FILM.min) * u, beads: Math.max(1, Math.round(FILM.beads * u)),
    drips: Math.max(1, Math.round(FILM.drips * u)), speed: FILM.speedMin + (FILM.speedMax - FILM.speedMin) * u,
  };
}

/** The flat state of a model.  A null (pinch, no hydraulics) becomes 0: no arrow, no bubbles. */
export function stateFromScene(scene: ColumnScene3d): ColumnState {
  const s = {
    QR: scene.reboiler.duty_kW, QC: scene.condenser.duty_kW, TTop: scene.condenser.T_top, TBot: scene.reboiler.T_bottom,
    reflux: scene.reflux_kmolh, boilup: scene.boilup_kmolh, D: scene.distillate_kmolh, B: scene.bottoms_kmolh,
    R: Number.isFinite(scene.refluxRatio) ? scene.refluxRatio : 0, F: scene.feed_kmolh,
    Lmax: maxOf(scene.plates.map((p) => p.downcomerFlow_kmolh)), Vmax: maxOf(scene.plates.map((p) => p.vapourFlow_kmolh)),
  } as ColumnState;
  for (const p of scene.plates) {
    const j = p.stage;
    s[K.x(j)] = p.xLight; s[K.y(j)] = p.yLight; s[K.T(j)] = p.T;
    s[K.L(j)] = p.downcomerFlow_kmolh ?? 0; s[K.V(j)] = p.vapourFlow_kmolh ?? 0;
    s[K.froth(j)] = p.frothIntensity ?? 0; s[K.frothH(j)] = p.frothHeightFraction ?? 0;
    s[K.backup(j)] = p.downcomerBackupFraction ?? 0; s[K.flood(j)] = p.flooded ? 1 : 0;
    s[K.approach(j)] = p.floodApproach ?? 0;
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
  const fl = (v: number | null) => (v === null ? "no traffic (pinch or not derivable)" : `${Math.abs(v) >= 1 ? v.toFixed(2) : flowText(v)} kmol/h`);
  const rows: PickCard["rows"] = [
    { label: "T", value: `${p.T.toFixed(2)} K`, origin: "engine" },
    { label: `x ${k}`, value: p.xLight.toFixed(4), origin: "engine" },
    { label: `y ${k}`, value: p.yLight.toFixed(4), origin: "engine" },
    { label: "L leaving", value: fl(p.downcomerFlow_kmolh), origin },
    { label: "V leaving", value: fl(p.vapourFlow_kmolh), origin },
  ];
  // the rating that triggers the drawn froth and sets the downcomer level: the reader sees the engine's numbers
  if (p.floodApproach !== null) rows.push({ label: "flood approach", value: p.floodApproach.toFixed(3), origin: "engine" });
  if (p.EMV !== null) rows.push({ label: "Murphree efficiency", value: p.EMV.toFixed(3), origin: "engine" });
  if (p.dP_Pa !== null) rows.push({ label: "pressure drop", value: `${p.dP_Pa.toFixed(0)} Pa`, origin: "engine" });
  if (p.downcomerBackup_mm !== null) rows.push({ label: "downcomer backup", value: `${p.downcomerBackup_mm.toFixed(1)} mm`, origin: "engine" });
  if (p.weeps !== null) rows.push({ label: "weeping (this tray)", value: p.weeps ? "yes" : "no", origin: "engine" });
  const nTray = scene.plates.filter((q) => !q.isReboiler).length;
  if (scene.weepingStages !== null) rows.push({ label: "trays that weep (column)", value: `${scene.weepingStages} of ${nTray}`, origin: "engine" });
  const notes: string[] = [];
  if (origin === "page") notes.push(scene.totalReflux
    ? "L is the V of the stage below: at total reflux nothing leaves the column, so the two flows of a cut are equal (page)."
    : "L and V: balance on the engine's x, y, D, B (page).");
  if (p.clearLiquid_mm !== null)
    notes.push(p.crestPublished
      ? `Clear liquid ${p.clearLiquid_mm.toFixed(1)} mm: declared weir plus the engine's crest.`
      : `Liquid drawn at the declared weir, ${p.clearLiquid_mm.toFixed(0)} mm; the weir crest is outside the published profile.`);
  if (p.floodApproach !== null) notes.push("Froth height: illustrative, drawn from the flood approach; it reaches the plate above at 1 and drops are carried through it above 1.");
  return {
    title: p.isReboiler ? `Stage ${p.stage}: reboiler` : `Stage ${p.stage}${p.isFeed ? " (feed)" : ""}`,
    rows,
    ...(notes.length ? { note: notes.join(" ") } : {}),
  };
}

/** The stages whose flood approach is at or above 1 (the engine's rating), for the flood note of the view. */
export function floodedStages(scene: ColumnScene3d): number[] {
  return scene.plates.filter((p) => p.flooded === true).map((p) => p.stage);
}

/** The schematic's labels of the flows: ONE format (flowText), the reflux ratio the engine's KPI, the feed
 *  the engine's stream or the page's D + B, said in the label. */
export function flowLabels(scene: ColumnScene3d, s: ColumnGlobals): { R: string; D: string; B: string; F: string } {
  if (scene.totalReflux) return { R: "total reflux: all of it returns", D: "", B: "", F: "" };
  const feedStage = scene.plates.findIndex((p) => p.isFeed) + 1;
  return {
    R: `R  ${s.R.toFixed(2)}`,
    D: `D  ${flowText(s.D)} kmol/h`,
    B: `B  ${flowText(s.B)} kmol/h`,
    F: `F  ${flowText(s.F)} kmol/h${scene.feedOrigin === "page" ? " = D + B (page)" : ""}  (stage ${feedStage})`,
  };
}

/** The schematic's label of one stage. */
export function plateLabel(p: Plate3d): string {
  return `${p.stage}   ${p.T.toFixed(1)} K   x ${p.xLight.toFixed(3)}`;
}
