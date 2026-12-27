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
  loopInstruments.test.ts -- the chapter `loop-instruments` (BACKLOG C1062).

  THE DEFECTS THIS WOULD CATCH: a sentence (the panel hides a part of the swing,
  the tube never settles, derivative action shakes the jacket, the filter calms
  the reading and not the reactor, the jacket at its limit leaves an error) that a
  new recording contradicts; a hand result that stops agreeing with the run
  printed beside it; a number typed in the text that the chapter does not
  declare; a vessel shown as if the engine had a sensor model; a figure that
  leaves a recorded curve out.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/loopInstrumentsFacts.js";
import { FIT_T, SETPOINT, statsOf } from "../src/ui/methods/plantTestFacts.js";
import { FilterFigure, LimitFigure, LineFigure, LoopDrawing, NoiseFigure, PocketFigure, RemedyFigure, SamplingFigure, SpeedFigure, WrongFigure } from "../src/ui/methods/LoopInstrumentsFigures.js";
import { LOOP_INSTRUMENTS_LIMITS, LOOP_INSTRUMENTS_OPENING, LOOP_INSTRUMENTS_QUIZ, LOOP_INSTRUMENTS_STEPS } from "../src/ui/methods/loopInstrumentsLesson.js";
import { LoopInstrumentsTool } from "../src/ui/methods/LoopInstrumentsTool.js";
import { PLANT_TEST_LIMITS } from "../src/ui/methods/plantTestLesson.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(LoopInstrumentsTool));
const step = (n: number): string => LOOP_INSTRUMENTS_STEPS.find((s) => s.n === n)!.body;
const count = (h: string, re: RegExp): number => (h.match(re) ?? []).length;
const near = (a: number, b: number, rel: number): void => expect(Math.abs(a / b - 1)).toBeLessThan(rel);

describe("the perfect loop and the pocket", () => {
  it("starts from the plant and the numbers of the chapter Test and tune", () => {
    near(F.BASE.K, FIT_T.K, 1e-4); near(F.BASE.tau, FIT_T.tau, 1e-4); expect(SETPOINT).toBeGreaterThan(0); expect(statsOf("zn").overshoot).toBeGreaterThan(0);
    near(F.BASE.tight, F.BASE.tau / (F.BASE.K * (F.BASE.tau / 4)), 1e-3); near(F.BASE.tight, 4 * F.BASE.gentle, 1e-4); near(F.PUSH, 20, 0.001); near(F.BASE.feedFrom + F.PUSH, F.pocket(0).stats.high, 1e-4);
  });
  it("without a pocket nothing overshoots and three response times are enough", () => { const s = F.pocket(0).stats; expect(s.overshoot).toBeLessThan(0.5); near(s.settles!, 0.75 * F.BASE.tau, 0.15); });
  it("the rule makes the loop one exponential, and the engine's run lies on it", () => {
    for (const k of F.SPEEDS) { const { Kc, lambda } = F.speedOf(k); near(F.rate(Kc) * lambda, 1, 1e-3); } near(F.speedOf(4).Kc, F.BASE.tight, 1e-3);
    const c = F.pocket(0).curve; c.T.slice(0, 31).forEach((v, i) => expect(Math.abs((v - F.BASE.T) / F.STEP - (1 - Math.exp(-(i * c.dt) / F.speedOf(4).lambda)))).toBeLessThan(0.04));
  });
  it("the two maxima come at different instants, and at the second one reactor and reading are equal", () => {
    for (const t of F.LAGS.slice(1)) { const q = F.tops(t); expect(q.reading).toBeGreaterThan(q.reactor); expect(Math.abs(q.then - Math.max(...F.pocket(t).curve.pv))).toBeLessThan(0.2); }
  });
  it("a slower pocket makes the reactor swing more and hides a larger part of it, and the reactor passes the setpoint before 10 s", () => {
    const p = F.LAGS.slice(1).map((t) => F.pocket(t)); p.forEach((q, i) => {
      expect(q.stats.overshoot).toBeGreaterThan(q.stats.seen); expect(q.passes!).toBeLessThan(10); near(q.stats.seen, F.linearSeen(q.tau), 0.65); expect(Math.abs(q.stats.seen - F.linearSeen(q.tau))).toBeLessThan(8);   // the linear loop without sampling
      if (i) { const before = p[i - 1]!.stats; expect(q.stats.seen / q.stats.overshoot).toBeLessThan(before.seen / before.overshoot); expect(q.stats.overshoot).toBeGreaterThan(before.overshoot); expect(q.stats.settles!).toBeGreaterThan(before.settles!); }
    });
    const slow = F.pocket(120).stats; expect(slow.peak / slow.peakSeen).toBeGreaterThan(4.6); expect(slow.peak / slow.peakSeen).toBeLessThan(5);
  });
});

