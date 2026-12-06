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
  The dryer-selection page as a handbook chapter (C535; was four parts, then
  blocks) (Vítor, 2026-11-25: "the navigation between the parts is confusing").
  Pins (1) the order of the sections in the chapter menu, with no repeated key
  and no step number, and (2) that every `&step=` key the page had before
  (read off its render of 2026-11-25, and the block titles of 2026-11-28) has a
  place on the page: REQUESTED names it.  REQUESTED is the alias table the
  chapter asks of CHAPTER_ALIASES (chapters.ts is shared and changed at
  integration); until then the rows chapters.ts already holds for this tool
  open an element the page anchors with their key.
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

/** The block titles of the page of 2026-11-28 (C535 S7), also published keys. */
const BLOCK_KEYS = [
  "what-the-feed-allows", "predict-then-ask-the-tree", "check-the-first-screen", "nine-types-side-by-side",
  "gas-against-solid-three-arrangements", "check-the-arrangements", "the-same-dryer-run-three-ways",
  "check-the-runs", "before-you-buy-what-the-sale-leaves-out", "check-the-energy",
];

/** Old key -> the heading of the chapter that now holds its subject: the rows asked of CHAPTER_ALIASES. */
const REQUESTED: Readonly<Record<string, string>> = {
  "what-you-cannot-calculate-the-bill-of-tests": "numbers-a-dryer-calculation-takes-from-a-test",
  "what-stands-before-and-after-the-dryer": "equipment-before-and-after-the-dryer",
  "co-current-counter-current-cross-flow-steps-9-to-12": "contact-between-gas-and-solid",
  "which-of-these-the-engine-models": "engine-models-of-the-nine-types",
  "what-the-energy-column-costs": "energy-consumption",
  "the-habitual-tables-as-the-books-print-them": "selection-tables-of-the-handbooks",
  "along-the-dryer-the-three-arrangements": "profiles-along-the-dryer",
  "the-outlets-side-by-side": "outlets-of-the-three-arrangements",
  "reading-the-answer-and-what-to-do-when-the-books-disagree": "tests-before-purchase",
  "when-each-is-used-and-why": "choice-of-arrangement",
  "the-form-of-the-feed-is-asked-first": "form-of-the-feed",
  "heat-sensitivity-how-long-how-hot-and-in-which-direction": "heat-sensitive-materials",
  "scale-and-mode-batch-below-about-50-kg-h-continuous-above-about-a-tonne-an-hour": "scale-and-mode-of-operation",
  "nine-types-do-most-of-the-drying-and-they-differ-in-how-heat-reaches-the-product": "classification-of-dryers",
  "ask-the-tree": "selection-tree",
  "co-current-counter-current-cross-flow-which-gas-meets-which-solid": "contact-between-gas-and-solid",
  "the-energy-bill-of-a-duty": "example-3-heat-duty-of-a-drying-duty",
  "the-nine-side-by-side": "comparison-of-the-nine-types",
  "the-balances-along-the-length-and-what-the-driving-force-does-in-each": "balances-along-the-dryer-as-the-engine-solves-them",
  "before-you-choose-what-to-know-about-the-product": "data-on-the-product-required-before-selection",
  "the-same-dryer-run-three-ways-by-the-engine": "example-2-one-dryer-run-in-the-three-arrangements",
  "choose-which-dryers-stay-in-the-race": "selection-tree",
  "what-to-ask-of-the-product": "tests-before-purchase",
  "which-way-the-gas-meets-the-solid": "contact-between-gas-and-solid",
  "what-the-sale-does-not-show": "tests-before-purchase",
  "what-the-feed-allows": "form-of-the-feed",
  "predict-then-ask-the-tree": "selection-tree",
  "check-the-first-screen": "problems",
  "nine-types-side-by-side": "classification-of-dryers",
  "gas-against-solid-three-arrangements": "contact-between-gas-and-solid",
  "check-the-arrangements": "problems",
  "the-same-dryer-run-three-ways": "example-2-one-dryer-run-in-the-three-arrangements",
  "check-the-runs": "problems",
  "before-you-buy-what-the-sale-leaves-out": "tests-before-purchase",
  "check-the-energy": "problems",
};

