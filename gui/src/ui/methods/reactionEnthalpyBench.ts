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
  reactionEnthalpyBench -- the page's arithmetic for the chapter "Reaction
  enthalpy and temperature" (tool reaction-enthalpy; C535).

  The engine's numbers (the standard reaction enthalpy at seven temperatures)
  come from the witness run.  What this file adds is arithmetic a reader can
  redo by hand:

    * the reaction heat capacity and its integral, from the ideal-gas heat
      capacity polynomials and formation enthalpies of the three catalogue
      records the witness reads (N2, H2, NH3), evaluated as
      Component.cpp does (h = dHf_298 + integral of cp from 298.15 K to T);
    * the straight line of a constant reaction heat capacity;
    * the sensible-heat terms of the two-path closure.
\*---------------------------------------------------------------------------*/

import { parse, toJson, type JsonDict } from "../../dict/index.js";
import { rawRecordFor } from "../../case/catalogue.js";

/** The witness and the temperatures its `haberT` operation declares.  The
 *  diagnostic keys are the operation's own: `haberBosch_T<int K>K_dH_kJ_mol`. */
export const ENTHALPY_WITNESS = "props/gibbs/reactionEnthalpy01_haber_kirchhoff";
export const ENTHALPY_OP = "haberT";
export const ENTHALPY_TEMPERATURES: readonly number[] =
  [298.15, 400, 500, 600, 700, 773.15, 800];
/** Moles of ammonia per mole of reaction (N2 + 3 H2 -> 2 NH3). */
export const NH3_PER_REACTION = 2;
/** The datum temperature of the formation enthalpies, K. */
export const T_DATUM = 298.15;
/** The base-data value of the PEQ 2026-27 project, section 2.4: kJ per mole of NH3. */
export const BASE_DATA_DH = -46.1;

export function diagKey(T: number): string {
  return `haberBosch_T${Math.floor(T)}K_dH_kJ_mol`;
}

/** Kirchhoff with a CONSTANT reaction heat capacity, per mole of NH3:
 *  dH(T) = dH(T0) + dCp (T - T0).  dCp in J/(K mol NH3), dH in kJ/mol NH3. */
export function kirchhoffConstant(dH0: number, dCp_J: number,
  T0: number, T: number): number {
  return dH0 + (dCp_J / 1000) * (T - T0);
}

/** One species of the reaction, per mole of ammonia: coefficient, formation
 *  enthalpy at 298.15 K (J/mol) and the heat-capacity polynomial (J/(mol K)). */
export interface Species { name: string; nu: number; hf: number; cp: readonly number[]; range: readonly [number, number] }

/** The reaction N2 + 3 H2 -> 2 NH3 written per mole of NH3. */
export const SPECIES_ORDER: readonly { name: string; nu: number }[] = [
  { name: "N2", nu: -0.5 }, { name: "H2", nu: -1.5 }, { name: "NH3", nu: 1 },
];

function record(name: string): JsonDict {
  const raw = rawRecordFor(name);
  if (!raw) throw new Error(`component '${name}' is absent from the catalogue`);
  return toJson(parse(raw));
}

function numberOf(d: JsonDict | undefined, key: string, where: string): number {
  const v = d?.[key];
  if (typeof v !== "number") throw new Error(`${where}: '${key}' is not a number`);
  return v;
}

/** The three records the witness reads, from the catalogue the browser carries. */
export function reactionSpecies(): Species[] {
  return SPECIES_ORDER.map(({ name, nu }) => {
    const d = record(name);
    const th = d.standardThermochemistry as JsonDict | undefined;
    const cp = d.idealGasHeatCapacity as JsonDict | undefined;
    const coef = cp?.coefficients;
    const tr = cp?.Trange;
    if (!Array.isArray(coef) || coef.some((c) => typeof c !== "number")) {
      throw new Error(`${name}: idealGasHeatCapacity.coefficients is not a list of numbers`);
    }
    if (cp?.model !== "polynomial") throw new Error(`${name}: the heat capacity is not a polynomial`);
    const range: [number, number] = Array.isArray(tr) && tr.length === 2
      ? [Number(tr[0]), Number(tr[1])] : [0, Infinity];
    return { name, nu, hf: numberOf(th, "dHf_298", name), cp: coef as number[], range };
  });
}

/** c_p of a polynomial record at T, J/(mol K). */
export function cpAt(coef: readonly number[], T: number): number {
  return coef.reduce((s, c, i) => s + c * T ** i, 0);
}

/** The integral of the polynomial from T0 to T, J/mol. */
export function cpIntegral(coef: readonly number[], T0: number, T: number): number {
  return coef.reduce((s, c, i) => s + c * (T ** (i + 1) - T0 ** (i + 1)) / (i + 1), 0);
}

/** Reaction heat capacity per mole of NH3 at T, J/(K mol NH3): sum of nu cp. */
export function reactionCp(sp: readonly Species[], T: number): number {
  return sp.reduce((s, x) => s + x.nu * cpAt(x.cp, T), 0);
}

/** Standard reaction enthalpy at 298.15 K per mole of NH3 from the records, kJ. */
export function reactionEnthalpyDatum(sp: readonly Species[]): number {
  return sp.reduce((s, x) => s + x.nu * x.hf, 0) / 1000;
}

/** Kirchhoff's integral from the records: dH(T) = dH(T0) + integral of the
 *  reaction heat capacity, kJ per mole of NH3. */
export function kirchhoffFromRecords(sp: readonly Species[], T: number): number {
  const sens = sp.reduce((s, x) => s + x.nu * cpIntegral(x.cp, T_DATUM, T), 0);
  return reactionEnthalpyDatum(sp) + sens / 1000;
}

/** The sensible heat taken from 298.15 K to T by the reactants (positive when
 *  heated) and by the product, kJ per mole of NH3 made.  The reactants'
 *  figure is the heat to bring them from 298.15 K to T. */
export function sensibleTerms(sp: readonly Species[], T: number): { reactants: number; product: number } {
  let reactants = 0, product = 0;
  for (const x of sp) {
    const q = cpIntegral(x.cp, T_DATUM, T) / 1000;
    if (x.nu < 0) reactants += -x.nu * q; else product += x.nu * q;
  }
  return { reactants, product };
}

/** True where T lies inside the declared range of every record. */
export function inRange(sp: readonly Species[], T: number): boolean {
  return sp.every((x) => T >= x.range[0] && T <= x.range[1]);
}
