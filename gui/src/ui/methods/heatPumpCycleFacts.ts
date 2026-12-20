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

  PAGE.  Specific enthalpy (H_kW / F_mass), the lever rule on enthalpy, the sum of
  the three energy flows, the COP of cooling and of heating and the two Carnot
  bounds.  The COP and the Carnot functions have ONE home, copArithmetic.ts; the
  chapter on the butane splitter imports the same one.  No physics is computed
  here: the engine prints no COP.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { carnotCooling, carnotHeating, copValue } from "./copArithmetic.js";
import { csvOf } from "./rankineCycleFacts.js";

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
