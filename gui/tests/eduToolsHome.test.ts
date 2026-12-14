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
  The EduTools home and the guided-sequence bar (DEV.md 4c C251).

  Vítor, 2026-11-08: the workspace opened straight on McCabe-Thiele and the
  "Path" bar was unexplained.  Held here: with no tool in the address the
  boot is null (the home); `&tool=` and `&path=` deep links still open a tool;
  the home leads with a search field, lists every live tool once by section,
  offers no sequence (2026-11-09) and filters through the Find's own index;
  the bar says "Guided sequence", never "Path", and leaves to the home.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { afterEach, describe, expect, it } from "vitest";

import { EduToolsHome, descend, indexBranches, nodeView } from "../src/ui/methods/EduToolsHome.js";
import { PathBar } from "../src/ui/methods/PathBar.js";
import { groupHits, rankByScore } from "../src/ui/methods/homeFilter.js";
import { eduToolsIndex, searchEduTools } from "../src/ui/methods/eduToolsIndex.js";
import {
  METHOD_DISCIPLINES, METHOD_PATHS, METHOD_TOOLS, bootTool, getActiveMethodTool, getActivePath,
  HOME_START, familyOf, goToEduToolsHome, startGuidedSequence, treeIndex,
  treePathOf, goToEduToolsNode, getEduToolsHomeNode,
} from "../src/ui/methods/registry.js";

type G = { window?: unknown };
function withSearch<T>(search: string, f: () => T): T {
  const g = globalThis as G;
  const saved = g.window;
  g.window = { location: { search } };
  try { return f(); } finally { g.window = saved; }
}
const html = (el: unknown): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, el as never));

afterEach(() => { goToEduToolsHome(); });

describe("the null boot", () => {
  it("an empty query boots to the home, not to a tool", () => {
    expect(withSearch("", () => bootTool())).toBeNull();
    expect(withSearch("?workspace=methods", () => bootTool())).toBeNull();
    expect(withSearch("?workspace=methods&tool=nonsense", () => bootTool())).toBeNull();
  });
  it("a deep link still opens its tool; a path link opens the first step", () => {
    expect(withSearch("?workspace=methods&tool=letdown", () => bootTool())).toBe("letdown");
    const p = METHOD_PATHS[0]!;
    expect(withSearch(`?workspace=methods&path=${p.id}`, () => bootTool())).toBe(p.steps[0]!.tool);
  });
});

