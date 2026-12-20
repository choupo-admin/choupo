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
  columnCaseStudyFacts -- what the chapter "One column, every decision" shows,
  read from the generated table (columnCaseStudyTable.ts) of five cases.

  NO PROPERTY IS EVALUATED HERE.  Every row is a number the engine printed (a
  golden row of the case), a number the case declares from the plant's tables,
  or the page's declared arithmetic on those: a unit conversion, a sum or
  difference of two engine numbers, a ratio, a relative difference.  Each row
  says which (by: engine | plant | page) and which case it is read from.
\*---------------------------------------------------------------------------*/

import TABLE from "./columnCaseStudyTable.json";
import PROFILE from "./columnCaseStudyProfile.json";

type GoldenRow = readonly [string, string, string, number, string];
interface Table {
  golden: Record<string, readonly GoldenRow[]>;
  operation: Record<string, readonly [number, string]>;
  plantTable2: readonly Record<string, string>[];
  plantGeometry: readonly Record<string, string>[];
  shortcutRefusal: string; activityModel: string; fugacityModel: string;
}
const T = TABLE as unknown as Table;
export const CASE_STUDY_TABLE: Table = T;

export const CS = {
  measured: "tutorials/steady/distillation/column14_klemola_c4_splitter",
  sized: "tutorials/steady/distillation/column14b_klemola_sizing",
  ideal: "tutorials/steady/distillation/column15_klemola_ideal_trays",
  shortcutRefused: "tutorials/steady/distillation/shortcut02_klemola_c4_splitter",
  shortcut: "tutorials/steady/distillation/shortcut02b_klemola_without_butenes",
} as const;
const KEY = { measured: "column14_klemola_c4_splitter", sized: "column14b_klemola_sizing", ideal: "column15_klemola_ideal_trays", shortcut: "shortcut02b_klemola_without_butenes" } as const;
export type CaseKey = keyof typeof KEY;

export interface Row { what: string; value: number | null; unit: string; by: "engine" | "plant" | "page"; of: string }

/** ENGINE: a golden row of a case (kind name key), or null. */
export function gold(c: CaseKey, kind: string, name: string, key: string): number | null {
  const r = T.golden[KEY[c]]!.find((x) => x[0] === kind && x[1] === name && x[2] === key && x[4] !== "anchor");
  return r ? r[3] : null;
}
/** PLANT (a number the case declares from the paper's tables): the operation block of the measured case. */
export function declared(key: string): number | null {
  const v = T.operation[key];
  return v ? v[0] : null;
}
/** PLANT: a cell of Table 2 (klemola1996_table2.csv), by item and column. */
export function plant2(item: string, col: "feed_wt" | "top_wt" | "bottoms_wt" | "flow_kgph" | "duty_MW"): number | null {
  const r = T.plantTable2.find((x) => x.item === item);
  const v = r ? Number(r[col]) : NaN;
  return Number.isFinite(v) && r?.[col] !== "" ? v : null;
}
/** PLANT: a row of Table 1 and the efficiency text (klemola1996_geometry_efficiency.csv). */
export function plantGeom(item: string): number | null {
  const r = T.plantGeometry.find((x) => x.item === item);
  const v = r ? Number(r.value) : NaN;
  return Number.isFinite(v) ? v : null;
}
/** PLANT: an ANCHOR row of the measured case (mole fraction of the plant's product, from Table 2). */
export function anchor(name: string, key: string): number | null {
  const r = T.golden[KEY.measured]!.find((x) => x[0] === "stream" && x[1] === name && x[2] === key && x[4] === "anchor");
  return r ? r[3] : null;
}

const H = 3600;
const mul = (v: number | null, f: number): number | null => (v === null ? null : v * f);
const sub = (a: number | null, b: number | null): number | null => (a === null || b === null ? null : a - b);
const ratio = (a: number | null, b: number | null): number | null => (a === null || b === null || b === 0 ? null : a / b);
const relPct = (a: number | null, b: number | null): number | null => (a === null || b === null || b === 0 ? null : ((a - b) / b) * 100);

const eng = (what: string, value: number | null, unit: string, of: string): Row => ({ what, value, unit, by: "engine", of });
const pl = (what: string, value: number | null, unit: string, of: string): Row => ({ what, value, unit, by: "plant", of });
const pg = (what: string, value: number | null, unit: string, of: string): Row => ({ what, value, unit, by: "page", of });

