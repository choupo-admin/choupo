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
  plantHistorian.test.ts -- the chapter `plant-historian` (BACKLOG C132).

  THE DEFECTS THIS WOULD CATCH: a page that names an event before the reader has
  answered (in a section, a question, a caption, an alternative text or a
  heading), or whose solutions are absent from the page of a reader who does not
  play; a sentence (the duty separates the first pair, the mass balance the
  second, the alarm rang for both repairs and for neither slow fault, the dip
  was made by the controller) that a new recording contradicts; a hand result
  that stops agreeing with the run printed beside it; a gap drawn as a line.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { afterEach, describe, expect, it } from "vitest";

import * as F from "../src/ui/methods/plantHistorianFacts.js";
import { AlarmFigure, MOVES, TAG_PANELS, TrendFigure, VIEWS } from "../src/ui/methods/PlantHistorianFigures.js";
import { PLANT_HISTORIAN_LIMITS, PLANT_HISTORIAN_OPENING, PLANT_HISTORIAN_QUESTIONS, PLANT_HISTORIAN_QUIZ, PLANT_HISTORIAN_STEPS } from "../src/ui/methods/plantHistorianLesson.js";
import { EVENT_NAMES, PlantHistorianTool, wallLine } from "../src/ui/methods/PlantHistorianTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const html = (node: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, node));
const page = html(createElement(PlantHistorianTool));
const count = (h: string, re: RegExp): number => (h.match(re) ?? []).length;
const near = (a: number, b: number, rel: number): void => expect(Math.abs(a / b - 1)).toBeLessThan(rel);
const within = (v: number, a: number, z: number): void => { expect(v).toBeGreaterThanOrEqual(a); expect(v).toBeLessThanOrEqual(z); };
afterEach(() => F.resetDesk());

describe("the record", () => {
  it("is fourteen days of eight tags with two gaps, and its ordinary day has the numbers of the text", () => {
    for (const k of F.TAG_IDS) expect(F.RECORD[k].length).toBe(14 * 48);
    const half = 0.5 / 48, gap = (k: "Q" | "TI100"): [number, number] => [F.GAPS[k]![0]! - half, F.GAPS[k]![1]! + half]; const holes = (k: F.TagId): number[] => F.RECORD[k].flatMap((v, i) => (v === null ? [F.dayOf(i)] : []));
    expect(holes("Q").length).toBeGreaterThan(1); for (const d of holes("Q")) within(d, ...gap("Q")); expect(holes("TI100").length).toBeGreaterThan(8); for (const d of holes("TI100")) within(d, ...gap("TI100"));
    for (const k of ["TT", "OP", "TI102", "F100", "F102", "LT"] as const) expect(holes(k)).toEqual([]);
    within(F.ENDS.normal.TT[0]!, 332.7, 333.0); within(F.ENDS.normal.TT[1]!, 333.3, 333.6); near(F.hoursFor(20), 2.86, 0.01); near(F.PLANT.cp, F.WINDOWS.normal.Q * 1000 / (20 * 40), 0.001);
    expect(F.RUNS).toBe(106); expect(Math.max(...Object.values(F.RESTART))).toBeLessThan(1e-5);
  });
  it("the setpoint is held within 1 K almost all the time, and the alarm rings eight times", () => {
    expect(F.ALARMS.length).toBe(8); expect(F.ALARMS.reduce((s, [a, z]) => s + z! - a!, 0) / 14).toBeLessThan(0.1);
    expect(F.RECORD.TT.filter((v) => Math.abs(v! - F.PLANT.setpoint) > 1).length / F.POINTS).toBeLessThan(0.1);
  });
  it("the flow raised by a fifth moves the order twelve kelvins and the tank less than one", () => {
    const n = F.WINDOWS.normal, l = F.WINDOWS.load; near(l.F / n.F, 1.2, 1e-3); near(l.Q, 1.2 * n.Q, 1e-3); near(l.Tj - n.Tj, 0.2 * n.Q, 0.01); expect(F.PLANT.setpoint - F.ENDS.load.TT[0]!).toBeLessThan(0.7);
  });
});

