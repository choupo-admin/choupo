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
  The chapter "Shortcut design of a distillation column" (tool `fug`), a
  handbook chapter with a live engine (C535).  What is pinned here:

    * the form: `form: "handbook"`, the opening paragraph, the figure first,
      one section per quantity or method, no lead and no prediction;
    * the subject: keys, relative volatility, Fenske, the non-key distribution,
      Underwood, Gilliland, Kirkbride, the duties, the stage-by-stage column;
    * the engine: every constant and behaviour the text states is read in
      ShortcutColumn.cpp, and the feed the page types is the witness's own;
    * the tone: no second person, no coaching, no line citation in prose;
    * the links: the titles other pages name still resolve to a section.

  WHITESPACE IS NORMALISED before every prose assertion: the strings are
  concatenated across source lines, so an assertion made against the raw text
  would be testing where the formatter put a line break.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  FUG_FORMER_TITLES, FUG_LIMITS, FUG_OPENING, FUG_QUIZ, FUG_STEPS,
} from "../src/ui/methods/fugLesson.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";
import { stripConceptMarks } from "../src/ui/methods/lessonTex.js";

const read = (rel: string): string =>
  readFileSync(new URL(`../../${rel}`, import.meta.url), "utf-8");
const SRC = read("gui/src/ui/methods/FugShortcutTool.tsx");
const ENGINE = read("src/unitOperations/distillation/ShortcutColumn.cpp");
const prose = (s: string): string => stripConceptMarks(s).replace(/\s+/g, " ");

const step = (n: number) => {
  const st = FUG_STEPS.find((s) => s.n === n);
  if (!st) throw new Error(`step ${n} is missing from FUG_STEPS`);
  return st;
};
const ALL_PROSE = prose([
  FUG_OPENING,
  ...FUG_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "",
    ...(s.where ?? []).map((w) => w.means)]),
  ...FUG_LIMITS.flatMap((l) => [l.title, l.body]),
  ...FUG_QUIZ.flatMap((q) => [q.q, ...q.options, q.feedback]),
].join("\n"));

