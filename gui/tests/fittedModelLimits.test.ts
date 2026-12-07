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
  fitted-model-limits (C551; handbook chapter since C535): the page's
  arithmetic and its two CSV readers held to hand calculations written IN this
  file, the record's two blocks held to their shape, to the shipped cases and
  records they name and to the claims the page makes about them, the lesson's
  engine statements held to the files they name, and the page held to the
  handbook form.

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
    partition of a tie line with ethanol 0.04 in the aqueous liquid and 0.01
        in the organic one: 0.01 / 0.04 = 0.25
    excess enthalpy implied by gamma 2 at 300 K and 1 at 600 K:
        1/300 - 1/600 = 1/600, so h = 600 R ln 2 = 600 x 8.314462618 x 0.693147
        = 3457.9 J/mol
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  ENGINE, MEASUREMENT, PAIR_IDS, alphaRow, alphaRows, deviationPercent, impliedExcessEnthalpy,
  outsideWindowBy, pairWindow, parseConsistencyCsv, parseTieLineCsv, partitionFromTrace, partitionOf,
  recordedPoints, recordedTieLines, spreadPercent, traceGammaNeeded, worst,
} from "../src/case/fittedModelLimits.js";
import {
  FITTED_LIMITS_LIMITS, FITTED_LIMITS_OPENING, FITTED_LIMITS_QUIZ, FITTED_LIMITS_STEPS,
} from "../src/ui/methods/fittedModelLimitsLesson.js";
import { FittedModelLimitsTool } from "../src/ui/methods/FittedModelLimitsTool.js";
import { METHOD_FAMILIES, METHOD_TOOLS, familyOf } from "../src/ui/methods/registry.js";

const REPO = new URL("../../", import.meta.url);
const read = (rel: string): string => readFileSync(new URL(rel, REPO), "utf-8");

describe("fitted-model-limits: the page's arithmetic, by hand", () => {
  it("deviation, spread, window, partition, implied excess enthalpy", () => {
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
    expect(partitionOf({ aqueous: [0.04, 0.95, 0.01], organic: [0.01, 0.01, 0.98] })).toBeCloseTo(0.25, 12);
    expect(impliedExcessEnthalpy(2, 300, 1, 600)).toBeCloseTo(3457.9, 1);
  });
  it("the two CSV readers", () => {
    const pts = parseConsistencyCsv("x1,lnGamma1,lnGamma2,lnRatio,gdResidual\n0.1,1.2,0.02,1.18,nan\n0.5,0.4,0.3,0.1,0.01\n")!;
    expect(pts).toEqual([
      { x1: 0.1, lnGamma1: 1.2, lnGamma2: 0.02, lnRatio: 1.18, gdResidual: null },
      { x1: 0.5, lnGamma1: 0.4, lnGamma2: 0.3, lnRatio: 0.1, gdResidual: 0.01 },
    ]);
    expect(parseConsistencyCsv("x1,lnGamma1\n0.1,1.2\n")).toBeNull();
    const head = "T,solved,nPhases,L1,L2,x_L1_ethanol,x_L1_water,x_L1_benzene,x_L2_ethanol,x_L2_water,x_L2_benzene\n";
    // the aqueous liquid is the one richer in water, whichever the engine lists first
    const l = parseTieLineCsv(`${head}298.15,1,2,0.5,0.5,0.01,0.01,0.98,0.04,0.95,0.01\n`)!;
    expect(l.aqueous).toEqual([0.04, 0.95, 0.01]);
    expect(l.organic).toEqual([0.01, 0.01, 0.98]);
    expect(parseTieLineCsv(`${head}298.15,1,1,1,0,0.1,0.5,0.4,0,0,0\n`)).toBeNull();
  });
});

