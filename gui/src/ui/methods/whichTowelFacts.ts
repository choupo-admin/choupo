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
  whichTowelFacts -- what the chapter "Equilibrium moisture content" (tool id
  `equilibrium-moisture`, Drying family; handbook form, C535) reads from its
  two engine runs and from the bundled case, as pure functions so a test holds
  them without a browser.

  ZERO PHYSICS IN TYPESCRIPT.  Every X, R_c, X_eq, T_wb and t_c below is a kpi
  or a column of a run of the bundled witness; the gas temperature, the GAB
  parameters, the area and k_Y are READ from the case's own files.  This file
  orders engine numbers, interpolates between two emitted samples, subtracts
  X_eq from X (the free moisture) and divides R_c by the declared k_Y.  It
  says which of those it did.

  THE LIVE TRAYS RUN THE dryer01 WITNESS.  The page runs
  `batch/drying/dryer01_sucrose_tray` twice, with the humidity ratio of the
  gas moved, and says so in its last section.  Example 2 (two rooms at one
  target) is NOT live: it reads the RECORDED run of the case
  dryer04_two_rooms (twoRoomsDecisionRecorded.json, whichTowelDecision.ts).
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
/** The humidity ratio of gas A, kg water / kg dry carrier: set by the page, fixed. */
export const DRY_AIR_Y = 0.006;
/** The control: the humidity ratio of gas B.  Every value below saturation at
 *  the gas temperature and with X_eq below X_c (runs read 2026-12-05:
 *  0.008 to 0.030 all solve). */
export const HUMID_AIR_KNOB = {
  id: "humidY", label: "humidity ratio Y of gas B", unit: "kg/kg dry carrier",
  min: 0.008, max: 0.03, step: 0.002, def: 0.018,
  why: "kg of water vapour per kg of dry carrier gas; gas A keeps its humidity ratio",
} as const;
/** The gas-film coefficient the case declares, kg/(m2 s) per unit of Y,
 *  READ from the bundled flowsheetDict (`k_Y`), never typed here (NaN if the
 *  case stops declaring it, which the test and the page's dash would show). */
export const DECLARED_K_Y: number =
  declaredNumber(TOWEL_WITNESS, "system/flowsheetDict", "k_Y", "operation") ?? NaN;
/** What the page quotes of the case, each READ from the bundled files (null
 *  when the case stops declaring it; the page then draws a dash). */
export const TOWEL_DECLARED = {
  /** gas temperature, K: `operation.air.T` */
  gasT: declaredNumber(TOWEL_WITNESS, "system/flowsheetDict", "T", "air"),
  /** exposed area, m2: `operation.area` */
  area: declaredNumber(TOWEL_WITNESS, "system/flowsheetDict", "area", "operation"),
  /** exponent n of the characteristic drying curve f = Phi^n */
  exponent: declaredNumber(TOWEL_WITNESS, "system/flowsheetDict", "exponent", "dryingCurve"),
  /** the GAB parameters of the case's sucrose record, block `sorption` */
  Xm: declaredNumber(TOWEL_WITNESS, "constant/components/sucrose.dat", "Xm", "sorption"),
  C: declaredNumber(TOWEL_WITNESS, "constant/components/sucrose.dat", "C", "sorption"),
  K: declaredNumber(TOWEL_WITNESS, "constant/components/sucrose.dat", "K", "sorption"),
} as const;
/** Two engine numbers within this fraction of each other are the same
 *  (a tie, not an order): a number is judged against its own precision. */
export const TIE = 0.05;

/** The two trays, named by their gas (the carrier of the case is nitrogen). */
export const TOWEL_AIRS: readonly string[] = ["gas A", "gas B"];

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
  /** wet-bulb temperature of the declared gas, K */
  T_wb: number | null;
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
    t_critical: fin(b?.["t_critical"]), T_wb: fin(b?.["T_wb"]),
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

/** Which tray reaches the critical moisture first (0 gas A, 1 gas B, 2 a
 *  tie): the order of the two engine t_critical kpis. */
export function firstToCritical(a: TrayFacts, b: TrayFacts): 0 | 1 | 2 | null {
  return smaller(a.t_critical, b.t_critical);
}

/** Which tray has the lower equilibrium moisture content (0 gas A, 1 gas B,
 *  2 a tie): the order of the two engine X_equilibrium kpis. */
export function lowerEquilibrium(a: TrayFacts, b: TrayFacts): 0 | 1 | 2 | null {
  return smaller(a.X_equilibrium, b.X_equilibrium);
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

/** Moisture content at time `at`, kg/kg dry solid: the engine column,
 *  interpolated between the two samples that bracket `at`. */
export function moistureAt(f: TrayFacts, at: number): number | null {
  return valueAt(f.t, f.X, at);
}

/** Free moisture at time `at`: X(t) - X_eq, kg/kg dry solid.  PAGE
 *  arithmetic: the subtraction of two engine numbers. */
export function freeMoisture(f: TrayFacts, at: number): number | null {
  const X = moistureAt(f, at);
  return X === null || f.X_equilibrium === null ? null : X - f.X_equilibrium;
}

/** The humidity difference across the gas film, Y_sat(T_wb) - Y = R_c / k_Y.
 *  PAGE arithmetic: an engine kpi over the case's declared coefficient. */
export function humidityGap(f: TrayFacts): number | null {
  return f.R_constant === null ? null : f.R_constant / DECLARED_K_Y;
}
