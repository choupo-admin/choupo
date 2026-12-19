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
  GYPSUM_PROBLEM_T_C, KCL_TEMPERATURES, WINDOW_SALTS, declaredSpanK, gypsumRow, klOpName, pairSpanNote, pitzerPairCounts,
  snipesRows, windowGamma,
} from "../src/ui/methods/electrolyteTemperatureData.js";
import { ET_CITATIONS, ET_LIMITS, ET_OPENING, ET_PROBLEMS, ET_STEPS } from "../src/ui/methods/electrolyteTemperatureLesson.js";
import {
  ET_MOLALITY_CHOICES, ET_TEMPERATURE_CHOICES, ElectrolyteTemperatureTool, GYPSUM_SHOWN_T_C, problemSolution, type EtRuns,
} from "../src/ui/methods/ElectrolyteTemperatureTool.js";
import { EE_STEPS } from "../src/ui/methods/electrolyteEngineeringLesson.js";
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
  it("is the fourth chapter of the node, in the node's one chapter bar, after the parameter sets", () => {
    const f = familyOf("electrolyte-temperature")!;
    expect(f.id).toBe("electrolyte-model-choice");
    const tools = f.steps.map((x) => x.tool);
    expect(tools.indexOf("electrolyte-temperature")).toBe(tools.indexOf("electrolyte-parameter-sets") + 1);
    expect(tools.indexOf("electrolyte-parameter-sets")).toBe(tools.indexOf("electrolyte-engineering") + 1);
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
  it("section titles are unique, and none repeats a title of the engineering chapter", () => {
    const t = [...ET_STEPS.map((s) => s.title), "Problems"];
    expect(new Set(t).size).toBe(t.length);
    for (const s of EE_STEPS) expect(t).not.toContain(s.title);
  });
  it("names the backlog item that explains the KCl result, and prints no measurement in its prose", () => {
    expect(ET_STEPS[2]!.body).toContain("C711");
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
      (["pitzerHMW", "bromley", "meissner"] as const).forEach((f, k) => {
        const d = FX.kcl.operationResults!.find((o) => o.name === klOpName(t, f))!.diagnostics.gamma_AAD_pct!;
        expect(Number(cells[2 + k]), `${t.celsius} ${f}`).toBeCloseTo(d, 1);
      });
    });
    //  the model fitted best at 25 C is the worst at 80 C: read from the cells
    const last = rows[2]!.slice(2).map(Number);
    expect(last[0]).toBe(Math.max(...last));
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
    const P = windowGamma(FX.window.CaCl2!, 70, "pitzerHMW", 2.5), B = windowGamma(FX.window.CaCl2!, 70, "bromley", 2.5);
    const span = declaredSpanK(pairSpanNote(FX.window.CaCl2!, "Ca-Cl"))!;
    const s = problemSolution(ET_PROBLEMS[0]!, runs)!;
    expect(s.statement).toContain(P.toFixed(4));
    expect(s.statement).toContain(B.toFixed(4));
    expect(s.lines[0]).toContain(`${diffPct(B, P).toFixed(1)} %`);
    expect(s.lines[1]).toContain(`${(343.15 - span[1]).toFixed(2)} K beyond`);
    expect(s.lines[2]).toContain("neither family is judged");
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
    for (const s of WINDOW_SALTS) expect(windowGamma(FX.window[s.id]!, 100, "bromley", 3)).toBeGreaterThan(0);
  });
});
