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
  columnCaseStudy -- the chapter "One column, every decision" (C754 K1).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: six steps, no `defines` (rule K-1), no result
        number typed in the prose, every step hands on to a chapter;
    (b) THE TABLE EQUALS THE CASES: the generated table is what
        bin/curate/c754_case_study_table.py writes now, and each golden row the
        page reads is the number in the case's own `expected` file;
    (c) ONE QUANTITY, ONE VALUE: the reflux ratio, the stage count and the
        reboiler duty are the same number in every step and every case that
        shows them; the shortcut's reflux IS the column's (the design's S1.1);
    (d) the numbers: the engine's products add up to the feed, the plant's
        flows close, the shortcut's R over R_min, the stop sentence is the
        engine's own (run log of shortcut02), the condenser flagged extrapolated;
    (e) the wiring: registry entry NOT live, in no node of the tree, rendered.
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
import { CASE_STUDY_LIMITS, CASE_STUDY_OPENING, CASE_STUDY_STEPS } from "../src/ui/methods/columnCaseStudyLesson.js";
import { ColumnCaseStudyTool, caseStudyBlocks } from "../src/ui/methods/ColumnCaseStudyTool.js";
import { CASE_STUDY_TABLE, SHORTCUT_REFUSAL, anchor, declared, flowKmolH, gold, plant2, rOverRmin, stepRows } from "../src/ui/methods/columnCaseStudyFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const D = "tutorials/steady/distillation/";
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const draw = (): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(ColumnCaseStudyTool))));

describe("(a) the chapter as data", () => {
  it("has six steps, each a decision with a hand-off", () => {
    expect(CASE_STUDY_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const s of CASE_STUDY_STEPS) { expect(s.leadsTo, String(s.n)).toBeDefined(); expect(s.body.split(/\s+/).length, String(s.n)).toBeLessThan(140); }
    expect(caseStudyBlocks().map((b) => b.title)).toEqual(CASE_STUDY_STEPS.map((s) => s.title));
    expect(CASE_STUDY_OPENING.trim().endsWith("?")).toBe(false);
  });
  it("defines nothing (K-1)", () => {
    expect(CASE_STUDY_STEPS.flatMap((s) => s.defines ?? [])).toEqual([]);
  });
  it("types no engine result in the prose", () => {
    const prose = [CASE_STUDY_OPENING, ...CASE_STUDY_STEPS.map((s) => s.body + (s.note ?? "")), ...CASE_STUDY_LIMITS.map((l) => l.body)].join(" ");
    for (const n of ["11.44", "9.76", "10.15", "52.42", "9.92", "113.06", "0.9243", "0.9824", "335.08", "319.76", "1015", "1.222", "6.225"]) expect(prose).not.toContain(n);
  });
});

describe("(b) the table equals the cases", () => {
  it("is what the generator writes now", () => {
    const r = execFileSync("python3", [join(REPO, "bin/curate/c754_case_study_table.py"), "--check"], { stdio: "pipe" });
    expect(r).toBeDefined();
  });
  it("each golden row read by the page is the number of the case's expected file", () => {
    const cases: [Parameters<typeof gold>[0], string][] = [["measured", "column14_klemola_c4_splitter"], ["sized", "column14b_klemola_sizing"], ["ideal", "column15_klemola_ideal_trays"], ["shortcut", "shortcut02b_klemola_without_butenes"]];
    for (const [k, dir] of cases) {
      const file = read(D + dir + "/expected");
      for (const ln of file.split("\n").filter((l) => /^(kpi|stream|utility|equipment|boundary)\s/.test(l))) {
        const p = ln.trim().split(/\s+/);
        const v = Number(p[3]);
        if (!Number.isFinite(v)) continue;
        if (p[p.length - 1] === "anchor") expect(p[0] === "stream" ? anchor(p[1]!, p[2]!) : null, `${dir} ${p.slice(0, 3).join(" ")}`).toBe(v);
        else expect(gold(k, p[0]!, p[1]!, p[2]!), `${dir} ${p.slice(0, 3).join(" ")}`).toBe(v);
      }
    }
  });
  it("the stop sentence is the engine's: it is in the README of the case and says the three butenes lie between the keys", () => {
    expect(read(D + "shortcut02_klemola_c4_splitter/README.md")).toContain(SHORTCUT_REFUSAL);
    expect(SHORTCUT_REFUSAL).toContain("a distributed non-key lies BETWEEN the keys");
    expect(CASE_STUDY_TABLE.activityModel).toBe("UNIFAC");
    expect(CASE_STUDY_TABLE.fugacityModel).toBe("SRK");
  });
  it("the plant's table is Table 2 and the geometry is Table 1", () => {
    expect(plant2("feed", "flow_kgph")).toBe(26234);
    expect(plant2("boiler", "duty_MW")).toBe(10.24);
    expect(CASE_STUDY_TABLE.plantGeometry.find((r) => r.item === "trayCount")!.value).toBe("74");
  });
});

