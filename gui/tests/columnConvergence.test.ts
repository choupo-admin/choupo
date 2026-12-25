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
  columnConvergence.test.ts -- the chapter `column-convergence` (BACKLOG C546).

  THE DEFECTS THIS WOULD CATCH: a count, a threshold or a direction of the text
  (which start works, how far the front moves, which curve is flat, which run
  is refused) that a new recording contradicts; a norm or a balance that the
  rows no longer give; a figure drawn from something else than the rows; a
  control that offers a run or an iterate that was not recorded.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/columnConvergenceFacts.js";
import { FIGURE_IDS, FloorFigure, FrontFigure, LadderFigure, LiquidsFigure, SixRowsFigure, StallFigure, TravelFigure } from "../src/ui/methods/ColumnConvergenceFigures.js";
import { CONVERGENCE_LIMITS, CONVERGENCE_OPENING, CONVERGENCE_QUIZ, CONVERGENCE_STEPS } from "../src/ui/methods/columnConvergenceLesson.js";
import { ColumnConvergenceTool } from "../src/ui/methods/ColumnConvergenceTool.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(ColumnConvergenceTool));
const step = (n: number): string => { const s = CONVERGENCE_STEPS.find((q) => q.n === n)!; return `${s.body} ${s.note ?? ""}`; };
const data = (h: string, attr: string): number[] => [...h.matchAll(new RegExp(`${attr}="(-?[\\d.e-]+)"`, "g"))].map((m) => Number(m[1]));
const last = <A,>(v: readonly A[]): A => v[v.length - 1]!;

describe("the page's arithmetic against the rows", () => {
  it("the printed norm of every iterate of the small column is the norm of its six rows (stored with four digits)", () => {
    for (const q of F.ITERATES) expect(Math.abs(F.norm(q.rows) - q.norm)).toBeLessThan(5e-4 * q.norm + 1e-12);
  });
  it("the reboiler's row by hand is the row of the run", () => { expect(F.reboilerRow().row).toBeCloseTo(F.ITERATES[0]!.rows[4]!, 2); expect(F.reboilerRow().y3).toBeGreaterThan(1); });
  it("the products of every rate close the toluene balance of the column", () => {
    for (const r of F.SWEEP) expect(Math.abs(r.D * r.xD + (F.FEED - r.D) * r.xB - F.FEED_LIGHT)).toBeLessThan(2e-3);
  });
  it("the balance by hand gives the impure product", () => { for (const d of [48, 49]) expect(F.byBalance(d).xB).toBeCloseTo(F.atD(d).xB, 3); for (const d of [51, 52, 55]) expect(F.byBalance(d).xD).toBeCloseTo(F.atD(d).xD, 3); });
  it("total iterations are the sum over the attempts", () => { for (const r of F.SWEEP) expect(r.attempts.reduce((s, a) => s + a.iterations, 0)).toBe(r.iterations); });
});

