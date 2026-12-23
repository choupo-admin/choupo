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
  optimizersKktFacts -- what the group "Optimality conditions (KKT)" of the
  chapter `optimizers` (BACKLOG C1012, design
  docs/design/c1012-optimisation-kkt-global-networks.md, decisions R1-R11)
  reads from the engine, and the arithmetic the page does on it.

  ONE SOURCE.  optimizersKktTable.json, written by bin/curate/c1012_kkt_runs.py:
  native SQP runs of scratch copies of optim04_membrane_recovery_scaling with
  the calcite limit moved, parsed from what the engine prints (the multiplier
  rows, the five-line certificate, the status), and plain runs of the same
  copy at fixed module counts.  NO PHYSICS HERE: every difference, quotient,
  product and mean below is the PAGE's arithmetic on those rows (origin:
  page), each in one function.  A run that did not converge is read as
  stopped: the table holds no objective for it and nothing here asks for one.
\*---------------------------------------------------------------------------*/

import table from "./optimizersKktTable.json";

export const KKT_TABLE = table;
export const KKT_GENERATOR = "bin/curate/c1012_kkt_runs.py";
export const KKT_CASE = "tutorials/steady/optimisation/" + table.case;

export interface KktRun {
  id: string; limit: number; status: string; reason: string; certified: boolean; iterations: number; simulatorRuns: number;
  returnedPoint?: string | null; objective?: number; nMods?: number; maxSI_calcite_wall?: number; maxSI_gypsum_wall?: number;
  multipliers: { path: string; kind: string; lambda: number; active: boolean; g?: number }[];
  certificate?: {
    stationarity: number; stationarityTol: number; feasEq: number; feasIneq: number;
    complementarity: number; complementarityTol: number; dualFeas: number;
  };
  variables?: Record<string, number>;
}
export type PlainRun = { nMods: number; water_recovery: number; maxSI_calcite_wall: number; elements: number };

const RUNS = table.runs as unknown as KktRun[];
const PLAIN = table.plain as unknown as PlainRun[];
export const CALCITE = table.constraint;
export const GYPSUM = table.otherConstraint;

/** One recorded run by its id. */
export function runOf(id: string): KktRun {
  const r = RUNS.find((x) => x.id === id);
  if (!r) throw new Error("no recorded run " + id);
  return r;
}
/** The converged run of an id, with its optional fields made certain (a stopped run is refused by name). */
export function convergedOf(id: string): Required<Pick<KktRun, "objective" | "nMods" | "maxSI_calcite_wall" | "maxSI_gypsum_wall" | "certificate" | "variables">> & KktRun {
  const r = runOf(id);
  if (r.status !== "CONVERGED" || r.objective === undefined || r.certificate === undefined) {
    throw new Error(`run ${id} did not converge: no objective, no certificate`);
  }
  return r as ReturnType<typeof convergedOf>;
}
export const convergedRuns = (): readonly KktRun[] => RUNS.filter((r) => r.status === "CONVERGED");
export const stoppedRuns = (): readonly KktRun[] => RUNS.filter((r) => r.status !== "CONVERGED");
export const plainRuns = (): readonly PlainRun[] => PLAIN;

/** The multiplier row of a constraint of a converged run. */
export function multiplierOf(id: string, path: string): { lambda: number; g: number; active: boolean } {
  const r = convergedOf(id);
  const m = r.multipliers.find((x) => x.path === path);
  if (!m || m.g === undefined) throw new Error(`run ${id} lacks the multiplier row ${path}`);
  return { lambda: m.lambda, g: m.g, active: m.active };
}

