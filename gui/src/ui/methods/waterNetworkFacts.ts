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

  TWO SOURCES, KEPT APART BY ORIGIN.
    * the golden rows of optim20_water_network_reuse (origin: ENGINE), carried
      by waterTarget.json under `goldenFlows` (generator
      bin/curate/c1012_water_target.py reads the case's `expected` file);
    * the ARITHMETIC OF THE TARGET (origin: PAGE), the same file: intervals,
      cumulative load, fresh water needed at each boundary, from the numbers
      the case declares.  The engine prints no water target.
  NO PHYSICS HERE: sums, quotients and the label of the pinch, each in one
  function.
\*---------------------------------------------------------------------------*/

import target from "../../case/waterTarget.json";

export const TARGET = target;
export const CASE = "optim20_water_network_reuse";
export const GENERATOR = "bin/curate/c1012_water_target.py";

export const g4 = (x: number): string => x.toPrecision(4);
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
