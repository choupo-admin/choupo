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
  gasEmissions.test.ts -- the chapter `gas-emissions` (BACKLOG C206).

  THE DEFECTS THIS WOULD CATCH: a residue of benzene shown as a result when its
  destruction was typed into the run; a value printed for nitrogen oxides that
  only a measurement can give; an oxygen correction that is not the dilution; a
  word of the text (the drip triples in 50 K, an eighth per meter, half in ten
  kelvin) that a new recording contradicts; a cold figure without its warning
  about ice; a level or a read value typed differently from its source.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/gasEmissionsFacts.js";
import { ClockFigure, ColdFigure, FIGURE_IDS, FlameFigure, GASES, GasesFigure, LeanFigure, OxygenFigure, StackFigure, TrainsFigure, WashFigure, WindowFigure } from "../src/ui/methods/GasEmissionsFigures.js";
import { GAS_LIMITS, EMISSION_QUIZ, EMISSION_STEPS } from "../src/ui/methods/gasEmissionsLesson.js";
import { GasEmissionsTool } from "../src/ui/methods/GasEmissionsTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(GasEmissionsTool));
const data = (h: string, attr: string): number[] => [...h.matchAll(new RegExp(`${attr}="([\\d.e+-]+)"`, "g"))].map((m) => Number(m[1]));
const near = (a: number, b: number, rel: number): void => { expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(rel); };

describe("the balances", () => {
  it("carbon and oxygen of every flame, and the volume of the correction", () => {
    for (const r of F.BURN) { near(r.co2, F.PURGE.kmol.CH4! + 6 * F.PURGE.kmol.benzene! + 7 * F.PURGE.kmol.toluene!, 1e-3); near(r.air * 0.21, F.STOICH_O2 * r.ratio, 1e-4); }
    near(F.V_REF / F.V0, 21 / 18, 1e-9);
  });
  it("the correction undoes the dilution: one value from every run of the reactor", () => { const v = F.LEFT.map((r) => F.corrected(r.mg, r.o2)); for (const x of v) near(x, v[0]!, 1e-4); expect(F.corrected(10, 3)).toBe(10); });
  it("the same gram per hour leaves every run, by declaration", () => { expect(F.DESTROYED).toBe(0.9999); for (const r of F.LEFT) near(r.benzene, F.PURGE_BENZENE * (1 - F.DESTROYED), 1e-3); });
  it("what the level asks: 99.945 % at 2.5 times the air, and the declared value would give a fifth of the level", () => {
    expect(F.f(100 * F.mustDestroy(F.burn(2.5).dry), 3)).toBe("99.945"); expect(1 / (1 - F.mustDestroy(F.burn(2.5).dry))).toBeGreaterThan(1750); expect(1 / (1 - F.mustDestroy(F.burn(2.5).dry))).toBeLessThan(1850);
    expect(F.mustDestroy(F.burn(4).dry)).toBeLessThan(F.mustDestroy(F.burn(2.5).dry)); expect(F.mustDestroy(F.burn(2.5).dry)).toBeGreaterThan(F.EPA.fieldPercent / 100); expect(F.mustDestroy(F.burn(2.5).dry)).toBeLessThan(0.9999);
  });
  it("two cases, two demands: a furnace is read at 3 % of oxygen and asks for more than an oxidizer; the declared value meets both", () => {
    near(F.V_REF, 971.6, 1e-4); expect(F.f(100 * F.mustDestroy(F.V_REF), 3)).toBe("99.976"); expect(1 / (1 - F.mustDestroy(F.V_REF))).toBeGreaterThan(3900); expect(1 / (1 - F.mustDestroy(F.V_REF))).toBeLessThan(4300);
    expect(F.mustDestroy(F.V_REF)).toBeLessThan(F.DESTROYED); for (const r of F.LEFT) { expect(F.corrected(r.mg, r.o2)).toBeLessThan(F.LEVELS.benzene[1]); near(1 - r.mg / F.unburned(r.dry), F.DESTROYED, 1e-6); }
    const row = /data-row="purge of the benzene plant"[^>]*>(.*?)<\/tr>/.exec(page)![1]!; expect(row).toContain("furnace"); expect(row).toContain("99.976"); expect(row).not.toContain("99.945");
    for (const n of [3, 9]) expect(EMISSION_STEPS[n - 1]!.body).toContain("99.976"); near(F.FURNACE_AIR_PER_KG, 1.15 / 2.5 * F.AIR_PER_KG, 1e-2);
  });
  it("the carbon of the gas is that of its two solvents", () => { near(F.CARBON_OF.acetone + F.CARBON_OF.isopropanol, F.cold(318).carbon, 1e-4); expect(F.CARBON_OF.isopropanol).toBeGreaterThan(1e4); });
  it("the last problem: hydrogen beside the purge adds a twelfth of gas and changes the demand in the fifth figure", () => {
    near(F.SHARED.h2, F.FLASH.kmol.H2!, 2e-3); near(F.SHARED.n2, (F.SHARED.h2 / 2 + 4 * F.SHARED.acetone) * 79 / 21, 1e-9); near(F.SHARED.dry / F.V_REF, 1.085, 0.01); expect(F.SHARED.need).toBeLessThan(F.mustDestroy(F.V_REF)); expect(F.mustDestroy(F.V_REF) - F.SHARED.need).toBeLessThan(3e-5);
  });
  it("the flame by hand, the oxide by hand", () => { near(F.handFlame(3), F.burn(3).t, 0.005); near(F.NO_BY_HAND.dry, F.NO_AT[0]!.noPpm, 0.03); });
});

