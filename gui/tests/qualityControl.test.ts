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
  qualityControl.test.ts -- the chapter `quality-control` (BACKLOG C416).

  THE DEFECTS THIS WOULD CATCH: a word of the text (which input makes the
  variance, which makes the failures, which remedy the index ranks first and
  which leaves the fewest bad lots, where the valley moves when the catalyst
  dies) that a new recording contradicts; a set that is not the process as run
  with one change; a chart factor off in the fourth digit; a number typed in the
  text that the chapter does not declare; a figure that counts other lots than
  the table.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/qualityControlFacts.js";
import { ChartsFigure, CloudsFigure, DriftFigure, PROPOSALS, ProposalsFigure, SamplesFigure, TailFigure, TamperFigure, TwoLimitsFigure, ValleyFigure, valleySet } from "../src/ui/methods/QualityControlFigures.js";
import { QUALITY_LIMITS, QUALITY_OPENING, QUALITY_QUIZ, QUALITY_STEPS } from "../src/ui/methods/qualityControlLesson.js";
import { QualityControlTool } from "../src/ui/methods/QualityControlTool.js";
import { FAULT_DIAGNOSIS_STEPS } from "../src/ui/methods/faultDiagnosisLesson.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(QualityControlTool));
const step = (n: number): string => QUALITY_STEPS.find((s) => s.n === n)!.body;
const data = (h: string, attr: string): number[] => [...h.matchAll(new RegExp(`${attr}="([\\d.]+)"`, "g"))].map((m) => Number(m[1]));
const S = F.SETS, fails = (y: readonly number[], l = F.LIMIT): number => F.above(y, l);

describe("the recorded sets are what the chapter says", () => {
  it("4000 lots for the four sets whose tails are compared, the declared scatters and set points", () => {
    for (const k of ["asRun", "tightT", "moreSteam", "tightSteam"] as const) expect(S[k].length).toBe(4000);
    expect(F.BASE).toEqual({ T: 537, steam: 0.5, P: 1e6, activity: 1 }); expect(F.SCATTER).toEqual({ T: 6, steam: 0.005, P: 0.01, activity: 0.05 }); expect(F.CO_FEED).toBe(0.5);
    for (const k of F.INPUTS) { expect(F.Z[k].length).toBe(4000); expect(Math.abs(F.mean(F.Z[k]))).toBeLessThan(0.05); expect(Math.abs(F.sd(F.Z[k]) - 1)).toBeLessThan(0.04); }
  });
  it("the four inputs are independent", () => { for (const a of F.INPUTS) for (const b of F.INPUTS) if (a !== b) expect(Math.abs(F.correlation(F.Z[a], F.Z[b]))).toBeLessThan(0.05); });
  it("a lot with the temperature alone is the curve read at its temperature, a second route", () => {
    S.onlyT.forEach((v, i) => { const t = F.inputOf("T", i); if (t > 522) expect(Math.abs(v - F.coAt(t))).toBeLessThan(0.012); });
  });
  it("carbon: CO at equilibrium in the long reactor lies below the real one and grows with temperature", () => {
    F.CURVE_T.co.forEach((v, i) => expect(v).toBeGreaterThanOrEqual(F.CURVE_T.long[i]! - 1e-3));
    for (let i = 1; i < F.CURVE_T.long.length; i++) expect(F.CURVE_T.long[i]!).toBeGreaterThan(F.CURVE_T.long[i - 1]!);
  });
  it("without the drift the lots are those of the process as run", () => { expect(F.DRIFT.slice(0, F.DRIFT_SPEC.steady)).toEqual(F.AS_RUN.slice(0, F.DRIFT_SPEC.steady)); expect(F.TAMPER.co[0]).toBe(F.AS_RUN[0]); });
});

