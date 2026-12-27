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
  absorptionChiller.test.ts -- the chapter `absorption-chiller` (BACKLOG C1061).

  THE DEFECTS THIS WOULD CATCH: a balance of salt, mass or energy that a new
  recording no longer closes; a word of the text (which loss is largest, which
  wall comes first, what the exchanger leaves unchanged, that crystals are no
  danger of the exchanger at 90 degC) that a new recording contradicts; a number
  typed in the text that is not the run's; a figure drawn from something else
  than the rows.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/absorptionChillerFacts.js";
import { ExchangerFigure, FIGURE_IDS, LAST_STEP, LoopFigure, LossesFigure, MACHINE_STEPS, MachineFigure, STATES, SaltFigure, VaporPressureFigure, WallsFigure } from "../src/ui/methods/AbsorptionChillerFigures.js";
import { CHILLER_LIMITS, CHILLER_OPENING, CHILLER_QUIZ, CHILLER_STEPS } from "../src/ui/methods/absorptionChillerLesson.js";
import { AbsorptionChillerTool } from "../src/ui/methods/AbsorptionChillerTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const all: F.Machine[] = [F.BASE, ...F.GENERATOR, ...F.EXCHANGER];
const step = (n: number): string => { const s = CHILLER_STEPS.find((q) => q.n === n)!; return `${s.body} ${s.note ?? ""}`; };
const page = html(createElement(AbsorptionChillerTool));
const data = (h: string, attr: string): number[] => [...h.matchAll(new RegExp(`${attr}="([\\d.]+)"`, "g"))].map((m) => Number(m[1]));

describe("the balances of every recorded machine", () => {
  it("energy: the four heats and the pump close within 0.05 kW", () => { for (const r of all) expect(Math.abs(F.firstLaw(r))).toBeLessThan(0.05); });
  it("salt: the vapor of the run is the one the two mass fractions give", () => { for (const r of all) expect(F.vaporFromSalt(r)).toBeCloseTo(r.vapor, 4); });
  it("salt and mass around the loop, stream by stream", () => {
    const salt = (id: string): number => F.stream(id).flow * F.stream(id).w;
    for (const id of ["weakHP", "weakWarm", "strongHot", "strongCool", "strongLP"]) expect(salt(id)).toBeCloseTo(salt("weakLP"), 5);
    expect(F.stream("strongHot").flow + F.stream("vapourHP").flow).toBeCloseTo(F.stream("weakWarm").flow, 6);
    for (const id of ["liquidHP", "twoPhaseLP", "vapourLP"]) expect(F.stream(id).flow).toBeCloseTo(F.stream("vapourHP").flow, 6);
  });
  it("the exchanger's duty follows from the enthalpies of the weak solution, a second route", () => {
    expect(Math.abs(F.POINTS.weakOut.h - F.POINTS.weakIn.h - F.BASE.Qx)).toBeLessThan(0.2);
  });
  it("entropy: cold delivered plus cold lost is the cold of the reversible machine", () => {
    expect(Math.abs(F.BASE.Qe + F.LOSSES.reduce((s, l) => s + l.coldLost, 0) - F.REVERSIBLE_COLD)).toBeLessThan(0.1);
  });
});

