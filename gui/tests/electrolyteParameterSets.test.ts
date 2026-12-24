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
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  The parameter-sets chapter (C704 S2): its place in the tree, the source lines
  it cites, the records it reads, the numbers of its problems, and the page
  rendered from the recorded native runs.  Counts come from the tree, never
  from a literal.
\*---------------------------------------------------------------------------*/

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  DECLARING_PAIRS, GYPSUM_STATES, GYP_NACL_PROBLEMS, GYP_NACL_SHOWN, declaredList, gypsumCaseFiles, gypsumConstants, pairRaw,
  solubility, stateRecords, type GypRun, type GypsumState,
} from "../src/ui/methods/electrolyteParameterSetsData.js";
import {
  EP_CITATIONS, EP_LIMITS, EP_OPENING, EP_PROBLEMS, EP_STEPS,
} from "../src/ui/methods/electrolyteParameterSetsLesson.js";
import { ElectrolyteParameterSetsTool, problemSolution } from "../src/ui/methods/ElectrolyteParameterSetsTool.js";
import { METHOD_TOOLS, familyOf, treeIndex } from "../src/ui/methods/registry.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "electrolyteParameterSets.json"), "utf-8")) as Record<GypsumState, GypRun>;
const html = (): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(ElectrolyteParameterSetsTool, { runs: FX } as never)));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
/** The text of the first element carrying the attribute (and value). */
const cell = (h: string, attr: string): string => {
  const m = new RegExp(`${attr}[^>]*>([\\s\\S]*?)</(?:p|td|div|span)>`).exec(h);
  return m ? text(m[1]!).trim() : "";
};

describe("electrolyte-parameter-sets: its place in the tree", () => {
  it("is the fourth chapter of the node, in the node's one chapter bar", () => {
    const fam = familyOf("electrolyte-parameter-sets")!;
    expect(fam.id).toBe("electrolyte-model-choice");
    const tools = fam.steps.map((x) => x.tool);
    expect(tools.indexOf("electrolyte-parameter-sets")).toBe(tools.indexOf("electrolyte-side-by-side") + 1);
    const node = treeIndex().byId.get("electrolyte-model-choice")!.node;
    expect(treeIndex().chaptersUnder(node).map((c) => c.tool)).toEqual(tools);
  });
  it("is a live tool whose Theory link opens a label that exists", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "electrolyte-parameter-sets")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe("sec:pitzer-set-complexes");
    expect(readFileSync(join(REPO, "docs/theoryGuide.tex"), "utf-8")).toContain(`\\label{${t.theory}}`);
  });
  it("is in the EduTools Guide, the AI file and its capability line, by its id", () => {
    expect(readFileSync(join(REPO, "docs/eduToolsGuide.tex"), "utf-8")).toContain("\\label{sec:edu-electrolyte-parameter-sets}");
    expect(readFileSync(join(REPO, "docs/ai/edutools.md"), "utf-8")).toContain("`electrolyte-parameter-sets`");
  });
});

describe("electrolyte-parameter-sets: the source lines it cites hold their fragment", () => {
  for (const c of EP_CITATIONS)
    it(`${c.file}:${c.line}`, () => {
      expect(readFileSync(join(REPO, c.file), "utf-8").split("\n")[c.line - 1]).toContain(c.contains);
    });
});

