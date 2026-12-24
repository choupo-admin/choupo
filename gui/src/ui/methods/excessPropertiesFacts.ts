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
  excessPropertiesFacts -- what the chapter `excess-properties` (BACKLOG C1050,
  part 1) says and draws.  THE ENGINE'S: excessPropertiesTable.json, native
  runs recorded by bin/curate/c1050_excess_rows.py, and the curve in
  temperature with the five measured states of calorimetryFacts.ts, which
  c1040_calorimetry_rows.py records.  THE LITERATURE'S: the measured heats of
  calorimetryFacts.ts, and `DENSITY`.  THE RECORD'S: `BUBBLE_ONLY`, the text of
  data/standards/parameters/NRTL/ethanol-water.dat.  THE PAGE'S: every value
  or function marked `page`.
\*---------------------------------------------------------------------------*/

import { MIXING, MIX_CURVE, R, f } from "./calorimetryFacts.js";
import table from "./excessPropertiesTable.json";
import type { PanelKnob } from "./knobPanel.js";

export { R, f };
/** With its sign: a deviation from the ideal mixture is above it or below it. */
export const signed = (v: number, d = 1): string => (v > 0 ? "+" : "") + f(v, d);

// ---- the engine's rows ------------------------------------------------------------------------------

export interface Row { T: number; x: number; gamma1: number; gamma2: number; gE_RT: number; gE: number; hE: number }
/** The one state followed through the chapter: component 1 is ethanol, component 2 is water. */
export const STATE: Row = table.state;
export const BY_X: readonly Row[] = table.byX;
const [AT_50, AT_75] = table.second as [Row, Row];
export { AT_50, AT_75 };
export const PURE = table.pure;
export const BOILING = table.boiling;
export const MIXER_CASE = table.mixerCase;
export const [IDEAL_MIXER, NRTL_MIXER] = table.mixers as [(typeof table.mixers)[number], (typeof table.mixers)[number]];
/** The recorder's slope of gE/RT in x at the state, and the largest change of hE when its step in temperature is halved. */
export const RECORDED_SLOPE = table.slope, STEP_CHECK = table.stepCheck;

export const X_KNOB: PanelKnob & { def: number } = {
  id: "ethanolFraction", label: "mole fraction of ethanol", unit: "", min: 0.2, max: 0.8, step: 0.05, def: 0.5,
  why: "the recorded rows go in steps of 0.05; between 0.2 and 0.8 both ends of the tangent stay on the drawing",
};
export const rowAt = (x: number): Row => BY_X.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));

// ---- the values of others --------------------------------------------------------------------------------

/** OIML R 22 (1973), Table I, 25 °C: densities in kg/m3 of water, of the mixture with 72 % of ethanol by mass, and of ethanol. */
export const DENSITY = { water: 997.04, mixture: 858.54, ethanol: 784.95, massFraction: 0.72 } as const;
/** The header of the pair record: the fit to bubble temperatures alone and the fit in use; heats in J/mol at x = 0.5 and 298 K, mean errors in K. */
export const BUBBLE_ONLY = { hE: 298, meanError: 0.317 } as const;
export const IN_USE = { hE: -426, meanError: 0.353 } as const;
/** The same header: the lowest temperature of the boiling points, K. */
export const BOILING_FROM = 307;
/** Two more heats of the series of Nagamachi and Francesconi 2006 at 298.15 K, J/mol: little ethanol, and little water. */
export const DILUTE = { x: 0.15, hE: -770 } as const, RICH = { x: 0.9, hE: -148 } as const;

// ---- the page's arithmetic ----------------------------------------------------------------------------------

/** page: the ideal part of the Gibbs energy of mixing, RT sum x ln x, from the composition alone; J/mol. */
export const G_IDEAL = R * STATE.T * (STATE.x * Math.log(STATE.x) + (1 - STATE.x) * Math.log(1 - STATE.x));
export const G_MIX = G_IDEAL + STATE.gE;
/** page: the tangent to gE/RT at a row, from its slope ln(gamma1) - ln(gamma2): its heights at x = 1 and at x = 0. */
export function tangent(r: Row): { slope: number; atEthanol: number; atWater: number } {
  const slope = Math.log(r.gamma1) - Math.log(r.gamma2);
  return { slope, atEthanol: r.gE_RT + (1 - r.x) * slope, atWater: r.gE_RT - r.x * slope };
}
/** page: T sE = hE - gE, and sE. */
export const tsE = (r: { gE: number; hE: number }): number => r.hE - r.gE;
export const T_SE = tsE(STATE), S_E = T_SE / STATE.T;

