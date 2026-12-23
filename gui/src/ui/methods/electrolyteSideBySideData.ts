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
  electrolyteSideBySideData -- the cases and the readers of the chapter
  `electrolyte-side-by-side` (C704; rewritten for C1047): Pitzer and eNRTL on
  one solution at 25 C.

  ONE CASE PER SALT, with
  (1) `ionActivity` with pitzerHMW and `electrolyteActivity` on the eNRTL
      package, on one molality grid that holds every measured row;
  (2) `electrolyteFit` of the two models to the measured table of the salt,
      every fourth row held out (the split of electrolyteFit01_nacl);
  (3) for CaCl2, both models at molalities that Stokes weighed, beyond the
      last row the eNRTL record was fitted to.
  THE MEASURED TABLES are the curation datasets (electrolyteModelsData.ts), the
  weighings those of isopiesticFacts.ts: one home each.
  NO PHYSICS.  The page's own steps are relative differences of two numbers,
  their means and maxima.
\*---------------------------------------------------------------------------*/

import {
  EM_SALTS, deviation, devPct, emControlDict, emPackageThermo, heldOutByCuration, type Deviation, type MeasuredRow, type MeasuredTable,
  type ModelPoint, type SaltDef, type SaltId,
} from "../../case/electrolyteModels.js";
import { ES_M_MAX, ES_T_25, diffPct, type EsRun } from "../../case/electrolyteSection.js";
import { measuredTable, measuredTableRaw, pairStem } from "./electrolyteModelsData.js";
import { STOKES } from "./isopiesticFacts.js";
import APPETITE from "./modelAppetite.json";

export type Track = "pitzer" | "enrtl";
export const TRACKS: readonly Track[] = ["pitzer", "enrtl"];
export const TRACK_LABEL: Readonly<Record<Track, string>> = { pitzer: "Pitzer", enrtl: "eNRTL" };
export type Coefficient = "gamma" | "phi";

export const SBS_SALTS: readonly SaltDef[] = EM_SALTS;
export const SALT_NAME: Readonly<Record<string, string>> = { NaCl: "NaCl", KCl: "KCl", CaCl2: "CaCl₂", Na2SO4: "Na₂SO₄" };
export const saltOf = (id: string): SaltDef => SBS_SALTS.find((s) => s.id === id)!;

/** Records of each track in the catalogue, from the generated count of data/standards. */
export const RECORD_COUNT: Readonly<Record<Track, number>> = { pitzer: APPETITE.pairRecords.PitzerIonPairs, enrtl: APPETITE.pairRecords.eNRTL };

// ---- what the eNRTL records say about their molality range ---------------------------------------------

