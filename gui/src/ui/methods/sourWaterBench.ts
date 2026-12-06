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
  The arithmetic of the chapter "Sour-water stripping: speciation and the
  reactive column" (tool sour-water; C535).  Every function here is the page's
  own closed form, applied to the columns of the per-stage profile the engine
  published (temperature, pH, molalities, mole fractions).  Nothing in it is a
  thermodynamic property: the speciation, the activity coefficients and the
  column solution are the engine's, run in the browser on the bundled case.

  The two constants of the sulfide record are typed here from
  tutorials/steady/distillation/stripper02_sour_water_h2s/constant/chemistry/
  H2Saq-formation.dat (logK25 and dH), and a test pins them to that file.
\*---------------------------------------------------------------------------*/

import type { DictOverride } from "../../case/methodRun.js";

/** The bundled identifier of the case every figure and example runs. */
export const SOURWATER_WITNESS = "steady/distillation/stripper02_sour_water_h2s";

/** Gas constant, J/(mol K), as the engine's constants carry it. */
export const R_GAS = 8.314462618;
/** Reference temperature of the records, K. */
export const T_REF = 298.15;
/** log10 of the formation constant of H2S(aq) from HS- and H+ at T_REF (record H2Saq-formation). */
export const LOGK25_H2S = 6.994;
/** Enthalpy of that formation reaction, J/mol (same record). */
export const DH_H2S = -22175;

/** The reflux ratio of the control: the `refluxRatio` of the tower's operation block. */
export const refluxOverride = (R: number): DictOverride =>
  ({ file: "system/flowsheetDict", key: "refluxRatio", value: R });

/** A number written into a dictionary without a floating-point tail. */
export const dictNumber = (v: number): number => Number(v.toPrecision(10));

/** The per-stage columns of a column profile, by the names the engine prints. */
export type Profile = Readonly<Record<string, readonly number[]>>;

/** The profile of the unit `unit` in a run's result, or null. */
export function profileOf(
  profiles: readonly { unit: string; columns: { [name: string]: number[] } }[] | undefined, unit: string,
): Profile | null {
  const p = profiles?.find((q) => q.unit === unit);
  return p && Array.isArray(p.columns.pH) ? p.columns : null;
}

/** log10 of the dissociation constant of H2S(aq) at T by the engine's
 *  van't Hoff form with a constant enthalpy: the formation exponent
 *  log10 K_f(T) = log10 K_f(T0) + dH/(R ln 10) (1/T0 - 1/T) is the exponent
 *  pK1 of the dissociation (K1 = 1/K_f). */
export function pK1Record(T: number): number {
  return LOGK25_H2S + DH_H2S / (R_GAS * Math.LN10) * (1 / T_REF - 1 / T);
}

/** Apparent exponent pH - log10(m_HS/m_H2S) of a stage; null where either molality is not positive. */
export function pK1Apparent(pH: number, mHS: number, mH2S: number): number | null {
  if (!(mHS > 0) || !(mH2S > 0) || !Number.isFinite(pH)) return null;
  return pH - Math.log10(mHS / mH2S);
}

/** Share of the dissolved sulfide present as the molecule, m_H2S / (m_H2S + m_HS); null for an empty family. */
export function molecularShare(mHS: number, mH2S: number): number | null {
  const t = mHS + mH2S;
  return t > 0 ? mH2S / t : null;
}

/** Charge of the cations and of the anions of a stage, mol(+)/kg, from the profile's species columns:
 *  cations NH4+ and H+; anions HCO3-, CO3(2-) twice, HS- and OH-.  Species a case does not print count as zero. */
export function chargeBalance(p: Profile, j: number): { pos: number; neg: number; rel: number } {
  const c = (name: string): number => { const v = p[name]?.[j]; return v !== undefined && Number.isFinite(v) ? v : 0; };
  const pos = c("m_NH4") + c("m_H");
  const neg = c("m_HCO3") + 2 * c("m_CO3") + c("m_HS") + c("m_OH");
  return { pos, neg, rel: pos + neg > 0 ? (pos - neg) / (pos + neg) : 0 };
}

/** Effective apparent distribution ratio y/x of a component on a stage; null where the liquid has none. */
export function effectiveK(p: Profile, comp: string, j: number): number | null {
  const x = p[`x_${comp}`]?.[j], y = p[`y_${comp}`]?.[j];
  if (x === undefined || y === undefined || !(x > 0) || !Number.isFinite(y)) return null;
  return Math.max(y, 0) / x;
}

/** Activity coefficient of the hydrogen ion implied by the printed pH and molality: 10^-pH / m_H. */
export function gammaH(pH: number, mH: number): number | null {
  return mH > 0 && Number.isFinite(pH) ? Math.pow(10, -pH) / mH : null;
}
