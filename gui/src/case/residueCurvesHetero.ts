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
  The HETEROGENEOUS residue-curve map of the residue-curves chapter: reading
  the tables the engine's `ternary` view writes (C627), nothing more.

  The map of water + ethanol + benzene is NOT computed by this page.  The
  bundled case rcm01_water_ethanol_benzene is run by choupoSolve in the
  browser; its `ternary` view (system/postDict, `residueCurves on`) writes
  postProcessing/ternary_waterEthanolBenzene/{curves, singular, binodal,
  tielines, liquids, grid}.csv, with the equilateral coordinates X, Y (corners:
  water top, ethanol left, benzene right) already computed.  This module parses
  those tables and does the three small pieces of arithmetic the chapter adds:

    * the OPEN GAP of the binodal: the shortest chord between the ends of the
      two branches (the plait point is not in the table);
    * the DISTILLATION REGION of a composition, read from the nearest drawn
      residue curve (the curve's end node), with the distance to the nearest
      curve of every other region as its margin;
    * the two liquids at a heterogeneous singular point, read from the line the
      run prints for it (the tables carry the liquids of grid nodes only).

  No equilibrium is evaluated here.  See docs/theoryGuide.tex,
  sec:ternary-heterogeneous.
\*---------------------------------------------------------------------------*/

import type { Vec3 } from "./residueCurves.js";

/** The bundled case this section runs (resolved by `tutorialByName`). */
export const RCM_HETERO_WITNESS = "steady/flash/rcm01_water_ethanol_benzene";
/** The view directory the case's `ternary` request writes under postProcessing/. */
export const RCM_HETERO_VIEW = "ternary_waterEthanolBenzene";
/** Corners as the run declares them: top, left, right. */
export const RCM_HETERO_COMPS: readonly [string, string, string] = ["water", "ethanol", "benzene"];

export type HeteroType = "unstable node" | "stable node" | "saddle";
const TYPE_BY_CODE: Record<number, HeteroType> = { 1: "unstable node", 2: "stable node", 3: "saddle" };

/** A point of a table: the three mole fractions, T and the triangle coordinates. */
export interface HPoint { x: Vec3; T: number; X: number; Y: number }

export interface HSingular extends HPoint {
  /** 0 pure component, 1 binary azeotrope, 2 ternary azeotrope. */
  kind: 0 | 1 | 2;
  type: HeteroType;
  /** The reading from the eigenvalues of the Jacobian. */
  jtype: HeteroType;
  /** 1 or 2 liquids at the point. */
  liquids: number;
  name: string;
}

export interface HTie { id: number; T: number; I: HPoint; II: HPoint }
export interface HCurve { id: number; pts: HPoint[] }
export interface HNode { x: Vec3; X: number; Y: number; T: number; liquids: number }

/** The two liquids of a heterogeneous singular point, as the run prints them. */
export interface HSplit {
  /** "ternary" or the binary pair, "water / benzene". */
  label: string;
  ternary: boolean;
  xI: Vec3;
  xII: Vec3;
  /** Lever fraction of liquid II in the overall liquid. */
  beta: number;
}

export interface HGap { a: HPoint; b: HPoint; length: number }

export interface HeteroRun {
  singular: HSingular[];
  curves: HCurve[];
  /** Branch 1 (liquid-I ends) and branch 2 (liquid-II ends), in file order. */
  branches: HPoint[][];
  ties: HTie[];
  nodes: HNode[];
  nTwo: number;
  nNoPair: number;
  gap: HGap | null;
  splits: HSplit[];
}

type Row = Record<string, number>;

/** One CSV table as rows of numbers; an empty field is NaN, a blank row is dropped. */
export function parseTable(text: string | undefined): Row[] {
  if (!text) return [];
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length === 0) return [];
  const head = lines[0]!.split(",");
  return lines.slice(1).map((l) => {
    const f = l.split(",");
    const r: Row = {};
    head.forEach((h, i) => { const v = f[i]; r[h] = v === undefined || v === "" ? NaN : Number(v); });
    return r;
  });
}

const pointOf = (r: Row): HPoint => ({ x: [r["xa"]!, r["xb"]!, r["xc"]!], T: r["T"]!, X: r["X"]!, Y: r["Y"]! });

/** A table of the view by name, from the files a run returns. */
function table(files: { [rel: string]: string }, name: string): Row[] {
  const direct = files[`postProcessing/${RCM_HETERO_VIEW}/${name}.csv`];
  if (direct !== undefined) return parseTable(direct);
  const key = Object.keys(files).find((k) => k.endsWith(`/${RCM_HETERO_VIEW}/${name}.csv`));
  return key ? parseTable(files[key]) : [];
}

function nameOf(kind: number, x: Vec3): string {
  const c = RCM_HETERO_COMPS;
  if (kind === 0) return c[x.indexOf(Math.max(...x))]!;
  if (kind === 1) return c.filter((_, i) => x[i]! > 0).join(" / ");
  return "ternary";
}

/** The index of the pure component a curve ends at: the largest mole fraction of its last point. */
export function curveEnd(c: HCurve): number {
  const x = c.pts[c.pts.length - 1]!.x;
  return x.indexOf(Math.max(...x));
}

const dist = (a: { X: number; Y: number }, b: { X: number; Y: number }): number => Math.hypot(a.X - b.X, a.Y - b.Y);

/** The shortest chord between an end of branch 1 and an end of branch 2: where the two
 *  branches stop short of meeting.  Null when a branch is empty. */
export function binodalGap(branches: readonly (readonly HPoint[])[]): HGap | null {
  const b1 = branches[0], b2 = branches[1];
  if (!b1 || !b2 || b1.length === 0 || b2.length === 0) return null;
  let best: HGap | null = null;
  for (const a of [b1[0]!, b1[b1.length - 1]!])
    for (const b of [b2[0]!, b2[b2.length - 1]!]) {
      const length = dist(a, b);
      if (best === null || length < best.length) best = { a, b, length };
    }
  return best;
}

