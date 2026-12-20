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
  ordersOfMagnitudeFacts -- what the chapter "Orders of magnitude" (tool id
  `orders-of-magnitude`, BACKLOG C665, slice K1: steps 1-6, charts C1 and C2)
  reads from the engine, and the arithmetic the page does on it.

  ONE SOURCE.  gui/src/case/ordersOfMagnitudeTable.json, written by
  bin/curate/c665_head_numbers_table.py from the `expected` files of
  headNumbers01 (water and nitrogen), headNumbers02 (the map of fluids),
  headNumbers03 (the kettle) and pipe01 (the hydrostatic row).  NO PHYSICS
  HERE: every ratio, product and difference below is the page's arithmetic on
  engine rows and is marked so; the only literals are the declared inputs of
  the page (a heating power, a flow, a pressure, a length) and one defined
  conversion (kWh to MJ), all named in this file.

  THE HEAD NUMBER (design section 13, decision 4).  One rule for every row:
  the engine value rounded to TWO significant figures.  There is no per-row
  `digits` field, so a head number cannot be tuned to the remembered one.
\*---------------------------------------------------------------------------*/

import table from "../../case/ordersOfMagnitudeTable.json";
import scanFixture from "../../case/ordersOfMagnitudeScans.json";
import curveFixture from "../../case/ordersOfMagnitudeCurves.json";
import { scaleBySize } from "./plantCostMath.js";

export const HEAD_FIGURES = 2;
/** The head number of an engine value: two significant figures, always. */
export const headNumber = (x: number): number => Number(x.toPrecision(HEAD_FIGURES));
/** Decades between a reader's estimate and the engine's value (positive: the estimate is high). */
export const decadeGap = (estimate: number, engine: number): number => Math.log10(estimate / engine);

export const CASE_A = "headNumbers01_water_nitrogen_20C";
export const CASE_B = "headNumbers02_fluid_map_20C";
export const CASE_C = "headNumbers03_boiling_and_vapour_pressure";
export const CASE_PIPE = "pipe01_water_line";
export const CASE_RATE = "rate02_arrhenius_ten_kelvin";
export const CASE_HX = "heatExchanger02_geometry_U";
export const CASE_COND = "condenser01_film_nusselt";
export const CASE_GAS_COOLER = "heatExchanger06_gas_cooler_in_tubes";
export const CASE_GAS_LINE = "pipe09_isothermal_gas_line";
export const CASE_COST = "process02_with_design";
export const CASE_PATH: Readonly<Record<string, string>> = {
  cost: "steady/flowsheets/" + CASE_COST,
  [CASE_A]: "props/transport/" + CASE_A, [CASE_B]: "props/transport/" + CASE_B,
  [CASE_C]: "props/thermo/" + CASE_C, [CASE_PIPE]: "steady/hydraulics/" + CASE_PIPE,
  [CASE_RATE]: "props/kinetics/" + CASE_RATE, [CASE_HX]: "steady/heat/" + CASE_HX, [CASE_COND]: "steady/heat/" + CASE_COND,
  [CASE_GAS_COOLER]: "steady/heat/" + CASE_GAS_COOLER, [CASE_GAS_LINE]: "steady/hydraulics/" + CASE_GAS_LINE,
};

type Diag = Record<string, Record<string, number>>;
interface Rec { diag?: Diag; kpi?: Diag; dz_m?: number }
const CASES = table.cases as unknown as Record<string, Rec>;

/** One golden diagnostic row (case, name, key); throws on an absent row. */
export function d(c: string, name: string, key: string): number {
  const v = CASES[c]?.diag?.[name]?.[key];
  if (typeof v !== "number") throw new Error(`ordersOfMagnitude: no golden row ${c} ${name} ${key}`);
  return v;
}
/** One golden kpi row of a steady case (the pipe unless another case is named). */
export function k(name: string, key: string, c: string = CASE_PIPE): number {
  const v = CASES[c]?.kpi?.[name]?.[key];
  if (typeof v !== "number") throw new Error(`ordersOfMagnitude: no golden row ${c} ${name} ${key}`);
  return v;
}
export const PIPE_DZ_M: number = CASES[CASE_PIPE]!.dz_m as number;

