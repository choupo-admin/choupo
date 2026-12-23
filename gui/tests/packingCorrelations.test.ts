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
  packingCorrelations -- the chapter "Packings" (C733).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: nine steps, each handing on, the three homes it defines
        and no other, no engine result typed in the prose;
    (b) THE TABLES EQUAL THE CASES: the generated table is what the script writes now,
        every golden row the page reads is the number in the case's own `expected`
        file, and the measured points are the ones in the case's propsDict;
    (c) THE RECORDED RUNS EQUAL THE GOLDENS: the AAD and the mean signed deviation
        recomputed from the per-point values of the first laboratory are the golden rows;
        the shipped run of the four is the case's own golden; the two refusal sentences
        are the ones the cases are written to produce;
    (d) the claims of the prose: signs, "more than half", "thirty times", the hidden film error;
    (e) the wiring: registry, tree (after one-flux-many-units, seeAlso in Distillation),
        the Theory Guide label, the rendered page, the HETP slider of the R9 rows;
    (f) the three problems.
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
import { PACKING_LIMITS, PACKING_OPENING, PACKING_PROBLEMS, PACKING_QUIZ, PACKING_STEPS } from "../src/ui/methods/packingCorrelationsLesson.js";
import { PackingCorrelationsTool, packingBlocks } from "../src/ui/methods/PackingCorrelationsTool.js";
import { PackingHetpSweep } from "../src/ui/methods/PackingHetpSweep.js";
import { PACKING_RUNS, PACKING_TABLE, PC, WINDOWS, diag, hetpExample, hidden, kpi, lowestLoadDev, packingProblemSolutions, shippedHOG, stepRows, valenzAreaTable } from "../src/ui/methods/packingCorrelationsFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const draw = (el: unknown): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, el as never)));

describe("(a) the chapter as data", () => {
  it("has nine steps, each with a hand-off, and a block per step plus the problems", () => {
    expect(PACKING_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const s of PACKING_STEPS) { expect(s.leadsTo, String(s.n)).toBeDefined(); expect(s.body.split(/\s+/).length, String(s.n)).toBeLessThan(220); }
    expect(packingBlocks().map((b) => b.title)).toEqual([...PACKING_STEPS.map((s) => s.title), "Open problems with worked solutions"]);
    expect(PACKING_OPENING.trim().endsWith("?")).toBe(false);
    expect(PACKING_QUIZ.length).toBe(5);
    expect(PACKING_PROBLEMS.length).toBe(3);
    expect(PACKING_LIMITS.map((l) => l.id)).toEqual(["recorded", "independence", "substitutions", "not-compared", "arithmetic"]);
  });
  it("defines exactly the three homes of the design, with narrow terms", () => {
    const d = PACKING_STEPS.flatMap((s) => s.defines ?? []);
    expect(d.map((c) => c.id)).toEqual(["effective-interfacial-area", "loading-and-flooding", "packing-factor"]);
    expect(d.flatMap((c) => c.terms)).toEqual(["effective interfacial area", "effective area of a packing", "loading point", "flood point of a packing", "packing factor"]);
  });
  it("types no engine result in the prose", () => {
    const prose = [PACKING_OPENING, ...PACKING_STEPS.map((s) => s.body + (s.note ?? "")), ...PACKING_LIMITS.map((l) => l.body)].join(" ");
    for (const n of ["74.1", "75.1", "7.5", "157.9", "158", "215.8", "216", "125.9", "27.2", "27.3", "37.0", "22.9", "63.6", "0.508", "7.873", "0.9359", "1.1486", "0.8255", "3.06e-4", "16.5", "24.95", "2.5 m/h"]) {
      expect(prose, n).not.toContain(n);
    }
  });
});

