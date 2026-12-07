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
  The bench of the chapter "Local-composition models" (tool local-composition).

  THREE THINGS, all pure (no React):

  1. THE ENGINE'S CASE.  The chapter's figure is one choupoProps run of three
     propertyScan1D operations on acetone + methanol, one per model, each a
     scan of the liquid composition at one temperature.  The case is a scratch
     copy of the bundled props/compare/compare_activity_etoh_water (its
     controlDict and thermoPhysPropDict), with the components and the
     operations replaced.  Each operation names the pair with an empty block,
     so the engine reads the catalogue's own records
     (data/standards/parameters/{Wilson,NRTL,UNIQUAC}/acetone-methanol.dat).

  2. THE RECORDS, read from the same catalogue files the engine reads (Vite
     inlines them: case/pairsCatalogue.ts, case/catalogue.ts).  No parameter
     is typed here.

  3. THE PAGE'S ARITHMETIC of the worked examples: the three equations in the
     form the engine evaluates them (Wilson.cpp, NRTL.cpp, UNIQUAC.cpp,
     function gamma), written for n components so that the loops read like
     the engine's.  The examples set the result beside the engine's row; the
     page's value is never shown as the engine's.
\*---------------------------------------------------------------------------*/

import { parse, toJson, type JsonDict } from "../../dict/index.js";
import { rawRecordFor } from "../../case/catalogue.js";
import { PAIRS } from "../../case/pairsCatalogue.js";
import type { CaseFiles } from "../../case/types.js";
import { filesToCaseFiles, tutorialByName } from "../../cases/tutorials.js";

/** The bundled case whose controlDict and thermoPhysPropDict host the run. */
export const LC_HOST = "props/compare/compare_activity_etoh_water";
/** Component 1 and component 2 of the chapter's binary. */
export const LC_PAIR = ["acetone", "methanol"] as const;
export const LC_MODELS = ["Wilson", "NRTL", "UNIQUAC"] as const;
export type LcModel = (typeof LC_MODELS)[number];
/** Rows of each scan: x1 = 0, 0.05, ..., 1. */
export const LC_ROWS = 21;
/** The engine's gas constant (src/core/Constants.H), J/(mol K). */
export const R_GAS = 8.314462618;
/** UNIQUAC lattice coordination number (UNIQUAC.H, z_coord_). */
export const Z_COORD = 10;

export const lcCsv = (m: LcModel): string => `gamma_${m.toLowerCase()}.csv`;

// ---- 1. the engine's case ---------------------------------------------------

function scanOp(model: LcModel, T_K: number): string {
  const [c1, c2] = LC_PAIR;
  return [
    "    {",
    `        name        ${model.toLowerCase()};`,
    "        type        propertyScan1D;",
    `        vary        { variable x[${c1}];  from 0.0;  to 1.0;  n ${LC_ROWS}; }`,
    "        state",
    "        {",
    `            T            ${T_K.toFixed(2)} K;`,
    "            P            1 bar;",
    `            composition  { ${c1} 0.5;  ${c2} 0.5; }`,
    "        }",
    "        thermo",
    "        {",
    "            equilibrium { liquid { activityModel",
    "            {",
    `                model ${model};`,
    `                binaryParameters { ${c1}-${c2} { } }`,
    "            } } }",
    "        }",
    `        properties  ( gamma_${c1} gamma_${c2} );`,
    `        output      { file ${lcCsv(model)}; }`,
    "    }",
  ].join("\n");
}

/** system/propsDict of the scratch case: one composition scan per model. */
export function lcPropsDict(T_K: number): string {
  return `operations\n(\n${LC_MODELS.map((m) => scanOp(m, T_K)).join("\n")}\n);\n`;
}

/** The raw files of the scratch case.  Refuses, by name, when the host has
 *  moved under it (a host without the line it rewrites is a different case). */
export function lcCaseRaw(T_K: number): { [rel: string]: string } {
  const host = tutorialByName(LC_HOST)?.files.rawFiles;
  if (!host) throw new Error(`host case '${LC_HOST}' is not in the bundled corpus`);
  const control = host["system/controlDict"], thermo = host["constant/thermoPhysPropDict"];
  if (control === undefined || thermo === undefined)
    throw new Error(`host case '${LC_HOST}' lacks its controlDict or thermoPhysPropDict`);
  const comps = /components\s*\(\s*ethanol\s+water\s*\)/;
  if (!comps.test(thermo))
    throw new Error(`host case '${LC_HOST}': the components line is not the one this chapter rewrites`);
  const desc = /description\s+"[^"]*";/;
  if (!desc.test(control))
    throw new Error(`host case '${LC_HOST}': controlDict lacks its description line`);
  const [c1, c2] = LC_PAIR;
  return {
    "system/controlDict": control.replace(desc,
      `description   "Activity coefficients of ${c1} + ${c2} by Wilson, NRTL and UNIQUAC against composition";`),
    "constant/thermoPhysPropDict": thermo.replace(comps, `components       ( ${c1}  ${c2} )`),
    "system/propsDict": lcPropsDict(T_K),
  };
}

