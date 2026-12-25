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
  operatingWindowFacts -- what the chapter `operating-window` (BACKLOG C417,
  C218) says and draws.  THE ENGINE'S: operatingWindowTable.json, native runs
  recorded by bin/curate/c417_window_rows.py.  THE SOURCES': `PUBLISHED`, the
  only operating windows the page may print, each read in its document.  THE
  PAGE'S: conversions from mole fractions, crossings by linear interpolation,
  sums of heats; every such function is marked `page`.
\*---------------------------------------------------------------------------*/

import table from "./operatingWindowTable.json";

export const KELVIN = 273.15;
/** Three significant digits, true minus sign. */
export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
export const pct = (v: number, d = 0): string => `${f(100 * v, d)} %`;
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** 2.2 × 10⁻¹⁵ */
export function sci(v: number, n = 2): string {
  const [m, e] = v.toExponential(n - 1).split("e") as [string, string];
  return `${m} × 10${e.startsWith("-") ? "⁻" : ""}${[...String(Math.abs(Number(e)))].map((c) => SUP[Number(c)]).join("")}`;
}
export const c = (kelvin: number): number => kelvin - KELVIN;
/** page: straight line through two points. */
const between = (x: number, x0: number, y0: number, x1: number, y1: number): number => y0 + (y1 - y0) * (x - x0) / (x1 - x0);

// ---- ln K -----------------------------------------------------------------------------------------------

export type ReactionId = "ammonia" | "so3" | "ammoniaToNO" | "ammoniaToN2" | "no2" | "airNO" | "methanol" | "ethyleneOxide" | "ethyleneBurnt" | "cumene" | "dipropylated";
export const T_LNK: readonly number[] = table.reactions.T;
export const REACTIONS = table.reactions.rows as readonly { id: ReactionId; dH298: number; lnK: number[] }[];
export const reaction = (id: ReactionId): (typeof REACTIONS)[number] => REACTIONS.find((r) => r.id === id)!;
export const lnK = (id: ReactionId, T: number): number => reaction(id).lnK[T_LNK.indexOf(T)]!;
/** Heat released at 25 °C, kJ per mole of the reaction as written, positive for an exothermic reaction. */
export const heatOf = (id: ReactionId): number => -reaction(id).dH298;
/** page: temperature (K) at which ln K = 0, linear in 1/T between the two rows with a change of sign; null where there is none. */
export function crossing(id: ReactionId): { T: number; cold: number; hot: number } | null {
  const y = reaction(id).lnK, i = y.findIndex((v, k) => k > 0 && y[k - 1]! * v < 0);
  if (i < 1) return null;
  return { T: 1 / between(0, y[i - 1]!, 1 / T_LNK[i - 1]!, y[i]!, 1 / T_LNK[i]!), cold: T_LNK[i - 1]!, hot: T_LNK[i]! };
}

// ---- how far ------------------------------------------------------------------------------------------------

export interface GasRow { bar: number; t: number; real: number | null; ideal: number }
/** Mole fraction of NH3 at equilibrium from N2 : H2 = 1 : 3; `real` on Soave-Redlich-Kwong. */
export const NH3: readonly GasRow[] = table.nh3;
/** Conversion of CO at equilibrium from CO : H2 = 1 : 2; `real` is null where a liquid forms and the run stops. */
export const METHANOL: readonly GasRow[] = table.methanol;
export const nh3 = (t: number, bar: number): GasRow & { real: number } => NH3.find((r) => r.t === t && r.bar === bar)! as GasRow & { real: number };
export const methanol = (t: number, bar: number): GasRow => METHANOL.find((r) => r.t === t && r.bar === bar)!;
export const LIQUID = METHANOL.filter((r) => r.real === null);
export const NH3_COLD = table.ammoniaCold;
/** page: K of N2 + 3 H2 = 2 NH3 formed with mole fractions and the pressure in bar, stoichiometric feed. */
export const kFromFractions = (y: number, bar: number): number => y * y / (((1 - y) / 4) * (0.75 * (1 - y)) ** 3 * bar * bar);

