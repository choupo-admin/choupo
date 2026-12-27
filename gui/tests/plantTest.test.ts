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
  plantTest.test.ts -- the chapter `plant-test` (BACKLOG C1062).

  THE DEFECTS THIS WOULD CATCH: a sentence (which rule overshoots, which leaves
  the least error after the cold feed, that the old settings swing wider and
  wider through the sample line, that the pulses read the small-step gain, that
  every disturbed test was refused) that a new recording contradicts; a rule
  written wrongly on the page, since the page's own arithmetic has to return the
  engine's settings; the pulse average done by hand not returning the invented
  plant; a number typed in the text that the chapter does not declare; a figure
  that leaves a recorded curve or a day out.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/plantTestFacts.js";
import { AnalyzerLoopFigure, AnalyzerTestFigure, CrossingsFigure, GuessFigure, LagsFigure, LoopFigure, PulsesFigure, RulerFigure, SpoiledFigure, StatesFigure } from "../src/ui/methods/PlantTestFigures.js";
import { PLANT_TEST_LIMITS, PLANT_TEST_OPENING, PLANT_TEST_QUIZ, PLANT_TEST_STEPS } from "../src/ui/methods/plantTestLesson.js";
import { PlantTestTool } from "../src/ui/methods/PlantTestTool.js";
import { BODE_LIMITS } from "../src/ui/methods/bodeLesson.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(PlantTestTool));
const step = (n: number): string => PLANT_TEST_STEPS.find((s) => s.n === n)!.body;
const count = (h: string, re: RegExp): number => (h.match(re) ?? []).length;
const near = (a: number, b: number, rel: number): void => expect(Math.abs(a / b - 1)).toBeLessThan(rel);

describe("one step and its three numbers", () => {
  it("the two crossings and the fit agree on the gain, nearly on the time constant and badly on the dead time", () => {
    expect(F.RULER.K).toBeCloseTo(F.FIT.K, 4); near(F.RULER.tau, F.FIT.tau, 0.04); expect(F.RULER.theta / F.FIT.theta).toBeGreaterThan(1.15); near((F.RULER.theta - F.STEPS.x[1]!.theta) / F.RULER.theta, 0.25, 0.05);
    expect(Math.abs(F.FINE.theta - F.FIT.theta)).toBeLessThan(0.5);                             // a finer record does not move it
  });
  it("the two crossings are exact for the model, a clock that starts early only moves the dead time, and the published recipe is off by its rounding", () => {
    const cross = (level: number, tau: number, theta: number): number => theta - tau * Math.log(1 - level), p = F.twoPoint(cross(F.LEVELS[0], 200, 40), cross(F.LEVELS[1], 200, 40)); expect(p.tau).toBeCloseTo(200, 9); expect(p.theta).toBeCloseTo(40, 9);
    expect(F.twoPoint(F.T35 + 100, F.T85 + 100).theta - F.RULER.theta).toBeCloseTo(100, 9); expect(F.recipe(F.T35 + 100, F.T85 + 100).theta - F.recipe(F.T35, F.T85).theta).toBeCloseTo(101, 9);
    expect([F.LOG35.toFixed(4), F.LOG85.toFixed(4), (F.LOG85 - F.LOG35).toFixed(4)]).toEqual(["0.4354", "1.9173", "1.4819"]);              // as typed in the derivation
    near(F.recipe(F.T35, F.T85).tau, F.FIT.tau2, 5e-3); near(F.recipe(F.T35, F.T85).theta, F.FIT.theta2, 5e-3);                                // the engine prints the recipe
    near(F.RULER_SETTING.Kc, F.ruleOf("zn", F.RULER.K, F.RULER.tau, F.RULER.theta).Kc, 1e-3); near(F.RULER_SETTING.Ti, 3.33 * F.RULER.theta, 1e-3);      // the loop of Problem 1 ran with the exact reading
  });
  it("dead times from 15 to 30 s all look like the record, and their gains differ by a factor of two", () => {
    const g = F.GUESSES.map((v) => F.guessed(v)); for (const q of g) expect(q.gap).toBeLessThan(0.05); expect(g[0]!.Kc / g[g.length - 1]!.Kc).toBeGreaterThan(2);
    for (const v of F.GUESSES) expect(F.model(F.T63, F.guessed(v).tau, v)).toBeCloseTo(1 - Math.exp(-1), 9);
  });
  it("the model is far off only in the first minute", () => {
    const y = F.normal("x"), gap = y.map((v, i) => Math.abs(v - F.model(i * F.CURVE.dt, F.FIT.tau, F.FIT.theta)));
    expect(Math.max(...gap.slice(0, 13))).toBeGreaterThan(0.02); expect(Math.max(...gap.slice(13))).toBeLessThan(0.012);
  });
  it("the two lags by hand add to the time constant and the dead time of the fit; the temperature has no dead time", () => {
    near(F.LAG_T + F.LAG_X, F.FIT.tau + F.FIT.theta, 0.01); near(F.LAG_T, F.FIT_T.tau, 0.06); expect(F.FIT_T.theta).toBeLessThan(0.05); expect(F.STEPS.rulesT).toEqual(["imc"]);
    expect(F.LAG_T).toBeGreaterThan(20); expect(F.LAG_T).toBeLessThan(35);                       // "about half a minute"
  });
});

