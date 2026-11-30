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
  fitted-model-limits (C551): the page's arithmetic held to hand calculations
  written IN this file, the record's two blocks held to their shape and to the
  claims the page makes about them, the lesson's engine citations held to the
  lines they cite, and the page held to saying that the ternary fit is not an
  engine run.

  THE HAND CALCULATIONS.
    deviation of a model value 0.30 from a measured 0.20:
        100 (0.30 / 0.20 - 1) = 50 %;  0.15 from 0.20: -25 %
    spread of two measurements 0.20 and 0.25, on the smaller:
        100 x 0.05 / 0.20 = 25 %
    a temperature of 300 K against a window 340 to 350 K: 40 K outside (below);
        360 K: 10 K outside (above); 345 K: 0
    partition from trace activity coefficients 4 (water side) and 10 (organic
        side): 4 / 10 = 0.4;  the organic value that would give D = 0.25 with
        4 on the water side: 4 / 0.25 = 16
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  ENGINE, MEASUREMENT, PAIR_IDS, alphaRow, alphaRows, deviationPercent, outsideWindowBy,
  pairWindow, partitionFromTrace, spreadPercent, traceGammaNeeded, worst,
} from "../src/case/fittedModelLimits.js";
import {
  FITTED_LIMITS_LIMITS, FITTED_LIMITS_QUIZ, FITTED_LIMITS_STEPS,
} from "../src/ui/methods/fittedModelLimitsLesson.js";
import { FittedModelLimitsTool } from "../src/ui/methods/FittedModelLimitsTool.js";
import { METHOD_FAMILIES, METHOD_TOOLS, familyOf } from "../src/ui/methods/registry.js";

const REPO = new URL("../../", import.meta.url);
const read = (rel: string): string => readFileSync(new URL(rel, REPO), "utf-8");

describe("fitted-model-limits: the page's arithmetic, by hand", () => {
  it("deviation, spread, window, partition", () => {
    expect(deviationPercent(0.30, 0.20)).toBeCloseTo(50, 10);
    expect(deviationPercent(0.15, 0.20)).toBeCloseTo(-25, 10);
    expect(spreadPercent(0.20, 0.25)).toBeCloseTo(25, 10);
    expect(spreadPercent(0.25, 0.20)).toBeCloseTo(25, 10);
    expect(outsideWindowBy(300, 340, 350)).toBe(40);
    expect(outsideWindowBy(360, 340, 350)).toBe(10);
    expect(outsideWindowBy(345, 340, 350)).toBe(0);
    expect(partitionFromTrace(4, 10)).toBeCloseTo(0.4, 12);
    expect(traceGammaNeeded(4, 0.25)).toBeCloseTo(16, 12);
    expect(worst([-24, 6])).toBe(24);
  });
});

