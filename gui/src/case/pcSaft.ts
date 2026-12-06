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
  The arithmetic of the PC-SAFT chapter (gui/src/ui/methods/PcSaftTheoryTool.tsx):
  the relations of a pure fluid that the chapter's worked examples evaluate by
  hand, written as src/thermo/equationOfState/PCSAFT.cpp evaluates them
  (aRes: the segment diameter, the zeta moments, the contact value of the
  hard-sphere radial distribution function; aAssoc: the association strength and
  the site fraction).  Pure fluids only, one association scheme (2B), the one
  the water and ethanol records carry.  The engine's own results, which these
  functions are held against, are in pcSaftRecorded.json, written by
  bin/curate/c535_pcsaft_record.py.

  UNITS.  The segment diameter sigma is in angstrom, as the record carries it;
  a number density in 1/angstrom^3 makes rho*sigma^3 dimensionless.  The engine
  converts sigma to metres on loading (PCSAFT.cpp) and works in 1/m^3; the two
  are the same number.
\*---------------------------------------------------------------------------*/

import recorded from "./pcSaftRecorded.json";

/** CODATA 2018 values, as src/core/Constants.H carries them. */
export const N_AVOGADRO = 6.02214076e23;   // 1/mol
export const R_GAS = 8.314462618;          // J/(mol K)

/** The pure-component parameters of a component record (`pcsaft { }` block). */
export interface PcSaftRecord {
  name: string;
  /** Path of the record the numbers were read from. */
  source: string;
  m: number;
  sigma_A: number;
  epsK: number;
  scheme?: "2B";
  epsAB_K?: number;
  kappaAB?: number;
}

/** data/standards/components/<name>.dat, pcsaft block (held by the chapter's test). */
export const RECORDS: Readonly<Record<string, PcSaftRecord>> = {
  nHexane: { name: "n-hexane", source: "data/standards/components/nHexane.dat",
    m: 3.0576, sigma_A: 3.7983, epsK: 236.77 },
  water: { name: "water", source: "data/standards/components/water.dat",
    m: 1.0656, sigma_A: 3.0007, epsK: 366.51, scheme: "2B", epsAB_K: 2500.7, kappaAB: 0.034868 },
  ethanol: { name: "ethanol", source: "data/standards/components/ethanol.dat",
    m: 2.3827, sigma_A: 3.1771, epsK: 198.24, scheme: "2B", epsAB_K: 2653.4, kappaAB: 0.032384 },
};

export type FluidId = "nHexane" | "water" | "ethanol";
export const FLUID_IDS: readonly FluidId[] = ["nHexane", "water", "ethanol"];

/** d(T) = sigma [1 - 0.12 exp(-3 eps/(kT))], in angstrom. */
export function segmentDiameter(r: PcSaftRecord, T_K: number): number {
  return r.sigma_A * (1 - 0.12 * Math.exp(-3 * r.epsK / T_K));
}

/** The number density of a liquid of molar volume v (m3/mol), in 1/angstrom^3. */
export function numberDensity_A3(v_m3mol: number): number {
  return N_AVOGADRO / v_m3mol * 1e-30;
}

/** zeta_2 and zeta_3 (= eta, the packing fraction) of a pure fluid at number density rho (1/A^3). */
export function zetas(r: PcSaftRecord, T_K: number, rho_A3: number): { z2: number; z3: number; d: number } {
  const d = segmentDiameter(r, T_K);
  const c = (Math.PI / 6) * rho_A3 * r.m;
  return { z2: c * d * d, z3: c * d * d * d, d };
}

/** The hard-sphere radial distribution function at contact, g_ii(d_ii), of a pure fluid. */
export function contactValue(z2: number, z3: number, d: number): number {
  const om = 1 - z3;
  const dd = d * d / (d + d);
  return 1 / om + dd * 3 * z2 / (om * om) + dd * dd * 2 * z2 * z2 / (om * om * om);
}

/** The association strength Delta of a pure 2B fluid, in angstrom^3. */
export function associationStrength(r: PcSaftRecord, T_K: number, g: number): number {
  return g * r.sigma_A ** 3 * r.kappaAB! * (Math.exp(r.epsAB_K! / T_K) - 1);
}

/** The fraction of unbonded sites of a 2B fluid (one donor, one acceptor, X^A = X^D):
 *  the root of  rho Delta X^2 + X - 1 = 0  in (0, 1]. */
export function siteFraction2B(rho_A3: number, delta_A3: number): number {
  const q = rho_A3 * delta_A3;
  return (-1 + Math.sqrt(1 + 4 * q)) / (2 * q);
}

/** The reduced association term of a pure 2B fluid: 2 (ln X - X/2) + 1. */
export function aAssoc2B(X: number): number {
  return 2 * (Math.log(X) - X / 2) + 1;
}

/** Everything the examples print for a pure fluid at one liquid state. */
export function liquidState(id: FluidId, T_K: number, v_m3mol: number) {
  const r = RECORDS[id]!;
  const rho = numberDensity_A3(v_m3mol);
  const { z2, z3, d } = zetas(r, T_K, rho);
  const g = contactValue(z2, z3, d);
  const out = { rho_A3: rho, d, z2, z3, g, delta: NaN, X: NaN, aAssoc: NaN };
  if (r.scheme === "2B") {
    out.delta = associationStrength(r, T_K, g);
    out.X = siteFraction2B(rho, out.delta);
    out.aAssoc = aAssoc2B(out.X);
  }
  return out;
}

/** The cross parameters of a pair under the combining rules, k_ij the correction of the energy. */
export function crossParameters(a: PcSaftRecord, b: PcSaftRecord, kij: number) {
  return {
    sigma_A: 0.5 * (a.sigma_A + b.sigma_A),
    epsK: Math.sqrt(a.epsK * b.epsK) * (1 - kij),
  };
}

export type Recorded = typeof recorded;
export const RECORDED_RUN: Recorded = recorded;

/** The vapour-label compressibility factor scan the engine recorded for a fluid at T. */
export function recordedScan(id: FluidId, T_K: number): { P_bar: number[]; Z: number[] } {
  return { P_bar: recorded.P_bar, Z: (recorded.scans as Record<string, Record<string, number[]>>)[id]![String(T_K)]! };
}
