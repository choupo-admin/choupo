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
  waterNetwork.test -- the chapter `water-network` (C1012 slice S6).
  (1) THE TARGET BY A SECOND ROUTE: the generator's exact interval table is
  recomputed here from the declared operations by a dense grid of the running
  load over the concentration (no interval logic), and the two agree to 1e-6.
  (2) The golden fresh flows are the `expected` rows of the case (read here
  from the file) and the network closes by the named streams.
  (3) REGENERATION: the hand arithmetic is redone here from the declared loads and
  limits, the recorded shipped run is the golden of its case, and the rule of
  when cleaning pays separates the recorded runs.
  (4) The page draws the label of the target and every table.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { WATER_LIMITS, WATER_OPENING, WATER_QUIZ, WATER_STEPS } from "../src/ui/methods/waterNetworkLesson.js";
import { WaterNetworkTool } from "../src/ui/methods/WaterNetworkTool.js";
import {
  BESIDE, COST, COSTS, HAND, REGEN, REMOVALS, REUSE_ONLY, STARTS, TARGET, TRAP, TRAP_MOVE, breakEven, engineFresh, engineVersusTarget, freshByHand, leastRemoval,
  networkBalance, pinchInterval, trapFall,
} from "../src/ui/methods/waterNetworkFacts.js";

const CASE_DIR = "../tutorials/steady/optimisation/optim20_water_network_reuse";

/** Running load below C, kmol/h, each operation spreading its load uniformly between its limits (written from the declared rows, no intervals). */
function runningLoad(c: number): number {
  return TARGET.operations.reduce((s, o) => s + o.load * Math.min(1, Math.max(0, (c - o.cinPpm) / (o.coutPpm - o.cinPpm))), 0);
}

describe("the target by a second route", () => {
  it("the dense grid of M(C)/C gives the generator's target to 1e-6", () => {
    let best = 0;
    for (let c = 0.01; c <= 400; c += 0.01) best = Math.max(best, (runningLoad(c) * 1e6) / c);
    expect(Math.abs(best - TARGET.targetFresh) / TARGET.targetFresh).toBeLessThan(1e-6);
  });
  it("the pinch interval is the one whose upper boundary needs the most", () => {
    expect(pinchInterval().freshNeeded).toBeCloseTo(TARGET.targetFresh, 9);
    expect(pinchInterval().hiPpm).toBe(TARGET.pinchPpm);
  });
  it("the no-reuse flow is the sum of the limiting flows and the target is below it", () => {
    const sum = TARGET.operations.reduce((s, o) => s + o.load * 1e6 / (o.coutPpm - o.cinPpm), 0);
    expect(sum).toBeCloseTo(TARGET.noReuseFresh, 9);
    expect(TARGET.targetFresh).toBeLessThan(TARGET.noReuseFresh);
  });
  it("the running load at the top is the sum of the loads", () => {
    const total = TARGET.operations.reduce((s, o) => s + o.load, 0);
    expect(intervalsLast()).toBeCloseTo(total, 12);
  });
});
function intervalsLast(): number { return TARGET.intervals[TARGET.intervals.length - 1]!.cumulative; }

describe("the engine rows beside the target", () => {
  const expected = readFileSync(`${CASE_DIR}/expected`, "utf8");
  const row = (n: string): number => Number(new RegExp(`^stream\\s+${n}\\s+F\\s+(\\S+)`, "m").exec(expected)![1]) * 3600;
  it("the facts carry the golden rows of the case", () => {
    for (const n of ["WA", "WB", "LA", "LB", "LC", "oB", "oC"]) expect(TARGET.goldenFlows[n as "WA"]).toBeCloseTo(row(n), 9);
  });
  it("the declared loads are the named load streams of the case", () => {
    expect(TARGET.operations.map((o) => o.load)).toEqual([row("LA"), row("LB"), row("LC")].map((x) => Number(x.toPrecision(6))));
  });
  it("the network closes by the named streams", () => {
    const b = networkBalance();
    expect(Math.abs(b.residual)).toBeLessThan(1e-6);
  });
  it("the engine's fresh water is within the load's share of the target and not above it", () => {
    expect(engineVersusTarget()).toBeLessThanOrEqual(0);
    expect(Math.abs(engineVersusTarget())).toBeLessThan(1e-3);
    expect(engineFresh()).toBeGreaterThan(0.99 * TARGET.targetFresh);
  });
});