describe("fitted-model-limits: the record", () => {
  it("the measurement block says what it is, and names both sources", () => {
    expect(MEASUREMENT.origin).toMatch(/outside the engine/);
    expect(MEASUREMENT.sources.fitted).toMatch(/Bancroft/);
    expect(MEASUREMENT.sources.notFitted).toMatch(/Varteressian/);
  });
  it("ternary terms narrow the fitted band at every alpha tried, and the chosen alpha has no third liquid", () => {
    const pairs = worst([MEASUREMENT.pairsOnly.DdevMin_pct, MEASUREMENT.pairsOnly.DdevMax_pct]);
    expect(alphaRows().length).toBeGreaterThanOrEqual(2);
    for (const r of alphaRows()) expect(worst(r.fitted)).toBeLessThan(pairs / 3);   // "severalfold"
    const chosen = alphaRow(MEASUREMENT.chosenAlphaEB)!;
    expect(chosen).not.toBeNull();
    expect(chosen.thirdLiquid).toBe(false);
    // the lower values tried predict a third liquid, and the bubble error rises with alpha above them
    const rows = alphaRows();
    expect(rows[0]!.thirdLiquid).toBe(true);
    expect(rows[rows.length - 1]!.bubbleAAD_K).toBeGreaterThan(rows[1]!.bubbleAAD_K);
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
  it("the engine block carries its commit, and every case it names is a shipped case by its bundled name", () => {
    expect(ENGINE.engineCommit).toMatch(/^[0-9a-f]{7,40}$/);
    const cases = [ENGINE.consistency.case, ENGINE.traceGamma.case, ENGINE.ternaryPairsOnly.case, ENGINE.shippedSet.case];
    for (const c of cases) {
      expect(c.startsWith("tutorials/")).toBe(false);
      expect(read(`tutorials/${c}/system/propsDict`).length).toBeGreaterThan(0);
    }
  });
  it("the consistency verdict follows its own numbers, and the rows are the operation's", () => {
    const c = ENGINE.consistency;
    expect(c.heringtonPass).toBe(Math.abs(c.heringtonD - c.heringtonJ) < 10);
    expect(c.gdMaxResid).toBeGreaterThanOrEqual(c.gdMeanResid);
    expect(c.nPoints).toBeGreaterThanOrEqual(3);
    const dict = read(`tutorials/${c.case}/system/propsDict`);
    expect(dict).toContain(c.operation);
    expect(dict).toContain(`file ${c.csv};`);
    expect(read(`tutorials/${c.case}/${c.dataset}`)).toContain("Carey & Lewis");
    const pts = recordedPoints();
    expect(pts.length).toBe(c.nPoints);
    // the residual is defined at interior points only, and its largest is the diagnostic
    expect(pts[0]!.gdResidual).toBeNull();
    expect(pts[pts.length - 1]!.gdResidual).toBeNull();
    const inner = pts.slice(1, -1).map((p) => Math.abs(p.gdResidual!));
    expect(Math.max(...inner)).toBeCloseTo(c.gdMaxResid, 4);
    // the area test redone by hand from the rows: trapezoids between measured points
    let A = 0, S = 0;
    for (let k = 0; k + 1 < pts.length; k++) {
      const dx = pts[k + 1]!.x1 - pts[k]!.x1;
      A += 0.5 * (pts[k]!.lnRatio + pts[k + 1]!.lnRatio) * dx;
      S += 0.5 * (Math.abs(pts[k]!.lnRatio) + Math.abs(pts[k + 1]!.lnRatio)) * dx;
    }
    expect(100 * Math.abs(A) / S).toBeCloseTo(c.heringtonD, 2);
    // the dilute-end value is that of the first measured point
    expect(Math.exp(pts[0]!.lnGamma1)).toBeCloseTo(c.gammaInfEthanol, 3);
  });
  it("the dilute partition of the ternary scan is the ratio of the two trace values, and above both measurements", () => {
    const g = ENGINE.traceGamma;
    const ratio = partitionFromTrace(g.ethanolInWater, g.ethanolInBenzene);
    const t = ENGINE.ternaryPairsOnly;
    // the scan's most dilute tie line against the binary ratio: within 6 % (the liquids are not pure solvents)
    expect(Math.abs(t.diluteFamily.DAtMin / ratio - 1)).toBeLessThan(0.06);
    expect(t.diluteFamily.points.length).toBe(t.families["aqueous-organic"]);
    // the page's claim: the catalogue pairs are too high at both measured points, by tens of percent
    for (const m of MEASUREMENT.diluteEnd) expect(deviationPercent(ratio, m.D)).toBeGreaterThan(30);
    // three families of tie lines: the scan predicts a third liquid
    expect(t.families["aqueous-organic"]).toBeGreaterThan(0);
    expect(t.families["aqueous-middle"]).toBeGreaterThan(0);
    expect(t.families["middle-organic"]).toBeGreaterThan(0);
  });
  it("the pair's activity coefficient falls with temperature across its window (a positive implied excess enthalpy)", () => {
    const g = ENGINE.traceGamma;
    const [lo, hi] = g.overWindow;
    const w = pairWindow("ethanol-benzene");
    expect(lo!.T_K).toBe(w.Tmin_K);
    expect(hi!.T_K).toBe(w.Tmax_K);
    expect(g.ethanolInBenzene).toBeGreaterThan(lo!.ethanolInBenzene);
    expect(lo!.ethanolInBenzene).toBeGreaterThan(hi!.ethanolInBenzene);
    expect(impliedExcessEnthalpy(lo!.ethanolInBenzene, lo!.T_K, hi!.ethanolInBenzene, hi!.T_K)).toBeGreaterThan(0);
  });
  it("the shipped set: five tie lines, the measured layers those the case prints, the claims of the chapter", () => {
    const s = ENGINE.shippedSet;
    const ties = recordedTieLines();
    expect(ties.map((t) => t.name)).toEqual(["b01", "b06", "b12", "v01", "v09"]);
    const dict = read(`tutorials/${s.case}/system/propsDict`);
    const thermo = read(`tutorials/${s.case}/constant/thermoPhysPropDict`);
    expect(thermo).toContain("ternaryTerms");
    expect(thermo).toContain("set ternaryEWB;");
    for (const t of ties) {
      const four = (v: readonly number[]): string => v.map((x) => x.toFixed(4)).join("\\s+");
      expect(dict).toMatch(new RegExp(`${t.name}\\s+aqueous\\s+${four(t.measured.aqueous)}\\s+organic\\s+${four(t.measured.organic)}`));
      expect(dict).toContain(`output { file ${t.name}.csv; }`);
      for (const l of [t.engine.aqueous, t.engine.organic]) expect(l.reduce((x, y) => x + y, 0)).toBeCloseTo(1, 6);
      expect(t.engine.aqueous[1]!).toBeGreaterThan(t.engine.organic[1]!);
      expect(t.T_K).toBeCloseTo(ENGINE.T_K, 6);
    }
    const dev = (name: string): number => {
      const t = ties.find((x) => x.name === name)!;
      return deviationPercent(partitionOf(t.engine), partitionOf(t.measured));
    };
    // fitted lines within a tenth; the most dilute held-out line carries the largest error
    for (const n of ["b01", "b06", "b12"]) expect(Math.abs(dev(n))).toBeLessThan(10);
    for (const n of ["b01", "b06", "b12", "v09"]) expect(Math.abs(dev("v01"))).toBeGreaterThan(Math.abs(dev(n)));
    // the two dilute measured lines of the case are the two dilute-end rows of the note
    for (const m of MEASUREMENT.diluteEnd) {
      const t = ties.find((x) => Math.abs(x.measured.aqueous[0]! - m.xAq) < 6e-4)!;
      // the note's D against the ratio of the layers the case prints to four decimals: 0.002 apart at most
      expect(Math.abs(partitionOf(t.measured) - m.D)).toBeLessThan(2e-3);
    }
  });
  it("the windows and methods are the records' own, and the example is outside the ethanol-benzene one", () => {
    for (const id of PAIR_IDS) {
      const w = pairWindow(id);
      const rec = read(w.record);
      expect(rec).toMatch(new RegExp(`min\\s+${w.Tmin_K.toFixed(2).replace(/0+$/, "").replace(/\\.$/, "")}`));
      expect(rec).toContain(`"${w.method}"`);
      expect(rec).toContain("model       NRTL;");
    }
    const eb = pairWindow("ethanol-benzene");
    expect(outsideWindowBy(ENGINE.T_K, eb.Tmin_K, eb.Tmax_K)).toBeGreaterThan(40);
    expect(eb.method).toContain("fitParameters(T_bubble)");
    const ew = pairWindow("ethanol-water");
    expect(outsideWindowBy(ENGINE.T_K, ew.Tmin_K, ew.Tmax_K)).toBe(0);
    expect(ew.method).toContain("T_bubble+HE");
    expect(pairWindow("benzene-water").method).toContain("LLE");
    // the page's sentence on Example 4: this record holds a_ij = a_ji = 0
    expect(read(eb.record)).toContain("a_ij = a_ji = 0");
  });
});

describe("fitted-model-limits: the lesson and the page", () => {
  const html = renderToStaticMarkup(
    createElement(MantineProvider, null, createElement(FittedModelLimitsTool)));
  const prose = [FITTED_LIMITS_OPENING,
    ...FITTED_LIMITS_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", s.leadsTo?.body ?? ""]),
    ...FITTED_LIMITS_QUIZ.flatMap((q) => [q.q, q.feedback, ...q.options]),
    ...FITTED_LIMITS_LIMITS.flatMap((l) => [l.title, l.body])].join(" ");

  it("seven sections, numbered in order, each problem pointing at sections that exist", () => {
    expect(FITTED_LIMITS_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const ns = new Set(FITTED_LIMITS_STEPS.map((s) => s.n));
    for (const q of FITTED_LIMITS_QUIZ) {
      for (const s of q.steps) expect(ns.has(s)).toBe(true);
      expect(q.correct).toBeLessThan(q.options.length);
    }
    expect(FITTED_LIMITS_QUIZ.map((q) => q.id)).toEqual(
      ["test-data-not-model", "temperature-slope", "dilute-partition", "data-floor", "ladder-order"]);
    expect(FITTED_LIMITS_LIMITS.some((l) => l.id === "not-a-shipped-case")).toBe(true);
  });
  it("it is a handbook chapter: the opening paragraph, no lead box, no anchor tag, nothing waiting", () => {
    expect(html).toContain("data-handbook-opening");
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("In ten minutes");
    expect(html).not.toContain("data-lesson-anchor-tag");
    expect(html).not.toContain("data-waits-for-prediction");
    expect(html).toContain(">Problems<");
    expect(html).toContain("Validity of fitted activity-coefficient models");
    // the figure stands before the first section of text
    expect(html.indexOf("data-fitted-limits-figure")).toBeGreaterThan(0);
    expect(html.indexOf("data-fitted-limits-figure")).toBeLessThan(html.indexOf('data-handbook-section="fitted-parameters"'));
    // one section per step, titled by it
    for (const s of FITTED_LIMITS_STEPS) expect(html).toContain(`>${s.title}</h4>`);
  });
  it("the tone: no second person, no step numbers, no line numbers in prose", () => {
    expect(prose).not.toMatch(/\byou(r|rs)?\b/i);
    expect(prose).not.toMatch(/\bsteps? \d/i);
    expect(prose).not.toMatch(/\.(cpp|H):\d/);
    expect(prose).not.toMatch(/misconception|by the end of|in ten minutes/i);
  });
  it("seven worked examples, headed Example n, each with its origin; the fit's table is a reference", () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7]) {
      expect(html).toContain(`data-example="${n}"`);
      expect(html).toContain(`>Example ${n}. `);
    }
    expect(html).toMatch(/data-example="7"[^>]*>[\s\S]*?data-origin="reference"/);
    expect(html).toMatch(/data-example="2"[^>]*>[\s\S]*?data-origin="engine"/);
    expect(html).toContain("data-fitted-limits-reference");
    expect(html.match(/data-alpha="/g)?.length).toBe(alphaRows().length);
    expect(html.match(/data-pair="/g)?.length).toBe(PAIR_IDS.length);
    expect(html.match(/data-tieline="/g)?.length).toBe(recordedTieLines().length);
  });
  it("the origins the registry declares are the ones the page draws", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "fitted-model-limits")!;
    const drawn = new Set<string>();
    for (const m of html.matchAll(/data-origin="([^"]+)"/g)) for (const k of m[1]!.split(" ")) drawn.add(k);
    expect([...drawn].sort()).toEqual([...t.origins].sort());
    expect(t.theory).toBe("ch:fitted-model-limits");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{ch:fitted-model-limits}");
  });
  it("it is a chapter of the Mixtures family", () => {
    const fam = familyOf("fitted-model-limits")!;
    expect(fam.id).toBe("mixtures");
    expect(METHOD_FAMILIES.filter((x) => x.id === "mixtures").length).toBe(1);
  });
  it("every engine file the lesson names holds what the lesson says of it", () => {
    const CLAIMS: readonly [string, string, string | RegExp][] = [
      ["NRTL.cpp", "src/thermo/activityCoefficient/NRTL.cpp", "tau_ij = a_ij + b_ij / T and G_ij = exp(-alpha_ij tau_ij)"],
      ["NRTL.cpp", "src/thermo/activityCoefficient/NRTL.cpp", 'dict->found("ternaryTerms")'],
      ["NRTL.cpp", "src/thermo/activityCoefficient/NRTL.cpp", "tau[j*n + i] = a(j,i) + b(j,i)/T + mean/RT;"],
      ["NRTL.cpp", "src/thermo/activityCoefficient/NRTL.cpp", /n G\^E\/RT = sum_i n_i A_i,\s+A_i = S_i \/ D_i/],
      ["NRTL.cpp", "src/thermo/activityCoefficient/NRTL.cpp", /ternary set takes the announced\s+\/\/\s+finite-difference derivatives/],
      ["VleConsistency.cpp", "src/propertyOps/VleConsistency.cpp", /g1 = y1 \* P_Pa \/ \(x1 \* Ps1\);\s*const scalar g2 = y2 \* P_Pa \/ \(x2 \* Ps2\);/],
      ["VleConsistency.cpp", "src/propertyOps/VleConsistency.cpp", "if (x1 <= 0.0 || x1 >= 1.0) continue;"],
      ["VleConsistency.cpp", "src/propertyOps/VleConsistency.cpp", "A      += 0.5 * (f0 + f1) * dx;"],
      ["VleConsistency.cpp", "src/propertyOps/VleConsistency.cpp", "100.0 * std::abs(A) / sumAbs"],
      ["VleConsistency.cpp", "src/propertyOps/VleConsistency.cpp", "J = 150.0 * (Tmax - Tmin) / Tmin;"],
      ["VleConsistency.cpp", "src/propertyOps/VleConsistency.cpp", "std::abs(D - J) < 10.0"],
      ["VleConsistency.cpp", "src/propertyOps/VleConsistency.cpp", "resid = pts[k].x1 * dlnG1 + (1.0 - pts[k].x1) * dlnG2;"],
      ["VleConsistency.cpp", "src/propertyOps/VleConsistency.cpp", "const scalar g1inf = std::exp(pts.front().lnG1);"],
      ["VleConsistency.H", "src/propertyOps/VleConsistency.H", /PEDAGOGICAL CAVEAT[\s\S]*ISOTHERMAL form[\s\S]*Hmix/],
    ];
    for (const [name, path, want] of CLAIMS) {
      expect(prose, `the lesson no longer names ${name}`).toContain(name);
      if (typeof want === "string") expect(read(path), `${name}: ${want}`).toContain(want);
      else expect(read(path), `${name}: ${want}`).toMatch(want);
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
