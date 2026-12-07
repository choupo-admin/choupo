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
  gmpLayoutMath -- the chapter's own arithmetic on the building the engine
  published (BuildingLayout.cpp, `building {}` block of the result).

  Each function repeats, from the published rooms, openings and flows, one
  relation the chapter derives: the pressure chain, the margin across a door,
  the margins of an airlock against its neighbours, the clear distance of two
  room volumes, the gown carried along a personnel flow.  The chapter prints
  these beside the engine's own resolved pressures and findings, so a
  disagreement is visible.  Nothing here decides a finding.
\*---------------------------------------------------------------------------*/

import type {
  BuildingConnection, BuildingFlow, BuildingRoom, GmpBuilding,
} from "../../adapters/buildingPayload.js";

export const OUTSIDE = "outside";

/** The cleanliness rank of a grade (BuildingLayout.cpp rankOf); outside is -1. */
export function rankOf(grade: string): number {
  switch (grade) {
    case "A": return 4;
    case "B": return 3;
    case "C": return 2;
    case "D": return 1;
    case "CNC": return 0;
    default: return -1;
  }
}

const byName = (b: GmpBuilding): Map<string, BuildingRoom> =>
  new Map(b.rooms.map((r) => [r.name, r]));

/** Pressure above outside [Pa] by adding the declared differences along the
 *  `relativeTo` chain; NaN when the chain does not end at outside. */
export function chainPressure(b: GmpBuilding, name: string): number {
  const rooms = byName(b);
  let p = 0;
  let at = name;
  for (let hops = 0; hops <= b.rooms.length; hops++) {
    if (at === OUTSIDE) return p;
    const r = rooms.get(at);
    if (!r) return Number.NaN;
    p += r.pressure;
    at = r.relativeTo;
  }
  return Number.NaN;
}

/** The pressure of a space named in an opening: outside is zero. */
export function spacePressure(b: GmpBuilding, name: string): number {
  return name === OUTSIDE ? 0 : chainPressure(b, name);
}

export interface RoomChainRow {
  room: string; declared: number; relativeTo: string;
  chapter: number; engine: number;
}

/** The rooms declared against another room, with the chain resolved twice. */
export function chainRows(b: GmpBuilding): RoomChainRow[] {
  return b.rooms.filter((r) => r.relativeTo !== OUTSIDE).map((r) => ({
    room: r.name, declared: r.pressure, relativeTo: r.relativeTo,
    chapter: chainPressure(b, r.name), engine: r.pressureToOutside,
  }));
}

const neighbours = (b: GmpBuilding, name: string): string[] =>
  b.connections.filter((c: BuildingConnection) => c.a === name || c.b === name)
    .map((c) => (c.a === name ? c.b : c.a));

const isAirlock = (r: BuildingRoom | undefined): boolean => !!r && r.role !== "room";

export interface DoorRow {
  clean: string; less: string; via: string; rankClean: number; rankLess: number;
  pClean: number; pLess: number; margin: number; step: number; holds: boolean;
}

/** The pairs the cascade rule asks about: two spaces joined by an opening, or
 *  both opening on one cascade airlock, neither an airlock, of different
 *  rank, the cleaner one graded, and both contained or both not.  The margin
 *  is p_clean - p_less; `via` names the airlock between them, or is empty. */
export function doorRows(b: GmpBuilding): DoorRow[] {
  const rooms = byName(b);
  const rows: DoorRow[] = [];
  const contained = (n: string): boolean => rooms.get(n)?.containment === true;
  const rank = (n: string): number => (n === OUTSIDE ? -1 : rankOf(rooms.get(n)?.grade ?? ""));
  const ask = (u: string, v: string, via: string): void => {
    if (contained(u) !== contained(v) || rank(u) === rank(v)) return;
    const [clean, less] = rank(u) > rank(v) ? [u, v] : [v, u];
    if (rank(clean) < 1) return;
    const pClean = spacePressure(b, clean);
    const pLess = spacePressure(b, less);
    const margin = pClean - pLess;
    rows.push({ clean, less, via, rankClean: rank(clean), rankLess: rank(less),
      pClean, pLess, margin, step: b.minimumStep, holds: margin >= b.minimumStep });
  };
  for (const c of b.connections)
    if (!isAirlock(rooms.get(c.a)) && !isAirlock(rooms.get(c.b))) ask(c.a, c.b, "");
  for (const r of b.rooms.filter((x) => x.role !== "room" && x.regime === "cascade")) {
    const nb = neighbours(b, r.name).filter((n) => !isAirlock(rooms.get(n)));
    for (let x = 0; x < nb.length; x++)
      for (let y = x + 1; y < nb.length; y++) ask(nb[x]!, nb[y]!, r.name);
  }
  return rows;
}

