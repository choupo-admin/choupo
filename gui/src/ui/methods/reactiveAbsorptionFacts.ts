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
  reactiveAbsorptionFacts -- the numbers of the chapter `reactive-absorption`
  (BACKLOG C1065).  THE ENGINE'S: reactiveAbsorptionTable.json, native runs
  recorded by bin/curate/c1065_reactive_rows.py.  THE PAGE'S: every function
  marked `page`.  The table also holds, per cell, six numbers that the recorder
  derives from printed columns (k_L, c_OH, c_I, E_i, the share of the gas film and
  the mean over a cell); the legend of the recorder states how.
\*---------------------------------------------------------------------------*/

import table from "./reactiveAbsorptionTable.json";

export const RGAS = 8.314462618, T_TOWER = 298.15;
/** Significant digits, true minus sign. */
export const g = (v: number, n = 3): string => { const s = Number(v.toPrecision(n)); return (Math.abs(s) >= 1e4 ? s.toLocaleString("en-US").replace(/,/g, "\u202f") : String(s)).replace("-", "−"); };
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
const SUP: Record<string, string> = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
/** a × 10^n with n digits of mantissa. */
export const e = (v: number, n = 3): string => { const [a, b] = v.toExponential(n - 1).split("e"); return `${a!.replace("-", "−")} × 10${[...String(Number(b))].map((c) => SUP[c]).join("")}`; };

// ---- the engine's rows ------------------------------------------------------------------------------

/** One cell of a bed.  z m below the top; y, yI mole fraction of CO2 in the gas and at the interface; share of the drop in the gas film;
 *  J mol/(m2 s); kL m/s; kf m3/(mol s); cOH, cI mol/m3; Ei the largest E the hydroxide allows. */
export interface Cell { z: number; y: number; yI: number; share: number; pH: number; E: number; Ha: number; Da: number; J: number; kL: number; kf?: number; cOH?: number; cI?: number; Ei?: number }
export interface Run {
  recovery?: number; Nog?: number; Hog?: number; yIn?: number; ae?: number; D?: number; gasShare?: number; gasShareMean?: number; henry?: number;
  Emin?: number; Emax?: number; HaMin?: number; HaMax?: number; slope?: number; xOut?: number; L?: number; V?: number; cells?: Cell[];
  stopped?: string; cell?: number; of?: number; z?: number; Ha?: number; Da?: number; passes?: number;
}
const RUNS = table.runs as unknown as Record<string, Run>;
export const run = (id: string): Run => { const r = RUNS[id]; if (!r) throw new Error(`no recorded run ${id}`); return r; };
export type Solved = Run & Required<Pick<Run, "recovery" | "Nog" | "Hog" | "yIn" | "ae" | "cells" | "gasShareMean" | "Emin" | "Emax" | "HaMin" | "HaMax" | "henry" | "D">>;
/** A run with a reacting film and a result. */
export const solved = (id: string): Solved => { const r = run(id); if (!r.cells) throw new Error(`run ${id} stopped`); return r as Solved; };
export const recovery = (id: string): number => { const r = run(id).recovery; if (r === undefined) throw new Error(`run ${id} stopped`); return r; };

export const BASE = solved("base"), TOP = table.runs.base.top, LEDGER = table.runs.base.ledger, C0 = BASE.cells[0] as Required<Cell>, CN = BASE.cells[BASE.cells.length - 1] as Required<Cell>;
export const LAW = table.law, BENCH = table.filmBench, AMINE = solved("amine");
export const T7 = solved("T07"), T7_TOP = T7.cells[0] as Required<Cell>, T7_END = T7.cells[T7.cells.length - 1] as Required<Cell>;
export const RICH = solved("rich-10-0.5");

// ---- specification of the shipped tower (packedAbsorber05) ---------------------------------------------------

export const TOWER = { Z: 3, diameter: 0.3, naoh: 0.5, gas: 10, y: 0.01, wash: 0.5 } as const;
export const AREA_T = (Math.PI * TOWER.diameter ** 2) / 4;

// ---- the page's arithmetic -----------------------------------------------------------------------------------

