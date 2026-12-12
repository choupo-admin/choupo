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
  thermodynamicSystemFacts -- what the chapter "System, state and balances"
  (tool id `thermodynamic-system`, Thermodynamics family; BACKLOG C668) reads
  from its engine runs, and the arithmetic the page does on them, as pure
  functions so a test holds them without a browser.

  ENGINE.  Five runs.
    (B) steady/power/rankine03_wet_exhaust as shipped: the turbine.
    (C) steady/power/rankine04_wet_condenser as shipped: the condenser.
        From each: the stream rows (F_mass, H_kW, T, P, vf), the unit's kpis
        (W_shaft_kW, eta_isen, Q_kW) and the unit's row of the second-law
        ledger reports/balances/entropyBalance_byUnit.csv, whose header is
        written by src/reporting/SecondLawLedger.cpp.
    (P1, P2) the flashSpec operation on the states of problems 1 and 2, on
        the property package of props/thermo/flashSpec01_wet_steam_expansion
        (pairs PH and PS; the names are in src/unitOperations/flash/
        SpecifiedFlash.cpp).  Problem 1 takes two runs, as the
        turbine does (src/unitOperations/rotating/IsentropicCore.H): the
        isentropic state by (P, S), then the real one by (P, H) with the H
        the page forms from the efficiency.
    (P3) steady/thermo/air01_heater_expand as shipped: the air heater.

  PAGE.  Specific properties from flows (h = H_kW / F_mass, s = S / F_mass);
  the two sides of each balance; the isentropic work w / eta; the entropy
  generation at a boundary temperature other than the engine's; the
  constant-heat-capacity solution of problem 3.

  THE CONVENTION (SecondLawLedger.cpp, `heatBasis` and the ledger's
  `heatTemperature` line; the line numbers are in the Theory Guide section
  sec:thermo-system-balances and held there): a declared duty is
  priced at the unit's stream temperature, the hottest for a heat received
  and the coldest for a heat rejected; S_gen is then a lower bound.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import type { CaseFiles } from "../../case/types.js";
import { filesToCaseFiles, tutorialByName } from "../../cases/tutorials.js";
import { SYSTEM_PROBLEM } from "./thermodynamicSystemLesson.js";

export const TURBINE_WITNESS = "steady/power/rankine03_wet_exhaust";
export const CONDENSER_WITNESS = "steady/power/rankine04_wet_condenser";
export const AIR_WITNESS = "steady/thermo/air01_heater_expand";
export const FLASH_WITNESS = "props/thermo/flashSpec01_wet_steam_expansion";

/** Unit and stream names, as the witnesses' flowsheetDicts give them. */
export const TURBINE = { unit: "steamTurbine", inlet: "superheatedSteam", outlet: "wetExhaust" } as const;
export const CONDENSER = { unit: "condenser", inlet: "wetExhaust", outlet: "condensate" } as const;
export const HEATER = { unit: "airHeater", inlet: "feed", outlet: "hot" } as const;

/** The ledger file and the columns the page reads from it. */
export const LEDGER_FILE = "balances/entropyBalance_byUnit.csv";
export const LEDGER_COLUMNS = [
  "S_in_W_per_K", "S_out_W_per_K", "sum_Q_over_T_W_per_K", "S_gen_W_per_K",
  "Q_heat_kW", "T_heat_received_K", "T_heat_rejected_K", "heat_basis",
] as const;

/** PAGE assumption of example C: the temperature of a cooling-water boundary, K. */
export const COOLING_WATER_T = 293.15;
/** The gas constant, J/(mol K). */
export const R_GAS = 8.314462618;

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const all = (...v: (number | null)[]): boolean => v.every((x) => x !== null);

export interface LedgerRow {
  /** W/K, as the engine prints them */
  S_in: number | null; S_out: number | null; SQ: number | null; S_gen: number | null;
  Q_kW: number | null; T_received: number | null; T_rejected: number | null;
  heatBasis: string;
}

