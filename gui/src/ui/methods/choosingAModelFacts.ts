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
  choosingAModelFacts -- what the chapter "Choosing a model" shows, read from
  generated files only: choosingAModelTable.json (the golden rows of sixteen
  cases and two refusal sentences of the source), modelAppetite.json (record
  counts per model family), modelCost.json (instruction-count ratios to NRTL),
  and, through their own readers, the numbers two neighbour chapters already
  show (the packing correlations, the Klemola column).

  NO PROPERTY IS EVALUATED HERE.  A row is a number the engine printed (a golden
  row), a count of the catalogue, a ratio of instruction counts, or the page's
  declared arithmetic on those (a ratio, a difference, a percentage of two engine
  numbers).  Each row says which (by: engine | catalogue | page).  A density is
  never converted to another basis: the engine's molar volumes stand beside the
  reference density (kg/m3) with no percentage until the engine prints a molar mass.
\*---------------------------------------------------------------------------*/

import TABLE from "./choosingAModelTable.json";
import APPETITE from "./modelAppetite.json";
import COST from "./modelCost.json";
import { FIT_RULE } from "./databaseToParametersFit.js";
import { diag as packingDiag } from "./packingCorrelationsFacts.js";
import { SHORTCUT_REFUSAL, anchor as plantAnchor, gold as columnGold } from "./columnCaseStudyFacts.js";

type GoldenRow = readonly [string, string, string, number];
interface Table { cases: Record<string, string>; golden: Record<string, readonly GoldenRow[]>; refusals: Record<"pcsaft" | "wilson", { source: string; text: string }> }
export const MODEL_TABLE: Table = TABLE as unknown as Table;
export type CaseKey = "eos1" | "eos2" | "olef1" | "olef3" | "olef4" | "vle" | "cosmo" | "davies" | "dortmund"
  | "vlle01" | "vlle13" | "vlle14" | "vlle15" | "vlle16" | "hx1" | "hx2";

export interface Row { what: string; value: number | null; unit: string; by: "engine" | "catalogue" | "page"; of: string }
const eng = (what: string, value: number | null, unit: string, of: string): Row => ({ what, value, unit, by: "engine", of });
const cat = (what: string, value: number | null, unit: string, of: string): Row => ({ what, value, unit, by: "catalogue", of });
const pg = (what: string, value: number | null, unit: string, of: string): Row => ({ what, value, unit, by: "page", of });
const ratio = (a: number | null, b: number | null): number | null => (a === null || b === null || b === 0 ? null : a / b);
const short = (c: CaseKey): string => MODEL_TABLE.cases[c]!.split("/").pop()!;

/** ENGINE: a golden row of one of the sixteen cases, by kind, name and key. */
export function g(c: CaseKey, kind: string, name: string, key: string): number | null {
  const r = MODEL_TABLE.golden[c]!.find((x) => x[0] === kind && x[1] === name && x[2] === key);
  return r ? r[3] : null;
}

// ---- step 2: what each family asks and what the catalogue holds -----------------------------

