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
  rankineCycleFacts -- what the chapter "Electricity from heat: the steam
  cycle" (tool id `rankine-cycle`, Thermodynamics family; BACKLOG C675, design
  docs/design/c675-rankine-chapter.md) reads from its engine runs, and the
  arithmetic the page does on them, as pure functions so a test holds them
  without a browser.

  ENGINE.  Two runs.
    (C) steady/power/rankine05_condensing_cycle: the closed cycle feedPump ->
        boiler -> steamTurbine -> condenser, water on IAPWS-IF97, the turbine
        given its exhaust pressure (src/unitOperations/rotating/Turbine.cpp).
        From it: the four stream rows (T, P, vf, H, F_mass), the unit kpis
        (Q_kW, W_shaft_kW, T_out_isen, eta_isen, Tsat), the plant boundary
        (globalEnergyBoundary), the cooling-water allocation and the unit rows
        of the second-law ledger (reports/balances/entropyBalance_byUnit.csv,
        exergyBalance_byUnit.csv; written by src/reporting/SecondLawLedger.cpp).
    (D) props/steam/steam04_rankine_dome (choupoProps): the saturation dome
        (saturation.csv), the 80 bar boiler isobar (isobar.csv) and the dome
        at the boiler's saturation temperature (plateau.csv).

  PAGE.  Specific values from flows (h = H / m, s = S / m), the sums of the
  cycle, the thermal efficiency, the two Carnot efficiencies and the mean
  temperature of heat addition, the isentropic exhaust enthalpy, the cooling
  water per kg of steam.  ONE function per repeated quantity (`efficiency`,
  `quality`, `carnotExtreme`, `carnotMean`, `specific`): every figure, table
  and sentence of the page calls it, so one number has one value.

  THE CONVENTION (SecondLawLedger.cpp, Theory Guide sec:thermo-system-balances):
  a declared duty is priced at the unit's stream temperature, the hottest for
  a heat received and the coldest for a heat rejected.  The boiler's heat is
  therefore priced at the steam temperature and the condenser's at the
  condensate temperature; a furnace and a river are outside the boundary.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import type { ScalarOverride } from "../../case/methodRun.js";
import { deviceFacts, ledgerRow, type DeviceFacts, type LedgerRow } from "./thermodynamicSystemFacts.js";

export const RANKINE_WITNESS = "steady/power/rankine05_condensing_cycle";
export const DOME_WITNESS = "props/steam/steam04_rankine_dome";
export const FLOWSHEET_FILE = "system/flowsheetDict";

/** The four devices and the four stream names of the witness, as its flowsheetDict gives them. */
export const PUMP = { unit: "feedPump", inlet: "condensate", outlet: "feedwater" } as const;
export const BOILER = { unit: "boiler", inlet: "feedwater", outlet: "superheatedSteam" } as const;
export const TURBINE = { unit: "steamTurbine", inlet: "superheatedSteam", outlet: "wetExhaust" } as const;
export const CONDENSER = { unit: "condenser", inlet: "wetExhaust", outlet: "condensate" } as const;

/** The numbered states of the cycle, in the order the working fluid meets them. */
export const STATES = [
  { n: 1, stream: PUMP.inlet, role: "saturated liquid leaving the condenser" },
  { n: 2, stream: PUMP.outlet, role: "compressed liquid leaving the pump" },
  { n: 3, stream: BOILER.outlet, role: "superheated steam leaving the boiler" },
  { n: 4, stream: TURBINE.outlet, role: "wet exhaust leaving the turbine" },
] as const;

export const ENTROPY_LEDGER = "balances/entropyBalance_byUnit.csv";
export const EXERGY_LEDGER = "balances/exergyBalance_byUnit.csv";
export const PLANT_ROW = "PLANT";

/** PAGE assumptions of the comparison with a real source and sink (Carnot, T2). */
export const ASSUMED_SOURCE_T = 1500;     // K, a furnace
export const ASSUMED_SINK_T = 288.15;     // K, a river at 15 degC

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const all = (...v: (number | null)[]): boolean => v.every((x) => x !== null);

// ---- the five knobs of section 5.1 of the design (each a key of the case) -------

export interface KnobSpec {
  id: "boilerPressure" | "steamTemperature" | "condenserPressure" | "turbineEta" | "pumpEta";
  key: string; occurrence: number; unit: string;
  /** the value the shipped case declares (a test holds it against the case text) */
  declared: number; min: number; max: number;
}

