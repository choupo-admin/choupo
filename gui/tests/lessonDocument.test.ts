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
  lessonDocument -- the one chapter renderer (C535 S1): fixed h4 titles in a
  fixed order, ascending steps, quiz, limits and references placed by the
  renderer, an empty section drawing no heading.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { METHOD_FAMILIES } from "../src/ui/methods/registry.js";
import { LessonDocument, type LessonDoc } from "../src/ui/methods/lessonDocument.js";
import { WhyDidItNotDryTool } from "../src/ui/methods/WhyDidItNotDryTool.js";
import { WHY_LIMITS, WHY_QUIZ, WHY_STEPS } from "../src/ui/methods/whyDidItNotDryLesson.js";

const wrap = (c: () => JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(c)));
const h4s = (html: string): string[] =>
  [...html.matchAll(/<h4[^>]*>(.*?)<\/h4>/g)].map((m) => m[1]!);

describe("LessonDocument on the diagnose chapter", () => {
  const html = wrap(WhyDidItNotDryTool);

  it("draws the h4 titles in the fixed order", () => {
    expect(h4s(html)).toEqual([
      "The question", "Try it with the engine", "What you see", "Why it goes wrong",
      "Check yourself", "Limits and sources",
    ]);
  });

  it("numbers the steps in ascending order", () => {
    const ns = [...html.matchAll(/<h5[^>]*>(\d+) · /g)].map((m) => Number(m[1]));
    expect(ns).toEqual([1, 2, 3, 4]);
  });

  it("places the quiz, the limits and the references", () => {
    expect(html).toContain("Check your understanding");
    expect(html).toContain("data-lesson-limits");
    expect(html).toContain("data-lesson-references");
    expect(WHY_QUIZ.length).toBeGreaterThan(0);
    expect(WHY_LIMITS.length).toBeGreaterThan(0);
  });
});

describe("LessonDocument omits an empty section", () => {
  it("draws no heading for a section without pieces", () => {
    const doc: LessonDoc = {
      title: "T", question: "Q", steps: WHY_STEPS, quiz: [], limits: [],
      sections: {
        question: [{ kind: "step", n: 1 }], try: [], see: [], why: [{ kind: "step", n: 4 }],
      },
    };
    const html = wrap(() => createElement(LessonDocument, { tool: "why-did-it-not-dry", doc }));
    expect(h4s(html)).toEqual(["The question", "Why it goes wrong", "Limits and sources"]);
    expect(html).not.toContain("Check yourself");
  });
});

describe("LessonDocument lead (the ten-minute box)", () => {
  const base: LessonDoc = {
    title: "T", question: "QUESTION-TEXT", steps: WHY_STEPS, quiz: [], limits: [],
    sections: { question: [{ kind: "step", n: 1 }], try: [], see: [], why: [] },
  };
  const draw = (doc: LessonDoc): string =>
    wrap(() => createElement(LessonDocument, { tool: "why-did-it-not-dry", doc }));
  const dir = join(__dirname, "../src/ui/methods");
  const declaresLead = (f: string): boolean =>
    /^\s+lead[:,]/m.test(readFileSync(join(dir, f), "utf8"));

  it("renders the lead once, titled, after the question text and before the first step", () => {
    const html = draw({ ...base, lead: "LEAD-TEXT" });
    expect(html.split("LEAD-TEXT").length - 1).toBe(1);
    expect(html.split("In ten minutes").length - 1).toBe(1);
    const q = html.indexOf("QUESTION-TEXT");
    const l = html.indexOf("LEAD-TEXT");
    const step = html.indexOf("data-lesson-section=\"question\"");
    expect(q).toBeLessThan(l);
    expect(l).toBeLessThan(step);
  });

  it("renders no empty box for a doc without a lead", () => {
    const html = draw(base);
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("In ten minutes");
  });

  it("every chapter that renders through LessonDocument declares a lead", () => {
    const files = readdirSync(dir).filter((f) => f.endsWith("Tool.tsx"))
      .filter((f) => /<LessonDocument\b/.test(readFileSync(join(dir, f), "utf8")));
    expect(files.length).toBeGreaterThanOrEqual(9);
    for (const f of files) expect(declaresLead(f), `${f} has no lead`).toBe(true);
  });

  it("every tool of every family sits in a chapter that declares a lead", () => {
    const ws = readFileSync(join(__dirname, "../src/ui/MethodsWorkspace.tsx"), "utf8");
    for (const fam of METHOD_FAMILIES) {
      for (const s of fam.steps) {
        const m = new RegExp(`tool === "${s.tool}" \\? \\(?\\s*<(\\w+)`).exec(ws);
        expect(m, `no component found for ${s.tool}`).not.toBeNull();
        expect(declaresLead(`${m![1]}.tsx`), `${m![1]} has no lead`).toBe(true);
      }
    }
  });
});

describe("LessonDocument prose paragraphs (a blank line splits)", () => {
  const mk = (body: string, question = "Q"): LessonDoc => ({
    title: "T", question, steps: [{ ...WHY_STEPS[0]!, body }], quiz: [], limits: [],
    sections: { question: [{ kind: "step", n: WHY_STEPS[0]!.n }], try: [], see: [], why: [] },
  });
  const draw = (doc: LessonDoc): string =>
    wrap(() => createElement(LessonDocument, { tool: "why-did-it-not-dry", doc }));

  it("a body with a blank line gives two paragraphs, each kept", () => {
    const html = draw(mk("FIRST-PARA text.\n\nSECOND-PARA text."));
    expect(html).toContain("data-lesson-paragraphs");
    const m = /data-lesson-paragraphs[^>]*>(.*?)<\/div>/s.exec(html)!;
    expect([...m[1]!.matchAll(/<p\b/g)].length).toBe(2);
    expect(m[1]).toContain("FIRST-PARA");
    expect(m[1]).toContain("SECOND-PARA");
  });

  it("a body without one renders as one paragraph, no wrapper", () => {
    const html = draw(mk("ONLY-PARA text."));
    expect(html).not.toContain("data-lesson-paragraphs");
    expect(html).toContain("ONLY-PARA text.");
  });

  it("the question splits too", () => {
    expect(draw(mk("b", "Q-ONE.\n\nQ-TWO."))).toContain("data-lesson-paragraphs");
  });
});
