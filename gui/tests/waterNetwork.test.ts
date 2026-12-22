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
  (3) The page draws the label of the target and every table.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { WATER_LIMITS, WATER_OPENING, WATER_QUIZ, WATER_STEPS } from "../src/ui/methods/waterNetworkLesson.js";
import { WaterNetworkTool } from "../src/ui/methods/WaterNetworkTool.js";
import { TARGET, engineFresh, engineVersusTarget, networkBalance, pinchInterval } from "../src/ui/methods/waterNetworkFacts.js";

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

describe("the chapter", () => {
  const tool = METHOD_TOOLS.find((t) => t.id === "water-network")!;
  it("is planned and its theory label is declared", () => {
    expect(tool.status).toBe("planned");
    expect(tool.theory).toBe("sec:water-network");
  });
  it("quiz keys follow the rows", () => {
    expect(WATER_QUIZ.length).toBe(3);
    expect(WATER_QUIZ[0]!.options[WATER_QUIZ[0]!.correct]).toBe("30 kmol/h");
    const op = TARGET.operations[1]!;
    expect(op.limitingFlow).toBeCloseTo(30, 9);
  });
  it("states the contract label and draws every table", () => {
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(WaterNetworkTool)));
    expect(html).toContain("ARITHMETIC OF THE TARGET");
    for (const t of ["operations", "intervals", "network"]) expect(html).toContain(`data-table="${t}"`);
    expect(WATER_OPENING.length).toBeGreaterThan(0);
    expect(WATER_STEPS.length).toBe(4);
    expect(WATER_LIMITS.length).toBeGreaterThan(0);
  });
});
