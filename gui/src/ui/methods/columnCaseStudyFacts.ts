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
    default: return [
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
  }
}

function sumBare(): number | null {
  const v = ["shell", "trays", "condenser", "reboiler", "refluxDrum"].map((e) => gold("sized", "equipment", `splitter/${e}`, "cost.bareModule"));
  return v.some((x) => x === null) ? null : v.reduce((a, b) => a! + b!, 0);
}
