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
  solventMixtureHand -- the chapter's OWN arithmetic for "Choosing a solvent,
  or a solvent mixture", written out so that the engine's printed number can
  be set beside a hand number.  Every function is one relation of the lesson
  (solventMixtureLesson.ts), evaluated as src/propertyOps/HansenMixture.cpp
  evaluates it; the chapter marks every result of these functions `page`.

  Units: MPa^1/2 for parameters and distances, cm^3/mol for molar volumes,
  J/mol and K for the cohesive energy.
\*---------------------------------------------------------------------------*/

/** A point of the Hansen space, MPa^1/2. */
export interface Triple { dD: number; dP: number; dH: number }

/** The gas constant, J/(mol K) (the value of the engine's constant::R). */
export const R_GAS = 8.314462618;

/** Hildebrand parameter from the cohesive energy: sqrt((dHvap - R T)/V), MPa^1/2.
 *  dHvap in J/mol, T in K, Vm in cm^3/mol (J/cm^3 is MPa). */
export function hildebrand(dHvap: number, T: number, Vm: number): number {
  return Math.sqrt((dHvap - R_GAS * T) / Vm);
}

/** The length of a triple: sqrt(dD^2 + dP^2 + dH^2), MPa^1/2. */
export function tripleLength(t: Triple): number {
  return Math.sqrt(t.dD * t.dD + t.dP * t.dP + t.dH * t.dH);
}

/** The squared Hansen distance, MPa: the factor 4 on the dispersion term. */
export function distanceSquared(t: Triple, c: Triple): number {
  const a = t.dD - c.dD, b = t.dP - c.dP, d = t.dH - c.dH;
  return 4 * a * a + b * b + d * d;
}

/** The Hansen distance, MPa^1/2. */
export function distance(t: Triple, c: Triple): number {
  return Math.sqrt(distanceSquared(t, c));
}

/** The volume-fraction average of two triples at the fraction `phiB` of the second. */
export function mixTriple(a: Triple, b: Triple, phiB: number): Triple {
  const f = (x: number, y: number) => (1 - phiB) * x + phiB * y;
  return { dD: f(a.dD, b.dD), dP: f(a.dP, b.dP), dH: f(a.dH, b.dH) };
}

/** The volume fraction of the second solvent for a declared mole fraction `x`
 *  of it, with the pure liquids' molar volumes V0 and V1 (additive volumes). */
export function volumeFractionOfSecond(x: number, V0: number, V1: number): number {
  return (x * V1) / ((1 - x) * V0 + x * V1);
}

/** The Teas fractions of a triple. */
export function teas(t: Triple): { fd: number; fp: number; fh: number } {
  const s = t.dD + t.dP + t.dH;
  return { fd: t.dD / s, fp: t.dP / s, fh: t.dH / s };
}

/** True when a pure solvent agrees with the sphere: RED < 1 with a rating of
 *  1 or 2 (soluble, almost soluble), or RED > 1 with a rating of 3 or more. */
export function agreesWithSphere(RED: number, rating: number): boolean {
  return RED < 1 ? rating <= 2 : rating >= 3;
}

/** The row of a table whose declared fraction is `s` (to 1e-9), or undefined. */
export function rowAt<T extends { s: number }>(t: { rows: T[] }, s: number): T | undefined {
  return t.rows.find((r) => Math.abs(r.s - s) < 1e-9);
}

/** The three terms of the squared distance, MPa: the dispersion term carries the factor 4. */
export function distanceTerms(t: Triple, c: Triple): { d: number; p: number; h: number } {
  const a = t.dD - c.dD, b = t.dP - c.dP, d = t.dH - c.dH;
  return { d: 4 * a * a, p: b * b, h: d * d };
}