describe("electrolyte-parameter-sets: the records are the catalogue's, read as text", () => {
  it("every sulfate record the page lists is read, and the declarations are the ones the Theory Guide states", () => {
    expect(declaredList(pairRaw("Ca-SO4"), "complexes")).toEqual([]);
    expect(declaredList(pairRaw("Ca-SO4"), "solidPhases")).toEqual(["gypsumAppelo2015", "anhydriteAppelo2015"]);
    expect(declaredList(pairRaw("H-SO4"), "complexes")).toEqual(["HSO4"]);
    expect(declaredList(pairRaw("Ba-SO4"), "complexes")).toEqual(["BaSO4aq"]);
    expect(declaredList(pairRaw("Ba-SO4"), "solidPhases")).toEqual(["bariteMonnin1999"]);
    expect(declaredList(pairRaw("Na-SO4"), "solidPhases")).toBeNull();
    expect(DECLARING_PAIRS.length).toBe(5);
  });
  it("the gypsum constants are the two of components/gypsum.dat, one of them declared the same solid", () => {
    const raw = readFileSync(join(REPO, "data/standards/components/gypsum.dat"), "utf-8");
    const k = gypsumConstants();
    expect(k.map((x) => x.phase).sort()).toEqual(["gypsum", "gypsumAppelo2015"]);
    for (const c of k) expect(raw).toContain(`logK25 ${c.logK25};`);
    expect(k.find((x) => x.phase === "gypsumAppelo2015")!.sameSolidAs).toBe("gypsum");
    expect(k.find((x) => x.phase === "gypsum")!.sameSolidAs).toBeNull();
  });
  it("state A, B: a variationOf copy of the catalogue text, every coefficient line identical, the declarations taken out", () => {
    const a = stateRecords("A"), b = stateRecords("B");
    expect(Object.keys(a).map((k) => k.split("/").pop())).toEqual(["Ca-SO4.dat", "Na-SO4.dat", "Ca-HSO4.dat"]);
    expect(Object.keys(b).map((k) => k.split("/").pop())).toEqual(["Ca-SO4.dat"]);
    expect(stateRecords("C")).toEqual({});
    expect(stateRecords("D")).toEqual({});
    const numeric = (r: string): string[] => r.split("\n").filter((l) => /^\s*(beta[012]|Cphi|alpha[12]|dbeta|dCphi|lphi)/.test(l));
    for (const [path, body] of Object.entries({ ...a, ...b })) {
      const stem = path.split("/").pop()!.replace(".dat", "");
      expect(body).toMatch(new RegExp(`^variationOf ${stem};$`, "m"));
      expect(body).toMatch(/^variationReason ".+";$/m);
      expect(numeric(body)).toEqual(numeric(pairRaw(stem)));
      expect(declaredList(body, "solidPhases"), `${path} solidPhases`).toBeNull();
    }
    for (const body of Object.values(a)) expect(declaredList(body, "complexes")).toBeNull();
    expect(declaredList(b["constant/parameters/Pitzer/pairs/Ca-SO4.dat"]!, "complexes")).toEqual([]);
  });
  it("the cases differ in the model (Davies on D) and carry the same nine NaCl states", () => {
    for (const s of GYPSUM_STATES) {
      const f = gypsumCaseFiles(s);
      expect(f["constant/thermoPhysPropDict"]).toContain(s === "D" ? "model          Davies;" : "model          PitzerHMW;");
      expect((f["system/propsDict"]!.match(/type speciate/g) ?? []).length).toBe(GYP_NACL_SHOWN.length + GYP_NACL_PROBLEMS.length);
    }
  });
});

describe("electrolyte-parameter-sets: the lesson says what it may", () => {
  it("six sections, titles distinct, every Theory link target exists", () => {
    expect(EP_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(EP_STEPS.map((s) => s.title)).size).toBe(EP_STEPS.length);
  });
  it("types no solubility and no measured value: the numbers come from the runs, and the page says what the measurements can decide", () => {
    const all = [EP_OPENING, ...EP_STEPS.flatMap((s) => [s.body, s.note ?? ""]), ...EP_LIMITS.map((l) => l.body)].join(" ");
    for (const bad of ["0.015", "0.0204", "0.0165", "0.01505", "0.0216"]) expect(all, bad).not.toContain(bad);
    expect(all).not.toMatch(/about 0\.0/);
    expect(all).toContain("Zen (1965) measured gypsum in sodium chloride");
    expect(all).toContain("no blind test");
    expect(all).toContain("carry their own records");
    expect(all).not.toMatch(/Bromley|Meissner/);
    expect(all).not.toMatch(/\byou\b/i);
  });
  it("no other lesson of the section shows a gypsum solubility (one quantity, one home)", () => {
    const dir = join(HERE, "..", "src", "ui", "methods");
    for (const f of readdirSync(dir).filter((x) => /^electrolyte(Models|Engineering)/.test(x) && x.endsWith(".ts")))
      expect(readFileSync(join(dir, f), "utf-8"), f).not.toMatch(/0\.01505|gypsum solubility/i);
  });
});

