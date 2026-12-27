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
  bills: Record<string, Bill>;
}
/** One row of the run's utility bill (a condenser in zones has one row for each zone, keyed `condenser-<zone>`). */
export interface Bill { utility: string; duty_kW: number; eurPerHour: number }
/** The decanter column of the subcooler: its condenser as shipped (Z0, two exchangers), as one exchanger on chilled water (Z1), and with the
 *  subcooler on cooling water (Z2, not sized). */
export interface SubcoolerRun { Q_condenser_kW: number; decanterT_K: number; xEsterInWaterLayer: number; items: Record<string, Record<string, number>>; bills: Record<string, Bill>; notSized: string[] }
export interface Corner { utility: string; P_bar: number; K: { sized: boolean; A: number | null; notSized: string | null; weepingStages: number; condenserSized: boolean }; T: { sized: boolean; A: number | null; notSized: string | null; weepingStages: number; condenserSized: boolean } }
interface Runs {
  runs: Record<string, { edit: string; K?: RunRec; T?: RunRec }>;
  subcooler: Record<"Z0" | "Z1" | "Z2", SubcoolerRun>;
  coolants: Record<"coolingWater" | "chilledWater", { cost: number; Tin: number; Tout: number }>;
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
  subcooler: "tutorials/steady/distillation/column47_decanter_subcooler",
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

/** ENGINE (recorded run): EUR per hour of a bill of the column's utilities. */
export function bill(name: string, w: Which, port: "reboiler" | "condenser"): number | null { return run(name, w)?.bills[port]?.eurPerHour ?? null; }

// ---- the subcooler (column47) ------------------------------------------------------------------

export const SUBCOOLER = R.subcooler;
export interface ZoneRow { id: string; what: string; utility: string; duty: number; Tin: number; Tout: number; LMTD: number; LMTDbyHand: number; area: number; eur: number; eurByHand: number }
/** The declared price of each coolant, EUR/GJ, and its two temperatures, K, as the recorder read them in the utility records. */
export const COOLANT = R.coolants;
const COOLANT_NAME: Readonly<Record<string, string>> = { coolingWater: "cooling water", chilledWater: "chilled water" };
const lm = (a: number, b: number): number => (a - b) / Math.log(a / b);
/** ENGINE rows with two PAGE columns: the log-mean difference of the four temperatures, and the duty times the price of the coolant. */
export function zoneRows(which: "Z0" | "Z1"): ZoneRow[] {
  const r = SUBCOOLER[which];
  return Object.entries(r.items).map(([tag, v]) => {
    const b = r.bills[tag]!, c = COOLANT[b.utility as keyof typeof COOLANT];
    return { id: tag, what: tag === "condenser" ? "one exchanger" : tag === "condenser-condense" ? "condenser" : "subcooler", utility: COOLANT_NAME[b.utility]!, duty: Math.abs(v.Q_kW!),
      Tin: v.T_process_in!, Tout: v.T_process_out!, LMTD: v.LMTD!, LMTDbyHand: lm(v.T_process_in! - c.Tout, v.T_process_out! - c.Tin), area: v.A!,
      eur: b.eurPerHour, eurByHand: Math.abs(v.Q_kW!) * 3.6e-3 * c.cost };
  });
}
export const pairBill = (): number => zoneRows("Z0").reduce((s, r) => s + r.eur, 0);
export const singleBill = (): number => zoneRows("Z1")[0]!.eur;
/** PAGE: the share of the condenser duty that is cooling below the bubble point. */
export const subcoolShare = (): number => Math.abs(SUBCOOLER.Z0.items["condenser-subcool"]!.Q_kW! / SUBCOOLER.Z0.Q_condenser_kW);
export const crossingSentence = (): string => SUBCOOLER.Z2.notSized[0]!;

// ---- the shared-rows test of RC-1 -------------------------------------------------------------

/** The rows the two flowsheets share (one column, two reboilers): equal by construction, held by a test. */
export const SHARED_KPIS = ["Q_reboiler_kW", "Q_condenser_kW", "Q_reboiler_ownEnvelope_kW", "T_top", "T_bottom"] as const;
export const SHARED_CONDENSER = ["Q_kW", "T_process_in", "T_process_out", "LMTD", "F", "h_shell", "h_tube", "U", "U_clean", "A", "nTubes", "Re_film"] as const;

// ---- the thermosiphon's pressure balance (page arithmetic, ONE function) ----------------------

export const DP_TERMS = ["dP_static_twoPhase", "dP_acceleration", "dP_friction_boiling", "dP_friction_sensible", "dP_friction_inletLine", "dP_friction_returnLine"] as const;
/** The words a reader sees for the six terms. */
export const DP_WORDS: Readonly<Record<(typeof DP_TERMS)[number], string>> = {
  dP_static_twoPhase: "weight of the boiling column", dP_acceleration: "acceleration of the vapor", dP_friction_boiling: "friction in the boiling zone",
  dP_friction_sensible: "friction in the heating zone", dP_friction_inletLine: "friction in the inlet line", dP_friction_returnLine: "friction in the return line",
};
/** PAGE: the six terms the loop has to supply, their sum, and the liquid leg that must equal it. */
export function pressureBalance(): { terms: { key: (typeof DP_TERMS)[number]; value: number | null }[]; sum: number | null; liquidLeg: number | null; residual: number | null } {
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
      eng("overhead vapor: dew point (top stage)", gk("K", "T_top"), "K", K),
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
      eng("kettle shell (sized for the vapor to leave)", gv("K", "reboiler", "kettleShellID"), "m", K),
      pg("kettle shell over bundle shell", ratio(gv("K", "reboiler", "kettleShellID"), gv("K", "reboiler", "shellID")), "-", K),
      eng("vapor speed at the pool surface", gv("K", "reboiler", "u_vapour_surface"), "m/s", K),
      eng("vapor loading over its allowable", gv("K", "reboiler", "vapourLoadingOverAllowable"), "-", K),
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
        ...b.terms.map((t) => eng(`pressure term: ${DP_WORDS[t.key]}`, t.value, "kPa", Th)),
        pg("sum of the six terms", b.sum, "kPa", Th),
        pg("sum minus liquid leg", b.residual, "kPa", Th),
        eng("circulation rate", gv("T", "reboiler", "circulationRate"), "kg/s", Th),
        eng("flow boiled", gv("T", "reboiler", "mdot_tube"), "kg/s", Th),
        pg("circulation over boiled", ratio(gv("T", "reboiler", "circulationRate"), gv("T", "reboiler", "mdot_tube")), "-", Th),
        eng("exit vapor fraction (a RESULT)", gv("T", "reboiler", "exitVapourFraction"), "-", Th),
        eng("pressure of the liquid at the tube bottom above the pool", gv("T", "reboiler", "dP_sat"), "Pa", Th),
        eng("slope of the saturation line, dT/dP", gv("T", "reboiler", "dTdP_sat"), "K/Pa", Th),
        eng("temperature at which boiling starts", gv("T", "reboiler", "T_boilingZone"), "K", Th),
        eng("saturation temperature of the pool", gv("T", "reboiler", "T_sat"), "K", Th),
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
        eng("return line 0.2027 m (V5): exit vapor fraction", rv("V5", "T", "reboiler", "exitVapourFraction"), "-", "recorded run V5"),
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
      eng("thermosiphon: exit vapor fraction at 0.3 bar", rv("V4", "T", "reboiler", "exitVapourFraction"), "-", "recorded run V4"),
      eng("thermosiphon: circulation at 0.3 bar", rv("V4", "T", "reboiler", "circulationRate"), "kg/s", "recorded run V4"),
      eng("thermosiphon: slope dT/dP at 0.3 bar", rv("V4", "T", "reboiler", "dTdP_sat"), "K/Pa", "recorded run V4"),
      eng("thermosiphon: slope dT/dP at 1 atm", gv("T", "reboiler", "dTdP_sat"), "K/Pa", Th),
      pg("slope at 0.3 bar over slope at 1 atm", ratio(rv("V4", "T", "reboiler", "dTdP_sat"), gv("T", "reboiler", "dTdP_sat")), "-", "V4 / column32b"),
    ];
    case 8: {
      const c = (name: string, key: string): number | null => rv(name, "K", "condenser", key);
      const Q = (name: string): number | null => colRun(name, "K", "Q_condenser_kW");
      const C = "column32 (condenser)";
      return [
        eng("base: duty", gk("K", "Q_condenser_kW"), "kW", C), eng("base: overhead in (dew point)", gv("K", "condenser", "T_process_in"), "K", C),
        eng("base: overhead out (bubble point)", gv("K", "condenser", "T_process_out"), "K", C), eng("base: log-mean difference", gv("K", "condenser", "LMTD"), "K", C),
        eng("base: film of the condensing vapor, horizontal tubes, shell side", gv("K", "condenser", "h_shell"), "W/(m2 K)", C),
        eng("base: film of the cooling water, in the tubes", gv("K", "condenser", "h_tube"), "W/(m2 K)", C),
        eng("base: film Reynolds number", gv("K", "condenser", "Re_film"), "-", C),
        eng("base: U", gv("K", "condenser", "U"), "W/(m2 K)", C), eng("base: area", gv("K", "condenser", "A"), "m2", C), eng("base: tubes", gv("K", "condenser", "nTubes"), "-", C),
        eng("partial condenser (C1): duty", Q("C1"), "kW", "recorded run C1"),
        pg("partial against total: duty difference", Q("C1") === null || gk("K", "Q_condenser_kW") === null ? null : Q("C1")! - gk("K", "Q_condenser_kW")!, "kW", "C1 - column32"),
        eng("partial condenser: overhead in", c("C1", "T_process_in"), "K", "recorded run C1"), eng("partial condenser: overhead out", c("C1", "T_process_out"), "K", "recorded run C1"),
        eng("partial condenser: log-mean difference", c("C1", "LMTD"), "K", "recorded run C1"), eng("partial condenser: area", c("C1", "A"), "m2", "recorded run C1"),
        eng("partial condenser: tubes", c("C1", "nTubes"), "-", "recorded run C1"), eng("partial condenser: cooling water", c("C1", "mdot_utility"), "kg/s", "recorded run C1"),
        eng("partial condenser: reboiler duty of the column", colRun("C1", "K", "Q_reboiler_kW"), "kW", "recorded run C1"),
        eng("vapor on the shell, vertical tubes (C2): film", c("C2", "h_shell"), "W/(m2 K)", "recorded run C2"),
        eng("C2: U", c("C2", "U"), "W/(m2 K)", "recorded run C2"), eng("C2: area", c("C2", "A"), "m2", "recorded run C2"), eng("C2: tubes", c("C2", "nTubes"), "-", "recorded run C2"),
        eng("C2: film Reynolds number", c("C2", "Re_film"), "-", "recorded run C2"),
        eng("vapor in vertical tubes, water on the shell (C3): film of the vapor", c("C3", "h_tube"), "W/(m2 K)", "recorded run C3"),
        eng("C3: film of the cooling water", c("C3", "h_shell"), "W/(m2 K)", "recorded run C3"), eng("C3: U", c("C3", "U"), "W/(m2 K)", "recorded run C3"),
        eng("C3: area", c("C3", "A"), "m2", "recorded run C3"), eng("C3: tubes", c("C3", "nTubes"), "-", "recorded run C3"), eng("C3: film Reynolds number", c("C3", "Re_film"), "-", "recorded run C3"),
        pg("area, vertical shell side over base", ratio(c("C2", "A"), gv("K", "condenser", "A")), "-", "C2 / column32"),
        pg("area, vertical tubes over base", ratio(c("C3", "A"), gv("K", "condenser", "A")), "-", "C3 / column32"),
        eng("colder coolant (C5): log-mean difference", c("C5", "LMTD"), "K", "recorded run C5"), eng("C5: area", c("C5", "A"), "m2", "recorded run C5"),
        eng("C5: cooling flow", c("C5", "mdot_utility"), "kg/s", "recorded run C5"), eng("C5: tube pressure drop", c("C5", "dP_tube"), "kPa", "recorded run C5"),
        eng("base: bill of the cooling water", bill("base", "K", "condenser"), "EUR/h", "recorded run base"), eng("C5: bill of the chilled water", bill("C5", "K", "condenser"), "EUR/h", "recorded run C5"),
        pg("C5: bill over base", ratio(bill("C5", "K", "condenser"), bill("base", "K", "condenser")), "-", "C5 / base"),
        pg("C5: area over base", ratio(c("C5", "A"), gv("K", "condenser", "A")), "-", "C5 / column32"),
        pg("C5: flow over base", ratio(c("C5", "mdot_utility"), gv("K", "condenser", "mdot_utility")), "-", "C5 / column32"),
        pg("C5: tube pressure drop over base", ratio(c("C5", "dP_tube"), gv("K", "condenser", "dP_tube")), "-", "C5 / column32"),
      ];
    }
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

// ---- step 8 and 9: the condenser and the decision tables --------------------------------------------

/** ENGINE (recorded run): the warnings the engine printed for the condenser of a run, verbatim. */
export const condenserWarnings = (name: string): string[] => advisories(name, "K", "condenser");

const f = (v: number | null | undefined, d = 4): string => (typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(d))) : "—");
export interface DecisionRow { criterion: string; left: string; right: string; source: string; resolves: () => boolean }
/** The engine's sentence without its fixed prefix (which unit) and its fixed tail (nothing was substituted). */
const clean = (s: string): string => s.replace(/^ShellTubeHX: column '[^']*' (reboiler|condenser) \(design\): /, "").replace(/\s*Nothing was substituted.*$/, "");
const stopped = (name: string, w: Which): string => { const s = stopSentence(name, w, "reboiler"); return s ? "not sized: " + clean(s) : "—"; };

