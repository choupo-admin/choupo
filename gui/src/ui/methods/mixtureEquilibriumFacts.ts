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
  mixtureEquilibriumFacts -- what the chapter "A liquid mixture and its
  vapour" (tool id `mixture-equilibrium`, Liquid-mixture models family;
  BACKLOG C674) reads from its engine run, and the arithmetic the page does
  on it, as pure functions so a test holds them without a browser.

  TWO POPULATIONS, kept apart and marked apart on the page.

  (1) ENGINE.  Two composition scans of choupoProps on ethanol + water at
      343.15 K: `ideal` (activityModel ideal) and `nrtl` (the catalogue's
      pair record).  Each row carries x, the bubble pressure P_bubble, the
      vapour composition y_eqT and the two activity coefficients.  The
      host is the shipped case props/compare/compare_vle_etoh_water, whose
      propsDict is replaced by these two scans; its thermoPhysPropDict
      (ideal-gas vapour, declared) and its constant/ stay as shipped.

  (2) PAGE.  G^E/RT, the Gibbs-Duhem residual by central differences, the
      modified Raoult reconstruction of P and y, the azeotrope bracket and
      the stability curvature are arithmetic of this file on the engine's
      rows; so are the four problems on the constants of their statements.
      No physical model is written here: the formulas are the page's
      identities, not a second implementation of the engine's NRTL.
\*---------------------------------------------------------------------------*/

import type { CaseFiles } from "../../case/types.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { filesToCaseFiles, tutorialByName } from "../../cases/tutorials.js";
import { MIXTURE_PROBLEM } from "./mixtureEquilibriumLesson.js";

/** The bundled case whose files host the run. */
export const MIXTURE_HOST = "props/compare/compare_vle_etoh_water";
export const MIXTURE_PAIR = ["ethanol", "water"] as const;
/** The temperature of the scans, K, and the rows of each (x1 = 0, 0.025, ..., 1). */
export const MIXTURE_T_K = 343.15;
export const MIXTURE_ROWS = 41;
export const MIXTURE_CSV = { ideal: "mixIdeal.csv", nrtl: "mixNrtl.csv" } as const;
export type MixtureModel = keyof typeof MIXTURE_CSV;

function scanOp(model: MixtureModel, activity: string): string {
  const [c1, c2] = MIXTURE_PAIR;
  return [
    "    {",
    `        name        ${model};`,
    "        type        propertyScan1D;",
    `        vary        { variable x[${c1}];  from 0.0;  to 1.0;  n ${MIXTURE_ROWS}; }`,
    `        state       { T ${MIXTURE_T_K} K;  P 1 bar;  composition { ${c1} 0.5;  ${c2} 0.5; } }`,
    `        thermo { equilibrium { liquid { activityModel ${activity} } } }`,
    `        properties  ( P_bubble y_eqT_${c1} gamma_${c1} gamma_${c2} );`,
    `        output      { file ${MIXTURE_CSV[model]}; }`,
    "    }",
  ].join("\n");
}

/** system/propsDict of the scratch case: the two scans. */
export function mixturePropsDict(): string {
  const [c1, c2] = MIXTURE_PAIR;
  const ops = [
    scanOp("ideal", "{ model ideal; }"),
    scanOp("nrtl", `{ model NRTL; binaryParameters { ${c1}-${c2} { } } }`),
  ];
  return `operations\n(\n${ops.join("\n")}\n);\n`;
}

/** The raw files of the scratch case: the host as shipped, the propsDict replaced.  Refuses by name
 *  when the host has moved under it. */
export function mixtureCaseRaw(): { [rel: string]: string } {
  const host = tutorialByName(MIXTURE_HOST)?.files.rawFiles;
  if (!host) throw new Error(`host case '${MIXTURE_HOST}' is not in the bundled corpus`);
  if (host["system/controlDict"] === undefined || host["constant/thermoPhysPropDict"] === undefined)
    throw new Error(`host case '${MIXTURE_HOST}' lacks its controlDict or thermoPhysPropDict`);
  if (!/components\s*\(\s*ethanol\s+water\s*\)/.test(host["constant/thermoPhysPropDict"]))
    throw new Error(`host case '${MIXTURE_HOST}': its components are no longer ethanol and water`);
  return { ...host, "system/propsDict": mixturePropsDict() };
}

export function mixtureCase(): CaseFiles {
  return filesToCaseFiles(MIXTURE_HOST, mixtureCaseRaw());
}

// ---- reading the engine's files --------------------------------------------

/** One scan, as the engine wrote it. */
export interface MixtureScan { x: number[]; P: number[]; y: number[]; g1: number[]; g2: number[] }