const NO_ROW: LedgerRow = {
  S_in: null, S_out: null, SQ: null, S_gen: null, Q_kW: null, T_received: null, T_rejected: null, heatBasis: "",
};

/** The row of `unit` in the run's second-law ledger (all null when the run or the row is absent). */
export function ledgerRow(r: RunResult | null | undefined, unit: string): LedgerRow {
  const files = r?.reportFiles;
  if (!files) return NO_ROW;
  const key = Object.keys(files).find((k) => k === LEDGER_FILE || k.endsWith("/" + LEDGER_FILE));
  if (key === undefined) return NO_ROW;
  const lines = files[key]!.split("\n").filter((l) => l.trim() !== "");
  const head = lines[0]!.split(",");
  const row = lines.slice(1).map((l) => l.split(",")).find((c) => c[0] === unit);
  if (!row) return NO_ROW;
  const cell = (name: string): string => row[head.indexOf(name)] ?? "";
  const num = (name: string): number | null => (cell(name).trim() === "" ? null : fin(Number(cell(name))));
  return {
    S_in: num("S_in_W_per_K"), S_out: num("S_out_W_per_K"), SQ: num("sum_Q_over_T_W_per_K"),
    S_gen: num("S_gen_W_per_K"), Q_kW: num("Q_heat_kW"),
    T_received: num("T_heat_received_K"), T_rejected: num("T_heat_rejected_K"),
    // the last column; it holds no comma in the rows this page reads
    heatBasis: row.slice(head.indexOf("heat_basis")).join(",").trim(),
  };
}

export interface DeviceFacts {
  /** ENGINE: stream rows */
  m: number | null;                       // kg/s
  T_in: number | null; T_out: number | null;       // K
  P_in: number | null; P_out: number | null;       // Pa
  vf_in: number | null; vf_out: number | null;
  H_in: number | null; H_out: number | null;       // enthalpy flows, kW
  /** ENGINE: unit kpis (0 where the unit has no such term) */
  W: number | null; Q: number | null;               // kW, positive into the system
  eta: number | null;
  /** ENGINE: the unit's ledger row */
  ledger: LedgerRow;
  /** PAGE arithmetic */
  h_in: number | null; h_out: number | null;       // kJ/kg = H / m
  s_in: number | null; s_out: number | null;       // kJ/(kg K) = S / m / 1000
  energyResidual: number | null;                    // Q + W + H_in - H_out, kW
  SgenPage: number | null;                          // S_out - S_in - sum Q/T, W/K
}

/** A one-inlet, one-outlet unit out of its run. */
export function deviceFacts(
  r: RunResult | null | undefined, d: { unit: string; inlet: string; outlet: string },
): DeviceFacts {
  const st = (n: string) => r?.streams.find((x) => x.name === n);
  const a = st(d.inlet), b = st(d.outlet);
  const k = r?.kpis?.[d.unit];
  const ledger = ledgerRow(r, d.unit);
  const m = fin(a?.F_mass);
  const H_in = fin(a?.H_kW), H_out = fin(b?.H_kW);
  const W = r ? fin(k?.["W_shaft_kW"]) ?? 0 : null;
  const Q = r ? fin(k?.["Q_kW"]) ?? 0 : null;
  const per = (x: number | null, scale: number): number | null => (x !== null && m !== null && m > 0 ? x / m / scale : null);
  return {
    m, T_in: fin(a?.T), T_out: fin(b?.T), P_in: fin(a?.P), P_out: fin(b?.P),
    vf_in: fin(a?.vf), vf_out: fin(b?.vf), H_in, H_out, W, Q, eta: fin(k?.["eta_isen"]), ledger,
    h_in: per(H_in, 1), h_out: per(H_out, 1), s_in: per(ledger.S_in, 1000), s_out: per(ledger.S_out, 1000),
    energyResidual: all(Q, W, H_in, H_out) ? Q! + W! + H_in! - H_out! : null,
    SgenPage: all(ledger.S_in, ledger.S_out, ledger.SQ) ? ledger.S_out! - ledger.S_in! - ledger.SQ! : null,
  };
}

