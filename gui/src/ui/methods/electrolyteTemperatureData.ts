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
  electrolyteTemperatureData -- the files and the readers of chapter 4 of the
  section "Electrolyte activity models" (tool `electrolyte-temperature`, C704).

  (1) the CATALOGUE counts: every Pitzer pair record of data/standards is read
      as raw text and counted by what it declares about temperature.  The page
      types no count.  The ONE home of the count is `pitzerPairCounts`;
      chapter 1's limit text and its test read it from here.
  (2) the MEASURED KCl activity coefficients of Snipes, Manly and Ensor (1975,
      Table V) at 40, 60 and 80 C, the files of the published case
      bromley_kcl_temperature_anchor, read raw: the engine scores the models
      against them (`gamma_AAD_pct`) and the page draws the same rows as dots.
  (3) the case builders: KCl at three temperatures, a salt over a temperature
      grid, one salt at one temperature, and gypsum with anhydrite over a
      temperature grid.  NO PHYSICS: every number is an engine run; the page's
      own steps are declared in the tool (a per-cent difference, total minus
      precipitated amount).
\*---------------------------------------------------------------------------*/

import { emControlDict } from "../../case/electrolyteModels.js";
import { ES_THERMO, type EsFamily, type EsRun } from "../../case/electrolyteSection.js";

// ---- (1) the catalogue --------------------------------------------------------------------

