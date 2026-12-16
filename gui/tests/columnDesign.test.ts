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
  column-design (C501): the numbers on the page held to the recorded engine
  run, the page's own arithmetic held to hand calculations written IN this
  file, and the engine claims of the lesson held to the lines they cite.

  THE HAND CALCULATIONS.
    lever rule, z = 0.30, x_D = 0.85, x_B = 0.01:
        D/F = (0.30 - 0.01)/(0.85 - 0.01) = 0.29/0.84 = 0.345238
    capital-recovery factor, i = 0.10, n = 15 y:
        1.1^15 = 4.177248;  f_c = 0.1 x 4.177248/3.177248 = 0.131474
    annual cost of a point with C_inst = 500 000 EUR, Q_reb = 1000 kW,
    p_E = 0.05 EUR/kWh, cooling 2 EUR/h, f_c = 0.13, 8000 h/yr:
        capital 65 000 + energy 1000 x 8000 x 0.05 = 400 000 + cooling 16 000
        = 481 000 EUR/yr
    tower height, 59 trays at 0.50 m with end spaces 1.2 m and 1.5 m:
        58 x 0.50 + 1.2 + 1.5 = 31.7 m
    top vapour, R = 2, D = 30 kmol/h: (2 + 1) x 30 = 90 kmol/h
    tower cross-section, D_c = 2 m: pi x 4/4 = 3.141593 m2
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/ui/plotting/plotly.js", () => ({
  Plot: () => null,
  PLOT_COLORS: { series: ["#26c6da", "#ffb74d"] },
  PLOT_CONFIG: {},
  darkLayout: { font: {}, xaxis: {}, yaxis: {}, legend: {}, margin: {} },
}));

import {
  HOURS_PER_YEAR, RECORD, annualCost, capitalRecovery, costOptimum,
  designCurve, distillateReachable, leverD, limitGap, systemRecord,
  type DesignPoint, type SystemId,
} from "../src/case/columnDesign.js";
import {
  COLUMN_DESIGN_LIMITS, COLUMN_DESIGN_OPENING, COLUMN_DESIGN_QUIZ, COLUMN_DESIGN_STEPS,
} from "../src/ui/methods/columnDesignLesson.js";
import {
  ColumnDesignTool, DISENGAGEMENT_M, RECORD_CASE, RECORD_COMMIT, SUMP_M, TRAY_SPACING_M,
  capitalMinimum, marginalRows, topVapour, towerArea, towerHeight,
} from "../src/ui/methods/ColumnDesignTool.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const REPO = new URL("../../", import.meta.url);
const read = (rel: string): string => readFileSync(new URL(rel, REPO), "utf-8");
const near = (a: number, b: number, rel: number, what = ""): void => {
  const err = Math.abs(a - b) / Math.max(Math.abs(b), 1e-300);
  expect(err, `${what}: ${a} vs ${b}`).toBeLessThan(rel);
};
const SYSTEMS: SystemId[] = ["ew", "bt"];