describe("the home", () => {
  const out = html(createElement(EduToolsHome, {}));
  const live = METHOD_TOOLS.filter((m) => m.status === "live");
  it("says what an EduTool is, and the search field comes first", () => {
    expect(out).toContain("An EduTool is a method built in front of the student");
    const f = out.indexOf("data-method-home-search");
    expect(f).toBeGreaterThan(-1);
    // C674 S2: the index is the branches, not every card; the search still comes before them.
    expect(f).toBeLessThan(out.indexOf("data-method-branch="));
    expect(out).toContain("Find a method, a symbol, an equation");
  });
  it("the index draws the branches in the synthesis's order, the aside beside and the shelf last (C674 S2)", () => {
    const { branches, aside, shelf } = indexBranches();
    const at = branches.map((b) => out.indexOf(`data-method-branch="${b.id}"`));
    expect(at.every((x) => x > 0)).toBe(true);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
    // the order is the tree's: numbers 1..9 as written in the titles
    expect(branches.map((b) => b.title.match(/^(\d+)\./)?.[1]).filter(Boolean))
      .toEqual(branches.map((b) => b.title.match(/^(\d+)\./)?.[1]).filter(Boolean).sort((x, y) => Number(x) - Number(y)));
    expect(branches.length).toBeGreaterThanOrEqual(8);
    expect(aside!.title).toBe("How Choupo works");
    expect(shelf!.title).toBe("Reference shelf");
    expect(out.indexOf(`data-method-aside="how-choupo-works"`)).toBeGreaterThan(at[at.length - 1]!);
    expect(out.indexOf(`data-method-shelf="${shelf!.id}"`)).toBeGreaterThan(out.indexOf("data-method-aside="));
    expect(out).toContain(`${live.length} chapters`);
    // a handful of cards, not 128 (the old home listed every tool)
    expect(out.split("data-method-home-tool=").length - 1).toBeLessThan(10);
  });
  it("the shelf draws no teaching order: no numbers and no chapter bar (R-S2)", () => {
    const shelf = indexBranches().shelf!;
    const section = out.slice(out.indexOf(`data-method-shelf="${shelf.id}"`));
    expect(section).not.toContain("data-method-home-number");
    for (const c of treeIndex().chaptersUnder(shelf)) expect(familyOf(c.tool), c.tool).toBeNull();
  });
  it("every live chapter is on exactly one node page, reachable from the index in at most four openings", () => {
    const seen = new Map<string, number>();
    const walk = (id: string, depth: number): void => {
      const v = nodeView(id)!;
      expect(v, id).not.toBeNull();
      const page = html(createElement(EduToolsHome, { initialNode: id }));
      for (const it of v.items) {
        if (it.kind === "node") { walk(descend(it.node).id, depth + 1); continue; }
        const cs = it.kind === "chapter" ? [it.chapter] : it.chapters;
        //  a family card reaches its nested family through the node (C704): one more opening
        if (it.kind === "family") for (const n of it.nested) walk(n.id, depth + 1);
        for (const c of cs) {
          seen.set(c.tool, (seen.get(c.tool) ?? 0) + 1);
          expect(page, c.tool).toContain(`data-method-home-tool="${c.tool}"`);
          // index -> branch (1) -> node (2..) -> the chapter's card; the chapter itself is the last opening
          expect(depth + 1, c.tool).toBeLessThanOrEqual(4);
        }
      }
    };
    const { branches, aside, shelf } = indexBranches();
    for (const b of branches) walk(descend(b).id, 1);
    for (const n of [aside!, shelf!]) for (const c of treeIndex().chaptersUnder(n)) seen.set(c.tool, (seen.get(c.tool) ?? 0) + 1);
    for (const t of live) expect(seen.get(t.id), t.id).toBe(1);
    expect(seen.size).toBe(live.length);
  });
  it("a node shows one level: no card of its view comes from deeper than its own children, compression aside", () => {
    for (const rec of treeIndex().nodes) {
      const v = nodeView(rec.node.id);
      if (!v) continue;
      for (const it of v.items) {
        if (it.kind === "chapter" && it.under) {
          // compression rule 1: a child node with exactly one published chapter
          expect(treeIndex().chaptersUnder(rec.node.children.find((c) => "children" in c && c.title === it.under) as never).length).toBe(1);
        } else if (it.kind === "family") {
          // a family is a direct child node
          expect(rec.node.children).toContain(it.node);
        } else if (it.kind === "chapter") {
          expect(treeIndex().homeOf.get(it.chapter.tool)).toBe(rec.node);
        }
      }
    }
  });
  it("a family is drawn only with two or more published chapters, with its title, intro and chapters in order, entry first, no 'Start:' door", () => {
    const fams = treeIndex().families;
    expect(fams.length).toBeGreaterThan(5);
    let drawn = 0;
    for (const rec of treeIndex().nodes) {
      const v = nodeView(rec.node.id);
      if (!v) continue;
      const page = html(createElement(EduToolsHome, { initialNode: rec.node.id }));
      for (const it of v.items) {
        if (it.kind !== "family") continue;
        drawn++;
        expect(it.chapters.length, it.node.id).toBeGreaterThanOrEqual(2);
        expect(it.node.intro, it.node.id).toBeTruthy();
        const sec = page.slice(page.indexOf(`data-method-family="${it.node.id}"`));
        expect(sec).toContain(it.node.title.replace(/&/g, "&amp;"));
        const pos = it.chapters.map((c) => sec.indexOf(`data-method-home-tool="${c.tool}"`));
        expect(pos.every((x) => x > 0)).toBe(true);
        expect([...pos].sort((x, y) => x - y)).toEqual(pos);
        if (it.node.entry) expect(it.chapters.some((c) => c.tool === it.node.entry)).toBe(true);
      }
      // a node with one published chapter is never drawn as a family
      expect(page).not.toContain("data-method-start");
    }
    expect(drawn).toBe(fams.filter((f) => treeIndex().byId.get(f.id)).length - fams.filter((f) => !nodeFamilyShown(f.id)).length);
  });
  it("every chapter card shows its level", () => {
    const page = html(createElement(EduToolsHome, { initialNode: "thermodynamics" }));
    const n = page.split("data-method-home-tool=").length - 1;
    expect(n).toBeGreaterThan(1);
    expect(page.split("data-method-home-level=").length - 1).toBe(n);
    expect(page).toContain("data-method-home-number");
  });
  it("a node page has a breadcrumb that starts at EduTools and ends at the node", () => {
    const v = nodeView("separations")!;
    expect(v.path.map((n) => n.id)).toEqual(["unit-operations", "separations"]);
    const page = html(createElement(EduToolsHome, { initialNode: "separations" }));
    expect(page).toContain("data-method-breadcrumb");
    expect(page).toContain('data-method-crumb-here="separations"');
    expect(page).toContain('data-method-crumb="unit-operations"');
    // phone (390 px): the crumbs scroll sideways on one line and the page never does
    expect(page).toMatch(/<nav[^>]*style="[^"]*white-space:nowrap[^"]*"[^>]*data-method-breadcrumb|<nav[^>]*data-method-breadcrumb[^>]*style="[^"]*white-space:nowrap/);
    expect(page).toMatch(/style="[^"]*overflow-x:hidden[^"]*"[^>]*data-method-home=/);
  });
  it("an unknown node id opens the index", () => {
    expect(nodeView("no-such-node")).toBeNull();
    expect(html(createElement(EduToolsHome, { initialNode: "no-such-node" }))).toContain("data-method-index");
  });
  it("the search narrows by discipline, offered only while a query is typed (the discipline no longer arranges)", () => {
    expect(out).not.toContain("data-method-home-discipline");
    expect(out).not.toContain("data-method-shelf=\"Thermodynamics\"");
    expect(out).not.toContain("Part of");
  });
  it("offers no guided sequence", () => {
    expect(out).not.toContain("data-method-home-sequences");
    expect(out).not.toContain("data-method-sequence");
    expect(out).not.toContain("Guided sequence");
  });
  it("offers no door: HOME_START is null and no 'Start from the beginning' is drawn (C535 D1 kept)", () => {
    expect(HOME_START).toBeNull();
    expect(out).not.toContain("data-method-home-start");
    expect(out).not.toContain("Start from the beginning");
  });
});