const M = table.maps;
/** page: fraction of the SO2 of the feed oxidized. */
export const so2At = (T: number, bar: number): number => { const r = M.so2.find((q) => q.T === T && q.bar === bar)!; return r.SO3 / (r.SO3 + r.SO2); };
export const SO2_SOURCE = (() => { const r = M.so2source.find((q) => q.T === 703.15 && q.bar === 1)!; return r.SO3 / (r.SO3 + r.SO2); })();
/** page: equilibrium conversion of the plane of the beds, 1.2 bar, against temperature in °C. */
export const SO2_CURVE = M.so2bed.map((q) => ({ t: c(q.T), X: q.SO3 / (q.SO3 + q.SO2) }));
/** page: the same for the gas that enters the last bed without its SO3; X still counts the SO2 of the first feed. */
export const SO2_AFTER = (() => {
  const left = 1 - table.beds.series[2]!.X;
  return M.so2after.map((q) => ({ t: c(q.T), X: 1 - left * q.SO2 / (q.SO3 + q.SO2) }));
})();
/** page: share of the nitrogen oxides that is NO2. */
export const no2At = (T: number, bar: number): number => { const r = M.no2.find((q) => q.T === T && q.bar === bar)!; return r.NO2 / (r.NO2 + r.NO); };
/** page: conversion of propylene to cumene, equimolar feed, one reaction. */
export const cumeneAt = (T: number, bar: number): number => { const r = M.cumene.find((q) => q.T === T && q.bar === bar)!; return r.cumene / (r.cumene + r.propylene); };
/** page: where the propylene goes at 500 K and 1 bar when the product may react again; `b` = benzene fed per propylene. */
export const DIALKYL = ([1, 2, 4, 6, 8] as const).map((b) => {
  const r = M[`dialkyl${b}` as "dialkyl1"][0]!, fed = r.propylene + r.cumene + 2 * r.pDiisopropylbenzene;
  return { b, cumene: r.cumene / fed, twice: 2 * r.pDiisopropylbenzene / fed, benzeneLeft: r.benzene / fed };
});
export const dialkyl = (b: number): (typeof DIALKYL)[number] => DIALKYL.find((r) => r.b === b)!;
/** page: share of the ethylene fed that ends as ethylene oxide, alone and with combustion allowed (1 bar). */
export const EO = (T: number): { alone: number; all: number } => {
  const a = M.eoOnly.find((q) => q.T === T && q.bar === 1)!, b = M.eoAll.find((q) => q.T === T && q.bar === 1)!;
  return { alone: a.ethyleneOxide / (a.ethyleneOxide + a.ethylene), all: b.ethyleneOxide / (b.ethyleneOxide + b.ethylene + b.CO2 / 2) };
};
export const EO_ALL_600 = M.eoAll.find((q) => q.T === 600 && q.bar === 1)!;
/** Mole fraction of NO in air at equilibrium, ppm. */
export const airNO = (T: number): number => 1e6 * M.air.find((q) => q.T === T && q.bar === 1)!.NO;

// ---- how fast -------------------------------------------------------------------------------------------------

export const LOCI = table.rate.locus;
export const HILLS = { low: table.rate.hill["15"], high: table.rate.hill["30"] };
export const locus = (atm: number, X: number): { X: number; T: number; r: number } => LOCI.find((l) => l.atm === atm)!.locus.find((q) => q.X === X)!;
/** page: temperature at which the net rate passes through zero, between two rows. */
export function zeroRate(h: readonly { T: number; r: number }[]): number {
  const i = h.findIndex((q) => q.r < 0), a = h[i - 1]!, b = h[i]!;
  return between(0, a.r, a.T, b.r, b.T);
}
export const rateAt = (h: readonly { T: number; r: number }[], T: number): number => h.find((q) => q.T === T)!.r;

// ---- what else, and how much heat ----------------------------------------------------------------------------------