/** ENGINE: the molar flows of the measured column in kmol/h (page conversion of the engine's kmol/s). */
export const flowKmolH = (name: "feed" | "distillate" | "bottoms"): number | null => mul(gold("measured", "stream", name, "F"), H);

/** The refusal sentence of the shortcut on the full feed, as the engine prints it. */
export const SHORTCUT_REFUSAL: string = T.shortcutRefusal;
export const MODEL_ACTIVITY: string = T.activityModel;
export const MODEL_VAPOUR: string = T.fugacityModel;

/** PAGE: the shortcut's R / R_min at the plant's reflux. */
export const rOverRmin = (): number | null => ratio(gold("shortcut", "kpi", "column", "R"), gold("shortcut", "kpi", "column", "R_min"));

export function stepRows(n: number): Row[] {
  const m = "column14", s = "column14b", i = "column15", c = "shortcut02b";
  switch (n) {
    case 1: return [
      eng("feed flow", flowKmolH("feed"), "kmol/h", m),
      eng("distillate flow", flowKmolH("distillate"), "kmol/h", m),
      eng("bottoms flow", flowKmolH("bottoms"), "kmol/h", m),
      pg("distillate + bottoms - feed", sub(mul(gold("measured", "kpi", "splitter", "D"), H) !== null && mul(gold("measured", "kpi", "splitter", "B"), H) !== null ? mul(gold("measured", "kpi", "splitter", "D"), H)! + mul(gold("measured", "kpi", "splitter", "B"), H)! : null, flowKmolH("feed")), "kmol/h", m),
      eng("i-butane in the distillate", gold("measured", "kpi", "splitter", "x_D_LK"), "mol/mol", m),
      pl("i-butane in the distillate, plant (Table 2, mole basis)", anchor("distillate", "isoButane"), "mol/mol", m),
      eng("n-butane in the bottoms", gold("measured", "kpi", "splitter", "x_B_HK"), "mol/mol", m),
      pl("n-butane in the bottoms, plant (Table 2, mole basis)", anchor("bottoms", "nButane"), "mol/mol", m),
      eng("energy balance residual of the boundary", gold("measured", "boundary", "global", "residual_kW"), "kW", m),
      pl("feed rate of the plant", plant2("feed", "flow_kgph"), "kg/h", m),
      pl("distillate rate of the plant", plant2("distillate", "flow_kgph"), "kg/h", m),
      pl("bottoms rate of the plant", plant2("bottoms", "flow_kgph"), "kg/h", m),
      pg("plant distillate + bottoms - feed", sub((plant2("distillate", "flow_kgph") ?? NaN) + (plant2("bottoms", "flow_kgph") ?? NaN), plant2("feed", "flow_kgph")), "kg/h", m),
    ];
    case 2: return [
      pl("top pressure of the plant, declared on every stage", declared("P"), "kPa", m),
      eng("temperature at the top", gold("measured", "kpi", "splitter", "T_top"), "K", m),
      eng("temperature at the bottom", gold("measured", "kpi", "splitter", "T_bottom"), "K", m),
      eng("reflux temperature", gold("measured", "stream", "distillate", "T"), "K", m),
      pl("reflux temperature of the plant, declared", declared("refluxTemperature"), "degC", m),
      eng("condenser duty, condensing part", gold("sized", "kpi", "splitter", "Q_condenserCondensing_kW"), "kW", s),
      eng("condenser duty, subcooling part", gold("sized", "kpi", "splitter", "Q_condenserSubcooling_kW"), "kW", s),
      eng("subcooling of the reflux", gold("sized", "kpi", "splitter", "refluxSubcooling_K"), "K", s),
      eng("stages found unstable", gold("sized", "kpi", "splitter", "stagesUnstable"), "-", s),
    ];
    case 3: return [
      pl("stages (74 trays and the reboiler)", declared("nStages"), "-", m),
      pl("feed stage, from the top", declared("feedStage"), "-", m),
      pl("distillate rate, declared", declared("distillateRate"), "kmol/h", m),
      eng("distillate flow found", mul(gold("measured", "kpi", "splitter", "D"), H), "kmol/h", m),
      pl("reflux ratio, declared (external)", declared("refluxRatio"), "-", m),
      eng("reflux ratio found", gold("measured", "kpi", "splitter", "R"), "-", m),
      pl("Murphree efficiency of the plant, declared", declared("murphreeEfficiency"), "-", m),
      eng("reboiler duty, a result", gold("measured", "kpi", "splitter", "Q_reboiler_kW"), "kW", m),
      eng("condenser duty, a result", gold("measured", "kpi", "splitter", "Q_condenser_kW"), "kW", m),
    ];
    case 4: return [
      eng("minimum stages (Fenske)", gold("shortcut", "kpi", "column", "N_min"), "-", c),
      eng("minimum reflux ratio (Underwood)", gold("shortcut", "kpi", "column", "R_min"), "-", c),
      eng("reflux ratio of the plant, given to the shortcut", gold("shortcut", "kpi", "column", "R"), "-", c),
      pg("reflux over its minimum", rOverRmin(), "-", c),
      eng("stages at that reflux (Gilliland)", gold("shortcut", "kpi", "column", "N_theoretical"), "-", c),
      eng("feed stage (Kirkbride)", gold("shortcut", "kpi", "column", "feed_stage"), "-", c),
      eng("relative volatility of the keys", gold("shortcut", "kpi", "column", "alpha_LK_HK"), "-", c),
      pl("ideal trays of the plant's own simulation", plantGeom("idealTrays"), "-", m),
      eng("stages of the rigorous column", gold("measured", "kpi", "splitter", "nStages"), "-", m),
    ];
    case 5: return [
      eng("temperature at the top", gold("measured", "kpi", "splitter", "T_top"), "K", m),
      eng("temperature at the bottom", gold("measured", "kpi", "splitter", "T_bottom"), "K", m),
      eng("internal reflux over the pumped reflux", gold("sized", "kpi", "splitter", "refluxInternalToExternal"), "-", s),
      eng("boil-up ratio", gold("sized", "kpi", "splitter", "boilupRatio"), "-", s),
      eng("i-butane in the distillate", gold("measured", "kpi", "splitter", "x_D_LK"), "mol/mol", m),
      pl("i-butane in the distillate, plant", anchor("distillate", "isoButane"), "mol/mol", m),
      pg("i-butane in the distillate: difference from the plant", relPct(gold("measured", "kpi", "splitter", "x_D_LK"), anchor("distillate", "isoButane")), "%", m),
      eng("n-butane in the bottoms", gold("measured", "kpi", "splitter", "x_B_HK"), "mol/mol", m),
      pl("n-butane in the bottoms, plant", anchor("bottoms", "nButane"), "mol/mol", m),
      pg("n-butane in the bottoms: difference from the plant", relPct(gold("measured", "kpi", "splitter", "x_B_HK"), anchor("bottoms", "nButane")), "%", m),
      eng("i-butane in the distillate, efficiency one", gold("ideal", "kpi", "splitter", "x_D_LK"), "mol/mol", i),
      eng("reboiler duty", gold("measured", "kpi", "splitter", "Q_reboiler_kW"), "kW", m),
      pl("boiler duty of the plant, compared and not anchored", mul(plant2("boiler", "duty_MW"), 1000), "kW", m),
      pg("reboiler duty: difference from the plant", relPct(gold("measured", "kpi", "splitter", "Q_reboiler_kW"), mul(plant2("boiler", "duty_MW"), 1000)), "%", m),
    ];
    case 6: return [
      eng("reflux ratio", gold("sized", "kpi", "splitter", "R"), "-", s),
      pg("reflux over the shortcut's minimum", rOverRmin(), "-", c),
      eng("steam cost", gold("sized", "utility", "splitter", "heating.steamLP.eur_h"), "EUR/h", s),
      eng("cooling water cost", gold("sized", "utility", "splitter", "cooling.coolingWater.eur_h"), "EUR/h", s),
      eng("bare-module cost of the shell", gold("sized", "equipment", "splitter/shell", "cost.bareModule"), "EUR", s),
      eng("bare-module cost of the trays", gold("sized", "equipment", "splitter/trays", "cost.bareModule"), "EUR", s),
      eng("condenser area (its cost is EXTRAPOLATED)", gold("sized", "equipment", "splitter/condenser", "values.A"), "m2", s),
      eng("bare-module cost of the condenser, extrapolated", gold("sized", "equipment", "splitter/condenser", "cost.bareModule"), "EUR", s),
      eng("bare-module cost of the reboiler", gold("sized", "equipment", "splitter/reboiler", "cost.bareModule"), "EUR", s),
      eng("bare-module cost of the reflux drum", gold("sized", "equipment", "splitter/refluxDrum", "cost.bareModule"), "EUR", s),
      pg("sum of the five bare-module costs", sumBare(), "EUR", s),
      pl("trays of the plant", plantGeom("trayCount"), "-", s),
      eng("diameter of the built column", gold("sized", "kpi", "splitter", "diameter"), "m", s),
      pl("diameter of the plant", plantGeom("diameter"), "m", s),
      eng("largest approach to flooding", gold("sized", "kpi", "splitter", "floodApproach_max"), "-", s),
    ];
    case 7: return [
      pg("reflux over the shortcut's minimum", rOverRmin(), "-", c),
      pl("Murphree efficiency of the plant, an input of the case", declared("murphreeEfficiency"), "-", m),
      pl("overall efficiency of the plant (ideal trays over real trays)", plantGeom("overallEfficiency"), "%", m),
      pl("point efficiency of the plant", plantGeom("pointEfficiency"), "%", m),
      pg("ideal trays over real trays, plant", mul(ratio(plantGeom("idealTrays"), plantGeom("trayCount")), 100), "%", m),
      eng("i-butane in the distillate, efficiency as measured", gold("measured", "kpi", "splitter", "x_D_LK"), "mol/mol", m),
      eng("i-butane in the distillate, efficiency one", gold("ideal", "kpi", "splitter", "x_D_LK"), "mol/mol", i),
      pg("i-butane in the distillate: efficiency one against the plant", relPct(gold("ideal", "kpi", "splitter", "x_D_LK"), anchor("distillate", "isoButane")), "%", i),
      eng("n-butane in the bottoms, efficiency as measured", gold("measured", "kpi", "splitter", "x_B_HK"), "mol/mol", m),
      eng("n-butane in the bottoms, efficiency one", gold("ideal", "kpi", "splitter", "x_B_HK"), "mol/mol", i),
      pg("n-butane in the bottoms: efficiency one against the plant", relPct(gold("ideal", "kpi", "splitter", "x_B_HK"), anchor("bottoms", "nButane")), "%", i),
      eng("reboiler duty, efficiency as measured", gold("measured", "kpi", "splitter", "Q_reboiler_kW"), "kW", m),
      eng("reboiler duty, efficiency one", gold("ideal", "kpi", "splitter", "Q_reboiler_kW"), "kW", i),
      pg("reboiler duty: efficiency one against efficiency as measured", relPct(gold("ideal", "kpi", "splitter", "Q_reboiler_kW"), gold("measured", "kpi", "splitter", "Q_reboiler_kW")), "%", i),
    ];
    case 8: return [
      pl("diameter of the plant", plantGeom("diameter"), "m", s),
      eng("diameter at which the tray is rated", gold("sized", "kpi", "splitter", "diameter"), "m", s),
      eng("diameter the rectifying flows ask for", gold("sized", "kpi", "splitter", "diameter_rectifying"), "m", s),
      eng("diameter the stripping flows ask for", gold("sized", "kpi", "splitter", "diameter_stripping"), "m", s),
      eng("largest approach to flooding", gold("sized", "kpi", "splitter", "floodApproach_max"), "-", s),
      eng("mean approach to flooding", gold("sized", "kpi", "splitter", "floodApproach_mean"), "-", s),
      eng("stage of the largest approach", gold("sized", "kpi", "splitter", "floodStage"), "-", s),
      eng("largest downcomer backup", gold("sized", "kpi", "splitter", "downcomerBackup_max_mm"), "mm", s),
      eng("stages whose downcomer backup exceeds its limit", gold("sized", "kpi", "splitter", "downcomerFloodStages"), "-", s),
      eng("pressure drop of the column", gold("sized", "kpi", "splitter", "dP_column_kPa"), "kPa", s),
      eng("valves per tray (the case's transcription of Table 1)", gold("sized", "kpi", "splitter", "valvesPerTray"), "-", s),
      eng("stages with every valve fully open", gold("sized", "kpi", "splitter", "valvesFullyOpenStages"), "-", s),
      eng("stages below the closed balance point of the valves", gold("sized", "kpi", "splitter", "valvesClosedStages"), "-", s),
      pl("height of the column of the plant", plantGeom("columnHeight"), "m", s),
      eng("height of the shell the costing prices", gold("sized", "equipment", "splitter/shell", "values.H"), "m", s),
    ];
    case 9: return [
      eng("reboiler duty", gold("sized", "kpi", "splitter", "Q_reboiler_kW"), "kW", s),
      eng("condenser duty, condensing part", gold("sized", "kpi", "splitter", "Q_condenserCondensing_kW"), "kW", s),
      eng("condenser duty, subcooling part", gold("sized", "kpi", "splitter", "Q_condenserSubcooling_kW"), "kW", s),
      eng("condenser duty, total", gold("sized", "kpi", "splitter", "Q_condenser_kW"), "kW", s),
      pg("subcooling part over the total condenser duty", mul(ratio(gold("sized", "kpi", "splitter", "Q_condenserSubcooling_kW"), gold("sized", "kpi", "splitter", "Q_condenser_kW")), 100), "%", s),
      pg("reboiler duty plus condenser duty", heatSum(), "kW", s),
      eng("heat crossing the boundary, as the engine reports it", gold("sized", "boundary", "global", "Q_boundary_kW"), "kW", s),
      pl("reflux temperature of the plant, declared", declared("refluxTemperature"), "degC", m),
      eng("steam taken by the reboiler", gold("sized", "utility", "splitter", "heating.steamLP.kg_s"), "kg/s", s),
      eng("cooling water taken by the condenser", gold("sized", "utility", "splitter", "cooling.coolingWater.kg_s"), "kg/s", s),
      pl("boiler duty of the plant, compared and not anchored", mul(plant2("boiler", "duty_MW"), 1000), "kW", m),
    ];
    case 10: return [
      eng("temperature at the top", gold("measured", "kpi", "splitter", "T_top"), "K", m),
      eng("temperature at the bottom", gold("measured", "kpi", "splitter", "T_bottom"), "K", m),
      pg("temperature span of the column", sub(gold("measured", "kpi", "splitter", "T_bottom"), gold("measured", "kpi", "splitter", "T_top")), "K", m),
      eng("temperature of the feed stage (profile)", profileT(declared("feedStage")), "degC", s),
      pg("mean change of temperature per tray", ratio(sub(profileT(75), profileT(1)), 74), "K", s),
      pg("steepest change between two stages", steepest(false).dT, "K", s),
      pg("the upper stage of that pair", steepest(false).stage, "-", s),
      pg("steepest change between two stages, not counting stage 1", steepest(true).dT, "K", s),
      pg("the upper stage of that pair", steepest(true).stage, "-", s),
    ];
    case 11: return [
      eng("distillate flow", flowKmolH("distillate"), "kmol/h", m),
      eng("reflux ratio", gold("sized", "kpi", "splitter", "R"), "-", s),
      pg("vapour sent to the condenser, D (1 + R)", overheadVapour(), "kmol/h", s),
      eng("heat the condenser removes, condensing part", gold("sized", "kpi", "splitter", "Q_condenserCondensing_kW"), "kW", s),
      pl("top pressure of the plant", declared("P"), "kPa", m),
      eng("condensate flow", gold("sized", "kpi", "splitter", "Q_condensate_m3_s"), "m3/s", s),
      eng("volume of the reflux drum", gold("sized", "equipment", "splitter/refluxDrum", "values.V_R"), "m3", s),
      pg("drum volume over condensate flow", ratio(gold("sized", "equipment", "splitter/refluxDrum", "values.V_R"), gold("sized", "kpi", "splitter", "Q_condensate_m3_s")), "s", s),
      eng("residence time the drum is sized for", gold("sized", "equipment", "splitter/refluxDrum", "values.residenceTime"), "s", s),
    ];
    default: return [
      pl("stages of the column", declared("nStages"), "-", m),
      pl("feed stage, from the top", declared("feedStage"), "-", m),
      eng("feed flow", flowKmolH("feed"), "kmol/h", m),
      pl("distillate rate, declared", declared("distillateRate"), "kmol/h", m),
    ];
  }
}

