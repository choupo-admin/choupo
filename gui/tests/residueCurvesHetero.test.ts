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
  The heterogeneous section of the residue-curves chapter (water + ethanol +
  benzene, C627 tables).  The engine's tables are read from a recorded run
  (tests/fixtures/rcm_hetero_waterEthanolBenzene.json: the view's CSVs and
  the run's log); a witness output cannot be read in a worktree, and the
  tests hold the PARSING and the page's two readings (the open gap of the
  binodal, the region of a liquid), never the engine's numbers.  Where a
  number is compared it is the README's of the case, read from the same run.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  RCM_HETERO_WITNESS, binodalGap, curveEnd, parseTable, readHetero, readSplits, regionOfComposition,
} from "../src/case/residueCurvesHetero.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import { RCM_LIMITS, RCM_QUIZ, RCM_STEPS } from "../src/ui/methods/residueCurvesLesson.js";
import { ResidueCurvesTool } from "../src/ui/methods/ResidueCurvesTool.js";
import {
  HeteroBlock, HeteroDecanterExample, HeteroSingularExample, decanterSplit, heteroGapSentence,
  type HeteroState,
} from "../src/ui/methods/ResidueCurvesHetero.js";

const fx = JSON.parse(readFileSync(join(__dirname, "fixtures/rcm_hetero_waterEthanolBenzene.json"), "utf8")) as
  { files: { [k: string]: string }; log: string };
const run = readHetero(fx.files, fx.log)!;
const wrap = (el: ReturnType<typeof createElement>): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, el));
const state: HeteroState = { run, busy: false, err: null, watch: () => {} };

describe("reading the view's tables", () => {
  it("a blank field is NaN and a header-only table is empty", () => {
    expect(parseTable("a,b\n1,\n,2")).toEqual([{ a: 1, b: NaN }, { a: NaN, b: 2 }]);
    expect(parseTable("a,b")).toEqual([]);
    expect(parseTable(undefined)).toEqual([]);
  });

  it("the singular points: seven, with the types and temperatures of the run", () => {
    expect(run).not.toBeNull();
    expect(run.singular).toHaveLength(7);
    const by = (n: string) => run.singular.find((s) => s.name === n)!;
    expect(run.singular.filter((s) => s.kind === 0).map((s) => s.type)).toEqual(["stable node", "stable node", "stable node"]);
    expect(by("water / ethanol").type).toBe("saddle");
    expect(by("water / ethanol").T).toBeCloseTo(351.29, 2);
    expect(by("water / benzene")).toMatchObject({ type: "saddle", liquids: 2 });
    expect(by("water / benzene").T).toBeCloseTo(342.46, 2);
    expect(by("ethanol / benzene").T).toBeCloseTo(341.21, 2);
    const az = by("ternary");
    expect(az).toMatchObject({ kind: 2, type: "unstable node", jtype: "unstable node", liquids: 2 });
    expect(az.T).toBeCloseTo(338.24, 2);
    expect(az.x[0]).toBeCloseTo(0.2146, 4);
    expect(az.x[1]).toBeCloseTo(0.234, 3);
    expect(az.x[2]).toBeCloseTo(0.5515, 4);
  });

  it("the nodes: 155 of 325 boil as two liquids, none without a stable pair", () => {
    expect(run.nodes).toHaveLength(325);
    expect(run.nTwo).toBe(155);
    expect(run.nNoPair).toBe(0);
    expect(run.nodes.filter((n) => n.liquids === 2)).toHaveLength(155);
  });

  it("the curves, the tie lines and the two branches of the envelope", () => {
    expect(run.curves).toHaveLength(36);
    for (const c of run.curves) expect(c.pts.length).toBeGreaterThan(5);
    expect(run.ties).toHaveLength(9);
    for (const t of run.ties) expect(t.T).toBeGreaterThan(338);
    expect(run.branches).toHaveLength(2);
    expect(run.branches[0]!.length).toBe(run.branches[1]!.length);
    //  every curve ends at a stable node: the pure component of its largest fraction
    for (const c of run.curves) expect(c.pts[c.pts.length - 1]!.x[curveEnd(c)]).toBeGreaterThan(0.9);
  });

  it("the two liquids of each heterogeneous point, from the run's log", () => {
    const sp = readSplits(fx.log);
    expect(sp).toHaveLength(2);
    expect(sp.map((s) => s.label)).toEqual(["water / benzene", "ternary"]);
    const t = sp.find((s) => s.ternary)!;
    expect(t.xI[0]).toBeCloseTo(0.7633, 4);
    expect(t.xII[2]).toBeCloseTo(0.6377, 4);
    expect(t.beta).toBeCloseTo(0.8607, 4);
    expect(readSplits("nothing here")).toEqual([]);
    expect(readSplits(null)).toEqual([]);
  });

  it("returns null when the run wrote no singular table", () => {
    expect(readHetero({}, "")).toBeNull();
  });
});