/** Step 27: the five lines of the certificate of the shipped run, each with its tolerance where the engine prints one. */
export function certificateRows(id = "shipped"): { condition: string; quantity: string; value: number; tol: string; holds: boolean }[] {
  const c = convergedOf(id).certificate;
  return [
    { condition: "stationarity", quantity: "||grad L||inf", value: c.stationarity, tol: c.stationarityTol.toExponential(0), holds: c.stationarity <= c.stationarityTol },
    { condition: "primal feasibility, equalities", quantity: "max |h|", value: c.feasEq, tol: "1e-6", holds: c.feasEq <= 1e-6 },
    { condition: "primal feasibility, inequalities", quantity: "max g+", value: c.feasIneq, tol: "1e-6", holds: c.feasIneq <= 1e-6 },
    { condition: "complementarity", quantity: "max |lambda g|", value: c.complementarity, tol: c.complementarityTol.toExponential(0), holds: c.complementarity <= c.complementarityTol },
    { condition: "dual feasibility", quantity: "max(0, -lambda)", value: c.dualFeas, tol: ">= 0 required", holds: c.dualFeas === 0 },
  ];
}

/** Step 28: each constraint of a run with its printed multiplier, its value and their product (page). */
export function complementarityRows(id = "shipped"): { path: string; g: number; lambda: number; product: number; active: boolean }[] {
  return convergedOf(id).multipliers.map((m) => {
    if (m.g === undefined) throw new Error("constraint value absent");
    return { path: m.path, g: m.g, lambda: m.lambda, product: m.lambda * m.g, active: m.active };
  });
}
/** Step 28: the largest |lambda g| of the rows, the page's reading of the engine's complementarity line. */
export const largestProduct = (id = "shipped"): number => Math.max(...complementarityRows(id).map((r) => Math.abs(r.product)));

/** Step 29: a decision variable that sits on its declared bound (the engine prints no multiplier row for it). */
export function variablesOnBounds(id = "shipped"): { path: string; value: number; bound: "min" | "max"; limit: number }[] {
  const r = convergedOf(id);
  const out: { path: string; value: number; bound: "min" | "max"; limit: number }[] = [];
  for (const [path, v] of Object.entries(r.variables)) {
    const box = (table.variableBounds as Record<string, { min: number; max: number }>)[path];
    if (!box) continue;
    const tol = 1e-9 * Math.max(1, Math.abs(v));
    if (Math.abs(v - box.min) <= tol) out.push({ path, value: v, bound: "min", limit: box.min });
    if (Math.abs(v - box.max) <= tol) out.push({ path, value: v, bound: "max", limit: box.max });
  }
  return out;
}

/** Step 30: the price over a step between two converged runs, two ways.  The objective is maximised, so the
 *  optimal value rises with the limit: the slope is +lambda. */
export function priceOver(from: string, to: string): {
  dLimit: number; dObjective: number; slope: number; lambdaFrom: number; lambdaTo: number; lambdaMean: number;
  relativeDifference: number; nModsFrom: number; nModsTo: number;
} {
  const a = convergedOf(from), b = convergedOf(to);
  const la = multiplierOf(from, CALCITE).lambda, lb = multiplierOf(to, CALCITE).lambda;
  const dLimit = b.limit - a.limit, dObjective = b.objective - a.objective, slope = dObjective / dLimit;
  const lambdaMean = (la + lb) / 2;
  return { dLimit, dObjective, slope, lambdaFrom: la, lambdaTo: lb, lambdaMean, relativeDifference: Math.abs(slope - lambdaMean) / lambdaMean,
    nModsFrom: a.nMods, nModsTo: b.nMods };
}

/** Step 30 and the quiz: the objective predicted at a recorded limit from the shipped run, by the shipped multiplier
 *  alone and by the mean of the multipliers at the two ends; both against the recorded run. */
export function prediction(to: string, from = "shipped"): {
  dLimit: number; byShipped: number; byMean: number; run: number; errShipped: number; errMean: number;
} {
  const a = convergedOf(from), b = convergedOf(to);
  const dLimit = b.limit - a.limit;
  const la = multiplierOf(from, CALCITE).lambda, lb = multiplierOf(to, CALCITE).lambda;
  const byShipped = a.objective + dLimit * la, byMean = a.objective + dLimit * (la + lb) / 2;
  return { dLimit, byShipped, byMean, run: b.objective, errShipped: byShipped - b.objective, errMean: byMean - b.objective };
}

