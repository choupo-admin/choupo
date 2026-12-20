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
-------------------------------------------------------------------------------
  waterSaturation.ts -- the saturation line of water as the ENGINE printed it.

  ONE home for "the saturation pressure of water at T" and "the boiling
  temperature of water at P" on the pages that need them at the position of a
  control (fault-diagnosis: the room temperatures; utilities-heat-quality:
  the header and boiler pressures).  The numbers are the rows of
  waterSaturationCurve.json: recorded native runs of the `steamTables`
  operation (IAPWS-IF97) on a scratch copy of
  tutorials/props/steam/steam05_rigid_tank_isochore, written by
  bin/curate/c633_water_saturation.py (--check re-runs the engine).

  What is the ENGINE's: every (T, psat) row.  A temperature that is a row
  (every 0.1 K from 0.1 to 60 degC, every 1 K from 61 to 373 degC, every
  0.1 K from 373.1 to 373.9 degC) returns the row itself.

  What is the PAGE's, in the one function `between`: a value between two
  ADJACENT rows, linear in ln p against 1/T (the form a saturation line is
  nearly straight in).  Rows 1 K apart leave under 1e-5 of the pressure to
  this step, far inside the 0.02 K between the two formulations of the
  engine itself (tests/waterSaturation.test.ts holds both).  Outside the
  recorded stretch the functions return NaN or null; they never extrapolate.
\*---------------------------------------------------------------------------*/

import curve from "./waterSaturationCurve.json";

export const SATURATION_WITNESS: string = curve.case;
export const SATURATION_RECORDER = "bin/curate/c633_water_saturation.py";

/** The recorded rows: T in K, psat in Pa (the engine prints MPa). */
export const SATURATION_ROWS: readonly (readonly [number, number])[] =
  (curve.rows as number[][]).map((r) => [r[0]!, r[1]! * 1e6] as const);

const FIRST = SATURATION_ROWS[0]!;
const LAST = SATURATION_ROWS[SATURATION_ROWS.length - 1]!;
/** The recorded stretch: temperatures in K, pressures in Pa. */
export const SATURATION_RANGE = { Tmin: FIRST[0], Tmax: LAST[0], Pmin: FIRST[1], Pmax: LAST[1] } as const;

/** page: the value between two adjacent engine rows, ln p linear in 1/T.
 *  `w` is the weight of the upper row on the 1/T axis. */
function between(lo: readonly [number, number], hi: readonly [number, number], w: number): { T: number; P: number } {
  const invT = 1 / lo[0] + w * (1 / hi[0] - 1 / lo[0]);
  return { T: 1 / invT, P: Math.exp(Math.log(lo[1]) + w * (Math.log(hi[1]) - Math.log(lo[1]))) };
}

/** Index of the last row whose column `k` is at or below `v` (rows increase in both columns). */
function bracket(k: 0 | 1, v: number): number {
  let lo = 0, hi = SATURATION_ROWS.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (SATURATION_ROWS[mid]![k] <= v) lo = mid; else hi = mid;
  }
  return lo;
}

/** A temperature is "a row" when it is within this of one (the rows are printed to 12 digits). */
const ON_ROW_K = 1e-6;

/** The row at T (K) when T is one, else null. */
function rowAt(T: number): readonly [number, number] | null {
  if (!(T >= FIRST[0] - ON_ROW_K) || T > LAST[0] + ON_ROW_K) return null;
  const i = bracket(0, T);
  for (const r of [SATURATION_ROWS[i]!, SATURATION_ROWS[i + 1]!]) if (Math.abs(T - r[0]) <= ON_ROW_K) return r;
  return null;
}

/** True when T (K) is one of the recorded rows (the number shown is then the engine's own). */
export function isRecordedTemperature(T: number): boolean {
  return rowAt(T) !== null;
}

/** Saturation pressure of water, Pa, at T in K: the engine's row when T is a
 *  row, else between the two adjacent rows; NaN outside the recorded stretch. */
export function psatRecorded(T: number): number {
  const row = rowAt(T);
  if (row) return row[1];
  if (!(T > FIRST[0]) || T > LAST[0]) return NaN;
  const i = bracket(0, T);
  const lo = SATURATION_ROWS[i]!, hi = SATURATION_ROWS[i + 1]!;
  return between(lo, hi, (1 / T - 1 / lo[0]) / (1 / hi[0] - 1 / lo[0])).P;
}

/** Boiling temperature of water, K, at P in Pa, between the two adjacent
 *  engine rows that bracket P; null outside the recorded stretch. */
export function tsatRecorded(P: number): number | null {
  if (!(P >= FIRST[1]) || P > LAST[1]) return null;
  const i = Math.min(bracket(1, P), SATURATION_ROWS.length - 2);
  const lo = SATURATION_ROWS[i]!, hi = SATURATION_ROWS[i + 1]!;
  return between(lo, hi, (Math.log(P) - Math.log(lo[1])) / (Math.log(hi[1]) - Math.log(lo[1]))).T;
}
