/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/
/*---------------------------------------------------------------------------*\
  plantTestFacts -- what the chapter `plant-test` (BACKLOG C1062) says and
  draws.  THE ENGINE'S: plantTestTable.json, the step tests, the closed loops
  and the fits recorded by bin/curate/c1062_identification_rows.py.  THE
  PAGE'S: readings of those records, hand balances and the linear loop, every
  function marked `page`.  Compositions are in mol % of B, controller gains in
  kelvin of jacket per mol %.
\*---------------------------------------------------------------------------*/

import table from "./plantTestTable.json";

/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");

// ---- the engine's rows ---------------------------------------------------------------------------

export interface Fit { du: number; K: number; tau: number; theta: number; tau2: number; theta2: number; misfit: number; R2: number; atZero: boolean }
export interface Setting { Kc: number; Ti: number; Td: number }
export interface Stats { overshoot: number; settles: number | null; decay: number | null; period: number | null; iae: number; iaeAfter: number | null; low: number; high: number; Tmax: number }
export type RuleId = "zn" | "cc" | "imc";
export const RULES: readonly RuleId[] = ["zn", "cc", "imc"];
export const RULE_NAME: Record<RuleId, string> = { zn: "Ziegler and Nichols", cc: "Cohen and Coon", imc: "IMC" };

export const BASE = table.base, HAND = table.hand;
export const CURVE = table.curve, STEPS = table.steps, FINE = table.fine;
/** The engine's fit of the +5 K step. */
export const FIT: Fit = STEPS.x[0]!, FIT_T: Fit = STEPS.T[0]!;
export const SETTINGS: Record<RuleId | "znd", Setting & { KcK: number; KcRaw: number }> = table.settings;
export const RULER_SETTING: Setting = table.ruler;
export const LOOPS = table.loops, FEED = table.feedStep;
export const statsOf = (k: keyof typeof LOOPS): Stats => LOOPS[k].stats;
export const ANALYZER = table.analyzer, PULSES = table.pulses, ONE_KELVIN = table.oneKelvin;
export const SPOILED = table.spoiled, SHORT = table.short, SIZES = table.sizes, HOT = table.hot;
/** Range of the components of the case, K. */
export const VALID = [300, 400] as const;
export const STEP_K = 5, SETPOINT = BASE.x5, RISE = BASE.x5 - BASE.x;
/** mol % of B for one kmol of B in the reactor. */
export const PER_KMOL = 100 / BASE.holdup;

// ---- the page's readings of the +5 K record --------------------------------------------------------

/** page: the +5 K response from 0 to 1, by composition or temperature. */
export const normal = (what: "x" | "T"): number[] => { const v = CURVE[what], end = what === "x" ? BASE.x5 : BASE.T5; return v.map((q) => (q - v[0]!) / (end - v[0]!)); };
/** page: time at which a rising record reaches `level`, on the straight line between two samples. */
export function crossing(y: readonly number[], dt: number, level: number): number {
  const i = Math.max(1, y.findIndex((v) => v >= level)); return dt * (i - 1 + (level - y[i - 1]!) / (y[i]! - y[i - 1]!));
}
export const LEVELS = [0.353, 0.853] as const;
export const T35 = crossing(normal("x"), CURVE.dt, LEVELS[0]), T85 = crossing(normal("x"), CURVE.dt, LEVELS[1]), T63 = crossing(normal("x"), CURVE.dt, 1 - Math.exp(-1));
/** page: the two logarithms of the levels, ln 1/(1 - level): the crossings are theta + LOG35 tau and theta + LOG85 tau. */
export const LOG35 = -Math.log(1 - LEVELS[0]), LOG85 = -Math.log(1 - LEVELS[1]);
/** page: the two-crossings construction, exact for the model. */
export const twoPoint = (a: number, b: number): { tau: number; theta: number } => { const tau = (b - a) / (LOG85 - LOG35); return { tau, theta: a - LOG35 * tau }; };
/** The published recipe with its rounded coefficients; the engine prints it beside its fit (`tau_twoPoint`, `theta_twoPoint`). */
export const RECIPE = { span: 0.67, first: 1.3, second: 0.29 } as const;
export const recipe = (a: number, b: number): { tau: number; theta: number } => ({ tau: RECIPE.span * (b - a), theta: RECIPE.first * a - RECIPE.second * b });
export const RULER = { ...twoPoint(T35, T85), K: RISE / STEP_K };
/** page: the model with a gain, a lag and a dead time, as a part of its final change. */
export const model = (t: number, tau: number, theta: number): number => (t <= theta ? 0 : 1 - Math.exp(-(t - theta) / tau));

/** Dead times that a ruler may give (Example 1 says 25), s. */
export const GUESSES = [15, 20, 25, 30] as const;
export type Guess = (typeof GUESSES)[number];
/** page: the model with a chosen dead time that still passes through the record at 63.2 % of the change, the largest distance
 *  between the two as a part of the change, and the Ziegler-Nichols gain that follows. */
export function guessed(theta: number): { tau: number; gap: number; Kc: number } {
  const tau = T63 - theta, gap = Math.max(...normal("x").map((v, i) => Math.abs(v - model(i * CURVE.dt, tau, theta))));
  return { tau, gap, Kc: (0.9 * tau) / (RULER.K * theta) };
}

// ---- the page's arithmetic: rules and hand balances --------------------------------------------------

