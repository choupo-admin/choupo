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
  The site's EduTools catalogue (site/edutools.html) and the level of each
  tool (C548).

  An external review of the catalogue found the cards too long and no visible
  difference between an introductory tool and an advanced one.  The registry
  now gives every tool a `level`; the catalogue prints it, filters by it and
  orders each shelf by it.  The page has no framework and no module, so this
  test runs the page's OWN inline script against a few stand-in elements and
  a document built from the registry the way bin/curate/method_tools.mjs
  builds methodTools.json, then reads the markup the script wrote.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { SECTION_ACCENTS } from "../src/ui/methods/sectionAccents.js";
import {
  METHOD_DISCIPLINES, METHOD_LEVELS, METHOD_LEVEL_LABEL, METHOD_TOOLS, treeIndex,
} from "../src/ui/methods/registry.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PAGE = readFileSync(resolve(ROOT, "site", "edutools.html"), "utf8");

interface FakeEl {
  innerHTML: string; textContent: string; hidden: boolean; value: string;
  onclick: ((ev: unknown) => void) | null;
  addEventListener: () => void;
  querySelectorAll: () => unknown[];
  querySelector: () => unknown;
}
const el = (): FakeEl => ({
  innerHTML: "", textContent: "", hidden: true, value: "", onclick: null,
  addEventListener: () => undefined, querySelectorAll: () => [], querySelector: () => null,
});

const live = METHOD_TOOLS.filter((t) => t.status === "live");
// C674 S3: the catalogue's shelves are the curricular tree's branches (the
// artefact's `shelves`, as bin/curate/method_tools.mjs writes them), no longer
// the disciplines; the colour pair is the branch's accent.
const root = treeIndex().nodes[0]!.node;
const treeShelves = root.children
  .flatMap((n) => ("children" in n && treeIndex().published(n) ? [n] : []))
  .map((n) => {
    // "How Choupo works" names no discipline colour: its shelf wears none.
    const a = n.accent ? (SECTION_ACCENTS as Record<string, { light: string; dark: string } | undefined>)[n.accent] : undefined;
    return { id: n.id, title: n.title, line: n.line ?? null, light: a?.light ?? null, dark: a?.dark ?? null,
      tools: treeIndex().chaptersUnder(n).map((c) => c.tool as string) };
  });
// C774: the families of each branch are the artefact's own `groups` (written by
// bin/curate/method_tools.mjs; its disk copy is the witness that they are current).
const DISK = JSON.parse(readFileSync(resolve(ROOT, "generated", "methodTools.json"), "utf8"));
const groupsOfShelf = (id: string): unknown[] =>
  (DISK.shelves.find((x: { id: string }) => x.id === id)?.groups ?? []);
const artefact = {
  shelves: treeShelves.map((x) => ({ ...x, groups: groupsOfShelf(x.id) })),
  disciplines: METHOD_DISCIPLINES,
  levels: METHOD_LEVELS.map((id) => ({ id, label: METHOD_LEVEL_LABEL[id] })),
  origins: [],
  sections: METHOD_DISCIPLINES.map((name) => ({ name, ...SECTION_ACCENTS[name] })),
  tools: live.map((t) => ({
    id: t.id, label: t.label, blurb: t.blurb, level: t.level, discipline: t.discipline,
    teaches: t.teaches, origins: [...t.origins], href: `/app/?workspace=methods&tool=${t.id}`,
  })),
};

/** Run the page's inline script; returns the elements it wrote into. */
async function draw(doc: unknown): Promise<Record<string, FakeEl>> {
  const script = /<script>([\s\S]*?)<\/script>/.exec(PAGE)?.[1];
  expect(script, "site/edutools.html has an inline script").toBeTruthy();
  const els: Record<string, FakeEl> = {};
  const document = { getElementById: (id: string) => (els[id] ??= el()) };
  const fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve(doc) });
  new Function("document", "fetch", script!)(document, fetch);
  await new Promise((r) => setTimeout(r, 0));
  return els;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