export interface AirlockRow {
  room: string; regime: string; p: number; pMin: number; pMax: number;
  bubbleMargin: number; sinkMargin: number; cascadeMargin: number;
  /** The margin the declared regime is held to, and whether it meets it. */
  required: number; margin: number; holds: boolean;
}

/** Each airlock against the spaces it opens on: bubble p - max p_j, sink
 *  min p_j - p, cascade the smaller distance to either neighbour. */
export function airlockRows(b: GmpBuilding): AirlockRow[] {
  return b.rooms.filter((r) => r.role !== "room").map((r) => {
    const ps = neighbours(b, r.name).map((n) => spacePressure(b, n));
    const pMin = Math.min(...ps), pMax = Math.max(...ps);
    const p = r.pressureToOutside;
    const bubbleMargin = p - pMax, sinkMargin = pMin - p;
    const cascadeMargin = Math.min(p - pMin, pMax - p);
    const required = r.regime === "cascade" ? 0 : b.minimumStep;
    const margin = r.regime === "bubble" ? bubbleMargin
      : r.regime === "sink" ? sinkMargin : cascadeMargin;
    const holds = r.regime === "cascade" ? margin > 1e-9 : margin >= required - 1e-9;
    return { room: r.name, regime: r.regime, p, pMin, pMax, bubbleMargin, sinkMargin,
      cascadeMargin, required, margin, holds };
  });
}

const overlap = (lo1: number, hi1: number, lo2: number, hi2: number): number =>
  Math.min(hi1, hi2) - Math.max(lo1, lo2);

export interface GapRow { gx: number; gy: number; gz: number; s: number }

/** The clear distance between two room volumes along each axis, and overall. */
export function roomGap(a: BuildingRoom, c: BuildingRoom): GapRow {
  const gx = Math.max(0, -overlap(a.xMin, a.xMax, c.xMin, c.xMax));
  const gy = Math.max(0, -overlap(a.yMin, a.yMax, c.yMin, c.yMax));
  const gz = Math.max(0, -overlap(a.z, a.z + a.height, c.z, c.z + c.height));
  return { gx, gy, gz, s: Math.sqrt(gx * gx + gy * gy + gz * gz) };
}

export interface GownStep { room: string; grade: string; rank: number; gown: number; ok: boolean | null }

/** The gown carried along a personnel flow: set by a gowning room, dropped by
 *  outside or a room without grade; `ok` is null where no test is made. */
export function gownWalk(flow: BuildingFlow, b: GmpBuilding): GownStep[] {
  const rooms = byName(b);
  let gown = -1;
  const out: GownStep[] = [];
  for (const n of flow.path) {
    const r = rooms.get(n);
    if (n === OUTSIDE || !r) { gown = -1; out.push({ room: n, grade: "", rank: -1, gown, ok: null }); continue; }
    const rk = rankOf(r.grade);
    if (r.role === "gowning") { gown = rk; out.push({ room: n, grade: r.grade, rank: rk, gown, ok: null }); continue; }
    if (isAirlock(r)) { out.push({ room: n, grade: r.grade, rank: rk, gown, ok: null }); continue; }
    if (rk < 1) { gown = -1; out.push({ room: n, grade: r.grade, rank: rk, gown, ok: null }); continue; }
    out.push({ room: n, grade: r.grade, rank: rk, gown, ok: rk <= gown });
  }
  return out;
}

/** Rooms reached from outside through doors and stairs, lifts left out. */
export function escapeReach(b: GmpBuilding): Set<string> {
  const seen = new Set<string>([OUTSIDE]);
  const todo = [OUTSIDE];
  const adj = b.connections.filter((c) => c.type !== "lift");
  while (todo.length > 0) {
    const s = todo.pop()!;
    for (const c of adj) {
      const o = c.a === s ? c.b : c.b === s ? c.a : null;
      if (o !== null && !seen.has(o)) { seen.add(o); todo.push(o); }
    }
  }
  return seen;
}
