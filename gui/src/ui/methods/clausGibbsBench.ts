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
  The arithmetic of the chapter "Gibbs equilibrium: the Claus thermal stage"
  (tool claus-gibbs; C535).  Every function here is the page's own closed
  form, applied to numbers the engine's run published (stream compositions,
  mole fractions of a unit).  Nothing in it is a thermodynamic property: the
  standard-state Gibbs energies, enthalpies and the minimisation itself are
  the engine's, run in the browser on the bundled case.
\*---------------------------------------------------------------------------*/

import type { DictOverride } from "../../case/methodRun.js";

/** The bundled identifier of the case every figure and example runs. */
export const CLAUS_WITNESS = "steady/gibbs/claus01_thermal_stage";

/** Gas constant, J/(mol K), as the engine's constants carry it. */
export const R_GAS = 8.314462618;
/** Standard-state pressure, Pa (the engine's constant::Pref). */
export const P_STD = 1.0e5;

/** The elements of the case's atoms( ) lists, in its order. */
export const ELEMENTS = ["C", "H", "N", "O", "S"] as const;
export type Element = (typeof ELEMENTS)[number];

/** The atom matrix of the case's gibbsReactor units (flowsheetDict, the
 *  species lists of `furnace` and `boiler`): species name as the engine
 *  publishes it, atoms per molecule in the order C H N O S. */
export const ATOMS: Readonly<Record<string, readonly [number, number, number, number, number]>> = {
  H2S: [0, 2, 0, 0, 1], SO2: [0, 0, 0, 2, 1], water: [0, 2, 0, 1, 0],
  CO2: [1, 0, 0, 2, 0], CO: [1, 0, 0, 1, 0], N2: [0, 0, 2, 0, 0],
  O2: [0, 0, 0, 2, 0], H2: [0, 2, 0, 0, 0], S2: [0, 0, 0, 0, 2],
  S8: [0, 0, 0, 0, 8], S: [0, 0, 0, 0, 1], SO: [0, 0, 0, 1, 1],
  carbonylSulfide: [1, 0, 0, 1, 1], CS2: [1, 0, 0, 0, 2],
};

/** Moles of each element carried by a stream: b_j = sum_i A_ji n_i, with
 *  n_i = F y_i.  `flow` in any molar unit; the result is in that unit. */
export function elementTotals(composition: Readonly<Record<string, number>>, flow: number): Record<Element, number> {
  const out = { C: 0, H: 0, N: 0, O: 0, S: 0 } as Record<Element, number>;
  for (const [sp, y] of Object.entries(composition)) {
    const a = ATOMS[sp];
    if (!a || !(y > 0)) continue;
    ELEMENTS.forEach((e, j) => { out[e] += a[j]! * y * flow; });
  }
  return out;
}

/** Mean number of sulfur atoms per molecule of ELEMENTAL sulfur (S, S2, S8):
 *  x = (y_S + 2 y_S2 + 8 y_S8) / (y_S + y_S2 + y_S8); null where there is none. */
export function meanAllotrope(y: Readonly<Record<string, number>>): number | null {
  const s = y.S ?? 0, s2 = y.S2 ?? 0, s8 = y.S8 ?? 0;
  const mol = s + s2 + s8;
  return mol > 0 ? (s + 2 * s2 + 8 * s8) / mol : null;
}

/** Share of the sulfur ATOMS of a gas carried by each species, mol/mol. */
export function sulfurShares(y: Readonly<Record<string, number>>): { sp: string; share: number }[] {
  const rows = Object.entries(ATOMS).map(([sp, a]) => ({ sp, atoms: a[4] * (y[sp] ?? 0) }));
  const tot = rows.reduce((s, r) => s + r.atoms, 0);
  return rows.filter((r) => r.atoms > 0).map((r) => ({ sp: r.sp, share: tot > 0 ? r.atoms / tot : 0 }))
    .sort((a, b) => b.share - a.share);
}

/** Standard Gibbs energy change of 4 S2 = S8 implied by an equilibrium
 *  composition of an ideal gas: Delta g = -R T ln[ y_8 / (y_2^4 (P/P0)^3) ],
 *  J/mol; null where either mole fraction is not positive. */
export function allotropeDeltaG(T: number, P: number, y2: number, y8: number): number | null {
  if (!(y2 > 0) || !(y8 > 0) || !(T > 0) || !(P > 0)) return null;
  return -R_GAS * T * Math.log(y8 / (Math.pow(y2, 4) * Math.pow(P / P_STD, 3)));
}

/** Least-squares line y = a + b x through the points; null below two points. */
export function linearFit(pts: readonly (readonly [number, number])[]): { a: number; b: number } | null {
  const n = pts.length;
  if (n < 2) return null;
  const mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxx = 0, sxy = 0;
  for (const [x, y] of pts) { sxx += (x - mx) * (x - mx); sxy += (x - mx) * (y - my); }
  if (!(sxx > 0)) return null;
  const b = sxy / sxx;
  return { a: my - b * mx, b };
}

/** The temperature at which two mole fractions cross, by linear interpolation
 *  between the two sweep points that bracket the sign change of y2 - y8;
 *  null where the sweep never crosses. */
export function crossing(T: readonly number[], y2: readonly number[], y8: readonly number[]): number | null {
  for (let i = 0; i + 1 < T.length; i++) {
    const d0 = y2[i]! - y8[i]!, d1 = y2[i + 1]! - y8[i + 1]!;
    if (d0 === 0) return T[i]!;
    if (d0 * d1 < 0) return T[i]! + (T[i + 1]! - T[i]!) * d0 / (d0 - d1);
  }
  return null;
}

/** A knob value as the dict's number: no floating-point tail. */
export const dictNumber = (v: number): number => Number(v.toFixed(6));

/** The case's own air (0/air): the O2 that burns one third of the 90 kmol/h
 *  of H2S fed (0.5 per mole of H2S), and the N2 that goes with it (79/21). */
export const AIR_O2 = 45, AIR_N2 = 169.285714;

/** The air control as overrides of 0/air: both flows scaled by the factor `a`. */
export const airOverrides = (a: number): DictOverride[] => [
  { file: "0/air", key: "O2", value: dictNumber(AIR_O2 * a), unit: "kmol/h" },
  { file: "0/air", key: "N2", value: dictNumber(AIR_N2 * a), unit: "kmol/h" },
];

/** The boiler's temperature: the second `T` declared in system/flowsheetDict
 *  (the furnace's is the seed of its outer iteration). */
export const boilerT = (T: number): DictOverride =>
  ({ file: "system/flowsheetDict", key: "T", value: T, unit: "K", occurrence: 2 });
