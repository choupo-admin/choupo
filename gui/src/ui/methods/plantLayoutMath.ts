/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/


/*---------------------------------------------------------------------------*\
  plantLayoutMath -- the arithmetic of the plant-layout chapter, written out
  from the engine's PUBLISHED layout block (items, separation tables, wind,
  findings, pipes, plot), so that each worked example can set the chapter's
  own arithmetic beside the engine's finding for the same pair.

  Nothing here places, routes or judges an item: every function reads the
  extents, positions and declared numbers the engine published and applies
  the relation the chapter derives (the same relation the engine evaluates in
  src/postProcessing/layout/PlantLayout.cpp: clearPlan, pointToFootprint,
  planBearing, wrap180, verticalOverlap).  A disagreement between a row here
  and the engine's finding is shown, never hidden.  React-free, so
  tests/plantLayoutLesson.test.ts can run it on the witness's golden rows.
\*---------------------------------------------------------------------------*/

import type {
  LayoutFinding, LayoutItem, LayoutWind, PlantLayout,
} from "../../adapters/SolverAdapter.js";

/** Items are drawn as plan circles only when they are vertical cylinders. */
export const isCircle = (i: LayoutItem): boolean =>
  i.shape === "cylinder" && i.orientation === "vertical";

/** Distance between the two plan centres [m]. */
export const centreDistance = (a: LayoutItem, b: LayoutItem): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** Clear distance between two plan footprints, edge to edge [m]; negative
 *  when they overlap.  Two circles: centre distance less both radii; two
 *  rectangles: the gap along the axis that separates them, or the corner
 *  distance when both axes separate them; a circle and a rectangle: the
 *  distance from the centre to the nearest point of the rectangle, less the
 *  radius. */
export function edgeDistance(a: LayoutItem, b: LayoutItem): number {
  const ca = isCircle(a), cb = isCircle(b);
  if (ca && cb) return centreDistance(a, b) - 0.5 * a.dx - 0.5 * b.dx;
  if (!ca && !cb) {
    const gx = Math.abs(a.x - b.x) - 0.5 * (a.dx + b.dx);
    const gy = Math.abs(a.y - b.y) - 0.5 * (a.dy + b.dy);
    if (gx > 0 && gy > 0) return Math.hypot(gx, gy);
    if (gx > 0) return gx;
    if (gy > 0) return gy;
    return Math.max(gx, gy);
  }
  const c = ca ? a : b, r = ca ? b : a;
  const px = Math.min(Math.max(c.x, r.x - 0.5 * r.dx), r.x + 0.5 * r.dx);
  const py = Math.min(Math.max(c.y, r.y - 0.5 * r.dy), r.y + 0.5 * r.dy);
  return Math.hypot(c.x - px, c.y - py) - 0.5 * c.dx;
}

/** Plan distance from a point to an item's footprint [m]; zero inside it. */
export function pointToFootprint(px: number, py: number, i: LayoutItem): number {
  if (isCircle(i)) return Math.max(0, Math.hypot(px - i.x, py - i.y) - 0.5 * i.dx);
  const gx = Math.max(0, Math.abs(px - i.x) - 0.5 * i.dx);
  const gy = Math.max(0, Math.abs(py - i.y) - 0.5 * i.dy);
  return Math.hypot(gx, gy);
}

/** Overlap of the height ranges [za, za+ha] and [zb, zb+hb] [m]. */
export const verticalOverlap = (za: number, ha: number, zb: number, hb: number): number =>
  Math.min(za + ha, zb + hb) - Math.max(za, zb);

/** Bearing of the plan vector (vx, vy), clockwise from plan +y, in [0, 360) deg. */
export function planBearing(vx: number, vy: number): number {
  const b = (Math.atan2(vx, vy) * 180) / Math.PI;
  return b < 0 ? b + 360 : b;
}

/** An angle wrapped onto [-180, 180] deg. */
export function wrap180(a: number): number {
  let r = a;
  while (r > 180) r -= 360;
  while (r < -180) r += 360;
  return r;
}

/** The least x of an item standing on the same y as a reference item, to the
 *  east of it, that keeps the declared separation [m].  Edge to edge:
 *  x_ref + (D_ref + D)/2 + s.  Centre to centre: x_ref + s. */
export function leastEastX(
  ref: LayoutItem, item: LayoutItem, s: number, measure: "edgeToEdge" | "centreToCentre",
): number {
  return measure === "edgeToEdge" ? ref.x + 0.5 * ref.dx + 0.5 * item.dx + s : ref.x + s;
}

// ---- separation by kind -----------------------------------------------------------------

export interface SeparationRow {
  a: string; b: string; kindA: string; kindB: string;
  measure: "edgeToEdge" | "centreToCentre";
  /** The distance the table measures, [m]. */
  measured: number;
  required: number;
  short: boolean;
}

const sameKinds = (k1: string, k2: string, a: string, b: string): boolean =>
  (k1 === a && k2 === b) || (k1 === b && k2 === a);