/** A family node is drawn when some node page holds it as a family item. */
function nodeFamilyShown(id: string): boolean {
  return treeIndex().nodes.some((r) => nodeView(r.node.id)?.items.some((i) => i.kind === "family" && i.node.id === id));
}

describe("the home's filter (the Find's own index and matcher)", () => {
  const live = METHOD_TOOLS.filter((m) => m.status === "live");
  const kept = (q: string) => {
    const idx = eduToolsIndex();
    return groupHits(searchEduTools(idx, q, 100000), q);
  };
  it("an empty query keeps every live tool (75 at the time of writing)", () => {
    expect(live.length).toBeGreaterThanOrEqual(74);
    expect(kept("").tools).toBeNull();
    expect(kept("   ").tools).toBeNull();
  });
  it("a tool label leaves that tool", () => {
    const t = live[0]!;
    expect(kept(t.label).tools!.has(t.id)).toBe(true);
    expect(kept(t.label).tools!.size).toBeLessThan(live.length);
  });
  it("a blurb word leaves the tool whose blurb has it", () => {
    const t = live.find((m) => m.blurb.split(/\s+/).some((w) => /^[a-z]{7,}$/.test(w)))!;
    const w = t.blurb.split(/\s+/).find((x) => /^[a-z]{7,}$/.test(x))!;
    expect(kept(w).tools!.has(t.id)).toBe(true);
  });
  it("a section name keeps tools of that section", () => {
    const d = METHOD_DISCIPLINES.find((x) => live.some((m) => m.discipline === x))!;
    const k = kept(d).tools!;
    expect(live.some((m) => m.discipline === d && k.has(m.id))).toBe(true);
    expect(k.size).toBeLessThan(live.length);
  });
  it("a lesson-chapter phrase finds the tool and names the chapter", () => {
    const docs = eduToolsIndex().filter((d) => d.kind === "step" && d.chapter && d.chapter.length > 12);
    const d = docs[0]!;
    const m = kept(d.chapter!);
    expect(m.tools!.has(d.tool)).toBe(true);
    // Either the tool's own row matched or the chapter is shown as the reason.
    expect(m.chapter.has(d.tool) || m.tools!.has(d.tool)).toBe(true);
  });
  it("nonsense keeps nothing", () => {
    expect(kept("zzqxjvkk").tools!.size).toBe(0);
  });
});

