/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  kineticTheoryReplay -- reads the recorded loops of the chapter
  `kinetic-theory` (BACKLOG C1088) and answers one question: where is each disc
  at time t?  A recording is a list of straight flights in integers
  (bin/curate/c1088_kinetic_discs.py, `encode`), so the answer is
  x + v (t - t0) on the flight that holds t.  The rest of this file counts:
  impacts on the wall, flights that have ended, crossings of the middle.
  NO PHYSICS HERE: collisions, walls and temperatures were computed by the
  recorder.  Each file is a dynamic import, loaded by the scheme that shows it.
\*---------------------------------------------------------------------------*/

export type LoopName = "impactsN50" | "impactsN100" | "pathLow" | "pathMid" | "pathHigh" | "slabIdentity" | "slabMomentum" | "slabMomentumHalf" | "slabHeat";

export interface RawLoop {
  model: string; N: number; box: number[]; boundary: { x: string; y: string }; loop: number; q: number[]; still: { t: number; trail: number };
  event: string; seg: number[]; wallHits?: number[]; marked?: number; markedFlights?: number[]; kind?: number[]; cross?: number[]; plates?: number[] | null;
}
export interface RawTrack { b: number; deflectionDegrees: number; nearest: number; xy: number[] }
export interface RawCollision {
  model: string; window: number; frames: number; wellRings: { zero: number; deepest: number; tenthOfDepth: number };
  sets: { reducedTemperature: number; energyOverEpsilon: number; timePerFrame: number; tracks: RawTrack[] }[];
}

const pick = <X,>(m: unknown): X => ((m as { default?: X }).default ?? m) as X;
/** One chunk for each recording; none is in the first load of the page. */
export const LOADERS: Readonly<Record<LoopName, () => Promise<RawLoop>>> = {
  impactsN50: () => import("./kineticTheory/impactsN50.json").then(pick<RawLoop>),
  impactsN100: () => import("./kineticTheory/impactsN100.json").then(pick<RawLoop>),
  pathLow: () => import("./kineticTheory/pathLow.json").then(pick<RawLoop>),
  pathMid: () => import("./kineticTheory/pathMid.json").then(pick<RawLoop>),
  pathHigh: () => import("./kineticTheory/pathHigh.json").then(pick<RawLoop>),
  slabIdentity: () => import("./kineticTheory/slabIdentity.json").then(pick<RawLoop>),
  slabMomentum: () => import("./kineticTheory/slabMomentum.json").then(pick<RawLoop>),
  slabMomentumHalf: () => import("./kineticTheory/slabMomentumHalf.json").then(pick<RawLoop>),
  slabHeat: () => import("./kineticTheory/slabHeat.json").then(pick<RawLoop>),
};
export const loadCollision = (): Promise<RawCollision> => import("./kineticTheory/collision.json").then(pick<RawCollision>);

/** The flights of a loop, disc after disc, each in order of time. `from[i]` is the first flight of disc i. */
export interface Loop {
  raw: RawLoop; N: number; Lx: number; Ly: number; end: number; periodic: boolean;
  from: Int32Array; t: Float64Array; x: Float64Array; y: Float64Array; u: Float64Array; v: Float64Array; ev: string[];
}

export function decode(raw: RawLoop): Loop {
  const { seg, N } = raw, [q0, q1, q2] = raw.q as [number, number, number], [Lx, Ly] = raw.box as [number, number], K = seg.length / 6;
  const from = new Int32Array(N + 1), count = new Int32Array(N);
  for (let k = 0; k < K; k++) count[seg[6 * k]!]!++;
  for (let i = 0; i < N; i++) from[i + 1] = from[i]! + count[i]!;
  const next = Int32Array.from(from.subarray(0, N)), A = () => new Float64Array(K), t = A(), x = A(), y = A(), u = A(), v = A(), ev = new Array<string>(K);
  for (let k = 0; k < K; k++) {
    const s = 6 * k, p = next[seg[s]!]!++;
    t[p] = (seg[s + 1]! * raw.loop) / q1; x[p] = (seg[s + 2]! * Lx) / q0; y[p] = (seg[s + 3]! * Ly) / q0; u[p] = seg[s + 4]! / q2; v[p] = seg[s + 5]! / q2; ev[p] = raw.event[k]!;
  }
  return { raw, N, Lx, Ly, end: raw.loop, periodic: raw.boundary.x === "periodic", from, t, x, y, u, v, ev };
}

