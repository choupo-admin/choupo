/*---------------------------------------------------------------------------*       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \|//      H eat-transfer | https://choupo.org
     \\|///     O perations    |
      \|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  The engineering-family chapter (C704 S1): its place in the tree, the source
  lines it cites, the numbers of its problems, and the page rendered from the
  recorded native runs.  Counts come from the tree, never from a literal.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { EM_SALTS } from "../src/case/electrolyteModels.js";
import {
  diffPct, meissnerImax, meissnerQ, pairNote, pointAt, readCurve, reducedGamma, type EsRun,
} from "../src/case/electrolyteSection.js";
import { EE_CITATIONS, EE_LIMITS, EE_OPENING, EE_PROBLEMS, EE_STEPS } from "../src/ui/methods/electrolyteEngineeringLesson.js";
import { ElectrolyteEngineeringTool, problemSolution } from "../src/ui/methods/ElectrolyteEngineeringTool.js";
import { METHOD_TOOLS, familyOf, treeIndex } from "../src/ui/methods/registry.js";
import { CURRICULUM_TREE, isChapterRef, isTreeNode } from "../src/ui/methods/curriculumTree.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "electrolyteEngineering.json"), "utf-8")) as Record<string, EsRun>;
const salt = (id: string) => EM_SALTS.find((s) => s.id === id)!;

describe("electrolyte-engineering: its place in the tree", () => {
  it("a node nested in a node with chapters shows ONE chapter bar, the inner one, for both tools", () => {
    const a = familyOf("electrolyte-models"), b = familyOf("electrolyte-engineering");
    expect(a?.id).toBe("electrolyte-model-choice");
    expect(b?.id).toBe("electrolyte-model-choice");
    const node = treeIndex().byId.get("electrolyte-model-choice")!.node;
    const live = treeIndex().chaptersUnder(node).map((c) => c.tool);
    expect(b!.steps.map((x) => x.tool)).toEqual(live);
    expect(live).toContain("electrolyte-engineering");
  });
  it("the parent's bar does not repeat the nested chapters: a tool is in one family only", () => {
    const outer = familyOf("bjerrum")!;
    expect(outer.id).toBe("electrolyte-solutions");
    const inner = familyOf("electrolyte-engineering")!;
    for (const st of inner.steps) expect(outer.steps.map((x) => x.tool)).not.toContain(st.tool);
  });
  it("the section's other chapters are written down, drawn nowhere, and the neighbours keep their order", () => {
    const parent = treeIndex().byId.get("electrolyte-solutions")!.node;
    const kids = parent.children.map((c) => isTreeNode(c) ? c.id : isChapterRef(c) ? c.tool : (c as { toWrite: string }).toWrite);
    const i = kids.indexOf("electrolyte-model-choice");
    expect(kids[i - 1]).toBe("bjerrum");
    expect(kids.slice(i + 1)).toEqual(["salt-mixing", "sour-water"]);
    expect(CURRICULUM_TREE).toBeTruthy();
  });
  it("is a live tool of the registry with the Theory Guide label the design names", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "electrolyte-engineering")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe("sec:bromley-engineering");
    const tex = readFileSync(join(REPO, "docs/theoryGuide.tex"), "utf-8");
    expect(tex).toContain(`\\label{${t.theory}}`);
    expect(tex).toContain("\\label{sec:meissner-q}");
  });
});

describe("electrolyte-engineering: the source lines the lesson cites", () => {
  for (const c of EE_CITATIONS)
    it(`${c.file}:${c.line}`, () => {
      const line = readFileSync(join(REPO, c.file), "utf-8").split("\n")[c.line - 1] ?? "";
      expect(line).toContain(c.contains);
    });
});

describe("electrolyte-engineering: the text", () => {
  it("is impersonal", () => {
    const all = [EE_OPENING, ...EE_STEPS.map((s) => `${s.body} ${s.note ?? ""}`), ...EE_LIMITS.map((l) => l.body)].join(" ");
    expect(all).not.toMatch(/\b(you|your|we|our)\b/i);
  });
  it("section titles are unique", () => {
    const t = [...EE_STEPS.map((s) => s.title), "Problems"];
    expect(new Set(t).size).toBe(t.length);
  });
});

describe("electrolyte-engineering: the numbers of the recorded runs and of the problems", () => {
  it("CaCl2 at 3 mol/kg equals the design's measured row (Pitzer 1.4771, Bromley -10.4 %, Meissner +17.2 %)", () => {
    const s = salt("CaCl2");
    const g = (f: "pitzerHMW" | "bromley" | "meissner") => pointAt(readCurve(FX.CaCl2!, s, f), 3)!.gamma;
    expect(g("pitzerHMW")).toBeCloseTo(1.4771, 4);
    expect(diffPct(g("bromley"), g("pitzerHMW"))).toBeCloseTo(-10.4, 1);
    expect(diffPct(g("meissner"), g("pitzerHMW"))).toBeCloseTo(17.2, 1);
  });
  it("Problem 1 states the engine's values and its solution closes on them", () => {
    const p = problemSolution(EE_PROBLEMS[0]!, FX.CaCl2!)!;
    expect(p.statement).toContain("1.4771");
    expect(p.statement).toContain("1.3235");
    expect(p.statement).toContain("1.7309");
    expect(p.lines[0]).toContain("−10.4 %".replace("−", "-"));
    expect(p.lines[1]).toContain("17.2 %");
    expect(p.lines[2]).toContain("2 mol/kg".replace("2", String(2))); // the table of CaCl2 ends at 2 mol/kg
  });
  it("Problem 2: I = 6 mol/kg and Gamma = sqrt(gamma) for a 1-2 salt", () => {
    const s = salt("Na2SO4");
    const p = problemSolution(EE_PROBLEMS[1]!, FX.Na2SO4!)!;
    expect(p.lines[0]).toContain("= 6.00 mol/kg");
    const g = pointAt(readCurve(FX.Na2SO4!, s, "pitzerHMW"), 2)!.gamma;
    expect(reducedGamma(g, s)).toBeCloseTo(Math.sqrt(g), 12);
    expect(p.lines[1]).toContain(reducedGamma(g, s).toFixed(4));
  });
  it("the engine's notes keep the shape the page parses (design R5)", () => {
    expect(meissnerQ(FX.CaCl2!, salt("CaCl2"))).toBeCloseTo(2.4, 6);
    expect(pairNote(FX.CaCl2!, "bromley", salt("CaCl2"))?.message).toMatch(/^pair Ca-Cl: B = 0\.0948 kg\/mol, a FITTED salt value/);
    expect(meissnerImax(FX.NaCl!, salt("NaCl"))).toBe(3);
  });
});

describe("electrolyte-engineering: the page, mounted on the recorded runs", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(ElectrolyteEngineeringTool as (p: { runs: typeof FX }) => JSX.Element, { runs: FX })));
  it("draws the three AAD rows of every salt from the engine's diagnostics, and the two problems", () => {
    for (const s of EM_SALTS) expect(html).toContain(`data-aad-row="${s.id}"`);
    expect(html).toContain('data-problem="1"');
    expect(html).toContain('data-problem="2"');
    expect(html).toContain("1.54");   // Bromley, CaCl2, as in bromley_gamma_hamer_wu / design 4
    expect(html).toContain("9.16");   // Meissner, CaCl2, as in meissner_q_curves/expected
  });
  it("shades the part of the figure beyond the table", () => {
    expect(html).toContain('data-shade="beyond-table"');
  });
});