describe("the recorded run is one run of the shipped case's procedure", () => {
  for (const id of SYSTEMS) {
    const rec = systemRecord(id);
    const pts = designCurve(id);
    it(`${id}: every converged point is ON the fixed specification`, () => {
      expect(pts.length).toBeGreaterThanOrEqual(8);
      for (const p of pts) {
        near(p.xD, rec.spec.xD, 1e-4, `${id} N=${p.N} x_D`);
        near(p.xB, rec.spec.xB, 1e-4, `${id} N=${p.N} x_B`);
      }
    });
    it(`${id}: the reflux falls with the stage count towards a floor`, () => {
      for (let i = 1; i < pts.length; ++i) expect(pts[i]!.R).toBeLessThan(pts[i - 1]!.R);
      const n = pts.length;
      const last = pts[n - 1]!.R, before = pts[n - 2]!.R;
      expect((before - last) / last, "flattening at the largest N").toBeLessThan(0.05);
    });
    it(`${id}: N_min is at or below every recorded N and the reflux diverges towards it`, () => {
      expect(rec.nMin).not.toBeNull();
      expect(rec.nMin!).toBeLessThanOrEqual(pts[0]!.N);
      expect(pts[0]!.R).toBeGreaterThan(2 * pts[pts.length - 1]!.R);
    });
    it(`${id}: the shortcut record carries its limits and a Gilliland curve`, () => {
      const s = rec.shortcut;
      expect(s.Nmin).toBeGreaterThan(0);
      expect(s.Rmin).toBeGreaterThan(0);
      expect(s.alpha).toBeGreaterThan(1);
      expect(s.curve.length).toBeGreaterThanOrEqual(10);
      for (let i = 1; i < s.curve.length; ++i)
        expect(s.curve[i]!.N, "Gilliland falls with R").toBeLessThan(s.curve[i - 1]!.N);
    });
    it(`${id}: the recorded duty, diameter and cost are the engine's, positive and consistent`, () => {
      for (const p of pts) {
        expect(p.Qreb_kW).toBeGreaterThan(0);
        expect(p.diameter_m).toBeGreaterThan(0.2);
        const c = p.capex_EUR;
        near(c.total, c.condenser + c.reboiler + c.shell + c.trays + c.refluxDrum, 1e-9, "total");
        near(p.reboilerUtility.EUR_per_h, p.reboilerUtility.EUR_per_kWh * p.Qreb_kW, 1e-6, "steam bill");
      }
    });
  }
  it("the control: the shortcut is closer to the rigorous column on the ideal mixture than on the real one", () => {
    const ew = limitGap("ew")!, bt = limitGap("bt")!;
    expect(bt.rRatio).toBeLessThan(ew.rRatio);
    expect(bt.nRatio).toBeLessThan(ew.nRatio);
    expect(bt.rRatio, "control within 25 %").toBeLessThan(1.25);
    expect(ew.rRatio, "the real mixture is clearly off").toBeGreaterThan(1.5);
  });
  it("the shortcut's error grows as the distillate is asked closer to the azeotrope", () => {
    const rows = RECORD.specs.rows.filter((r) => r.rigorousR_atNbig && r.fugRmin);
    expect(rows.length).toBeGreaterThanOrEqual(3);
    const ratio = rows.map((r) => r.rigorousR_atNbig! / r.fugRmin!);
    expect(ratio[ratio.length - 1]!).toBeGreaterThan(ratio[0]!);
  });
  it("the azeotrope the page draws is read on the engine's scan, and the control has none", () => {
    const az = systemRecord("ew").txy!.azeotropeX;
    expect(az).not.toBeNull();
    expect(az!).toBeGreaterThan(0.85);
    expect(az!).toBeLessThan(0.93);
    expect(systemRecord("bt").txy!.azeotropeX).toBeNull();
  });
});

