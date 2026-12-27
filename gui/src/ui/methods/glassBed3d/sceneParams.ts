// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The mapping of the glass-bed model (case/glassBed.ts) to the numbers the 3D
 *  scene draws (C705 A2, design sections 3 and 4).  Pure: no three.js.
 *
 *  ONE HOME.  Every number an instrument shows is read from `GlassBedRun`
 *  (glassBed.ts): the differential pressure, the two absolute pressures, the
 *  outlet CO2 fraction at the instant, the breakthrough marks.  This file
 *  FORMATS them; it computes nothing physical.  What it adds is geometry
 *  (the drawn bore, wall, bed length: case inputs held to the dictionary by a
 *  test) and the drawing choice (instances or skin).
 *
 *  ILLUSTRATIVE, drawn and not computed: the colour of the adsorbent, the
 *  arrangement of the particles, the float height of the rotameter, the
 *  tubing, the lab.
 */
import {
  GLASS_BED_LENGTH_M, alongBed, chartMarks, fmtKPa, fmtMillimetres, fmtPa, fmtPercent, fmtSeconds, instantAt, massTransferZone, profileAt,
  stoichiometricFront, type GlassBedProfile, type GlassBedRun, type MassTransferZone, type PackingPreset,
} from "../../../case/glassBed.js";
import { rampRgb, type Rgb } from "../../glassLab/colourRamp.js";
import { packingDrawing, visibleWallCount, type PackingDrawing } from "../../glassLab/instances.js";

/** Drawn geometry, metres.  Bore 50 mm and wall 3.5 mm are the apparatus; the bed length is
 *  the case's `L` (glassBed.ts holds it to the dictionary). */
export const BED = {
  boreD: 0.05, wall: 0.0035, L: GLASS_BED_LENGTH_M,
  /** bed foot above the bench (the sintered support), m */
  y0: 0.3,
  /** headspace above and below the bed inside the glass, m */
  headAbove: 0.07, headBelow: 0.04,
} as const;

/** Superficial velocity of the case (flowsheetDict `u 0.05 m/s`): a case input shown on the
 *  rotameter, held equal to the dictionary by tests/glassBedTool.test.ts. */
export const FEED_U_M_S = 0.05;
/** Cross-section of the case (flowsheetDict `area 0.0019635 m2` = pi 0.025^2, the drawn 50 mm bore). */
export const FEED_AREA_M2 = 0.0019635;
/** Page arithmetic on two case inputs: the volumetric feed, L/min, u x area. */
export const feedFlow_Lmin = (u: number): number => u * FEED_AREA_M2 * 60000;
/** The knob's maximum (design section 4): the float's full scale.  ILLUSTRATIVE scale. */
export const FEED_U_MAX_M_S = 0.15;

/** The extrudate is DRAWN as its cylinder 1.6 x 3.2 mm (the engine sees the equivalent sphere). */
export const EXTRUDATE_DRAWN_MM = { d: 1.6, l: 3.2 } as const;

/** The flat numeric state the kit tweens. */
export interface BedState extends Record<string, number> {
  t_s: number; yOut: number; cOverCin: number; loaded: number;
  dP_Pa: number; pIn_Pa: number; pOut_Pa: number; u: number;
  /** the picked height, m from the inlet; -1 while none is picked */
  zPick: number;
}

/** The state at a cursor.  `t_s` omitted: the last engine instant (the cursor of the page is slice A3). */
export function stateFromRun(run: GlassBedRun, t_s?: number, zPick: number | null = null): BedState {
  const last = run.instants[run.instants.length - 1]!;
  const it = instantAt(run, t_s ?? last.t_s);
  return {
    t_s: it.t_s, yOut: it.yOut, cOverCin: it.cOverCin, loaded: it.loadedFraction,
    dP_Pa: it.pressureDrop_Pa, pIn_Pa: run.readout.pInletCell_Pa, pOut_Pa: run.readout.pOut_Pa, u: run.feed.u_m_s, zPick: zPick ?? -1,
  };
}

/** The strings of the instruments, from the state alone. */
export interface InstrumentTexts {
  dP: string; dPNote: string; pIn: string; pOut: string; analyser: string; rotameter: string; time: string; loaded: string;
}

export const DP_NOTE = "measured from the first cell center, half a cell short";

export function instrumentTexts(s: BedState): InstrumentTexts {
  return {
    dP: fmtPa(s.dP_Pa),
    dPNote: DP_NOTE,
    pIn: fmtKPa(s.pIn_Pa),
    pOut: fmtKPa(s.pOut_Pa),
    analyser: `${(100 * s.yOut).toFixed(2)} % CO2`,
    rotameter: `u ${s.u.toFixed(3)} m/s  ${feedFlow_Lmin(s.u).toFixed(2)} L/min`,
    time: `t ${fmtSeconds(s.t_s)}`,
    loaded: fmtPercent(s.loaded),
  };
}

