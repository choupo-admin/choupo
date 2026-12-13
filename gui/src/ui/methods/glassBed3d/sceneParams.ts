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
  GLASS_BED_LENGTH_M, instantAt, chartMarks, type GlassBedRun, type PackingPreset,
} from "../../../case/glassBed.js";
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
}

/** The state at a cursor.  `t_s` omitted: the last engine instant (the time cursor is slice A3). */
export function stateFromRun(run: GlassBedRun, t_s?: number): BedState {
  const last = run.instants[run.instants.length - 1]!;
  const it = instantAt(run, t_s ?? last.t_s);
  return {
    t_s: it.t_s, yOut: it.yOut, cOverCin: it.cOverCin, loaded: it.loadedFraction,
    dP_Pa: it.pressureDrop_Pa, pIn_Pa: run.readout.pInletCell_Pa, pOut_Pa: run.readout.pOut_Pa, u: FEED_U_M_S,
  };
}

/** The strings of the instruments, from the state alone. */
export interface InstrumentTexts {
  dP: string; dPNote: string; pIn: string; pOut: string; analyser: string; rotameter: string; time: string;
}

export const DP_NOTE = "measured from the first cell centre, half a cell short";

export function instrumentTexts(s: BedState): InstrumentTexts {
  return {
    dP: `${s.dP_Pa.toFixed(1)} Pa`,
    dPNote: DP_NOTE,
    pIn: `${(s.pIn_Pa / 1000).toFixed(3)} kPa`,
    pOut: `${(s.pOut_Pa / 1000).toFixed(3)} kPa`,
    analyser: `${(100 * s.yOut).toFixed(2)} % CO2`,
    rotameter: `u ${s.u.toFixed(3)} m/s  ${feedFlow_Lmin(s.u).toFixed(2)} L/min`,
    time: `t ${s.t_s.toFixed(0)} s`,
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
  return run.instants.filter((i) => i.t_s <= end).map((i) => [i.t_s, i.cOverCin] as [number, number]);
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
export const REAL_GLASS_NOTE = "This adsorbent does not change colour as it loads.  What you see moving is the instruments.";
/** Narrow viewport: the card goes below the canvas under this width, px. */
export const NARROW_PX = 600;
export const NOT_YET_NOTE = "Augmented and schematic views of the bed arrive with the next slice; this picture is the real glass in every mode.";
