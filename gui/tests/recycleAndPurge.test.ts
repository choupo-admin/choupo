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
  recycleAndPurge -- the chapter "Recycle and purge" (tool id
  `recycle-and-purge`; BACKLOG C747, sub-node `recycle-purge-bypass`).

  The defects these would have caught:
    (a) a number of the page that is not the golden row it claims (a typed
        copy that drifts when the case is re-recorded);
    (b) a balance the prose states that the golden rows do not hold (the
        mixer, the outer boundary, the mole count of the ammonia loop);
    (c) the overall conversion not above the conversion per pass;
    (d) one quantity, two values: the opening number and the tables;
    (e) the wiring: registry, tree node published, theory label.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS, nodeEntryTool } from "../src/ui/methods/registry.js";
import { CURRICULUM_TREE } from "../src/ui/methods/curriculumTree.js";
import { RECYCLE_THEORY_LABEL, RecycleAndPurgeTool, g4, recycleBlocks } from "../src/ui/methods/RecycleAndPurgeTool.js";
import { LOOP_SCALE, PURGE_SCALE } from "../src/ui/methods/RecycleAndPurgeFigures.js";
import { RECYCLE_QUIZ, RECYCLE_STEPS } from "../src/ui/methods/recycleAndPurgeLesson.js";
import { CASE_PURGE_FRACTION, LOOP_CASE, PURGE_CASE, feedFlows, goldenRow, loopFacts, purgeFacts, purgeRuns } from "../src/ui/methods/recycleAndPurgeFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const LOOP = read(`tutorials/${LOOP_CASE}/expected`), PURGE = read(`tutorials/${PURGE_CASE}/expected`);
const html = renderToStaticMarkup(createElement(MantineProvider, null,
  createElement(OriginWordsProvider, { value: "words" }, createElement(RecycleAndPurgeTool))));
const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
/** The value cell of a row of a card. */
const cell = (card: string, row: string): string => {
  const c = html.slice(html.indexOf(`data-card="${card}"`));
  const r = c.slice(c.indexOf(`data-row="${row}"`));
  return /data-value="">([^<]*)</.exec(r)![1]!;
};

describe("recycle-and-purge: the numbers are the golden rows", () => {
  const f = loopFacts(), p = purgeFacts();
  it("reads the files of the two cases on disk, and the feed files as inputs", () => {
    expect(f.fresh).toBe(goldenRow(LOOP, "stream", "freshFeed", "F") * 3600);
    expect(f.xPass).toBe(goldenRow(LOOP, "kpi", "reactor", "X_limiting"));
    expect(p.yAr).toBe(goldenRow(PURGE, "kpi", "converter", "y_Ar"));
    expect(p.purge).toBe(goldenRow(PURGE, "stream", "purge", "F") * 3600);
    expect(f.ethanolFresh).toBe(feedFlows(read(`tutorials/${LOOP_CASE}/0/freshFeed`))["ethanol"]);
    expect(p.argonMakeup).toBe(feedFlows(read(`tutorials/${PURGE_CASE}/0/makeup`))["Ar"]);
    expect(() => goldenRow(LOOP, "kpi", "reactor", "no_such_key")).toThrow();
  });
  it("the two boundaries of the loop close on the golden rows, and the reactor reports the mixer's sum", () => {
    //  the recycle is a converged tear: the balances close to the tolerance of the iteration, not to rounding
    expect(Math.abs(f.mixerResidual)).toBeLessThan(1e-5 * f.mixed);
    expect(Math.abs(f.boundaryResidual)).toBeLessThan(1e-5 * f.fresh);
    expect(f.reactorIn).toBeCloseTo(f.mixed, 8);
    expect(f.fresh).toBeCloseTo(Object.values(feedFlows(read(`tutorials/${LOOP_CASE}/0/freshFeed`))).reduce((s, v) => s + v, 0), 9);
  });
  it("the overall conversion is above the conversion per pass and below one; the recycle brings reactant back", () => {
    expect(f.xOverall).toBeGreaterThan(f.xPass);
    expect(f.xOverall).toBeLessThan(1);
    expect(f.ethanolRecycled).toBeGreaterThan(0);
    expect(f.ethanolRecycled).toBeLessThan(f.recycle);
  });
  it("the ammonia loop: the moles lost by the boundary are the contraction of the converter", () => {
    expect(p.makeup).toBeCloseTo(p.makeupInput, 9);
    expect(p.molesLostBoundary).toBeGreaterThan(0);
    expect(Math.abs(p.molesLostBoundary - p.molesLostConverter)).toBeLessThan(1e-6 * p.makeup);
    expect(p.argonFactor).toBeGreaterThan(5);
    //  the bound of Step 3: the converter outlet, diluted by ammonia, sits under the purge-only bound
    expect(p.yAr).toBeLessThan(p.yArPurgeBound);
    expect(p.yArPurgeBound).toBeLessThan(1);
  });
});

