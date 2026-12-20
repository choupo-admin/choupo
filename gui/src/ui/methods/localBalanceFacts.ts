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


/*---------------------------------------------------------------------------*\
  localBalanceFacts -- what the chapter "Local balances and fluxes" reads from
  the engine, and the arithmetic of its problems.

  THE WITNESSES
    coefficients  the golden rows of props/transport/headNumbers01_water_nitrogen_20C
                  (viscosity, conductivity, two diffusion coefficients, and the
                  density and heat capacity the two diffusivities of momentum and
                  energy are formed with), read through the table of the chapter
                  on orders of magnitude (ordersOfMagnitudeFacts), so one number has
                  one value in both chapters;
    iso           props/reactor/thiele01_sphere_first_order (choupoProps): a
                  first-order reaction in a sphere solved by finite differences,
                  with the closed form beside it, the effectiveness factor from
                  the volume integral and from the flux at the surface, and the
                  concentration field (pelletConcentrationField.csv);
    thermal       props/reactor/thiele02_prater_temperature: the same pellet with
                  a `thermal {}` block: the Prater number, the surface
                  concentration and the temperature field.

  NO PROPERTY AND NO EQUILIBRIUM IS EVALUATED HERE.  The effective coefficient,
  the modulus, the centre concentration of the closed form, the Prater
  temperature rise, the surface flux, the conductance and the layer thickness
  are the page's declared arithmetic on the engine's numbers, each in ONE
  function below.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { FIELD_CSV, readPelletDiagnostics, readPelletField, type FieldRead, type PelletDiagnostics } from "../../case/thielePellet.js";
import { CASE_A, alphaGas, alphaWater, d, dGas, dLiquid, nuGas, nuWater } from "./ordersOfMagnitudeFacts.js";
import { LOCAL_PROBLEM_DATA } from "./localBalanceLesson.js";

export const COEFFICIENT_CASE = "props/transport/headNumbers01_water_nitrogen_20C";
export const ISO_CASE = "props/reactor/thiele01_sphere_first_order";
export const THERMAL_CASE = "props/reactor/thiele02_prater_temperature";

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

// ---- the coefficients (golden rows) ------------------------------------------------------

export interface CoefficientRow { id: string; what: string; value: number; unit: string; law: "momentum" | "heat" | "species" | "page" }

/** ENGINE (golden rows of headNumbers01): the three coefficients at 293.15 K and 101 325 Pa, and the three diffusivities formed from them. */
export function coefficientRows(): CoefficientRow[] {
  return [
    { id: "mu-water", what: "dynamic viscosity of liquid water", value: d(CASE_A, "water20", "viscosity_liquid"), unit: "Pa s", law: "momentum" },
    { id: "mu-gas", what: "dynamic viscosity of nitrogen", value: d(CASE_A, "n2gas20", "viscosity"), unit: "Pa s", law: "momentum" },
    { id: "k-water", what: "thermal conductivity of liquid water", value: d(CASE_A, "water20", "thermal_conductivity_liquid"), unit: "W/(m K)", law: "heat" },
    { id: "k-gas", what: "thermal conductivity of nitrogen", value: d(CASE_A, "n2gas20", "thermal_conductivity"), unit: "W/(m K)", law: "heat" },
    { id: "d-gas", what: "diffusion coefficient of water vapour in nitrogen", value: dGas(), unit: "m²/s", law: "species" },
    { id: "d-liquid", what: "diffusion coefficient of ethanol in water, infinite dilution", value: dLiquid(), unit: "m²/s", law: "species" },
  ];
}
/** PAGE: the diffusivities of momentum and of energy, the quotients of the coefficients by density (and heat capacity). */
export function diffusivityRows(): CoefficientRow[] {
  return [
    { id: "nu-water", what: "kinematic viscosity of liquid water", value: nuWater(), unit: "m²/s", law: "page" },
    { id: "nu-gas", what: "kinematic viscosity of nitrogen", value: nuGas(), unit: "m²/s", law: "page" },
    { id: "alpha-water", what: "thermal diffusivity of liquid water", value: alphaWater(), unit: "m²/s", law: "page" },
    { id: "alpha-gas", what: "thermal diffusivity of nitrogen", value: alphaGas(), unit: "m²/s", law: "page" },
  ];
}

// ---- the two pellet runs -----------------------------------------------------------------

export interface PelletRun {
  diag: PelletDiagnostics;
  field: FieldRead;
  /** the keys of the operation's diagnostics that only the thermal block writes, null on the isothermal run */
  prater: { beta: number; cSurface: number; heatOfReaction: number; thermalCond: number } | null;
  T: number | null;
}