describe("the words of the sections", () => {
  it("1: the largest piece of each bar, and pieces that make one kilogram", () => {
    for (const q of GASES) expect(q.parts.reduce((a, p) => a + p.part, 0)).toBeCloseTo(1, 9);
    expect(GASES[1]!.parts[0]!.part).toBeGreaterThan(0.6); expect(GASES[2]!.parts[0]!.part).toBeGreaterThan(0.8); expect(F.PURGE_MG).toBeGreaterThan(1e4); expect(F.FLASH_MG * F.CARBON_SHARE).toBeGreaterThan(1e4 * F.LEVELS.tvoc[1]);
  });
  it("3: more air is colder and larger; the furnace gives about 21 MW and the oxidizer 19", () => {
    for (let i = 1; i < F.BURN.length; i++) { expect(F.BURN[i]!.t).toBeLessThan(F.BURN[i - 1]!.t); expect(F.BURN[i]!.dry).toBeGreaterThan(F.BURN[i - 1]!.dry); }
    expect(F.heat(1.15, 423.15)).toBeGreaterThan(F.heat(2.5, 423.15)); expect(F.f(F.heat(1.15, 423.15) / 1000, 1)).toBe("20.6");
  });
  it("4: a straight line; 95 % returned needs a few per cent of the limit; the vent that needs no help is above the quarter", () => {
    for (const r of F.LEAN) near(r.kW, F.bought(r.g), 0.005); expect(F.selfSustaining()).toBeGreaterThan(F.QUARTER_G); expect(F.selfSustaining(0.7)).toBeLessThan(F.QUARTER_G);
    expect(F.selfSustaining(0.95) / F.LEL_G).toBeGreaterThan(0.025); expect(F.selfSustaining(0.95) / F.LEL_G).toBeLessThan(0.04); expect(F.RICHER).toBeGreaterThan(9); expect(F.RICHER).toBeLessThan(9.5); expect(F.RICHER * F.LEAN[0]!.g).toBeLessThan(F.QUARTER_G);
  });
  it("5: 50 K multiply what one second makes by 4.5 at the cold end and by 2 at the hot end; a gas cooled fast holds twenty times the cold ceiling; at the hot end a second is most of the ceiling; time never passes the ceiling", () => {
    for (const [a, b] of [[1300, 1400], [1400, 1500]] as const) { const by = Math.pow(F.clock(b).s1 / F.clock(a).s1, 50 / (b - a)); expect(by).toBeGreaterThan(2.5); expect(by).toBeLessThan(5); }
    expect(F.f(F.perFifty(1300, 1400), 1)).toBe("4.5"); expect(F.f(F.perFifty(1950, 2125), 0)).toBe("2"); near(F.clock(2125).s1 / F.clock(1300).top, 20, 0.03); expect(EMISSION_STEPS[4]!.body).not.toMatch(/between zero and/);
    const all = Math.pow(F.clock(1800).s1 / F.clock(1300).s1, 50 / 500); expect(all).toBeGreaterThan(2.6); expect(all).toBeLessThan(4);
    for (const r of F.CLOCK) { expect(r.s1).toBeLessThan(r.s10); expect(r.s10).toBeLessThan(1.001 * r.top); } expect(F.clock(2125).s1 / F.clock(2125).top).toBeGreaterThan(0.7); expect(F.clock(1300).s1).toBeLessThan(1e-3);
  });
  it("6: the least oxide at 1225 K with much ammonia left, almost none at 1275, more oxide than at the start above 1400", () => {
    expect(F.BEST.t).toBe(1225); expect(F.BEST.nh3).toBeGreaterThan(100); expect(F.nh3Mg(F.vessel(1275).nh3)).toBeLessThan(F.LEVELS.slip[1]); expect(F.nh3Mg(F.vessel(1250).nh3)).toBeGreaterThan(F.LEVELS.slip[1]);
    expect(F.BOTH.map((r) => r.t)).toEqual([1275, 1300]); expect(F.VESSELS.length).toBe(14); near(F.NOX_PPM, 63.34, 1e-3); expect(F.together(1250)).toBeLessThan(F.together(1275)); expect(EMISSION_STEPS[5]!.body).not.toMatch(/for the sum/);
    expect(F.vessel(1275).nox).toBeGreaterThan(F.BEST.nox); expect(F.vessel(1500).nox).toBeGreaterThan(F.NOX_IN); near(F.vessel(1100).nox, F.NOX_IN, 0.02); expect(F.VESSELS.every((r) => r.t >= 1100)).toBe(true);
  });
  it("7: ten kelvin take about half of what is left, pressure divides, the level lies at the freezing point", () => {
    const h = Math.pow(F.cold(193).carbon / F.cold(253).carbon, 1 / 6); expect(h).toBeGreaterThan(0.38); expect(h).toBeLessThan(0.55);
    near(F.cold(253).carbon / F.cold(253, 10).carbon, 10 / 2.6345, 0.05); expect(F.reaches(F.LEVELS.tvoc[1])).toBeLessThan(F.FREEZE + 1); expect(F.reaches(F.LEVELS.tvoc[1], 10)).toBeGreaterThan(F.FREEZE);
    expect(F.cold(253).xAcetone / F.cold(253).xWater).toBeGreaterThan(6); expect(F.cold(253).xAcetone / F.cold(253).xWater).toBeLessThan(8);
    for (const r of F.coldLine(2.6345)) if (r.t < 273.5) expect(F.nearIce(r)).toBeLessThan(1); expect(F.nearIce(F.cold(183))).toBeGreaterThan(0.9);
  });
  it("8: each meter leaves between a seventh and an eighth; 4 m are not enough and 5 m are", () => {
    for (const h of [2, 3, 4, 5]) { expect(F.perMeter(h)).toBeGreaterThan(6.9); expect(F.perMeter(h)).toBeLessThan(8.4); } expect(F.wash(4).mg).toBeGreaterThan(F.LEVELS.nh3[1]); expect(F.wash(5).mg).toBeLessThan(F.LEVELS.nh3[0]); expect(F.wash(4, 200).mg).toBeLessThan(F.wash(4).mg);
    expect(F.f(F.wash(4).liquidKg / 1000, 1)).toBe("2.2");
  });
  it("9: the filter lets twice the level through", () => { expect(F.DUST.baghouse.out / F.LEVELS.dust[1]).toBeGreaterThan(1.8); expect(F.DUST.baghouse.out / F.LEVELS.dust[1]).toBeLessThan(2.2); expect(F.DUST_NEEDED).toBeGreaterThan(F.DUST.baghouse.efficiency); });
});