describe("the words of the sections", () => {
  it("1: the solution at 40 degC pulls harder than water at 5 degC, and only just", () => {
    expect(F.POINTS.weakIn.p).toBeLessThan(F.P_LOW); expect(F.POINTS.weakIn.p / F.P_LOW).toBeGreaterThan(0.95);
    expect(F.boilsAt("low", F.W_WEAK)).toBeGreaterThan(40); expect(F.boilsAt("low", F.W_WEAK)).toBeLessThan(41);
    expect(F.SOLUTION.waterLikeWeak).toBeLessThan(F.T_EVAP);
  });
  it("2: the pressures are those of water at 40 and 5 degC, a small part of an atmosphere", () => { expect(F.P_HIGH).toBeLessThan(10); expect(Math.abs(F.T_COND - 40)).toBeLessThan(0.05); expect(Math.abs(F.T_EVAP - 5)).toBeLessThan(0.05); });
  it("4: below one, below the bound, a bound above one, and more than twice the cold to the cooling water", () => {
    for (const r of all) expect(F.heatRatio(r)).toBeLessThan(1);
    for (const r of F.GENERATOR) expect(F.heatRatio(r)).toBeLessThan(F.carnotBound(r.tGen));
    expect(F.carnotBound(F.T_GEN)).toBeGreaterThan(1); expect(F.rejected(F.BASE)).toBeGreaterThan(2);
    expect(F.BASE.W / 1000 / F.BASE.Qg).toBeLessThan(1e-4);
  });
  it("5: the cold and the sum of the two generator heats do not move; the slope and the surface grow", () => {
    for (const r of F.EXCHANGER) { expect(Math.abs(r.Qe - F.BASE.Qe)).toBeLessThan(0.05); expect(Math.abs(F.heatWithoutExchanger(r) - F.heatWithoutExchanger(F.BASE))).toBeLessThan(0.05); }
    const z = F.EXCHANGER.map(F.heatRatio), d = z.slice(1).map((v, i) => v - z[i]!), ua = F.EXCHANGER.map((r) => F.exchangerEnds(r, 90).UA);
    for (let i = 1; i < d.length; i++) expect(d[i]!).toBeGreaterThan(d[i - 1]!);
    expect(ua[7]! / ua[6]!).toBeGreaterThan(1.9); expect(ua[6]! / ua[5]!).toBeLessThan(1.8);
    expect(d[6]! / d[5]!).toBeLessThan(1.25);
  });
  it("6: the first wall lies between 80 and 81 degC and the second between 98 and 99", () => {
    expect(F.T_FIRST_VAPOR).toBeGreaterThan(80); expect(F.T_FIRST_VAPOR).toBeLessThan(81);
    expect([F.STOPS.cold.tGen, F.STOPS.hot.tGen]).toEqual([80, 99]); expect(F.STOPS.hot.words).toMatch(/crystalli[sz]ation line/);
    for (let i = 1; i < F.GENERATOR.length; i++) { expect(F.GENERATOR[i]!.Qe).toBeGreaterThan(F.GENERATOR[i - 1]!.Qe); expect(F.margin(F.GENERATOR[i]!)).toBeLessThan(F.margin(F.GENERATOR[i - 1]!) + 1e-6); }
    expect(F.atGen(98).marginCool).toBeLessThan(6);
  });
  it("6: behind the valve the liquid of the shipped case is colder, stronger and nearer to the line", () => {
    expect(F.BASE.tValve).toBeLessThan(F.BASE.tCool); expect(F.BASE.wValve).toBeGreaterThan(F.BASE.wStrong); expect(F.BASE.marginValve).toBeLessThan(F.BASE.marginCool);
  });
  it("6: at 90 degC the exchanger cannot reach the line, and crossing comes before it", () => {
    expect(F.crystallizesAt(F.BASE.wStrong)).toBeLessThan(F.T_ABS); expect(F.CROSSED.tCool).toBeLessThan(F.T_ABS); expect(F.atEff(0.8).tCool).toBeGreaterThan(F.T_ABS); expect(F.atEff(0.8).tWarm).toBeLessThan(F.T_FIRST_VAPOR);
    expect(F.T_ABS + F.CROSSED.eff * (F.T_GEN - F.T_ABS)).toBeGreaterThan(F.T_FIRST_VAPOR);
  });
  it("6: the page's reading of the line is the engine's", () => { for (const r of F.GENERATOR) expect(Math.abs(r.tCool - F.crystallizesAt(r.wStrong) - r.marginCool)).toBeLessThan(0.05); });
  it("7: absorber, exchanger, generator, in that order, make almost everything", () => {
    expect(F.LOSSES.map((l) => l.made)).toEqual([...F.LOSSES.map((l) => l.made)].sort((a, b) => b - a));
    expect(F.LOSSES.slice(0, 3).map((l) => l.id)).toEqual(["absorber", "exchanger", "generator"]);
    expect(F.LOSSES.slice(0, 3).reduce((s, l) => s + l.made, 0) / F.ENTROPY_MADE).toBeGreaterThan(0.85); for (const l of F.LOSSES) expect(l.made).toBeGreaterThan(0);
  });
  it("8: cold grows along a nearly straight line, the heat ratio levels off, a stopped machine needs dilution", () => {
    const at = F.atGen, slope = (a: number, b: number): number => (at(b).Qe - at(a).Qe) / (b - a), gain = (a: number, b: number): number => F.heatRatio(at(b)) - F.heatRatio(at(a));
    expect(slope(93, 98) / slope(83, 88)).toBeGreaterThan(0.7); expect(gain(93, 98) / gain(83, 88)).toBeLessThan(0.2);
    expect(F.crystallizesAt(F.BASE.wStrong)).toBeGreaterThan(20); expect(F.crystallizesAt(F.W_WEAK)).toBeLessThan(20); expect(F.T_GEN - F.T_FIRST_VAPOR).toBeGreaterThan(9);
  });
});

