/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/


/*---------------------------------------------------------------------------*\
  dimensionlessGroupsFacts -- the numbers of the chapter `dimensionless-groups`
  (BACKLOG C721, design docs/design/c721-dimensionless-groups.md, slices G4 and G5).

  THE ENGINE'S: dimensionlessGroupsTable.json, written by
  bin/curate/c721_groups_rows.py: the points and the scans of
  groups01_water_air_oil, two tube correlations of the heat-transfer bench at
  the Prandtl numbers of the four fluids, and rows of the expected files of
  shipped units.  Pr, Sc, Le, Re, Pe, nu and alpha are the engine's keys and are
  never divided here.

  THE PAGE'S: what compares TWO engine rows, and nothing else.  Each such number
  is a row of PAGE_ARITHMETIC with its operands, a closed list; the test of the
  chapter fails on a number of a card that is neither a row of the recording nor
  a row of this list (nor a scale the page declares, DECLARED below).
\*---------------------------------------------------------------------------*/

import TABLE from "./dimensionlessGroupsTable.json";

// ---- how a number is written --------------------------------------------------------------------------
/** n significant digits, never an exponent; a narrow space between the thousands. */
export const s = (v: number, n = 3): string => {
  const d = Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(v))));
  const [i, frac] = Number(v.toPrecision(n)).toFixed(d).split(".") as [string, string?];
  const whole = i.length > 4 ? i.replace(/\B(?=(\d{3})+$)/g, "\u202f") : i;
  return (frac ? `${whole}.${frac}` : whole).replace("-", "\u2212");
};

// ---- the fluids ---------------------------------------------------------------------------------------
export type FluidId = "air" | "water" | "oil" | "glycol";
export const FLUID_IDS: readonly FluidId[] = ["air", "water", "oil", "glycol"];
/** n-hexadecane is the liquid alkane that stands for a light oil. */
export const FLUID_NAME: Readonly<Record<FluidId, string>> = { air: "air", water: "water", oil: "n-hexadecane, a light oil", glycol: "ethylene glycol" };
export const WITNESS: string = TABLE.case, BENCH: string = TABLE.bench;

type Row = Readonly<Record<string, number>>;
export type PointId = keyof typeof TABLE.points;
const POINTS = TABLE.points as unknown as Readonly<Record<PointId, Row>>;
/** ENGINE: one key of one operation; a missing key throws, so no blank can pass for a number. */
export function point(op: PointId, key: string): number {
  const v = POINTS[op][key];
  if (v === undefined) throw new Error(`dimensionlessGroupsFacts: ${op}/${key} is not a recorded number`);
  return v;
}

export interface FluidRow { id: FluidId; op: PointId; tC: number; mu: number; rho: number; k: number; cp: number; nu: number; alpha: number; Pr: number; Re: number; PeH: number }
/** ENGINE: a point by the names of the page.  A liquid is read from the liquid's keys and the gas from the gas's: the two never cross. */
export function fluid(id: FluidId, tC: 25 | 80): FluidRow {
  const op = `${id}_${tC}C` as PointId, gas = id === "air";
  const at = (liquid: string, vapour: string): number => point(op, gas ? vapour : liquid);
  return {
    id, op, tC, mu: at("viscosity_liquid", "viscosity"), rho: at("rho_liquid_kernel", "rho_vapour"),
    k: at("thermal_conductivity_liquid", "thermal_conductivity"), cp: at("cp_mass_liquid", "cp_mass_vapour"),
    nu: at("kinematic_viscosity_liquid", "kinematic_viscosity"), alpha: at("thermal_diffusivity_liquid", "thermal_diffusivity"),
    Pr: at("Pr_liquid", "Pr"), Re: at("Re_liquid", "Re"), PeH: at("Pe_heat_liquid", "Pe_heat"),
  };
}
export const AIR = fluid("air", 25), WATER = fluid("water", 25), HOT_WATER = fluid("water", 80), OIL = fluid("oil", 25), HOT_OIL = fluid("oil", 80),
  GLYCOL = fluid("glycol", 25), HOT_GLYCOL = fluid("glycol", 80);
/** ENGINE: the seven states of the table of fluids, in the order in which it lists them. */
export const FLUID_ROWS: readonly FluidRow[] = [AIR, WATER, HOT_WATER, OIL, HOT_OIL, GLYCOL, HOT_GLYCOL];