describe("what is declared, bounded or read says so", () => {
  it("every residue of benzene stands beside the declaration", () => {
    for (const [, near] of page.replace(/<[^>]+>/g, " ").matchAll(/(.{0,260}0\.1(?:81|11)\d* .{0,200})/g)) expect(near).toMatch(/declared|declaration/i);
    const fig = html(createElement(OxygenFigure, { ratio: 2.5 })); expect(fig).toMatch(/BY DECLARATION/); expect(fig).toMatch(/99\.99 % destroyed, declared/); expect(EMISSION_QUIZ[0]!.feedback).toMatch(/by declaration/); expect(GAS_LIMITS[0]!.title).toMatch(/declared/);
  });
  it("the decision table gives no value for nitrogen oxides", () => {
    const row = /data-row="the same, nitrogen oxides"[^>]*>(.*?)<\/tr>/.exec(page)![1]!.replace(/<[^>]+>/g, " "); expect(row).toContain("not known here"); expect(row).not.toMatch(/\d/);
    expect(html(createElement(TrainsFigure)).replace(/<figcaption.*?<\/figcaption>/, "").match(/nitrogen oxides<\/text>/)).toBeTruthy(); expect(html(createElement(ClockFigure))).toMatch(/Neither line is the emission of a burner/);
  });
  it("the cold figure warns of ice in the drawing and in its caption", () => { const h = html(createElement(ColdFigure)); expect(h).toMatch(/ice possible/); expect(h).toMatch(/WATER FREEZES AT 273 K/); });
  it("levels and read values are the ones read", () => {
    expect(F.LEVELS).toMatchObject({ benzene: [0.5, 1], tvoc: [1, 20], dust: [1, 5], nh3: [2, 10], slip: [0.5, 8], noxOxidizer: [5, 130], windowC: [800, 1000] }); expect(F.LEL).toBe(2.5); expect([F.EPA.benzeneF, F.EPA.fieldF, F.EPA.fieldS, F.EPA.fieldPercent]).toEqual([1350, 1600, 0.75, 98]); expect(F.G_NO).toBeCloseTo(77.8, 1);
  });
});

