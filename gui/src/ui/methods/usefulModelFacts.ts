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
  usefulModelFacts -- what the chapter "What makes a model useful?" (tool id
  `useful-model`, BACKLOG C1031) reads from the engine, and the arithmetic the
  page does on it.

  ENGINE: gui/src/case/usefulModelTable.json, written by
  bin/curate/c1031_useful_model_runs.py from native runs of pipe01_water_line
  and pump03_generic_selection (scratch copies), or the same two cases run in
  the browser when the flow is moved.  PAGE: `estimate` below, the one place
  where a power is the product of a volumetric flow and a pressure difference
  over an efficiency, and the small ratios after it.  DECLARED, each with its
  source: the two rules of thumb and the list of motor sizes.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import type { DictOverride } from "../../case/methodRun.js";
import table from "../../case/usefulModelTable.json";

export const PIPE_CASE = "steady/hydraulics/pipe01_water_line";
export const PUMP_CASE = "steady/rotating/pump03_generic_selection";
export const BENCH_CASE = "props/hydraulics/moody02_correlation_sweeps";

/** Motor ratings, kW: the rated outputs from 0.12 to 11 kW of Table 1, Annex I, Regulation (EU) 2019/1781. */
export const MOTORS: readonly number[] = [0.12, 0.18, 0.2, 0.25, 0.37, 0.4, 0.55, 0.75, 1.1, 1.5, 2.2, 3, 4, 5.5, 7.5, 11];

/** Two rules of thumb.  Line: Towler and Sinnott 2008, p. 265.  Pump: Couper et al., Rules of Thumb: Summary, p. xv. */
export const RULE = {
  velocityLow: 1, velocityHigh: 3,      // m/s, liquids pumped, not viscous
  lossPerMetre: 500,                    // Pa/m
  gpmLow: 100, etaLow: 0.45,            // centrifugal pump
  gpmHigh: 500, etaHigh: 0.7,
} as const;
/** One US gallon per minute in m3/h (a definition). */
export const GPM = 0.003785411784 * 60;

export interface Point {
  flow_kmol_h: number;
  pipe: { dP_elevation: number; dP_friction: number; dP_fittings: number; deltaP: number; velocity: number; reynolds: number; frictionFactor: number; density: number };
  friction: { Churchill: number; Colebrook: number; Haaland: number };
  pump: { W_shaft: number; W_hydraulic: number; dP: number; eta: number; eta_uncertainty: number; nq: number; v_molar_liq: number };
}
export const DECLARED = table.declared;
export const POINTS: readonly Point[] = table.points;
export const CURVE = table.curve;
export const OUT_OF_WINDOW = table.outOfWindow;
export const SHIPPED_FLOW = 2000;
export const pointAt = (flow: number): Point => POINTS.find((p) => p.flow_kmol_h === flow)!;
export const SHIPPED = pointAt(SHIPPED_FLOW);

// ---- the page's arithmetic ----------------------------------------------------

/** The first motor of the list at or above a shaft power, both in kW. */
export const motorFor = (kW: number): number => MOTORS.find((m) => m >= kW) ?? MOTORS[MOTORS.length - 1]!;

export interface Band { low: number; mid?: number; high: number }
export interface Estimate {
  Q: number;                 // m3/s
  law: number;               // kW, a lower bound
  semi: Band & { mid: number };
  rule: Band;
  motors: { law: number; semi: readonly number[]; rule: readonly number[] };
}
const kW = (Q: number, dP: number, eta: number): number => (Q * dP) / eta / 1000;
const between = (b: Band): number[] => {
  const a = motorFor(b.low), z = motorFor(b.high);
  return MOTORS.filter((m) => m >= a && m <= z);
};
/** THE ONE FUNCTION: three estimates of the shaft power from one pipe run and one pump run. */
export function estimate(p: Point): Estimate {
  const Q = (p.flow_kmol_h / 3.6) * p.pump.v_molar_liq;
  const lift = p.pipe.dP_elevation, rest = lift + p.pipe.dP_fittings;
  const f = Object.values(p.friction), { eta, eta_uncertainty: d } = p.pump;
  const law = kW(Q, lift, 1);
  const semi = { low: kW(Q, rest + Math.min(...f), eta + d), mid: kW(Q, p.pipe.deltaP, eta), high: kW(Q, rest + Math.max(...f), eta - d) };
  const byRule = lift + RULE.lossPerMetre * DECLARED.L;
  const rule = { low: kW(Q, byRule, RULE.etaHigh), high: kW(Q, byRule, RULE.etaLow) };
  return { Q, law, semi, rule, motors: { law: motorFor(law), semi: between(semi), rule: between(rule) } };
}
export const m3h = (Q: number): number => Q * 3600;
export const kPa = (Pa: number): number => Pa / 1000;
/** Spread of the three friction correlations, as a fraction of the largest. */
export const frictionSpread = (p: Point): number => { const f = Object.values(p.friction); return 1 - Math.min(...f) / Math.max(...f); };
/** The same spread as a fraction of the shaft power. */
export const spreadOnPower = (p: Point): number => (frictionSpread(p) * p.pipe.dP_friction) / p.pipe.deltaP;