/** PAGE: Q_reboiler + Q_condenser (signed), to be held equal to the engine's boundary heat. */
export function heatSum(): number | null {
  const a = gold("sized", "kpi", "splitter", "Q_reboiler_kW"), b = gold("sized", "kpi", "splitter", "Q_condenser_kW");
  return a === null || b === null ? null : a + b;
}
/** PAGE: the vapour sent to the total condenser, D (1 + R), in kmol/h. */
export function overheadVapour(): number | null {
  const d = flowKmolH("distillate"), r = gold("sized", "kpi", "splitter", "R");
  return d === null || r === null ? null : d * (1 + r);
}
/** ENGINE: the temperature profile of the sibling case, degC, stage 1 = top.  A recorded run, not a golden. */
export const PROFILE_T: readonly number[] = PROFILE.temperature;
export const profileT = (stage: number | null): number | null => (stage === null ? null : PROFILE_T[stage - 1] ?? null);
/** PAGE: the largest temperature change between two neighbouring stages, optionally not counting the pair that starts at stage 1. */
export function steepest(skipTop: boolean): { dT: number; stage: number } {
  let best = { dT: -1, stage: 0 };
  for (let k = skipTop ? 2 : 1; k < PROFILE_T.length; k++) {
    const d = Math.abs(PROFILE_T[k]! - PROFILE_T[k - 1]!);
    if (d > best.dT) best = { dT: d, stage: k };
  }
  return best;
}

