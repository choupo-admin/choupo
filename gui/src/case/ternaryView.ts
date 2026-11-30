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
  ternaryView -- THE TERNARY MAP OF A PROCESS CASE, AS THE GUI READS IT
  (DEV.md 4c C542 slice 3).

  A postDict `ternary` request makes the engine write postProcessing/
  ternary_<name>/map.csv (one plot view: the triangle, the residue curves,
  the singular points, each column's stage path and lever line, already on
  the equilateral projection X, Y) and singular.csv (each singular point's
  boiling temperature, kind and class).  This module is the GUI's half and
  COMPUTES NOTHING physical: it splits the map's CSV by series, breaks a
  residue curve at the engine's blank rows, and pairs each singular point
  with its row in singular.csv.  A number the engine did not write is not
  drawn.  The bundled Plotly has no ternary trace, so the map is drawn on
  the engine's own equilateral coordinates with the ordinary scatter.
\*---------------------------------------------------------------------------*/

import type { PostPlot } from "./postProcessing.js";

export type SingularClass = "stable node" | "unstable node" | "saddle";

export interface TernaryPoint {
  x: number; y: number;
  /** boiling temperature (K), null when singular.csv is absent */
  T: number | null;
  /** 0 pure component, 1 binary azeotrope, 2 ternary azeotrope */
  kind: number;
  cls: SingularClass | null;
  label: string;
}

export interface TernaryLine { name: string; label: string; x: number[]; y: number[] }

export interface TernaryData {
  /** corner names: top, left, right (the engine's order) */
  corners: [string, string, string];
  outline: { x: number[]; y: number[] };
  /** each residue curve as its own segment, split at the engine's blank rows */
  curves: { x: number[]; y: number[] }[];
  paths: TernaryLine[];
  levers: TernaryLine[];
  singular: TernaryPoint[];
}

/** A ternary map is the view named `map` of an operation `ternary:<name>`. */
export function isTernaryMap(item: { kind: string; op: string; name: string }): boolean {
  return item.kind === "plot" && item.op.startsWith("ternary:") && item.name === "map";
}

/** The three corner names from the engine's axis label
 *  "equilateral X (corners: A (top), B (left), C (right))". */
export function cornerNames(label: string): [string, string, string] {
  const m = /corners:\s*(.+?)\s*\(top\),\s*(.+?)\s*\(left\),\s*(.+?)\s*\(right\)/.exec(label);
  return m ? [m[1]!, m[2]!, m[3]!] : ["top", "left", "right"];
}

const CLASS_OF: Record<number, SingularClass> = { 1: "unstable node", 2: "stable node", 3: "saddle" };

const cell = (c: string | undefined): number | null => {
  if (c === undefined || c.trim() === "") return null;
  const v = Number(c);
  return Number.isFinite(v) ? v : null;
};

const rowsOf = (csv: string): string[][] =>
  csv.split(/\r?\n/).filter((l) => l.length > 0).map((l) => l.split(","));

type Pt = { x: number | null; y: number | null };
const solidOf = (list: Pt[] | undefined) =>
  (list ?? []).filter((p): p is { x: number; y: number } => p.x !== null && p.y !== null);

/** The map's CSV (and singular.csv, when the run wrote it) as drawable data. */
export function ternaryData(item: PostPlot, mapCsv: string, singularCsv?: string): TernaryData {
  const corners = cornerNames(item.xAxis.label);
  const bySeries = new Map<string, Pt[]>();
  for (const r of rowsOf(mapCsv).slice(1)) {
    const list = bySeries.get(r[0] ?? "") ?? [];
    list.push({ x: cell(r[1]), y: cell(r[2]) });
    bySeries.set(r[0] ?? "", list);
  }
  const curves: { x: number[]; y: number[] }[] = [];
  let cur: { x: number[]; y: number[] } = { x: [], y: [] };
  for (const p of bySeries.get("curves") ?? []) {
    if (p.x === null || p.y === null) {
      if (cur.x.length > 0) curves.push(cur);
      cur = { x: [], y: [] };
    } else { cur.x.push(p.x); cur.y.push(p.y); }
  }
  if (cur.x.length > 0) curves.push(cur);
  const line = (s: { name: string; label: string }): TernaryLine => {
    const pts = solidOf(bySeries.get(s.name));
    return { name: s.name, label: s.label, x: pts.map((p) => p.x), y: pts.map((p) => p.y) };
  };
  const outline = solidOf(bySeries.get("outline"));
  // singular points: the map carries X, Y; singular.csv carries T, kind, type
  const srows = singularCsv ? rowsOf(singularCsv) : [];
  const head = srows[0] ?? [];
  const col = (n: string) => head.indexOf(n);
  const singular: TernaryPoint[] = solidOf(bySeries.get("singular")).map((p, i) => {
    const r = srows[i + 1];
    const kind = r ? (cell(r[col("kind")]) ?? 0) : 0;
    const t = r ? cell(r[col("type")]) : null;
    const comp = r ? [cell(r[col("xa")]) ?? 0, cell(r[col("xb")]) ?? 0, cell(r[col("xc")]) ?? 0] : [0, 0, 0];
    let label: string;
    if (kind === 0) label = corners[comp.indexOf(Math.max(...comp))]!;
    else {
      const present = corners.filter((_, k) => comp[k]! > 1e-9);
      label = `${kind === 1 ? "azeotrope" : "ternary azeotrope"} ${present.join("+")}`;
    }
    return { x: p.x, y: p.y, T: r ? cell(r[col("T")]) : null, kind,
             cls: t !== null ? (CLASS_OF[t] ?? null) : null, label };
  });
  return {
    corners,
    outline: { x: outline.map((p) => p.x), y: outline.map((p) => p.y) },
    curves,
    paths: item.series.filter((s) => s.name.startsWith("path_")).map(line).filter((l) => l.x.length > 0),
    levers: item.series.filter((s) => s.name.startsWith("lever_")).map(line).filter((l) => l.x.length > 0),
    singular,
  };
}

/** The text beside a singular point: name, T and class. */
export function singularText(p: TernaryPoint): string {
  const parts = [p.label];
  if (p.T !== null) parts.push(`${p.T.toFixed(1)} K`);
  if (p.cls) parts.push(p.cls);
  return parts.join(", ");
}
