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
  feedColumnFacts -- the numbers of the section "A packed column with a feed and
  two products" of the chapter `equilibrium-or-rate-based` (BACKLOG C677).

  THE ENGINE'S: feedColumnTable.json, native runs recorded by
  bin/curate/c677_feed_column_rows.py: one separation of benzene and toluene at
  five reflux ratios, each on a packed bed (rate-based) and on equilibrium
  stages, and seven rows across the section above the feed.  THE PAGE'S: every
  function marked `page`.
\*---------------------------------------------------------------------------*/

import table from "./feedColumnTable.json";
import { hetpOverHog } from "../../case/equilibriumOrRateBased.js";

export type SectionName = "rectifying" | "stripping";
/** One section of the packed bed.  N transfer units, H height of one (m), lambda the mean slope m V/L, stages ideal stages stepped on the computed lines, HETP m, height m. */
export interface Section { N: number; H: number; lambda: number; stages: number; HETP: number; height: number }
/** Rows of the bed: depth below the top of the packing (m), benzene in the vapor and in the liquid that pass each other there. */
export type BedRow = readonly [number, number, number];
export interface Packed { xD: number; xB: number; reboiler: number; flood: number; error: number; rectifying: Section; stripping: Section; bed: { rectifying: BedRow[]; stripping: BedRow[] }; lambdaEnds: number[] }
export interface Staged { above: number; below: number; xD: number; xB: number; reboiler: number; y: number[]; x: number[] }
export interface QuadratureRow { y: number; x: number; alpha: number; yStar: number; inverse: number }
export interface RefluxRun { R: number; packed: Packed; stages: Staged }

const RUNS = table.reflux as unknown as Record<string, RefluxRun>;
export const REFLUXES: readonly number[] = Object.keys(RUNS).map(Number).sort((a, b) => a - b);
export const at = (R: number): RefluxRun => { const r = RUNS[String(R)]; if (!r) throw new Error(`no recorded column at reflux ratio ${R}`); return r; };
export const SHIPPED = at(2), HIGHEST = at(REFLUXES[REFLUXES.length - 1]!), LOWEST = at(REFLUXES[0]!);
export const QUADRATURE = table.reflux["2"].quadrature as readonly QuadratureRow[], ONDA = table.onda;

/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 3): string => v.toFixed(d).replace("-", "−");

/** page: the height of a stage from the height of a transfer unit, for straight lines. */
export const hetpByHand = (s: Section): number => s.H * hetpOverHog(s.lambda);

/** page: the step in y between two rows of the quadrature, and Simpson's sum over them. */
export const STEP = (QUADRATURE[QUADRATURE.length - 1]!.y - QUADRATURE[0]!.y) / (QUADRATURE.length - 1);
export const SIMPSON = (STEP / 3) * QUADRATURE.reduce((s, r, i) => s + r.inverse * (i === 0 || i === QUADRATURE.length - 1 ? 1 : i % 2 ? 4 : 2), 0);

/** page: where a stage stands on the height it replaces.  The vapor that leaves it is at the top of its slice, the liquid that leaves it at the bottom. */
export interface StageDot { n: number; section: SectionName | "reboiler"; top: number; bottom: number; y: number; x: number }
export function stageDots(r: RefluxRun): StageDot[] {
  const { above, below, y, x } = r.stages, a = r.packed.rectifying.height, b = r.packed.stripping.height;
  return y.map((yk, i): StageDot => {
    if (i < above) return { n: i + 1, section: "rectifying", top: (i * a) / above, bottom: ((i + 1) * a) / above, y: yk, x: x[i]! };
    if (i < above + below) return { n: i + 1, section: "stripping", top: a + ((i - above) * b) / below, bottom: a + ((i - above + 1) * b) / below, y: yk, x: x[i]! };
    return { n: i + 1, section: "reboiler", top: a + b, bottom: a + b, y: yk, x: x[i]! };
  });
}
/** page: the bed read between its recorded rows, at a depth of one of its sections. */
export function bedAt(r: RefluxRun, s: SectionName, z: number, which: "y" | "x"): number {
  const rows = r.packed.bed[s], k = which === "y" ? 1 : 2, i = Math.max(1, rows.findIndex((q) => q[0] >= z - 1e-9)), a = rows[i - 1]!, b = rows[i]!;
  return a[k] + ((b[k] - a[k]) * (z - a[0])) / (b[0] - a[0]);
}
/** page: the largest distance, in mole fraction, between a dot of the stages and the line of the bed. */
export function largestGap(r: RefluxRun): number {
  return Math.max(...stageDots(r).filter((d) => d.section !== "reboiler").flatMap((d) => {
    const s = d.section as SectionName; return [Math.abs(bedAt(r, s, d.top, "y") - d.y), Math.abs(bedAt(r, s, d.bottom, "x") - d.x)];
  }));
}