describe("the page and its figures", () => {
  it("nine sections, eleven examples in order, five problems, ten figures", () => {
    expect(EMISSION_STEPS.length).toBe(9); expect([...page.matchAll(/>Example (\d+)\. /g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(5); expect(page).toContain("A last problem, with no formula given"); expect(page).not.toMatch(/NaN|undefined|Infinity/); expect(FIGURE_IDS.length).toBe(10); expect([...page.matchAll(/data-figure="([^"]+)"/g)].map((m) => m[1])).toEqual([...FIGURE_IDS]);
  });
  it("four distinct options per question, right answers in all four places", () => { for (const q of EMISSION_QUIZ) expect(new Set(q.options).size).toBe(4); expect(EMISSION_QUIZ.length).toBe(7); expect(new Set(EMISSION_QUIZ.map((q) => q.correct)).size).toBe(4); });
  it("bars and lines are the rows", () => { expect(data(html(createElement(GasesFigure)), "data-part")).toEqual(GASES.flatMap((q) => q.parts.map((p) => p.part))); expect(data(html(createElement(LeanFigure)), "data-zero")).toEqual([0, 0.7, 0.95].map((r) => F.selfSustaining(r))); });
  it("every recorded run can be chosen", () => {
    for (const r of [1.2, ...F.BURN.map((b) => b.ratio)]) for (const narrow of [false, true]) for (const n of [OxygenFigure, StackFigure, FlameFigure]) expect(html(createElement(n as typeof OxygenFigure, { ratio: r, narrow }))).not.toMatch(/NaN|Infinity|undefined/);
    for (const r of F.VESSELS) for (const narrow of [false, true]) expect(html(createElement(WindowFigure, { t: r.t, narrow }))).not.toMatch(/NaN|undefined/);
  });
  it("on a narrow page every drawing is 300 units wide, so 11 units are 12 px on 336", () => {
    for (const n of [GasesFigure, LeanFigure, ClockFigure, ColdFigure, WashFigure, TrainsFigure]) { const h = html(createElement(n, { narrow: true })); expect(h).toMatch(/viewBox="0 0 300 /); expect(h).not.toMatch(/viewBox="0 0 430 |NaN|undefined/); }
    for (const n of [OxygenFigure, StackFigure, FlameFigure]) expect(html(createElement(n as typeof OxygenFigure, { ratio: 2.5, narrow: true }))).not.toMatch(/viewBox="0 0 430 /); expect(html(createElement(WindowFigure, { t: 1275, narrow: true }))).toMatch(/viewBox="0 0 300 /);
  });
  it("the three bars of the stack hold the same benzene over three volumes, and the two demands", () => {
    for (const r of F.LEFT) { const h = html(createElement(StackFigure, { ratio: r.ratio })); expect(data(h, "data-gas")).toEqual([r.wet, r.dry, F.V_REF]); expect(h).toContain(`for an oxidizer: destroy ${F.f(100 * F.mustDestroy(r.dry), 3)} %`); expect(h).toContain("for a furnace: destroy 99.976 %"); expect(h).toMatch(/BY DECLARATION/); }
  });
  it("both limits are in the figure of the window", () => { expect(data(html(createElement(WindowFigure, { t: 1275 })), "data-limit")).toEqual([F.NOX_PPM, F.SLIP_PPM]); expect(html(createElement(WindowFigure, { t: 1275 }))).toMatch(/data-both="1275 1300"/); });
});