export function lcCase(T_K: number): CaseFiles {
  return filesToCaseFiles(LC_HOST, lcCaseRaw(T_K));
}

/** One model's scan, as the engine wrote it. */
export interface GammaScan { x1: number[]; g1: number[]; g2: number[] }

/** Parse `x[c1],gamma_c1,gamma_c2` rows; null when the table is absent or short. */
export function gammaScanFromCsv(csv: string | undefined): GammaScan | null {
  if (!csv) return null;
  const lines = csv.trim().split(/\r?\n/);
  const head = (lines[0] ?? "").split(",").map((s) => s.trim());
  const ix = head.indexOf(`x[${LC_PAIR[0]}]`);
  const i1 = head.indexOf(`gamma_${LC_PAIR[0]}`), i2 = head.indexOf(`gamma_${LC_PAIR[1]}`);
  if (ix < 0 || i1 < 0 || i2 < 0) return null;
  const out: GammaScan = { x1: [], g1: [], g2: [] };
  for (const ln of lines.slice(1)) {
    const c = ln.split(",").map(Number);
    const x = c[ix], a = c[i1], b = c[i2];
    if (x === undefined || a === undefined || b === undefined) return null;
    if (!Number.isFinite(x) || !Number.isFinite(a) || !Number.isFinite(b)) return null;
    out.x1.push(x); out.g1.push(a); out.g2.push(b);
  }
  return out.x1.length >= 3 ? out : null;
}

// ---- 2. the records ---------------------------------------------------------

export interface LcRecords {
  /** Liquid molar volumes at 25 °C (the records' Vliq), m³/mol. */
  V: [number, number];
  /** UNIQUAC volume and area parameters of the two molecules. */
  r: [number, number];
  q: [number, number];
  /** Wilson A_12 and A_21, J/mol. */
  wilson: { A12: number; A21: number; file: string };
  /** NRTL tau_ij = a_ij + b_ij / T (a dimensionless, b in K) and alpha. */
  nrtl: { a12: number; b12: number; a21: number; b21: number; alpha: number; file: string };
  /** UNIQUAC A_ij(T) = a_ij + b_ij T + c_ij T², in K. */
  uniquac: { a12: number; b12: number; c12: number; a21: number; b21: number; c21: number; file: string };
  /** The curation case the three records name as their fit. */
  fittedInCase: string;
}