describe("the chapter's sections", () => {
  it("has nine steps, numbered without a gap, each titled by its quantity or method", () => {
    expect(FUG_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(FUG_STEPS.map((s) => s.title)).toEqual([
      "Key components and specification of the separation",
      "Relative volatility",
      "Minimum number of stages: the Fenske equation",
      "Distribution of the non-key components",
      "Minimum reflux ratio: the Underwood equations",
      "Number of stages at an operating reflux ratio: the Gilliland correlation",
      "Feed stage: the Kirkbride equation",
      "Product temperatures and duties",
      "Comparison with a stage-by-stage column",
    ]);
  });

  it("every title is short enough that its chapter key is the whole title", () => {
    for (const s of FUG_STEPS) {
      expect(s.title.length, s.title).toBeLessThanOrEqual(80);
      expect(chapterSlug(s.title).length, s.title).toBeLessThan(80);
    }
  });

  it("every step carries a body, and every step but the last a formula with its symbols", () => {
    for (const s of FUG_STEPS) {
      expect(s.body.length, `step ${s.n}`).toBeGreaterThan(200);
      if (s.n < 9) {
        expect(s.formula, `step ${s.n}`).toBeTruthy();
        expect(s.where, `step ${s.n}`).toBeDefined();
      }
    }
  });

  it("no formula line of a raw literal ends with a bare backslash", () => {
    for (const s of FUG_STEPS)
      for (const line of (s.formula ?? "").split("\n"))
        expect(/(^|[^\\])\\$/.test(line), `step ${s.n}: ${line}`).toBe(false);
  });

  it("the opening paragraph is the chapter's summary", () => {
    const o = prose(FUG_OPENING);
    for (const w of ["light key", "heavy key", "Fenske", "Underwood", "Gilliland",
      "Kirkbride", "bubble point of the feed", "benzene and toluene"])
      expect(o).toContain(w);
  });
});

describe("each relation, as the engine evaluates it and as a handbook prints it", () => {
  it("specification: two recoveries, both to the distillate, strictly between 0 and 1", () => {
    const s = prose(step(1).body);
    expect(s).toContain("each the fraction of that key's feed that leaves in the distillate");
    expect(s).toContain("strictly between 0 and 1");
    expect(ENGINE).toContain("recoveryLK / recoveryHK must be in (0,1)");
    expect(ENGINE).toMatch(/rLK = oper->lookupScalar\("recoveryLK"\);\s*\/\/ LK fraction to distillate/);
    expect(ENGINE).toMatch(/rHK = oper->lookupScalar\("recoveryHK"\);\s*\/\/ HK fraction to distillate/);
  });

  it("relative volatility: one evaluation at the feed bubble point, against a geometric mean", () => {
    const s = prose(step(2).body);
    expect(s).toContain("bubble point of the feed composition at the column pressure");
    expect(s).toContain("geometric mean");
    expect(step(2).formula).toContain(String.raw`\frac{K_i}{K_\mathrm{HK}}`);
    expect(step(2).formula).toContain(String.raw`\sqrt{\alpha_\mathrm{top}\,\alpha_\mathrm{bot}}`);
    expect(ENGINE).toContain("BubblePoint::compute(thermo, z, P, Tf)");
    expect(ENGINE).toContain("alpha[i] = K[i] / Khk");
    //  the declared temperature is the initial guess and never the fallback
    expect(s).toContain("never used in its place");
    expect(ENGINE).toContain("const scalar Tref = bub.T;");
    //  the two errors the text names
    expect(ENGINE).toContain("heavy-key K-value is zero");
    expect(ENGINE).toContain("if (aLK <= 1.0)");
    expect(prose(step(2).note ?? "")).toContain("azeotrope");
  });

  it("Fenske: the engine's form in recoveries beside the mole-fraction form", () => {
    const f = step(3).formula ?? "";
    expect(f).toContain(String.raw`\frac{r_\mathrm{LK}}{1 - r_\mathrm{LK}} \cdot \frac{1 - r_\mathrm{HK}}{r_\mathrm{HK}}`);
    expect(f).toContain(String.raw`\left(\frac{x_\mathrm{LK}}{x_\mathrm{HK}}\right)_{\!D}`);
    expect(f).toContain(String.raw`\frac{\ln S}{\ln \alpha_\mathrm{LK}}`);
    expect(ENGINE).toContain(
      "std::log((rLK / (1.0 - rLK)) * ((1.0 - rHK) / rHK))");
    const s = prose(step(3).body);
    expect(s).toContain("total reflux");
    expect(s).toContain("lower bound");
    expect(s).toContain("includes the partial reboiler");
  });

  it("distribution: applied to every component, at total reflux, and reused below it", () => {
    expect(step(4).formula).toContain(
      String.raw`\frac{r_\mathrm{HK}}{1 - r_\mathrm{HK}}\,\alpha_i^{N_\mathrm{min}}`);
    expect(ENGINE).toContain("const scalar ratio = hkRatio * std::pow(alpha[i], Nmin);");
    expect(ENGINE).toContain("d[i] = fi * ratio / (1.0 + ratio);");
    const s = prose(step(4).body);
    expect(s).toContain("the keys included");
    expect(s).toContain("distribution at total reflux");
    expect(s).toContain("Underwood sum at minimum reflux");
  });

  it("Underwood: both equations, the single root between the keys and its search", () => {
    const f = step(5).formula ?? "";
    expect(f).toContain(String.raw`\sum_i \frac{\alpha_i z_i}{\alpha_i - \theta} &= 1 - q`);
    expect(f).toContain(String.raw`R_\mathrm{min} + 1 &= \sum_i \frac{\alpha_i\,x_{D,i}}{\alpha_i - \theta}`);
    expect(f).toContain(String.raw`q &= 1 - v_\mathrm{f}`);
    const s = prose(step(5).body);
    expect(s).toContain("pinch");
    expect(s).toContain("by bisection, up to 200 halvings");
    expect(ENGINE).toContain("scalar lo = 1.0 + 1.0e-6, hi = aLK - 1.0e-6");
    expect(ENGINE).toContain("for (int it = 0; it < 200; ++it)");
    expect(ENGINE).toContain("if (std::abs(g) < 1.0e-10)");
    expect(ENGINE).toContain("const scalar q = 1.0 - vf;");
    expect(ENGINE).toContain("if (Rmin < 0.0) Rmin = 0.0;");
    expect(s).toContain("constant molar overflow");
  });

  it("Underwood: the distributed non-key, handbook procedure against the engine's error", () => {
    const n = prose(step(5).note ?? "");
    expect(n).toContain("one root between each pair of adjacent distributing volatilities");
    expect(n).toContain("The engine implements the single-root form");
    expect(n).toContain("names the component");
    expect(ENGINE).toContain("non-key lies BETWEEN the keys");
    expect(ENGINE).toContain("does not change sign across the bracket");
    expect(ENGINE).toContain("did not reach a root in 200 halvings");
  });

  it("Gilliland: empirical, Molokanov's closed form with the engine's constants, a declared R", () => {
    const f = step(6).formula ?? "";
    expect(f).toContain(String.raw`X &= \frac{R - R_\mathrm{min}}{R + 1}`);
    expect(f).toContain(String.raw`Y &= \frac{N - N_\mathrm{min}}{N + 1}`);
    expect(f).toContain("54.4");
    expect(f).toContain("117.2");
    expect(f).toContain(String.raw`N &= \frac{N_\mathrm{min} + Y}{1 - Y}`);
    expect(ENGINE).toContain("(1.0 + 54.4 * X) / (11.0 + 117.2 * X)");
    expect(ENGINE).toContain("const scalar N = (Y + Nmin) / (1.0 - Y);");
    const s = prose(step(6).body);
    expect(s).toContain("The correlation is empirical");
    expect(s).toContain("Molokanov");
    expect(s).toContain("refluxRatio");
    expect(s).toContain("refluxFactor");
    expect(ENGINE).toContain("no operating reflux declared");
    expect(ENGINE).toContain("if (R <= Rmin)");
    //  the range the text attributes to the engine's message is in that message
    expect(s).toContain("1.1 to 1.5");
    expect(ENGINE).toContain("economic optimum is commonly cited at 1.1-1.5");
  });

  it("Kirkbride: the exponent, the split of N and the feed stage counted from the top", () => {
    const f = step(7).formula ?? "";
    expect(f).toContain("0.206");
    expect(f).toContain(String.raw`\frac{x_{B,\mathrm{LK}}}{x_{D,\mathrm{HK}}}`);
    expect(ENGINE).toContain("std::pow(std::max(inside, 1.0e-12), 0.206)");
    expect(ENGINE).toContain("const scalar N_S = N / (1.0 + NR_NS);");
    expect(ENGINE).toMatch(/feedStage = N - N_S;\s*\/\/ counted from the top/);
    expect(ENGINE).toContain("if (xD[iHK] > 0.0 && z[iLK] > 0.0)");
    const s = prose(step(7).body);
    expect(s).toContain("empirical");
    expect(s).toContain("counted from the top");
    expect(s).toContain("publishes no feed stage");
  });

  it("duties: products at their own bubble points, condenser on (R + 1) D, reboiler by balance", () => {
    const s = prose(step(8).body);
    expect(s).toContain("its own bubble point");
    expect(s).toContain("partial condenser");
    expect(ENGINE).toContain("BubblePoint::compute(thermo, xD, P, Tref)");
    expect(ENGINE).toContain(": -(R + 1.0) * D * lambdaD;");
    expect(ENGINE).toContain('kpis_["Q_reboiler_kW"]  = dH - Q_cond;');
    expect(ENGINE).toContain("PARTIAL CONDENSER");
  });

  it("the comparison names its three unseparated causes and both stage conventions", () => {
    const s = prose(step(9).body);
    expect(s).toContain("scatter of the Gilliland correlation");
    expect(s).toContain("constant relative volatility");
    expect(s).toContain("rounding to a whole stage");
    expect(s).toContain("unseparated");
    expect(s).toContain("include the partial reboiler and exclude the total condenser");
  });
});

describe("the tone is a handbook's", () => {
  it("has no second person, no coaching and no slogan", () => {
    expect(ALL_PROSE).not.toMatch(/\byou(r|rs)?\b/i);
    for (const w of ["ten minutes", "misconception", "by the end of", "predict",
      "honest", "quietly", "blunt", "fiddly", "buys"])
      expect(ALL_PROSE.toLowerCase(), w).not.toContain(w);
    const page = prose(SRC.slice(SRC.indexOf("export function FugShortcutTool")));
    expect(page).not.toMatch(/>[^<{]*\byou(r)?\b[^<{]*</i);
  });

  it("cites the engine by file, never by line, and names no case with a tutorials/ prefix", () => {
    expect(ALL_PROSE).not.toMatch(/\.(cpp|H):\d/);
    expect(SRC).not.toMatch(/tutorials\/\{FUG_/);
  });

  it("types no number of the separation: the numerals are the engine's constants", () => {
    const body = FUG_STEPS.flatMap((s) => [s.body, s.note ?? ""]).join("\n")
      .replace(/\\\([^)]*?\\\)/g, "");            // inline math
    const numerals = body.match(/\b\d+\.\d+\b/g) ?? [];
    expect([...new Set(numerals)].sort()).toEqual(["1.1", "1.5"]);
  });

  it("titles each limit by a noun phrase and keeps every limit id", () => {
    expect(FUG_LIMITS.map((l) => l.id)).toEqual([
      "constant-alpha", "one-near-ideal-witness", "constant-molar-overflow",
      "gilliland-is-a-fit", "kirkbride-feed-stage", "stage-count-not-a-design",
      "equilibrium-stages", "no-profiles",
    ]);
    for (const l of FUG_LIMITS) {
      expect(l.title, l.id).not.toMatch(/[.,;]|\b(is|are|not)\b/);
      expect(l.body.length, l.id).toBeGreaterThan(80);
    }
    const byId = (id: string) => prose(FUG_LIMITS.find((l) => l.id === id)!.body);
    expect(byId("constant-alpha")).toContain("azeotrope");
    expect(byId("gilliland-is-a-fit")).toContain("Gilliland 1940");
    expect(byId("gilliland-is-a-fit")).toContain("Molokanov");
    expect(byId("kirkbride-feed-stage")).toContain("0.206");
    expect(byId("equilibrium-stages")).toContain("Murphree");
  });
});

describe("the problems", () => {
  it("keeps the five ids and points each at a step the chapter has", () => {
    expect(FUG_QUIZ.map((q) => q.id)).toEqual(
      ["keys", "fenske", "underwood", "gilliland", "design-verify"]);
    for (const q of FUG_QUIZ) for (const n of q.steps)
      expect(FUG_STEPS.some((s) => s.n === n), `${q.id} -> step ${n}`).toBe(true);
  });
  it("points back by title, never by a step number in the feedback", () => {
    for (const q of FUG_QUIZ) expect(q.feedback).not.toMatch(/\(step \d\)/);
  });
});

describe("the titles other pages link to still lead to a section", () => {
  it("every former title maps to a title the chapter has", () => {
    const now = new Set(FUG_STEPS.map((s) => s.title));
    expect(Object.keys(FUG_FORMER_TITLES)).toHaveLength(5);
    for (const [was, is] of Object.entries(FUG_FORMER_TITLES)) {
      expect(now.has(is), `${was} -> ${is}`).toBe(true);
      expect(now.has(was), `${was} is still a title`).toBe(false);
    }
  });
  it("the two titles the feed-stage and column-network pages name are among them", () => {
    expect(FUG_FORMER_TITLES).toHaveProperty(
      "Fenske: the fewest stages the separation can ever take");
    expect(FUG_FORMER_TITLES).toHaveProperty(
      "What the shortcut buys, and what it cannot tell you");
  });
});

describe("the tool draws it as a handbook chapter", () => {
  it("is a handbook LessonDoc drawn by the one renderer", () => {
    expect(SRC).toContain("<LessonDocument");
    expect(SRC).toContain('tool="fug"');
    expect(SRC).toContain('form: "handbook"');
    expect(SRC).toContain("question: FUG_OPENING");
    expect(SRC).toContain("steps: FUG_STEPS");
    expect(SRC).toContain("limits: FUG_LIMITS");
    expect(SRC).toContain("openingNumber:");
    expect(SRC).not.toContain("MethodSetupRail");
    // the scroll container is the renderer's, not a private one
    expect(SRC).not.toContain('overflowY: "auto"');
  });

  it("has no lead, no prediction gate and no anchor tag", () => {
    const doc = SRC.slice(SRC.indexOf("const doc: LessonDoc"));
    expect(doc).not.toMatch(/\blead:/);
    expect(doc).not.toContain("sections:");
    expect(SRC).not.toContain("predictions");
    expect(SRC).not.toContain('kind: "predict"');
    expect(SRC).not.toContain("data-waits-for-prediction");
    expect(SRC).not.toMatch(/\banchor: "/);
  });

  it("puts the figure first, before the text of the first section", () => {
    const blocks = prose(SRC.slice(SRC.indexOf("const blocks: LessonBlock[]"),
      SRC.indexOf("const doc: LessonDoc")));
    expect(blocks.indexOf("bench(benchCurve)")).toBeGreaterThan(-1);
    expect(blocks.indexOf("bench(benchCurve)"))
      .toBeLessThan(blocks.indexOf('{ kind: "step", n: 1 }'));
    //  one section per step, in order, and the ladder in the last
    const order = ["specification", "relative-volatility", "fenske", "distribution",
      "underwood", "gilliland", "kirkbride", "duties", "stage-by-stage"];
    let at = -1;
    for (const id of order) {
      const i = blocks.indexOf(`"${id}"`);
      expect(i, id).toBeGreaterThan(at);
      at = i;
    }
    expect(blocks.indexOf("bench(benchLadder)")).toBeGreaterThan(at);
  });

  it("states the figure's axes, units and pressure in its caption", () => {
    const fig = prose(SRC.slice(SRC.indexOf("const benchCurve"), SRC.indexOf("const exampleProducts")));
    expect(fig).toContain("Number of equilibrium stages N against the reflux ratio R = L/D");
    expect(fig).toContain("101325 Pa");
    expect(fig).toContain("<StagesVsRefluxPlot");
  });

  it("carries ten worked examples, numbered in order, each with an origin mark", () => {
    const heads = [...SRC.matchAll(/<Example n=\{(\d+)\} title="([^"]+)">\s*(\S+)/g)];
    expect(heads.map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const m of heads) {
      expect(["{liveMark}", "<OriginMark"], `Example ${m[1]}`).toContain(m[3]);
      expect(chapterSlug(`Example ${m[1]}. ${m[2]}`).length, m[2]!).toBeLessThan(80);
    }
  });

  it("the page's arithmetic repeats the engine's relations and feeds no plot", () => {
    expect(SRC).toContain("(1 + 54.4 * X) / (11 + 117.2 * X)");
    expect(SRC).toContain("0.206");
    const plot = SRC.slice(SRC.indexOf("<StagesVsRefluxPlot"), SRC.indexOf("{provenance}"));
    for (const fn of ["fenske(", "molokanovY(", "underwoodRmin(", "kirkbrideRatio("])
      expect(plot, fn).not.toContain(fn);
  });

  it("types the feed the witness declares", () => {
    const feed = read("tutorials/steady/distillation/shortcut01_benzene_toluene/0/feed");
    expect(feed).toMatch(/benzene\s+50 kmol\/h;/);
    expect(feed).toMatch(/toluene\s+50 kmol\/h;/);
    expect(feed).toMatch(/\nT\s+365 K;/);
    expect(feed).toMatch(/\nP\s+101325 Pa;/);
    expect(feed).not.toMatch(/\nvf\s/);
    expect(SRC).toContain("const FEED = { F_kmol_h: 100, zLK: 0.5, zHK: 0.5, q: 1 } as const;");
    expect(prose(SRC)).toContain("101325 Pa, liquid at 365 K");
    expect(prose(FUG_OPENING)).toContain("100 kmol/h at 101325 Pa");
  });

  it("keeps the text on screen when the engine has produced nothing", () => {
    expect(SRC).toContain("No shortcut result is available");
    expect(SRC.match(/<LessonDocument/g) ?? []).toHaveLength(1);
  });

  it("keeps the engine's own record and its error messages, as published", () => {
    expect(SRC).toContain(
      'title="The engine records this run as a declared approximation"');
    expect(SRC).toContain("{d.locus}");
    expect(SRC).toContain("{f.label}: {f.message}");
    expect(SRC).toContain(
      'title="The stage counts tried do not reach the separation"');
    const src = prose(SRC);
    expect(src).toContain("evaluated at the feed bubble point");
    expect(src).toContain("empirical correlation");
    expect(src).toContain("constant molar overflow");
    expect(src).toContain("stage count, not a design");
  });

  it("puts the controls in a two-column grid beside each plot", () => {
    const grid = 'gridTemplateColumns: "minmax(200px, 240px) 1fr"';
    expect(SRC.match(/gridTemplateColumns: "minmax\(200px, 240px\) 1fr"/g) ?? [])
      .toHaveLength(2);
    expect(SRC.indexOf(grid)).toBeLessThan(SRC.indexOf("<StagesVsRefluxPlot"));
  });
});
