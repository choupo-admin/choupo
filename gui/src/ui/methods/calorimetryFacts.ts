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
  calorimetryFacts -- what the chapter `calorimetry` (BACKLOG C1040) says and
  draws.  THE ENGINE'S: calorimetryTable.json, native runs recorded by
  bin/curate/c1040_calorimetry_rows.py.  THE LITERATURE'S: `BENZOIC`, `ICE`,
  `CYCLOPROPANE`, `HYDROGENATION`, `PARKER`, `AMMONIA_K`, `MIXING`, each with
  its source; the solubilities of benzoic acid are those of slePairData.ts.
  THE PAGE'S: every function marked `page`.
\*---------------------------------------------------------------------------*/

import table from "./calorimetryTable.json";
import type { PanelKnob } from "./knobPanel.js";
import { LONG_2010, SOLVENTS } from "./slePairData.js";

export const R = 8.314462618, ATM = 1.01325, CAL = 4.184;
export const g = (v: number | null | undefined, n = 3): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))).replace("-", "\u2212") : "\u2014";
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "\u2212");

// ---- the engine's rows ------------------------------------------------------------------------------

export const NEUTRAL_CASE = table.neutralCase;
export const TEMPS: readonly number[] = table.T;
export interface Gas { id: keyof typeof table.cp; name: string; atoms: number; shape: "atom" | "linear" | "nonlinear" }
export const GASES: readonly Gas[] = [
  { id: "Ar", name: "Ar", atoms: 1, shape: "atom" }, { id: "N2", name: "N₂", atoms: 2, shape: "linear" }, { id: "CO2", name: "CO₂", atoms: 3, shape: "linear" },
  { id: "water", name: "H₂O", atoms: 3, shape: "nonlinear" }, { id: "CH4", name: "CH₄", atoms: 5, shape: "nonlinear" }, { id: "ethane", name: "C₂H₆", atoms: 8, shape: "nonlinear" },
];
export const cpOf = (id: Gas["id"]): readonly number[] => table.cp[id];
/** page: the share of each motion in Cp/R; `awake` is what the engine's Cp holds above the rest, `asleep` what is missing to the classical limit. */
export function motions(gas: Gas, T: number): { cpR: number; rotation: number; modes: number; awake: number; asleep: number; limit: number } {
  const i = TEMPS.indexOf(T), cpR = cpOf(gas.id)[i]! / R;
  const rotation = gas.shape === "atom" ? 0 : gas.shape === "linear" ? 1 : 1.5;
  const modes = gas.shape === "atom" ? 0 : 3 * gas.atoms - (gas.shape === "linear" ? 5 : 6);
  const awake = Math.max(0, cpR - 2.5 - rotation), limit = 2.5 + rotation + modes;
  return { cpR, rotation, modes, awake, asleep: limit - 2.5 - rotation - awake, limit };
}
export const T_KNOB: PanelKnob & { def: number } = {
  id: "gasTemperature", label: "temperature of the gas", unit: "K", min: 300, max: 1000, step: 50, def: 300,
  why: "the recorded rows go from 300 to 1000 K in steps of 50 K",
};