describe("(b) the tables equal the cases", () => {
  it("the table is what the generator writes now", () => {
    expect(execFileSync("python3", [join(REPO, "bin/curate/c733_packing_table.py"), "--check"], { stdio: "pipe" })).toBeDefined();
  });
  it("each diag row of the five props cases and each kpi row of the six steady cases is the number of the case's expected file", () => {
    const dirs: Record<string, string> = {
      packingAnchor01_mellapak250Y_valenz: "tutorials/props/transport/", packingAnchor02_wang2015: "tutorials/props/transport/", packingAnchor03_wang2015_gas: "tutorials/props/transport/",
      packingHydraulics01_wang2015: "tutorials/props/transport/", packingHydraulics02_raschig_superring: "tutorials/props/transport/",
    };
    let n = 0;
    for (const [c, d] of Object.entries(dirs)) {
      for (const ln of read(d + c + "/expected").split("\n").filter((l) => /^diag\s/.test(l))) {
        const p = ln.trim().split(/\s+/);
        const row = PACKING_TABLE.props[c]!.find((r) => r[1] === p[1] && r[2] === p[2]);
        expect(row, `${c} ${p[1]} ${p[2]}`).toBeDefined();
        expect(row![3]).toBe(Number(p[3])); ++n;
      }
    }
    for (const [short, dir] of [["packedAbsorber03_CO2_water_mellapak250Y", "absorption"], ["packedAbsorber03c_gpdc_near_flood", "absorption"], ["ratebased05_billetSchultes_pall25_c6c7", "distillation"], ["ratebased06_onda_pall25_c6c7", "distillation"], ["packing01_schulz_0p10bar", "distillation"], ["packing03_schulz_delft_0p10bar", "distillation"]] as const) {
      for (const ln of read(`tutorials/steady/${dir}/${short}/expected`).split("\n").filter((l) => /^kpi\s/.test(l))) {
        const p = ln.trim().split(/\s+/);
        if (!Number.isFinite(Number(p[3]))) continue;
        expect(kpi(short, p[2]!), `${short} ${p[2]}`).toBe(Number(p[3])); ++n;
      }
    }
    expect(n).toBeGreaterThan(300);
  });
  it("the measured points of the first laboratory are the case's", () => {
    const txt = read("tutorials/props/transport/packingAnchor01_mellapak250Y_valenz/system/propsDict").split("name        valenz_Tsai;")[0]!;
    expect((txt.match(/measured \{ ae /g) ?? []).length).toBe(10);
    expect((txt.match(/measured \{ kLa /g) ?? []).length).toBe(8);
    expect(PACKING_TABLE.valenzMeasured.length).toBe(18);
    for (const [L, uG, q, v] of PACKING_TABLE.valenzMeasured) expect(txt, `${L} ${uG} ${q}`).toContain(`{ L ${L}; uG ${uG}; T 293.15 K; measured { ${q} ${v}; } }`);
  });
});

describe("(c) the recorded runs equal the goldens", () => {
  const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
  it("the AAD and the mean signed deviation of the first laboratory, recomputed from its recorded points, are the golden rows", () => {
    for (const [name, aadAe, aadKla, meanKla] of [["valenz_RBF", "aad_ae", "aad_kLa", "meanDev_kLa"], ["valenz_Tsai", "aad_ae", "aad_kLa", "meanDev_kLa"], ["valenz_TsaiWang", "aad_ae", "aad_kLa", "meanDev_kLa"]] as const) {
      const run = PACKING_RUNS.valenz[name]!;
      expect(run.ae.length).toBe(10); expect(run.kLa.length).toBe(8);
      expect(mean(run.ae.map((p) => Math.abs(p.dev))), `${name} ${aadAe}`).toBeCloseTo(diag("valenz", name, aadAe)!, 5);
      expect(mean(run.kLa.map((p) => Math.abs(p.dev))), `${name} ${aadKla}`).toBeCloseTo(diag("valenz", name, aadKla)!, 5);
      expect(mean(run.kLa.map((p) => p.dev)), `${name} ${meanKla}`).toBeCloseTo(diag("valenz", name, meanKla)!, 5);
      for (const p of [...run.ae, ...run.kLa]) expect(p.dev).toBeCloseTo(((p.eng - p.meas) / p.meas) * 100, 6);
    }
  });
  it("the measured value of each recorded point is the case's measured point", () => {
    const meas = PACKING_TABLE.valenzMeasured;
    for (const name of ["valenz_RBF", "valenz_Tsai", "valenz_TsaiWang"]) {
      const run = PACKING_RUNS.valenz[name]!;
      for (const [q, pts] of [["ae", run.ae], ["kLa", run.kLa]] as const)
        expect(pts.map((p) => [p.L, p.uG, p.meas])).toEqual(meas.filter((m) => m[2] === q).map((m) => [m[0], m[1], m[3]]));
    }
  });
  it("the shipped run of the four is the case's own golden, and the four differ", () => {
    const s = PACKING_RUNS.fourWay.find((r) => r.effectiveArea === "Tsai" && r.filmCoefficients === "Wang")!;
    const a = "packedAbsorber03_CO2_water_mellapak250Y";
    expect(s.H_OG).toBeCloseTo(kpi(a, "H_OG_CO2_m")!, 3);
    expect(s.N_OG).toBeCloseTo(kpi(a, "N_OG_CO2")!, 3);
    expect(s.recovery).toBeCloseTo(kpi(a, "recovery_CO2")!, 4);
    expect(PACKING_RUNS.fourWay.length).toBe(4);
    expect(new Set(PACKING_RUNS.fourWay.map((r) => r.H_OG.toFixed(4))).size).toBe(4);
    expect(shippedHOG()).toBe(s.H_OG);
  });
  it("the two refusal sentences are the engine's: the cases are written to produce them", () => {
    expect(PACKING_RUNS.refusals["packedAbsorber92"]).toContain("BilletSchultes");
    expect(read("tutorials/steady/absorption/packedAbsorber92_refusal_packing_constants_missing/README.md")).toContain("BilletSchultes");
    expect(PACKING_RUNS.refusals["packedAbsorber93"]).toContain("the packed bed FLOODS");
    expect(read("tutorials/steady/absorption/packedAbsorber93_refusal_flooded_bed/README.md")).toContain("the packed bed FLOODS");
  });
});

describe("(d) the claims of the prose", () => {
  it("step 4: Rocha-Bravo-Fair is low at every point of both sets, Tsai is within a few per cent in the mean", () => {
    for (const p of PACKING_RUNS.valenz["valenz_RBF"]!.ae) expect(p.dev).toBeLessThan(0);
    expect(diag("wangAreaFilm", "wang_MP250Y_RBF", "meanDev_ae")).toBe(-diag("wangAreaFilm", "wang_MP250Y_RBF", "aad_ae")!);
    expect(diag("valenz", "valenz_Tsai", "aad_ae")!).toBeLessThan(10);
    expect(diag("wangAreaFilm", "wang_MP250Y_Tsai", "aad_ae")!).toBeLessThan(10);
    expect(diag("wangAreaFilm", "wang_RSR03_BS", "meanDev_ae")!).toBeLessThan(0);
    expect(diag("wangAreaFilm", "wang_RSR05_BS", "meanDev_ae")!).toBeLessThan(0);
    expect(valenzAreaTable().length).toBe(10);
  });
  it("step 5: the product was low by about half, k_L is more than a hundred per cent high, the corrected area made the product high, the fitted film law is closer on its own points than on the first laboratory's, and low by more than half at the smallest load", () => {
    expect(diag("valenz", "valenz_RBF", "meanDev_kLa")!).toBeLessThan(-40);
    expect(diag("valenz", "valenz_RBF", "meanDev_kLa")!).toBeGreaterThan(-60);
    expect(diag("wangAreaFilm", "wang_MP250Y_RBF", "meanDev_kL")!).toBeGreaterThan(100);
    expect(diag("valenz", "valenz_Tsai", "meanDev_kLa")!).toBeGreaterThan(0);
    expect(diag("wangAreaFilm", "wang_MP250Y_WangFilms", "aad_kL")!).toBeLessThan(diag("valenz", "valenz_TsaiWang", "aad_kLa")!);
    expect(lowestLoadDev("valenz_TsaiWang")!).toBeLessThan(-50);
    expect(PACKING_RUNS.valenz["valenz_TsaiWang"]!.kLa.reduce((m, p) => (p.L < m.L ? p : m)).L).toBe(2.5);
  });
  it("step 5: the hidden film error is the page's ratio, positive for both laws", () => {
    const h = hidden("valenz_RBF")!;
    expect(h).toBeCloseTo(((1 + diag("valenz", "valenz_RBF", "meanDev_kLa")! / 100) / (1 + diag("valenz", "valenz_RBF", "meanDev_ae")! / 100) - 1) * 100, 9);
    expect(h).toBeGreaterThan(50);
    expect(hidden("valenz_Tsai")!).toBeGreaterThan(50);
  });
  it("step 6: Rocha-Bravo-Fair is low on k_G, Billet-Schultes high, the fitted law close", () => {
    expect(diag("wangGas", "wang_MP250Y_RBF", "meanDev_kG")!).toBeLessThan(0);
    expect(diag("wangGas", "wang_RSR03_BS", "meanDev_kG")!).toBeGreaterThan(0);
    expect(diag("wangGas", "wang_MP250Y_WangFilms", "aad_kG")!).toBeLessThan(5);
  });
  it("step 7: the first bed is far from flood, the bed near flood is a different gas flow, thirty times, and the chart reads high on the wet drop", () => {
    expect(kpi("packedAbsorber03_CO2_water_mellapak250Y", "floodFraction_max")!).toBeLessThan(1e-3);
    expect(kpi("packedAbsorber03c_gpdc_near_flood", "floodFraction_max")!).toBeGreaterThan(0.5);
    expect(kpi("packedAbsorber03c_gpdc_near_flood", "floodFraction_max")!).toBeLessThan(1);
    expect(kpi("packedAbsorber03c_gpdc_near_flood", "V_in")! / kpi("packedAbsorber03_CO2_water_mellapak250Y", "V_in")!).toBeCloseTo(30, 9);
    expect(stepRows(7).find((r) => r.what === "gas feed, near flood / the first bed")!.value).toBeCloseTo(30, 9);
    expect(diag("hydraulics", "wang_MP250Y_GPDC", "meanDev_dPdz_wet")!).toBeGreaterThan(50);
    expect(diag("hydraulics", "wang_MP250Y_RBF", "meanDev_holdup")!).toBeLessThan(0);
    expect(diag("hydraulics", "wang_MP250Y_RBF", "nFlooded")).toBe(0);
    expect(diag("hydraulics", "wang_MP250Y_RBF", "nAboveFloodCriterion")!).toBeGreaterThan(0);
  });
  it("step 3: same hydraulics by construction on the random bed, different area; the structured pair differs in hydraulics too", () => {
    const [r5, r6] = ["ratebased05_billetSchultes_pall25_c6c7", "ratebased06_onda_pall25_c6c7"];
    expect(kpi(r6!, "aeOverAp_mean")! / kpi(r5!, "aeOverAp_mean")!).toBeGreaterThan(2);
    expect(Math.abs(kpi(r6!, "holdup_mean")! / kpi(r5!, "holdup_mean")! - 1)).toBeLessThan(0.01);
    expect(Math.abs(kpi(r6!, "dP_bed_mbar_per_m")! / kpi(r5!, "dP_bed_mbar_per_m")! - 1)).toBeLessThan(0.01);
    expect(kpi(r6!, "HETP")!).toBeLessThan(kpi(r5!, "HETP")!);
    expect(kpi("packing03_schulz_delft_0p10bar", "dP_bed_mbar_per_m")! / kpi("packing01_schulz_0p10bar", "dP_bed_mbar_per_m")!).toBeLessThan(0.6);
    expect(read("tutorials/steady/distillation/ratebased06_onda_pall25_c6c7/system/flowsheetDict")).toContain("the hydraulics of Billet & Schultes (1999)");
  });
  it("step 1: height over cells is the cell height and H_OG N_OG is the bed height", () => {
    const rows = stepRows(1);
    const g = (w: string): number => rows.find((r) => r.what === w)!.value!;
    expect(g("height of one cell (height / cells)")).toBeCloseTo(0.1, 12);
    expect(g("H_OG × N_OG")).toBeCloseTo(g("bed height"), 2);
  });
  it("step 9: each printed window is in the Theory Guide text of its label", () => {
    const tex = read("docs/theoryGuide.tex");
    for (const w of WINDOWS) { expect(tex, w.needle).toContain(w.needle); expect(tex).toContain(`\\label{${w.label.replace("sec:", "sec:")}}`); }
  });
});

describe("(e) the wiring", () => {
  const entry = METHOD_TOOLS.find((m) => m.id === "packing-correlations")!;
  const find = (n: any, id: string): any => { if (n.id === id) return n; for (const c of n.children ?? []) { const r = find(c, id); if (r) return r; } return undefined; };
  it("is registered, live, with a Theory Guide label that exists", () => {
    expect(entry.status).toBe("live");
    expect(entry.label).toBe("Packings");
    expect(entry.theory).toBe("sec:packing-correlations-chapter");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{sec:packing-correlations-chapter}");
    expect(read("docs/eduToolsGuide.tex")).toContain("tool=packing-correlations");
  });
  it("is a child of Absorption and extraction after one-flux-many-units, and a seeAlso of Distillation", () => {
    const node = find(CURRICULUM_TREE as any, "absorption-extraction");
    const tools = node.children.map((c: any) => c.tool);
    expect(tools.indexOf("packing-correlations")).toBe(tools.indexOf("one-flux-many-units") + 1);
    const dist = find(CURRICULUM_TREE as any, "distillation");
    expect(dist.seeAlso.map((s: any) => s.tool)).toContain("packing-correlations");
  });
  it("renders every step, a table per numeric step, the two refusals, the windows and the problems", () => {
    const html = draw(createElement(PackingCorrelationsTool));
    const h = text(html);
    for (const s of PACKING_STEPS) expect(h).toContain(s.title);
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) expect(html, String(n)).toContain(`data-card="step${n}"`);
    for (const n of [1, 3, 4, 5, 6, 7, 8]) expect(html, String(n)).toContain(`data-table="step${n}"`);
    expect(h).toContain("BilletSchultes");
    expect(h).toContain("the packed bed FLOODS");
    expect(html).toContain("data-valenz");
    expect(html).toContain("data-windows");
    expect(html.split("data-problem-solution").length - 1).toBe(3);
  });
  it("the HETP slider reads the engine's R9 rows and nothing is computed: each sweep row is a golden row", () => {
    const ex = hetpExample();
    expect(ex.HG).toBe(0.45); expect(ex.HL).toBe(0.3);
    expect(ex.sweep.length).toBe(diag("hetpExample", "hetp_example", "sweepCount"));
    for (const [i, r] of ex.sweep.entries()) {
      expect(r.lambda).toBe(diag("hetpExample", "hetp_example", `sweep${i + 1}_lambda`));
      expect(r.HETP).toBe(diag("hetpExample", "hetp_example", `sweep${i + 1}_HETP`));
    }
    const html = text(draw(createElement(PackingHetpSweep)));
    expect(html).toContain("λ = 1");
    expect(html).toContain("HETP = 0.75 m");
    expect(PC.hetpExample).toContain("packingAnchor01");
  });
  it("the equilibrium-or-rate-based chapter carries the slider in its HETP section", () => {
    expect(read("gui/src/ui/methods/EquilibriumOrRateBasedTool.tsx")).toContain('section("hetp", 4, bench(<LambdaBlock />), bench(<PackingHetpSweep />))');
  });
});

describe("(f) the three problems", () => {
  it("each has a worked solution with its own number", () => {
    const s = packingProblemSolutions();
    expect(Object.keys(s)).toEqual(["1", "2", "3"]);
    expect(s[1]!.lines[0]).toContain("-25 %");
    expect(s[2]!.lines[0]).toContain("3.2 m");
    expect(s[2]!.lines[1]).toContain("6.4");
    expect(s[3]!.lines[0]).toContain("1600");
    expect(s[3]!.lines[1]).toContain("0.98");
    expect(s[3]!.lines[1]).toContain("0.61");
  });
});
