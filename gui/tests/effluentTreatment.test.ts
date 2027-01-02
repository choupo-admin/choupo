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
  effluentTreatment.test.ts -- the chapter `effluent-treatment` (BACKLOG C206).

  THE DEFECTS THIS WOULD CATCH: a basin whose oxygen demand no longer closes or
  that leaves the hand formula; a word of the text (gases are more than half of
  the streams, the dots lie lower, the outlet does not follow the feed, old
  sludge burns more) that a new recording contradicts; a number typed in the text
  that is not the run's or the source's; steam for the aniline water counted
  without the condensate that returns; a figure drawn from something else.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/effluentTreatmentFacts.js";
import { AgeFigure, BarsFigure, CalciumFigure, FIGURE_IDS, PathFigure, PhFigure, StreamsFigure, StripFigure, plantName } from "../src/ui/methods/EffluentTreatmentFigures.js";
import { EFFLUENT_LIMITS, EFFLUENT_OPENING, EFFLUENT_QUIZ, EFFLUENT_STEPS } from "../src/ui/methods/effluentTreatmentLesson.js";
import { EffluentTreatmentTool } from "../src/ui/methods/EffluentTreatmentTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const step = (n: number): string => EFFLUENT_STEPS.find((q) => q.n === n)!.body;
const page = html(createElement(EffluentTreatmentTool));
const data = (h: string, attr: string): number[] => [...h.matchAll(new RegExp(`${attr}="([\\d.e+-]+)"`, "g"))].map((m) => Number(m[1]));

describe("the balances", () => {
  it("oxygen demand closes in every basin within 1 part in 10 000", () => { for (const r of [...F.BASIN, ...F.STRENGTH]) expect(Math.abs(F.closes(r))).toBeLessThan(1e-4 * F.arrives(r)); });
  it("calcium in is calcium dissolved plus calcium in the solid", () => { expect(F.CALCITE.dissolved + F.CALCITE.solid).toBeCloseTo(F.CALCITE.in, 7); expect(F.CALCIUM.removed).toBeGreaterThan(0.5); expect(F.CALCIUM.removed).toBeLessThan(0.65); });
  it("the thickener's liquid leaves by its two exits", () => { expect(F.THICKENER.overflow + F.THICKENER.underLiquid).toBeCloseTo(F.THICKENER.liquid, 3); expect(F.THICKENER.under / F.THICKENER.rhoS).toBeLessThan(0.5); });
  it("the combustion equations conserve mass", () => {
    const M = { C: 12.011, H: 1.008, N: 14.007, O: 15.999 }, w = 2 * M.H + M.O, c = M.C + 2 * M.O, a = M.N + 3 * M.H;
    expect(6 * M.C + 7 * M.H + M.N + 14 * M.O).toBeCloseTo(6 * c + 2 * w + a, 6); expect(5 * M.C + 7 * M.H + M.N + 12 * M.O).toBeCloseTo(5 * c + 2 * w + a, 6); expect(3 * M.C + 8 * M.H + 10 * M.O).toBeCloseTo(3 * c + 4 * w, 6);
    expect(F.PRODUCT.mwAniline).toBeCloseTo(6 * M.C + 7 * M.H + M.N, 1); expect(F.M_PROPANOL).toBeCloseTo(3 * M.C + 8 * M.H + M.O, 1); expect(F.M_CELLS).toBeCloseTo(5 * M.C + 7 * M.H + M.N + 2 * M.O, 1); expect(F.M_NAOH + F.M_HCL).toBeCloseTo(58.44 + w, 1);
  });
  it("aniline around the stripper: the steam returns as liquid, and what comes back and what is lost make the feed", () => {
    const s = F.STEAM; expect(F.STILL.kBoil * s.V / s.L).toBeCloseTo(F.S_STEAM, 9); expect(s.back + s.lost).toBeCloseTo(F.W_ANILINE.organic, 9); expect(s.m3).toBeGreaterThan(1.5 * F.W_ANILINE.m3);
    expect(s.condensate).toBeGreaterThan(1.5 * s.sat);                                                 // two layers form
    const top = 0.99 * F.STILL.x * s.L * F.PRODUCT.mwAniline, asked = s.back + s.kg * s.sat / (1 - s.sat); expect(Math.abs(top / asked - 1)).toBeLessThan(0.03);  // the same aniline by the tower's own balance
    expect(F.PATH.load).toBeCloseTo(F.PATH.cod * s.m3 / 1000, 1);
  });
});

