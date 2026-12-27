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
  absorptionChillerFacts -- what the chapter `absorption-chiller` (BACKLOG
  C1061) says and draws.  THE ENGINE'S: absorptionChillerTable.json, native
  runs recorded by bin/curate/c1061_chiller_rows.py.  THE PAGE'S: ratios,
  balances and the Carnot bound, every function marked `page`.
\*---------------------------------------------------------------------------*/

import table from "./absorptionChillerTable.json";
import { ABSORPTION_QUOTE } from "./coldFromHeatFacts.js";
import type { PanelKnob } from "./knobPanel.js";

export const KELVIN = 273.15;
export const QUOTE = ABSORPTION_QUOTE;
export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
/** Three significant digits, trailing zeros kept, for columns. */
export const g3 = (v: number): string => v.toPrecision(3);
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");

// ---- the engine's rows ------------------------------------------------------------------------------

/** One recorded machine: heats kW (positive numbers), pump W, flows kg/s, temperatures degC, w = mass fraction of LiBr.
 *  tCool: strong solution behind the exchanger; tValve and wValve: its liquid behind the valve; margins: K above the crystallization line. */
export interface Machine {
  Qg: number; Qe: number; Qc: number; Qa: number; Qx: number; W: number; vapor: number; wStrong: number;
  tWarm: number; tCool: number; tValve: number; wValve: number; marginCool: number; marginValve: number;
}
export type GeneratorRow = Machine & { tGen: number };
export type ExchangerRow = Machine & { eff: number };

export const BASE: Machine = table.base;
export const GENERATOR: readonly GeneratorRow[] = table.generator;
export const EXCHANGER: readonly ExchangerRow[] = table.exchanger;
/** The run in which the strong solution would leave the exchanger colder than the weak one enters it. */
export const CROSSED: ExchangerRow = table.crossed;
export const STOPS = table.stops;
export const STREAMS = table.streams;
export const POINTS = table.points;
export const SOLUTION = table.solution;
export const W_WEAK = table.wWeak, P_LOW = table.pLow / 1000, P_HIGH = table.pHigh / 1000;
export const T_COND = table.tCondenser, T_EVAP = table.tEvaporator;
/** Specified in every run, degC. */
export const T_ABS = 40, T_GEN = 90, EFF = 0.6;

export const atGen = (t: number): GeneratorRow => GENERATOR.find((r) => r.tGen === Math.round(t))!;
export const atEff = (e: number): ExchangerRow => EXCHANGER.find((r) => Math.abs(r.eff - e) < 0.01)!;
export const stream = (id: string): (typeof STREAMS)[number] => STREAMS.find((s) => s.id === id)!;

export const GEN_KNOB: PanelKnob & { def: number } = {
  id: "generatorTemperature", label: "generator temperature", unit: "°C", min: 81, max: 98, step: 1, def: 90,
  why: "eighteen recorded machines; at 80 °C no vapor leaves, at 99 °C the solution would crystallize",
};
export const EFF_KNOB: PanelKnob & { def: number } = {
  id: "exchangerEffectiveness", label: "effectiveness of the solution exchanger", min: 0.1, max: 0.8, step: 0.1, def: 0.6,
  why: "eight recorded machines with the generator at 90 °C",
};

// ---- the page's arithmetic -----------------------------------------------------------------------------

