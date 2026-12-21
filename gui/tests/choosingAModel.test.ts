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
  choosingAModel -- the chapter "Choosing a model" (C666 K1 and K2).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: the steps, a hand-off or a mark in each, the registry entry;
    (b) THE TABLE EQUALS THE CASES: the generated table is what
        bin/curate/c666_choosing_table.py writes now, and each golden row the page
        reads is the number in the case's own `expected` file (a re-record moves the page
        with it, never past it);
    (c) ONE QUANTITY, ONE VALUE: the four AADs, the NRTL alpha, the packing areas and the
        column's purity are the neighbours' numbers, read through their own readers; the
        appetite counts equal the generated file; the cost ratios equal modelCost.json;
    (d) the two stop sentences are the source's own text;
    (e) the page draws every card and its numbers; the quiz keys are computed.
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
import { CHOOSING_LIMITS, CHOOSING_STEPS } from "../src/ui/methods/choosingAModelLesson.js";
import { CHOOSING_QUIZ } from "../src/ui/methods/choosingAModelQuiz.js";
import { ChoosingAModelTool } from "../src/ui/methods/ChoosingAModelTool.js";
import { AAD_ROWS, DAVIES_MOLALITIES, awayFromIdeal, butanolRichKmolH, exchanger, liquidVolumeRatio, referenceRoots, rootCount, rootSpread, APPETITE_ROWS, COMPONENTS, COSMO_AAD_K, MODEL_TABLE, NRTL_ALPHA, costRatio, daviesOverPitzer, firstBeyondTenPercent, g, kijBoughtOnPressure, kijFactorAlpha, packingAreaAad, pcsaftRefusal, pairShare, stepRows, wilsonRefusal } from "../src/ui/methods/choosingAModelFacts.js";
import { FIT_RULE } from "../src/ui/methods/databaseToParametersFit.js";
import { diag as packingDiag } from "../src/ui/methods/packingCorrelationsFacts.js";
import COST from "../src/ui/methods/modelCost.json";
import APPETITE from "../src/ui/methods/modelAppetite.json";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const draw = (): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(ChoosingAModelTool))));
const expectedRow = (c: string, kind: string, name: string, key: string): number | null => {
  for (const ln of read(`tutorials/${MODEL_TABLE.cases[c]}/expected`).split("\n")) {
    const p = ln.trim().split(/\s+/);
    if (p[0] === kind && p[1] === name && p[2] === key) return Number(p[3]);
  }
  return null;
};

describe("(a) the chapter as data", () => {
  it("every step carries a hand-off or a mark and stays short", () => {
    for (const s of CHOOSING_STEPS) {
      expect(s.leadsTo !== undefined || /\{@[a-z-]+\|/.test(s.body), String(s.n)).toBe(true);
      expect(s.body.split(/\s+/).length, String(s.n)).toBeLessThan(200);
    }
  });
  it("the registry entry names the chapter's own theory label and the steps are in order", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "choosing-a-model");
    expect(t?.theory).toBe("sec:choosing-a-model");
    const ns = CHOOSING_STEPS.map((s) => s.n);
    expect([...ns].sort((a, b) => a - b)).toEqual(ns);
    expect(CHOOSING_LIMITS.length).toBeGreaterThan(2);
  });
});

describe("(b) the table equals the cases", () => {
  it("bin/curate/c666_choosing_table.py --check passes", () => {
    expect(() => execFileSync("python3", [join(REPO, "bin/curate/c666_choosing_table.py"), "--check"], { stdio: "pipe" })).not.toThrow();
  });
  it("every golden row the page reads is the row of the case's own expected file", () => {
    const rows: [string, string, string, string][] = [
      ["vle", "aad", "etoh_water_1atm", "txy_nrtl.T_bubble.aadAbs"], ["vle", "aad", "etoh_water_1atm", "txy_unifac.y_eq_ethanol.aadAbs"],
      ["cosmo", "diag", "cosmo_score", "aad"], ["olef4", "diag", "base_srk_alpha", "aad_heldout_pct"], ["olef3", "diag", "kij_srk_alpha", "aad_heldout_pct"],
      ["davies", "diag", "davies_m6p0", "gamma_Na"], ["davies", "diag", "hmw_m6p0", "gamma_Na"],
      ["eos1", "diag", "water_298K_1bar_srk", "v_molar_liq"], ["eos1", "diag", "water_650K_230bar_pcsaft", "v_molar_liq"], ["eos1", "diag", "water_650K_230bar_ref", "nRoots"],
      ["vlle16", "stream", "butanolRich", "F"], ["hx2", "kpi", "hx", "Q_kW"],
    ];
    for (const [c, k, n, key] of rows) {
      const v = g(c as never, k, n, key);
      expect(v, `${c} ${n} ${key}`).not.toBeNull();
      expect(v, `${c} ${n} ${key}`).toBe(expectedRow(c, k, n, key));
    }
  });
});