export interface Reaction { reaction: string; T: number; dH: number; dS: number; lnK: number }
const at = (rows: readonly Reaction[], id: string, T: number): Reaction => rows.find((r) => r.reaction === id && Math.abs(r.T - T) < 0.01)!;
/** The heat that a ring gives off beyond its open-chain counterpart, kJ/mol: minus the enthalpy of (CH2)n + n C2H6 = n C3H8. */
export const RINGS = [
  { n: 3, name: "cyclopropane", strain: -at(table.rings, "ring3", 298.15).dH }, { n: 4, name: "cyclobutane", strain: -at(table.rings, "ring4", 298.15).dH },
  { n: 5, name: "cyclopentane", strain: -at(table.rings, "ring5", 298.15).dH }, { n: 6, name: "cyclohexane", strain: -at(table.rings, "ring6", 298.15).dH },
] as const;
export const T_HYDRO = 355;
export const ENGINE_HYDRO = { ene: -at(table.hydrogen, "ene", T_HYDRO).dH, benzene: -at(table.hydrogen, "benzene", T_HYDRO).dH };
export const ENGINE_BURN = -at(table.burnt, "burn", 298.15).dH;
/** Enthalpy of formation of liquid water, kJ/mol. */
export const DHF_WATER = at(table.burnt, "steam", 298.15).dH;
export const AMMONIA: readonly Reaction[] = table.nh3;
export interface Boiling { liquid: string; Tb: number; Hvap: number }
const LIQUID_NAME: Record<string, string> = { propane: "propane", nHexane: "hexane", cyclohexane: "cyclohexane", benzene: "benzene", toluene: "toluene", NH3: "ammonia", water: "water", methanol: "methanol", ethanol: "ethanol", aceticAcid: "acetic acid" };
export const BOILING = table.boiling.map((b) => ({ ...b, name: LIQUID_NAME[b.liquid]!, dS: b.Hvap / b.Tb }));
export const boil = (id: string): (typeof BOILING)[number] => BOILING.find((b) => b.liquid === id)!;
/** The liquids without hydrogen bonds, and the page's mean over them. */
export const PLAIN = BOILING.slice(0, 5);
export const PLAIN_MEAN = PLAIN.reduce((s, b) => s + b.dS, 0) / PLAIN.length;
export interface Mixed { T: number; x: number; gE_RT: number; hE: number }
export const MIX_CURVE: readonly Mixed[] = table.mixingCurve;
export const NEUTRAL = table.neutral;

// ---- the literature's values --------------------------------------------------------------------------

