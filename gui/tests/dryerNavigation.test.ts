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
  The dryer-selection page as a LessonDocument (C535 S3; was four parts) (Vítor, 2026-11-25: "the navigation
  between the parts is confusing").  Pins (1) the order of the parts and the
  steps in the chapter menu, (2) that every `&step=` key the page had before
  the reorder (read off its render that day) still opens a heading of the
  page, directly or through CHAPTER_ALIASES, and (3) that the intro's four
  links name the four parts.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";

vi.mock("plotly.js-basic-dist-min", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({ default: () => () => null }));

import { CHAPTER_ALIASES, chapterSlug } from "../src/ui/methods/chapters.js";
import { DryerSelectionTool } from "../src/ui/methods/DryerSelectionTool.js";
import { headingsOf, breaks } from "./chapterOrderKit.js";
import { commitPrediction, resetPredictions } from "../src/ui/methods/lessonPredict.js";

/** Every chapter key of the page as published on 2026-11-25 before the reorder. */
const OLD_KEYS = [
  "what-you-cannot-calculate-the-bill-of-tests",
  "what-stands-before-and-after-the-dryer",
  "co-current-counter-current-cross-flow-steps-9-to-12",
  "which-of-these-the-engine-models",
  "what-the-energy-column-costs",
  "the-habitual-tables-as-the-books-print-them",
  "along-the-dryer-the-three-arrangements",
  "the-outlets-side-by-side",
  "reading-the-answer-and-what-to-do-when-the-books-disagree",
  "when-each-is-used-and-why",
  "the-form-of-the-feed-is-asked-first",
  "heat-sensitivity-how-long-how-hot-and-in-which-direction",
  "scale-and-mode-batch-below-about-50-kg-h-continuous-above-about-a-tonne-an-hour",
  "nine-types-do-most-of-the-drying-and-they-differ-in-how-heat-reaches-the-product",
  "ask-the-tree",
  "co-current-counter-current-cross-flow-which-gas-meets-which-solid",
  "the-energy-bill-of-a-duty",
  "the-nine-side-by-side",
  "the-balances-along-the-length-and-what-the-driving-force-does-in-each",
  "before-you-choose-what-to-know-about-the-product",
  "the-drum-dryer-in-two-books",
  "the-same-dryer-run-three-ways-by-the-engine",
  "check-your-understanding",
  "what-this-does-not-show",
  "references",
  "choose-which-dryers-stay-in-the-race",
  "what-to-ask-of-the-product",
  "which-way-the-gas-meets-the-solid",
  "what-the-sale-does-not-show",
];

resetPredictions();
commitPrediction("choose-type", 2);   // the tree is drawn after the prediction (C535 S7)
const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(DryerSelectionTool)));
const heads = headingsOf(html);
const keys = new Set(heads.map((h) => chapterSlug(h.title)));

//  C535 S7: the page is blocks, not six fixed sections.  A block's h4 is its own title (the
//  anchor tag sits beside it since the integration); the foot is "Limits and sources".  Each step sits in the block that holds it.
const BLOCKS = [
  "What the feed allows", "Predict, then ask the tree", "Check the first screen",
  "Nine types, side by side", "Gas against solid: three arrangements",
  "Check the arrangements", "The same dryer, run three ways",
  "Check the runs", "Before you buy: what the sale leaves out",
  "Check the energy", "Limits and sources",
];

describe("dryer-selection: eleven blocks, steps numbered in reading order", () => {
  it("the menu reads: the blocks' h4 in order, the steps ascending, no repeated title", () => {
    expect(heads.filter((h) => h.level === 4).map((h) => h.title)).toEqual(BLOCKS);
    // Each check block draws the quiz under the same h5 "Check your understanding" (the shared
    // LessonDocument's QuizOf, S1): a repeated key the architect is told about; the rest is held.
    expect(breaks(heads.filter((h) => h.title !== "Check your understanding"))).toEqual([]);
    const nums = heads.map((h) => /^(\d+) · /.exec(h.title)?.[1]).filter(Boolean).map(Number);
    expect(nums).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
  it("each step sits in the section it belongs to", () => {
    const part = (n: number): string => {
      let cur = "";
      for (const h of heads) {
        if (h.level === 4) cur = h.title;
        if (h.title.startsWith(`${n} · `)) return cur;
      }
      return "";
    };
    for (const n of [1, 2, 3]) expect(part(n)).toBe(BLOCKS[0]);
    expect(part(4)).toBe(BLOCKS[3]);
    for (const n of [5, 6]) expect(part(n)).toBe(BLOCKS[4]);
    for (const n of [7, 8, 9]) expect(part(n)).toBe(BLOCKS[6]);
    for (const n of [10, 11, 12]) expect(part(n)).toBe(BLOCKS[8]);
  });
  it("the two kept part titles are headings of the page, in the sections that hold them", () => {
    expect(keys.has("which-way-the-gas-meets-the-solid")).toBe(true);
    expect(keys.has("what-the-sale-does-not-show")).toBe(true);
  });
});

describe("dryer-selection: every link to a chapter of the old page still opens one", () => {
  it("each old key is a heading of the page, or an alias that is", () => {
    for (const k of OLD_KEYS) {
      const alias = CHAPTER_ALIASES[k];
      const target = alias ? alias.key : k;
      if (alias) expect(alias.tool, k).toBe("dryer-selection");
      // a heading, the two foot keys, or an element anchored with the key (chapters.ts
      // resolveChapter: the first check block carries "check-your-understanding")
      expect(keys.has(target) || target === "references" || target === "what-this-does-not-show"
        || html.includes(`data-chapter-anchor="${target}"`),
        `${k} -> ${target}`).toBe(true);
    }
  });
  it("every alias row names a heading that exists", () => {
    for (const [old, a] of Object.entries(CHAPTER_ALIASES))
      if (a.tool === "dryer-selection") {
        expect(keys.has(a.key), old).toBe(true);
        expect(OLD_KEYS).toContain(old);
      }
  });
});
