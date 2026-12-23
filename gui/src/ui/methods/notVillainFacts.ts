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
  notVillainFacts -- what the chapter "Distillation is not the villain" shows,
  read from the generated table (notVillainTable.json).

  NO PROPERTY IS EVALUATED HERE.  Every row is a golden row of column14 or
  column44 (by: engine), a number the engine's exergy report printed as the twin
  case's README transcribes it (by: engine-readme: not a golden row), a figure
  the review or the case cites (by: cited), or the page's declared arithmetic on
  those (by: page): a unit conversion, a sum or difference, a ratio.
\*---------------------------------------------------------------------------*/

import { copValue } from "./copArithmetic.js";
import TABLE from "./notVillainTable.json";

type GoldenRow = readonly [string, string, string, number];
interface Table {
  golden: Record<string, readonly GoldenRow[]>;
  readme: {
    primary_kW: [number, number]; primary_saving_pct: number; exergyPurchased_kW: [number, number]; exergyPurchased_saving_pct: number;
    etaII_pct: [number, number]; COP: number; steamTrim_kW: number; steamTrim_pct: number; Wsepmin_kW: number; etaII_plantRow: number;
    destroyed_kW: { column: number; compressor: number; coil: number; valve: number; subcooler: number; loop: number };
    column_ledgerEfficiency: number; coilHand_kW: number; steamDrop_kW: [number, number]; coverage_pct: number;
    kiss: { COP_lo: number; COP_hi: number; butaneIsobutane_COP: number; butaneIsobutane_saving_pct: number };
  };
}
export const NV_TABLE = TABLE as unknown as Table;
const T = NV_TABLE;

export const NV = {
  conventional: "tutorials/steady/distillation/column14_klemola_c4_splitter",
  heatPump: "tutorials/steady/distillation/column44_klemola_mvr",
} as const;
const KEY = { before: "column14_klemola_c4_splitter", after: "column44_klemola_mvr" } as const;
export type CaseKey = keyof typeof KEY;

export type By = "engine" | "engine-readme" | "cited" | "page";
export interface Row { what: string; value: number | null; unit: string; by: By; of: string }

/** ENGINE: a golden row (kind name key) of a case. */
export function gold(c: CaseKey, kind: string, name: string, key: string): number {
  const r = T.golden[KEY[c]]!.find((x) => x[0] === kind && x[1] === name && x[2] === key);
  if (!r) throw new Error(`no golden row ${kind} ${name} ${key} in ${KEY[c]}`);
  return r[3];
}

// ---- declared constants (cited or assumed by the case; column44 README, "Declared values") ----
export const CITED = { boilerEfficiency: 0.85, electricityEfficiency: 0.42, steamK: 400.3, T0: 298.15 } as const;

// ---- page arithmetic on golden rows ------------------------------------------------------
export const reboilerKW = (): number => gold("before", "kpi", "splitter", "Q_reboiler_kW");
export const condenserKW = (): number => -gold("before", "kpi", "splitter", "Q_condenser_kW");
export const coilKW = (): number => -gold("after", "kpi", "reboilerCoil", "Q_kW");
export const workKW = (): number => gold("after", "kpi", "mvrCompressor", "W_shaft_kW");
export const liftK = (): number => gold("after", "kpi", "mvrCompressor", "dT");
export const subcoolerKW = (): number => -gold("after", "kpi", "refluxSubcooler", "Q_kW");
export const trimKW = (): number => reboilerKW() - coilKW();
export const coveragePct = (): number => 100 * coilKW() / reboilerKW();
export const loopClosureKW = (): number => coilKW() + subcoolerKW() - workKW() - condenserKW();
export const primaryKW = (): [number, number] => [reboilerKW() / CITED.boilerEfficiency,
  trimKW() / CITED.boilerEfficiency + workKW() / CITED.electricityEfficiency];
