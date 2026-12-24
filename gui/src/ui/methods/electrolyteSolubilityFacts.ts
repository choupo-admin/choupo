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
  electrolyteSolubilityFacts -- measured solubilities of gypsum and halite
  beside two models (BACKLOG C1060), read by the chapters
  electrolyte-parameter-sets and electrolyte-temperature.  THE ENGINE'S and the
  tables': electrolyteSolubilityTable.json, by bin/curate/c1060_solubility_rows.py.
  THE PAGE'S: ratios, means, the exchange of two constants, and linear
  interpolation between two runs.  No JSX here.
\*---------------------------------------------------------------------------*/

import table from "./electrolyteSolubilityTable.json";

export type Model = "pitzer" | "set";
export type Solid = "gypsum" | "halite";
export interface Answer { s: number; logK: number; gamma: number; siAnhydrite?: number }
export type CurveRow = { T: number } & Record<Model, Answer>;
export type MeasuredRow = CurveRow & { measured: number };
interface SolidTable { rows: MeasuredRow[]; curve: CurveRow[] }

export const SOLIDS: Readonly<Record<Solid, SolidTable>> = { gypsum: table.gypsum as SolidTable, halite: table.halite as SolidTable };
export const BRINE = table.brine;
export const LINES = table.lines;
export const celsius = (T: number): number => T - 273.15;
export const off = (model: number, measured: number): number => 100 * (model / measured - 1);

/** The measured row nearest to a temperature in Celsius. */
export function rowAt(solid: Solid, tc: number): MeasuredRow {
  return SOLIDS[solid].rows.reduce((a, b) => (Math.abs(celsius(b.T) - tc) < Math.abs(celsius(a.T) - tc) ? b : a));
}
/** Relative deviation of a model from a measured row, in per cent, with its sign. */
export const deviation = (r: MeasuredRow, m: Model): number => off(r[m].s, r.measured);

// ---- one solid, two constants, two coefficients: gypsum in water at 25 °C -----------------------------
export const WATER_25 = rowAt("gypsum", 25);
/** Solubility in water from a constant and a mean activity coefficient; the water activity is within 0.1 % of 1 there. */
export const solubilityOf = (logK: number, gamma: number): number => 10 ** (logK / 2) / gamma;
export const CROSSED = {
  setConstant: solubilityOf(WATER_25.set.logK, WATER_25.pitzer.gamma),
  pitzerConstant: solubilityOf(WATER_25.pitzer.logK, WATER_25.set.gamma),
};
export const CONSTANT_RATIO = 10 ** (WATER_25.set.logK - WATER_25.pitzer.logK);
export const COEFFICIENT_RATIO = WATER_25.set.gamma / WATER_25.pitzer.gamma;

// ---- gypsum in NaCl at 35 °C, against Zen (1965) ---------------------------------------------------------
export const SALT_FROM = 1;                 // mol/kg of NaCl: the rows judged
const salty = BRINE.zen.filter((r) => r.nacl >= SALT_FROM);
export const ZEN_COUNT = BRINE.zen.length, SALTY_COUNT = salty.length;
const inWater = BRINE.zen.filter((r) => r.nacl === 0).map((r) => r.measured);
export const ZEN_WATER = { n: inWater.length, low: Math.min(...inWater), high: Math.max(...inWater) };
export const saltMean = (m: Model): number => salty.reduce((a, r) => a + off(r[m], r.measured), 0) / salty.length;
export const saltSpread = (m: Model): number => salty.reduce((a, r) => a + Math.abs(off(r[m], r.measured)), 0) / salty.length;
export const SALT_RANGE = { low: Math.min(...salty.map((r) => off(r.set, r.measured))), high: Math.max(...salty.map((r) => off(r.set, r.measured))) };
export const BRINE_END = BRINE.curve[BRINE.curve.length - 1]!;
/** The mean of the measured rows inside a band of NaCl molality. */
export function zenMean(lo: number, hi: number): { n: number; nacl: number; measured: number } {
  const r = BRINE.zen.filter((x) => x.nacl >= lo && x.nacl <= hi), mean = (k: "nacl" | "measured"): number => r.reduce((a, x) => a + x[k], 0) / r.length;
  return { n: r.length, nacl: mean("nacl"), measured: mean("measured") };
}

// ---- temperature: what the constant and the coefficient do between two measured rows ------------------------
export interface Split { root: number; coefficient: number; both: number }
export const SPAN: Readonly<Record<Solid, { cold: MeasuredRow; hot: MeasuredRow }>> = {
  gypsum: { cold: rowAt("gypsum", 25), hot: rowAt("gypsum", 100) },
  halite: { cold: rowAt("halite", 25), hot: rowAt("halite", 100) },
};
/** The factor on the solubility from the root of the constant and from the coefficient; `both` is the model's own ratio. */
export function split(solid: Solid, m: Model): Split {
  const { cold, hot } = SPAN[solid];
  return { root: 10 ** ((hot[m].logK - cold[m].logK) / 2), coefficient: cold[m].gamma / hot[m].gamma, both: hot[m].s / cold[m].s };
}
export const measuredRatio = (solid: Solid): number => SPAN[solid].hot.measured / SPAN[solid].cold.measured;

/** Temperature, in Celsius, at which gypsum and anhydrite hold the same water: the saturation index of anhydrite crosses zero. */
export function exchangeC(m: Model): number {
  const c = SOLIDS.gypsum.curve, k = c.findIndex((r) => r[m].siAnhydrite! > 0), a = c[k - 1]!, b = c[k]!;
  const [ya, yb] = [a[m].siAnhydrite!, b[m].siAnhydrite!];
  return celsius(a.T + (b.T - a.T) * (0 - ya) / (yb - ya));
}
/** The grid temperature, in Celsius, at which a quantity of a curve is largest. */
export function topC(solid: Solid, m: Model, k: "s" | "logK"): number {
  return Math.round(celsius(SOLIDS[solid].curve.reduce((a, b) => (b[m][k] > a[m][k] ? b : a)).T));
}

// ---- the heat of dissolution on the set, from the record of its solids ------------------------------------------
const H = table.heats;
const reaction = (k: "H" | "Cp"): Record<Solid, number> => ({
  gypsum: H.Ca[k] + H.SO4[k] + 2 * H.H2O[k] - H.gypsum[k],
  halite: H.Na[k] + H.Cl[k] - H.halite[k],
});
/** kJ/mol and J/(mol K), at 25 °C. */
export const HEAT = reaction("H"), HEAT_CP = reaction("Cp");
/** Where the heat of dissolution passes through zero if its heat capacity keeps the value of 25 °C, in Celsius. */
export const zeroHeatC = (solid: Solid): number => 25 - 1000 * HEAT[solid] / HEAT_CP[solid];

export const SOURCES = {
  gypsum: "CRC Handbook of Chemistry and Physics, 82nd ed. (2001), p. 8-104, a compilation",
  halite: "Farelo, von Brachel and Offermann (1993), Table 1",
  zen: "Zen (1965), Table 8",
};
