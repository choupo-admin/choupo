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
  ordersOfMagnitude -- the chapter "Orders of magnitude" (tool id
  `orders-of-magnitude`; BACKLOG C665, slice K1: steps 1-6).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the table is the goldens: every diag and kpi row the page reads equals
        the row of the case's `expected` file (a re-record the table missed);
    (b) ONE rounding rule: every head number is the engine value to two
        significant figures; the facts module has no per-row `digits` field
        (a head number tuned to the remembered one is planting by presentation);
    (c) the ratios are the arithmetic of the rows they name, none typed;
    (d) no number typed in the lesson: no run of two digits in a step body, a
        reason or a limit (H-1);
    (e) one quantity, one value: a quantity the page shows in two steps is
        the same row (case A against case B, the kettle's water against case A);
    (f) the estimate-first arithmetic: the distance in powers of ten;
    (g) the wiring: the entry is registered, not yet live, and the chapter is
        not yet in the tree.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";

//  The tool's module graph reaches the Plotly bundle through the plotting kit; mock it at its one seam and
//  record what each chart was given, so the log axes (H-7) and the points are held without a browser.
const PLOTS: { data: { x: number[]; y: number[] }[]; layout: { xaxis?: { type?: string }; yaxis?: { type?: string } } }[] = [];
vi.mock("../src/ui/plotting/plotly.js", () => ({
  Plot: (props: (typeof PLOTS)[number]) => { PLOTS.push(props); return null; },
  PLOT_COLORS: { background: "#1f1f1f", grid: "#3b3b3b", axis: "#828282", text: "#c9c9c9", accent: "#26c6da", accent2: "#80deea", warm: "#ffb74d", warm2: "#ff8a65", series: ["#26c6da", "#ffb74d"] },
  PLOT_CONFIG: {},
  darkLayout: { font: {}, xaxis: {}, yaxis: {}, legend: {} },
}));

import table from "../src/case/ordersOfMagnitudeTable.json";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { ORDERS_LIMITS, ORDERS_OPENING, ORDERS_STEPS, RATIO_TEXT } from "../src/ui/methods/ordersOfMagnitudeLesson.js";
import { OrdersOfMagnitudeTool, ordersBlocks } from "../src/ui/methods/OrdersOfMagnitudeTool.js";
import { orderQuiz } from "../src/ui/methods/ordersOfMagnitudeQuiz.js";
import {
  CASE_PATH, HEAD_FIGURES, cloudDistance, d, decadeGap, diffusionTime, groups, headNumber, kettle, k, ratioRows,
  ratiosAtHighPressure, rulerMarks, seenTwice, spans, fluidPoints, pressureUnderHead, PIPE_DZ_M,
  arrheniusRows, areaFromGasFilm, filmRatio, filmRows, geometricMidpoint, latentFall, lines, overallRows, problemSolutions,
  air, recallItems, relativeCost, scanCurves, moodyCurves, costCurve, localExponents, sixTenthsLine, troutonRows, troutonSpread, COST_RULE,
} from "../src/ui/methods/ordersOfMagnitudeFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const TUT = join(HERE, "..", "..", "tutorials");
const FACTS_SRC = readFileSync(join(HERE, "..", "src", "ui", "methods", "ordersOfMagnitudeFacts.ts"), "utf8");

function expectedRows(path: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const ln of readFileSync(join(TUT, path, "expected"), "utf8").split("\n")) {
    const p = ln.trim().split(/\s+/);
    if ((p[0] === "diag" || p[0] === "kpi") && p.length >= 4 && Number.isFinite(Number(p[3]))) m.set(`${p[0]} ${p[1]} ${p[2]}`, Number(p[3]));
  }
  return m;
}