export const GAUZE = table.gauze;
export const PATHWAYS = table.pathways;
/** page: temperature (K) at which the gauze needs neither heating nor cooling, between two rows. */
export const GAUZE_ZERO = (() => { const d = GAUZE.duty, i = d.findIndex((q) => q.Q > 0); return between(0, d[i - 1]!.Q, d[i - 1]!.T, d[i]!.Q, d[i]!.T); })();
export const BEDS = table.beds;
export const LOOP = table.loop;
export const RECYCLE_PER_MAKEUP = LOOP.recycle / LOOP.makeup;
/** page: temperature rise of the first bed per unit of conversion, K. */
export const RISE_PER_X = (BEDS.series[0]!.tOut - BEDS.series[0]!.tIn) / BEDS.series[0]!.X;
/** page: temperature rise per mole per cent of NH3 in the first bed of the loop. */
export const RISE_PER_POINT = (LOOP.beds[0]!.tOut - LOOP.beds[0]!.tIn) / (100 * (LOOP.beds[0]!.yOut - LOOP.beds[0]!.yIn));
/** page: heat per mole of ethylene reacted when the share `burnt` goes to combustion, kJ. */
export const eoHeat = (burnt: number): number => (1 - burnt) * heatOf("ethyleneOxide") + burnt * heatOf("ethyleneBurnt");
export const HEAT_RATIO = heatOf("ethyleneBurnt") / heatOf("ethyleneOxide");

// ---- the race ----------------------------------------------------------------------------------------------------------

export const NOX = table.nox;
export interface Stair { dwell: number; steps: { T: number; ppm: number; kept: number }[]; moles: number }
export const STAIRS: readonly Stair[] = NOX.stairs;
/** Share of the NO kept at 1300 K, per atom of nitrogen. */
export const kept = (s: Stair): number => s.steps[s.steps.length - 1]!.kept;
export const lastPpm = (s: Stair): number => s.steps[s.steps.length - 1]!.ppm;
/** page: K/s of a staircase of 100 K steps. */
export const rateOf = (s: Stair): number => 100 / s.dwell;
export const stairAt = (dwell: number): Stair => STAIRS.find((s) => Math.abs(s.dwell / dwell - 1) < 1e-6)!;
export const halfTime = (T: number): number => NOX.formation.find((q) => q.T === T)!.half;
/** page: cooling rate that keeps the share `x`, between two staircases, linear in the logarithm of the rate. */
export function rateToKeep(x: number): number {
  const i = STAIRS.findIndex((s) => kept(s) < x), a = STAIRS[i]!, b = STAIRS[i - 1]!;
  return 10 ** between(x, kept(a), Math.log10(rateOf(a)), kept(b), Math.log10(rateOf(b)));
}
/** A duration in words of the right size. */
export const time = (s: number): string => s < 1e-3 ? `${g(1e6 * s)} µs` : s < 0.1 ? `${g(1e3 * s)} ms` : s < 120 ? `${g(s)} s` : s < 7200 ? `${g(s / 60, 2)} min` : `${g(s / 3600, 2)} h`;

// ---- the published windows ------------------------------------------------------------------------------------------------------

/** Read in the documents on 2026-12-24.  Degrees Fahrenheit, kPa and MPa are converted; the source's own numbers stand beside them. */
export const PUBLISHED = {
  ammonia: { bar: [138, 345], source: "AP-42, section 8.1" },                       // 13,800 to 34,500 kPa
  ammoniaPlant: { atm: 85.9, tIn: [367, 394], tOut: [401, 472], yOut: 0.1535, yIn: 0.0413, source: "Shamiri and Aliabadi (2021)" },
  nitric: { t: [749, 799], tMax: 899, yield: [93, 98], coolTo: 38, coolBar: 8, oxidizeBar: 4, absorbBar: [8, 14], pt: 90, rh: 10, source: "AP-42, section 8.8" },
  sulfuric: { so2: 9, t: 430, X: 98, single: [95, 98], dual: 99.7, source: "AP-42, section 8.10" },
  methanol: { bar: [50, 80], t: [240, 270], perPass: 20, firstBar: 300, firstT: [300, 400], source: "Liu, Hagelin-Weaver and Welt (2023)" },
  ethyleneOxide: { bar: [10, 30], t: [220, 280], y: [1, 2], lost: [25, 30], heat: 13, burnt: 30, source: "EPA-450/4-84-007L" },
  cumene: { ratio: 4, source: "EPA-454/R-98-011" },
} as const;