// ---- the page's declared inputs and one defined conversion ----------------------------------
export const PAGE_INPUTS = {
  /** a declared heating power, W (an element of a kettle) */
  kettlePower_W: 2000,
  /** a declared volume of water, m3 (one litre) */
  kettleVolume_m3: 1.0e-3,
  /** a declared shower flow, kg/s */
  showerFlow_kgPerS: 0.15,
  /** a declared higher pressure for the gas, Pa (ideal gas: density follows pressure) */
  gasPressure_Pa: 1.0e6,
  /** the head of water the page asks for, m */
  headOfWater_m: 10,
  /** the lengths a reader may choose for the diffusion time, m */
  lengths_m: [1e-6, 1e-3, 1e-2, 1] as readonly number[],
} as const;
/** 1 kWh in MJ: the definition of the unit (exact). */
export const KWH_IN_MJ = 3.6;

// ---- step 2: water and nitrogen at 20 C and 1 atm -------------------------------------------
export interface RatioRow {
  id: string; what: string; unit: string;
  water: number; gas: number;
  /** the quotient the page forms: water over gas unless `inverse` */
  ratio: number; inverse: boolean; head: number;
  of: string;
}
const rhoW = (): number => d(CASE_A, "refWater20", "rho");
const rhoG = (): number => d(CASE_A, "refN2_20", "rho");
const muW = (): number => d(CASE_A, "water20", "viscosity_liquid");
const muG = (): number => d(CASE_A, "n2gas20", "viscosity");
const kW = (): number => d(CASE_A, "water20", "thermal_conductivity_liquid");
const kG = (): number => d(CASE_A, "n2gas20", "thermal_conductivity");
const cpW = (): number => d(CASE_A, "refWater20", "cp");
const cpG = (): number => d(CASE_A, "refN2_20", "cp");
export const nuWater = (): number => muW() / rhoW();
export const nuGas = (): number => muG() / rhoG();
export const alphaWater = (): number => kW() / (rhoW() * cpW());
export const alphaGas = (): number => kG() / (rhoG() * cpG());
export const dLiquid = (): number => d(CASE_A, "dliq", "D_L_inf_ethanol_in_water");
export const dGas = (): number => d(CASE_A, "dgas", "diffusivity");

export function ratioRows(): RatioRow[] {
  const mk = (id: string, what: string, unit: string, water: number, gas: number, inverse: boolean, of: string): RatioRow => {
    const ratio = inverse ? gas / water : water / gas;
    return { id, what, unit, water, gas, ratio, inverse, head: headNumber(ratio), of };
  };
  return [
    mk("density", "density", "kg/m3", rhoW(), rhoG(), false, "refWater20 rho, refN2_20 rho"),
    mk("viscosity", "dynamic viscosity", "Pa s", muW(), muG(), false, "water20 viscosity_liquid, n2gas20 viscosity"),
    mk("kinematic", "kinematic viscosity (the page's mu over rho)", "m2/s", nuWater(), nuGas(), true, "the two rows above"),
    mk("conductivity", "thermal conductivity", "W/(m K)", kW(), kG(), false, "water20 thermal_conductivity_liquid, n2gas20 thermal_conductivity"),
    mk("heat-capacity", "heat capacity per kilogram", "J/(kg K)", cpW(), cpG(), false, "refWater20 cp, refN2_20 cp"),
    mk("diffusivity", "diffusivity (ethanol in water; water vapour in nitrogen)", "m2/s", dLiquid(), dGas(), true, "dliq D_L_inf_ethanol_in_water, dgas diffusivity"),
  ];
}

/** The same ratios with the gas at the page's higher pressure: density follows pressure (Z = 1 is the case's
 *  own row, declared), viscosity and conductivity are taken as the 1 atm rows (stated as a hypothesis). */
export function ratiosAtHighPressure(): { density: number; kinematic: number; scale: number; z: number } {
  const z = d(CASE_A, "n2gas20", "Z");
  const scale = PAGE_INPUTS.gasPressure_Pa / d(CASE_A, "n2gas20", "P");
  const rhoHigh = rhoG() * scale;
  return { density: rhoW() / rhoHigh, kinematic: (muG() / rhoHigh) / nuWater(), scale, z };
}