/** The curve at x = 0.5, 290 to 390 K, with gE in J/mol. */
export const CURVE = MIX_CURVE.map((m) => ({ T: m.T, gE: R * m.T * m.gE_RT, hE: m.hE }));
/** page: where hE passes through zero, by the straight line between the two rows around it. */
export const T_ZERO = ((): number => {
  const i = CURVE.findIndex((r) => r.hE > 0), a = CURVE[i - 1]!, b = CURVE[i]!;
  return a.T + (b.T - a.T) * -a.hE / (b.hE - a.hE);
})();
/** The five measured heats; `rest` is gE less the measured heat, -T sE, and `share` its part of gE. */
export const HEATS = MIXING.map((m) => {
  const gE = R * m.T * m.gE_RT, rest = gE - m.measured;
  return { T: m.T, t: m.T - 273.15, x: m.x, gE, hE: m.hE, measured: m.measured, u: m.u, rest, share: rest / gE };
});
const [COOL, WARM] = HEATS as [(typeof HEATS)[number], (typeof HEATS)[number]];
export { COOL, WARM };
/** page: sE at the state with the measured heat in place of the model's. */
export const S_E_MEASURED = (COOL.measured - STATE.gE) / STATE.T;

/** page: the mean excess heat capacity between 25 and 50 °C, engine at x = 0.5 and calorimeter at x = 0.5 and 0.495; J/(mol K). */
export const CP_E = (AT_50.hE - STATE.hE) / (AT_50.T - STATE.T);
export const CP_E_MEASURED = (WARM.measured - COOL.measured) / (WARM.T - COOL.T);

/** page: ideal mixing of the volumes of the two liquids, and what the engine's mixture differs from it; cm3/mol. */
export const V_IDEAL = STATE.x * PURE.ethanol.v + (1 - STATE.x) * PURE.water.v, V_MIX = table.mixtureVolume;
/** page: the same from the measured densities at 72 % by mass. */
export const MEASURED_V = ((): { x: number; ideal: number; v: number; vE: number; share: number } => {
  const { massFraction: w, water, ethanol, mixture } = DENSITY, n1 = w / PURE.ethanol.M, n2 = (1 - w) / PURE.water.M, n = n1 + n2;
  const ideal = 1000 * (w / ethanol + (1 - w) / water) / n, v = 1000 / mixture / n;
  return { x: n1 / n, ideal, v, vE: v - ideal, share: (v - ideal) / ideal };
})();

/** page: heat capacity of the two liquids unmixed, per mole of mixture; J/(mol K). */
export const CP_IDEAL = STATE.x * PURE.ethanol.cp + (1 - STATE.x) * PURE.water.cp;
/** page: the rise of an adiabatic mixer fed at 25 °C, -hE = (cp + cpE) dT; K. */
export const RISE = -STATE.hE / (CP_IDEAL + CP_E), RISE_MEASURED = -COOL.measured / (CP_IDEAL + CP_E_MEASURED);
/** page: the entropy of ideal mixing, -R sum x ln x; J/(mol K). */
export const S_IDEAL = -G_IDEAL / STATE.T;

/** page: heating the equimolar liquid from 25 to 75 °C, J/mol, with the pair in use and with the 25 °C heat of the other fit. */
export const PREHEAT = ((): { dT: number; pure: number; inUse: number; other: number } => {
  const dT = AT_75.T - STATE.T, pure = CP_IDEAL * dT, inUse = pure + AT_75.hE - STATE.hE, other = pure + AT_75.hE - BUBBLE_ONLY.hE;
  return { dT, pure, inUse, other };
})();

// ---- the ledger -------------------------------------------------------------------------------------------------

