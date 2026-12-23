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
  The temperature chapter (C704 S3): its place in the tree, the counts of the
  catalogue recounted from the directory, the source lines it cites, the
  numbers of its problems, and the page rendered from the recorded native
  runs.  Counts come from the tree, never from a literal.
\*---------------------------------------------------------------------------*/

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { diffPct } from "../src/case/electrolyteSection.js";
import {
  GYPSUM_PROBLEM_T_C, KCL_TEMPERATURES, WINDOW_SALTS, declaredSpanK, functionWindowK, gypsumCaseFiles, gypsumRow, kclCaseFiles,
  kclGamma, klOpName, pairSpanNote, pitzerPairCounts, slopeMolalityMax, snipesRows, windowCaseFiles, windowGamma, windowPointFiles,
} from "../src/ui/methods/electrolyteTemperatureData.js";
import { ET_CITATIONS, ET_LIMITS, ET_OPENING, ET_PROBLEMS, ET_STEPS } from "../src/ui/methods/electrolyteTemperatureLesson.js";
import {
  ET_MOLALITY_CHOICES, ET_TEMPERATURE_CHOICES, ElectrolyteTemperatureTool, GYPSUM_SHOWN_T_C, problemSolution, type EtRuns,
} from "../src/ui/methods/ElectrolyteTemperatureTool.js";
import { METHOD_TOOLS, familyOf, treeIndex } from "../src/ui/methods/registry.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "electrolyteTemperature.json"), "utf-8")) as Required<EtRuns>;
const page = (): string => renderToStaticMarkup(createElement(MantineProvider, null,
  createElement(ElectrolyteTemperatureTool as (p: { runs: EtRuns }) => JSX.Element, { runs: FX })));
/** The text cells of the rows carrying a data attribute, one array per row. */
const rowsOf = (html: string, attr: string): string[][] =>
  [...html.matchAll(new RegExp(`<tr[^>]*${attr}="[^"]*"[^>]*>([\\s\\S]*?)</tr>`, "g"))]
    .map((m) => [...m[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]!.replace(/<[^>]+>/g, "").trim()));

describe("electrolyte-temperature: its place in the tree", () => {
  it("follows the parameter sets in the node's one chapter bar", () => {
    const f = familyOf("electrolyte-temperature")!;
    expect(f.id).toBe("electrolyte-model-choice");
    const tools = f.steps.map((x) => x.tool);
    expect(tools.indexOf("electrolyte-temperature")).toBe(tools.indexOf("electrolyte-parameter-sets") + 1);
    expect(tools.indexOf("electrolyte-parameter-sets")).toBe(tools.indexOf("electrolyte-side-by-side") + 1);
    const node = treeIndex().byId.get("electrolyte-model-choice")!.node;
    expect(treeIndex().chaptersUnder(node).map((c) => c.tool)).toContain("electrolyte-temperature");
  });
  it("is live in the registry, with a Theory Guide label that exists", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "electrolyte-temperature")!;
    expect(t.status).toBe("live");
    const tex = readFileSync(join(REPO, "docs/theoryGuide.tex"), "utf-8");
    expect(tex).toContain(`\\label{${t.theory}}`);
    expect(tex).toContain("\\label{sec:ksp-two-layer}");
  });
});