describe("(c) one quantity, one value", () => {
  it("the NRTL alpha of the page is the regression's own, and the four models are the four operations of the neighbour", () => {
    expect(NRTL_ALPHA).toBe(FIT_RULE.alpha);
    expect(AAD_ROWS.map((r) => r.id)).toEqual(["ideal", "unifac", "wilson", "nrtl"]);
    const fw = read("gui/src/ui/methods/FourWaysMixtureTool.tsx");
    for (const op of ["txy_ideal", "txy_wilson", "txy_nrtl", "txy_unifac"]) expect(fw).toContain(op);
    for (const r of AAD_ROWS) { expect(r.dT).not.toBeNull(); expect(r.dY).not.toBeNull(); }
  });
  it("the COSMO-SAC score is the neighbour's golden row, on its own data set", () => {
    expect(COSMO_AAD_K).toBe(expectedRow("cosmo", "diag", "cosmo_score", "aad"));
    expect(read("tutorials/props/molecular/cosmoSAC03_ethanol_water_predictive/expected")).toContain("cosmo_score");
  });
  it("the packing areas are the packing chapter's own diagnostics", () => {
    expect(packingAreaAad("rbf")).toBe(packingDiag("valenz", "valenz_RBF", "aad_ae"));
    expect(packingAreaAad("tsai")).toBe(packingDiag("valenz", "valenz_Tsai", "aad_ae"));
    expect(packingAreaAad("rbf")!).toBeGreaterThan(packingAreaAad("tsai")!);
  });
  it("the appetite counts are the generated file's and the share is the page's one function", () => {
    const nrtl = APPETITE_ROWS.find((a) => a.id === "nrtl")!;
    expect(nrtl.perPair).toBe(APPETITE.pairRecords.NRTL);
    expect(COMPONENTS).toBe(APPETITE.components);
    expect(pairShare(nrtl.perPair!)).toBeCloseTo((APPETITE.pairRecords.NRTL / APPETITE.possiblePairs) * 100, 12);
    expect(APPETITE_ROWS.find((a) => a.id === "pcsaft")!.perComponent).toBe(APPETITE.pcsaftComponents.length);
  });
  it("the cost ratios are the generated file's; NRTL is the reference", () => {
    expect(costRatio("NRTL")).toBe(1);
    for (const m of ["ideal", "Wilson", "UNIFAC", "COSMOSAC"]) expect(costRatio(m)).toBe((COST.models as Record<string, { ratio_to_NRTL: number }>)[m]!.ratio_to_NRTL);
  });
  it("the k_ij arithmetic is the difference and the ratio of golden rows", () => {
    expect(kijBoughtOnPressure()).toBeCloseTo(g("olef4", "diag", "base_srk_P", "aad_heldout_pct")! - g("olef3", "diag", "kij_srk", "aad_heldout_pct")!, 12);
    expect(kijFactorAlpha()).toBeGreaterThan(5);
    expect(g("olef3", "diag", "kij_srk", "n_heldout")).toBe(g("olef4", "diag", "base_srk_P", "n_heldout"));
  });
  it("the Davies law departs from the reference at high molality and the first departure beyond ten per cent is listed", () => {
    expect(daviesOverPitzer(0.05)!).toBeCloseTo(1, 2);
    expect(daviesOverPitzer(6)!).toBeGreaterThan(3);
    expect(firstBeyondTenPercent()).toBe(1);
  });
});

