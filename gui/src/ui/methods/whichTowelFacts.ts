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
  whichTowelFacts -- what the Start chapter of Drying ("Which towel dries
  first?", C535 S5) reads from its two engine runs, as pure functions so a
  test holds them without a browser.

  ZERO PHYSICS IN TYPESCRIPT.  Every X, R_c, X_eq and t_c below is a kpi or a
  column of a run of the bundled witness; this file orders them, interpolates
  between two emitted samples and multiplies by the case's declared dry-solid
  mass.  It says which of those it did.

  THE WITNESS IS AN INTERIM.  The case dryer04_two_rooms (two trays in two
  rooms at 25 C, one run) is requested from the laptop; until it exists the
  page runs `batch/drying/dryer01_sucrose_tray` twice, with the air's
  humidity moved, and says "two trays in two warm air streams"
  (docs/design/c535-drying-pilot.md section 2.2).
\*---------------------------------------------------------------------------*/

import type { DictOverride } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { declaredNumber } from "./dryingBalance.js";

/** The bundled witness; the interim of dryer04_two_rooms. */
export const TOWEL_WITNESS = "batch/drying/dryer01_sucrose_tray";
/** The unit's name in the witness's flowsheetDict (its kpi block's key). */
export const TOWEL_UNIT = "dryer";
/** Run horizon, s: long enough for both tails to show their floors. */
export const TOWEL_END_TIME = 6000;
/** The dry tray's air, kg water / kg dry carrier: a declared input. */
export const DRY_AIR_Y = 0.006;
/** The knob: the humid tray's air.  Every value below saturation at the
 *  tray's air temperature and with X_eq below X_c (runs read 2026-12-05:
 *  0.008 to 0.030 all solve). */
export const HUMID_AIR_KNOB = {
  id: "humidY", label: "the humid tray's air humidity Y", unit: "kg/kg dry carrier",
  min: 0.008, max: 0.03, step: 0.002, def: 0.018,
  why: "water in each kilogram of dry air; the tray in the other stream keeps its air",
} as const;
/** The dry mass of one tray, kg: dryer01's header ("a tray holding 2.0 kg of
 *  dry sucrose"), held to the engine's campaign kpis by tests/whichTowel.test.ts. */
export const TRAY_SOLID_KG = 2.0;
/** The gas-film coefficient the case declares, kg/(m2 s) per unit of Y,
 *  READ from the bundled flowsheetDict (`k_Y`), never typed here (NaN if the
 *  case stops declaring it, which the test and the page's dash would show). */
export const DECLARED_K_Y: number =
  declaredNumber(TOWEL_WITNESS, "system/flowsheetDict", "k_Y", "operation") ?? NaN;
/** Two engine numbers within this fraction of each other are the same
 *  (a tie, not an order): a number is judged against its own precision. */
export const TIE = 0.05;

export const TOWEL_AIRS: readonly string[] = ["dry air", "humid air"];

/** The two runs' override sets: the Y of the case's air and the horizon. */
export function towelOverrides(yHumid: number): DictOverride[][] {
  const one = (Y: number): DictOverride[] => [
    { file: "system/flowsheetDict", key: "Y", value: Y },
    { file: "system/controlDict", key: "endTime", value: TOWEL_END_TIME },
  ];
  return [one(DRY_AIR_Y), one(yHumid)];
}

export interface TrayFacts {
  Y: number;
  /** engine kpis (null when the run did not publish it) */
  R_constant: number | null;
  X_equilibrium: number | null;
  X_initial: number | null;
  X_critical: number | null;
  t_critical: number | null;
  /** engine trajectory columns */
  t: readonly number[];
  X: readonly number[];
}

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** One tray's facts out of its run (all null/empty for a run that has not arrived). */
export function trayFacts(r: RunResult | null | undefined, Y: number): TrayFacts {
  const b = r?.kpis?.[TOWEL_UNIT];
  const tr = r?.trajectory;
  return {
    Y,
    R_constant: fin(b?.["R_constant"]), X_equilibrium: fin(b?.["X_equilibrium"]),
    X_initial: fin(b?.["X_initial"]), X_critical: fin(b?.["X_critical"]),
    t_critical: fin(b?.["t_critical"]),
    t: tr?.t ?? [], X: tr?.vars?.[`${TOWEL_UNIT}.X_kg_kg`] ?? [],
  };
}

/** Which of two engine numbers is smaller: 0 = the first, 1 = the second,
 *  2 = a tie (within TIE of the larger), null when either is missing. */
export function smaller(a: number | null, b: number | null): 0 | 1 | 2 | null {
  if (a === null || b === null) return null;
  if (Math.abs(a - b) <= TIE * Math.max(Math.abs(a), Math.abs(b))) return 2;
  return a < b ? 0 : 1;
}

/** The first prediction's observed option (0 dry air first, 1 humid air first,
 *  2 together): the order of the two engine t_critical kpis, the instant each
 *  tray's surface stops being wet. */
export function observedFirst(dry: TrayFacts, humid: TrayFacts): number | null {
  return smaller(dry.t_critical, humid.t_critical);
}

/** The second prediction's observed option (0 yes, as dry; 1 no, it stops
 *  higher): the order of the two engine X_equilibrium kpis. */
export function observedFloor(dry: TrayFacts, humid: TrayFacts): number | null {
  const o = smaller(dry.X_equilibrium, humid.X_equilibrium);
  return o === null ? null : o === 0 ? 1 : 0;
}

/** A column read at time `at`, interpolated between the two samples that
 *  bracket it (null outside the run or with no data). */
export function valueAt(t: readonly number[], v: readonly number[], at: number): number | null {
  if (t.length === 0 || t.length !== v.length || at < t[0]! || at > t[t.length - 1]!) return null;
  for (let i = 1; i < t.length; ++i) {
    if (at <= t[i]!) {
      const w = t[i]! - t[i - 1]!;
      return w <= 0 ? v[i]! : v[i - 1]! + (v[i]! - v[i - 1]!) * (at - t[i - 1]!) / w;
    }
  }
  return v[v.length - 1]!;
}

/** Water that left the tray by time `at`: m_s (X_0 - X(t)), kg.  PAGE
 *  arithmetic on two engine numbers and the case's declared dry mass. */
export function waterLeft(f: TrayFacts, at: number): number | null {
  const X = valueAt(f.t, f.X, at);
  return X === null || f.X_initial === null ? null : TRAY_SOLID_KG * (f.X_initial - X);
}

/** How much more water each kilogram of dry air could take at the wet
 *  surface than the air that arrives: R_c / k_Y.  PAGE arithmetic: an engine
 *  kpi over the case's declared coefficient. */
export function humidityGap(f: TrayFacts): number | null {
  return f.R_constant === null ? null : f.R_constant / DECLARED_K_Y;
}
