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
  c1030Batch5b.test -- the figures of five chapters (BACKLOG C1030, fifth batch,
  part B: case-assembly, open-molecular-tools, operator-panels, run-log,
  ip-strategy).

  Each name and number drawn is the page's own, and where a drawing claims to be
  to scale its geometry is checked against the quantities it stands for.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import type { PanelReport } from "../src/adapters/panelPayload.js";
import { alarmOnsets, maxOnsetsInWindow } from "../src/case/operatorPanels.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { ASSEMBLY, BREAKS, FILE_ROLES } from "../src/ui/methods/caseAssembly.js";
import { MOVE_W, RECORD_EXAMPLES, ReadingOrderFigure, RecordFigure, readFiles, recordRead, stopMove } from "../src/ui/methods/CaseAssemblyFigures.js";
import { BOXES, BoxesFigure, ROUTES_DRAWN, RoutesFigure, prefactor } from "../src/ui/methods/OpenMolecularToolsFigures.js";
import { OT_CHAIN } from "../src/ui/methods/openMolecularToolsLesson.js";
import { DELAY, DelayFigure, FloodFigure, WRITES, alarmRuns, curve, worstWindow } from "../src/ui/methods/OperatorPanelsFigures.js";
import { PassesFigure, StripFigure, passesOf, placeOf, segments } from "../src/ui/methods/RunLogFigures.js";
import type { LogLine } from "../src/ui/methods/runLog.js";
import { CLAIMS, ClaimsFigure, ClockFigure, MACHINES, clockRows, consents, covers } from "../src/ui/methods/IpStrategyFigures.js";
import { ASSUMED_LIFE_MONTHS, ASSUMED_PENDENCY_MONTHS, DEADLINES, TERM_MONTHS, addMonths, exclusionMonths } from "../src/ui/methods/ipStrategyLesson.js";

const HERE = dirname(fileURLToPath(import.meta.url)), REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const draw = <P extends object>(F: ComponentType<P>, props: P): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, null, createElement(F, props))));
const attr = (html: string, name: string): number[] => [...html.matchAll(new RegExp(`${name}="([-0-9.e+]+)"`, "g"))].map((m) => Number(m[1]));
const count = (html: string, s: string): number => html.split(s).length - 1;
function whole(html: string, id: string): void {
  expect(html).toContain(`data-figure="${id}"`);
  expect(html).toContain("data-caption");
  for (const m of html.matchAll(/<svg viewBox[^>]*role="img"[^>]*>/g)) expect(/aria-label="([^"]*)"/.exec(m[0])![1]!.length).toBeGreaterThan(20);
  expect(html).toMatch(/<svg viewBox[^>]*role="img"/);
  expect(html).not.toMatch(/NaN|Infinity|undefined/);
}

describe("case-assembly", () => {
  it("the files and the moves are those of the list, and each stop falls after its file was opened", () => {
    const html = draw(ReadingOrderFigure, {}); whole(html, "reading-order");
    for (const f of readFiles()) { expect(FILE_ROLES).toContain(f.role); expect(html).toContain(`data-file="${f.role.path}" data-moves="${f.at.map((i) => i + 1).join(" ")}"`); }
    for (const m of ASSEMBLY) if (m.reads && FILE_ROLES.some((r) => r.path === m.reads)) expect(readFiles().find((f) => f.role.path === m.reads)!.at).toContain(ASSEMBLY.indexOf(m));
    const stops = BREAKS.map(stopMove), w = attr(html, "data-width");
    expect(w[0]).toBeCloseTo(ASSEMBLY.length * MOVE_W, 9);
    BREAKS.forEach((b, k) => {
      expect(stops[k]).toBeGreaterThanOrEqual(0); expect(w[k + 1]).toBeCloseTo(stops[k]! * MOVE_W, 9);
      expect(stops[k]).toBeGreaterThanOrEqual(readFiles().find((f) => f.role.path === b.edit.file)!.at[0]!);
    });
  });
  it("the entries of a record come from the bundled files, by the declaration in the case file", () => {
    const [d, v] = RECORD_EXAMPLES.map((e) => recordRead(e)!), html = draw(RecordFigure, {}); whole(html, "record-tiers");
    expect(d!.declaration).toBe("overlayOf"); expect(v!.declaration).toBe("variationOf");
    expect(d!.rows.every((r) => r.from !== null)).toBe(true);
    expect(v!.rows.every((r) => (r.from === "case") === r.own && r.from !== "catalogue")).toBe(true);
    for (const r of [d!, v!]) for (const q of r.rows) if (q.own) expect(q.from).toBe("case");
    expect(attr(html, "data-own")).toEqual([d!, v!].map((r) => r.rows.filter((q) => q.own).length));
    // the rule is the engine's: a declared variation is read alone
    expect(read("src/thermo/Database.cpp")).toContain("records::readsAlone(sub, caseLocal)");
  });
});