/** How far one quantity can move, the others held, before the power reaches the motor chosen at the central value. */
export interface DecisionMargin { motor: number; pressure: number; friction: number; fittings: number; etaAtLimit: number; eta: number }
export function decisionMargin(p: Point): DecisionMargin {
  const e = estimate(p), motor = motorFor(e.semi.mid);
  const allowed = (motor * 1000 * p.pump.eta) / e.Q - p.pipe.deltaP;     // Pa
  const etaAtLimit = (e.Q * p.pipe.deltaP) / (motor * 1000);
  return { motor, pressure: allowed, friction: allowed / p.pipe.dP_friction, fittings: allowed / p.pipe.dP_fittings, etaAtLimit, eta: 1 - etaAtLimit / p.pump.eta };
}
/** The bore at which the flow runs at a velocity, m. */
export const boreAt = (Q: number, v: number): number => Math.sqrt((4 * Q) / (Math.PI * v));

/** Measurements needed to map the friction loss at ten levels of each variable. */
export const LEVELS = 10;
export const EXPERIMENTS: readonly { step: string; left: string; count: number }[] = [
  { step: "nothing", left: "length, diameter, velocity, density, viscosity, roughness", count: 6 },
  { step: "balance of forces: the loss is proportional to the length", left: "diameter, velocity, density, viscosity, roughness", count: 5 },
  { step: "dimensional analysis: only groups can matter", left: "Reynolds number, relative roughness", count: 2 },
  { step: "rough pipe at high flow: the friction factor is constant", left: "relative roughness", count: 1 },
  { step: "laminar flow: the equations of motion are solved exactly", left: "none", count: 0 },
];
export const measurements = (count: number): number => (count === 0 ? 0 : LEVELS ** count);

// ---- the knob and the two chained runs ------------------------------------------

export const FLOW_KNOB = { id: "waterFlow", min: 1300, max: 3000, def: SHIPPED_FLOW, step: 50 } as const;
export const CORRELATIONS = ["Churchill", "Colebrook", "Haaland"] as const;
/** The speed of a four-pole motor at 50 Hz, less its slip, rpm. */
export const PUMP_SPEED = 1450;
const SUCTION_PA = 120000, FLOWSHEET = "system/flowsheetDict", FEED = "0/feed";
export const pipeOverrides = (flow: number): readonly (readonly DictOverride[])[] =>
  CORRELATIONS.map((word) => [{ file: FEED, key: "water", value: flow, unit: "kmol/h" }, { file: FLOWSHEET, key: "model", word }]);
/** The pump of the second case at the duty the pipe run found: same water, four-pole speed. */
export const pumpOverrides = (flow: number, deltaP: number): readonly DictOverride[] => [
  { file: FEED, key: "water", value: flow, unit: "kmol/h" },
  { file: FEED, key: "T", value: 300, unit: "K" },
  { file: FLOWSHEET, key: "P_out", value: (SUCTION_PA + deltaP) / 1e5, unit: "bar" },
  { file: FLOWSHEET, key: "speed", value: PUMP_SPEED, unit: "rpm" },
];
const pick = <K extends string>(r: RunResult | null | undefined, unit: string, keys: readonly K[]): Record<K, number> | null => {
  const k = r?.kpis?.[unit];
  if (!k) return null;
  const out = {} as Record<K, number>;
  for (const q of keys) { const v = k[q]; if (typeof v !== "number" || !Number.isFinite(v)) return null; out[q] = v; }
  return out;
};
const PIPE_KEYS = ["dP_elevation", "dP_friction", "dP_fittings", "deltaP", "velocity", "reynolds", "frictionFactor", "density"] as const;
const PUMP_KEYS = ["W_shaft", "W_hydraulic", "dP", "eta", "eta_uncertainty", "nq", "v_molar_liq"] as const;
export const pipeReading = (r: RunResult | null | undefined): Point["pipe"] | null => pick(r, "P1", PIPE_KEYS);
/** One point from the three pipe runs and the pump run; null until they belong to the same flow. */
export function livePoint(flow: number, pipes: readonly (RunResult | null)[], pump: RunResult | null): Point | null {
  const [a, b, c] = CORRELATIONS.map((_, i) => pipeReading(pipes[i])), q = pick(pump, "pump03", PUMP_KEYS);
  if (!a || !b || !c || !q || Math.abs(q.dP - a.deltaP) > 1) return null;
  return { flow_kmol_h: flow, pipe: a, friction: { Churchill: a.dP_friction, Colebrook: b.dP_friction, Haaland: c.dP_friction }, pump: q };
}

// ---- number words ---------------------------------------------------------------

const sig = (n: number) => (v: number | undefined): string => (v === undefined || !Number.isFinite(v) ? "–" : Number(v.toPrecision(n)).toString());
export const g2 = sig(2), g3 = sig(3);
/** Three significant figures with their zeros: 0.670. */
export const p3 = (v: number): string => v.toPrecision(3);
export const pct = (v: number, n = 0): string => (v * 100).toFixed(n);
export const spaced = (v: number): string => Math.round(v).toString().replace(/\B(?=(\d{3})+$)/g, " ");
export const motorsText = (m: readonly number[]): string => (m.length === 1 ? `${m[0]}` : `${m.slice(0, -1).join(", ")} or ${m[m.length - 1]}`);
