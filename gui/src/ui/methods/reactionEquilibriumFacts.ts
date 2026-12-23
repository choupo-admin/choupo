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
  reactionEquilibriumFacts -- what the chapter "Reaction equilibrium" reads from
  two engine runs, and the arithmetic of its problems.

  THE WITNESSES
    shift   steady/gibbs/gibbs01_water_gas_shift (choupoSolve): the Gibbs
            reactor at 800 K and 1 bar: the mole fractions, the outlet flow and
            the element potentials lambda_C, lambda_H, lambda_O.
    K       props/gibbs/reactionEquilibrium01_water_gas_shift_K (choupoProps):
            `reactionGibbs` on the same reaction at seven temperatures: dH, dS,
            dG and ln K, the engine's numbers.

  NO PROPERTY, NO EQUILIBRIUM AND NO KINETICS IS EVALUATED HERE.  Every number
  marked PAGE is a difference, a sum, a ratio, an exponential or a logarithm of
  engine numbers by a formula the chapter states.  The coefficients, the atoms
  and the feed are the cases' own declarations, held to their dictionaries by a
  test.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import FIGURE_ROWS from "./figureRowsRecorded.json";
import { REACTION_PROBLEM_DATA } from "./reactionEquilibriumLesson.js";

export const SHIFT_CASE = "steady/gibbs/gibbs01_water_gas_shift";
export const K_CASE = "props/gibbs/reactionEquilibrium01_water_gas_shift_K";
export const SHIFT_UNIT = "wgs";
export const K_OP = "shiftK";
export const K_REACTION = "waterGasShift";
/** The temperatures of the reactionGibbs operation, K (held to the case's propsDict by a test). */
export const K_TEMPERATURES = [600, 700, 750, 800, 850, 900, 1000] as const;
/** The temperature of the Gibbs reactor, K (system/flowsheetDict), also a row of the table above. */
export const SHIFT_T = 800;
/** The gas constant of the engine, J/(mol K) (src/core/Constants.H). */
export const R_GAS = 8.314462618;

export const SPECIES = ["CO", "water", "CO2", "H2"] as const;
export type Sp = (typeof SPECIES)[number];
/** The reaction CO + H2O = CO2 + H2 (constant/reactions of the K case): negative for a reactant. */
export const NU: Readonly<Record<Sp, number>> = { CO: -1, water: -1, CO2: 1, H2: 1 };
/** The feed of the Gibbs reactor, kmol/h (0/feed). */
export const FEED_N0: Readonly<Record<Sp, number>> = { CO: 0.5, water: 0.5, CO2: 0, H2: 0 };
export const ELEMENTS = ["C", "H", "O"] as const;
export type El = (typeof ELEMENTS)[number];
/** The atoms of each species (system/flowsheetDict of the Gibbs reactor). */
export const ATOMS: Readonly<Record<Sp, Readonly<Record<El, number>>>> = {
  CO: { C: 1, H: 0, O: 1 }, water: { C: 0, H: 2, O: 1 }, CO2: { C: 1, H: 0, O: 2 }, H2: { C: 0, H: 2, O: 0 },
};
/** The declared additions of the fourth step, kmol/h (the page's, not the engine's). */
export const ADDITION = { CO2: 0.2, CO: 0.2 } as const;

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const label = (T: number): string => `${K_REACTION}_T${T}K`;

// ---- the Gibbs reactor ----------------------------------------------------------------

export interface ShiftFacts {
  T: number | null; P: number | null;
  /** ENGINE: mole fractions and the outlet flow, kmol/h */
  y: Record<Sp, number>; fOut: number;
  /** PAGE: n_i = y_i F_out, kmol/h */
  n: Record<Sp, number>;
  /** PAGE: the extent of each species, (n_i - n_i0) / nu_i, kmol/h */
  xi: Record<Sp, number>;
  /** ENGINE: lambda_<element>, J/mol */
  lambda: Record<El, number>;
  /** PAGE: mu_i = sum of atoms times lambda, J/mol; nu_i mu_i */
  mu: Record<Sp, number>; numu: Record<Sp, number>;
  /** PAGE: sum of nu_i mu_i, J/mol */
  slope: number;
  /** PAGE: the quotient of the amounts (the sum of coefficients is zero, so it equals the quotient of the activities) */
  q: number;
}