/** page: the largest share of the CO2 that water can take: the liquid leaves in equilibrium with the entering gas. */
export const waterCeiling = (): number => { const w = run("water-3"); return (100 * w.L!) / (w.slope! * w.V!); };
/** page: per cent less CO2 dissolved at one pressure in the caustic of the tower than in almost pure water (the weakest caustic with a result). */
export const lessSoluble = (): number => 100 * (1 - solved("m-0.01").henry / BASE.henry);
/** page: transfer units of the gas film alone and the recovery they allow. */
export const GAS_NTU = (TOP.ky * table.runs.base.ae * AREA_T * TOWER.Z) / (TOP.V * 1000);
export const gasFilmCeiling = (Z: number = TOWER.Z): number => 100 * (1 - Math.exp((-GAS_NTU * Z) / TOWER.Z));
/** page: film thickness, m. */
export const thickness = (c: Required<Cell>, D = BASE.D): number => D / c.kL;
/** page: pseudo-first-order rate constant k_f c_OH, 1/s. */
export const kPrime = (c: Required<Cell>): number => c.kf * c.cOH;
/** page: how far CO2 gets before it reacts, m. */
export const depth = (c: Required<Cell>, D = BASE.D): number => Math.sqrt(D / kPrime(c));
export const crossingTime = (c: Required<Cell>, D = BASE.D): number => thickness(c, D) ** 2 / D;
/** page: moles of CO2 still in the gas over the moles that entered; the nitrogen passes unchanged, so y/(1 - y) is moles of CO2 per mole of it.
 *  The mole fraction of a cell is that of the gas LEAVING it at its upper face, half a cell above its center: at the top it is the outlet. */
export const gasLeft = (y: number, yIn: number): number => (y / (1 - y)) * ((1 - yIn) / yIn);
export const upperFace = (cells: readonly Cell[], c: Cell): number => c.z - cells[0]!.z;
/** page: flux through a gas film whose nitrogen stands still, mol/(m2 s), from the coefficient on mole fractions. */
export const stagnantFlux = (ky: number, y: number, yI: number): number => ky * Math.log((1 - yI) / (1 - y));
/** page: the law of the kinetics record without salts, m3/(kmol s). */
export const K_INF = 10 ** (LAW.A - LAW.B / T_TOWER);
/** page: height for a recovery in per cent, from the height of a transfer unit; N = ln(y_in/y_out). */
export function unitsFor(rec: number, yIn: number = TOWER.y): number { const r = rec / 100, out = ((1 - r) * yIn) / (1 - r * yIn); return Math.log(yIn / out); }
export const heightFor = (rec: number, Hog: number): number => Hog * unitsFor(rec);

/** The towers of the ladder: recorded runs, and the ceiling of the gas film. */
export interface Rung { id: string; name: string; short: string; rec: number }
export const LADDER: readonly Rung[] = [
  { id: "water", name: "water", short: "water", rec: recovery("water-3") },
  { id: "bulk", name: "caustic, reaction in the bulk only", short: "no reaction in the film", rec: recovery("bulk-3") },
  { id: "film", name: "caustic, 0.5 mol/kg", short: "caustic, 0.5 mol/kg", rec: recovery("base") },
  { id: "two", name: "caustic, 2 mol/kg", short: "caustic, 2 mol/kg", rec: recovery("m-2") },
  { id: "gas", name: "gas film alone", short: "gas film alone", rec: gasFilmCeiling() },
];

/** The strengths of the first control, mol/kg; the shipped tower is 0.5. */
export const STRENGTHS: readonly { m: number; id: string }[] = [0.0003, 0.001, 0.003, 0.01, 0.03, 0.1, 0.2, 0.5, 1, 2, 4].map((m) => ({ m, id: m === 0.5 ? "base" : `m-${m}` }));
export const WASHES: readonly { x: number; id: string }[] = [{ x: 0.25, id: "wash-0.25" }, { x: 0.5, id: "wash-0.5" }, { x: 1, id: "base" }, { x: 2, id: "wash-2" }];

/** Recovery against height, three liquids (recorded). */
export const HEIGHTS: readonly { id: string; name: string; at: readonly (readonly [number, string])[] }[] = [
  { id: "two", name: "caustic, 2 mol/kg", at: [[3, "m-2"], [6, "two-6"], [12, "two-12"]] },
  { id: "film", name: "caustic, 0.5 mol/kg", at: [[1, "half-1"], [3, "base"], [6, "half-6"], [12, "half-12"], [24, "half-24"]] },
  { id: "bulk", name: "no reaction in the film", at: [[3, "bulk-3"], [6, "bulk-6"], [12, "bulk-12"]] },
  { id: "water", name: "water", at: [[3, "water-3"], [12, "water-12"]] },
];

