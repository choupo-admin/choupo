/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE

/*---------------------------------------------------------------------------*\
  notVillain -- the chapter "Distillation is not the villain" (C759).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) THE TABLE EQUALS THE CASES: the generated table is what
        bin/curate/c759_not_villain_table.py writes now; each golden row the page
        reads is the number in the case's own `expected` file (a stale table would
        show last month's engine);
    (b) ONE QUANTITY, ONE VALUE: the page's arithmetic (steam trim, COP, coverage,
        primary energy, exergy bought, second-law efficiency) equals the figure the
        twin's README prints for the same quantity, to its printed digits; the loop's
        first law closes to the engine's own residual; the column's destruction is
        the same number in steps 1, 2 and 7;
    (c) THE THREE DEFECTS are the case's own sentences, found in the files named;
    (d) the wiring: registry entry live, a child of Energy integration with a
        seeAlso in Distillation, the guides' labels exist, every step hands on to
        a step title that exists, five quiz questions, every card rendered.
\*---------------------------------------------------------------------------*/

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { CURRICULUM_TREE } from "../src/ui/methods/curriculumTree.js";
import { NOT_VILLAIN_QUIZ, NOT_VILLAIN_STEPS } from "../src/ui/methods/notVillainLesson.js";
import { NotVillainTool } from "../src/ui/methods/NotVillainTool.js";
import { CITED, DEFECTS, NV_TABLE, columnShareOfHeatPct, condenserKW, coilKW, coveragePct, dTb, etaIIPct, exergyBoughtKW, gold, loopClosureKW, pct, primaryKW, reboilerKW, stepRows, subcoolerKW, trimKW, workKW } from "../src/ui/methods/notVillainFacts.js";
import { copValue } from "../src/ui/methods/copArithmetic.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const D = "tutorials/steady/distillation/";
const flat = (s: string): string => s.replace(/\s+/g, " ");
const draw = (): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(NotVillainTool))));

/** The number in a case's own expected file (kind name key). */
function expected(c: string, kind: string, name: string, key: string): number {
  for (const ln of read(D + c + "/expected").split("\n")) {
    const p = ln.trim().split(/\s+/);
    if (p[0] === kind && p[1] === name && p[2] === key) return Number(p[3]);
  }
  throw new Error("no row " + [kind, name, key].join(" "));
}

describe("(a) the table equals the cases", () => {
  it("is what the generator writes now", () => {
    expect(() => execFileSync("python3", ["bin/curate/c759_not_villain_table.py", "--check"], { cwd: REPO })).not.toThrow();
  });
  it("every golden row the page reads is the case's own number", () => {
    expect(reboilerKW()).toBe(expected("column14_klemola_c4_splitter", "kpi", "splitter", "Q_reboiler_kW"));
    expect(condenserKW()).toBe(-expected("column14_klemola_c4_splitter", "kpi", "splitter", "Q_condenser_kW"));
    expect(coilKW()).toBe(-expected("column44_klemola_mvr", "kpi", "reboilerCoil", "Q_kW"));
    expect(workKW()).toBe(expected("column44_klemola_mvr", "kpi", "mvrCompressor", "W_shaft_kW"));
    expect(subcoolerKW()).toBe(-expected("column44_klemola_mvr", "kpi", "refluxSubcooler", "Q_kW"));
    for (const [c, k, nm, key] of [["after", "kpi", "mvrCompressor", "dT"], ["after", "kpi", "mvrCompressor", "ratio"], ["before", "kpi", "splitter", "T_top"], ["before", "kpi", "splitter", "T_bottom"]] as const)
      expect(gold(c, k, nm, key)).toBe(expected(c === "before" ? "column14_klemola_c4_splitter" : "column44_klemola_mvr", k, nm, key));
  });
  it("the column of the twin is the measured one (same duties)", () => {
    expect(expected("column44_klemola_mvr", "kpi", "splitter", "Q_reboiler_kW")).toBe(expected("column14_klemola_c4_splitter", "kpi", "splitter", "Q_reboiler_kW"));
    expect(expected("column44_klemola_mvr", "kpi", "splitter", "Q_condenser_kW")).toBe(expected("column14_klemola_c4_splitter", "kpi", "splitter", "Q_condenser_kW"));
  });
});

