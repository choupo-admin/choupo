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
  C719 S2: the concept link on screen.  The card opens on a tap or Enter and
  closes on Escape, names the concept and where it is explained, holds no
  definition of its own, and its one action jumps to the section the concept
  index names.  The jump leaves an origin on the return stack, the "Back to"
  line pops it and puts the scroll offset back, and any new reading (menu,
  home, Find) clears the stack.  The real defect these hold: a mistaken tap on
  a phone replacing the page and losing the reader's place (design D3.1, D3.3).
  The test environment has no DOM, so the behaviour is held on the pure
  functions and on static markup; the screens are read in the Playwright
  captures of the slice.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("plotly.js-cartesian-dist-min", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({ default: () => () => null }));
let narrowNow = false;
vi.mock("../src/ui/methods/methodsChrome.js", async (orig) => ({
  ...(await orig<Record<string, unknown>>()), useNarrowViewport: () => narrowNow,
}));

import { guideUrl } from "../src/help/guideLinks.js";
import { definingSentenceOf, stripConceptMarks } from "../src/ui/methods/lessonTex.js";
import {
  CONCEPT_GUIDE_ANCHOR, ConceptCardBody, ConceptLink, ReturnLine, conceptHref, nodeAtPath, restoreScrollAt, scrollerPathOf,
  type ScrollNode,
} from "../src/ui/methods/ConceptLink.js";
import { buildConceptIndex } from "../src/ui/methods/conceptIndex.js";
import { TexText } from "../src/ui/methods/lessonStep.js";
import {
  RETURN_STACK_CAP, clearMethodReturns, getActiveMethodTool, getMethodChapterRequest, getMethodReturn,
  openMethodToolAt, openMethodToolWithReturn, popMethodReturn, setActiveMethodTool, type MethodReturn,
} from "../src/ui/methods/registry.js";

const html = (el: JSX.Element) => renderToStaticMarkup(createElement(MantineProvider, null, el))
  .replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");
const IDX = buildConceptIndex();
const HATTA = IDX.byId.get("hatta-number")!;

const origin = (over: Partial<MethodReturn> = {}): MethodReturn => ({
  tool: "mccabe", toolLabel: "McCabe-Thiele", key: "q-line-and-feed-condition",
  title: "q-line and feed condition", scrollTop: 480, scrollerPath: [1, 0], ...over,
});

beforeEach(() => { narrowNow = false; setActiveMethodTool(null); clearMethodReturns(); });

describe("the link", () => {
  it("is a real button with a dotted underline, one box for a short mention", () => {
    const out = html(createElement(ConceptLink, { id: "hatta-number" }, "Hatta number"));
    expect(out).toContain('<button type="button"');
    expect(out).toContain('data-concept-link="hatta-number"');
    expect(out).toContain("underline dotted");
    expect(out).toContain("inline-block");
    expect(out).toContain('aria-haspopup="dialog"');
    expect(out).toContain('aria-expanded="false"');
    expect(out).toContain("Hatta number");
    expect(out).not.toContain("data-concept-card");
  });

  it("draws a mark of lesson prose as that button, and no brace", () => {
    const out = html(createElement(TexText, { text: "Sets {@hatta-number|the Hatta number} and {@two-film-model}." }));
    expect(out).toContain('data-concept-link="hatta-number"');
    expect(out).toContain("the Hatta number");
    expect(out).toContain("two film model");
    expect(out).not.toContain("{@");
  });
});

describe("the card", () => {
  it("names the concept, says where it is explained, quotes the section's sentence that names it, has one action and the guide link", () => {
    const out = html(createElement(ConceptCardBody, { entry: HATTA, onOpen: () => {}, isolated: false }));
    expect(out).toContain(HATTA.name);
    expect(out).toContain(`Explained in ${HATTA.toolLabel} &gt; ${HATTA.title}`);
    expect(out.match(/Open the section/g)).toHaveLength(1);
    // the one action is a button; the guide link is a second, quieter one
    expect(out.match(/<button/g)).toHaveLength(2);
    expect(out).toContain("data-concept-guide");
    expect(out).toContain("How these links work");
    // the definition is the first sentence of the home section that NAMES the concept, cut from its own body (C719 S5)
    expect(out).toContain("data-concept-definition");
    const sentence = definingSentenceOf(HATTA.body, [HATTA.name, ...HATTA.terms]);
    expect(sentence).toContain("Hatta number");
    expect(sentence).not.toBe("");
    expect(stripConceptMarks(HATTA.body).replace(/\s+/g, " ").includes(sentence)).toBe(true);
    const plain = sentence.replace(/\\\(.*?\\\)/g, "").split(/\s+/).filter((w) => w.length > 3)[0]!;
    expect(out).toContain(plain);
    expect(out).not.toContain("{@");
  });

  it("the guide link opens the EduTools Guide at the section that explains the links", async () => {
    expect(CONCEPT_GUIDE_ANCHOR).toBe("sec:edu-concept-links");
    expect(guideUrl("eduToolsGuide", CONCEPT_GUIDE_ANCHOR)).toContain("nameddest=sec%3Aedu-concept-links");
    const { readFileSync } = await import("node:fs");
    const tex = readFileSync(new URL("../../docs/eduToolsGuide.tex", import.meta.url), "utf8");
    expect(tex).toContain("\\label{sec:edu-concept-links}");
  });

  it("an isolated page (pop-out, frame) gets a plain anchor to the full address in a new tab", () => {
    const out = html(createElement(ConceptCardBody, { entry: HATTA, onOpen: () => {}, isolated: true }));
    expect(out).toContain(`href="${conceptHref(HATTA).replace(/&/g, "&amp;")}"`);
    expect(out).toContain('target="_blank"');
    expect(out).toContain("noopener");
    expect(conceptHref(HATTA)).toBe(`?workspace=methods&tool=${HATTA.tool}&step=${HATTA.key}`);
  });

  it("the keyboard contract is in the source: button, Escape, focus trap", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../src/ui/methods/ConceptLink.tsx", import.meta.url), "utf8");
    expect(src).toContain("closeOnEscape");
    expect(src).toContain("trapFocus");
    expect(src).toContain("returnFocus");
    expect(src).toContain('type="button"');
  });
});