describe("the tube and the remedies", () => {
  it("one vessel never turns the wave by half a turn, five do and send it back larger; the run never settles, with the jacket at both limits", () => {
    expect(F.halfTurn(30, 1)).toBeUndefined(); expect(F.turn(1e6, 30, 1)).toBeLessThan(90); const w = F.halfTurn(30, 5)!; expect(F.turn(w, 30, 5)).toBeCloseTo(90, 9);
    expect(F.comesBack(w, F.BASE.tight, 30, 5)).toBeGreaterThan(2); expect(F.comesBack(F.halfTurn(30, 0)!, F.BASE.tight, 30, 0)).toBeGreaterThan(F.comesBack(w, F.BASE.tight, 30, 5)); expect(F.comesBack(w, F.BASE.gentle, 30, 5)).toBeLessThan(0.6);
    expect(F.LINE.stats.settles).toBeNull(); expect([F.LINE.stats.low, F.LINE.stats.high]).toEqual(F.BASE.jacket); expect(F.LINE.lastSwing).toBeGreaterThan(50); expect(F.LINE.gentle.settles).not.toBeNull();
    expect(F.LINE.taus.reduce((a, b) => a + b, 0)).toBe(30);
  });
  it("the gain by hand is the one that was run; both remedies cut the swing to about a third or less, and pay or gain after the colder feed", () => {
    const { tight, gentle, derivative, margin, marginKc } = F.REMEDIES; near(F.marginGain(30), marginKc, 1e-3); near(marginKc / F.BASE.tight, 1 / 3, 0.06); expect(margin.stats.overshoot).toBeGreaterThan(40);
    for (const r of [gentle, derivative]) expect(r.stats.overshoot / tight.stats.overshoot).toBeLessThan(0.36);
    expect(gentle.stats.dip!).toBeLessThan(tight.stats.dip!); expect(derivative.stats.dip!).toBeGreaterThan(tight.stats.dip! / 2 - 0.01); expect(tight.stats).toEqual(F.pocket(30).stats);
  });
});

