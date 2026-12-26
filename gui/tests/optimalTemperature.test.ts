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
  optimalTemperature.test.ts -- the chapter `optimal-temperature` (BACKLOG
  C523).

  THE DEFECTS THIS WOULD CATCH: a word of the text (which way a program falls,
  which rule convicts which answer, which start ends in the wrong place, which
  method needs fewer runs) that a new recording contradicts; an answer called
  best that breaks the nesting rule; the extrapolated limit drifting away from
  the value of the minimum principle; a page formula that is not the engine's
  rate; a number typed in the text that is not the case's; a figure that
  cannot be drawn for a choice of its control.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/optimalTemperatureFacts.js";
import { FIGURE_IDS, KeptFigure, NestingFigure, RatioFigure, RunsFigure, StaircaseFigure, TrainFigure, VerdictFigure } from "../src/ui/methods/OptimalTemperatureFigures.js";
import { PROGRAM_LIMITS, PROGRAM_OPENING, PROGRAM_QUIZ, PROGRAM_STEPS } from "../src/ui/methods/optimalTemperatureLesson.js";
import { OptimalTemperatureTool } from "../src/ui/methods/OptimalTemperatureTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(OptimalTemperatureTool));
const falls = (T: readonly number[], tol = 0.05): boolean => T.every((t, i) => i === 0 || t < T[i - 1]! + tol);
const step = (n: number): string => PROGRAM_STEPS.find((s) => s.n === n)!.body;

/** The value of a temperature free at every point of the tube: the minimum principle solved OUTSIDE the engine (design note, section "checks"). */
const MINIMUM_PRINCIPLE = 0.55904;

describe("the answers called best", () => {
  it("obey the nesting rule, for the three methods and for every family", () => {
    for (const rows of [F.PIECES.nelderMead, F.PIECES.sqp, F.PIECES.interiorPoint, F.LOOSE["1e-5"], ...F.FAMILIES.map((q) => q.rows), ...F.FEED_ROWS.map((q) => q.rows)])
      for (const r of rows) expect(F.beatenBy(rows.map((q) => ({ n: q.n, J: q.J + (q.n === r.n ? 2e-7 : 0) })), r.n), `${r.n}`).toEqual([]);
    for (const r of F.SHIFT_PIECES) expect(F.beatenBy(F.SHIFT_PIECES.map((q) => ({ n: q.n, J: q.X })), r.n)).toEqual([]);
  });
  it("close the balance: A + B + C is the A that entered", () => {
    for (const r of [...F.PIECES.nelderMead, ...F.STARTS.hot, ...Object.values(F.ORDERS)]) expect(Math.abs(r.A + r.J + r.C - 1)).toBeLessThan(2e-5);
    for (const r of F.SINGLE) expect(Math.abs(r.A + r.B + r.C - 1)).toBeLessThan(2e-5);
  });
  it("the same yield from three methods", () => {
    for (const m of ["sqp", "interiorPoint"] as const) for (const r of F.PIECES[m]) expect(Math.abs(r.J - F.best(r.n).J)).toBeLessThan(5e-7);
  });
  it("the extrapolated limit stands with the minimum principle, solved outside the engine", () => {
    expect(Math.abs(F.LIMIT - MINIMUM_PRINCIPLE)).toBeLessThan(5e-5); expect(F.gap(5) / F.gap(10)).toBeGreaterThan(1.9); expect(F.gap(5) / F.gap(10)).toBeLessThan(2.1);
  });
  it("the page's Arrhenius law is the engine's", () => {
    for (const r of F.SINGLE) { expect(Math.abs(F.k1(r.T) / r.k1 - 1)).toBeLessThan(1e-4); expect(Math.abs(F.k2(r.T) / r.k2 - 1)).toBeLessThan(1e-4); }
  });
});

