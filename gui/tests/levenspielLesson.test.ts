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
  The chapter "Reactor sizing: the Levenspiel plot" (C535 handbook form).
  What is pinned here is the ARGUMENT: that the chapter still says area is
  volume, that the CSTR rectangle is justified by the tank being at its outlet
  state everywhere, that the engine's own evaluation (the rate law, the
  concentration basis, the two units' ways of solving) is stated, that the
  falling-curve case is stated AND computed from a declared law and not from a
  case, and that the limits are all still there.  The chapter's form (handbook,
  no lead, no prediction gate, no second person) is pinned on the source.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  LEVENSPIEL_LIMITS, LEVENSPIEL_OPENING, LEVENSPIEL_QUIZ, LEVENSPIEL_STEPS,
} from "../src/ui/methods/levenspielLesson.js";
import {
  autoCstr, autoMinimumX, autoOrdinate, autoPfr, autoTankThenTube, curveMinimum,
  firstOrderRatio, firstOrderXCstr, firstOrderXPfr, interpolateInverseRate,
  staircaseSpecificVolume,
} from "../src/ui/methods/levenspielBench.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";

const SRC = readFileSync(
  new URL("../src/ui/methods/LevenspielTool.tsx", import.meta.url), "utf-8");
const LESSON = readFileSync(
  new URL("../src/ui/methods/levenspielLesson.ts", import.meta.url), "utf-8");
const prose = (s: string): string => s.replace(/\s+/g, " ");
const step = (n: number) => LEVENSPIEL_STEPS.find((s) => s.n === n)!;