const num = (d: JsonDict, k: string, where: string): number => {
  const v = d[k];
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${where}: '${k}' is not a number`);
  return v;
};

function componentRecord(name: string): JsonDict {
  const raw = rawRecordFor(name);
  if (!raw) throw new Error(`component '${name}' is absent from the catalogue`);
  return toJson(parse(raw));
}

function pair(model: LcModel): { p: JsonDict; swap: boolean; file: string; fittedInCase: string } {
  const [c1, c2] = LC_PAIR;
  const e = PAIRS.find((x) => x.model === model
    && ((x.a === c1 && x.b === c2) || (x.a === c2 && x.b === c1)));
  if (!e) throw new Error(`no ${model} record for ${c1}-${c2} in data/standards/parameters`);
  //  The record names its own i and j; the chapter's 1 is LC_PAIR[0].
  const i = e.parameters.i;
  if (i !== c1 && i !== c2) throw new Error(`${e.file}: the record does not name its component i`);
  return { p: e.parameters, swap: i === c2, file: e.file, fittedInCase: e.provenance.fittedInCase };
}

/** Everything the worked examples read, from the catalogue files. */
export function lcRecords(): LcRecords {
  const recs = LC_PAIR.map((n) => ({ n, d: componentRecord(n) }));
  const uq = recs.map(({ n, d }) => {
    const u = d.uniquac;
    if (!u || typeof u !== "object" || Array.isArray(u)) throw new Error(`${n}: the record carries no uniquac block`);
    return u as JsonDict;
  });
  const w = pair("Wilson"), n = pair("NRTL"), u = pair("UNIQUAC");
  const ij = (s: { swap: boolean }, stem: string): [string, string] =>
    (s.swap ? [`${stem}_ji`, `${stem}_ij`] : [`${stem}_ij`, `${stem}_ji`]);
  const [wA12, wA21] = ij(w, "A");
  const [na12, na21] = ij(n, "a"), [nb12, nb21] = ij(n, "b");
  const [ua12, ua21] = ij(u, "a"), [ub12, ub21] = ij(u, "b"), [uc12, uc21] = ij(u, "c");
  return {
    V: [num(recs[0]!.d, "Vliq", LC_PAIR[0]), num(recs[1]!.d, "Vliq", LC_PAIR[1])],
    r: [num(uq[0]!, "r", LC_PAIR[0]), num(uq[1]!, "r", LC_PAIR[1])],
    q: [num(uq[0]!, "q", LC_PAIR[0]), num(uq[1]!, "q", LC_PAIR[1])],
    wilson: { A12: num(w.p, wA12, w.file), A21: num(w.p, wA21, w.file), file: w.file },
    nrtl: {
      a12: num(n.p, na12, n.file), b12: num(n.p, nb12, n.file),
      a21: num(n.p, na21, n.file), b21: num(n.p, nb21, n.file),
      alpha: num(n.p, "alpha", n.file), file: n.file,
    },
    uniquac: {
      a12: num(u.p, ua12, u.file), b12: num(u.p, ub12, u.file), c12: num(u.p, uc12, u.file),
      a21: num(u.p, ua21, u.file), b21: num(u.p, ub21, u.file), c21: num(u.p, uc21, u.file),
      file: u.file,
    },
    fittedInCase: w.fittedInCase,
  };
}

// ---- 3. the page's arithmetic -----------------------------------------------

type M2 = readonly [readonly [number, number], readonly [number, number]];

/** Wilson, as Wilson.cpp evaluates it: ln γ_i = 1 − ln S_i − Σ_k x_k Λ_ki / S_k,
 *  S_i = Σ_j x_j Λ_ij.  `L` is the matrix Λ with unit diagonal. */
export function wilsonLnGamma(x: readonly [number, number], L: M2): [number, number] {
  const S = [0, 1].map((i) => x[0] * L[i]![0] + x[1] * L[i]![1]);
  return [0, 1].map((i) => {
    let s = 0;
    for (const k of [0, 1]) s += x[k]! * L[k]![i]! / S[k]!;
    return 1 - Math.log(S[i]!) - s;
  }) as [number, number];
}

/** Λ_12 and Λ_21 at T from the energies (J/mol) and the two molar volumes. */
export function wilsonLambda(T_K: number, A12: number, A21: number, V: readonly [number, number]): { L12: number; L21: number } {
  const RT = R_GAS * T_K;
  return { L12: (V[1] / V[0]) * Math.exp(-A12 / RT), L21: (V[0] / V[1]) * Math.exp(-A21 / RT) };
}

/** NRTL, as NRTL.cpp evaluates it:
 *  ln γ_i = T_i/S_i + Σ_j (x_j G_ij / S_j)(τ_ij − T_j/S_j),
 *  S_j = Σ_k G_kj x_k, T_j = Σ_k τ_kj G_kj x_k. */
export function nrtlLnGamma(x: readonly [number, number], tau: M2, G: M2): [number, number] {
  const S = [0, 1].map((j) => G[0][j]! * x[0] + G[1][j]! * x[1]);
  const Ts = [0, 1].map((j) => tau[0][j]! * G[0][j]! * x[0] + tau[1][j]! * G[1][j]! * x[1]);
  return [0, 1].map((i) => {
    let b = 0;
    for (const j of [0, 1]) b += (x[j]! * G[i]![j]! / S[j]!) * (tau[i]![j]! - Ts[j]! / S[j]!);
    return Ts[i]! / S[i]! + b;
  }) as [number, number];
}

/** τ_12, τ_21, G_12, G_21 at T from a + b/T and α. */
export function nrtlTauG(T_K: number, p: { a12: number; b12: number; a21: number; b21: number; alpha: number }):
{ tau12: number; tau21: number; G12: number; G21: number } {
  const tau12 = p.a12 + p.b12 / T_K, tau21 = p.a21 + p.b21 / T_K;
  return { tau12, tau21, G12: Math.exp(-p.alpha * tau12), G21: Math.exp(-p.alpha * tau21) };
}

export interface UniquacParts {
  phi: [number, number]; theta: [number, number]; l: [number, number];
  lnC: [number, number]; lnR: [number, number];
}

/** UNIQUAC, as UNIQUAC.cpp evaluates it: the combinatorial part in the ratios
 *  φ_i/x_i = r_i/Σ r_j x_j and θ_i/φ_i, the residual part with
 *  D_j = Σ_k θ_k τ_kj.  `tau` carries a unit diagonal. */
export function uniquacParts(x: readonly [number, number], r: readonly [number, number],
  q: readonly [number, number], tau: M2): UniquacParts {
  const sumR = r[0] * x[0] + r[1] * x[1], sumQ = q[0] * x[0] + q[1] * x[1];
  const theta = [q[0] * x[0] / sumQ, q[1] * x[1] / sumQ] as [number, number];
  const phi = [r[0] * x[0] / sumR, r[1] * x[1] / sumR] as [number, number];
  const l = [0, 1].map((i) => (Z_COORD / 2) * (r[i]! - q[i]!) - (r[i]! - 1)) as [number, number];
  const sumXl = x[0] * l[0] + x[1] * l[1];
  const D = [0, 1].map((j) => theta[0] * tau[0][j]! + theta[1] * tau[1][j]!);
  const lnC = [0, 0] as [number, number], lnR = [0, 0] as [number, number];
  for (const i of [0, 1]) {
    const phiOverX = r[i]! / sumR, thetaOverPhi = (q[i]! / sumQ) / (r[i]! / sumR);
    lnC[i] = Math.log(phiOverX) + (Z_COORD / 2) * q[i]! * Math.log(thetaOverPhi) + l[i]! - phiOverX * sumXl;
    let frac = 0;
    for (const j of [0, 1]) frac += theta[j]! * tau[i]![j]! / D[j]!;
    lnR[i] = q[i]! * (1 - Math.log(theta[0] * tau[0][i]! + theta[1] * tau[1][i]!) - frac);
  }
  return { phi, theta, l, lnC, lnR };
}

/** τ_12 and τ_21 at T from A_ij(T) = a + b T + c T², in K. */
export function uniquacTau(T_K: number, p: { a12: number; b12: number; c12: number; a21: number; b21: number; c21: number }):
{ tau12: number; tau21: number } {
  const A = (a: number, b: number, c: number): number => a + b * T_K + c * T_K * T_K;
  return { tau12: Math.exp(-A(p.a12, p.b12, p.c12) / T_K), tau21: Math.exp(-A(p.a21, p.b21, p.c21) / T_K) };
}

/** The page's ln γ of both components by one model, from the records. */
export function pageLnGamma(model: LcModel, x1: number, T_K: number, rec: LcRecords): [number, number] {
  const x = [x1, 1 - x1] as const;
  if (model === "Wilson") {
    const { L12, L21 } = wilsonLambda(T_K, rec.wilson.A12, rec.wilson.A21, rec.V);
    return wilsonLnGamma(x, [[1, L12], [L21, 1]]);
  }
  if (model === "NRTL") {
    const t = nrtlTauG(T_K, rec.nrtl);
    return nrtlLnGamma(x, [[0, t.tau12], [t.tau21, 0]], [[1, t.G12], [t.G21, 1]]);
  }
  const t = uniquacTau(T_K, rec.uniquac);
  const p = uniquacParts(x, rec.r, rec.q, [[1, t.tau12], [t.tau21, 1]]);
  return [p.lnC[0] + p.lnR[0], p.lnC[1] + p.lnR[1]];
}

/** g^E/RT = x1 ln γ1 + x2 ln γ2. */
export const excessGibbs = (x1: number, g1: number, g2: number): number =>
  x1 * Math.log(g1) + (1 - x1) * Math.log(g2);

/** Gibbs energy of mixing over RT on a scan's rows: Σ x_i ln(x_i γ_i), with x ln x → 0 at the ends. */
export function mixingGibbs(s: GammaScan): number[] {
  const xlnxg = (x: number, g: number): number => (x > 0 ? x * Math.log(x * g) : 0);
  return s.x1.map((x, i) => xlnxg(x, s.g1[i]!) + xlnxg(1 - x, s.g2[i]!));
}

/** Curvature d²(g^M/RT)/dx1² at the interior rows (uniform spacing): the ideal
 *  part exactly, 1/(x1 x2), plus the second difference of g^E/RT, which is
 *  smooth to the ends of the range (x ln x is not, so g^M itself is never
 *  differenced). */
export function curvature(s: GammaScan): { x1: number; d2: number }[] {
  const ge = s.x1.map((x, i) => excessGibbs(x, s.g1[i]!, s.g2[i]!));
  const out: { x1: number; d2: number }[] = [];
  for (let i = 1; i < ge.length - 1; i += 1) {
    const x = s.x1[i]!, h = s.x1[i + 1]! - x;
    out.push({ x1: x, d2: 1 / (x * (1 - x)) + (ge[i + 1]! - 2 * ge[i]! + ge[i - 1]!) / (h * h) });
  }
  return out;
}

/** The size-only Wilson pair of the zero-energy example: A_12 = A_21 = 0 and
 *  V_2 = ratio × V_1, so Λ_12 = ratio and Λ_21 = 1/ratio. */
export function wilsonSizeOnly(x1: number, ratio: number): [number, number] {
  return wilsonLnGamma([x1, 1 - x1], [[1, ratio], [1 / ratio, 1]]);
}
