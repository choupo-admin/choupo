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
  propertyOriginsJoback -- the arithmetic of the chapter "Origin of property
  data", as plain functions, so that a test holds every number the chapter
  prints to the engine.

  What is here, and where it comes from:
    * GROUPS: the contributions of the five Joback groups the chapter uses,
      copied from data/standards/parameters/Joback.dat (Joback and Reid 1987,
      as tabulated in Poling, Prausnitz and O'Connell, 5th ed., Table 2-2, the
      source the data file names).  The test pins every value to that file:
      the file is the one home, this table a pinned copy.
    * jobackEstimate: the correlations as src/propertyOps/Joback.cpp evaluates
      them, with the acentric factor of src/thermo/DerivedClosures.H.
    * COMPOUNDS: the three witnesses of tutorials/props/estimate/, with the
      reference values their `reference` blocks cite (pinned to the dicts).
    * recordScalars: the measured and fitted entries of a catalogue record,
      read from its text, so that the estimate is set beside the record.

  Every value this module returns is the chapter's own arithmetic (origin
  "page"); the engine's run is the other column, never produced here.
\*---------------------------------------------------------------------------*/

/** One Joback group: contributions as tabulated (kJ/mol, K-free increments, cm3/mol). */
export interface JobackGroup {
  nA: number;
  dTc: number; dPc: number; dVc: number; dTb: number;
  dHf: number; dGf: number; dHv: number;
  cp: readonly [number, number, number, number];
}

/** The groups the chapter uses (data/standards/parameters/Joback.dat). */
export const GROUPS: Readonly<Record<string, JobackGroup>> = {
  CH3: { nA: 4, dTc: 0.0141, dPc: -0.0012, dVc: 65, dTb: 23.58, dHf: -76.45, dGf: -43.96, dHv: 2.373,
    cp: [19.50, -8.08e-3, 1.53e-4, -9.67e-8] },
  CH2: { nA: 3, dTc: 0.0189, dPc: 0.0000, dVc: 56, dTb: 22.88, dHf: -20.64, dGf: 8.42, dHv: 2.226,
    cp: [-0.909, 9.50e-2, -5.44e-5, 1.19e-8] },
  OH: { nA: 2, dTc: 0.0741, dPc: 0.0112, dVc: 28, dTb: 92.88, dHf: -208.04, dGf: -189.20, dHv: 16.826,
    cp: [25.7, -6.91e-2, 1.77e-4, -9.88e-8] },
  ketone: { nA: 2, dTc: 0.0380, dPc: 0.0031, dVc: 62, dTb: 76.75, dHf: -133.22, dGf: -120.50, dHv: 7.488,
    cp: [6.45, 6.70e-2, -3.57e-5, 2.86e-9] },
  arCH: { nA: 2, dTc: 0.0082, dPc: 0.0011, dVc: 41, dTb: 26.73, dHf: 2.09, dGf: 11.30, dHv: 2.544,
    cp: [-2.14, 5.74e-2, -1.64e-6, -1.59e-8] },
};

/** A molecule as a list of (group, count). */
export type GroupCount = readonly (readonly [string, number])[];

/** The constants of the correlations, as src/propertyOps/Joback.cpp writes them. */
export const JOBACK_CONSTANTS = {
  Tb0: 198.2, Tc0: 0.584, Tc1: 0.965, Pc0: 0.113, Pc1: 0.0032,
  Vc0: 17.5, Hf0: 68.29, Gf0: 53.88, Hv0: 15.30,
  cp0: -37.93, cp1: 0.210, cp2: -3.91e-4, cp3: 2.06e-7,
  atm_bar: 1.01325,
} as const;

/** The sums over the groups, before any correlation is applied. */
export interface JobackSums {
  nA: number; Tb: number; Tc: number; Pc: number; Vc: number;
  Hf: number; Gf: number; Hv: number; cp: [number, number, number, number];
}

export function jobackSums(groups: GroupCount): JobackSums {
  const s: JobackSums = { nA: 0, Tb: 0, Tc: 0, Pc: 0, Vc: 0, Hf: 0, Gf: 0, Hv: 0, cp: [0, 0, 0, 0] };
  for (const [name, n] of groups) {
    const g = GROUPS[name];
    if (!g) throw new Error(`group ${name} is not in the chapter's table`);
    s.nA += n * g.nA; s.Tb += n * g.dTb; s.Tc += n * g.dTc; s.Pc += n * g.dPc; s.Vc += n * g.dVc;
    s.Hf += n * g.dHf; s.Gf += n * g.dGf; s.Hv += n * g.dHv;
    for (let i = 0; i < 4; i++) s.cp[i] = s.cp[i]! + n * g.cp[i]!;
  }
  return s;
}