describe("the two readings the page adds", () => {
  it("the binodal's open gap: the shortest chord between the branch ends, on the short tie line", () => {
    const g = run.gap!;
    expect(g.length).toBeGreaterThan(0.1);
    expect(g.length).toBeLessThan(0.3);
    //  the chord is the shortest tie line of the table: the last one
    const last = run.ties[run.ties.length - 1]!;
    expect(Math.hypot(last.I.X - last.II.X, last.I.Y - last.II.Y)).toBeCloseTo(g.length, 9);
    expect(binodalGap([])).toBeNull();
    expect(binodalGap([[], []])).toBeNull();
  });

  it("the sentence of the limit carries the run's own numbers", () => {
    const s = heteroGapSentence(run)!;
    expect(s).toContain("From the run");
    expect(s).toContain(run.gap!.length.toFixed(3));
    expect(s).toContain(`${run.ties.length} tie lines`);
    expect(heteroGapSentence(null)).toBeNull();
  });

  it("the decanter: the two liquids of the azeotrope lie in different regions, with a margin", () => {
    const d = decanterSplit(run)!;
    const rI = regionOfComposition(run.curves, d.split.xI)!;
    const rII = regionOfComposition(run.curves, d.split.xII)!;
    expect(rI.end).toBe(0);    // the water-rich liquid: the region of the water corner
    expect(rII.end).toBe(2);   // the benzene-rich liquid: the region of the benzene corner
    expect(rI.other!.dist).toBeGreaterThan(rI.dist * 3);
    expect(rII.other!.dist).toBeGreaterThan(rII.dist * 3);
  });

  it("the lever rule returns the overall liquid from the two liquids", () => {
    const d = decanterSplit(run)!;
    for (let i = 0; i < 3; i++)
      expect((1 - d.split.beta) * d.split.xI[i]! + d.split.beta * d.split.xII[i]!).toBeCloseTo(d.s.x[i]!, 3);
  });
});

describe("the section in the chapter", () => {
  it("the case is in the bundled corpus and asks for the residue curves", () => {
    const e = tutorialByName(RCM_HETERO_WITNESS);
    expect(e).toBeDefined();
    expect(e!.files.rawFiles!["system/postDict"]).toMatch(/residueCurves\s+on/);
  });

  it("the page draws the section, its two examples and the problems, before any run", () => {
    const html = wrap(createElement(ResidueCurvesTool));
    expect(html).toContain("Heterogeneous map: boiling with two liquids");
    expect(html).toContain('data-example="7"');
    expect(html).toContain('data-example="8"');
    expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(/\b(you|your|yourself)\b/i);
  });

  it("the figure draws what the tables hold: every curve, tie line, branch, node and point", () => {
    const html = wrap(createElement(HeteroBlock, { state }));
    expect(html).toContain("data-rcm-hetero-figure");
    //  paths: outline 1 + 36 curves + 9 tie lines + 2 branches
    expect((html.match(/<path /g) ?? []).length).toBe(1 + 36 + 9 + 2);
    //  circles: 155 two-liquid nodes + 1 unstable node
    expect((html.match(/<circle /g) ?? []).length).toBe(155 + 1 + 1);   // + the legend's swatch
    expect(html).toContain("338.24 K, unstable node");
    expect(html).toContain("branches open");
  });

  it("the examples read the run: the table of singular points and the decanter", () => {
    const s = wrap(createElement(HeteroSingularExample, { state }));
    expect(s).toContain("ternary azeotrope");
    expect(s).toContain("unstable node");
    const d = wrap(createElement(HeteroDecanterExample, { state }));
    expect(d).toContain("different distillation regions");
    expect(d).toContain("0.7633");
  });

  it("waits, and says so, while the run has not answered", () => {
    const html = wrap(createElement(HeteroDecanterExample, { state: { ...state, run: null } }));
    expect(html).toContain("The run starts when this section is near the screen");
  });

  it("the limits keep the one-liquid id and add the binodal gap; the steps and quiz agree", () => {
    const ids = RCM_LIMITS.map((l) => l.id);
    expect(ids).toContain("one-liquid");
    expect(ids).toContain("binodal-gap");
    expect(RCM_LIMITS.find((l) => l.id === "one-liquid")!.body).toMatch(/water, ethanol and benzene/);
    expect(RCM_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(RCM_STEPS.find((s) => s.n === 7)!.body).not.toMatch(/one temperature only/);
    for (const q of RCM_QUIZ) for (const k of q.steps) expect(RCM_STEPS.some((s) => s.n === k), q.id).toBe(true);
    expect(RCM_QUIZ.map((q) => q.id)).toEqual(expect.arrayContaining(["tie-line-lever", "hetero-freedom", "decanter-boundary"]));
  });
});
