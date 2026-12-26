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
  C774 (external review 2026-12-18, s. 4.1-4.3): one search for the two doors,
  the catalogue by families, and cross-references resolved by tool id.

  THE REVIEWER'S TABLE is pinned as positions, never as counts: the expected
  destination is among the first three results of BOTH doors (the app's Find
  index, and the catalogue's cards ranked by the same core).  The catalogue
  page's own inline script is run against a stand-in DOM built from the cards
  it wrote, so what is tested is the filter a visitor uses.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import * as core from "../src/search/eduSearchCore.js";
import { ChapterRefs, resolveChapterRef } from "../src/ui/methods/ChapterRefs.js";
import { eduToolsIndex, searchEduTools } from "../src/ui/methods/eduToolsIndex.js";
import { GIBBS_VARIANTS } from "../src/ui/methods/gibbsChemicalPotentialLesson.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (...p: string[]) => readFileSync(resolve(ROOT, ...p), "utf8");
const DISK = JSON.parse(read("generated", "methodTools.json")) as {
  tools: { id: string; label: string; blurb: string; teaches: string; level: string; alt: string[]; href: string }[];
  levels: { id: string; label: string }[];
  shelves: { id: string; title: string; tools: string[]; groups: { id: string; title: string; entry: string; tools: string[] }[] }[];
  origins: unknown[]; sections: unknown[]; disciplines: string[];
};

// ---- one module, two homes --------------------------------------------------

describe("the search core is ONE module with a byte-equal copy for the site", () => {
  it("site/eduSearchCore.js is gui/src/search/eduSearchCore.js", () => {
    expect(read("site", "eduSearchCore.js")).toBe(read("gui", "src", "search", "eduSearchCore.js"));
  });
  it("the catalogue loads it, and the page's script has no matcher of its own", () => {
    const page = read("site", "edutools.html");
    expect(page).toContain('import * as core from "/eduSearchCore.js"');
    expect(page).toContain("k.parseQuery(raw)");
    expect(page).toContain("k.rankRecord(");
    expect(read("bin", "buildSite")).toContain('cp "$src/eduSearchCore.js" "$dist/"');
  });
  it("folds case, accents and every dash variant alike", () => {
    for (const d of ["-", "\u2013", "\u2014", "\u2212", "\u2010"])
      expect(core.fold(`McCabe${d}Thiele`)).toBe("mccabe thiele");
    expect(core.fold("Destilação")).toBe("destilacao");
  });
  it("a short acronym matches whole words only", () => {
    const [ro] = core.parseQuery("RO");
    expect(core.termMatches(ro!, core.fold("process rotating"))).toBe(false);
    expect(core.termMatches(ro!, core.fold("RO and NF membranes"))).toBe(true);
    expect(core.termMatches(ro!, core.fold("reverse osmosis"))).toBe(true);
  });
});

// ---- the reviewer's table ---------------------------------------------------

/** The first three tools of the app's Find, in order of first appearance. */
function appTop(query: string): string[] {
  const out: string[] = [];
  for (const h of searchEduTools(eduToolsIndex(), query, 80)) {
    if (!out.includes(h.doc.tool)) out.push(h.doc.tool);
    if (out.length === 3) break;
  }
  return out;
}

const familyOfTool = (id: string): string => {
  for (const s of DISK.shelves) for (const g of s.groups) if (g.tools.includes(id)) return g.tools.length > 1 ? g.title : "";
  return "";
};
const branchOfTool = (id: string): string => DISK.shelves.find((s) => s.tools.includes(id))?.title ?? "";

/** The catalogue's cards, ranked by the core exactly as the page does. */
function catalogueRank(query: string): string[] {
  const terms = core.parseQuery(query);
  const scored: { id: string; score: number }[] = [];
  for (const t of DISK.tools) {
    const r = core.rankRecord(terms, {
      title: core.fold(t.label), alt: core.fold(t.alt.join(" ")),
      family: core.fold(`${familyOfTool(t.id)} ${branchOfTool(t.id)}`),
      body: core.fold([t.label, t.blurb, t.teaches].join(" ").toLowerCase()),
    }, query);
    if (r !== null) scored.push({ id: t.id, score: r });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.map((x) => x.id);
}

const TABLE: [string, string][] = [
  ["Rankine", "rankine-cycle"],
  ["UF", "uf-virtual-lab"],
  ["RO", "membrane-separation"],
  ["McCabe\u2013Thiele", "mccabe"],
  ["McCabe-Thiele", "mccabe"],
  ["McCabe\u2014Thiele", "mccabe"],
  ["degrees of freedom", "process-formulation"],
  ["psicrometria", "psychro"],
  ["destilação", "mccabe"],
];

describe("the reviewer's table: the destination is among the first three, at both doors", () => {
  for (const [q, dest] of TABLE) {
    it(`"${q}" -> ${dest}`, () => {
      expect(METHOD_TOOLS.find((m) => m.id === dest)?.status).toBe("live");
      expect(catalogueRank(q).slice(0, 3), "catalogue").toContain(dest);
      // the app's Find: the same destination, except a Portuguese stem which reaches several tools
      if (q !== "destilação") expect(appTop(q), "app").toContain(dest);
    });
  }
  it("the dash decides nothing: the three McCabe queries rank the same", () => {
    expect(catalogueRank("McCabe\u2013Thiele")).toEqual(catalogueRank("McCabe-Thiele"));
    expect(appTop("McCabe\u2013Thiele")).toEqual(appTop("McCabe-Thiele"));
  });
  it("RO ranks reverse osmosis above words that merely contain 'ro'", () => {
    const ro = catalogueRank("RO");
    expect(ro[0]).toBe("membrane-separation");
    expect(ro.length).toBeLessThan(DISK.tools.length / 3);
  });
  it("'distillation' puts the family first, and every chapter of it is found", () => {
    const top = catalogueRank("distillation");
    const fam = DISK.shelves.flatMap((s) => s.groups).find((g) => g.title === "Distillation")!;
    expect(fam.tools.length).toBeGreaterThanOrEqual(12);
    expect(top.slice(0, 3).some((id) => fam.tools.includes(id))).toBe(true);
    expect(top).toContain("ponchon-savarit");
    expect(appTop("distillation").some((id) => fam.tools.includes(id))).toBe(true);
  });
  it("a problem is found by its title: process-formulation problem 3, first", () => {
    const hits = searchEduTools(eduToolsIndex(), "a closure that fails on one component", 5);
    expect(hits[0]!.doc.tool).toBe("process-formulation");
    expect(hits[0]!.doc.kind).toBe("problem");
    expect(hits[0]!.doc.chapter).toMatch(/closure that fails on one component/i);
    expect(hits[0]!.doc.chapterKey).toBe("problems");
  });
  it("an alternative name's tool is not an accident: every alternatives-table id is a live tool", () => {
    for (const id of Object.keys(core.TOOL_ALTERNATIVES))
      expect(METHOD_TOOLS.find((m) => m.id === id)?.status, id).toBe("live");
  });
});

// ---- the catalogue by families ---------------------------------------------

interface Card { attrs: Record<string, string>; hidden: boolean; getAttribute: (k: string) => string | null }
function parseCards(html: string): Card[] {
  return [...html.matchAll(/<a class="edutool" href="([^"]*)"([^>]*)>/g)].map((m) => {
    const attrs: Record<string, string> = { href: m[1]! };
    for (const a of m[2]!.matchAll(/ ([a-z-]+)="([^"]*)"/g)) attrs[a[1]!] = a[2]!.replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    const c: Card = { attrs, hidden: false, getAttribute: (k) => attrs[k] ?? null };
    return c;
  });
}