/** page: the PI settings of the three rules as the engine writes them; lambda in seconds. */
export function ruleOf(rule: RuleId, K: number, tau: number, theta: number, lambda = tau): Setting & { KcK: number } {
  const r = theta / tau, KcK = rule === "zn" ? 0.9 / r : rule === "cc" ? (0.9 + r / 12) / r : (tau + theta / 2) / (lambda + theta / 2);
  return { Kc: KcK / K, KcK, Td: 0, Ti: rule === "zn" ? 3.33 * theta : rule === "cc" ? (theta * (30 + 3 * r)) / (9 + 20 * r) : tau + theta / 2 };
}
/** page: heat capacity of the feed stream and of the contents, W/K and J/K (cp in J/(mol K)). */
export const FCP = BASE.feed * 1000 * HAND.cp, NCP = BASE.holdup * 1000 * HAND.cp;
/** page: the two lags of the reactor without the feedback of the reaction. */
export const LAG_T = NCP / (HAND.UA + FCP), LAG_X = BASE.holdup / BASE.feed;
/** page: the local gain of the reactor from its steady balances, mol % per K.  The conversion x = k tau/(1 + k tau) gives
 *  dx/dT = x (1 - x) Ea/(R T^2); the heat balance gives dT/dTj = UA/(UA + F cp + F dH dx/dT). */
export function localGain(T = BASE.T, x = BASE.x / 100): number {
  const dx = (x * (1 - x) * HAND.Ea) / (8.314 * T * T);
  return (100 * dx * HAND.UA) / (HAND.UA + FCP + BASE.feed * 1000 * HAND.dH * dx);
}
/** page: phase (rad) and amplitude ratio of the open loop of a PI, the two lags of the reactor and a line of vessels. */
export function openLoop(w: number, K: number, s: Setting, line: readonly number[]): { phase: number; gain: number } {
  let phase = -Math.PI / 2 + Math.atan(w * s.Ti), gain = (K * s.Kc * Math.hypot(1, w * s.Ti)) / (w * s.Ti);
  for (const lag of [LAG_X, LAG_T, ...line]) { phase -= Math.atan(w * lag); gain /= Math.hypot(1, w * lag); }
  return { phase, gain };
}
/** page: what the size of that wave is made of: gain times gain, the integral part, the two lags of the reactor, the line. */
export function waveParts(w: number, K: number, s: Setting, line: readonly number[]): { push: number; integral: number; lags: readonly [number, number]; line: number } {
  const lag = (t: number): number => 1 / Math.hypot(1, w * t);
  return { push: K * s.Kc, integral: Math.hypot(1, 1 / (w * s.Ti)), lags: [lag(LAG_T), lag(LAG_X)], line: line.reduce((q, t) => q * lag(t), 1) };
}
/** page: frequency at which the phase passes -180 degrees and the gain there; undefined when it never does. */
export function critical(K: number, s: Setting, line: readonly number[]): { w: number; gain: number } | undefined {
  let lo = 1e-4, hi = 0.5;
  if (openLoop(hi, K, s, line).phase > -Math.PI) return undefined;
  for (let i = 0; i < 60; i++) { const m = Math.sqrt(lo * hi); if (openLoop(m, K, s, line).phase > -Math.PI) lo = m; else hi = m; }
  return { w: lo, gain: openLoop(lo, K, s, line).gain };
}

/** An oil heater invented for the last problem: step of the steam valve in %, rise in degrees C, the two crossings and the interval of the recorder in s. */
export const OIL = { step: 4, rise: 9, t35: 95, t85: 250, record: 10 } as const;
/** page: its three numbers, the settings of two rules, and the dead time if the first crossing came one record earlier. */
export function oilHeater(): { K: number; tau: number; theta: number; early: number; t2: number; zn: Setting; imc: Setting } {
  const K = OIL.rise / OIL.step, { tau, theta } = twoPoint(OIL.t35, OIL.t85);
  const other = twoPoint(OIL.t35 - OIL.record, OIL.t85);
  return { K, tau, theta, early: other.theta, t2: other.tau, zn: ruleOf("zn", K, tau, theta), imc: ruleOf("imc", K, tau, theta) };
}

// ---- the pulses -----------------------------------------------------------------------------------------

/** A sequence of seven bits and a plant that remembers two of them, for the example done by hand. */
export const SEVEN = [1, 1, 1, -1, 1, -1, -1] as const, MEMORY = [2, 1] as const;
/** page: the output of that plant, the sequence repeated without end. */
export const SEVEN_OUT = SEVEN.map((u, i) => MEMORY[0] * u + MEMORY[1] * SEVEN[(i + 6) % 7]!);
/** page: mean of sign times output k bits later. */
export const sevenMean = (k: number): number => SEVEN.reduce((s, u, i) => s + u * SEVEN_OUT[(i + k) % 7]!, 0) / 7;
/** page: the step response rebuilt from the recorder's weights: [time, mol % per K]. */
export const REBUILT: readonly (readonly [number, number])[] = (() => { let s = 0; return PULSES.h.map((h, k) => { s += h; return [(k + 1) * PULSES.bit, s] as const; }); })();
export const PULSE_PERIOD = PULSES.bits * PULSES.bit;

// ---- the spoiled tests -------------------------------------------------------------------------------------

export const FEEDS = [0, 1, 3, 10] as const;
export type FeedSwing = (typeof FEEDS)[number];
export const spoiled = (k: FeedSwing): (typeof SPOILED)[number] => SPOILED.find((s) => s.feed === k)!;
/** page: smallest and largest of a column of the 31 tests; the values the engine refused to give are left out. */
export const span = (v: readonly (number | null)[]): [number, number] => { const q = v.filter((x): x is number => x !== null); return [Math.min(...q), Math.max(...q)]; };
