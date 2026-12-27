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
  modelFitting.test.ts -- the chapter `model-fitting` (BACKLOG C1081).

  THE DEFECTS THIS WOULD CATCH: a hand example whose printed numbers are not
  what a pocket calculator gives from the numbers beside them; a word of the
  text (which way a number moves, which family is lowest where, that the seen
  error falls while the hidden one turns, which salts have no stable value)
  that a new recording contradicts; a claim about the engine whose line has
  moved; the word backpropagation before the reader has done it; a place kept
  for a real fit drawn while it is empty; a sentence about where the
  measurements of that fit come from, or a share of systems inside a tolerance.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/modelFittingFacts.js";
import { BalanceFigure, ElectricFigure, HiddenFigure, HiddenTiles, MapFigure, OneBoxFigure, RoutesFigure, SaltsFigure, ScanFigure, SearchFigure } from "../src/ui/methods/ModelFittingFigures.js";
import { FITTING_LIMITS, FITTING_OPENING, FITTING_QUIZ, FITTING_STEPS } from "../src/ui/methods/modelFittingLesson.js";
import { ModelFittingTool } from "../src/ui/methods/ModelFittingTool.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const step = (n: number): string => { const s = FITTING_STEPS.find((q) => q.n === n)!; return `${s.body} ${s.note ?? ""}`; };
const page = html(createElement(ModelFittingTool));
const text = page.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const prose = [FITTING_OPENING, ...FITTING_STEPS.map((s) => `${s.title} ${s.body} ${s.note ?? ""} ${s.leadsTo?.body ?? ""}`), ...FITTING_LIMITS.map((l) => `${l.title} ${l.body}`), ...FITTING_QUIZ.map((q) => `${q.q} ${q.options.join(" ")} ${q.feedback}`)].join("\n");
const IDS: readonly F.StepId[] = ["one", "K0", "K1", "K2", "K3"];
const R = 8.314462618;

