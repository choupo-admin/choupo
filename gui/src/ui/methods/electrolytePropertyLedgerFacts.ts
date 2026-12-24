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
  electrolytePropertyLedgerFacts -- what the chapter `electrolyte-property-ledger`
  (BACKLOG C1050, part 2) says and draws.  THE ENGINE'S and THE RECORDS':
  electrolytePropertyLedgerTable.json, written by bin/curate/c1050_ledger_rows.py
  from native runs on the set Thomsen1996 and from tracked files (golden rows,
  measured tables, the numbers of the set, of the ions and of the solid salt).
  THE PAGE'S: every value or function marked `page`: sums, differences, ratios.
\*---------------------------------------------------------------------------*/

import { osmoticPressureBar } from "../../case/electrolyteModels.js";
import { R, f, signed } from "./excessPropertiesFacts.js";
import table from "./electrolytePropertyLedgerTable.json";
import type { PanelKnob } from "./knobPanel.js";

export { R, f, signed };

// ---- the recorded rows ------------------------------------------------------------------------------

export interface BrineRow { T: number; m: number; gamma: number; phi: number; aw: number; Lphi: number; gE: number; charges: number; rest: number }
/** The brine of the chapter: 1 mol of NaCl per kg of water, 298.15 K. */
export const STATE: BrineRow = table.state;
export const BY_M: readonly BrineRow[] = table.byM;
export const BY_T: readonly BrineRow[] = table.byT;
export const HEAT_50 = table.heat50, HEAT_100 = table.heat100;
export const MEASURED = table.measured, MEASURED_HEAT = table.measuredHeat;
export const IONS = table.ions, SIZE = table.size as Record<string, readonly number[]>, PAIRS = table.pairs;
export const HEATER = table.heater, WATER_HEATER = table.water, MIXER = table.mixer, STRONG = table.strong, STOPS = table.stops, SATURATED: BrineRow = table.saturated, HALITE = table.halite;
export const [TO_3, TO_6] = table.evaporator as [(typeof table.evaporator)[number], (typeof table.evaporator)[number]];
export const BOILING = table.boiling;
export const PROPS_CASE = table.propsCase;
const near = <A extends { m: number }>(rows: readonly A[], m: number): A => rows.reduce((a, b) => (Math.abs(b.m - m) < Math.abs(a.m - m) ? b : a));
export const rowAt = (m: number): BrineRow => near(BY_M, m);
export const measuredAt = (m: number): (typeof MEASURED)[number] => near(MEASURED, m);
export const measuredHeatAt = (m: number): number => near(MEASURED_HEAT, m).Lphi;

export const M_KNOB: PanelKnob & { def: number } = {
  id: "saltMolality", label: "molality of NaCl", unit: "mol/kg", min: 0.5, max: 6, step: 0.5, def: 1,
  why: "the recorded rows go in steps of 0.5; the solution is saturated a little above 6 mol/kg",
};

// ---- the page's arithmetic, all per kg of water ------------------------------------------------------

/** Molar mass of water in the model's own frame, kg/mol (ExtendedUNIQUAC.H, M_w). */
export const M_W = 18.015e-3;
export const N_WATER = 1 / M_W, NU = 2;
/** page: mole fraction of water when both ions are counted. */
export const waterFraction = (m: number): number => 1 / (1 + NU * m * M_W);
export const X_W = waterFraction(STATE.m);
/** page: the coefficient of the salt on the mole-fraction ruler, and that of the water. */
export const GAMMA_X = STATE.gamma / X_W, GAMMA_WATER = STATE.aw / X_W;
/** page: water activity with an osmotic coefficient of one. */
export const idealAw = (m: number): number => Math.exp(-NU * m * M_W);

/** page: relative enthalpy, the entropy term and the excess entropy of the brine; J and J/K per kg of water. */
export const L_STATE = STATE.m * STATE.Lphi, TS_E = L_STATE - STATE.gE, S_E = TS_E / STATE.T;
const AT_50 = BY_T.find((r) => r.T === 323.15)!;
export const L_50 = AT_50.m * AT_50.Lphi;
/** page: mean excess heat capacity from 25 to 50 °C, J/K per kg of water. */
export const CP_E = (L_50 - L_STATE) / (AT_50.T - STATE.T);
/** page: where L of this brine passes through zero, by the straight line between the two rows around it; K. */
export const T_ZERO = ((): number => {
  const i = BY_T.findIndex((r) => r.Lphi > 0), a = BY_T[i - 1]!, b = BY_T[i]!;
  return a.T + (b.T - a.T) * -a.Lphi / (b.Lphi - a.Lphi);
})();
/** page: L of the three liquids of the mixer, J per kg of water of one feed, and what must enter. */
export const BLEND = ((): { strong: number; weak: number; out: number; heat: number } => {
  const strong = MIXER.a * rowAt(MIXER.a).Lphi, weak = MIXER.b * rowAt(MIXER.b).Lphi, out = 2 * MIXER.out * table.blend.Lphi;
  return { strong, weak, out, heat: out - strong - weak };
})();