describe("the words of the sections", () => {
  it("opening: 49 at once, 50 a second start, 51 four; the change is 2 % of the feed", () => {
    expect([49, 50, 51].map((d) => F.atD(d).attempts.length)).toEqual([1, 2, 4]); expect((51 - 49) / F.FEED).toBeCloseTo(0.02, 9); expect(CONVERGENCE_OPENING).toContain("2 % of the feed");
  });
  it("1: the longest bars belong to the reboiler, whose vapor sums to more than one", () => {
    const r = F.ITERATES[0]!.rows.map(Math.abs); expect(Math.min(r[4]!, r[5]!)).toBeGreaterThan(Math.max(...r.slice(0, 4))); expect(F.ITERATES[0]!.rows[5]!).toBeGreaterThan(0.5);
    expect(F.ITERATES[0]!.x[2]).toBeCloseTo(0.5, 6); expect(F.ITERATES[0]!.T[2]).toBeCloseTo(380, 0);
  });
  it("2: the sweeps become ten times as many from 3 to 15 stages, Newton needs one more; both sweeps are straight lines", () => {
    expect(F.MODELS.sweeps.length / F.SMALL.sweeps.length).toBeGreaterThan(9.5); expect(F.MODELS.sweeps.length / F.SMALL.sweeps.length).toBeLessThan(11.5);
    expect(F.MODELS.newton.length - F.SMALL.newton.length).toBe(1);
    expect(F.ratio(F.MODELS.sweeps, 20, 70)).toBeCloseTo(F.ratio(F.MODELS.sweeps, 70, 130), 1); expect(F.LONG_RATIO).toBeGreaterThan(0.88); expect(F.LONG_RATIO).toBeLessThan(0.91);
    const n = F.SMALL.newton; expect(n[3]!).toBeLessThan(n[2]! ** 2);
  });
  it("3: the first solve ends under the tolerance, the second starts far above and needs four iterations", () => {
    expect(last(F.MODELS.fullSeed)).toBeLessThan(F.TOLERANCE); expect(F.MODELS.fullLast[0]!).toBeGreaterThan(1e-3); expect(F.MODELS.fullLast.length - 1).toBe(4); expect(last(F.MODELS.fullLast)).toBeLessThan(F.TOLERANCE);
    expect(step(3)).toContain("Four iterations"); expect(F.MODELS.xD.full).toBeLessThan(F.MODELS.xD.newton);
  });
  it("4: low front below 50, high above, near stage 11 at 50; 18 stages in two kmol/h", () => {
    for (const r of F.SWEEP) if (r.front !== null) { if (r.D < 50) expect(r.front).toBeGreaterThan(18); if (r.D > 50) expect(r.front).toBeLessThan(2); }
    expect(Math.round(F.ANSWER.front!)).toBe(11); expect(Math.round(F.atD(49).front! - F.atD(51).front!)).toBe(18); expect(step(4)).toContain("18 stages");
  });
  it("5: the start is a ramp from 295 to 315 K; from iteration 20 the front climbs slowly while the norm falls", () => {
    expect(F.STALL.T[0]![0]).toBeCloseTo(295, 0); expect(last(F.STALL.T[0]!)).toBeCloseTo(315, 0); expect(F.STALL.T[5]!.slice(0, 19).every((t) => t < 382)).toBe(true);
    for (let k = 20; k < F.LAST; k++) { expect(F.STALL.norm[k + 1]!).toBeLessThanOrEqual(F.STALL.norm[k]! * 1.0001); expect(F.STALL.front[k + 1]!).toBeLessThanOrEqual(F.STALL.front[k]! + 1e-6); }
    const fall = F.STALL.norm[0]! / last(F.STALL.norm); expect(fall).toBeGreaterThan(70); expect(fall).toBeLessThan(110);
    expect(F.CRAWL.moved / (F.CRAWL.moved + F.CRAWL.left)).toBeLessThan(0.2); expect(F.STALL.cut[40]!).toBeCloseTo(0.05, 2); expect(last(F.STALL.cure.norm)).toBeLessThan(F.TOLERANCE);
  });
  it("6: one color below 50, rising toward 50; all four attempts above 50, the last one thin", () => {
    const low = F.SWEEP.filter((r) => r.D < 50), high = F.SWEEP.filter((r) => r.D > 50);
    for (const r of low) expect(r.attempts.length).toBe(1); for (let i = 1; i < low.length; i++) { expect(low[i]!.iterations).toBeGreaterThan(low[i - 1]!.iterations); }
    for (const r of high) { expect(r.attempts.map((a) => a.start)).toEqual(["default", "thermodynamic", "march", "march-tight"]); expect(last(r.attempts).iterations).toBeLessThan(5); expect(last(r.attempts).first).toBeLessThan(1.01e-5); }
    const near = low.filter((r) => r.front !== null); for (let i = 1; i < near.length; i++) expect(near[i]!.front!).toBeLessThan(near[i - 1]!.front!);
    const steps = high.map((r) => last(r.attempts).steps!); expect([...steps].sort((a, b) => b - a)).toEqual(steps);
  });
  it("7: under 0.15 stages all work, beyond half a stage none, one stall in between", () => {
    expect(F.MOVES.length).toBe(F.NEAR.length + F.BETWEEN.length + F.FAR.length); expect(F.NEAR.every((s) => s.converged)).toBe(true); expect(F.FAR.every((s) => !s.converged && s.iterations === F.BUDGET)).toBe(true);
    expect(F.BETWEEN.filter((s) => !s.converged).length).toBe(1); expect(F.SMALLEST_STALLED.first).toBeLessThan(F.LARGEST_CONVERGED.first / 100);
    expect(F.startAt(49, 48).converged).toBe(true); expect(F.startAt(49.9, 49).converged).toBe(false);
  });
  it("7: the word is enough up to 50 and not above; 52 serves 51", () => {
    for (const s of F.STARTS.filter((q) => q.start === "thermodynamic")) { expect(s.converged, `${s.D}`).toBe(s.D <= 50); if (s.D > 50 && s.front0 && s.front1) expect(Math.abs(s.front0 - s.front1)).toBeGreaterThan(1.5); }
    expect(F.startAt(51, 52).converged).toBe(true); expect(F.startAt(51, 50).converged).toBe(false); expect(F.startAt(50, 49).solved).toBe(false); expect(F.SEEDED51.converged).toBe(true);
    expect(F.other(50, "march").converged).toBe(true); expect(F.other(51, "march").converged).toBe(false);
  });
  it("8: three curves still fall when given up, the lowest is flat for sixty iterations, and moving the rate cures it", () => {
    const flat = F.ATTEMPTS25[3]!; expect(flat[15]! / last(flat)).toBeLessThan(1.02); expect(flat[0]! / flat[15]!).toBeGreaterThan(2); expect(last(flat) / F.TOLERANCE).toBeGreaterThan(100);
    for (const v of F.ATTEMPTS25.slice(0, 3)) { expect(last(v)).toBeGreaterThan(1e-3); expect(last(v) / v[60]!).toBeLessThan(0.99); }
    expect(F.CONDITION25).toBeLessThan(1e9); for (const r of F.SHORTER) expect(r.converged).toBe(r.D !== 50);
    const a = last(F.ANSWER.attempts).last; expect(a).toBeLessThan(F.TOLERANCE); expect(a).toBeGreaterThan(0.9 * F.TOLERANCE);
    expect(last(F.SWEEP_FLOOR).balance / F.SWEEP_FLOOR.find((q) => q.pass === 20)!.balance).toBeCloseTo(1, 1);
  });
  it("9: far under the tolerance, all twelve liquids below zero; the two-liquid column is isothermal", () => {
    expect(last(F.LIQUIDS.norm)).toBeLessThan(1e-12); expect(F.LIQUIDS.tms.length).toBe(12); expect(F.LIQUIDS.tms.every((v) => v < 0)).toBe(true); expect(F.LIQUIDS.two.converged).toBe(true);
    expect(new Set(F.LIQUIDS.two.stages.map((s) => s.T.toFixed(2))).size).toBe(1); expect(last(F.LIQUIDS.two.stages).share).toBeGreaterThan(F.LIQUIDS.two.stages[0]!.share);
    expect(F.LIQUIDS.two.stages[0]!.x1).toBeGreaterThan(F.LIQUIDS.two.stages[0]!.x2);
    expect(last(F.LIQUIDS.norm)).toBeLessThan(last(F.SMALL.newton));          // "as clean a finish as that of section 2"
  });
  it("the slopes: the same iterations, about half the evaluations", () => { expect(F.JACOBIAN.analytic.iterations).toBe(F.JACOBIAN.numerical.iterations); expect(F.JACOBIAN.analytic.residuals / F.JACOBIAN.numerical.residuals).toBeCloseTo(0.54, 1); });
});