describe("the words of the sections", () => {
  it("opening: a prize of about 2 %, and small", () => { expect(F.GAIN_LIMIT).toBeGreaterThan(1.8); expect(F.GAIN_LIMIT).toBeLessThan(2.8); expect(PROGRAM_OPENING).toContain("The prize is small: about 2 %"); });
  it("1: A falls, C rises, B has one peak between them, and about three minutes in the tube", () => {
    const S = F.SINGLE, top = S.reduce((a, b) => (b.B > a.B ? b : a)), i = S.indexOf(top);
    for (let j = 1; j < S.length; j++) { expect(S[j]!.A).toBeLessThan(S[j - 1]!.A); expect(S[j]!.C).toBeGreaterThan(S[j - 1]!.C); if (j <= i) expect(S[j]!.B).toBeGreaterThan(S[j - 1]!.B); else expect(S[j]!.B).toBeLessThan(S[j - 1]!.B); }
    expect(Math.abs(top.T - F.best(1).T[0]!)).toBeLessThan(2); expect(S.every((r) => r.tau > 150 && r.tau < 185)).toBe(true); expect(F.best(1).J).toBeGreaterThanOrEqual(top.B);
    expect(F.best(1).A).toBeGreaterThan(0.1); expect(F.best(1).C).toBeGreaterThan(0.1);
  });
  it("2: φ is one at the entrance, and the exit mixture stops making B between 350 and 353 K", () => {
    expect(F.kept(300, 0)).toBe(1); expect(F.kept(400, 0)).toBe(1); expect(F.breakEven(F.EXIT_RATIO)).toBeGreaterThan(350); expect(F.breakEven(F.EXIT_RATIO)).toBeLessThan(353); expect(F.kept(F.breakEven(F.EXIT_RATIO), F.EXIT_RATIO)).toBeCloseTo(0, 9);
    expect(F.kept(F.best(10).T[9]!, F.EXIT_RATIO)).toBeCloseTo(0.5, 2); expect(F.kept(350, F.EXIT_RATIO)).toBeLessThan(0.1); expect(F.kept(350, F.EXIT_RATIO)).toBeGreaterThan(0);
  });
  it("3: every staircase falls, the first step climbs with the pieces and the last hardly moves", () => {
    for (const r of F.PIECES.nelderMead) expect(falls(r.T), `${r.n}`).toBe(true);
    const first = [2, 3, 5, 10, 20].map((n) => F.best(n).T[0]!), last = [3, 5, 10, 20].map((n) => F.best(n).T[n - 1]!);
    for (let i = 1; i < first.length; i++) expect(first[i]!).toBeGreaterThan(first[i - 1]!);
    expect(Math.max(...last) - Math.min(...last)).toBeLessThan(2); expect(first[4]! - first[1]!).toBeGreaterThan(8);
  });
  it("3: the reversed program is worse than one temperature, the first exchanger heats and the others cool", () => {
    expect(F.ORDERS.reversed.J).toBeLessThan(F.best(1).J); expect(F.DETAIL["3"].Q[0]!).toBeGreaterThan(0); expect(F.DETAIL["3"].Q[1]!).toBeLessThan(0); expect(F.DETAIL["3"].Q[2]!).toBeLessThan(0);
  });
  it("3: the program is ahead all along the tube after the entrance", () => {
    const p = F.DETAIL["10"].march, s = F.DETAIL["1"].march;
    for (const v of [0.5, 1, 2.5, 4, 5]) { const at = (m: readonly F.MarchPoint[]): number => m.filter((q) => q.v <= v + 1e-6).slice(-1)[0]!.b; expect(at(p), `${v} L`).toBeGreaterThan(at(s)); }
  });
  it("4: two pieces take almost half, each doubling about half of the rest, three pieces most", () => {
    expect(F.share(2)).toBeGreaterThan(0.4); expect(F.share(2)).toBeLessThan(0.5);
    for (const [a, b] of [[2, 4], [4, 8], [8, 16], [5, 10], [10, 20]] as const) { expect(F.gap(a) / F.gap(b)).toBeGreaterThan(1.7); expect(F.gap(a) / F.gap(b)).toBeLessThan(2.2); }
    expect(Math.abs(F.ORDERS.nested.J - F.best(3).J)).toBeLessThan(5e-8); expect(F.divisors(10)).toEqual([1, 2, 5]);
  });
  it("5: Nelder-Mead climbs fastest; a converged interior point needs the fewest runs", () => {
    const ratio = (m: F.Method): number => F.answer(F.PIECES[m], 12).runs / F.answer(F.PIECES[m], 2).runs;
    expect(ratio("nelderMead")).toBeGreaterThan(ratio("sqp"));
    for (const r of F.PIECES.interiorPoint.filter((q) => q.certified && q.n > 1)) { expect(r.runs, `${r.n}`).toBeLessThan(F.best(r.n).runs); const s = F.PIECES.sqp.find((q) => q.n === r.n); if (s) expect(r.runs).toBeLessThan(s.runs); }
    expect(F.PIECES.interiorPoint.some((r) => !r.certified)).toBe(true); expect(Math.max(...F.PIECES.sqp.map((r) => r.n))).toBe(12);
  });
  it("6: the loose search breaks the rule at twenty pieces and only there", () => {
    const rows = F.LOOSE["1e-3"]; expect(rows.filter((r) => F.beatenBy(rows, r.n).length > 0).map((r) => r.n)).toEqual([20]); expect(rows.every((r) => r.word === "converged")).toBe(true);
    expect(F.RESTART.loose.J).toBeGreaterThan(F.answer(rows, 10).J);
  });
  it("6: the hot start says converged below one temperature; warming its two cold pieces raises the yield", () => {
    expect(F.STUCK.word).toBe("converged"); expect(F.STUCK.J).toBeLessThan(F.best(1).J); expect(F.STUCK_PIECES.length).toBe(2);
    expect(F.ORDERS.nudged.J).toBeGreaterThan(F.STUCK.J); expect(F.ORDERS.repaired.J).toBeGreaterThan(F.ORDERS.nudged.J); expect(F.ORDERS.repaired.J).toBeLessThan(F.best(1).J); expect(falls(F.STUCK.T)).toBe(false);
    expect(F.CHECKED.word).toBe("converged"); expect(Math.abs(F.CHECKED.J - F.best(10).J)).toBeLessThan(1e-6);
  });
  it("6: three starts of four and the restart end at the same yield, 1 K costs less than 0.01 mol, two right answers with a bad word", () => {
    expect(F.START_CHOICES.filter((c) => Math.abs(c.row.J - F.best(10).J) < 1e-6).length).toBe(3); expect(Math.abs(F.RESTART.tight.J - F.best(10).J)).toBeLessThan(1e-6);
    expect(F.best(10).J - F.ORDERS.bumped.J).toBeLessThan(1e-4); expect(F.best(10).J - F.ORDERS.bumped.J).toBeGreaterThan(0);
    const s = F.answer(F.STARTS.hotSqp, 3); expect(Math.abs(s.J - F.best(3).J)).toBeLessThan(1e-6); expect(s.word).not.toBe("converged"); expect(s.why).toBe("line search failed");
    const i = F.answer(F.PIECES.interiorPoint, 1); expect(i.certified).toBe(false); expect(Math.abs(i.J - F.best(1).J)).toBeLessThan(5e-7);
  });
  it("6: the page convicts before it shows a right answer", () => { const a = page.indexOf('data-card="loose"'), b = page.indexOf('data-card="hot"'), c = page.indexOf('data-card="cure"'); expect(a).toBeGreaterThan(0); expect(a).toBeLessThan(b); expect(b).toBeLessThan(c); });
  it("7: equal energies give one yield from every start, one half", () => { for (const r of [...F.EQUAL, F.answer(F.family("1").rows, 10), F.EQUAL_TEN]) expect(Math.abs(r.J - 0.5)).toBeLessThan(1e-4); expect(F.bestInTime(2, 1)).toBeCloseTo(0.5, 12); });
  it("7: reversed energies: cold first, hot at the exit; the hot piece must be last; the short tube is hot everywhere", () => {
    const r = F.answer(F.family("0.5").rows, 3), t = F.answer(F.family("0.5").rows, 10);
    expect(r.T[0]!).toBeLessThan(301); expect(r.T[1]!).toBeLessThan(301); expect(r.T[2]!).toBeGreaterThan(340); expect(t.T.slice(0, 9).every((q) => q < 301)).toBe(true); expect(t.T[9]!).toBeGreaterThan(340);
    expect(F.ORDERS.hotFirst.J).toBeLessThan(F.ORDERS.hotMiddle.J); expect(F.ORDERS.hotMiddle.J).toBeLessThan(r.J);
    expect(F.SHORT_BEST[0]!.J).toBeGreaterThan(t.J); for (const q of F.SHORT_BEST) expect(q.T.every((v) => v > 399.5)).toBe(true);
    expect(Math.abs(F.bestInTime(F.REVERSE.k1, F.REVERSE.k2) - F.SHORT_BEST[0]!.J)).toBeLessThan(2e-3); expect(F.singleAt(400).tau / F.REVERSE.tau).toBeCloseTo(40, 0);
  });
  it("7: the staircase turns over between the ratios 0.5 and 1.5", () => { for (const id of ["1.5", "2", "3"]) expect(falls(F.answer(F.family(id).rows, 10).T), id).toBe(true); });
  it("8: the short tube meets equilibrium to the right of its peak and misses it to the left; the program falls", () => {
    const at = (r: readonly { T: number; X: number }[], T: number): number => r.find((q) => q.T === T)!.X;
    expect(at(F.SHIFT.long, 800) - at(F.SHIFT.single, 800)).toBeLessThan(5e-3); expect(at(F.SHIFT.long, 600) - at(F.SHIFT.single, 600)).toBeGreaterThan(0.2);
    for (const r of F.SHIFT_PIECES) expect(falls(r.T)).toBe(true);
  });
  it("9: the batch replay is the tube; the plant's temperatures do not fall step after step", () => {
    expect(Math.abs(F.BATCH.J - F.best(3).J)).toBeLessThan(2e-5); expect(falls(F.PLANT.T)).toBe(false); expect(F.PLANT.T.length).toBe(5);
  });
});

