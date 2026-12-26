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

/*---------------------------------------------------------------------------*\
  logicAndMeasurementFacts -- what the chapter "What a run proves and what it
  assumes" (tool id `logic-and-measurement`, BACKLOG C656, design
  docs/design/c656-logic-before-the-hammer.md) reads, and the page's own
  arithmetic on it.

  THE WITNESSES
    rankine  tutorials/steady/power/rankine05_condensing_cycle   -- the steam cycle (the eta slider of
                                                                    `rankine-cycle`, reused: KNOBS, knobOverrides)
    hx       tutorials/steady/heat/hxWorkflow2_rate_designed and hxWorkflow2b_rate_designed_dittus_boelter
    decanter tutorials/steady/flash/vlle01_waterButanol and the four damaged-pair siblings vlle13..vlle16
    splitter tutorials/steady/distillation/column14_klemola_c4_splitter

  WHERE A NUMBER COMES FROM.  Goldens and recorded native runs through ONE
  generated table (logicAndMeasurementTable.json, bin/curate/c656_logic_measurement.py);
  the slider's run is live and its laws summary is read from the run's own file.
  A verdict, its value, band and reason are READ, never typed (rule L-2).

  EVERY EXHIBIT CARRIES A TAG (rule L-1): `proves` (a law's verdict, an identity, a
  certificate: true whatever the parameters), `assumes` (an input a measurement must
  supply), `hand check` (an `anchor` row that is a steam-table calculation) or
  `measures` (an `anchor` row whose source is a laboratory or a plant).  A test fails
  on an exhibit with no tag.

  NO PHYSICS HERE.  The ratios, shortfalls and the attenuation are the page's
  arithmetic, in the functions below, and the tool marks them `page`.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import table from "./logicAndMeasurementTable.json";
import { RANKINE_WITNESS } from "./rankineCycleFacts.js";

export { RANKINE_WITNESS };
export type Tag = "proves" | "assumes" | "hand check" | "measures";

/** The tag of every exhibit of the chapter (a test reads that each card carries its tag). */
export const EXHIBIT_TAGS = {
  laws: "proves", closures: "proves", units: "proves", efficiency: "assumes", correlation: "assumes",
  threeValues: "proves", pairStrength: "assumes", modelsAgree: "assumes", criticalPoint: "assumes", electrolyteRange: "assumes",
  anchorsHand: "hand check", anchorsPlant: "measures",
} as const satisfies Record<string, Tag>;
export type ExhibitId = keyof typeof EXHIBIT_TAGS;

export const TAG_WORDS: Record<Tag, string> = {
  proves: "proves: true whatever the parameters",
  assumes: "assumes: an input a measurement must supply",
  "hand check": "hand check: a calculation by hand, not a measurement",
  measures: "measures: a number that came from a plant or a laboratory",
};

export const CASES = {
  rankine: "steady/power/rankine05_condensing_cycle",
  hxGnielinski: "steady/heat/hxWorkflow2_rate_designed",
  hxDittusBoelter: "steady/heat/hxWorkflow2b_rate_designed_dittus_boelter",
  decanter: "steady/flash/vlle01_waterButanol",
  eosLadder: "props/compare/eosLadder01_water_methane_against_reference",
  davies: "props/electrolyte/davies01_band_edge",
  hamerWu: "props/electrolyte/pitzer_gamma_hamer_wu",
  splitter: "steady/distillation/column14_klemola_c4_splitter",
} as const;
export const PAIR_CASES: Record<string, string> = {
  "1.0": "steady/flash/vlle01_waterButanol",
  "0.9": "steady/flash/vlle13_damagedPair_scale090_waterButanol",
  "0.8": "steady/flash/vlle14_damagedPair_scale080_waterButanol",
  "0.7": "steady/flash/vlle15_damagedPair_scale070_waterButanol",
  "0.5": "steady/flash/vlle16_damagedPair_scale050_waterButanol",
};

// ---- the table ---------------------------------------------------------------------------------------