/** Step 31: the plateau of the constraint around a whole element.  `level` is the value the constraint holds across
 *  the flat stretch; `flat` the module counts that show it to every printed digit; `rising` the first count past it. */
export function plateauAt(whole: number): {
  whole: number; level: number; flat: PlainRun[]; before: PlainRun; rising: PlainRun; recoveryAtStart: number;
  gainAtLastFlat: number; gainAtRising: number;
} {
  const rows = PLAIN.filter((p) => p.nMods >= whole - 0.011 && p.nMods <= whole + 0.11);
  const start = rows.find((p) => p.nMods === whole);
  if (!start) throw new Error("no plain run at the whole element " + whole);
  const flat = rows.filter((p) => p.nMods >= whole && p.maxSI_calcite_wall === start.maxSI_calcite_wall);
  const rising = rows.find((p) => p.nMods > flat[flat.length - 1]!.nMods)!;
  const before = rows.find((p) => p.nMods < whole)!;
  return { whole, level: start.maxSI_calcite_wall, flat, before, rising, recoveryAtStart: start.water_recovery,
    gainAtLastFlat: flat[flat.length - 1]!.water_recovery - start.water_recovery, gainAtRising: rising.water_recovery - start.water_recovery };
}

/** Step 31: the backward step across the plateau of element 6, split into the price part and the rest.
 *  The limits -0.01 and 0 straddle the plateau's level; the rest lies between the two gains of `plateauAt(6)`. */
export function backwardStep(): {
  dLimit: number; dObjective: number; slope: number; pricePart: number; rest: number; excessPercent: number;
  levelBetweenLimits: boolean; lambdaMean: number;
} {
  const a = convergedOf("minus001"), b = convergedOf("shipped"), p = plateauAt(6);
  const la = multiplierOf("minus001", CALCITE).lambda, lb = multiplierOf("shipped", CALCITE).lambda;
  const dLimit = b.limit - a.limit, dObjective = b.objective - a.objective, lambdaMean = (la + lb) / 2;
  const pricePart = dLimit * lambdaMean;
  return { dLimit, dObjective, slope: dObjective / dLimit, pricePart, rest: dObjective - pricePart,
    excessPercent: 100 * (dObjective / dLimit / lambdaMean - 1), levelBetweenLimits: a.limit < p.level && p.level < b.limit, lambdaMean };
}

/** Step 31: the price over a step that stays on one smooth piece (both limits below the plateau's level). */
export const insidePiece = (): ReturnType<typeof priceOver> & { level: number; below: boolean } => {
  const p = priceOver("minus006", "minus004");
  const lvl = plateauAt(6).level;
  return { ...p, level: lvl, below: Math.max(convergedOf("minus006").limit, convergedOf("minus004").limit) < lvl };
};

/** Step 31: the +0.02 to +0.05 step against the trapezoid of its end multipliers (it crosses the second whole element). */
export function secondPlateauStep(): { dObjective: number; trapezoid: number; missed: number; whole: number; level: number; crosses: boolean } {
  const a = convergedOf("plus002"), b = convergedOf("plus005");
  const la = multiplierOf("plus002", CALCITE).lambda, lb = multiplierOf("plus005", CALCITE).lambda;
  const dLimit = b.limit - a.limit, dObjective = b.objective - a.objective, trapezoid = dLimit * (la + lb) / 2;
  const p = plateauAt(7);
  return { dObjective, trapezoid, missed: dObjective - trapezoid, whole: 7, level: p.level,
    crosses: a.limit < p.level && p.level < b.limit && a.nMods < 7 && 7 < b.nMods };
}

/** Display helpers: one rounding per quantity, used by prose, cards and quiz alike. */
export const f4 = (x: number): string => x.toFixed(4);
export const f5 = (x: number): string => x.toFixed(5);
export const f6 = (x: number): string => x.toFixed(6);
export const sci = (x: number, d = 3): string => x.toExponential(d);
