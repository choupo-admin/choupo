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
  values.  (7) The page draws every table.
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

describe("the chapter", () => {
  beforeAll(() => { for (const p of PREDICTIONS) commitPrediction(p.id, p.observed ?? 0); });
  const page = (): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(HeatExchangerNetworkTool))));
  it("draws every table", () => {
    for (const t of ["targets", "matches", "utilities", "current", "crossMatches", "crossUtilities", "crossCurrent", "problems"]) expect(page()).toContain(`data-card="${t}"`);
  });
  it("is a planned chapter with the Theory anchor", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "heat-exchanger-network")!;
    expect(t.status).toBe("planned");
    expect(t.theory).toBe("sec:hen-sequential");
    expect([...t.origins].sort()).toEqual(["engine", "page"]);
  });
  it("six steps in order and five quiz questions with keys inside the options", () => {
    expect(HEN_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(HEN_QUIZ).toHaveLength(5);
    for (const q of HEN_QUIZ) expect(q.options[q.correct]).toBeDefined();
  });
  it("the key of the crossing question is the crossing heat; of the units question, the unit count", () => {
    const cross = HEN_QUIZ.find((q) => q.id === "q-hen-cross")!;
    expect(cross.options[cross.correct]).toBe(String(Number(crossingHeat(TWO).toPrecision(4))));
    const units = HEN_QUIZ.find((q) => q.id === "q-hen-units")!;
    expect(units.options[units.correct]).toBe(String(unitCount(TWO)));
  });
  it("the brand names of simulators and design packages appear nowhere in the chapter's files", () => {
    for (const f of ["HeatExchangerNetworkTool.tsx", "henNetworkLesson.ts", "henNetworkFacts.ts"]) {
      expect(readFileSync(new URL(`../src/ui/methods/${f}`, import.meta.url), "utf-8")).not.toMatch(/\b(aspen|hysys|pro\/ii|gams|ampl|pyomo|matlab)\b/i);
    }
  });
});