describe("(b) one quantity, one value", () => {
  const r = NV_TABLE.readme;
  it("the page's arithmetic equals the README's printed figure", () => {
    expect(trimKW()).toBeCloseTo(r.steamTrim_kW, 1);
    expect(copValue(coilKW(), workKW())).toBeCloseTo(r.COP, 1);
    expect(coveragePct()).toBeCloseTo(r.coverage_pct, 1);
    expect(primaryKW()[0]).toBeCloseTo(r.primary_kW[0], 0);
    expect(primaryKW()[1]).toBeCloseTo(r.primary_kW[1], 0);
    expect(pct(primaryKW()[1], primaryKW()[0])).toBeCloseTo(r.primary_saving_pct, 1);
    expect(exergyBoughtKW()[0]).toBeCloseTo(r.exergyPurchased_kW[0], 0);
    expect(exergyBoughtKW()[1]).toBeCloseTo(r.exergyPurchased_kW[1], 0);
    expect(pct(exergyBoughtKW()[1], exergyBoughtKW()[0])).toBeCloseTo(r.exergyPurchased_saving_pct, 0);
    expect(etaIIPct()[0]).toBeCloseTo(r.etaII_pct[0], 1);
    expect(etaIIPct()[1]).toBeCloseTo(r.etaII_pct[1], 1);
    expect(100 * r.steamTrim_kW / reboilerKW()).toBeCloseTo(r.steamTrim_pct, 1);
  });
  it("the loop's first law closes to the engine's own residual (the column condenser)", () => {
    // the engine's own boundary residual is 0.170 kW against the golden tolerance abs:0.3158
    expect(Math.abs(loopClosureKW())).toBeLessThan(0.3158);
    expect(Math.abs(Math.abs(loopClosureKW()) - Math.abs(gold("after", "boundary", "global", "residual_kW")))).toBeLessThan(0.01);
  });
  it("the column destroys a tenth of the reboiler heat, and less than the steam's drop", () => {
    expect(columnShareOfHeatPct()).toBeGreaterThan(11); expect(columnShareOfHeatPct()).toBeLessThan(12);
    //  the quiz answer "about a tenth" stands on this band
    expect(NOT_VILLAIN_QUIZ.map((q) => q.options.join(" ")).join(" ")).toContain("About a tenth");
    expect(r.steamDrop_kW[0]).toBeGreaterThan(r.destroyed_kW.column);
    expect(r.destroyed_kW.coil).toBeLessThan(0);
    const rows = stepRows(1).concat(stepRows(2), stepRows(7)).filter((x) => /column|Column/.test(x.what) && x.unit === "kW" && /destroyed|^Column$/.test(x.what));
    for (const x of rows) expect(x.value).toBe(r.destroyed_kW.column);
  });
  it("the loop's printed sum is within a unit's rounding of its four units; the small lift is a few kelvin", () => {
    const d = r.destroyed_kW;
    expect(Math.abs(d.compressor + d.coil + d.valve + d.subcooler - d.loop)).toBeLessThan(1);
    expect(dTb()).toBeGreaterThan(10); expect(dTb()).toBeLessThan(20);
    expect(CITED.boilerEfficiency).toBe(0.85); expect(CITED.electricityEfficiency).toBe(0.42);
  });
  it("the cited constants are the ones the case's README declares", () => {
    const t = flat(read(D + "column44_klemola_mvr/README.md"));
    expect(t).toContain("boiler efficiency 0.85 and efficiency of electricity conversion 0.42");
    expect(t).toContain("400.3 K");
  });
});

describe("(c) the three defects are the case's own sentences", () => {
  it("each is found in the file it names", () => {
    expect(DEFECTS.length).toBe(3);
    for (const d of DEFECTS) {
      const src = flat(read(D + "column44_klemola_mvr/" + d.file));
      expect(src, d.id).toContain(flat(d.text).replace(/  +/g, " "));
    }
  });
});

describe("(d) the wiring", () => {
  const entry = METHOD_TOOLS.find((m) => m.id === "distillation-not-the-villain")!;
  const find = (n: any, id: string): any => { if (n.id === id) return n; for (const c of n.children ?? []) { const r = find(c, id); if (r) return r; } return undefined; };
  it("is registered, live, a child of Energy integration, with a seeAlso in Distillation", () => {
    expect(entry.status).toBe("live");
    expect(entry.theory).toBe("sec:not-the-villain");
    expect(find(CURRICULUM_TREE as any, "energy-integration").children.map((c: any) => c.tool)).toContain("distillation-not-the-villain");
    expect(find(CURRICULUM_TREE as any, "distillation").seeAlso.map((c: any) => c.tool)).toContain("distillation-not-the-villain");
  });
  it("its guides' labels exist", () => {
    expect(read("docs/theoryGuide.tex")).toContain("\\label{sec:not-the-villain}");
    expect(read("docs/eduToolsGuide.tex")).toContain("\\label{sec:edu-not-the-villain}");
  });
  it("nine steps, each handing on; five quiz questions", () => {
    expect(NOT_VILLAIN_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const s of NOT_VILLAIN_STEPS) { expect(s.leadsTo, String(s.n)).toBeDefined(); expect(s.body.split(/\s+/).length, String(s.n)).toBeLessThan(140); }
    expect(NOT_VILLAIN_QUIZ.length).toBe(5);
  });
  it("the engine lines the first defect cites publish the side draws", () => {
    const ANCHORS: [string, number, string][] = [
      ["src/unitOperations/distillation/ColumnPublish.cpp", 493, "liquidDraw_"],
      ["src/unitOperations/distillation/ColumnPublish.cpp", 503, "vaporDraw_"],
    ];
    for (const [path, line, needle] of ANCHORS)
      expect(read(path).split("\n")[line - 1], `${path}:${line}`).toContain(needle);
  });
  it("renders every step, every card and the three defects, with no NaN", () => {
    const h = draw();
    for (let n = 1; n <= 7; n++) expect(h).toContain(`data-table="step${n}"`);
    for (const s of NOT_VILLAIN_STEPS) expect(h.replace(/<[^>]+>/g, " ")).toContain(s.title);
    expect((h.match(/data-defect="/g) ?? []).length).toBe(3);
    expect(h).not.toMatch(/NaN|undefined/);
  });
});

describe("(d) the engine line the publication paragraph cites", () => {
  // notVillainFacts.ts cites ColumnPublish.cpp:488-509 for "publishes only its
  // products and side draws"; this anchor keeps the range on the side-draw loop.
  const ANCHORS: [string, number, string][] = [
    ["src/unitOperations/distillation/ColumnPublish.cpp", 495, "produced_.push_back(s);"],
  ];
  it("lands on the side-draw publication", () => {
    for (const [path, line, needle] of ANCHORS) {
      const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../..", path), "utf-8").split("\n")[line - 1] ?? "";
      expect(text, `${path}:${line}`).toContain(needle);
    }
  });
});
