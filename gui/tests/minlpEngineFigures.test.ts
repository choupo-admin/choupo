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
  minlpEngineFigures.test -- the runs and the four figures behind sections 7
  to 9 of the chapter `minlp` (BACKLOG C1059).

  WHAT IS HELD.  The map of every pair fills the declared box, its counts by
  status are the run's and its cheapest pair is the golden design.  The walk
  is in the order of its log and agrees with the map wherever both solved.
  The shares of the superstructure give the printed count of active stages.
  The placements of the feeds add up to the engine's count of columns.  Each
  figure draws those rows, to the scale it claims, and its numbers are theirs.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  COVERS, EndingsFigure, IntegerMapFigure, LATTICE, MAP_TOP, SHARE_SEEN, SHARE_WIDTH, SuperstructureFigure, VisitedSpaceFigure, costShade,
} from "../src/ui/methods/minlpEngineFigures.js";
import {
  MINLP_TABLE as TABLE, integerMap, integerSearchFacts, mapCounts, mt1Counts, mt1Facts, mt1Placements, mt1ShareColumns, mt1Start, mt1Visited, thousands, walkRows, walkStart,
} from "../src/ui/methods/optimizersMinlpFacts.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { findings } from "./usSpellingKit.js";

const draw = (F: ComponentType): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, null, createElement(F))));
const tags = (html: string, name: string): Record<string, string>[] => [...html.matchAll(/<[a-z]+ ([^>]*)>/g)].map((m) => Object.fromEntries([...m[1]!.matchAll(/([a-zA-Z0-9-]+)="([^"]*)"/g)].map((q) => [q[1]!, q[2]!]))).filter((t) => name in t);
const sum = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0);
const caption = (html: string): string => /data-caption="[^"]*">([^<]*)</.exec(html)![1]!;
const whole = (html: string, id: string): void => {
  expect(html).toContain(`data-figure="${id}"`);
  for (const svg of html.match(/<svg [^>]*role="img"[^>]*>/g)!) expect(svg).toMatch(/aria-label="[^"]{20,}"/);
  expect(html).not.toMatch(/NaN|Infinity|undefined|\\u[0-9a-f]/);
};

describe("the map of every pair (optim17, exhaustive)", () => {
  const m = integerMap(), n = mapCounts(), q = integerSearchFacts(), g = TABLE.golden.optim17;
  it("fills the declared box once, with the counts of the run", () => {
    expect(m.cells).toHaveLength(550);
    expect([m.stages[0], m.stages[m.stages.length - 1], m.feeds[0], m.feeds[m.feeds.length - 1]]).toEqual([q.stages.min, q.stages.max, q.feeds.min, q.feeds.max]);
    expect(new Set(m.cells.map((c) => `${c.stages},${c.feed}`)).size).toBe(550);
    expect({ solved: n.solved, infeasible: n.infeasible, failed: n.noState }).toEqual(q.all.byStatus);
    expect([n.solved, n.infeasible, n.noState]).toEqual([284, 89, 177]);
    for (const c of m.cells) expect(c.objective === null).toBe(c.status === "failed");
  });
  it("its cheapest pair is the golden design", () => {
    const best = m.cells.filter((c) => c.status === "solved").reduce((a, b) => (b.objective! < a.objective! ? b : a));
    expect([best.stages, best.feed]).toEqual([g.nStages, g.feedStage]);
    expect(best.objective).toBeCloseTo(g.nStages + q.weightVstrip * g.V_strip, 3);
    expect(best.objective).toBe(n.bestObjective);
  });
  it("no pair with the feed on the last stage or past it has a state, and the rest of the empty pairs are counted apart", () => {
    for (const c of m.cells) if (c.outside) expect(c.status, `${c.stages},${c.feed}`).toBe("failed");
    expect(n.noColumn).toBe(q.feedOutside);
    expect(n.noColumn + n.columnNoState).toBe(n.noState);
  });
});

