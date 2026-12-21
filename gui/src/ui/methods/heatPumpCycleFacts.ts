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
  heatPumpCycleFacts -- what the chapter "How a heat pump works" (tool id
  `heat-pump-cycle`; BACKLOG C776, slice A1; design
  docs/design/c776-heat-pumps-and-cold-from-steam.md) reads from its engine runs,
  and the arithmetic the page does on them, as pure functions.

  ENGINE.  Two runs.
    (C) steady/power/heatPump01_ammonia_cycle: ammonia on its reference equation
        (Gao 2023) round expansionValve -> evaporator -> compressor -> condenser.
        From it: the four stream rows (T, P, vf, H_kW, F_mass), the unit kpis
        (W_shaft_kW, Q_kW, Tsat, T_out, T_out_isen, vf) and the plant boundary
        (globalEnergyBoundary residual_kW).
    (D) props/thermo/refEoS03_ammonia_dome (choupoProps): the saturation row of
        the two temperatures the cycle declares (Gao2023_evap.csv, Gao2023_cond.csv:
        T, psat, rhoL, rhoV, hL, hV, sL, sV, in SI).

  LIVE (slices A2, A3).  The page chains two runs: the properties case with the two saturation
  temperatures of the knobs written into its `evap` and `cond` T lines gives the two saturation
  pressures, which the cycle case takes as the valve's P and the compressor's P_out.  The knobs,
  their domain (the measured box of the cycle case's README) and the overrides are ONE table here.

  PAGE.  Specific enthalpy (H_kW / F_mass), the lever rule on enthalpy, the sum of
  the three energy flows, the COP of cooling and of heating and the two Carnot
  bounds.  The COP and the Carnot functions have ONE home, copArithmetic.ts; the
  chapter on the butane splitter imports the same one.  No physics is computed
  here: the engine prints no COP.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import type { DictOverride } from "../../case/methodRun.js";
import { carnotCooling, carnotHeating, copValue } from "./copArithmetic.js";
import { csvOf } from "./rankineCycleFacts.js";
import { ledgerRow } from "./thermodynamicSystemFacts.js";

export const HEATPUMP_WITNESS = "steady/power/heatPump01_ammonia_cycle";
export const DOME_WITNESS = "props/thermo/refEoS03_ammonia_dome";
export const EVAP_ROW = "Gao2023_evap.csv";
export const COND_ROW = "Gao2023_cond.csv";

/** The four devices and the four streams of the witness, as its flowsheetDict names them. */
export const VALVE = { unit: "expansionValve", inlet: "liquidHP", outlet: "twoPhaseLP" } as const;
export const EVAPORATOR = { unit: "evaporator", inlet: "twoPhaseLP", outlet: "vapourLP" } as const;
export const COMPRESSOR = { unit: "compressor", inlet: "vapourLP", outlet: "vapourHP" } as const;
export const CONDENSER = { unit: "condenser", inlet: "vapourHP", outlet: "liquidHP" } as const;

/** The four states in the order the fluid meets them, from the condenser outlet. */
export const STATES = [
  { n: 1, stream: "liquidHP", role: "saturated liquid leaving the condenser" },
  { n: 2, stream: "twoPhaseLP", role: "wet vapour leaving the valve" },
  { n: 3, stream: "vapourLP", role: "saturated vapour leaving the evaporator" },
  { n: 4, stream: "vapourHP", role: "hot vapour leaving the compressor" },
] as const;

/** Number formats of the chapter's cards and of the glass scene: ONE home, so a label is the card's text. */
const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
export const g3 = sig(3), g4 = sig(4), g5 = sig(5);
export const bar = (pa: number | null): number | null => (pa === null ? null : pa / 1e5);

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const all = (...v: (number | null)[]): boolean => v.every((x) => x !== null);

/** ENGINE: a unit's kpi. */
export function kpi(r: RunResult | null | undefined, unit: string, key: string): number | null {
  return fin(r?.kpis?.[unit]?.[key]);
}

export interface StateRow {
  stream: string;
  /** K, Pa, -, kJ/kg */
  T: number | null; P: number | null; vf: number | null; h: number | null;
  /** kW, kg/s: the engine's enthalpy flow and mass flow, for the identity of the valve */
  H_kW: number | null; m: number | null;
}

/** ENGINE rows, PAGE h = H_kW / F_mass: the page's one source of a state's specific enthalpy. */
export function state(r: RunResult | null | undefined, stream: string): StateRow {
  const s = r?.streams.find((x) => x.name === stream);
  const H_kW = fin(s?.H_kW), m = fin(s?.F_mass);
  return {
    stream, T: fin(s?.T), P: fin(s?.P), vf: fin(s?.vf),
    h: all(H_kW, m) && m! > 0 ? H_kW! / m! : null, H_kW, m,
  };
}

/** The three energy flows of the loop, kW, positive INTO the fluid (the engine's own signs). */
export interface Energy { W: number | null; Qe: number | null; Qc: number | null }
export function energy(r: RunResult | null | undefined): Energy {
  return {
    W: kpi(r, COMPRESSOR.unit, "W_shaft_kW"),
    Qe: kpi(r, EVAPORATOR.unit, "Q_kW"),
    Qc: kpi(r, CONDENSER.unit, "Q_kW"),
  };
}

/** PAGE: the sum of the three energy flows (the first law of the closed loop; zero to round-off). */
export function loopSum(e: Energy): number | null {
  return all(e.W, e.Qe, e.Qc) ? e.W! + e.Qe! + e.Qc! : null;
}

/** ENGINE: the residual of the plant boundary (kW). */
export function boundaryResidual(r: RunResult | null | undefined): number | null {
  return fin(r?.globalEnergyBoundary?.residual_kW);
}

/** The two saturation temperatures the run printed (K): the evaporator's and the condenser's `Tsat`. */
export function saturationTemperatures(r: RunResult | null | undefined): { Te: number | null; Tc: number | null } {
  return { Te: kpi(r, EVAPORATOR.unit, "Tsat"), Tc: kpi(r, CONDENSER.unit, "Tsat") };
}

/** PAGE: the COP of cooling and of heating, ONE function (copArithmetic.copValue), on the engine's duties. */
export function cops(e: Energy): { cooling: number | null; heating: number | null } {
  return {
    cooling: all(e.Qe, e.W) ? copValue(e.Qe!, e.W!) : null,
    heating: all(e.Qc, e.W) ? copValue(-e.Qc!, e.W!) : null,
  };
}

/** PAGE: the Carnot bounds between the run's own two saturation temperatures. */
export function carnot(r: RunResult | null | undefined): { cooling: number | null; heating: number | null } {
  const { Te, Tc } = saturationTemperatures(r);
  return all(Te, Tc) && Tc! > Te!
    ? { cooling: carnotCooling(Te!, Tc!), heating: carnotHeating(Te!, Tc!) }
    : { cooling: null, heating: null };
}

/** PAGE: the fraction of the Carnot value the run reaches (cooling), on the same two functions. */
export function carnotFraction(r: RunResult | null | undefined): number | null {
  const c = cops(energy(r)).cooling, b = carnot(r).cooling;
  return all(c, b) ? c! / b! : null;
}

/** One saturation row of the properties case, in the units the page shows (Pa, K, kJ/kg). */
export interface SaturationRow { T: number | null; psat: number | null; hL: number | null; hV: number | null }
export function saturationRow(dome: RunResult | null | undefined, file: string): SaturationRow {
  const row = csvOf(dome, file)?.rows[0];
  const v = (k: string): number | null => (row ? fin(Number(row[k])) : null);
  const hL = v("hL"), hV = v("hV");
  return { T: v("T"), psat: v("psat"), hL: hL === null ? null : hL / 1000, hV: hV === null ? null : hV / 1000 };
}

/** PAGE: the lever rule on enthalpy, x = (h - hL) / (hV - hL), the valve's second route to its vapour fraction. */
export function leverRule(h: number | null, hL: number | null, hV: number | null): number | null {
  return all(h, hL, hV) && hV! > hL! ? (h! - hL!) / (hV! - hL!) : null;
}

/** PAGE: the heat picked up per kg of fluid, from the properties case alone: hV(evaporating) - hL(condensing). */
export function evaporatorFromProperties(dome: RunResult | null | undefined): number | null {
  const e = saturationRow(dome, EVAP_ROW), c = saturationRow(dome, COND_ROW);
  return all(e.hV, c.hL) ? e.hV! - c.hL! : null;
}


// ---- the live knobs (slice A2) --------------------------------------------------------------

export interface KnobSpec {
  id: "evapT" | "condT" | "eta" | "superheat" | "subcool";
  label: string; unit: string;
  /** the value the shipped case declares */
  declared: number; min: number; max: number; step: number;
}

/** The five knobs.  The domain is the box MEASURED in the cycle case's README (C776 A0): the largest box whose 32 corners
 *  all exit 0, whose compressor outlet stays at or below 725 K (the top of Gao2023's window) and whose log carries no
 *  EXTRAPOLATED line.  gui/tests/heatPumpLive.test.ts walks the 32 recorded corners. */
export const KNOBS: readonly KnobSpec[] = [
  { id: "evapT", label: "Evaporating temperature", unit: "K", declared: 263.15, min: 240, max: 283.15, step: 0.05 },
  { id: "condT", label: "Condensing temperature", unit: "K", declared: 308.15, min: 298.15, max: 343.15, step: 0.05 },
  { id: "eta", label: "Compressor isentropic efficiency", unit: "", declared: 0.75, min: 0.6, max: 1, step: 0.01 },
  { id: "superheat", label: "Superheat at the evaporator exit", unit: "K", declared: 0, min: 0, max: 10, step: 0.5 },
  { id: "subcool", label: "Subcooling at the condenser exit", unit: "K", declared: 0, min: 0, max: 10, step: 0.5 },
];
export type KnobValues = Record<KnobSpec["id"], number>;
export const declaredKnobs = (): KnobValues => Object.fromEntries(KNOBS.map((k) => [k.id, k.declared])) as KnobValues;

export const PROPS_FILE = "system/propsDict";
export const FLOWSHEET_FILE = "system/flowsheetDict";

/** The properties run: the two saturation temperatures written into the `T` lines of `evap` and `cond`. */
export function propsOverrides(v: Pick<KnobValues, "evapT" | "condT">): DictOverride[] {
  return [
    { file: PROPS_FILE, key: "T", value: v.evapT, occurrence: 1, unit: "K" },
    { file: PROPS_FILE, key: "T", value: v.condT, occurrence: 2, unit: "K" },
  ];
}

/** The two saturation pressures of the properties run, Pa (the `psat` of its `evap` and `cond` rows). */
export function saturationPressures(props: RunResult | null | undefined): { low: number; high: number } | null {
  const e = saturationRow(props, EVAP_ROW).psat, c = saturationRow(props, COND_ROW).psat;
  return e !== null && c !== null && e > 0 && c > e ? { low: e, high: c } : null;
}

/** A pressure as the dictionary receives it: bar, ten significant figures (the two homes then agree to 1e-9). */
export const pressureBar = (Pa: number): number => Number((Pa / 1e5).toPrecision(10));

/** The cycle run: the two pressures, the efficiency, and `subcool`/`superheat` in place of the saturated outlet words.
 *  The condenser's word goes first (it is the second `outletState`), then the evaporator's; every rename and word
 *  obeys the one rule of methodRun: exactly one match or a refusal. */
export function cycleOverrides(v: KnobValues, p: { low: number; high: number }): DictOverride[] {
  const F = FLOWSHEET_FILE;
  const out: DictOverride[] = [
    { file: F, key: "P", value: pressureBar(p.low), unit: "bar" },
    { file: F, key: "P_out", value: pressureBar(p.high), unit: "bar" },
    { file: F, key: "eta", value: v.eta, unit: "" },
  ];
  if (v.subcool > 0) {
    out.push({ file: F, from: "outletState", to: "subcool", occurrence: 2 });
    out.push({ file: F, key: "subcool", word: `${v.subcool} K` });
  }
  if (v.superheat > 0) {
    out.push({ file: F, from: "outletState", to: "superheat", occurrence: 1 });
    out.push({ file: F, key: "superheat", word: `${v.superheat} K` });
  }
  return out;
}

/** The named runs of the page's predictions and problems: knob values (a missing id keeps the case's own). */
export const NAMED: Readonly<Record<string, Partial<KnobValues>>> = {
  base: {}, perfect: { eta: 1 }, hotter: { condT: 333.15 }, utility: { evapT: 240 },
  domestic: { evapT: 278.15, condT: 333.15 }, freezer: { evapT: 243.15, condT: 313.15, eta: 0.6 },
  subcooled: { subcool: 5 }, superheated: { superheat: 5 },
};
export const NAMED_IDS = Object.keys(NAMED);
export const namedKnobs = (id: string): KnobValues => ({ ...declaredKnobs(), ...NAMED[id] });

// ---- the states with entropy, the dome ------------------------------------------------------

export interface StateSpecific extends StateRow { n: number; S_W_per_K: number | null; s: number | null }

/** The four states: stream rows, the enthalpy by the page's one function, and the entropy of the ledger (the outlet of the unit before). */
export function statesSpecific(r: RunResult | null | undefined): StateSpecific[] {
  const outOf: Record<string, string> = {
    liquidHP: CONDENSER.unit, twoPhaseLP: VALVE.unit, vapourLP: EVAPORATOR.unit, vapourHP: COMPRESSOR.unit,
  };
  return STATES.map((st) => {
    const row = state(r, st.stream);
    const S = ledgerRow(r, outOf[st.stream]!).S_out;
    return { ...row, n: st.n, S_W_per_K: S, s: S !== null && row.m !== null && row.m > 0 ? S / row.m / 1000 : null };
  });
}

export interface DomePoint { T: number; psat: number; hL: number; hV: number; sL: number; sV: number; rhoV: number }
/** ENGINE: the dome of the properties case, from its Gao2023_dome<T>.csv rows, in kJ/kg and kJ/(kg K), Pa, kg/m3. */
export function domePoints(dome: RunResult | null | undefined): DomePoint[] {
  const names = Object.keys(dome?.csvFiles ?? {}).filter((k) => /Gao2023_dome\d+\.csv$/.test(k));
  const out: DomePoint[] = [];
  for (const n of names) {
    const row = csvOf(dome, n.replace(/^.*\//, ""))?.rows[0];
    if (!row) continue;
    const g = (k: string): number => Number(row[k]);
    const p = { T: g("T"), psat: g("psat"), hL: g("hL") / 1000, hV: g("hV") / 1000, sL: g("sL") / 1000, sV: g("sV") / 1000, rhoV: g("rhoV") };
    if (Object.values(p).every(Number.isFinite)) out.push(p);
  }
  return out.sort((a, b) => a.T - b.T);
}

/** The saturation row of the properties run at a knob temperature, with the entropies and the vapour density (kJ, kg, m3). */
export interface SaturationFull extends SaturationRow { sL: number | null; sV: number | null; rhoV: number | null }
export function saturationFull(dome: RunResult | null | undefined, file: string): SaturationFull {
  const row = csvOf(dome, file)?.rows[0];
  const v = (k: string): number | null => (row ? fin(Number(row[k])) : null);
  const base = saturationRow(dome, file);
  const sL = v("sL"), sV = v("sV");
  return { ...base, sL: sL === null ? null : sL / 1000, sV: sV === null ? null : sV / 1000, rhoV: v("rhoV") };
}

// ---- the specific energies of the log P-h diagram (step 7) ----------------------------------

/** PAGE: heat picked up, work and heat delivered, per kg of fluid, and the sum check (kJ/kg). */
export function specificEnergies(r: RunResult | null | undefined): { qe: number | null; w: number | null; qc: number | null; check: number | null } {
  const e = energy(r), m = state(r, VALVE.inlet).m;
  const per = (x: number | null): number | null => (x !== null && m !== null && m > 0 ? x / m : null);
  const qe = per(e.Qe), w = per(e.W), qc = per(e.Qc === null ? null : -e.Qc);
  return { qe, w, qc, check: all(qe, w, qc) ? qe! + w! - qc! : null };
}

// ---- the exergy ledger (step 8) -------------------------------------------------------------

export const EXERGY_FILE = "balances/exergyBalance_byUnit.csv";
export interface ExergyRow { destroyed: number | null; heat: number | null; work: number | null }
/** ENGINE: one unit's row of the exergy ledger (kW). */
export function exergyRow(r: RunResult | null | undefined, unit: string): ExergyRow {
  const none: ExergyRow = { destroyed: null, heat: null, work: null };
  const files = r?.reportFiles;
  const key = files && Object.keys(files).find((k) => k === EXERGY_FILE || k.endsWith("/" + EXERGY_FILE));
  if (!files || key === undefined) return none;
  const lines = files[key]!.split("\n").filter((l) => l.trim() !== "");
  const head = lines[0]!.split(",");
  const row = lines.slice(1).map((l) => l.split(",")).find((c) => c[0] === unit);
  if (!row) return none;
  const num = (name: string): number | null => {
    const c = (row[head.indexOf(name)] ?? "").trim();
    return c === "" ? null : fin(Number(c));
  };
  return { destroyed: num("Ex_destroyed_kW"), heat: num("Ex_heat_kW"), work: num("W_kW") };
}

export interface ExergyLedger {
  /** ENGINE rows */
  valve: number | null; evaporator: number | null; compressor: number | null; condenser: number | null;
  /** PAGE: exergy of the cold delivered and of the heat rejected (the negatives of the ledger's heat rows), the sum destroyed */
  cold: number | null; rejected: number | null; destroyed: number | null; work: number | null;
}
export function exergyLedger(r: RunResult | null | undefined): ExergyLedger {
  const v = exergyRow(r, VALVE.unit), e = exergyRow(r, EVAPORATOR.unit), c = exergyRow(r, COMPRESSOR.unit), k = exergyRow(r, CONDENSER.unit);
  return {
    valve: v.destroyed, evaporator: e.destroyed, compressor: c.destroyed, condenser: k.destroyed,
    cold: e.heat === null ? null : -e.heat, rejected: k.heat === null ? null : -k.heat,
    destroyed: all(v.destroyed, e.destroyed, c.destroyed, k.destroyed) ? v.destroyed! + e.destroyed! + c.destroyed! + k.destroyed! : null,
    work: c.work,
  };
}
/** PAGE: the work less the exergy delivered less the exergy destroyed (zero when the ledger closes). */
export function exergyResidual(l: ExergyLedger): number | null {
  return all(l.work, l.cold, l.rejected, l.destroyed) ? l.work! - l.cold! - l.rejected! - l.destroyed! : null;
}
/** PAGE: the exergy of the product over the work, for the use declared: a refrigerator sells the cold, a heat pump the rejected heat. */
export function exergyFraction(l: ExergyLedger, use: "refrigerator" | "heatPump"): number | null {
  const p = use === "refrigerator" ? l.cold : l.rejected;
  return all(p, l.work) && l.work! > 0 ? p! / l.work! : null;
}
/** PAGE: the surroundings temperature of the ledger, from its own rows: T0 = T (1 - Ex_heat / Q) for the condenser. */
export function ledgerSurroundings(r: RunResult | null | undefined): number | null {
  const l = ledgerRow(r, CONDENSER.unit), x = exergyRow(r, CONDENSER.unit);
  return all(l.T_rejected, x.heat, l.Q_kW) && l.Q_kW !== 0 ? l.T_rejected! * (1 - x.heat! / l.Q_kW!) : null;
}
/** The device whose destruction is the largest, by name (ties impossible on a run). */
export function largestDestruction(l: ExergyLedger): "valve" | "evaporator" | "compressor" | "condenser" | null {
  const rows = ([["valve", l.valve], ["evaporator", l.evaporator], ["compressor", l.compressor], ["condenser", l.condenser]] as const)
    .filter((x): x is [typeof x[0], number] => x[1] !== null);
  return rows.length === 4 ? rows.reduce((a, b) => (b[1] > a[1] ? b : a))[0] : null;
}

// ---- the cold utility (step 9) and the working fluid (step 10) ------------------------------

/** The record's declared second-law fraction (data/standards/utilities/refrigerationNH3.dat: "0.50 = second-law efficiency");
 *  a test holds this number against the record's text. */
export const NH3_RECORD_FRACTION = 0.5;

/** PAGE: the volumetric cooling capacity, kJ per m3 of suction vapour: rhoV (kg/m3) times the heat picked up per kg (kJ/kg). */
export function volumetricCapacity(props: RunResult | null | undefined, r: RunResult | null | undefined): number | null {
  const rho = saturationFull(props, EVAP_ROW).rhoV, qe = specificEnergies(r).qe;
  return all(rho, qe) ? rho! * qe! : null;
}

/** PAGE: a heat-pump or refrigerator row of a run, for the tables of steps 9 and 10. */
export interface RunRow {
  Te: number | null; Tc: number | null; lift: number | null; copC: number | null; copH: number | null;
  carnotC: number | null; fraction: number | null; Tout: number | null; Pe: number | null; rhoV: number | null; capacity: number | null;
}
export function runRow(cycle: RunResult | null | undefined, props: RunResult | null | undefined): RunRow {
  const T = saturationTemperatures(cycle), c = cops(energy(cycle));
  return {
    Te: T.Te, Tc: T.Tc, lift: all(T.Te, T.Tc) ? T.Tc! - T.Te! : null, copC: c.cooling, copH: c.heating,
    carnotC: carnot(cycle).cooling, fraction: carnotFraction(cycle),
    Tout: kpi(cycle, COMPRESSOR.unit, "T_out"), Pe: saturationFull(props, EVAP_ROW).psat,
    rhoV: saturationFull(props, EVAP_ROW).rhoV, capacity: volumetricCapacity(props, cycle),
  };
}

// ---- the glass scene's page functions (C1010) -----------------------------------------------

/** PAGE (ammonia, the condenser): the sensible duty of the condenser split into the desuperheating and the subcooling.
 *  The engine prints ONE `Q_sensible_kW` (the phase changer's kpis); with subcooling the split is the page's:
 *  subcooling = m (hL_sat - h_outlet) from the saturation row of the properties run, desuperheating = the rest.
 *  kW, magnitudes (the heat leaves the fluid).  desup + sub = the engine's |Q_sensible_kW| by construction. */
export function condenserZones(r: RunResult | null | undefined, dome: RunResult | null | undefined):
  { desup: number; latent: number; sub: number; total: number } | null {
  const Qs = kpi(r, CONDENSER.unit, "Q_sensible_kW"), Ql = kpi(r, CONDENSER.unit, "Q_latent_kW"), Q = kpi(r, CONDENSER.unit, "Q_kW");
  const Tsat = kpi(r, CONDENSER.unit, "Tsat"), Tout = kpi(r, CONDENSER.unit, "T_out");
  const s1 = state(r, CONDENSER.outlet), hL = saturationRow(dome, COND_ROW).hL;
  if (!all(Qs, Ql, Q, Tsat, Tout) || Q! >= 0) return null;
  const sens = -Qs!;
  const subcooled = Tsat! - Tout! > 1e-3;
  if (subcooled && !all(s1.h, s1.m, hL)) return null;
  const sub = subcooled ? Math.min(sens, Math.max(0, s1.m! * (hL! - s1.h!))) : 0;
  return { desup: sens - sub, latent: -Ql!, sub, total: -Q! };
}

/** PAGE (the evaporator): the share of its duty that superheats the vapour, Q_sensible / Q (0 when it prints none). */
export function evaporatorSuperheatShare(r: RunResult | null | undefined): number | null {
  const Qs = kpi(r, EVAPORATOR.unit, "Q_sensible_kW"), Q = kpi(r, EVAPORATOR.unit, "Q_kW");
  if (!all(Qs, Q) || Q! <= 0) return null;
  const x = Qs! / Q!;
  return x > 1e-9 ? x : 0;
}

/** PAGE: the liquid's share of the volume after the valve, (1 - x) rho_out / rho_L_out of the valve's own rows
 *  (homogeneous, no slip: the valve's own volume relation). */
export function liquidVolumeShare(r: RunResult | null | undefined): number | null {
  const x = kpi(r, VALVE.unit, "x_mass_out"), rho = kpi(r, VALVE.unit, "rho_out"), rhoL = kpi(r, VALVE.unit, "rho_L_out");
  return all(x, rho, rhoL) && rhoL! > 0 ? (1 - x!) * rho! / rhoL! : null;
}
