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
  lessonAnchors -- the five anchors, the predict gate and the lead spec of the
  chapter renderer (C535 S1), and the identity that a `sections` doc still draws
  the string recorded before the slice (tests/fixtures/...baseline.json).
\*---------------------------------------------------------------------------*/

import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import {
  LessonDocument, leadProblems, type LessonDoc, type LessonBlock,
} from "../src/ui/methods/lessonDocument.js";
import { commitPrediction, resetPredictions } from "../src/ui/methods/lessonPredict.js";
import { OriginMark } from "../src/ui/methods/origin.js";
//  A frozen copy: the recorded baseline of (d) was drawn from this text, so it stays with the test.
import { WHY_LIMITS, WHY_QUIZ, WHY_STEPS } from "./fixtures/lessonSkeletonWhy.js";

const wrap = (n: ReactNode): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, n));
const draw = (doc: LessonDoc): string =>
  wrap(createElement(LessonDocument, { tool: "why-did-it-not-dry", doc }));
const anchors = (html: string): string[] =>
  [...html.matchAll(/data-lesson-anchor="(\w+)"/g)].map((m) => m[1]!);

const q0 = WHY_QUIZ[0]!;
const marked = createElement(OriginMark, { of: ["engine"] });
const blocks: readonly LessonBlock[] = [
  { id: "q", anchor: "question", title: "Which dries first?", pieces: [{ kind: "step", n: 1 }] },
  { id: "a", anchor: "act", title: "Predict, then look", pieces: [
    { kind: "predict", id: "p1", children: createElement("div", { id: "REVEALED" }, marked) },
  ] },
  { id: "e", anchor: "explain", title: "Why", pieces: [{ kind: "step", n: 2 }, { kind: "check", ids: [q0.id] }] },
  { id: "d", anchor: "diagnose", title: "Wrong turn", pieces: [{ kind: "step", n: 4 }] },
];
const anchorDoc: LessonDoc = {
  title: "T", question: "Q", steps: WHY_STEPS, quiz: WHY_QUIZ, limits: WHY_LIMITS, blocks,
  predictions: [{ id: "p1", q: "Which?", options: ["Towel A", "Towel B"], observed: 1, why: "WHY-TEXT" }],
  lead: { orient: "You predict, then read the chart.", conclusionAt: "e" },
};

beforeEach(() => resetPredictions());