/** page: the standard state of the two ions together, per mole of salt: kJ, J/K, J/K, cm3. */
export const SALT = {
  h: (IONS.Na.hfAq + IONS.Cl.hfAq) / 1000, s: IONS.Na.sAq + IONS.Cl.sAq, cp: IONS.Na.cpAq + IONS.Cl.cpAq, v: IONS.Na.V0 + IONS.Cl.V0,
} as const;
/** page: entropy of ideal mixing on the molality ruler, sum of n (R - R ln m); J/K per kg of water. */
export const S_DILUTE = NU * STATE.m * R * (1 - Math.log(STATE.m));
/** page: what the salt adds to the entropy of the water, from the ledger, and from the engine's two streams. */
export const S_SALT = STATE.m * SALT.s + S_DILUTE + S_E, S_SALT_RUN = HEATER.S_in - WATER_HEATER.S_in;
/** page: what the salt adds to the enthalpy, kJ per kg of water. */
export const H_SALT_RUN = HEATER.H_in - WATER_HEATER.H_in;
/** page: the share of L in the enthalpy of the stream, parts per million. */
export const L_PPM = Math.abs(L_STATE / 1000 / HEATER.H_in) * 1e6;

/** page: the duty of the heater cut into its three rows, kJ per kg of water. */
export const DUTY = ((): { dT: number; water: number; ions: number; model: number; sum: number } => {
  const dT = HEATER.T_out - HEATER.T_in, water = WATER_HEATER.duty, ions = STATE.m * SALT.cp * dT / 1000, model = (L_50 - L_STATE) / 1000;
  return { dT, water, ions, model, sum: water + ions + model };
})();

/** page: osmotic pressure at 25 °C, bar: with the model's water activity, with an osmotic coefficient of one, with the table's. */
export const PI = osmoticPressureBar(STATE.aw), PI_IDEAL = osmoticPressureBar(idealAw(STATE.m)), PI_MEASURED = osmoticPressureBar(measuredAt(STATE.m).aw);
/** page: the boiling points above that of pure water at 1 atm, K. */
export const RISE = BOILING.brine - BOILING.water, RISE_3 = TO_3.T_boil - TO_3.T_water, RISE_6 = TO_6.T_boil - TO_6.T_water;
/** page: the part of the evaporator's duty that is the change of L, kJ per kg of water fed. */
export const L_EVAPORATOR = (TO_3.m_in * TO_3.Lphi - L_STATE) / 1000;
/** page: the solubility product of the solid and the ion-activity product of the brine, (mol/kg)2. */
export const K_SP = 10 ** HALITE.logK, ionProduct = (r: { m: number; gamma: number }): number => (r.m * r.gamma) ** 2;

/** page: Problem 1, the stronger brine of the shipped heater: its duty cut in the same way, kW. */
export const STRONG_CUT = ((): { dT: number; ions: number; model: number; water: number; noIons: number; noModel: number } => {
  const n = STRONG.flows, dT = STRONG.T_out - STRONG.T_in, ions = (n.Na * IONS.Na.cpAq + n.K * IONS.K.cpAq + n.Cl * IONS.Cl.cpAq) * dT / 3600;
  return { dT, ions, model: STRONG.aqueous, water: STRONG.duty - ions - STRONG.aqueous, noIons: STRONG.duty - ions, noModel: STRONG.duty - STRONG.aqueous };
})();
/** page: Problem 3, the area of one evaporator at 1 atm for 1000 kg/h of water fed: steam temperature in K, U in kW/(m2 K). */
export const AREA = { steam: 383.15, U: 2, water: 1000 } as const;
export const areaFor = (e: { duty: number; T_boil: number }, T = e.T_boil): number => e.duty * AREA.water / 3600 / (AREA.U * (AREA.steam - T));

// ---- the ledger -------------------------------------------------------------------------------------------------