const PITZER_PAIRS_RAW = import.meta.glob(
  "../../../../data/standards/parameters/Pitzer/pairs/*.dat",
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

export interface PitzerPairCounts {
  /** Pitzer pair records in the catalogue. */
  total: number;
  /** Records that carry any temperature dependence of their own: slopes or a series. */
  withT: number;
  /** ... of them with linear slopes (dbeta0_dT ...), `tCorrelationForm linearSlopes`. */
  slopes: number;
  /** ... a temperature series (`temperatureSeries`). */
  series: number;
  /** ... the printed Silvester-Pitzer functions (`tCorrelationForm silvesterPitzer1977`). */
  printed: number;
  /** Records that declare a temperature validity span (`temperature { min ..; max ..; }`). */
  withSpan: number;
  /** Records with linear slopes and NO declared span. */
  slopesNoSpan: number;
}

const stripComments = (raw: string): string => raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");

/** The counts, from the files themselves (the single home; a test recounts them from the directory). */
export function pitzerPairCounts(): PitzerPairCounts {
  const recs = Object.values(PITZER_PAIRS_RAW).map(stripComments);
  const form = (r: string): string => /\btCorrelationForm\s+(\w+)\s*;/.exec(r)?.[1] ?? "";
  const hasT = (r: string): boolean => /d(beta0|beta1|beta2|Cphi)_dT|temperatureSeries/.test(r);
  const hasSpan = (r: string): boolean => /\btemperature\s*\{\s*min\b/.test(r);
  const slopes = recs.filter((r) => form(r) === "linearSlopes");
  return {
    total: recs.length,
    withT: recs.filter(hasT).length,
    slopes: slopes.length,
    series: recs.filter((r) => form(r) === "temperatureSeries").length,
    printed: recs.filter((r) => form(r) === "silvesterPitzer1977").length,
    withSpan: recs.filter(hasSpan).length,
    slopesNoSpan: slopes.filter((r) => !hasSpan(r)).length,
  };
}

// ---- (2) the measured KCl rows -----------------------------------------------------------------

const SNIPES_RAW = import.meta.glob(
  "../../../../tutorials/props/electrolyte/bromley_kcl_temperature_anchor/constant/experiments/snipes1975_kcl_*K.dat",
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

export interface KclTemperature { celsius: number; kelvin: number; stem: string }
/** The three temperatures of the Snipes table. */
export const KCL_TEMPERATURES: readonly KclTemperature[] = [
  { celsius: 40, kelvin: 313.15, stem: "313K" },
  { celsius: 60, kelvin: 333.15, stem: "333K" },
  { celsius: 80, kelvin: 353.15, stem: "353K" },
];
export const KCL_SOURCE = "Snipes, Manly and Ensor (1975), Table V";
export const KCL_CASE_DIR = "tutorials/props/electrolyte/bromley_kcl_temperature_anchor";

const snipesKey = (t: KclTemperature): string => {
  const k = Object.keys(SNIPES_RAW).find((x) => x.endsWith(`/snipes1975_kcl_${t.stem}.dat`));
  if (!k) throw new Error(`electrolyteTemperatureData: snipes1975_kcl_${t.stem}.dat is not bundled`);
  return k;
};
export const snipesRaw = (t: KclTemperature): string => SNIPES_RAW[snipesKey(t)]!;

/** The measured rows (m, gamma) of one temperature, read from the data block of the file. */
export function snipesRows(t: KclTemperature): { m: number; gamma: number }[] {
  const body = stripComments(snipesRaw(t));
  const block = /\bdata\s*\(([\s\S]*?)\)\s*;/.exec(body)?.[1] ?? "";
  const rows: { m: number; gamma: number }[] = [];
  for (const line of block.split("\n"))
  {
    const v = line.trim().split(/\s+/).map(Number);
    if (v.length >= 2 && v.every(Number.isFinite)) rows.push({ m: v[0]!, gamma: v[1]! });
  }
  return rows;
}

export const FAMILIES: readonly EsFamily[] = ["pitzerHMW", "bromley", "meissner"];
const num = (v: number): string => v.toPrecision(10).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
const noteOps = (ops: string[]): string => `operations\n(\n${ops.join("\n")}\n);\n`;
const skeleton = (what: string, ops: string[], thermo: string): Record<string, string> => ({
  "electrolyteTemperature.cho": "",
  "system/controlDict": emControlDict(what),
  "system/propsDict": noteOps(ops),
  "constant/thermoPhysPropDict": thermo,
});

export const klOpName = (t: KclTemperature, f: EsFamily): string => `kcl${t.stem}_${f}`;

/** Nine `ionActivity` operations: KCl, three families, 40, 60 and 80 C, each scored by the engine
 *  against the Snipes rows of its temperature (the grid holds the rows' molalities exactly). */
export function kclCaseFiles(): Record<string, string> {
  const ops: string[] = [];
  const files: Record<string, string> = {};
  for (const t of KCL_TEMPERATURES)
  {
    const ds = `constant/experiments/snipes1975_kcl_${t.stem}.dat`;
    files[ds] = snipesRaw(t);
    for (const f of FAMILIES)
      ops.push(`    { name ${klOpName(t, f)}; type ionActivity; model ${f}; cation K; anion Cl; `
        + `temperature ${num(t.kelvin)}; molality { from 0.5; to 4.5; n 9; } `
        + `validation { dataset "${ds}"; } output { file ${klOpName(t, f)}.csv; } }`);
  }
  return { ...skeleton("KCl at 40, 60 and 80 C against Snipes", ops, ES_THERMO), ...files };
}

// ---- (3b) a salt over a temperature grid ---------------------------------------------------

export interface WindowSalt { id: string; label: string; cation: string; anion: string }
/** The salts of the window figure: two 1-1 and two 2-1 chlorides, each with a Pitzer record and a Bromley value. */
export const WINDOW_SALTS: readonly WindowSalt[] = [
  { id: "NaCl", label: "NaCl", cation: "Na", anion: "Cl" },
  { id: "KCl", label: "KCl", cation: "K", anion: "Cl" },
  { id: "CaCl2", label: "CaCl₂", cation: "Ca", anion: "Cl" },
  { id: "MgCl2", label: "MgCl₂", cation: "Mg", anion: "Cl" },
];
/** Celsius grid of the window figure; every point ran (Bromley's rule is checked 0 to 100 C). */
export const WINDOW_T_C: readonly number[] = [10, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100];
/** The molalities of the grid: the selector offers the whole numbers, the problems use the halves. */
export const WINDOW_M = { from: 0.5, to: 3, n: 6 } as const;
export const windowOp = (tc: number, f: EsFamily): string => `win${tc}_${f}`;
export const WINDOW_FAMILIES: readonly EsFamily[] = ["pitzerHMW", "bromley"];

export function windowCaseFiles(s: WindowSalt): Record<string, string> {
  const ops: string[] = [];
  for (const tc of WINDOW_T_C)
    for (const f of WINDOW_FAMILIES)
      ops.push(`    { name ${windowOp(tc, f)}; type ionActivity; model ${f}; cation ${s.cation}; anion ${s.anion}; `
        + `temperature ${num(tc + 273.15)}; molality { from ${WINDOW_M.from}; to ${WINDOW_M.to}; n ${WINDOW_M.n}; } `
        + `output { file ${windowOp(tc, f)}.csv; } }`);
  return skeleton(`${s.id} over temperature, Pitzer and Bromley`, ops, ES_THERMO);
}

/** One salt at ONE temperature, Pitzer only: the engine prints its validity sentence for the pair
 *  the first time it is used outside the span, so the sentence of a temperature needs a run of its own. */
export function windowPointFiles(s: WindowSalt, tc: number): Record<string, string> {
  const op = `    { name point; type ionActivity; model pitzerHMW; cation ${s.cation}; anion ${s.anion}; `
    + `temperature ${num(tc + 273.15)}; molality { from 1; to 1; n 2; } output { file point.csv; } }`;
  return skeleton(`${s.id} at ${tc} C, Pitzer`, [op], ES_THERMO);
}

/** The value of the grid at (T, m, family): the engine's CSV row. */
export function windowGamma(run: EsRun | null, tc: number, f: EsFamily, m: number): number {
  const files = run?.csvFiles ?? {};
  const key = Object.keys(files).find((k) => k === `${windowOp(tc, f)}.csv` || k.endsWith(`/${windowOp(tc, f)}.csv`));
  if (!key) return NaN;
  const lines = files[key]!.trim().split(/\r?\n/);
  const head = lines[0]!.split(",").map((h) => h.trim());
  for (const line of lines.slice(1))
  {
    const v = line.split(",").map(Number);
    if (Math.abs(v[head.indexOf("m")]! - m) < 1e-9) return v[head.indexOf("gamma_pm")]!;
  }
  return NaN;
}

/** The validity sentence the engine prints for a Pitzer pair (a `validity` note whose message begins
 *  "used at T"), or null when it printed none; `pair` is "Ca-Cl". */
export function pairSpanNote(run: EsRun | null, pair: string): string | null {
  const n = (run?.advisories ?? []).find((a) => a.category === "validity" && a.locus === `Pitzer pair '${pair}'`
    && a.message.startsWith("used at T"));
  return n ? n.message : null;
}

/** The declared span, in kelvin, parsed from that sentence ("validity span (278.15 318.15 K)"), or null. */
export function declaredSpanK(note: string | null): [number, number] | null {
  const m = note ? /validity span \(([0-9.]+) ([0-9.]+) K\)/.exec(note) : null;
  return m ? [Number(m[1]), Number(m[2])] : null;
}

// ---- (3c) gypsum and anhydrite over temperature -------------------------------------------------

/** What the Pitzer-HMW basis of the gypsum runs declares (the activity model of every ion). */
export const GYPSUM_THERMO = [
  "recordType    thermophysicalPropertySystem;", "schemaVersion 1;", "",
  "components ( water );", "",
  "aqueousProperties", "{", "    activityCoefficients", "    {",
  "        model          PitzerHMW;", "        referenceBasis aqueousMolality;", "    }", "}", "",
].join("\n");
export const GYPSUM_TOTAL = 0.05;
/** Celsius grid of the gypsum runs; the figure and the table show all but the one a problem uses. */
export const GYPSUM_T_C: readonly number[] = [10, 25, 40, 50, 60, 80, 100, 120, 150];
export const GYPSUM_PROBLEM_T_C = 120;
export const gypsumOp = (tc: number): string => `gyp${tc}`;

export function gypsumCaseFiles(): Record<string, string> {
  const ops = GYPSUM_T_C.map((tc) =>
    `    { name ${gypsumOp(tc)}; type speciate; temperature ${num(tc + 273.15)}; `
    + `analyticalTotals { Ca ${GYPSUM_TOTAL} mol/kg; SO4 ${GYPSUM_TOTAL} mol/kg; } pH 7.0; `
    + `equilibrate { minerals ( gypsum anhydrite ); } output { file ${gypsumOp(tc)}.csv; } }`);
  return skeleton("gypsum and anhydrite from 10 to 150 C", ops, GYPSUM_THERMO);
}

export interface GypsumRow {
  celsius: number;
  /** Which solid the engine leaves in the vessel ("gypsum", "anhydrite"), or "none" when neither precipitates. */
  stable: "gypsum" | "anhydrite" | "none";
  /** mol CaSO4 per kg water in solution: the total minus the precipitated amount (the page's arithmetic). */
  solubility: number;
  /** Saturation index of the solid that is NOT the stable one. */
  siOther: number;
}

/** The engine's answer at one temperature, from its diagnostics (`n_gypsum`, `n_anhydrite`, `SI_*`). */
export function gypsumRow(run: EsRun | null, tc: number): GypsumRow | null {
  const d = run?.operationResults?.find((o) => o.name === gypsumOp(tc))?.diagnostics;
  if (!d) return null;
  const ng = d.n_gypsum ?? NaN, na = d.n_anhydrite ?? NaN;
  const stable = ng > 1e-9 ? "gypsum" : na > 1e-9 ? "anhydrite" : "none";
  return {
    celsius: tc, stable,
    solubility: GYPSUM_TOTAL - (ng + na),
    siOther: stable === "gypsum" ? d.SI_anhydrite ?? NaN : d.SI_gypsum ?? NaN,
  };
}