/** page: cold over heat paid. */
export const heatRatio = (r: Machine): number => r.Qe / r.Qg;
/** page: kg of weak solution pumped per kg of refrigerant vapor, from the salt balance. */
export const circulation = (r: Machine): number => r.wStrong / (r.wStrong - W_WEAK);
/** page: vapor boiled off 1 kg of weak solution, from the salt balance. */
export const vaporFromSalt = (r: Machine): number => 1 - W_WEAK / r.wStrong;
/** page: heat ratio of the reversible machine between a generator at tGen, the condenser and the evaporator. */
export function carnotBound(tGen: number): number {
  const Tg = tGen + KELVIN, T0 = T_COND + KELVIN, Te = T_EVAP + KELVIN;
  return (1 - T0 / Tg) * Te / (T0 - Te);
}
/** page: heat given to the cooling water per kW of cold. */
export const rejected = (r: Machine): number => (r.Qa + r.Qc) / r.Qe;
/** page: first law of the machine, kW: in minus out. */
export const firstLaw = (r: Machine): number => r.Qg + r.Qe + r.W / 1000 - r.Qa - r.Qc;
/** page: generator heat of the same machine with the exchanger taken away: the generator then pays for Qx too. */
export const heatWithoutExchanger = (r: Machine): number => r.Qg + r.Qx;
export const RATIO_WITHOUT = BASE.Qe / heatWithoutExchanger(BASE);
/** page: the temperature differences at the two ends of the counter-current exchanger, their logarithmic mean and Q over that mean. */
export function exchangerEnds(r: Machine, tGen: number): { hot: number; cold: number; mean: number; UA: number } {
  const hot = tGen - r.tWarm, cold = r.tCool - T_ABS, mean = Math.abs(hot - cold) < 1e-9 ? hot : (hot - cold) / Math.log(hot / cold);
  return { hot, cold, mean, UA: r.Qx / mean };
}
/** The smaller of the two distances to the crystallization line, K. */
export const margin = (r: Machine): number => Math.min(r.marginCool, r.marginValve);
/** kJ per kg of refrigerant vapor. */
export const perKg = (q: number, r: Machine = BASE): number => q / r.vapor;

/** page: boiling temperature (degC) at one of the two pressures for the mass fraction w, linear between two recorded points. */
export function boilsAt(pressure: "low" | "high", w: number): number {
  const p = SOLUTION.boil[pressure], k = p.findIndex((q) => q.w >= w), i = k < 0 ? p.length - 1 : Math.max(k, 1), a = p[i - 1]!, b = p[i]!;
  return a.t + (b.t - a.t) * (w - a.w) / (b.w - a.w);
}
/** page: heat that boils one kilogram of water at the evaporator's temperature, kJ: the cold per kilogram of vapor over the part that arrives behind the valve as liquid. */
export const LATENT_COLD = perKg(BASE.Qe) / (1 - stream("twoPhaseLP").vf);
/** page: enthalpy balance of the refrigerant valve, kJ per kilogram of water: what the flashed part takes, and so what the liquid gives by cooling. */
export const FLASH_HEAT = stream("twoPhaseLP").vf * LATENT_COLD;
/** The weak solution begins to boil at the generator's pressure. */
export const T_FIRST_VAPOR = boilsAt("high", W_WEAK);
/** page: the crystallization temperature (degC) for w, linear between Boryta's points, as the engine reads it. */
export function crystallizesAt(w: number): number {
  const p = SOLUTION.crystal, i = Math.max(p.findIndex((q) => q.w >= w), 1), a = p[i - 1]!, b = p[i]!;
  return a.t + (b.t - a.t) * (w - a.w) / (b.w - a.w);
}
/** page: the mass fraction whose crystallization temperature is t. */
export function wAtLine(t: number): number {
  const p = SOLUTION.crystal, i = p.findIndex((q, k) => k > 0 && p[k - 1]!.t <= t && q.t >= t), a = p[i - 1]!, b = p[i]!;
  return a.w + (b.w - a.w) * (t - a.t) / (b.t - a.t);
}
/** page: kelvin by which 2.1 %, the stated accuracy of the vapor pressure, moves a boiling temperature near the first vapor. */
export const PRESSURE_RMS = 0.021;
export const BOIL_UNCERTAINTY = (() => {
  const p = SOLUTION.weak, i = p.findIndex((q) => q.t >= T_FIRST_VAPOR), a = p[i - 1]!, b = p[i]!;
  return Math.log(1 + PRESSURE_RMS) * (b.t - a.t) / Math.log(b.p / a.p);
})();

// ---- entropy -----------------------------------------------------------------------------------------------

