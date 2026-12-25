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

/* Choupo -- Copyright (C) Vítor Geraldes and the Choupo contributors; GPL-3.0-or-later.
 * C674 S1: the curricular tree and the views derived from it.  Defects caught: a live tool
 * placed in no node (drawn nowhere) or in two; a node shown as a family with no intro (the site
 * and the AI page print it); a single-chapter node or the reference shelf given a chapter bar;
 * a `?family=` that knows only the old families; a reader that assumes a number of levels. */
import { describe, expect, it } from "vitest";
import {
  CURRICULUM_TREE, indexTree, isChapterRef, isToWrite, isTreeNode,
  type TreeNode,
} from "../src/ui/methods/curriculumTree.js";
import {
  METHOD_DISCIPLINES, METHOD_FAMILIES, METHOD_TOOLS, bootTool, familyById, familyOf,
  nodeEntryTool, treeIndex,
} from "../src/ui/methods/registry.js";

const live = METHOD_TOOLS.filter((m) => m.status === "live").map((m) => m.id as string);
const idx = treeIndex();
const withUrl = (search: string): string | null => {
  const g = globalThis as { window?: unknown };
  const saved = g.window;
  g.window = { location: { search } };
  try { return bootTool(); } finally { g.window = saved; }
};

describe("the tree covers the live tools exactly once", () => {
  it("every live tool is a chapter of exactly one node; no chapter names a dead tool", () => {
    const seen: string[] = [];
    for (const { node } of idx.nodes)
      for (const c of node.children) if (isChapterRef(c)) seen.push(c.tool);
    expect(seen.length).toBe(new Set(seen).size);
    expect([...seen].sort()).toEqual([...live].sort());
    expect(live.length).toBe(201);
    expect(live.length).toBe(201);
    expect(live.length).toBe(201);
    expect(live.length).toBe(201);
    expect(live.length).toBe(201);
    expect(live.length).toBe(201);
    expect(idx.duplicates).toEqual([]);
    for (const t of live) expect(idx.homeOf.has(t), t).toBe(true);
  });
  it("node ids are unique, `entry` is a published descendant, `line` is at most 110 characters", () => {
    const ids = idx.nodes.map((n) => n.node.id);
    expect(ids.length).toBe(new Set(ids).size);
    for (const { node } of idx.nodes) {
      if (node.entry) expect(idx.chaptersUnder(node).some((c) => c.tool === node.entry), node.id).toBe(true);
      if (node.line) expect(node.line.length, node.id).toBeLessThanOrEqual(110);
    }
  });
  it("every seeAlso names a live tool whose home is elsewhere, in a published node", () => {
    let n = 0;
    for (const { node } of idx.nodes) for (const s of node.seeAlso ?? []) {
      n++;
      expect(live, s.tool).toContain(s.tool);
      expect(idx.homeOf.get(s.tool)?.id, `${node.id} <- ${s.tool}`).not.toBe(node.id);
      expect(idx.published(node), node.id).toBe(true);
      expect(s.why.length, s.tool).toBeGreaterThan(10);
    }
    expect(n).toBeGreaterThan(40);
  });
  it("to-write nodes and chapters are in the file and in no derived view", () => {
    const towrite: string[] = [];
    for (const { node } of idx.nodes) for (const c of node.children) if (isToWrite(c)) towrite.push(c.toWrite);
    //  C0a (C747): the eleven entry chapters of the design are listed ONCE, here.  A chapter
    //  slice turns its id into a live tool and edits nothing in this test: the to-write lines
    //  must be exactly those of the eleven that are not live tools (a chapter dropped from the
    //  tree, or a to-write line outside the design, still fails), and the node "balances" is
    //  hidden exactly while its entry chapter `process-formulation` is not live.
    const ENTRY_CHAPTERS = [
      "process-formulation", "gibbs-chemical-potential", "pure-fluid-states", "phases-in-contact",
      "reaction-equilibrium", "ionic-solutions", "local-balance", "unit-operation-principle",
      "product-to-investment", "tank-response", "equations-to-result"];
    expect(ENTRY_CHAPTERS.length).toBe(11);
    expect([...towrite].sort()).toEqual(ENTRY_CHAPTERS.filter((id) => !live.includes(id)).sort());
    const hidden = idx.nodes.filter(({ node }) => !idx.published(node)).map(({ node }) => node.id);
    if (live.includes("process-formulation")) expect(hidden).not.toContain("balances");
    else expect(hidden).toContain("balances");
    //  C675 R2: the steam cycle is a tool, so the node of pure substances and cycles is published
    expect(hidden).not.toContain("pure-fluids-cycles");
    const shown = new Set(METHOD_FAMILIES.map((f) => f.id));
    for (const h of hidden) expect(shown.has(h), h).toBe(false);
    for (const f of METHOD_FAMILIES) for (const s of f.steps) expect(towrite).not.toContain(s.tool);
  });
  it("the nine branches, the aside and the shelf are pinned by id, in the synthesis's order", () => {
    expect(CURRICULUM_TREE.children.filter(isTreeNode).map((n) => n.id)).toEqual([
      "how-choupo-works", "balances", "thermo", "transport", "reactors", "unit-operations",
      "design-economics", "control", "safety", "computation-data", "reference"]);
  });
  it("every branch names one accent of the colour table, and no two share one", () => {
    const acc = CURRICULUM_TREE.children.filter(isTreeNode).map((n) => n.accent);
    for (const a of acc) expect(METHOD_DISCIPLINES as readonly (string | undefined)[]).toContain(a);
    expect(new Set(acc).size).toBe(acc.length);
  });
});

