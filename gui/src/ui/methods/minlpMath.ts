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
  minlpMath -- the arithmetic of the hand problems of the chapter `minlp`
  (BACKLOG C1059; origin `page`).

  NO PHYSICS HERE.  Every function works on DECLARED TEACHING INPUTS, held below
  in REACTORS, RECOVERY and EVAPORATOR: made-up prices, capacities and one rule
  of thumb for steam, none of them from a source.  What is computed is the
  minimum of a two-variable linear program, a search tree over it, the list of
  every whole point, the cost of a unit with a fixed charge, and the steps of
  outer approximation.  tests/minlp.test.ts holds each method against the list.
\*---------------------------------------------------------------------------*/

const EPS = 1e-9;
/** A number that is whole to round-off, returned as that whole number. */
export const tidy = (v: number): number => (Math.abs(v - Math.round(v)) < EPS ? Math.round(v) : v);
const isWhole = (v: number): boolean => Number.isInteger(tidy(v));

// ---- 1. a two-variable linear program with whole-number variables ----------------------------------------------

/** a1 x1 + a2 x2 >= b (sense "ge") or <= b (sense "le"). */
export interface Row { a: readonly [number, number]; sense: "ge" | "le"; b: number }
export interface Problem { c: readonly [number, number]; rows: readonly Row[] }
/** lo and hi of x1 and of x2. */
export interface Bounds { lo: readonly [number, number]; hi: readonly [number, number] }
export interface Point { x: readonly [number, number]; z: number }

/** The reactors in a hall: the declared inputs of sections 1, 3 and 4. */
export const REACTORS = {
  demand: 21, bays: 14,
  large: { capacity: 4, price: 5, bays: 3 },
  small: { capacity: 3, price: 4, bays: 1 },
} as const;

export function reactors(demand: number = REACTORS.demand): Problem {
  const { large, small, bays } = REACTORS;
  return { c: [large.price, small.price], rows: [
    { a: [large.capacity, small.capacity], sense: "ge", b: demand },
    { a: [large.bays, small.bays], sense: "le", b: bays },
  ] };
}

/** The box that holds every whole point the hall allows. */
export const HALL_BOX = { x1: Math.floor(REACTORS.bays / REACTORS.large.bays), x2: Math.floor(REACTORS.bays / REACTORS.small.bays) } as const;
export const OPEN: Bounds = { lo: [0, 0], hi: [Infinity, Infinity] };

export const cost = (p: Problem, x: readonly [number, number]): number => tidy(p.c[0] * x[0] + p.c[1] * x[1]);
export const left = (r: Row, x: readonly [number, number]): number => tidy(r.a[0] * x[0] + r.a[1] * x[1]);
export const meets = (r: Row, x: readonly [number, number]): boolean => (r.sense === "ge" ? left(r, x) >= r.b - EPS : left(r, x) <= r.b + EPS);
export const feasible = (p: Problem, x: readonly [number, number]): boolean => p.rows.every((r) => meets(r, x));

/** The rows and the finite bounds as half-planes a x >= b. */
function halfPlanes(p: Problem, bd: Bounds): { a: readonly [number, number]; b: number }[] {
  const out = p.rows.map((r) => (r.sense === "ge" ? { a: r.a, b: r.b } : { a: [-r.a[0], -r.a[1]] as const, b: -r.b }));
  for (const i of [0, 1] as const) {
    const unit = (s: number): readonly [number, number] => (i === 0 ? [s, 0] : [0, s]);
    out.push({ a: unit(1), b: bd.lo[i] });
    if (Number.isFinite(bd.hi[i])) out.push({ a: unit(-1), b: -bd.hi[i] });
  }
  return out;
}

/** The corners of the region: every crossing of two edges that meets all the limits, in order around the region. */
export function corners(p: Problem, bd: Bounds = OPEN): (readonly [number, number])[] {
  const h = halfPlanes(p, bd), pts: [number, number][] = [];
  for (let i = 0; i < h.length; ++i) for (let j = i + 1; j < h.length; ++j) {
    const [a1, a2] = h[i]!.a, [b1, b2] = h[j]!.a, det = a1 * b2 - a2 * b1;
    if (Math.abs(det) < EPS) continue;
    const x: [number, number] = [tidy((h[i]!.b * b2 - a2 * h[j]!.b) / det), tidy((a1 * h[j]!.b - h[i]!.b * b1) / det)];
    if (h.every((q) => q.a[0] * x[0] + q.a[1] * x[1] >= q.b - 1e-7) && !pts.some((q) => Math.hypot(q[0] - x[0], q[1] - x[1]) < 1e-7)) pts.push(x);
  }
  const m = [pts.reduce((s, q) => s + q[0], 0) / pts.length, pts.reduce((s, q) => s + q[1], 0) / pts.length] as const;
  return pts.sort((a, b) => Math.atan2(a[1] - m[1], a[0] - m[0]) - Math.atan2(b[1] - m[1], b[0] - m[0]));
}