export interface LedgerRow { id: string; section: number; symbol: string; name: string; from: string; value: string; measured: string; enters: string }
const M1 = measuredAt(STATE.m);
/** One row per section: what the brine has gained by the end of it.  Every value is per kg of water. */
export const LEDGER: readonly LedgerRow[] = [
  { id: "state", section: 1, symbol: "n", name: "the state", from: "what was weighed", value: `${f(N_WATER, 2)} mol of water, 1 mol of Na⁺, 1 mol of Cl⁻`, measured: "", enters: "every equation" },
  { id: "gamma", section: 2, symbol: "γ±, φ, a_w", name: "activities of the salt and of the water", from: "slope of Gᴱ with the amount of each",
    value: `γ± = ${f(STATE.gamma, 4)}; φ = ${f(STATE.phi, 4)}; a_w = ${f(STATE.aw, 4)}`, measured: `γ± = ${f(M1.gamma, 3)}; φ = ${f(M1.phi, 4)}; a_w = ${f(M1.aw, 4)}`, enters: "evaporator, membrane, crystallizer" },
  { id: "g", section: 3, symbol: "Gᴱ", name: "excess Gibbs energy", from: "the function itself", value: `${signed(STATE.gE)} J`,
    measured: `${signed(R * STATE.T * NU * (Math.log(M1.gamma) + 1 - M1.phi), 0)} J, from the two coefficients`, enters: "no equation directly; its slopes do" },
  { id: "h", section: 4, symbol: "L", name: "relative enthalpy", from: "slope of Gᴱ/T with 1/T", value: `${signed(L_STATE)} J`, measured: `${signed(measuredHeatAt(STATE.m), 0)} J`, enters: "heater, evaporator, mixer" },
  { id: "cp", section: 4, symbol: "Cₚᴱ", name: "excess heat capacity", from: "slope of L with T", value: `${signed(CP_E)} J/K, mean of 25 to 50 °C`, measured: "", enters: "heater, through L at two temperatures" },
  { id: "s", section: 5, symbol: "Sᴱ", name: "excess entropy", from: "what is left: (L − Gᴱ)/T", value: `${signed(S_E, 2)} J/K`,
    measured: `${signed((measuredHeatAt(STATE.m) / STATE.T) - R * NU * (Math.log(M1.gamma) + 1 - M1.phi), 2)} J/K, from the rows above`, enters: "exergy audit, least work" },
  { id: "v", section: 6, symbol: "Vᴱ", name: "excess volume", from: "slope of Gᴱ with P", value: "0: the function holds no pressure", measured: "", enters: "pump, tank level" },
];
/** What the same brine needs from elsewhere. */
export const ELSEWHERE: readonly { id: string; symbol: string; name: string; from: string; value: string; enters: string }[] = [
  { id: "water", symbol: "h, s, v of water", name: "the pure liquid", from: "equation of state of water", value: `h = ${f(WATER_HEATER.H_in, 0)} kJ; s = ${f(WATER_HEATER.S_in / 1000, 3)} kJ/K; v = ${f(table.volume.water, 1)} cm³`, enters: "every balance" },
  { id: "psat", symbol: "Pˢᵃᵗ", name: "vapor pressure of water", from: "record of water", value: `${f(table.Psat / 1000, 2)} kPa at 25 °C`, enters: "evaporator, beside a_w" },
  { id: "h0", symbol: "h°", name: "enthalpy of the two ions", from: "records of the ions", value: `${f(SALT.h, 2)} kJ`, enters: "every energy balance with a reaction or a solid" },
  { id: "cp0", symbol: "cₚ°", name: "heat capacity of the two ions", from: "records of the ions", value: `${f(SALT.cp)} J/K`, enters: "heater, evaporator" },
  { id: "s0", symbol: "s°", name: "entropy of the two ions", from: "records of the ions", value: `${f(SALT.s)} J/K`, enters: "exergy audit" },
  { id: "dilute", symbol: "R Σ m (1 − ln m)", name: "ideal dilute mixing", from: "the composition alone", value: `${signed(S_DILUTE, 2)} J/K`, enters: "exergy audit, least work" },
  { id: "v0", symbol: "v°", name: "volume of the two ions", from: "records of the ions", value: `${f(SALT.v, 2)} cm³`, enters: "pump, tank level" },
  { id: "vapor", symbol: "steam", name: "the other phase", from: "record of water", value: "enthalpy of the vapor", enters: "evaporator" },
  { id: "solid", symbol: "Kₛₚ", name: "the solid salt", from: "record of the solid", value: `${f(K_SP, 1)} (mol/kg)²`, enters: "crystallizer, beside γ±" },
];
