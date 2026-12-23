// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// C773 (external review 2026-12-18, 2.2, 3.2, 4.4).  Defects each test would have caught:
//  * R below R_min drawn as "infinite stages" with the minimum construction (McCabe) or as "18 stages"
//    (Ponchon): the four regimes now say infeasible / limiting pinch / a count / interrupted;
//  * an interrupted walk reported as a stage count;
//  * the chart opening at R = 2.00 while the text solved R = 1.440;
//  * sliders with no accessible name.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";

vi.mock("plotly.js-cartesian-dist-min", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({ default: () => () => null }));

import { buildMccabe, constantAlphaCurve, defaultSpec, minimumReflux } from "../src/case/mccabeThiele.js";
import { REGIME_INFEASIBLE, REGIME_LIMITING, refluxRegime, regimeSentence } from "../src/case/refluxRegime.js";
import { ponchonRegime, type Staircase } from "../src/case/ponchonSavarit.js";
import { McCabePlot } from "../src/ui/plotting/McCabePlot.js";

const curve = constantAlphaCurve(2.5, 401);
const spec = defaultSpec();                       // x_F 0.5, x_D 0.95, x_B 0.05, q = 1
const rMin = minimumReflux(curve, spec.xF, spec.xD, spec.q).rMin;

describe("McCabe-Thiele: the four regimes", () => {
  it("below the minimum: infeasible, no count", () => {
    const r = buildMccabe(curve, { ...spec, R: 0.1 });
    expect(0.1).toBeLessThan(rMin);
    expect(r.regime).toBe("infeasible");
    expect(r.nStages).toBe(Infinity);
    expect(regimeSentence(r.regime, r.stepsDrawn)).toBe("Specified separation infeasible at this reflux ratio.");
  });
  it("at the minimum within the resolution: limiting pinch", () => {
    for (const R of [rMin, rMin - 5e-4, rMin + 1e-7]) {
      const r = buildMccabe(curve, { ...spec, R });
      expect(r.regime).toBe("limiting");
    }
    expect(REGIME_LIMITING).toBe("Limiting pinch. The number of equilibrium stages tends to infinity.");
  });
  it("above the minimum: a count that reaches the bottoms composition", () => {
    const r = buildMccabe(curve, { ...spec, R: 1.5 * rMin });
    expect(r.regime).toBe("finite");
    expect(Number.isFinite(r.nStages)).toBe(true);
    expect(regimeSentence("finite", r.stepsDrawn, undefined, r.nStages)).toBe(`${r.nStages} equilibrium stages.`);
  });
  it("a walk that hits the step cap is interrupted: steps drawn, count undetermined, never a count", () => {
    const flat = constantAlphaCurve(1.02, 401);
    const s = { ...spec, xD: 0.999, xW: 0.001, xF: 0.5 };
    const rm = minimumReflux(flat, s.xF, s.xD, s.q).rMin;
    const r = buildMccabe(flat, { ...s, R: 3 * rm });
    expect(r.regime).toBe("interrupted");
    expect(r.nStages).toBe(Infinity);
    expect(r.stepsDrawn).toBeGreaterThanOrEqual(400);
    const t = regimeSentence(r.regime, r.stepsDrawn, "limit");
    expect(t).toContain(`after ${r.stepsDrawn} steps`);
    expect(t).toContain("undetermined");
  });
  it("the resolution is relative to R_min and one convention for both methods", () => {
    expect(refluxRegime(0.5, 1.0)).toBe("infeasible");
    expect(refluxRegime(1.0005, 1.0)).toBe("limiting");
    expect(refluxRegime(1.5, 1.0)).toBe("above");
  });
});