describe("the arithmetic of the page", () => {
  //  Values from an independent quadrature in Python: Gauss-Legendre, 600 points, over the density of the range.
  it("the factors of the charts to four digits", () => {
    const ref: Record<number, [number, number, number, number, number]> = { 2: [1.128379, 0.852502, 1.879971, 0, 3.266532], 3: [1.692569, 0.888368, 1.023327, 0, 2.574591], 4: [2.058751, 0.879808, 0.728597, 0, 2.282052], 5: [2.325929, 0.864082, 0.576819, 0, 2.114499], 10: [3.077506, 0.797051, 0.308264, 0.223023, 1.776977] };
    for (const c of F.CONSTANTS) [c.d2, c.d3, c.A2, c.D3, c.D4].forEach((v, i) => expect(Math.abs(v - ref[c.n]![i]!)).toBeLessThan(2e-5));
  });
  it("tail, run length, coin", () => {
    expect(F.upperTail(3)).toBeCloseTo(0.0013499, 7); expect(F.upperTail(-1)).toBeCloseTo(0.8413447, 6); expect(F.runLength(0)).toBeCloseTo(370.4, 1); expect(F.runLength(1)).toBeCloseTo(43.9, 1);
    expect(F.coin(10, 10)).toBeCloseTo(2 / 1024, 12); expect(F.coin(3, 4)).toBeCloseTo(10 / 16, 12); expect(F.coin(2, 4)).toBe(1);
  });
  it("skewness of a square is the root of 8 and the histogram loses no lot", () => {
    const z2 = F.Z.T.map((z) => z * z); expect(Math.abs(F.skewness(z2) - Math.sqrt(8))).toBeLessThan(0.4);
    expect(F.histogram(F.AS_RUN, 5.4, 7.1, 0.05).reduce((s, b) => s + b.n, 0)).toBe(4000);
  });
});