/** PAGE: the isentropic reference of a turbine from its work and efficiency:
 *  work per kg, isentropic work per kg, isentropic outlet enthalpy (kJ/kg). */
export function isentropicReference(f: DeviceFacts): { w: number; ws: number; hs: number } | null {
  if (!all(f.W, f.m, f.eta, f.h_in) || !(f.m! > 0) || !(f.eta! > 0)) return null;
  const w = f.W! / f.m!;             // negative: extracted
  const ws = w / f.eta!;
  return { w, ws, hs: f.h_in! + ws };
}

/** PAGE: the entropy generation of a unit when its heat crosses at `Tb`
 *  instead of the engine's stream temperature: S_out - S_in - Q / Tb, W/K. */
export function generationAt(f: DeviceFacts, Tb: number): number | null {
  if (!all(f.ledger.S_in, f.ledger.S_out, f.Q) || !(Tb > 0)) return null;
  return f.ledger.S_out! - f.ledger.S_in! - 1000 * f.Q! / Tb;
}

// ---- problems 1 and 2: the flashSpec operation on new states -------------------

const PB = SYSTEM_PROBLEM;

function flashOp(name: string, pair: "PH" | "PS", P_bar: number, target: string): string {
  return [
    "    {", `        name          ${name};`, "        type          flashSpec;",
    "        composition   { water 1; }", "        spec", "        {",
    `            pair        ${pair};`, `            P           ${P_bar} bar;`, `            ${target}`,
    "        }", "    }",
  ].join("\n");
}
const from = (T: number, P_bar: number): string => `targetFrom  { T ${T} K;  P ${P_bar} bar; }`;

/** The operations of the first run: both inlet states, the isentropic exhaust
 *  of the turbine and the outlet of the valve. */
export function firstOperations(): string {
  const t = PB.turbine, v = PB.valve;
  return [
    flashOp("turbineInlet", "PH", t.Pin, from(t.Tin, t.Pin)),
    flashOp("turbineIsentropic", "PS", t.Pout, from(t.Tin, t.Pin)),
    flashOp("valveInlet", "PH", v.Pin, from(v.Tin, v.Pin)),
    flashOp("valveOutlet", "PH", v.Pout, from(v.Tin, v.Pin)),
  ].join("\n");
}

/** The operation of the second run: the real exhaust by (P, H), H in J/mol. */
export function secondOperations(H_out: number): string {
  return flashOp("turbineOutlet", "PH", PB.turbine.Pout, `H           ${H_out.toPrecision(12)} J/mol;`);
}

/** The witness's own files with its operations list replaced by `ops`. */
export function flashCase(ops: string): CaseFiles {
  const raw = tutorialByName(FLASH_WITNESS)?.files.rawFiles;
  if (!raw) throw new Error(`method witness '${FLASH_WITNESS}' is not in the bundled corpus`);
  const dict = raw["system/propsDict"];
  const at = dict === undefined ? -1 : dict.search(/^operations\s*$/m);
  if (dict === undefined || at < 0) throw new Error(`'${FLASH_WITNESS}': the operations list of system/propsDict was not found`);
  return filesToCaseFiles(FLASH_WITNESS, { ...raw, "system/propsDict": `${dict.slice(0, at)}operations\n(\n${ops}\n);\n` });
}

export interface FlashState {
  T: number | null; x: number | null;
  /** J/mol, as the operation publishes it (the second run's target is formed from it) */
  H: number | null;
  /** kJ/kg and kJ/(kg K), the operation's per-mass diagnostics */
  h: number | null; s: number | null;
}

/** One flashSpec operation's state out of a properties run. */
export function flashState(r: RunResult | null | undefined, name: string): FlashState {
  const d = r?.operationResults?.find((o) => o.name === name)?.diagnostics;
  return { T: fin(d?.["T"]), x: fin(d?.["vaporFraction"]), H: fin(d?.["H"]), h: fin(d?.["H_per_mass"]), s: fin(d?.["S_per_mass"]) };
}