/** Parse `x[c1],P_bubble,y_eqT_c1,gamma_c1,gamma_c2` rows; null when the table is absent or short. */
export function mixtureScanFromCsv(csv: string | undefined): MixtureScan | null {
  if (!csv) return null;
  const [c1, c2] = MIXTURE_PAIR;
  const lines = csv.trim().split(/\r?\n/);
  const head = (lines[0] ?? "").split(",").map((s) => s.trim());
  const ix = head.indexOf(`x[${c1}]`), iP = head.indexOf("P_bubble"), iy = head.indexOf(`y_eqT_${c1}`);
  const i1 = head.indexOf(`gamma_${c1}`), i2 = head.indexOf(`gamma_${c2}`);
  if ([ix, iP, iy, i1, i2].some((i) => i < 0)) return null;
  const out: MixtureScan = { x: [], P: [], y: [], g1: [], g2: [] };
  for (const ln of lines.slice(1)) {
    const c = ln.split(",").map(Number);
    const v = [c[ix], c[iP], c[iy], c[i1], c[i2]];
    if (v.some((a) => a === undefined || !Number.isFinite(a))) return null;
    out.x.push(v[0]!); out.P.push(v[1]!); out.y.push(v[2]!); out.g1.push(v[3]!); out.g2.push(v[4]!);
  }
  return out.x.length >= 5 ? out : null;
}

// ---- the page's arithmetic on the engine's rows ----------------------------

export interface MixtureFacts {
  ideal: MixtureScan | null;
  real: MixtureScan | null;
  /** Vapour pressures of the pure components, Pa: the engine's bubble pressure at x1 = 1 and x1 = 0. */
  Psat1: number | null; Psat2: number | null;
  /** G^E / RT = x1 ln g1 + x2 ln g2, per row. */
  GE: number[];
  /** modified Raoult: P = sum x g Psat and y1 = x1 g1 Psat1 / P, per row, and their gaps to the engine's. */
  Pmr: number[]; ymr: number[];
  maxRelGapP: number; maxGapY: number;
  /** Raoult: P = x1 Psat1 + x2 Psat2 against the engine's ideal run. */
  maxRelGapIdeal: number;
  /** Gibbs-Duhem by central differences on the interior rows: the sum, and the larger of its two terms. */
  gd: { i: number; x: number; sum: number; term: number }[];
  maxGd: number; maxGdTerm: number;
  /** the row of largest bubble pressure of the NRTL scan. */
  iPmax: number | null;
  /** rows i, i+1 between which y1 - x1 changes sign inside (0, 1), the interpolated x, and P there. */
  azeo: { i: number; xLo: number; xHi: number; x: number; P: number } | null;
  /** Curvature of G_mix/RT per row (interior): 1/(x1 x2) + d ln(g1/g2)/dx1; its minimum. */
  curv: { x: number; c: number }[];
  minCurv: { x: number; c: number } | null;
  /** the smallest and the largest G^E/RT of the scan, and the smallest ln g over the scan. */
  minGE: number | null; maxGE: number | null;
}

const lnv = (a: readonly number[]) => a.map((v) => Math.log(v));