describe("the balances", () => {
  it("one scan gives kilowatts of nothing, a day gives tenths, and the meters carry a constant error", () => {
    const r = F.SCANS.residual, sd = Math.sqrt(r.reduce((s, v) => s + v * v, 0) / r.length); within(sd, 4, 8); const fake = F.STORE * F.SIGMA.TT * Math.SQRT2 / 300; near(fake, 6, 0.03);
    expect(Math.max(...F.BAND.energy.map(Math.abs))).toBeLessThan(0.5); expect(F.BAND.mass[1]).toBeLessThan(-1); near(F.CP / F.PLANT.cp, 1.024, 0.002); near(F.CP / F.PLANT.cp, F.METERS.Q / F.METERS.F100, 0.003); near(F.BAND.ua[1] / F.BAND.ua[0], 1.01, 0.003);
  });
  it("A: the colder feed explains the whole move, and the conductance does not see it", () => {
    const hand = F.wattsPerKelvin(24) * 6 / 1000; near(hand, 10.85, 0.005); near(F.WINDOWS.feed.Q - F.WINDOWS.load.Q, hand, 0.005); near(F.meanOf("Q", 3, 4) - F.meanOf("Q", 1.5, 2.5), hand, 0.04); near(F.meanOf("TI102", 3, 4) - F.meanOf("TI102", 1.5, 2.5), hand, 0.02);
    for (const w of ["normal", "load", "feed", "clean", "valve"] as const) near(F.WINDOWS[w].UA, 1000, 1e-3);
  });
  it("B: same reading, same jacket, another duty; the energy balance closes for the wall only; the limit is one to two days away", () => {
    const r = F.told("wall"), m = (k: F.TagId, t?: F.Tags): number => F.meanOf(k, 7.5, 8.5, t); expect(Math.abs(m("TT") - m("TT", r))).toBeLessThan(0.1); expect(Math.abs(m("TI102") - m("TI102", r))).toBeLessThan(1); expect(m("Q", r) - m("Q")).toBeGreaterThan(12);
    expect(Math.abs(F.energyOf(7.5, 8.5))).toBeLessThan(0.4); expect(F.energyOf(7.5, 8.5, r)).toBeLessThan(-12); within(F.leaves("ua", 4)!, 4.6, 5.0); expect(F.leaves("energy", 4)).toBeGreaterThan(F.EVENTS.C.from);
    const w = wallLine(F.needed(m("Q"))); near(-w.slope, 75, 0.05); within(w.day, 9.4, 10); const left = (F.ROLLED.ua[F.pointAt(8.5)]! - w.need) / -w.slope; within(left, 1.1, 1.6);
    expect(F.ENDS.wall.TT[1]! - F.PLANT.setpoint).toBeGreaterThan(1); expect(F.ALARMS.filter(([a]) => a! > 4.5 && a! < 8.5).map(([a]) => Math.round(a! * 10) / 10)).toEqual([6]);
  });
  it("C: the energy residual rises, the conductance too, the mass residual stays; lost water leaves the same energy and another mass residual", () => {
    const r = F.told("thermometer"), w = F.WINDOWS.thermometer, lost = F.RIVALS.thermometer.window; within(F.leaves("energy", 9.5)!, 10, 10.5); expect(Math.abs(F.energyOf(10.5, 11.5) - F.energyOf(10.5, 11.5, r))).toBeLessThan(1); expect(F.energyOf(10.5, 11.5)).toBeGreaterThan(3.5);
    within(F.massOf(10.5, 11.5), F.BAND.mass[0], F.BAND.mass[1]); expect(F.massOf(10.5, 11.5, r)).toBeGreaterThan(4); near(w.UA, 1039, 0.003); near(lost.UA, 1000, 1e-3); near(1 - lost.Fout / lost.F, 0.056, 0.02);
    const hand = F.wattsPerKelvin(22) * (w.TT - w.T) / 1000 + F.STORE * 1.5 / 86400; near(hand, w.E, 0.01); near(F.ENDS.thermometer.end.TT - F.ENDS.thermometer.end.T, 3, 0.01); expect(F.ALARMS.filter(([a]) => a! > 9.5 && a! <= 11.5)).toEqual([]);
    expect(Math.abs(w.Tj - F.WINDOWS.clean.Tj)).toBeLessThan(2); expect(F.ROLLED.energy[F.pointAt(12.5)]!).toBeLessThan(0);
  });
  it("D: the jacket stands still, the order walks away by more than 60 K, the balances stay closed; the dip comes after, and manual avoids it", () => {
    const s = F.ENDS.stuck; expect(s.Tj[0]).toBe(s.Tj[1]); expect(s.OP[1]! - s.OP[0]!).toBeGreaterThan(60); within(F.uaOf(12, 12.75), 1005, 1025); expect(s.OP[0]!).toBeGreaterThan(F.PLANT.jacket[0]!); near(F.VALVE.at - s.end.OP, 49, 0.02);
    expect(F.ENDS.freed.T[0]!).toBeLessThan(s.T[0]! - 3); expect(s.end.T - F.MANUAL.back.low).toBeLessThan(0.1); expect(F.MANUAL.back.high).toBeLessThan(F.PLANT.setpoint + 0.5);
  });
  it("E: the conductance falls in one scan, the order needs about an hour to its limit, the balances stay closed, and the end by hand is below the run", () => {
    const i0 = Math.round((13.25 - 13) / F.SCAN_DAYS), ua = F.AGITATOR.Q.map((q, i) => 1000 * q! / (F.AGITATOR.TI102[i]! - F.AGITATOR.TT[i]!)); expect(ua[i0 - 1]!).toBeGreaterThan(900); expect(ua[i0 + 1]!).toBeLessThan(500);
    within((F.AGITATOR.OP.findIndex((v) => v! > 433.1) - i0 + 1) * 5, 45, 75); const end = F.endOf(22, F.PLANT.feedT, 400, 433.15); near(end, 320.37, 1e-4); within(F.ENDS.agitator.T[0]! - end, 2, 4); expect(Math.abs(F.ROLLED.energy[F.pointAt(13.5)]!)).toBeLessThan(0.5);
    expect(F.meanOf("TI100", 13.25, 13.5)).toBeGreaterThan(F.PLANT.feedT);
  });
  it("the rings belong to what the text says: two for the cold feed, the flow, the two repairs, two for the valve, the agitator", () => {
    const starts = F.ALARMS.map(([a]) => a!), causes = [2.5, 4, 6, 8.5, 11.5, 12, 12.75, 13.25]; starts.forEach((s, i) => within(s - causes[i]!, 0, 0.15)); for (const m of MOVES.slice(3)) expect(starts.some((s) => s - m > 0 && s - m < 0.1)).toBe(true);
  });
});

