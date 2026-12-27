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
  titrationCurve.test.ts -- the chapter `titration-curve` (BACKLOG C629).

  THE DEFECTS THIS WOULD CATCH: a reaction on the page that is not balanced in
  atoms or in charge; a hand route of an example (one activity coefficient, a
  ratio, a charge balance) that a new recording no longer meets; a word of the
  text (which water is hard, which side of a curve is steep, which reagent
  cannot overshoot, that a weak acid gives more heat and a weak base less) that
  a new recording contradicts; a water taken from the bench in one place and
  from the flowsheet in another; a figure drawn from something else than the rows.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/titrationCurveFacts.js";
import { ChargeFigure, ErrorFigure, FIGURE_IDS, HeatFigure, ProtonsFigure, ReagentFigure, SlopeFigure, StagesFigure, StrongLineFigure, ThreeCurvesFigure, WeakCurveFigure } from "../src/ui/methods/TitrationCurveFigures.js";
import { TITRATION_LIMITS, TITRATION_OPENING, TITRATION_QUIZ, TITRATION_STEPS } from "../src/ui/methods/titrationCurveLesson.js";
import { TitrationCurveTool } from "../src/ui/methods/TitrationCurveTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const step = (n: number): string => { const s = TITRATION_STEPS.find((q) => q.n === n)!; return `${s.body} ${s.note ?? ""}`; };
const page = html(createElement(TitrationCurveTool));
const text = page.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const data = (h: string, attr: string): number[] => [...h.matchAll(new RegExp(`${attr}="(-?[\\d.e-]+)"`, "g"))].map((m) => Number(m[1]));
const limit = (id: string): string => TITRATION_LIMITS.find((l) => l.id === id)!.body;
const WATER_IDS: F.WaterId[] = ["hcl", "acetic", "phosphoric"];

/** Atoms and charge of a species written as "HPO4--". */
function count(species: string): Record<string, number> {
  const m = /^([A-Za-z0-9]+?)([+-]*)$/.exec(species)!, out: Record<string, number> = { charge: [...m[2]!].reduce((s, c) => s + (c === "+" ? 1 : -1), 0) };
  for (const a of m[1]!.matchAll(/([A-Z][a-z]?)(\d*)/g)) out[a[1]!] = (out[a[1]!] ?? 0) + Number(a[2] || 1);
  return out;
}
function total(side: F.Side): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [n, sp] of side) for (const [k, v] of Object.entries(count(sp))) out[k] = (out[k] ?? 0) + n * v;
  return out;
}

describe("every reaction of the chapter is balanced, charges included", () => {
  for (const r of F.REACTIONS) it(r.id, () => { expect(total(r.left)).toEqual(total(r.right)); });
  it("each of them is written on the page, and the page writes no other arrow", () => {
    const lesson = TITRATION_STEPS.map((s) => s.body).join(" ") + TITRATION_QUIZ.map((q) => q.feedback).join(" ");
    for (const r of F.REACTIONS) expect(`${lesson} ${text}`).toContain(F.rx(r.id));
    const arrows = (text.match(/[→⇌]/g) ?? []).length, mine = F.REACTIONS.reduce((s, r) => s + text.split(F.rx(r.id)).length - 1, 0);
    expect(arrows - mine).toBe((text.match(/→ Continue to/g) ?? []).length);
  });
  it("a species reads as a chemist writes it", () => { expect(F.shown("HPO4--")).toBe("HPO₄²⁻"); expect(F.shown("NH4+")).toBe("NH₄⁺"); expect(F.rx("gas2")).toBe("CO₂ + 2 NaOH → Na₂CO₃ + H₂O"); });
});

