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
  stagesToHardwareFacts -- what the chapter "From ideal stages to hardware"
  reads from the engine.  NO PHYSICS HERE.

  TWO SOURCES, both the engine's:
    * gui/src/case/stagesToHardwareTable.json, written by
      bin/curate/c755_stages_table.py from the `expected` goldens of five
      shipped cases and from their case text (nothing computed);
    * three live runs: the isomerisation loop (the log's unit and tear
      lines), and two or three COPIES of column37 edited as text
      (blocks removed, one line added) and run by the engine.

  ONE QUANTITY, ONE VALUE: a number shown in two steps (the purity of the
  splitter, the diameter) is read by one function of this file.  The page's
  own arithmetic is a difference of two engine numbers and is marked so.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import table from "../../case/stagesToHardwareTable.json";

export const LOOP_WITNESS = "steady/flowsheets/process05_isomerization_recycle";
export const SPLITTER_WITNESS = "steady/distillation/column37_yanagi_efficiency_fullMESH";
export const SPLITTER_UNIT = "column37";

interface CaseRec { kpis: Record<string, Record<string, number>>; [text: string]: unknown }
const CASES = table.cases as unknown as Record<string, CaseRec>;

export const CASE_NAMES = {
  splitter: "column37_yanagi_efficiency_fullMESH",
  shortcut: "shortcut03_c6c7_34kPa",
  design: "column21_design_curve_ethanol_water",
  bed: "ratebased05_billetSchultes_pall25_c6c7",
  absorber: "packedAbsorber03_CO2_water_mellapak250Y",
  tray: "trayEfficiency01_yanagi14",
  structured: "packing01_schulz_0p10bar",
  reactive: "packedAbsorber05_CO2_NaOH_reactive",
  stageAbsorber: "absorber01_NH3_water",
  slowRegime: "packedAbsorber95_refusal_reactive_film_slow_regime",
  co2Water: "packedAbsorber01_CO2_N2_water_isothermal",
  nh3Water: "packedAbsorber02_NH3_air_water_adiabatic",
} as const;
const UNIT_OF: Record<keyof typeof CASE_NAMES, string> = {
  splitter: "column37", shortcut: "column", design: "column", bed: "column", absorber: "scrubber",
  tray: "column", structured: "column", reactive: "scrubber", stageAbsorber: "scrubber", slowRegime: "none",
  co2Water: "scrubber", nh3Water: "scrubber",
};

/** One golden row of a recorded case; throws on an absent key (the table and the page agree by construction). */
export function golden(which: keyof typeof CASE_NAMES, key: string): number {
  const v = CASES[CASE_NAMES[which]]?.kpis[UNIT_OF[which]]?.[key];
  if (typeof v !== "number") throw new Error(`stagesToHardware: no golden row ${which}.${key}`);
  return v;
}
/** A block of case text copied by the generator. */
export function caseText(which: keyof typeof CASE_NAMES, name: string): string {
  const t = CASES[CASE_NAMES[which]]?.[name];
  if (typeof t !== "string") throw new Error(`stagesToHardware: no text ${which}.${name}`);
  return t;
}

// ---- step 1: the loop, read from a run's log ------------------------------------------------

export interface LoopFacts {
  /** the units of the first pass, in the order the engine called them */
  order: string[];
  /** how many times each unit was solved in the run */
  solves: Record<string, number>;
  /** the tear streams' iterations, as the log numbers them: iteration, relative residual */
  tearIterations: { iter: number; residual: number }[];
  /** the engine's sentence on the end of the loop, or null */
  tearVerdict: string | null;
  /** the first column solve: its verdict and its own iteration count, read from the column's report */
  columnConverged: string | null; columnOuterIterations: number | null;
  columnStageBalance: string | null;
}

