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


/*---------------------------------------------------------------------------*\
  phasesInContactFacts -- what the chapter "Phases in contact" reads from two
  engine runs, and the arithmetic of its problems.

  THE WITNESSES
    water   props/thermo/refEoS02_water_saturation_phases (choupoProps): the
            liquid and the vapour of IAPWS-95 at 450 K on the saturation line;
            read through the SAME function as the chapters on the Gibbs energy
            and on the states of a pure fluid (waterFacts), so the numbers are
            one set.
    states  props/thermo/flashSpec04_benzene_toluene_bubble_dew (choupoProps):
            a 50/50 benzene/toluene liquid at 101 325 Pa (the feed and the
            pressure of steady/distillation/column01_benzene_toluene), the flash
            specified by (P, vapour fraction) at 0, 1 and one half.

  NO PROPERTY IS EVALUATED HERE.  The partial pressures y_i P, the K-values
  y_i / x_i, the lever rule and the closure of the partial pressures are the
  page's declared arithmetic on the engine's numbers; no vapour pressure is
  evaluated or multiplied by a composition.  The problems are arithmetic on
  their own statements.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { PHASES_PROBLEM_DATA } from "./phasesInContactLesson.js";

export const PHASES_CASE = "props/thermo/flashSpec04_benzene_toluene_bubble_dew";
export { GIBBS_WATER_CASE as PHASES_WATER_CASE } from "./gibbsChemicalPotentialFacts.js";

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export const STATE_OPS = ["bubble", "dew", "between"] as const;
export type StateOp = (typeof STATE_OPS)[number];
/** The vapour fraction each operation of the case asks for (held to the dictionary by a test). */
export const STATE_ASKED: Readonly<Record<StateOp, number>> = { bubble: 0, dew: 1, between: 0.5 };
export const STATE_LABEL: Readonly<Record<StateOp, string>> = {
  bubble: "first bubble (vapour fraction 0)", dew: "last drop (vapour fraction 1)", between: "half vaporised (vapour fraction 1/2)",
};
/** The declared feed of the case: mole fractions of benzene and toluene (system/propsDict). */
export const FEED_BENZENE = 0.5;

/** ENGINE: one state of the case, in SI and mole fractions. */
export interface BinaryState { T: number; P: number; vf: number; xB: number; xT: number; yB: number; yT: number }

export function binaryStates(r: RunResult | null | undefined): Record<StateOp, BinaryState> | null {
  if (!r) return null;
  const out = {} as Record<StateOp, BinaryState>;
  for (const n of STATE_OPS) {
    const d = r.operationResults?.find((o) => o.name === n)?.diagnostics;
    if (!d) return null;
    const v = [fin(d["T"]), fin(d["P"]), fin(d["vaporFraction"]), fin(d["x_benzene"]), fin(d["x_toluene"]), fin(d["y_benzene"]), fin(d["y_toluene"])];
    if (v.some((x) => x === null)) return null;
    out[n] = { T: v[0]!, P: v[1]!, vf: v[2]!, xB: v[3]!, xT: v[4]!, yB: v[5]!, yT: v[6]! };
  }
  return out;
}

/** PAGE: the partial pressures y_i P of the vapour of a state, and their sum, Pa. */
export function partials(s: BinaryState): { benzene: number; toluene: number; sum: number } {
  const b = s.yB * s.P, t = s.yT * s.P;
  return { benzene: b, toluene: t, sum: b + t };
}

/** PAGE: the K-values y_i / x_i of a state. */
export function kValues(s: BinaryState): { benzene: number; toluene: number } {
  return { benzene: s.yB / s.xB, toluene: s.yT / s.xT };
}

/** PAGE: the lever rule on the tie line of a state, the feed of the case being `z`: (z - x)/(y - x). */
export function leverFraction(s: BinaryState, z = FEED_BENZENE): number {
  return (z - s.xB) / (s.yB - s.xB);
}

/** PAGE: the number of free intensive variables, C - Pi + 2. */
export const freeVariables = (C: number, Pi: number): number => C - Pi + 2;

/** The systems the rule is counted on in the chapter (each is a declaration of the page, not a run). */
export const RULE_ROWS: readonly { id: string; what: string; C: number; Pi: number; free: string }[] = [
  { id: "water", what: "water, liquid and vapour", C: 1, Pi: 2, free: "the temperature; the pressure is then the saturation pressure" },
  { id: "binary", what: "benzene and toluene, liquid and vapour", C: 2, Pi: 2, free: "the pressure and one more: the vapour fraction names the state" },
  { id: "triple", what: "water, ice, liquid and vapour", C: 1, Pi: 3, free: "none: the triple point is one state" },
  { id: "single", what: "benzene and toluene, one liquid phase", C: 2, Pi: 1, free: "the temperature, the pressure and one composition" },
];

export const PHASES_PROBLEM = PHASES_PROBLEM_DATA;

export function solveRule(): { F: number }[] { return PHASES_PROBLEM.rule.cases.map((c) => ({ F: freeVariables(c.C, c.Pi) })); }
export function solveDalton(): { p: number[]; sum: number } {
  const p = PHASES_PROBLEM.dalton.y.map((y) => y * PHASES_PROBLEM.dalton.P);
  return { p, sum: p.reduce((a, b) => a + b, 0) };
}
export function solveK(): { y: number[]; p: number[]; sumY: number } {
  const k = PHASES_PROBLEM.k;
  const y = k.K.map((K, i) => K * k.x[i]!);
  return { y, p: y.map((v) => v * k.P), sumY: y.reduce((a, b) => a + b, 0) };
}
