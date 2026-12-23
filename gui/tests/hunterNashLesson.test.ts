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

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  HUNTER_NASH_LIMITS, HUNTER_NASH_OPENING, HUNTER_NASH_QUIZ, HUNTER_NASH_STEPS,
} from "../src/ui/methods/hunterNashLesson.js";

const SRC = readFileSync(
  new URL("../src/ui/methods/TieTriangleTool.tsx", import.meta.url), "utf-8");
const LESSON = readFileSync(
  new URL("../src/ui/methods/hunterNashLesson.ts", import.meta.url), "utf-8");
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
const prose = (s: string): string => s.replace(/\s+/g, " ");
const step = (n: number) => HUNTER_NASH_STEPS.find((s) => s.n === n)!;

describe("the extraction chapter: one section per quantity or method", () => {
  it("has ten sections, numbered without a gap and titled by their subject", () => {
    expect(HUNTER_NASH_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(HUNTER_NASH_STEPS.map((s) => s.title)).toEqual([
      "Triangular diagram",
      "Lever rule and the mixing point",
      "Binodal curve and tie lines",
      "Plait point",
      "Single equilibrium stage",
      "Cascade of extraction stages",
      "Difference point",
      "Stepping off stages (Hunter-Nash)",
      "Minimum solvent-to-feed ratio",
      "Assumptions of the engine's extractor",
    ]);
  });

  it("opens with a summary that states the relation and the system", () => {
    expect(HUNTER_NASH_OPENING).toContain(String.raw`\\(\\Delta = F - E_1 = R_N - S\\)`.replace(/\\\\/g, "\\"));
    expect(prose(HUNTER_NASH_OPENING)).toContain("water (carrier), ethanol (solute) and benzene (solvent)");
    expect(prose(HUNTER_NASH_OPENING)).toContain("mole fractions");
  });

  it("states the lever rule with its formula", () => {
    expect(step(2).formula).toContain("M = F + S");
    expect(step(2).formula).toContain(String.raw`\frac{S}{F} = \frac{\overline{FM}}{\overline{MS}}`);
  });

  it("states the two-liquid equilibrium as the engine solves it", () => {
    //  Equal activities and the balance; the Gibbs minimisation and the
    //  Newton finish are named with their files.
    expect(step(3).formula).toContain(String.raw`x_i^{\alpha}\,\gamma_i^{\alpha} = x_i^{\beta}\,\gamma_i^{\beta}`);
    expect(prose(step(3).note!)).toContain("minimizing the Gibbs energy of mixing");
    expect(prose(step(3).note!)).toContain("LiquidLiquidSplit.H");
    expect(prose(step(3).note!)).toContain("PropertyScanTernary.cpp");
    expect(prose(step(3).note!)).toContain("the page joins no curve through them");
  });

  it("gives the difference point its formula and says why it may lie outside the triangle", () => {
    expect(step(7).formula).toContain(String.raw`\Delta = F - E_1 = R_j - E_{j+1} = R_N - S`);
    expect(prose(step(7).note!)).toContain("a difference of flows and not a mixture");
    expect(prose(step(7).note!)).toContain("outside the triangle");
  });

  it("names where the engine is not the textbook", () => {
    //  Mole basis; rating against design; the recovery's denominator; the
    //  product-ratio KPI that is not a tie-line distribution ratio.
    expect(prose(step(1).note!)).toContain("mass fractions");
    expect(prose(step(5).note!)).toContain("in the feed and in the solvent");
    expect(prose(step(6).note!)).toContain("The engine rates a cascade");
    expect(prose(step(6).note!)).toContain("relaxation factor 0.5");
    expect(prose(step(6).note!)).toContain("not in equilibrium");
    expect(prose(step(8).note!)).toContain("interpolates no tie line");
    expect(prose(step(9).note!)).toContain("The engine evaluates no minimum solvent rate");
  });

  it("is written as a handbook: no coaching voice, no line numbers in prose", () => {
    const text = prose([HUNTER_NASH_OPENING,
      ...HUNTER_NASH_STEPS.flatMap((s) => [s.title, s.body, s.note ?? ""]),
      ...HUNTER_NASH_LIMITS.flatMap((l) => [l.title, l.body]),
      ...HUNTER_NASH_QUIZ.flatMap((q) => [q.q, q.feedback, ...q.options])].join(" "));
    for (const banned of [/\byou\b/i, /\byour\b/i, /misconception/i, /in ten minutes/i,
      /by the end of/i, /\(step \d/i, /\.(cpp|H):\d/])
      expect(text, `the chapter's text matches ${banned}`).not.toMatch(banned);
  });

  it("types no run number: the lesson file names no case", () => {
    expect(LESSON).not.toContain("extract01_");
    expect(LESSON).not.toContain("ternary03_");
  });
});

describe("the limits are titled by what they limit", () => {
  it("keeps the four ids other things name, and adds two", () => {
    const ids = HUNTER_NASH_LIMITS.map((l) => l.id);
    for (const id of ["ternary", "no-binodal", "engine-stages", "isothermal",
      "predicted-equilibrium", "minimum-solvent-interval"])
      expect(ids, `limit ${id} went missing`).toContain(id);
  });

  it("says the binodal curve is shown by its computed points only", () => {
    const l = HUNTER_NASH_LIMITS.find((x) => x.id === "no-binodal")!;
    expect(prose(l.body)).toContain("the page draws none");
  });

  it("titles no limit by a sentence", () => {
    for (const l of HUNTER_NASH_LIMITS) expect(l.title, l.id).not.toMatch(/[.,:]/);
  });
});

describe("the problems keep their ids and point at sections that exist", () => {
  it("keeps the five ids and adds the minimum solvent", () => {
    expect(HUNTER_NASH_QUIZ.map((q) => q.id)).toEqual(
      ["triangle", "mixing", "tie-lines", "delta", "stepping", "minimum-solvent"]);
    const ns = new Set(HUNTER_NASH_STEPS.map((s) => s.n));
    for (const q of HUNTER_NASH_QUIZ) for (const n of q.steps) expect(ns.has(n), q.id).toBe(true);
  });
});

describe("the page is a handbook chapter with a live engine", () => {
  it("renders through the family skeleton in the handbook form, once", () => {
    expect(CODE).toContain("<LessonDocument tool=\"hunter-nash\"");
    expect(CODE).toContain("form: \"handbook\"");
    expect((CODE.match(/const doc: LessonDoc = /g) ?? []).length).toBe(1);
    expect((CODE.match(/<LessonDocument /g) ?? []).length).toBe(1);
    expect(CODE).not.toContain("MethodSetupRail");
  });

  it("has no lead, no prediction gate and no anchor tags", () => {
    expect(CODE).not.toMatch(/\blead\s*[,:]/);
    expect(CODE).not.toContain("data-waits-for-prediction");
    expect(CODE).not.toContain("kind: \"predict\"");
    expect(CODE).not.toMatch(/anchor:/);
  });

  it("puts the diagram first: the first section draws the figure before its text", () => {
    const blocks = CODE.slice(CODE.indexOf("const blocks: LessonBlock[] = ["));
    expect(blocks.indexOf("bench(figure)")).toBeGreaterThan(0);
    expect(blocks.indexOf("bench(figure)")).toBeLessThan(blocks.indexOf("{ kind: \"step\", n: 1 }"));
    //  The figure is drawn whether or not the construction exists yet: the
    //  empty state is a branch INSIDE the figure, never a missing section.
    expect(CODE).toContain("!cons ?");
  });

  it("carries seven worked examples, numbered in order, each with an origin mark", () => {
    const ns = [...CODE.matchAll(/<Example n=\{(\d+)\}/g)].map((m) => Number(m[1]));
    expect(ns).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const parts = CODE.split(/<Example n=\{\d+\}/).slice(1);
    for (const [i, part] of parts.entries()) {
      const body = part.slice(0, part.indexOf("</Example>"));
      expect(body, `Example ${i + 1} marks the engine's run`).toMatch(/<OriginMark of=\{\["engine", "assumption"\]\} run=\{/);
      expect(body, `Example ${i + 1} writes out the page's arithmetic`).toMatch(/<OriginMark of="page"\s+arithmetic=/);
    }
  });

  it("runs the single stage as the cascade case with one stage", () => {
    expect(CODE).toContain("knobOverridesFor({ ...knobs, stages: 1 }, COLUMN_WITNESS)");
  });

  it("names its cases by their bundled identifiers", () => {
    expect(CODE).not.toContain("tutorials/{");
    expect(CODE).toContain("Chapter cases:");
  });
});
