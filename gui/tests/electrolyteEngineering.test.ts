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

import { measuredTable } from "../src/ui/methods/electrolyteModelsData.js";
import { EM_SALTS } from "../src/case/electrolyteModels.js";
import {
  diffPct, meissnerImax, meissnerQ, pairNote, pointAt, readCurve, reducedGamma, type EsRun,
} from "../src/case/electrolyteSection.js";
import { EE_CITATIONS, EE_LIMITS, EE_OPENING, EE_PROBLEMS, EE_STEPS } from "../src/ui/methods/electrolyteEngineeringLesson.js";
import { BAND_GRID, ElectrolyteEngineeringTool, MOLALITY_CHOICES, problemSolution } from "../src/ui/methods/ElectrolyteEngineeringTool.js";
import { nodeView } from "../src/ui/methods/EduToolsHome.js";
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
  it("the home card of the parent family numbers its own chapters (as its bar does) and reaches the nested node", () => {
    const parentId = treeIndex().byId.get("electrolyte-solutions")!.path.slice(-2)[0]!.id;
    const it = nodeView(parentId)!.items.find((x) => x.kind === "family" && x.node.id === "electrolyte-solutions");
    expect(it && it.kind === "family" ? it.chapters.map((c) => c.tool) : []).toEqual(familyOf("bjerrum")!.steps.map((x) => x.tool));
    expect(it && it.kind === "family" ? it.nested.map((n) => n.id) : []).toEqual(["electrolyte-model-choice"]);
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
    for (const p of EE_PROBLEMS) {
      const sol = problemSolution(p, FX[p.salt]!)!;
      expect([sol.statement, ...sol.lines, sol.error].join(" ")).not.toMatch(/\b(you|your|we|our)\b/i);
    }
    const tsx = readFileSync(join(HERE, "../src/ui/methods/ElectrolyteEngineeringTool.tsx"), "utf-8");
    expect(tsx).not.toMatch(/\b(you|your)\b/i);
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
  it("the states of the problems are on no other part of the page", () => {
    for (const p of EE_PROBLEMS) {
      expect(MOLALITY_CHOICES.map(Number)).not.toContain(p.m);
      expect(BAND_GRID as readonly number[]).not.toContain(p.m);
    }
    const page = renderToStaticMarkup(createElement(MantineProvider, null,
      createElement(ElectrolyteEngineeringTool as (p: { runs: typeof FX }) => JSX.Element, { runs: FX })));
    const outside = page.replace(/<div[^>]*data-problems[\s\S]*$/, "");
    for (const p of EE_PROBLEMS) {
      const g = pointAt(readCurve(FX[p.salt]!, salt(p.salt), "pitzerHMW"), p.m)!.gamma.toFixed(4);
      expect(page).toContain(g);          // inside the problems
      expect(outside).not.toContain(g);   // and nowhere else
    }
  });
  it("Problem 1 states the engine's values and its solution closes on them", () => {
    const p = problemSolution(EE_PROBLEMS[0]!, FX.CaCl2!)!;
    expect(p.statement).toContain("1.0761");
    expect(p.statement).toContain("1.0053");
    expect(p.statement).toContain("1.2840");
    expect(p.lines[0]).toContain("-6.6 %");
    expect(p.lines[1]).toContain("19.3 %");
    expect(p.lines[2]).toContain("ends at 2 mol/kg");
  });
  it("Problem 2: I = 4.5 mol/kg and Gamma = sqrt(gamma) for a 1-2 salt", () => {
    const s = salt("Na2SO4");
    const p = problemSolution(EE_PROBLEMS[1]!, FX.Na2SO4!)!;
    expect(p.lines[0]).toContain("= 4.50 mol/kg");
    const g = pointAt(readCurve(FX.Na2SO4!, s, "pitzerHMW"), 1.5)!.gamma;
    expect(reducedGamma(g, s)).toBeCloseTo(Math.sqrt(g), 12);
    expect(p.lines[1]).toContain("Pitzer 0.4137, Bromley 0.4150, Meissner 0.4260");
  });
  it("the engine's notes keep the shape the page parses (design R5)", () => {
    expect(meissnerQ(FX.CaCl2!, salt("CaCl2"))).toBeCloseTo(2.4, 6);
    expect(pairNote(FX.CaCl2!, "bromley", salt("CaCl2"))?.message).toMatch(/^pair Ca-Cl: B = 0\.0948 kg\/mol, a FITTED salt value/);
    expect(meissnerImax(FX.NaCl!, salt("NaCl"))).toBe(3);
  });
});

describe("electrolyte-engineering: the page, mounted on the recorded runs", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null,
    createElement(ElectrolyteEngineeringTool as (p: { runs: typeof FX }) => JSX.Element, { runs: FX })));
  const cells = (row: string): string[] => {
    const tr = new RegExp(`<tr[^>]*data-${row}[^>]*>([\\s\\S]*?)</tr>`).exec(html)![1]!;
    return [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ""));
  };
  it("the AAD cells hold the engine's values of the published cases (salt, rows, source, Pitzer, Bromley, Meissner)", () => {
    const c = cells('aad-row="CaCl2"');
    expect(c[0]).toContain("CaCl");
    expect(c[2]).toBe("Goldberg and Nuttall (1978)");
    expect(c.slice(3)).toEqual(["0.69", "1.54", "9.16"]);
    expect(cells('aad-row="NaCl"')[2]).toBe("Hamer and Wu (1972)");
    expect(cells('aad-row="NaCl"').slice(3)).toEqual(["0.11", "0.57", "2.10"]);
    expect(cells('aad-row="KCl"').slice(3)[1]).toBe("0.11");
  });
  it("the band row of 3 mol/kg reads the design's differences", () => {
    const c = cells('band-row="3"');
    expect(c[2]).toBe("-10.4 %");
    expect(c[3]).toBe("+17.2 %");
  });
  it("the shading starts at the last row of the table, in m and in I", () => {
    const froms = [...html.matchAll(/data-shade-from="([0-9.]+)"/g)].map((m) => Number(m[1]));
    const t = measuredTable(salt("CaCl2"));
    const mEnd = t.rows[t.rows.length - 1]!.m;
    expect(froms).toEqual([mEnd, 0.5 * mEnd * (1 * 4 + 2 * 1)]);
  });
  it("the self-test box is its own panel and names the three salts it runs on", () => {
    expect(html).toContain("self-test on NaCl, CaCl₂ and Na₂SO₄");
    for (const n of ["dev_bromley_eq4", "dev_bromley_eq5", "dev_meissner_split"]) expect(html).toContain(`data-selftest="${n}"`);
    const c = (n: string) => [...new RegExp(`data-selftest="${n}"[^>]*>([\\s\\S]*?)</tr>`).exec(html)![1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ""));
    expect(c("dev_bromley_eq4")[2]).toBe("γ± against equation (4)");
    expect(c("dev_bromley_eq5")[2]).toBe("φ against equation (5)");
  });
  it("draws the two problems and the shaded part", () => {
    expect(html).toContain('data-problem="1"');
    expect(html).toContain('data-problem="2"');
  });
});