export const COMPONENTS: number = APPETITE.components;
export const POSSIBLE_PAIRS: number = APPETITE.possiblePairs;
const PC = APPETITE.perComponent, PR = APPETITE.pairRecords as Record<string, number>;
export interface Appetite { id: string; family: string; asks: string; perComponent: number | null; perPair: number | null; pairsAsk: string }
/** CATALOGUE: counted by bin/curate/model_appetite.py; the `asks` wording is the model's own definition (page). */
export const APPETITE_ROWS: readonly Appetite[] = [
  { id: "cubic", family: "cubic (SRK, Peng-Robinson)", asks: "T_c, P_c, acentric factor", perComponent: PC.withCriticalSet, perPair: (PR.SRK ?? 0) + (PR.PengRobinson ?? 0), pairsAsk: "k_ij, optional" },
  { id: "lkp", family: "Lee-Kesler-Plocker", asks: "T_c, P_c, acentric factor", perComponent: PC.withCriticalSet, perPair: PR.LKP ?? 0, pairsAsk: "k_ij" },
  { id: "pcsaft", family: "PC-SAFT", asks: "segment number, segment diameter, dispersion energy (two more if associating)", perComponent: PC.withPcSaft, perPair: PR.PCSAFT ?? 0, pairsAsk: "k_ij, optional" },
  { id: "wilson", family: "Wilson", asks: "nothing per molecule", perComponent: null, perPair: PR.Wilson ?? 0, pairsAsk: "two energies per pair" },
  { id: "nrtl", family: "NRTL", asks: "nothing per molecule", perComponent: null, perPair: PR.NRTL ?? 0, pairsAsk: "two energies per pair, alpha held" },
  { id: "uniquac", family: "UNIQUAC", asks: "a volume r and an area q", perComponent: PC.withUniquacRQ, perPair: PR.UNIQUAC ?? 0, pairsAsk: "two energies per pair" },
  { id: "unifac", family: "UNIFAC", asks: "the groups of the molecule", perComponent: PC.withUnifacGroups, perPair: null, pairsAsk: "none: a table of group pairs" },
  { id: "dortmund", family: "UNIFAC (Dortmund)", asks: "the groups of the molecule", perComponent: PC.withUnifacDortmundGroups, perPair: null, pairsAsk: "none: a table of group pairs" },
  { id: "cosmo", family: "COSMO-SAC", asks: "one sigma profile", perComponent: PC.withCosmoDeclared, perPair: null, pairsAsk: "none" },
  { id: "pitzer", family: "Pitzer", asks: "nothing per molecule", perComponent: null, perPair: PR.PitzerIonPairs ?? 0, pairsAsk: "parameters per ion pair" },
  { id: "enrtl", family: "electrolyte NRTL", asks: "nothing per molecule", perComponent: null, perPair: PR.eNRTL ?? 0, pairsAsk: "parameters per ion pair" },
];
/** PAGE: the family that holds the fewest component records (among those that ask something per molecule). */
export function fewestComponentRecords(): Appetite {
  return APPETITE_ROWS.filter((a) => a.perComponent !== null).reduce((m, a) => (a.perComponent! < m.perComponent! ? a : m));
}
/** PAGE: the share, in per cent, of the possible pairs of the catalogue that a family holds. */
export const pairShare = (n: number): number => (n / POSSIBLE_PAIRS) * 100;
export const PCSAFT_COMPONENTS: readonly string[] = APPETITE.pcsaftComponents;
/** The refusal of the source, with the component filled in by the page. */
export const pcsaftRefusal = (component: string): string => MODEL_TABLE.refusals.pcsaft.text.replace("<component>", component);
export const wilsonRefusal = (pair: string): string => MODEL_TABLE.refusals.wilson.text.replace("<who>", "<operation>").replace("<pair>", pair);

// ---- step 3: parameters of the system against parameters of the molecule ---------------------

export const VLE_SET = "etoh_water_1atm";
export interface AadRow { id: string; label: string; asked: number; askedText: string; dT: number | null; dY: number | null }
const aad = (op: string, p: "T_bubble" | "y_eq_ethanol"): number | null => g("vle", "aad", VLE_SET, `txy_${op}.${p}.aadAbs`);
/** ENGINE: AAD of the twelve measured points, bubble temperature (K) and vapour mole fraction of ethanol. */
export const AAD_ROWS: readonly AadRow[] = [
  { id: "ideal", label: "ideal liquid", asked: 0, askedText: "none", dT: aad("ideal", "T_bubble"), dY: aad("ideal", "y_eq_ethanol") },
  { id: "unifac", label: "UNIFAC", asked: 0, askedText: "none (groups)", dT: aad("unifac", "T_bubble"), dY: aad("unifac", "y_eq_ethanol") },
  { id: "wilson", label: "Wilson", asked: 2, askedText: "two energies of this pair", dT: aad("wilson", "T_bubble"), dY: aad("wilson", "y_eq_ethanol") },
  { id: "nrtl", label: "NRTL", asked: 2, askedText: `two energies of this pair, alpha held at ${FIT_RULE.alpha.toFixed(2)}`, dT: aad("nrtl", "T_bubble"), dY: aad("nrtl", "y_eq_ethanol") },
];
/** ENGINE: the COSMO-SAC score on ITS OWN data set (eleven bubble temperatures of the same pair at the same pressure). */
export const COSMO_AAD_K: number | null = g("cosmo", "diag", "cosmo_score", "aad");
/** PAGE: the order of the four models by AAD, best first, for one property. */
export function orderBy(p: "dT" | "dY"): string[] {
  return [...AAD_ROWS].filter((r) => r[p] !== null).sort((a, b) => a[p]! - b[p]!).map((r) => r.id);
}
export const NRTL_ALPHA: number = FIT_RULE.alpha;