/** Furukawa, McCoskey and King 1951, Table 1: T in K, C and S − S0 in J/(mol K); solid, then liquid from the triple point on. */
export const BENZOIC_TABLE: readonly (readonly [number, number, number])[] = [
  [2, 0.0155, 0.0052], [4, 0.1242, 0.0414], [6, 0.4191, 0.1397], [8, 0.9924, 0.3313], [10, 1.923, 0.6454],
  [12, 3.242, 1.107], [14, 4.932, 1.729], [16, 6.824, 2.509], [18, 8.854, 3.429], [20, 11, 4.473],
  [22, 13.17, 5.623], [24, 15.46, 6.867], [26, 17.61, 8.189], [28, 19.78, 9.574], [30, 21.92, 11.012],
  [32, 24.03, 12.494], [34, 26.08, 14.012], [36, 28.05, 15.56], [38, 29.91, 17.126], [40, 31.68, 18.706],
  [42, 33.36, 20.293], [44, 34.98, 21.882], [46, 36.55, 23.472], [48, 38.06, 25.06], [50, 39.5, 26.643],
  [55, 42.81, 30.565], [60, 45.88, 34.424], [65, 48.65, 38.207], [70, 51.24, 41.908], [75, 53.52, 45.522],
  [80, 55.85, 49.05], [85, 58.13, 52.505], [90, 60.14, 55.886], [95, 62.04, 59.189], [100, 63.93, 62.419],
  [105, 65.82, 65.584], [110, 67.69, 68.689], [115, 69.6, 71.74], [120, 71.51, 74.742], [125, 73.38, 77.7],
  [130, 75.27, 80.614], [135, 77.18, 83.491], [140, 79.09, 86.332], [145, 80.99, 89.141], [150, 82.9, 91.919],
  [155, 84.81, 94.668], [160, 86.75, 97.391], [165, 88.72, 100.09], [170, 90.7, 102.77], [175, 92.69, 105.43],
  [180, 94.7, 108.07], [185, 96.72, 110.69], [190, 98.75, 113.29], [195, 100.8, 115.89], [200, 102.89, 118.46],
  [205, 104.99, 121.03], [210, 107.11, 123.59], [215, 109.25, 126.13], [220, 111.4, 128.67], [225, 113.58, 131.2],
  [230, 115.78, 133.72], [235, 117.99, 136.23], [240, 120.22, 138.74], [245, 122.46, 141.24], [250, 124.71, 143.74],
  [255, 126.97, 146.23], [260, 129.24, 148.71], [265, 131.52, 151.2], [270, 133.81, 153.68], [273.16, 135.26, 155.24],
  [275, 136.1, 156.15], [280, 138.4, 158.63], [285, 140.71, 161.1], [290, 143.03, 163.56], [295, 145.35, 166.03],
  [298.16, 146.81, 167.59], [300, 147.66, 168.49], [305, 149.98, 170.95], [310, 152.3, 173.41], [315, 154.63, 175.86],
  [320, 156.96, 178.32], [325, 159.28, 180.77], [330, 161.6, 183.22], [335, 163.91, 185.67], [340, 166.22, 188.11],
  [345, 168.53, 190.56], [350, 170.84, 193], [355, 173.17, 195.44], [360, 175.52, 197.88], [365, 177.9, 200.31],
  [370, 180.34, 202.75], [375, 182.81, 205.19], [380, 185.25, 207.62], [385, 187.64, 210.06], [390, 190.05, 212.5],
  [395, 192.47, 214.93], [395.522, 192.74, 215.19], [395.522, 250.6, 260.7], [400, 253.33, 263.54], [405, 256.59, 266.7],
  [410, 259.86, 269.87],
];
export const BENZOIC = {
  Tt: 395.522, dHfus: 18000, u_dHfus: 100, S: 167.59, u_S: 0.1,
  dcH: -3226.92, u_dcH: 0.32, dHf: -385.19, u_dHf: 0.46, dSf: -469.25, u_dSf: 0.37, dGf: -245.28, u_dGf: 0.47,
  sC: 5.720, sH2: 130.574, sO2: 205.073, T: 298.16,
} as const;
/** Giauque and Stout 1936, as quoted by Berg, Muguruma and Okamoto 2007 (eq. 4); cal/(mol K). */
export const ICE = { residual: 0.82, u: 0.05 } as const;
/** Knowlton and Rossini 1949, 25 °C, liquid water; heats given off, kJ/mol. */
export const CYCLOPROPANE = { burn: 2091.38, u: 0.54, dHf: 53.30 } as const;
/** Kistiakowsky, Ruhoff, Smith and Vaughan 1936, gas, 355 K; heats given off, kJ/mol. */
export const HYDROGENATION = { ene: 119.6, u_ene: 0.4, benzene: 208.4, u_benzene: 0.63, diene: 231.7 } as const;
/** Parker 1965, heat of ionization of water at 25 °C, infinite dilution: 13 345 cal/mol. */
export const PARKER = 13345 * CAL / 1000;
/** Larson and Dodge 1923, Table II, 10 atm: °C and K_p in 1/atm of ½ N2 + 3/2 H2 = NH3. */
export const AMMONIA_K: readonly (readonly [number, number])[] = [
  [325, 0.0401], [350, 0.0266], [375, 0.0181], [400, 0.0129], [425, 0.00919], [450, 0.00659], [475, 0.00516], [500, 0.00381],
];
/** The largest error its authors allow for the constant. */
export const AMMONIA_K_ERROR = 0.03;
/** Heats of mixing of ethanol + water, J/mol: 298.15 and 323.15 K from Nagamachi and Francesconi 2006, the rest from Brandt et al. 2014. */
const MEASURED_HE: Record<string, readonly [number, number]> = { "298.15": [-391, 11], "323.15": [-108, 4], "333.15": [-7.3, 4.1], "363.15": [359, 5], "383.15": [579, 6] };
export const MIXING = table.mixing.map((m) => ({ T: m.T, x: m.x, gE_RT: m.gE_RT, hE: m.hE, measured: MEASURED_HE[String(m.T)]![0], u: MEASURED_HE[String(m.T)]![1] }));

// ---- the page's arithmetic -----------------------------------------------------------------------------