describe("the figures draw the rows", () => {
  it("six rows", () => expect(data(html(createElement(SixRowsFigure)), "data-row")).toEqual(F.ITERATES[0]!.rows));
  it("the fronts and the stall at both ends of their controls", () => {
    for (const i of [0, F.SWEEP.length - 1]) expect(data(html(createElement(FrontFigure, { index: i })), "data-front-of")).toEqual([F.SWEEP[i]!.D]);
    for (const k of [0, F.LAST]) { const h = html(createElement(StallFigure, { k })); expect(data(h, "data-iterate")).toEqual([k]); expect(h).not.toContain("NaN"); }
  });
  it("the ladder, the starts and the tangent-plane distances", () => {
    expect(data(html(createElement(LadderFigure)), "data-iterations").reduce((a, b) => a + b, 0)).toBe(F.SWEEP.reduce((s, r) => s + r.iterations, 0));
    const h = html(createElement(TravelFigure)); expect(data(h, "data-move").length).toBe(F.MOVES.length); expect([...h.matchAll(/data-stalled/g)].length).toBe(F.MOVES.filter((s) => !s.converged).length);
    expect(data(html(createElement(LiquidsFigure)), "data-tm")).toEqual(F.LIQUIDS.tms); expect(html(createElement(FloorFigure))).not.toContain("NaN");
  });
});

describe("the page", () => {
  it("shows nine figures, nine examples, four problems, a quiz of seven and the limits", () => {
    for (const id of FIGURE_IDS) expect(page, id).toContain(id); for (let n = 1; n <= 9; n++) expect(page).toContain(`Example ${n}.`);
    expect([...page.matchAll(/data-problem="/g)].length).toBe(4); expect(CONVERGENCE_QUIZ.length).toBe(7); expect(CONVERGENCE_LIMITS.length).toBe(5); expect(page).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("the controls choose recorded rows only", () => {
    expect([F.ITERATE_KNOB.min, F.ITERATE_KNOB.max, F.ITERATE_KNOB.step]).toEqual([0, F.STALL.T.length - 1, 1]);
    expect(F.SWEEP[F.RATE_START]!.D).toBe(50);
  });
  it("a stall is not called a singular matrix, and what is not known is said", () => {
    expect(step(8)).toContain("Is the matrix of the Newton step singular?  The diagnosis answers no."); expect(CONVERGENCE_LIMITS.find((l) => l.id === "floor")!.body).toContain("do not explain");
  });
});
