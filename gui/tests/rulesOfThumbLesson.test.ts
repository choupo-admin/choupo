/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  The chapter "Design heuristics" (tool rules-of-thumb): its arithmetic, its
  problems against that arithmetic, its form and its tone.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { designCount, deviation, insideRange, screenCosts } from "../src/ui/methods/rulesOfThumbBench.js";
import { RT_LIMITS, RT_OPENING, RT_QUIZ, RT_STEPS } from "../src/ui/methods/rulesOfThumbLesson.js";
import { RULES_OF_THUMB_QUIZ, RULES_OF_THUMB_STEPS } from "../src/ui/methods/rulesOfThumbQuiz.js";

const read = (p: string): string => readFileSync(new URL(`../src/ui/methods/${p}`, import.meta.url), "utf8");

describe("rules-of-thumb: arithmetic and problems", () => {
  it("the design count is the product of the options", () => {
    expect(designCount([3, 4, 2, 3])).toBe(72);
    expect(designCount([3, 2, 4, 3, 2])).toBe(144);
  });
  it("the screen costs and the break-even ratio follow C1 < C0 <=> s/c < 1 - n/N", () => {
    const k = screenCosts(72, 6, 2, 0.05);
    expect(k.full).toBeCloseTo(144, 12);
    expect(k.screened).toBeCloseTo(15.6, 12);
    expect(k.breakEven).toBeCloseTo(1 - 6 / 72, 12);
    const edge = screenCosts(100, 10, 1, 0.9);
    expect(edge.screened).toBeCloseTo(edge.full, 12);
  });
  it("the deviation is taken relative to the simulated value", () => {
    expect(deviation(2.7, 2.25)).toBeCloseTo(0.1667, 4);
    expect(deviation(3.5, 3.0)).toBeCloseTo(1 / 7, 12);
    expect(insideRange(2.7, 1.5, 3.0)).toBe(true);
    expect(insideRange(3.4, 1.5, 3.0)).toBe(false);
  });
  it("each quantitative problem's marked answer is the arithmetic's", () => {
    const byId = (id: string) => RT_QUIZ.find((q) => q.id === id)!;
    const count = byId("count-designs");
    expect(count.options[count.correct]!).toBe(String(designCount([3, 2, 4, 3, 2])));
    const be = byId("break-even");
    expect(Number(be.options[be.correct]!)).toBeCloseTo(screenCosts(144, 9, 1, 0).breakEven, 4);
    const dv = byId("deviation");
    expect(dv.options[dv.correct]!.startsWith(deviation(2.7, 2.25).toFixed(3))).toBe(true);
    expect(dv.options[dv.correct]!.endsWith("inside the range")).toBe(true);
  });
});

describe("rules-of-thumb: form and tone", () => {
  it("keeps the four question ids and stays within seven problems", () => {
    const ids = RT_QUIZ.map((q) => q.id);
    for (const id of ["starting-bet", "safety", "falsify", "single-home"]) expect(ids).toContain(id);
    expect(RT_QUIZ.length).toBeLessThanOrEqual(7);
    expect(RULES_OF_THUMB_QUIZ).toBe(RT_QUIZ);
    expect(RULES_OF_THUMB_STEPS).toBe(RT_STEPS);
  });
  it("the correct option is not always in the same position", () => {
    expect(new Set(RT_QUIZ.map((q) => q.correct)).size).toBeGreaterThanOrEqual(3);
  });
  it("no user-visible string addresses the reader", () => {
    const strings = [
      RT_OPENING,
      ...RT_STEPS.flatMap((s) => [s.title, s.body, ...(s.derivation ?? []).map((d) => d.step)]),
      ...RT_QUIZ.flatMap((q) => [q.q, q.feedback, ...q.options]),
      ...RT_LIMITS.flatMap((l) => [l.title, l.body]),
    ];
    for (const s of strings) expect(s, s).not.toMatch(/\b(you|your|yourself)\b/i);
    const tool = read("RulesOfThumbTool.tsx").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    expect(tool).not.toMatch(/\b(you|your|yourself)\b/i);
  });
  it("the chapter quotes no rule: no number beside a physical unit", () => {
    const UNITS = "m/s|m\\^?2|m\\^?3|kPa|MPa|bar|barg|psi|degC|kW|MW|kJ|kg/h|kmol|mm|cm|s\\^?-1|W/m";
    const re = new RegExp(`\\d+(?:\\.\\d+)?\\s*(?:-|–|to)?\\s*\\d*(?:\\.\\d+)?\\s*(?:${UNITS})\\b`);
    const text = [RT_OPENING, ...RT_STEPS.map((s) => s.body), ...RT_QUIZ.flatMap((q) => [q.q, q.feedback]),
      ...RT_LIMITS.map((l) => l.body)].join("\n");
    expect(text).not.toMatch(re);
  });
  it("the page reads the generated index and keeps its deep links", () => {
    const tool = read("RulesOfThumbTool.tsx");
    expect(tool).toMatch(/new URL\(\s*"docs\/designGuideIndex\.json"/);
    expect(tool).toContain("shown.map(");
    expect(tool).toContain('guideUrl("designGuide"');
    expect(tool).toContain('form: "handbook"');
  });
});
