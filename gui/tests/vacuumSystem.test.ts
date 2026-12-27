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
  vacuumSystem.test.ts -- the chapter `vacuum-system` (BACKLOG C777).

  THE DEFECTS THIS WOULD CATCH: a load, a steam flow or a cost with two values
  on one page; a balance around a condenser that a new recording breaks; a
  comparison of arrangements told as a rule of selection; numbers of the frozen
  set shown before the warning that they are no ejector's curve; a declared leak
  or efficiency without its mark; a total of money without "energy only"; a word
  of the text (flat, half, the first condenser takes nothing) that the rows deny.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/vacuumSystemFacts.js";
import { ARRANGEMENTS, FIGURE_IDS, HoleFigure, LadderFigure, LeakFigure, LoadFigure, MACHINES, MoneyFigure, STATIONS, SetFigure, SplitFigure, TrainsFigure, VentFigure, psatAt } from "../src/ui/methods/VacuumSystemFigures.js";
import { SAME, VACUUM_LIMITS, VACUUM_OPENING, VACUUM_QUIZ, VACUUM_STEPS } from "../src/ui/methods/vacuumSystemLesson.js";
import { VacuumSystemTool } from "../src/ui/methods/VacuumSystemTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(VacuumSystemTool)), words = page.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const data = (h: string, attr: string): number[] => [...h.matchAll(new RegExp(`${attr}="([\\d.e+-]+)"`, "g"))].map((m) => Number(m[1]));
const near = (a: number, b: number, rel: number): void => { expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(rel); };
const step = (n: number): string => VACUUM_STEPS.find((s) => s.n === n)!.body;

describe("the balances", () => {
  const S = F.STREAM;
  it("mass around every piece of the set", () => {
    near(S.overhead.kg, S.distillate.kg + S.mainVent.kg, 1e-6); near(S.mainVent.kg, S.ventLiquid.kg + S.load.kg, 1e-6); near(S.d1.kg, S.load.kg + S.motive1.kg, 1e-6);
    near(S.d1.kg, S.condensate1.kg + S.vent.kg, 1e-6); near(S.d2.kg, S.vent.kg + S.motive2.kg, 1e-6); near(S.d2.kg, S.condensate2.kg + S.exhaust.kg, 1e-6);
  });
  it("the saturation formula gives every load and the vent of the intercondenser", () => {
    for (const r of F.VENT) near(F.loadOf(F.AIR.kg, r.water).kg, r.load, 1e-4); near(F.psat(303) / F.P_COL, S.load.water, 1e-4); near(F.psat(313) / S.vent.p, S.vent.water, 1e-4); near(F.psat(313) / F.ATM, S.exhaust.water, 1e-4);
    for (const r of F.VENT) near(psatAt(r.t), r.water * F.P_COL, 1e-9);
  });
  it("what each intercondenser takes out, by hand", () => { for (const r of F.SPLIT) expect(Math.abs(F.condensable(r.steam1, F.psat(313), r.p) - r.condensed!)).toBeLessThan(0.01); });
  it("the hole, the rise and the work", () => {
    near(F.hole(F.AIR.kg), F.HAND.holeMm2, 1e-3); near(F.rise(F.AIR.kg, F.HAND.volume), F.HAND.risePaPerS, 1e-3); near(F.leakFrom(F.HAND.risePaPerS, F.HAND.volume), F.AIR.kg, 1e-3);
    expect(F.flowShare(1000)).toBeCloseTo(1, 9); expect(F.flowShare(F.HAND.criticalPa)).toBeCloseTo(1, 9); expect(F.flowShare(80000)).toBeLessThan(1); expect(F.flowShare(F.ATM)).toBeCloseTo(0, 6); expect(F.PUMP.reversible.kW).toBeGreaterThan(F.HAND.isothermalKW);
  });
});

describe("one quantity, one value", () => {
  it("the set of the case is the row at 303 K, the row at 0.37 bar, the second train and the cost", () => {
    const v = F.vent(303), s = F.split(F.P_MID); for (const x of [v.steam1 + v.steam2, s.total, F.TRAINS.two.total, F.money("two").steam!]) near(x, F.CASE.steam, 1e-5);
    near(s.kW!, F.CASE.duty.interCondenser, 1e-5); near(v.ventKW, F.CASE.duty.ventCondenser, 1e-5); near(v.load, F.STREAM.load.kg, 1e-5); near(F.leak(1).p, F.P_COL, 2e-4); near(F.TRAINS.one.total, F.ONE_STAGE.find((r) => r.p === F.ATM)!.steam, 1e-5);
    near(F.ventCost(v), F.money("two").eurh + F.CASE.utilities.ventCondenser.eurh, 1e-4); near(F.BEST_DEEP.total, F.SHIPPED.vacuum02.steam, 1e-4); near(F.CASE.loadVolume, F.volume(F.STREAM.load.kmol, 303, F.P_COL), 1e-4);
  });
  it("the opening, the drawing and the cards print it once", () => {
    const st = F.f(F.CASE.steam, 1); expect(st).toBe("54.5"); expect(VACUUM_OPENING).toContain(`${st} kg/h`); expect(data(html(createElement(SetFigure)), "data-gas")).toEqual(STATIONS.map((s) => s.kg)); expect(page).not.toContain("54.4 kg/h"); expect(page).not.toMatch(/NaN|undefined|Infinity/);
  });
});