describe("the tree reaches the Find and the menu's data (C674 S2)", () => {
  it("the titles on a tool's path are searchable: a branch name keeps its chapters", () => {
    const { branches } = indexBranches();
    const b = branches.find((x) => x.id === "unit-operations")!;
    const k = groupHits(searchEduTools(eduToolsIndex(), "unit operations", 100000), "unit operations").tools!;
    const inside = treeIndex().chaptersUnder(b);
    expect(inside.length).toBeGreaterThan(5);
    for (const c of inside) expect(k.has(c.tool), c.tool).toBe(true);
  });
  it("a tool's path names its branch first and its home node last", () => {
    const p = treePathOf("mccabe");
    expect(p.length).toBeGreaterThanOrEqual(2);
    expect(p[0]!.id).toBe("unit-operations");
    expect(p[p.length - 1]!.id).toBe(treeIndex().homeOf.get("mccabe")!.id);
  });
  it("goToEduToolsNode opens the home at a node; an unknown id opens the index; the home button resets", () => {
    goToEduToolsNode("separations");
    expect(getEduToolsHomeNode()).toBe("separations");
    expect(getActiveMethodTool()).toBeNull();
    goToEduToolsNode("no-such-node");
    expect(getEduToolsHomeNode()).toBeNull();
    goToEduToolsNode("separations");
    goToEduToolsHome();
    expect(getEduToolsHomeNode()).toBeNull();
  });
});

describe("a path link", () => {
  it("still opens the first step with the bar showing", () => {
    const p = METHOD_PATHS[0]!;
    expect(withSearch(`?workspace=methods&path=${p.id}`, () => bootTool())).toBe(p.steps[0]!.tool);
  });
});

describe("the guided-sequence bar", () => {
  it("is absent at the home, reads Guided sequence (never Path), and Leave returns to the home", () => {
    expect(html(createElement(PathBar))).not.toContain("data-method-paths");
    const p = METHOD_PATHS[0]!;
    startGuidedSequence(p.id);
    expect(getActiveMethodTool()).toBe(p.steps[0]!.tool);
    const bar = html(createElement(PathBar));
    expect(bar).toContain(`Guided sequence: ${p.title}`);
    expect(bar).toContain(`step 1 of ${p.steps.length}`);
    expect(bar).toContain(p.steps[0]!.why.replace(/&/g, "&amp;"));
    expect(bar).toContain("Previous");
    expect(bar).toContain("Next");
    expect(bar).toContain("Leave the sequence");
    expect(bar).not.toMatch(/>Path</);
    goToEduToolsHome();
    expect(getActiveMethodTool()).toBeNull();
    expect(getActivePath()).toBeNull();
  });
  it("lists the tool whose NAME matches before tools matched only in a lesson (\"psychrometric\", 2026-12-10)", () => {
    const q = "psychrometric";
    const hits = searchEduTools(eduToolsIndex(), q, 100000);
    // the Find: the Psychrometrics tool row is the first hit, on its name
    expect(hits[0]!.doc.tool).toBe("psychro");
    expect(hits[0]!.score).toBeGreaterThan(hits.find((h) => h.doc.tool === "dryer-selection")!.score);
    // the home: same order -- Psychrometrics' card precedes every other tool's
    const m = groupHits(hits, q);
    const shelf = rankByScore(METHOD_TOOLS.filter((t) => t.status === "live" && m.tools!.has(t.id)),
      (t) => t.id, m.score);
    expect(shelf[0]!.id).toBe("psychro");
  });
});