export const KNOBS: readonly KnobSpec[] = [
  { id: "boilerPressure", key: "P_out", occurrence: 1, unit: "bar", declared: 80, min: 10, max: 200 },
  { id: "steamTemperature", key: "outletT", occurrence: 1, unit: "K", declared: 773.15, min: 373.15, max: 893.15 },
  { id: "condenserPressure", key: "P_out", occurrence: 2, unit: "bar", declared: 0.1, min: 0.03, max: 1 },
  { id: "turbineEta", key: "eta", occurrence: 2, unit: "", declared: 0.85, min: 0.6, max: 1 },
  { id: "pumpEta", key: "eta", occurrence: 1, unit: "", declared: 0.8, min: 0.5, max: 1 },
];

/** Overrides of the witness for the knob values given (a missing id keeps the case's own). */
export function knobOverrides(values: Partial<Record<KnobSpec["id"], number>>): ScalarOverride[] {
  return KNOBS.filter((k) => values[k.id] !== undefined).map((k) => ({
    file: FLOWSHEET_FILE, key: k.key, value: values[k.id]!, occurrence: k.occurrence, unit: k.unit,
  }));
}

// ---- other heat sources (section 3.10 of the design) ----------------------------

/** A source of heat other than the base boiler, as the knob values the engine can follow.  The numbers are
 *  ASSUMPTIONS of the page (the page marks them so): illustrative steam conditions, no source is cited for them.
 *  A saturated source sits a tenth of a kelvin above the saturation temperature of its pressure, because the
 *  engine refuses a boiler outlet that lies on the liquid side of the saturation line (measured 2026-12-14,
 *  fixtures c675_refusal_wet_inlet.json and the 453.0 K geothermal try). */
export interface HeatSource {
  id: "solar" | "nuclear" | "geothermal";
  label: string;
  /** the knob values the button writes; the others return to the case's own */
  knobs: Partial<Record<KnobSpec["id"], number>>;
}
export const HEAT_SOURCES: readonly HeatSource[] = [
  { id: "solar", label: "concentrated solar", knobs: { boilerPressure: 100, steamTemperature: 813.15 } },
  { id: "nuclear", label: "nuclear (pressurized water), saturated steam", knobs: { boilerPressure: 65, steamTemperature: 554.1 } },
  { id: "geothermal", label: "geothermal, saturated steam", knobs: { boilerPressure: 10, steamTemperature: 453.15 } },
];

/** The five knob values of a source: the case's own, then the source's. */
export function sourceKnobValues(s: HeatSource): Record<KnobSpec["id"], number> {
  return { ...Object.fromEntries(KNOBS.map((k) => [k.id, k.declared])), ...s.knobs } as Record<KnobSpec["id"], number>;
}

/** What a source's run shows: ENGINE rows and the page's one `efficiency` and `exhaustMoisture`. */
export interface SourceRow {
  T3: number | null; P3: number | null; vf3: number | null;
  efficiency: number | null; moisture: number | null;
}
export function sourceRow(r: RunResult | null | undefined): SourceRow {
  const s3 = states(r)[2]!;
  return { T3: s3.T, P3: s3.P, vf3: s3.vf, efficiency: efficiency(r), moisture: exhaustMoisture(r) };
}

// ---- the devices and the states -------------------------------------------------

export interface CycleDevices { pump: DeviceFacts; boiler: DeviceFacts; turbine: DeviceFacts; condenser: DeviceFacts }

export function cycleDevices(r: RunResult | null | undefined): CycleDevices {
  return {
    pump: deviceFacts(r, PUMP), boiler: deviceFacts(r, BOILER),
    turbine: deviceFacts(r, TURBINE), condenser: deviceFacts(r, CONDENSER),
  };
}

/** The circulating mass flow, kg/s: the condensate's F_mass (fixed by the tear seed, no feed). */
export function circulatingMass(r: RunResult | null | undefined): number | null {
  return fin(r?.streams.find((s) => s.name === PUMP.inlet)?.F_mass);
}

/** PAGE: a kW as kJ per kg of steam. */
export function perKg(kW: number | null, r: RunResult | null | undefined): number | null {
  const m = circulatingMass(r);
  return kW !== null && m !== null && m > 0 ? kW / m : null;
}

export interface StateRow {
  n: number; stream: string; role: string;
  /** ENGINE */
  T: number | null; P: number | null; vf: number | null; H_kW: number | null; S_W_per_K: number | null;
  /** PAGE: kJ/kg and kJ/(kg K) */
  h: number | null; s: number | null;
}

