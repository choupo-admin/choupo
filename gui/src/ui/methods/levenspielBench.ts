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
  The arithmetic of the worked examples of the chapter "Reactor sizing: the
  Levenspiel plot" that the engine does not do (levenspielLesson.ts,
  LevenspielTool.tsx).  Pure functions, importable by the node test runner.

  Every function here is the chapter's own arithmetic and is marked so in the
  examples: the closed forms of a first-order law, a staircase of stirred
  tanks over the engine's published points, and the autocatalytic law of
  Example 5, which is a declared assumption and not an engine run.
\*---------------------------------------------------------------------------*/

import type { AreaPoint } from "./RayleighTool.js";

/** Closed forms of the first-order law r = k C_A at the Damkohler number Da = k tau. */
export const firstOrderXPfr = (da: number): number => 1 - Math.exp(-da);
export const firstOrderXCstr = (da: number): number => da / (1 + da);

/** V_CSTR / V_PFR at one conversion for the first-order law: X / [(1 - X)(-ln(1 - X))]. */
export function firstOrderRatio(x: number): number | null {
  if (!(x > 0 && x < 1)) return null;
  return x / ((1 - x) * -Math.log(1 - x));
}

/** Linear interpolation of the engine's published points {x, 1/(-r)} at x;
 *  null outside the points' coverage (never an extrapolation). */
export function interpolateInverseRate(pts: readonly AreaPoint[], x: number): number | null {
  if (pts.length < 2) return null;
  if (x < pts[0]!.x || x > pts[pts.length - 1]!.x) return null;
  for (let i = 1; i < pts.length; ++i) {
    const a = pts[i - 1]!, b = pts[i]!;
    if (x <= b.x) {
      const w = b.x > a.x ? (x - a.x) / (b.x - a.x) : 0;
      return a.f + w * (b.f - a.f);
    }
  }
  return null;
}

/** Volume per mole of feed, (m3 s)/mol, of N stirred tanks in series that
 *  share the conversion 0 -> xf in N equal steps: sum of (x_i - x_(i-1)) / (-r)(x_i),
 *  the ordinate read by linear interpolation on the engine's points. */
export function staircaseSpecificVolume(
  pts: readonly AreaPoint[], xf: number, n: number,
): number | null {
  if (!(n >= 1) || !(xf > 0)) return null;
  let sum = 0;
  for (let i = 1; i <= n; ++i) {
    const xi = (xf * i) / n;
    const f = interpolateInverseRate(pts, xi);
    if (f === null) return null;
    sum += (xf / n) * f;
  }
  return sum;
}

/** The point of least ordinate among the engine's published points. */
export function curveMinimum(pts: readonly AreaPoint[]): AreaPoint | null {
  if (pts.length === 0) return null;
  let m = pts[0]!;
  for (const p of pts) if (p.f < m.f) m = p;
  return m;
}

/** The autocatalytic law of Example 5: -r_A = k C_A C_P with C_A = C_A0 (1 - X)
 *  and C_P = C_A0 (s + X), s = C_P0 / C_A0 the product fraction of the feed.
 *  Volumes are expressed as k C_A0 tau = V k C_A0 / Q, dimensionless, so that
 *  1/(-r_A) enters as 1 / [(1 - X)(s + X)]. */
export const autoOrdinate = (s: number, x: number): number => 1 / ((1 - x) * (s + x));
export const autoPfr = (s: number, x: number): number =>
  Math.log((s + x) / (s * (1 - x))) / (1 + s);
export const autoCstr = (s: number, x: number): number => x * autoOrdinate(s, x);

/** Conversion of the least ordinate, X* = (1 - s)/2, for 0 < s < 1. */
export function autoMinimumX(s: number): number | null {
  return s > 0 && s < 1 ? (1 - s) / 2 : null;
}

/** A tank to X* followed by a tube to xf, in k C_A0 tau; null when xf lies below X*. */
export function autoTankThenTube(s: number, xf: number): number | null {
  const xs = autoMinimumX(s);
  if (xs === null || xf < xs) return null;
  return autoCstr(s, xs) + (autoPfr(s, xf) - autoPfr(s, xs));
}
