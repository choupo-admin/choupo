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
  henNetworkFacts -- what the chapter `heat-exchanger-network` (BACKLOG C1012,
  slice S5; design docs/design/c1012-optimisation-kkt-global-networks.md
  section 3.3) reads, and the arithmetic the page does.

  ONE SOURCE: henNetworkTable.json (bin/curate/c1012_hen_table.py), the rows
  of the `expected` goldens of hen01_four_stream_mer and hen02_cross_pinch.
  Origin: ENGINE (a golden is what a run printed).  The pinch pass's own KPIs
  (targets, pinch temperatures, current duties) and the design specification's
  solved areas and duties are those rows.

  NO PHYSICS HERE.  The heat-capacity flow rate of a stream, the region of an
  exchanger against the pinch, the minimum number of units and the heat that
  crosses the pinch are the page's arithmetic on those rows, each in one
  function, marked `page`.
\*---------------------------------------------------------------------------*/

import table from "../../case/henNetworkTable.json";

export const TABLE = table;
export const GENERATOR = "bin/curate/c1012_hen_table.py";
export const CASE_ONE = "hen01_four_stream_mer";
export const CASE_TWO = "hen02_cross_pinch";
export const DT_MIN = table.dTmin_K;
/** Temperatures of one golden against another: the design specification stops at 1e-4 K. */
export const T_TOL = 0.01;

export interface Exchanger {
  name: string; in: string[]; out: string[]; Q_kW: number; area: number; U: number;
  T_hot_in: number; T_hot_out: number; T_cold_in: number; T_cold_out: number; dT_min_segments: number;
}
export interface Utility { name: string; in: string[]; out: string[]; Q_kW: number; T_in: number; T_out: number; F: number }
export interface Pinch {
  Q_H_min_kW: number; Q_C_min_kW: number; T_pinch_hot_K: number; T_pinch_cold_K: number; T_pinch_K: number;
  Q_heat_current_kW: number; Q_cool_current_kW: number;
}
export interface NetworkCase { id: string; pinch: Pinch; exchangers: Exchanger[]; utilities: Utility[] }

export const networkCase = (id: typeof CASE_ONE | typeof CASE_TWO): NetworkCase => {
  const c = (table.cases as unknown as Record<string, Omit<NetworkCase, "id">>)[id];
  if (!c) throw new Error(`no recorded network case ${id}`);
  return { id, ...c };
};