// ---- step 3: one ruler for three transports -------------------------------------------------
export interface RulerMark { id: string; label: string; value: number; of: string }
export function rulerMarks(): RulerMark[] {
  return [
    { id: "D-liquid", label: "diffusivity in a liquid", value: dLiquid(), of: "dliq D_L_inf_ethanol_in_water" },
    { id: "alpha-water", label: "thermal diffusivity of water", value: alphaWater(), of: "page: k / (rho cp), case A rows" },
    { id: "nu-water", label: "kinematic viscosity of water", value: nuWater(), of: "page: mu / rho, case A rows" },
    { id: "nu-gas", label: "kinematic viscosity of the gas", value: nuGas(), of: "page: mu / rho, case A rows" },
    { id: "alpha-gas", label: "thermal diffusivity of the gas", value: alphaGas(), of: "page: k / (rho cp), case A rows" },
    { id: "D-gas", label: "diffusivity in a gas", value: dGas(), of: "dgas diffusivity" },
  ];
}
export interface Groups { prWater: number; scWater: number; lewisWater: number; prGas: number; scGas: number; lewisGas: number }
export function groups(): Groups {
  return {
    prWater: nuWater() / alphaWater(), scWater: nuWater() / dLiquid(), lewisWater: alphaWater() / dLiquid(),
    prGas: nuGas() / alphaGas(), scGas: nuGas() / dGas(), lewisGas: alphaGas() / dGas(),
  };
}
/** The time to cross a length by diffusion, the page's definition t = L^2 / D (no factor 2). */
export const diffusionTime = (lengthM: number, diffusivity: number): number => (lengthM * lengthM) / diffusivity;

// ---- step 4: the map of fluids --------------------------------------------------------------
export interface FluidPoint { id: string; label: string; phase: "liquid" | "gas"; rho: number; mu: number }
const LIQUIDS: readonly [string, string][] = [
  ["L_water", "water"], ["L_methanol", "methanol"], ["L_acetone", "acetone"], ["L_benzene", "benzene"],
  ["L_cyclohexane", "cyclohexane"], ["L_chloroform", "chloroform"], ["L_ethyleneGlycol", "ethylene glycol"],
  ["L_13Butanediol", "1,3-butanediol"],
];
const GASES: readonly [string, string, string][] = [
  ["G_N2", "R_N2", "nitrogen"], ["G_CO2", "R_CO2", "carbon dioxide"], ["G_CH4", "R_CH4", "methane"],
];
export function fluidPoints(): FluidPoint[] {
  return [
    ...LIQUIDS.map(([id, label]): FluidPoint => ({ id, label, phase: "liquid", rho: d(CASE_B, id, "rho_liquid_kernel"), mu: d(CASE_B, id, "viscosity_liquid") })),
    ...GASES.map(([g, r, label]): FluidPoint => ({ id: g, label, phase: "gas", rho: d(CASE_B, r, "rho"), mu: d(CASE_B, g, "viscosity") })),
  ];
}
/** Hydrogen: a viscosity row exists, a density row does not (no molar mass in the property route). */
export const hydrogenViscosity = (): number => d(CASE_B, "G_H2", "viscosity");
export interface SpanRow { id: string; what: string; low: string; high: string; factor: number; decades: number }
export function spans(): SpanRow[] {
  const pts = fluidPoints();
  const span = (id: string, what: string, vals: { label: string; v: number }[]): SpanRow => {
    const lo = vals.reduce((a, b) => (b.v < a.v ? b : a)), hi = vals.reduce((a, b) => (b.v > a.v ? b : a));
    return { id, what, low: lo.label, high: hi.label, factor: hi.v / lo.v, decades: Math.log10(hi.v / lo.v) };
  };
  const L = pts.filter((p) => p.phase === "liquid"), G = pts.filter((p) => p.phase === "gas");
  const gasMu = [...G.map((p) => ({ label: p.label, v: p.mu })), { label: "hydrogen", v: hydrogenViscosity() }];
  return [
    span("liq-rho", "liquid density", L.map((p) => ({ label: p.label, v: p.rho }))),
    span("liq-mu", "liquid viscosity", L.map((p) => ({ label: p.label, v: p.mu }))),
    span("gas-rho", "gas density (three gases with a reference equation)", G.map((p) => ({ label: p.label, v: p.rho }))),
    span("gas-mu", "gas viscosity (four gases)", gasMu),
  ];
}
/** The distance between the centres of the two clouds on each axis, in decades (page arithmetic on geometric means). */
export function cloudDistance(): { rho: number; mu: number } {
  const pts = fluidPoints();
  const gm = (xs: number[]): number => Math.exp(xs.reduce((a, x) => a + Math.log(x), 0) / xs.length);
  const L = pts.filter((p) => p.phase === "liquid"), G = pts.filter((p) => p.phase === "gas");
  return { rho: Math.log10(gm(L.map((p) => p.rho)) / gm(G.map((p) => p.rho))), mu: Math.log10(gm(L.map((p) => p.mu)) / gm(G.map((p) => p.mu))) };
}
/** The diagonals of constant kinematic viscosity: viscosity = nu * density, drawn for the given nu values. */
export const NU_DIAGONALS_M2S: readonly number[] = [1e-7, 1e-6, 1e-5, 1e-4];