describe("(a) the table is the goldens", () => {
  const cases = (table as unknown as { cases: Record<string, { diag?: Record<string, Record<string, number>>; kpi?: Record<string, Record<string, number>> }> }).cases;
  for (const [name, rec] of Object.entries(cases)) {
    it(`${name}: every row equals its expected file`, () => {
      const rows = expectedRows(CASE_PATH[name]!);
      let n = 0;
      for (const [kind, set] of [["diag", rec.diag], ["kpi", rec.kpi]] as const)
        for (const [id, keys] of Object.entries(set ?? {}))
          for (const [key, v] of Object.entries(keys)) { expect(rows.get(`${kind} ${id} ${key}`), `${kind} ${id} ${key}`).toBe(v); n++; }
      expect(n).toBeGreaterThan(0);
    });
  }
  it("the rise of the pipe is its declared dz", () => {
    const dict = readFileSync(join(TUT, CASE_PATH["pipe01_water_line"]!, "system", "flowsheetDict"), "utf8");
    expect(Number(/^\s+dz\s+([0-9.eE+-]+)\s*m/m.exec(dict)![1])).toBe(PIPE_DZ_M);
  });
});

describe("(b) one rounding rule", () => {
  it("the head number is two significant figures", () => {
    expect(HEAD_FIGURES).toBe(2);
    expect(headNumber(829.1)).toBe(830);
    expect(headNumber(55.2)).toBe(55);
    expect(headNumber(15.04)).toBe(15);
    expect(headNumber(4.0189)).toBe(4);
  });
  it("every row of step 2 carries exactly that rounding", () => {
    for (const r of ratioRows()) expect(r.head).toBe(Number(r.ratio.toPrecision(2)));
  });
  it("the facts module has no per-row digits field", () => {
    expect(FACTS_SRC).not.toMatch(/\bdigits\b\s*[:=]/);
    expect(FACTS_SRC).not.toMatch(/roundSig/);
  });
});

describe("(c) the ratios are the arithmetic of their rows", () => {
  const rows = Object.fromEntries(ratioRows().map((r) => [r.id, r]));
  it("six rows, each with a reason and a failure", () => {
    expect(Object.keys(rows).sort()).toEqual(Object.keys(RATIO_TEXT).sort());
    for (const t of Object.values(RATIO_TEXT)) { expect(t.reason.length).toBeGreaterThan(20); expect(t.fails.length).toBeGreaterThan(20); }
  });
  it("density and kinematic viscosity", () => {
    expect(rows.density!.ratio).toBe(d("headNumbers01_water_nitrogen_20C", "refWater20", "rho") / d("headNumbers01_water_nitrogen_20C", "refN2_20", "rho"));
    const nuW = d("headNumbers01_water_nitrogen_20C", "water20", "viscosity_liquid") / d("headNumbers01_water_nitrogen_20C", "refWater20", "rho");
    const nuG = d("headNumbers01_water_nitrogen_20C", "n2gas20", "viscosity") / d("headNumbers01_water_nitrogen_20C", "refN2_20", "rho");
    expect(rows.kinematic!.ratio).toBeCloseTo(nuG / nuW, 12);
    expect(rows.kinematic!.ratio).toBeGreaterThan(1);
  });
  it("the pressure card moves the density ratio by the pressure ratio", () => {
    const hp = ratiosAtHighPressure();
    expect(hp.density * hp.scale).toBeCloseTo(rows.density!.ratio, 9);
    expect(hp.kinematic).toBeCloseTo(rows.kinematic!.ratio / hp.scale, 9);
  });
  it("the three groups and the ruler's six marks", () => {
    const g = groups(), m = Object.fromEntries(rulerMarks().map((x) => [x.id, x.value]));
    expect(g.scWater).toBeCloseTo(m["nu-water"]! / m["D-liquid"]!, 6);
    expect(g.prWater).toBeCloseTo(m["nu-water"]! / m["alpha-water"]!, 9);
    expect(g.lewisGas).toBeCloseTo(m["alpha-gas"]! / m["D-gas"]!, 9);
    expect(Object.keys(m)).toHaveLength(6);
  });
  it("the diffusion time is L squared over D and scales with the square of L", () => {
    expect(diffusionTime(2e-3, 1e-9)).toBeCloseTo(4e3, 6);
    expect(diffusionTime(2e-2, 3e-6) / diffusionTime(2e-3, 3e-6)).toBeCloseTo(100, 9);
  });
  it("the map: twelve fluids, spans and clouds; hydrogen's density and air are the engine's", () => {
    expect(fluidPoints()).toHaveLength(12);
    // by hand: 2.016 x 101325 / (8314.46 x 293.15) = 0.08381 and 28.9594 x 101325 / (8314.46 x 293.15) = 1.2039 kg/m3
    expect(fluidPoints().find((p) => p.label === "hydrogen")!.rho).toBeCloseTo(0.08381, 4);
    expect(air().rho).toBeCloseTo(1.2039, 4);
    expect(air().molarMass).toBeCloseTo(28.9594, 3);
    expect(air().overNitrogen).toBeGreaterThan(3);
    const sp = Object.fromEntries(spans().map((s) => [s.id, s]));
    expect(sp["liq-mu"]!.decades).toBeGreaterThan(2);
    expect(sp["liq-rho"]!.decades).toBeLessThan(0.5);
    expect(cloudDistance().rho).toBeGreaterThan(cloudDistance().mu);
  });
  it("the head of water is the pipe's elevation row per metre times the head", () => {
    expect(pressureUnderHead()).toBeCloseTo(k("P1", "dP_elevation") / PIPE_DZ_M * 10, 6);
  });
  it("the kettle: boiling costs several times heating, and the page's times follow the power", () => {
    const q = kettle();
    expect(q.ratio).toBeCloseTo(q.boiling / q.heating, 12);
    expect(q.ratio).toBeGreaterThan(5);
    expect(q.boilingMin / q.heatingMin).toBeCloseTo(q.ratio, 9);
  });
});