export interface PairRow { id: string; name: string; D: number; Pr: number; Sc: number; Le: number; PeM: number }
/** ENGINE: the two pairs of the case, a vapor in a gas and a gas dissolved in a liquid. */
export const VAPOR_IN_AIR: PairRow = { id: "vapor", name: "water vapor in air", D: point("waterInAir_25C", "D_G_effective_water"), Pr: point("waterInAir_25C", "Pr"),
  Sc: point("waterInAir_25C", "Sc_gas_water"), Le: point("waterInAir_25C", "Le_gas_water"), PeM: point("waterInAir_25C", "Pe_mass_gas_water") };
export const OXYGEN_IN_WATER: PairRow = { id: "oxygen", name: "oxygen in water", D: point("water_25C", "D_L_inf_O2_in_water"), Pr: WATER.Pr,
  Sc: point("water_25C", "Sc_liquid_O2_in_water"), Le: point("water_25C", "Le_liquid_O2_in_water"), PeM: point("water_25C", "Pe_mass_liquid_O2_in_water") };

/** ENGINE: ethylene glycol at 80 degrees in the wider tube of problem 2. */
export const WIDE_TUBE = { Re: point("glycol_80C_40mm", "Re_liquid"), Pr: point("glycol_80C_40mm", "Pr_liquid") } as const;

// ---- the scans ----------------------------------------------------------------------------------------
export interface ScanRow { T: number; tC: number; nu: number; alpha: number; Pr: number; Re: number }
/** Kelvin to the degrees of the page's axis and of its control. */
export const celsius = (T: number): number => Math.round((T - 273.15) * 100) / 100;
/** ENGINE: the groups of one fluid each 5 K, between the ends of its scan. */
export const scan = (id: FluidId): readonly ScanRow[] =>
  TABLE.scans[id].map((r) => { const [T, nu, alpha, Pr, Re] = r as [number, number, number, number, number]; return { T, tC: celsius(T), nu, alpha, Pr, Re }; });
export function scanAt(id: FluidId, tC: number): ScanRow {
  const r = scan(id).find((x) => x.tC === tC);
  if (!r) throw new Error(`no recorded row of ${id} at ${tC}`);
  return r;
}
/** The recorded temperature of a fluid nearest to the one asked: the control never leaves the recording. */
export const nearest = (id: FluidId, tC: number): number =>
  scan(id).reduce((best, r) => (Math.abs(r.tC - tC) < Math.abs(best - tC) ? r.tC : best), scan(id)[0]!.tC);

// ---- the correlations ---------------------------------------------------------------------------------
export interface Curve { fluid: FluidId; correlation: "Gnielinski" | "DittusBoelter"; Pr: number; rows: readonly (readonly [number, number])[] }
/** ENGINE: Nu against Re, only where the correlation calls the point inside its own window. */
export const CURVES: readonly Curve[] = TABLE.nusselt.map((c) => ({ fluid: c.fluid as FluidId, correlation: c.correlation as Curve["correlation"], Pr: c.Pr, rows: c.rows as unknown as readonly (readonly [number, number])[] }));
export const curve = (id: FluidId, correlation: Curve["correlation"]): Curve => CURVES.find((c) => c.fluid === id && c.correlation === correlation)!;

// ---- rows of shipped units ---------------------------------------------------------------------------
/** ENGINE: rows of the expected files, as the units printed them. */
export const UNITS = TABLE.golden;

// ---- what the page declares --------------------------------------------------------------------------
/** The scales of the case and the limits a correlation or a pipe states; no property. */
export const DECLARED = { velocity: 0.05, diameterMm: 25, wideVelocity: 0.5, wideMm: 40, laminarEnd: 2300, bandEnd: 4000, gnielinskiFrom: 3000, dittusBoelterFrom: 10000, dittusBoelterPrFrom: 0.7 } as const;

// ---- the page's arithmetic, a closed list ------------------------------------------------------------
export interface Sum { what: string; value: number; operands: readonly number[] }
const quotient = (what: string, a: number, b: number): Sum => ({ what, value: a / b, operands: [a, b] });
const DAY = 86400;
const D2 = (DECLARED.diameterMm / 1000) ** 2, ACROSS = DECLARED.diameterMm / 1000 / DECLARED.velocity;
const stanton = (what: string, u: { Nu_tube: number; Re_tube: number; Pr_tube: number }): Sum =>
  ({ what, value: u.Nu_tube / (u.Re_tube * u.Pr_tube), operands: [u.Nu_tube, u.Re_tube, u.Pr_tube] });