export interface LawRow { law: string; severity: string; verdict: string; value: string; band: string; reason: string; detail: string; scope: string }
export interface UnitLawRow { unit: string; law: string; value: string; units: string; tolerance: string; outcome: string }
export interface RecordedRun {
  exit: number; laws: LawRow[]; lawUnits: UnitLawRow[]; error: string | null; massClosurePercent: number | null;
  certificate: string | null; tmMin: number | null; certificateEpsilon: number | null; butanolRichKmolPerH: number | null;
  W_gen_kW?: number | null; W_isen_kW?: number | null;
}
interface Table {
  golden: Record<string, [string, string, string, number, string][]>;
  anchorCases: number;
  runs: {
    turbineEta: Record<string, RecordedRun>; turbineEtaRefused: RecordedRun; rankine: RecordedRun;
    hxGnielinski: RecordedRun; hxDittusBoelter: RecordedRun;
    pairScale: Record<string, RecordedRun>; liquidModel: Record<string, RecordedRun>;
    daviesAdvisory: string;
  };
}
export const TABLE = table as unknown as Table;

/** The golden row of a case (a row whose last word is not `anchor`). */
export function gold(c: keyof Table["golden"], kind: string, name: string, key: string): number | null {
  const r = TABLE.golden[c]?.find((x) => x[0] === kind && x[1] === name && x[2] === key && x[4] !== "anchor");
  return r ? r[3] : null;
}
/** The `anchor` row of a case. */
export function anchorRow(c: keyof Table["golden"], kind: string, name: string, key: string): number | null {
  const r = TABLE.golden[c]?.find((x) => x[0] === kind && x[1] === name && x[2] === key && x[4] === "anchor");
  return r ? r[3] : null;
}
export const anchorRowsOf = (c: keyof Table["golden"]): [string, string, string, number][] =>
  (TABLE.golden[c] ?? []).filter((x) => x[4] === "anchor").map((x) => [x[0], x[1], x[2], x[3]]);

/** The summary of a LIVE run, read from the file the engine wrote (reports/laws/summary.csv). */
export function lawRowsOf(r: RunResult | null | undefined): LawRow[] | null {
  const files = r?.csvFiles;
  if (!files) return null;
  const k = Object.keys(files).find((x) => x === "laws/summary.csv" || x.endsWith("/laws/summary.csv"));
  if (k === undefined) return null;
  const lines = files[k]!.split(/\r?\n/).filter((l) => l.trim() !== "");
  const head = splitCsv(lines[0]!);
  return lines.slice(1).map((l) => {
    const c = splitCsv(l); const o: Record<string, string> = {};
    head.forEach((h, i) => { o[h] = c[i] ?? ""; });
    return { law: o.law ?? "", severity: o.severity ?? "", verdict: o.verdict ?? "", value: o.value ?? "", band: o.band ?? "", reason: o.reason ?? "", detail: o.detail ?? "", scope: o.scope ?? "" };
  });
}
function splitCsv(line: string): string[] {
  const out: string[] = []; let cur = ""; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur); return out;
}
export const lawOf = (rows: readonly LawRow[] | null | undefined, law: string): LawRow | null => rows?.find((r) => r.law === law) ?? null;

// ---- step 4: an assumed efficiency ------------------------------------------------------------------

export const ETA_LADDER = ["0.60", "0.70", "0.85", "1.00"] as const;
export const ETA_CASE = "0.85";
export const ETA_GUESS = "0.70";
export interface EtaRow { eta: string; W: number | null; allHold: boolean; laws: LawRow[] }
export function etaRows(): EtaRow[] {
  return ETA_LADDER.map((e) => {
    const r = TABLE.runs.turbineEta[e]!;
    return { eta: e, W: r.W_gen_kW ?? null, laws: r.laws, allHold: r.laws.filter((l) => l.verdict !== "NOT_APPLICABLE").every((l) => l.verdict === "HOLDS") };
  });
}
export const turbineRefusal = (): RecordedRun => TABLE.runs.turbineEtaRefused;
/** ENGINE: the work of the machine at efficiency one, the ceiling logic gives (the run at eta = 1). */
export const ceilingWork = (): number | null => TABLE.runs.turbineEta["1.00"]!.W_gen_kW ?? null;
/** PAGE: relative difference of b from a, per cent. */
export const relPct = (a: number | null, b: number | null): number | null => (a === null || b === null || a === 0 ? null : 100 * (b - a) / a);
/** PAGE: the shortfall of the work of a guessed efficiency against the case's own, per cent (the row's "about 20 %"). */
export function guessShortfallPct(): number | null {
  return relPct(TABLE.runs.turbineEta[ETA_CASE]!.W_gen_kW ?? null, TABLE.runs.turbineEta[ETA_GUESS]!.W_gen_kW ?? null);
}
/** PAGE: the work at an efficiency, from the case's own run, by the proportion the machine obeys (work = eta times the reversible work). */
export const workAtEta = (eta: number): number | null => { const c = ceilingWork(); return c === null ? null : eta * c; };