describe("the wrong reading, the noise and the filter", () => {
  it("the reading rests on the setpoint and the reactor carries the error of the heat balance", () => {
    for (const r of F.WRONG.rows) { expect(r.reading).toBeCloseTo(F.BASE.setpoint, 2); if (r.loss) near(r.T - r.reading, F.readingError(r.loss), 0.002); else expect(r.T).toBeCloseTo(r.reading, 2); }
    near(F.resolution(200), 0.0488, 0.002); expect(F.resolution(1000)).toBeGreaterThan(-F.pocket(0).stats.dip!);
  });
  it("the jacket gives away the error that the reading hides (Problem 5)", () => {
    for (const r of F.WRONG.rows.slice(1)) near(F.hiddenBy(r.u, F.wrongAt(0).u), r.T - r.reading, 0.015); expect(F.wrongAt(0).u).toBeLessThan(F.wrongAt(0).T);   // the reactor heats its jacket
  });
  it("only the loop moves the reactor; derivative action shakes the jacket and helps nobody; less gain halves the scatter", () => {
    const { off, tight, gentle, derivative } = F.NOISE.rows; expect(off.T.sd).toBe(0); expect(off.pv.sd).toBeGreaterThan(0.3);
    near(F.BASE.tight * tight.pv.sd, tight.u.sd, 0.02); near(F.BASE.gentle * gentle.pv.sd, gentle.u.sd, 0.1); expect(derivative.u.sd / tight.u.sd).toBeGreaterThan(2.3); near(derivative.travel / tight.travel, 4, 0.07); near(derivative.T.sd, tight.T.sd, 0.03);
    near(gentle.T.sd / tight.T.sd, 0.5, 0.1); near(gentle.travel / tight.travel, 0.25, 0.03); near(derivative.u.sd / gentle.u.sd, 10, 0.02);
    for (const r of [tight, gentle, derivative]) near(r.pv.sd, 0.41, 0.15); expect(F.NOISE.period).toBe(F.NOISE.bits * F.NOISE.bit);
  });
  it("the filter calms the reading a little and doubles the scatter of the reactor; with the gentle controller only the sag is paid", () => {
    const [none, , , slow] = F.FILTERS as unknown as [typeof F.FILTERS[number], unknown, unknown, typeof F.FILTERS[number]];
    expect(slow.tight.pv.sd / none.tight.pv.sd).toBeGreaterThan(0.7); expect(slow.tight.pv.sd).toBeLessThan(none.tight.pv.sd); near(slow.tight.T.sd / none.tight.T.sd, 2, 0.03); near(slow.tight.dip / none.tight.dip, 2, 0.03); expect(slow.tight.travel).toBeLessThan(none.tight.travel / 5);
    F.FILTERS.slice(1).forEach((r, i) => { expect(r.tight.T.sd).toBeGreaterThan(F.FILTERS[i]!.tight.T.sd); expect(r.gentle.pv.sd).toBeLessThan(F.FILTERS[i]!.gentle.pv.sd); expect(Math.abs(r.gentle.T.sd - none.gentle.T.sd)).toBeLessThan(0.025); expect(r.gentle.dip).toBeLessThan(F.FILTERS[i]!.gentle.dip); });
    expect(slow.gentle.travel).toBeLessThan(1); expect(none.tight.T).toEqual(F.NOISE.rows.tight.T);
  });
});

describe("the sample time and the limit", () => {
  it("the loop computed look by look gives the overshoots of the engine, and grows without end at 60 s", () => {
    for (const r of F.SAMPLING) if (r.stats) { const T = F.looks(r.every, F.BASE.tight, 40); expect(Math.abs((100 * (Math.max(...T) - F.BASE.setpoint)) / F.STEP - r.stats.overshoot)).toBeLessThan(1.6); }
    expect(F.samplingAt(60).leaves).toBeLessThan(300); expect(F.samplingAt(60).stats).toBeUndefined(); expect(F.samplingAt(5).stats!.overshoot).toBeLessThan(2); expect(F.SLOW_GENTLE.stats.overshoot).toBeLessThan(F.samplingAt(30).stats!.overshoot / 5);
    const c = F.samplingAt(30).curve!; expect(new Set(c.u.slice(1, 31)).size).toBe(1); expect(c.u[31]!).toBeLessThan(F.BASE.feedFrom);
  });
  it("only the limit below the need leaves an error, and no limited loop overshoots", () => {
    const need = F.BASE.feedFrom + 5 + (10 * F.FCP) / F.HAND.UA; near(need, F.limitedAt(420).endU, 1e-4); expect(need).toBeCloseTo(326.2, 1);
    for (const r of F.LIMITED) { expect(r.stats.overshoot).toBeLessThan(0.5); if (r.high > need) expect(r.endT).toBeCloseTo(F.BASE.setpoint, 2); }
    near(F.BASE.setpoint - F.limitedAt(326).endT, (need - 326) * F.BASE.K, 0.02);
  });
});