describe("electrolyte-parameter-sets: the page rendered from the recorded runs", () => {
  const h = html();
  it("the three bars carry the engine's values in pure water, A above B above C", () => {
    const v = (s: string): number => Number(cell(h.slice(h.indexOf(`data-bar="${s}"`)), "data-bar-value"));
    expect(v("A")).toBeCloseTo(solubility(FX.A, 0), 5);
    expect(v("B")).toBeCloseTo(solubility(FX.B, 0), 5);
    expect(v("C")).toBeCloseTo(solubility(FX.C, 0), 5);
    expect(v("A")).toBeGreaterThan(v("B"));
    expect(v("B")).toBeGreaterThan(v("C"));
  });
  it("the engine's two sentences are under the bars, found by name", () => {
    expect(cell(h, 'data-sentence="chemistry"')).toMatch(/CaHSO4 \(Ca-HSO4\), CaSO4aq \(Ca-SO4\)/);
    expect(cell(h, 'data-sentence="constant"')).toMatch(/log K\(25 C\) -4\.6006/);
    expect(cell(h, 'data-sentence="legacy"')).toMatch(/pair record Ca-SO4 declares no `complexes/);
    expect(cell(h, 'data-sentence="davies"')).toMatch(/Davies activity at I = 3\.0/);
  });
  it("the table at the chosen molality: four rows, each the engine's value, and C against itself is empty", () => {
    for (const s of GYPSUM_STATES) {
      const row = h.slice(h.indexOf(`data-set-row="${s}"`));
      const cells = [...row.slice(0, row.indexOf("</tr>")).matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => text(m[1]!).trim());
      expect(Number(cells[1]), s).toBeCloseTo(solubility(FX[s], 3), 5);
      if (s === "C") expect(cells[2]).toBe("—");
      else expect(cells[2]).toBe(`× ${(solubility(FX[s], 3) / solubility(FX.C, 3)).toFixed(2)}`);
    }
  });
  it("the declarations table shows the lists read from the records", () => {
    const row = (stem: string): string => h.slice(h.indexOf(`data-record="${stem}"`), h.indexOf("</tr>", h.indexOf(`data-record="${stem}"`)));
    expect(text(row("Ca-SO4"))).toContain("( ) none");
    expect(text(row("Ca-SO4"))).toContain("( gypsumAppelo2015 anhydriteAppelo2015 )");
    expect(text(row("H-SO4"))).toContain("( HSO4 )");
    expect(text(row("Na-SO4"))).toContain("not declared");
  });
  it("the problems: statements carry the engine's values at molalities that appear nowhere else on the page", () => {
    for (const p of EP_PROBLEMS.filter((q) => q.nacl > 0)) {
      const sol = problemSolution(p, FX)!;
      expect(sol, `problem ${p.n}`).not.toBeNull();
      expect(sol.statement).toContain(solubility(FX.A, p.nacl).toFixed(4));
      expect(sol.statement).toContain(solubility(FX.C, p.nacl).toFixed(4));
      expect(GYP_NACL_SHOWN as readonly number[]).not.toContain(p.nacl);
      expect(h).toContain(`data-problem="${p.n}"`);
    }
    const s1 = problemSolution(EP_PROBLEMS[0]!, FX)!;
    const a = solubility(FX.A, 1.5), b = solubility(FX.B, 1.5), c = solubility(FX.C, 1.5);
    expect(s1.lines[0]).toContain((a / c).toFixed(2));
    expect(s1.lines[1]).toContain(`${(100 * (a - b) / (a - c)).toFixed(1)} %`);
  });
  it("renders the problem state at no other place of the page: the figure and the table stop at the shown molalities", () => {
    const before = text(h.slice(0, h.indexOf('data-problems')));
    for (const p of EP_PROBLEMS.filter((q) => q.nacl > 0)) expect(before, `${p.nacl}`).not.toMatch(new RegExp(`(?<![0-9.])${String(p.nacl).replace('.', '\\.')} mol/kg`));
  });
});