describe("(d) the stop sentences are the source's own text", () => {
  it("PC-SAFT and the Wilson pair", () => {
    const pcs = read("src/thermo/equationOfState/PCSAFT.cpp");
    expect(pcs).toContain("carries no `pcsaft { m; sigma; epsilonK; }` block");
    expect(pcsaftRefusal("CO2")).toContain("PCSAFT: component 'CO2' carries no `pcsaft { m; sigma; epsilonK; }` block");
    expect(read("src/thermo/PairByName.H")).toContain("is held by NO level");
    expect(wilsonRefusal("nButanol-water")).toContain("Wilson pair 'nButanol-water' is held by NO level of the cascade");
  });
});

describe("(e) the page and the quiz", () => {
  it("every step that has rows draws its card with the numbers of the facts", () => {
    const html = draw();
    for (const s of CHOOSING_STEPS) if (stepRows(s.n).length > 0) expect(html, String(s.n)).toContain(`data-card="step${s.n}"`);
    expect(html).toContain("data-sentence=\"pcsaft\"");
    expect(html).toContain("data-logbars");
  });
  it("the three charts C2, C3 and C5 draw one marker per row the table above them shows, from the same facts", () => {
    const html = draw();
    for (const c of ["aad-vs-parameters", "liquid-volume-ratios", "davies-vs-pitzer"]) expect(html, c).toContain(`data-chart="${c}"`);
    // C2: four models plus the COSMO-SAC point
    expect(html.match(/data-point="(twelve|cosmo)-/g)!.length).toBe(AAD_ROWS.length + 1);
    // C3: the CO2 row has no PC-SAFT marker (the record carries no parameters) and says so
    expect(html).toContain('data-absent="co2_280K_60bar-pcsaft"');
    expect(html.match(/data-dot="/g)!.length).toBe(7);
    // C5: two series over the listed molalities
    expect(html.match(/data-point="(davies|pitzer)-/g)!.length).toBe(2 * DAVIES_MOLALITIES.length);
  });
  it("each quiz item has a key inside its options, computed from the facts", () => {
    for (const q of CHOOSING_QUIZ) { expect(q.correct).toBeGreaterThanOrEqual(0); expect(q.correct).toBeLessThan(q.options.length); }
    const q3 = CHOOSING_QUIZ.find((q) => q.id === "what-kij-buys")!;
    expect(q3.options[q3.correct]).toContain(Math.round(kijFactorAlpha()!).toString());
  });
});

describe("(f) steps five, six, ten and eleven", () => {
  it("every equation keeps the ideal-gas limit within one per cent at the low-pressure state", () => {
    for (const e of ["srk", "pr", "pcsaft"] as const) expect(awayFromIdeal("water_450K_1bar", e)!).toBeLessThan(0.01);
  });
  it("the root count: the reference and the cubics answer with one root, PC-SAFT with two", () => {
    expect(referenceRoots("water_650K_230bar")).toBe(1);
    expect(rootCount("water_650K_230bar", "srk")).toBe(1);
    expect(rootCount("water_650K_230bar", "pr")).toBe(1);
    expect(rootCount("water_650K_230bar", "pcsaft")).toBe(2);
    expect(rootSpread("water_650K_230bar", "pcsaft")!).toBeGreaterThan(1);
  });
  it("the liquid volumes are ratios on one basis: the second cubic is the smaller at the liquid of water", () => {
    expect(liquidVolumeRatio("water_298K_1bar", "pr", "srk")!).toBeLessThan(1);
    expect(liquidVolumeRatio("water_298K_1bar", "pcsaft", "srk")!).toBeLessThan(liquidVolumeRatio("water_298K_1bar", "pr", "srk")!);
  });
  it("the decision that feels the model: the exchanger moves a few per cent, the decanter goes to zero", () => {
    const a = exchanger("hx1"), b = exchanger("hx2");
    expect(Math.abs((b.Q! - a.Q!) / a.Q!)).toBeLessThan(0.05);
    expect(Math.abs((b.Nu! - a.Nu!) / a.Nu!)).toBeGreaterThan(0.1);
    expect(butanolRichKmolH("vlle01")!).toBeGreaterThan(0);
    expect(butanolRichKmolH("vlle16")).toBe(0);
  });
  it("the problems have solutions and the quiz holds the step-ten item", () => {
    expect(CHOOSING_QUIZ.map((q) => q.id)).toContain("feels-the-model");
    expect(stepRows(11).length).toBeGreaterThan(3);
  });
});