// ---- step 5: volume, height of a liquid, units of energy -----------------------------------
export const molarVolumes = (): { at273: number; at293: number; at298: number } => ({
  at273: d(CASE_A, "v273", "v_molar"), at293: d(CASE_A, "n2gas20", "v_molar"), at298: d(CASE_A, "v298", "v_molar"),
});
/** Pressure per metre of the pipe's water (page: the pipe's own golden elevation row over its own dz). */
export const pressurePerMetre = (): number => k("P1", "dP_elevation") / PIPE_DZ_M;
export const pressureUnderHead = (): number => pressurePerMetre() * PAGE_INPUTS.headOfWater_m;
export const pipeDensity = (): number => k("P1", "density");

// ---- step 6: heating and boiling water (IAPWS95 throughout) ---------------------------------
export interface Kettle {
  heating: number; boiling: number; ratio: number; mass: number;
  heatingMin: number; boilingMin: number; boilTemperature: number;
  heating40: number; latent40: number; psat40: number; psatBoil: number;
  shower_kW: number; rhoLiquidBoil: number; rhoVapourBoil: number;
}
export function kettle(): Kettle {
  const hLiquid20 = d(CASE_C, "liquid20", "h");
  const hLBoil = d(CASE_C, "satWater_boil", "hL"), hLVBoil = d(CASE_C, "satWater_boil", "hLV");
  const mass = d(CASE_A, "refWater20", "rho") * PAGE_INPUTS.kettleVolume_m3;
  const heating = hLBoil - hLiquid20, boiling = hLVBoil;
  const P = PAGE_INPUTS.kettlePower_W;
  const hL20 = d(CASE_C, "satWater_20C", "hL"), hL40 = d(CASE_C, "satWater_40C", "hL");
  return {
    heating, boiling, ratio: boiling / heating, mass,
    heatingMin: (heating * mass) / P / 60, boilingMin: (boiling * mass) / P / 60,
    boilTemperature: d(CASE_C, "tb_water", "T_bubble"),
    heating40: hL40 - hL20, latent40: d(CASE_C, "satWater_40C", "hLV"),
    psat40: d(CASE_C, "satWater_40C", "psat"), psatBoil: d(CASE_C, "satWater_boil", "psat"),
    shower_kW: ((hL40 - hL20) * PAGE_INPUTS.showerFlow_kgPerS) / 1000,
    rhoLiquidBoil: d(CASE_C, "satWater_boil", "rhoL"), rhoVapourBoil: d(CASE_C, "satWater_boil", "rhoV"),
  };
}

// ---- every number the page shows twice (held equal by a test) ------------------------------
export function seenTwice(): { what: string; a: number; b: number }[] {
  return [
    { what: "water density: the reference equation (step 2) and the property kernel (steps 2 and 4)", a: d(CASE_A, "refWater20", "rho"), b: d(CASE_B, "L_water", "rho_liquid_kernel") },
    { what: "water density, kernel row of case A and of case B", a: d(CASE_A, "water20", "rho_liquid_kernel"), b: d(CASE_B, "L_water", "rho_liquid_kernel") },
    { what: "water viscosity (steps 2 and 4)", a: d(CASE_A, "water20", "viscosity_liquid"), b: d(CASE_B, "L_water", "viscosity_liquid") },
    { what: "nitrogen viscosity (steps 2 and 4)", a: d(CASE_A, "n2gas20", "viscosity"), b: d(CASE_B, "G_N2", "viscosity") },
    { what: "nitrogen density (steps 2 and 4)", a: d(CASE_A, "refN2_20", "rho"), b: d(CASE_B, "R_N2", "rho") },
    { what: "nitrogen conductivity (steps 2 and 4)", a: d(CASE_A, "n2gas20", "thermal_conductivity"), b: d(CASE_B, "G_N2", "thermal_conductivity") },
    { what: "water density, case A and the water the kettle weighs (step 6)", a: d(CASE_A, "refWater20", "rho"), b: d(CASE_C, "liquid20", "rho") },
  ];
}