describe("the derived families", () => {
  it("a family has two or more published chapters, an intro, and a tool is in at most one", () => {
    const seen = new Set<string>();
    for (const f of METHOD_FAMILIES) {
      expect(f.steps.length, f.id).toBeGreaterThanOrEqual(2);
      expect(f.intro.length, `${f.id} has no intro`).toBeGreaterThan(40);
      for (const s of f.steps) { expect(seen.has(s.tool), s.tool).toBe(false); seen.add(s.tool); }
    }
    // the eleven pre-tree families survive under their ids
    for (const id of ["drying", "reactors", "adsorption", "distillation", "thermodynamics", "mixtures",
      "phase-equilibrium", "heat", "pressure-and-flow", "absorption-extraction", "membranes"])
      expect(familyById(id), id).not.toBeNull();
  });
  it("single-chapter nodes and the reference shelf draw no chapter bar", () => {
    for (const t of ["what-is-exergy", "route-screening", "particle-size-milling", "cyclones", "fluidised-beds",
      "rules-of-thumb", "tree-of-chemistry", "open-molecular-tools"] as const)
      expect(familyOf(t), t).toBeNull();
  });
  it("a sequence node reads its developments as one family", () => {
    const f = familyById("reactors")!;
    expect(f.steps.map((s) => s.tool)).toEqual(["reactor-balances", "how-do-we-know-k", "levenspiel",
      "reactor-ladder", "approach-to-equilibrium", "optimal-temperature", "limiting-reactant", "vanheerden", "operating-window", "thiele", "methane-assembly"]);
    expect(familyOf("vanheerden")?.id).toBe("reactors");
    expect(familyById("ideal-reactors")).toBeNull();
  });
  it("the twelve tools that change node keep a family, or lose it by the one-chapter rule", () => {
    expect(familyOf("two-roots")?.id).toBe("equations-of-state");
    expect(familyOf("pcsaft-theory")?.id).toBe("equations-of-state");
    expect(familyOf("pinch-composite")?.id).toBe("energy-integration");
    expect(idx.homeOf.get("fluidised-beds")?.id).toBe("fluid-particle");
    expect(idx.homeOf.get("filter-press-cycle")?.id).toBe("solid-liquid-separation");
  });
});

describe("?family= and ?node= accept any node of the tree", () => {
  it("every published node opens its entry chapter, or its first", () => {
    for (const { node } of idx.nodes) {
      if (!idx.published(node)) continue;
      const first = idx.chaptersUnder(node)[0]!.tool;
      const want = node.entry ?? first;
      expect(nodeEntryTool(node.id), node.id).toBe(want);
      if (node.id !== "edutools") {
        expect(withUrl(`?workspace=methods&family=${node.id}`), node.id).toBe(want);
        expect(withUrl(`?workspace=methods&node=${node.id}`), node.id).toBe(want);
      }
    }
    expect(withUrl("?workspace=methods&family=thermo")).toBe("thermodynamic-system");
    expect(withUrl("?workspace=methods&family=separations")).toBe("column-system");
  });
  it("an unknown or unpublished id goes back to the home, no error", () => {
    expect(withUrl("?workspace=methods&family=no-such-node")).toBeNull();
    expect(withUrl("?workspace=methods&family=scenarios-layers")).toBe("layers-of-protection");
    expect(nodeEntryTool(undefined)).toBeNull();
  });
});

describe("no reader assumes a number of levels", () => {
  const depthOf = (n: TreeNode): number =>
    1 + Math.max(0, ...n.children.filter(isTreeNode).map(depthOf));
  it("the published tree is at most four levels below its root (shown depth)", () => {
    // root > branch > development > family > chapter: the chapter is the fourth step down.
    const published = idx.nodes.filter(({ node }) => idx.published(node));
    const deepest = Math.max(...published.map(({ path }) => path.length - 1));
    expect(deepest).toBeLessThanOrEqual(4);
    expect(depthOf(CURRICULUM_TREE)).toBeGreaterThan(3);
  });
  it("a five-level fixture runs the index, the families and the entry", () => {
    const L = (tool: string) => ({ tool: tool as never, label: tool, why: `why ${tool}` });
    const fixture: TreeNode = { id: "r", title: "R", children: [
      { id: "a", title: "A", children: [
        { id: "b", title: "B", children: [
          { id: "c", title: "C", children: [
            { id: "d", title: "D", intro: "intro of d", children: [L("t1"), L("t2")] },
            { id: "e", title: "E", children: [L("t3")] },
          ] },
        ] },
      ] },
      { id: "s", title: "S", sequence: true, intro: "a sequence", children: [
        L("t4"), { id: "s2", title: "S2", children: [{ id: "s3", title: "S3", children: [L("t5")] }] } ] },
      { id: "ref", title: "Ref", lookup: true, children: [L("t6"), L("t7")] },
    ] };
    const f = indexTree(fixture, (t) => t !== "t7");
    expect(f.families.map((x) => x.id)).toEqual(["d", "s"]);
    expect(f.familyOf("t1")?.steps.map((s) => s.tool)).toEqual(["t1", "t2"]);
    expect(f.familyOf("t3")).toBeNull();
    expect(f.familyOf("t5")?.id).toBe("s");
    expect(f.familyOf("t6")).toBeNull();
    expect(f.entryTool("a")).toBe("t1");
    expect(f.entryTool("s3")).toBe("t5");
    expect(f.entryTool("nope")).toBeNull();
    expect(f.published(f.byId.get("ref")!.node)).toBe(true);
  });
});
