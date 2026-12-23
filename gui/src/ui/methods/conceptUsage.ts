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

/*---------------------------------------------------------------------------*\
  conceptUsage -- the concept links read BACKWARDS (C1032): for the concepts a
  section declares, the chapters that mark them.  Pure; derived from the same
  concept index the card reads, so nothing is listed by hand.
\*---------------------------------------------------------------------------*/

import type { ConceptIndex } from "./conceptIndex.js";
import { conceptMarksOf } from "./lessonTex.js";
import { METHOD_TOOLS, treeIndex, type MethodToolId } from "./registry.js";

/** One chapter that links, and the section of its first mention. */
export interface Usage { readonly tool: MethodToolId; readonly label: string; readonly key: string }

/** The chapters in the order of the curricular tree; a chapter outside the
 *  tree follows, in the registry's order. */
export function chapterOrder(): MethodToolId[] {
  const tree = treeIndex();
  const inTree = tree.chaptersUnder(tree.nodes[0]!.node).map((c) => c.tool);
  const seen = new Set(inTree);
  return [...inTree, ...METHOD_TOOLS.map((t) => t.id).filter((id) => !seen.has(id))];
}

/** Chapters that mark any of `ids`, once each, in `order`, the home chapters
 *  of those concepts left out. */
export function usedIn(
  ix: ConceptIndex, ids: readonly string[], order: readonly MethodToolId[] = chapterOrder(),
): Usage[] {
  const wanted = new Set(ids);
  const homes = new Set(ids.map((id) => ix.byId.get(id)?.tool));
  const first = new Map<MethodToolId, string>();
  for (const u of ix.units) {
    if (homes.has(u.tool) || first.has(u.tool)) continue;
    const marks = u.prose.some((p) => conceptMarksOf(p).some((m) => wanted.has(m.id)));
    if (marks) first.set(u.tool, u.key);
  }
  return order.filter((t) => first.has(t)).map((tool) => ({
    tool, key: first.get(tool)!, label: METHOD_TOOLS.find((t) => t.id === tool)?.label ?? tool,
  }));
}