// ---- the reader answers first ----------------------------------------------------------------------------------------------

/** Words that name each event.  "drift" and "scale" are held as whole words of the event's own sense. */
const NAMES: Record<F.EventId, RegExp> = {
  A: /cold spell|feed (is|arrives|became|gets) colder|colder feed/i, B: /\bfouling\b|scale (on|grew)|layer of scale|cleaned|wall conducts less/i, C: /thermometer (of the tank )?(reads|drifts|is) (too )?(high|wrong)|recalibrat/i,
  D: /valve is stuck|stuck valve|sticks|valve does not follow/i, E: /agitator (stopped|stops)|no longer stirred|not stirred/i };
const textOf = (h: string): string => h.replace(/<style.*?<\/style>/gs, "").replace(/ (?:aria-label|alt|title)="([^"]*)"/g, "> $1 <").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("nothing is told before the answer", () => {
  it("the markup before each solution names no event that is still to be asked, outside the list of causes", () => {
    const causes = (s: string): string => s.replace(/<div[^>]*data-answer-desk="[A-E]".*?(?=<div[^>]*(?:data-solution=|$))/gs, "");
    for (const id of F.EVENT_IDS) { const at = page.indexOf(`data-solution="${id}"`); expect(at).toBeGreaterThan(0); const before = textOf(causes(page.slice(0, at)));
      for (const later of F.EVENT_IDS.slice(F.EVENT_IDS.indexOf(id))) if (later !== "A") expect(before.replace(/Water that is not stirred/g, ""), `${later} before solution ${id}`).not.toMatch(id === "B" || later === "C" ? new RegExp(NAMES[later].source.replace("scale (on|grew)", "scale grew"), "i") : NAMES[later]); }
  });
  it("sections, questions, the opening, the registry entry and the headings are free of answers", () => {
    const free = [PLANT_HISTORIAN_OPENING, ...PLANT_HISTORIAN_STEPS.flatMap((s) => [s.title, s.body, s.leadsTo?.body ?? "", s.leadsTo?.stepTitle ?? ""]), ...F.EVENT_IDS.flatMap((e) => [PLANT_HISTORIAN_QUESTIONS[e].ask, PLANT_HISTORIAN_QUESTIONS[e].day])];
    const entry = METHOD_TOOLS.find((t) => t.id === "plant-historian")!; free.push(entry.blurb, entry.teaches);
    for (const t of free) for (const e of F.EVENT_IDS) if (!(e === "A" && /ratio stays/.test(t))) expect(t).not.toMatch(NAMES[e]);
    for (const h of page.match(/<h[45][^>]*>.*?<\/h[45]>/gs)!) for (const e of F.EVENT_IDS) expect(textOf(h)).not.toMatch(NAMES[e]);
  });
  it("the big figure shows no event until its solution is open, and then only that one", () => {
    const fig = (): string => html(createElement(TrendFigure, { panels: TAG_PANELS, id: "t", caption: "" })); expect(fig()).not.toMatch(/data-shade/); F.giveUp("B"); expect(fig().match(/data-shade="(.)"/g)).toEqual(['data-shade="B"']);
    F.showAll(true); expect(count(fig(), /data-shade=/g)).toBe(5);
  });
  it("a right answer opens the solution, a wrong one does not, and changing the answer clears the verdict", () => {
    for (const id of F.EVENT_IDS) { const e = F.EVENTS[id]; F.answer(id, { when: e.from + e.tolerance, why: (e.correct + 1) % 4 }); F.judge(id); expect(F.isOpen(F.getDesk(), id)).toBe(false); expect(F.getDesk().answers[id].checked).toBe(true);
      F.answer(id, { why: e.correct }); expect(F.getDesk().answers[id].checked).toBe(false); F.judge(id); expect(F.isOpen(F.getDesk(), id)).toBe(true); }
    F.resetDesk(); F.answer("D", { when: 11, why: 0 }); F.judge("D"); expect(F.isOpen(F.getDesk(), "D")).toBe(false);
  });
});

