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
  stateFunctionScales -- the arithmetic behind the three-scale figure of the
  step "State functions and path quantities: d and delta" (BACKLOG C751b), as
  pure functions so a test holds it without a browser.

  ENGINE: the temperature, pressure, molar enthalpy and entropy of the states
  A, C1, B, C2, D (stateFunctionFacts.ts).  The gas constant is recovered from
  two engine entropies (arrangements().ratio), never typed.

  PAGE (declared where it is drawn):
    work done on the gas, reversible:  isobar  W = -R (T2 - T1)  (W = -P dv, v = R T / P)
                                       isotherm W = -Q  (ideal gas: dU = 0)
    position along a leg:  isobar  T linear in f;  isotherm  P = P1 (P2/P1)^f,
                           so that s is linear in f and v = T / P is the hyperbola
    count of arrangements: 2^N for N molecules each in one of two halves
    particle in a box:     E_n proportional to n^2 / L^2; levels below E: floor(L sqrt(E))
  The animation is an illustration; none of these is a property.
\*---------------------------------------------------------------------------*/

import type { GasState, Leg, StateName } from "./stateFunctionFacts.js";

/** The three colours of the figure, theme tokens: one per path and one for the entropy. */
export const PATH1_COLOR = "var(--mantine-color-blue-6)";
export const PATH2_COLOR = "var(--mantine-color-orange-6)";
export const ENTROPY_COLOR = "var(--mantine-color-grape-6)";

export type Scale = "macro" | "molecular" | "quantum";
export const SCALES: readonly Scale[] = ["macro", "molecular", "quantum"];

/** PAGE: work done ON the gas by a reversible leg, J/mol; R is the engine's gas constant. */
export function legWork(l: Leg, S: Record<StateName, GasState>, R: number): number {
  return l.kind === "isobar" ? -R * (S[l.to].T - S[l.from].T) : -l.Q;
}

export interface Point { T: number; P: number; s: number; v: number }

/** PAGE: the point at fraction f (0..1) of a leg; v is T / P in K/bar (proportional to the volume). */
export function legPoint(l: Leg, S: Record<StateName, GasState>, f: number): Point {
  const a = S[l.from], b = S[l.to];
  const T = l.kind === "isobar" ? a.T + f * (b.T - a.T) : a.T;
  const P = l.kind === "isobar" ? a.P : a.P * Math.pow(b.P / a.P, f);
  return { T, P, s: a.s + f * (b.s - a.s), v: T / (P / 1e5) };
}

/** PAGE: the leg and the fraction for the progress u (0..1) of a two-leg path. */
export function atProgress(u: number): { leg: 0 | 1; f: number } {
  const x = Math.min(1, Math.max(0, u)) * 2;
  return x >= 1 ? { leg: 1, f: Math.min(1, x - 1) } : { leg: 0, f: x };
}

/** PAGE: the 2^N arrangements of N molecules, each in the left half (0) or the right half (1). */
export const omega = (N: number): number => 2 ** N;
/** The k-th arrangement as sides, molecule 0 first. */
export const arrangement = (N: number, k: number): (0 | 1)[] =>
  Array.from({ length: N }, (_, i) => ((Math.floor(k) >> i) & 1) as 0 | 1);

/** PAGE: relative energy of level n in a box of length L (units of the n = 1 level of L = 1). */
export const levelEnergy = (n: number, L: number): number => (n * n) / (L * L);
/** PAGE: the number of levels with energy at or below E_max, in the same units. */
export const levelsBelow = (Emax: number, L: number): number => Math.floor(L * Math.sqrt(Emax) + 1e-9);

/** Levels as drawn: those whose neighbours are at least `minGap` apart are lines, the rest one band. */
export function drawLevels(Emax: number, L: number, heightPx: number, minGap = 3):
  { lines: number[]; band: [number, number] | null } {
  const N = levelsBelow(Emax, L);
  const ys = Array.from({ length: N }, (_, i) => (levelEnergy(i + 1, L) / Emax) * heightPx);
  const lines: number[] = [];
  let bandLo = -1, bandHi = -1;
  for (let i = 0; i < N; i++) {
    const gapBelow = i === 0 ? Infinity : ys[i]! - ys[i - 1]!;
    const gapAbove = i === N - 1 ? Infinity : ys[i + 1]! - ys[i]!;
    if (Math.min(gapBelow, gapAbove) >= minGap) lines.push(ys[i]!);
    else { if (bandLo < 0) bandLo = ys[i]!; bandHi = ys[i]!; }
  }
  return { lines, band: bandLo >= 0 ? [bandLo, bandHi] : null };
}
