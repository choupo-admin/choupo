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
  henOptimumFacts -- the network of hen01 with its sizes chosen by cost, as the
  chapter `heat-exchanger-network` reads it (BACKLOG C1012, S5b).

  ONE SOURCE: henOptimumTable.json (bin/curate/c1012_hen_optimum.py), native
  runs of copies of hen03_area_optimisation: four charges on area, two other
  starting points, one outlet temperature moved by a degree.  Origin: ENGINE.
  Its `independent` rows are the same problem in closed form with a direct
  search: a second route, no engine.

  NO PHYSICS HERE.  Sums, differences, the four cost lines (a duty or an area
  times its declared price) and the smallest end difference of an exchanger
  are the page's arithmetic, each in one function, marked `page`.
\*---------------------------------------------------------------------------*/

import table from "../../case/henOptimumTable.json";
import { CASE_ONE, networkCase, type NetworkCase } from "./henNetworkFacts.js";

export const CASE_THREE = "hen03_area_optimisation";
export type Hx = "recH1C1" | "recH1C2" | "recH2C2" | "recH2C1";
export type Ut = "heaterC1" | "heaterC2" | "coolerH1";
export const HX: readonly Hx[] = ["recH1C1", "recH1C2", "recH2C2", "recH2C1"];
export const HX_PAIR: Readonly<Record<Hx, string>> = { recH1C1: "H1 - C1", recH1C2: "H1 - C2", recH2C2: "H2 - C2", recH2C1: "H2 - C1" };
export const UT: readonly Ut[] = ["heaterC1", "heaterC2", "coolerH1"];
export interface Ends { Q_kW: number; T_hot_in: number; T_hot_out: number; T_cold_in: number; T_cold_out: number }
export interface Independent { objective: number; area: Record<Hx, number>; utilities: Record<Ut, number>; split: number }
export interface OptimumRun {
  areaPrice: number; objective: number; iterations: number; simulatorRuns: number; split: number;
  area: Record<Hx, number>; exchangers: Record<Hx, Ends>; utilities: Record<Ut, number>;
  bill: Record<Ut, { utility: string; eurPerHour: number }>;
  price: Record<"h1Out" | "h2Out" | "c1Out" | "c2Out", number>; independent: Independent;
}
export const OPT = table as unknown as {
  weights: Record<Ut | "area", number>; areaMin: number; prices: OptimumRun[];
  starts: { objective: number; area: Record<Hx, number>; initial: Record<string, number>; iterations: number }[];
  moved: { stream: "h2Out" | "c1Out"; by: number; objective: number }[];
};
export const W = OPT.weights;
/** The shipped case: the run at the declared charge on area. */
export const BASE: OptimumRun = OPT.prices.find((p) => p.areaPrice === W.area)!;
/** Hours of a year behind the prices of heat (the case's own statement in its outerDict). */
export const HOURS = 8000;

const total = (v: Readonly<Record<string, number>>): number => Object.values(v).reduce((s, x) => s + x, 0);
/** `page`: what a network is made of, for the cost and the comparison. */
export interface Sizes { area: Record<Hx, number>; utilities: Record<Ut, number>; ends: Record<Hx, Ends> }
export const sizesOf = (r: OptimumRun): Sizes => ({ area: r.area, utilities: r.utilities, ends: r.exchangers });
/** The goldens of the first case (areas that follow from an approach of 20 K), in the same shape. */
export function sizesOfCase(c: NetworkCase): Sizes {
  const x = Object.fromEntries(c.exchangers.map((e) => [e.name, e])) as unknown as Record<Hx, NetworkCase["exchangers"][number]>;
  const u = Object.fromEntries(c.utilities.map((e) => [e.name, e.Q_kW])) as Record<Ut, number>;
  return { area: Object.fromEntries(HX.map((h) => [h, x[h].area])) as Record<Hx, number>, utilities: u, ends: x };
}
export const RULE: Sizes = sizesOfCase(networkCase(CASE_ONE));

/** `page`: the yearly cost, thousand EUR: heat, cooling and area, each times its declared price. */
export function cost(s: Sizes, areaPrice: number): { heat: number; water: number; area: number; total: number } {
  const heat = s.utilities.heaterC1 * W.heaterC1 + s.utilities.heaterC2 * W.heaterC2;
  const water = -s.utilities.coolerH1 * W.coolerH1, area = total(s.area) * areaPrice;
  return { heat, water, area, total: heat + water + area };
}
/** ENGINE: the run's own utility bill, EUR/h; `page`: over the hours of the year, thousand EUR. */
export const billPerHour = (r: OptimumRun): number => Object.values(r.bill).reduce((s, b) => s + b.eurPerHour, 0);
export const totalArea = (s: Sizes): number => total(s.area);
export const heating = (s: Sizes): number => s.utilities.heaterC1 + s.utilities.heaterC2;
export const cooling = (s: Sizes): number => -s.utilities.coolerH1 + 0;
/** `page`: the smaller of the two end differences of an exchanger, and the smallest of the network, K. */
export const approach = (e: Ends): number => Math.min(e.T_hot_in - e.T_cold_out, e.T_hot_out - e.T_cold_in);
export const smallestApproach = (s: Sizes): number => Math.min(...HX.map((h) => approach(s.ends[h])));
export const atBound = (r: OptimumRun): Hx[] => HX.filter((h) => r.area[h] <= OPT.areaMin * (1 + 1e-6));
/** Re-solved runs: the change of the yearly cost for a degree more and a degree less, and their mean for one degree more (`page`). */
export function movedBy(stream: "h2Out" | "c1Out"): { up: number; down: number; mean: number } {
  const at = (by: number): number => OPT.moved.find((m) => m.stream === stream && m.by === by)!.objective;
  const up = at(1) - BASE.objective, down = at(-1) - BASE.objective;
  return { up, down, mean: (at(1) - at(-1)) / 2 };
}
