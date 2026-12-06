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
  lubScaleupPage -- the chapter "Scale-up of a fixed-bed adsorber by the
  length of unused bed", DRAWN with a run in hand.

  The engine is not run here.  `useMethodRun` is replaced by a stand-in that
  returns a SYNTHETIC fixed-bed result for whatever overrides the page asks
  for: an erf front of fixed width in time whose stoichiometric time is
  (L/u) R_f for the L the page wrote, with the KPIs the unit publishes.  A
  front of fixed width is a constant pattern by construction, so the two beds
  of Example 5 must show the same length of unused bed; that is the check of
  the page's plumbing (the second run, its overrides, its reading), not of
  any physics.  Everything else (methodCase, the witness, the readers) is the
  real module.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/ui/plotting/plotly.js", () => ({
  Plot: () => null,
  PLOT_COLORS: {
    background: "#1f1f1f", grid: "#3b3b3b", axis: "#828282", text: "#c9c9c9",
    accent: "#26c6da", accent2: "#80deea", warm: "#ffb74d", warm2: "#ff8a65",
    series: ["#26c6da", "#ffb74d"],
  },
  PLOT_CONFIG: {},
  darkLayout: { font: {}, xaxis: {}, yaxis: {}, legend: {} },
}));

vi.mock("../src/case/methodRun.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/case/methodRun.js")>();
  const U = 0.05, RF = 304, SIGMA = 60, C_IN = 6.05, Z05 = 1.6448536269514722;
  const erf = (x: number): number => {
    const s = x < 0 ? -1 : 1, a = Math.abs(x), t = 1 / (1 + 0.3275911 * a);
    return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t
      - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a));
  };
  const synthetic = (overrides: readonly { key?: string; value?: number }[]) => {
    const L = overrides.find((o) => o.key === "L")?.value ?? 0.5;
    const tSt = (L / U) * RF;
    const t: number[] = [], c: number[] = [];
    for (let x = 0; x <= tSt + 1200; x += 100) {
      t.push(x);
      c.push(C_IN * 0.5 * (1 + erf((x - tSt) / (SIGMA * Math.SQRT2))));
    }
    return {
      trajectory: { t, vars: { "bed.c_out_CO2": c } },
      kpis: { bed: {
        t_stoichiometric_CO2: tSt, retention_factor_CO2: RF,
        t_breakthrough_5pct_CO2: tSt - SIGMA * Z05, t_50_CO2: tSt,
        t_breakthrough_95pct_CO2: tSt + SIGMA * Z05, integral_anchor_CO2: tSt,
        c_out_over_cin_final_CO2: c[c.length - 1]! / C_IN, qbar_CO2_final: 2.87,
      } },
    };
  };
  return {
    ...actual,
    useMethodRun: (witness: string | null, overrides: readonly { key?: string; value?: number }[]) =>
      (witness === null
        ? { result: null, err: null, busy: false, log: null }
        : { result: synthetic(overrides), err: null, busy: false, log: null }),
  };
});

import { LubScaleupTool } from "../src/ui/methods/LubScaleupTool.js";
import { LUB_SCALEUP_STEPS } from "../src/ui/methods/lubScaleupLesson.js";

const html = renderToStaticMarkup(
  createElement(MantineProvider, null, createElement(LubScaleupTool)));

describe("the chapter, drawn with a run", () => {
  it("is a handbook chapter: opening paragraph, no lead box, no anchor tag, nothing waiting", () => {
    expect(html).toContain("data-handbook-opening");
    expect(html).toContain("Scale-up of a fixed-bed adsorber by the length of unused bed");
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("data-lesson-anchor-tag");
    expect(html).not.toContain("data-waits-for-prediction");
    expect(html).not.toContain("data-example-pending");
  });

  it("draws the figure before the first section's text, then the sections in order", () => {
    const at = (s: string) => html.indexOf(s);
    expect(at('data-demo="breakthrough-curve"')).toBeGreaterThan(0);
    expect(at('data-demo="breakthrough-curve"')).toBeLessThan(at("A breakthrough experiment feeds"));
    let last = -1;
    for (const s of LUB_SCALEUP_STEPS) {
      const i = at(`>${s.title}</h4>`);
      expect(i, s.title).toBeGreaterThan(last);
      last = i;
    }
    expect(at(">Problems</h4>")).toBeGreaterThan(last);
    expect(at(">Limits and sources</h4>")).toBeGreaterThan(at(">Problems</h4>"));
  });

  it("stands six worked examples in the text, each with numbers of the run", () => {
    for (let n = 1; n <= 6; n++) expect(html).toContain(`data-example="${n}"`);
    expect(html).toContain("Example 5. Length of unused bed at half the bed length");
    //  The opening number is drawn from the run, not typed.
    expect(html).toMatch(/data-opening-number[^]*At the values of the controls: t_b = /);
  });

  it("Example 5 reads a second bed at half the length and the same cell size", () => {
    const ex5 = html.slice(html.indexOf('data-example="5"'), html.indexOf('data-example="6"'));
    //  L and nCells of the two beds, and one cell size.
    expect(ex5).toMatch(/L, declared \[m\]<\/td><td[^>]*>0\.5000<\/td><td[^>]*>0\.2500<\/td>/);
    expect(ex5).toMatch(/nCells, declared<\/td><td[^>]*>100<\/td><td[^>]*>50<\/td>/);
    expect(ex5).toMatch(/cell size L\/nCells \[m\]<\/td><td[^>]*>0\.005000<\/td><td[^>]*>0\.005000<\/td>/);
    //  A front of fixed width: the same LUB from the KPIs in both beds,
    //  LUB = u σ z(0.05)/R_f = 0.05 x 60 x 1.6448536/304 m.
    const lub = (0.05 * 60 * 1.6448536269514722 / 304).toPrecision(5);
    expect(ex5).toMatch(new RegExp(
      `LUB from the engine&#x27;s KPIs \\[m\\]</td><td[^>]*>${lub}</td><td[^>]*>${lub}</td>`));
  });
});