export interface LedgerRow { id: string; section: number; symbol: string; name: string; from: string; value: string; measured: string; enters: string }
/** One row per section: what the state has gained by the end of it. */
export const LEDGER: readonly LedgerRow[] = [
  { id: "g", section: 1, symbol: "gᴱ", name: "excess Gibbs energy", from: "the function itself: RT Σ x ln γ", value: `${signed(STATE.gE)} J/mol`, measured: `through boiling points, from ${f(BOILING_FROM - 273.15, 0)} °C up`, enters: "no equation directly; its slopes do" },
  { id: "gamma", section: 2, symbol: "γ", name: "activity coefficients", from: "slope of gᴱ/RT with composition",
    value: `ethanol ${f(STATE.gamma1, 4)}, water ${f(STATE.gamma2, 4)}`, measured: `through boiling points, from ${f(BOILING_FROM - 273.15, 0)} °C up`, enters: "flash, column: yᵢP = xᵢγᵢPᵢˢᵃᵗ" },
  { id: "h", section: 3, symbol: "hᴱ", name: "excess enthalpy", from: "slope of gᴱ/T with 1/T", value: `${signed(STATE.hE)} J/mol`,
    measured: `${signed(COOL.measured, 0)} ± ${COOL.u} J/mol`, enters: "mixer, heater, exchanger: the energy balance" },
  { id: "s", section: 4, symbol: "sᴱ", name: "excess entropy", from: "what is left: (hᴱ − gᴱ)/T", value: `${signed(S_E, 2)} J/(mol K)`,
    measured: `${signed(S_E_MEASURED, 2)} J/(mol K), with the measured heat`, enters: "exergy audit: the entropy balance" },
  { id: "cp", section: 5, symbol: "cₚᴱ", name: "excess heat capacity", from: "slope of hᴱ with T", value: `${signed(CP_E)} J/(mol K), mean of 25 to 50 °C`,
    measured: `${signed(CP_E_MEASURED)} J/(mol K), same interval`, enters: "heater, exchanger: hᴱ at another temperature" },
  { id: "v", section: 6, symbol: "vᴱ", name: "excess volume", from: "slope of gᴱ with P", value: "0: the model holds no pressure",
    measured: `${signed(MEASURED_V.vE, 2)} cm³/mol`, enters: "pump, flow meter, tank level" },
];
/** What the same state needs from elsewhere. */
export const ELSEWHERE: readonly { id: string; symbol: string; name: string; from: string; value: string; enters: string }[] = [
  { id: "ideal", symbol: "Σ x ln x", name: "ideal mixing", from: "the composition alone", value: `RT Σ x ln x = ${f(G_IDEAL)} J/mol; −R Σ x ln x = ${signed(S_IDEAL, 2)} J/(mol K)`, enters: "entropy balance; splitting of a liquid" },
  { id: "psat", symbol: "Pᵢˢᵃᵗ", name: "vapor pressures", from: "record of each component", value: `ethanol ${f(PURE.ethanol.Psat / 1000, 2)}, water ${f(PURE.water.Psat / 1000, 2)} kPa`, enters: "flash, column, beside γ" },
  { id: "hi", symbol: "hᵢ, cₚᵢ", name: "enthalpies of the liquids", from: "record of each component", value: `cₚ: ethanol ${f(PURE.ethanol.cp)}, water ${f(PURE.water.cp)} J/(mol K)`, enters: "energy balance, beside hᴱ" },
  { id: "si", symbol: "sᵢ", name: "entropies of the liquids", from: "record of each component", value: "from the same cₚ and the entropy at 25 °C", enters: "entropy balance, beside sᴱ" },
  { id: "vi", symbol: "vᵢ", name: "volumes of the liquids", from: "record of each component", value: `ethanol ${f(PURE.ethanol.v, 2)}, water ${f(PURE.water.v, 2)} cm³/mol`, enters: "pump, meter, beside vᴱ" },
  { id: "vapor", symbol: "vapor", name: "the other phase", from: "its own model, here an ideal gas", value: "heats of vaporization from the records", enters: "flash, column, condenser" },
];