describe("the site's EduTools catalogue and the level of each tool (C548)", () => {
  it("every card carries its level as a label and as data-level, and prints the blurb, not the long text", async () => {
    const els = await draw(artefact);
    // The two reference chapters ("How Choupo works") sit in the line at the top (C774).
    const grid = els.edutoolsGrid!.innerHTML + els.edutoolsRef!.innerHTML;
    const cards = grid.split('<a class="edutool"').slice(1);
    expect(cards.length).toBe(live.length);
    for (const t of live) {
      const card = cards.find((c) => c.includes(`tool=${t.id}"`));
      expect(card, t.id).toBeDefined();
      expect(card, t.id).toContain(`data-level="${t.level}"`);
      expect(card, t.id).toContain(
        `<span class="edutool-level" data-level="${t.level}">${METHOD_LEVEL_LABEL[t.level]}</span>`);
      expect(card, t.id).toContain(`<p class="edutool-blurb">${esc(t.blurb)}</p>`);
      // The long text is searched (data-q), never printed as a paragraph.
      expect(card, t.id).not.toContain("edutool-teaches");
      expect(card!.slice(card!.indexOf(">")), t.id).not.toContain(esc(t.teaches));
    }
  });

  it("within a shelf the cards run in the tree's teaching order, never re-sorted by level (C674 S3; was: by level)", async () => {
    const grid = (await draw(artefact)).edutoolsGrid!.innerHTML;
    const parts = grid.split('<details class="edutool-box"').slice(1);
    expect(parts.length).toBeGreaterThan(1);
    const boxed = artefact.shelves.filter((x) => x.id !== "how-choupo-works");
    expect(parts.length).toBe(boxed.length);
    parts.forEach((sh, i) => {
      const seen = [...sh.matchAll(/<a class="edutool"[^>]* href="[^"]*tool=([^"]*)"/g)].map((m) => m[1]);
      expect(seen.length).toBeGreaterThan(0);
      // C774: a family's entry chapter is drawn first, the rest in teaching order.
      expect([...seen].sort(), sh.slice(0, 120)).toEqual([...boxed[i]!.tools].sort());
      expect(seen, sh.slice(0, 120)).toEqual(
        (boxed[i]!.groups as { tools: string[] }[]).flatMap((g) => g.tools));
    });
  });

  it("draws the filter All plus one button per level, from the artefact's words", async () => {
    const els = await draw(artefact);
    const box = els.edutoolsLevels!;
    expect(box.hidden).toBe(false);
    const buttons = [...box.innerHTML.matchAll(
      /<button type="button" data-level="([^"]*)" aria-pressed="([^"]*)">([^<]*)</g)]
      .map((m) => [m[1], m[2], m[3]]);
    expect(buttons).toEqual([["", "true", "All"],
      ...METHOD_LEVELS.map((l) => [l, "false", METHOD_LEVEL_LABEL[l]])]);
    // The page's source spells no level word of its own.
    for (const l of METHOD_LEVELS) expect(PAGE).not.toContain(`>${METHOD_LEVEL_LABEL[l]}<`);
  });

  it("an artefact older than the field draws every card, with no label and no filter", async () => {
    const old = { ...artefact, levels: undefined,
      tools: artefact.tools.map(({ level: _level, ...t }) => t) };
    const els = await draw(old);
    expect((els.edutoolsGrid!.innerHTML + els.edutoolsRef!.innerHTML).split('<a class="edutool"').length - 1).toBe(live.length);
    expect(els.edutoolsGrid!.innerHTML + els.edutoolsRef!.innerHTML).not.toContain("edutool-level");
    expect(els.edutoolsLevels?.hidden ?? true).toBe(true);
  });

  it("every shelf carries its branch's colour pair from the artefact, in the script and in the static page", async () => {
    const grid = (await draw(artefact)).edutoolsGrid!.innerHTML;
    const shelves = grid.split('<details class="edutool-box"').slice(1);
    expect(shelves.length).toBeGreaterThan(1);
    for (const sh of shelves) {
      const name = /<summary class="edutool-shelf">([^<]*)</.exec(sh)![1]!
        .replace(/&amp;/g, "&");
      const shelf = treeShelves.find((x) => x.title === name);
      expect(shelf, name).toBeDefined();
      if (shelf!.light === null) expect(sh.slice(0, sh.indexOf(">")), name).not.toContain("--sec-light");
      else expect(sh.slice(0, sh.indexOf(">")), name).toContain(
        `style="--sec-light:${shelf!.light};--sec-dark:${shelf!.dark}"`);
    }
    // bin/buildSite prints the same shelves: the same attribute from the same field.
    const build = readFileSync(resolve(ROOT, "bin", "buildSite"), "utf8");
    expect(build).toContain('doc.get("shelves")');
    expect(build).toContain('style="--sec-light:%s;--sec-dark:%s"');
    // The artefact on disk publishes every discipline's pair, equal to the one home.
    const disk = JSON.parse(readFileSync(resolve(ROOT, "generated", "methodTools.json"), "utf8"));
    expect(disk.sections).toEqual(artefact.sections);
    expect(disk.shelves).toEqual(artefact.shelves);
    // The families of a branch hold exactly its chapters, the entry first in each.
    for (const sh of disk.shelves as { tools: string[]; groups: { entry: string; tools: string[] }[] }[]) {
      expect(sh.groups.flatMap((g) => g.tools).sort()).toEqual([...sh.tools].sort());
      for (const g of sh.groups) expect(g.tools[0]).toBe(g.entry);
    }
  });

  it("the card grid paints no background, and the page holds no hex colour", () => {
    const rule = (sel: string) =>
      new RegExp(`(^|\\n)\\s*${sel.replace(/\./g, "\\.")}\\s*\\{([^}]*)\\}`, "g");
    for (const sel of [".edutool-cards", ".edutool-grid"]) {
      for (const m of PAGE.matchAll(rule(sel))) expect(m[2], sel).not.toMatch(/background/);
    }
    expect(PAGE).toContain("repeat(auto-fill, minmax(260px, 1fr))");
    expect(PAGE).not.toMatch(/[:;(\s]#[0-9a-fA-F]{3,8}\b/);
  });
});
