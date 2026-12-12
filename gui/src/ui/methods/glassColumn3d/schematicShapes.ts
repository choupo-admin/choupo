// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Flat shapes of the schematic mode (C672 G4): triangle lists in the x-y plane
 *  (z = 0), built without three.js so the arrow widths are tested.  A stroke is
 *  a ribbon of the given width (a 1-pixel GL line is not a classroom diagram).
 */

export type Pt = readonly [number, number];

/** Triangles (x, y, z = 0 triples, flat) of a ribbon of `width` along a polyline. */
export function stroke(points: readonly Pt[], width: number, closed = false): number[] {
  const out: number[] = [];
  const h = width / 2, n = points.length;
  const seg = closed ? n : n - 1;
  for (let i = 0; i < seg; i++) {
    const a = points[i]!, b = points[(i + 1) % n]!;
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len === 0) continue;
    const nx = -dy / len * h, ny = dx / len * h;
    // extend by h along the segment so joints of a smooth polyline have no notch
    const ex = dx / len * h, ey = dy / len * h;
    const p0: Pt = [a[0] - ex + nx, a[1] - ey + ny], p1: Pt = [a[0] - ex - nx, a[1] - ey - ny];
    const p2: Pt = [b[0] + ex - nx, b[1] + ey - ny], p3: Pt = [b[0] + ex + nx, b[1] + ey + ny];
    out.push(...p0, 0, ...p1, 0, ...p2, 0, ...p0, 0, ...p2, 0, ...p3, 0);
  }
  return out;
}

export function rect(x0: number, y0: number, x1: number, y1: number): number[] {
  return [x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0];
}

export function arc(cx: number, cy: number, r: number, a0: number, a1: number, n = 64): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as Pt; });
}

/** Fan triangulation of a convex or star-shaped outline about its first point's centroid. */
export function fan(points: readonly Pt[]): number[] {
  const cx = points.reduce((s, p) => s + p[0], 0) / points.length, cy = points.reduce((s, p) => s + p[1], 0) / points.length;
  const out: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!, b = points[(i + 1) % points.length]!;
    out.push(cx, cy, 0, a[0], a[1], 0, b[0], b[1], 0);
  }
  return out;
}

export interface Arrow { tris: number[]; shaftWidth: number }

/** A vertical arrow at x from yTail to yHead.  The SHAFT width is `width` (proportional to the flow by the
 *  caller); the head is wider than the shaft and as long as 1.4 head widths, capped at the length. */
export function verticalArrow(x: number, yTail: number, yHead: number, width: number, maxHead = Infinity): Arrow {
  if (!(width > 0)) return { tris: [], shaftWidth: 0 };
  const dir = Math.sign(yHead - yTail) || 1, len = Math.abs(yHead - yTail);
  const headW = Math.min(Math.max(width * 2, width + 0.012), Math.max(width, maxHead)), headL = Math.min(len * 0.6, headW * 1.2);
  const yb = yHead - dir * headL, h = width / 2;
  const tris = [...rect(x - h, Math.min(yTail, yb), x + h, Math.max(yTail, yb)),
    x - headW / 2, yb, 0, x + headW / 2, yb, 0, x, yHead, 0];
  return { tris, shaftWidth: width };
}