describe("the chapter's text", () => {
  it("has six steps, numbered without a gap, each titled by its quantity", () => {
    expect(LEVENSPIEL_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(LEVENSPIEL_STEPS.map((s) => s.title)).toEqual([
      "Reactor volume as an area",
      "Perfectly mixed tank",
      "Rate law and concentration basis",
      "Comparison of the two reactors at equal conversion",
      "Rate that rises with conversion: autocatalysis",
      "Tank and tube in series",
    ]);
  });

  it("every step carries a formula with its symbols glossed", () => {
    for (const s of LEVENSPIEL_STEPS) {
      expect(s.formula, `step ${s.n} has no formula`).toBeTruthy();
      expect(s.where?.length, `step ${s.n} has no glosses`).toBeGreaterThan(0);
    }
  });

  it("opens with the summary: both design equations and the condition", () => {
    const o = prose(LEVENSPIEL_OPENING);
    expect(o).toContain("\\int_0^X \\mathrm{d}X/(-r_A)");
    expect(o).toContain("X/(-r_A)_\\mathrm{exit}");
    expect(o).toContain("function of \\(X\\) alone");
  });

  it("states area as volume with both design equations", () => {
    expect(prose(step(1).formula!)).toContain(String.raw`V = F_{A0} \int_0^X \frac{\mathrm{d}X}{-r_A}`);
    expect(prose(step(2).formula!))
      .toContain(String.raw`V_\mathrm{CSTR} = \frac{F_{A0}\, X_\mathrm{exit}}{(-r_A)_\mathrm{exit}}`);
  });

  it("says how the engine evaluates the PFR and the CSTR, naming the sources", () => {
    const b1 = prose(step(1).body), b2 = prose(step(2).body);
    expect(b1).toContain("fourth-order Runge-Kutta");
    expect(b1).toContain("PFR.cpp");
    expect(b1).toContain("minus_r_<limiting>");
    expect(b2).toContain("extent of reaction");
    expect(b2).toContain("CSTR.cpp");
    expect(b2).toContain("X_limiting");
  });

  it("states the rate law and the concentration basis as the engine evaluates them", () => {
    const b = prose(step(3).body);
    expect(prose(step(3).formula!)).toContain("r = k \\prod_j C_j^{n_j}");
    expect(b).toContain("Arrhenius");
    expect(b).toContain("isothermal");
    expect(b).toContain("property kernel");
    expect(b).toContain("localVolumetricFlow");
    expect(b).toContain("effectiveness factor of the pellet is taken as 1");
    expect(b).toContain("X_\\mathrm{PFR} = 1 - e^{-\\mathrm{Da}}");
  });

  it("states the ordinary result as a consequence of the shape", () => {
    const s = step(4);
    expect(prose(s.body)).toContain("rises with \\(X\\)");
    expect(prose(s.body)).toContain("contains the whole area");
    expect(prose(s.formula!)).toContain(String.raw`V_\mathrm{PFR} \le V_\mathrm{CSTR}`);
    expect(prose(s.body)).toContain("staircase of rectangles");
    expect(prose(s.body)).toContain("an infinite chain of tanks is a plug-flow reactor");
  });

  it("carries the falling-curve case with its mechanism", () => {
    const s = step(5);
    expect(prose(s.body)).toContain("lowest of the interval");
    expect(prose(s.body)).toContain("the tank is the smaller reactor");
    expect(prose(s.body)).toContain("a plug-flow reactor fed no product cannot start");
    expect(prose(s.formula!)).toContain(String.raw`\frac{1}{-r_A} \text{ unbounded there}`);
    expect(prose(s.body)).toContain("computed in Example 5");
    expect(prose(s.body)).toContain("declares an order");
  });

  it("closes on the series arrangement and locates the cut", () => {
    const s = step(6);
    expect(prose(s.body)).toContain("minimum of \\(1/(-r_A)\\)");
    expect(prose(s.body)).toContain("the optimum is where the curve is flat");
    expect(prose(s.body)).toContain("the minimum is at \\(X = 0\\)");
    expect(prose(s.body)).toContain("no unit of the engine computes it");
  });

  it("addresses no reader and carries no lead, prediction or anchor frame", () => {
    for (const text of [LESSON, SRC]) {
      const code = text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
      expect(code).not.toMatch(/\b[Yy]ou(r|rs|rself)?\b/);
      expect(code).not.toContain("gate(");
      expect(code).not.toContain("data-waits-for-prediction");
      expect(code).not.toContain("lead:");
    }
    expect(SRC).toContain('form: "handbook"');
  });
});

describe("the limits", () => {
  it("keeps every limit, each titled by a noun phrase", () => {
    expect(LEVENSPIEL_LIMITS.map((l) => l.id)).toEqual([
      "single-reaction", "isothermal", "constant-volumetric-flow", "bulk-rate",
      "area-and-volume", "autocatalytic-example",
    ]);
    for (const l of LEVENSPIEL_LIMITS) expect(l.title).not.toMatch(/[.,—]/);
  });

  it("states the assumptions the two units make", () => {
    const body = (id: string) => prose(LEVENSPIEL_LIMITS.find((x) => x.id === id)!.body);
    expect(body("single-reaction")).toContain("product distribution");
    expect(body("isothermal")).toContain("isothermal at the feed temperature");
    expect(body("isothermal")).toContain("adiabatic");
    expect(body("constant-volumetric-flow")).toContain("pressure drop");
    expect(body("bulk-rate")).toContain("effectiveness factor is taken as one");
    expect(body("bulk-rate")).toContain("understates the volume");
    expect(body("area-and-volume")).toContain("trapezoid-versus-RK4 truncation");
    expect(body("area-and-volume")).toContain("not evidence that the kinetics are right");
    expect(body("area-and-volume")).toContain("illustrative");
    expect(body("autocatalytic-example")).toContain("not a run of the engine");
  });
});

describe("the problems", () => {
  it("keep their ids and each names a step of the chapter", () => {
    expect(LEVENSPIEL_QUIZ.map((q) => q.id)).toEqual([
      "area-is-volume", "rectangle", "ordinary-kinetics", "autocatalysis", "two-reactors",
    ]);
    const titles = new Set(LEVENSPIEL_STEPS.map((s) => s.title));
    for (const q of LEVENSPIEL_QUIZ) {
      for (const n of q.steps) expect(step(n)).toBeTruthy();
      const cited = [...titles].filter((t) => q.feedback.includes(`(${t})`));
      expect(cited.length, `${q.id} cites no section`).toBe(1);
    }
  });
});

describe("the chapter's form", () => {
  it("draws the figure first, one example per section, and one renderer", () => {
    const fig = SRC.indexOf("bench(figureBench), { kind: \"step\", n: 1 }");
    expect(fig).toBeGreaterThan(0);
    expect((SRC.match(/<LessonDocument /g) ?? []).length).toBe(1);
    for (let n = 1; n <= 6; ++n) expect(SRC).toContain(`<Example n={${n}} title=`);
  });

  it("still prints each engine's refusal verbatim", () => {
    expect(SRC).toContain("{pfrRun.err}");
    expect(SRC).toContain("{cstrRun.err}");
    expect(SRC).toContain('title="The PFR run refused or failed — the engine\'s message, verbatim"');
    expect(SRC).toContain('title="The CSTR run refused or failed — the engine\'s message, verbatim"');
  });

  it("keeps the exclusion report and the normalized-units statement", () => {
    expect(prose(SRC)).toContain("excluded from the 1/(−r) view");
    expect(SRC).toContain("F_A0-normalized");
    expect(prose(SRC)).toContain("is made for the chapter's own cases");
  });

  it("each new section key is the slug of its heading", () => {
    // The old keys that must reach these (tool-specific CHAPTER_ALIASES, added at integration):
    //   the-plot-that-turns-a-rate-into-a-volume                 -> reactor-volume-as-an-area
    //   now-read-the-two-reactors-the-engine-solved              -> reactor-volume-as-an-area
    //   the-cstr-is-a-rectangle-because-it-is-all-one-point      -> perfectly-mixed-tank
    //   ordinary-kinetics-the-rectangle-swallows-the-area        -> comparison-of-the-two-reactors-at-equal-conversion
    //   the-surprise-when-the-curve-falls-the-cstr-wins          -> rate-that-rises-with-conversion-autocatalysis
    //   two-reactors-beat-one-and-the-picture-says-which-two     -> tank-and-tube-in-series
    expect(LEVENSPIEL_STEPS.map((s) => chapterSlug(s.title))).toEqual([
      "reactor-volume-as-an-area", "perfectly-mixed-tank", "rate-law-and-concentration-basis",
      "comparison-of-the-two-reactors-at-equal-conversion",
      "rate-that-rises-with-conversion-autocatalysis", "tank-and-tube-in-series",
    ]);
  });
});

describe("the arithmetic of the examples", () => {
  it("closed forms of the first-order law", () => {
    expect(firstOrderXPfr(0)).toBe(0);
    expect(firstOrderXPfr(1)).toBeCloseTo(1 - Math.exp(-1), 14);
    expect(firstOrderXCstr(1)).toBe(0.5);
    // ratio from the two closed forms at the same Da-free X
    const x = 0.6;
    expect(firstOrderRatio(x)).toBeCloseTo((x / (1 - x)) / -Math.log(1 - x), 14);
    expect(firstOrderRatio(1)).toBeNull();
    expect(firstOrderRatio(0)).toBeNull();
  });

  it("interpolates inside the published points and refuses outside", () => {
    const pts = [{ x: 0, f: 1 }, { x: 0.5, f: 2 }, { x: 1, f: 4 }];
    expect(interpolateInverseRate(pts, 0.25)).toBeCloseTo(1.5, 14);
    expect(interpolateInverseRate(pts, 0.75)).toBeCloseTo(3, 14);
    expect(interpolateInverseRate(pts, 1.1)).toBeNull();
    expect(interpolateInverseRate(pts, -0.1)).toBeNull();
  });

  it("a staircase of N tanks runs from the rectangle toward the area", () => {
    // 1/(-r) = 1/(1 - X) for a first-order law: area -ln(1 - X), rectangle X/(1 - X).
    const pts = Array.from({ length: 2001 }, (_, i) => ({ x: (0.9 * i) / 2000, f: 1 / (1 - (0.9 * i) / 2000) }));
    const v = [1, 2, 4, 8, 64].map((n) => staircaseSpecificVolume(pts, 0.9, n)!);
    expect(v[0]).toBeCloseTo(0.9 / 0.1, 6);
    for (let i = 1; i < v.length; ++i) expect(v[i]!).toBeLessThan(v[i - 1]!);
    expect(v[v.length - 1]!).toBeGreaterThan(-Math.log(0.1));
    expect(v[v.length - 1]! / -Math.log(0.1)).toBeLessThan(1.05);
    expect(staircaseSpecificVolume(pts, 0.95, 2)).toBeNull();
  });

  it("the least ordinate of a curve is found among its points", () => {
    expect(curveMinimum([{ x: 0, f: 3 }, { x: 0.4, f: 1 }, { x: 1, f: 5 }])).toEqual({ x: 0.4, f: 1 });
    expect(curveMinimum([])).toBeNull();
  });

  it("the autocatalytic volumes satisfy their defining integral", () => {
    const s = 0.01, xf = 0.9;
    // trapezoid of 1/[(1 - X)(s + X)] on a fine grid against the closed form
    const n = 200000;
    let area = 0;
    for (let i = 0; i < n; ++i) {
      const a = (xf * i) / n, b = (xf * (i + 1)) / n;
      area += 0.5 * (autoOrdinate(s, a) + autoOrdinate(s, b)) * (b - a);
    }
    expect(autoPfr(s, xf)).toBeCloseTo(area, 3);
    expect(autoCstr(s, xf)).toBeCloseTo(xf * autoOrdinate(s, xf), 14);
  });

  it("the autocatalytic curve reverses the order of the reactors and the series beats both", () => {
    const s = 0.01;
    expect(autoCstr(s, 0.5)).toBeLessThan(autoPfr(s, 0.5));
    expect(autoPfr(s, 0.99)).toBeLessThan(autoCstr(s, 0.99));
    const xs = autoMinimumX(s)!;
    expect(xs).toBeCloseTo(0.495, 12);
    // the ordinate is least at X*: neighbours are higher
    expect(autoOrdinate(s, xs)).toBeLessThan(autoOrdinate(s, xs - 0.05));
    expect(autoOrdinate(s, xs)).toBeLessThan(autoOrdinate(s, xs + 0.05));
    for (const xf of [0.9, 0.99]) {
      const t = autoTankThenTube(s, xf)!;
      expect(t).toBeLessThan(Math.min(autoPfr(s, xf), autoCstr(s, xf)));
    }
    expect(autoTankThenTube(s, 0.3)).toBeNull();
    expect(autoMinimumX(1.5)).toBeNull();
  });
});
