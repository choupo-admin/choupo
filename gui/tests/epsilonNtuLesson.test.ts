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
  The effectiveness-NTU chapter (C535, the handbook form).  Every arithmetic
  claim the page makes is RECOMPUTED here from the page's own `epsilonNtu` --
  the closed forms it draws and the engine transcribes -- rather than quoted;
  every statement about the engine is held to a fragment of the engine's
  source (ENTU_CITES); and the page is rendered, so the order of its sections
  is the order asserted.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { describe, expect, it } from "vitest";

import {
  ENTU_CITES, ENTU_LIMITS, ENTU_OPENING, ENTU_QUIZ, ENTU_STEPS,
} from "../src/ui/methods/epsilonNtuLesson.js";
import {
  EpsilonNtuTool, epsilonNtu, limitingEffectiveness, logMean, ntuCounter,
} from "../src/ui/methods/EpsilonNtuTool.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";
import { headingsOf } from "./chapterOrderKit.js";

const SRC = readFileSync(
  new URL("../src/ui/methods/EpsilonNtuTool.tsx", import.meta.url), "utf-8");
const prose = (s: string): string => s.replace(/\s+/g, " ");
const step = (n: number) => ENTU_STEPS.find((s) => s.n === n)!;

const TITLES = [
  "Effectiveness chart", "Heat capacity rates", "Maximum duty and effectiveness",
  "Number of transfer units", "Effectiveness relations by flow arrangement",
  "Outlet temperatures", "Log-mean temperature difference", "LMTD correction factor",
  "Area and effectiveness", "Temperature profile along the area",
];