export const sig = (n: number) => (v: number): string => (Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—");
export const g3 = sig(3), g4 = sig(4);
/** `page`: a number as shown: three decimals for tens, otherwise at most four significant figures. */
export const g5 = (v: number): string => (Math.abs(v) >= 10 && Math.abs(v) < 100 ? String(Number(v.toFixed(3))) : g4(v));
export const celsius = (k: number): string => g4(k - 273.15);

/** `page`: the heat-capacity flow rates of an exchanger's two sides, kW/K, from its duty and its terminal temperatures. */
export const cpHot = (x: Exchanger): number => x.Q_kW / (x.T_hot_in - x.T_hot_out);
export const cpCold = (x: Exchanger): number => x.Q_kW / (x.T_cold_out - x.T_cold_in);

export type Region = "above" | "below" | "across" | "straddling";
/** `page`: where an exchanger sits against the pinch (hot side against the hot pinch temperature, cold side against the cold one). */
export function region(x: Exchanger, p: Pinch): Region {
  const hotAbove = x.T_hot_out >= p.T_pinch_hot_K - T_TOL, hotBelow = x.T_hot_in <= p.T_pinch_hot_K + T_TOL;
  const coldAbove = x.T_cold_in >= p.T_pinch_cold_K - T_TOL, coldBelow = x.T_cold_out <= p.T_pinch_cold_K + T_TOL;
  if (hotAbove && coldBelow) return "across";
  if (hotAbove && coldAbove) return "above";
  if (hotBelow && coldBelow) return "below";
  return "straddling";
}
/** `page`: the CP rule at the pinch: above, hot CP <= cold CP; below, hot CP >= cold CP.  A match not at the pinch is not bound by it. */
export function cpRuleHolds(x: Exchanger, r: Region): boolean | null {
  if (r === "above") return cpHot(x) <= cpCold(x) + 1e-9;
  if (r === "below") return cpHot(x) >= cpCold(x) - 1e-9;
  return null;
}
/** `page`: whether a match touches the pinch (the hot side ends or starts at the hot pinch temperature). */
export const atPinch = (x: Exchanger, p: Pinch): boolean =>
  [x.T_hot_in, x.T_hot_out].some((t) => Math.abs(t - p.T_pinch_hot_K) <= T_TOL)
  && [x.T_cold_in, x.T_cold_out].some((t) => Math.abs(t - p.T_pinch_cold_K) <= T_TOL);

/** `page`: the heat that process exchangers put across the pinch, kW: the duties of the exchangers whose hot side lies above it and cold side below. */
export const crossingHeat = (c: NetworkCase): number =>
  c.exchangers.filter((x) => region(x, c.pinch) === "across").reduce((s, x) => s + x.Q_kW, 0);
/** `page`: the excess of the current utility use over the target, heating and cooling. */
export const excessHeating = (c: NetworkCase): number => c.pinch.Q_heat_current_kW - c.pinch.Q_H_min_kW;
export const excessCooling = (c: NetworkCase): number => c.pinch.Q_cool_current_kW - c.pinch.Q_C_min_kW;

export interface ProcessStream { id: string; kind: "hot" | "cold"; supply: number; target: number }
/** `page`: a process stream's supply and target temperature from the rows of every unit that touches a stream of its name prefix. */
export function processStreams(c: NetworkCase): ProcessStream[] {
  const temps: Record<string, number[]> = {};
  const add = (name: string, t: number) => { const k = name.slice(0, 2); (temps[k] ??= []).push(t); };
  for (const x of c.exchangers) {
    add(x.in[0]!, x.T_hot_in); add(x.out[0]!, x.T_hot_out); add(x.in[1]!, x.T_cold_in); add(x.out[1]!, x.T_cold_out);
  }
  for (const u of c.utilities) { add(u.in[0]!, u.T_in); add(u.out[0]!, u.T_out); }
  return Object.keys(temps).sort().map((k) => {
    const hot = k.startsWith("h");
    const lo = Math.min(...temps[k]!), hi = Math.max(...temps[k]!);
    return { id: k.toUpperCase(), kind: hot ? "hot" : "cold", supply: hot ? hi : lo, target: hot ? lo : hi } as ProcessStream;
  });
}
/** `page`: the number of streams of a region, utility included (a utility counts when its target is above zero). */
export function streamCount(c: NetworkCase, side: "above" | "below"): number {
  const p = c.pinch, ss = processStreams(c);
  const n = ss.filter((s) => s.kind === "hot"
    ? (side === "above" ? s.supply > p.T_pinch_hot_K + T_TOL : s.target < p.T_pinch_hot_K - T_TOL)
    : (side === "above" ? s.target > p.T_pinch_cold_K + T_TOL : s.supply < p.T_pinch_cold_K - T_TOL)).length;
  const utility = side === "above" ? p.Q_H_min_kW : p.Q_C_min_kW;
  return n + (utility > T_TOL ? 1 : 0);
}
/** `page`: the smallest number of units, (N above - 1) + (N below - 1). */
export const minimumUnits = (c: NetworkCase): number => (streamCount(c, "above") - 1) + (streamCount(c, "below") - 1);
/** `page`: the units the case contains: exchangers plus utility units. */
export const unitCount = (c: NetworkCase): number => c.exchangers.length + c.utilities.length;
/** `page`: the utility units that heat and the ones that cool, by the sign of the duty. */
export const heaters = (c: NetworkCase): Utility[] => c.utilities.filter((u) => u.Q_kW > 0);
export const coolers = (c: NetworkCase): Utility[] => c.utilities.filter((u) => u.Q_kW < 0);
/** `page`: the pair a unit joins, as "H1 - C1", from the stream names it carries. */
export const pairOf = (x: Exchanger): string => `${x.in[0]!.slice(0, 2).toUpperCase()} - ${x.in[1]!.slice(0, 2).toUpperCase()}`;