describe("the words of the sections", () => {
  it("1 and 3: 0.40 % reach the ejector; one mole carries 0.73 and 6.1; xylene weighs more than the water", () => {
    expect(step(1)).toContain("0.40 %"); expect(F.f(F.carried(F.psat(303)), 2)).toBe("0.73"); expect(F.XYLENE.n).toBeLessThan(F.carried(F.psat(303))); expect(F.XYLENE.kg).toBeGreaterThan(F.STREAM.load.kg - F.AIR.kg);
  });
  it("4: the total falls at every step and the steps get small; the second stage never changes; cooling water ends above 308 K", () => {
    const c = F.VENT.map(F.ventCost); for (let i = 1; i < c.length; i++) expect(c[i]!).toBeGreaterThan(c[i - 1]!); for (let i = 2; i < c.length; i++) expect((c[i]! - c[i - 1]!) / (F.VENT[i]!.t - F.VENT[i - 1]!.t)).toBeGreaterThan((c[i - 1]! - c[i - 2]!) / (F.VENT[i - 1]!.t - F.VENT[i - 2]!.t));
    for (const r of F.VENT) near(r.steam2, F.CASE.stage2.steam, 1e-4); expect(F.vent(313).ventUtility).toBe("coolingWater"); expect(F.vent(308).ventUtility).toBe("chilledWater"); near(F.COST.chilledPrice, 10 * F.COST.coolingPrice, 1e-9);
  });
  it("5: above 0.3 bar each step costs more than the one before, and the stage stays under its limit", () => {
    const r = F.ONE_STAGE.filter((q) => q.p >= 30000); for (let i = 2; i < r.length; i++) expect((r[i]!.steam - r[i - 1]!.steam) / (r[i]!.p - r[i - 1]!.p)).toBeGreaterThan((r[i - 1]!.steam - r[i - 2]!.steam) / (r[i - 1]!.p - r[i - 2]!.p));
    expect(r[r.length - 1]!.p).toBeLessThan(F.TRAINS.one.pZero[0]!);
  });
  it("6: stages alone save nothing, the condenser does", () => {
    const T = F.TRAINS; expect(T.twoBare.total).toBeGreaterThan(T.one.total); expect(T.threeBare.total).toBeGreaterThan(T.twoBare.total); expect(T.two.total).toBeLessThan(0.5 * T.one.total); expect(T.three.total).toBeLessThan(T.two.total); expect(T.three.total).toBeGreaterThan(0.85 * T.two.total);
  });
  it("7: nothing condenses at 0.12 bar, a flat bottom above the equal split", () => {
    expect(F.split(12000).condensed).toBe(0); expect(F.waterPressure(F.split(12000).steam1, 12000)).toBeLessThan(F.psat(313)); expect(F.waterPressure(F.split(15000).steam1, 15000)).toBeGreaterThan(F.psat(313)); near(F.split(20000).total, F.split(12000).total / 2, 0.1);
    expect(F.BEST_SPLIT.p).toBe(37000); expect(F.BEST_SPLIT.p).toBeGreaterThan(F.EQUAL); for (const p of [35000, 40000]) expect(F.split(p).total - F.BEST_SPLIT.total).toBeLessThan(0.3); expect(F.WARM.condensed).toBe(0);
    for (const r of F.BARE) expect(r.total).toBeGreaterThan(F.TRAINS.one.total);
  });
  it("8: one stage cannot, a dead first condenser is worse than two stages, the least lies inside the runs", () => {
    expect(F.deep(20000).pZero[0]).toBeLessThan(F.ATM); expect(F.deep(10000, 32000).total).toBeGreaterThan(F.deep(20000).total); expect(F.deep(10000, 32000).condensed[0]).toBe(0);
    const three = F.DEEP.filter((r) => r.pressures.length === 2).sort((a, b) => a.pressures[0]! - b.pressures[0]!), i = three.indexOf(F.BEST_DEEP); expect(i).toBeGreaterThan(0); expect(i).toBeLessThan(three.length - 1); expect(three.length).toBe(7); near(F.EQUAL_DEEP, F.psat(313), 0.015);
  });
  it("9: the load at half the leak is that of the case, the pressure follows the leak", () => { near(F.leak(0.5).load, F.leak(1).load, 0.02); for (let i = 1; i < F.LEAKS.length; i++) expect(F.LEAKS[i]!.p).toBeGreaterThan(F.LEAKS[i - 1]!.p); expect(F.LEAK_WARM.p).toBeGreaterThan(F.leak(1).p); });
  it("10: the pumps cost less energy than any set, and the liquid ring cannot hold 20 mbar", () => { for (const e of ["one", "two", "three"]) for (const q of ["ring", "dry"]) expect(F.money(q).eury).toBeLessThan(F.money(e).eury / 4); expect(F.psat(303)).toBeGreaterThan(2000); expect(Math.max(...F.PUMP.two.tOut)).toBeLessThan(480); });
});