describe("the valve and the last problem", () => {
  it("the flashed part takes what the water gives by cooling: 4.19 kJ/(kg K), liquid water", () => {
    const a = F.stream("liquidHP"), b = F.stream("twoPhaseLP"); expect(F.LATENT_COLD).toBeCloseTo(F.BASE.Qe / b.flow / (1 - b.vf), 6); expect(F.LATENT_COLD).toBeGreaterThan(2480); expect(F.LATENT_COLD).toBeLessThan(2500);
    expect(F.FLASH_HEAT / (a.t - b.t)).toBeGreaterThan(4.17); expect(F.FLASH_HEAT / (a.t - b.t)).toBeLessThan(4.21);
  });
  it("the last problem by hand", () => {
    const z = F.LAST; expect(z.cold).toBeCloseTo(500 * 160.0084 / 225.8318, 3); expect(z.leastFlow).toBeCloseTo(500 / 21, 6); expect(z.flow).toBeCloseTo(500 / 12.6, 6); expect(z.UA).toBeCloseTo(500 * Math.log(2.5) / 3, 6);
    expect(z.smallFlow).toBeCloseTo(500 / 294, 6); expect(z.usable).toBeCloseTo(z.smallFlow * 4.2 * 5, 6); expect(z.usableCold).toBeCloseTo(z.usable * 160.0084 / 225.8318, 6); expect(z.coolerGain).toBeCloseTo(2 * F.heatRatio(F.atGen(85)) / F.heatRatio(F.BASE), 9);
    expect(z.exchangerUA).toBeLessThan(z.UA / 15); expect(page).toContain("A last problem, with no formula given.");
  });
});

describe("the numbers typed in the text are the case's", () => {
  it("the specified temperatures and the weak mass fraction", () => {
    expect(F.W_WEAK).toBe(0.579); expect(F.stream("weakLP").t).toBeCloseTo(40, 6); expect(F.stream("strongHot").t).toBeCloseTo(90, 6); expect(F.stream("weakWarm").t).toBeCloseTo(70, 6);
    // 25, 92, 4.2 and 1 of the last problem are assumptions, named there and not here.
    const typed = new Set([...CHILLER_STEPS.map((s) => s.body), CHILLER_OPENING].join(" ").match(/\d+(\.\d+)?/g));
    expect([...typed].sort()).toEqual(["0.6", "0.7", "0.8", "1", "10", "4", "40", "5", "6", "7", "90", "95"]);
  });
  it("the note of section 7 quotes both bases", () => { expect(step(7)).toContain(F.g(F.REPORT_ABSORBER)); expect(F.REPORT_ABSORBER).toBeGreaterThan(5 * F.loss("absorber").made); });
  it("the limits say what the case is, and the quoted ratio is no validation", () => { expect(CHILLER_LIMITS[0]!.body).toMatch(/no published machine/); expect(CHILLER_LIMITS[0]!.body).toMatch(/nothing in the chapter is validated/); });
  it("four distinct options per question, one of them correct", () => { for (const q of CHILLER_QUIZ) { expect(new Set(q.options).size).toBe(4); expect(q.options[q.correct]).toBeTruthy(); } expect(CHILLER_QUIZ.length).toBe(7); });
});