// ---- step 4: what one parameter buys --------------------------------------------------------

export const KIJ = {
  srkPbase: () => g("olef4", "diag", "base_srk_P", "aad_heldout_pct"), srkPfit: () => g("olef3", "diag", "kij_srk", "aad_heldout_pct"),
  prPbase: () => g("olef4", "diag", "base_pr_P", "aad_heldout_pct"), prPfit: () => g("olef3", "diag", "kij_pr", "aad_heldout_pct"),
  srkAbase: () => g("olef4", "diag", "base_srk_alpha", "aad_heldout_pct"), srkAfit: () => g("olef3", "diag", "kij_srk_alpha", "aad_heldout_pct"),
  prAbase: () => g("olef4", "diag", "base_pr_alpha", "aad_heldout_pct"),
  heldOut: () => g("olef3", "diag", "kij_srk", "n_heldout"), points: () => g("olef3", "diag", "kij_srk", "n_data"),
};
/** PAGE: how many times smaller the held-out deviation of the relative volatility becomes with the fitted k_ij. */
export const kijFactorAlpha = (): number | null => ratio(KIJ.srkAbase(), KIJ.srkAfit());
/** PAGE: the held-out pressure deviation bought by fitting k_ij to the pressure (percentage points). */
export const kijBoughtOnPressure = (): number | null => (KIJ.srkPbase() === null || KIJ.srkPfit() === null ? null : KIJ.srkPbase()! - KIJ.srkPfit()!);
/** ENGINE: the seven isotherms of the k_ij = 0 run: the smallest and the largest bubble-pressure AAD per cubic, in per cent. */
export function isothermRange(model: "srk" | "pr"): { min: number; max: number } {
  const v = MODEL_TABLE.golden.olef1!.filter((r) => r[2].startsWith(`pxy_${model}_`)).map((r) => r[3]);
  return { min: Math.min(...v), max: Math.max(...v) };
}

// ---- step 7: cost of calculation (instruction counts, never seconds) ------------------------

export const COST_MODELS = COST.models as Record<string, { ratio_to_NRTL: number; Ir_per_point: number; case: string }>;
export const COST_ORDER: readonly string[] = ["ideal", "Wilson", "NRTL", "UNIFAC", "COSMOSAC"];
export const costRatio = (m: string): number | null => COST_MODELS[m]?.ratio_to_NRTL ?? null;
export const COST_NOT_MEASURED: string = (COST.notMeasured as Record<string, string>).PCSAFT_associating ?? "";
export const COST_TOOL: string = COST.tool;
/** PAGE: the number of powers of ten between the dearest and the cheapest measured model. */
export const costDecades = (): number => Math.log10(Math.max(...COST_ORDER.map((m) => costRatio(m) ?? 0)) / Math.min(...COST_ORDER.map((m) => costRatio(m) ?? Infinity)));

// ---- step 8: the range of the data against the range of use (Davies against Pitzer-HMW) -----

