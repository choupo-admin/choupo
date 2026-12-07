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
  routeScreeningMath -- the arithmetic of the route-screening chapter.

  Nothing here is the engine's.  Every function is arithmetic on data that has
  a home elsewhere: the molar masses and the standard formation data of the
  catalogue (data/standards/components/<name>.dat, held to this file by
  tests/routeScreeningTool.test.ts), the stoichiometric coefficients of the
  witness (constant/reactions, held likewise), and prices the reader sets.
  The engine's own numbers (K, conversion, heat of reaction, the Gibbs
  outlet) are read from a run and set beside these.
\*---------------------------------------------------------------------------*/

/** Molar masses, kg/kmol: data/standards/components/<name>.dat `MW`. */
export const MW: Readonly<Record<string, number>> = {
  methanol: 32.042, CO: 28.010, H2: 2.016, CO2: 44.010,
  CH4: 16.043, O2: 31.999, water: 18.015,
};

/** Standard formation data of the ideal gas at 298.15 K: the catalogue's
 *  `standardThermochemistry` { dHf_298 [J/mol], s_298 [J/(mol K)] }; the test
 *  reads each record.  The formation entropy of a compound is the absolute
 *  entropy of the compound less those of its elements, so the table keeps the
 *  absolute entropies and the reaction entropy is the stoichiometric sum. */
export const FORMATION: Readonly<Record<string, { dHf: number; s: number }>> = {
  CO: { dHf: -110530.0, s: 197.660 },
  H2: { dHf: 0.0, s: 130.680 },
  methanol: { dHf: -200940.0, s: 239.880 },
  CO2: { dHf: -393520.0, s: 213.790 },
  water: { dHf: -241826.0, s: 188.834 },
  CH4: { dHf: -74520.0, s: 186.270 },
  O2: { dHf: 0.0, s: 205.150 },
};

/** The gas constant, J/(mol K). */
export const R_GAS = 8.314462618;

/** A route: its reaction as the case declares it (the test holds `nu` to
 *  constant/reactions) and the units that answer for it. */
export interface Route {
  key: "A" | "B" | "C";
  name: string;
  tex: string;
  nu: Readonly<Record<string, number>>;
  gibbs: string | null;
}

export const PRODUCT = "methanol";

export const ROUTES: readonly Route[] = [
  { key: "A", name: "synthesis gas",
    tex: String.raw`\mathrm{CO} + 2\,\mathrm{H_2} \rightarrow \mathrm{CH_3OH}`,
    nu: { CO: -1, H2: -2, methanol: 1 }, gibbs: null },
  { key: "B", name: "CO₂ hydrogenation",
    tex: String.raw`\mathrm{CO_2} + 3\,\mathrm{H_2} \rightarrow \mathrm{CH_3OH} + \mathrm{H_2O}`,
    nu: { CO2: -1, H2: -3, methanol: 1, water: 1 }, gibbs: null },
  { key: "C", name: "direct oxidation of methane",
    tex: String.raw`2\,\mathrm{CH_4} + \mathrm{O_2} \rightarrow 2\,\mathrm{CH_3OH}`,
    nu: { CH4: -2, O2: -1, methanol: 2 }, gibbs: "outGibbsC" },
];

/** Placeholder prices, EUR/kg: round numbers that make the arithmetic
 *  visible.  Not market data. */
export const PRICE_PLACEHOLDERS: Readonly<Record<string, number>> = {
  methanol: 0.40, CO: 0.15, H2: 2.00, CO2: 0.05, CH4: 0.30, O2: 0.05,
};

/** Mass of raw material c consumed per kg of product, kg/kg. */
export function rawPerProduct(route: Route, c: string): number {
  const nuP = route.nu[PRODUCT] ?? 0;
  const nu = route.nu[c] ?? 0;
  if (nu >= 0) return 0;
  return (-nu * (MW[c] ?? NaN)) / (nuP * (MW[PRODUCT] ?? NaN));
}

/** Stoichiometric gross margin per kg of product (by-products valued at
 *  zero). */
export function grossMargin(route: Route, price: Readonly<Record<string, number>>):
  number {
  let cost = 0;
  for (const [c, nu] of Object.entries(route.nu))
    if (nu < 0) cost += rawPerProduct(route, c) * (price[c] ?? NaN);
  return (price[PRODUCT] ?? NaN) - cost;
}

/** The price of raw material `c` at which the gross margin is zero, the
 *  other prices held; null where the route does not consume `c`. */
export function breakEvenPrice(route: Route, c: string,
  price: Readonly<Record<string, number>>): number | null {
  const m = rawPerProduct(route, c);
  if (m === 0) return null;
  return (grossMargin(route, price) + m * (price[c] ?? NaN)) / m;
}

/** Atom economy: product mass over reactant mass, as written. */
export function atomEconomy(route: Route): number {
  let fed = 0;
  for (const [c, nu] of Object.entries(route.nu))
    if (nu < 0) fed += -nu * (MW[c] ?? NaN);
  return ((route.nu[PRODUCT] ?? 0) * (MW[PRODUCT] ?? NaN)) / fed;
}

/** Mass of co-products per kg of product, as written, kg/kg. */
export function coproductPerProduct(route: Route): number {
  const ae = atomEconomy(route);
  return (1 - ae) / ae;
}

/** Reaction enthalpy (J/mol of extent) and entropy (J/(mol K)) at 298.15 K
 *  from the formation table. */
export function reaction298(route: Route): { dH: number; dS: number } {
  let dH = 0, dS = 0;
  for (const [c, nu] of Object.entries(route.nu)) {
    dH += nu * (FORMATION[c]?.dHf ?? NaN);
    dS += nu * (FORMATION[c]?.s ?? NaN);
  }
  return { dH, dS };
}

/** ln K at T from constant dH and dS (no heat-capacity term), standard state
 *  1 bar. */
export function lnKConstant(route: Route, T_K: number): number {
  const { dH, dS } = reaction298(route);
  return -(dH - T_K * dS) / (R_GAS * T_K);
}

/** ln Q(xi) - ln K for ONE gas reaction of an ideal-gas mixture fed at its
 *  stoichiometric ratio (n_i = |nu_i| for the reactants, 0 for the
 *  products), P in units of the standard pressure. */
function residual(route: Route, xi: number, lnK: number, PoverP0: number): number {
  let ntot = 0, sumNu = 0;
  const n: Record<string, number> = {};
  for (const [c, nu] of Object.entries(route.nu)) {
    n[c] = (nu < 0 ? -nu : 0) + nu * xi;
    ntot += n[c]!;
    sumNu += nu;
  }
  let lnQ = sumNu * Math.log(PoverP0);
  for (const [c, nu] of Object.entries(route.nu)) lnQ += nu * Math.log(n[c]! / ntot);
  return lnQ - lnK;
}

/** The extent of the reaction (equal to the conversion of every reactant,
 *  the feed being stoichiometric) at which ln Q = ln K, by bisection on
 *  (0, 1).  The residual rises monotonically with the extent. */
export function equilibriumConversion(route: Route, lnK: number, PoverP0: number): number {
  let lo = 0, hi = 1;
  for (let k = 0; k < 200; k++) {
    const mid = 0.5 * (lo + hi);
    if (mid <= lo || mid >= hi) break;
    if (residual(route, mid, lnK, PoverP0) < 0) lo = mid; else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** Sum of the stoichiometric coefficients (change of the gas moles). */
export function sumNu(route: Route): number {
  return Object.values(route.nu).reduce((a, b) => a + b, 0);
}