describe("the Concepts list of the EduTools home", () => {
  it("lists every declared concept, by name, with chapter > section, and the guide link", async () => {
    const mod = await import("../src/ui/methods/EduToolsHome.js");
    const out = html(createElement(mod.ConceptsList, { coarse: false }));
    // the list loads the index after the first paint: nothing yet in static markup
    expect(out).toBe("");
    const names = mod.sortedConcepts(IDX.all).map((c) => c.name);
    expect(names).toHaveLength(IDX.all.length);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(names).toContain("Hatta number");
    const src = (await import("node:fs")).readFileSync(new URL("../src/ui/methods/EduToolsHome.tsx", import.meta.url), "utf8");
    expect(src).toContain("data-method-concepts");
    expect(src).toContain("<ConceptGuideLink />");
    expect(src).toContain("openMethodToolAt(c.tool, c.key)");
  });
});

describe("the jump and the way back", () => {
  it("a jump requests the section and keeps the origin; Back pops it and reopens the tool", () => {
    setActiveMethodTool("mccabe");
    openMethodToolWithReturn(origin(), HATTA.tool, HATTA.key);
    expect(getActiveMethodTool()).toBe(HATTA.tool);
    expect(getMethodChapterRequest()).toMatchObject({ tool: HATTA.tool, key: HATTA.key });
    expect(getMethodReturn()).toMatchObject({ tool: "mccabe", scrollTop: 480 });
    const back = popMethodReturn();
    expect(back?.tool).toBe("mccabe");
    expect(getActiveMethodTool()).toBe("mccabe");
    expect(getMethodChapterRequest()).toBeNull();
    expect(getMethodReturn()).toBeNull();
    expect(popMethodReturn()).toBeNull();
  });

  it("stacks detours (the last origin first) and caps the stack", () => {
    openMethodToolWithReturn(origin({ title: "first" }), "kremser", null);
    openMethodToolWithReturn(origin({ title: "second" }), "levenspiel", null);
    expect(popMethodReturn()?.title).toBe("second");
    expect(popMethodReturn()?.title).toBe("first");
    for (let i = 0; i < RETURN_STACK_CAP + 3; i++) openMethodToolWithReturn(origin({ title: `n${i}` }), "kremser", null);
    let n = 0;
    while (popMethodReturn()) n++;
    expect(n).toBe(RETURN_STACK_CAP);
  });

  it("a new reading (menu, home, Find) clears the stack", () => {
    openMethodToolWithReturn(origin(), "kremser", null);
    setActiveMethodTool("levenspiel");
    expect(getMethodReturn()).toBeNull();
    openMethodToolWithReturn(origin(), "kremser", null);
    openMethodToolAt("mccabe", "equilibrium-curve");
    expect(getMethodReturn()).toBeNull();
    openMethodToolWithReturn(origin(), "kremser", null);
    setActiveMethodTool(null);
    expect(getMethodReturn()).toBeNull();
  });

  it("the scroll offset comes back to the scroller found by its path", () => {
    const mk = (children: ScrollNode[], scrollTop = 0): ScrollNode & { parent: ScrollNode | null } => {
      const n = { scrollTop, parentElement: null as ScrollNode | null, children, parent: null as ScrollNode | null };
      for (const c of children) (c as { parentElement: ScrollNode | null }).parentElement = n;
      return n;
    };
    const link = mk([]);
    const para = mk([link]);
    const scroller = mk([para], 480);
    const panel = mk([]);
    const root = mk([panel, scroller]);
    const found = scrollerPathOf(root, link, (n) => n === scroller);
    expect(found).toEqual({ path: [1], scrollTop: 480 });
    scroller.scrollTop = 0;                       // the destination page has its own offset
    expect(nodeAtPath(root, [1])).toBe(scroller);
    expect(restoreScrollAt(root, { scrollerPath: found!.path, scrollTop: found!.scrollTop })).toBe(true);
    expect(scroller.scrollTop).toBe(480);
    expect(restoreScrollAt(root, { scrollerPath: [5], scrollTop: 1 })).toBe(false);
    expect(scrollerPathOf(root, link, () => false)).toBeNull();
  });
});

describe("the return line", () => {
  it("is absent with an empty stack, names chapter and section otherwise, and is 44 px high on a phone", () => {
    expect(html(createElement(ReturnLine))).toBe("");
    openMethodToolWithReturn(origin(), "kremser", null);
    const wide = html(createElement(ReturnLine));
    expect(wide).toContain("Back to McCabe-Thiele &gt; q-line and feed condition");
    expect(wide).toContain("data-return-back");
    expect(wide).toContain("min-height:32px");
    narrowNow = true;
    expect(html(createElement(ReturnLine))).toContain("min-height:44px");
  });
});