export const DAVIES_MOLALITIES: readonly number[] = [0.05, 0.5, 1, 2, 4, 6];
const mname = (m: number): string => (Number.isInteger(m) ? `m${m}p0` : `m${String(m).replace(".", "p")}`);
export const daviesGamma = (m: number): number | null => g("davies", "diag", `davies_${mname(m)}`, "gamma_Na");
export const pitzerGamma = (m: number): number | null => g("davies", "diag", `hmw_${mname(m)}`, "gamma_Na");
/** PAGE: the ratio of the two laws' coefficients at one molality; the second is the reference, not a measurement. */
export const daviesOverPitzer = (m: number): number | null => ratio(daviesGamma(m), pitzerGamma(m));
/** PAGE: the first listed molality at which the parameter-free law departs from the reference by more than ten per cent. */
export function firstBeyondTenPercent(): number | null {
  for (const m of DAVIES_MOLALITIES) { const r = daviesOverPitzer(m); if (r !== null && Math.abs(r - 1) > 0.1) return m; }
  return null;
}

// ---- step 9: equipment correlations are models too (read through the neighbours' readers) ----

export const packingAreaAad = (law: "rbf" | "tsai"): number | null => packingDiag("valenz", law === "rbf" ? "valenz_RBF" : "valenz_Tsai", "aad_ae");
export const packingFilmHidden = (): number | null => {
  const ka = packingDiag("valenz", "valenz_RBF", "meanDev_kLa"), ae = packingDiag("valenz", "valenz_RBF", "meanDev_ae");
  return ka === null || ae === null ? null : ((1 + ka / 100) / (1 + ae / 100) - 1) * 100;
};
export const columnProducts = () => ({
  engineLK: columnGold("measured", "kpi", "splitter", "x_D_LK"), plantLK: plantAnchor("distillate", "isoButane"),
});
export const SHORTCUT_STOP: string = SHORTCUT_REFUSAL;

// ---- steps 5-6 (K2): equations of state against the reference equation ------------------------

export const STATES = [
  { id: "ch4_300K_10bar", label: "methane gas, 300 K, 10 bar", fluid: "CH4", root: "v_molar" },
  { id: "ch4_195K_50bar", label: "methane, 195 K, 50 bar (dense, above T_c)", fluid: "CH4", root: "v_molar" },
  { id: "ch4_120K_10bar", label: "methane liquid, 120 K, 10 bar", fluid: "CH4", root: "v_molar_liq" },
  { id: "water_450K_1bar", label: "water vapour, 450 K, 1 bar", fluid: "water", root: "v_molar" },
  { id: "water_298K_1bar", label: "water liquid, 298.15 K, 1 bar", fluid: "water", root: "v_molar_liq" },
  { id: "water_600K_150bar", label: "water liquid, 600 K, 150 bar", fluid: "water", root: "v_molar_liq" },
  { id: "water_650K_230bar", label: "water, 650 K, 230 bar", fluid: "water", root: "v_molar" },
] as const;
export const CO2_STATES = [
  { id: "co2_310K_10bar", label: "CO2 gas, 310 K, 10 bar", root: "v_molar" },
  { id: "co2_310K_80bar", label: "CO2, 310 K, 80 bar (near the critical point)", root: "v_molar" },
  { id: "co2_280K_60bar", label: "CO2 liquid, 280 K, 60 bar", root: "v_molar_liq" },
] as const;
export type EosId = "srk" | "pr" | "pcsaft";
/** ENGINE: the molar volume of the root the state names (m3/mol); null where the model has no parameters. */
export function volume(state: string, eos: EosId, root?: "v_molar" | "v_molar_liq"): number | null {
  const c: CaseKey = state.startsWith("co2") ? "eos2" : "eos1";
  const r = root ?? ([...STATES, ...CO2_STATES].find((s) => s.id === state)!.root);
  return g(c, "diag", `${state}_${eos}`, r);
}
export const referenceDensity = (state: string): number | null => g(state.startsWith("co2") ? "eos2" : "eos1", "diag", `${state}_ref`, "rho");
export const referenceRoots = (state: string): number | null => g(state.startsWith("co2") ? "eos2" : "eos1", "diag", `${state}_ref`, "nRoots");
export const compressibility = (state: string, eos: EosId): number | null => g(state.startsWith("co2") ? "eos2" : "eos1", "diag", `${state}_${eos}`, "Z");
/** PAGE: how many roots the equation of state answered with at a state (the second is `v_molar_liq`). */
export function rootCount(state: string, eos: EosId): number {
  const c: CaseKey = state.startsWith("co2") ? "eos2" : "eos1";
  return ["v_molar", "v_molar_liq"].filter((k) => g(c, "diag", `${state}_${eos}`, k) !== null).length;
}
/** PAGE: the ratio of two equations' liquid molar volumes at one state (one basis, no molar mass). */
export const liquidVolumeRatio = (state: string, a: EosId, b: EosId): number | null => ratio(volume(state, a, "v_molar_liq"), volume(state, b, "v_molar_liq"));
/** PAGE: the ratio of the two roots of one equation. */
export const rootSpread = (state: string, eos: EosId): number | null => ratio(volume(state, eos, "v_molar"), volume(state, eos, "v_molar_liq"));
/** PAGE: the distance of Z from one, the low-pressure limit every equation was built to keep. */
export const awayFromIdeal = (state: string, eos: EosId): number | null => { const z = compressibility(state, eos); return z === null ? null : Math.abs(1 - z); };