describe("the words of the sections", () => {
  const all = F.AS_RUN, n = all.length;
  it("opening and 1: 6.0 % on average, one in eighty fails, lots without memory, no failure in the first hundred", () => {
    expect(F.mean(all).toFixed(1)).toBe("6.0"); expect(Math.abs(n / fails(all) - 80)).toBeLessThan(5); expect(QUALITY_OPENING).toContain("about one lot in eighty");
    const first = all.slice(0, 100); expect(fails(first)).toBe(0); expect(Math.abs(F.correlation(all.slice(1), all.slice(0, -1)))).toBeLessThan(0.04); expect(Math.abs(F.correlation(all, all.map((_, i) => i)))).toBeLessThan(0.04);
    expect(Math.max(...first) - F.mean(first)).toBeGreaterThan(1.15 * (F.mean(first) - Math.min(...first)));
  });
  it("2: five lots scatter over the whole band and beyond, a hundred stay close", () => {
    const s = (k: number): number[] => F.samples(all, k).slice(0, 40).map(F.sd), five = s(5), hundred = s(100), S0 = F.sd(all);
    expect(Math.min(...five)).toBeLessThan(0.35 * S0); expect(Math.max(...F.samples(all, 5).map(F.sd))).toBeGreaterThan(2 * S0); for (const v of hundred) expect(Math.abs(v / S0 - 1)).toBeLessThan(0.4);
    const m = F.middle(F.samples(all, 100).map(F.sd)), r = F.sRange(100); expect(m[1] - m[0]).toBeGreaterThan(S0 * (r[1] - r[0]));
  });
  it("3: the two upper lines almost coincide; the drawn lots hold both kinds of high lots; false alarms only above", () => {
    expect(F.CONTROL.high - F.LIMIT).toBeGreaterThan(0); expect(F.CONTROL.high - F.LIMIT).toBeLessThan(0.1);
    const w = all.slice(F.WINDOW - 1, F.WINDOW + 99); expect(w.filter((v) => v > F.LIMIT && v <= F.CONTROL.high).length).toBeGreaterThan(1); expect(fails(w, F.CONTROL.high)).toBeGreaterThan(1);
    expect(F.below(all, F.CONTROL.low)).toBe(0); expect(fails(all, F.CONTROL.high)).toBeGreaterThan(4 * n * F.upperTail(3));
  });
  it("4: the lots lean left, stretch right, and fail far more often than the index says; the distance grows further out", () => {
    expect(F.skewness(all)).toBeGreaterThan(0.5); const c = F.cpkOf(all, F.LIMIT), g = (l: number): number => fails(all, l) / n / F.gaussFails(F.cpkOf(all, l));
    expect(fails(all) - n * F.gaussFails(c)).toBeGreaterThan(5 * F.countError(fails(all)) - 1); expect(g(6.5)).toBeGreaterThan(2); expect(g(6.7)).toBeGreaterThan(g(6.5)); expect(g(6.9)).toBeGreaterThan(g(6.7));
  });
  it("5: flat at 537 K, straight at 550 K; slopes hold there and not here; the cold wall is the steeper", () => {
    expect(Math.abs(F.slopeStep(537, "T"))).toBeLessThan(0.1 * F.bend(537, "T") + 0.002); expect(F.slopeStep(550, "T")).toBeGreaterThan(5 * F.bend(550, "T"));
    expect(Math.abs(F.sBySlopes(550) / F.sd(S.at550) - 1)).toBeLessThan(0.03); expect(F.sBySlopes(537) / F.sd(all)).toBeLessThan(0.8);
    expect(F.coAt(519)).toBeGreaterThan(F.coAt(555) + 0.2); expect(F.skewness(S.onlyT)).toBeGreaterThan(2); expect(F.skewness(S.at550)).toBeLessThan(0.5);
    const c = F.bend(537, "T"); expect(F.mean(S.onlyT) - F.slopeRows(537).base).toBeCloseTo(c, 1); expect(F.sd(S.onlyT)).toBeGreaterThan(Math.SQRT2 * c); expect(F.sd(S.onlyT)).toBeLessThan(1.2 * Math.SQRT2 * c);
  });
  it("6: steam and temperature share the variance; only the temperature fails; the cup hides from the correlation", () => {
    expect(Math.abs(F.share("steam") - F.share("T"))).toBeLessThan(0.08); for (const k of ["P", "activity"] as const) expect(F.share(k)).toBeLessThan(0.2);
    expect([fails(S.onlySteam), fails(S.onlyP), fails(S.onlyActivity)]).toEqual([0, 0, 0]); expect(fails(S.onlyT)).toBeGreaterThan(0);
    const T = all.map((_, i) => F.inputOf("T", i)); expect(Math.abs(F.correlation(T, all))).toBeLessThan(0.1); expect(F.correlation(T.map((t) => (t - 537) ** 2), all)).toBeGreaterThan(0.5); expect(F.correlation(all.map((_, i) => F.inputOf("steam", i)), all)).toBeLessThan(-0.6);
    const far = F.FAILED.filter((i) => Math.abs(T[i]! - 537) > 9).length, cold = F.FAILED.filter((i) => T[i]! < 537).length; expect(far / F.FAILED.length).toBeGreaterThan(0.9); expect(cold / F.FAILED.length).toBeGreaterThan(0.7);
  });
  it("7: the index puts more steam first, the lots put the steadier temperature first, and luck does not explain it", () => {
    const c = (k: F.SetId): number => F.cpkOf(S[k], F.LIMIT); expect(c("moreSteam")).toBeGreaterThan(c("tightT") + 3 * F.bissell(c("tightT"), n)); expect(c("tightT")).toBeGreaterThan(c("tightSteam"));
    expect(fails(S.tightT)).toBeLessThan(fails(S.moreSteam)); expect(fails(S.moreSteam)).toBeLessThan(fails(all, F.WIDER_LIMIT)); expect(fails(all, F.WIDER_LIMIT)).toBeLessThan(fails(S.tightSteam)); expect(fails(S.tightSteam)).toBeLessThan(fails(all));
    const p = F.paired("moreSteam", "tightT"); expect(p.onlyA + p.both).toBe(fails(S.moreSteam)); expect(p.onlyB + p.both).toBe(fails(S.tightT)); expect(F.coin(p.onlyA, p.onlyA + p.onlyB)).toBeLessThan(0.01);
  });
  it("7: with twice the scatter in the steam the steam loop comes first", () => {
    const first = all.slice(0, S.wild.length); expect(fails(first)).toBeLessThan(fails(S.wildTightT)); expect(fails(S.wildTightT)).toBeLessThan(fails(S.wild)); expect(step(7)).toMatch(/twice the scatter in the steam/);
  });
  it("8: some forty single lots, about six averages of four; the tail alarms on the high side", () => {
    expect(F.runLength(1)).toBeGreaterThan(40); expect(F.runLength(1)).toBeLessThan(48); expect(Math.round(F.runLength(1, 4))).toBe(6);
    const c = F.averagesAndRanges(all, 5); expect(c.averages.filter((v) => v > c.average.high).length).toBeGreaterThan(c.averages.filter((v) => v < c.average.low).length); expect(Math.abs(c.sigma / F.sd(all) - 1)).toBeLessThan(0.05);
  });
  it("8: the drift crosses the limit, stays above the center line, and moves the floor of the valley up and to the right", () => {
    const q = F.singles(F.DRIFT.slice(0, F.DRIFT_SPEC.steady)), over = F.DRIFT.flatMap((v, i) => (v > q.high ? [i + 1] : [])); expect(over[0]!).toBeGreaterThan(F.DRIFT_SPEC.steady);
    expect(q.high - F.AS_RUN[over[0]! - 1]!).toBeGreaterThan(0); expect(q.high - F.AS_RUN[over[0]! - 1]!).toBeLessThan(0.02); expect(F.AS_RUN[over[1]! - 1]!).toBeLessThan(q.high - 0.2);
    const run = F.runAbove(F.DRIFT, q.center, 8, F.DRIFT_SPEC.steady + 1)!; expect(F.DRIFT.slice(run).every((v) => v > q.center)).toBe(true);
    const old = F.CURVE_T.old, floor = Math.min(...old); expect(F.CURVE_T.T[old.indexOf(floor)]!).toBeGreaterThan(540); expect(floor).toBeGreaterThan(Math.min(...F.CURVE_T.co)); expect(floor).toBeLessThan(F.CURVE_ACTIVITY.co[F.CURVE_ACTIVITY.activity.indexOf(0.7)]!);
  });
  it("9: the corrected lots have the same mean and nearly twice the variance", () => {
    const left = all.slice(0, F.TAMPER.co.length), r = (F.sd(F.TAMPER.co) / F.sd(left)) ** 2; expect(Math.abs(F.mean(left) - F.mean(F.TAMPER.co))).toBeLessThan(0.01); expect(r).toBeGreaterThan(1.6); expect(r).toBeLessThan(2.2);
    F.TAMPER.steam.slice(1).forEach((w, i) => expect(Math.abs(w - F.TAMPER.steam[i]! * (1 + (F.TAMPER.co[i]! - F.TAMPER_SPEC.target) / F.TAMPER_SPEC.gain))).toBeLessThan(2e-5));
  });
});