describe("electrolyte-temperature: the counts are the directory's", () => {
  const dir = join(REPO, "data", "standards", "parameters", "Pitzer", "pairs");
  const files = readdirSync(dir).filter((f) => f.endsWith(".dat"));
  const raw = files.map((f) => readFileSync(join(dir, f), "utf-8"));
  it("pitzerPairCounts equals a recount of every file of data/standards", () => {
    const c = pitzerPairCounts();
    expect(c.total).toBe(files.length);
    expect(c.withT).toBe(raw.filter((r) => /d(beta0|beta1|beta2|Cphi)_dT|temperatureSeries/.test(r)).length);
    expect(c.withSpan).toBe(raw.filter((r) => /\n\s*validity\s*\{[^}]*temperature\s*\{\s*min/.test(r)).length);
    expect(c.slopes).toBe(raw.filter((r) => /\n\s*tCorrelationForm\s+linearSlopes\s*;/.test(r)).length);
    expect(c.series + c.printed + c.slopes).toBe(c.withT);
    expect(c.slopesNoSpan).toBeLessThanOrEqual(c.slopes);
  });
  it("the page prints them, by row", () => {
    const c = pitzerPairCounts();
    const rows = Object.fromEntries(rowsOf(page(), "data-count-row").map((r) => [r[0]!, r[1]!]));
    expect(rows["Pitzer pair records in the catalogue"]).toBe(String(c.total));
    expect(rows["carry temperature dependence of their own (slopes or a series)"]).toBe(String(c.withT));
    expect(rows["declare the temperature span of their data"]).toBe(String(c.withSpan));
    expect(rows["carry linear slopes and declare no span"]).toBe(String(c.slopesNoSpan));
  });
});

describe("electrolyte-temperature: the source lines the lesson cites", () => {
  for (const c of ET_CITATIONS)
    it(`${c.file}:${c.line}`, () => {
      expect(readFileSync(join(REPO, c.file), "utf-8").split("\n")[c.line - 1] ?? "").toContain(c.contains);
    });
});

describe("electrolyte-temperature: the text", () => {
  it("is impersonal", () => {
    const all = [ET_OPENING, ...ET_STEPS.map((s) => `${s.body} ${s.note ?? ""}`), ...ET_LIMITS.map((l) => l.body)].join(" ");
    expect(all).not.toMatch(/\b(you|your|we|our)\b/i);
    const runs = { window: FX.window.CaCl2!, gypsum: FX.gypsum };
    for (const p of ET_PROBLEMS) {
      const sol = problemSolution(p, runs)!;
      expect([sol.statement, ...sol.lines, sol.error].join(" ")).not.toMatch(/\b(you|your|we|our)\b/i);
    }
    expect(readFileSync(join(HERE, "../src/ui/methods/ElectrolyteTemperatureTool.tsx"), "utf-8")).not.toMatch(/\b(you|your)\b/i);
  });
  it("section titles are unique", () => {
    const t = [...ET_STEPS.map((s) => s.title), "Problems"];
    expect(new Set(t).size).toBe(t.length);
  });
  it("states what explains the KCl result, and prints no measurement in its prose", () => {
    expect(ET_STEPS[2]!.body).toContain("no declared span");
    expect(ET_STEPS.map((s) => s.body).join(" ")).not.toMatch(/\b\d+\.\d{2,}\b/);
  });
});

describe("electrolyte-temperature: the numbers of the page are the engine's", () => {
  it("the AAD rows are the diagnostics of the recorded runs, one value each", () => {
    const rows = rowsOf(page(), "data-aad-row");
    expect(rows.length).toBe(KCL_TEMPERATURES.length);
    KCL_TEMPERATURES.forEach((t, i) => {
      const cells = rows[i]!;
      expect(Number(cells[0])).toBe(t.celsius);
      const d = FX.kcl.operationResults!.find((o) => o.name === klOpName(t))!.diagnostics.gamma_AAD_pct!;
      expect(Number(cells[2]), `${t.celsius}`).toBeCloseTo(d, 2);
    });
    //  the deviation grows with every step in temperature: read from the cells
    const aad = rows.map((r) => Number(r[2]));
    expect(aad[1]!).toBeGreaterThan(aad[0]!);
    expect(aad[2]!).toBeGreaterThan(aad[1]!);
  });
  it("what the prose says of the rows: measured falls from 40 to 80 C at each molality, Pitzer rises at 2 and 4 mol/kg", () => {
    const [t40, , t80] = KCL_TEMPERATURES;
    const cold = snipesRows(t40!), hot = snipesRows(t80!);
    cold.forEach((r, i) => expect(hot[i]!.gamma, `${r.m}`).toBeLessThan(r.gamma));
    for (const m of [2, 4]) expect(kclGamma(FX.kcl, t80!, m)).toBeGreaterThan(kclGamma(FX.kcl, t40!, m));
  });
  it("the limits beside the window figure are lines of the records: CaCl2 slopes to 0.1 mol/kg, NaCl functions over the whole figure", () => {
    expect(slopeMolalityMax("Ca-Cl")).toBe(0.1);
    expect(page()).toContain("were fitted up to 0.1 mol/kg");
    const [lo, hi] = functionWindowK("Na-Cl")!;
    expect(lo).toBeLessThan(283.15);
    expect(hi).toBeGreaterThan(373.15);
    expect(slopeMolalityMax("Na-Cl")).toBeNull();
    //  the NaCl curve turns, as the prose says
    const g = [10, 50, 100].map((c) => windowGamma(FX.window.NaCl!, c, "pitzerHMW", 1));
    expect(g[1]!).toBeGreaterThan(g[0]!);
    expect(g[1]!).toBeGreaterThan(g[2]!);
  });
  it("every case the page sends is on Pitzer", () => {
    const sent = [kclCaseFiles(), gypsumCaseFiles(), ...WINDOW_SALTS.map(windowCaseFiles), windowPointFiles(WINDOW_SALTS[0]!, 60)]
      .map((f) => f["system/propsDict"]!).join("\n");
    expect(new Set([...sent.matchAll(/\bmodel (\w+);/g)].map((m) => m[1]))).toEqual(new Set(["pitzerHMW"]));
  });
  it("the per-point table sets each model value beside the measured row of the tree", () => {
    const rows = rowsOf(page(), "data-point-row");
    const m80 = snipesRows(KCL_TEMPERATURES[2]!);
    expect(rows.length).toBe(m80.length);
    rows.forEach((r, i) => expect(Number(r[1])).toBeCloseTo(m80[i]!.gamma, 3));
  });
  it("the page says the Pitzer K-Cl record is silent, and the Ca-SO4 sentence of the gypsum runs", () => {
    const html = page();
    expect(html).toContain('data-pitzer-kcl-notes="0"');
    expect(html).toContain('data-caso4-sentence="yes"');
    expect(html).toContain("stay at their 25 C values");
    expect(html).toContain('data-span-sentence="yes"');
  });
  it("the gypsum rows are the engine's n_gypsum and n_anhydrite, total minus precipitated", () => {
    const rows = rowsOf(page(), "data-gypsum-row");
    expect(rows.length).toBe(GYPSUM_SHOWN_T_C.length);
    GYPSUM_SHOWN_T_C.forEach((c, i) => {
      const g = gypsumRow(FX.gypsum, c)!;
      const d = FX.gypsum.operationResults!.find((o) => o.name === `gyp${c}`)!.diagnostics;
      expect(Number(rows[i]![2])).toBeCloseTo(0.05 - d.n_gypsum! - d.n_anhydrite!, 5);
      expect(rows[i]![1]).toBe(g.stable);
    });
    expect(GYPSUM_SHOWN_T_C).not.toContain(GYPSUM_PROBLEM_T_C);
  });
});

describe("electrolyte-temperature: the worked problems", () => {
  const runs = { window: FX.window.CaCl2!, gypsum: FX.gypsum };
  it("the states of the problems are on no other part of the page", () => {
    const p1 = ET_PROBLEMS[0]!;
    expect(ET_MOLALITY_CHOICES.map(Number)).not.toContain((p1 as { m: number }).m);
    expect(ET_TEMPERATURE_CHOICES.map(Number)).not.toContain((p1 as { tc: number }).tc);
    const html = page();
    const outside = html.replace(/<div[^>]*data-problems[\s\S]*$/, "");
    const P = windowGamma(FX.window.CaCl2!, 70, "pitzerHMW", 2.5).toFixed(4);
    const sol2 = gypsumRow(FX.gypsum, GYPSUM_PROBLEM_T_C)!.solubility.toFixed(5);
    for (const v of [P, sol2]) {
      expect(html).toContain(v);
      expect(outside).not.toContain(v);
    }
  });
  it("Problem 1 states the engine's values and its solution closes on them", () => {
    const g = windowGamma(FX.window.CaCl2!, 70, "pitzerHMW", 2.5), g25 = windowGamma(FX.window.CaCl2!, 25, "pitzerHMW", 2.5);
    const span = declaredSpanK(pairSpanNote(FX.window.CaCl2!, "Ca-Cl"))!;
    const s = problemSolution(ET_PROBLEMS[0]!, runs)!;
    expect(s.statement).toContain(g.toFixed(4));
    expect(s.statement).toContain(g25.toFixed(4));
    expect(s.lines[0]).toContain(`${diffPct(g, g25).toFixed(1)} %`);
    expect(s.lines[1]).toContain(`${(343.15 - span[1]).toFixed(2)} K beyond`);
    //  the mean enthalpy, by the integrated relation written the other way round: ln(g/g25) = -(L/3R)(1/T0 - 1/T)
    const L = Number(/= ([0-9.]+) kJ\/mol/.exec(s.lines[2]!)![1]) * 1000;
    expect(-(L / (3 * 8.314462618)) * (1 / 298.15 - 1 / 343.15)).toBeCloseTo(Math.log(g / g25), 2);
  });
  it("Problem 2 states the engine's solubilities and its ratio and sign close on them", () => {
    const r = gypsumRow(FX.gypsum, GYPSUM_PROBLEM_T_C)!, r25 = gypsumRow(FX.gypsum, 25)!;
    const s = problemSolution(ET_PROBLEMS[1]!, runs)!;
    expect(s.statement).toContain(r.solubility.toFixed(5));
    expect(s.statement).toContain(r25.solubility.toFixed(5));
    expect(s.lines[0]).toContain((r.solubility / r25.solubility).toFixed(3));
    expect(s.lines[2]).toContain("does not give the sign of ΔH°");
  });
  it("both problems are drawn with their solutions apart", () => {
    const html = page();
    expect(html.match(/data-problem-statement/g)!.length).toBe(ET_PROBLEMS.length);
    expect(html.match(/data-problem-solution/g)!.length).toBe(ET_PROBLEMS.length);
  });
  it("every salt of the window is a salt the grid ran, over the whole grid", () => {
    for (const s of WINDOW_SALTS) expect(windowGamma(FX.window[s.id]!, 100, "pitzerHMW", 3)).toBeGreaterThan(0);
  });
});