describe("the page's own arithmetic, against hand calculations", () => {
  it("lever rule: D/F = 0.29/0.84", () => {
    near(leverD(0.30, 0.85, 0.01), 0.29 / 0.84, 1e-12);
    expect(Number.isNaN(leverD(0.3, 0.5, 0.5))).toBe(true);
  });
  it("capital recovery: i = 0.10, n = 15 gives 0.131474", () => {
    near(capitalRecovery(0.10, 15), 0.131474, 1e-5);
    near(capitalRecovery(0, 10), 0.1, 1e-12);
  });
  it("annual cost of a made-up point: 481 000 EUR/yr", () => {
    const p = {
      N: 20, R: 2, Qreb_kW: 1000, capex_EUR: { total: 500000 },
      condenserUtility: { EUR_per_h: 2 },
    } as unknown as DesignPoint;
    const c = annualCost(p, { energyPrice: 0.05, capitalCharge: 0.13 });
    near(c.capital, 65000, 1e-12);
    near(c.energy, 1000 * HOURS_PER_YEAR * 0.05, 1e-12);
    near(c.total, 481000, 1e-12);
  });
  it("a dearer heat price moves the optimum to more stages and less reflux (recorded points)", () => {
    for (const id of SYSTEMS) {
      const cheap = costOptimum(id, { energyPrice: 0.01, capitalCharge: 0.13 })!;
      const dear = costOptimum(id, { energyPrice: 0.20, capitalCharge: 0.13 })!;
      expect(dear.N, id).toBeGreaterThan(cheap.N);
      expect(dear.R, id).toBeLessThan(cheap.R);
    }
  });
  it("the cost curve has an interior minimum at the engine's own price", () => {
    for (const id of SYSTEMS) {
      const pts = designCurve(id);
      const o = costOptimum(id, { energyPrice: pts[0]!.reboilerUtility.EUR_per_kWh, capitalCharge: 0.13 })!;
      expect(o.N, id).toBeGreaterThan(pts[0]!.N);
      expect(o.N, id).toBeLessThan(pts[pts.length - 1]!.N);
    }
  });
  it("the page lets a distillate past the azeotrope be named, and calls it unreachable", () => {
    expect(distillateReachable("ew", 0.85)).toBe(true);
    expect(distillateReachable("ew", 0.95)).toBe(false);
    expect(distillateReachable("bt", 0.99)).toBe(true);
  });
  it("tower height, top vapour and cross-section: the hand calculations", () => {
    near(towerHeight(59, 0.50, 1.2, 1.5), 31.7, 1e-12);
    near(towerHeight(1, 0.50, 1.2, 1.5), 2.7, 1e-12);
    near(topVapour({ R: 2, D_kmolh: 30 } as DesignPoint), 90, 1e-12);
    near(towerArea({ diameter_m: 2 } as DesignPoint), 3.141593, 1e-6);
  });
  it("the declared values the height example uses are the case's and the engine's", () => {
    const d = "tutorials/steady/distillation/column21_design_curve_ethanol_water/";
    expect(RECORD_CASE).toBe("steady/distillation/column21_design_curve_ethanol_water");
    expect(read(d + "system/flowsheetDict")).toMatch(new RegExp(`traySpacing\\s+${TRAY_SPACING_M.toFixed(2)};`));
    const post = read(d + "system/postDict");
    expect(post).toMatch(new RegExp(`traySpacing\\s+${TRAY_SPACING_M.toFixed(2)};`));
    expect(post, "the case leaves the two end spaces to the engine").not.toMatch(/^\s*(disengagementHeight|sumpHeight)\s+[\d.]/m);
    const dd = read("src/postProcessing/sizing/DesignDefaults.cpp");
    expect(dd).toContain(`"disengagementHeight", ${DISENGAGEMENT_M}, "m"`);
    expect(dd).toContain(`"sumpHeight", ${SUMP_M}, "m"`);
    expect(RECORD_COMMIT).toMatch(/^[0-9a-f]{10}$/);
  });
  it("the trays of the record are equilibrium trays: nTrays = N - 1 at every point", () => {
    for (const id of SYSTEMS) for (const p of designCurve(id)) expect(p.nTrays, `${id} N=${p.N}`).toBe(p.N - 1);
  });
  it("the cross-section follows the top vapour along the curve (within a quarter)", () => {
    for (const id of SYSTEMS) {
      const r = designCurve(id).map((p) => towerArea(p) / topVapour(p));
      expect(Math.max(...r) / Math.min(...r), id).toBeLessThan(1.25);
    }
  });
  it("what sets the optimum: utilities dominate, the installed cost has its own minimum at a higher reflux, and the margins cross at the optimum", () => {
    for (const id of SYSTEMS) {
      const pts = designCurve(id);
      const k = { energyPrice: pts[0]!.reboilerUtility.EUR_per_kWh, capitalCharge: 0.13 };
      const o = costOptimum(id, k)!;
      for (const p of pts) {
        const c = annualCost(p, k);
        expect(c.energy + c.cooling, `${id} N=${p.N}: utilities several times the capital charge`).toBeGreaterThan(3 * c.capital);
      }
      const cm = capitalMinimum(id);
      expect(cm.N, id).toBeLessThan(o.N);
      expect(cm.N, id).toBeGreaterThan(pts[0]!.N);
      const last = pts[pts.length - 1]!;
      expect(cm.R / last.R, `${id}: least installed cost moderately above the lowest reflux`).toBeGreaterThan(1.1);
      expect(cm.R / last.R, id).toBeLessThan(1.5);
      expect(o.R / last.R, `${id}: the optimum within a few percent of the lowest recorded reflux`).toBeLessThan(1.05);
      for (const m of marginalRows(id, k)) {
        if (m.to <= o.N) expect(m.savedPerStage, `${id} ${m.from}->${m.to} pays`).toBeGreaterThan(m.capitalPerStage);
        else expect(m.savedPerStage, `${id} ${m.from}->${m.to} costs`).toBeLessThan(m.capitalPerStage);
      }
      // the ideal pair's curve has reached its limit; ethanol/water's is still falling at the largest N
      const before = pts[pts.length - 2]!;
      if (id === "bt") expect((before.R - last.R) / last.R).toBeLessThan(1e-3);
      else expect((before.R - last.R) / last.R).toBeGreaterThan(1e-2);
    }
  });
  it("columnDesign.ts has no physics: no logarithm, exponential or root", () => {
    const src = read("gui/src/case/columnDesign.ts").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(src).not.toMatch(/Math\.(log|exp|sqrt|log10)/);
    expect((src.match(/Math\.pow/g) ?? []).length, "(1+i)^n is the only power").toBe(1);
  });
});