/** Float height of the rotameter, 0 to 1 of its scale.  ILLUSTRATIVE. */
export function floatPosition(u: number): number {
  return Math.min(1, Math.max(0, u / FEED_U_MAX_M_S));
}

/** The chart recorder's curve up to the cursor, and the engine's four marks. */
export function recorderCurve(run: GlassBedRun, t_s?: number): Array<[number, number]> {
  const last = run.instants[run.instants.length - 1]!.t_s;
  const end = t_s ?? last;
  const pts = run.instants.filter((i) => i.t_s <= end).map((i) => [i.t_s, i.cOverCin] as [number, number]);
  // the pen is at the cursor: the engine's interpolation between the two neighbouring instants
  if (end < last && pts.length > 0 && pts[pts.length - 1]![0] < end) pts.push([end, instantAt(run, end).cOverCin]);
  return pts;
}
export const recorderMarks = chartMarks;

/** What is drawn for a packing on a tier: the half layer's count and the way (instances or skin). */
export function bedDrawing(p: PackingPreset, cap: number): PackingDrawing {
  // the count follows the engine's particle (the extrudate's equivalent sphere, 2.31 mm), the
  // shape drawn is the cylinder: one footprint, as the design's 8 500 for the extrudates
  const d = p.dParticle_mm;
  const n = visibleWallCount(BED.boreD, BED.L, d / 1000);
  return packingDrawing(n, cap, d);
}

/** The card's lines for a packing (what is the engine's, what is drawn). */
export function packingNotes(p: PackingPreset, drawing: PackingDrawing): string[] {
  const out: string[] = [];
  out.push(drawing.kind === "skin" ? `Wall layer shown as a surface: ${drawing.reason}.`
    : `Wall layer: ${drawing.count} particles drawn, true size.`);
  if (p.id === "extrudates13X")
    out.push("Drawn as cylinders 1.6 x 3.2 mm; the engine integrates the equivalent sphere "
      + `(${p.dParticle_mm} mm, sphericity ${p.sphericity}).`);
  out.push("Only the layer against the glass is drawn; the arrangement of the particles is illustrative.");
  return out;
}

/** Illustrative material colour per packing (not a property of the adsorbent). */
export function packingColour(p: PackingPreset): number {
  if (p.adsorbent.startsWith("activatedCarbon")) return 0x1c1c1e;
  if (p.adsorbent.startsWith("zeolite5A")) return 0xd9d2c4;
  return 0xe2cfa6;
}

export const BANNER = "The engine integrated this bed in time.  The picture replays its 120 instants and interpolates between two of them.";
export const REAL_GLASS_NOTE = "This adsorbent does not change color as it loads.  What moves in the picture is the instruments.";
/** Narrow viewport: the card goes below the canvas under this width, px. */
export const NARROW_PX = 600;
/** Said in the augmented and schematic modes when the run carries no profile (an engine older than C706). */
export const NO_PROFILE_NOTE = "This build of the engine gives no profile along the bed, so the particles keep their own color and no zone is drawn.";
export const AUGMENTED_NOTE = "Augmented: each particle has the color of its loading, q/q*, at its height and at this instant.  A real 13X, 5A or carbon bed shows none of this.";
export const SCHEMATIC_NOTE = "Schematic: the bed in section, and beside it the gas and the solid against the same height.";

// ---- The profile in the picture (C705 A4) ----------------------------------

/** Height in the scene, m above the bench, of a point z m from the gas inlet (the inlet is the top). */
export const yOfZ = (z: number): number => BED.y0 + BED.L - z;
/** ... and back, kept inside the bed: the height a reader picks. */
export const zOfY = (y: number): number => Math.min(BED.L, Math.max(0, BED.y0 + BED.L - y));

/** The one color of a loading: a particle, the legend and the section of the schematic all ask here. */
export const loadingColour = (qOverQfeed: number): Rgb => rampRgb(qOverQfeed);
export const cssColour = (c: Rgb): string => `#${c.map((v) => Math.round(255 * v).toString(16).padStart(2, "0")).join("")}`;
/** The legend's bar, 0 to 1, from the same function. */
export const loadingGradient = (n = 20): string =>
  `linear-gradient(to right, ${Array.from({ length: n + 1 }, (_, i) => `${cssColour(loadingColour(i / n))} ${(100 * i) / n}%`).join(", ")})`;

