/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/
/*---------------------------------------------------------------------------*\
  layersOfProtection.test.ts -- the chapter `layers-of-protection` (C1062).

  THE DEFECTS THIS WOULD CATCH: a word of the text (who is in time, which quench
  is too small, which ladder meets the target) that a new recording contradicts;
  a trip or a quench credited where the run passes the boiling point; the feed
  trip credited in the batch; a last useful stop off by one portion; a hand
  formula that no longer gives the run; a frequency without the word
  "illustrative"; a number typed in the text that the chapter does not declare.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/layersOfProtectionFacts.js";
import { ClockFigure, LadderFigure, QuenchFigure, ReactorFigure, SawFigure, SleepFigure, StoriesFigure, WindowFigure, WiringFigure } from "../src/ui/methods/LayersOfProtectionFigures.js";
import { LAYERS_LIMITS, LAYERS_OPENING, LAYERS_QUIZ, LAYERS_STEPS } from "../src/ui/methods/layersOfProtectionLesson.js";
import { LayersOfProtectionTool } from "../src/ui/methods/LayersOfProtectionTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(LayersOfProtectionTool));
const step = (n: number): string => LAYERS_STEPS.find((s) => s.n === n)!.body;
const data = (h: string, attr: string): number[] => [...h.matchAll(new RegExp(`${attr}="([\\d.e+-]+)"`, "g"))].map((m) => Number(m[1]));
const near = (a: number, b: number, tol: number): void => expect(Math.abs(a - b)).toBeLessThan(tol);

describe("the recorded runs against the first law and the rate law, a second route", () => {
  it("the batch ends where the heat of all the B takes it, at any instant and with any amount of solvent", () => {
    near(F.BATCH.end, F.DECLARED.T0 + (F.REACTION.moles * F.REACTION.heat) / F.BATCH.heatCapacity, 0.05);
    for (const q of F.BATCH.quenchByTime) near(q.end, F.quenchEnd(15), 0.05);
    for (const q of F.BATCH.quenchByAmount) if (q.leftAtEnd < 0.01) near(q.end, F.quenchEnd(q.mol), 0.05); else expect(q.end).toBeLessThan(F.quenchEnd(q.mol));
  });
  it("the heat of normal running is k n (-dH), and the first slope gives a time a little above the alarm's", () => {
    for (const d of F.DOSED) near(d.duty, F.rateConstant(330) * d.mostB * 60000, 0.02 * d.duty);
    const t = 5 / F.firstSlope(); expect(t).toBeGreaterThan(F.BATCH.alarm); expect(t).toBeLessThan(1.3 * F.BATCH.alarm);
  });
  it("the last useful stop is the portion count at which the peak still lies below the boiling point", () => {
    for (const d of F.DOSED) {
      const p = d.peakByPortions, k = d.lastUsefulPortions; expect(p[k]!).toBeLessThan(d.boilingPoint); expect(p[k + 1]!).toBeGreaterThan(d.boilingPoint);
      expect(d.deadline).toBe((k + 1) * d.interval - 1); near(d.window, d.deadline - d.alarm, 1e-6);
      for (let i = 1; i < p.length; i++) expect(p[i]!).toBeGreaterThanOrEqual(p[i - 1]! - 1e-6);
    }
  });
});

describe("a layer is credited only where a run shows it", () => {
  it("the feed trip holds the peak below the boiling point at all five speeds, at 60 s with 2 K and a minute to spare", () => {
    for (const d of F.DOSED) { expect(d.stopOnTrip.peak).toBeLessThan(d.boilingPoint); expect(F.tripSpare(d)).toBeGreaterThan(0); }
    const q = F.dosed(60); expect(q.boilingPoint - q.stopOnTrip.peak).toBeGreaterThan(2); expect(F.tripSpare(q)).toBeLessThan(60); expect(step(4)).toMatch(/less than a minute is left/);
  });
  it("the quench of the batch is in time and large enough, and the feed trip is not credited there", () => {
    expect(F.BATCH.trip).toBeLessThan(F.BATCH.boils); expect(F.BATCH.quenchOnTrip.peak).toBeLessThan(F.quenchBoils(15) - 10);
    expect(F.ladder("batch").rungs.map((r) => r.pfd)).toEqual([1, 0.01, 0.01]); expect(F.ladder("batch-feed-trip").rungs[1]!.pfd).toBe(1); expect(step(4)).toMatch(/A layer that works for one way of running is no layer for the other/);
  });
  it("the operator counts from ten minutes, at three of the five speeds, and never in the batch", () => {
    expect(F.DOSED.map((d) => F.operatorFails(d.window))).toEqual([0.1, 0.1, 0.1, 1, 1]); expect(F.operatorFails(F.BATCH_WINDOW)).toBe(1);
    for (const d of F.DOSED) expect(d.stopByOperator.peak < d.boilingPoint).toBe(F.operatorFails(d.window) < 1);
  });
  it("the ladders end where the table says", () => {
    const end = Object.fromEntries(F.LADDERS.map((l) => [l.id, F.sci(F.foot(l))]));
    expect(end).toEqual({ slow: "10⁻⁶", fast: "10⁻⁵", batch: "10⁻⁵", "batch-feed-trip": "10⁻³", "small-relief": "10⁻⁴", shared: "10⁻³", untested: "5 × 10⁻⁶" });
  });
});

describe("the arithmetic of the page", () => {
  it("averages of the saw-tooth against a numerical mean", () => {
    const n = 20000, mean = (h: (t: number) => number, T: number): number => Array.from({ length: n }, (_, i) => h(((i + 0.5) * T) / n)).reduce((s, v) => s + v, 0) / n;
    near(mean((t) => F.failedBy(0.02, t), 5), F.averagePfdExact(0.02, 5), 1e-8); near(mean((t) => (0.03 * t) ** 2, 1), F.averagePairPfd(0.03, 1), 1e-9); near(F.averagePfd(0.02, 1), 0.01, 1e-12);
  });
  it("the regulator's example comes back as printed, within the rounding of its 0.017", () => { near(F.REGULATOR.alarm + (1 - F.REGULATOR.alarm) * F.REGULATOR.operator, F.REGULATOR.highAlarm, 1e-4); near(F.REGULATOR_TOTAL / F.REGULATOR.printed, 1, 0.02); });
  it("the least quench leaves 5 K", () => { const m = F.leastQuench(5); near(F.quenchBoils(m) - F.quenchEnd(m), 5, 1e-6); expect(m).toBeGreaterThan(11); expect(m).toBeLessThan(12); });
  it("the tank leaves less than two minutes, and ten minutes ask for more than its height", () => {
    const left = F.TANK.overflow - F.TANK.alarm; expect(left).toBeLessThan(120); expect((600 * (F.TANK.height - F.TANK.alarmLevel)) / left).toBeGreaterThan(F.TANK.height);
  });
});

describe("the words of the sections", () => {
  it("2: half of a portion in 14 minutes, half left at 900 s, more than two thirds of the B at 60 s", () => {
    near(Math.LN2 / F.rateConstant(330) / 60, 14, 0.5); near(1 - Math.exp(-F.rateConstant(330) * 900), 0.5, 0.05); expect(F.dosed(60).mostB / F.REACTION.moles).toBeGreaterThan(2 / 3); expect(F.dosed(60).mostB / F.REACTION.moles).toBeLessThan(0.75);
  });
  it("3: the last ten kelvin before boiling take much less time than the first ten; the boiling point rises as B reacts", () => {
    const c = F.curveOf(F.BATCH.curve), at = (T: number): number => { const i = c.findIndex(([, v]) => v >= T), [a, u] = c[i - 1]!, [b, v] = c[i]!; return a + ((T - u) / (v - u)) * (b - a); };
    expect(F.BATCH.boils - at(F.BATCH.boilingPoint - 10)).toBeLessThan(at(340) / 2); expect(F.BATCH.failsAt600.boilingPoint).toBeGreaterThan(F.BATCH.boilingPoint); expect(F.BATCH.failsAt600.end).toBeLessThan(F.BATCH.failsAt600.boilingPoint);
  });
  it("5: 5 mol is too small, 10 mol barely enough, 30 mol leaves B in the vessel", () => {
    expect(F.quenchEnd(5)).toBeGreaterThan(F.quenchBoils(5)); expect(F.quenchBoils(10) - F.quenchEnd(10)).toBeGreaterThan(0); expect(F.quenchBoils(10) - F.quenchEnd(10)).toBeLessThan(2); expect(F.BATCH.quenchByAmount.find((q) => q.mol === 30)!.leftAtEnd).toBeGreaterThan(0.4);
  });
  it("9: the first two rows lie a factor of ten apart, and the dosing takes four hours against a quarter", () => { near(F.foot(F.ladder("fast")) / F.foot(F.ladder("slow")), 10, 1e-6); near((15 * 900) / 3600, 3.75, 1e-9); expect(15 * 60).toBe(900); });
  it("the accident is told once, in one paragraph; the numbers are called illustrative on the ladder itself", () => {
    expect(LAYERS_STEPS.filter((s) => /Florida/.test(s.body)).map((s) => s.n)).toEqual([1]); expect(step(1)).toMatch(/qualified team/);
    for (const l of F.LADDERS) expect(html(createElement(LadderFigure, { of: l }))).toMatch(/<text[^>]*data-illustrative[^>]*>illustrative numbers</);
  });
  it("the numbers in the running text are declared by the chapter, elementary, or read in a named document", () => {
    const typed = new Set([...LAYERS_STEPS.map((s) => s.body), LAYERS_OPENING].join(" ").match(/\d+(\.\d+)?/g));
    expect([...typed].sort()).toEqual(["0.09", "0.1", "1", "10", "14", "15", "16", "2007", "23", "33", "330", "335", "340", "5", "550", "6", "60", "7", "900"].sort());
  });
  it("the second-hand times and the plain assumption are named in the limits; seven questions of four options", () => {
    expect(LAYERS_LIMITS.find((l) => l.id === "second-hand")!.body).toMatch(/not read/); expect(LAYERS_LIMITS.find((l) => l.id === "declared")!.body).toMatch(/plain assumption/);
    expect(LAYERS_QUIZ.length).toBe(7); for (const q of LAYERS_QUIZ) expect(new Set(q.options).size).toBe(4);
  });
});

describe("the page and its figures", () => {
  it("nine sections, ten examples, four problems, no broken number", () => {
    expect(LAYERS_STEPS.length).toBe(9); expect([...page.matchAll(/Example (\d+)\. [A-Z\d]/g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(data(page, "data-problem").length + (page.match(/data-problem="p\d"/g) ?? []).length).toBe(4); expect(page).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("the figures draw the table, at both ends of each control", () => {
    for (const d of F.DOSED) { const h = html(createElement(StoriesFigure, { interval: d.interval })); expect(data(h, "data-window")).toEqual([d.window]); expect(h).not.toMatch(/NaN/); expect(data(html(createElement(WindowFigure, { interval: d.interval })), "data-window-of").length).toBe(6); }
    for (const l of F.LADDERS) expect(data(html(createElement(LadderFigure, { of: l })), "data-rung")).toEqual(F.descend(l));
    expect(data(html(createElement(QuenchFigure)), "data-amount")).toEqual(F.BATCH.quenchByAmount.map((q) => q.mol)); expect(data(html(createElement(WiringFigure)), "data-credit")).toEqual([0, 0, 0, 0, 1, 1]);
    for (const c of [ReactorFigure, SawFigure, ClockFigure, SleepFigure]) expect(html(createElement(c))).not.toMatch(/NaN/);
  });
});