describe("fitted-model-limits: the record", () => {
  it("the measurement block says what it is, and names both sources", () => {
    expect(MEASUREMENT.origin).toMatch(/outside the engine/);
    expect(MEASUREMENT.origin).toMatch(/Not a shipped case/);
    expect(MEASUREMENT.sources.fitted).toMatch(/Bancroft/);
    expect(MEASUREMENT.sources.notFitted).toMatch(/Varteressian/);
  });
  it("ternary terms narrow the fitted band at every alpha tried, and the chosen alpha has no third liquid", () => {
    const pairs = worst([MEASUREMENT.pairsOnly.DdevMin_pct, MEASUREMENT.pairsOnly.DdevMax_pct]);
    expect(alphaRows().length).toBeGreaterThanOrEqual(2);
    for (const r of alphaRows()) expect(worst(r.fitted)).toBeLessThan(pairs);
    const chosen = alphaRow(MEASUREMENT.chosenAlphaEB)!;
    expect(chosen).not.toBeNull();
    expect(chosen.thirdLiquid).toBe(false);
    // the held-out band at the chosen alpha is no tighter than a fifth: the page's "honest column"
    expect(worst(chosen.notFitted)).toBeGreaterThanOrEqual(20);
  });
  it("the two measured sets disagree at the dilute end by 20 to 25 %", () => {
    const [a, b] = MEASUREMENT.diluteEnd;
    const s = spreadPercent(a!.D, b!.D);
    expect(s).toBeGreaterThan(20);
    expect(s).toBeLessThan(25);
  });
  it("each plait point is a composition", () => {
    for (const p of [MEASUREMENT.plaitPoint.model, MEASUREMENT.plaitPoint.measured])
      expect(p.reduce((x, y) => x + y, 0)).toBeCloseTo(1, 9);
  });
  it("the engine block: the consistency verdict follows its own numbers", () => {
    const c = ENGINE.consistency;
    expect(c.heringtonPass).toBe(Math.abs(c.heringtonD - c.heringtonJ) < 10);
    expect(c.gdMaxResid).toBeGreaterThanOrEqual(c.gdMeanResid);
    expect(c.nPoints).toBeGreaterThanOrEqual(3);
    expect(read(`${c.case}/system/propsDict`)).toContain(c.operation);
    expect(read(`${c.case}/${c.dataset}`)).toContain("Carey & Lewis");
  });
  it("the engine block: the dilute partition of the ternary scan is the ratio of the two trace values", () => {
    const g = ENGINE.traceGamma;
    const ratio = partitionFromTrace(g.ethanolInWater, g.ethanolInBenzene);
    const t = ENGINE.ternaryPairsOnly;
    // the scan's most dilute tie line against the binary ratio: within 6 % (the liquids are not pure solvents)
    expect(Math.abs(t.diluteFamily.DAtMin / ratio - 1)).toBeLessThan(0.06);
    // and the page's claim: the catalogue pairs are far above both measured partitions
    for (const m of MEASUREMENT.diluteEnd) expect(deviationPercent(ratio, m.D)).toBeGreaterThan(50);
    // three families of tie lines: the scan predicts a third liquid
    expect(t.families["aqueous-organic"]).toBeGreaterThan(0);
    expect(t.families["aqueous-middle"]).toBeGreaterThan(0);
    expect(t.families["middle-organic"]).toBeGreaterThan(0);
  });
  it("the windows are the records' own, and the example is outside the ethanol-benzene one", () => {
    for (const id of PAIR_IDS) {
      const w = pairWindow(id);
      const rec = read(w.record);
      expect(rec).toMatch(new RegExp(`min\\s+${w.Tmin_K.toFixed(2).replace(/0+$/, "").replace(/\\.$/, "")}`));
      expect(rec).toContain("model       NRTL;");
    }
    const eb = pairWindow("ethanol-benzene");
    expect(outsideWindowBy(ENGINE.T_K, eb.Tmin_K, eb.Tmax_K)).toBeGreaterThan(40);
    const ew = pairWindow("ethanol-water");
    expect(outsideWindowBy(ENGINE.T_K, ew.Tmin_K, ew.Tmax_K)).toBe(0);
    expect(read("data/standards/parameters/NRTL/benzene-ethanol.dat")).toContain("fitParameters(T_bubble)");
    expect(read("data/standards/parameters/NRTL/benzene-water.dat")).toContain("LIQUID-LIQUID TIE LINES");
  });
});