describe("the hand routes meet the runs", () => {
  it("a strong acid: the logarithm, the activity coefficient and the ion pair, at four amounts of acid left", () => {
    for (const x of [0.09, 0.099, 0.0999, 0.09999]) {
      const r = F.solved("hcl", x), h = F.strongByHand(F.C - x, r.I);
      expect(Math.abs(h.paired - r.pH)).toBeLessThan(0.002); expect(Math.abs(h.active - r.pH)).toBeGreaterThan(0.005); expect(h.ideal).toBeCloseTo(-Math.log10(F.C - x), 9);
    }
  });
  it("each tenfold less acid is one more unit of pH", () => {
    const p = [0.09, 0.099, 0.0999, 0.09999].map((x) => F.solved("hcl", x).pH);
    for (let i = 1; i < p.length; i++) expect(p[i]! - p[i - 1]!).toBeCloseTo(1, 2);
  });
  it("the weak acid alone, half-way, at nine tenths and at the equivalence point", () => {
    expect(Math.abs(F.weakAloneByHand().pH - F.INVERSE.acetic.pHBefore)).toBeLessThan(0.002);
    expect(Math.abs(F.bufferByHand(F.C / 2) - F.solved("acetic", F.C / 2).pH)).toBeLessThan(0.002);
    expect(Math.abs(F.bufferByHand(0.09) - F.solved("acetic", 0.09).pH)).toBeLessThan(0.002);
    expect(Math.abs(F.equivalenceByHand().pH - F.solved("acetic", F.C).pH)).toBeLessThan(0.003);
  });
  it("the tread of phosphoric acid is its second pK with the two Davies coefficients", () => {
    const mid = F.solvedAt("phosphoric", 1.5); expect(Math.abs(F.secondPlateauByHand(mid.I) - mid.pH)).toBeLessThan(0.002);
  });
  it("the floor of the valley, the hill and the last tenth before pH 7", () => {
    expect(F.betaOfWater(7, F.C) / F.target("hcl", 7).beta!).toBeGreaterThan(0.95); expect(F.betaOfWater(7, F.C) / F.target("hcl", 7).beta!).toBeLessThan(1.02);
    expect(F.peak("acetic", 3, 7).beta! / F.betaPeakByHand(F.C)).toBeGreaterThan(1); expect(F.peak("acetic", 3, 7).beta! / F.betaPeakByHand(F.C)).toBeLessThan(1.06);
    const t = F.tenthByHand();
    for (const id of WATER_IDS) expect(Math.abs(t[id] / F.target(id, 7).tenth! - 1)).toBeLessThan(0.06);
  });
  it("the dose is the missing charge over the equivalents of a mole, for the four operations of the shipped case", () => {
    for (const op of Object.values(F.SHIPPED.titrate01)) { expect(F.doseFromCharge(op) / op.dose).toBeCloseTo(1, 6); expect(Math.abs(op.residual)).toBeLessThan(1e-6); }
  });
  it("the sums of the listed heats, and Parker's value for the strong pair", () => {
    expect(Math.abs(F.perMole(F.HEAT.strong) - F.HESS.strong)).toBeLessThan(0.01); expect(Math.abs(F.perMole(F.HEAT.weakAcid) - F.HESS.weakAcid)).toBeLessThan(0.03);
    expect(F.HESS.weakBase - F.perMole(F.HEAT.weakBase)).toBeGreaterThan(0); expect(F.HESS.weakBase - F.perMole(F.HEAT.weakBase)).toBeLessThan(0.3);
    expect(F.perMole(F.HEAT.strong) / F.PARKER - 1).toBeGreaterThan(0.009); expect(F.perMole(F.HEAT.strong) / F.PARKER - 1).toBeLessThan(0.0099);
    expect(F.UNREACTED * (F.HESS.weakBase)).toBeCloseTo(F.HESS.weakBase - F.perMole(F.HEAT.weakBase), 0);
  });
  it("the window of the opening question, by the free ions of the outlet and by hand", () => {
    const run = F.unitWindow(F.HCL_UNIT), w = F.windowByHand();
    expect(Math.abs(F.WINDOW_FROM_IONS * F.KG_PER_MOLE / run - 1)).toBeLessThan(0.001); expect(Math.abs(w.kgPerHour / run - 1)).toBeLessThan(0.01);
  });
  it("the part of the ammonia that holds a proton is the equivalents that the unit prints", () => {
    for (const pH of [8, 9, 10]) expect(Math.abs(F.protonated(pH, F.TRIM_I(pH)) - F.dosed(F.NH3, pH).eq)).toBeLessThan(0.004);
  });
});