describe("the numbers typed in the text are the case's", () => {
  it("the specification", () => {
    expect([F.KIN.k1, F.KIN.k2, F.KIN.e1, F.KIN.e2, F.KIN.tRef, F.KIN.tFeed, F.KIN.tLo, F.KIN.tHi, F.KIN.feed]).toEqual([0.01, 0.005, 50, 100, 350, 300, 300, 400, 1]);
    const typed = new Set([...PROGRAM_STEPS.map((s) => s.body), PROGRAM_OPENING].join(" ").match(/\d+(\.\d+)?/g));
    expect([...typed].sort()).toEqual(["1", "2", "300", "350", "4", "400", "5", "6"]);
    expect(step(3)).toContain("between 300 and 400 K");
  });
  it("problem 5: a slower flow is cooler, a faster one gains more", () => {
    const [a, , , d] = F.FEED_ROWS; expect(F.answer(a!.rows, 1).T[0]!).toBeLessThan(F.best(1).T[0]!); expect(F.answer(d!.rows, 1).T[0]!).toBeGreaterThan(F.best(1).T[0]!); expect(F.gain(d!.rows)).toBeGreaterThan(F.gain(a!.rows));
  });
  it("seven questions, four distinct options each; the limits name the synthetic species", () => {
    expect(PROGRAM_QUIZ.length).toBe(7); for (const q of PROGRAM_QUIZ) expect(new Set(q.options).size).toBe(4); expect(new Set(PROGRAM_QUIZ.map((q) => q.correct)).size).toBe(4); expect(PROGRAM_LIMITS.some((l) => /invented for the page/.test(l.body))).toBe(true);
  });
});