// ---- the twelve measured runs -----------------------------------------------------------------------------------

export interface Paper { wash: number; t: number; naoh: number; measured: number; closure: number }
export const TAGS = ["T01", "T02", "T03", "T04", "T05", "T06", "T07", "T08", "T09", "T10", "T11", "T12"] as const;
export type Tag = (typeof TAGS)[number];
export const short = (t: string): string => `T${Number(t.slice(1))}`;
export const paper = (t: Tag): Paper => table.paper[t];
export const WITH_NUMBER = TAGS.filter((t) => run(t).recovery !== undefined), WITHOUT = TAGS.filter((t) => run(t).recovery === undefined);
export const deviation = (t: Tag): number => recovery(t) - paper(t).measured;
export const MEAN_DEVIATION = WITH_NUMBER.reduce((s, t) => s + Math.abs(deviation(t)), 0) / WITH_NUMBER.length;
/** What a stopped run says, shortened by the page. */
export function stopWords(r: Run): string {
  return r.stopped === "slow" ? `stopped ${f(r.z!, 1)} m below the top: Ha ${f(r.Ha!, 2)} is below 3 and Da ${f(r.Da!, 1)} is below 10`
    : `stopped after ${r.passes} passes: the transfer of the column and that of the film did not agree`;
}
/** page: the factor on the flux of the whole bed at which the model would give the measured recovery, read between recorded runs on ln(1 - recovery). */
export function factorFor(tag: "T01" | "T04" | "T09" | "T10"): number {
  const N = (r: number): number => -Math.log(1 - r / 100), hs = tag === "T01" ? [1, 0.8, 0.6, 0.5, 0.4] : [1, 0.6, 0.5], want = N(paper(tag).measured);
  const p = hs.map((h) => [h, N(recovery(h === 1 ? tag : `${tag}-height-${h}`))] as const);
  const i = p.findIndex(([, n]) => n <= want), a = p[i - 1]!, b = p[i]!;
  return b[0] + ((a[0] - b[0]) * (want - b[1])) / (a[1] - b[1]);
}
export const FACTORED = ["T01", "T04", "T09", "T10"] as const;
/** The recovery of T1 with the rate constant at the two ends of the scatter of its own record. */
export const T1_BAND = [recovery("T01-slow"), recovery("T01-fast")] as const;
/** page: the scatter as a factor. */
export const SCATTER = 10 ** LAW.scatter;

/** Every recorded cell with a reacting film on caustic: the points of the E against Ha figure. */
export const CLOUD: readonly { id: string; Ha: number; E: number }[] = Object.entries(RUNS).filter(([id, r]) => r.cells && id !== "amine" && !id.includes("-height-") && !/^T01-/.test(id) && id !== "grid-80")
  .flatMap(([id, r]) => r.cells!.map((c) => ({ id, Ha: c.Ha, E: c.E })));

/** page: what four times the hydroxide does to the resistance at the top of the tower, factor by factor. */
export const STRONGER = (() => {
  const two = solved("m-2"), a = C0, b = two.cells[0] as Required<Cell>, hydroxide = Math.sqrt(b.cOH / a.cOH), salt = Math.sqrt(b.kf / a.kf), solubility = BASE.henry / two.henry, liquid = hydroxide * salt * solubility;
  return { hydroxide, salt, solubility, liquid, height: a.share + (1 - a.share) / liquid, recorded: two.Hog / BASE.Hog };
})();

// ---- between the film and the bulk (BACKLOG C677): another tower, packedAbsorber08_liquid_reaction -----------------------------

/** One recorded bed whose liquid reacts by a first-order law with an ILLUSTRATIVE constant.  recovery %; film, bulk mol/s reacted in each place;
 *  filmVolume the largest share of the film in the liquid; cells: depth m, and mol/(m s) reacted per meter of bed in the film and in the bulk. */