/** The reboiler's decision table: ENGINE ROWS ONLY (a rule of practice has no row here without a source that was read). */
export function reboilerDecisionRows(): DecisionRow[] {
  const A = (n: string, w: Which): string => (run(n, w)?.items.reboiler.sized ? `${f(rv(n, w, "reboiler", "A"))} m2` : stopped(n, w));
  const ok = (...v: (number | null)[]) => () => v.every((x) => x !== null);
  return [
    { criterion: "large temperature difference (medium-pressure steam)", left: `${A("V1", "K")}; flux over critical flux ${f(rv("V1", "K", "reboiler", "fluxOverCHF"))}`, right: A("V1", "T"), source: "recorded run V1", resolves: () => run("V1", "K") !== null && run("V1", "T") !== null },
    { criterion: "design temperature difference (low-pressure steam)", left: `${f(gv("K", "reboiler", "A"))} m2`, right: `${f(gv("T", "reboiler", "A"))} m2`, source: "stored results of column32 and column32b", resolves: ok(gv("K", "reboiler", "A"), gv("T", "reboiler", "A")) },
    { criterion: "small temperature difference (column at the higher pressures)", left: `${A("V2", "K")}; ${A("V3", "K")}`, right: `${A("V2", "T")}; ${A("V3", "T")}`, source: "recorded runs V2 and V3 (weeping trays beside them in step 6)", resolves: () => run("V2", "T") !== null && run("V3", "T") !== null },
    { criterion: "vaporized fraction", left: "all the boil-up, from a pool", right: `${f(gv("T", "reboiler", "exitVapourFraction"))} of the circulation, a result of the loop`, source: "stored results of column32b (exitVapourFraction)", resolves: ok(gv("T", "reboiler", "exitVapourFraction")) },
    { criterion: "vacuum (the column at the lowest pressure of the chapter)", left: `${A("V4", "K")}; shell over bundle ${f(ratio(rv("V4", "K", "reboiler", "kettleShellID"), rv("V4", "K", "reboiler", "shellID")))}`, right: `${A("V4", "T")}; flux over critical flux ${f(rv("V4", "T", "reboiler", "fluxOverCHF"))}, mass flux over mist bound ${f(rv("V4", "T", "reboiler", "massFluxOverMist"))}`, source: "recorded run V4", resolves: () => run("V4", "T") !== null },
    { criterion: "what the loop needs from its lines", left: "nothing", right: `a return line the loop can carry: ${A("V5", "T")} with the narrower one; ${stopped("V6", "T")}`, source: "recorded runs V5 and V6", resolves: () => run("V6", "T") !== null },
    { criterion: "clean against dirty overall coefficient (declared fouling)", left: `${f(gv("K", "reboiler", "U_clean"))} to ${f(gv("K", "reboiler", "U"))} W/(m2 K)`, right: `${f(gv("T", "reboiler", "U_clean"))} to ${f(gv("T", "reboiler", "U"))} W/(m2 K)`, source: "stored results (the resistances are inputs of the case)", resolves: ok(gv("K", "reboiler", "U_clean"), gv("T", "reboiler", "U_clean")) },
    { criterion: "bare-module cost of the area", left: `${f(gc("K", "reboiler", "bareModule"))} EUR`, right: `${f(gc("T", "reboiler", "bareModule"))} EUR`, source: "stored results (the curve reads the area alone)", resolves: ok(gc("K", "reboiler", "bareModule"), gc("T", "reboiler", "bareModule")) },
    { criterion: "wall temperature", left: `${f(gv("K", "reboiler", "T_wall"))} K`, right: `${f(gv("T", "reboiler", "T_wall"))} K`, source: "stored results", resolves: ok(gv("K", "reboiler", "T_wall"), gv("T", "reboiler", "T_wall")) },
  ];
}
/** The condenser's decision table, engine rows only. */
export function condenserDecisionRows(): DecisionRow[] {
  const cv = (n: string, k: string): number | null => rv(n, "K", "condenser", k);
  return [
    { criterion: "total or partial condenser", left: `duty ${f(gk("K", "Q_condenser_kW"))} kW; area ${f(gv("K", "condenser", "A"))} m2 (total)`, right: `duty ${f(colRun("C1", "K", "Q_condenser_kW"))} kW; area ${f(cv("C1", "A"))} m2 (partial)`, source: "stored results and recorded run C1", resolves: () => cv("C1", "A") !== null },
    { criterion: "vapor on the outside of horizontal tubes, of vertical tubes, inside vertical tubes", left: `${f(gv("K", "condenser", "h_shell"))}, ${f(cv("C2", "h_shell"))} and ${f(cv("C3", "h_tube"))} W/(m2 K)`, right: `${f(gv("K", "condenser", "A"))}, ${f(cv("C2", "A"))} and ${f(cv("C3", "A"))} m2`, source: "stored results and recorded runs C2 and C3", resolves: () => cv("C3", "A") !== null },
    { criterion: "condensation inside horizontal tubes", left: stopSentenceOf("C4"), right: "", source: "recorded run C4", resolves: () => run("C4", "K") !== null },
    { criterion: "a colder coolant", left: `cooling water: area ${f(gv("K", "condenser", "A"))} m2, ${f(bill("base", "K", "condenser"))} EUR/h`, right: `chilled water: area ${f(cv("C5", "A"))} m2, ${f(bill("C5", "K", "condenser"))} EUR/h`, source: "recorded runs base and C5", resolves: () => cv("C5", "A") !== null && bill("C5", "K", "condenser") !== null },
    { criterion: "a condensate at 25 degrees Celsius", left: `condenser and subcooler: ${f(pairBill())} EUR/h`, right: `one exchanger on chilled water: ${f(singleBill())} EUR/h`, source: "recorded runs of column47_decanter_subcooler", resolves: () => zoneRows("Z0").length === 2 },
  ];
}
function stopSentenceOf(name: string): string { const s = run(name, "K")?.items.condenser.notSized; return s ? "not sized: " + clean(s) : "—"; }
/** ENGINE (recorded run): the engine's sentence for a condenser it did not size. */
export function condenserStopSentence(name: string): string | null { return run(name, "K")?.items.condenser.notSized ?? null; }