describe("open-molecular-tools", () => {
  it("the routes carry every link of the chain, and name no program", () => {
    const html = draw(RoutesFigure, {}); whole(html, "structure-routes");
    for (const c of OT_CHAIN) expect(html).toContain(`data-ot-chain-box="${c.id}"`);
    expect(count(html, "data-route=")).toBe(ROUTES_DRAWN.length);
  });
  it("the boxes hold the molecules and the areas of the prefactor", () => {
    const html = draw(BoxesFigure, {}), { liquid: L, vapor: V } = BOXES; whole(html, "gibbs-boxes");
    const dots = (id: string): number => count(new RegExp(`data-molecules="${id}">(.*?)</g>`).exec(html)![1]!, "<circle");
    expect(dots("I")).toBe(L.n); expect(dots("II")).toBe(V.n); expect(attr(html, "data-side")).toEqual([L.side, V.side]);
    const q = prefactor(); expect(q.p).toBeCloseTo((L.n / (V.n + 1)) * (V.side / L.side) ** 2, 12);
    expect(html).toContain(`from I to II is ${q.p.toFixed(1)}`); expect(html).toContain(`${Math.log(q.p).toFixed(1)} kT`);
    // the vessel holds the same two densities as the boxes, to the nearest molecule
    expect(dots("vessel-liquid") / dots("vessel-vapor")).toBeGreaterThan(q.density * 0.7);
  });
});