describe("the chapter is one section per quantity or method", () => {
  it("has ten steps, numbered without a gap, titled by their subject", () => {
    expect(ENTU_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(ENTU_STEPS.map((s) => s.title)).toEqual(TITLES);
  });

  it("opens on a summary: the definition, the relation, the two groups, the LMTD link", () => {
    expect(ENTU_OPENING).toContain("rates a two-stream heat exchanger");
    expect(ENTU_OPENING).toContain("\\(Q = \\varepsilon\\,C_\\mathrm{min}(T_{h,\\mathrm{in}} - T_{c,\\mathrm{in}})\\)");
    expect(ENTU_OPENING).toContain("\\(\\mathrm{NTU} = UA/C_\\mathrm{min}\\)");
    expect(ENTU_OPENING).toContain("\\(C_r = C_\\mathrm{min}/C_\\mathrm{max}\\)");
    expect(ENTU_OPENING).toContain("log-mean temperature difference (LMTD) method");
  });

  it("is written as a handbook: no coaching, no prediction, no second person", () => {
    //  The owner's ruling on tone (docs/design/c535-handbook-chapter.md, section 2, point 7).
    const coaching = /\byou\b|\byour\b|misconception|by the end of|in ten minutes|\bpredict|students? skip|nobody remembers/i;
    const texts = [
      ENTU_OPENING,
      ...ENTU_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", ...(s.where ?? []).map((w) => w.means)]),
      ...ENTU_LIMITS.flatMap((l) => [l.title, l.body]),
      ...ENTU_QUIZ.flatMap((q) => [q.q, q.feedback, q.hint ?? "", ...q.options]),
    ];
    for (const t of texts) expect(t, t.slice(0, 60)).not.toMatch(coaching);
    //  A feedback points back by the section's title (drawn by the skeleton), never by a step number.
    for (const q of ENTU_QUIZ) expect(q.feedback, q.id).not.toMatch(/\(step \d/);
  });

  it("states each definition as a relation", () => {
    expect(step(2).formula).toContain(String.raw`C &= \dot n\, c_p`);
    expect(step(2).formula).toContain(String.raw`C_r &= \frac{C_\mathrm{min}}{C_\mathrm{max}}`);
    expect(step(3).formula).toContain(String.raw`Q_\mathrm{max} &= C_\mathrm{min} (T_{h,\mathrm{in}} - T_{c,\mathrm{in}})`);
    expect(step(3).formula).toContain(String.raw`\varepsilon &= \frac{Q}{Q_\mathrm{max}}`);
    expect(step(4).formula).toContain(String.raw`\mathrm{NTU} = \frac{U A}{C_\mathrm{min}}`);
    expect(step(5).formula).toContain(String.raw`\varepsilon = \dfrac{\mathrm{NTU}}{1 + \mathrm{NTU}}`);
    expect(step(5).formula).toContain(String.raw`\varepsilon = 1 - \exp(-\mathrm{NTU})`);
    expect(step(6).formula).toContain(String.raw`h(T_{h,\mathrm{out}}) = h(T_{h,\mathrm{in}}) - \dfrac{Q}{\dot n_h}`);
    expect(step(7).formula).toContain(String.raw`\Delta T_\mathrm{lm} &= \frac{\Delta T_1 - \Delta T_2}{\ln(\Delta T_1 / \Delta T_2)}`);
    expect(step(8).formula).toContain(String.raw`Q &= U A\, F\, \Delta T_\mathrm{lm}`);
    expect(step(8).formula).toContain(String.raw`F &= \frac{\mathrm{NTU}_\mathrm{cc}(\varepsilon, C_r)}{\mathrm{NTU}}`);
  });

  it("says why C_min sets the maximum, and that ε is no thermodynamic efficiency", () => {
    expect(prose(step(3).body)).toContain("past its partner's inlet temperature");
    expect(prose(step(3).note!)).toContain("not a thermodynamic efficiency");
    //  2026-09-28 (external review, verified): the cap on Q is the SECOND law's.
    expect(prose(step(3).note!)).not.toContain("first-law maximum");
    expect(prose(step(3).note!)).toContain("largest duty the second law allows");
    expect(prose(step(3).note!)).toContain("Only a balanced counter-current");
  });
});

describe("each statement about the engine is in the engine's source", () => {
  const cache = new Map<string, string>();
  const read = (f: string): string => {
    if (!cache.has(f)) cache.set(f, readFileSync(new URL(`../../${f}`, import.meta.url), "utf-8"));
    return cache.get(f)!;
  };
  for (const [name, c] of Object.entries(ENTU_CITES))
    it(`${name}: ${c.file} holds the fragment`, () => {
      expect(read(c.file)).toContain(c.contains);
    });

  it("the prose cites files, never line numbers", () => {
    const lesson = readFileSync(new URL("../src/ui/methods/epsilonNtuLesson.ts", import.meta.url), "utf-8");
    expect(lesson).not.toMatch(/\.(cpp|H):\d/);
    expect(prose(step(1).note!)).toContain("src/unitOperations/heatTransfer/HeatExchanger.cpp");
    expect(prose(step(1).note!)).toContain("src/unitOperations/heatTransfer/htc/ShellTubeDesign.cpp");
  });

  it("names where the engine is not the textbook", () => {
    //  The heat capacity of the inlet phase, at the mean temperature, two passes.
    expect(prose(step(2).body)).toContain("inlet vapour fraction is below 0.5");
    expect(prose(step(2).body)).toContain("arithmetic mean of the stream's inlet and outlet temperatures");
    expect(prose(step(2).note!)).toContain("Textbook form");
    //  passes >= 2 selects the 1-2 relation; an unknown flow word stops the run.
    expect(prose(step(5).body)).toContain("a declared `passes` of 2 or more");
    expect(prose(step(5).note!)).toContain("Differences from the textbook");
    //  The outlets are inverted from the enthalpy, not T_in -+ Q/C.
    expect(prose(step(6).body)).toContain("The outlet states it publishes satisfy the second line");
    //  The log-mean is computed last, on those outlets; 0 when an end difference is not positive.
    expect(prose(step(7).body)).toContain("computes the log-mean difference last, on those outlets");
    expect(prose(step(7).body)).toContain("the reported LMTD is 0");
    //  The unit prints an implied F; the sizing pass evaluates F(R, S).
    expect(prose(step(8).body)).toContain("The exchanger unit does not evaluate \\(F(R, S)\\)");
    expect(prose(step(8).body)).toContain("shellTubeDesign::oneTwoCorrection");
  });
});

describe("the arithmetic the page prints is the arithmetic the code evaluates", () => {
  it("C_r = 0 reduces the three arrangements to 1 − exp(−NTU)", () => {
    for (const NTU of [0.5, 1, 3, 6]) {
      const limit = 1 - Math.exp(-NTU);
      for (const cfg of ["counter", "co", "shell2pass"] as const)
        expect(epsilonNtu(cfg, NTU, 0), `${cfg} at NTU ${NTU}`).toBeCloseTo(limit, 12);
    }
  });

  it("C_r = 1 counter-current is NTU/(1+NTU)", () => {
    for (const NTU of [1, 3, 6, 50])
      expect(epsilonNtu("counter", NTU, 1)).toBeCloseTo(NTU / (1 + NTU), 12);
  });

  it("the limits at infinite area are the ones the section states", () => {
    for (const Cr of [0, 0.25, 0.5, 0.75, 1]) {
      expect(epsilonNtu("counter", 1e6, Cr), `counter at C_r ${Cr}`).toBeCloseTo(1, 5);
      for (const cfg of ["counter", "co", "shell2pass"] as const)
        expect(epsilonNtu(cfg, 1e7, Cr), `${cfg} at C_r ${Cr}`).toBeCloseTo(limitingEffectiveness(cfg, Cr), 5);
    }
    expect(prose(step(5).body)).toContain("\\(1/(1 + C_r)\\)");
    expect(prose(step(5).body)).toContain("\\(2/(1 + C_r + \\sqrt{1 + C_r^2})\\)");
  });

  it("at equal NTU and C_r > 0 the order is counter-current, 1-2, co-current", () => {
    for (const Cr of [0.25, 0.5, 0.75, 1])
      for (const NTU of [0.5, 1, 2.4, 6]) {
        const cc = epsilonNtu("counter", NTU, Cr), s = epsilonNtu("shell2pass", NTU, Cr), co = epsilonNtu("co", NTU, Cr);
        expect(cc, `C_r ${Cr}, NTU ${NTU}`).toBeGreaterThan(s);
        expect(s, `C_r ${Cr}, NTU ${NTU}`).toBeGreaterThan(co);
      }
    expect(prose(step(5).body)).toContain("the order is counter-current, then 1-2, then co-current");
  });

  it("the co-current ceiling at C_r = 0.5 is 0.667, below 0.7", () => {
    expect(epsilonNtu("co", 1e9, 0.5).toFixed(3)).toBe("0.667");
    expect(epsilonNtu("co", 1e9, 0.5)).toBeLessThan(0.7);
    expect(prose(step(9).body)).toContain("its ceiling is 1/(1 + C_r) = 0.667");
  });

  it("the numbers of 'Area and effectiveness' are the page's own curve", () => {
    const e3 = epsilonNtu("counter", 3, 0.5), e6 = epsilonNtu("counter", 6, 0.5);
    expect(e3.toFixed(2)).toBe("0.87");
    expect((e6 - e3).toFixed(2)).toBe("0.10");
    expect(prose(step(9).body)).toContain("the first three transfer units give an effectiveness of 0.87 and the next three add 0.10");
    const q = ENTU_QUIZ.find((x) => x.id === "diminishing-area")!;
    expect(q.options[q.correct]).toContain("0.87 for the first three and 0.10 more");
    //  The shape behind the numbers: each further transfer unit adds less than the one before.
    let prevGain = Infinity;
    for (let n = 1; n <= 6; ++n) {
      const gain = epsilonNtu("counter", n, 0.5) - epsilonNtu("counter", n - 1, 0.5);
      expect(gain, `NTU ${n - 1}->${n}`).toBeLessThan(prevGain);
      prevGain = gain;
    }
  });

  it("ntuCounter inverts the counter-current relation, and the co-current inverse is the one printed", () => {
    for (const Cr of [0, 0.3, 0.8333, 1])
      for (const NTU of [0.2, 1, 2.384, 5])
        expect(ntuCounter(epsilonNtu("counter", NTU, Cr), Cr)).toBeCloseTo(NTU, 9);
    expect(ntuCounter(1, 0.5)).toBe(Infinity);
    //  NTU = −ln[1 − ε(1 + C_r)]/(1 + C_r), the formula of step 9.
    for (const Cr of [0, 0.5, 1])
      for (const NTU of [0.3, 1, 4]) {
        const e = epsilonNtu("co", NTU, Cr);
        expect(-Math.log(1 - e * (1 + Cr)) / (1 + Cr)).toBeCloseTo(NTU, 9);
      }
    expect(step(9).formula).toContain(String.raw`\mathrm{NTU} = -\frac{\ln[1 - \varepsilon\,(1 + C_r)]}{1 + C_r}`);
  });

  it("logMean is the engine's: the common value when equal, 0 when an end difference is not positive", () => {
    expect(logMean(20, 20)).toBe(20);
    expect(logMean(30, 10)).toBeCloseTo(20 / Math.log(3), 12);
    expect(logMean(10, 0)).toBe(0);
    expect(logMean(10, -2)).toBe(0);
  });
});

describe("limits and problems", () => {
  it("keeps every limit, each under its id", () => {
    expect(ENTU_LIMITS.map((l) => l.id)).toEqual(
      ["sensible-only", "constant-U", "no-fouling", "no-pressure-drop", "arrangements"]);
  });

  it("does not let the C_r = 0 curve be mistaken for a phase change the unit models", () => {
    const l = prose(ENTU_LIMITS.find((x) => x.id === "sensible-only")!.body);
    expect(l).toContain("is not something this unit solves");
    expect(l).toContain("is not the duty of a condenser or an evaporator");
    expect(l).toContain("the duty (not only the outlet) rests on a sensible model");
    expect(l).toContain("the same ratio but not the same physics");
    //  The caption under the chart says the same where the curve is drawn.
    expect(prose(SRC)).toContain("models sensible heat only");
    expect(prose(step(5).note!)).toContain("not a state the unit computes for a condensing or boiling stream");
  });

  it("names the fouling, pressure-drop, U and arrangement limits concretely", () => {
    const byId = Object.fromEntries(ENTU_LIMITS.map((l) => [l.id, prose(l.body)]));
    expect(byId["no-fouling"]).toContain("no fouling term");
    expect(byId["no-pressure-drop"]).toContain("reported and not applied");
    //  The unit reads `flow` from a CLOSED set and refuses anything else by name; the page once
    //  claimed a silent fall-back to counter-current (corrected 2026-08-31, asserted absent).
    expect(byId["arrangements"]).toContain("refused by name");
    expect(byId["arrangements"]).not.toContain("silently counter-current rather than refused");
    //  The sentence check_lesson_absence_claims probes, on one source line.
    expect(byId["arrangements"]).toContain("is not implemented, and neither is any multi-shell");
    expect(byId["constant-U"]).toContain("used unchanged along the entire area");
  });

  it("keeps the ids of the five original questions, and every question names a real step", () => {
    const ids = ENTU_QUIZ.map((q) => q.id);
    for (const id of ["why-entu", "cmin", "not-efficiency", "cr-zero", "diminishing-area"])
      expect(ids, id).toContain(id);
    for (const q of ENTU_QUIZ)
      for (const n of q.steps) expect(ENTU_STEPS.some((s) => s.n === n), `${q.id}: step ${n}`).toBe(true);
  });
});

describe("the page is a handbook chapter with a live engine", () => {
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(EpsilonNtuTool)));
  const h = headingsOf(html);
  const h4 = h.filter((x) => x.level === 4).map((x) => x.title);

  it("takes the handbook form: no lead box, no anchor tags, nothing waiting for an answer", () => {
    expect(code).toContain('form: "handbook"');
    expect(code).toContain("question: ENTU_OPENING");
    expect(code).toContain('<LessonDocument tool="entu"');
    expect(code).not.toMatch(/\blead\b/);
    expect(code).not.toContain("gate(");
    expect(html).toContain("data-handbook-opening");
    expect(html).toContain("data-opening-number");
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("In ten minutes");
    expect(html).not.toContain("data-lesson-anchor-tag");
    expect(html).not.toContain("data-waits-for-prediction");
  });

  it("has one section per quantity, in order, then Problems, then Limits and sources", () => {
    expect(h4).toEqual([...TITLES, "Problems", "Limits and sources"]);
  });

  it("puts the chart and its controls first, before its own text", () => {
    const first = html.indexOf('data-handbook-section="chart"');
    const second = html.indexOf('data-handbook-section="capacity-rates"');
    expect(first).toBeGreaterThan(0);
    //  With no engine in this render the bench is in its waiting state; the controls are drawn.
    const chart = html.slice(first, second);
    expect(chart).toContain("area A");
    expect(chart.indexOf("area A")).toBeLessThan(chart.indexOf("Abscissa: the number of transfer units"));
    expect(code).toContain("{ id: \"chart\", title: ENTU_STEPS[0]!.title, pieces: [bench(benchCard), { kind: \"step\", n: 1 }] }");
  });

  it("stands nine worked examples in the sections, each headed 'Example n.' and carrying its origin", () => {
    const ex = h.filter((x) => x.level === 5 && /^Example \d+\. /.test(x.title)).map((x) => x.title);
    expect(ex.map((t) => Number(/^Example (\d+)/.exec(t)![1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (let n = 1; n <= 9; ++n) expect(html, `example ${n}`).toContain(`data-example="${n}"`);
    //  Each example: the engine's run and the page's arithmetic, both marked.
    expect((code.match(/\{marks\("/g) ?? []).length).toBe(9);
    expect(code).toContain('<OriginMark of={["engine", "assumption"]} run={run} set={["the controls of the chart"]} />');
    expect(code).toContain('<OriginMark of="page" arithmetic={arithmetic} />');
    //  No number of a run is typed: an example without its run says so.
    expect(html).toContain("data-example-pending");
  });

  it("gives every chapter key the report names (chapterSlug of the heading)", () => {
    const keys = new Set(h.map((x) => chapterSlug(x.title)));
    for (const k of [
      "effectiveness-chart", "heat-capacity-rates", "maximum-duty-and-effectiveness",
      "number-of-transfer-units", "effectiveness-relations-by-flow-arrangement",
      "outlet-temperatures", "log-mean-temperature-difference", "lmtd-correction-factor",
      "area-and-effectiveness", "temperature-profile-along-the-area", "problems", "limits-and-sources",
    ]) expect(keys, k).toContain(k);
  });

  it("keeps the knobs in a two-column grid beside the chart, one column on a phone", () => {
    //  `minmax(0, 1fr)` and never a bare `1fr` (bin/checkGui's past-the-right-edge arm, 2026-10-10).
    expect(SRC).toContain("const narrow = useNarrowViewport();");
    expect(SRC).toContain('? "minmax(0, 1fr)" : "minmax(200px, 240px) minmax(0, 1fr)"');
    expect(SRC).toContain("gridTemplateColumns: rail");
    expect(SRC).toContain("<Stack gap={8}>{controls}</Stack>");
  });

  it("has ONE page: no second scrolling root, the empty state inside the bench", () => {
    const DOCSRC = readFileSync(resolve(__dirname, "../src/ui/methods/lessonDocument.tsx"), "utf8");
    expect(DOCSRC).toContain('overflowY: "auto"');
    expect((SRC.match(/overflowY: "auto"/g) ?? []).length).toBe(0);
    expect(SRC).toContain("No exchanger point in this run");
    expect((SRC.match(/const doc: LessonDoc = /g) ?? []).length).toBe(1);
    expect(SRC).toContain("steps: ENTU_STEPS, quiz: ENTU_QUIZ, limits: ENTU_LIMITS");
    expect(SRC).not.toContain("ENTU_STEPS.find((s) => s.n === 1)");
  });

  it("still prints the engine's refusal verbatim, and keeps the no-match finding", () => {
    expect(SRC).toContain("{err}");
    expect(SRC).toContain('title="The engine refused this run"');
    expect(SRC).toContain("no configuration matches — a finding");
    expect(SRC).toContain("The engine&apos;s point never moves");
  });
});
