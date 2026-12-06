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

// activeSetQpLesson -- the chapter "Constrained quadratic programming: the active-set method"
// (tool active-set-qp; C535).  What is pinned:
//   * the form: handbook, seven sections titled by their quantity, six examples, problems last,
//     no second person in any string of the lesson or of the tool;
//   * the arithmetic of the examples and of each numerical problem, recomputed with
//     `activeSetQpMath` (the transcription of the engine's loop).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { ActiveSetQpTool } from "../src/ui/methods/ActiveSetQpTool.js";
import { QP_LIMITS, QP_OPENING, QP_QUIZ, QP_STEPS } from "../src/ui/methods/activeSetQpLesson.js";
import { HAND_WORKED, activeSetQP, type QPProblem } from "../src/ui/methods/activeSetQpMath.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";

const M = join(__dirname, "..", "src", "ui", "methods");
const TOOL = readFileSync(join(M, "ActiveSetQpTool.tsx"), "utf8");
const LESSON = readFileSync(join(M, "activeSetQpLesson.ts"), "utf8");
const noComments = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const html = (): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(ActiveSetQpTool)));

const withG = (g: number[], extra: Partial<QPProblem> = {}): QPProblem => ({ ...HAND_WORKED, g, ...extra });

describe("the chapter's form", () => {
  it("has seven sections, each titled by its quantity, and keys that are the whole title", () => {
    expect(QP_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const s of QP_STEPS) expect(chapterSlug(s.title).length).toBeLessThan(80);
    expect(QP_LIMITS.map((l) => l.id)).toEqual(
      ["picture-is-two-d", "transcription", "no-sqp", "reconciliation-is-not-chemistry", "convex-only"]);
  });

  it("opens with its summary and keeps the question ids of the earlier page", () => {
    expect(QP_OPENING).toMatch(/^A quadratic objective/);
    for (const id of ["working-set", "drop-sign", "blocking", "multiplier-meaning"])
      expect(QP_QUIZ.map((q) => q.id)).toContain(id);
  });

  it("addresses no reader in any string of the lesson or of the tool", () => {
    const text = noComments(TOOL) + noComments(LESSON);
    expect(text).not.toMatch(/\b(you|your|yourself)\b/i);
    expect(text).not.toMatch(/\b(try|notice|watch|imagine|raise)\b\s+[a-z]/);
  });

  it("renders the figure before step 1, six examples, the problems and the limits", () => {
    const h = html();
    expect(h.indexOf("data-active-set-figure")).toBeGreaterThan(0);
    expect(h.indexOf("data-active-set-figure")).toBeLessThan(h.indexOf("The problem is the minimisation"));
    for (let n = 1; n <= 6; n++) expect(h).toContain(`Example ${n}.`);
    expect(h).toContain("Problems");
    expect(h).toContain("Limits and sources");
    expect(h).not.toContain("Check yourself");
  });
});

describe("the arithmetic of the examples", () => {
  const cold = activeSetQP(HAND_WORKED);
  const warm = activeSetQP(HAND_WORKED, [false, true, true]);
  it("cold start: the budget row blocks at 1/3, the step on it ends at (0, 1), multiplier 1", () => {
    expect(cold.steps[0]!.action).toBe("add");
    expect(cold.steps[0]!.alpha).toBeCloseTo(1 / 3, 12);
    expect(cold.steps[1]!.p[0]).toBeCloseTo(-1 / 3, 12);
    expect(cold.steps[1]!.p[1]).toBeCloseTo(1 / 3, 12);
    expect(cold.d[0]).toBeCloseTo(0, 12);
    expect(cold.d[1]).toBeCloseTo(1, 12);
    expect(cold.lambdaIneq[0]).toBeCloseTo(1, 12);
  });
  it("warm start: row 2 (multiplier -2) is released first, then the budget row is added at alpha 1/2", () => {
    expect(warm.steps[0]!.action).toBe("drop");
    expect(warm.steps[0]!.row).toBe(2);
    expect(warm.steps[0]!.lambda).toEqual([-1, -2]);
    expect(warm.steps[1]!.action).toBe("add");
    expect(warm.steps[1]!.alpha).toBeCloseTo(0.5, 12);
  });
});

describe("the numerical problems have the answers they state", () => {
  const q = (id: string) => QP_QUIZ.find((x) => x.id === id)!;
  const right = (id: string): string => q(id).options[q(id).correct]!;

  it("step-length: 1/5", () => {
    const t = activeSetQP({ ...HAND_WORKED, Aineq: [[1, 2]], bineq: [-1], ineqLabels: ["r"] });
    expect(t.steps[0]!.action).toBe("add");
    expect(t.steps[0]!.alpha).toBeCloseTo(0.2, 12);
    expect(right("step-length")).toBe("1/5");
  });
  it("price-of-budget: 0.75 and d = (0.25, 1.25)", () => {
    const t = activeSetQP(withG([-1, -2], { bineq: [-1.5, 0, 0] }));
    expect(t.lambdaIneq[0]).toBeCloseTo(0.75, 12);
    expect(t.d[0]).toBeCloseTo(0.25, 12);
    expect(t.d[1]).toBeCloseTo(1.25, 12);
    expect(right("price-of-budget")).toBe("0.75");
  });
  it("no-binding: no working-set change, the answer is the unconstrained minimum", () => {
    const t = activeSetQP(withG([-0.2, -0.3]));
    expect(t.steps.map((s) => s.action)).toEqual(["step", "optimal"]);
    expect(t.d[0]).toBeCloseTo(0.2, 12);
    expect(right("no-binding")).toBe("0");
  });
  it("normalised-row: 2/sqrt(13)", () => {
    const v = 1 * 2 / Math.hypot(1 * 2, -1 * 3);
    expect(v.toFixed(4)).toBe("0.5547");
    expect(right("normalised-row")).toBe(v.toFixed(4));
  });
  it("decomposition-sum: -(1.2*0.6 - 0.5*0.8) = -0.32", () => {
    const u = -(1.2 * 0.6 + (-0.5) * 0.8);
    expect(u).toBeCloseTo(-0.32, 12);
    expect(right("decomposition-sum")).toBe("-0.32");
  });
  it("puts the right option in different positions", () => {
    expect(new Set(QP_QUIZ.map((x) => x.correct)).size).toBeGreaterThanOrEqual(3);
  });
});

describe("chapter keys (for the alias table)", () => {
  it("prints the key of every section", () => {
    const keys = QP_STEPS.map((s) => chapterSlug(s.title));
    expect(new Set(keys).size).toBe(keys.length);
    console.log(keys.join("\n"));
  });
});
