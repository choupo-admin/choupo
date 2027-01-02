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
  diffusionFilmsFacts -- the numbers of the chapter `diffusion-and-films`
  (BACKLOG C1062).  THE ENGINE'S: every row of diffusionFilmsTable.json,
  recorded by bin/curate/c1062_diffusion_rows.py; the recommended gas values in
  it are those of Marrero and Mason (1972).  THE PAGE'S: the random walk, the
  distance sqrt(D t), the film thickness D/k and every function marked `page`.
\*---------------------------------------------------------------------------*/

import table from "./diffusionFilmsTable.json";
import { KB, R, meanSpeed } from "./kineticTheoryGas.js";

/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
/** `n` significant digits without an exponent. */
export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
const SUP: Record<string, string> = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
/** Scientific notation, `d` decimals. */
export const e = (v: number, d = 2): string => { const [m, p] = v.toExponential(d).split("e"); return `${m!.replace("-", "−")} × 10${[...p!.replace("+", "")].map((c) => SUP[c]).join("")}`; };

// ---- the engine's rows ------------------------------------------------------------------------------

export const GAS = table.gas, LIQ = table.liquid, MIX = table.mixture, FILMS = table.films, CELL = table.cell;
export const WATER_AIR = table.waterAir, STOPS = table.refusals, RECORDS = table.gas.records;
export type PairId = keyof typeof table.gas.pairs;
export type SoluteId = keyof typeof table.liquid.inWater;
export type IonId = keyof typeof table.cell.ions;
export const PAIRS = Object.keys(table.gas.pairs) as PairId[];
export const SOLUTES = Object.keys(table.liquid.inWater) as SoluteId[];
export const RECOMMENDED = table.recommendedGas, MEASURED = table.measuredLiquid;
export type HeldId = keyof typeof table.recommendedGas["298.15"];
export const HELD = Object.keys(table.recommendedGas["298.15"]) as HeldId[];

const at = (axis: readonly number[], v: number): number => { const i = axis.findIndex((q) => Math.abs(q - v) < 1e-6); if (i < 0) throw new Error(`no recorded row at ${v}`); return i; };
/** D of a gas pair at 1 atm, m2/s, a recorded row. */
export const gasD = (p: PairId, T = 298.15): number => GAS.pairs[p].D[at(GAS.T, T)]!;
/** D of a gas pair at 298.15 K and a recorded pressure (Pa). */
export const gasDp = (p: PairId, P: number): number => GAS.pairs[p].Dp[at(GAS.P, P)]!;
/** Moles of gas in a cubic meter at 298.15 K, from the recorded molar volume. */
export const density = (P: number): number => 1 / GAS.v[at(GAS.P, P)]!;
/** D0 of a solute in water, m2/s, a recorded row. */
export const liqD = (s: SoluteId, T = 298.15): number => LIQ.inWater[s][at(LIQ.T, T)]!;
/** Viscosity of water, Pa s, a recorded row. */
export const muWater = (T = 298.15): number => LIQ.mu[at(LIQ.T, T)]!;

/** Subscripts for the formulas of the gases. */
export const NAME: Record<string, string> = { H2: "H₂", N2: "N₂", O2: "O₂", CO2: "CO₂", CH4: "CH₄", CO: "CO", air: "air", water: "water", acetone: "acetone", toluene: "toluene", methanol: "methanol", ethanol: "ethanol", benzene: "benzene" };
export const pairName = (p: string): string => p.split("-").map((c) => NAME[c]!).join(" in ");

// ---- the random walk --------------------------------------------------------------------------------