/** Lee-Kesler acentric factor from (Tb, Tc, Pc in atm), src/thermo/DerivedClosures.H. */
export function leeKeslerOmega(Tb: number, Tc: number, Pc_atm: number): number {
  const Tbr = Tb / Tc;
  const t6 = Tbr ** 6;
  const alpha = -Math.log(Pc_atm) - 5.97214 + 6.09648 / Tbr + 1.28862 * Math.log(Tbr) - 0.169347 * t6;
  const beta = 15.2518 - 15.6875 / Tbr - 13.4721 * Math.log(Tbr) + 0.43577 * t6;
  return alpha / beta;
}

/** The estimate, in the keys of the engine's published diagnostics. */
export interface JobackEstimate {
  Tb_K: number; Tc_K: number; Pc_bar: number; Vc_cm3mol: number; omega: number;
  dHf_kJmol: number; dGf_kJmol: number; Hvap_kJmol: number; Cp298: number;
}

export function jobackEstimate(groups: GroupCount): JobackEstimate {
  const c = JOBACK_CONSTANTS;
  const s = jobackSums(groups);
  const Tb = c.Tb0 + s.Tb;
  const Tc = Tb / (c.Tc0 + c.Tc1 * s.Tc - s.Tc * s.Tc);
  const Pc = 1 / (c.Pc0 + c.Pc1 * s.nA - s.Pc) ** 2;
  const a = s.cp[0] + c.cp0, b = s.cp[1] + c.cp1, cc = s.cp[2] + c.cp2, d = s.cp[3] + c.cp3;
  const T = 298.15;
  return {
    Tb_K: Tb, Tc_K: Tc, Pc_bar: Pc, Vc_cm3mol: c.Vc0 + s.Vc,
    omega: leeKeslerOmega(Tb, Tc, Pc / c.atm_bar),
    dHf_kJmol: c.Hf0 + s.Hf, dGf_kJmol: c.Gf0 + s.Gf, Hvap_kJmol: c.Hv0 + s.Hv,
    Cp298: a + b * T + cc * T * T + d * T * T * T,
  };
}

/** Signed percentage error of an estimate against a reference. */
export function pctError(est: number, ref: number): number {
  return 100.0 * (est - ref) / ref;
}

/** The three compounds of the chapter's two witness cases. */
export interface Compound {
  id: "acetone" | "ethanol" | "benzene";
  name: string;
  formula: string;
  /** The witness case, by its bundled identifier. */
  witness: string;
  /** The operation of that case that estimates this compound. */
  op: string;
  groups: GroupCount;
  groupText: string;
  /** The values the case's own `reference` block cites. */
  reference: { source: string; Tb_K: number; Tc_K: number; Pc_bar: number; omega: number };
}

export const COMPOUNDS: readonly Compound[] = [
  { id: "acetone", name: "acetone", formula: "C3H6O",
    witness: "props/estimate/estimate_acetone", op: "estimate_acetone",
    groups: [["CH3", 2], ["ketone", 1]], groupText: "2 CH3 + 1 ketone",
    reference: { source: "NIST WebBook / Poling et al.", Tb_K: 329.2, Tc_K: 508.1, Pc_bar: 47.0, omega: 0.307 } },
  { id: "ethanol", name: "ethanol", formula: "C2H6O",
    witness: "props/estimate/estimate_ethanol_benzene", op: "estimate_ethanol",
    groups: [["CH3", 1], ["CH2", 1], ["OH", 1]], groupText: "1 CH3 + 1 CH2 + 1 OH",
    reference: { source: "NIST", Tb_K: 351.4, Tc_K: 514.0, Pc_bar: 61.4, omega: 0.644 } },
  { id: "benzene", name: "benzene", formula: "C6H6",
    witness: "props/estimate/estimate_ethanol_benzene", op: "estimate_benzene",
    groups: [["arCH", 6]], groupText: "6 arCH",
    reference: { source: "NIST", Tb_K: 353.2, Tc_K: 562.0, Pc_bar: 48.9, omega: 0.210 } },
];