describe("the page and its figures", () => {
  it("eight sections with one example each, five problems, seven kinds of figure", () => {
    expect(CHILLER_STEPS.length).toBe(8); expect([...page.matchAll(/Example (\d)\./g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(5); for (const id of FIGURE_IDS) expect(page).toContain(`data-figure="${id}"`); expect(FIGURE_IDS.length).toBe(7); expect(page).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("the vapor-pressure figure prints both pressures and enlarges the step between them", () => {
    const h = html(createElement(VaporPressureFigure)); expect(h).not.toMatch(/NaN|undefined/); expect(h).toContain("data-zoom");
    expect(h).toContain(`water at 5 °C: ${F.f(F.P_LOW, 3)} kPa`); expect(h).toContain(`solution at 40 °C: ${F.f(F.POINTS.weakIn.p, 3)} kPa`); expect(F.f(F.P_LOW, 3)).not.toBe(F.f(F.POINTS.weakIn.p, 3));
  });
  it("the drawing grows: one state, then five, seven and ten, at the same places and with nothing drawn too early", () => {
    const at = (h: string): Map<string, string> => new Map([...h.matchAll(/data-state="(\d+)"><circle cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => [m[1]!, `${m[2]},${m[3]}`]));
    const steps = MACHINE_STEPS.map((m) => html(createElement(MachineFigure, { step: m.n }))), last = at(steps[3]!);
    expect(MACHINE_STEPS.map((m) => m.n)).toEqual([1, 2, 3, 4]); expect(LAST_STEP).toBe(4); expect(steps.map((h) => at(h).size)).toEqual([1, 5, 7, 10]);
    for (const h of steps) { expect(h).not.toMatch(/NaN|undefined/); for (const [n, p] of at(h)) expect(last.get(n)).toBe(p); }
    expect(steps.map((h) => h.includes("generator<"))).toEqual([false, true, true, true]); expect(steps.map((h) => h.includes(`${F.f(F.P_HIGH, 2)} kPa<`))).toEqual([false, false, true, true]);
    expect(steps.map((h) => h.includes("exchanger<"))).toEqual([false, false, false, true]);
  });
  it("without the exchanger the drawing shows the heats of the first law, and the balance still closes", () => {
    const two = html(createElement(MachineFigure, { step: 2 })), out = F.BASE.Qa + F.BASE.Qx; expect(two).toContain(`${F.f(F.heatWithoutExchanger(F.BASE))} kW`); expect(two).toContain(`${F.f(out)} kW`);
    expect(Math.abs(F.heatWithoutExchanger(F.BASE) + F.BASE.Qe - out - F.BASE.Qc)).toBeLessThan(0.05);
  });
  it("a chosen state lights its own pipe, in every step that draws it", () => {
    for (const m of MACHINE_STEPS) for (const s of STATES.filter((q) => q.from <= m.n)) {
      const h = html(createElement(MachineFigure, { step: m.n, active: s.n, onPick: () => undefined })), lit = [...h.matchAll(/data-pipe="(\d+)" data-lit=""/g)].map((q) => Number(q[1]));
      expect(lit).toEqual([s.n]); expect(h).toContain(`aria-label="State ${s.n}: ${s.name}"`); expect((h.match(/tabindex="0"/gi) ?? []).length).toBe(STATES.filter((q) => q.from <= m.n).length);
    }
  });
  it("the page without a script shows the last step, with all ten states and rows", () => {
    expect(page).toContain('data-machine-step="4"'); expect((page.match(/data-state="/g) ?? []).length).toBe(10); expect((page.match(/<button[^>]*aria-label="State \d+:/g) ?? []).length).toBe(10);
  });
  it("one line above each of the two controls says what is fixed, what moves and what is computed", () => { expect((page.match(/data-held=""/g) ?? []).length).toBe(2); expect((page.match(/<b>Computed:<\/b>/g) ?? []).length).toBe(2); });
  it("the machine shows the ten states of the case", () => { expect((html(createElement(MachineFigure)).match(/data-state=/g) ?? []).length).toBe(10); expect(new Set(STATES.map((s) => s.id)).size).toBe(F.STREAMS.length); });
  it("the salt bars and the bar of the cold are the balances", () => {
    const h = html(createElement(SaltFigure)), salt = data(h, "data-salt"), water = data(h, "data-water"); expect(salt[0]).toBe(salt[1]); expect(water[0]! - water[1]!).toBeCloseTo(water[2]!, 5);
    expect(Math.abs(data(html(createElement(LossesFigure)), "data-kw").reduce((s, v) => s + v, 0) - F.REVERSIBLE_COLD)).toBeLessThan(0.1);
  });
  it("every recorded row can be drawn", () => {
    for (const r of F.EXCHANGER) expect(html(createElement(ExchangerFigure, { eff: r.eff }))).not.toMatch(/NaN/);
    for (const r of F.GENERATOR) { expect(html(createElement(LoopFigure, { tGen: r.tGen }))).not.toMatch(/NaN/); expect(html(createElement(WallsFigure, { tGen: r.tGen }))).not.toMatch(/NaN/); }
  });
});
