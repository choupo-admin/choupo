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
  columnCaseStudy -- the chapter "One column, every decision" (C754 K1 and K2).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: twelve steps, no `defines` (rule K-1), no result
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
    (e) the wiring: registry entry live, the last child of the Distillation node, rendered,
        the three damaged copies one-edit each; (f) the numbers of steps 7-12 and the four problems.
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
import { CASE_STUDY_LIMITS, CASE_STUDY_OPENING, CASE_STUDY_PROBLEMS, CASE_STUDY_QUIZ, CASE_STUDY_STEPS } from "../src/ui/methods/columnCaseStudyLesson.js";
import { CASE_STUDY_BREAKS, ColumnCaseStudyTool, caseStudyBlocks } from "../src/ui/methods/ColumnCaseStudyTool.js";
import { CASE_STUDY_TABLE, CS_PROBLEM, PROFILE_T, SHORTCUT_REFUSAL, anchor, caseStudyProblemSolutions, declared, flowKmolH, gold, heatSum, overheadVapour, plant2, plantGeom, rOverRmin, steepest, stepRows } from "../src/ui/methods/columnCaseStudyFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const D = "tutorials/steady/distillation/";
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const draw = (): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(ColumnCaseStudyTool))));

describe("(a) the chapter as data", () => {
  it("has twelve steps, each a decision with a hand-off", () => {
    expect(CASE_STUDY_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const s of CASE_STUDY_STEPS) { expect(s.leadsTo, String(s.n)).toBeDefined(); expect(s.body.split(/\s+/).length, String(s.n)).toBeLessThan(160); }  // 160: the concept marks of C588 lengthened step 9 to 154 words
    expect(caseStudyBlocks().map((b) => b.title)).toEqual([...CASE_STUDY_STEPS.map((s) => s.title), "Open problems with worked solutions"]);
    expect(CASE_STUDY_OPENING.trim().endsWith("?")).toBe(false);
  });
  it("defines nothing (K-1)", () => {
    expect(CASE_STUDY_STEPS.flatMap((s) => s.defines ?? [])).toEqual([]);
  });
  it("types no engine result in the prose", () => {
    const prose = [CASE_STUDY_OPENING, ...CASE_STUDY_STEPS.map((s) => s.body + (s.note ?? "")), ...CASE_STUDY_LIMITS.map((l) => l.body)].join(" ");
    for (const n of ["11.44", "10.13", "10.53", "52.42", "9.92", "113.06", "0.9243", "0.9824", "335.08", "319.76", "1052", "1.211", "6.228", "1.191", "0.825", "225.1", "37.7", "8705", "1821", "2.9", "46.6", "0.738", "1766", "1935"]) expect(prose).not.toContain(n);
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
    expect(duty.value!).toBeCloseTo(-1.117, 3);
    expect(anchor("distillate", "isoButane")).toBeGreaterThan(0.9);
  });
  it("the shortcut's reflux is only a little above its minimum, and asks for more stages than the column has", () => {
    const x = rOverRmin()!;
    expect(x).toBeGreaterThan(1);
    expect(x).toBeLessThan(1.3);
    expect(gold("shortcut", "kpi", "column", "N_theoretical")!).toBeGreaterThan(gold("measured", "kpi", "splitter", "nStages")!);
  });
  it("step 7 shows the reflux over its minimum, and neither its prose nor the quiz key says 'far from the minimum reflux' (C633 F3: the ratio is a little above one, the old sentence said the opposite)", () => {
    const row = stepRows(7).find((r) => r.what === "reflux over the shortcut's minimum");
    expect(row?.value).toBe(rOverRmin());
    const text = JSON.stringify(CASE_STUDY_STEPS) + JSON.stringify(CASE_STUDY_QUIZ);
    expect(text).not.toMatch(/far from its minimum reflux/);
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
  it("is registered, live, and the last child of the Distillation node", () => {
    expect(entry).toBeDefined();
    expect(entry.status).toBe("live");
    expect(entry.theory).toBe("sec:column-case-study");
    const find = (n: any): any => { if (n.id === "distillation") return n; for (const c of n.children ?? []) { const r = find(c); if (r) return r; } return undefined; };
    const node = find(CURRICULUM_TREE as any);
    expect(node.children[node.children.length - 1].tool).toBe("column-case-study");
    expect(node.intro).not.toMatch(/\b(twelve|thirteen|\d+) chapters/);
  });
  it("the three damaged copies edit one line each, of a file the case has, once", () => {
    const flow = read(D + "column14_klemola_c4_splitter/system/flowsheetDict");
    expect(CASE_STUDY_BREAKS.length).toBe(3);
    for (const b of CASE_STUDY_BREAKS) expect(flow.split(b.edit.find).length - 1, b.id).toBe(1);
  });
  it("renders every step, every card and the refusal, and marks the extrapolated cost", () => {
    const h = text(draw());
    for (const s of CASE_STUDY_STEPS) expect(h).toContain(s.title);
    for (let n = 1; n <= 12; n++) expect(draw()).toContain(`data-table="step${n}"`);
    expect(h).toContain("a distributed non-key lies BETWEEN the keys");
    expect(h).toContain("EXTRAPOLATED");
    expect(h).toContain("UNIFAC");
  });
});

describe("(f) the numbers of steps 7-12 and the problems", () => {
  const v = (n: number, what: string): number => stepRows(n).find((r) => r.what === what)!.value!;
  it("step 7: the efficiency as measured is the plant's input, above one, and the column at one barely moves", () => {
    expect(v(7, "Murphree efficiency of the plant, an input of the case")).toBe(declared("murphreeEfficiency"));
    expect(declared("murphreeEfficiency")!).toBeGreaterThan(1);
    expect(Math.abs(v(7, "i-butane in the distillate: efficiency one against the plant") - (gold("measured", "kpi", "splitter", "x_D_LK")! / anchor("distillate", "isoButane")! - 1) * 100)).toBeLessThan(0.2);
    for (const k of ["x_D_LK", "x_B_HK", "Q_reboiler_kW"]) expect(Math.abs(gold("ideal", "kpi", "splitter", k)! / gold("measured", "kpi", "splitter", k)! - 1), k).toBeLessThan(0.002);
    expect(v(7, "ideal trays over real trays, plant")).toBeCloseTo(plantGeom("overallEfficiency")!, 0);
  });
  it("step 8: the rated diameter is the plant's, the two sections ask for slightly more, the flood approach is below one, no downcomer is beyond its limit", () => {
    expect(v(8, "diameter at which the tray is rated")).toBe(plantGeom("diameter"));
    expect(v(8, "diameter the rectifying flows ask for")).toBeGreaterThan(v(8, "diameter at which the tray is rated"));
    expect(v(8, "diameter the stripping flows ask for")).toBeGreaterThan(v(8, "diameter at which the tray is rated"));
    expect(v(8, "largest approach to flooding")).toBeLessThan(1);
    expect(v(8, "stages whose downcomer backup exceeds its limit")).toBe(0);
    expect(v(8, "stages below the closed balance point of the valves")).toBe(0);
    expect(v(8, "valves per tray (the case's transcription of Table 1)")).toBe(772);
  });
  it("step 9: the duties and the boundary heat are one number, the condenser is the sum of its two zones", () => {
    expect(heatSum()!).toBeCloseTo(gold("sized", "boundary", "global", "Q_boundary_kW")!, 6);
    expect(v(9, "reboiler duty")).toBe(gold("measured", "kpi", "splitter", "Q_reboiler_kW"));
    expect(v(9, "subcooling part over the total condenser duty")).toBeGreaterThan(0);
    expect(v(9, "subcooling part over the total condenser duty")).toBeLessThan(50);
  });
  it("step 10: the profile's two ends are the golden temperatures, and the steepest pair is read from the profile", () => {
    expect(PROFILE_T.length).toBe(75);
    expect(PROFILE_T[0]! + 273.15).toBeCloseTo(gold("measured", "kpi", "splitter", "T_top")!, 6);
    expect(PROFILE_T[74]! + 273.15).toBeCloseTo(gold("measured", "kpi", "splitter", "T_bottom")!, 6);
    for (let k = 1; k < 75; k++) expect(PROFILE_T[k]!, String(k)).toBeGreaterThan(PROFILE_T[k - 1]!);
    const a = steepest(false), b = steepest(true);
    expect(a.dT).toBeGreaterThanOrEqual(b.dT);
    expect(b.stage).toBeGreaterThan(1);
    expect(v(10, "steepest change between two stages")).toBe(a.dT);
    expect(a.dT).toBeGreaterThan(v(10, "mean change of temperature per tray"));
  });
  it("step 11: the overhead vapour is D (1 + R), the drum volume over the condensate flow is the residence time, the cause is one the engine computes", () => {
    expect(overheadVapour()!).toBeCloseTo(flowKmolH("distillate")! * (1 + gold("sized", "kpi", "splitter", "R")!), 9);
    expect(v(11, "drum volume over condensate flow")).toBeCloseTo(v(11, "residence time the drum is sized for"), 1);
    const src = read("src/postProcessing/sizing/ReliefValveSize.cpp");
    const implemented = /implemented = \{([^}]*)\}/.exec(src)![1]!;
    for (const w of ["blockedOutlet", "fire", "coolingFailure"]) expect(implemented).toContain(`"${w}"`);
  });
  it("step 12: the three refusals are in the engine's own source", () => {
    const col = read("src/unitOperations/distillation/ColumnSpec.cpp") + read("src/unitOperations/distillation/ColumnDiagnosis.cpp");
    expect(col).toContain("must be 2..nStages");
    expect(col).toContain("is physically infeasible");
  });
  it("the problems: the solutions are the arithmetic of the statements", () => {
    expect(CASE_STUDY_PROBLEMS.map((p) => p.n)).toEqual([1, 2, 3, 4]);
    const sol = caseStudyProblemSolutions();
    expect(sol[1]!.lines[0]).toContain("116.7 %");
    expect(sol[2]!.lines[0]).toContain("650.0 kW");
    expect(sol[3]!.lines[1]).toContain("520.0 kPa");
    expect(sol[4]!.lines[0]).toContain("200.0 kmol/h");
    expect(sol[4]!.lines[1]).toContain("11600.0 kg/h");
    for (const p of CASE_STUDY_PROBLEMS) expect(Object.keys(sol[p.n]!).sort()).toEqual(["error", "lines"]);
    expect(CS_PROBLEM.efficiency.ideal).toBe(70);
    for (const n of [1, 2, 3, 4]) expect(draw()).toContain(`data-problem="${n}"`);
  });
  it("the quiz has five questions, and the chapter draws them and the problems", () => {
    expect(CASE_STUDY_QUIZ.length).toBe(5);
    const h = text(draw());
    expect(h).toContain("Three damaged copies");
    for (const q of CASE_STUDY_QUIZ) expect(h).toContain(q.q.replace(/\s+/g, " "));
  });
});