export function shiftFacts(r: RunResult | null | undefined): ShiftFacts | null {
  const k = r?.kpis?.[SHIFT_UNIT];
  if (!k) return null;
  const y = {} as Record<Sp, number>, n = {} as Record<Sp, number>, xi = {} as Record<Sp, number>;
  const mu = {} as Record<Sp, number>, numu = {} as Record<Sp, number>, lambda = {} as Record<El, number>;
  const fOut = fin(k["F_out_kmol_h"]);
  if (fOut === null) return null;
  for (const e of ELEMENTS) { const v = fin(k[`lambda_${e}`]); if (v === null) return null; lambda[e] = v; }
  for (const sp of SPECIES) {
    const v = fin(k[`y_${sp}`]);
    if (v === null) return null;
    y[sp] = v; n[sp] = v * fOut; xi[sp] = (n[sp] - FEED_N0[sp]) / NU[sp];
    mu[sp] = ELEMENTS.reduce((s, e) => s + ATOMS[sp][e] * lambda[e], 0);
    numu[sp] = NU[sp] * mu[sp];
  }
  return {
    T: fin(k["T"]), P: fin(k["P"]), y, fOut, n, xi, lambda, mu, numu,
    slope: SPECIES.reduce((s, sp) => s + numu[sp], 0),
    q: quotient(n),
  };
}

/** PAGE: Q = prod n_i^nu_i, the quotient of the activities of ideal gases when the coefficients sum to zero. */
export function quotient(n: Readonly<Record<Sp, number>>): number {
  return SPECIES.reduce((q, sp) => q * Math.pow(n[sp], NU[sp]), 1);
}

// ---- the reactionGibbs table -----------------------------------------------------------

export interface KRow {
  T: number;
  /** ENGINE */
  dH_kJ: number; dS_J: number; dG_kJ: number; lnK: number;
  /** PAGE: K = exp(ln K); dH - T dS, kJ/mol */
  K: number; dGfromHS_kJ: number;
}

export function kRows(r: RunResult | null | undefined): KRow[] | null {
  const d = r?.operationResults?.find((o) => o.name === K_OP)?.diagnostics;
  if (!d) return null;
  const rows: KRow[] = [];
  for (const T of K_TEMPERATURES) {
    const [dH, dS, dG, lnK] = [fin(d[`${label(T)}_dH_kJ_mol`]), fin(d[`${label(T)}_dS_J_molK`]), fin(d[`${label(T)}_dG_kJ_mol`]), fin(d[`${label(T)}_lnK`])];
    if (dH === null || dS === null || dG === null || lnK === null) return null;
    rows.push({ T, dH_kJ: dH, dS_J: dS, dG_kJ: dG, lnK, K: Math.exp(lnK), dGfromHS_kJ: dH - (T * dS) / 1000 });
  }
  return rows;
}

export const rowAt = (rows: readonly KRow[] | null, T: number): KRow | null => rows?.find((x) => x.T === T) ?? null;

/** PAGE: the slope of ln K against 1/T between two rows, times -R, kJ/mol: van 't Hoff's estimate of the standard enthalpy. */
export function vantHoffEstimate(a: KRow, b: KRow): number {
  return (-R_GAS * (b.lnK - a.lnK) / (1 / b.T - 1 / a.T)) / 1000;
}

/** PAGE: the quotient of the reactor's equilibrium composition over the K of the other route at the reactor's temperature. */
export function routesMeet(s: ShiftFacts | null, rows: readonly KRow[] | null): { q: number; K: number; ratio: number } | null {
  const row = rowAt(rows, SHIFT_T);
  if (!s || !row) return null;
  return { q: s.q, K: row.K, ratio: s.q / row.K };
}

// ---- the quotient and the direction ----------------------------------------------------

export interface DirectionRow { id: string; what: string; n: Record<Sp, number>; q: number | null; slope_kJ: number | null; direction: "forward" | "backward" | "rest" }

/** PAGE: the slope R T ln(Q/K) on four mixtures: the feed, the equilibrium, and the equilibrium with one declared addition each. */
export function directionRows(s: ShiftFacts | null, rows: readonly KRow[] | null): DirectionRow[] | null {
  const row = rowAt(rows, SHIFT_T);
  if (!s || !row) return null;
  const mk = (id: string, what: string, n: Record<Sp, number>): DirectionRow => {
    const q = quotient(n);
    const bad = !(q > 0) || !Number.isFinite(q);
    const slope = bad ? null : (R_GAS * SHIFT_T * Math.log(q / row.K)) / 1000;
    const direction = slope === null ? (q === 0 ? "forward" : "backward") : Math.abs(slope) < 1e-6 ? "rest" : slope < 0 ? "forward" : "backward";
    return { id, what, n, q: bad ? null : q, slope_kJ: slope, direction };
  };
  return [
    mk("feed", "the feed: no product yet", { ...FEED_N0 } as Record<Sp, number>),
    mk("equilibrium", "the engine's equilibrium", { ...s.n }),
    mk("addCO2", "equilibrium plus a declared addition of carbon dioxide", { ...s.n, CO2: s.n.CO2 + ADDITION.CO2 }),
    mk("addCO", "equilibrium plus a declared addition of carbon monoxide", { ...s.n, CO: s.n.CO + ADDITION.CO }),
  ];
}

