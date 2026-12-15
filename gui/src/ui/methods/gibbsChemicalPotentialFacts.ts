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
  gibbsChemicalPotentialFacts -- what the chapter "Gibbs energy and chemical
  potential" reads from three engine runs, and the arithmetic of its problems.

  THE WITNESSES
    water   props/thermo/refEoS02_water_saturation_phases (choupoProps):
            two IAPWS-95 states at 450 K and the saturation pressure, on the
            liquid and on the vapour branch; the engine publishes g and phi
            of each (operationResults diagnostics).
    shift   steady/gibbs/gibbs01_water_gas_shift (choupoSolve): the element
            potentials lambda_C, lambda_H, lambda_O of the Gibbs reactor, the
            engine's numbers; the chemical potential of a species is the
            page's declared sum over its atoms, and the stoichiometric sum
            of the reaction is the page's declared weighted sum.
    pair    props/scan/binary04_tangent_plane_water_nbutanol (choupoProps),
            the case of the chapter on the number of phases, read through the
            SAME reader (phaseTangent.ts): the two liquids and their equal
            activities; the Gibbs-Duhem residual is the page's finite
            difference on the engine's activity table.

  NO PROPERTY, NO EQUILIBRIUM AND NO ACTIVITY MODEL IS EVALUATED HERE.  The
  atoms of a species and the stoichiometry of the reaction are the case's own
  declarations, held to the case's dictionary by a test.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { GIBBS_PROBLEM } from "./gibbsChemicalPotentialLesson.js";
import { phasesFromViews, type PhasesData } from "./phaseTangent.js";

export const GIBBS_WATER_CASE = "props/thermo/refEoS02_water_saturation_phases";
export const GIBBS_SHIFT_CASE = "steady/gibbs/gibbs01_water_gas_shift";
export const GIBBS_PAIR_CASE = "props/scan/binary04_tangent_plane_water_nbutanol";
export const SHIFT_UNIT = "wgs";
export const WATER_OPS = { liquid: "liquid450", vapour: "vapour450" } as const;
/** The pair case's temperature, K (the chapter on the number of phases holds the same one to the propsDict). */
export const PAIR_T_K = 298.15;
/** The gas constant of the engine, J/(mol K) (src/core/Constants.H); the same value the chapter on the number of phases uses. */
export const R_GAS = 8.314462618;

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The atoms of a species, as the case declares them (system/flowsheetDict `atoms ( C H O )`). */
export const SHIFT_ATOMS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  CO: { C: 1, H: 0, O: 1 }, water: { C: 0, H: 2, O: 1 }, CO2: { C: 1, H: 0, O: 2 }, H2: { C: 0, H: 2, O: 0 },
};
/** The reaction CO + H2O = CO2 + H2: stoichiometric numbers, negative for a reactant. */
export const SHIFT_NU: Readonly<Record<string, number>> = { CO: -1, water: -1, CO2: 1, H2: 1 };
export const ELEMENTS = ["C", "H", "O"] as const;

// ---- water on the saturation line --------------------------------------------------

export interface WaterState { T: number; p: number; g: number; phi: number; rho: number; h: number; s: number }
export interface WaterFacts {
  liquid: WaterState; vapour: WaterState;
  /** PAGE: g_liquid - g_vapour, J/kg */
  dg: number;
  /** PAGE: phi_liquid - phi_vapour */
  dphi: number;
  /** PAGE: f = phi p of each phase (pure fluid, mole fraction one), Pa */
  fLiquid: number; fVapour: number;
  /** PAGE: the enthalpy of vaporisation h_V - h_L and T (s_V - s_L), J/kg: g = h - T s in each phase */
  dh: number; TdS: number;
}

function state(r: RunResult, name: string): WaterState | null {
  const d = r.operationResults?.find((o) => o.name === name)?.diagnostics;
  if (!d) return null;
  const v = (k: string): number | null => fin(d[k]);
  const [T, p, g, phi, rho, h, s] = [v("T"), v("p"), v("g"), v("phi"), v("rho"), v("h"), v("s")];
  if ([T, p, g, phi, rho, h, s].some((x) => x === null)) return null;
  return { T: T!, p: p!, g: g!, phi: phi!, rho: rho!, h: h!, s: s! };
}

export function waterFacts(r: RunResult | null | undefined): WaterFacts | null {
  if (!r) return null;
  const liquid = state(r, WATER_OPS.liquid), vapour = state(r, WATER_OPS.vapour);
  if (!liquid || !vapour) return null;
  return {
    liquid, vapour, dg: liquid.g - vapour.g, dphi: liquid.phi - vapour.phi,
    fLiquid: liquid.phi * liquid.p, fVapour: vapour.phi * vapour.p,
    dh: vapour.h - liquid.h, TdS: liquid.T * (vapour.s - liquid.s),
  };
}

// ---- the reacting gas: element potentials and the species' potentials --------------

export interface ShiftSpecies {
  species: string; y: number | null;
  /** PAGE: sum over the atoms of the engine's element potentials, J/mol */
  mu: number; nu: number;
}
export interface ShiftFacts {
  T: number | null; P: number | null;
  /** ENGINE: lambda_<element>, J/mol */
  lambda: Record<string, number>;
  species: ShiftSpecies[];
  /** PAGE: sum of nu_i mu_i, J/mol (zero at equilibrium) */
  stoichSum: number;
  /** PAGE: the potentials of the products and of the reactants, J/mol */
  products: number; reactants: number;
  iterations: number | null; converged: boolean;
}