/** page: where the 2^n walks of n unit steps end; [position, number of walks]. */
export function walks(n: number): [number, number][] {
  let row = new Map<number, number>([[0, 1]]);
  for (let i = 0; i < n; i++) { const next = new Map<number, number>(); for (const [x, c] of row) for (const s of [-1, 1]) next.set(x + s, (next.get(x + s) ?? 0) + c); row = next; }
  return [...row].sort((a, b) => a[0] - b[0]);
}
/** page: mean of the squared distances of all walks of n steps. */
export const meanSquare = (n: number): number => { const w = walks(n); return w.reduce((s, [x, c]) => s + c * x * x, 0) / w.reduce((s, [, c]) => s + c, 0); };

/** page: a cloud of walkers after n steps: percent of all walks that end at each distance, the mean of the distances and the root of the mean square. */
export function cloud(n: number): { at: [number, number][]; mean: number; rms: number } {
  const w = walks(n), all = w.reduce((s, [, c]) => s + c, 0);
  return { at: w.map(([x, c]) => [x, (100 * c) / all]), mean: w.reduce((s, [x, c]) => s + x * c, 0) / all, rms: Math.sqrt(meanSquare(n)) };
}
export const CLOUD_STEPS = [1, 4, 16, 100] as const;

// ---- distance and time -------------------------------------------------------------------------------

export const GAS_CASE: PairId = "water-air", LIQUID_CASE: SoluteId = "ethanol";
/** Declared by the chapter: the tortuosity of a porous solid whose pores hold the liquid. */
export const TORTUOSITY = 3;
export const D_GAS = gasD(GAS_CASE), D_LIQUID = liqD(LIQUID_CASE), D_PORE = D_LIQUID / TORTUOSITY;
/** page: diffusion distance, m. */
export const reach = (D: number, t: number): number => Math.sqrt(D * t);
/** page: diffusion time over a length, s. */
export const timeOver = (L: number, D: number): number => (L * L) / D;

export const YEAR = 365 * 24 * 3600;
export const TIMES = [
  { id: "ms", label: "1 ms", t: 1e-3 }, { id: "s", label: "1 s", t: 1 }, { id: "min", label: "1 min", t: 60 },
  { id: "h", label: "1 h", t: 3600 }, { id: "day", label: "1 day", t: 86400 }, { id: "year", label: "1 year", t: YEAR },
] as const;
export type TimeId = (typeof TIMES)[number]["id"];

/** A length with the unit a reader would choose, `n` significant digits. */
export function length(m: number, n = 2): string {
  if (m < 1e-6) return `${g(m * 1e9, n)} nm`;
  if (m < 9.95e-5) return `${g(m * 1e6, n)} µm`;
  if (m < 0.01) return `${g(m * 1e3, n)} mm`;
  if (m < 1) return `${g(m * 1e2, n)} cm`;
  return `${g(m, n)} m`;
}
/** A film thickness carries three digits wherever it is shown: ratios of two films are worked from it. */
export const filmLength = (m: number): string => length(m, 3);
/** A time with the unit a reader would choose. */
export function duration(s: number): string {
  if (s < 1e-3) return `${g(s * 1e6, 2)} µs`;
  if (s < 90) return `${g(s, 2)} s`;
  if (s < 5400) return `${g(s / 60, 2)} min`;
  if (s < 48 * 3600) return `${g(s / 3600, 2)} h`;
  if (s < YEAR) return `${g(s / 86400, 2)} days`;
  return `${g(s / YEAR, 2)} years`;
}

// ---- a gas by kinetic theory ----------------------------------------------------------------------------

//  The mean speed and the free path of a gas have one home, the chapter `kinetic-theory`.
export { KB, R, meanSpeed };
/** page: the free path that a diffusivity implies in the simple picture D = v lambda / 3, m.  It is not the path from a collision diameter. */
export const freePathFromD = (D: number, v: number): number => (3 * D) / v;
/** page: Fuller's mean molar mass, g/mol. */
export const meanMass = (a: number, b: number): number => 2 / (1 / a + 1 / b);

// ---- a liquid as a sphere in a viscous fluid ---------------------------------------------------------------