/** page: the area under C/T from the lowest tabulated temperature to T, trapezium by trapezium, plus C/3 at the start (C grows as T³ there); J/(mol K). */
export function areaUnder(T: number): number {
  const rows = BENZOIC_TABLE.filter((r) => r[0] <= T + 1e-9);
  let s = rows[0]![1] / 3;
  for (let i = 1; i < rows.length; i++) { const a = rows[i - 1]!, b = rows[i]!; s += (b[0] - a[0]) * (a[1] / a[0] + b[1] / b[0]) / 2; }
  return s;
}
export const DS_FUSION = BENZOIC.dHfus / BENZOIC.Tt;
export const PAULING = R * Math.log(1.5), CO_DISORDER = R * Math.log(2), ICE_MEASURED = ICE.residual * CAL, ICE_U = ICE.u * CAL;
/** page: enthalpy of formation of cyclopropane from its measured heat of combustion and the engine's CO2 and water (which the engine's own combustion carries). */
export const PRODUCTS_FORMATION = CYCLOPROPANE.dHf - ENGINE_BURN;
/** page: enthalpy of formation of CO2, what the products of cyclopropane leave after their water. */
export const DHF_CO2 = PRODUCTS_FORMATION / 3 - DHF_WATER;
export const DHF_FROM_BURN = PRODUCTS_FORMATION + CYCLOPROPANE.burn;
export const STABILITY = { measured: 3 * HYDROGENATION.ene - HYDROGENATION.benzene, engine: 3 * ENGINE_HYDRO.ene - ENGINE_HYDRO.benzene };
/** page: mole fraction of benzoic acid in an ideal saturated solution, from its heat of fusion and melting temperature alone. */
export const idealSolubility = (T: number): number => Math.exp(-(BENZOIC.dHfus / R) * (1 / T - 1 / BENZOIC.Tt));
export const SOLVENT_ROWS = SOLVENTS.map((s) => {
  const p = s.points.reduce((a, b) => (Math.abs(b.T - 298.15) < Math.abs(a.T - 298.15) ? b : a));
  return { id: s.id, label: s.label, points: s.points, T: p.T, x: p.x1, gamma: idealSolubility(p.T) / p.x1 };
});
export const SOLUBILITY_SOURCE = LONG_2010;
/** page: ln K at 1 bar of the measured constant, whose unit is 1/atm. */
export const AMMONIA_ROWS = AMMONIA_K.map(([t, K]) => {
  const e = AMMONIA.find((r) => Math.abs(r.T - t - 273.15) < 0.01)!, lnK = Math.log(K / ATM);
  return { t, T: e.T, lnK, engine: e.lnK, K: K / ATM, Kengine: Math.exp(e.lnK), error: R * e.T * (e.lnK - lnK) / 1000 };
});
/** page: the temperature at which ΔH = TΔS on the engine's rows, by the straight line of ln K against 1/T between the two around zero. */
export const T_UNITY = ((): number => {
  const i = AMMONIA.findIndex((r) => r.lnK < 0), a = AMMONIA[i - 1]!, b = AMMONIA[i]!, u = a.lnK / (a.lnK - b.lnK);
  return 1 / (1 / a.T + u * (1 / b.T - 1 / a.T));
})();
/** page: the entropy of formation of benzoic acid, 7 C + 3 H2 + O2 = C7H6O2. */
export const DSF_BENZOIC = BENZOIC.S - 7 * BENZOIC.sC - 3 * BENZOIC.sH2 - BENZOIC.sO2;
export const DGF_BENZOIC = BENZOIC.dHf - BENZOIC.T * DSF_BENZOIC / 1000;

/** page: mole fraction of ammonia at equilibrium from N2 + 3 H2 at P in bar: K = x / [(1/4)^(1/2) (3/4)^(3/2) (1 − x)² P], ideal gases. */
export function ammoniaFraction(K: number, P: number): number {
  const a = K * P * Math.sqrt(0.25) * 0.75 ** 1.5;
  return (2 * a + 1 - Math.sqrt(4 * a + 1)) / (2 * a);
}