describe("the words of the sections", () => {
  it("1: the same equivalents and the same full dose; past it two curves are one line and the third lies a little above", () => {
    for (const w of F.WATERS) expect(w.moles * (w.id === "phosphoric" ? 3 : 1)).toBeCloseTo(F.C, 9);
    expect(Math.abs(F.solved("hcl", 0.12).pH - F.solved("acetic", 0.12).pH)).toBeLessThan(0.01);
    const h = F.curve("hcl"), strong = (x: number): number => { const k = h.findIndex((q) => q.x >= x), a = h[k - 1]!, b = h[k]!; return a.pH + (b.pH - a.pH) * (x - a.x) / (b.x - a.x); };
    const gap = (r: number): number => strong(r * F.C3) - F.solvedAt("phosphoric", r).pH;
    expect(gap(3.2)).toBeLessThan(-0.2); expect(gap(4.5)).toBeLessThan(0); expect(gap(4.5)).toBeGreaterThan(-0.03);
    expect(step(1)).toMatch(/phosphoric curve is already up there, a little above/);
  });
  it("1: the three crossings of the permit: vertical, late and steep, early and long", () => {
    expect(F.windowShare("hcl")).toBeLessThan(0.001); expect(F.windowShare("acetic")).toBeLessThan(0.05); expect(F.windowShare("phosphoric")).toBeGreaterThan(0.4);
    expect(F.target("acetic", F.PERMIT.lo).dose / F.C).toBeGreaterThan(0.95); expect(F.target("phosphoric", F.PERMIT.lo).dose / F.C).toBeLessThan(0.4);
    expect(F.target("hcl", 6).dose.toPrecision(4)).toBe(F.target("hcl", 9).dose.toPrecision(4));
  });
  it("2: the equivalence point of the strong pair is close to neutral, and warm water is neutral below 7", () => {
    expect(Math.abs(F.solved("hcl", F.C).pH - 7)).toBeLessThan(0.02); expect(F.WARM[F.WARM.length - 1]!.pH).toBeLessThan(6.95);
    const r = F.solved("hcl", 0.09), h = F.strongByHand(F.C - 0.09, r.I); expect((h.active - h.ideal) / (h.paired - h.ideal)).toBeGreaterThan(0.8);
  });
  it("3: mostly molecules at the start; less than two units between one tenth and nine tenths; basic at the end; pH 7 before the full dose", () => {
    const a = F.weakAloneByHand(); expect(100 * a.m / F.C).toBeLessThan(2); expect(step(3)).toContain(`only ${F.f(100 * a.m / F.C, 1)} %`);
    expect(F.solved("acetic", 0.09).pH - F.solved("acetic", 0.01).pH).toBeLessThan(2); expect(F.solved("acetic", F.C).pH).toBeGreaterThan(8.5); expect(F.target("acetic", 7).dose).toBeLessThan(F.C);
    const rows = F.FORWARD.acetic.filter((r) => r.x > 0.005 && r.x < 0.095);
    for (const r of rows) expect(Math.abs(r.ion - r.x)).toBeLessThan(0.002);
  });
  it("4: two jumps and a tread at pH 7 for phosphoric acid, no third jump; one ramp and one jump for citric acid", () => {
    const jump = (id: "phosphoric" | "citric", lo: number, hi: number): number => F.solvedAt(id, hi).pH - F.solvedAt(id, lo).pH;
    expect(jump("phosphoric", 0.9, 1.1)).toBeGreaterThan(2); expect(jump("phosphoric", 1.9, 2.1)).toBeGreaterThan(2); expect(jump("phosphoric", 2.8, 3.2)).toBeLessThan(0.5);
    expect(Math.abs(F.solvedAt("phosphoric", 1.5).pH - 7)).toBeLessThan(0.1); expect(F.solvedAt("phosphoric", 3).pH).toBeLessThan(F.RECORDS.pKphosphoric[2]!);
    expect(jump("citric", 2.9, 3.1)).toBeGreaterThan(4); expect(jump("citric", 0.75, 1.25)).toBeLessThan(1); expect(jump("citric", 1.75, 2.25)).toBeLessThan(1);
    expect(F.RECORDS.pKphosphoric[1]! - F.RECORDS.pKphosphoric[0]!).toBeGreaterThan(5); expect(F.RECORDS.pKcitric[2]! - F.RECORDS.pKcitric[0]!).toBeLessThan(3.5);
  });
  it("5: a valley five powers of ten deep with its floor at pH 7; the acetic hill below the permit, the phosphoric hill inside", () => {
    const rows = F.inverseRows("hcl").filter((r) => r.beta !== undefined), top = Math.max(...rows.map((r) => r.beta!)), floor = F.lowest("hcl");
    expect(floor.pH).toBeCloseTo(7, 6); expect(Math.log10(top / floor.beta!)).toBeGreaterThan(5); expect(Math.log10(top / floor.beta!)).toBeLessThan(6);
    expect(F.peak("acetic", 3, 7).pH).toBeCloseTo(4.7, 6); expect(F.peak("phosphoric", 5, 9).pH).toBeCloseTo(6.9, 6); expect(F.peak("acetic", 3, 7).pH).toBeLessThan(F.PERMIT.lo);
    expect(F.peak("acetic", 3, 7).beta!).toBeGreaterThan(F.C / 2);
  });
  it("5: the knob runs over recorded targets, each with its slope, for the three waters", () => {
    for (let k = Math.round(F.TARGET_KNOB.min * 10); k <= Math.round(F.TARGET_KNOB.max * 10); k++) for (const id of WATER_IDS) {
      const r = F.target(id, k / 10); expect(r, `${id} ${k / 10}`).toBeDefined(); expect(r.tenth).toBeGreaterThan(0); expect(r.beta).toBeGreaterThan(0);
    }
  });
  it("6: where a wrong dose lands: a step, a curve steep on one side, a flat line", () => {
    expect(F.landsAt("hcl", -1e-4)).toBeLessThan(F.PERMIT.lo); expect(F.landsAt("hcl", 1e-4)).toBeLessThan(F.PERMIT.hi); expect(F.landsAt("hcl", 1e-3)).toBeGreaterThan(F.PERMIT.hi); expect(F.landsAt("hcl", -1e-3)).toBeLessThan(F.PERMIT.lo);
    expect(7 - F.landsAt("acetic", -F.PUMP)).toBeLessThan(1); expect(F.landsAt("acetic", F.PUMP) - 7).toBeGreaterThan(3);
    for (const e of F.ERRORS) { expect(F.landsAt("phosphoric", e)).toBeGreaterThan(F.PERMIT.lo); expect(F.landsAt("phosphoric", e)).toBeLessThan(F.PERMIT.hi); }
    expect(F.landsAt("hcl", -F.PUMP)).toBeCloseTo(F.INVERSE.hcl.pHBefore + 2, 1); expect(F.target("hcl", 7).tenth! / F.target("hcl", 7).dose).toBeLessThan(1e-6);
  });
  it("6: three stages, the first with almost all the reagent, the last inside the permit; the feed is a dose error with the other sign", () => {
    expect(F.STAGES).toHaveLength(3); expect(F.STAGES.reduce((s, q) => s + q.share, 0)).toBeCloseTo(1, 6); expect(F.STAGES[0]!.share).toBeGreaterThan(0.98); expect(F.STAGES[2]!.share).toBeLessThan(0.001);
    expect(F.STAGES[2]!.low1).toBeGreaterThan(F.PERMIT.lo); expect(F.STAGES[2]!.high1).toBeLessThan(F.PERMIT.hi); expect(F.STAGES[2]!.low10).toBeLessThan(F.PERMIT.lo);
    expect(F.stageReach(F.PUMP)).toBeCloseTo(2, 9); for (const s of F.STAGES) expect(s.to - s.from).toBeLessThanOrEqual(2.001);
    for (const id of WATER_IDS) { expect(Math.abs(F.ERROR.feed[id].low - F.landsAt(id, F.PUMP))).toBeLessThan(0.01); expect(Math.abs(F.ERROR.feed[id].high - F.landsAt(id, -F.PUMP))).toBeLessThan(0.01); }
    expect(step(6)).toMatch(/declared figure, not a measured one/); expect(step(6)).toMatch(/static sensitivities/);
  });
  it("7: the charge at a held pH is a straight line in the dose, also where the curve is a cliff", () => {
    for (const l of F.CHARGE.lines) { const s = F.slopes(l.id); expect(Math.max(...s) - Math.min(...s)).toBeLessThan(0.02); expect(Math.min(...s)).toBeGreaterThan(0.97); }
    const s8 = F.slopes("to_pH8"), sh = F.slopes("to_half"); expect(Math.max(...s8) - Math.min(...s8)).toBeLessThan(Math.max(...sh) - Math.min(...sh));
    const b = F.SHIPPED.titrate01.back_to_pH5; expect(-b.eq).toBeLessThan(0.75); expect(b.dose).toBeGreaterThan(b.chargeBefore);
  });
  it("8: a weak acid gives slightly more heat than the strong pair, a weak base clearly less", () => {
    const s = F.perMole(F.HEAT.strong), a = F.perMole(F.HEAT.weakAcid), b = F.perMole(F.HEAT.weakBase);
    expect(a).toBeGreaterThan(s); expect(a - s).toBeLessThan(0.6); expect(s - b).toBeGreaterThan(3.5); expect(s - b).toBeLessThan(4.5);
    expect(step(8)).toMatch(/slightly more than the strong pair, not less/);
    const k = F.WARM.map((w) => w.rise / w.molality); expect(Math.max(...k) / Math.min(...k)).toBeLessThan(1.01); expect(F.IMPLIED_CP).toBeGreaterThan(4.0); expect(F.IMPLIED_CP).toBeLessThan(4.2);
    expect(F.WARM[0]!.rise).toBeLessThan(1); expect(F.WARM[F.WARM.length - 1]!.rise).toBeGreaterThan(3);
  });
  it("9: the strength of the reagent changes the flow, not the moles", () => {
    const s = F.UNIT.strengths, first = s[0]!, last = s[s.length - 1]!;
    expect(first.dose / last.dose).toBeCloseTo(last.w / first.w, 1); expect(Math.abs(last.perMole / first.perMole - 1)).toBeLessThan(2e-4);
  });
  it("9: to pH 7 the two reagents are one curve; then the caustic shoots up and ammonia creeps", () => {
    for (const pH of [5, 6, 7]) expect(Math.abs(F.dosed(F.NH3, pH).perMole / F.dosed(F.NAOH, pH).perMole - 1)).toBeLessThan(0.006);
    expect(F.extra(F.NAOH, 7, 9)).toBeLessThan(0.01); expect(F.extra(F.NH3, 7, 9)).toBeGreaterThan(0.5); expect(F.dosed(F.NH3, 11).perMole).toBeGreaterThan(50);
    expect(F.dosed(F.NH3, 11).dose).toBeGreaterThan(F.UNIT.trim.nh3.feed);
  });
  it("9: carbon dioxide holds a caustic water inside the permit over a wide range of dose, a strong acid over a hair", () => {
    const co = F.REAGENTS.co2, hc = F.REAGENTS.hcl;
    expect(F.reagent(co, 6).perMole / F.reagent(co, 9).perMole).toBeGreaterThan(3); expect(F.reagent(hc, 6).perMole / F.reagent(hc, 9).perMole - 1).toBeLessThan(0.002);
    expect(F.reagent(F.REAGENTS.carbonate, 5).eq).toBeGreaterThan(1.9); expect(F.reagent(F.REAGENTS.carbonate, 8.3).eq).toBeCloseTo(1, 1); expect(F.reagent(co, 8.3).perMole).toBeCloseTo(1, 1);
  });
  it("the opening: the hydrochloric window is a few hundred grams on a tonne, the acetic one more than a hundred times wider", () => {
    const h = F.unitWindow(F.HCL_UNIT), a = F.unitWindow(F.ACETIC_UNIT);
    expect(h).toBeGreaterThan(0.2); expect(h).toBeLessThan(0.3); expect(a / h).toBeGreaterThan(100); expect(F.dosed(F.HCL_UNIT, 7).dose).toBeGreaterThan(999); expect(F.dosed(F.HCL_UNIT, 7).dose).toBeLessThan(1001);
    expect(TITRATION_OPENING).toMatch(/18 t\/h/); expect(F.UNIT.hcl.feed / 1000).toBeGreaterThan(17.9); expect(F.UNIT.hcl.feed / 1000).toBeLessThan(18.1);
    expect(F.unitWindow(F.MIXED_UNIT) / a).toBeGreaterThan(0.45); expect(F.unitWindow(F.MIXED_UNIT) / a).toBeLessThan(0.55);
  });
  it("every balance of the unit runs closed, and each solved pH came back to its target", () => {
    expect(F.UNIT.closureWorstPercent).toBeLessThan(0.1);
    for (const id of WATER_IDS) expect(F.INVERSE[id].residualMax).toBeLessThan(1e-3);
  });
});