/** The entropy flow of state n from the ledger: the pump's inlet and outlet, the boiler's and the
 *  turbine's outlet (a state is the outlet of the device before it, the first the pump's inlet). */
function stateEntropy(d: CycleDevices, n: number): number | null {
  return n === 1 ? d.pump.ledger.S_in : n === 2 ? d.pump.ledger.S_out
    : n === 3 ? d.boiler.ledger.S_out : d.turbine.ledger.S_out;
}

/** The four states of the cycle: stream rows, ledger entropy, and the specific values of the page. */
export function states(r: RunResult | null | undefined): StateRow[] {
  const d = cycleDevices(r);
  const m = circulatingMass(r);
  return STATES.map((st) => {
    const s = r?.streams.find((x) => x.name === st.stream);
    const H = fin(s?.H_kW), S = stateEntropy(d, st.n);
    const per = (x: number | null, scale: number): number | null => (x !== null && m !== null && m > 0 ? x / m / scale : null);
    return {
      n: st.n, stream: st.stream, role: st.role,
      T: fin(s?.T), P: fin(s?.P), vf: fin(s?.vf), H_kW: H, S_W_per_K: S, h: per(H, 1), s: per(S, 1000),
    };
  });
}

/** `specific` of one state, by number: the page's one source of h and s per kg. */
export function specific(r: RunResult | null | undefined, n: 1 | 2 | 3 | 4): StateRow {
  return states(r)[n - 1]!;
}

// ---- the sums of the cycle ------------------------------------------------------

export interface CycleBalance {
  /** ENGINE kpis, kW, positive into the working fluid */
  Qboiler: number | null; Qcondenser: number | null; Wturbine: number | null; Wpump: number | null;
  /** PAGE: their sum, kW (zero when the loop closes) */
  sum: number | null;
  /** ENGINE: the plant boundary line, kW */
  boundaryHeat: number | null; boundaryWork: number | null; boundaryResidual: number | null;
}

export function cycleBalance(r: RunResult | null | undefined): CycleBalance {
  const d = cycleDevices(r);
  const Qb = d.boiler.Q, Qc = d.condenser.Q, Wt = d.turbine.W, Wp = d.pump.W;
  const g = r?.globalEnergyBoundary;
  return {
    Qboiler: Qb, Qcondenser: Qc, Wturbine: Wt, Wpump: Wp,
    sum: all(Qb, Qc, Wt, Wp) ? Qb! + Qc! + Wt! + Wp! : null,
    boundaryHeat: fin(g?.Q_heat_kW), boundaryWork: fin(g?.W_shaft_kW), boundaryResidual: fin(g?.residual_kW),
  };
}

/** PAGE: the net work delivered, kW (positive): the turbine's work less the pump's. */
export function netWork(r: RunResult | null | undefined): number | null {
  const b = cycleBalance(r);
  return all(b.Wturbine, b.Wpump) ? -b.Wturbine! - b.Wpump! : null;
}

/** PAGE: the thermal efficiency, net work / boiler heat (a fraction).  ONE definition. */
export function efficiency(r: RunResult | null | undefined): number | null {
  const b = cycleBalance(r);
  const w = netWork(r);
  return w !== null && b.Qboiler !== null && b.Qboiler > 0 ? w / b.Qboiler : null;
}

/** PAGE: the heat rejected to the cooling water as a fraction of the boiler heat. */
export function rejectedFraction(r: RunResult | null | undefined): number | null {
  const b = cycleBalance(r);
  return b.Qcondenser !== null && b.Qboiler !== null && b.Qboiler > 0 ? -b.Qcondenser / b.Qboiler : null;
}

/** PAGE: the back-work ratio, pump work / turbine work. */
export function backWorkRatio(r: RunResult | null | undefined): number | null {
  const b = cycleBalance(r);
  return all(b.Wpump, b.Wturbine) && b.Wturbine! < 0 ? b.Wpump! / -b.Wturbine! : null;
}

/** ENGINE: the quality of the exhaust, the vapour fraction of the turbine's outlet (a pure fluid: mole = mass fraction). */
export function quality(r: RunResult | null | undefined): number | null {
  return fin(r?.streams.find((s) => s.name === TURBINE.outlet)?.vf);
}

// ---- the two Carnot efficiencies ------------------------------------------------

