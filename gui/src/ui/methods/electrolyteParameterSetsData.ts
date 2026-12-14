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
  electrolyteParameterSetsData -- the records and the case of chapter 3 of the
  section "Electrolyte activity models" (C704 S2): gypsum in water and in NaCl
  on four parameter sets, each a run of the engine.

  NO NUMBER IS TYPED HERE.  The three "before" states are the catalogue's own
  Pitzer records of Ca-SO4, Na-SO4 and Ca-HSO4 read as raw text
  (import.meta.glob), copied into the case with `variationOf` and with the
  declarations of the set (`complexes`, `solidPhases`) taken out as TEXT:
  every coefficient stays the catalogue's.  What the page adds is bookkeeping:
  the case files, the reading of the engine's answers, and one declared
  subtraction (the solubility is the total less the precipitated amount).
\*---------------------------------------------------------------------------*/

import { emControlDict } from "../../case/electrolyteModels.js";

const PAIRS_RAW = import.meta.glob(
  "../../../../data/standards/parameters/Pitzer/pairs/{Ca-SO4,Na-SO4,Ca-HSO4,H-SO4,Ba-SO4}.dat",
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;
const GYPSUM_RAW = import.meta.glob(
  "../../../../data/standards/components/gypsum.dat",
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

/** The catalogue's raw record of a Pitzer pair, by its stem ("Ca-SO4"). */
export function pairRaw(stem: string): string {
  const k = Object.keys(PAIRS_RAW).find((x) => x.endsWith(`/${stem}.dat`));
  if (!k) throw new Error(`Pitzer pair record ${stem} is not in the bundle`);
  return PAIRS_RAW[k]!;
}
export const gypsumRaw = (): string => Object.values(GYPSUM_RAW)[0]!;

// ---- what a record declares: read from the raw text -----------------------------------------

/** The `<key> ( a b );` statement of a record (outside comments), as the list it holds, or null when the key is absent. */
export function declaredList(raw: string, key: "complexes" | "solidPhases"): string[] | null {
  for (const line of raw.split(/\r?\n/))
  {
    const m = new RegExp(`^\\s*${key}\\s*\\(([^)]*)\\)\\s*;`).exec(line);
    if (m) return m[1]!.trim() === "" ? [] : m[1]!.trim().split(/\s+/);
  }
  return null;
}

/** The records the chapter reads, in the order of its table. */
export const DECLARING_PAIRS = ["Ca-SO4", "Na-SO4", "Ca-HSO4", "H-SO4", "Ba-SO4"] as const;

/** The lines of components/gypsum.dat that name the second constant of the solid and the one that
 *  declares it the same solid (`sameSolidAs`), and the two `logK25` values, read as text. */
export function gypsumConstants(): { phase: string; sameSolidAs: string | null; logK25: number }[] {
  const raw = gypsumRaw();
  const out: { phase: string; sameSolidAs: string | null; logK25: number }[] = [];
  const re = /^\s{4}(\w+)\s*\n\s*\{([\s\S]*?)\n\s{4}\}/gm;
  for (let m = re.exec(raw); m; m = re.exec(raw))
  {
    const body = m[2]!;
    const k = /logK25\s+(-?[0-9.]+)/.exec(body);
    if (!k) continue;
    out.push({ phase: m[1]!, sameSolidAs: /sameSolidAs\s+(\w+)\s*;/.exec(body)?.[1] ?? null, logK25: Number(k[1]) });
  }
  return out;
}

// ---- the four parameter sets ----------------------------------------------------------------

/** A: ion pairs AND coefficients (the sulfate records without `complexes`: the engine reads them as legacy and keeps every pair);
 *  B: coefficients alone, the catalogue's constant; C: the set as shipped; D: Davies, which has no pair records. */
export type GypsumState = "A" | "B" | "C" | "D";
export const GYPSUM_STATES: readonly GypsumState[] = ["A", "B", "C", "D"];
export const STATE_LABEL: Readonly<Record<GypsumState, string>> = {
  A: "pairs and coefficients", B: "coefficients, catalogue constant", C: "the set as shipped", D: "Davies",
};

/** Removes a statement and the comment lines directly above it (the comment describes the statement). */
function dropStatement(raw: string, key: "complexes" | "solidPhases"): string {
  const lines = raw.split(/\r?\n/);
  const i = lines.findIndex((l) => new RegExp(`^\\s*${key}\\s*\\(`).test(l));
  if (i < 0) return raw;
  let a = i;
  while (a > 0 && /^\s*\/\//.test(lines[a - 1]!)) a--;
  lines.splice(a, i - a + 1);
  return lines.join("\n");
}

/** The catalogue record carried by the case as a `variationOf`: the declarations in `drop` taken out as text,
 *  the two declaring lines added after `model pitzer;`. */
export function variationRecord(stem: string, drop: readonly ("complexes" | "solidPhases")[], why: string): string {
  let raw = pairRaw(stem);
  for (const k of drop) raw = dropStatement(raw, k);
  const decl = `variationOf ${stem};\nvariationReason "${why}";`;
  return raw.replace(/^(model\s+pitzer\s*;)/m, `$1\n${decl}`);
}

/** The records of a state, by the case-relative path they are written to ({} for C and D: the case references the catalogue). */
export function stateRecords(state: GypsumState): Record<string, string> {
  const path = (stem: string): string => `constant/parameters/Pitzer/pairs/${stem}.dat`;
  if (state === "A")
    return Object.fromEntries(["Ca-SO4", "Na-SO4", "Ca-HSO4"].map((stem) => [path(stem),
      variationRecord(stem, ["complexes", "solidPhases"],
        "chapter 3 of the electrolyte-models section: the set without its complexes declaration, so the engine keeps the ion pairs beside these coefficients")]));
  if (state === "B")
    return { [path("Ca-SO4")]: variationRecord("Ca-SO4", ["solidPhases"],
      "chapter 3 of the electrolyte-models section: the coefficients with the catalogue's own gypsum constant") };
  return {};
}

export const GYP_CASE_NAME = "electrolyteParameterSets";
export const GYP_T = 298.15;
/** The totals every state starts from: the solubility is read as this less the precipitated amount. */
export const GYP_TOTAL = 0.2;
/** The NaCl molalities the figure and the table show, and the two the problems ask about (kept out of the figure). */
export const GYP_NACL_SHOWN = [0, 0.5, 1, 2, 3, 4, 6] as const;
export const GYP_NACL_PROBLEMS = [1.5, 5] as const;
export const GYP_NACL_ALL: readonly number[] = [...GYP_NACL_SHOWN, ...GYP_NACL_PROBLEMS];

export const gypOpName = (n: number): string => `gyp_nacl_${String(n).replace(".", "p")}`;

const gypThermo = (model: "PitzerHMW" | "Davies"): string => [
  "recordType    thermophysicalPropertySystem;", "schemaVersion 1;", "",
  "components ( water );", "",
  "aqueousProperties", "{", "    activityCoefficients", "    {",
  `        model          ${model};`, "        referenceBasis aqueousMolality;", "    }", "}", "",
].join("\n");

const num = (v: number): string => v.toPrecision(10).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");

/** One run: gypsum at 25 C from totals of 0.2 mol/kg Ca and SO4 in each NaCl molality, one speciate operation each. */
export function gypsumCaseFiles(state: GypsumState, nacl: readonly number[] = GYP_NACL_ALL): Record<string, string> {
  const ops = nacl.map((n) => {
    const tot = [`Ca ${num(GYP_TOTAL)} mol/kg;`, `SO4 ${num(GYP_TOTAL)} mol/kg;`];
    if (n > 0) tot.push(`Na ${num(n)} mol/kg;`, `Cl ${num(n)} mol/kg;`);
    return `    { name ${gypOpName(n)}; type speciate; temperature ${num(GYP_T)}; `
      + `analyticalTotals { ${tot.join(" ")} } pH 7.0; equilibrate { minerals ( gypsum ); } output { file ${gypOpName(n)}.csv; } }`;
  });
  return {
    [`${GYP_CASE_NAME}.cho`]: "",
    //  verbosity 2: the engine prints its [chemistry] sentences (the complexes left out, the constant the
    //  saturation index is on) in the run log, and the page quotes them from there.
    "system/controlDict": emControlDict(`gypsum on parameter set ${state}`).replace(/verbosity\s+0;/, "verbosity     2;"),
    "system/propsDict": `operations\n(\n${ops.join("\n")}\n);\n`,
    "constant/thermoPhysPropDict": gypThermo(state === "D" ? "Davies" : "PitzerHMW"),
    ...stateRecords(state),
  };
}

// ---- reading the engine's answers -------------------------------------------------------------

export interface GypRun {
  operationResults?: readonly { name: string; diagnostics: { [k: string]: number } }[];
  advisories?: readonly { category: string; severity: string; locus: string; message: string }[];
  /** The run's log; the page reads only its `[chemistry]` lines, so a recorded run may carry just those. */
  log?: string;
}

/** The amount of gypsum the engine precipitated at a NaCl molality, mol per kg of water (NaN when absent). */
export function gypsumPrecipitated(run: GypRun | null, nacl: number): number {
  const v = run?.operationResults?.find((o) => o.name === gypOpName(nacl))?.diagnostics.n_gypsum;
  return v === undefined ? NaN : v;
}

/** THE PAGE'S ONE DECLARED SUBTRACTION: solubility = total dissolved at the start less the amount that precipitated. */
export const solubility = (run: GypRun | null, nacl: number): number => GYP_TOTAL - gypsumPrecipitated(run, nacl);

/** The first `[chemistry]` line of the run log that matches, trimmed and without its tag, or null. */
const logLine = (run: GypRun | null, re: RegExp): string | null => {
  for (const l of (run?.log ?? "").split(/\r?\n/))
    if (l.includes("[chemistry]") && re.test(l)) return l.replace(/^\s*\[chemistry\]\s*/, "").trim();
  return null;
};

/** The engine's own sentences the page quotes, picked by their shape and not by position. */
export const chemistryNote = (run: GypRun | null): string | null => logLine(run, /not activated, the association is in the pitzerHMW pair coefficients/);
export const constantNote = (run: GypRun | null): string | null => logLine(run, /SI_gypsum is on the constant fitted with the pitzerHMW/);
/** On a record without the declaration: the engine says the pair stays beside the coefficients. */
export const legacyNote = (run: GypRun | null, stem: string): string | null => logLine(run, new RegExp(`pair record ${stem} declares no`));

/** Davies's own note for the operation whose ionic strength is nearest the NaCl molality (null when the engine printed none within 0.2 mol/kg). */
export function daviesNote(run: GypRun | null, nacl: number): string | null {
  let best: { d: number; m: string } | null = null;
  for (const a of run?.advisories ?? [])
  {
    const m = /Davies activity at I = ([0-9.]+) mol\/kg -- beyond/.exec(a.message);
    if (!m) continue;
    const d = Math.abs(Number(m[1]) - nacl);
    if (d < 0.2 && (!best || d < best.d)) best = { d, m: a.message };
  }
  return best?.m ?? null;
}