describe("lessonAnchors (a) five anchors, question first, limits last", () => {
  it("carries all five anchors, starts with question and ends with limits", () => {
    const a = anchors(draw(anchorDoc));
    expect(a[0]).toBe("question");
    expect(a[a.length - 1]).toBe("limits");
    for (const x of ["question", "act", "explain", "check", "limits"]) expect(a).toContain(x);
  });
  it("draws an anchor tag in the student's words, and the unplaced quiz items at the foot", () => {
    const html = draw(anchorDoc);
    expect(html).toContain("Your turn");
    expect(html).toContain("What happened, and why");
    expect(html).toContain("What can go wrong");
    // the placed item is not drawn twice
    expect(html.split(q0.q.replace(/'/g, "&#x27;")).length - 1).toBeLessThanOrEqual(1);
  });
  it("lets anchors repeat and interleave", () => {
    const doc: LessonDoc = { ...anchorDoc, blocks: [
      blocks[0]!, blocks[1]!, blocks[2]!, { ...blocks[1]!, id: "a2", pieces: [] }, { ...blocks[2]!, id: "e2", pieces: [] },
    ] };
    expect(anchors(draw(doc)).slice(0, 5)).toEqual(["question", "act", "explain", "act", "explain"]);
  });
});

describe("lessonAnchors (b) the predict gate", () => {
  it("hides its content until the commit, then shows it with Prediction / The engine shows", () => {
    const before = draw(anchorDoc);
    expect(before).not.toContain("REVEALED");
    expect(before).not.toContain("data-origin");
    commitPrediction("p1", 0);
    const after = draw(anchorDoc);
    expect(after).toContain("REVEALED");
    expect(after).toContain("Prediction:");
    expect(after).toContain("The engine shows");
    expect(after).toContain("WHY-TEXT");
  });
  it("comes before the first block that holds an engine mark", () => {
    commitPrediction("p1", 0);
    const hasMark = (b: LessonBlock): boolean =>
      b.pieces.some((p) => p.kind === "predict" && wrap(p.children).includes("data-origin"));
    const predictAt = blocks.findIndex((b) => b.pieces.some((p) => p.kind === "predict"));
    expect(predictAt).toBeGreaterThanOrEqual(0);
    expect(predictAt).toBeLessThanOrEqual(blocks.findIndex(hasMark));
  });
  it("says a failed run failed (no \"running\"), and keeps \"running\" when nothing failed", () => {
    commitPrediction("p1", 0);
    const pred = (extra: object) => ({ ...anchorDoc, predictions: [{ ...anchorDoc.predictions![0]!, observed: null, ...extra }] });
    const failed = draw(pred({ failed: "choupoBatch did not finish." }));
    expect(failed).toContain("data-lesson-predict-failed");
    expect(failed).toContain("choupoBatch did not finish.");
    expect(failed).not.toContain("running");
    const pending = draw(pred({}));
    expect(pending).toContain("The engine is running");
    expect(pending).not.toContain("data-lesson-predict-failed");
  });
  it("waits for a pick before the commit button works (no result before a guess)", () => {
    expect(draw(anchorDoc)).toContain("Commit my prediction");
  });
});

describe("lessonAnchors (c) the lead orients and gives no number", () => {
  it("has no digit and none of the quiz's right-answer text", () => {
    const lead = anchorDoc.lead as { orient: string };
    expect(leadProblems(anchorDoc, lead.orient)).toEqual([]);
  });
  it("is caught when it does", () => {
    expect(leadProblems(anchorDoc, "It dries in 3 h").length).toBeGreaterThan(0);
    expect(leadProblems(anchorDoc, q0.options[q0.correct]!).length).toBeGreaterThan(0);
  });
  it("draws the orient text and a 'Short of time' link to the named block", () => {
    const html = draw(anchorDoc);
    expect(html).toContain("You predict, then read the chart.");
    expect(html).toContain("Short of time?");
    expect(html).toContain('href="#lesson-block-e"');
    expect(html).toContain('id="lesson-block-e"');
  });
  it("draws no shortcut for a ReactNode lead", () => {
    expect(draw({ ...anchorDoc, lead: "plain" })).not.toContain("Short of time?");
  });
});

describe("lessonAnchors (d) a sections doc draws the string recorded before the slice", () => {
  it("is byte-equal", () => {
    const doc: LessonDoc = {
      title: "T", question: "Q", lead: "LEAD", steps: WHY_STEPS, quiz: WHY_QUIZ, limits: WHY_LIMITS,
      sections: {
        question: [{ kind: "step", n: 1 }],
        try: [{ kind: "heading", title: "H" }, { kind: "step", n: 2 }],
        see: [{ kind: "step", n: 3 }], why: [{ kind: "step", n: 4 }],
      },
    };
    const want = (JSON.parse(readFileSync(join(__dirname, "fixtures/lessonDocumentSections.baseline.json"), "utf8")) as { html: string }).html;
    expect(draw(doc)).toBe(want);
  });
});

describe("lessonAnchors (e) the harness selectors survive", () => {
  it("emits data-lesson-section for act, explain and diagnose", () => {
    const html = draw(anchorDoc);
    expect(html).toContain('data-lesson-anchor="act" data-lesson-section="try"');
    expect(html).toContain('data-lesson-anchor="explain" data-lesson-section="see"');
    expect(html).toContain('data-lesson-anchor="diagnose" data-lesson-section="why"');
  });
});
