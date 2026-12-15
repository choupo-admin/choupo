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
  stateFunctionFacts -- what the step "State functions and path quantities: d
  and delta" of the chapter thermodynamic-system (BACKLOG C751) reads from its
  one engine run, and the arithmetic the page does on it, as pure functions so
  a test holds them without a browser.

  ENGINE.  props/thermo/stateFunction01_two_paths_ideal_gas (choupoProps): one
  ideal gas (fugacity model idealGas, nitrogen) in six states, each a
  propertyPoint; from each the page reads H_real (J/mol) and S_real
  (J/(mol K)).  Nothing else comes from the engine.

  PAGE (declared beside each number, nothing else):
    heat on an isobar, reversible:    Q = h2 - h1
    heat on an isotherm, reversible:  Q = T (s2 - s1)
    changes of a state function:      differences of the engine's s, and sums
    the count of arrangements:        (s_D - s_A) / ln 2, the engine's gas
                                      constant to be recovered.
  No heat capacity and no gas constant is written here to compute anything.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";

export const STATE_FUNCTION_CASE = "props/thermo/stateFunction01_two_paths_ideal_gas";

export type StateName = "A" | "C1" | "B" | "C2" | "D" | "E";
export const STATE_NAMES: readonly StateName[] = ["A", "C1", "B", "C2", "D", "E"];

export interface GasState { T: number; P: number; h: number; s: number }

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The six states of the run: T (K), P (Pa), h (J/mol), s (J/(mol K)); null when absent. */
export function gasStates(r: RunResult | null | undefined): Record<StateName, GasState | null> {
  const out = {} as Record<StateName, GasState | null>;
  for (const name of STATE_NAMES) {
    const d = r?.operationResults?.find((o) => o.name === name)?.diagnostics;
    const [T, P, h, s] = [fin(d?.["T"]), fin(d?.["P"]), fin(d?.["H_real"]), fin(d?.["S_real"])];
    out[name] = T !== null && P !== null && h !== null && s !== null ? { T, P, h, s } : null;
  }
  return out;
}

/** PAGE: the heat of a reversible isobaric leg, J/mol: Q = h2 - h1. */
export const qIsobar = (a: GasState, b: GasState): number => b.h - a.h;
/** PAGE: the heat of a reversible isothermal leg, J/mol: Q = T (s2 - s1), T of the leg. */
export const qIsotherm = (a: GasState, b: GasState): number => a.T * (b.s - a.s);
/** PAGE: the change of entropy of a leg, J/(mol K). */
export const dS = (a: GasState, b: GasState): number => b.s - a.s;

export interface Leg { from: StateName; to: StateName; kind: "isobar" | "isotherm"; Q: number; dS: number }

function leg(S: Record<StateName, GasState>, from: StateName, to: StateName, kind: Leg["kind"]): Leg {
  const a = S[from], b = S[to];
  return { from, to, kind, Q: kind === "isobar" ? qIsobar(a, b) : qIsotherm(a, b), dS: dS(a, b) };
}

export interface TwoPaths {
  path1: Leg[]; path2: Leg[];
  Q1: number; Q2: number; dS1: number; dS2: number;
  /** the cycle A -> C1 -> B -> C2 -> A, four legs */
  cycle: Leg[]; cycleQ: number; cycleDS: number;
  /** PAGE: net work done on the gas by the cycle, J/mol: the internal energy is a state function, so it is minus the heat */
  cycleW: number;
}

/** The two paths A to B and the closed cycle.  Null when a state is missing. */
export function twoPaths(r: RunResult | null | undefined): TwoPaths | null {
  const g = gasStates(r);
  if (!g.A || !g.C1 || !g.B || !g.C2) return null;
  const S = g as Record<StateName, GasState>;
  const path1 = [leg(S, "A", "C1", "isobar"), leg(S, "C1", "B", "isotherm")];
  const path2 = [leg(S, "A", "C2", "isotherm"), leg(S, "C2", "B", "isobar")];
  const cycle = [...path1, leg(S, "B", "C2", "isobar"), leg(S, "C2", "A", "isotherm")];
  const sum = (ls: Leg[], k: "Q" | "dS"): number => ls.reduce((x, l) => x + l[k], 0);
  return {
    path1, path2, Q1: sum(path1, "Q"), Q2: sum(path2, "Q"), dS1: sum(path1, "dS"), dS2: sum(path2, "dS"),
    cycle, cycleQ: sum(cycle, "Q"), cycleDS: sum(cycle, "dS"), cycleW: -sum(cycle, "Q"),
  };
}

export interface Arrangements { dsDoubling: number; ratio: number }

/** PAGE: the entropy gained by doubling the volume at 300 K (state D against state A,
 *  J/(mol K)) and that value over ln 2, which is the gas constant of the engine. */
export function arrangements(r: RunResult | null | undefined): Arrangements | null {
  const g = gasStates(r);
  if (!g.A || !g.D) return null;
  const d = g.D.s - g.A.s;
  return { dsDoubling: d, ratio: d / Math.LN2 };
}

export interface StateProblem {
  /** the two paths from D to B: heat first (D -> E at 0.5 bar, E -> B at 600 K) and compress first (D -> C2 at 300 K, C2 -> B at 5 bar) */
  Qi: number; Qii: number; dSi: number; dSii: number;
}

/** Problem 4: the paths D -> E -> B and D -> C2 -> B on the same run. */
export function problemPaths(r: RunResult | null | undefined): StateProblem | null {
  const g = gasStates(r);
  if (!g.D || !g.E || !g.B || !g.C2) return null;
  const S = g as Record<StateName, GasState>;
  const i = [leg(S, "D", "E", "isobar"), leg(S, "E", "B", "isotherm")];
  const ii = [leg(S, "D", "C2", "isotherm"), leg(S, "C2", "B", "isobar")];
  const sum = (ls: Leg[], k: "Q" | "dS"): number => ls.reduce((x, l) => x + l[k], 0);
  return { Qi: sum(i, "Q"), Qii: sum(ii, "Q"), dSi: sum(i, "dS"), dSii: sum(ii, "dS") };
}