describe("the hand examples, as a pocket calculator gives them", () => {
  const [a, b, c, d, e] = F.FOUR;
  it("Example 1: 1.284, 312 J/mol, 38.5 kPa and 0.040 from A = 1", () => {
    expect(a!.gamma).toBeCloseTo(Math.exp(0.25), 5); expect(a!.heat).toBeCloseTo(R * (300 - 0.5 * 300) * 0.25, 2); expect(a!.P).toBeCloseTo(Math.exp(0.25) * 30, 3);
    expect(a!.x * Math.exp((1 - a!.x) ** 2)).toBeCloseTo(0.1, 5); expect(F.P_IDEAL).toBe(30);
    expect([b!.gamma, b!.heat, b!.P, b!.x].every((v, i) => v !== [a!.gamma, a!.heat, a!.P, a!.x][i])).toBe(true);
  });
  it("Example 4: the slope moves the heat by a fifth and nothing else at 300 K", () => {
    expect(c!.gamma).toBe(a!.gamma); expect(c!.P).toBe(a!.P); expect(c!.x).toBe(a!.x); expect(c!.heat / a!.heat).toBeCloseTo(0.8, 5);
    expect(d!.A).toBeCloseTo((1 + 0.1 * 0.5) / 1.1, 5); expect(e!.A).toBeCloseTo((1 + 0.1 * 0.6) / 1.1, 5);
  });
  it("Example 5: every message is 2 x weight x error x slope, and the columns add up", () => {
    for (const r of F.HAND) { expect(r.toP).toBeCloseTo(2 * r.w * r.error * r.dp, 1); expect(r.toQ).toBeCloseTo(2 * r.w * r.error * r.dq, 1); }
    const s = (k: "toP" | "toQ"): number => F.HAND.reduce((t, r) => t + r[k], 0);
    expect(s("toP")).toBeCloseTo(F.LIQUID.slope[0]!, 1); expect(s("toQ")).toBeCloseTo(F.LIQUID.slope[1]!, 1);
    expect(F.HAND[0]!.w).toBeCloseTo(1 / (6 * 1e-4), 2); expect(F.HAND[6]!.w).toBeCloseTo((R / 10) ** 2 / 2, 5);
    const one = F.stepOf(F.PATHS.balanced.rows, 1); expect(one.p).toBeCloseTo(2e-5 * 6343.68, 4); expect(one.q).toBeCloseTo(-2e-5 * 3171.33, 4);
  });
  it("section 3: a cold activity knows nothing of q, a warm one a tenth, a heat both with opposite signs", () => {
    for (const r of F.HAND.slice(0, 3)) expect(r.dq).toBe(0);
    for (const r of F.HAND.slice(3, 6)) expect(r.dp / r.dq).toBeCloseTo(10, 3);
    for (const r of F.HAND.slice(6)) expect(r.dp).toBe(-r.dq);
    expect(F.TURN.step).toBe(5); expect(F.TURN.q).toBeLessThan(0); expect(F.fitAt(6, true).q).toBeGreaterThan(0.5);
  });
  it("Examples 7 and 8 and Problems 4 and 5: every square is a product over a corner", () => {
    for (const s of [...F.SALTS.squares, ...Object.values(F.SALTS.problems)]) { expect(s.predicted).toBeCloseTo(s.right * s.above / s.corner, 4); expect(s.error).toBeCloseTo(100 * (s.predicted / s.measured - 1), 2); }
    for (const n of ["KBr", "KI", "RbBr"]) expect(Math.abs(F.square(n).error)).toBeLessThan(3.1);
    for (const n of ["K acetate", "CsI", "Cs acetate"]) expect(Math.abs(F.square(n).error)).toBeGreaterThan(10);
    expect(F.squareSalts(F.square("KBr"))).toEqual({ right: "KCl", above: "NaBr", corner: "NaCl" });
  });
  it("Problem 2: the large step lowers the total and doubles the loss of the heats", () => {
    const big = F.LIQUID.bigStep, small = F.stepOf(F.PATHS.balanced.rows, 1);
    expect(F.total(big)).toBeLessThan(F.total(small)); expect(big.lossHeat / small.lossHeat).toBeGreaterThan(1.9); expect(big.p - big.q).toBeCloseTo(0.9515, 3);
  });
  it("Problem 3: the heat of the activities-only table has the wrong sign", () => { const p = F.LIQUID.alone.act; expect(p.p - p.q).toBeLessThan(0); expect(R * 300 * 0.6 * 0.25).toBeGreaterThan(F.LIQUID.heat[1]!.y); });
  it("Example 11: the electric term is the formula of section 8 with the coefficient beside it", () => {
    for (const r of F.MIXED.rows) { const s = Math.sqrt(r.m), k = s / (1 + 1.2 * s) + 2 / 1.2 * Math.log(1 + 1.2 * s); expect(r.own).toBeCloseTo(Math.exp(-r.aPhi * k), 5); expect(r.water).toBeCloseTo(Math.exp(-F.MIXED.rows[0]!.aPhi * k), 5); }
  });
});

describe("one number moved: what the words say of the runs", () => {
  it("ten kelvin move every family and the crystal", () => {
    for (const m of F.FAMILIES) expect(F.TEN_UP[m.key]).toBeGreaterThan(F.BASE[m.key]);
    expect((F.TEN_UP.u0 - F.BASE.u0) / F.BASE.u0).toBeLessThan(0.01); expect(F.SOLID_STEP.up).toBeLessThan(-2); expect(F.SOLID_STEP.warmUp).toBeLessThan(-1.5);
    expect(F.SCAN.points[0]!.m).toBe(F.SCAN.points[1]!.m); expect(F.SOLID.rows.map((r) => r.u0).every((v, i, a) => i === 0 || v - a[i - 1]! === 10)).toBe(true);
  });
  it("the slope is not seen at 25 °C except by the heat", () => {
    for (const r of F.SCAN.ut) { expect(r.gamma25).toBe(F.BASE.gamma25); expect(r.phi25).toBe(F.BASE.phi25); }
    expect(F.SLOPE_DOWN.heat25 / F.BASE.heat25).toBeGreaterThan(15); expect(F.SLOPE_DOWN.gamma100 / F.BASE.gamma100).toBeGreaterThan(3);
  });
  it("the lowest points do not lie at one place", () => { const u = F.FAMILIES.map((m) => F.bestOf("u0", m.key)); expect(u).toEqual([1443.23, 1423.23, 1443.23, 1433.23, 1413.23]); expect(new Set(u).size).toBeGreaterThan(2); });
  it("twelve numbers: two sizes for each ion and four energies with a slope", () => { expect(F.BOXES.count).toBe(12); expect(F.BOXES.energies.length * 2 + 4).toBe(12); expect(F.scanRows("u0").length).toBe(9); expect(F.scanRows("ut").length).toBe(7); });
});