/** page: radius of the sphere that the Stokes-Einstein relation gives, m. */
export const sphereRadius = (D: number, T: number, mu: number): number => (KB * T) / (6 * Math.PI * mu * D);

// ---- estimate against measurement ---------------------------------------------------------------------------

/** page: relative deviation of an estimate, %. */
export const deviation = (estimate: number, measured: number): number => 100 * (estimate / measured - 1);
export const heldAt = (p: HeldId, T: 298.15 | 448.15): number => deviation(gasD(p, T), RECOMMENDED[String(T) as "298.15" | "448.15"][p].D);

// ---- a stagnant gas ---------------------------------------------------------------------------------------------

/** page: flux through a gas that stands still, from the mole fraction y1 to y2: (c D/delta) ln((1 - y2)/(1 - y1)), over the dilute formula. */
export const stagnantFactor = (y1: number, y2 = 0): number => Math.log((1 - y2) / (1 - y1)) / (y1 - y2);

// ---- films ---------------------------------------------------------------------------------------------------

/** page: thickness of the film that a coefficient implies, m. */
export const film = (D: number, k: number): number => D / k;
/** page: exponent n of k ~ D^n between two points. */
export const exponent = (D1: number, k1: number, D2: number, k2: number): number => Math.log(k2 / k1) / Math.log(D2 / D1);
export const exponentOf = (D: readonly number[], k: readonly number[]): number => exponent(D[0]!, k[0]!, D[D.length - 1]!, k[k.length - 1]!);
/** page: concentration at a wall that lets the concentration cp pass: (cm - cp)/(cb - cp) = exp(Jv/k), mol/m3. */
export const wallConcentration = (cb: number, cp: number, Jv: number, k: number): number => cp + (cb - cp) * Math.exp(Jv / k);
/** page: contact time that the penetration picture gives, s. */
export const contactTime = (D: number, k: number): number => (4 * D) / (Math.PI * k * k);

export type PictureId = "film" | "penetration" | "layer";
export const PICTURES: readonly { id: PictureId; name: string; n: number; power: string }[] = [
  { id: "film", name: "stagnant film", n: 1, power: "1" }, { id: "penetration", name: "penetration", n: 1 / 2, power: "1/2" }, { id: "layer", name: "boundary layer", n: 2 / 3, power: "2/3" },
];
export const IONS: readonly IonId[] = ["dye", "Na", "Cl"];
export const ION_NAME: Record<IonId, string> = { dye: "dye", Na: "sodium ion", Cl: "chloride ion" };
export const cellFilm = (i: IonId): number => film(CELL.ions[i].D, CELL.ions[i].k);

/** The thicknesses of the figure of section 7, from the thinnest to the thickest. */
export const THICKNESSES: readonly { id: string; name: string; phase: "liquid" | "gas"; d: number }[] = [
  { id: "ring-liquid", name: "ring packing, liquid side", phase: "liquid" as const, d: film(FILMS.SuperRing.DL[1]!, FILMS.SuperRing.kL[1]!) },
  { id: "sheet-liquid", name: "sheet packing, liquid side", phase: "liquid" as const, d: film(FILMS.Mellapak.DL[1]!, FILMS.Mellapak.kL[1]!) },
  { id: "dye", name: "stirred cell, dye", phase: "liquid" as const, d: cellFilm("dye") },
  { id: "Na", name: "stirred cell, sodium ion", phase: "liquid" as const, d: cellFilm("Na") },
  { id: "Cl", name: "stirred cell, chloride ion", phase: "liquid" as const, d: cellFilm("Cl") },
  { id: "ring-gas", name: "ring packing, gas side", phase: "gas" as const, d: film(FILMS.SuperRing.DG[1]!, FILMS.SuperRing.kG[1]!) },
  { id: "sheet-gas", name: "sheet packing, gas side", phase: "gas" as const, d: film(FILMS.Mellapak.DG[1]!, FILMS.Mellapak.kG[1]!) },
];