describe("three rules and three loops", () => {
  it("the formulas on the page return the engine's settings, at the reactor and at the analyzer", () => {
    for (const r of F.RULES) { near(F.ruleOf(r, F.FIT.K, F.FIT.tau, F.FIT.theta).Kc, F.SETTINGS[r].Kc, 2e-3); near(F.ruleOf(r, F.FIT.K, F.FIT.tau, F.FIT.theta).Ti, F.SETTINGS[r].Ti, 2e-3); }
    const a = F.ANALYZER.fit; for (const r of F.RULES) near(F.ruleOf(r, a.K, a.tau, a.theta).Kc, F.ANALYZER.settings[r].Kc, 2e-3);
    near(F.SETTINGS.zn.Kc / F.SETTINGS.imc.Kc, 8, 0.06);
  });
  it("the fast rules overshoot and repair the cold feed best; IMC does neither", () => {
    const [zn, cc, imc] = F.RULES.map((r) => F.statsOf(r)) as [F.Stats, F.Stats, F.Stats];
    expect(zn.overshoot).toBeGreaterThan(30); expect(cc.overshoot).toBeGreaterThan(zn.overshoot); expect(imc.overshoot).toBeLessThan(0.5);
    for (const q of [zn, cc]) { near(q.settles! / 60, 4, 0.1); expect(q.decay!).toBeLessThan(0.125); expect(q.low).toBeLessThan(320); expect(q.high).toBeGreaterThan(360); }
    near(imc.settles! / 60, 12, 0.02); expect(imc.high).toBeLessThan(326); expect(imc.iaeAfter! / zn.iaeAfter!).toBeGreaterThan(20);
    const dip = (r: F.RuleId): number => F.SETPOINT - Math.min(...F.LOOPS[r].x.slice(300)); near(dip("imc") / dip("zn"), 4, 0.05);
  });
  it("three times the gain still settles, with the jacket at both limits; only IMC stays below 330 K", () => {
    const t = F.statsOf("triple"); expect(t.settles).not.toBeNull(); expect([t.low, t.high]).toEqual([280, 420]);
    expect((["zn", "cc", "imc", "znd", "fifth", "triple"] as const).filter((r) => F.statsOf(r).high < 330)).toEqual(["imc"]);
  });
});

