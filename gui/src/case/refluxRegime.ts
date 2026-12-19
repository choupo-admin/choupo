// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*---------------------------------------------------------------------------*\
  refluxRegime -- the one convention of McCabe-Thiele and Ponchon-Savarit for
  what a figure may say about the number of stages, by the reflux ratio against
  the minimum (external review 2026-12-18, 2.2; backlog C773).  Geometry on
  numbers the engine's curves gave; no physics.

    infeasible   R below R_min by more than the resolution of the construction
    limiting     R at R_min within it: the pinch, N tends to infinity
    finite       R above R_min and the walk reached the bottoms composition: a count
    interrupted  the walk stopped before the bottoms composition (step cap, a
                 pinch met above R_min, data withheld): steps drawn, count undetermined
    azeotrope    the curve crosses y = x between the products (McCabe only)
\*---------------------------------------------------------------------------*/

export type ColumnRegime = "infeasible" | "limiting" | "finite" | "interrupted" | "azeotrope";

export const REGIME_INFEASIBLE = "Specified separation infeasible at this reflux ratio.";
export const REGIME_LIMITING = "Limiting pinch. The number of equilibrium stages tends to infinity.";

/** Resolution of the reflux ratio against R_min: a construction cannot tell R from R_min closer than this. */
export function refluxResolution(rMin: number): number { return 1e-3 * Math.max(1, rMin); }

/** R against R_min: infeasible below, limiting within the resolution, above otherwise. */
export function refluxRegime(R: number, rMin: number): "infeasible" | "limiting" | "above" {
  const tol = refluxResolution(rMin);
  return R < rMin - tol ? "infeasible" : R <= rMin + tol ? "limiting" : "above";
}

/** Why a walk ended short of the bottoms composition, for the sentence of the figure. */
export type StopReason = "pinch" | "limit" | "gap";

const WHY: Readonly<Record<StopReason, string>> = {
  pinch: "a construction line met a tie line above the minimum reflux",
  limit: "the step limit was reached",
  gap: "the engine withheld a node of the curve",
};

/** The sentence of a figure for a walk that ended: one convention for both methods.
 *  `steps` are the steps drawn; `count` is the stage count when the walk finished. */
export function regimeSentence(
  regime: ColumnRegime, steps: number, why?: StopReason, count?: number,
): string {
  if (regime === "infeasible") return REGIME_INFEASIBLE;
  if (regime === "limiting") return REGIME_LIMITING;
  if (regime === "azeotrope")
    return "The equilibrium curve crosses the diagonal between the products: no finite number of stages reaches them.";
  if (regime === "interrupted")
    return `Construction interrupted: ${why ? WHY[why] : "the walk stopped"} after ${steps} step${steps === 1 ? "" : "s"}. `
      + "The number of stages is undetermined; the steps drawn are not stages of a column.";
  return `${count ?? steps} equilibrium stages.`;
}