// ---- the problems of the chapter (page arithmetic on rows) ---------------------------------------

/** PAGE: the worked solutions of the three problems, from the rows. */
export function problemSolutions(): Record<number, { lines: string[]; error: string }> {
  const Q = gv("K", "reboiler", "Q_kW"), F = gv("K", "reboiler", "F"), Uk = gv("K", "reboiler", "U"), Ut = gv("T", "reboiler", "U"), L = gv("K", "reboiler", "LMTD");
  const Ak = Q !== null && Uk !== null && L !== null && F !== null ? (Q * 1000) / (Uk * F * L) : null;
  const At = Q !== null && Ut !== null && L !== null && F !== null ? (Q * 1000) / (Ut * F * L) : null;
  const Treq = gv("T", "reboiler", "A_required");
  const Ueff = Q !== null && Treq !== null && L !== null ? (Q * 1000) / (Treq * L) : null;
  const diffs = DP_TERMS.map((k) => ({ k, d: (rv("V5", "T", "reboiler", k) ?? NaN) - (gv("T", "reboiler", k) ?? NaN) })).sort((a, b) => b.d - a.d);
  const bal = pressureBalance();
  const v3 = stopSentence("V3", "T", "reboiler");
  return {
    1: { lines: [
      `Kettle: A = Q / (U F LMTD) = ${f(Ak)} m2 against the engine's A_required of ${f(gv("K", "reboiler", "A_required"))} m2.`,
      `Thermosiphon, with its U of the boiling zone: ${f(At)} m2 against the engine's A_required of ${f(Treq)} m2, a ratio of ${f(ratio(Treq, At))}.`,
      `The area the engine finds corresponds to one mean coefficient of ${f(Ueff)} W/(m2 K), between the heating zone's and the boiling zone's.`,
    ], error: "Using the boiling zone's U over the whole tube: the part of the tube that only heats the liquid has a much smaller U, and the area comes out too small." },
    2: { lines: [
      `Sum of the six terms of the shipped loop: ${f(bal.sum)} kPa, equal to the liquid leg of ${f(bal.liquidLeg)} kPa.`,
      `With the narrower return line (recorded run V5) the term that rose most is the ${DP_WORDS[diffs[0]!.k]}, by ${f(diffs[0]!.d)} kPa.`,
    ], error: "Expecting the sum to rise: the liquid leg is fixed by the lines' heights, so the circulation falls until the sum is again the leg." },
    3: { lines: [
      `Thermosiphon area on the recorded scan: sized up to ${f(REBOILER_RUNS.pressureScan.filter((r) => r.T.reboilerSized).slice(-1)[0]?.P_bar)} bar and stopped from the next point on.`,
      `At the highest pressure of the chapter the engine's sentence reads: ${v3 ? clean(v3) : "—"}`,
    ], error: "Reading the stop as a failure of the column: the column is solved and sized at every point; only the balance of the loop returns no root." },
  };
}
