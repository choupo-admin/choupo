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
  electrolyteSideBySideData -- the files and the readers of chapter 5 of the
  section "Electrolyte activity models" (tool `electrolyte-side-by-side`, C704).

  (1) the table the ENGINE prints for `compareWith bromley;` on a `speciate`
      operation: three states are those of the published case
      tutorials/props/electrolyte/pitzer_vs_bromley_side_by_side (their
      `expected` rows are read raw, so the page and the golden are one value),
      one state is set by the reader.
  (2) the grid Pitzer-HMW against Bromley over molality and temperature is the
      one of chapter 4 (`windowCaseFiles` of electrolyteTemperatureData): the
      same case, the same engine value, one home.
  (3) the two reverse-osmosis twins membrane30_ro_ion_basis_{pitzer,bromley}:
      READ from their published `expected` files (a recorded run of a
      flowsheet, not rerun by the page).
  (4) Na2SO4 to 6 mol/kg with the three families, above the salt's solubility.
  NO PHYSICS.  The page's own steps are a per-cent difference of two engine
  values, a difference in points of two recoveries, and a largest molality
  over a grid.
\*---------------------------------------------------------------------------*/

import { emControlDict } from "../../case/electrolyteModels.js";
import { ES_THERMO, type EsFamily, type EsRun } from "../../case/electrolyteSection.js";
import { GYPSUM_THERMO, WINDOW_T_C, windowGamma } from "./electrolyteTemperatureData.js";

const num = (v: number): string => v.toPrecision(10).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
const skeleton = (what: string, ops: string[], thermo: string): Record<string, string> => ({
  "electrolyteSideBySide.cho": "",
  "system/controlDict": emControlDict(what),
  "system/propsDict": `operations\n(\n${ops.join("\n")}\n);\n`,
  "constant/thermoPhysPropDict": thermo,
});

// ---- (1) the engine's table ------------------------------------------------------------------------

export interface SbsSalt { id: string; label: string; cation: string; anion: string; nu: number }
/** Salts of the reader's state: the three chlorides whose pairs the table covers with a window of their own or none needed
 *  (K-Cl is left out: its record has no declared span, backlog C711). */
export const SBS_SALTS: readonly SbsSalt[] = [
  { id: "NaCl", label: "NaCl", cation: "Na", anion: "Cl", nu: 1 },
  { id: "CaCl2", label: "CaCl₂", cation: "Ca", anion: "Cl", nu: 2 },
  { id: "MgCl2", label: "MgCl₂", cation: "Mg", anion: "Cl", nu: 2 },
];
export interface SbsState { op: string; salt: SbsSalt; m: number; tc: number }
const stateOf = (op: string, id: string, m: number, tc: number): SbsState => ({ op, salt: SBS_SALTS.find((s) => s.id === id)!, m, tc });
/** The three states of the published case, with the operation names of its propsDict. */
export const SHIPPED_STATES: readonly SbsState[] = [
  stateOf("cacl2_25C", "CaCl2", 1, 25), stateOf("cacl2_60C", "CaCl2", 1, 60), stateOf("nacl_60C", "NaCl", 1, 60),
];
export const SBS_CASE_DIR = "tutorials/props/electrolyte/pitzer_vs_bromley_side_by_side";
export const SBS_USER_OP = "sbs_user";

const speciateOp = (st: SbsState): string =>
  `    { name ${st.op}; type speciate; compareWith bromley; temperature ${num(st.tc + 273.15)}; `
  + `analyticalTotals { ${st.salt.cation} ${num(st.m)} mol/kg; ${st.salt.anion} ${num(st.m * st.salt.nu)} mol/kg; } pH 7.0; `
  + `diagSpecies ( ${st.salt.cation} ${st.salt.anion} ); output { file ${st.op}.csv; } }`;

export const sbsShippedFiles = (): Record<string, string> =>
  skeleton("the three states of pitzer_vs_bromley_side_by_side", SHIPPED_STATES.map(speciateOp), GYPSUM_THERMO);
export const sbsUserFiles = (st: SbsState): Record<string, string> =>
  skeleton(`${st.salt.id} ${num(st.m)} mol/kg at ${st.tc} C, Pitzer beside Bromley`, [speciateOp({ ...st, op: SBS_USER_OP })], GYPSUM_THERMO);

export interface SbsRow {
  gPitzer: number; gBromley: number; diffPct: number; aw: number; awBromley: number; tNotes: number;
}
const diag = (run: EsRun | null, op: string): { [k: string]: number } | undefined =>
  run?.operationResults?.find((o) => o.name === op)?.diagnostics;
/** The engine's `sbs_*` diagnostics of one operation for the pair cation-anion, or null when it printed none. */
export function sbsRow(run: EsRun | null, op: string, salt: SbsSalt): SbsRow | null {
  const d = diag(run, op);
  const k = `${salt.cation}_${salt.anion}`;
  if (!d || d[`sbs_diffPct_${k}`] === undefined) return null;
  return {
    gPitzer: d[`sbs_gPitzer_${k}`]!, gBromley: d[`sbs_gBromley_${k}`]!, diffPct: d[`sbs_diffPct_${k}`]!,
    aw: d.aw ?? NaN, awBromley: d.sbs_aw_bromley ?? NaN, tNotes: d.sbs_tNotes ?? NaN,
  };
}
// ---- the published `expected` files, read raw ------------------------------------------------------------