/** PAGE: 1 - T_cold / T_hot, the Carnot efficiency of two temperatures (K). */
export function carnot(Tcold: number | null, Thot: number | null): number | null {
  return Tcold !== null && Thot !== null && Thot > 0 ? 1 - Tcold / Thot : null;
}

/** ENGINE-priced temperature of the condenser: the condensate (state 1), K. */
export function condenserTemperature(r: RunResult | null | undefined): number | null {
  return specific(r, 1).T;
}

/** (a) Carnot between the hottest and the coldest temperature of the working fluid. */
export function carnotExtreme(r: RunResult | null | undefined): number | null {
  return carnot(condenserTemperature(r), specific(r, 3).T);
}

/** PAGE: the mean temperature of heat addition, T_m = Q_boiler / (S_out - S_in) of the boiler's ledger row, K. */
export function meanHeatTemperature(r: RunResult | null | undefined): number | null {
  const l = deviceFacts(r, BOILER).ledger;
  const Q = cycleBalance(r).Qboiler;
  return all(l.S_in, l.S_out, Q) && l.S_out! > l.S_in! ? (1000 * Q!) / (l.S_out! - l.S_in!) : null;
}

/** (b) Carnot with the mean temperature of heat addition: the efficiency of the reversible cycle that
 *  receives the same heat at T_m and rejects it at the condenser temperature. */
export function carnotMean(r: RunResult | null | undefined): number | null {
  return carnot(condenserTemperature(r), meanHeatTemperature(r));
}

/** PAGE: Carnot between an assumed source and sink (the boundary drawn at a furnace and a river). */
export function carnotAssumed(): number {
  return 1 - ASSUMED_SINK_T / ASSUMED_SOURCE_T;
}

// ---- the entropy account and the exergy account -----------------------------------

export interface EntropyAccount {
  /** ENGINE, W/K: entropy received with the boiler heat, generated per device, and leaving with the condenser heat */
  inWithHeat: number | null; outWithHeat: number | null;
  generated: { unit: string; S_gen: number | null }[];
  plant: LedgerRow;
}

export function entropyAccount(r: RunResult | null | undefined): EntropyAccount {
  const d = cycleDevices(r);
  const plant = ledgerRow(r, PLANT_ROW);
  return {
    inWithHeat: d.boiler.ledger.SQ, outWithHeat: d.condenser.ledger.SQ,
    generated: [PUMP, BOILER, TURBINE, CONDENSER].map((u) => ({ unit: u.unit, S_gen: deviceFacts(r, u).ledger.S_gen })),
    plant,
  };
}

export interface ExergyRow { unit: string; destroyed: number | null }

/** ENGINE: the exergy destroyed per device, kW, from exergyBalance_byUnit.csv. */
export function exergyDestroyed(r: RunResult | null | undefined): { rows: ExergyRow[]; T0: number | null } {
  const files = r?.reportFiles;
  const key = files && Object.keys(files).find((k) => k === EXERGY_LEDGER || k.endsWith("/" + EXERGY_LEDGER));
  const tab = key !== undefined ? parseCsv(files![key]!) : null;
  const rows = [PUMP, BOILER, TURBINE, CONDENSER].map((u) => ({
    unit: u.unit, destroyed: tab ? fin(num(tab.rows.find((x) => x["unit"] === u.unit)?.["Ex_destroyed_kW"])) : null,
  }));
  const meta = key !== undefined ? files![key.replace("_byUnit.csv", ".meta")] : undefined;
  const t0 = meta === undefined ? null : /T0_K\s*[:=,]?\s*([0-9.]+)/.exec(meta)?.[1];
  return { rows, T0: t0 ? Number(t0) : null };
}

// ---- the isentropic exhaust ------------------------------------------------------

export interface IsentropicExhaust {
  /** ENGINE: the isentropic exhaust temperature, K; the isentropic efficiency */
  T: number | null; eta: number | null;
  /** PAGE: s_4s = s_3, kJ/(kg K); h_4s = h_3 + w_t / eta, kJ/kg; the isentropic drop h_3 - h_4s, kJ/kg */
  s: number | null; h: number | null; drop: number | null;
}

export function isentropicExhaust(r: RunResult | null | undefined): IsentropicExhaust {
  const k = r?.kpis?.[TURBINE.unit];
  const eta = fin(k?.["eta_isen"]);
  const s3 = specific(r, 3);
  const w = perKg(cycleBalance(r).Wturbine, r);
  const h = all(s3.h, w, eta) && eta! > 0 ? s3.h! + w! / eta! : null;
  return { T: fin(k?.["T_out_isen"]), eta, s: s3.s, h, drop: h !== null && s3.h !== null ? s3.h - h : null };
}

