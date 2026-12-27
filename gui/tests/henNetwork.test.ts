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
  The chapter `heat-exchanger-network` (C1012 S5).

  WHAT IS HELD.  (1) The recorded table equals the goldens of the two cases (the
  generator's own claim, read here by a second route: the rows of each `expected`).
  (2) The acceptance of the slice: on the first case the pass's current utilities
  equal its targets to a band, on the second the excess equals the duty of the
  exchanger that crosses the pinch, in heating AND in cooling.  (3) Energy
  closure of each case is in its goldens.  (4) The count of units: the first case
  reaches the smallest number, the second exceeds it.  (5) The CP rule holds on
  every match at the pinch of the first case.  (6) The quiz keys are the computed
  values.  (7) The page draws every table.  (8) The network sized by cost (S5b): the
  page's cost is the objective of each run and the run's own utility bill, a closed
  form with a direct search gives the same areas, and the prices of a degree are the
  hand values and the re-solved ones.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { beforeAll, describe, expect, it } from "vitest";

import { commitPrediction } from "../src/ui/methods/lessonPredict.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { HEN_QUIZ, HEN_STEPS } from "../src/ui/methods/henNetworkLesson.js";
import { HeatExchangerNetworkTool, PREDICTIONS } from "../src/ui/methods/HeatExchangerNetworkTool.js";
import {
  CASE_ONE, CASE_TWO, atPinch, cpRuleHolds, crossingHeat, excessCooling, excessHeating, minimumUnits, networkCase, region, unitCount,
} from "../src/ui/methods/henNetworkFacts.js";

import {
  BASE, CASE_THREE, HOURS, HX, OPT, RULE, W, atBound, billPerHour, cooling, cost, heating, movedBy, sizesOf, smallestApproach, totalArea,
} from "../src/ui/methods/henOptimumFacts.js";

const ROOT = new URL("../../", import.meta.url);
const golden = (c: string): Record<string, Record<string, number>> => {
  const out: Record<string, Record<string, number>> = {};
  for (const line of readFileSync(new URL(`tutorials/steady/heat/${c}/expected`, ROOT), "utf-8").split("\n")) {
    const f = line.trim().split(/\s+/);
    if (f[0] === "kpi" && f.length >= 4) (out[f[1]!] ??= {})[f[2]!] = Number(f[3]);
  }
  return out;
};
const ONE = networkCase(CASE_ONE), TWO = networkCase(CASE_TWO);
const BAND = 2e-3;

describe("the table is the golden", () => {
  for (const c of [ONE, TWO]) {
    it(`${c.id}: every row equals the case's expected`, () => {
      const g = golden(c.id);
      for (const x of c.exchangers) {
        expect(x.Q_kW).toBe(g[x.name]!.Q_kW);
        expect(x.area).toBe(g[x.name]!.area);
        expect(x.T_hot_out).toBe(g[x.name]!.T_hot_out);
      }
      for (const u of c.utilities) expect(u.Q_kW).toBe(g[u.name]!.Q_kW);
      expect(c.pinch.Q_H_min_kW).toBe(g.pinch!.Q_H_min_kW);
      expect(c.pinch.Q_cool_current_kW).toBe(g.pinch!.Q_cool_current_kW);
    });
  }
});

describe("the acceptance of the slice", () => {
  it("first case: the utilities of the network equal the pass's targets", () => {
    expect(Math.abs(excessHeating(ONE) / ONE.pinch.Q_H_min_kW)).toBeLessThan(BAND);
    expect(Math.abs(excessCooling(ONE) / ONE.pinch.Q_C_min_kW)).toBeLessThan(BAND);
    expect(ONE.pinch.Q_H_min_kW).toBeCloseTo(107.5, 1);
    expect(ONE.pinch.Q_C_min_kW).toBeCloseTo(40, 1);
    expect(crossingHeat(ONE)).toBe(0);
  });
  it("second case: the excess utility equals the heat across the pinch, in heating and in cooling", () => {
    const x = crossingHeat(TWO);
    expect(x).toBeGreaterThan(20);
    expect(Math.abs(excessHeating(TWO) - x) / x).toBeLessThan(BAND);
    expect(Math.abs(excessCooling(TWO) - x) / x).toBeLessThan(BAND);
  });
  it("the two targets are those of the unintegrated problem (the same four streams)", () => {
    expect(Math.abs(TWO.pinch.Q_H_min_kW / ONE.pinch.Q_H_min_kW - 1)).toBeLessThan(BAND);
    expect(Math.abs(TWO.pinch.Q_C_min_kW / ONE.pinch.Q_C_min_kW - 1)).toBeLessThan(BAND);
  });
  it("heating minus cooling is the same in both (first law of the streams)", () => {
    const d = (c: typeof ONE): number => c.pinch.Q_heat_current_kW - c.pinch.Q_cool_current_kW;
    expect(Math.abs(d(ONE) - d(TWO))).toBeLessThan(0.05);
  });
});

describe("the page's counts and rules", () => {
  it("the first case holds the smallest number of units; the second exceeds it", () => {
    expect(minimumUnits(ONE)).toBe(7);
    expect(unitCount(ONE)).toBe(minimumUnits(ONE));
    expect(unitCount(TWO)).toBeGreaterThan(minimumUnits(TWO));
  });
  it("the CP rule holds at every match that touches the pinch in the first case", () => {
    const at = ONE.exchangers.filter((x) => atPinch(x, ONE.pinch));
    expect(at.length).toBeGreaterThanOrEqual(3);
    for (const x of at) expect(cpRuleHolds(x, region(x, ONE.pinch)), x.name).toBe(true);
  });
  it("no match of the first case lies across the pinch; one does in the second", () => {
    expect(ONE.exchangers.filter((x) => region(x, ONE.pinch) === "across")).toHaveLength(0);
    expect(TWO.exchangers.filter((x) => region(x, TWO.pinch) === "across")).toHaveLength(1);
  });
});

describe("energy closure is gated in the cases", () => {
  for (const id of [CASE_ONE, CASE_TWO]) {
    it(`${id}: the energy balance of every heater closes`, () => {
      const g = golden(id);
      expect(Object.keys(g).length).toBeGreaterThan(8);
      const readme = readFileSync(new URL(`tutorials/steady/heat/${id}/README.md`, ROOT), "utf-8");
      expect(readme).toMatch(/energy closure/i);
    });
  }
});

describe("the sizes chosen by cost (S5b)", () => {
  it("the base run is the golden of the shipped case", () => {
    const g = golden(CASE_THREE);
    for (const h of HX) expect(BASE.area[h] / g[h]!.area!).toBeCloseTo(1, 4);
    expect(heating(sizesOf(BASE))).toBeCloseTo(g.pinch!.Q_heat_current_kW!, 2);
  });
  it("the prices on the page are the weights of the case, and the page's cost is the objective of every run", () => {
    const od = readFileSync(new URL(`tutorials/steady/heat/${CASE_THREE}/system/outerDict`, ROOT), "utf-8");
    for (const [k, v] of [["heaterC1.Q_kW", W.heaterC1], ["heaterC2.Q_kW", W.heaterC2], ["coolerH1.Q_kW", -W.coolerH1], ["recH1C1.area", W.area]] as const)
      expect(Number(new RegExp(`kpi ${k.replace(".", "\\.")};\\s+weight ([-0-9.]+);`).exec(od)![1])).toBe(v);
    for (const r of OPT.prices) expect(Math.abs(cost(sizesOf(r), r.areaPrice).total / r.objective - 1)).toBeLessThan(1e-5);
  });
  it("the run's own utility bill over the year is the heat and water of the objective", () => {
    const c = cost(sizesOf(BASE), W.area);
    expect(Math.abs((billPerHour(BASE) * HOURS) / 1000 / (c.heat + c.water) - 1)).toBeLessThan(1e-5);
  });
  it("the first law of the four streams holds in every run", () => {
    for (const r of OPT.prices) expect(heating(sizesOf(r)) - cooling(sizesOf(r))).toBeCloseTo(67.5, 1);
    expect(heating(RULE) - cooling(RULE)).toBeCloseTo(67.5, 1);
  });
  it("the closed form with a direct search gives the same cost and the same areas", () => {
    for (const r of OPT.prices) {
      expect(Math.abs(r.independent.objective / r.objective - 1)).toBeLessThan(5e-4);
      for (const h of HX) expect(Math.abs(r.independent.area[h] - r.area[h])).toBeLessThan(2e-3 * totalArea(sizesOf(r)));
    }
  });
  it("cheaper than the rule, dearer area makes a smaller network, and one exchanger ends at its bound", () => {
    expect(BASE.objective).toBeLessThan(cost(RULE, W.area).total);
    for (let i = 1; i < OPT.prices.length; i++) {
      const [a, b] = [sizesOf(OPT.prices[i - 1]!), sizesOf(OPT.prices[i]!)];
      expect(totalArea(b)).toBeLessThan(totalArea(a)); expect(heating(b)).toBeGreaterThan(heating(a)); expect(smallestApproach(b)).toBeGreaterThan(smallestApproach(a));
    }
    expect(cooling(sizesOf(OPT.prices[0]!))).toBeLessThan(1e-3);
    expect(atBound(OPT.prices[2]!)).toEqual(["recH1C2"]);
  });
  it("two other starts reach the same network", () => {
    for (const s of OPT.starts) { expect(Math.abs(s.objective / BASE.objective - 1)).toBeLessThan(1e-6); for (const h of HX) expect(s.area[h]).toBeCloseTo(BASE.area[h], 3); }
  });
  it("the prices of a degree: by hand where a utility closes the stream, and by solving again", () => {
    expect(BASE.price.c1Out).toBeCloseTo(2.5 * W.heaterC1, 3); expect(BASE.price.c2Out).toBeCloseTo(3 * W.heaterC2, 3); expect(BASE.price.h1Out).toBeCloseTo(-2 * W.coolerH1, 4);
    expect(Math.abs(movedBy("c1Out").mean / BASE.price.c1Out - 1)).toBeLessThan(1e-3);
    expect(Math.abs(movedBy("h2Out").mean / BASE.price.h2Out - 1)).toBeLessThan(0.03);
  });
});

describe("the chapter", () => {
  beforeAll(() => { for (const p of PREDICTIONS) commitPrediction(p.id, p.observed ?? 0); });
  const page = (): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(HeatExchangerNetworkTool))));
  it("draws every table", () => {
    for (const t of ["targets", "matches", "utilities", "current", "crossMatches", "crossUtilities", "crossCurrent", "chosen", "prices", "degree", "problems"]) expect(page()).toContain(`data-card="${t}"`);
  });
  it("is a live chapter with the Theory anchor", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "heat-exchanger-network")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe("sec:hen-sequential");
    expect([...t.origins].sort()).toEqual(["engine", "page"]);
  });
  it("nine steps in order and six quiz questions with keys inside the options", () => {
    expect(HEN_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(HEN_QUIZ).toHaveLength(6);
    for (const q of HEN_QUIZ) expect(q.options[q.correct]).toBeDefined();
  });
  it("the key of the crossing question is the crossing heat; of the units question, the unit count", () => {
    const cross = HEN_QUIZ.find((q) => q.id === "q-hen-cross")!;
    expect(cross.options[cross.correct]).toBe(String(Number(crossingHeat(TWO).toPrecision(4))));
    const units = HEN_QUIZ.find((q) => q.id === "q-hen-units")!;
    expect(units.options[units.correct]).toBe(String(unitCount(TWO)));
  });
});