/** The two recorded rows of the water tube on each side of the end of the laminar range. */
export const BELOW = scanAt("water", 50), ABOVE = scanAt("water", 55);
const DA = UNITS.cstr.Da_kTau;
export const PAGE_ARITHMETIC = {
  nuAirOverWater: quotient("kinematic viscosity of air over that of water, 25 °C", AIR.nu, WATER.nu),
  muWaterOverAir: quotient("dynamic viscosity of water over that of air, 25 °C", WATER.mu, AIR.mu),
  rhoWaterOverAir: quotient("density of water over that of air, 25 °C", WATER.rho, AIR.rho),
  nuWaterFall: quotient("kinematic viscosity of water, 25 over 80 °C", WATER.nu, HOT_WATER.nu),
  prGlycolFall: quotient("Prandtl number of ethylene glycol, 25 over 80 °C", GLYCOL.Pr, HOT_GLYCOL.Pr),
  nuGlycolFall: quotient("kinematic viscosity of ethylene glycol, 25 over 80 °C", GLYCOL.nu, HOT_GLYCOL.nu),
  alphaGlycolFall: quotient("thermal diffusivity of ethylene glycol, 25 over 80 °C", GLYCOL.alpha, HOT_GLYCOL.alpha),
  reWaterRise: quotient("Reynolds number of the water tube, 80 over 25 °C", HOT_WATER.Re, WATER.Re),
  crossing: { what: "time of the flow over one diameter, s", value: ACROSS, operands: [DECLARED.diameterMm, DECLARED.velocity] },
  oxygenDays: { what: "time of diffusion of oxygen over one diameter, days", value: D2 / OXYGEN_IN_WATER.D / DAY, operands: [DECLARED.diameterMm, OXYGEN_IN_WATER.D] },
  heatHours: { what: "time of diffusion of heat over one diameter of water, h", value: D2 / WATER.alpha / 3600, operands: [DECLARED.diameterMm, WATER.alpha] },
  filmOil: { what: "cube root of the Prandtl number of n-hexadecane, 25 °C", value: Math.cbrt(OIL.Pr), operands: [OIL.Pr] },
  filmOilHot: { what: "cube root of the Prandtl number of n-hexadecane, 80 °C", value: Math.cbrt(HOT_OIL.Pr), operands: [HOT_OIL.Pr] },
  wetBulb: { what: "Lewis number of water vapor in air to the power two thirds", value: Math.cbrt(VAPOR_IN_AIR.Le) ** 2, operands: [VAPOR_IN_AIR.Le] },
  wetBulbGap: { what: "how far that power is below one, per cent", value: 100 * (1 - Math.cbrt(VAPOR_IN_AIR.Le) ** 2), operands: [VAPOR_IN_AIR.Le] },
  laminarAt: { what: "temperature at which the water tube reaches the end of the laminar range, on a line between two recorded rows, °C",
    value: BELOW.tC + (DECLARED.laminarEnd - BELOW.Re) / (ABOVE.Re - BELOW.Re) * (ABOVE.tC - BELOW.tC), operands: [BELOW.tC, BELOW.Re, ABOVE.tC, ABOVE.Re, DECLARED.laminarEnd] },
  nuUnits: quotient("Nusselt number of the water tube over that of the gas tube", UNITS.waterTube.Nu_tube, UNITS.coolerTube.Nu_tube),
  hUnits: quotient("film coefficient of the water tube over that of the gas tube", UNITS.waterTube.h_inner, UNITS.coolerTube.h_inner),
  stGas: stanton("Stanton number of the gas tube", UNITS.coolerTube),
  stWater: stanton("Stanton number of the water tube", UNITS.waterTube),
  tankByHand: { what: "conversion of the stirred tank, Da/(1 + Da)", value: DA / (1 + DA), operands: [DA] },
  tubeByHand: { what: "conversion of the tube, 1 - exp(-Da)", value: 1 - Math.exp(-DA), operands: [DA] },
  fasterForDB: { what: "velocity of problem 2 at which Re reaches ten thousand, m/s", value: DECLARED.wideVelocity * DECLARED.dittusBoelterFrom / WIDE_TUBE.Re, operands: [DECLARED.wideVelocity, WIDE_TUBE.Re] },
} as const satisfies Readonly<Record<string, Sum>>;
export const pa = (id: keyof typeof PAGE_ARITHMETIC): number => PAGE_ARITHMETIC[id].value;