describe("the walk (optim17, as shipped)", () => {
  const rows = walkRows(), cell = new Map(integerMap().cells.map((c) => [`${c.stages},${c.feed}`, c]));
  it("every row is a pair of the map, with the same objective where both solved", () => {
    expect(rows).toHaveLength(TABLE.golden.optim17.search_subproblems);
    expect(new Set(rows.map((r) => `${r.stages},${r.feed}`)).size).toBe(rows.length);                 // a pair is solved once
    for (const r of rows) {
      const c = cell.get(`${r.stages},${r.feed}`)!;
      if (r.status === "solved" && c.status === "solved") expect(Math.abs(r.objective! - c.objective!) / c.objective!, `${r.stages},${r.feed}`).toBeLessThanOrEqual(1e-5);
      else expect(r.status === "solved", `${r.stages},${r.feed}`).toBe(false);                      // the map tries again what gave no state: it may only gain
    }
  });
  it("three starts, the blocks of each in order", () => {
    expect(new Set(rows.map((r) => r.start)).size).toBe(integerSearchFacts().near.starts);
    expect(rows.map((r) => r.start)).toEqual([...rows.map((r) => r.start)].sort());
    for (const s of [1, 2, 3]) {
      const own = walkRows(s);
      expect(own[0]!.block).toBe(0); expect(own.filter((r) => r.move === "start")).toEqual([own[0]]);
      own.slice(1).forEach((r, i) => { expect(r.block - own[i]!.block).toBeGreaterThanOrEqual(0); expect(r.block - own[i]!.block).toBeLessThanOrEqual(1); expect(["one", "two"]).toContain(r.move); });
      for (let b = 1; b <= walkStart(s).blocks; b += 1) expect(new Set(own.filter((r) => r.block === b).map((r) => r.move)).size).toBe(1);
    }
    const v = TABLE.declared.optim17.variables, one = walkStart(1);
    expect([one.from.stages, one.from.feed]).toEqual([v.nStages.initial, v.feedStage.initial]);
  });
  it("the marks of the log fall in cost and end on the golden design", () => {
    const marked = rows.filter((r) => r.bestSoFar), last = marked[marked.length - 1]!;
    marked.slice(1).forEach((r, i) => expect(r.objective!).toBeLessThan(marked[i]!.objective!));
    expect([last.stages, last.feed]).toEqual([TABLE.golden.optim17.nStages, TABLE.golden.optim17.feedStage]);
  });
});

describe("the superstructure as shares (optim14)", () => {
  const [start, relaxed, ordinary] = mt1ShareColumns();
  it("the blue area is the count of active stages the run prints", () => {
    expect(start!.nActive).toBeCloseTo(mt1Start().activeStages, 9);
    expect(Math.abs(relaxed!.nActive - mt1Facts().relaxed.nActive)).toBeLessThan(0.02);               // shares printed with four decimals
    expect(ordinary!.nActive).toBe(mt1Facts().nStages);
    const r = [...relaxed!.reflux.values()], f = [...relaxed!.feeds.flatMap((q) => [...q.shares.values()]), ...r];
    expect(Math.max(...f.map((v) => Math.min(v, 1 - v)))).toBeCloseTo(mt1Facts().relaxed.largestFractionalShare, 3);
  });
  it("every share adds up to one, over the declared candidates", () => {
    const d = TABLE.declared.optim14;
    for (const c of [start!, relaxed!, ordinary!]) for (const s of [c.reflux, ...c.feeds.map((q) => q.shares)]) expect(Math.abs(sum([...s.values()]) - 1)).toBeLessThan(2e-3);
    expect([...relaxed!.reflux.keys()]).toEqual(d.refluxCandidates);
    relaxed!.feeds.forEach((q) => expect([...q.shares.keys()]).toEqual(d.feedCandidates[q.name as "feed1" | "feed2"]));
  });
  it("the feeds of the ordinary column stand at the paper's numbering of the run", () => {
    const Ns = TABLE.declared.optim14.nSuperstructure;
    expect(ordinary!.feeds.map((q) => Ns - [...q.shares.keys()][0]! + 1)).toEqual(mt1Facts().feedsFromBottom);
  });
  it("the placements by stage count add up to the engine's count of columns", () => {
    const p = mt1Placements();
    expect(sum(p.map((q) => q.columns))).toBe(mt1Counts().columns);
    expect(p[p.length - 1]!.columns).toBe(TABLE.space.tuplesAtLargestCount);
  });
});

