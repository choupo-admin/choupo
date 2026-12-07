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

/*  THE CASE TREE, AS DATA.
 *
 *  Pure functions that turn the flat list of case-relative paths the Case
 *  workspace holds (authored files + harvested run outputs) into a nested
 *  tree, and squash single-child directory chains.  Kept out of the React
 *  component so the shape can be TESTED without rendering anything -- until
 *  2026-09-05 nothing pinned how the tree grouped, and the grouping was wrong
 *  in a way no test could have said (two levels, everything deeper drawn as
 *  one row with slashes in it).
 *
 *  The paths are the truth; this module never invents a level and never
 *  drops one.  A file with no slash is a ROOT leaf.  `.cho` markers are
 *  skipped (the openable entity is the folder, and the marker is empty).
 */

export type TreeNode = {
  /** full path prefix of this node, e.g. "sectors/BRINE" -- the collapse key */
  prefix: string;
  /** the label to draw: one segment, or a joined chain after squash() */
  label: string;
  children: Map<string, TreeNode>;
  /** files that live directly in this node (full paths) */
  leaves: string[];
};

export function buildTree(files: string[]): TreeNode {
  const root: TreeNode = { prefix: "", label: "", children: new Map(), leaves: [] };
  for (const f of files) {
    if (f.endsWith(".cho")) continue;
    const parts = f.split("/");
    if (parts.length === 1) { root.leaves.push(f); continue; }
    let node = root;
    //  `parts.length >= 2` here, so every index below the last is a segment;
    //  the `?? ""` satisfies noUncheckedIndexedAccess without a non-null
    //  assertion, and an empty segment (a doubled slash) is never produced by
    //  the engine's writers -- it would build a folder named "" and be seen.
    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i] ?? "";
      let next = node.children.get(seg);
      if (!next) {
        next = {
          prefix: node.prefix ? node.prefix + "/" + seg : seg,
          label: seg,
          children: new Map(),
          leaves: [],
        };
        node.children.set(seg, next);
      }
      node = next;
    }
    node.leaves.push(f);
  }
  return root;
}

/*  A chain of single-child, file-less directories is one label.
 *  `sectors` -> `BRINE` with nothing else in `sectors/` reads better as
 *  `sectors/BRINE`: vertical space spent on a choice the reader does not
 *  have.  Applied AFTER buildTree so `prefix` (the collapse key and the sort
 *  key) stays the REAL path of the deepest folder in the chain -- the label
 *  is presentation, the prefix is identity.  The root is never squashed:
 *  a case with a single top-level folder still shows that folder.  */
export function squash(node: TreeNode, isRoot = true): TreeNode {
  const kids = Array.from(node.children.values()).map((k) => squash(k, false));
  node.children = new Map(kids.map((k) => [k.label, k]));
  const only = kids[0];
  if (!isRoot && node.leaves.length === 0 && kids.length === 1 && only) {
    return {
      prefix: only.prefix,
      label: node.label + "/" + only.label,
      children: only.children,
      leaves: only.leaves,
    };
  }
  return node;
}