export function shiftFacts(r: RunResult | null | undefined): ShiftFacts | null {
  const k = r?.kpis?.[SHIFT_UNIT];
  if (!k) return null;
  const lambda: Record<string, number> = {};
  for (const e of ELEMENTS) {
    const v = fin(k[`lambda_${e}`]);
    if (v === null) return null;
    lambda[e] = v;
  }
  const species: ShiftSpecies[] = Object.keys(SHIFT_ATOMS).map((sp) => ({
    species: sp, y: fin(k[`y_${sp}`]), nu: SHIFT_NU[sp]!,
    mu: ELEMENTS.reduce((s, e) => s + (SHIFT_ATOMS[sp]![e] ?? 0) * lambda[e]!, 0),
  }));
  return {
    T: fin(k["T"]), P: fin(k["P"]), lambda, species,
    stoichSum: species.reduce((s, x) => s + x.nu * x.mu, 0),
    products: species.filter((x) => x.nu > 0).reduce((s, x) => s + x.nu * x.mu, 0),
    reactants: species.filter((x) => x.nu < 0).reduce((s, x) => s - x.nu * x.mu, 0),
    iterations: fin(k["iterations"]), converged: k["converged"] === 1,
  };
}

// ---- the liquid pair ----------------------------------------------------------------

export interface PairFacts {
  T: number;
  /** ENGINE: the two liquids, increasing x1 (x1 is water): x, and the activities of both components in each */
  lo: { x: number; a1: number; a2: number }; hi: { x: number; a1: number; a2: number };
  /** PAGE: the activity differences between the two liquids */
  da1: number; da2: number;
  /** PAGE: RT ln a of each component, J/mol (the chemical potential less its pure-liquid value), the same in both liquids */
  dmu1: number; dmu2: number;
  /** PAGE: the Gibbs-Duhem terms x1 d ln a1/dx1 and x2 d ln a2/dx1 at node x, by the central difference of the table */
  gd: { x: number; t1: number; t2: number; sum: number } | null;
}

export function pairFacts(d: PhasesData | null): PairFacts | null {
  if (!d || d.binAct.length !== 2) return null;
  const [lo, hi] = d.binAct as readonly [{ x: number; a1: number; a2: number }, { x: number; a1: number; a2: number }];
  const k = d.x.findIndex((x) => Math.abs(x - 0.5) < 1e-9);
  let gd: PairFacts["gd"] = null;
  if (k > 0 && k < d.x.length - 1) {
    const dx = d.x[k + 1]! - d.x[k - 1]!;
    const t1 = d.x[k]! * (Math.log(d.a1[k + 1]!) - Math.log(d.a1[k - 1]!)) / dx;
    const t2 = (1 - d.x[k]!) * (Math.log(d.a2[k + 1]!) - Math.log(d.a2[k - 1]!)) / dx;
    gd = { x: d.x[k]!, t1, t2, sum: t1 + t2 };
  }
  const RT = R_GAS * d.T;
  return { T: d.T, lo, hi, da1: hi.a1 - lo.a1, da2: hi.a2 - lo.a2, dmu1: RT * Math.log(lo.a1), dmu2: RT * Math.log(lo.a2), gd };
}

/** The pair from a run's csvFiles, through the reader the chapter on the number of phases uses. */
export function pairFromRun(r: RunResult | null | undefined): PairFacts | null {
  const files = r?.csvFiles;
  if (!files) return null;
  const keys = Object.keys(files);
  const get = (view: string): string | undefined => {
    const k = keys.find((p) => p.endsWith(`/${view}.csv`));
    return k === undefined ? undefined : files[k];
  };
  return pairFacts(phasesFromViews(get, PAIR_T_K));
}

// ---- the problems: the page's arithmetic on the statements' numbers -----------------

const P = GIBBS_PROBLEM;

/** Problem 1: G = sum n_i mu_i, and the change for a small addition of component 2. */
export function solveSum(): { G: number; dG: number; g1: number; g2: number } {
  const g1 = P.mix.n1 * P.mix.mu1, g2 = P.mix.n2 * P.mix.mu2;
  return { G: g1 + g2, g1, g2, dG: P.mix.mu2 * P.mix.dn };
}

/** Problem 2: Gibbs-Duhem on ln gamma_1 = A x_2^2: ln gamma_2 = A x_1^2 and the check at the point. */
export function solveMargules(): { lnG2: number; gamma2: number; lnG1: number; gd: number } {
  const { A, x1 } = P.margules;
  const x2 = 1 - x1;
  const lnG2 = A * x1 * x1;
  // d ln gamma_1/dx_1 = -2 A x_2 ; d ln gamma_2/dx_1 = 2 A x_1; x_1 (-2 A x_2) + x_2 (2 A x_1) = 0
  const gd = x1 * (-2 * A * x2) + x2 * (2 * A * x1);
  return { lnG2, gamma2: Math.exp(lnG2), lnG1: A * x2 * x2, gd };
}

/** Problem 3: the direction and the change of G for a transfer from the phase of higher potential. */
export function solveTransfer(): { from: "alpha" | "beta"; to: "alpha" | "beta"; dG: number } {
  const { muAlpha, muBeta, dn } = P.transfer;
  const from = muAlpha > muBeta ? "alpha" : "beta";
  const to = from === "alpha" ? "beta" : "alpha";
  const muFrom = from === "alpha" ? muAlpha : muBeta, muTo = to === "alpha" ? muAlpha : muBeta;
  return { from, to, dG: (muTo - muFrom) * dn };
}