const ENRTL_RAW = import.meta.glob(
  "../../../../data/standards/parameters/eNRTL/{Na-Cl,K-Cl,Ca-Cl,Na-SO4}.dat",
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;
/** The molality range the validity block of the salt's eNRTL record declares, or null when it declares a temperature only. */
export function enrtlWindow(s: SaltDef): { lo: number; hi: number } | null {
  const key = Object.keys(ENRTL_RAW).find((k) => k.endsWith(`/${pairStem(s)}.dat`));
  if (!key) throw new Error(`electrolyteSideBySideData: the eNRTL record of ${pairStem(s)} is not bundled`);
  const m = /\bmolality\s*\{\s*min\s+([0-9.]+)\s*;\s*max\s+([0-9.]+)\s*;/.exec(ENRTL_RAW[key]!.replace(/\/\*[\s\S]*?\*\//g, ""));
  return m ? { lo: Number(m[1]), hi: Number(m[2]) } : null;
}

// ---- the case of one salt ----------------------------------------------------------------------------------

const num = (v: number): string => v.toPrecision(10).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
/** The grid: steps of 0.05 mol/kg to 6 mol/kg, so that every row of the four tables is a point of it. */
export const GRID_STEP = 0.05, GRID_N = Math.round(ES_M_MAX / GRID_STEP);
export const curveFile = (s: SaltDef, t: Track): string => `sbs_${s.id}_${t}.csv`;
export const pitzerOp = (s: SaltDef): string => `sbs_${s.id}_pitzer`;
export const fitOp = (s: SaltDef, t: Track): string => `sbs_${s.id}_fit_${t}`;
const weighFile = (k: number, t: Track): string => `sbs_weighed_${k}_${t}.csv`;

/** Weighings of Stokes beyond the last row of the CaCl2 table: every one is drawn; `shown` go to the table, `problem` to a problem. */
export const LAST_CACL2 = measuredTable(saltOf("CaCl2")).rows.at(-1)!.m;
export const WEIGHED = STOKES.filter((r) => r.m > LAST_CACL2);
export const WEIGHED_SHOWN: readonly number[] = [2.077, 2.467, 2.658, 2.981];
export const WEIGHED_PROBLEM = 2.14;
const WEIGHED_RUN: readonly number[] = [...WEIGHED_SHOWN, WEIGHED_PROBLEM];

export function tracksCaseFiles(s: SaltDef): Record<string, string> {
  const dataset = `constant/experiments/${pairStem(s)}.dat`;
  const pair = `cation ${s.cation}; anion ${s.anion};`, T = `temperature ${num(ES_T_25)};`;
  const both = (from: number, to: number, n: number, name: (t: Track) => string, file: (t: Track) => string, check = ""): string[] => {
    const grid = `${T} molality { from ${num(from)}; to ${num(to)}; n ${n}; }`;
    return [
      `    { name ${name("pitzer")}; type ionActivity; model pitzerHMW; ${pair} ${grid} ${check}output { file ${file("pitzer")}; } }`,
      `    { name ${name("enrtl")}; type electrolyteActivity; ${grid} output { file ${file("enrtl")}; } }`,
    ];
  };
  const fit = (t: Track): string =>
    `    { name ${fitOp(s, t)}; type electrolyteFit; ${pair} model ${t === "pitzer" ? "pitzer" : "eNRTL"}; dataset "${dataset}"; `
    + `heldOut { every 4; offset 3; } `
    + (t === "pitzer" ? "pitzer { alpha1 2.0; alpha2 12.0; fitBeta2 false; } " : "eNRTL { alpha 0.2; } ")
    + `proposal { file "${pairStem(s)}.${t}.proposal.dat"; } }`;
  const ops = [
    ...both(GRID_STEP, ES_M_MAX, GRID_N, (t) => `sbs_${s.id}_${t}`, (t) => curveFile(s, t), `validation { dataset "${dataset}"; } `),
    fit("pitzer"), fit("enrtl"),
    ...(s.id === "CaCl2" ? WEIGHED_RUN.flatMap((m, k) => both(m, m, 2, (t) => `sbs_weighed_${k}_${t}`, (t) => weighFile(k, t))) : []),
  ];
  return {
    "electrolyteSideBySide.cho": "",
    "system/controlDict": emControlDict(`${s.id} at 25 C, Pitzer beside eNRTL`),
    "system/propsDict": `operations\n(\n${ops.join("\n")}\n);\n`,
    "constant/thermoPhysPropDict": emPackageThermo(s, "eNRTL"),
    [dataset]: measuredTableRaw(s),
  };
}

// ---- reading the engine's answers -----------------------------------------------------------------------------

function points(run: EsRun | null, file: string): ModelPoint[] {
  const files = run?.csvFiles ?? {};
  const key = Object.keys(files).find((k) => k === file || k.endsWith(`/${file}`));
  if (!key) return [];
  const lines = files[key]!.trim().split(/\r?\n/), head = lines[0]!.split(",").map((h) => h.trim());
  const at = (c: string): number => head.indexOf(c);
  return lines.slice(1).map((l) => l.split(",").map(Number))
    .map((v) => ({ m: Number(v[at("m")]!.toFixed(6)), gamma: v[at("gamma_pm")]!, phi: v[at("phi")]!, aw: v[at("a_w")]! }))
    .filter((p) => Object.values(p).every(Number.isFinite));
}
export const curveOf = (run: EsRun | null, s: SaltDef, t: Track): ModelPoint[] => points(run, curveFile(s, t));
export const valueAt = (run: EsRun | null, s: SaltDef, t: Track, m: number): ModelPoint | null =>
  curveOf(run, s, t).find((p) => Math.abs(p.m - m) < 1e-6) ?? null;
export const weighedAt = (run: EsRun | null, t: Track, m: number): ModelPoint | null => points(run, weighFile(WEIGHED_RUN.indexOf(m), t))[0] ?? null;
export const diagnosticOf = (run: EsRun | null, op: string, key: string): number =>
  run?.operationResults?.find((o) => o.name === op)?.diagnostics[key] ?? NaN;
/** One number of a fit of the run: `param_*`, `inSample_*`, `heldOut_*`, `nFit`, `nHeldOut`. */
export const fitValue = (run: EsRun | null, s: SaltDef, t: Track, key: string): number => diagnosticOf(run, fitOp(s, t), key);
export const FIT_PARAMETERS: Readonly<Record<Track, readonly { key: string; label: string; digits: number }[]>> = {
  pitzer: [{ key: "param_beta0", label: "β⁽⁰⁾", digits: 4 }, { key: "param_beta1", label: "β⁽¹⁾", digits: 4 }, { key: "param_Cphi", label: "Cᵠ", digits: 5 }],
  enrtl: [{ key: "param_tau_m_ca", label: "τ(water, salt)", digits: 3 }, { key: "param_tau_ca_m", label: "τ(salt, water)", digits: 3 }],
};

// ---- the page's arithmetic ---------------------------------------------------------------------------------------

export const tableOf = (s: SaltDef): MeasuredTable => measuredTable(s);
export const lastRow = (s: SaltDef): number => tableOf(s).rows.at(-1)!.m;
/** page: mean and largest relative deviation of a track from the measured rows; `held` keeps the rows the fit sets aside. */
export function trackDeviation(run: EsRun | null, s: SaltDef, t: Track, which: Coefficient, held = false): Deviation | null {
  const table = tableOf(s);
  return deviation(curveOf(run, s, t), table, which, held ? (r: MeasuredRow) => heldOutByCuration(table, r) : undefined);
}
/** page: largest relative deviation over the held-out rows, of either coefficient. */
export const heldOutMax = (run: EsRun | null, s: SaltDef, t: Track): number =>
  Math.max(...(["gamma", "phi"] as const).map((w) => trackDeviation(run, s, t, w, true)?.maxPct ?? NaN));
/** page: relative deviation of each measured row. */
export function rowDeviations(run: EsRun | null, s: SaltDef, t: Track, which: Coefficient): [number, number][] {
  const at = new Map(curveOf(run, s, t).map((p) => [p.m, p]));
  return tableOf(s).rows.flatMap((r): [number, number][] => { const p = at.get(r.m); return p ? [[r.m, devPct(p[which], r[which])]] : []; });
}
/** page: eNRTL from Pitzer in the mean activity coefficient, per cent, at every point of the grid from the first measured molality. */
export function trackDifference(run: EsRun | null, s: SaltDef): [number, number][] {
  const e = new Map(curveOf(run, s, "enrtl").map((p) => [p.m, p]));
  const from = tableOf(s).rows[0]!.m;
  return curveOf(run, s, "pitzer").flatMap((p): [number, number][] => { const q = e.get(p.m); return q && p.m >= from - 1e-9 ? [[p.m, diffPct(q.gamma, p.gamma)]] : []; });
}
/** page: the largest difference of the tracks at molalities up to the last measured row. */
export function largestInside(run: EsRun | null, s: SaltDef): { m: number; pct: number } | null {
  const inside = trackDifference(run, s).filter(([m]) => m <= lastRow(s) + 1e-9);
  if (!inside.length) return null;
  const [m, pct] = inside.reduce((a, b) => (Math.abs(b[1]) > Math.abs(a[1]) ? b : a));
  return { m, pct };
}
export const atEnd = (run: EsRun | null, s: SaltDef): number => trackDifference(run, s).at(-1)?.[1] ?? NaN;
/** page: measured rows that both tracks miss on the same side by more than the tracks differ. */
export function sharedMisses(run: EsRun | null, s: SaltDef): { m: number; pitzer: number; enrtl: number; difference: number }[] {
  const d = new Map(trackDifference(run, s)), e = new Map(rowDeviations(run, s, "enrtl", "gamma"));
  return rowDeviations(run, s, "pitzer", "gamma").map(([m, p]) => ({ m, pitzer: p, enrtl: e.get(m)!, difference: d.get(m)! }))
    .filter((r) => r.pitzer * r.enrtl > 0 && Math.min(Math.abs(r.pitzer), Math.abs(r.enrtl)) > Math.abs(r.difference));
}
/** Molalities of the value table: a few of the measured rows, the first and the last among them. */
export const SHOWN_M: Readonly<Record<SaltId, readonly number[]>> = {
  NaCl: [0.1, 0.5, 1, 2, 4, 6], KCl: [0.1, 0.5, 1, 2, 3, 4.5], CaCl2: [0.1, 0.5, 1, 1.5, 2], Na2SO4: [0.1, 0.5, 1, 1.5, 1.75], MgSO4: [],
};

// ---- the published `expected` files, read raw --------------------------------------------------------------------

/** One value of an `expected` row: kind, name and key as the file spells them. */
export function expectedValue(raw: string, kind: string, name: string, key: string): number {
  for (const line of raw.split("\n"))
  {
    const f = line.trim().split(/\s+/);
    if (f[0] === kind && f[1] === name && f[2] === key) return Number(f[3]);
  }
  return NaN;
}