export interface Regime { recovery: number; Ha?: number; film?: number; bulk?: number; filmVolume?: number; Tmax: number; cells?: { z: number; film: number; bulk: number }[]; stopped?: string }
const REGIMES = table.regimes as unknown as Record<string, Regime>;
export const regime = (id: string): Regime => { const r = REGIMES[id]; if (!r) throw new Error(`no recorded bed ${id}`); return r; };
export type LiquidRun = Regime & Required<Pick<Regime, "Ha" | "film" | "bulk" | "filmVolume" | "cells">>;
export const liquidRun = (kx: number): LiquidRun => regime(`liquid-${kx}`) as LiquidRun;
const constants = (locus: string): number[] => Object.keys(REGIMES).filter((k) => k.startsWith(`${locus}-`) && !REGIMES[k]!.stopped).map((k) => Number(k.slice(locus.length + 1))).sort((a, b) => a - b);
/** The rate constants with a result, kmol/(m3 s) per unit of mole fraction: film and bulk, and the bulk only. */
export const KX = constants("liquid"), KX_BULK = constants("bulk"), KX_SHIPPED = 600;
export const NO_REACTION = regime("none").recovery, MIDDLE = liquidRun(KX_SHIPPED), HALFWAY = table.regimes["liquid-600"].cell;
export const LIQUID_BED = { Z: 4, diameter: 0.6 } as const;
/** page: per cent of what reacts that reacts in the film. */
export const filmPart = (r: LiquidRun): number => (100 * r.film) / (r.film + r.bulk);
/** page: Ha goes with the square root of the constant; used to place a run with the reaction in the bulk only. */
export const haOf = (kx: number): number => MIDDLE.Ha * Math.sqrt(kx / KX_SHIPPED);
/** page: the film of one cell in closed form, from its coefficient, its constant and its two ends.  Fluxes in mmol/(m2 s). */
export const BY_HAND = (() => {
  const c = HALFWAY, Ha = Math.sqrt(c.kPrime * c.D) / c.kL, a = Ha / Math.tanh(Ha), b = Ha / Math.sinh(Ha), k = 1e6 * c.kL * c.cL;
  const N0 = k * (a * c.xI - b * c.x), Nd = k * (b * c.xI - a * c.x);
  return { Ha, a, b, k, N0, Nd, share: 100 * (1 - Nd / N0), thickness: c.D / c.kL, depth: Math.sqrt(c.D / c.kPrime), volume: (100 * c.ae * (c.D / c.kL)) / c.holdup, printed: (100 * c.film) / (c.film + c.bulk) };
})();
/** page: the share of the film when the bulk holds none of the gas, %. */
export const emptyBulk = (Ha: number): number => 100 * (1 - 1 / Math.cosh(Ha));

/** The concentrations inside the film of the top cell of the shipped tower, as the run prints them: depth over thickness, mol/m3. */
export const PROFILE = table.runs.base.film as readonly { s: number; CO2: number; OH: number }[], PRINTED_THICKNESS = table.runs.base.filmThickness;
// ---- three films at the bottom of the tower, where the gas enters (BACKLOG C1096) -------------------------------------------------

/** The concentration of free CO2 across one liquid film: cI at the surface, cB in the bulk, mol/m3; J into the liquid, mol/(m2 s).
 *  `profile` is what the run prints inside the film.  Without it the film is inert, and the page joins the two ends by a straight line. */
export interface OneFilm { id: string; cI: number; cB: number; J: number; profile?: readonly { s: number; CO2: number }[] }
export const FILM_STRENGTHS: readonly { m: number; id: string }[] = [{ m: 0.1, id: "m-0.1" }, { m: 0.5, id: "base" }, { m: 2, id: "m-2" }];
/** page: the three towers share the packing and the flows, so the film coefficient of the shipped tower serves the two that print none. */
export const threeFilms = (id: string): { water: OneFilm; bulk: OneFilm; film: OneFilm; E: number; thickness: number } => {
  const kL = CN.kL, w = table.runs["water-3"].bottom, b = table.runs["bulk-3"].bottom, r = solved(id), c = r.cells[r.cells.length - 1] as Required<Cell>;
  return {
    water: { id: "water", cI: (w.xI * w.kx) / kL, cB: (w.x * w.kx) / kL, J: w.J }, bulk: { id: "bulk", cI: b.J / kL, cB: 0, J: b.J },
    film: { id: "film", cI: c.cI, cB: 0, J: c.J, profile: (RUNS[id] as unknown as { filmBottom: { s: number; CO2: number }[] }).filmBottom }, E: c.E, thickness: BASE.D / kL,
  };
};

/** page: the printed curve read between its points. */
export function freeAt(s: number): number {
  const i = Math.max(1, PROFILE.findIndex((p) => p.s >= s)), a = PROFILE[i - 1]!, b = PROFILE[i]!;
  return a.CO2 + ((b.CO2 - a.CO2) * (s - a.s)) / (b.s - a.s);
}