/*  THE KIND OF A DIRECTORY -- one home (2026-09-05).
 *
 *  A case directory is one of five kinds, and until 2026-09-05 the tree drew
 *  three of them in one colour, sorted alphabetically together: on the
 *  flagship plant `converged/` sat between two sectors and read as a fifth
 *  sector, and nothing told a student which folders the RUN writes (and
 *  overwrites) and which they author.  The code KNEW -- the worker harvests
 *  exactly the run outputs, the workspace merges them from their own result
 *  fields -- and the fact was thrown away before drawing.  It lived in five
 *  places (worker list, two result fields, the workspace merge, CaseIntro's
 *  own positive keep-list) and in none of them as a classification.  This
 *  is it.
 *
 *    declared  system/ constant/                 what the case DECLARES (dicts)
 *    state0    0/                                 the authored initial state
 *    sector    any other folder                   a sub-case: its own system/ 0/ ...
 *    output    converged/ design/ ...             written by the solver on EVERY run
 *    interior  <view>/internalStates/             what each unit holds inside it
 *
 *  Kind is decided on the PATH, never on a squashed label: everything under
 *  an output root is output (`converged/CONCENTRATION` squashes into one
 *  label, and its kind must still be output); everything under `0/` is
 *  initial state; otherwise the node's own name decides.  The ontology is
 *  docs/architecture/stream-state-architecture.md section 2.
 *
 *  A STATE VIEW CARRIES ITS UNIT INTERIORS (2026-09-06), under ONE root of
 *  their own: `<view>/internalStates/<SECTOR>/<unit>` is ONE file per unit
 *  (blocks inside), beside the sector folders that hold the stream files.
 *  The root is what tells an interior from a sector -- the first shape, one
 *  day old, filed a DIRECTORY per unit beside the stream files, and then a
 *  view's directories could not be told apart from a path alone (the case's
 *  geography had to be passed in).  Now the path says it: `internalStates`
 *  as the second segment of a state view, and everything under it, is
 *  "interior".  That is ALL the GUI does with the new root (2026-09-06,
 *  struck after the third reading: no virtual grouping, no further shaping;
 *  the layout is closed, and what changes it next is a student, not a
 *  reflection).  */
export type NodeKind = "declared" | "state0" | "sector" | "output" | "interior";

/*  Every directory the ENGINE writes as run output (stream-state-architecture
 *  section 2).  The worker's OUTPUT_ROOTS harvests the subset MEMFS produces
 *  today (converged, design); this list classifies everything the DISK can
 *  hold, so a case opened from a folder with `iterations/` draws it dimmed
 *  too.  caseTree.test.ts pins that the worker's list is a subset of this
 *  one.  `internalStates` is NOT a root: it lives inside a view.  */
export const RUN_OUTPUT_ROOTS: readonly string[] =
  ["converged", "design", "iterations", "economics", "postProcessing", "reports"];

/*  THE ROOT, inside a state view, under which the unit interiors are filed
 *  -- the GUI's one copy of the engine's `InternalStateIO::ROOT`.  */
export const INTERIOR_ROOT = "internalStates";

//  A time-integrated run's trajectory.csv sits at the case root and is run
//  output too (C482 part 1).
export const RUN_OUTPUT_FILES: readonly string[] = ["trajectory.csv"];

const isInstant = (seg: string) => /^(\d+(\.\d+)?|\d(\.\d+)?[eE][-+]?\d+)$/.test(seg);   // 0.01/ 0.02/ ... transient snapshots

/*  IS THIS PATH SOMETHING THE RUN WROTE?  The view a path sits in decides:
 *  everything under a run-output root or a transient instant is the run's,
 *  whatever its kind -- a unit interior under `converged/` is a run output
 *  and one under `0/` is authored, and `kindOf` says "interior" for both.
 *  CaseIntro's keep-list reads THIS, not the kind: keyed on the kind it
 *  would have listed `converged/internalStates/column01` as a file the
 *  student authored.  */
export function isRunOutput(prefix: string): boolean {
  const first = prefix.split("/")[0] ?? "";
  return first !== "0" && (RUN_OUTPUT_ROOTS.includes(first) || RUN_OUTPUT_FILES.includes(first) || isInstant(first));
}

/*  WHAT A READER MAY DO WITH THE FILE IN FRONT OF THEM -- one sentence per
 *  answer, and each written ONCE.  The pop-out printed the authored sentence
 *  under EVERY file it opened, so a student who followed it on a
 *  `converged/` stream edited the file, reloaded, saw nothing change, and
 *  had no way to learn from the screen that the next run had rewritten it.
 *  The run-output sentence is the one the Case tree's `run output` badge has
 *  always carried; it lives here, beside the predicate that decides which of
 *  the two applies, so the pop-out and the badge can never drift apart.  */