describe("the limits say what the chapter is held to", () => {
  it("no measured titration; one anchor, Parker's heat", () => { expect(limit("no-measurement")).toMatch(/None is compared with a measured titration/); expect(limit("no-measurement")).toContain(F.f(F.PARKER, 2)); });
  it("static, with a declared pump", () => { expect(limit("static")).toMatch(/static sensitivity/); expect(limit("static")).toMatch(/declared figure/); });
  it("one home for each water: the same water reads two pH on the bench and in the flowsheet", () => {
    const s = F.UNIT.sameWater; expect(s.bench - s.unit).toBeGreaterThan(0.003); expect(limit("two-homes")).toContain(F.f(s.bench, 3)); expect(limit("two-homes")).toContain(F.f(s.unit, 3));
    expect(limit("two-homes")).toMatch(/never from both/);
  });
  it("the Davies window is not left", () => { for (const r of [...F.FORWARD.phosphoric, ...F.FORWARD.citric, ...F.FORWARD.hcl, ...F.FORWARD.acetic]) expect(r.I).toBeLessThan(0.5); });
  it("wherever the pump's one percent appears on the page it is declared", () => {
    expect(page).toMatch(/a pump that repeats within 1 %/); expect(step(6)).toMatch(/declared figure/); expect(html(createElement(StagesFigure))).toMatch(/a declared figure/);
  });
});