describe("the page of a reader who does not play", () => {
  it("holds every solution in its place, folded on the screen and shown on paper", () => {
    expect([...page.matchAll(/data-solution="(\w+)"/g)].map((m) => m[1])).toEqual(["A", "B", "C", "D", "E", "count"]); expect(page).toMatch(/@media print\{\.historian-solution\{display:block !important\}/);
    expect([...page.matchAll(/Example (\d+)\. [A-Z]/g)].map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]); expect(page).not.toMatch(/NaN|undefined|Infinity/);
    expect(count(page, /class="[^"]*historian-solution/g)).toBe(6); expect(count(page, /historian-row"/g) + count(page, /historian-row /g)).toBe(5);
    F.showAll(true); const open = html(createElement(PlantHistorianTool)); expect(count(open, /class="[^"]*historian-solution/g)).toBe(0); expect(open.indexOf('data-solution="E"')).toBeGreaterThan(open.indexOf('data-solution="D"')); expect(open).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("nine sections, five questions of four causes, four problems, seven quiz questions; it says at once that the plant is simulated", () => {
    expect(PLANT_HISTORIAN_STEPS.length).toBe(9); expect(count(page, /data-problem=/g)).toBe(4); expect(PLANT_HISTORIAN_QUIZ.length).toBe(7); expect(PLANT_HISTORIAN_STEPS[0]!.body).toMatch(/This is a simulated plant\..*engine runs.*controllers never saw them/s); expect(PLANT_HISTORIAN_LIMITS[0]!.id).toBe("simulated");
    for (const q of PLANT_HISTORIAN_QUIZ) expect(new Set(q.options).size).toBe(4); for (const id of F.EVENT_IDS) { const q = PLANT_HISTORIAN_QUESTIONS[id]; expect(q.causes.length).toBe(4); q.causes.forEach((c, i) => expect(c.but === "").toBe(i === F.EVENTS[id].correct)); }
  });
  it("draws six panels and eight tags on one axis, breaks a line at a gap, and marks every ring", () => {
    const h = html(createElement(TrendFigure, { panels: TAG_PANELS, id: "t", caption: "" })); expect(count(h, /data-panel=/g)).toBe(6); expect(count(h, /data-curve=/g)).toBe(8); const d = (k: string): string => h.match(new RegExp(`d="([^"]*)"[^>]*data-curve="${k}"`))![1]!; expect(count(d("Q"), /M/g)).toBe(2); expect(count(d("TI100"), /M/g)).toBe(2); expect(count(d("TT"), /M/g)).toBe(1);
    for (const k of F.TAG_IDS) expect(h).toContain(`${F.TAGS[k].tag} ${F.TAGS[k].name}`); expect(count(html(createElement(TrendFigure, { panels: VIEWS.balances, id: "b", caption: "" })), /data-band=/g)).toBe(3);
    const a = html(createElement(AlarmFigure, { names: EVENT_NAMES })); expect(count(a, /data-ring=/g)).toBe(8); expect(count(a, /data-event=/g)).toBe(5);
  });
});