describe("what the rendered page prints is the recorded run's number", () => {
  const html = renderToStaticMarkup(
    createElement(MantineProvider, null, createElement(ColumnDesignTool)));
  const text = html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'");
  it("opens on ethanol/water and draws the four figures", () => {
    for (const n of [1, 2, 3, 4]) expect(html).toContain(`data-column-design-card="${n}"`);
    expect(text).toContain("ethanol / water (non-ideal)");
  });
  it("prints every recorded reflux of the curve to four decimals, in a row of its N", () => {
    for (const p of designCurve("ew"))
      expect(text, `N=${p.N}`).toContain(p.R.toFixed(4));
  });
  it("prints N_min, the floor reflux and the azeotrope as recorded", () => {
    const ew = systemRecord("ew");
    const pts = designCurve("ew");
    expect(text).toContain(`N_min: ${ew.nMin} stages`);
    expect(text).toContain(`R at N = ${pts[pts.length - 1]!.N}: ${pts[pts.length - 1]!.R.toFixed(3)}`);
    expect(text).toContain(`azeotrope at x = ${ew.txy!.azeotropeX!.toFixed(3)}`);
  });
  it("prints the shortcut's limits for both mixtures and the two ratios", () => {
    for (const id of SYSTEMS) {
      const g = limitGap(id)!;
      expect(text).toContain(g.fugRmin.toFixed(3));
      expect(text).toContain(g.rRatio.toFixed(2));
      expect(text).toContain(g.nRatio.toFixed(2));
    }
  });
  it("prints the purity table row of every recorded specification", () => {
    for (const r of RECORD.specs.rows.filter((q) => q.rigorousR_atNbig !== null)) {
      expect(text).toContain(r.xD.toFixed(2));
      expect(text).toContain(r.rigorousR_atNbig!.toFixed(3));
      expect(text).toContain((r.rigorousR_atNbig! / r.fugRmin!).toFixed(2));
    }
  });
  it("is a handbook chapter: opening, figure first, one section per quantity, problems, limits", () => {
    expect(html).toContain("data-handbook-opening");
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("data-waits-for-prediction");
    expect(html).not.toContain("data-lesson-anchor-tag");
    const ids = ["feasible-products", "reflux-and-stages", "shortcut-limits", "column-pressure",
      "trays-or-packing", "column-diameter", "tray-efficiency", "column-height", "installed-cost",
      "annual-cost"];
    let last = html.indexOf("data-handbook-opening");
    for (const id of ids) {
      const at = html.indexOf(`data-handbook-section="${id}"`);
      expect(at, id).toBeGreaterThan(last);
      last = at;
    }
    expect(html.indexOf('data-lesson-section="check"')).toBeGreaterThan(last);
    expect(html.indexOf('data-lesson-section="limits"')).toBeGreaterThan(html.indexOf('data-lesson-section="check"'));
    // every section is titled by its step, and the title is drawn once as the section's heading
    for (const st of COLUMN_DESIGN_STEPS) expect(text, st.title).toContain(st.title);
    // the figure and its control stand before the first section's text
    const at = (t: string): number => html.indexOf(t);
    expect(at('data-column-design-card="1"')).toBeGreaterThan(at('data-handbook-section="feasible-products"'));
    expect(at('data-column-design-card="1"')).toBeLessThan(at("A simple column takes one feed"));
    expect(at('data-column-design-card="2"')).toBeLessThan(at('data-column-design-card="3"'));
    expect(at('data-column-design-card="3"')).toBeLessThan(at('data-column-design-card="4"'));
  });
  it("carries nine worked examples, in order, each headed Example N.", () => {
    let last = -1;
    for (let n = 1; n <= 9; ++n) {
      const at = html.indexOf(`data-example="${n}"`);
      expect(at, `example ${n}`).toBeGreaterThan(last);
      expect(text).toContain(`Example ${n}. `);
      last = at;
    }
    expect(html).not.toContain('data-example="10"');
  });
  it("every heading's chapter key is its whole title (80 characters)", () => {
    const heads = [...html.matchAll(/<h[45][^>]*>(.*?)<\/h[45]>/g)].map((m) => m[1]!.replace(/<[^>]+>/g, ""));
    expect(heads.length).toBeGreaterThan(15);
    for (const h of heads) expect(chapterSlug(h).length, h).toBeLessThan(80);
  });
  it("the opening's worked number is the lever rule and the shortcut's error, as recorded", () => {
    const open = html.slice(html.indexOf("data-handbook-opening"), html.indexOf("data-handbook-section"))
      .replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
    expect(open).toContain(COLUMN_DESIGN_OPENING.slice(0, 40));
    expect(open).toContain(`D/F = ${(0.29 / 0.84).toFixed(3)}`);
    expect(open).toContain(`factor of ${limitGap("ew")!.rRatio.toFixed(2)}`);
  });
  it("speaks in the third person: no coaching words in what the page draws", () => {
    const body = text.slice(0, text.indexOf("Problems"));
    expect(body).not.toMatch(/\b(you|your|you'll|let's|we)\b/i);
    expect(body).not.toMatch(/Try it|In ten minutes|predict/i);
  });
  it("prints the optimum's reflux against the lowest recorded reflux (the textbook 1.05 to 1.5 check)", () => {
    const pts = designCurve("ew");
    const price = Number(pts[0]!.reboilerUtility.EUR_per_kWh.toFixed(3));
    const o = costOptimum("ew", { energyPrice: price, capitalCharge: Number(capitalRecovery(0.10, 15).toFixed(2)) })!;
    expect(text.replace(/\s+/g, " ")).toContain(`R at that N is ${(o.R / pts[pts.length - 1]!.R).toFixed(2)} times the lowest recorded reflux`);
  });
  it("names the recorded run and the command that reproduces it", () => {
    expect(text).toContain("Recorded run");
    expect(text).toContain("bin/curate/c501_column_design_table.py");
    expect(text).toContain("column21_design_curve_ethanol_water");
  });
  it("the stage count of least annual cost printed is the optimum of the cost arithmetic", () => {
    const pts = designCurve("ew");
    const price = Number(pts[0]!.reboilerUtility.EUR_per_kWh.toFixed(3));
    const o = costOptimum("ew", { energyPrice: price, capitalCharge: Number(capitalRecovery(0.10, 15).toFixed(2)) })!;
    expect(text).toContain(`least annual cost at N = ${o.N}`);
  });
  it("prints the sizing examples from the record: diameter, trays, height, the five costs", () => {
    const pts = designCurve("ew");
    for (const p of pts) {
      expect(text, `diameter N=${p.N}`).toContain(p.diameter_m.toFixed(3));
      expect(text, `area N=${p.N}`).toContain(towerArea(p).toFixed(3));
      expect(text, `vapour N=${p.N}`).toContain(topVapour(p).toFixed(1));
    }
    const last = pts[pts.length - 1]!;
    expect(text).toContain(towerHeight(last.nTrays, TRAY_SPACING_M, DISENGAGEMENT_M, SUMP_M).toFixed(1));
    expect(text).toContain(`trays = N − 1 at each of the ${pts.length} recorded points`);
    const cm = capitalMinimum("ew");
    expect(text).toContain(`least installed cost at N = ${cm.N}`);
    expect(text).toContain((cm.capex_EUR.total / 1000).toFixed(0));
  });
});