// ---- step 5: a correlation -------------------------------------------------------------------------

export interface HxRow { name: string; Nu: number | null; U: number | null; Q: number | null; area: number | null; NTU: number | null; eps: number | null; Ri: number | null; Ro: number | null; Rw: number | null }
const hxRow = (c: "hxGnielinski" | "hxDittusBoelter", name: string): HxRow => ({
  name, Nu: gold(c, "kpi", "hx", "Nu_tube"), U: gold(c, "kpi", "hx", "U"), Q: gold(c, "kpi", "hx", "Q_kW"), area: gold(c, "kpi", "hx", "area"),
  NTU: gold(c, "kpi", "hx", "NTU"), eps: gold(c, "kpi", "hx", "effectiveness"),
  Ri: gold(c, "kpi", "hx", "R_inner"), Ro: gold(c, "kpi", "hx", "R_outer"), Rw: gold(c, "kpi", "hx", "R_wall"),
});
export const hxRows = (): [HxRow, HxRow] => [hxRow("hxGnielinski", "Gnielinski"), hxRow("hxDittusBoelter", "Dittus-Boelter")];
const ratio = (a: number | null, b: number | null): number | null => (a === null || b === null || a === 0 ? null : b / a);
export interface HxRatios { Nu: number | null; U: number | null; Q: number | null; attenuation: number | null; tubeShare: number | null }
/** PAGE: the three ratios (second correlation over first), the attenuation d ln Q / d ln U of the two runs, and the share of the total resistance the tube film holds in the first run. */
export function hxRatios(): HxRatios {
  const [g, d] = hxRows();
  const q = ratio(g.Q, d.Q), u = ratio(g.U, d.U);
  const tot = g.Ri !== null && g.Ro !== null && g.Rw !== null ? g.Ri + g.Ro + g.Rw : null;
  return {
    Nu: ratio(g.Nu, d.Nu), U: u, Q: q,
    attenuation: q !== null && u !== null && u !== 1 ? Math.log(q) / Math.log(u) : null,
    tubeShare: tot !== null && g.Ri !== null ? g.Ri / tot : null,
  };
}

// ---- step 7: where the band breaks -----------------------------------------------------------------