/** Four numbers for each disc at any time: x, y and the two parts of its velocity.  The pointers move forward with the clock, so a frame costs one step for each disc; a jump back starts them again. */
export function replay(L: Loop): (now: number, out: Float64Array) => Float64Array {
  const at = Int32Array.from(L.from.subarray(0, L.N));
  return (now, out) => {
    for (let i = 0; i < L.N; i++) {
      let p = at[i]!;
      if (L.t[p]! > now) p = L.from[i]!;
      const stop = L.from[i + 1]! - 1;
      while (p < stop && L.t[p + 1]! <= now) p++;
      at[i] = p;
      const dt = now - L.t[p]!, X = L.x[p]! + L.u[p]! * dt;
      out[4 * i] = L.periodic ? X - L.Lx * Math.floor(X / L.Lx) : X;
      out[4 * i + 1] = L.y[p]! + L.v[p]! * dt; out[4 * i + 2] = L.u[p]!; out[4 * i + 3] = L.v[p]!;
    }
    return out;
  };
}

/** How many entries of a list ordered by `t` are at or before `now`. */
export function countTo(list: readonly { t: number }[], now: number): number {
  let lo = 0, hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid]!.t <= now) lo = mid + 1; else hi = mid; }
  return lo;
}

export interface Hit { t: number; J: number; y: number }
/** The impacts on the right wall: time and impulse as recorded, height from the flight that begins there. */
export function wallHits(L: Loop): Hit[] {
  const w = L.raw.wallHits ?? [], q1 = L.raw.q[1]!, spots: { t: number; y: number }[] = [];
  for (let p = 0; p < L.t.length; p++) if (L.ev[p] === "w" && L.x[p]! > L.Lx - 0.55) spots.push({ t: L.t[p]!, y: L.y[p]! });
  const out: Hit[] = [];
  for (let k = 0; k < w.length; k += 2) {
    const t = (w[k]! * L.end) / q1;
    let best = spots[0]!;
    for (const s of spots) if (Math.abs(s.t - t) < Math.abs(best.t - t)) best = s;
    out.push({ t, J: w[k + 1]! / 1000, y: best.y });
  }
  return out;
}

export interface Flight { t: number; s: number }
/** Every flight that begins and ends inside the loop, of every disc, in the order in which they end.
 *  A flight ends at a contact with another disc; a wall turns it and does not end it. */
export function flights(L: Loop): Flight[] {
  const out: Flight[] = [];
  for (let i = 0; i < L.N; i++) {
    let s = 0, open = false;
    for (let p = L.from[i]!; p < L.from[i + 1]!; p++) {
      if (L.ev[p] === "c") { if (open) out.push({ t: L.t[p]!, s }); open = true; s = 0; }
      if (p + 1 < L.from[i + 1]!) s += Math.hypot(L.u[p]!, L.v[p]!) * (L.t[p + 1]! - L.t[p]!);
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

export interface Crossing { i: number; t: number; x: number; up: 1 | -1; c: number }
/** The crossings of mid height: who, when, where, which way, and what was carried. */
export function crossings(L: Loop): Crossing[] {
  const c = L.raw.cross ?? [], out: Crossing[] = [];
  for (let k = 0; k < c.length; k += 5) out.push({ i: c[k]!, t: (c[k + 1]! * L.end) / L.raw.q[1]!, x: (c[k + 2]! * L.Lx) / L.raw.q[0]!, up: c[k + 3]! > 0 ? 1 : -1, c: c[k + 4]! / 100 });
  return out;
}

/** Share of the discs of kind 1 in each of `bins` layers of equal height, bottom first, by counting. */
export function layers(L: Loop, pos: Float64Array, bins: number): { one: number; all: number }[] {
  const out = Array.from({ length: bins }, () => ({ one: 0, all: 0 })), kind = L.raw.kind ?? [];
  for (let i = 0; i < L.N; i++) { const b = out[Math.max(0, Math.min(bins - 1, Math.floor((pos[4 * i + 1]! / L.Ly) * bins)))]!; b.all++; if (kind[i]) b.one++; }
  return out;
}