// ---- step 7: latent heat, boiling point, vapour pressure (case C) -----------------------------
export interface TroutonRow { id: string; label: string; Tb: number; hvap: number; entropy: number; head: number; hbonded: boolean }
const LIQ3: readonly [string, string, boolean][] = [["toluene", "toluene", false], ["water", "water", true], ["ethanol", "ethanol", true]];
/** Latent heat at the boiling point the package finds, over that temperature (the page's quotient). */
export function troutonRows(): TroutonRow[] {
  return LIQ3.map(([id, label, hb]) => {
    const Tb = d(CASE_C, `tb_${id}`, "T_bubble"), hvap = d(CASE_C, `hv_${id}`, `Hvap_${id}`);
    return { id, label, Tb, hvap, entropy: hvap / Tb, head: headNumber(hvap / Tb), hbonded: hb };
  });
}
/** The spread of the three entropies of vaporisation about the lowest (hydrogen-bonded over the non-bonded). */
export function troutonSpread(): number {
  const r = troutonRows(), lo = r.filter((x) => !x.hbonded), hi = r.filter((x) => x.hbonded);
  return (hi.reduce((a, x) => a + x.entropy, 0) / hi.length) / (lo.reduce((a, x) => a + x.entropy, 0) / lo.length);
}
export interface ScanCurve { id: string; label: string; Tb: number; points: { T: number; P: number }[] }
/** The recorded scans (each held inside its record's window by the recorder); T_b from the case's golden rows. */
export function scanCurves(): ScanCurve[] {
  const sc = scanFixture.scans as unknown as Record<string, number[][]>;
  return LIQ3.map(([id, label]) => ({ id, label, Tb: d(CASE_C, `tb_${id}`, "T_bubble"), points: sc[id]!.map(([T, P]) => ({ T: T!, P: P! })) }));
}
/** Latent heat of water per kilogram at three golden states: it falls with temperature (a straight line on a log axis is no proof). */
export function latentFall(): { at20: number; at40: number; atBoil: number; ratio: number } {
  const a = d(CASE_C, "satWater_20C", "hLV"), b = d(CASE_C, "satWater_40C", "hLV"), c = d(CASE_C, "satWater_boil", "hLV");
  return { at20: a, at40: b, atBoil: c, ratio: a / c };
}

// ---- step 8: rate and temperature (rate02) ----------------------------------------------------
export function arrheniusRows(): { room: { k1: number; k2: number; T1: number; T2: number; ratio: number }; hot: { k1: number; k2: number; T1: number; T2: number; ratio: number } } {
  const g = (key: string): number => d(CASE_RATE, "arrhenius", key);
  return {
    room: { T1: 298.15, T2: 308.15, k1: g("T298_k"), k2: g("T308_k"), ratio: g("T308_k") / g("T298_k") },
    hot: { T1: 600, T2: 610, k1: g("T600_k"), k2: g("T610_k"), ratio: g("T610_k") / g("T600_k") },
  };
}