export function loopFacts(r: RunResult | null | undefined): LoopFacts | null {
  const log = r?.log;
  if (!log) return null;
  const order: string[] = [], solves: Record<string, number> = {};
  const re = /<<<Choupo:unit-start name=(\S+) type=\S+ phase=iterate pass=(\d+)>>>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(log)) !== null) {
    const u = m[1]!;
    solves[u] = (solves[u] ?? 0) + 1;
    if (order.length === 0 || (Number(m[2]) === 0 && !order.includes(u))) order.push(u);
  }
  const tearIterations = [...log.matchAll(/<<<Choupo:tear-iter iter=(\d+) residual=([0-9.eE+-]+)/g)]
    .map((x) => ({ iter: Number(x[1]), residual: Number(x[2]) }));
  const verdict = /^Recycle converged in .*$/m.exec(log)?.[0] ?? null;
  const conv = /^\s*Converged:\s+(\S+)/m.exec(log)?.[1] ?? null;
  const outer = /^\s*Outer iter\.:\s+(\d+)/m.exec(log)?.[1];
  const sb = /^\s*Stage balance:\s+(\S+)/m.exec(log)?.[1] ?? null;
  return {
    order, solves, tearIterations, tearVerdict: verdict, columnConverged: conv,
    columnOuterIterations: outer ? Number(outer) : null, columnStageBalance: sb,
  };
}

// ---- steps 2 and 5: copies of the splitter, edited as text -----------------------------------

/** The text of a `key { ... }` block of a dictionary, braces matched; null when absent. */
export function findBlock(text: string, key: string): { start: number; end: number } | null {
  const m = new RegExp(`^[ \\t]*${key}\\s*\\n?\\s*\\{`, "m").exec(text);
  if (!m) return null;
  const open = text.indexOf("{", m.index);
  let depth = 0;
  for (let j = open; j < text.length; j++) {
    if (text[j] === "{") depth++;
    else if (text[j] === "}" && --depth === 0) return { start: m.index, end: j + 1 };
  }
  return null;
}
export function removeBlock(text: string, key: string): string {
  const b = findBlock(text, key);
  if (!b) throw new Error(`stagesToHardware: no block '${key}' in the case`);
  return text.slice(0, b.start) + text.slice(b.end);
}

export type CopyKind = "ideal" | "declared" | "both";
export const COPY_KINDS: readonly { id: CopyKind; label: string }[] = [
  { id: "ideal", label: "Ideal stages: efficiency and hydraulics blocks removed" },
  { id: "declared", label: "One declared efficiency (the mean of the computed ones)" },
  { id: "both", label: "A declared efficiency and a computed one together" },
];

/** The case files of a copy of the splitter; `raw` is the shipped case's files by relative path. */
export function splitterCopy(raw: { readonly [rel: string]: string }, kind: CopyKind): { [rel: string]: string } {
  const out = { ...raw };
  const f = "system/flowsheetDict";
  let t = out[f];
  if (t === undefined) throw new Error("stagesToHardware: the splitter lacks a flowsheetDict");
  const E = golden("splitter", "E_MV_mean");
  if (kind === "both") {
    const b = findBlock(t, "efficiency")!;
    t = t.slice(0, b.start) + `murphreeEfficiency ${E};\n` + t.slice(b.start);
  } else {
    t = removeBlock(removeBlock(t, "hydraulics"), "efficiency");
    //  The case's own charts read the tray efficiencies; a copy without the block has no such column,
    //  and the run is refused after it has solved (seen in the browser 2026-12-22: three empty rows).
    delete out["system/postDict"];
    if (kind === "declared") {
      const k = t.indexOf("P              34 kPa;");
      const at = k >= 0 ? k : t.indexOf("nStages");
      t = t.slice(0, at) + `murphreeEfficiency ${E};\n            ` + t.slice(at);
    }
  }
  out[f] = t;
  return out;
}

export interface SplitterRun { xD: number | null; QReb: number | null; converged: boolean | null }
export function splitterRun(r: RunResult | null | undefined): SplitterRun | null {
  const k = r?.kpis?.[SPLITTER_UNIT];
  if (!r || !k) return null;
  const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return { xD: n(k["x_D_LK"]), QReb: n(k["Q_reboiler_kW"]), converged: typeof r.converged === "boolean" ? r.converged : null };
}