// ---- the cooling water ------------------------------------------------------------

export interface CoolingWater {
  /** ENGINE: kg/s allocated to the condenser duty, and the duty it serves, kW */
  kg_s: number | null; duty_kW: number | null;
  /** PAGE: kg of cooling water per kg of steam */
  perKgSteam: number | null;
}

export function coolingWater(r: RunResult | null | undefined): CoolingWater {
  const row = r?.utilityAllocation?.find((u) => u.unit === CONDENSER.unit);
  const m = circulatingMass(r), kg = fin(row?.kg_s);
  return { kg_s: kg, duty_kW: fin(row?.duty_kW), perKgSteam: kg !== null && m !== null && m > 0 ? kg / m : null };
}

// ---- the saturation dome and the boiler isobar ------------------------------------

export interface Table { head: string[]; rows: Record<string, string>[] }

export function parseCsv(text: string): Table {
  const lines = text.split("\n").map((l) => l.trim()).filter((l) => l !== "");
  const head = (lines[0] ?? "").split(",");
  return { head, rows: lines.slice(1).map((l) => Object.fromEntries(l.split(",").map((c, i) => [head[i] ?? String(i), c]))) };
}
const num = (v: string | undefined): number => (v === undefined || v.trim() === "" ? NaN : Number(v));

export function csvOf(r: RunResult | null | undefined, name: string): Table | null {
  const f = r?.csvFiles;
  const key = f && Object.keys(f).find((k) => k === name || k.endsWith("/" + name));
  return key !== undefined ? parseCsv(f![key]!) : null;
}

export interface DomePoint {
  /** K; kJ/(kg K); kJ/kg; Pa */
  T: number; s_f: number; s_g: number; h_f: number; h_g: number; psat: number;
}
export interface IsobarPoint { T: number; region: number; h: number; s: number }

/** ENGINE: the saturation dome, in the units the page draws (kJ/kg, kJ/(kg K)), from saturation.csv (SI). */
export function dome(r: RunResult | null | undefined, file = "saturation.csv"): DomePoint[] {
  const t = csvOf(r, file);
  if (!t) return [];
  return t.rows.map((x) => ({
    T: num(x["T"]), psat: num(x["psat"]), s_f: num(x["s_f"]) / 1000, s_g: num(x["s_g"]) / 1000,
    h_f: num(x["h_f"]) / 1000, h_g: num(x["h_g"]) / 1000,
  })).filter((p) => [p.T, p.s_f, p.s_g, p.h_f, p.h_g].every(Number.isFinite));
}

/** ENGINE: the boiler isobar from isobar.csv. */
export function isobar(r: RunResult | null | undefined): IsobarPoint[] {
  const t = csvOf(r, "isobar.csv");
  if (!t) return [];
  return t.rows.map((x) => ({ T: num(x["T"]), region: num(x["region"]), h: num(x["h"]) / 1000, s: num(x["s"]) / 1000 }))
    .filter((p) => [p.T, p.h, p.s].every(Number.isFinite));
}

/** ENGINE: the two ends of the boiler's plateau (saturated liquid and vapour at the isobar's saturation
 *  temperature), from the operation `plateau` of the dome case: never an interpolation of the page. */
export function plateau(r: RunResult | null | undefined): { T: number; s_f: number; s_g: number; h_f: number; h_g: number } | null {
  const p = dome(r, "plateau.csv")[0];
  return p ? { T: p.T, s_f: p.s_f, s_g: p.s_g, h_f: p.h_f, h_g: p.h_g } : null;
}

/** PAGE: the dome's critical-end temperature is not drawn beyond its last row; the temperature span of the dome, K. */
export function domeSpan(points: readonly DomePoint[]): { Tmin: number; Tmax: number } | null {
  if (points.length === 0) return null;
  return { Tmin: Math.min(...points.map((p) => p.T)), Tmax: Math.max(...points.map((p) => p.T)) };
}

/** PAGE: the quality of a state inside the dome from its enthalpy and the saturation enthalpies at its
 *  temperature, x = (h - h_f) / (h_g - h_f): the second route to the exhaust's quality (identity I6). */
export function qualityFromEnthalpy(h: number | null, hf: number | null, hg: number | null): number | null {
  return all(h, hf, hg) && hg! > hf! ? (h! - hf!) / (hg! - hf!) : null;
}

// ---- R3: the knob panel's bounds, the exhaust moisture and the predictions -----------