async function catalogue(): Promise<{
  els: Record<string, { innerHTML: string; textContent: string; hidden: boolean; value: string; onclick: ((ev: unknown) => void) | null }>;
  cards: Card[]; type: (q: string) => void; pickLevel: (id: string) => void;
}> {
  const script = /<script>([\s\S]*?)<\/script>/.exec(read("site", "edutools.html"))![1]!;
  const mk = () => ({ innerHTML: "", textContent: "", hidden: true, value: "", onclick: null as ((ev: unknown) => void) | null,
    open: false, addEventListener: (_: string, fn: () => void) => { handlers.push(fn); }, querySelectorAll: (_sel?: string): unknown[] => [], querySelector: () => null });
  const handlers: (() => void)[] = [];
  const els: Record<string, ReturnType<typeof mk>> = {};
  let cards: Card[] = [];
  const document = {
    getElementById: (id: string) => {
      const e = (els[id] ??= mk());
      if (id === "edutoolsGrid") e.querySelectorAll = (sel?: string) => (sel === ".edutool" ? cards : []);
      return e;
    },
  };
  const fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({
    shelves: DISK.shelves, disciplines: DISK.disciplines, levels: DISK.levels, origins: [], sections: [], tools: DISK.tools }) });
  const win = { EduSearchCore: core, addEventListener: () => undefined };
  new Function("document", "fetch", "window", script)(document, fetch, win);
  await new Promise((r) => setTimeout(r, 0));
  cards = parseCards(els.edutoolsGrid!.innerHTML + els.edutoolsRef!.innerHTML);
  return {
    els, cards,
    type: (q) => { els.edutoolsFilter!.value = q; for (const h of handlers) h(); },
    pickLevel: (id) => els.edutoolsLevels!.onclick!({ target: { closest: () => ({ getAttribute: () => id }) } }),
  };
}

