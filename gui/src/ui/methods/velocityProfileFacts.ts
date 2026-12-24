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
  velocityProfileFacts -- what the chapter `velocity-profile` (BACKLOG C1062)
  says and draws.  THE ENGINE'S: velocityProfileTable.json, wall quantities of
  one tube with four liquids, recorded by bin/curate/c1062_profile_rows.py.
  THE RECORDER'S: `PROFILES`, the wall stress and the flow curve integrated from
  the wall inward, closed there on the engine's mean and plug velocities.  THE
  PAGE'S: every function marked `page`.  No pipe is computed here.
\*---------------------------------------------------------------------------*/

import table from "./velocityProfileTable.json";

export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
/** `n` significant digits with the trailing zeros kept: 14.70, 0.8500. */
export const sig = (v: number, n = 3): string => (v === 0 ? "0" : v.toFixed(Math.max(0, n - 1 - Math.floor(Math.log10(Number(Math.abs(v).toPrecision(n)))))).replace("-", "−"));

// ---- the engine's rows -------------------------------------------------------------------------------

export type LiquidId = "glycol" | "polymer" | "clay" | "water";
export type LaminarId = "glycol" | "polymer" | "clay";
export const LIQUIDS: readonly LiquidId[] = ["glycol", "polymer", "clay", "water"];
export const THREE: readonly LaminarId[] = ["glycol", "polymer", "clay"];
export const NAME: Record<LiquidId, string> = { glycol: "ethylene glycol", polymer: "polymer solution", clay: "clay slurry", water: "water" };

/** One run.  dP pressure drop by friction, Pa; tauW wall stress, Pa, and rateW wall shear rate, 1/s, only where the engine publishes them. */
export interface Row { v: number; Re: number; f: number; regime: number; dP: number; tauW?: number; rateW?: number; yieldRatio?: number; plugR?: number; plugU?: number }
export interface Profile { tauW: number; rateW: number; mean: number; u: readonly number[] }
export const TUBE = table.tube, R = table.tube.D / 2;
export const LINES: Record<LiquidId, Record<string, Row>> = table.lines;
export const FLUIDS: Record<LiquidId, { rho: number; mu?: number }> = table.fluids;
export const CURVES: Record<LaminarId, { rows: readonly (readonly number[])[]; yield: number }> = table.curves;
export const PROFILES: Record<LaminarId, Record<string, Profile>> = table.profiles;
export const BOOK = table.book, SMALL = table.small, DODGE = table.dodgeMetzner, STOPPED = table.stopped;
export const SPEEDS: readonly string[] = table.speeds.map(String);
/** The velocity of the opening question, m/s. */
export const ASKED = "0.5";
export const rowsOf = (l: LiquidId): Row[] => Object.values(LINES[l]).sort((a, b) => a.v - b.v);
export const row = (l: LiquidId, v: string = ASKED): Row => LINES[l][v]!;
export const profileOf = (l: LaminarId, v: string = ASKED): Profile | undefined => PROFILES[l][v];
/** The profile at the velocity of the question, where all three liquids are laminar. */
export const at = (l: LaminarId): Profile => PROFILES[l][ASKED]!;
export const bar = (pa: number): number => pa / 1e5;
export const YIELD = CURVES.clay.yield;

// ---- the page's arithmetic ------------------------------------------------------------------------------