describe("Ponchon-Savarit: the same four regimes, and a walk that did not complete is no count", () => {
  const st = (n: number, status: Staircase["status"]): Staircase => ({
    stages: Array.from({ length: n }, (_, i) => ({ n: i + 1, x: 0.5, y: 0.5, h: 0, H: 0, T: 350, section: "rectifying", LoverV: null })),
    status, feedStage: null,
  });
  it("R 0.30 against a minimum of 0.856, whose walk stopped after 18 steps: infeasible, not '18 stages'", () => {
    const r = ponchonRegime(st(18, "pinch"), 0.30, 0.856);
    expect(r.regime).toBe("infeasible");
    expect(r.sentence).toBe(REGIME_INFEASIBLE);
    expect(r.count).toBeNull();
    expect(r.sentence).not.toMatch(/18/);
  });
  it("at the minimum: limiting pinch", () => {
    const r = ponchonRegime(st(30, "pinch"), 0.8565, 0.856);
    expect(r.regime).toBe("limiting");
    expect(r.sentence).toBe(REGIME_LIMITING);
  });
  it("above the minimum and complete: the count; incomplete: interrupted with the reason and the steps", () => {
    const ok = ponchonRegime(st(9, "complete"), 2, 0.856);
    expect(ok.regime).toBe("finite"); expect(ok.count).toBe(9);
    for (const [status, why] of [["limit", "step limit"], ["pinch", "met a tie line"], ["gap", "withheld"]] as const) {
      const r = ponchonRegime(st(7, status), 2, 0.856);
      expect(r.regime).toBe("interrupted");
      expect(r.count).toBeNull();
      expect(r.sentence).toContain(why);
      expect(r.sentence).toContain("after 7 steps");
      expect(r.sentence).toContain("undetermined");
    }
  });
});

const draw = (el: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, el));
const CSV = ["x[a],T_bubble,y_eq_a,liquid_stable"].concat(
  curve.pts.filter((_, i) => i % 4 === 0).map((p) => `${p.x},350,${p.y},1`)).join("\n");

describe("the McCabe figure: worked example, regime banners, accessible sliders", () => {
  it("opens on the worked example (R = 1.3 R_min) and says so", () => {
    const h = draw(createElement(McCabePlot, { csv: CSV, compA: "a", compB: "b", P: 101325, workedExample: { multiple: 1.3 } }));
    expect(h).toContain('data-worked-example="current"');
    expect(h).toContain("Worked example");
    expect(h).toContain("R / R<sub>min</sub>");
    expect(h).toContain("1.30");
    expect(h).not.toContain("reset-worked-example");
  });

  it("in a page the figure keeps a height of its own, so the controls cannot be drawn over it", () => {
    //  Seen 2026-12-21: a page box of 520 px held the figure AND the controls; the sliders lay over the
    //  axis title and the legend.  The page box has no fixed height and the figure does not shrink.
    const h = draw(createElement(McCabePlot, { csv: CSV, compA: "a", compB: "b", P: 101325, allowWide: true }));
    const fig = h.match(/<div[^>]*data-mccabe-figure=""[^>]*>/)![0];
    expect(fig).toMatch(/flex:0 0 auto/);
    expect(fig).toMatch(/height:\d+px/);
  });
  it("without a worked example the old opening (R = 2.00) is unchanged", () => {
    const h = draw(createElement(McCabePlot, { csv: CSV, compA: "a", compB: "b", P: 101325 }));
    expect(h).not.toContain("data-worked-example");
    expect(h).toContain("2.00");
  });
  it("the sliders have accessible names with the quantity and unit", () => {
    const h = draw(createElement(McCabePlot, { csv: CSV, compA: "a", compB: "b", P: 101325 }));
    for (const n of ["Reflux ratio R, mol of reflux per mol of distillate (mol/mol)",
      "Feed quality q, moles of saturated liquid formed per mole of feed (mol/mol)",
      "Distillate composition x_D, mole fraction of a (mol/mol)",
      "Bottoms composition x_B, mole fraction of a (mol/mol)",
      "Feed composition x_F, mole fraction of a (mol/mol)"]) expect(h).toContain(`aria-label="${n}"`);
  });
});