/** ASSUMPTION of the page: the steam is offered from this many kelvin above the saturation
 *  temperature of the boiler pressure of the LAST run (below it the boiler delivers liquid
 *  and the turbine refuses by name). */
export const SUPERHEAT_MARGIN_K = 10;

/** PAGE: the lowest steam temperature the knob offers, K: the saturation temperature of the last
 *  run (a kpi of the boiler) plus the margin, rounded up to 0.01 K; the knob's own bound while no run is in. */
export function steamTemperatureMin(r: RunResult | null | undefined): number {
  const ts = fin(r?.kpis?.[BOILER.unit]?.["Tsat"]);
  const spec = KNOBS.find((k) => k.id === "steamTemperature")!;
  return ts === null ? spec.min : Math.min(spec.max, Math.ceil((ts + SUPERHEAT_MARGIN_K) * 100) / 100);
}

/** PAGE: the liquid fraction of the exhaust (mass), 1 - x, from the one `quality`. */
export function exhaustMoisture(r: RunResult | null | undefined): number | null {
  const x = quality(r);
  return x === null ? null : 1 - x;
}

/** PAGE: the index of the choice nearest to `value` (the answer the run supports among numeric options). */
export function nearestChoice(value: number | null, choices: readonly number[]): number | null {
  if (value === null) return null;
  let best = 0;
  choices.forEach((c, i) => { if (Math.abs(c - value) < Math.abs(choices[best]! - value)) best = i; });
  return best;
}

/** PAGE: prediction B.  Options [rises+drier, rises+wetter, falls+drier, falls+wetter], the lowered
 *  condenser pressure against the base, from the efficiencies and the exhaust qualities of the two runs. */
export function observedVacuum(base: RunResult | null | undefined, lowered: RunResult | null | undefined): number | null {
  const e0 = efficiency(base), e1 = efficiency(lowered), x0 = quality(base), x1 = quality(lowered);
  if (!all(e0, e1, x0, x1)) return null;
  return (e1! > e0! ? 0 : 2) + (x1! > x0! ? 0 : 1);
}

/** PAGE: prediction C.  Options [drier, wetter, the same], the doubled boiler pressure against the base. */
export function observedPressure(base: RunResult | null | undefined, raised: RunResult | null | undefined): number | null {
  const x0 = quality(base), x1 = quality(raised);
  if (!all(x0, x1)) return null;
  return x1! > x0! + 1e-9 ? 0 : x1! < x0! - 1e-9 ? 1 : 2;
}

/** PAGE: prediction D.  Options [the weak pump hurts more, the weak turbine hurts more, they hurt the same]. */
export function observedWeakDevice(base: RunResult | null | undefined, weakPump: RunResult | null | undefined,
  weakTurbine: RunResult | null | undefined): number | null {
  const e = efficiency(base), p = efficiency(weakPump), t = efficiency(weakTurbine);
  if (!all(e, p, t)) return null;
  const dp = e! - p!, dt = e! - t!;
  return Math.abs(dp - dt) < 1e-6 ? 2 : dp > dt ? 0 : 1;
}

/** PAGE: prediction E.  Options [yes, no: it stays below]; reaches means within a tenth of a percentage point. */
export function observedReachesCarnot(reversible: RunResult | null | undefined): number | null {
  const e = efficiency(reversible), c = carnotExtreme(reversible);
  if (!all(e, c)) return null;
  return Math.abs(e! - c!) < 1e-3 ? 0 : 1;
}

/** The properties case's dictionary, the file its boiler isobar and plateau are declared in. */
export const PROPS_FILE = "system/propsDict";

/** Overrides of the dome case that move the boiler isobar to the boiler pressure `bar` and the plateau to the
 *  saturation temperature `tsat` (K, the boiler's kpi of the cycle's run); none at the case's own 80 bar, so the
 *  recorded run and the base page are the same run. */
export function domeOverrides(bar: number | null, tsat: number | null): ScalarOverride[] {
  const own = KNOBS.find((k) => k.id === "boilerPressure")!.declared;
  if (bar === null || tsat === null || Math.abs(bar - own) < 1e-9) return [];
  return [
    { file: PROPS_FILE, key: "P", value: bar, unit: "bar" },
    { file: PROPS_FILE, key: "from", value: tsat, occurrence: 3, unit: "K" },
    { file: PROPS_FILE, key: "to", value: tsat + 1e-6, occurrence: 3, unit: "K" },
  ];
}