export const PAIR_SCALES = ["1.0", "0.9", "0.8", "0.7", "0.5"] as const;
export interface PairRow { scale: string; caseName: string; goldenKmolH: number | null; massClosure: number | null; tmMin: number | null; epsilon: number | null; verdict: string; boxes: string }
/** The verdict word of the engine's certificate line, read from the line (never typed). */
export function certificateWord(line: string | null): string {
  if (!line) return "";
  const m = /liquids (PROVEN STABLE|NOT CERTIFIABLE|[A-Z ]+?):/.exec(line);
  return m ? m[1]! : "";
}
export function pairRows(): PairRow[] {
  return PAIR_SCALES.map((s) => {
    const r = TABLE.runs.pairScale[s]!;
    const key = s === "1.0" ? "decanter" : ({ "0.9": "scale090", "0.8": "scale080", "0.7": "scale070", "0.5": "scale050" } as Record<string, string>)[s]!;
    const f = gold(key, "stream", "butanolRich", "F");
    return {
      scale: s, caseName: PAIR_CASES[s]!, goldenKmolH: f === null ? null : f * 3600, massClosure: r.massClosurePercent, tmMin: r.tmMin,
      epsilon: r.certificateEpsilon, verdict: certificateWord(r.certificate), boxes: (/\((\d+) boxes/.exec(r.certificate ?? "") ?? [])[1] ?? "",
    };
  });
}
export const MODEL_NAMES = ["NRTL", "UNIFAC", "ideal"] as const;
export interface ModelRow { model: string; kmolH: number | null; massClosure: number | null; verdict: string; tmMin: number | null }
export function modelRows(): ModelRow[] {
  const base = TABLE.runs.pairScale["1.0"]!;
  const rows: ModelRow[] = [{ model: "UNIQUAC, the case's cited pair", kmolH: base.butanolRichKmolPerH, massClosure: base.massClosurePercent, verdict: certificateWord(base.certificate), tmMin: base.tmMin }];
  for (const m of MODEL_NAMES) {
    const r = TABLE.runs.liquidModel[m]!;
    rows.push({ model: m, kmolH: r.butanolRichKmolPerH, massClosure: r.massClosurePercent, verdict: certificateWord(r.certificate), tmMin: r.tmMin });
  }
  return rows;
}
export const wilsonRefusal = (): string | null => TABLE.runs.liquidModel["Wilson"]?.error ?? null;
/** PAGE: the spread of the three certified products, as a share of the largest. */
export function agreementSpreadPct(): number | null {
  const v = [TABLE.runs.pairScale["1.0"]!, TABLE.runs.liquidModel["NRTL"]!, TABLE.runs.liquidModel["UNIFAC"]!].map((r) => r.butanolRichKmolPerH);
  if (v.some((x) => x === null)) return null;
  const a = v as number[]; const mx = Math.max(...a);
  return 100 * (mx - Math.min(...a)) / mx;
}
/** PAGE: the change of the product for a scale of the pair, against the cited pair, per cent. */
export const productChangePct = (scale: string): number | null =>
  relPct(TABLE.runs.pairScale["1.0"]!.butanolRichKmolPerH, TABLE.runs.pairScale[scale]!.butanolRichKmolPerH);
/** PAGE: the change of the pair's strength for a scale, per cent. */
export const scaleChangePct = (scale: string): number => 100 * (Number(scale) - 1);

// ---- step 10: what only a measurement gives --------------------------------------------------------

export interface AnchorLine { what: string; engine: number | null; anchor: number | null; diffPct: number | null }
const line = (what: string, engine: number | null, anchor: number | null): AnchorLine => ({ what, engine, anchor, diffPct: relPct(anchor, engine) });
/** The steam cycle's three anchor rows: a hand calculation with the steam tables. */
export function handAnchors(): AnchorLine[] {
  return [
    line("turbine work, kW", gold("rankine", "kpi", "steamTurbine", "W_gen_kW"), anchorRow("rankine", "kpi", "steamTurbine", "W_gen_kW")),
    line("exhaust vapor fraction", gold("rankine", "stream", "wetExhaust", "vf"), anchorRow("rankine", "stream", "wetExhaust", "vf")),
    line("condenser duty, kW", gold("rankine", "kpi", "condenser", "Q_kW"), anchorRow("rankine", "kpi", "condenser", "Q_kW")),
  ];
}
/** The butane splitter's two key purities against the plant's: the measurement. */
export function plantAnchors(): AnchorLine[] {
  return [
    line("i-butane in the distillate", gold("splitter", "kpi", "splitter", "x_D_LK"), anchorRow("splitter", "stream", "distillate", "isoButane")),
    line("n-butane in the bottoms", gold("splitter", "kpi", "splitter", "x_B_HK"), anchorRow("splitter", "stream", "bottoms", "nButane")),
  ];
}
export const anchoredCases = (): number => TABLE.anchorCases;

// ---- step 8: where the band breaks, near the critical point -----------------------------------------

export const EOS_MODELS = [{ id: "srk", label: "SRK" }, { id: "pr", label: "Peng-Robinson" }, { id: "pcsaft", label: "PC-SAFT" }] as const;
export interface EosRow { label: string; v450: number | null; v650: number | null; v650second: number | null; roots650: number; dev450: number | null; dev650: number | null; dev650second: number | null }
const eg = (k: string, key: string): number | null => gold("eosLadder", "diag", k, key);
/** ENGINE: the molar mass of water the run printed, kg/kmol (key `MW` of the property bench). */
export const eosMolarMass = (): number | null => eg("water_450K_1bar_srk", "MW");
/** PAGE: the density M/v of an equation of state against the reference density, in per cent. */
function densityDeviation(v: number | null, rho: number | null): number | null {
  const M = eosMolarMass();
  return v === null || rho === null || M === null ? null : 100 * (M / 1000 / v / rho - 1);
}
export function eosRows(): EosRow[] {
  const ref = eosReference();
  return EOS_MODELS.map((m) => {
    const second = eg(`water_650K_230bar_${m.id}`, "v_molar_liq");
    const v450 = eg(`water_450K_1bar_${m.id}`, "v_molar"), v650 = eg(`water_650K_230bar_${m.id}`, "v_molar");
    return { label: m.label, v450, v650, v650second: second, roots650: second === null ? 1 : 2,
      dev450: densityDeviation(v450, ref.rho450), dev650: densityDeviation(v650, ref.rho650), dev650second: densityDeviation(second, ref.rho650) };
  });
}
/** PAGE: the largest volume over the smallest among the three equations. */
export function eosSpread(which: "v450" | "v650"): number | null {
  const v = eosRows().map((r) => r[which]);
  if (v.some((x) => x === null)) return null;
  const a = v as number[]; return Math.max(...a) / Math.min(...a);
}
export interface EosReference { rho450: number | null; roots450: number | null; rho650: number | null; roots650: number | null }
export const eosReference = (): EosReference => ({
  rho450: eg("water_450K_1bar_ref", "rho"), roots450: eg("water_450K_1bar_ref", "nRoots"),
  rho650: eg("water_650K_230bar_ref", "rho"), roots650: eg("water_650K_230bar_ref", "nRoots"),
});

// ---- step 9: where the band breaks, an electrolyte outside its range --------------------------------

export const DAVIES_MOLALITIES = ["0p05", "0p1", "0p25", "0p5", "1p0", "2p0", "4p0", "6p0"] as const;
export interface DaviesRow { m: string; I: number | null; davies: number | null; hmw: number | null; ratio: number | null }
export function daviesRows(): DaviesRow[] {
  return DAVIES_MOLALITIES.map((m) => {
    const d = gold("davies", "diag", `davies_m${m}`, "gamma_Na"), h = gold("davies", "diag", `hmw_m${m}`, "gamma_Na");
    return { m: m.replace("p", "."), I: gold("davies", "diag", `davies_m${m}`, "I"), davies: d, hmw: h, ratio: d === null || h === null || h === 0 ? null : d / h };
  });
}
export interface HamerWu { aadPct: number | null; nMeasured: number | null; gamma1m: number | null }
/** ENGINE: Pitzer-HMW against the measured mean activity coefficients of Hamer and Wu (a model held to measurements). */
export const hamerWu = (): HamerWu => ({ aadPct: gold("hamerWu", "diag", "gamma_nacl", "gamma_AAD_pct"), nMeasured: gold("hamerWu", "diag", "gamma_nacl", "gamma_nMeas"), gamma1m: gold("hamerWu", "diag", "gamma_nacl", "gamma_pm_1m") });
export const daviesAdvisory = (): string => TABLE.runs.daviesAdvisory;

// ---- the open problems: worked solutions, the page's arithmetic on the rows above -------------------

export interface ProblemSolution { lines: string[]; error: string }
const f3 = (v: number | null): string => (v === null ? "\u2014" : String(Number(v.toPrecision(3))));
export function problemSolutions(): Record<number, ProblemSolution> {
  const c = ceilingWork(), w92 = workAtEta(0.92);
  const rows = pairRows(); const p = (s: string) => rows.find((r) => r.scale === s)!;
  const d4 = daviesRows().find((r) => r.m === "4.0")!;
  return {
    1: { lines: [
      `The work of the machine at the quoted efficiency is the efficiency times the work at efficiency one: 0.92 x ${f3(c)} kW = ${f3(w92)} kW.`,
      "The second law refutes an efficiency above one, and the engine stops the run on it at the input; every value from just above zero to one passes the second law, the energy balance and the exergy balance.",
      "So the laws cannot refute 0.92: only a test of this machine at its own conditions can confirm or reject it.",
    ], error: "Reading HOLDS in the laws file as agreement with the vendor: the verdicts hold for any efficiency between the bounds." },
    2: { lines: [
      `The product with the cited pair is ${f3(p("1.0").goldenKmolH)} kmol/h; a window of 10 % around 40 kmol/h is 36 to 44 kmol/h.`,
      `A pair one tenth weaker gives ${f3(p("0.9").goldenKmolH)} kmol/h, outside the window: the product moves ${f3(productChangePct("0.9"))} % for a tenth of the pair.`,
      "So the strength of the pair must be known better than a tenth, and the three agreeing sources of step 7 are the first evidence; only a measured tie line settles it.",
    ], error: "Asking how uncertain the pair is before asking how much of the product it controls: the decanter amplifies the pair's uncertainty here." },
    3: { lines: [
      `At 4 mol/kg of NaCl the simple law gives a mean ion coefficient of ${f3(d4.davies)} and the Pitzer model, held to the measurements of Hamer and Wu, ${f3(d4.hmw)}: a ratio of ${f3(d4.ratio)} (page).`,
      "The run still closes its charge and its mass, and the engine's own advisory says the activity is indicative beyond an ionic strength of about one half.",
      "What to do: change the activity model to Pitzer-HMW for the brine; the closures were never the question.",
    ], error: "Trusting a run that closes: the closure holds for the wrong activity as it holds for the right one." },
  };
}