/** page: volume flow at a mean velocity in the tube, m3/s. */
export const flowOf = (v: number, D = TUBE.D): number => (v * Math.PI * D * D) / 4;
/** page: wall stress from the pressure drop, dP D / (4 L); the engine publishes it only for a liquid with a flow curve. */
export const wallStress = (dP: number, D = TUBE.D, L = TUBE.L): number => (dP * D) / (4 * L);
/** page: local velocity at x = r/R, on the straight line between two of the hundred and one stored points. */
export function uAt(p: Profile, x: number): number { const n = p.u.length - 1, i = Math.min(n - 1, Math.floor(x * n + 1e-9)); return p.u[i]! + (x * n - i) * (p.u[i + 1]! - p.u[i]!); }
/** page: share of the middle's velocity that is reached between the wall and x = r/R. */
export const climb = (p: Profile, x: number): number => uAt(p, x) / p.u[0]!;
/** page: mean velocity from the stored points, rings of the cross-section by Simpson's rule: a second route to `mean`. */
export function meanOf(p: Profile): number { const n = p.u.length - 1; return p.u.reduce((s, u, i) => s + (i === 0 || i === n ? 1 : i % 2 ? 4 : 2) * 2 * u * (i / n), 0) / (3 * n); }
/** page: shear rate at r/R = x for the glycol and the polymer, whose curves are one power of the stress: rate at the wall times x^(1/n). */
export const rateAt = (l: "glycol" | "polymer", x: number): number => at(l).rateW * x ** (l === "glycol" ? 1 : 1 / POWER.n);
/** The polymer's flow curve, tau = m rate^n: page, from the first and the last of its rows. */
export const POWER = ((): { m: number; n: number } => { const r = CURVES.polymer.rows, a = r[0]!, b = r[r.length - 1]!, n = Math.log(b[1]! / a[1]!) / Math.log(b[0]! / a[0]!); return { n, m: a[1]! / a[0]! ** n }; })();
/** The clay's rows are tau = tau_y + m rate^n: page, from the first and the last. */
export const CLAY = ((): { m: number; n: number } => { const r = CURVES.clay.rows, a = r[0]!, b = r[r.length - 1]!, n = Math.log((b[1]! - YIELD) / (a[1]! - YIELD)) / Math.log(b[0]! / a[0]!); return { n, m: (a[1]! - YIELD) / a[0]! ** n }; })();

/** The three rings of the hand example, from the wall inward: edges in m. */
export const RING_EDGES: readonly number[] = [0.020, 0.015, 0.010, 0];
/** page: velocity gained across each ring, the shear rate at its middle times its width, and the sum so far beside the exact profile. */
export function rings(l: "glycol" | "polymer"): { from: number; to: number; middle: number; rate: number; gain: number; sum: number; exact: number }[] {
  let sum = 0;
  return RING_EDGES.slice(1).map((to, i) => { const from = RING_EDGES[i]!, middle = (from + to) / 2, rate = rateAt(l, middle / R), gain = rate * (from - to); sum += gain; return { from, to, middle, rate, gain, sum, exact: uAt(at(l), to / R) }; });
}

/** page: apparent viscosity at the wall, stress over shear rate, Pa s. */
export const apparent = (p: Profile): number => p.tauW / p.rateW;
/** page: effective viscosity tau_w D / (8 v), Pa s. */
export const effective = (tauW: number, v: number, D = TUBE.D): number => (tauW * D) / (8 * v);
/** page: pressure drop below which the clay stands still, 4 tau_y L / D, Pa. */
export const START = (4 * YIELD * TUBE.L) / TUBE.D;
/** page: pressure drop of the laminar law of a Newtonian liquid, 32 mu L v / D^2, Pa. */
export const laminarDrop = (mu: number, v: number, D = TUBE.D, L = TUBE.L): number => (32 * mu * L * v) / (D * D);
export const MU_WATER = FLUIDS.water.mu!, NU_WATER = FLUIDS.water.mu! / FLUIDS.water.rho;
/** The edge of the viscous sublayer in wall units, y u* / nu (Absi 2009). */
export const SUBLAYER = 5;
/** page: friction velocity, m/s, and thickness of the viscous sublayer, m, of water in the tube. */
export function wallLayer(r: Row): { tauW: number; uStar: number; thickness: number; edge: number } {
  const tauW = wallStress(r.dP), uStar = Math.sqrt(tauW / FLUIDS.water.rho); return { tauW, uStar, thickness: (SUBLAYER * NU_WATER) / uStar, edge: SUBLAYER * uStar };
}
/** Every laminar run of the four liquids in the tube. */
export const LAMINAR: readonly { l: LiquidId; r: Row }[] = LIQUIDS.flatMap((l) => rowsOf(l).filter((r) => r.regime === 0).map((r) => ({ l, r })));
export const BEYOND: readonly { l: LiquidId; r: Row }[] = LIQUIDS.flatMap((l) => rowsOf(l).filter((r) => r.regime !== 0).map((r) => ({ l, r })));