describe("what is typed, and what is said about it", () => {
  it("the numbers in the running text are declared by the chapter or elementary", () => {
    const typed = new Set([...QUALITY_STEPS.map((s) => s.body), QUALITY_OPENING].join(" ").match(/\d+(\.\d+)?/g));
    expect([...typed].sort()).toEqual(["0.5", "1", "1.5", "2", "4", "2.5", "25", "3", "370", "5", "537", "550", "6", "6.0", "6.3", "6.5", "6.6", "7", "8", "9", "95"].sort());
  });
  it("the scatters are declared, the rate law is illustrative, the ranking depends on both, and no change is called cheapest", () => {
    expect(step(1)).toMatch(/declared by the chapter/); expect(QUALITY_STEPS[0]!.note).toMatch(/illustrative/); expect(step(5)).toMatch(/illustrative rate law/); expect(step(7)).toMatch(/ranking belongs to the declared scatters/);
    expect(QUALITY_LIMITS[1]!.body).toMatch(/nothing in the chapter is validated against a plant/); expect(step(7)).toMatch(/cheapest depends on the price/); expect(page.match(/cheapest/g)!.length).toBe(1);
  });
  it("small counts carry their uncertainty", () => { expect(page).toContain("11 ± 3"); expect(page).toContain("1 ± 1"); expect(page).toContain("51 ± 7"); });
  it("fault diagnosis points here for the factors and the capability", () => { expect(FAULT_DIAGNOSIS_STEPS.find((s) => s.n === 13)!.body).toMatch(/quality control goes on from here/); });
  it("four distinct options per question, one of them correct", () => { for (const q of QUALITY_QUIZ) { expect(new Set(q.options).size).toBe(4); expect(q.options[q.correct]).toBeTruthy(); } expect(QUALITY_QUIZ.length).toBe(7); });
});

describe("the page and its figures", () => {
  it("nine sections, ten examples, four problems", () => {
    expect(QUALITY_STEPS.length).toBe(9); expect([...page.matchAll(/Example (\d+)\. [A-Z]/g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(4); expect(page).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("the figures draw the recorded lots, all of them", () => {
    expect(data(html(createElement(TailFigure)), "data-bin").reduce((s, v) => s + v, 0)).toBe(4000);
    const clouds = data(html(createElement(CloudsFigure)), "data-count"); expect(clouds).toEqual([4000 - F.FAILED.length, F.FAILED.length, 4000 - F.FAILED.length, F.FAILED.length]);
    for (const moving of ["T", "all"] as const) { const h = html(createElement(ValleyFigure, { moving })); expect(data(h, "data-n").reduce((s, v) => s + v, 0)).toBeGreaterThan(0.985 * (S[valleySet(537, moving)].length + S[valleySet(550, moving)].length)); expect(h).not.toMatch(/NaN/); }
    for (const p of PROPOSALS) for (const l of [F.LIMIT_KNOB.min, F.LIMIT, F.LIMIT_KNOB.max]) { const h = html(createElement(ProposalsFigure, { set: p.id, limit: l })); expect(data(h, "data-failed")).toEqual(PROPOSALS.map((q) => fails(S[q.id], l))); expect(h).not.toMatch(/NaN/); }
    for (const k of [5, 25, 100]) expect(html(createElement(SamplesFigure, { n: k }))).not.toMatch(/NaN/);
    for (const h of [html(createElement(TwoLimitsFigure, { from: F.WINDOW, limits: F.CONTROL })), html(createElement(ChartsFigure)), html(createElement(DriftFigure)), html(createElement(TamperFigure))]) expect(h).not.toMatch(/NaN/);
  });
});