describe("the words of the sections", () => {
  it("1: eleven streams of nine plants, six of them gases, three waters of percent strength", () => {
    expect(F.STREAMS.length).toBe(11); expect(new Set(F.STREAMS.map((r) => r.case)).size).toBe(9); expect(F.STREAMS.filter((r) => r.family === "gas").length).toBe(6);
    const waters = F.STREAMS.filter((r) => r.family === "water"); expect(waters.length).toBe(3); for (const r of waters) expect(r.unwanted / r.kg).toBeGreaterThan(0.03); for (const r of F.STREAMS) expect(plantName(r)).toBeTruthy();
    expect(F.ANILINE.kg).toBeGreaterThan(4950); expect(F.ANILINE.kg).toBeLessThan(5100); expect(F.f(100 * F.ANILINE.unwanted / F.ANILINE.kg, 0)).toBe("4"); expect(F.ANILINE.t - 273.15).toBeCloseTo(40, 0);
  });
  it("2: 80 % for sewage, three nines for the plants' waters; 90 % is not enough", () => {
    expect(F.needed(500, 100)).toBeCloseTo(0.8, 9); for (const w of [F.W_ANILINE, F.W_ACETONE]) { expect(F.needed(w.cod, 100)).toBeGreaterThan(0.9985); expect(F.needed(w.cod, 100)).toBeLessThan(0.9995); }
    expect(F.W_ANILINE.cod * 0.1).toBeGreaterThan(F.LIMITS.codExtended); expect(F.perYear(F.W_ANILINE.load)).toBeGreaterThan(100 * F.LIMITS.codLoad);
  });
  it("3: one loaf in sixty", () => { expect(F.PRODUCT.kg / F.W_ANILINE.organic).toBeGreaterThan(58); expect(F.PRODUCT.kg / F.W_ANILINE.organic).toBeLessThan(64); });
  it("4: 56 kJ/mol, a fraction of a degree, a window below a thousandth, a buffered middle", () => {
    expect(F.f(F.HEAT, 0)).toBe("56"); expect(F.WARMING).toBeLessThan(0.5); expect(F.doseGap(6) + F.doseGap(9)).toBeLessThan(1e-3);
    for (const [d, sign] of [[0.99, -1], [0.999, -1], [1.001, 1], [1.01, 1]] as const) {                 // the runs against the hand rule: free acid or base over the salt
      expect(Math.abs(Math.abs(d - 1) - F.doseGap(F.doseRow("strong", d).pH)) / Math.abs(d - 1)).toBeLessThan(0.2); expect(Math.sign(F.doseRow("strong", d).pH - 7)).toBe(sign); }
    expect(F.doseRow("mixed", 0.9).pH - F.doseRow("strong", 0.9).pH).toBeGreaterThan(2); expect(F.doseRow("mixed", 0.99).pH).toBeGreaterThan(6); expect(F.doseRow("mixed", 1).pH).toBeLessThan(9);
    expect(F.doseRow("strong", 1).pH).toBeGreaterThan(6); expect(F.doseRow("strong", 0.999).pH).toBeLessThan(6); expect(F.doseRow("strong", 1.001).pH).toBeGreaterThan(9);
  });
  it("5: the dots lie below the line, the water cools, below a factor of one the factor is the ceiling", () => {
    for (const r of F.STRIP) { expect(F.removed(r)).toBeLessThan(1 - F.kremserLeft(F.factor(r.gas), r.stages) + 0.005); expect(r.tOut).toBeLessThan(330); if (F.factor(r.gas) < 1) expect(F.removed(r)).toBeLessThan(F.factor(r.gas)); }
    const q = F.heatOfDesorption(F.strip(100, 6)) * 3.6 / (F.NH3_IN - F.strip(100, 6).left); expect(q).toBeGreaterThan(30); expect(q).toBeLessThan(38);
    expect(F.EVAPORATION.kW).toBeGreaterThan(2 * F.heatOfDesorption(F.strip(100, 6))); expect(F.EVAPORATION.water).toBeGreaterThan(8); expect(F.EVAPORATION.water).toBeLessThan(11);
    expect(F.STILL.kBoil / F.STILL.kCold).toBeGreaterThan(9.5); expect(F.STILL.kBoil / F.STILL.kCold).toBeLessThan(11);
    expect(F.kremserLeft(F.S_STEAM, F.kremserStages(F.S_STEAM, 0.01))).toBeCloseTo(0.01, 9);
  });
  it("7: every run is the hand formula, the feed drops out, washout stands between 0.2 and 0.3 days", () => {
    for (const r of F.BASIN.slice(1)) { expect(Math.abs(r.S / F.leftAt(r.age) - 1)).toBeLessThan(1e-4); expect(Math.abs(r.X / F.biomassAt(r.age) - 1)).toBeLessThan(1e-4); }
    for (const r of F.STRENGTH) expect(Math.abs(r.S / F.leftAt(5) - 1)).toBeLessThan(1e-4);
    expect(F.BASIN[0]!.X).toBe(0); expect(F.BASIN[0]!.S).toBeCloseTo(F.FEED, 2); expect(F.T_WASHOUT).toBeGreaterThan(0.2); expect(F.T_WASHOUT).toBeLessThan(0.3);
    expect(F.halving(0.2)).toBeLessThan(F.doubling(F.FEED)); expect(F.halving(0.3)).toBeGreaterThan(F.doubling(F.FEED)); expect(F.leftAt(F.T_WASHOUT)).toBeCloseTo(F.FEED, 6);
    expect(F.X_HELD).toBeGreaterThan(1500); expect(F.X_HELD).toBeLessThan(3000);
  });
  it("8: with age the oxygen grows without end; from one day on the sludge shrinks; solids weigh more than what is dissolved", () => {
    for (let i = 1; i < F.BASIN.length; i++) expect(F.BASIN[i]!.oxygen).toBeGreaterThan(F.BASIN[i - 1]!.oxygen);
    for (const [a, b] of [[1, 2], [2, 5], [5, 10], [10, 20]] as const) expect(F.basin(b).sludge).toBeLessThan(F.basin(a).sludge);
    for (const a of [0.3, 0.4, 0.5, 1]) expect(F.basin(a).sludge).toBeGreaterThan(F.basin(a).oxygen); expect(F.PATH.solids).toBeGreaterThan(5 * F.basin(5).S);
  });
  it("9: the route ends below the limit, and the culture would not bear the raw water", () => {
    expect(F.PATH.S + F.PATH.solids).toBeLessThan(F.LIMITS.codHigh); expect(F.PATH.aniline).toBeLessThan(F.CULTURE); expect(F.PATH.aniline).toBeGreaterThan(0.7 * F.CULTURE); expect(F.RAW.aniline).toBeGreaterThan(50 * F.CULTURE);
  });
});