describe("recycle-and-purge: the page", () => {
  const f = loopFacts(), p = purgeFacts();
  it("has five sections in order, the bypass last and without a table", () => {
    expect(RECYCLE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    const blocks = recycleBlocks({ boundaries: null, conversion: null, argon: null, moles: null });
    expect(blocks.map((b) => b.title)).toEqual(RECYCLE_STEPS.map((s) => s.title));
    expect(blocks[4]!.pieces.length).toBe(1);
    for (const c of ["boundaries", "conversion", "argon", "moles"]) expect(html).toContain(`data-card="${c}"`);
  });
  it("one quantity, one value: the opening number and the conversion table", () => {
    expect(text).toContain(`converts ${g4(f.xPass)} of its ethanol per pass and ${g4(f.xOverall)} of the ethanol it is fed`);
    expect(cell("conversion", "xPass")).toBe(g4(f.xPass));
    expect(cell("conversion", "xOverall")).toBe(g4(f.xOverall));
    //  the make-up and the purge are shown in two tables
    expect(cell("argon", "makeup")).toBe(cell("moles", "makeup"));
    expect(cell("argon", "purge")).toBe(cell("moles", "purge"));
    expect(cell("argon", "purgeFraction")).toBe(g4(p.purgeFraction));
  });
  it("every row says whose number it is, and no row is empty", () => {
    const by = [...html.matchAll(/data-number-of="(\w+)"/g)].map((m) => m[1]);
    expect(by.length).toBe(37);
    expect(new Set(by)).toEqual(new Set(["engine", "page", "assumption"]));
    expect(html).not.toContain(">\u2014<");
    expect(html).not.toContain("NaN");
  });
  it("every quiz question names a step of the chapter", () => {
    for (const q of RECYCLE_QUIZ) for (const s of q.steps) expect(RECYCLE_STEPS.some((x) => x.n === s), q.id).toBe(true);
  });
});

describe("recycle-and-purge: the wiring", () => {
  it("is a live tool, the chapter that publishes the node of recycle, purge and bypass", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "recycle-and-purge")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(RECYCLE_THEORY_LABEL);
    expect(t.origins).toEqual(["engine", "page", "assumption"]);
    expect(nodeEntryTool("recycle-purge-bypass")).toBe("recycle-and-purge");
    expect(JSON.stringify(CURRICULUM_TREE)).toContain('"tool":"recycle-and-purge"');
  });
  it("its Theory Guide and EduTools Guide sections exist", () => {
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${RECYCLE_THEORY_LABEL}}`);
    expect(read("docs/eduToolsGuide.tex")).toContain("\\label{sec:edu-recycle-and-purge}");
  });
});

describe("recycle-and-purge: the figures (C1030)", () => {
  const f = loopFacts(), p = purgeFacts(), runs = purgeRuns();
  const fig = (id: string): string => { const i = html.indexOf(`data-figure="${id}"`); expect(i, id).toBeGreaterThan(0); const n = html.indexOf('data-figure="', i + 13); return html.slice(i, n < 0 ? undefined : n); };
  const width = (h: string, id: string): number => Number(new RegExp(`data-band="${id}" data-width="([^"]+)"`).exec(h)![1]);
  it("the bands of the two boundaries are the flows of the table, and the recycle joins the feed at the mixer", () => {
    const h = fig("two-boundaries");
    for (const k of ["fresh", "recycle", "mixed", "liqProd", "vapProd"] as const) expect(width(h, k)).toBeCloseTo(f[k] * LOOP_SCALE, 9);
    expect(width(h, "fresh") + width(h, "recycle")).toBeCloseTo(width(h, "mixed"), 3);
    for (const k of ["recycle", "mixed", "liqProd", "vapProd"] as const) expect(h).toContain(g4(f[k]));
  });
  it("the two conversions are ratios of the lengths drawn", () => {
    const h = fig("two-conversions"), len = (id: string): number => Number(new RegExp(`width="([^"]+)"[^>]*data-len="${id}"`).exec(h)![1]);
    expect(len("reacted") / len("fresh")).toBeCloseTo(f.xOverall, 9);
    expect(len("reacted") / (len("fresh") + len("recycled"))).toBeCloseTo(f.xPass, 9);
  });
  it("the run at the fraction of the case is the golden loop; the argon falls and the hydrogen lost rises with the purge", () => {
    const own = runs.find((r) => r.fraction === CASE_PURGE_FRACTION)!;
    for (const k of ["recycle", "mixed", "purge", "makeup"] as const) expect(own[k] / p[k]).toBeCloseTo(1, 6);
    expect(own.arLoop / own.reacted).toBeCloseTo(p.yAr, 6);
    expect(p.purgeFraction).toBeCloseTo(own.fraction, 6);
    for (let i = 1; i < runs.length; i++) {
      expect(runs[i]!.yAr).toBeLessThan(runs[i - 1]!.yAr); expect(runs[i]!.h2Share).toBeGreaterThan(runs[i - 1]!.h2Share);
      expect(runs[i]!.recycle).toBeLessThan(runs[i - 1]!.recycle); expect(runs[i]!.product).toBeLessThan(runs[i - 1]!.product);
    }
    for (const r of runs) expect(r.arShare).toBeGreaterThan(0.75);
  });
  it("the three loops are drawn on one scale, the argon to it as well", () => {
    const h = fig("three-purges");
    for (const r of runs) {
      const q = h.slice(h.indexOf(`data-purge-loop="${r.fraction}"`));
      expect(width(q, "recycle")).toBeCloseTo(r.recycle * PURGE_SCALE, 9); expect(width(q, "arRecycle")).toBeCloseTo(r.arRecycle * PURGE_SCALE, 9);
    }
  });
});