describe("(d) no number typed in the lesson", () => {
  const texts = [ORDERS_OPENING, ...ORDERS_STEPS.map((s) => s.body), ...ORDERS_LIMITS.map((l) => l.body),
    ...Object.values(RATIO_TEXT).flatMap((t) => [t.reason, t.fails])];
  it("no run of two digits in any prose", () => { for (const t of texts) expect(t, t.slice(0, 40)).not.toMatch(/\d\d/); });
  it("six steps, in order", () => { expect(ORDERS_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]); });
});

describe("(e) one quantity, one value", () => {
  for (const r of seenTwice()) it(r.what, () => { expect(r.b).toBeCloseTo(r.a, 9); });
});

describe("(f) estimate first", () => {
  it("the distance in powers of ten", () => {
    expect(decadeGap(1000, 10)).toBeCloseTo(2, 12);
    expect(decadeGap(1, 100)).toBeCloseTo(-2, 12);
  });
});

describe("(g) the wiring", () => {
  it("registered, live, and the step ids are the blocks'", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "orders-of-magnitude");
    expect(t?.status).toBe("live");
    expect(ordersBlocks().map((b) => b.id)).toEqual(ORDERS_STEPS.map((s) => `step${s.n}`));
  });
  it("renders; the predicted values stay hidden until an estimate is typed", () => {
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(OrdersOfMagnitudeTool))));
    expect(html).toContain("data-predict=\"density-ratio\"");
    expect(html).not.toContain("data-predict-reveal");
    for (const id of ["step2", "step3", "step4", "step5", "step6", "step7", "step8", "step9", "step10", "step11", "step12", "problems"]) expect(html).toContain(`data-card="${id}"`);
  });
  it("both charts are on logarithmic axes and carry the engine's points (H-7)", () => {
    PLOTS.length = 0;
    renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(OrdersOfMagnitudeTool))));
    expect(PLOTS.length).toBeGreaterThanOrEqual(2);
    const c1 = PLOTS[0]!, c2 = PLOTS[1]!;
    expect(c1.layout.xaxis?.type).toBe("log");
    expect(c1.data.map((t) => t.x[0])).toEqual(rulerMarks().map((m) => m.value));
    expect(c2.layout.xaxis?.type).toBe("log");
    expect(c2.layout.yaxis?.type).toBe("log");
    const pts = fluidPoints();
    expect(c2.data.slice(-2).flatMap((t) => t.x)).toEqual([...pts.filter((p) => p.phase === "liquid"), ...pts.filter((p) => p.phase === "gas")].map((p) => p.rho));
  });
});

