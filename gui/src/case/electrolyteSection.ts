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
  electrolyteSection -- the ONE shared module of the EduTools section
  "Electrolyte activity models" (C704, docs/design/c704-electrolyte-models-section.md,
  slice S1): the case builders and the readers every chapter after the first
  uses, so that two chapters asking the engine the same question send the same
  case and read the same answer (one quantity, one value).

  NO PHYSICS HERE.  The activity coefficients are the engine's: an
  `ionActivity` operation per (salt, family) through the per-ion registry the
  speciation kernel calls.  What this file does itself is bookkeeping and three
  declared arithmetic steps, each a definition and not a model: the reduced
  coefficient Gamma = gamma^(1/|z+ z-|) of Meissner's method, a percentage
  difference of two engine values, and a maximum over a grid.
\*---------------------------------------------------------------------------*/

import { emControlDict, type SaltDef } from "./electrolyteModels.js";

/** The three families of single-salt curves the section compares, by the
 *  registry name `ionActivity` takes. */
export type EsFamily = "pitzerHMW" | "bromley" | "meissner";
export const ES_FAMILIES: readonly EsFamily[] = ["pitzerHMW", "bromley", "meissner"];
export const ES_FAMILY_LABEL: Readonly<Record<EsFamily, string>> = {
  pitzerHMW: "Pitzer", bromley: "Bromley", meissner: "Meissner",
};

export const ES_CASE_NAME = "electrolyteSection";
export const ES_T_25 = 298.15;
/** The curve runs to 6 mol/kg on steps of 0.1: past the measured tables of CaCl2 and Na2SO4,
 *  which is where the families part (design section 2.1); the table rows score only their own range. */
export const ES_M_MAX = 6;
export const ES_GRID_N = 60;
export const esOpName = (s: SaltDef, f: EsFamily): string => `es_${s.id}_${f}`;
export const esFile = (s: SaltDef, f: EsFamily): string => `es_${s.id}_${f}.csv`;
const stem = (s: SaltDef): string => `${s.cation}-${s.anion}`;

/** The water-only basis the `ionActivity` operations override with the
 *  per-ion model they name. */
export const ES_THERMO = [
  "recordType    thermophysicalPropertySystem;",
  "schemaVersion 1;", "",
  "components    ( water );", "",
  "equilibrium", "{",
  "    formulation gammaPhi;",
  "    liquid { activityModel ideal; standardState pureLiquid; }",
  "    vapour { fugacityModel idealGas; }",
  "}", "",
].join("\n");

const num = (v: number): string => v.toPrecision(10).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");

/** One run: the three families of a salt on a molality grid at T, each op
 *  scored against the measured table of the tree (the engine's own
 *  `gamma_AAD_pct`).  `score` is the dataset text (and the series
 *  name inside it), written into the case where the validation block reads it. */
export function ionActivityCaseFiles(s: SaltDef, T: number,
  score: { raw: string; series?: string } | null,
  families: readonly EsFamily[] = ES_FAMILIES): Record<string, string> {
  const dataset = `constant/experiments/${stem(s)}.dat`;
  const ops = families.map((f) =>
    `    { name ${esOpName(s, f)}; type ionActivity; model ${f}; cation ${s.cation}; anion ${s.anion}; `
    + `temperature ${num(T)}; molality { from 0.1; to ${num(ES_M_MAX)}; n ${ES_GRID_N}; } `
    + (score ? `validation { dataset "${dataset}"; ${score.series ? `series ${score.series}; ` : ""}} ` : "")
    + `output { file ${esFile(s, f)}; } }`);
  const files: Record<string, string> = {
    [`${ES_CASE_NAME}.cho`]: "",
    "system/controlDict": emControlDict(`${s.id}, ${families.join(" / ")} at ${num(T)} K`),
    "system/propsDict": `operations\n(\n${ops.join("\n")}\n);\n`,
    "constant/thermoPhysPropDict": ES_THERMO,
  };
  if (score) files[dataset] = score.raw;
  return files;
}

// ---- reading the engine's answers --------------------------------------------------