describe("the figures draw those rows", () => {
  it("F7: one cell per pair, the first start numbered by block, the nine pairs around the answer", () => {
    const html = draw(IntegerMapFigure), n = mapCounts(), q = integerSearchFacts(); whole(html, "integer-map");
    expect(tags(html, "data-cell")).toHaveLength(550);
    for (const [status, count] of Object.entries(q.all.byStatus)) expect(tags(html, "data-cell").filter((t) => t["data-status"] === status)).toHaveLength(count);
    expect(tags(html, "data-walk").map((t) => [t["data-walk"], Number(t["data-block"])])).toEqual(walkRows(1).map((r) => [`${r.stages},${r.feed}`, r.block]));
    expect(tags(html, "data-triangle").map((t) => Number(t["data-triangle"]))).toEqual([n.noColumn]);
    expect(tags(html, "data-valley").map((t) => t.points!.split(" ").length)).toEqual([q.all.leastByStages.length]);
    expect(html).toContain(`data-block-of-nine="${q.all.best.stages},${q.all.best.feed}"`);
    for (const v of [n.pairs, n.solved, n.infeasible, n.noState, n.noColumn, q.near.subproblems]) expect(caption(html)).toContain(String(v));
  });
  it("F7: the color falls with the cost and stays at a trace beyond the top of the scale", () => {
    const b = mapCounts().bestObjective;
    expect(costShade(b, b)).toBeCloseTo(1, 12); expect(costShade(MAP_TOP, b)).toBe(costShade(MAP_TOP + 40, b)); expect(costShade(50, b)).toBeGreaterThan(costShade(55, b)); expect(costShade(MAP_TOP, b)).toBeGreaterThan(0);
  });
  it("F8a: the lines are as thick as the shares and the bars as long as the wet part", () => {
    const html = draw(SuperstructureFigure); whole(html, "superstructure");
    const cols = mt1ShareColumns(), seen = cols.flatMap((c) => [c.reflux, ...c.feeds.map((q) => q.shares)].flatMap((s) => [...s.values()].filter((v) => v >= SHARE_SEEN)));
    const lines = tags(html, "data-share"); expect(lines).toHaveLength(seen.length);
    for (const t of lines) expect(Number(t["stroke-width"])).toBeCloseTo(Math.max(0.5, Number(t["data-value"]) * SHARE_WIDTH), 9);
    const wet = tags(html, "data-wet"); expect(wet).toHaveLength(sum(cols.map((c) => c.wet.length)));
    const full = Math.max(...wet.map((t) => Number(t.width)));
    for (const t of wet) expect(Number(t.width) / full).toBeCloseTo(Number(t["data-wet"]), 2);
    for (const v of [mt1Facts().relaxed.objective, mt1Facts().objectiveEngine]) expect(html).toContain(v.toFixed(2));
  });
  it("F8b: the bars are to scale, and the visited part is the run's", () => {
    const html = draw(VisitedSpaceFigure), v = mt1Visited(); whole(html, "visited-space");
    const all = tags(html, "data-placements"), k = Number(all[0]!.height) / Number(all[0]!["data-placements"]);
    for (const t of all) expect(Number(t.height)).toBeCloseTo(k * Number(t["data-placements"]), 6);
    const ran = tags(html, "data-ran"); expect(sum(ran.map((t) => Number(t["data-ran"])))).toBe(v.ran);
    for (const t of ran) expect(Number(t.height)).toBeCloseTo(k * Number(t["data-ran"]), 6);
    expect(tags(html, "data-verdict").map((t) => [Number(t["data-count"]), t["data-verdict"]])).toEqual([[24, "aside"], [25, "short"], [26, "met"], [27, "met"]]);
    expect(html).toContain(`${thousands(mt1Counts().columns)} columns in all`); expect(caption(html)).toContain(`${v.percentOfSpace.toFixed(2)} %`);
  });
  it("F9: three coverings of one lattice, each true to its sentence", () => {
    const html = draw(EndingsFigure), [a, b] = LATTICE.answer; whole(html, "endings");
    const points = Array.from({ length: LATTICE.across * LATTICE.up }, (_, i): [number, number] => [1 + i % LATTICE.across, 1 + Math.floor(i / LATTICE.across)]);
    const tried = (k: keyof typeof COVERS): number => points.filter(COVERS[k]).length;
    expect(tried("box")).toBe(points.length);
    for (const p of points) if (Math.abs(p[0] - a) <= 1 && Math.abs(p[1] - b) <= 1) expect(COVERS.neighbors(p)).toBe(true);
    expect(COVERS.visited(LATTICE.answer)).toBe(true); expect(COVERS.visited([a + 1, b])).toBe(false);   // the answer on the edge of what was tried
    expect(html.match(/data-tried=""/g)).toHaveLength(tried("box") + tried("neighbors") + tried("visited"));
    const q = integerSearchFacts();
    for (const s of [q.all.claim, q.near.claim]) expect(html).toContain(s.split(". ")[0]!.replace(/\.$/, ""));
  });
  it("the text of the figures is US English and speaks to nobody", () => {
    const src = readFileSync(new URL("../src/ui/methods/minlpEngineFigures.tsx", import.meta.url), "utf-8");
    expect(findings("minlpEngineFigures.tsx", src)).toEqual([]); expect(src.slice(src.indexOf("import {"))).not.toMatch(/\byou(r|rs)?\b/i); expect(src).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    for (const F of [IntegerMapFigure, SuperstructureFigure, VisitedSpaceFigure, EndingsFigure]) expect(draw(F).replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]*>/g, " ")).not.toMatch(/\d\.\d{4}/);
  });
});