describe("fitted-model-limits: the lesson and the page", () => {
  const html = renderToStaticMarkup(
    createElement(MantineProvider, null, createElement(FittedModelLimitsTool)));

  it("five steps, numbered in order, each quiz question pointing at steps that exist", () => {
    expect(FITTED_LIMITS_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    const ns = new Set(FITTED_LIMITS_STEPS.map((s) => s.n));
    for (const q of FITTED_LIMITS_QUIZ) {
      for (const s of q.steps) expect(ns.has(s)).toBe(true);
      expect(q.correct).toBeLessThan(q.options.length);
    }
    expect(FITTED_LIMITS_LIMITS.some((l) => l.id === "not-a-shipped-case")).toBe(true);
  });
  it("the page says the ternary fit is not an engine run, and marks that card as a reference", () => {
    expect(html).toContain("Not an engine run");
    expect(html).toContain("not a shipped case");
    expect(html).toMatch(/data-fitted-limits-card="4"[\s\S]*?data-origin="reference"/);
    expect(html).toMatch(/data-fitted-limits-card="1"[\s\S]*?data-origin="engine"/);
  });
  it("the page draws the lead, the four cards and one row per alpha tried", () => {
    expect(html).toContain("data-lesson-lead");
    for (const n of [1, 2, 3, 4]) expect(html).toContain(`data-fitted-limits-card="${n}"`);
    expect(html.match(/data-alpha="/g)?.length).toBe(alphaRows().length);
    expect(html.match(/data-pair="/g)?.length).toBe(PAIR_IDS.length);
  });
  it("the origins the registry declares are the ones the cards draw", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "fitted-model-limits")!;
    const drawn = new Set<string>();
    for (const m of html.matchAll(/data-origin="([^"]+)"/g)) for (const k of m[1]!.split(" ")) drawn.add(k);
    expect([...drawn].sort()).toEqual([...t.origins].sort());
    expect(t.theory).toBe("ch:fitted-model-limits");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{ch:fitted-model-limits}");
  });
  it("it is the last chapter of the Mixtures family", () => {
    const fam = familyOf("fitted-model-limits")!;
    expect(fam.id).toBe("mixtures");
    expect(fam.steps[fam.steps.length - 1]!.tool).toBe("fitted-model-limits");
    expect(METHOD_FAMILIES.filter((x) => x.id === "mixtures").length).toBe(1);
  });
  it("every engine line the lesson cites holds what the lesson says of it", () => {
    const FILES: Record<string, string> = {
      "NRTL.cpp": "src/thermo/activityCoefficient/NRTL.cpp",
      "VleConsistency.cpp": "src/propertyOps/VleConsistency.cpp",
      "VleConsistency.H": "src/propertyOps/VleConsistency.H",
    };
    const text = FITTED_LIMITS_STEPS.map((s) => `${s.body} ${s.note ?? ""}`).join(" ")
      + FITTED_LIMITS_LIMITS.map((l) => l.body).join(" ");
    const cited = new Set<string>();
    for (const m of text.matchAll(/\b([A-Za-z]+\.(?:cpp|H)):(\d+(?:-\d+)?)/g)) cited.add(`${m[1]}:${m[2]}`);
    const CLAIMS: Record<string, string | RegExp> = {
      "NRTL.cpp:115": "tau_ij = a_ij + b_ij / T",
      "VleConsistency.cpp:134-135": /g1 = y1 \* P_Pa \/ \(x1 \* Ps1\);\s*const scalar g2 = y2 \* P_Pa \/ \(x2 \* Ps2\);/,
      "VleConsistency.cpp:177": "resid = pts[k].x1 * dlnG1 + (1.0 - pts[k].x1) * dlnG2;",
      "VleConsistency.cpp:154": "100.0 * std::abs(A) / sumAbs",
      "VleConsistency.cpp:155": "J = 150.0 * (Tmax - Tmin) / Tmin;",
      "VleConsistency.cpp:156": "std::abs(D - J) < 10.0",
      "VleConsistency.H:48-51": /PEDAGOGICAL CAVEAT[\s\S]*ISOTHERMAL form[\s\S]*Hmix/,
    };
    for (const c of cited) expect(CLAIMS[c], `uncovered citation ${c}`).toBeDefined();
    for (const [c, want] of Object.entries(CLAIMS)) {
      expect(cited.has(c), `claim ${c} is no longer cited`).toBe(true);
      const [file, lines] = c.split(":") as [string, string];
      const src = read(FILES[file]!).split("\n");
      const [a, b] = lines.split("-").map(Number);
      const got = b === undefined ? (src[a! - 1] ?? "") : src.slice(a! - 1, b).join("\n");
      if (typeof want === "string") expect(got, c).toContain(want);
      else expect(got, c).toMatch(want);
    }
  });
  it("the references are verified and carry both data sources", () => {
    const refs = JSON.parse(read("gui/src/ui/methods/lessonReferences.json")).lessons["fitted-model-limits"].references as
      { text: string; doi?: string; verified: { method: string } }[];
    expect(refs.some((r) => r.doi === "10.1021/ie50320a013")).toBe(true);
    expect(refs.some((r) => r.doi === "10.1021/ja01254a035")).toBe(true);
    for (const r of refs) expect(r.verified.method.length).toBeGreaterThan(0);
  });
});