// ---- step 9: film coefficients (case E and the two exchangers) --------------------------------
export interface FilmRow { id: string; label: string; h: number; of: string; kind: "gas" | "liquid" | "condensing" }
export function filmRows(): FilmRow[] {
  return [
    { id: "gas-tube", label: "a gas inside tubes (Re of tens of thousands)", h: k("hx", "h_inner", CASE_GAS_COOLER), of: `${CASE_GAS_COOLER} hx h_inner`, kind: "gas" },
    { id: "water-shell-gascooler", label: "water across the bundle of the gas cooler", h: k("hx", "h_outer", CASE_GAS_COOLER), of: `${CASE_GAS_COOLER} hx h_outer`, kind: "liquid" },
    { id: "water-tube", label: "water inside tubes", h: k("hx", "h_inner", CASE_HX), of: `${CASE_HX} hx h_inner`, kind: "liquid" },
    { id: "water-shell", label: "water across the bundle", h: k("hx", "h_outer", CASE_HX), of: `${CASE_HX} hx h_outer`, kind: "liquid" },
    { id: "steam-film", label: "steam condensing as a film", h: k("condenser", "h_condensation", CASE_COND), of: `${CASE_COND} condenser h_condensation`, kind: "condensing" },
  ];
}
export interface OverallRow { id: string; label: string; U: number; resistances: number; governing: string; of: string }
export function overallRows(): OverallRow[] {
  const hx = (c: string, u: string, name: string): { U: number; rin: number; rout: number; rw: number } =>
    ({ U: k(name, u, c), rin: k(name, "R_inner", c), rout: k(name, "R_outer", c), rw: k(name, "R_wall", c) });
  const gc = hx(CASE_GAS_COOLER, "U", "hx"), w = hx(CASE_HX, "U", "hx");
  return [
    { id: "gas-cooler", label: "gas inside, water outside", U: gc.U, resistances: gc.rin + gc.rout + gc.rw, governing: gc.rin > gc.rout ? "the gas film" : "the water film", of: `${CASE_GAS_COOLER} hx U, R_inner, R_outer, R_wall` },
    { id: "water-water", label: "water on both sides", U: w.U, resistances: w.rin + w.rout + w.rw, governing: w.rin > w.rout ? "the tube-side film" : "the shell-side film", of: `${CASE_HX} hx U, R_inner, R_outer, R_wall` },
    { id: "condenser", label: "steam condensing on water", U: k("condenser", "U_overall", CASE_COND), resistances: k("condenser", "R_coolant", CASE_COND) + k("condenser", "R_film", CASE_COND) + k("condenser", "R_wall", CASE_COND), governing: k("condenser", "R_coolant", CASE_COND) > k("condenser", "R_film", CASE_COND) ? "the coolant film" : "the condensate film", of: `${CASE_COND} condenser U_overall, R_coolant, R_film, R_wall` },
  ];
}
/** Gas film over liquid film at the same Reynolds order, in the gas cooler's own water side (the page's quotient). */
export const filmRatio = (): number => k("hx", "h_outer", CASE_GAS_COOLER) / k("hx", "h_inner", CASE_GAS_COOLER);
/** Problem P2's estimate: the area from the gas film alone, Q / (h LMTD), against the case's area (page quotients of rows). */
export function areaFromGasFilm(): { estimate: number; engine: number } {
  const Q = k("hx", "Q", CASE_GAS_COOLER), h = k("hx", "h_inner", CASE_GAS_COOLER), L = k("hx", "LMTD", CASE_GAS_COOLER);
  return { estimate: Q / (h * L), engine: k("hx", "area", CASE_GAS_COOLER) };
}

// ---- step 10: two lines, a tank, the size of a plant -----------------------------------------
export function lines(): { water: { f: number; rho: number; v: number; dPf: number }; gas: { f: number; rho: number; v: number }; waterRe: number; gasRe: number; densityRatio: number } {
  const water = { f: k("P1", "frictionFactor"), rho: k("P1", "density"), v: k("P1", "velocity"), dPf: k("P1", "dP_friction") };
  const gas = { f: k("P1", "frictionFactor", CASE_GAS_LINE), rho: k("P1", "density", CASE_GAS_LINE), v: k("P1", "velocity", CASE_GAS_LINE) };
  return { water, gas, waterRe: k("P1", "reynolds"), gasRe: k("P1", "reynolds", CASE_GAS_LINE), densityRatio: water.rho / gas.rho };
}
/** The exponent of the page's declared power law (the rule of the plant-cost chapter) and the sizes it is drawn between. */
export const COST_RULE = { exponent: 0.6, sizeRatios: [1, 2, 5, 10, 20, 50, 100] as readonly number[] };
/** Relative cost C/C1 against size S/S1, by the plant-cost chapter's own function scaleBySize (never re-derived here). */
export const relativeCost = (sizeRatio: number, n: number = COST_RULE.exponent): number => scaleBySize(1, 1, sizeRatio, n);

// ---- step 11: what a log axis hides (and a closed balance does not prove) --------------------
export const geometricMidpoint = (a: number, b: number): number => Math.sqrt(a * b);
export const closureGap = (): number => k("hx", "H_closure_gap_kW", CASE_GAS_COOLER);

// ---- problems of the chapter (worked solutions are rows and page quotients) -------------------
export function problemSolutions(): { p1: { dPf: number; v: number; f: number }; p2: { estimate: number; engine: number }; p3: { time: number }; p4: { steamKg: number; waterKg: number } } {
  const L = lines();
  const q = kettle();
  const waterKg = d(CASE_A, "refWater20", "rho") * 10;
  //  the 20 -> 80 C sensible heat is three times the row to 40 C: a declared straight-heat-capacity approximation
  const steamKg = (waterKg * 3 * q.heating40) / q.boiling;
  return { p1: { dPf: L.water.dPf, v: L.water.v, f: L.water.f }, p2: areaFromGasFilm(), p3: { time: diffusionTime(0.01, dLiquid()) }, p4: { steamKg, waterKg } };
}