/** The minimum of the relaxed problem (the prices are positive, so it stands on a corner), or null when no point meets the limits. */
export function lp2(p: Problem, bd: Bounds = OPEN): Point | null {
  let best: Point | null = null;
  for (const x of corners(p, bd)) { const z = cost(p, x); if (best === null || z < best.z - EPS) best = { x, z }; }
  return best;
}

export interface Listed { x1: number; x2: number; z: number; capacity: number; bays: number; ok: boolean }
/** Every whole point of the hall, cheapest feasible first. */
export function listAll(p: Problem): { points: Listed[]; feasible: Listed[] } {
  const points: Listed[] = [];
  for (let x1 = 0; x1 <= HALL_BOX.x1; ++x1) for (let x2 = 0; x2 <= HALL_BOX.x2; ++x2)
    points.push(design(p, x1, x2));
  return { points, feasible: points.filter((q) => q.ok).sort((a, b) => a.z - b.z || a.x1 - b.x1) };
}
export const design = (p: Problem, x1: number, x2: number): Listed =>
  ({ x1, x2, z: cost(p, [x1, x2]), capacity: left(p.rows[0]!, [x1, x2]), bays: left(p.rows[1]!, [x1, x2]), ok: feasible(p, [x1, x2]) });

/** The four whole points around the relaxed answer. */
export function roundings(p: Problem): Listed[] {
  const r = lp2(p)!.x, f = [Math.floor(r[0]), Math.floor(r[1])] as const;
  return [[0, 0], [0, 1], [1, 0], [1, 1]].map(([i, j]) => design(p, f[0] + i!, f[1] + j!));
}

export type Verdict = "branch" | "empty" | "whole" | "bound";
export interface TreeNode {
  n: number; parent: number | null; bounds: Bounds;
  /** The limits added on the way from the root, in the order they were added; the last one is this node's own. */
  added: readonly { v: 1 | 2; sense: "le" | "ge"; at: number }[];
  answer: Point | null; verdict: Verdict;
  /** The variable the node is split on, when it is. */
  split?: { v: 1 | 2; at: number };
  /** The cost of the best whole design in hand after this node. */
  incumbent: number | null;
}
export type Rule = "nearest-half" | "x1-first";

/** Branch and bound: the open node with the lowest bound first; on a tie, the older one.  Both halves are solved when a node is split. */
export function tree(p: Problem, rule: Rule = "nearest-half"): { nodes: TreeNode[]; best: Point | null } {
  const nodes: TreeNode[] = [];
  let best: Point | null = null;
  const solve = (parent: number | null, bounds: Bounds, added: TreeNode["added"]): TreeNode => {
    const answer = lp2(p, bounds);
    let verdict: Verdict = "branch";
    if (answer === null) verdict = "empty";
    else if (best !== null && answer.z >= best.z - EPS) verdict = "bound";
    else if (answer.x.every(isWhole)) { verdict = "whole"; best = answer; }
    const node: TreeNode = { n: nodes.length + 1, parent, bounds, added, answer, verdict, incumbent: best?.z ?? null };
    nodes.push(node);
    return node;
  };
  const open = [solve(null, OPEN, [])].filter((q) => q.verdict === "branch");
  while (open.length > 0) {
    open.sort((a, b) => a.answer!.z - b.answer!.z || a.n - b.n);
    const q = open.shift()!;
    if (best !== null && q.answer!.z >= (best as Point).z - EPS) { q.verdict = "bound"; continue; }
    const frac = q.answer!.x.map((v) => v - Math.floor(v)), off = frac.map((v, i) => (isWhole(q.answer!.x[i]!) ? Infinity : Math.abs(v - 0.5)));
    const i: 0 | 1 = rule === "x1-first" && Number.isFinite(off[0]!) ? 0 : off[0]! <= off[1]! ? 0 : 1;
    const at = Math.floor(q.answer!.x[i]!), v = (i + 1) as 1 | 2;
    q.split = { v, at };
    const put = (b: readonly [number, number], w: number): readonly [number, number] => (i === 0 ? [w, b[1]] : [b[0], w]);
    const lower = solve(q.n, { lo: q.bounds.lo, hi: put(q.bounds.hi, at) }, [...q.added, { v, sense: "le", at }]);
    const upper = solve(q.n, { lo: put(q.bounds.lo, at + 1), hi: q.bounds.hi }, [...q.added, { v, sense: "ge", at: at + 1 }]);
    open.push(...[lower, upper].filter((c) => c.verdict === "branch"));
  }
  return { nodes, best };
}

// ---- 2. a unit with a fixed charge --------------------------------------------------------------------------------

/** The solvent recovery unit: the declared inputs of section 5 (EUR/kmol, EUR/h, kmol/h). */
export const RECOVERY = { fresh: 5, recovered: 2, fixed: 60, capacity: 40 } as const;