describe("the numbers typed in the text are the runs'", () => {
  it("the pK of the records", () => {
    for (const v of [...F.RECORDS.pKphosphoric, ...F.RECORDS.pKcitric]) expect(step(4)).toContain(F.f(v, 2));
    expect(TITRATION_QUIZ.find((q) => q.id === "titration-ammonia")!.feedback).toContain(F.f(F.RECORDS.pKammonium, 2));
  });
  it("the heats named in section 8", () => { expect(step(8)).toContain(`about ${F.f(F.HEAT.listed.water, 0)} kJ`); expect(F.HEAT.listed.water - F.HEAT.listed.ammonium).toBeGreaterThan(3.5); expect(F.HEAT.listed.water - F.HEAT.listed.ammonium).toBeLessThan(4.5); });
  it("the tree's word on the gain: more than a hundred thousand times along the curve", () => {
    const rows = F.inverseRows("hcl").filter((r) => r.beta !== undefined); expect(Math.max(...rows.map((r) => r.beta!)) / Math.min(...rows.map((r) => r.beta!))).toBeGreaterThan(1e5);
  });
  it("the blurb fits a card", () => { const b = METHOD_TOOLS.find((t) => t.id === "titration-curve")!.blurb; expect(b.length).toBeLessThanOrEqual(90); expect(b.split(/\s+/).length).toBeLessThanOrEqual(12); });
  it("no number on the page carries more than four significant digits outside the engine's own words", () => {
    const body = page.replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<pre[\s\S]*?<\/pre>/g, " ").replace(/data-stopped[\s\S]*?<\/p>/g, " ").replace(/<[^>]+>/g, " ").replace(/doi:\S+/g, " ");
    const long = (body.match(/\d+\.\d+|\d+/g) ?? []).filter((n) => n.replace(".", "").replace(/^0+/, "").length > 5);
    expect(long, long.join(" ")).toEqual([]);
  });
});