// ---- the recall step (decision 6): the head numbers, hidden then shown -----------------------
export interface RecallItem { id: string; ask: string; unit: string; engine: number; head: number; from: string }
export function recallItems(): RecallItem[] {
  const ratios = Object.fromEntries(ratioRows().map((r) => [r.id, r]));
  const g = groups(), v = molarVolumes(), q = kettle(), tr = troutonRows(), ar = arrheniusRows();
  const mk = (id: string, ask: string, unit: string, engine: number, from: string): RecallItem => ({ id, ask, unit, engine, head: headNumber(engine), from });
  return [
    mk("density-ratio", "density of water over density of a gas at ambient conditions", "-", ratios.density!.ratio, "step 2"),
    mk("viscosity-ratio", "viscosity of water over viscosity of a gas", "-", ratios.viscosity!.ratio, "step 2"),
    mk("schmidt-water", "Schmidt number of a solute in water", "-", g.scWater, "step 3"),
    mk("molar-volume", "molar volume of an ideal gas at room temperature", "L/mol", v.at293 * 1000, "step 5"),
    mk("head-of-water", "pressure under ten metres of water", "kPa", pressureUnderHead() / 1000, "step 5"),
    mk("kettle-ratio", "latent heat of water over the sensible heat to the boil", "-", q.ratio, "step 6"),
    mk("trouton-nonbonded", "entropy of vaporisation of a liquid without hydrogen bonds", "J/(mol K)", tr[0]!.entropy, "step 7"),
    mk("rate-room", "factor in rate for ten kelvin near room temperature", "-", ar.room.ratio, "step 8"),
    mk("film-ratio", "film coefficient of water over that of a gas in the same tube", "-", k("hx", "h_inner", CASE_HX) / k("hx", "h_inner", CASE_GAS_COOLER), "step 9"),
  ];
}

// ---- the two curves the owning chapters do not export (BACKLOG C665 K3): RECORDED engine runs -----------------
//  gui/src/case/ordersOfMagnitudeCurves.json, written by bin/curate/c665_curves.py: every point is one run of a shipped
//  case with one input changed (the feed flow of a pipe; the volume of a stirred tank with its feed).  The slopes and the
//  six-tenths line below are the page's arithmetic on those rows, marked `page` where drawn.
export interface MoodyPoint { multiplier: number; Re: number; f: number }
export interface MoodyCurve { id: "water" | "gas"; label: string; case: string; relativeRoughness: number; points: MoodyPoint[] }
export function moodyCurves(): MoodyCurve[] {
  const m = curveFixture.moody as unknown as Record<string, { case: string; relativeRoughness: number; points: MoodyPoint[] }>;
  const label: Record<string, string> = { water: "water line", gas: "gas line" };
  return (["water", "gas"] as const).map((id) => ({ id, label: label[id]!, ...m[id]! }));
}
export interface CostPoint { S: number; purchased: number; bareModule: number }
export interface CostCurve {
  case: string; unit: string; equipment: string; sizeKey: string; sizeUnit: string; correlation: string; currency: string;
  year: number; cepci: number; cepci2001: number; usdToEur: number; K1: number; K2: number; K3: number; points: CostPoint[];
}
export const costCurve = (): CostCurve => curveFixture.cost as unknown as CostCurve;
/** The local exponent d ln C / d ln S between neighbouring recorded points (page arithmetic on two engine rows). */
export function localExponents(c: CostCurve = costCurve()): { S: number; n: number }[] {
  const p = c.points;
  return p.slice(1).map((b, i) => ({ S: Math.sqrt(p[i]!.S * b.S), n: Math.log(b.purchased / p[i]!.purchased) / Math.log(b.S / p[i]!.S) }));
}
/** The six-tenths line through the first recorded point, by plant-cost's own scaleBySize (never re-derived here). */
export const sixTenthsLine = (c: CostCurve = costCurve()): { S: number; cost: number }[] =>
  c.points.map((q) => ({ S: q.S, cost: scaleBySize(c.points[0]!.purchased, c.points[0]!.S, q.S, COST_RULE.exponent) }));