describe("the catalogue opens with the branches and, under each, its families", () => {
  it("each family prints its entry chapter first and folds the rest, in teaching order", async () => {
    const { els } = await catalogue();
    const grid = els.edutoolsGrid!.innerHTML;
    const boxes = grid.split('<details class="edutool-box"').slice(1);
    const branches = DISK.shelves.filter((s) => s.id !== "how-choupo-works");
    expect(boxes.length).toBe(branches.length);
    expect(branches.length).toBe(10); // nine branches and the reference shelf
    boxes.forEach((box, i) => {
      const fams = box.split('<section class="edutool-family">').slice(1);
      expect(fams.length, branches[i]!.title).toBe(branches[i]!.groups.length);
      fams.forEach((f, j) => {
        const g = branches[i]!.groups[j]!;
        const seen = [...f.matchAll(/<a class="edutool"[^>]* href="[^"]*tool=([^"]*)"/g)].map((m) => m[1]);
        expect(seen).toEqual(g.tools);
        // the entry card is the one OUTSIDE the fold
        const outside = f.split('<details class="edutool-more">')[0]!;
        expect(outside).toContain(`tool=${g.entry}"`);
        expect(outside.match(/class="edutool"/g)?.length).toBe(1);
        if (g.tools.length > 1) {
          expect(f).toContain('<h3 class="edutool-family-title">');
          expect(f).toContain(`${g.tools.length - 1} more chapter`);
        }
      });
    });
  });
  it("the Distillation family: column-system at the door, seventeen more behind it", async () => {
    const { els } = await catalogue();
    const f = els.edutoolsGrid!.innerHTML.split('<section class="edutool-family">')
      .find((x) => x.includes('<h3 class="edutool-family-title">Distillation<'))!;
    expect(f.split('<details class="edutool-more">')[0]).toContain("tool=column-system\"");
    expect(f).toContain("17 more chapters");
  });
  it("'How Choupo works' is a reference line at the top, not a shelf", async () => {
    const { els } = await catalogue();
    expect(els.edutoolsRef!.hidden).toBe(false);
    expect(els.edutoolsRef!.innerHTML).toContain("tool=case-assembly");
    expect(els.edutoolsRef!.innerHTML).toContain("tool=run-log");
    expect(els.edutoolsGrid!.innerHTML).not.toContain("How Choupo works");
  });
  it("the level filter never hides a family's entry chapter", async () => {
    const { cards, pickLevel } = await catalogue();
    const entries = cards.filter((c) => c.attrs["data-entry"] === "1");
    const expected = DISK.shelves.flatMap((s) => s.groups).length;
    expect(entries.length).toBe(expected);
    pickLevel("intro");
    for (const c of entries) expect(c.hidden, c.attrs["data-title"]).toBe(false);
    const hiddenCore = cards.filter((c) => c.attrs["data-entry"] !== "1" && c.attrs["data-level"] !== "intro");
    expect(hiddenCore.length).toBeGreaterThan(0);
    for (const c of hiddenCore) expect(c.hidden).toBe(true);
    // and the filter does not make a family vanish at the Introductory level
    pickLevel("");
    for (const c of cards) expect(c.hidden).toBe(false);
  });
  it("a typed query filters by the shared ranking and lists the best matches", async () => {
    const { els, cards, type } = await catalogue();
    type("McCabe\u2013Thiele");
    const shown = cards.filter((c) => !c.hidden).map((c) => /tool=([^&"]*)/.exec(c.attrs.href ?? "")?.[1]);
    expect(shown).toContain("mccabe");
    expect(els.edutoolsBest!.hidden).toBe(false);
    expect(els.edutoolsBest!.innerHTML).toContain("tool=mccabe");
    type("UF");
    expect(cards.filter((c) => !c.hidden).map((c) => c.attrs.href).join(" ")).toContain("tool=uf-virtual-lab");
  });
  it("with no hit the page offers the app's Find with the term filled", async () => {
    const { els, type } = await catalogue();
    type("zzzzqqq");
    expect(els.edutoolsNoHit!.hidden).toBe(false);
    expect(els.edutoolsNoHit!.innerHTML).toContain("/app/?workspace=methods&amp;find=zzzzqqq");
    type("rankine");
    expect(els.edutoolsNoHit!.hidden).toBe(true);
  });
});

// ---- cross-references resolve by tool id -----------------------------------

const html = (node: JSX.Element) => renderToStaticMarkup(createElement(MantineProvider, null, node));

describe("a cross-reference resolves by tool id from the registry", () => {
  it("a live tool is a link with the registry's title; an unwritten one says so", () => {
    const live = resolveChapterRef({ id: "phases-in-contact" });
    expect(live.state).toBe("live");
    expect(live.label).toBe(METHOD_TOOLS.find((m) => m.id === "phases-in-contact")!.label);
    expect(resolveChapterRef({ id: "no-such-tool", title: "the chapter on x" })).toEqual(
      { state: "to-write", id: "no-such-tool", label: "the chapter on x" });
    const h = html(createElement(ChapterRefs, { refs: [{ id: "phases-in-contact" }, { id: "no-such-tool", title: "the chapter on x" }] }));
    expect(h).toContain('href="?workspace=methods&amp;tool=phases-in-contact"');
    expect(h).toContain("Not yet written: the chapter on x");
  });
  it("the Gibbs table no longer calls a live chapter 'not yet written', and every live id is a link", () => {
    for (const v of GIBBS_VARIANTS) {
      const refs = [...v.chapters.map((id) => ({ id })), ...(v.pending ?? [])];
      const h = html(createElement(ChapterRefs, { refs, otherwise: v.where }));
      for (const r of refs) {
        const live = METHOD_TOOLS.find((m) => m.id === r.id)?.status === "live";
        if (live) expect(h, v.id).toContain(`tool=${r.id}"`);
        else expect(h, v.id).toContain("Not yet written");
      }
    }
    const phases = GIBBS_VARIANTS.find((v) => v.id === "phases-contact")!;
    expect(html(createElement(ChapterRefs, { refs: phases.pending ?? [] }))).not.toContain("Not yet written");
    expect(phases.where).toBe("");
  });
});

describe("the app opens its Find with the term the catalogue passed", () => {
  it("reads ?find= once, fills the box and drops the parameter", () => {
    const src = read("gui", "src", "ui", "methods", "EduToolsFind.tsx");
    expect(src).toContain('url.searchParams.get("find")');
    expect(src).toContain('url.searchParams.delete("find")');
    expect(src).toContain("setQuery(term); openEduToolsFind();");
  });
});