describe("the lesson", () => {
  it("is registered, live and declares the four origins it draws", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "column-design")!;
    expect(t.status).toBe("live");
    expect([...t.origins].sort()).toEqual(["assumption", "engine", "page", "reference"]);
    expect(t.theory).toBe("ch:column-design");
  });
  it("has ten sections, eight limits titled by a noun phrase and problems that name their sections", () => {
    expect(COLUMN_DESIGN_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(COLUMN_DESIGN_LIMITS.length).toBe(8);
    expect(COLUMN_DESIGN_LIMITS.map((l) => l.id)).toEqual(["recorded-run", "two-mixtures", "constant-overflow",
      "feed-placement", "cost-model", "pinch-minimum-reflux", "trays-not-packing", "optimum-reflux-rule"]);
    for (const l of COLUMN_DESIGN_LIMITS) expect(l.title, l.id).not.toMatch(/[.,:]|\b(is|are|not|no)\b/);
    expect(COLUMN_DESIGN_QUIZ.map((q) => q.id)).toEqual(["beyond-azeotrope", "on-spec", "asymptotes",
      "cost-shape", "dear-energy", "control"]);
    for (const q of COLUMN_DESIGN_QUIZ) expect(q.feedback, q.id).not.toMatch(/\(step \d+\)/);
    for (const q of COLUMN_DESIGN_QUIZ) for (const n of q.steps)
      expect(COLUMN_DESIGN_STEPS.some((s) => s.n === n)).toBe(true);
  });
  it("links its first step to the residue curve page, where ternary feasibility lives", () => {
    expect(COLUMN_DESIGN_STEPS[0]!.leadsTo?.tool).toBe("residue-curves");
    const ts = read("gui/src/ui/methods/residueCurvesLesson.ts");
    expect(ts).toContain(COLUMN_DESIGN_STEPS[0]!.leadsTo!.stepTitle);
  });
  it("quotes no number of the recorded run in its prose", () => {
    const prose = [...COLUMN_DESIGN_STEPS.flatMap((s) => [s.body, s.note ?? ""]),
      ...COLUMN_DESIGN_LIMITS.map((l) => l.body)].join("\n")
      .replace(/[A-Za-z]+\.(?:cpp|H)\b/g, "")
      // the textbook ranges of the optimum reflux are a CITED rule of thumb (Seader
      // 2016 section 7.3.7, read in ~/Choupo-Literature; Towler and Sinnott 2008),
      // not a number of the recorded run
      .replace(/section 7\.3\.7/g, "")
      .replace(/\b(1\.05|1\.5|1\.2|1\.25)\b/g, "");
    expect(prose).not.toMatch(/\b\d+\.\d+\b/);
  });
  it("uses no dash made of hyphens in its own prose", () => {
    const prose = [...COLUMN_DESIGN_STEPS.flatMap((s) => [s.body, s.note ?? ""]),
      ...COLUMN_DESIGN_LIMITS.map((l) => l.body)].join("\n");
    expect(prose).not.toContain(" -- ");
  });
  it("holds every engine file the prose names to the text the chapter claims of it", () => {
    const all = [...COLUMN_DESIGN_STEPS.flatMap((s) => [s.body, s.note ?? ""]),
      ...COLUMN_DESIGN_LIMITS.map((l) => l.body)].join("\n");
    expect(all, "no line numbers in prose").not.toMatch(/\.(?:cpp|H):\d/);
    const cited = new Set([...all.matchAll(/\b([A-Za-z]+\.(?:cpp|H))\b/g)].map((m) => m[1]!));
    for (const split of ["ColumnInternal.H", "ColumnSpec.cpp", "ColumnPublish.cpp"]) if (cited.has("DistillationColumn.cpp")) cited.add(split);
    const D = "src/unitOperations/distillation/";
    const CLAIMS: Record<string, { file: string; has: (string | RegExp)[] }> = {
      "DesignSpec.cpp": { file: "src/outerDriver/DesignSpec.cpp", has: ["solver::newtonND(residual, x0, opts)"] },
      //  The column was split by concern (C566); the chapter names DistillationColumn.cpp for all of it.
      "ColumnInternal.H": { file: D + "ColumnInternal.H", has: [
        /kpis\["x_D_LK"\]\s*= xD\[lk\];\s*kpis\["x_B_HK"\]\s*= xB\[1 - lk\];/,
      ] },
      "ColumnSpec.cpp": { file: D + "ColumnSpec.cpp", has: [
        'lookupScalarOrDefault("murphreeEfficiency", 1.0)',
      ] },
      //  Murphree inside the stage equations, the reboiler left an equilibrium stage, one E per tray (C734 S2)
      //  (the chapter's "DistillationColumn.cpp" is the group; the Murphree map moved to ColumnMurphreeJacobian.cpp)
      "DistillationColumn.cpp": { file: D + "ColumnMurphreeJacobian.cpp", has: [
        "y[j][i] = y[j+1][i] + E[j] * (y[j][i] - y[j+1][i]);",
        "for (std::size_t j = Ns - 1; j-- > jTop; )",
      ] },
      "ColumnPublish.cpp": { file: D + "ColumnPublish.cpp", has: [
        'kpis_["Q_reboiler_kW"]',
      ] },
      "ShortcutColumn.cpp": { file: D + "ShortcutColumn.cpp", has: [
        "alpha[i] = K[i] / Khk;",
        "std::log((rLK / (1.0 - rLK)) * ((1.0 - rHK) / rHK))",
        "Gilliland (Molokanov)",
        "(1.0 + 54.4 * X) / (11.0 + 117.2 * X)",
        "constant alpha (feed bubble pt)",
      ] },
      "TrayHydraulics.H": { file: D + "TrayHydraulics.H", has: [
        "u_flood = C_SB . (sigma/20)^0.2 . sqrt( (rho_L - rho_V) / rho_V )",
        "C_SB = 0.0105 + 8.127e-4 . TS^0.755 . exp(-1.463 . F_LV^0.842)",
        "on the NET area (tower area less one downcomer)",
        "deliberately not done here",
      ] },
      "TrayEfficiency.H": { file: D + "TrayEfficiency.H", has: ["efficiency { model AIChE | ChanFair | SyedaChuang; }"] },
      "PackingRecord.H": { file: D + "PackingRecord.H", has: ["A PACKING IS AN ASSET RECORD"] },
      "PackedAbsorber.H": { file: "src/unitOperations/separation/packed/PackedAbsorber.H", has: [
        "The packed gas-liquid contactor", "The\n    hardware is the `packing {}` block"] },
      "MinimumReflux.H": { file: D + "MinimumReflux.H", has: [
        "MINIMUM REFLUX BY THE BOUNDARY VALUE METHOD", "constant molar overflow (CMO)"] },
      "ColumnSize.cpp": { file: "src/postProcessing/sizing/ColumnSize.cpp", has: [
        "const scalar H = (nTrays > 1 ? scalar(nTrays - 1) * traySpacing : 0.0)",
        "+ disengage + sump;",
        'trays.equipmentType = "sieveTrays";',
        "t_wall ASME thin-wall",
      ] },
      "Turton.cpp": { file: "src/postProcessing/costing/Turton.cpp", has: [
        "const scalar C_BM       = Cp_target * (c.B1 + c.B2 * F_M * F_P);",
        "const scalar C_BM     = Cp * F_BM * F_q;",
        "F_q         = 1                                              if N >= 20",
      ] },
      "CostingModel.H": { file: "src/postProcessing/costing/CostingModel.H", has: [
        "inline constexpr scalar contingencyAndFee = 1.18;"] },
    };
    for (const c of cited) expect(CLAIMS[c], `uncovered file ${c}`).toBeDefined();
    for (const [name, { file, has }] of Object.entries(CLAIMS)) {
      expect(cited.has(name), `${name} is no longer named in the prose`).toBe(true);
      const src = read(file);
      for (const want of has) {
        if (typeof want === "string") expect(src.includes(want), `${name}: ${want}`).toBe(true);
        else expect(src, name).toMatch(want);
      }
    }
    // the sizer sizes trays only, and the engine's design-mode diameter is the widest tray's
    expect(read("src/postProcessing/sizing/ColumnSize.cpp")).not.toMatch(/packing/i);
    const th = read(D + "TrayHydraulics.cpp");
    expect(th).toContain("const scalar Anet = Qv / (geo.floodFraction * s.uFlood);");
    expect(th).toContain("const scalar At   = Anet / (1.0 - geo.downcomerFrac);");
    expect(th).toContain("res.diameter = std::max(res.diameter, s.diameterRequired);");
    expect(read("src/propertyOps/PropertyOperation.cpp")).toContain('reg("minimumReflux"');
  });
  it("the case the page names exists with its designSpec and its two targets", () => {
    const d = "tutorials/steady/distillation/column21_design_curve_ethanol_water/";
    const outer = read(d + "system/outerDict");
    expect(outer).toContain("type         designSpec;");
    expect(outer).toContain("column.x_D_LK");
    expect(outer).toContain("column.x_B_HK");
    expect(read(d + "system/flowsheetDict")).toContain("model       simultaneous;");
  });
});
