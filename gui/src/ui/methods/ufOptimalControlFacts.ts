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
/*---------------------------------------------------------------------------*\
  ufOptimalControlFacts -- what the chapter `uf-optimal-control` (BACKLOG C1009)
  says and draws.  THE ENGINE'S: ufOptimalControlTable.json, native runs recorded
  by bin/curate/c1009_uf_rows.py.  Every time, volume, flux, fitted number, c_g/e
  and largest product C J is a row of it.  THE PAGE'S, marked so where it is
  shown: the straight line through two readings, sums and ratios of rows, the
  area for another time (every rate of the batch is proportional to the area),
  and the hand laws that stand beside a run (`...ByHand`).  The readings of the
  two designs are SYNTHETIC: the engine's flux on a declared rig with noise.
\*---------------------------------------------------------------------------*/

import { optimumTotalTime } from "./experiments/ufBenchModel.js";
import table from "./ufOptimalControlTable.json";

/** n significant digits, true minus sign. */
export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
/** A whole number of n significant digits with a narrow no-break space between the thousands. */
export const k = (v: number, n = 3): string => String(Math.round(Number(v.toPrecision(n)))).replace(/\B(?=(\d{3})+$)/g, "\u202f");
/** m/s to L/(m² h). */
export const lmh = (ms: number): number => ms * 3.6e6;
/** Hours as "1 h 12 min", or minutes below one hour. */
export const minutes = (h: number): string => `${f(60 * h, 0)} min`;

// ---- the engine's rows ------------------------------------------------------------------------------

export interface Recipe { at: number; t: number; t1: number; t2: number; t3: number; V: number; N: number; water: number; J: number; product: number; C: number; salt: number; closure: number }
export interface Reading { tmp: number; C: number; J: number }
export interface Fit { k: number; k_ci: number; cg: number; cg_ci: number; rms: number; heldOut_pct: number; cMin: number; cMax: number; best: number; best_ci: number; n: number; corr: number }
export interface Law { tmp: number; best: number; max: number; passed: number; gelOverE: number; rows: readonly (readonly [number, number, number])[] }
export type DesignId = "A" | "B";
export type EndId = "last" | "thenConc";

export const CASES = table.cases, RIG = table.rig, TASK = table.task, BENCH = table.bench, AFTERNOON = table.afternoon, FIRST = table.washFirst, AREA_RUN = table.area, RECORD = table.record;
export const DESIGNS = table.designs as Readonly<Record<DesignId, readonly Reading[]>>;
export const FITS = table.fits as Readonly<Record<DesignId, Fit>>;
/** The same readings fitted with c_g held at the low and at the high end of its interval: k alone is free. */
export const ENDS = table.ends as Readonly<Record<DesignId, readonly { cg: number; k: number; rms: number }[]>>;
export const LAW = table.law as unknown as readonly Law[];
export const law = (tmp: number): Law => LAW.find((r) => r.tmp === tmp)!;
export const GRID = { last: table.last, thenConc: table.thenConc } as Readonly<Record<EndId, readonly Recipe[]>>;
export const recipe = (end: EndId, at: number): Recipe => GRID[end].find((r) => Math.abs(r.at - at) < 1e-6)!;
/** The row of the grid with the least total time. */
export const least = (end: EndId): Recipe => GRID[end].reduce((a, b) => (b.t < a.t ? b : a));
/** The three-arc recipe with the switch of a fit: as each model promises it (low end, fit, high end) and as the rig makes it. */
export const MODELS = table.models as Readonly<Record<DesignId, { at: number; promised: readonly Recipe[]; comes: Recipe }>>;
/** c_g/e of the rig, printed by the unit. */
export const GEL_OVER_E = law(5).gelOverE;
export const K = lmh(RIG.k), CG = RIG.cg, LP = RIG.Lp;

// ---- the page's arithmetic ----------------------------------------------------------------------------

/** Polymer in the vessel, g: the charge's concentration times its volume. */
export const MASS = TASK.V0 * TASK.C0;
/** page: the two numbers of the straight line J = k ln c_g - k ln C through two readings. */
export function twoPoints(a: { C: number; J: number }, b: { C: number; J: number }): { k: number; cg: number } {
  const slope = (a.J - b.J) / Math.log(b.C / a.C);
  return { k: slope, cg: b.C * Math.exp(b.J / slope) };
}
/** page: the plateau law with numbers k in L/(m² h) and c_g in g/L, for the fitted lines and the hand checks. */
export const plateauByHand = (C: number, kk: number, cg: number): number => kk * Math.log(cg / C);
/** Mean of the readings of a design at one concentration (its three pressures). */
export function meanAt(d: DesignId, C: number): { C: number; J: number } {
  const r = DESIGNS[d].filter((p) => Math.abs(p.C / C - 1) < 0.05);
  return { C: r[0]!.C, J: r.reduce((s, p) => s + p.J, 0) / r.length };
}
/** page: the concentration of the least time when the wash is the last step, from the diavolumes the run needed at c_g/e. */
export const N_WASH = GRID.last.find((r) => Math.abs(r.at - GEL_OVER_E) < 1e-3)!.N;
export const LAST_BY_HAND = optimumTotalTime(CG, N_WASH, TASK.C0);
/** page: area for the plan to last `hours`; every rate of the batch is proportional to the area. */
export const areaFor = (t: number, hours: number): number => RIG.area * t / hours;
/** The rows that no other row beats in time and in water together. */
export const front = (end: EndId): Recipe[] => GRID[end].filter((r) => !GRID[end].some((q) => q !== r && q.t <= r.t && q.water <= r.water));
/** Hours lost against the least row by a recipe on the same rig. */
export const regret = (r: Recipe, end: EndId = "thenConc"): number => r.t - least(end).t;
/** The row of least water that still ends within `hours`. */
export const within = (hours: number, end: EndId = "thenConc"): Recipe => GRID[end].filter((r) => r.t <= hours).reduce((a, b) => (b.water < a.water ? b : a));
/** page: diavolumes for a salt that the membrane does not hold back. */
export const diavolumesByHand = (from: number, to: number): number => Math.log(from / to);
/** page: hours of a wash of N diavolumes at concentration C and flux J, with the polymer mass and the area of the rig. */
export const washByHand = (N: number, C: number, J: number): number => N * MASS / (RIG.area * C * J);
/** page: near its summit x = 0 the product C J falls as 1 - x²/2, with x = C/(c_g/e) - 1, so the wash lengthens by x²/2. */
export const flatByHand = (C: number): number => (C / GEL_OVER_E - 1) ** 2 / 2;
/** page: concentration at which a pressure below k/L_p stops setting the flux. */
export const cornerByHand = (tmp: number): number => CG * Math.exp(-LP * tmp / K);
/** page: the most and the least area that a fit asks for `hours`, from its announced times. */
export const promisedAreas = (d: DesignId, hours: number): readonly number[] => MODELS[d].promised.map((r) => areaFor(r.t, hours));