describe("the sample line", () => {
  it("leaves the gain, adds a minute to the dead time, and the guess of Problem 3 is good", () => {
    expect(F.ANALYZER.fit.K).toBeCloseTo(F.FIT.K, 4); near(F.ANALYZER.fit.tau, F.FIT.tau, 0.02); near(F.ANALYZER.fit.theta - F.FIT.theta, 60, 0.03);
    near(F.ruleOf("zn", F.FIT.K, F.FIT.tau, F.FIT.theta + 60).Kc, F.ANALYZER.settings.zn.Kc, 0.01);
  });
  it("the old settings swing wider each time and the loop by hand says why; the new ones settle", () => {
    const o = F.ANALYZER.old, h = o.peaks.map((q) => q[1]! - o.step); expect(h.length).toBe(3);
    for (const i of [1, 2]) { expect(h[i]! / h[i - 1]!).toBeGreaterThan(5); expect(h[i]! / h[i - 1]!).toBeLessThan(6); }
    const line = F.ANALYZER.line; expect(F.critical(F.SIZES[0]!.K, F.SETTINGS.zn, line)!.gain).toBeGreaterThan(1.5); expect(F.critical(F.SIZES[0]!.K, F.SETTINGS.zn, [])).toBeUndefined();
    for (const r of F.RULES) { expect(F.critical(F.ANALYZER.fit.K, F.ANALYZER.settings[r], line)!.gain).toBeLessThan(0.6); expect(F.ANALYZER.loops[r].stats.settles).not.toBeNull(); }
    const c = F.critical(F.SIZES[0]!.K, F.SETTINGS.zn, line)!, q = F.waveParts(c.w, F.SIZES[0]!.K, F.SETTINGS.zn, line); near(q.push * q.integral * q.lags[0] * q.lags[1] * q.line, c.gain, 1e-9);
    near(F.critical(F.FIT.K, F.SETTINGS.zn, line)!.gain, 2.732, 2e-3);                          // the outside reader's number, with the gain of the 5 K step
    near(F.ANALYZER.loops.cc.stats.decay!, 0.25, 0.1); expect(F.ANALYZER.fit.theta / F.ANALYZER.fit.tau).toBeGreaterThan(1 / 3);
    const edge = F.critical(F.HOT.fit.K, F.ANALYZER.settings.zn, line)!.gain; expect(edge).toBeGreaterThan(0.9); expect(edge).toBeLessThan(1);
  });
});

describe("pulses, spoiled tests and other states", () => {
  it("seven pulses by hand return the invented plant", () => {
    const tail = F.sevenMean(3); for (const k of [2, 4, 5, 6]) expect(F.sevenMean(k)).toBeCloseTo(tail, 12);
    F.MEMORY.forEach((m, k) => expect((7 / 8) * (F.sevenMean(k) - tail)).toBeCloseTo(m, 12));
  });
  it("the list agrees with itself in half of the places at every shift, which is what cancels the other moves", () => {
    const s = F.PULSES.sign, N = s.length; for (let k = 1; k < N; k++) expect(s.reduce((q, v, i) => q + v * s[(i + k) % N]!, 0)).toBe(-1);
    for (const k of [7, 8]) expect(F.sevenMean(k)).toBeCloseTo(F.sevenMean(k - 7), 12);
  });
  it("127 pulses return the gain of a small step and of the balances, not that of 5 K, with a quarter of its disturbance", () => {
    expect(F.PULSES.bits).toBe(127); expect(Math.abs(2 * F.PULSES.up - 127)).toBe(1); near(F.PULSES.K, F.localGain(), 0.01); near(F.PULSES.K, F.SIZES[0]!.K, 0.02); expect(F.PULSES.K / F.FIT.K).toBeLessThan(0.9);
    for (const [t, v] of F.REBUILT.filter(([q]) => q > 0 && q <= 900)) expect(Math.abs(v - F.ONE_KELVIN.rise[t / F.ONE_KELVIN.dt]!)).toBeLessThan(0.0035);
    expect(Math.abs(F.PULSES.largest) / F.RISE).toBeLessThan(0.3);
  });
  it("every disturbed test is refused, the cloud holds the quiet test inside and grows with the jumps", () => {
    let last = 0; for (const a of [1, 3, 10] as const) {
      const d = F.spoiled(a).days!, [lo, hi] = F.span(d.theta); expect(d.theta.length).toBe(31); expect(d.refused).toBe(31); expect(lo).toBeLessThan(F.FIT.theta); expect(hi).toBeGreaterThan(F.FIT.theta); expect(hi - lo).toBeGreaterThan(last); last = hi - lo;
      const rel = (v: readonly (number | null)[], at: number): number => { const [p, q] = F.span(v); return (q - p) / at; }; expect(rel(d.K, F.FIT.K)).toBeLessThan(rel(d.tau, F.FIT.tau)); expect(rel(d.tau, F.FIT.tau)).toBeLessThan(rel(d.theta, F.FIT.theta));
    }
    expect(F.spoiled(0).refused).toBeNull(); for (const s of F.SHORT) expect(s.metric).toBeGreaterThan(0.005);
  });
  it("the gain grows with the step and with the state; the same settings swing more when hot and IMC gets faster", () => {
    F.SIZES.slice(1).forEach((s, i) => expect(s.K).toBeGreaterThan(F.SIZES[i]!.K)); expect(F.HOT.fit.K / F.SIZES[0]!.K).toBeGreaterThan(2);
    const { zn, imc } = F.HOT.loops; expect(zn.hot.stats.overshoot).toBeGreaterThan(zn.base.stats.overshoot + 10); expect(zn.hot.stats.decay!).toBeGreaterThan(3 * zn.base.stats.decay!); expect(imc.hot.stats.settles!).toBeLessThan(imc.base.stats.settles! / 2); expect(imc.hot.stats.overshoot).toBeLessThan(0.5);
  });
});