export interface Loss { id: string; name: string; made: number; coldLost: number }
/** page: kW of cold that 1 W/K of entropy costs: the work T0 S made up by the refrigerator between the cold level and the surroundings. */
export const COLD_PER_ENTROPY = (T_COND + KELVIN) / ((T_COND + KELVIN) / (T_EVAP + KELVIN) - 1) / 1000;
/** page: entropy made in each device: engine entropies out minus in, minus each heat over the temperature of the fluid that takes or gives it. */
export const LOSSES: readonly Loss[] = (() => {
  const u = (id: string): (typeof table.entropy)[number] => table.entropy.find((e) => e.unit === id)!;
  const made = (id: string, t?: number): number => u(id).sOut - u(id).sIn - (t === undefined ? 0 : 1000 * u(id).Q / (t + KELVIN));
  const rows: [string, string, number][] = [
    ["absorber", "absorber", made("absorber", T_ABS)], ["exchanger", "solution exchanger", made("shxCold") + made("shxHot")], ["generator", "generator", made("generator", T_GEN)],
    ["refrigerantValve", "refrigerant valve", made("refrigerantValve")], ["condenser", "condenser", made("condenser", T_COND)],
    ["solutionValve", "solution valve", made("solutionValve")], ["evaporator", "evaporator", made("evaporator", T_EVAP)], ["pump", "pump", made("solutionPump")],
  ];
  return rows.map(([id, name, v]) => ({ id, name, made: v, coldLost: v * COLD_PER_ENTROPY }));
})();
export const loss = (id: string): Loss => LOSSES.find((l) => l.id === id)!;
export const ENTROPY_MADE = LOSSES.reduce((s, l) => s + l.made, 0);
/** page: cold of the reversible machine for the generator heat of the shipped case, kW. */
export const REVERSIBLE_COLD = carnotBound(T_GEN) * BASE.Qg;
/** The engine's report counts the heat of the absorber at its coldest inlet; the note of section 7 names the difference. */
export const REPORT_ABSORBER = table.entropy.find((e) => e.unit === "absorber")!.reportSgen;

/** The machines compared in the last section. */
export const CHOICES: readonly { id: string; tGen: number; eff: number; r: Machine }[] = [
  { id: "85-0.6", tGen: 85, eff: 0.6, r: atGen(85) }, { id: "90-0.6", tGen: 90, eff: 0.6, r: atGen(90) }, { id: "90-0.7", tGen: 90, eff: 0.7, r: atEff(0.7) },
  { id: "90-0.8", tGen: 90, eff: 0.8, r: atEff(0.8) }, { id: "95-0.6", tGen: 95, eff: 0.6, r: atGen(95) }, { id: "98-0.6", tGen: 98, eff: 0.6, r: atGen(98) },
];
/** The hot water of the opening question, degC. */
export const T_HOT_WATER = 95;

/** page: the last problem, a stream of hot water said to carry `heat` kW.  Assumed and stated there: heat capacity cp, kJ/(kg K); generator liquid well mixed;
 *  exit temperature; coefficient U, kW/(m2 K); temperature `counted` down to which the heat was counted, degC. */
export const LAST = (() => {
  const heat = 500, cp = 4.2, exit = 92, U = 1, counted = 25, drop = T_HOT_WATER - T_GEN, scale = heat / BASE.Qg, near = exit - T_GEN, mean = (drop - near) / Math.log(drop / near);
  const usable = heat * drop / (T_HOT_WATER - counted), cooler = 85;
  return { heat, cp, exit, U, counted, drop, near, mean, scale, cooler, cold: heat * heatRatio(BASE), leastFlow: heat / (cp * drop), flow: heat / (cp * (T_HOT_WATER - exit)), UA: heat / mean,
    exchangerUA: scale * exchangerEnds(BASE, T_GEN).UA, smallFlow: heat / (cp * (T_HOT_WATER - counted)), usable, usableCold: usable * heatRatio(BASE),
    coolerGain: (T_HOT_WATER - cooler) * heatRatio(atGen(cooler)) / (drop * heatRatio(BASE)) };
})();