describe("the numbers typed in the text", () => {
  it("are specifications, limits and quoted values", () => {
    const typed = new Set([...EFFLUENT_STEPS.map((s) => s.body), EFFLUENT_OPENING].join(" ").replace(/\{@[^|}]*\|/g, "").match(/\d[\d\u202f]*(\.\d+)?/g));
    const computed = [F.k(F.W_ANILINE.cod, 2), F.f(F.W_ANILINE.load, 0), F.f(100 * F.needed(F.W_ANILINE.cod, 100), 1), F.k(F.DILUTION, 2), F.f(F.W_ANILINE.organic, 0), F.f(100 * F.W_ANILINE.organic / F.PRODUCT.kg, 1), F.f(F.COLD_GAS, 1), F.f(F.doubling(F.FEED), 1), F.f(F.halving(0.2), 1), F.f(F.halving(0.3), 1),
      F.k(1e3 * F.W_ANILINE.organic / F.W_ANILINE.m3, 1), F.g(F.PATH.aniline, 2), F.f(F.PATH.load, 1), F.f(F.PATH.oxygen, 1), F.f(F.PATH.vss, 1), F.g(F.W_ANILINE.load / F.PATH.load, 1)];
    for (const c of computed) typed.delete(c);
    expect([...typed].sort()).toEqual(["0.2", "0.3", "1.42", "1.5", "2", "3", "4", "40", "5", "500", "56", "80", "9", "100"].sort());
    expect(step(7)).toContain(`${F.CULTURE} mg/L`); expect(F.DECK.oxygenPerVss).toBe(1.42);
  });
  it("the decision's numbers are the ones read, and the growth values the deck's", () => {
    expect(F.LIMITS).toEqual({ codLow: 30, codHigh: 100, codExtended: 300, codLoad: 10, tssLow: 5, tssHigh: 35, tssLoad: 3.5, abatement: 0.9 });
    expect([F.DECK.muMax, F.DECK.KsBod5, F.DECK.decay, F.DECK.yieldVss]).toEqual([5, 60, 0.08, 0.6]); expect(F.KIN.Ks).toBeCloseTo(60 / 0.67, 3); expect(F.KIN.Y).toBeCloseTo(0.6 * 1.42 * 0.67, 5);
    expect(EFFLUENT_LIMITS[0]!.body).toMatch(/its own values have to be measured/);
  });
  it("every section after the first question names the aniline water", () => { for (const s of EFFLUENT_STEPS) expect(s.body, String(s.n)).toMatch(/aniline/); });
  it("four distinct options per question, one of them correct", () => { for (const q of EFFLUENT_QUIZ) { expect(new Set(q.options).size).toBe(4); expect(q.options[q.correct]).toBeTruthy(); } expect(EFFLUENT_QUIZ.length).toBe(7); });
});