export interface HRegion {
  /** Index of the stable node the nearest drawn curve ends at. */
  end: number;
  /** Distance (triangle side = 1) to that curve. */
  dist: number;
  /** The nearest curve ending at a different node: its end and distance (the margin). */
  other: { end: number; dist: number } | null;
}

/** The distillation region of a point, read from the nearest drawn residue curve.  A reading
 *  by the sampled curves, not by the separatrices: the margin says how far the next region is. */
export function regionByNearestCurve(curves: readonly HCurve[], p: { X: number; Y: number }): HRegion | null {
  const best = new Map<number, number>();
  for (const c of curves) {
    if (c.pts.length === 0) continue;
    const e = curveEnd(c);
    let m = Infinity;
    for (const q of c.pts) m = Math.min(m, dist(p, q));
    if (m < (best.get(e) ?? Infinity)) best.set(e, m);
  }
  const ranked = [...best.entries()].sort((a, b) => a[1] - b[1]);
  if (ranked.length === 0) return null;
  const [end, d] = ranked[0]!;
  const o = ranked[1];
  return { end, dist: d, other: o ? { end: o[0], dist: o[1] } : null };
}

const triXY = (x: Vec3): { X: number; Y: number } =>
  ({ X: x[2] + 0.5 * x[0], Y: (Math.sqrt(3) / 2) * x[0] });

/** The region of a composition given as mole fractions (water, ethanol, benzene). */
export function regionOfComposition(curves: readonly HCurve[], x: Vec3): HRegion | null {
  return regionByNearestCurve(curves, triXY(x));
}

const vec = (s: string): Vec3 => {
  const v = s.split(",").map((t) => Number(t.trim()));
  return [v[0]!, v[1]!, v[2]!];
};

/** The two liquids of every heterogeneous singular point, from the lines the run prints:
 *  `HETEROGENEOUS: two liquids  I (a, b, c)  II (a, b, c)  lever fraction of II beta; ...`
 *  under the line that names the point. */
export function readSplits(log: string | null | undefined): HSplit[] {
  if (!log) return [];
  const lines = log.split(/\r?\n/);
  const out: HSplit[] = [];
  const re = /HETEROGENEOUS: two liquids\s+I \(([^)]*)\)\s+II \(([^)]*)\)\s+lever fraction of II ([0-9.eE+-]+)/;
  lines.forEach((l, i) => {
    const m = re.exec(l);
    if (!m || i === 0) return;
    const head = lines[i - 1]!;
    const pair = /azeotrope (\w+) \/ (\w+)/.exec(head);
    const ternary = /ternary azeotrope/.test(head);
    out.push({
      label: ternary ? "ternary" : pair ? `${pair[1]} / ${pair[2]}` : "",
      ternary, xI: vec(m[1]!), xII: vec(m[2]!), beta: Number(m[3]),
    });
  });
  return out;
}

/** Read the view's tables (and the run's log, for the liquids at the singular points).
 *  Null when the run wrote no `singular` table: nothing to draw. */
export function readHetero(files: { [rel: string]: string }, log?: string | null): HeteroRun | null {
  const sing = table(files, "singular");
  if (sing.length === 0) return null;
  const singular: HSingular[] = sing.map((r) => {
    const p = pointOf(r);
    const kind = r["kind"] as 0 | 1 | 2;
    return {
      ...p, kind, type: TYPE_BY_CODE[r["type"]!] ?? "saddle", jtype: TYPE_BY_CODE[r["jacobianType"]!] ?? "saddle",
      liquids: r["liquids"]!, name: nameOf(kind, p.x),
    };
  });

  const curveMap = new Map<number, HPoint[]>();
  for (const r of table(files, "curves")) {
    if (!Number.isFinite(r["curve"])) continue;
    const a = curveMap.get(r["curve"]!) ?? [];
    a.push(pointOf(r)); curveMap.set(r["curve"]!, a);
  }
  const curves: HCurve[] = [...curveMap.entries()].map(([id, pts]) => ({ id, pts }));

  const branchMap = new Map<number, HPoint[]>();
  for (const r of table(files, "binodal")) {
    if (!Number.isFinite(r["branch"])) continue;
    const a = branchMap.get(r["branch"]!) ?? [];
    a.push(pointOf(r)); branchMap.set(r["branch"]!, a);
  }
  const branches = [...branchMap.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);

  const tieMap = new Map<number, HPoint[]>();
  for (const r of table(files, "tielines")) {
    if (!Number.isFinite(r["line"])) continue;
    const a = tieMap.get(r["line"]!) ?? [];
    a.push(pointOf(r)); tieMap.set(r["line"]!, a);
  }
  const ties: HTie[] = [...tieMap.entries()].filter(([, v]) => v.length === 2)
    .map(([id, v]) => ({ id, T: v[0]!.T, I: v[0]!, II: v[1]! }));

  //  The nodes: grid.csv (composition, T) joined to liquids.csv by row order.
  const grid = table(files, "grid"), liq = table(files, "liquids");
  const nodes: HNode[] = grid.map((g, k) => {
    const x: Vec3 = [g["xa"]!, g["xb"]!, g["xc"]!];
    return { x, ...triXY(x), T: g["T"]!, liquids: liq[k]?.["liquids"] ?? NaN };
  });

  return {
    singular, curves, branches, ties, nodes,
    nTwo: liq.filter((r) => r["liquids"] === 2).length,
    nNoPair: liq.filter((r) => r["liquids"] === 0).length,
    gap: binodalGap(branches),
    splits: readSplits(log),
  };
}