/** The color of a particle whose center is y m above the bench, with this profile. */
export const particleColour = (p: GlassBedProfile, y: number): Rgb => loadingColour(alongBed(p.z_m, p.qOverQfeed, zOfY(y)));

/** Everything the two modes draw at a cursor; null without a profile. */
export interface BedOverlay { profile: GlassBedProfile; zone: MassTransferZone; front_m: number | null }
export function overlayAt(run: GlassBedRun, t_s: number): BedOverlay | null {
  const profile = profileAt(run, t_s);
  return profile && { profile, zone: massTransferZone(profile), front_m: stoichiometricFront(run, t_s) };
}

const mm = fmtMillimetres;
/** The zone in words, for the card, the schematic and the label in the scene. */
export function zoneTexts(o: BedOverlay): { label: string; line: string; front: string } {
  const { trailing: a, leading: b, length_m } = o.zone;
  const front = o.front_m === null ? "Stoichiometric front: it has left the bed." : `Stoichiometric front: ${mm(o.front_m)} from the inlet.`;
  if (length_m !== null)
    return { label: `zone ${mm(length_m)}`, front, line: `Mass-transfer zone: from ${mm(a.z_m!)} to ${mm(b.z_m!)} from the inlet, ${mm(length_m)} long.` };
  if (b.where === "ahead") return { label: "", front, line: "Mass-transfer zone: no CO2 in the bed yet." };
  const lead = b.z_m !== null ? `the leading edge is ${mm(b.z_m)} from the inlet` : "the leading edge has reached the outlet";
  if (a.where === "ahead") return { label: "zone forming", front, line: `Mass-transfer zone: ${lead}; the gas has not reached 95 % of the feed at the top yet.` };
  if (a.z_m !== null) return { label: "zone leaving", front, line: `Mass-transfer zone: ${lead}; the trailing edge is ${mm(a.z_m)} from the inlet.` };
  return { label: "", front, line: "Mass-transfer zone: it has left the bed; the whole bed is loaded." };
}

// ---- Two columns in one scene (C705 A3) -----------------------------------

/** Spacing of the second column from the first, m (the displays and the rotameter of one fit between). */
export const PAIR_GAP_M = 0.62;

/** The state of a pair: the two beds' states under one clock, keys prefixed a_ and b_. */
export function pairState(a: BedState, b: BedState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of Object.keys(a)) { out[`a_${k}`] = a[k]!; out[`b_${k}`] = b[k]!; }
  return out;
}
/** One bed's state out of a pair's. */
export function unpair(s: Record<string, number>, w: "a" | "b"): BedState {
  const out: Record<string, number> = {};
  for (const k of Object.keys(s)) if (k.startsWith(`${w}_`)) out[k.slice(2)] = s[k]!;
  return out as BedState;
}
/** The pair's state at one clock: both beds read at the same cursor. */
export function pairStateFromRuns(a: GlassBedRun, b: GlassBedRun, t_s?: number, zPick: number | null = null): Record<string, number> {
  return pairState(stateFromRun(a, t_s, zPick), stateFromRun(b, t_s, zPick));
}
/** The pair's bounding box, m: both columns, their displays, the recorder and the labels (x, y). */
export const PAIR_BOX = { x0: -0.08, x1: PAIR_GAP_M + 0.5, y0: 0.02, y1: BED.y0 + BED.L + 0.36 } as const;
/** Canvas height on a narrow screen: proportional to the box, so the two columns fill the width. */
export function pairHeight(widthPx: number, narrow: boolean): number {
  if (!narrow) return 520;
  const box = PAIR_BOX;
  return Math.round(Math.max(1, widthPx) * (box.y1 - box.y0) / (box.x1 - box.x0));
}
/** Camera of the pair, framed by the box for a canvas of aspect `aspect` (the kit stands back by
 *  max(1, 0.85 / aspect), mountGlassLab placeCamera, so the distance is divided by that factor). */
export function pairCamera(narrow: boolean, aspect = 1.67) {
  const box = PAIR_BOX, fov = 24, th = Math.tan((fov / 2) * Math.PI / 180);
  const wBox = box.x1 - box.x0, hBox = box.y1 - box.y0;
  const fit = Math.max(hBox / (2 * th), wBox / (2 * th * aspect)) * 1.1;
  const z = narrow ? fit / Math.max(1, 0.85 / aspect) : 3.5;
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2;
  return { position: [cx + 0.03, cy + 0.02, z] as [number, number, number], target: [cx, cy, 0] as [number, number, number], fov, far: 30 };
}
export const PAIR_LIGHT = {
  position: [-0.9, 1.9, 1.9] as [number, number, number], target: [0.5, 0.5, 0] as [number, number, number], extent: 1.3,
};