// ---- the Gibbs energy along the extent (recorded run, bin/curate/c1030_figure_rows.py) ----------

export interface CurveRow { xi: number; g_kJ: number }
/** ENGINE: H and S of the mixture at each extent, one mole of mixture; PAGE: G = H - T S, less that of the feed, kJ per mole of mixture. */
export function gibbsCurve(): CurveRow[] {
  const { T, rows } = FIGURE_ROWS.gibbs;
  const g = (r: { H: number; S: number }): number => (r.H - T * r.S) / 1000;
  return rows.map((r) => ({ xi: r.xi, g_kJ: g(r) - g(rows[0]!) }));
}
/** PAGE: the amounts at an extent, n_i = n_i0 + nu_i xi, and their quotient. */
export const quotientAt = (xi: number): number =>
  quotient(Object.fromEntries(SPECIES.map((sp) => [sp, FEED_N0[sp] + NU[sp] * xi])) as Record<Sp, number>);
/** PAGE: the slope of G at an extent, R T ln(Q/K), kJ/mol, with the K of the other route. */
export const slopeAt = (xi: number, K: number): number => (R_GAS * SHIFT_T * Math.log(quotientAt(xi) / K)) / 1000;

/** PAGE: the sum of the coefficients (zero for the shift reaction: the pressure drops out of Q). */
export const sumNu = (): number => SPECIES.reduce((s, sp) => s + NU[sp], 0);

// ---- the element balances ---------------------------------------------------------------

/** PAGE: for each element, the sum over the species of atoms times nu_i. */
export function elementSums(): Record<El, number> {
  const out = {} as Record<El, number>;
  for (const e of ELEMENTS) out[e] = SPECIES.reduce((s, sp) => s + ATOMS[sp][e] * NU[sp], 0);
  return out;
}

/** PAGE: the rank of the matrix of atoms (rows: elements, columns: species), by Gaussian elimination. */
export function atomRank(): number {
  const m = ELEMENTS.map((e) => SPECIES.map((sp) => ATOMS[sp][e]));
  let rank = 0;
  const rows = m.length, cols = SPECIES.length;
  for (let c = 0; c < cols && rank < rows; c++) {
    let p = rank;
    for (let i = rank + 1; i < rows; i++) if (Math.abs(m[i]![c]!) > Math.abs(m[p]![c]!)) p = i;
    if (Math.abs(m[p]![c]!) < 1e-12) continue;
    [m[rank], m[p]] = [m[p]!, m[rank]!];
    for (let i = rank + 1; i < rows; i++) {
      const f = m[i]![c]! / m[rank]![c]!;
      for (let j = c; j < cols; j++) m[i]![j] = m[i]![j]! - f * m[rank]![j]!;
    }
    rank++;
  }
  return rank;
}

// ---- the problems: the page's arithmetic on the statements' numbers --------------------

const P = REACTION_PROBLEM_DATA;

/** Problem 1: A to B in one mole; K = exp(-dG/RT), xi = K / (1 + K) for one mole of A. */
export function solveExtent(): { K: number; xi: number; yA: number; yB: number } {
  const K = Math.exp((-P.extent.dG0_kJ * 1000) / (R_GAS * P.extent.T));
  const xi = (P.extent.n0 * K) / (1 + K);
  return { K, xi, yA: (P.extent.n0 - xi) / P.extent.n0, yB: xi / P.extent.n0 };
}

/** Problem 2: Q = nC p0 ... at the standard pressure the activities are partial pressures over p0; two moles fewer on the left raises Q with P. */
export function solveDirection(): { q: number; ratio: number; direction: "forward" | "backward"; dNu: number } {
  const { K, nA, nB, nC } = P.direction;
  const n = nA + nB + nC;
  const q = (nC / n) / ((nA / n) * (nB / n));
  return { q, ratio: q / K, direction: q < K ? "forward" : "backward", dNu: -1 };
}

/** Problem 3: integrated van 't Hoff with a constant enthalpy. */
export function solveTemperature(): { K2: number; ratio: number } {
  const { dH_kJ, T1, K1, T2 } = P.temperature;
  const K2 = K1 * Math.exp((-(dH_kJ * 1000) / R_GAS) * (1 / T2 - 1 / T1));
  return { K2, ratio: K2 / K1 };
}