describe("scale and balance", () => {
  it("without the balance the heats are given up as the activity points grow; with it nothing moves", () => {
    const u = F.COUNTS.map((n) => F.fitAt(n, false)), b = F.COUNTS.map((n) => F.fitAt(n, true));
    for (let i = 1; i < 4; i++) { expect(u[i]!.heat).toBeGreaterThan(u[i - 1]!.heat); expect(u[i]!.act).toBeLessThan(u[i - 1]!.act); expect(b[i]!.q).toBe(b[0]!.q); }
    expect(u[3]!.heat / 10).toBeGreaterThan(25); for (const r of b) { expect(r.heat).toBeLessThan(10); expect(r.act).toBeLessThan(0.01); }
  });
  it("the total falls at every recorded step while the heats dip and climb", () => {
    const r = F.PATHS.plain.rows; for (let i = 1; i < r.length; i++) expect(F.total(r[i]!)).toBeLessThan(F.total(r[i - 1]!));
    expect(F.DIP.step).toBe(2); expect(F.CLIMB.step).toBe(12); expect(F.CLIMB.heat / F.DIP.heat).toBeGreaterThan(6); expect(r[r.length - 1]!.heat).toBeGreaterThan(5); expect(F.PATHS.balanced.rows.at(-1)!.heat).toBeLessThan(0.1);
  });
});

describe("the salts, seen and hidden", () => {
  it("four anions fall from lithium to cesium and acetate rises; the hydroxides rise too", () => {
    for (let j = 0; j < 4; j++) expect(F.measuredGamma(4, j)).toBeLessThan(F.measuredGamma(0, j));
    expect(F.measuredGamma(4, 4)).toBeGreaterThan(F.measuredGamma(0, 4)); const h = F.SALTS.hydroxides.map((x) => x.gamma); expect([...h].sort()).toEqual(h);
  });
  it("the page's statistics are the recorder's, salt by salt", () => {
    for (const id of IDS) {
      const e = F.CATIONS.flatMap((_, i) => F.ANIONS.map((__, j) => Math.abs(F.heldError(id, i, j)))).sort((x, y) => x - y), s = F.freedom(id);
      expect(e[12]! / s.heldMedian).toBeCloseTo(1, 1); expect(F.mean(e) / s.heldMean).toBeCloseTo(1, 1); expect(e[24]! / s.heldMax).toBeCloseTo(1, 1);
      expect(s.held.filter((x) => x.loose).length).toBe(s.loose);
    }
  });
  it("seen error always falls; the hidden one is lowest at 16 numbers", () => {
    const s = IDS.map(F.freedom); expect(s.map((x) => x.numbers)).toEqual([1, 9, 16, 21, 24]);
    for (let i = 1; i < 5; i++) expect(s[i]!.seenMean).toBeLessThan(s[i - 1]!.seenMean);
    expect(Math.min(...s.map((x) => x.heldMedian))).toBe(F.freedom("K1").heldMedian); expect(Math.min(...s.map((x) => x.heldMean))).toBe(F.freedom("K1").heldMean);
    expect(F.saltOf(F.freedom("K1").worst)).toBe("Cs acetate"); expect(F.freedom("K1").seenMean / F.freedom("K2").seenMean).toBeGreaterThan(3);
  });
  it("no stable value: none up to 16 numbers, 7 at 21 with all five nitrates, all 25 at 24", () => {
    expect(IDS.map((id) => F.freedom(id).loose)).toEqual([0, 0, 0, 7, 25]); for (let i = 0; i < 5; i++) expect(F.heldOut("K2", i, 3).loose).toBe(true); expect(F.SALTS.stable).toBe(0.01);
    expect(step(7)).toMatch(/doubled or halved and the other 24 salts are still matched within/);
  });
  it("section 7: points left out are no worse than points seen, and the second source is off where they gave no sign", () => {
    expect(F.POINTS.heldGamma).toBeLessThan(F.POINTS.seenGamma); expect(F.SECOND_WORST.m).toBe(3); expect(Math.abs(F.SECOND_WORST.error) / F.POINTS.heldMax).toBeGreaterThan(4);
    expect(F.POINTS.second.filter((r) => Math.abs(r.error) < 0.12).length).toBe(4); expect(Math.round(F.SECOND_IN_SCATTER)).toBe(8); expect(F.POINTS.says).toMatch(/not a validation/);
  });
  it("the acetates without a column: from too high to much too low", () => { const e = F.SALTS.ion.errors; expect(e[0]).toBeGreaterThan(15); for (let i = 1; i < 5; i++) expect(e[i]).toBeLessThan(e[i - 1]!); });
});

