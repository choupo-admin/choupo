// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The flow arrows of the schematic, as a classroom diagram draws them (C672 G4b).
 *  VAPOUR (orange) always rises through the column's centre line; LIQUID (blue)
 *  always falls in the downcomer of its own plate; the feed enters from the
 *  right at its plate.  One scale for every arrow: shaft width = maxWidth x
 *  flow / max(L, V, F), so a wide arrow is a large flow wherever it stands.
 *  Pure (no three.js): tested.
 */
import type { ColumnLayout, ColumnState } from "./sceneParams.js";
import { arrowWidth, at, DRAW, K } from "./sceneParams.js";
import { verticalArrow } from "./schematicShapes.js";

export interface FlowArrow { kind: "vapour" | "liquid" | "feed"; stage: number; flow: number; width: number; tris: number[]; x: number }

/** Largest shaft, m: the downcomer is only about 0.032 m wide (a 12 % segment), the column 0.18 m. */
export const ARROW_SCALE_MAX = 0.028;

/** Swap x and y of flat triples (a vertical arrow turned into a horizontal one). */
function transpose(tris: number[]): number[] {
  const o: number[] = [];
  for (let i = 0; i < tris.length; i += 9) {       // a mirror flips the winding: swap two corners of each triangle
    const t = tris.slice(i, i + 9);
    o.push(t[1]!, t[0]!, t[2]!, t[7]!, t[6]!, t[8]!, t[4]!, t[3]!, t[5]!);
  }
  return o;
}

export function flowArrows(layout: ColumnLayout, s: ColumnState, feedStage: number, feedFlow: number, yCone: number): FlowArrow[] {
  const f = layout.fine, n = layout.nPlates, yP = layout.y, c = layout.chord, ri = DRAW.ri, weir = layout.weir ?? 0.03;
  const yBot = 0.33, yReb = 0.23;   // just above the sump liquid: the arrow must be as long as its neighbours
  const mf = Math.max(1e-9, s.Lmax, s.Vmax, feedFlow, s.boilup);
  const out: FlowArrow[] = [];
  const dcW = ri - c;
  for (let j = 1; j <= n; j++) {
    const sd = layout.side[j - 1]!, y = yP[j - 1]!;
    const lowY = j < n ? yP[j]! + DRAW.clearance * f : yBot;
    const L = at(s, K.L(j)), w = arrowWidth(L, mf, ARROW_SCALE_MAX);
    const x = sd * (c + ri) / 2;
    const a = verticalArrow(x, y + weir - 0.015 * f, lowY + 0.015 * f, w, dcW * 0.95);
    out.push({ kind: "liquid", stage: j, flow: L, width: w, tris: a.tris, x });
    // vapour LEAVING stage j+1 climbs to plate j; for the last plate it is the reboiler's boil-up
    const V = j < n ? at(s, K.V(j + 1)) : s.boilup;
    const wv = arrowWidth(V, mf, ARROW_SCALE_MAX);
    const yFrom = j < n ? yP[j]! + 0.03 * f : yReb, yTo = y - 0.04 * f;
    out.push({ kind: "vapour", stage: j + 1, flow: V, width: wv, tris: verticalArrow(0, yFrom, yTo, wv).tris, x: 0 });
  }
  const V1 = at(s, K.V(1)), w1 = arrowWidth(V1, mf, ARROW_SCALE_MAX);
  out.push({ kind: "vapour", stage: 1, flow: V1, width: w1, tris: verticalArrow(0, yP[0]! + 0.05 * f, yCone + 0.02, w1).tris, x: 0 });
  const wf = arrowWidth(feedFlow, mf, ARROW_SCALE_MAX), yf = yP[Math.max(0, feedStage - 1)]! + 0.05 * f;
  const fa = verticalArrow(yf, ri + 0.2, ri + 0.005, wf);   // built along x, then turned about the diagonal
  out.push({ kind: "feed", stage: feedStage, flow: feedFlow, width: wf, tris: transpose(fa.tris), x: ri + 0.1 });
  return out;
}