export const AUTHORED_FILE_HINT =
  "Edit this file in your text editor and reload the case in the Choupo tab.";
export const RUN_OUTPUT_HINT =
  "Written by the solver on every run and regenerated whole -- edit system/ or 0/ instead.";

export function kindOf(prefix: string): NodeKind {
  const segs = prefix.split("/");
  const first = segs[0] ?? "";
  //  `0` is BOTH a numeric name and the authored state view, and the authored
  //  reading wins -- `isInstant` must never see it (the transient instants are
  //  `0.01/ 50/ 1000/`, and `0/` is the one a student writes).
  const view = first === "0" ? "state0"
             : RUN_OUTPUT_ROOTS.includes(first) || RUN_OUTPUT_FILES.includes(first) || isInstant(first) ? "output"
             : null;
  if (view) {
    //  Inside a state view: the interiors' own root, and everything under
    //  it, is "interior"; every other level is the view's own kind (a
    //  sector the view repeats from the case's geography).
    if (segs.length > 1 && segs[1] === INTERIOR_ROOT) return "interior";
    return view;
  }
  const last = segs[segs.length - 1] ?? "";
  if (last === "system" || last === "constant") return "declared";
  if (last === "0") return "state0";
  return "sector";
}

/*  The reading order a student needs: what the case DECLARES (system/, then
 *  constant/), the SECTORS it is made of, and then the VIEWS of that same
 *  geography -- 0/ first (the state before solving, and the one view the
 *  student authors), then what the RUN produced.  0/ moved from beside the
 *  declared dicts to the head of the views on 2026-09-05 (Vitor, with a
 *  reading he brought from ChatGPT): the views repeat the plant's geography
 *  and read best adjacent; colour, not position, says which of them is
 *  authored.  By kind, then by name; every depth; from the node's PATH.  */
/*  A node's OWN kind -- decided on its first own segment, never on a squashed
 *  tail.  `squash()` joins `DRYING` + `system` into the label `DRYING/system`
 *  with prefix `DRYING/system`; read from the tail that node is "declared"
 *  and sorts FIRST at the root, above `system/` itself -- the sector vanishes
 *  into a yellow line (found by the ordering test on 2026-09-05).  The node
 *  drawn at this depth IS `DRYING`, so its kind is kindOf("DRYING"): the
 *  prefix up to and including the first segment of its label.  */
export function nodeKind(node: TreeNode): NodeKind {
  const head = node.label.split("/")[0] ?? node.label;
  const own = node.prefix.slice(0, node.prefix.length - node.label.length) + head;
  return kindOf(own);
}

export function rankNode(node: TreeNode): number {
  const k = nodeKind(node);
  if (k === "declared") return (node.label.split("/")[0] ?? "") === "system" ? 0 : 1;
  //  A unit interior sorts LAST, after the streams of its own sector: the
  //  boundary of a state view is read before what sits between the boundaries.
  return k === "sector" ? 2 : k === "state0" ? 3 : k === "output" ? 4 : 5;
}

export function sortedChildren(node: TreeNode): TreeNode[] {
  //  Two instant directories are ordered by TIME, numerically (1e-06 before
  //  0.001, 2 before 10), never by name.
  //  (a squashed label such as "0.5/internalStates" is read by its first segment)
  const num = (n: TreeNode) => {
    const head = n.label.split("/")[0] ?? "";
    return isInstant(head) ? parseFloat(head) : NaN;
  };
  const byTime = (a: TreeNode, b: TreeNode) =>
    Number.isNaN(num(a)) || Number.isNaN(num(b)) ? 0 : num(a) - num(b);
  return Array.from(node.children.values())
    .sort((a, b) => rankNode(a) - rankNode(b)
                 || byTime(a, b)
                 || a.label.localeCompare(b.label));
}