// ---- the page's arithmetic: differences and ratios of two engine numbers ---------------------

/** PAGE: the diameter margin of the rated column, built less the larger required one, m. */
export function diameterMargin(): number {
  return golden("splitter", "diameter") - Math.max(golden("splitter", "diameter_rectifying"), golden("splitter", "diameter_stripping"));
}
/** PAGE: the spread of the computed efficiencies, max less min. */
export function efficiencySpread(): number {
  return golden("splitter", "E_MV_max") - golden("splitter", "E_MV_min");
}
/** PAGE: a change of purity between two runs of the splitter, in mole fraction. */
export function purityChange(a: number | null, b: number | null): number | null {
  return a === null || b === null ? null : a - b;
}

// ---- A2a, steps 8-10: the device, the fast reaction, the absorber (every number a golden row or a page quotient) ----
export interface DeviceRow { id: "trays" | "random" | "structured"; label: string; stages: number; dPperStage_mbar: number; of: string }
/** Pressure drop per theoretical stage, each the product or quotient of two KPIs of ONE run (page arithmetic):
 *  trays: dP_column over the stages the column provides; beds: dP per metre times the HETP (height per stage). */
export function deviceRows(): DeviceRow[] {
  const trayStages = golden("tray", "theoreticalStages_trays");
  return [
    { id: "trays", label: "sieve trays", stages: trayStages, dPperStage_mbar: (golden("tray", "dP_column_kPa") * 10) / trayStages, of: "trayEfficiency01_yanagi14: dP_column_kPa over theoreticalStages_trays" },
    { id: "random", label: "random packing", stages: golden("bed", "theoreticalStages_bed"), dPperStage_mbar: golden("bed", "dP_bed_mbar_per_m") * golden("bed", "HETP"), of: "ratebased05: dP_bed_mbar_per_m times HETP" },
    { id: "structured", label: "structured packing", stages: golden("structured", "theoreticalStages_bed"), dPperStage_mbar: golden("structured", "dP_bed_mbar_per_m") * golden("structured", "HETP"), of: "packing01_schulz_0p10bar: dP_bed_mbar_per_m times HETP" },
  ];
}
/** Hatta number against the enhancement factor of the reactive absorber: the engine's two ranges and the quotient E/Ha. */
export function fastReaction(): { haMin: number; haMax: number; eMin: number; eMax: number; ratioMin: number; ratioMax: number } {
  const haMin = golden("reactive", "Ha_min"), haMax = golden("reactive", "Ha_max"), eMin = golden("reactive", "E_min"), eMax = golden("reactive", "E_max");
  return { haMin, haMax, eMin, eMax, ratioMin: eMin / haMin, ratioMax: eMax / haMax };
}

// ---- steps 11 and 12: one packing, two solutes (A2b) -----------------------------------------
//  R9 (engine request, not in src): the absorption factor, the equivalent height and the liquid-film
//  share are NOT printed by the engine today, so the page shows no number for them (named slots).

export interface PackedPair {
  label: string; solute: string; height: number; hog: number; nog: number; lOverV: number; recovery: number;
}
export function packedPair(): PackedPair[] {
  const row = (which: "co2Water" | "nh3Water", solute: string, label: string): PackedPair => ({
    label, solute, height: golden(which, "height_m"), hog: golden(which, `H_OG_${solute}_m`),
    nog: golden(which, `N_OG_${solute}`), lOverV: golden(which, "L_over_V"), recovery: golden(which, `recovery_${solute}`),
  });
  return [row("co2Water", "CO2", "carbon dioxide in water"), row("nh3Water", "NH3", "ammonia in water")];
}
/** The quantities of steps 11 and 12 the engine does not print yet (request R9): shown as empty slots. */
export const R9_SLOTS: readonly { id: string; label: string }[] = [
  { id: "lambda", label: "absorption factor of the solute (liquid flow over slope times gas flow)" },
  { id: "hetp", label: "height equivalent to a theoretical stage of the bed" },
  { id: "liquid-share", label: "share of the transfer resistance in the liquid film" },
];
