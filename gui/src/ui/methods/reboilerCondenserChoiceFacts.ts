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
  reboilerCondenserChoiceFacts -- what the chapter "Choose the reboiler and the
  condenser" shows, read from two generated tables:

    reboilerCondenserTable.json  the golden rows of the two witness cases (the SAME
                                 column with the reboiler designed as a kettle and as a
                                 vertical thermosiphon) and of column17 (the kettle on
                                 Rohsenow's law)  (bin/curate/c588_reboiler_table.py);
    reboilerCondenserRuns.json   RECORDED NATIVE RUNS of the same two cases with one key
                                 changed, the sentences of what the engine did not size,
                                 the pressure scan and the corners of the live knobs
                                 (bin/curate/c588_reboiler_runs.py).

  NO PROPERTY IS EVALUATED HERE.  A row is the engine's (a golden row or a recorded run)
  or the page's declared arithmetic on those: a ratio, a sum, a difference.  A sentence of
  a stopSentence is read from the run that printed it, never typed.
\*---------------------------------------------------------------------------*/

import TABLE from "./reboilerCondenserTable.json";
import RUNS from "./reboilerCondenserRuns.json";
import type { RunResult } from "../../adapters/SolverAdapter.js";

type GRow = readonly [string, string, string, number];
interface Table { golden: Record<string, readonly GRow[]>; operation: Record<string, readonly [number, string]>; operationThermosiphon: Record<string, readonly [number, string]> }
export interface ItemRec {
  sized: boolean; notSized?: string | null;
  values?: Record<string, number>; cost?: Record<string, number>; basisHead?: string; basisKettle?: string | null; advisories?: string[];
}
export interface RunRec {
  column: { Q_reboiler_kW: number; Q_condenser_kW: number; Q_reboiler_ownEnvelope_kW?: number; T_top: number; T_bottom: number; weepingStages: number; notes?: string[] };
  items: { reboiler: ItemRec; condenser: ItemRec };
  utilityAllocated: Record<string, string>;
}
export interface Corner { utility: string; P_bar: number; K: { sized: boolean; A: number | null; notSized: string | null; weepingStages: number; condenserSized: boolean }; T: { sized: boolean; A: number | null; notSized: string | null; weepingStages: number; condenserSized: boolean } }
interface Runs {
  runs: Record<string, { edit: string; K?: RunRec; T?: RunRec }>;
  pressureScan: readonly { P_bar: number; K: { weepingStages: number; reboilerSized: boolean; condenserSized: boolean; Q_reboiler_kW: number }; T: { weepingStages: number; reboilerSized: boolean; condenserSized: boolean; Q_reboiler_kW: number } }[];
  knobCorners: readonly Corner[];
}
const T = TABLE as unknown as Table;
const R = RUNS as unknown as Runs;
export const REBOILER_TABLE: Table = T;
export const REBOILER_RUNS: Runs = R;

export const RC = {
  kettle: "tutorials/steady/distillation/column32_kettle_reboiler_boiling",
  thermosiphon: "tutorials/steady/distillation/column32b_thermosiphon_reboiler",
  rohsenow: "tutorials/steady/distillation/column17_exchanger_design",
} as const;
export type Which = "K" | "T";
const NAME: Record<Which | "R", string> = { K: "column32_kettle_reboiler_boiling", T: "column32b_thermosiphon_reboiler", R: "column17_exchanger_design" };
export const caseName = (w: Which | "R"): string => NAME[w];

export interface Row { what: string; value: number | null; unit: string; by: "engine" | "page"; of: string }
const eng = (what: string, value: number | null | undefined, unit: string, of: string): Row => ({ what, value: value ?? null, unit, by: "engine", of });
const pg = (what: string, value: number | null, unit: string, of: string): Row => ({ what, value, unit, by: "page", of });
const ratio = (a: number | null | undefined, b: number | null | undefined): number | null => (a == null || b == null || b === 0 ? null : a / b);

// ---- golden readers -------------------------------------------------------------------------

const rows = (w: Which | "R"): readonly GRow[] => T.golden[NAME[w]] ?? [];
/** ENGINE: a golden `equipment column25/<item> values.<key>` row. */
export function gv(w: Which | "R", item: "reboiler" | "condenser", key: string): number | null {
  const it = w === "R" ? "column17" : "column25";
  const r = rows(w).find((x) => x[0] === "equipment" && x[1] === `${it}/${item}` && x[2] === `values.${key}`);
  return r ? r[3] : null;
}
/** ENGINE: a golden `equipment column25/<item> cost.<key>` row. */
export function gc(w: Which | "R", item: "reboiler" | "condenser", key: "purchased" | "bareModule"): number | null {
  const it = w === "R" ? "column17" : "column25";
  const r = rows(w).find((x) => x[0] === "equipment" && x[1] === `${it}/${item}` && x[2] === `cost.${key}`);
  return r ? r[3] : null;
}
/** ENGINE: a golden `kpi column25 <key>` row. */
export function gk(w: Which | "R", key: string): number | null {
  const it = w === "R" ? "column17" : "column25";
  const r = rows(w).find((x) => x[0] === "kpi" && x[1] === it && x[2] === key);
  return r ? r[3] : null;
}
/** ENGINE: a golden stream row. */
export function gs(w: Which, stream: string, key: string): number | null {
  const r = rows(w).find((x) => x[0] === "stream" && x[1] === stream && x[2] === key);
  return r ? r[3] : null;
}
// ---- recorded-run readers -------------------------------------------------------------------

export function run(name: string, w: Which): RunRec | null { return R.runs[name]?.[w] ?? null; }
/** ENGINE (recorded run): a design value of an item. */
export function rv(name: string, w: Which, item: "reboiler" | "condenser", key: string): number | null {
  return run(name, w)?.items[item].values?.[key] ?? null;
}
/** ENGINE (recorded run): the engine's sentence for an item it did not size, verbatim, or null where it sized. */
export function stopSentence(name: string, w: Which, item: "reboiler" | "condenser"): string | null {
  const it = run(name, w)?.items[item];
  return it && !it.sized ? it.notSized ?? null : null;
}
export function colRun(name: string, w: Which, key: "Q_reboiler_kW" | "Q_condenser_kW" | "weepingStages" | "T_bottom" | "T_top"): number | null {
  return run(name, w)?.column[key] ?? null;
}
export function runCost(name: string, w: Which, item: "reboiler" | "condenser", key: "purchased" | "bareModule"): number | null {
  return run(name, w)?.items[item].cost?.[key] ?? null;
}
/** ENGINE (recorded run): the advisories the engine printed for an item, in its words. */
export function advisories(name: string, w: Which, item: "reboiler" | "condenser"): string[] { return run(name, w)?.items[item].advisories ?? []; }

/** The knob's domain, MEASURED: the largest pressure of the scan at which no tray weeps in either case
 *  and both reboilers are sized (bin/curate/c588_reboiler_runs.py, `pressureScan`). */
export function noWeepPressureRange(): { lo: number; hi: number; firstWeep: number | null } {
  const ok = (r: Runs["pressureScan"][number]): boolean => r.K.weepingStages === 0 && r.T.weepingStages === 0 && r.K.reboilerSized && r.T.reboilerSized;
  const pts = [...R.pressureScan].sort((a, b) => a.P_bar - b.P_bar);
  let hi = pts[0]!.P_bar;
  for (const p of pts) { if (!ok(p)) break; hi = p.P_bar; }
  const bad = pts.find((p) => !ok(p));
  return { lo: pts[0]!.P_bar, hi, firstWeep: bad ? bad.P_bar : null };
}

// ---- the shared-rows test of RC-1 -------------------------------------------------------------

/** The rows the two flowsheets share (one column, two reboilers): equal by construction, held by a test. */
export const SHARED_KPIS = ["Q_reboiler_kW", "Q_condenser_kW", "Q_reboiler_ownEnvelope_kW", "T_top", "T_bottom"] as const;
export const SHARED_CONDENSER = ["Q_kW", "T_process_in", "T_process_out", "LMTD", "F", "h_shell", "h_tube", "U", "U_clean", "A", "nTubes", "Re_film"] as const;

// ---- the thermosiphon's pressure balance (page arithmetic, ONE function) ----------------------

export const DP_TERMS = ["dP_static_twoPhase", "dP_acceleration", "dP_friction_boiling", "dP_friction_sensible", "dP_friction_inletLine", "dP_friction_returnLine"] as const;
/** PAGE: the six terms the loop has to supply, their sum, and the liquid leg that must equal it. */
export function pressureBalance(): { terms: { key: string; value: number | null }[]; sum: number | null; liquidLeg: number | null; residual: number | null } {
  const terms = DP_TERMS.map((k) => ({ key: k, value: gv("T", "reboiler", k) }));
  const sum = terms.every((t) => t.value !== null) ? terms.reduce((s, t) => s + t.value!, 0) : null;
  const leg = gv("T", "reboiler", "dP_liquidLeg");
  return { terms, sum, liquidLeg: leg, residual: sum === null || leg === null ? null : sum - leg };
}

// ---- the rows of each step -----------------------------------------------------------------------

const K = "column32 (kettle)", Th = "column32b (thermosiphon)";

export function stepRows(n: number): Row[] {
  switch (n) {
    case 1: return [
      eng("condenser duty (column)", gk("K", "Q_condenser_kW"), "kW", K),
      eng("reboiler duty (column, the published one)", gk("K", "Q_reboiler_kW"), "kW", K),
      eng("reboiler duty on the column's own envelope", gk("K", "Q_reboiler_ownEnvelope_kW"), "kW", K),
      pg("own envelope over the published duty", ratio(gk("K", "Q_reboiler_ownEnvelope_kW"), gk("K", "Q_reboiler_kW")), "-", K),
      eng("overhead vapour: dew point (top stage)", gk("K", "T_top"), "K", K),
      eng("distillate: bubble point", gs("K", "distillate", "T"), "K", K),
      eng("bottoms pool", gk("K", "T_bottom"), "K", K),
      eng("same duty, thermosiphon case", gk("T", "Q_reboiler_kW"), "kW", Th),
    ];
    case 2: return [
      eng("reboiler: heating steam, condensing", gv("K", "reboiler", "T_tube_props"), "K", K),
      eng("reboiler: boiling pool", gv("K", "reboiler", "T_sat"), "K", K),
      pg("reboiler: steam minus pool", gv("K", "reboiler", "T_tube_props") === null || gv("K", "reboiler", "T_sat") === null ? null : gv("K", "reboiler", "T_tube_props")! - gv("K", "reboiler", "T_sat")!, "K", K),
      eng("reboiler: log-mean temperature difference", gv("K", "reboiler", "LMTD"), "K", K),
      eng("condenser: overhead in (dew point)", gv("K", "condenser", "T_process_in"), "K", K),
      eng("condenser: overhead out (bubble point)", gv("K", "condenser", "T_process_out"), "K", K),
      eng("condenser: log-mean temperature difference", gv("K", "condenser", "LMTD"), "K", K),
      eng("condenser: overall coefficient U", gv("K", "condenser", "U"), "W/(m2 K)", K),
    ];
    case 3: return [
      eng("nucleate coefficient of one plain tube, h_nb", gv("K", "reboiler", "h_nb"), "W/(m2 K)", K),
      eng("bundle factor F_b", gv("K", "reboiler", "F_b"), "-", K),
      eng("mixture factor F_c", gv("K", "reboiler", "F_c"), "-", K),
      eng("boiling range of the pool", gv("K", "reboiler", "boilingRange"), "K", K),
      eng("natural convection h_nc (DECLARED by the case)", gv("K", "reboiler", "h_nc"), "W/(m2 K)", K),
      eng("boiling coefficient h_boiling", gv("K", "reboiler", "h_boiling"), "W/(m2 K)", K),
      eng("heating-side film (DECLARED by the case)", gv("K", "reboiler", "h_tube"), "W/(m2 K)", K),
      eng("flux q", gv("K", "reboiler", "q_flux"), "W/m2", K),
      eng("critical heat flux of one tube", gv("K", "reboiler", "q_CHF_tube"), "W/m2", K),
      eng("bundle derating phi_b", gv("K", "reboiler", "phi_b"), "-", K),
      eng("critical heat flux of the bundle", gv("K", "reboiler", "q_CHF"), "W/m2", K),
      eng("flux over critical flux", gv("K", "reboiler", "fluxOverCHF"), "-", K),
      eng("bundle shell", gv("K", "reboiler", "shellID"), "m", K),
      eng("kettle shell (sized for the vapour to leave)", gv("K", "reboiler", "kettleShellID"), "m", K),
      pg("kettle shell over bundle shell", ratio(gv("K", "reboiler", "kettleShellID"), gv("K", "reboiler", "shellID")), "-", K),
      eng("vapour speed at the pool surface", gv("K", "reboiler", "u_vapour_surface"), "m/s", K),
      eng("vapour loading over its allowable", gv("K", "reboiler", "vapourLoadingOverAllowable"), "-", K),
      eng("area, Mostinski with Palen's factors", gv("K", "reboiler", "A"), "m2", K),
      eng("area, Rohsenow (declared C_sf)", gv("R", "reboiler", "A"), "m2", "column17"),
      eng("area, Cooper (recorded run CO3: its two companions changed)", rv("CO3", "K", "reboiler", "A"), "m2", "recorded run CO3"),
      pg("area, Rohsenow over Cooper", ratio(gv("R", "reboiler", "A"), rv("CO3", "K", "reboiler", "A")), "-", "column17 / CO3"),
      eng("Cooper: nucleate coefficient h_nb", rv("CO3", "K", "reboiler", "h_nb"), "W/(m2 K)", "recorded run CO3"),
      eng("Cooper: boiling coefficient h_boiling", rv("CO3", "K", "reboiler", "h_boiling"), "W/(m2 K)", "recorded run CO3"),
      eng("Cooper: tubes", rv("CO3", "K", "reboiler", "nTubes"), "-", "recorded run CO3"),
      eng("Cooper: flux over critical flux", rv("CO3", "K", "reboiler", "fluxOverCHF"), "-", "recorded run CO3"),
    ];
    case 4: {
      const b = pressureBalance();
      return [
        eng("liquid leg (kPa)", b.liquidLeg, "kPa", Th),
        ...b.terms.map((t) => eng(`term ${t.key}`, t.value, "kPa", Th)),
        pg("sum of the six terms", b.sum, "kPa", Th),
        pg("sum minus liquid leg", b.residual, "kPa", Th),
        eng("circulation rate", gv("T", "reboiler", "circulationRate"), "kg/s", Th),
        eng("boiled (mdot_tube)", gv("T", "reboiler", "mdot_tube"), "kg/s", Th),
        pg("circulation over boiled", ratio(gv("T", "reboiler", "circulationRate"), gv("T", "reboiler", "mdot_tube")), "-", Th),
        eng("exit vapour fraction (a RESULT)", gv("T", "reboiler", "exitVapourFraction"), "-", Th),
        eng("pressure of the liquid at the tube bottom above the pool, dP_sat", gv("T", "reboiler", "dP_sat"), "Pa", Th),
        eng("slope of the saturation line, dT/dP", gv("T", "reboiler", "dTdP_sat"), "K/Pa", Th),
        eng("boiling starts at (T_boilingZone)", gv("T", "reboiler", "T_boilingZone"), "K", Th),
        eng("pool saturation T_sat", gv("T", "reboiler", "T_sat"), "K", Th),
        eng("share of the tube that only heats the liquid", gv("T", "reboiler", "sensibleFraction"), "-", Th),
        eng("U of the heating zone", gv("T", "reboiler", "U_sensible"), "W/(m2 K)", Th),
        eng("U of the boiling zone", gv("T", "reboiler", "U_boiling"), "W/(m2 K)", Th),
        eng("Chen: microscopic term h_mic", gv("T", "reboiler", "h_mic"), "W/(m2 K)", Th),
        eng("Chen: macroscopic term h_mac", gv("T", "reboiler", "h_mac"), "W/(m2 K)", Th),
        eng("Chen: enhancement F", gv("T", "reboiler", "F_Chen"), "-", Th),
        eng("Chen: suppression S", gv("T", "reboiler", "S_Chen"), "-", Th),
        eng("mass flux over the mist bound", gv("T", "reboiler", "massFluxOverMist"), "-", Th),
        eng("flux over critical flux", gv("T", "reboiler", "fluxOverCHF"), "-", Th),
        eng("return line diameter, shipped", gv("T", "reboiler", "returnLineID"), "m", Th),
        eng("return line 0.2027 m (recorded run V5): circulation", rv("V5", "T", "reboiler", "circulationRate"), "kg/s", "recorded run V5"),
        eng("return line 0.2027 m (V5): exit vapour fraction", rv("V5", "T", "reboiler", "exitVapourFraction"), "-", "recorded run V5"),
        eng("return line 0.2027 m (V5): area", rv("V5", "T", "reboiler", "A"), "m2", "recorded run V5"),
      ];
    }
    case 5: {
      const both = (what: string, key: string, unit: string): Row[] => [
        eng(`${what}, kettle`, gv("K", "reboiler", key), unit, K), eng(`${what}, thermosiphon`, gv("T", "reboiler", key), unit, Th)];
      return [
        ...both("boiling coefficient h_boiling", "h_boiling", "W/(m2 K)"),
        ...both("overall coefficient U", "U", "W/(m2 K)"),
        ...both("clean overall coefficient U_clean", "U_clean", "W/(m2 K)"),
        ...both("area A", "A", "m2"), ...both("tubes", "nTubes", "-"), ...both("tube length", "tubeLength", "m"),
        pg("area, thermosiphon over kettle", ratio(gv("T", "reboiler", "A"), gv("K", "reboiler", "A")), "-", "column32b / column32"),
        pg("U, thermosiphon over kettle", ratio(gv("T", "reboiler", "U"), gv("K", "reboiler", "U")), "-", "column32b / column32"),
        pg("h_boiling, thermosiphon over kettle", ratio(gv("T", "reboiler", "h_boiling"), gv("K", "reboiler", "h_boiling")), "-", "column32b / column32"),
        ...both("flux over critical flux", "fluxOverCHF", "-"), ...both("wall superheat dT_excess", "dT_excess", "K"),
        ...both("critical heat flux q_CHF", "q_CHF", "W/m2"), ...both("wall temperature T_wall", "T_wall", "K"),
        eng("purchased cost of the area, kettle", gc("K", "reboiler", "purchased"), "EUR", K), eng("purchased cost of the area, thermosiphon", gc("T", "reboiler", "purchased"), "EUR", Th),
        eng("bare-module cost, kettle", gc("K", "reboiler", "bareModule"), "EUR", K), eng("bare-module cost, thermosiphon", gc("T", "reboiler", "bareModule"), "EUR", Th),
        pg("bare-module cost, thermosiphon over kettle", ratio(gc("T", "reboiler", "bareModule"), gc("K", "reboiler", "bareModule")), "-", "column32b / column32"),
      ];
    }
    case 7: return [
      eng("reboiler duty at 0.3 bar", colRun("V4", "K", "Q_reboiler_kW"), "kW", "recorded run V4"),
      eng("pool temperature at 0.3 bar", rv("V4", "K", "reboiler", "T_sat"), "K", "recorded run V4"),
      eng("log-mean temperature difference at 0.3 bar", rv("V4", "K", "reboiler", "LMTD"), "K", "recorded run V4"),
      eng("kettle area at 0.3 bar", rv("V4", "K", "reboiler", "A"), "m2", "recorded run V4"),
      eng("kettle: flux over critical flux at 0.3 bar", rv("V4", "K", "reboiler", "fluxOverCHF"), "-", "recorded run V4"),
      eng("kettle shell at 0.3 bar", rv("V4", "K", "reboiler", "kettleShellID"), "m", "recorded run V4"),
      eng("bundle shell at 0.3 bar", rv("V4", "K", "reboiler", "shellID"), "m", "recorded run V4"),
      pg("kettle shell over bundle shell at 0.3 bar", ratio(rv("V4", "K", "reboiler", "kettleShellID"), rv("V4", "K", "reboiler", "shellID")), "-", "recorded run V4"),
      eng("thermosiphon area at 0.3 bar", rv("V4", "T", "reboiler", "A"), "m2", "recorded run V4"),
      eng("thermosiphon: flux over critical flux at 0.3 bar", rv("V4", "T", "reboiler", "fluxOverCHF"), "-", "recorded run V4"),
      eng("thermosiphon: mass flux over the mist bound at 0.3 bar", rv("V4", "T", "reboiler", "massFluxOverMist"), "-", "recorded run V4"),
      eng("thermosiphon: exit vapour fraction at 0.3 bar", rv("V4", "T", "reboiler", "exitVapourFraction"), "-", "recorded run V4"),
      eng("thermosiphon: circulation at 0.3 bar", rv("V4", "T", "reboiler", "circulationRate"), "kg/s", "recorded run V4"),
      eng("thermosiphon: slope dT/dP at 0.3 bar", rv("V4", "T", "reboiler", "dTdP_sat"), "K/Pa", "recorded run V4"),
      eng("thermosiphon: slope dT/dP at 1 atm", gv("T", "reboiler", "dTdP_sat"), "K/Pa", Th),
      pg("slope at 0.3 bar over slope at 1 atm", ratio(rv("V4", "T", "reboiler", "dTdP_sat"), gv("T", "reboiler", "dTdP_sat")), "-", "V4 / column32b"),
    ];
    default: return [];
  }
}

// ---- step 6: the same duty under less and more temperature difference -----------------------------

export interface ScanRow { id: string; label: string; duty: number | null; LMTD: number | null; weeping: number | null; kA: number | null; kFlux: number | null; kSentence: string | null; tA: number | null; tSentence: string | null }
/** The recorded runs of step 6, in the order of the temperature difference (large to small). */
export const SCAN_IDS: readonly { id: string; label: string }[] = [
  { id: "V1", label: "medium-pressure steam" }, { id: "base", label: "the shipped case" },
  { id: "V2", label: "column at 1.3 bar" }, { id: "V3", label: "column at 1.6 bar" }];
export function scanRows(): ScanRow[] {
  return SCAN_IDS.map(({ id, label }) => ({
    id, label,
    duty: colRun(id, "K", "Q_reboiler_kW"), LMTD: rv(id, "K", "reboiler", "LMTD"), weeping: colRun(id, "K", "weepingStages"),
    kA: rv(id, "K", "reboiler", "A"), kFlux: rv(id, "K", "reboiler", "fluxOverCHF"), kSentence: stopSentence(id, "K", "reboiler"),
    tA: rv(id, "T", "reboiler", "A"), tSentence: stopSentence(id, "T", "reboiler"),
  }));
}
/** ENGINE (recorded run): the cost of the kettle on medium-pressure steam, with the engine's warning that the area is below the cost curve's range. */
export function extrapolatedCost(): { bare: number | null; warning: string | null } {
  return { bare: runCost("V1", "K", "reboiler", "bareModule"), warning: advisories("V1", "K", "reboiler").find((m) => /EXTRAPOLATED/.test(m)) ?? null };
}
/** ENGINE (golden-linked recorded run): the engine's own sentence on what the kettle's shell is for and what is costed. */
export function kettleBasisSentence(): string | null { return run("base", "K")?.items.reboiler.basisKettle ?? null; }
/** ENGINE (recorded run): the column's own note on the reboiler duty. */
export function reboilerDutyNote(): string | null { return run("base", "K")?.column.notes?.[0] ?? null; }

// ---- the live knobs -------------------------------------------------------------------------

export const HEATING_WORDS = ["steamLP", "steamMP", "steamHP"] as const;
export type HeatingWord = (typeof HEATING_WORDS)[number];
export const KNOB_DEFAULTS = { P: 1.01325, utility: "steamLP" as HeatingWord };

export interface LiveItem { sized: boolean; A: number | null; LMTD: number | null; U: number | null; nTubes: number | null; fluxOverCHF: number | null; sentence: string | null }
export interface LiveRead { duty: number | null; weeping: number | null; reboiler: LiveItem }

/** Parse one row of the engine's design table (reports/design/sizing.csv) for a given item tag. */
export function sizingRow(csv: string, tag: string): Record<string, string> | null {
  const lines = csv.split(/\r?\n/).filter((l) => l.length > 0 && !l.startsWith("#"));
  if (lines.length < 2) return null;
  const split = (l: string): string[] => { const out: string[] = []; let cur = ""; let q = false;
    for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur); cur = ""; } else cur += ch; }
    out.push(cur); return out; };
  const head = split(lines[0]!);
  const ti = head.indexOf("equipmentTag");   // the engine's column of the item name: "reboiler", "condenser", ...
  for (const l of lines.slice(1)) { const c = split(l); if (c[ti] === tag) return Object.fromEntries(head.map((h, i) => [h, c[i] ?? ""])); }
  return null;
}
/** ENGINE (live run): the reboiler the engine sized, or the sentence it printed for not sizing it. */
export function readLive(result: RunResult | null, log: string | null): LiveRead | null {
  if (!result) return null;
  const files = { ...(result.reportFiles ?? {}), ...(result.csvFiles ?? {}) };
  const key = Object.keys(files).find((k) => k.endsWith("design/sizing.csv"));
  const row = key ? sizingRow(files[key]!, "reboiler") : null;
  const num = (k: string): number | null => { const v = row ? Number(row[k]) : NaN; return Number.isFinite(v) && row?.[k] !== "" ? v : null; };
  const m = (log ?? result.log ?? "").split(/\r?\n/).map((l) => /\[not sized\] the reboiler of column '[^']*' was NOT sized: (.*)$/.exec(l)).find((x) => x);
  const col = result.kpis?.["column25"];
  return {
    duty: col?.["Q_reboiler_kW"] ?? null, weeping: col?.["weepingStages"] ?? null,
    reboiler: { sized: row !== null, A: num("A"), LMTD: num("LMTD"), U: num("U"), nTubes: num("nTubes"), fluxOverCHF: num("fluxOverCHF"), sentence: m ? m[1]!.trim() : null },
  };
}
/** The corner of the knob box (recorded native) that matches a setting, for the page to say what the engine printed there. */
export function cornerFor(P: number, utility: string): Corner | null {
  return R.knobCorners.find((c) => c.utility === utility && Math.abs(c.P_bar - P) < 1e-9) ?? null;
}