/** The flow at which installing and buying cost the same. */
export const breakEven = (): number => RECOVERY.fixed / (RECOVERY.fresh - RECOVERY.recovered);
/** The smallest valid M for a demand: the largest flow the other limits let the unit treat. */
export const smallestM = (demand: number): number => Math.min(demand, RECOVERY.capacity);

export interface FixedCharge { buy: number; install: number; best: number; decision: "buy" | "install"; perUnit: number; relaxedY: number; relaxed: number }
/** The two real costs at a demand and the cost of the relaxed problem (y between 0 and 1) with the limit x <= M y.
 *  The demand is at most the capacity: the page's examples are 15, 20, 25 and 30 kmol/h. */
export function fixedCharge(demand: number, M: number): FixedCharge {
  const { fresh, recovered, fixed } = RECOVERY;
  const buy = fresh * demand, install = fixed + recovered * demand, perUnit = recovered + fixed / M;
  const x = perUnit < fresh ? Math.min(demand, RECOVERY.capacity, M) : 0;
  return { buy, install, best: Math.min(buy, install), decision: install < buy ? "install" : "buy", perUnit,
    relaxedY: x / M, relaxed: fresh * (demand - x) + perUnit * x };
}

// ---- 3. the evaporator: one whole number, one curved limit -----------------------------------------------------------

/** The declared inputs of section 6: 10 t/h of water; each effect removes 0.8 t of water per t of steam (an ASSUMPTION, a
 *  teaching rule); steam at 20 EUR/t; 18 EUR/h for each effect; 1 to 8 effects. */
export const EVAPORATOR = { water: 10, perSteam: 0.8, steamPrice: 20, effectPrice: 18, nMin: 1, nMax: 8 } as const;

/** t/h of steam that ONE effect would need: the constant of the curve S = need / N. */
export const steamAtOne = (): number => tidy(EVAPORATOR.water / EVAPORATOR.perSteam);
export const steamOf = (N: number): number => steamAtOne() / N;
export const evaporatorCost = (N: number, S: number = steamOf(N)): number => EVAPORATOR.effectPrice * N + EVAPORATOR.steamPrice * S;
export const effects = (): number[] => Array.from({ length: EVAPORATOR.nMax - EVAPORATOR.nMin + 1 }, (_, i) => EVAPORATOR.nMin + i);
/** Every design, one per number of effects. */
export const evaporatorDesigns = (): { N: number; S: number; z: number }[] => effects().map((N) => ({ N, S: steamOf(N), z: evaporatorCost(N) }));
export const evaporatorBest = (): { N: number; S: number; z: number } => evaporatorDesigns().reduce((a, b) => (b.z < a.z ? b : a));
/** The relaxed answer on lo <= N <= hi: the slope of the cost is zero at N = sqrt(20 x 12.5 / 18), clipped to the interval (the cost is convex). */
export function evaporatorRelaxed(lo: number = EVAPORATOR.nMin, hi: number = EVAPORATOR.nMax): { N: number; S: number; z: number } {
  const free = Math.sqrt(EVAPORATOR.steamPrice * steamAtOne() / EVAPORATOR.effectPrice), N = Math.min(hi, Math.max(lo, free));
  return { N, S: steamOf(N), z: evaporatorCost(N) };
}

/** The tangent of S = need / N at the design Nk: S >= at0 - slope N. */
export interface Tangent { Nk: number; at0: number; slope: number }
export const tangentAt = (Nk: number): Tangent => ({ Nk, at0: 2 * steamAtOne() / Nk, slope: steamAtOne() / Nk ** 2 });
/** The least steam that the tangents collected so far allow at N, and never below zero. */
export const steamAllowed = (cuts: readonly Tangent[], N: number): number => tidy(Math.max(0, ...cuts.map((t) => t.at0 - t.slope * N)));

export interface OaStep { k: number; design: { N: number; S: number; z: number }; best: number; cut: Tangent; cuts: readonly Tangent[]; master: { N: number; S: number }; bound: number }
/** Outer approximation: evaluate a design, add its tangent, solve the linear problem over the eight whole numbers, repeat
 *  until the bound meets the best cost. */
export function outerApproximation(start: number): OaStep[] {
  const steps: OaStep[] = [], cuts: Tangent[] = [];
  let N = start, best = Infinity;
  for (let k = 1; k <= effects().length; ++k) {
    const d = { N, S: steamOf(N), z: evaporatorCost(N) }, cut = tangentAt(N);
    best = Math.min(best, d.z);
    cuts.push(cut);
    const m = effects().map((n) => ({ N: n, S: steamAllowed(cuts, n) })).reduce((a, b) => (evaporatorCost(b.N, b.S) < evaporatorCost(a.N, a.S) - EPS ? b : a));
    const bound = evaporatorCost(m.N, m.S);
    steps.push({ k, design: d, best, cut, cuts: [...cuts], master: m, bound });
    if (bound >= best - 1e-7) break;
    N = m.N;
  }
  return steps;
}