describe("salt, water and alcohol", () => {
  it("the term with the coefficient of the mixture follows the fall, the other does not move at 60 %", () => {
    expect(Math.abs(F.fallTo60("own") - F.fallTo60("gamma"))).toBeLessThan(8); expect(F.fallTo60("water")).toBe(0); expect(F.MIXED.stopped.exit).toBe(2);
    const w = F.MIXED.byWeight; expect(Math.max(...w.map((r) => r.error))).toBe(w.find((r) => r.w === 80)!.error); expect(w.filter((r) => r.w >= 80).every((r) => r.error > 7)).toBe(true); expect(w.filter((r) => r.w < 80).every((r) => r.error < 6)).toBe(true);
  });
  it("the map: no column fills all rows and no row hangs on one column", () => {
    for (const e of F.ENTRIES) { expect(e.dots.length).toBe(F.KINDS.length); expect(e.dots.filter(Boolean).length).toBeGreaterThan(1); }
    F.KINDS.forEach((_, j) => expect(F.ENTRIES.every((e) => e.dots[j] === 1)).toBe(false));
  });
  it("water: 997 from its own equation, and every general one far from it", () => { expect(Math.round(F.WATER_DENSITY.reference)).toBe(997); expect(F.WATER_DENSITY.general.length).toBe(3); for (const v of F.WATER_DENSITY.general) { expect(v).not.toBeNull(); expect(v! / F.WATER_DENSITY.reference).toBeLessThan(0.95); } });
});

describe("what is said of the engine is in the engine", () => {
  it("each cited line holds its text", () => { for (const s of F.FITTING_ENGINE_SOURCES) expect(readFileSync(join(ROOT, s.file), "utf8").split("\n")[s.line - 1], `${s.file}:${s.line}`).toContain(s.contains); });
  it("the page says that the engine has no fitter for this model, and that section 2 is no fit", () => { expect(step(3)).toMatch(/no fitter for extended UNIQUAC/); expect(step(2)).toMatch(/Nothing is fitted here/); });
});