describe("(c) one quantity, one value", () => {
  it("the reflux ratio of the shortcut, of the column and of its sibling is one number, and equals the declaration", () => {
    const R = gold("measured", "kpi", "splitter", "R");
    expect(R).not.toBeNull();
    expect(gold("shortcut", "kpi", "column", "R")).toBe(R);
    expect(gold("sized", "kpi", "splitter", "R")).toBe(R);
    expect(declared("refluxRatio")).toBe(R);
  });
  it("the stage count, the feed stage and the Murphree efficiency of the case are its declarations", () => {
    expect(gold("measured", "kpi", "splitter", "nStages")).toBe(declared("nStages"));
    expect(gold("measured", "kpi", "splitter", "feedStage")).toBe(declared("feedStage"));
    expect(gold("measured", "kpi", "splitter", "murphreeEfficiency")).toBe(declared("murphreeEfficiency"));
  });
  it("the duties of the measured case and of its sibling are equal (the rows they share)", () => {
    for (const k of ["Q_reboiler_kW", "Q_condenser_kW", "x_D_LK", "x_B_HK", "T_top", "T_bottom"]) expect(gold("sized", "kpi", "splitter", k), k).toBe(gold("measured", "kpi", "splitter", k));
  });
  it("the condenser is the sum of its two zones", () => {
    const a = gold("sized", "kpi", "splitter", "Q_condenserCondensing_kW")!, b = gold("sized", "kpi", "splitter", "Q_condenserSubcooling_kW")!;
    expect(a + b).toBeCloseTo(gold("sized", "kpi", "splitter", "Q_condenser_kW")!, 6);
  });
});

describe("(d) the numbers of the steps", () => {
  it("the engine's products add up to its feed, and the plant's flows close", () => {
    const rows = stepRows(1);
    const closure = rows.find((r) => r.what === "distillate + bottoms - feed")!;
    expect(Math.abs(closure.value!)).toBeLessThan(1e-9 * flowKmolH("feed")!);
    expect(rows.find((r) => r.what === "plant distillate + bottoms - feed")!.value).toBe(0);
  });
  it("the plant's anchors are within one per cent of the engine's two key purities", () => {
    const d = stepRows(5).filter((x) => x.by === "page" && /^(i|n)-butane .*difference from the plant$/.test(x.what));
    expect(d.length).toBe(2);
    for (const r of d) expect(Math.abs(r.value!)).toBeLessThan(1);
    const duty = stepRows(5).find((x) => x.what === "reboiler duty: difference from the plant")!;
    expect(duty.value!).toBeLessThan(-4);
    expect(anchor("distillate", "isoButane")).toBeGreaterThan(0.9);
  });
  it("the shortcut's reflux is only a little above its minimum, and asks for more stages than the column has", () => {
    const x = rOverRmin()!;
    expect(x).toBeGreaterThan(1);
    expect(x).toBeLessThan(1.3);
    expect(gold("shortcut", "kpi", "column", "N_theoretical")!).toBeGreaterThan(gold("measured", "kpi", "splitter", "nStages")!);
  });
  it("the shortcut's N_min is below the stages the column has, and the key volatility is above one", () => {
    expect(gold("shortcut", "kpi", "column", "N_min")!).toBeLessThan(gold("measured", "kpi", "splitter", "nStages")!);
    expect(gold("shortcut", "kpi", "column", "alpha_LK_HK")!).toBeGreaterThan(1);
  });
  it("the reflux leaves colder than the column's top, and the subcooling duty is the smaller zone", () => {
    expect(gold("measured", "stream", "distillate", "T")!).toBeLessThan(gold("measured", "kpi", "splitter", "T_top")!);
    expect(Math.abs(gold("sized", "kpi", "splitter", "Q_condenserSubcooling_kW")!)).toBeLessThan(Math.abs(gold("sized", "kpi", "splitter", "Q_condenserCondensing_kW")!));
  });
  it("the sum of bare-module costs is the sum of its five rows, and the condenser is outside the range of its correlation", () => {
    const rows = stepRows(6);
    const items = rows.filter((r) => r.what.startsWith("bare-module cost of")).reduce((a, r) => a + r.value!, 0);
    expect(rows.find((r) => r.what === "sum of the five bare-module costs")!.value).toBeCloseTo(items, 3);
    expect(gold("sized", "equipment", "splitter/condenser", "values.A")!).toBeGreaterThan(1000);
    expect(read(D + "column14b_klemola_sizing/README.md")).toMatch(/EXTRAPOLATED|extrapolated/);
  });
});

describe("(e) the wiring", () => {
  const entry = METHOD_TOOLS.find((m) => m.id === "column-case-study")!;
  it("is registered, not live, and in no node of the tree", () => {
    expect(entry).toBeDefined();
    expect(entry.status).toBe("planned");
    expect(entry.theory).toBe("sec:column-case-study");
    expect(JSON.stringify(CURRICULUM_TREE)).not.toContain("column-case-study");
  });
  it("renders every step, every card and the refusal, and marks the extrapolated cost", () => {
    const h = text(draw());
    for (const s of CASE_STUDY_STEPS) expect(h).toContain(s.title);
    for (let n = 1; n <= 6; n++) expect(draw()).toContain(`data-table="step${n}"`);
    expect(h).toContain("a distributed non-key lies BETWEEN the keys");
    expect(h).toContain("EXTRAPOLATED");
    expect(h).toContain("UNIFAC");
  });
});
