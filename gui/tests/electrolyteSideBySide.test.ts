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
  The chapter `electrolyte-side-by-side` (C1047, Pitzer and eNRTL): its place in
  the tree, the source lines it cites, the text, every table read from its
  cells against the recorded runs and the measured rows, the statements of the
  prose that depend on a run, and the worked problems.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { diffPct } from "../src/case/electrolyteSection.js";
import {
  LAST_CACL2, RECORD_COUNT, SALT_NAME, SBS_SALTS, SHOWN_M, PAIR_MODELS, WEIGHED, WEIGHED_PROBLEM, WEIGHED_SHOWN, atEnd, curveOf, diagnosticOf, enrtlWindow, fitOp,
  fitValue, heldOutMax, largestInside, lastRow, pitzerOp, saltOf, sharedMisses, tableOf, modelDeviation, modelDifference, bothModelsCaseFiles, valueAt, weighedAt,
} from "../src/ui/methods/electrolyteSideBySideData.js";
import { SBS_CITATIONS, SBS_LIMITS, SBS_OPENING, SBS_PROBLEMS, SBS_STEPS } from "../src/ui/methods/electrolyteSideBySideLesson.js";
import { ElectrolyteSideBySideTool, SBS_DEFAULT_SALT, fx, problemSolution, signed, type SbsRuns } from "../src/ui/methods/ElectrolyteSideBySideTool.js";
import { EM_STEPS } from "../src/ui/methods/electrolyteModelsLesson.js";
import { pitzerPairCounts } from "../src/ui/methods/electrolyteTemperatureData.js";
import { STOKES_PHI } from "../src/ui/methods/isopiesticFacts.js";
import { ISOP_STEPS } from "../src/ui/methods/isopiesticLesson.js";
import { METHOD_TOOLS, familyOf, treeIndex } from "../src/ui/methods/registry.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "electrolyteSideBySide.json"), "utf-8")) as SbsRuns;
const runOf = (id: string) => FX[id] ?? null;
const HTML = renderToStaticMarkup(createElement(MantineProvider, null,
  createElement(ElectrolyteSideBySideTool as (p: { runs: SbsRuns }) => JSX.Element, { runs: FX })));