/** The rows of the comparison: a reference exists where the case cites one. */
export const ESTIMATE_ROWS = [
  { key: "Tb_K", label: "Normal boiling point", unit: "K", dp: 1 },
  { key: "Tc_K", label: "Critical temperature", unit: "K", dp: 1 },
  { key: "Pc_bar", label: "Critical pressure", unit: "bar", dp: 2 },
  { key: "omega", label: "Acentric factor", unit: "-", dp: 3 },
  { key: "Hvap_kJmol", label: "Heat of vaporization at Tb", unit: "kJ/mol", dp: 2 },
  { key: "dHf_kJmol", label: "Enthalpy of formation, ideal gas, 298.15 K", unit: "kJ/mol", dp: 2 },
  { key: "Cp298", label: "Ideal-gas heat capacity at 298.15 K", unit: "J/(mol K)", dp: 2 },
] as const;

export type EstimateKey = typeof ESTIMATE_ROWS[number]["key"];

/** The scalars of a catalogue record the chapter reads (the record's own units). */
export interface RecordScalars {
  Tc_K: number; Pc_bar: number; omega: number; Tb_K: number;
  HvapTb_Jmol: number; dHf_298_Jmol: number;
  antoine: [number, number, number]; antoineRange: [number, number];
  cpPoly: [number, number, number, number];
}

const num = (re: RegExp, text: string): number => {
  const m = re.exec(text);
  if (!m) throw new Error(`record field not found: ${re}`);
  return Number(m[1]);
};

const list = (re: RegExp, text: string, n: number): number[] => {
  const m = re.exec(text);
  if (!m) throw new Error(`record list not found: ${re}`);
  const v = m[1]!.trim().split(/\s+/).map(Number);
  if (v.length < n || v.some((x) => !Number.isFinite(x))) throw new Error(`record list malformed: ${re}`);
  return v;
};

/** Read the entries of a component record (comments are not stripped: the
 *  patterns anchor on the field names at the start of a line). */
export function recordScalars(text: string): RecordScalars {
  const A = list(/vaporPressure\s*\{[^}]*?coefficients\s*\(([^)]*)\)/, text, 3);
  const R = list(/vaporPressure\s*\{[^}]*?Trange\s*\(([^)]*)\)/, text, 2);
  const C = list(/idealGasHeatCapacity\s*\{[^}]*?coefficients\s*\(([^)]*)\)/, text, 4);
  return {
    Tc_K: num(/^Tc\s+([-\d.eE+]+)\s*;/m, text), Pc_bar: num(/^Pc\s+([-\d.eE+]+)\s*;/m, text),
    omega: num(/^omega\s+([-\d.eE+]+)\s*;/m, text), Tb_K: num(/^Tb\s+([-\d.eE+]+)\s*;/m, text),
    HvapTb_Jmol: num(/^HvapTb\s+([-\d.eE+]+)\s*;/m, text),
    dHf_298_Jmol: num(/dHf_298\s+([-\d.eE+]+)\s*;/, text),
    antoine: [A[0]!, A[1]!, A[2]!], antoineRange: [R[0]!, R[1]!],
    cpPoly: [C[0]!, C[1]!, C[2]!, C[3]!],
  };
}

/** What the saturation line of a record needs, for a record that carries no formation datum (a noble gas of the catalogue). */
export type SaturationScalars = Pick<RecordScalars, "Tc_K" | "Pc_bar" | "omega" | "antoine" | "antoineRange">;
export function saturationScalars(text: string): SaturationScalars {
  const A = list(/vaporPressure\s*\{[^}]*?coefficients\s*\(([^)]*)\)/, text, 3);
  const R = list(/vaporPressure\s*\{[^}]*?Trange\s*\(([^)]*)\)/, text, 2);
  return {
    Tc_K: num(/^Tc\s+([-\d.eE+]+)\s*;/m, text), Pc_bar: num(/^Pc\s+([-\d.eE+]+)\s*;/m, text), omega: num(/^omega\s+([-\d.eE+]+)\s*;/m, text),
    antoine: [A[0]!, A[1]!, A[2]!], antoineRange: [R[0]!, R[1]!],
  };
}

/** Antoine: log10(P/bar) = A - B/(T/K + C), the record's form. */
export function antoinePsat_bar(a: readonly [number, number, number], T: number): number {
  return 10 ** (a[0] - a[1] / (T + a[2]));
}

/** The vapour pressure at T_r = 0.7 that the acentric factor defines:
 *  omega = -log10(Psat/Pc at Tr = 0.7) - 1. */
export function psatAtTr07_bar(Pc_bar: number, omega: number): number {
  return Pc_bar * 10 ** (-(1 + omega));
}

/** The record's ideal-gas heat capacity polynomial at T. */
export function cpPolynomial(c: readonly [number, number, number, number], T: number): number {
  return c[0] + c[1] * T + c[2] * T * T + c[3] * T * T * T;
}
