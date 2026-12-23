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
  The worked examples of the McCabe-Thiele chapter, drawn with their runs
  finished.  Under node no engine runs, so the two hooks that deliver a run
  are replaced at their seams: the equilibrium curve is a curve of constant
  relative volatility 2.5 (every number of the examples then has a closed
  form to be held to), and the two columns are profiles built from the page's
  own staircase, one on the rectifying line and one bent off it.  What is
  held is the page's arithmetic and that every example draws; the engine's
  numbers are the engine's.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { describe, expect, it, vi } from "vitest";

import { CATALOGUE } from "../src/case/catalogue.js";
import { buildMccabe, constantAlphaCurve, defaultSpec } from "../src/case/mccabeThiele.js";
import { MCCABE_MESH_WITNESS, McCabeTool, stageRows } from "../src/ui/methods/McCabeTool.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";

vi.mock("../src/ui/plotting/plotly.js", () => ({
  Plot: () => null,
  PLOT_COLORS: {
    background: "#1f1f1f", grid: "#3b3b3b", axis: "#828282", text: "#c9c9c9",
    accent: "#26c6da", accent2: "#80deea", warm: "#ffb74d", warm2: "#ff8a65",
    series: ["#26c6da", "#ffb74d", "#aaa", "#bbb", "#ccc", "#ddd"],
  },
  chromeText: () => "#c9c9c9",
  PLOT_CONFIG: {},
  darkLayout: { font: {}, xaxis: {}, yaxis: {}, legend: {}, margin: {} },
}));

const ALPHA = 2.5;
const CURVE = constantAlphaCurve(ALPHA, 401);
const CSV = ["x[benzene],T_bubble,y_eq_benzene,liquid_stable",
  ...CURVE.pts.map((p) => `${p.x},350,${p.y},1`)].join("\n");

vi.mock("../src/ui/methods/engineBench.js", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useEngineCsv: () => ({ csv: CSV, err: null, busy: false, advisories: [], diags: null }),
}));

const BEND = 0.004;
vi.mock("../src/case/methodRun.js", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useMethodRun: (witness: string) => {
    const res = buildMccabe(CURVE, defaultSpec({ R: 2 })), rows = stageRows(res);
    const bend = witness === MCCABE_MESH_WITNESS ? BEND : 0;
    return { err: null, busy: false, log: null, result: {
      profiles: [{ unit: "col", xAxis: "stage", columns: {
        stage: rows.map((r) => r.n), x_benzene: rows.map((r) => r.x),
        y_benzene: rows.map((r, i) => r.y + (i > 0 ? bend : 0)),
        x_toluene: rows.map((r) => 1 - r.x), y_toluene: rows.map((r) => 1 - r.y),
      } }],
      kpis: { col: { R: 2, D: 1, B: 1, nStages: res.nStages, feedStage: res.feedStage,
        feed_feed_q: 1.000001, V_boilup_kmol_h: bend ? 137 : 150 } },
    } };
  },
}));