describe("what is declared says so", () => {
  it("the leak, the efficiencies, the pumps and the hours carry their mark", () => { expect(words).toMatch(/This chapter declares 10\.04 kg\/h/); expect(VACUUM_LIMITS.map((l) => l.id)).toEqual(["overhead", "leak", "efficiencies", "geometry", "condensers", "pumps", "money"]); expect(step(10)).toContain("two declared numbers"); for (const m of MACHINES.slice(3)) expect(m.name).toContain("declared"); });
  it("a comparison of arrangements is of this balance, never a selection", () => { expect(step(6)).toContain(SAME); expect(step(6)).toContain("They do not select a machine"); expect(html(createElement(TrainsFigure))).toMatch(/same three assumed efficiencies in every stage/); expect((words.split(SAME).length - 1)).toBeGreaterThan(1); });
  it("section 9 warns before its first pressure", () => { const b = step(9), warn = b.indexOf("A real ejector has a fixed throat"); expect(warn).toBeGreaterThan(0); expect(warn).toBeLessThan(b.search(/0\.\d+ bar/)); expect(html(createElement(LeakFigure, { air: 2 }))).toMatch(/not the curve of an ejector/); });
  it("money is energy only, wherever a total stands", () => { expect(step(10)).toContain("Only energy is counted"); expect(html(createElement(MoneyFigure))).toMatch(/No machine is paid for here/); expect(words).toContain("Energy only, no capital"); expect(words).toContain("before the condenser is paid for"); });
});

describe("the page and its figures", () => {
  it("ten sections, ten examples in order, six problems, ten figures, seven questions", () => {
    expect(VACUUM_STEPS.length).toBe(10); expect([...page.matchAll(/>Example (\d+)\. /g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); expect((page.match(/data-problem=/g) ?? []).length).toBe(6);
    expect((page.match(/data-figure=/g) ?? []).length).toBe(FIGURE_IDS.length); for (const id of FIGURE_IDS) expect(page).toContain(`data-figure="${id}"`);
    expect(VACUUM_QUIZ.length).toBe(7); for (const q of VACUUM_QUIZ) expect(new Set(q.options).size).toBe(4); expect(new Set(VACUUM_QUIZ.map((q) => q.correct)).size).toBe(4);
  });
  it("bars and dots are the rows", () => {
    expect(data(html(createElement(TrainsFigure)), "data-train")).toEqual(ARRANGEMENTS.map((a) => F.TRAINS[a.key].total)); expect(data(html(createElement(MoneyFigure)), "data-eury")).toEqual(MACHINES.map((m) => F.money(m.key).eury));
    expect(data(html(createElement(VentFigure, { t: 303 })), "data-steam")).toEqual(F.VENT.map((r) => r.steam1 + r.steam2)); expect(data(html(createElement(LadderFigure)), "data-condenses").filter((v) => v === 0).length).toBe(1);
  });
  it("every recorded run can be chosen", () => {
    for (const r of F.VENT) for (const n of [LoadFigure, VentFigure]) expect(html(createElement(n, { t: r.t }))).not.toMatch(/NaN|Infinity/); for (const r of F.SPLIT) for (const cooled of [true, false]) expect(html(createElement(SplitFigure, { p: r.p, cooled }))).not.toMatch(/NaN/);
    for (const r of F.LEAKS) expect(html(createElement(LeakFigure, { air: r.air }))).not.toMatch(/NaN/); expect(html(createElement(HoleFigure))).not.toMatch(/NaN|Infinity/);
  });
});