export interface EsNote { category: string; severity: string; locus: string; message: string }
export interface EsRun {
  operationResults?: readonly { name: string; diagnostics: { [k: string]: number } }[];
  csvFiles?: { [rel: string]: string };
  advisories?: readonly EsNote[];
}
export interface EsPoint { m: number; gamma: number; phi: number; aw: number }

/** The curve of one (salt, family): every row of the engine's CSV. */
export function readCurve(run: EsRun | null, s: SaltDef, f: EsFamily): EsPoint[] {
  const files = run?.csvFiles ?? {};
  const key = Object.keys(files).find((k) => k === esFile(s, f) || k.endsWith(`/${esFile(s, f)}`));
  if (!key) return [];
  const lines = files[key]!.trim().split(/\r?\n/);
  const head = lines[0]!.split(",").map((h) => h.trim());
  const col = (c: string): number => head.indexOf(c);
  const out: EsPoint[] = [];
  for (const line of lines.slice(1))
  {
    const v = line.split(",").map(Number);
    const p = { m: v[col("m")]!, gamma: v[col("gamma_pm")]!, phi: v[col("phi")]!, aw: v[col("a_w")]! };
    if (Object.values(p).every(Number.isFinite)) out.push(p);
  }
  return out;
}

/** A diagnostic of one op (for example `gamma_AAD_pct`), or NaN when the engine did not publish it. */
export function readDiagnostic(run: EsRun | null, s: SaltDef, f: EsFamily, name: string): number {
  const d = run?.operationResults?.find((o) => o.name === esOpName(s, f))?.diagnostics[name];
  return d === undefined ? NaN : d;
}

/** The engine's notes of one family (its `locus` is the model's name). */
export const notesOf = (run: EsRun | null, f: EsFamily): EsNote[] =>
  (run?.advisories ?? []).filter((a) => (f === "pitzerHMW" ? a.locus.startsWith("pitzer") : a.locus === f));

/** The note the engine prints for one pair of a family ("pair Ca-Cl: ..."), or null. */
export const pairNote = (run: EsRun | null, f: EsFamily, s: SaltDef): EsNote | null =>
  notesOf(run, f).find((n) => n.message.startsWith(`pair ${stem(s)}:`)) ?? null;

/** The Meissner q the engine states for a pair, parsed from its note
 *  ("q(T) = 2.4 by ..."): the sentence's shape is pinned by a test (design R5). */
export function meissnerQ(run: EsRun | null, s: SaltDef): number {
  const n = pairNote(run, "meissner", s);
  const q = n ? /q\(T\) = ([-0-9.eE+]+)/.exec(n.message)?.[1] : undefined;
  return q === undefined ? NaN : Number(q);
}

/** The molality of the ionic-strength class above which the engine warns of an extrapolation
 *  for this pair ("maximum-I class a (3 mol/kg)"), or NaN when it printed no such note. */
export function meissnerImax(run: EsRun | null, s: SaltDef): number {
  const n = notesOf(run, "meissner").find((x) => x.message.startsWith(`pair ${stem(s)}:`)
    && /maximum-I class/.test(x.message));
  const v = n ? /maximum-I class \w \(([0-9.]+) mol\/kg\)/.exec(n.message)?.[1] : undefined;
  return v === undefined ? NaN : Number(v);
}

// ---- the page's declared arithmetic (definitions, not models) ---------------------------

/** Meissner's reduced activity coefficient, Gamma = gamma^(1/|z+ z-|). */
export const reducedGamma = (gamma: number, s: SaltDef): number => Math.pow(gamma, 1 / (s.zc * s.za));

/** 100 (x / ref - 1): the difference of two engine values, per cent. */
export const diffPct = (x: number, ref: number): number => 100 * (x / ref - 1);

/** The engine's values at a molality of the curve (the grid holds it exactly), or null. */
export const pointAt = (pts: readonly EsPoint[], m: number): EsPoint | null =>
  pts.find((p) => Math.abs(p.m - m) <= 1e-9 * Math.max(1, m)) ?? null;