const rowsOf = (attr: string): string[][] =>
  [...HTML.matchAll(new RegExp(`<tr[^>]*data-${attr}-row="[^"]*"[^>]*>([\\s\\S]*?)</tr>`, "g"))]
    .map((m) => [...m[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => c[1]!.replace(/<[^>]+>/g, "").trim()));
const n = (cell: string): number => Number(cell.replace("−", "-"));

describe("electrolyte-side-by-side: its place in the tree", () => {
  it("is the third chapter of the node, after the equations, and live with its own Theory Guide label", () => {
    const f = familyOf("electrolyte-side-by-side")!;
    expect(f.id).toBe("electrolyte-model-choice");
    const tools = f.steps.map((x) => x.tool);
    expect(tools.indexOf("electrolyte-side-by-side")).toBe(tools.indexOf("electrolyte-models") + 1);
    const node = treeIndex().byId.get("electrolyte-model-choice")!.node;
    expect(treeIndex().chaptersUnder(node).map((c) => c.tool)).toContain("electrolyte-side-by-side");
    const t = METHOD_TOOLS.find((x) => x.id === "electrolyte-side-by-side")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe("sec:electrolyte-pitzer-enrtl");
    expect(readFileSync(join(REPO, "docs/theoryGuide.tex"), "utf-8")).toContain(`\\label{${t.theory}}`);
    expect(readFileSync(join(REPO, "docs/eduToolsGuide.tex"), "utf-8")).toContain(`\\theorydest{${t.theory}}`);
  });
});

describe("electrolyte-side-by-side: the source lines the lesson cites", () => {
  for (const c of SBS_CITATIONS)
    it(`${c.file}:${c.line}`, () => {
      expect(readFileSync(join(REPO, c.file), "utf-8").split("\n")[c.line - 1] ?? "").toContain(c.contains);
    });
});

describe("electrolyte-side-by-side: the text", () => {
  const prose = [SBS_OPENING, ...SBS_STEPS.map((s) => `${s.body} ${s.note ?? ""}`), ...SBS_LIMITS.map((l) => l.body)].join(" ");
  it("is impersonal, in the lesson and in the problems", () => {
    const all = [prose, ...SBS_PROBLEMS.flatMap((p) => { const s = problemSolution(p, runOf)!; return [s.statement, ...s.lines, s.error]; })].join(" ");
    expect(all).not.toMatch(/\b(you|your|we|our)\b/i);
  });
  it("section titles are unique and repeat no title of the two chapters that open the node", () => {
    const t = [...SBS_STEPS.map((s) => s.title), "Problems"];
    expect(new Set(t).size).toBe(t.length);
    for (const s of [...EM_STEPS, ...ISOP_STEPS]) expect(t).not.toContain(s.title);
  });
  it("gives eNRTL its own work and promises no model", () => {
    expect(SBS_STEPS[0]!.body).toMatch(/second solvent[\s\S]*eNRTL[\s\S]*amine/);
    expect(prose).not.toMatch(/\btracks?\b|broad|will be|planned|in future/i);
  });
  it("the formulation of LiBr-water is found by the engine, that of NaOH-water is named by its case", () => {
    expect(readFileSync(join(REPO, "data/standards/parameters/solution/LiBr-water.dat"), "utf-8")).toMatch(/dedicatedFormulation\s*\{/);
    expect(readFileSync(join(REPO, "data/standards/parameters/solution/NaOH-water.dat"), "utf-8")).not.toMatch(/^dedicatedFormulation/m);
  });
  it("names the two withdrawn correlations once, in the opening, and quotes no number of a run", () => {
    expect(SBS_OPENING.match(/Bromley|Meissner/g)).toHaveLength(2);
    expect(prose.replace(SBS_OPENING, "")).not.toMatch(/Bromley|Meissner/);
    expect(SBS_STEPS.map((s) => s.body.replace("298.15 K", "")).join(" ")).not.toMatch(/\b\d+\.\d{2,}\b/);
  });
  it("speaks of the speciated package where it states the omitted heat, and runs 25 °C only", () => {
    expect(SBS_STEPS[4]!.body).toContain("A speciated package");
    for (const s of SBS_SALTS) {
      const t = [...bothModelsCaseFiles(s)["system/propsDict"]!.matchAll(/temperature ([\d.]+);/g)].map((m) => m[1]);
      expect(t.length).toBeGreaterThan(0);
      expect(new Set(t)).toEqual(new Set(["298.15"]));
    }
  });
});

describe("electrolyte-side-by-side: the numbers of the page", () => {
  it("the counts are the catalogue's, one value with the count of the temperature chapter's data", () => {
    const rows = rowsOf("role");
    expect(rows[0]![2]).toBe(`${RECORD_COUNT.pitzer} pairs of ions`);
    expect(rows[1]![2]).toContain(`${RECORD_COUNT.enrtl} salts`);
    expect(RECORD_COUNT.pitzer).toBe(pitzerPairCounts().total);
    //  the other models of the engine and their reach have one home, the chapter `two-electrolyte-rulers`
    expect(rows).toHaveLength(2);
  });
  it("the value table holds the measured rows and the engine's values", () => {
    const s = saltOf(SBS_DEFAULT_SALT), rows = rowsOf("value");
    expect(rows.map((r) => Number(r[0]))).toEqual(SHOWN_M[s.id]);
    for (const r of rows) {
      const m = Number(r[0]), row = tableOf(s).rows.find((x) => x.m === m)!, a = valueAt(runOf(s.id), s, "pitzer", m)!, b = valueAt(runOf(s.id), s, "enrtl", m)!;
      expect(r.slice(1).map(Number)).toEqual([row.gamma, a.gamma, b.gamma, row.phi, a.phi, b.phi].map((v) => Number(v.toFixed(4))));
    }
  });
  it("every measured row of every salt is a point of the grid, and the page's mean is the one the engine prints for Pitzer", () => {
    const rows = rowsOf("aad");
    SBS_SALTS.forEach((s, i) => {
      const run = runOf(s.id), p = modelDeviation(run, s, "pitzer", "gamma")!, q = modelDeviation(run, s, "pitzer", "phi")!;
      expect(p.n, s.id).toBe(tableOf(s).rows.length);
      expect(p.aadPct).toBeCloseTo(diagnosticOf(run, pitzerOp(s), "gamma_AAD_pct"), 6);
      expect(q.aadPct).toBeCloseTo(diagnosticOf(run, pitzerOp(s), "phi_AAD_pct"), 6);
      expect(rows[i]![0]).toBe(SALT_NAME[s.id]);
      expect(rows[i]!.slice(3)).toEqual([p, modelDeviation(run, s, "enrtl", "gamma")!, q, modelDeviation(run, s, "enrtl", "phi")!].map((d) => fx(d.aadPct, 2)));
    });
  });
  it("what the prose says of the deviations holds: Pitzer closer for the chlorides, eNRTL for sodium sulfate, in both coefficients", () => {
    for (const s of SBS_SALTS) for (const w of ["gamma", "phi"] as const) {
      const d = modelDeviation(runOf(s.id), s, "enrtl", w)!.aadPct - modelDeviation(runOf(s.id), s, "pitzer", w)!.aadPct;
      expect(Math.sign(d), `${s.id} ${w}`).toBe(s.id === "Na2SO4" ? -1 : 1);
    }
  });
  it("the difference table, and the prose: a few per cent inside, far apart for calcium chloride at the end", () => {
    const rows = rowsOf("difference");
    SBS_SALTS.forEach((s, i) => {
      const big = largestInside(runOf(s.id), s)!, w = enrtlWindow(s);
      expect(rows[i]).toEqual([SALT_NAME[s.id], String(lastRow(s)), w ? `${w.lo} to ${w.hi}` : "left open", signed(big.pct, 1), fx(big.m, 2), signed(atEnd(runOf(s.id), s), 1)]);
      expect(Math.abs(big.pct), s.id).toBeLessThan(6);
    });
    expect(Math.abs(atEnd(runOf("CaCl2"), saltOf("CaCl2")))).toBeGreaterThan(50);
    expect(enrtlWindow(saltOf("CaCl2"))!.hi).toBe(LAST_CACL2);
    //  sodium sulfate: the difference changes sign once, beyond the last measured row
    const s = saltOf("Na2SO4"), d = modelDifference(runOf(s.id), s), cross = d.filter(([, v], k) => k > 0 && v * d[k - 1]![1] < 0).map(([m]) => m);
    expect(cross).toHaveLength(1);
    expect(cross[0]!).toBeGreaterThan(lastRow(s));
  });
  it("eNRTL levels off for calcium chloride while Pitzer keeps rising", () => {
    const s = saltOf("CaCl2"), rise = (t: "pitzer" | "enrtl"): number => valueAt(runOf(s.id), s, t, 6)!.phi - valueAt(runOf(s.id), s, t, 5)!.phi;
    expect(rise("enrtl")).toBeLessThan(0.1 * rise("pitzer"));
  });
  it("the weighings lie beyond the record, are those of the isopiestic chapter, and follow Pitzer", () => {
    const rows = rowsOf("weighed"), run = runOf("CaCl2");
    expect(rows.length).toBe(WEIGHED_SHOWN.length);
    WEIGHED_SHOWN.forEach((m, i) => {
      const phi = STOKES_PHI.find((r) => r.m === m)!.phi, a = weighedAt(run, "pitzer", m)!, b = weighedAt(run, "enrtl", m)!;
      expect(m).toBeGreaterThan(LAST_CACL2);
      expect(a.m).toBeCloseTo(m, 9);
      expect(rows[i]).toEqual([fx(m, 3), fx(phi, 4), fx(a.phi, 4), signed(diffPct(a.phi, phi), 1), fx(b.phi, 4), signed(diffPct(b.phi, phi), 1)]);
      expect(Math.abs(diffPct(a.phi, phi))).toBeLessThan(1);
      expect(Math.abs(diffPct(b.phi, phi))).toBeGreaterThan(3);
    });
    expect(WEIGHED.map((r) => r.m)).toEqual(expect.arrayContaining([...WEIGHED_SHOWN, WEIGHED_PROBLEM]));
  });
  it("the rows missed together: each model is farther from the measurement than from the other", () => {
    const rows = rowsOf("miss"), want = SBS_SALTS.flatMap((s) => sharedMisses(runOf(s.id), s).map((r) => ({ s, ...r })));
    expect(rows.length).toBe(want.length);
    expect(want.some((r) => r.s.id === "CaCl2" && r.m === 1.5)).toBe(true);
    expect(new Set(want.map((r) => r.s.id))).toEqual(new Set(["KCl", "CaCl2"]));
    rows.forEach((r, i) => {
      expect(r).toEqual([SALT_NAME[want[i]!.s.id], String(want[i]!.m), signed(want[i]!.pitzer, 2), signed(want[i]!.enrtl, 2), signed(want[i]!.difference, 2)]);
      expect(Math.min(Math.abs(n(r[2]!)), Math.abs(n(r[3]!)))).toBeGreaterThanOrEqual(Math.abs(n(r[4]!)));
    });
  });
});

describe("electrolyte-side-by-side: the refit", () => {
  it("the table is the engine's fit beside the catalogue record on the same rows", () => {
    const s = saltOf(SBS_DEFAULT_SALT), run = runOf(s.id), rows = rowsOf("refit");
    expect(rows.length).toBe(4);
    PAIR_MODELS.forEach((t, k) => {
      expect(rows[2 * k]!.slice(1)).toEqual([fx(modelDeviation(run, s, t, "gamma", true)!.aadPct, 2), fx(modelDeviation(run, s, t, "phi", true)!.aadPct, 2), fx(heldOutMax(run, s, t), 2)]);
      expect(rows[2 * k + 1]!.slice(1)).toEqual(["heldOut_gamma_AAD_pct", "heldOut_phi_AAD_pct", "heldOut_max_pct"].map((q) => fx(fitValue(run, s, t, q), 2)));
    });
    expect(modelDeviation(run, s, "pitzer", "gamma", true)!.n).toBe(fitValue(run, s, "pitzer", "nHeldOut"));
  });
  it("the NaCl fits are those of electrolyteFit01_nacl, row by row of its expected file", () => {
    const raw = readFileSync(join(REPO, "tutorials/props/electrolyte/electrolyteFit01_nacl/expected"), "utf-8"), s = saltOf("NaCl");
    let held = 0;
    for (const [op, t] of [["fit_pitzer", "pitzer"], ["fit_eNRTL", "enrtl"]] as const)
      for (const m of raw.matchAll(new RegExp(`^diag\\s+${op}\\s+(param_\\w+|inSample_\\w+|heldOut_\\w+|nFit|nHeldOut)\\s+(\\S+)`, "gm"))) {
        const got = diagnosticOf(runOf("NaCl"), fitOp(s, t), m[1]!);
        expect(Math.abs(got / Number(m[2]) - 1), `${op} ${m[1]}`).toBeLessThan(1e-4);
        held++;
      }
    expect(held).toBeGreaterThan(18);
  });
  it("what the prose says of the refit holds", () => {
    for (const id of ["KCl", "CaCl2", "Na2SO4"]) {
      const s = saltOf(id), run = runOf(id);
      expect(fitValue(run, s, "pitzer", "heldOut_gamma_AAD_pct"), id).toBeLessThan(0.6 * modelDeviation(run, s, "pitzer", "gamma", true)!.aadPct);
    }
    for (const id of ["NaCl", "CaCl2"]) {
      const s = saltOf(id), run = runOf(id);
      expect(fitValue(run, s, "enrtl", "heldOut_gamma_AAD_pct"), id).toBeGreaterThan(0.8 * modelDeviation(run, s, "enrtl", "gamma", true)!.aadPct);
      expect(fitValue(run, s, "enrtl", "heldOut_gamma_AAD_pct"), id).toBeGreaterThan(1);
    }
    //  the identity the page announces: the record of these two came from this fit
    for (const id of ["CaCl2", "Na2SO4"])
      expect(fitValue(runOf(id), saltOf(id), "enrtl", "heldOut_gamma_AAD_pct")).toBeCloseTo(modelDeviation(runOf(id), saltOf(id), "enrtl", "gamma", true)!.aadPct, 4);
  });
});

describe("electrolyte-side-by-side: the worked problems", () => {
  const outside = HTML.replace(/<div[^>]*data-problems[\s\S]*$/, "");
  it("are drawn, each with its solution apart, on states that no table shows", () => {
    expect(HTML.match(/data-problem-statement/g)!.length).toBe(SBS_PROBLEMS.length);
    expect(HTML.match(/data-problem-solution/g)!.length).toBe(SBS_PROBLEMS.length);
    expect(SHOWN_M.NaCl).not.toContain(3.5);
    expect(WEIGHED_SHOWN).not.toContain(WEIGHED_PROBLEM);
    const g = valueAt(runOf("NaCl"), saltOf("NaCl"), "enrtl", 3.5)!.gamma.toFixed(4);
    expect(HTML).toContain(g);
    expect(outside).not.toContain(g);
  });
  it("Problem 1: the deviations close, and that of the product is about twice that of the coefficient", () => {
    const s = saltOf("NaCl"), row = tableOf(s).rows.find((r) => r.m === 3.5)!, sol = problemSolution(SBS_PROBLEMS[0]!, runOf)!;
    for (const t of PAIR_MODELS) {
      const g = valueAt(runOf("NaCl"), s, t, 3.5)!.gamma, d = diffPct(g, row.gamma);
      expect(sol.statement).toContain(g.toFixed(4));
      expect(sol.lines[0]).toContain(`${signed(d, 2)} %`);
      expect(sol.lines[1]).toContain(`${signed(100 * ((1 + d / 100) ** 2 - 1), 2)} %`);
    }
  });
  it("Problem 2: the osmotic coefficient from the weighing supports Pitzer", () => {
    const sol = problemSolution(SBS_PROBLEMS[1]!, runOf)!, phi = STOKES_PHI.find((r) => r.m === WEIGHED_PROBLEM)!.phi;
    expect(sol.lines[0]).toContain(`= ${phi.toFixed(4)}.`);
    const a = weighedAt(runOf("CaCl2"), "pitzer", WEIGHED_PROBLEM)!.phi, b = weighedAt(runOf("CaCl2"), "enrtl", WEIGHED_PROBLEM)!.phi;
    expect(Math.abs(a - phi)).toBeLessThan(Math.abs((a + b) / 2 - phi));
  });
  it("Problem 3: both fits serve 1 %, Pitzer alone serves 0.3 %, and the rows kept aside are no worse", () => {
    const s = saltOf("KCl"), v = (t: "pitzer" | "enrtl", k: string): number => fitValue(runOf("KCl"), s, t, k);
    for (const t of PAIR_MODELS) expect(v(t, "heldOut_max_pct")).toBeLessThanOrEqual(v(t, "inSample_max_pct"));
    expect(v("enrtl", "inSample_max_pct")).toBeLessThan(1);
    expect(v("enrtl", "inSample_max_pct")).toBeGreaterThan(0.3);
    expect(v("pitzer", "inSample_max_pct")).toBeLessThan(0.3);
  });
  it("every curve is drawn from the first measured row to the end of the grid", () => {
    for (const s of SBS_SALTS) for (const t of PAIR_MODELS) expect(curveOf(runOf(s.id), s, t).at(-1)!.m).toBe(6);
  });
});