describe("(h) slice K2: steps 7 to 12", () => {
  it("Trouton: the quotient of two golden rows; the bonded liquids lie above the rule", () => {
    for (const r of troutonRows()) {
      expect(r.entropy).toBe(d("headNumbers03_boiling_and_vapour_pressure", `hv_${r.id}`, `Hvap_${r.id}`) / d("headNumbers03_boiling_and_vapour_pressure", `tb_${r.id}`, "T_bubble"));
    }
    expect(troutonSpread()).toBeGreaterThan(1.1);
    // C665 (1), by hand: 33180.4 / 92.141 = 360.1 and 40661.5 / 18.015 = 2257.1 kJ/kg, water within 0.1 % of the kettle's
    const per = Object.fromEntries(troutonRows().map((r) => [r.id, r.perKg]));
    expect(per.toluene!).toBeCloseTo(360.1, 1);
    expect(per.water!).toBeCloseTo(2257.1, 1);
    expect(Math.abs(per.water! / (kettle().boiling / 1000) - 1)).toBeLessThan(1e-3);
  });
  it("the scans are recorded, inside the window of the run (no point announced as extrapolated), increasing and positive", () => {
    for (const c of scanCurves()) {
      expect(c.points.length).toBe(12);
      for (let i = 1; i < c.points.length; i++) { expect(c.points[i]!.T).toBeGreaterThan(c.points[i - 1]!.T); expect(c.points[i]!.P).toBeGreaterThan(c.points[i - 1]!.P); }
      expect(c.points[0]!.P).toBeGreaterThan(0);
      expect(c.points[0]!.P).toBeLessThan(101325);
    }
  });
  it("the rate ratio for ten kelvin falls with temperature (the rule is one point of a surface)", () => {
    const a = arrheniusRows();
    expect(a.room.ratio).toBe(a.room.k2 / a.room.k1);
    expect(a.hot.ratio).toBeLessThan(a.room.ratio);
    expect(a.room.ratio).toBeGreaterThan(1.5);
  });
  it("films: a gas film is far below the liquid films; U is the reciprocal of the resistances to the precision of the rows", () => {
    expect(filmRatio()).toBeGreaterThan(5);
    for (const f of filmRows()) expect(f.h).toBeGreaterThan(0);
    for (const o of overallRows()) expect(Math.abs(1 / o.resistances / o.U - 1), o.id).toBeLessThan(2e-2);
    expect(overallRows()[0]!.governing).toBe("the gas film");
  });
  it("one quantity, one value: a film or a duty the page shows twice is the same row", () => {
    const films = Object.fromEntries(filmRows().map((f) => [f.id, f.h]));
    expect(films["water-tube"]).toBe(k("hx", "h_inner", "heatExchanger02_geometry_U"));
    expect(overallRows()[1]!.U).toBe(k("hx", "U", "heatExchanger02_geometry_U"));
    expect(areaFromGasFilm().engine).toBe(k("hx", "area", "heatExchanger06_gas_cooler_in_tubes"));
  });
  it("the lines: both turbulent, densities far apart, friction factors close", () => {
    const L = lines();
    expect(L.densityRatio).toBeGreaterThan(50);
    expect(Math.abs(L.water.f / L.gas.f - 1)).toBeLessThan(0.2);
  });
  it("the cost curve is the plant-cost function at the declared exponent", () => {
    expect(relativeCost(1)).toBe(1);
    expect(relativeCost(10)).toBeCloseTo(Math.pow(10, COST_RULE.exponent), 12);
    expect(relativeCost(100)).toBeLessThan(100);
  });
  it("what a log axis hides", () => {
    expect(geometricMidpoint(10, 100)).toBeCloseTo(Math.sqrt(1000), 12);
    const lf = latentFall();
    expect(lf.at20).toBeGreaterThan(lf.at40);
    expect(lf.at40).toBeGreaterThan(lf.atBoil);
  });
  it("the recall hides the engine's value until a number is typed, and holds nine items", () => {
    expect(recallItems()).toHaveLength(9);
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(OrdersOfMagnitudeTool))));
    expect(html).not.toContain("data-recall-engine");
    for (const it of recallItems()) expect(html).toContain(`data-recall="${it.id}"`);
  });
  it("the quiz keys are computed (six questions, one correct option each, 2 to 5 options)", () => {
    const q = orderQuiz();
    expect(q).toHaveLength(6);
    for (const x of q) { expect(x.correct).toBeGreaterThanOrEqual(0); expect(x.correct).toBeLessThan(x.options.length); expect(new Set(x.options).size).toBe(x.options.length); }
    expect(q[0]!.options[q[0]!.correct]).toBe(String(Number(geometricMidpoint(10, 100).toPrecision(2))));
    expect(q[1]!.options[q[1]!.correct]).toBe("100");
  });
  it("problem solutions are rows and quotients of rows", () => {
    const s = problemSolutions();
    expect(s.p1.dPf).toBe(k("P1", "dP_friction"));
    expect(s.p3.time).toBeCloseTo(diffusionTime(0.01, d("headNumbers01_water_nitrogen_20C", "dliq", "D_L_inf_ethanol_in_water")), 9);
    expect(s.p4.steamKg).toBeGreaterThan(0);
  });
  it("charts C3 to C6 are on logarithmic axes", () => {
    PLOTS.length = 0;
    renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(OrdersOfMagnitudeTool))));
    expect(PLOTS.length).toBe(6);
    expect(PLOTS[2]!.layout.yaxis?.type).toBe("log");
    expect(PLOTS[3]!.layout.xaxis?.type).toBe("log");
    for (const i of [4, 5]) { expect(PLOTS[i]!.layout.xaxis?.type).toBe("log"); expect(PLOTS[i]!.layout.yaxis?.type).toBe("log"); }
  });
  it("C665 K3: the recorded curves carry the golden points, the engine's index and a rising cost", () => {
    const L = lines();
    const [water, gas] = moodyCurves();
    const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-4 * Math.abs(b);
    // the golden point of each line IS a recorded point (multiplier 1): one number, one value across the two chapters
    expect(water!.points.some((p) => near(p.Re, L.waterRe) && near(p.f, L.water.f))).toBe(true);
    expect(gas!.points.some((p) => near(p.Re, L.gasRe) && near(p.f, L.gas.f))).toBe(true);
    expect(L.water.f).toBe(k("P1", "frictionFactorDarcy"));
    // laminar rows: the pipe unit's factor is 64/Re inside its window (the engine's law, read back from the first point)
    expect(water!.points[0]!.f * water!.points[0]!.Re).toBeCloseTo(64, 0);
    for (const c of [water!, gas!]) {
      const re = c.points.map((p) => p.Re);
      expect([...re].sort((a, b) => a - b)).toEqual(re);
      expect(c.relativeRoughness).toBeGreaterThan(0);
    }
    const cc = costCurve();
    expect(cc.cepci).toBeGreaterThan(cc.cepci2001);
    expect(cc.year).toBeGreaterThan(2000);
    for (let i = 1; i < cc.points.length; i++) expect(cc.points[i]!.purchased).toBeGreaterThan(cc.points[i - 1]!.purchased);
    for (const x of localExponents(cc)) { expect(x.n).toBeGreaterThan(0.3); expect(x.n).toBeLessThan(1); }
    // the six-tenths line passes through the first recorded point and is the plant-cost chapter's function
    const six = sixTenthsLine(cc);
    expect(six[0]!.cost).toBeCloseTo(cc.points[0]!.purchased, 6);
    expect(six[2]!.cost).toBeCloseTo(cc.points[0]!.purchased * Math.pow(cc.points[2]!.S / cc.points[0]!.S, COST_RULE.exponent), 6);
  });
  it("the no-physics rule: the facts module imports only the table, the scans and the cost function", () => {
    expect(FACTS_SRC).not.toMatch(/Math\.pow\(/);
  });
});