describe("operator-panels", () => {
  it("the scheme applies the rule of the chapter", () => {
    const html = draw(DelayFigure, {}); whole(html, "alarm-delay");
    const runs = alarmRuns(Array.from({ length: WRITES + 1 }, (_, i) => curve(i)), 1, DELAY);
    expect(curve(2.5)).toBeGreaterThan(1); expect(runs).toHaveLength(2);
    expect(runs[0]!.alarm).toBeNull(); expect(runs[1]!.alarm).toEqual([runs[1]!.from + DELAY, runs[1]!.to]);
    expect(alarmRuns([0, 2, 2, 0], 1, 1)).toEqual([{ from: 1, to: 2, alarm: [2, 2] }]);
    expect(alarmRuns([2, 0, 2], 1, 0).map((r) => r.alarm)).toEqual([[0, 0], [2, 2]]);
  });
  it("the bars are the intervals to scale, and the worst window is the one the page counts", () => {
    const el = (name: string, intervals: number[][]): unknown => ({ name, text: { title: `${name} high` }, intervals });
    const report = (...e: unknown[]): PanelReport => ({ elements: e } as unknown as PanelReport);
    const naive = report(el("a", [[100, 200], [900, 1000]]), el("b", [[950, 1000]]), el("c", [])), worked = report(el("d", [[950, 1000]]));
    const html = draw(FloodFigure, { naive, worked, tEnd: 1000, window: 300, story: "As designed" }); whole(html, "alarm-flood");
    expect(attr(html, "data-onsets")).toEqual([3, 1]); expect(attr(html, "data-window")).toEqual([900, 950]);
    for (const r of [naive, worked]) expect(worstWindow(alarmOnsets(r), 300)!.count).toBe(maxOnsetsInWindow(alarmOnsets(r), 300));
    expect(worstWindow([], 300)).toBeNull();
    const bars = [...html.matchAll(/data-from="(\d+)" data-to="(\d+)"><rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
    expect(bars).toHaveLength(4);
    const k = bars[0]![3]! / (bars[0]![1]! - bars[0]![0]!);
    for (const [a, b, , w] of bars) expect(w).toBeCloseTo((b! - a!) * k, 6);
  });
});

const line = (text: string, over: Partial<LogLine> = {}): LogLine => ({ n: 0, text, stream: "out", blank: text === "", kind: "trace", ...over } as unknown as LogLine);

describe("run-log", () => {
  it("the passes are counted from the sequence lines", () => {
    const start = (name: string, phase: string, pass: number): LogLine => line(`<<<Choupo:unit-start name=${name} type=mixer phase=${phase} pass=${pass}>>>`);
    const probe = (v: number): LogLine => line(`<<<Choupo:probe var=${v} units=2 ms=1.0 after=${v}>>>`);
    const lines = [start("m", "iterate", 0), start("r", "iterate", 0), probe(1), probe(2), line("<<<Choupo:tear-iter iter=0 residual=4.0e-02 tears=1 after=3>>>"),
      start("m", "iterate", 3), start("r", "iterate", 3), start("m", "final", 4), start("r", "final", 4)];
    const p = passesOf(lines)!;
    expect(p.units).toEqual(["m", "r"]); expect(p.passes).toEqual(["iterate", "probe", "probe", "iterate", "final"]);
    expect(p.variables).toBe(2); expect(p.rows).toEqual([{ after: 3, residual: 0.04 }]);
    const html = draw(PassesFigure, { lines }); whole(html, "quiet-passes");
    expect(count(html, "data-pass=")).toBe(p.passes.length); expect(html).toContain("4 quiet passes");
    expect(passesOf([])).toBeNull(); expect(draw(PassesFigure, { lines: [] })).not.toContain("data-figure");
  });
  it("a strip has one step for each engine line, in one scale for all the logs", () => {
    const long = [line("a", { kind: "header" }), line(""), line("b", { kind: "header" }), line("c"), line("x", { stream: "app" } as Partial<LogLine>), line("w", { kind: "written", via: "marker", marker: { id: "convergedWritten" } } as unknown as Partial<LogLine>)];
    const short = [line("a", { kind: "header" })];
    expect(segments(long)).toEqual([{ kind: "header", from: 0, to: 2 }, { kind: "trace", from: 2, to: 3 }, { kind: "written", from: 3, to: 4 }]);
    expect(placeOf(long, "convergedWritten")).toBe(3); expect(placeOf(short, "convergedWritten")).toBeNull();
    const html = draw(StripFigure, { runs: [{ label: "one", exit: 0, lines: long }, { label: "two", exit: 2, lines: short }] }); whole(html, "log-strips");
    expect(attr(html, "data-lines")).toEqual([4, 1]); expect(count(html, "data-saved")).toBe(1);
    for (const m of html.matchAll(/width="([\d.]+)" height="16"[^>]*data-from="(\d+)" data-to="(\d+)"/g)) expect(Number(m[1])).toBeCloseTo((Number(m[3]) - Number(m[2])) * 342 / 4, 6);
    expect(draw(StripFigure, { runs: [{ label: "one", exit: null, lines: [] }] })).not.toContain("data-figure");
  });
});

describe("ip-strategy", () => {
  it("the bars are the periods of the table and of Example 1, to scale", () => {
    const html = draw(ClockFigure, { first: "2026-01-15" }), bars = clockRows().flat(), w = attr(html, "data-width"); whole(html, "patent-clock");
    bars.forEach((b, i) => expect(w[i]! / w[bars.findIndex((q) => q.id === "life")]!).toBeCloseTo((b.to - b.from) / ASSUMED_LIFE_MONTHS, 9));
    const by = (id: string): { from: number; to: number } => bars.find((b) => b.id === id)!, m = (id: string): number => DEADLINES.find((d) => d.id === id)!.months;
    expect(by("priority").to).toBe(m("prio")); expect(by("pct").to).toBe(m("pct")); expect(by("read").from).toBe(m("pub")); expect(by("right")).toMatchObject({ from: ASSUMED_PENDENCY_MONTHS, to: TERM_MONTHS });
    expect(by("used").to - by("used").from).toBe(exclusionMonths(ASSUMED_PENDENCY_MONTHS, ASSUMED_LIFE_MONTHS));
    expect(html).toContain(`to ${addMonths("2026-01-15", TERM_MONTHS)}`);
    whole(draw(ClockFigure, { first: "" }), "patent-clock");
  });
  it("a claim covers what has all its features, and the consents follow", () => {
    const [first, second] = CLAIMS as [typeof CLAIMS[number], typeof CLAIMS[number]], [plain, cooled, other] = MACHINES as [typeof MACHINES[number], typeof MACHINES[number], typeof MACHINES[number]];
    for (const m of MACHINES) if (covers(second, m)) expect(covers(first, m)).toBe(true);
    expect(consents(plain, first.owner)).toEqual([]); expect(consents(cooled, first.owner)).toEqual([second.owner]);
    expect(consents(cooled, second.owner)).toEqual([first.owner]); expect(consents(cooled, "anyone else")).toHaveLength(2); expect(consents(other, "anyone else")).toEqual([]);
    const html = draw(ClaimsFigure, {}); whole(html, "claim-in-claim");
    expect([...html.matchAll(/data-in="([^"]*)"/g)].map((x) => x[1])).toEqual(["first", "first second", ""]);
  });
});