// ---- step 5b: two UNIFAC forms on the same molecules -------------------------------------------

export const BUTANOL_WORDS: Readonly<Record<string, string>> = { nButanol: "1-butanol", "2Butanol": "2-butanol", "2Methyl1Propanol": "2-methyl-1-propanol", "2Methyl2Propanol": "2-methyl-2-propanol" };
export const BUTANOLS = ["nButanol", "2Butanol", "2Methyl1Propanol", "2Methyl2Propanol"] as const;
export const unifacGamma = (iso: string, form: "unifac" | "dortmund", T = "25C"): number | null => g("dortmund", "diag", `${form}_${T}`, `gamma_${iso}`);

// ---- step 10 (K2): the decision sets the complexity ------------------------------------------

export const SCALES: readonly { scale: number; id: CaseKey }[] = [{ scale: 1, id: "vlle01" }, { scale: 0.9, id: "vlle13" }, { scale: 0.8, id: "vlle14" }, { scale: 0.7, id: "vlle15" }, { scale: 0.5, id: "vlle16" }];
const LIQ = (id: string): string => STATES.find((s) => s.id === id)?.label ?? id;
const EOS_WORD = { srk: "SRK", pr: "Peng-Robinson", pcsaft: "PC-SAFT" } as const;
/** ENGINE: the butanol-rich stream of the decanter in kmol/h (page conversion of kmol/s). */
export const butanolRichKmolH = (id: CaseKey): number | null => { const v = g(id, "stream", "butanolRich", "F"); return v === null ? null : v * 3600; };
export const exchanger = (id: "hx1" | "hx2"): { Nu: number | null; Q: number | null } => ({ Nu: g(id, "kpi", "hx", "Nu_tube"), Q: g(id, "kpi", "hx", "Q_kW") });
/** PAGE: the relative difference, in per cent, of the second correlation from the first. */
export const relDiff = (a: number | null, b: number | null): number | null => (a === null || b === null || a === 0 ? null : ((b - a) / a) * 100);
/** PAGE: how many of the five decanter runs put the butanol-rich phase at zero (the second liquid gone). */
export const decisionMoves = (): { first: number | null; last: number | null } => ({ first: butanolRichKmolH("vlle01"), last: butanolRichKmolH("vlle16") });

// ---- step rows ------------------------------------------------------------------------------