describe("the words, the page and its figures", () => {
  it("the numbers in the running text are declared by the chapter or held above", () => {
    const typed = new Set([...LOOP_INSTRUMENTS_STEPS.map((s) => s.body), LOOP_INSTRUMENTS_OPENING].join(" ").match(/\d+(\.\d+)?/g));
    expect([...typed].sort()).toEqual(["0.94", "1", "2", "4", "6", "7", "9", "10", "27", "30", "45", "326", "326.2", "330", "340"].sort());
    expect(F.BASE.K.toFixed(2)).toBe("0.94"); expect(F.BASE.tau.toFixed(0)).toBe("27");
  });
  it("calls the vessels vessels, in the limits and in every caption that draws one", () => {
    expect(LOOP_INSTRUMENTS_LIMITS[0]!.body).toMatch(/no model of a sensor/); expect(step(3)).toMatch(/approximation of a delay/); expect(PLANT_TEST_LIMITS.some((l) => /Loop instruments/.test(l.body))).toBe(true);
    const caption = (n: React.ReactElement): string => html(n).split("data-caption").pop()!;
    for (const n of [createElement(PocketFigure, { tau: 30 }), createElement(RemedyFigure), createElement(WrongFigure), createElement(NoiseFigure)]) expect(caption(n)).toMatch(/a small vessel placed after the reactor/);
    expect(caption(createElement(LineFigure))).toMatch(/all placed after the reactor/); expect(caption(createElement(FilterFigure, { tau: 15 }))).toMatch(/second small vessel/);
  });
  it("nine sections, nine examples, five problems, seven questions of four options", () => {
    expect(LOOP_INSTRUMENTS_STEPS.length).toBe(9); expect([...page.matchAll(/Example (\d+)\. [A-Z]/g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(count(page, /data-problem=/g)).toBe(5); expect(page).not.toMatch(/NaN|undefined|Infinity/); expect(LOOP_INSTRUMENTS_QUIZ.length).toBe(7);
    for (const q of LOOP_INSTRUMENTS_QUIZ) { expect(new Set(q.options).size).toBe(4); expect(q.options[q.correct]).toBeTruthy(); }
  });
  it("the figures draw every recorded curve, every heat loss and every section number", () => {
    for (const t of F.LAGS) { const h = html(createElement(PocketFigure, { tau: t })); expect(count(h, /data-curve=/g)).toBe(t ? 4 : 2); expect(count(h, /data-top=/g)).toBe(t ? 2 : 0); expect(h).not.toMatch(/NaN/); }
    for (const t of F.FILTER_LAGS) { const h = html(createElement(FilterFigure, { tau: t })); expect(count(h, /data-curve=/g)).toBe(6); expect(h).not.toMatch(/NaN/); }
    expect(count(html(createElement(NoiseFigure)), /data-curve=/g)).toBe(9); expect(count(html(createElement(WrongFigure)), /data-loss=/g)).toBe(4); expect(count(html(createElement(LoopDrawing)), /data-mark=/g)).toBe(8);
    for (const k of F.SPEEDS) { const h = html(createElement(SpeedFigure, { speed: k })); expect(count(h, /data-curve=/g)).toBe(2); expect(count(h, /data-run=/g)).toBe(k === 4 ? 31 : 0); expect(h).not.toMatch(/NaN|undefined/); }
    expect([...page.matchAll(/viewBox="0 0 (\d+)/g)].filter((m) => Number(m[1]) > 300)).toEqual([]);      // letters of 11 units stay at 12 px on a page of 390
    for (const c of [LineFigure, RemedyFigure, SamplingFigure, LimitFigure]) expect(html(createElement(c))).not.toMatch(/NaN/);
  });
});