describe("the worked examples with their runs finished", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null,
    createElement(OriginWordsProvider, { value: "words" },
      createElement(McCabeTool, { catalogue: CATALOGUE, localUnifac: {} as never, componentFiles: {} }))));
  const example = (n: number): string => {
    const a = html.indexOf(`data-example="${n}"`);
    const b = n < 9 ? html.indexOf(`data-example="${n + 1}"`) : html.indexOf(">Problems</h4>");
    return html.slice(a, b).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
  };
  const ref = buildMccabe(CURVE, defaultSpec());
  const R = 1.3 * ref.rMin;
  const atR = buildMccabe(CURVE, defaultSpec({ R }));

  it("no example is pending, and the pair is accepted", () => {
    expect(html).not.toContain("data-example-pending");
    expect(html).not.toContain("Two different components required");
    for (let n = 1; n <= 9; n++) expect(html, `Example ${n}`).toContain(`data-example="${n}"`);
  });

  it("the opening gives the two limits and the count at the reference reflux", () => {
    const o = html.slice(html.indexOf("data-opening-number"), html.indexOf("data-mccabe-bench"))
      .replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
    expect(o).toContain("x_F = 0.50, x_D = 0.95, x_B = 0.05, q = 1");
    expect(o).toContain(`Rmin = ${ref.rMin.toFixed(3)}`);
    expect(ref.rMin).toBeCloseTo(1.1, 3);
    expect(o).toContain("Nmin = 7");
    expect(o).toContain(`N = ${atR.nStages} at R = 1.3 Rmin = ${R.toFixed(3)}`);
  });

  it("Example 1: the relative volatility is 2.500 at the three compositions", () => {
    expect(example(1).match(/2\.500/g) ?? []).toHaveLength(3);
  });

  it("Example 2: the rectifying line has slope R/(R + 1) and intercept x_D/(R + 1)", () => {
    const e = example(2);
    expect(e).toContain(`y = ${(R / (R + 1)).toFixed(4)} x + ${(0.95 / (R + 1)).toFixed(4)}`);
    expect(e).toContain(`(0.5000, ${(R / (R + 1) * 0.5 + 0.95 / (R + 1)).toFixed(4)})`);
    // boil-up ratio from the stripping slope: V/B = 1/(slope - 1), here (R + 1) D / B with D = B and q = 1
    expect(e).toContain(`V̄/B = ${(R + 1).toFixed(3)}`);
  });

  it("Example 3: a saturated vapour needs more reflux than a saturated liquid, and the q = 1 line is vertical", () => {
    const e = example(3);
    expect(e).toContain("vertical");
    const rv = buildMccabe(CURVE, defaultSpec({ q: 0, R })), rl = buildMccabe(CURVE, defaultSpec({ q: 1, R }));
    expect(rv.rMin).toBeGreaterThan(rl.rMin);
    expect(e).toContain(rv.rMin.toFixed(3));
    expect(e).toContain(Number.isFinite(rv.nStages) ? ` ${rv.nStages} ` : "infinite");
  });

  it("Example 4: one row per stage, the feed stage and the reboiler marked", () => {
    const e = example(4);
    expect(e).toContain(`${atR.feedStage} (feed)`);
    expect(e).toContain(`${atR.nStages} (reboiler)`);
    expect(e).toContain(`N = ${atR.nStages} (fractional ${atR.nStagesFractional.toFixed(2)})`);
    expect(e).toContain(`partial reboiler: ${atR.trays}`);
  });

  it("Example 5: seven steps against Fenske's 6.43 on a constant relative volatility", () => {
    const e = example(5);
    expect(e).toContain("N_min = 7");
    expect(e).toContain("geometric mean = 2.500");
    expect(e).toContain(`Fenske: N_min = ${(Math.log(361) / Math.log(ALPHA)).toFixed(2)}`);
  });

  it("Example 6: the pinch is on the q-line and R_min follows from it", () => {
    const e = example(6);
    const yp = ALPHA * 0.5 / (1 + (ALPHA - 1) * 0.5);
    expect(e).toContain(`x_p = 0.5000, y_p = ${yp.toFixed(4)}`);
    expect(e).toContain(`= ${((0.95 - yp) / (yp - 0.5)).toFixed(3)}.`);
    expect(e).toContain("where the q-line meets the curve");
  });

  it("Example 7: the count falls with the multiple and the vapour flow rises with it", () => {
    const e = example(7);
    const n = (m: number) => buildMccabe(CURVE, defaultSpec({ R: m * ref.rMin })).nStages;
    expect(n(1.05)).toBeGreaterThan(n(1.5));
    expect(n(1.5)).toBeGreaterThanOrEqual(n(5));
    expect(n(5)).toBeGreaterThanOrEqual(ref.nMin);
    expect(e).toContain(((5 * ref.rMin + 1) / (ref.rMin + 1)).toFixed(3));
  });

  it("Example 8: a lower efficiency gives more trays", () => {
    const t = (e: number) => buildMccabe(CURVE, defaultSpec({ R, efficiency: e })).trays;
    expect(t(0.5)).toBeGreaterThan(t(0.7));
    expect(t(0.7)).toBeGreaterThan(t(1));
    expect(example(8)).toContain(` ${t(0.5)} `);
  });

  it("Example 9: the two columns side by side, the departure of each from the rectifying line", () => {
    const e = example(9);
    expect(e).toContain("constant molar overflow");
    expect(e).toContain("stage energy balances");
    // the first profile is the staircase itself; the second carries a bend of 0.004
    expect(e).toMatch(/largest departure from the rectifying line \d\.\de[-+]\d+ 4\.0e-3/);
    expect(e).toContain("150.0");
    expect(e).toContain("137.0");
    expect(e).toContain("the column was declared with");
  });
});