describe("the page and its figures", () => {
  it("nine sections, twelve examples, five problems, every figure", () => {
    expect(PROGRAM_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]); expect([...page.matchAll(/Example (\d+)\./g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect((page.match(/data-problem=/g) ?? []).length).toBe(5); expect(page).not.toMatch(/NaN|undefined|Infinity/); expect(FIGURE_IDS.length).toBe(12);
  });
  it("the train shows three pieces and the nesting figure every number of pieces", () => {
    expect((html(createElement(TrainFigure)).match(/data-piece=/g) ?? []).length).toBe(3); expect((html(createElement(NestingFigure)).match(/data-n=/g) ?? []).length).toBe(F.COUNTS.length); expect((html(createElement(KeptFigure)).match(/data-mixture=/g) ?? []).length).toBe(3); expect((html(createElement(RunsFigure)).match(/data-method=/g) ?? []).length).toBe(3);
  });
  it("every choice of the controls can be drawn", () => {
    for (const n of F.COUNTS) expect(html(createElement(StaircaseFigure, { n }))).toContain(`data-steps="${n}"`);
    for (const q of F.FAMILIES) expect(html(createElement(RatioFigure, { id: q.id }))).not.toMatch(/NaN/);
    for (const c of F.START_CHOICES) expect(html(createElement(VerdictFigure, { row: c.row, name: c.T0, truth: true }))).not.toMatch(/NaN/);
  });
});