const steamFactor = (): number => 1 - CITED.T0 / CITED.steamK;
export const exergyBoughtKW = (): [number, number] => [reboilerKW() * steamFactor(), trimKW() * steamFactor() + workKW()];
/** PAGE: the exergy of the steam bought, before and after, split in what its drop to the reboiler temperature destroys (the README's hand figure) and what reaches the reboiler. */
export function steamExergyKW(): { drop: number; reaches: number }[] {
  return [reboilerKW(), trimKW()].map((q, i) => { const drop = T.readme.steamDrop_kW[i]!; return { drop, reaches: q * steamFactor() - drop }; });
}
export const etaIIPct = (): [number, number] => { const [b, a] = exergyBoughtKW(); return [100 * T.readme.Wsepmin_kW / b, 100 * T.readme.Wsepmin_kW / a]; };
export const columnShareOfHeatPct = (): number => 100 * T.readme.destroyed_kW.column / reboilerKW();
export const dTb = (): number => gold("before", "kpi", "splitter", "T_bottom") - gold("before", "kpi", "splitter", "T_top");
export const pct = (after: number, before: number): number => 100 * (after - before) / before;

/** PAGE: the exergy destroyed in the heat-pump loop, the four units added and rounded once: to the
 *  kilowatt the sum of the printed terms and the README's own total are the same number. */
export const loopDestroyedKW = (): number => { const d = T.readme.destroyed_kW; return Math.round(d.compressor + d.coil + d.valve + d.subcooler); };

const E = (what: string, value: number, unit: string, of: string): Row => ({ what, value, unit, by: "engine", of });
const R = (what: string, value: number, unit: string, of: string): Row => ({ what, value, unit, by: "engine-readme", of });
const P = (what: string, value: number, unit: string, of: string): Row => ({ what, value, unit, by: "page", of });
const C = (what: string, value: number, unit: string, of: string): Row => ({ what, value, unit, by: "cited", of });
const c14 = "column14", c44 = "column44";

export function stepRows(n: number): Row[] {
  const r = T.readme, d = r.destroyed_kW;
  switch (n) {
    case 1: return [
      E("Reboiler duty", reboilerKW(), "kW", c14), P("Condenser duty (magnitude)", condenserKW(), "kW", c14),
      R("Exergy destroyed in the column", d.column, "kW", c44), P("Destroyed as a share of the reboiler heat", columnShareOfHeatPct(), "%", c14 + ", " + c44),
      R("Ledger efficiency of the column", r.column_ledgerEfficiency, "-", c44), R("Least work of separation, W_sep_min", r.Wsepmin_kW, "kW", c44),
    ];
    case 2: return [
      C("Condensing temperature of the steam (record)", CITED.steamK, "K", c44), E("Boiling temperature of the reboiler", gold("before", "kpi", "splitter", "T_bottom"), "K", c14),
      R("Exergy lost by the steam in the drop, before (by hand)", r.steamDrop_kW[0], "kW", c44), R("The same after the heat pump (by hand)", r.steamDrop_kW[1], "kW", c44),
      R("Exergy destroyed in the column, for comparison", d.column, "kW", c44),
    ];
    case 3: return [
      E("Coil duty (the heat pump's heat to the reboiler)", coilKW(), "kW", c44), E("Compressor shaft work", workKW(), "kW", c44),
      E("Subcooler duty", subcoolerKW(), "kW", c44), P("Steam trim (reboiler less coil)", trimKW(), "kW", c14 + ", " + c44),
      P("Reboiler covered by the loop", coveragePct(), "%", c44), P("Coil + subcooler - work - column condenser (first law of the loop)", loopClosureKW(), "kW", c44),
    ];
    case 4: return [
      E("Top temperature", gold("before", "kpi", "splitter", "T_top"), "K", c14), E("Bottom temperature", gold("before", "kpi", "splitter", "T_bottom"), "K", c14),
      P("Boiling-point difference of the ends", dTb(), "K", c14), E("Temperature lift of the compressor", gold("after", "kpi", "mvrCompressor", "dT"), "K", c44),
      E("Pressure ratio", gold("after", "kpi", "mvrCompressor", "ratio"), "-", c44), P("COP = coil duty / shaft work", copValue(coilKW(), workKW()), "-", c44),
    ];
    case 5: return [
      P("Engine COP", copValue(coilKW(), workKW()), "-", c44),
      ...([C("Published COP, lowest of the four cases the README lists (review, Table 3)", r.kiss.COP_lo, "-", c44 + " README"),
        C("Published COP, highest of the four", r.kiss.COP_hi, "-", c44 + " README"),
        C("Published COP, butane / isobutane (review, Table 3)", r.kiss.butaneIsobutane_COP, "-", c44 + " README")]),
      P("Primary-energy saving, engine", -pct(primaryKW()[1], primaryKW()[0]), "%", c44),
      C("Primary-energy saving, butane / isobutane (review, Table 3)", r.kiss.butaneIsobutane_saving_pct, "%", c44 + " README"),
    ];
    case 6: return [
      P("Primary energy bought, before", primaryKW()[0], "kW", c14), P("Primary energy bought, after", primaryKW()[1], "kW", c44),
      P("Exergy bought, before", exergyBoughtKW()[0], "kW", c14), P("Exergy bought, after", exergyBoughtKW()[1], "kW", c44),
      P("Second-law efficiency, before", etaIIPct()[0], "%", c14), P("Second-law efficiency, after", etaIIPct()[1], "%", c44),
      R("PLANT row of the twin run: W_sep_min over the shaft work only", r.etaII_plantRow, "-", c44),
    ];
    case 7: return [
      R("Column", d.column, "kW", c44), R("Compressor", d.compressor, "kW", c44), R("Reboiler coil (negative: engine defect 2)", d.coil, "kW", c44),
      R("Valve", d.valve, "kW", c44), R("Reflux subcooler", d.subcooler, "kW", c44), P("Heat-pump loop, sum of the four units above, to the kilowatt", loopDestroyedKW(), "kW", c44),
      R("Temperature-difference loss of the coil, by hand", r.coilHand_kW, "kW", c44),
    ];
    default: return [];
  }
}

