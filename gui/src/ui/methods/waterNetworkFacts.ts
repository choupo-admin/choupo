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
  waterNetworkFacts -- what the chapter `water-network` (BACKLOG C1012, slice
  S6; design docs/design/c1012-optimisation-kkt-global-networks.md section 3.4)
  reads, and the arithmetic the page does.

  THREE SOURCES, KEPT APART BY ORIGIN.
    * the golden rows of optim20_water_network_reuse (origin: ENGINE), carried
      by waterTarget.json under `goldenFlows` (generator
      bin/curate/c1012_water_target.py reads the case's `expected` file);
    * the ARITHMETIC OF THE TARGET (origin: PAGE), the same file: intervals,
      cumulative load, fresh water needed at each boundary, from the numbers
      the case declares.  The engine prints no water target.
    * waterRegeneration.json: SQP runs of copies of
      optim21_water_network_regeneration (origin: ENGINE) and, under `hand`,
      the arithmetic on the numbers that case declares (origin: PAGE).
      Generator bin/curate/c1012_regeneration_runs.py.
  NO PHYSICS HERE: sums, quotients and the label of the pinch, each in one
  function.
\*---------------------------------------------------------------------------*/

import regeneration from "../../case/waterRegeneration.json";
import target from "../../case/waterTarget.json";

export const TARGET = target;
export const REGEN_CASE = regeneration.case;
export const HAND = regeneration.hand;
export const CASE = "optim20_water_network_reuse";
export const GENERATOR = "bin/curate/c1012_water_target.py";

export const g4 = (x: number): string => x.toPrecision(4);
/** `page`: at most four significant figures, no trailing zeros. */
export const gs = (x: number): string => String(Number(x.toPrecision(4)));
/** `page`: a flow as shown: three decimals for flows of tens, otherwise at most four significant figures. */
export const g6 = (x: number): string => (Math.abs(x) >= 10 && Math.abs(x) < 100 ? x.toFixed(3) : String(Number(x.toPrecision(4))));
/** `page`: a balance that closes to round-off (below `CLOSES_TOL`) is shown as zero. */
export const CLOSES_TOL = 1e-6;
export const closes = (x: number): boolean => Math.abs(x) < CLOSES_TOL;

/** `page`: the concentration, ppm, of a supply of `flow` kmol/h of water that has picked up `load` kmol/h. */
export const supplyPpm = (load: number, flow: number): number => (load / flow) * 1e6;
/** `page`: the limiting composite curve: running load against the upper concentration of each interval, from zero. */
export const limitingComposite = (): [number, number][] => [[0, 0], ...intervals().map((r) => [r.cumulative, r.hiPpm] as [number, number])];
/** `page`: the reuse flows of the network, kmol/h, from the splitter's outlet balances. */
export const reuseFlows = (): { toB: number; toC: number } => {
  const f = TARGET.goldenFlows;
  return { toB: f.oB! - f.LB! - f.WB!, toC: f.oC! - f.LC! };
};

export interface Interval { loPpm: number; hiPpm: number; load: number; cumulative: number; freshNeeded: number; loadByOp: number[] }
export const intervals = (): readonly Interval[] => TARGET.intervals as Interval[];

/** The interval whose upper boundary needs the most fresh water: the pinch (page). */
export function pinchInterval(): Interval {
  return intervals().reduce((a, b) => (b.freshNeeded > a.freshNeeded ? b : a));
}

/** The fresh water the engine's golden network uses, WA + WB, kmol/h (engine rows, summed by the page). */
export const engineFresh = (): number => TARGET.goldenFlows.WA! + TARGET.goldenFlows.WB!;

/** Engine fresh water against the target, as a fraction of the target: negative when the engine uses less (page). */
export const engineVersusTarget = (): number => (engineFresh() - TARGET.targetFresh) / TARGET.targetFresh;

/** Mole balance of the golden network: everything in less everything out, kmol/h, by the golden rows (page sum). */
export function networkBalance(): { inflow: number; outflow: number; residual: number } {
  const f = TARGET.goldenFlows;
  const inflow = f.WA! + f.WB! + f.LA! + f.LB! + f.LC!;
  const outflow = f.oB! + f.oC!;
  return { inflow, outflow, residual: inflow - outflow };
}

/** The water saved against every operation at its own limiting flow (page). */
export const savedAgainstNoReuse = (): number => TARGET.noReuseFresh - TARGET.targetFresh;

/** One run of the network with regeneration; a run that did not converge has a status and nothing else. */
export interface RegenRun {
  status: string; bill?: number; fresh?: number; runs?: number; active?: string[];
  flows?: Record<string, number>; ppm?: Record<string, number>;
}
export type RegenAnswer = Required<RegenRun>;
const answered = (r: RegenRun): RegenAnswer => {
  if (r.status !== "CONVERGED" || !r.flows) throw new Error("waterRegeneration.json: a run the page reads did not converge");
  return r as RegenAnswer;
};
export const STARTS = regeneration.starts as readonly (RegenRun & { start: Record<"WA" | "WB" | "WC" | "sAB" | "sXC" | "sBC", number> })[];
export const COSTS = (regeneration.costs as readonly (RegenRun & { cost: number })[]).map((r) => ({ ...answered(r), cost: r.cost }));
export const REMOVALS = (regeneration.removals as readonly (RegenRun & { removal: number })[]).map((r) => ({ ...answered(r), removal: r.removal }));
/** The shipped case: the first start. */
export const REGEN = answered(STARTS[0]!);
/** The answer with the higher bill, and the run started beside it. */
export const TRAP = answered(STARTS[3]!);
export const BESIDE = answered(STARTS[4]!);
/** The cost of treating one kmol in the shipped case, kmol of fresh water. */
export const COST = COSTS[0]!.cost;
/** The network with nothing removed: reuse alone, with the same limits. */
export const REUSE_ONLY = REMOVALS[0]!;

/** `page`: the largest cost of treating one kmol that still pays, for a removal fraction r: r C_A / C_B. */
export const breakEven = (r: number): number => (r * HAND.limitPpm.oA) / HAND.limitPpm.oB;
/** `page`: the smallest removal fraction that pays at a cost c. */
export const leastRemoval = (c: number): number => (c * HAND.limitPpm.oB) / HAND.limitPpm.oA;
/** `page`: fresh water with all of A's water treated at removal r: the target less what the treatment spares. */
export const freshByHand = (r: number): number => TARGET.targetFresh - HAND.WA * breakEven(r);
/** `page`: beside the higher answer: discharge a share e of the outlet of B and give B d less fresh water.  C then takes
 *  (1 - e) d of fresh water in place of what is missing, so the total falls by e d. */
export const TRAP_MOVE = { e: 0.5, d: 10 } as const;
export const trapFall = (e: number, d: number): number => d - (1 - e) * d;