describe("the promises made to the reader", () => {
  it("backpropagation comes after the hand work, and nowhere before", () => {
    expect(step(1) + step(2) + FITTING_OPENING).not.toMatch(/backpropagation/i); expect(step(3).indexOf("backpropagation")).toBeGreaterThan(step(3).indexOf("You have just used the chain rule"));
  });
  it("no word of the craft that was to be avoided", () => { for (const w of ["tensor", "epoch", "optimizer", "hyperparameter", "architecture", "regularization", "matrix completion", "embedding"]) { expect(text.toLowerCase(), w).not.toContain(w); expect(prose.toLowerCase(), w).not.toContain(w); } });
  it("nothing is said of where a real fit takes its measurements, and no share of systems inside a tolerance", () => {
    expect(text).not.toMatch(/data ?bank|\bDDB\b|handbook|data collection|collection of (published )?measurements|\bNIST\b/i); expect(text).not.toMatch(/% of (the |all )?(systems|mixtures|pairs|salts|measurements) /i);
  });
  it("an empty place for a real fit is never drawn, and a filled one needs its source", () => {
    expect(page).not.toMatch(/data-slot=/); expect(text).not.toMatch(/engine's own set/);
    expect(F.SLOTS.length).toBe(5); expect(F.filled(F.SLOTS).length).toBe(F.SLOTS.filter((s) => s.text).length);
    expect(F.filled([{ id: "a", text: "a number", source: null }, { id: "b", text: null, source: "x" }, { id: "c", text: "", source: "x" }])).toEqual([]);
  });
  it("the vector per species is said to carry over only as a form", () => { expect(step(5)).toMatch(/What carries over to a real model is only the form/); });
  it("seven questions, four distinct options each", () => { expect(FITTING_QUIZ.length).toBe(7); for (const q of FITTING_QUIZ) expect(new Set(q.options).size).toBe(4); });
});

describe("the page and its figures", () => {
  it("eight sections, eleven examples, six problems, nothing undefined", () => {
    expect(FITTING_STEPS.length).toBe(8); expect([...page.matchAll(/<h5[^>]*>Example (\d+)\./g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(6); expect(page).not.toMatch(/NaN(?!O)|undefined|Infinity/); expect(text).not.toMatch(/\d\.\d{9,}/);
  });
  it("every position of the first control can be drawn; on the slope two strips are level", () => {
    for (const axis of ["u0", "ut"] as const) F.scanRows(axis).forEach((r, index) => {
      const h = html(createElement(ScanFigure, { axis, index })); expect(h).not.toMatch(/NaN(?!O)/); expect(h).toContain(`data-selected="${r[axis]}"`); expect((h.match(/data-flat="yes"/g) ?? []).length).toBe(axis === "ut" ? 2 : 0);
    });
  });
  it("every position of the second control stands on its recorded fit", () => {
    for (const points of F.COUNTS) for (const balanced of [true, false]) { const h = html(createElement(BalanceFigure, { points, balanced })), r = F.fitAt(points, balanced); expect(h).toContain(`data-p="${r.p}" data-q="${r.q}"`); expect((h.match(/data-demand=/g) ?? []).length).toBe(3); expect(h).not.toMatch(/NaN(?!O)/); }
  });
  it("every position of the third control can be drawn, with the salts without a stable value marked", () => {
    for (const step of IDS) {
      const h = html(createElement(HiddenTiles, { step, pick: [2, 1], onPick: () => undefined })), c = html(createElement(HiddenFigure, { step }));
      expect((h.match(/data-loose="yes"/g) ?? []).length).toBe(F.freedom(step).loose); expect((h.match(/data-hide=/g) ?? []).length).toBe(25); expect((h.match(/aria-pressed="true"/g) ?? []).length).toBe(1);
      expect(c).toContain(`data-hidden="${step}"`); expect(h + c).not.toMatch(/NaN(?!O)/); expect((c.match(/data-median=/g) ?? []).length).toBe(5);
    }
  });
  it("the other figures draw the rows", () => {
    expect((html(createElement(OneBoxFigure)).match(/data-instrument=/g) ?? []).length).toBe(4);
    const r = html(createElement(RoutesFigure)); expect([...r.matchAll(/data-to-q="([-\d.]+)"/g)].map((m) => Number(m[1]))).toEqual([0, F.HAND[3]!.dq, -63]);
    const s = html(createElement(SaltsFigure)); expect((s.match(/data-role="used"/g) ?? []).length).toBe(3); expect(s).toContain('data-tile="KBr" data-role="gone"'); expect((s.match(/data-anion=/g) ?? []).length).toBe(5);
    expect(html(createElement(SearchFigure))).not.toMatch(/NaN(?!O)/); expect((html(createElement(ElectricFigure)).match(/data-measured=/g) ?? []).length).toBe(5); expect((html(createElement(MapFigure)).match(/data-entry=/g) ?? []).length).toBe(6);
  });
});