describe("the page and its figures", () => {
  it("nine sections, eleven examples in order, four problems, nine figures", () => {
    expect(EFFLUENT_STEPS.length).toBe(9); expect([...page.matchAll(/>Example (\d+)\. /g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(4); expect(page).not.toMatch(/NaN|undefined|Infinity/); expect(FIGURE_IDS.length).toBe(9);
  });
  it("the basin figures say that there is no settler", () => { for (const n of [AgeFigure, BarsFigure]) expect(html(createElement(n, { age: 5 }))).toMatch(/tank without a settler/i); });
  it("bars and dots are the rows", () => {
    expect(data(html(createElement(StreamsFigure)), "data-kg").sort((a, b) => a - b)).toEqual(F.STREAMS.map((r) => r.unwanted).sort((a, b) => a - b));
    const p = data(html(createElement(BarsFigure, { age: 5 })), "data-part"); expect(p.length).toBe(27); for (let i = 0; i < 9; i++) expect(p[3 * i]! + p[3 * i + 1]! + p[3 * i + 2]!).toBeCloseTo(50, 1);
    expect(data(html(createElement(AgeFigure, { age: 5 })), "data-left")).toEqual(F.BASIN.map((r) => r.S)); expect(data(html(createElement(StripFigure)), "data-removed").length).toBe(8);
    expect(data(html(createElement(PathFigure)), "data-cod")[0]).toBeCloseTo(F.W_ANILINE.cod, 3); expect(html(createElement(CalciumFigure))).not.toMatch(/NaN/);
  });
  it("every recorded run can be chosen", () => {
    for (const r of F.BASIN) { expect(html(createElement(AgeFigure, { age: r.age }))).not.toMatch(/NaN|Infinity/); expect(html(createElement(BarsFigure, { age: r.age }))).not.toMatch(/NaN/); }
    for (const kind of ["strong", "mixed"] as const) for (const r of F.NEUTRAL[kind]) expect(html(createElement(PhFigure, { kind, dose: r.dose }))).not.toMatch(/NaN/);
  });
});