/** ENGINE: one thielePellet run read through the reader the Thiele chapter uses. */
export function pelletRun(r: RunResult | null | undefined): PelletRun | null {
  const diag = readPelletDiagnostics(r?.operationResults);
  const csv = r?.csvFiles?.[FIELD_CSV];
  if (!diag || !csv) return null;
  const f = readPelletField(csv);
  if (!f.ok) return null;
  const dg = r?.operationResults?.find((o) => o.type === "thielePellet")?.diagnostics ?? {};
  const b = fin(dg["prater_beta"]), c = fin(dg["prater_c_surface"]), h = fin(dg["prater_heatOfReaction"]), kk = fin(dg["prater_thermalCond"]);
  const prater = b !== null && c !== null && h !== null && kk !== null ? { beta: b, cSurface: c, heatOfReaction: h, thermalCond: kk } : null;
  return { diag, field: f.read, prater, T: fin(dg["T"]) };
}

/** PAGE: D_eff = D_molecular epsilon / tau. */
export const effectiveFromParts = (p: PelletRun): number | null =>
  p.diag.dMolecular !== undefined && p.diag.epsilonP !== undefined && p.diag.tau !== undefined ? (p.diag.dMolecular * p.diag.epsilonP) / p.diag.tau : null;

/** PAGE: the modulus on the radius, R sqrt(k / D_eff). */
export const modulusFromParts = (p: PelletRun): number | null =>
  p.diag.dimension !== undefined && p.diag.rateConstant !== undefined && p.diag.dEff !== undefined
    ? p.diag.dimension * Math.sqrt(p.diag.rateConstant / p.diag.dEff) : null;

/** PAGE: the concentration at the centre of a sphere, phi / sinh(phi). */
export const centreFromModulus = (phi: number): number => phi / Math.sinh(phi);

/** PAGE: the relative difference of the two effectivenesses (volume integral and surface flux), against the engine's own. */
export const volumeVsFlux = (p: PelletRun): number | null =>
  p.diag.eta !== undefined && p.diag.etaFlux !== undefined ? Math.abs(p.diag.eta - p.diag.etaFlux) / p.diag.eta : null;

/** The first and the last row of the field: the centre and the surface. */
export const centreRow = (p: PelletRun) => p.field.rows[0]!;
export const surfaceRow = (p: PelletRun) => p.field.rows[p.field.rows.length - 1]!;

/** PAGE: T(centre) - T(surface) from the temperature columns of the field, K; null on an isothermal field. */
export function temperatureRise(p: PelletRun): number | null {
  const a = centreRow(p).tK, b = surfaceRow(p).tK;
  return a !== undefined && b !== undefined ? a - b : null;
}
/** PAGE: the Prater rise, beta T_s (1 - c_centre / c_s), K, with T_s the temperature of the surface row. */
export function praterRise(p: PelletRun): number | null {
  const t = surfaceRow(p).tK;
  if (!p.prater || t === undefined) return null;
  return p.prater.beta * t * (1 - centreRow(p).u);
}

/** PAGE: the flux at the surface, eta_flux k c_s Lambda, kmol/(m2 s); Lambda = V/S. */
export function surfaceFlux(p: PelletRun): number | null {
  if (!p.prater || p.diag.etaFlux === undefined || p.diag.rateConstant === undefined || p.diag.lambda === undefined) return null;
  return p.diag.etaFlux * p.diag.rateConstant * p.prater.cSurface * p.diag.lambda;
}
/** PAGE: the conductance of the pellet seen from its surface, J_s / c_s, m/s. */
export function surfaceConductance(p: PelletRun): number | null {
  const j = surfaceFlux(p);
  return j !== null && p.prater ? j / p.prater.cSurface : null;
}
/** PAGE: the length over which the concentration falls, D_eff / conductance, m. */
export function layerThickness(p: PelletRun): number | null {
  const kc = surfaceConductance(p);
  return kc !== null && p.diag.dEff !== undefined ? p.diag.dEff / kc : null;
}

// ---- the problems -------------------------------------------------------------------------

export const LOCAL_PROBLEM = LOCAL_PROBLEM_DATA;

export function solveFilm(): { flux: number; kc: number; drive: number } {
  const f = LOCAL_PROBLEM.film, delta = f.delta_mm / 1000;
  const drive = f.c1 - f.c2;
  return { flux: (f.D * drive) / delta, kc: f.D / delta, drive };
}
export function solveWall(): { q: number; Tx: number } {
  const w = LOCAL_PROBLEM.wall;
  const q = (w.k * (w.T1 - w.T2)) / w.L;
  return { q, Tx: w.T1 - (q * w.x) / w.k };
}
export function solvePellet(): { phi: number; centre: number; phiBig: number; centreBig: number } {
  const p = LOCAL_PROBLEM.pellet, kk = Math.sqrt(p.k / p.D);
  const phi = (p.R_mm / 1000) * kk, phiBig = (p.Rbig_mm / 1000) * kk;
  return { phi, centre: centreFromModulus(phi), phiBig, centreBig: centreFromModulus(phiBig) };
}