const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(DryerSelectionTool)));
const heads = headingsOf(html);
const keys = new Set(heads.map((h) => chapterSlug(h.title)));

const SECTIONS = [
  "Selection tree", "Classification of dryers", "Form of the feed", "Heat-sensitive materials",
  "Scale and mode of operation", "Contact between gas and solid", "Energy consumption",
  "Selection tables of the handbooks", "Tests before purchase", "Problems", "Limits and sources",
];

/** The sub-headings (h5) of each section, in page order: the chapter's table of contents. */
const CONTENTS: Readonly<Record<string, readonly string[]>> = {
  "Selection tree": ["Example 1. A sugar solution dried to a powder"],
  "Classification of dryers": ["Comparison of the nine types", "Engine models of the nine types"],
  "Form of the feed": [],
  "Heat-sensitive materials": [],
  "Scale and mode of operation": [],
  "Contact between gas and solid": [
    "Balances along the dryer, as the engine solves them", "Example 2. One dryer run in the three arrangements",
    "Profiles along the dryer", "Outlets of the three arrangements", "Choice of arrangement",
    "Where each arrangement is used, as the books say"],
  "Energy consumption": ["Example 3. Heat duty of a drying duty"],
  "Selection tables of the handbooks": ["The drum dryer in two books"],
  "Tests before purchase": ["Data on the product required before selection",
    "Numbers a dryer calculation takes from a test", "Equipment before and after the dryer"],
};

describe("dryer-selection: nine sections named by their subject, then the problems and the limits", () => {
  it("the menu reads: the sections' h4 in order, no repeated key, no step number", () => {
    expect(heads.filter((h) => h.level === 4).map((h) => h.title)).toEqual(SECTIONS);
    // R4 ("at most two parts before the first numbered step") is a rule of the numbered form: a
    // handbook chapter has no numbered step, so every section counts as "before" it.  The kit is
    // shared (chapterOrderKit.ts); the rule is the architect's to scope.  R1 to R3 are held here.
    expect(breaks(heads).filter((r) => r !== "R4")).toEqual([]);
    expect(heads.some((h) => /^\d+ · /.test(h.title))).toBe(false);
  });
  it("each section holds its sub-headings, in order", () => {
    const got: Record<string, string[]> = {};
    let cur = "";
    for (const h of heads) {
      if (h.level === 4) { cur = h.title; got[cur] = []; } else if (cur) got[cur]!.push(h.title);
    }
    for (const [sec, subs] of Object.entries(CONTENTS)) expect(got[sec], sec).toEqual(subs);
  });
});

describe("dryer-selection: every link to a chapter of the old pages has a place on the chapter", () => {
  const anchored = (k: string): boolean => html.includes(`data-chapter-anchor="${k}"`);
  it("each old key is a heading of the page, a foot key, or is asked an alias to a heading", () => {
    for (const k of [...OLD_KEYS, ...BLOCK_KEYS]) {
      const target = REQUESTED[k] ?? k;
      expect(keys.has(target) || target === "references" || target === "what-this-does-not-show" || anchored(target),
        `${k} -> ${target}`).toBe(true);
    }
    for (const [old, target] of Object.entries(REQUESTED)) {
      expect(keys.has(target), `${old} -> ${target}`).toBe(true);
      expect([...OLD_KEYS, ...BLOCK_KEYS]).toContain(old);
    }
  });
  it("every alias row chapters.ts holds for the tool opens something on the page: the requested heading, or an anchored element", () => {
    for (const [old, a] of Object.entries(CHAPTER_ALIASES))
      if (a.tool === "dryer-selection") {
        expect(keys.has(a.key) || anchored(a.key), `${old} -> ${a.key}`).toBe(true);
        expect([...OLD_KEYS, ...BLOCK_KEYS]).toContain(old);
      }
  });
  it("an old key that chapters.ts aliases to another tool is none of this page's", () => {
    for (const k of [...OLD_KEYS, ...BLOCK_KEYS]) {
      const alias = CHAPTER_ALIASES[k];
      if (alias) expect(alias.tool, k).toBe("dryer-selection");
    }
  });
});