describe("the page and its figures", () => {
  it("ten example cards, four problems with their solutions, seven questions, nine sections", () => {
    expect((page.match(/data-card="/g) ?? []).length).toBe(11); for (let n = 1; n <= 10; n++) expect(text).toContain(`Example ${n}. `);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(4); expect((page.match(/<details/g) ?? []).length).toBeGreaterThanOrEqual(4);
    expect(TITRATION_QUIZ).toHaveLength(7); expect(TITRATION_STEPS).toHaveLength(9);
    for (const q of TITRATION_QUIZ) { expect(new Set(q.options).size).toBe(4); expect(q.correct).toBeGreaterThanOrEqual(0); expect(q.correct).toBeLessThan(4); }
  });
  it("every figure is on the page, each with its caption", () => { for (const id of [...FIGURE_IDS, "landing"]) expect(page).toContain(`data-figure="${id}"`); });
  it("the page links both ways with the chapters it does not redraw", () => {
    const lead = TITRATION_STEPS.map((s) => s.leadsTo?.tool); expect(lead).toContain("bjerrum"); expect(lead).toContain("effluent-treatment"); expect(lead).toContain("loop-instruments"); expect(lead).toContain("ionic-solutions");
  });
  it("no figure holds a NaN, at any choice of the two controls", () => {
    for (const el of [ThreeCurvesFigure, StrongLineFigure, WeakCurveFigure, ProtonsFigure, StagesFigure, ChargeFigure, HeatFigure, ReagentFigure]) expect(html(createElement(el))).not.toMatch(/NaN|undefined|Infinity/);
    for (let k = Math.round(F.TARGET_KNOB.min * 10); k <= Math.round(F.TARGET_KNOB.max * 10); k += 3) expect(html(createElement(SlopeFigure, { pH: k / 10 }))).not.toMatch(/NaN|undefined|Infinity/);
    for (const id of WATER_IDS) for (const e of F.ERRORS) expect(html(createElement(ErrorFigure, { water: id, error: e }))).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("the figures draw the rows: the marked points, the ringed choice, the bars and the roots", () => {
    expect(data(html(createElement(WeakCurveFigure)), "data-dot")).toEqual([F.INVERSE.acetic.pHBefore, F.solved("acetic", F.C / 2).pH, F.solved("acetic", F.C).pH]);
    expect(data(html(createElement(ErrorFigure, { water: "acetic", error: F.PUMP })), "data-choice")).toEqual([F.landsAt("acetic", F.PUMP)]);
    expect(data(html(createElement(HeatFigure)), "data-kj")).toEqual([F.perMole(F.HEAT.strong), F.perMole(F.HEAT.weakAcid), F.perMole(F.HEAT.weakBase)]);
    expect(data(html(createElement(ChargeFigure)), "data-root")).toEqual(F.CHARGE.lines.map((l) => l.root));
    expect(data(html(createElement(SlopeFigure, { pH: 7 })), "data-beta")).toEqual(WATER_IDS.map((id) => F.target(id, 7).beta!));
    expect((html(createElement(StagesFigure)).match(/data-stage=/g) ?? []).length).toBe(3);
  });
  it("the roots of the charge lines are the doses that the engine solved", () => {
    const ops = F.SHIPPED.titrate01, by: Record<string, number> = { to_half: ops.to_half.dose, to_pH6: ops.to_pH6.dose, to_pH8: ops.to_pH8.dose };
    for (const l of F.CHARGE.lines) expect(Math.abs(l.root / by[l.id]! - 1)).toBeLessThan(1e-3);
  });
});