/** PAGE: the H of the real exhaust of problem 1, J/mol: H_in - eta (H_in - H_s). */
export function realExhaustH(first: RunResult | null | undefined): number | null {
  const a = flashState(first, "turbineInlet").H, b = flashState(first, "turbineIsentropic").H;
  return a !== null && b !== null ? a - PB.turbine.eta * (a - b) : null;
}

export interface TurbineSolution {
  inlet: FlashState; isen: FlashState; outlet: FlashState;
  ws: number | null; w: number | null; hOut: number | null; sgen: number | null;
}

/** Problem 1.  Work per kg as delivered (positive), kJ/kg; entropy generated, kJ/(kg K). */
export function solveTurbine(first: RunResult | null | undefined, second: RunResult | null | undefined): TurbineSolution {
  const inlet = flashState(first, "turbineInlet"), isen = flashState(first, "turbineIsentropic");
  const outlet = flashState(second, "turbineOutlet");
  const ws = inlet.h !== null && isen.h !== null ? inlet.h - isen.h : null;
  const w = ws !== null ? PB.turbine.eta * ws : null;
  return {
    inlet, isen, outlet, ws, w,
    hOut: inlet.h !== null && w !== null ? inlet.h - w : null,
    sgen: inlet.s !== null && outlet.s !== null ? outlet.s - inlet.s : null,
  };
}

export interface ValveSolution { inlet: FlashState; outlet: FlashState; dh: number | null; sgen: number | null }

/** Problem 2.  Entropy generated, kJ/(kg K). */
export function solveValve(first: RunResult | null | undefined): ValveSolution {
  const inlet = flashState(first, "valveInlet"), outlet = flashState(first, "valveOutlet");
  return {
    inlet, outlet,
    dh: inlet.h !== null && outlet.h !== null ? outlet.h - inlet.h : null,
    sgen: inlet.s !== null && outlet.s !== null ? outlet.s - inlet.s : null,
  };
}

export interface HeaterSolution {
  /** PAGE, constant heat capacity: outlet temperature, K; entropy rise of the stream, W/K;
   *  entropy generated at the outlet temperature and at the source, W/K */
  Tout: number; dS: number; sgenAtOutlet: number; sgenAtSource: number;
  /** ENGINE: outlet temperature, K; entropy rise, W/K; the ledger's generation and its boundary, W/K and K */
  engineTout: number | null; engineDS: number | null; engineSgen: number | null; engineTb: number | null;
  /** PAGE on engine numbers: mean molar heat capacity, J/(mol K); generation with the source at Tsource, W/K */
  engineCp: number | null; engineSgenAtSource: number | null;
}

/** Problem 3. */
export function solveHeater(r: RunResult | null | undefined): HeaterSolution {
  const h = PB.heater;
  const Q = 1000 * h.Q;                         // W
  const Tout = h.Tin + Q / (h.n * h.cp);
  const dS = h.n * h.cp * Math.log(Tout / h.Tin);
  const f = deviceFacts(r, HEATER);
  const engineDS = all(f.ledger.S_in, f.ledger.S_out) ? f.ledger.S_out! - f.ledger.S_in! : null;
  const nEngine = fin(r?.streams.find((x) => x.name === HEATER.inlet)?.F);   // kmol/s
  return {
    Tout, dS, sgenAtOutlet: dS - Q / Tout, sgenAtSource: dS - Q / h.Tsource,
    engineTout: f.T_out, engineDS, engineSgen: f.ledger.S_gen, engineTb: f.ledger.T_received,
    engineCp: all(f.Q, f.T_out, f.T_in, nEngine) && f.T_out! > f.T_in!
      ? f.Q! / (nEngine! * (f.T_out! - f.T_in!)) : null,
    engineSgenAtSource: generationAt(f, h.Tsource),
  };
}