export function stepRows(n: number): Row[] {
  const v = "compare_vle_etoh_water", c3 = "cosmoSAC03";
  switch (n) {
    case 2: return [
      ...APPETITE_ROWS.filter((a) => a.perComponent !== null).map((a) => cat(`${a.family}: component records that hold what it asks`, a.perComponent, `of ${COMPONENTS}`, "data/standards")),
      ...APPETITE_ROWS.filter((a) => a.perPair !== null && a.perPair >= 0).map((a) => cat(`${a.family}: pair records`, a.perPair, "records", "data/standards")),
      cat("pairs that 660 components can form", POSSIBLE_PAIRS, "pairs", "page: n(n-1)/2"),
      pg("NRTL pair records as a share of the possible pairs", pairShare(PR.NRTL ?? 0), "%", "NRTL records over possible pairs"),
    ];
    case 3: return [
      ...AAD_ROWS.flatMap((r) => [eng(`${r.label}: bubble temperature, ${r.askedText}`, r.dT, "K", v), eng(`${r.label}: vapour mole fraction of ethanol`, r.dY, "mol/mol", v)]),
      eng("COSMO-SAC: bubble temperature, no pair parameter, ITS OWN eleven points", COSMO_AAD_K, "K", c3),
    ];
    case 4: return [
      eng("SRK, k_ij = 0: bubble pressure, held-out points", KIJ.srkPbase(), "%", "olefins04"),
      eng("SRK, k_ij fitted to the pressure: bubble pressure, the same points", KIJ.srkPfit(), "%", "olefins03"),
      pg("deviation bought by that parameter", kijBoughtOnPressure(), "percentage points", "olefins04 less olefins03"),
      eng("SRK, k_ij = 0: relative volatility, held-out points", KIJ.srkAbase(), "%", "olefins04"),
      eng("SRK, k_ij fitted to the relative volatility: the same points", KIJ.srkAfit(), "%", "olefins03"),
      pg("factor by which that parameter shrinks the relative-volatility deviation", kijFactorAlpha(), "-", "olefins04 over olefins03"),
      eng("Peng-Robinson, k_ij = 0: bubble pressure", KIJ.prPbase(), "%", "olefins04"),
      eng("Peng-Robinson, k_ij fitted to the pressure", KIJ.prPfit(), "%", "olefins03"),
      eng("held-out points", KIJ.heldOut(), "-", "olefins03"),
      eng("points in all", KIJ.points(), "-", "olefins03"),
      eng("SRK, k_ij = 0: smallest bubble-pressure AAD over the seven isotherms", isothermRange("srk").min, "%", "olefins01"),
      eng("SRK, k_ij = 0: largest bubble-pressure AAD over the seven isotherms", isothermRange("srk").max, "%", "olefins01"),
    ];
    case 7: return [
      ...COST_ORDER.map((m) => pg(`${m}: instructions per evaluation, ratio to NRTL`, costRatio(m), "-", COST_MODELS[m]?.case.split("/").pop() ?? "")),
      pg("powers of ten between the dearest and the cheapest", costDecades(), "decades", "page: log10 of the largest ratio over the smallest"),
    ];
    case 8: return DAVIES_MOLALITIES.flatMap((m) => [
      eng(`${m} mol/kg: gamma_Na, Davies`, daviesGamma(m), "-", "davies01_band_edge"),
      eng(`${m} mol/kg: gamma_Na, Pitzer-HMW`, pitzerGamma(m), "-", "davies01_band_edge"),
      pg(`${m} mol/kg: Davies over Pitzer-HMW`, daviesOverPitzer(m), "-", "ratio of the two rows"),
    ]);
    case 9: return [
      eng("packing: effective area, Rocha-Bravo-Fair, against the first laboratory", packingAreaAad("rbf"), "%", "packingAnchor01"),
      eng("packing: effective area, Tsai, against the same points", packingAreaAad("tsai"), "%", "packingAnchor01"),
      pg("packing: film error hidden in k_L a by the area error", packingFilmHidden(), "%", "packingAnchor01"),
      eng("column: i-butane in the distillate, stage by stage", columnProducts().engineLK, "mol/mol", "column14"),
      eng("column: the plant's value", columnProducts().plantLK, "mol/mol", "column14, anchor row"),
    ];
    case 5: return [
      ...["water_450K_1bar"].flatMap((s) => (["srk", "pr", "pcsaft"] as const).map((e) => pg(`${LIQ(s)}: compressibility factor away from one, ${EOS_WORD[e]}`, awayFromIdeal(s, e), "-", "eosLadder01"))),
      ...(["water_298K_1bar", "water_600K_150bar", "ch4_120K_10bar"] as const).flatMap((s) => [
        pg(`${LIQ(s)}: molar volume, Peng-Robinson over SRK`, liquidVolumeRatio(s, "pr", "srk"), "-", "eosLadder01"),
        pg(`${LIQ(s)}: molar volume, PC-SAFT over SRK`, liquidVolumeRatio(s, "pcsaft", "srk"), "-", "eosLadder01"),
        eng(`${LIQ(s)}: reference density`, referenceDensity(s), "kg/m3", "eosLadder01"),
      ]),
      pg("CO2 liquid, 280 K, 60 bar: molar volume, Peng-Robinson over SRK", liquidVolumeRatio("co2_280K_60bar", "pr", "srk"), "-", "eosLadder02"),
      eng("CO2 liquid, 280 K, 60 bar: reference density", referenceDensity("co2_280K_60bar"), "kg/m3", "eosLadder02"),
    ];
    case 6: return [
      eng("water 650 K 230 bar: roots of the reference equation", referenceRoots("water_650K_230bar"), "-", "eosLadder01"),
      pg("water 650 K 230 bar: roots of SRK", rootCount("water_650K_230bar", "srk"), "-", "eosLadder01"),
      pg("water 650 K 230 bar: roots of Peng-Robinson", rootCount("water_650K_230bar", "pr"), "-", "eosLadder01"),
      pg("water 650 K 230 bar: roots of PC-SAFT", rootCount("water_650K_230bar", "pcsaft"), "-", "eosLadder01"),
      eng("water 650 K 230 bar: PC-SAFT vapour-like root", volume("water_650K_230bar", "pcsaft", "v_molar"), "m3/mol", "eosLadder01"),
      eng("water 650 K 230 bar: PC-SAFT liquid-like root", volume("water_650K_230bar", "pcsaft", "v_molar_liq"), "m3/mol", "eosLadder01"),
      pg("water 650 K 230 bar: the two PC-SAFT roots, ratio", rootSpread("water_650K_230bar", "pcsaft"), "-", "eosLadder01"),
      eng("water 650 K 230 bar: reference density", referenceDensity("water_650K_230bar"), "kg/m3", "eosLadder01"),
    ];
    case 10: return [
      eng("exchanger, tube side Gnielinski: Nu", exchanger("hx1").Nu, "-", "hxWorkflow2"),
      eng("exchanger, tube side Dittus-Boelter: Nu", exchanger("hx2").Nu, "-", "hxWorkflow2b"),
      pg("Nu: second over first, relative difference", relDiff(exchanger("hx1").Nu, exchanger("hx2").Nu), "%", "page"),
      eng("exchanger, Gnielinski: duty", exchanger("hx1").Q, "kW", "hxWorkflow2"),
      eng("exchanger, Dittus-Boelter: duty", exchanger("hx2").Q, "kW", "hxWorkflow2b"),
      pg("duty: second over first, relative difference", relDiff(exchanger("hx1").Q, exchanger("hx2").Q), "%", "page"),
      ...SCALES.map((s) => eng(`decanter, pair scaled ${s.scale}: butanol-rich stream`, butanolRichKmolH(s.id), "kmol/h", short(s.id))),
    ];
    case 11: return [
      cat("component records that carry PC-SAFT parameters", APPETITE_ROWS.find((a) => a.id === "pcsaft")!.perComponent, `of ${COMPONENTS}`, "data/standards"),
      cat("pair records of the cubic equations", APPETITE_ROWS.find((a) => a.id === "cubic")!.perPair, "records", "data/standards"),
      eng("UNIFAC, no pair parameter: bubble temperature", AAD_ROWS.find((r) => r.id === "unifac")!.dT, "K", v),
      eng("COSMO-SAC, no pair parameter: bubble temperature, its own points", COSMO_AAD_K, "K", c3),
      pg("powers of ten between the dearest and the cheapest model", costDecades(), "decades", "page"),
    ];
    default: return [];
  }
}