describe("the network with a cleaning step", () => {
  it("the shipped run is the golden of its case", () => {
    const exp = readFileSync("../tutorials/steady/optimisation/optim21_water_network_regeneration/expected", "utf8");
    for (const n of ["WA", "WB", "WC", "aR", "bC", "removed"])
      expect(REGEN.flows[n]! / 3600).toBeCloseTo(Number(new RegExp(`^stream\\s+${n}\\s+F\\s+(\\S+)`, "m").exec(exp)![1]), 8);
  });
  it("the hand figures follow from the loads and the limits, and the run is within the load's share of them", () => {
    const wa = 0.002 / 100e-6, wb = (0.0002 + 0.003) / 150e-6 - wa, wc = (0.003 / 300e-6) * (1 - 100 / 150);
    expect(HAND.fresh).toBeCloseTo(wa + wb + wc, 9);
    expect(freshByHand(HAND.removal)).toBeCloseTo(HAND.fresh, 9);
    expect(Math.abs(REGEN.fresh / HAND.fresh - 1)).toBeLessThan(1e-3);
    expect(Math.abs(REUSE_ONLY.fresh / TARGET.targetFresh - 1)).toBeLessThan(1e-3);
  });
  it("cleaning is used exactly where the rule says that it pays", () => {
    for (const r of COSTS) expect(r.flows.aR! > 1).toBe(r.cost < breakEven(HAND.removal));
    for (const r of REMOVALS) {
      expect(r.flows.aR! > 1).toBe(r.removal > leastRemoval(COST));
      const hand = r.removal > leastRemoval(COST) ? freshByHand(r.removal) : TARGET.targetFresh;
      expect(Math.abs(r.fresh / hand - 1)).toBeLessThan(1e-3);
    }
  });
  it("one start ends at a higher bill, and the move by hand from it falls by e times d within every limit", () => {
    expect(STARTS.every((s) => s.status === "CONVERGED")).toBe(true);
    expect(TRAP.bill).toBeGreaterThan(REGEN.bill + 7);
    expect(BESIDE.bill).toBeCloseTo(REGEN.bill, 4);
    const { e, d } = TRAP_MOVE, oB = TRAP.flows.oB! - d, m = TRAP.flows.oB! * TRAP.ppm.oB! * 1e-6;
    expect((m / oB) * 1e6).toBeLessThanOrEqual(HAND.limitPpm.oB);
    const bC = (1 - e) * oB, wc = (1 - e) * d, iC = bC + wc;
    expect((((1 - e) * m) / iC) * 1e6).toBeCloseTo(HAND.limitPpm.iC, 3);
    expect((((1 - e) * m + HAND.load.C) / iC) * 1e6).toBeLessThan(HAND.limitPpm.oC);
    expect(d - wc).toBeCloseTo(trapFall(e, d), 12);
    expect(trapFall(e, 0)).toBe(0);
    expect(trapFall(0, d)).toBe(0);
  });
});

describe("the chapter", () => {
  const tool = METHOD_TOOLS.find((t) => t.id === "water-network")!;
  it("is live and its theory label is declared", () => {
    expect(tool.status).toBe("live");
    expect(tool.theory).toBe("sec:water-network");
  });
  it("quiz keys follow the rows", () => {
    expect(WATER_QUIZ.length).toBe(6);
    expect(WATER_QUIZ[0]!.options[WATER_QUIZ[0]!.correct]).toBe("30 kmol/h");
    const op = TARGET.operations[1]!;
    expect(op.limitingFlow).toBeCloseTo(30, 9);
  });
  it("states the contract label and draws every table", () => {
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(WaterNetworkTool)));
    expect(html).toContain("worked out on this page");
    for (const t of ["operations", "intervals", "network", "regeneration", "costs", "starts"]) expect(html).toContain(`data-table="${t}"`);
    expect(WATER_OPENING.length).toBeGreaterThan(0);
    expect(WATER_STEPS.length).toBe(7);
    expect(WATER_LIMITS.length).toBeGreaterThan(0);
  });
});