function sumBare(): number | null {
  const v = ["shell", "trays", "condenser", "reboiler", "refluxDrum"].map((e) => gold("sized", "equipment", `splitter/${e}`, "cost.bareModule"));
  return v.some((x) => x === null) ? null : v.reduce((a, b) => a! + b!, 0);
}

// ---- the four problems: the numbers are the statements' own, the arithmetic is the page's ----

export const CS_PROBLEM = {
  efficiency: { ideal: 70, real: 60 },
  duties: { hFeed: -12000, hProducts: -12350, qReboiler: 4000, qCondenser: -3700 },
  pressure: { top: 500, perTray: 0.5, trays: 40 },
  relief: { D: 50, R: 3, M: 58 },
} as const;

export interface CaseProblemSolution { lines: string[]; error: string }
const f1 = (v: number): string => v.toFixed(1);
export function caseStudyProblemSolutions(): Readonly<Record<number, CaseProblemSolution>> {
  const E = CS_PROBLEM.efficiency, Q = CS_PROBLEM.duties, P = CS_PROBLEM.pressure, R = CS_PROBLEM.relief;
  const overall = (E.ideal / E.real) * 100;
  const resid = Q.hFeed + Q.qReboiler + Q.qCondenser - Q.hProducts;
  const bottom = P.top + P.perTray * P.trays;
  const vapour = R.D * (1 + R.R);
  return {
    1: {
      lines: [
        `Overall efficiency = ideal stages / real trays = ${E.ideal} / ${E.real} = ${f1(overall)} %.`,
        "It is above one hundred per cent, as the plant's own figure is: the number is a ratio of stage counts, and a tray whose liquid is not mixed can enrich the vapour more than one equilibrium stage would.",
        "The ratio is a property of the column, the feed and the pressure together: it is not carried to another column without the Murphree efficiency of the trays.",
      ],
      error: "Reading the ratio as a defect of the data: the number only says that the real tray does more than the ideal stage of the same liquid composition.",
    },
    2: {
      lines: [
        `Boundary energy: H_feed + Q_reboiler + Q_condenser - H_products = ${Q.hFeed} + ${Q.qReboiler} + (${Q.qCondenser}) - (${Q.hProducts}) = ${f1(resid)} kW.`,
        `Against the larger enthalpy flow the residual is ${f1(Math.abs(resid) / Math.abs(Q.hProducts) * 100)} %.`,
        "A column report whose duties and enthalpy flows do not close to the tolerance of the rest of the run has a wrong figure in it: find which of the four before using any of them.",
      ],
      error: "Checking the two duties against each other and not against the feed and the products: the boundary is the closure, the duties are two of its four terms.",
    },
    3: {
      lines: [
        `Pressure drop of the column = ${P.perTray} kPa per tray × ${P.trays} trays = ${f1(P.perTray * P.trays)} kPa.`,
        `Bottom pressure = ${P.top} + ${f1(P.perTray * P.trays)} = ${f1(bottom)} kPa, ${f1((bottom / P.top - 1) * 100)} % above the top.`,
        "A column modelled at one pressure on every stage, as this chapter's, prices the bottom stages at a pressure lower than the one they run at, and so reads a bottom temperature that is too low.",
      ],
      error: "Taking the pressure at the top as the pressure of the reboiler: the reboiler boils at the pressure of the bottom stage.",
    },
    4: {
      lines: [
        `Vapour to the condenser = D (1 + R) = ${R.D} × (1 + ${R.R}) = ${f1(vapour)} kmol/h.`,
        `In mass: ${f1(vapour)} kmol/h × ${R.M} kg/kmol = ${f1(vapour * R.M)} kg/h.`,
        "That is the vapour the relief valve would have to pass if the condenser stopped and the column kept boiling; the engine's relief sizing stops with a message that names this scenario, so the figure is the page's arithmetic, not a sized device.",
      ],
      error: "Using the distillate flow as the relieving rate: it is the vapour including the part that returns as reflux that the overhead line carries.",
    },
  };
}