const EXPECTED_RAW = import.meta.glob([
  "../../../../tutorials/props/electrolyte/pitzer_vs_bromley_side_by_side/expected",
  "../../../../tutorials/steady/membranes/membrane30_ro_ion_basis_pitzer/expected",
  "../../../../tutorials/steady/membranes/membrane30_ro_ion_basis_bromley/expected",
], { query: "?raw", import: "default", eager: true }) as Record<string, string>;
export const expectedRaw = (caseDir: string): string => {
  const k = Object.keys(EXPECTED_RAW).find((x) => x.endsWith(`/${caseDir}/expected`));
  if (!k) throw new Error(`electrolyteSideBySideData: ${caseDir}/expected is not bundled`);
  return EXPECTED_RAW[k]!;
};
/** One value of an `expected` row: kind, name and key as the file spells them. */
export function expectedValue(raw: string, kind: string, name: string, key: string): number {
  for (const line of raw.split("\n"))
  {
    const f = line.trim().split(/\s+/);
    if (f[0] === kind && f[1] === name && f[2] === key) return Number(f[3]);
  }
  return NaN;
}

// ---- (3) the reverse-osmosis twins -----------------------------------------------------------------------

export const RO_PITZER_DIR = "tutorials/steady/membranes/membrane30_ro_ion_basis_pitzer";
export const RO_BROMLEY_DIR = "tutorials/steady/membranes/membrane30_ro_ion_basis_bromley";
export const RO_ELEMENTS: readonly number[] = [1, 2, 3, 4, 5, 6, 7];
/** Cumulative water recovery of the vessel after element `e` (the last element is the unit's water_recovery), as a fraction. */
export const roRecovery = (family: "pitzer" | "bromley", e: number): number =>
  expectedValue(expectedRaw(family === "pitzer" ? RO_PITZER_DIR : RO_BROMLEY_DIR), "kpi", "RO1", `recovery_elem${e}`);
export const roWaterRecovery = (family: "pitzer" | "bromley"): number =>
  expectedValue(expectedRaw(family === "pitzer" ? RO_PITZER_DIR : RO_BROMLEY_DIR), "kpi", "RO1", "water_recovery");
/** The difference of the twins in percentage points of recovery (the page's subtraction). */
export const roPoints = (e: number): number => 100 * (roRecovery("bromley", e) - roRecovery("pitzer", e));
/** Elements the table shows; the problem uses another. */
export const RO_SHOWN: readonly number[] = [1, 4, 7];
export const RO_PROBLEM_ELEMENT = 3;

// ---- (4) both wrong ---------------------------------------------------------------------------------------

export const BOTH_FAMILIES: readonly EsFamily[] = ["pitzerHMW", "bromley", "meissner"];
export const BOTH_T_C: readonly number[] = [25, 100];
export const BOTH_M: readonly number[] = [1, 2, 3, 4, 5, 6];
export const bothOp = (tc: number, f: EsFamily): string => `na2so4_${tc}_${f}`;
/** Na2SO4 from 1 to 6 mol/kg at 25 and 100 C, three families: past the salt's solubility every one still returns a number. */
export function bothWrongCaseFiles(): Record<string, string> {
  const ops: string[] = [];
  for (const tc of BOTH_T_C)
    for (const f of BOTH_FAMILIES)
      ops.push(`    { name ${bothOp(tc, f)}; type ionActivity; model ${f}; cation Na; anion SO4; temperature ${num(tc + 273.15)}; `
        + `molality { from 1; to 6; n 6; } output { file ${bothOp(tc, f)}.csv; } }`);
  return skeleton("Na2SO4 to 6 mol/kg, three families", ops, ES_THERMO);
}
export function bothGamma(run: EsRun | null, tc: number, f: EsFamily, m: number): number {
  const files = run?.csvFiles ?? {};
  const key = Object.keys(files).find((k) => k === `${bothOp(tc, f)}.csv` || k.endsWith(`/${bothOp(tc, f)}.csv`));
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

// ---- (5) the selection table -------------------------------------------------------------------------------

/** Bands of agreement of the selection table: within 5 % and within 25 % of Pitzer-HMW. */
export const SELECTION_BANDS: readonly number[] = [5, 25];
export const SELECTION_T_C: readonly number[] = [25, 60, 100];
export const SELECTION_M: readonly number[] = [0.5, 1, 1.5, 2, 2.5, 3];
/** The largest molality of the grid up to which Bromley stays within `band` per cent of Pitzer-HMW at EVERY smaller molality of
 *  the grid, from the window run of the salt; null when it is out of the band already at the first point. */
export function largestWithin(run: EsRun | null, tc: number, band: number): number | null {
  let last: number | null = null;
  for (const m of SELECTION_M)
  {
    const P = windowGamma(run, tc, "pitzerHMW", m), B = windowGamma(run, tc, "bromley", m);
    if (!Number.isFinite(P) || !Number.isFinite(B)) return last;
    if (Math.abs(100 * (B / P - 1)) > band) return last;
    last = m;
  }
  return last;
}
export { WINDOW_T_C };