describe("the words, the page and its figures", () => {
  it("the numbers in the running text are declared by the chapter, are the rules' own, or are held above", () => {
    const typed = new Set([...PLANT_TEST_STEPS.map((s) => s.body), PLANT_TEST_OPENING].join(" ").match(/\d+(\.\d+)?/g));
    expect([...typed].sort()).toEqual(["0", "0.01", "0.2", "0.5", "1", "2", "2.5", "3", "4", "5", "6", "9", "10", "12", "30", "31", "35.3", "60", "85.3", "127", "300", "320", "325", "340", "1500", "1942", "1953", "1986", "3000"].sort());
  });
  it("says what each rule was made for, calls none wrong, and names the approximation and the statistics for what they are", () => {
    expect(step(5)).toMatch(/what each one was made for/); expect(count(page, /made for/g)).toBeGreaterThan(1); expect(step(5)).toMatch(/quarter decay/); expect(page).not.toMatch(/(Nichols|Coon|IMC)[^.]{0,40} (is|are) wrong/); expect(step(6)).toMatch(/approximation of a delay/); expect(step(7)).toMatch(/statistics computed for this chapter/);
    expect(PLANT_TEST_LIMITS.map((l) => l.id)).toEqual(["surrogate", "synthetic", "delay", "noise", "statistics"]); expect(BODE_LIMITS.some((l) => /Test and tune/.test(l.body))).toBe(true);
  });
  it("nine sections, nine examples, five problems, seven questions of four options", () => {
    expect(PLANT_TEST_STEPS.length).toBe(9); expect([...page.matchAll(/Example (\d+)\. [A-Z]/g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(count(page, /data-problem=/g)).toBe(5); expect(page).not.toMatch(/NaN|undefined|Infinity/); expect(PLANT_TEST_QUIZ.length).toBe(7);
    for (const q of PLANT_TEST_QUIZ) { expect(new Set(q.options).size).toBe(4); expect(q.options[q.correct]).toBeTruthy(); }
  });
  it("the figures draw every recorded curve and every day", () => {
    for (const r of F.RULES) { const h = html(createElement(LoopFigure, { rule: r })); expect(count(h, /data-rule=/g)).toBe(6); expect(h).not.toMatch(/NaN/); }
    for (const a of F.FEEDS) { const h = html(createElement(SpoiledFigure, { feed: a })); expect(count(h, /data-day=/g)).toBe(a ? 31 : 0); expect(h).not.toMatch(/NaN/); }
    for (const v of F.GUESSES) { const h = html(createElement(GuessFigure, { theta: v })); expect(count(h, /data-guess=/g)).toBe(4); expect(h).not.toMatch(/NaN|undefined/); }
    expect([...page.matchAll(/viewBox="0 0 (\d+)/g)].filter((m) => Number(m[1]) > 300)).toEqual([]);      // letters of 11 units stay at 12 px on a page of 390
    for (const c of [RulerFigure, CrossingsFigure, LagsFigure, AnalyzerTestFigure, AnalyzerLoopFigure, PulsesFigure, StatesFigure]) expect(html(createElement(c))).not.toMatch(/NaN/);
  });
});