/** Every placed pair whose kinds a separation table names, with the distance
 *  that table measures, tightest first.  The footprints are those the engine
 *  published. */
export function separationRows(layout: PlantLayout): SeparationRow[] {
  const out: SeparationRow[] = [];
  const items = layout.items;
  for (const table of layout.separation) {
    const measure = table.measure === "centreToCentre" ? "centreToCentre" : "edgeToEdge";
    for (let i = 0; i < items.length; i++)
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i]!, b = items[j]!;
        for (const r of table.rules) {
          if (!sameKinds(a.kind, b.kind, r.a, r.b)) continue;
          const measured = measure === "edgeToEdge" ? edgeDistance(a, b) : centreDistance(a, b);
          out.push({ a: a.id, b: b.id, kindA: a.kind, kindB: b.kind, measure, measured,
            required: r.distance, short: measured < r.distance - 1e-6 });
        }
      }
  }
  return out.sort((p, q) => (p.measured - p.required) - (q.measured - q.required));
}

// ---- wind -------------------------------------------------------------------------------

export interface SectorRow {
  release: string; ignition: string;
  distance: number; trueBearing: number; offDownwind: number;
  withinReach: boolean; inSector: boolean; announced: boolean;
}

/** The downwind direction [deg true]: the bearing the wind blows from, plus 180. */
export const downwindBearing = (w: LayoutWind): number => (w.from + 180) % 360;

/** The sector test of every release source against every ignition source:
 *  announced when the centres are within the reach and the true bearing from
 *  release to ignition lies within the half-angle of the downwind direction. */
export function sectorRows(items: readonly LayoutItem[], w: LayoutWind): SectorRow[] {
  const out: SectorRow[] = [];
  for (const rel of items) {
    if (!rel.release) continue;
    for (const ig of items) {
      if (!ig.ignition || ig.id === rel.id) continue;
      const vx = ig.x - rel.x, vy = ig.y - rel.y;
      const distance = Math.hypot(vx, vy);
      const trueBearing = (planBearing(vx, vy) + w.planNorth + 360) % 360;
      const offDownwind = wrap180(trueBearing - downwindBearing(w));
      const withinReach = distance > 1e-6 && distance <= w.reach + 1e-6;
      const inSector = Math.abs(offDownwind) <= w.halfAngle + 1e-9;
      out.push({ release: rel.id, ignition: ig.id, distance, trueBearing, offDownwind,
        withinReach, inSector, announced: withinReach && inSector });
    }
  }
  return out;
}

// ---- zones ------------------------------------------------------------------------------

export interface ZoneRow {
  release: string; zone: number; ignition: string;
  /** Plan distance from the release item's axis to the ignition footprint. */
  axisDistance: number; radius: number;
  heightOverlap: number; inside: boolean;
}

/** Every declared zone envelope against every ignition source. */
export function zoneRows(items: readonly LayoutItem[]): ZoneRow[] {
  const out: ZoneRow[] = [];
  for (const rel of items) {
    if (!rel.release) continue;
    for (const ig of items) {
      if (!ig.ignition || ig.id === rel.id) continue;
      const axisDistance = pointToFootprint(rel.x, rel.y, ig);
      for (const z of rel.release.zones) {
        const heightOverlap = verticalOverlap(rel.z, z.height, ig.z, ig.dz);
        out.push({ release: rel.id, zone: z.zone, ignition: ig.id, axisDistance,
          radius: z.radius, heightOverlap,
          inside: axisDistance < z.radius - 1e-6 && heightOverlap > 1e-6 });
      }
    }
  }
  return out.sort((p, q) => (p.axisDistance - p.radius) - (q.axisDistance - q.radius));
}

// ---- engine findings, read back -----------------------------------------------------------

export const findingsOf = (layout: PlantLayout, kind: string): LayoutFinding[] =>
  layout.findings.filter((f) => f.kind === kind);

/** Does the engine hold a finding of this kind for the unordered pair? */
export const engineHas = (layout: PlantLayout, kind: string, a: string, b: string): boolean =>
  layout.findings.some((f) => f.kind === kind
    && ((f.a === a && f.b.split("#")[0] === b) || (f.a === b && f.b.split("#")[0] === a)));

// ---- pipes and plot ------------------------------------------------------------------------

export interface PipeStats { count: number; total: number; mean: number; longest: { id: string; length: number }[] }

/** The pipe register's lengths: their number, sum, mean and the longest few. */
export function pipeStats(layout: PlantLayout, keep = 3): PipeStats | null {
  const pipes = layout.pipes ?? [];
  if (pipes.length === 0) return null;
  const rows = pipes.map((p) => ({ id: p.id ?? p.stream, length: p.length }))
    .filter((r) => Number.isFinite(r.length));
  const total = rows.reduce((s, r) => s + r.length, 0);
  return { count: rows.length, total, mean: total / rows.length,
    longest: [...rows].sort((p, q) => q.length - p.length).slice(0, keep) };
}