/** The three defects, in the words of the case's own files, each with the file it is read from. */
export const DEFECTS = [
  { id: "not-published", file: "system/flowsheetDict", n: 1,
    text: "A distillationColumn publishes only its products and side draws (ColumnPublish.cpp:488-509): not its top vapour V1 = (R+1) D, not its reflux, and its reboiler duty cannot be fed by a stream (docs/ai/energy.md sec. 4: the reboiler is a heat PORT that cools a supplier, one duty, no partial supply).",
    means: "The heat-pump loop is built beside the column, and its feed is declared at the column's own top state and checked against the column's reflux, distillate and top temperature; the steam trim is the page's subtraction, not a wired stream.  The numbers of the heat pump and of the before-and-after are therefore consistent by construction and by that check, not by the engine closing one flowsheet." },
  { id: "negative-coil", file: "README.md", n: 2,
    text: "the coil's -92.8 kW (-311 W/K) is the package's entropy of condensing this mixture at 11 bar being 1.4 % larger than its enthalpy allows at the coil's cold end (the same value with a `heater` in the coil's place: the phase changer is not the cause).  It was -46.9 kW on the Watson estimate of the latent heats that the sourced data of 2026-12 replaced, so that estimate was not the cause either.  Open engine finding, not hidden.",
    means: "The ledger of the loop contains one impossible value, so its sum is not a physical total; the other three units are lower bounds that may carry the same bias, and the by-hand loss of the coil is shown beside it." },
  { id: "blind-ledger", file: "README.md", n: 3,
    text: "The PLANT row of THIS run also prints eta_II = 0.250: that is W_sep_min over the SHAFT work only, blind to the steam trim; the 14.1 % above counts both.",
    means: "The engine's own summary efficiency of the twin cannot be used for the before-and-after; the page forms the efficiency from the exergy bought, steam and work.  The same blindness hides the steam's drop into the reboiler: the steam is a utility, not a unit, which the engine's ledger does not see." },
] as const;

export const KISS_REF = "Kiss, Flores Landaeta and Infante Ferreira, Energy 47 (2012) 531-542";