export function mixtureFacts(result: RunResult | null | undefined): MixtureFacts {
  const files = result?.csvFiles ?? {};
  const ideal = mixtureScanFromCsv(files[MIXTURE_CSV.ideal]);
  const real = mixtureScanFromCsv(files[MIXTURE_CSV.nrtl]);
  const empty: MixtureFacts = {
    ideal, real, Psat1: null, Psat2: null, GE: [], Pmr: [], ymr: [], maxRelGapP: NaN, maxGapY: NaN,
    maxRelGapIdeal: NaN, gd: [], maxGd: NaN, maxGdTerm: NaN, iPmax: null, azeo: null, curv: [],
    minCurv: null, minGE: null, maxGE: null,
  };
  if (!ideal || !real || real.x.length !== ideal.x.length) return empty;
  const n = real.x.length, last = n - 1;
  const Psat1 = real.P[last]!, Psat2 = real.P[0]!;
  const l1 = lnv(real.g1), l2 = lnv(real.g2);
  const GE = real.x.map((x, i) => x * l1[i]! + (1 - x) * l2[i]!);
  const Pmr = real.x.map((x, i) => x * real.g1[i]! * Psat1 + (1 - x) * real.g2[i]! * Psat2);
  const ymr = real.x.map((x, i) => (Pmr[i]! > 0 ? x * real.g1[i]! * Psat1 / Pmr[i]! : NaN));
  let maxRelGapP = 0, maxGapY = 0, maxRelGapIdeal = 0;
  for (let i = 0; i < n; ++i) {
    maxRelGapP = Math.max(maxRelGapP, Math.abs(Pmr[i]! / real.P[i]! - 1));
    maxGapY = Math.max(maxGapY, Math.abs(ymr[i]! - real.y[i]!));
    const Pr = ideal.x[i]! * Psat1 + (1 - ideal.x[i]!) * Psat2;
    maxRelGapIdeal = Math.max(maxRelGapIdeal, Math.abs(Pr / ideal.P[i]! - 1));
  }
  const gd: MixtureFacts["gd"] = [];
  const curv: MixtureFacts["curv"] = [];
  for (let i = 1; i < last; ++i) {
    const h = real.x[i + 1]! - real.x[i - 1]!;
    const t1 = real.x[i]! * (l1[i + 1]! - l1[i - 1]!) / h;
    const t2 = (1 - real.x[i]!) * (l2[i + 1]! - l2[i - 1]!) / h;
    gd.push({ i, x: real.x[i]!, sum: t1 + t2, term: Math.max(Math.abs(t1), Math.abs(t2)) });
    const d = ((l1[i + 1]! - l2[i + 1]!) - (l1[i - 1]! - l2[i - 1]!)) / h;
    curv.push({ x: real.x[i]!, c: 1 / (real.x[i]! * (1 - real.x[i]!)) + d });
  }
  let iPmax = 0;
  for (let i = 1; i < n; ++i) if (real.P[i]! > real.P[iPmax]!) iPmax = i;
  let azeo: MixtureFacts["azeo"] = null;
  for (let i = 1; i + 1 < last; ++i) {
    const a = real.y[i]! - real.x[i]!, b = real.y[i + 1]! - real.x[i + 1]!;
    if (a > 0 && b <= 0) {
      const t = a / (a - b);
      azeo = { i, xLo: real.x[i]!, xHi: real.x[i + 1]!, x: real.x[i]! + t * (real.x[i + 1]! - real.x[i]!),
        P: real.P[i]! + t * (real.P[i + 1]! - real.P[i]!) };
      break;
    }
  }
  const minCurv = curv.length ? curv.reduce((m, r) => (r.c < m.c ? r : m)) : null;
  return {
    ideal, real, Psat1, Psat2, GE, Pmr, ymr, maxRelGapP, maxGapY, maxRelGapIdeal, gd,
    maxGd: Math.max(...gd.map((g) => Math.abs(g.sum))), maxGdTerm: Math.max(...gd.map((g) => g.term)),
    iPmax, azeo, curv, minCurv, minGE: Math.min(...GE), maxGE: Math.max(...GE),
  };
}

// ---- the problems ------------------------------------------------------------

export function solveMargules() {
  const B = MIXTURE_PROBLEM;
  const x1 = B.x1, x2 = 1 - x1;
  const g1 = Math.exp(B.A * x2 * x2), g2 = Math.exp(B.A * x1 * x1);
  const p1 = x1 * g1 * B.P1, p2 = x2 * g2 * B.P2, P = p1 + p2, y1 = p1 / P;
  const ratio = Math.log(B.P1 / B.P2);
  const azeotropic = B.A > Math.abs(ratio);
  const xAz = azeotropic ? 0.5 * (1 + ratio / B.A) : NaN;
  const gAz1 = Math.exp(B.A * (1 - xAz) ** 2);
  const PAz = gAz1 * B.P1;
  const gAz2 = Math.exp(B.A * xAz * xAz);
  const PAz2 = gAz2 * B.P2;
  const ideal = x1 * B.P1 + x2 * B.P2;
  return { x1, x2, g1, g2, p1, p2, P, y1, ratio, azeotropic, xAz, PAz, PAz2, ideal };
}

export function solveExcess() {
  const B = MIXTURE_PROBLEM;
  const x1 = B.x1b, x2 = 1 - x1;
  const l1 = B.B * x2 * x2, l2 = B.B * x1 * x1;
  const GE = B.B * x1 * x2;
  const d1 = -2 * B.B * x2, d2 = 2 * B.B * x1;      // d ln g / d x1
  return { x1, x2, l1, l2, GE, check: x1 * l1 + x2 * l2, d1, d2, gd: x1 * d1 + x2 * d2, lInf: B.B };
}

export function solveReference() {
  const B = MIXTURE_PROBLEM;
  const R = 8.314462618;
  const dP = (B.P - B.Psat) * 1e5;                  // Pa
  const exponent = (B.vL * 1e-6) * dP / (R * B.T);
  const poy = Math.exp(exponent);
  const K = B.gamma * B.Psat * B.phiSat * poy / (B.phiV * B.P);
  const Kmr = B.gamma * B.Psat / B.P;
  return { exponent, poy, K, Kmr, fPhiSat: B.phiSat, fPhiV: 1 / B.phiV, fPoy: poy };
}

export function solveStability() {
  const B = MIXTURE_PROBLEM;
  const split = (A: number) => {
    const c = 1 / (0.5 * 0.5) - 2 * A;              // d2(G/RT)/dx2 at x = 1/2 for G^E/RT = A x1 x2
    const disc = 1 - 2 / A;
    return { A, cHalf: c, stable: c > 0, xs: disc >= 0 ? [0.5 * (1 - Math.sqrt(disc)), 0.5 * (1 + Math.sqrt(disc))] : null };
  };
  return { a: split(B.A4a), b: split(B.A4b) };
}
