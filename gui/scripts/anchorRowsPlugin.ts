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
  anchorRowsPlugin -- THE INDEPENDENT PUBLISHED VALUES a case is held to
  (C718), read off its `expected` file at build time.

  The GUI bundle leaves `expected` out on purpose (it is a recorded output,
  src/cases/tutorials.ts).  Its rows whose sixth column is `anchor` are the
  exception: they are NOT recorded from a run.  Each was typed from a
  measurement, a published table or an independent derivation, and a recording
  never rewrites it.  Those rows, and no other, are what this module carries,
  so the comparison view can set them beside the run's own numbers.

  Read at build time and never copied into a tracked file: a copy would go
  stale the first time a case gained an anchor.
\*---------------------------------------------------------------------------*/

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import type { Plugin } from "vite";

export const ANCHOR_ROWS_ID = "virtual:anchor-rows";
const RESOLVED_ID = `\0${ANCHOR_ROWS_ID}`;
const TUTORIALS = fileURLToPath(new URL("../../tutorials/", import.meta.url));

/** kind (diag, kpi, stream, csv), name, key, value */
export type AnchorTuple = [string, string, string, number];

/** The anchor rows of one `expected` file, in file order. */
export function anchorRowsOf(expected: string): AnchorTuple[] {
  const out: AnchorTuple[] = [];
  for (const raw of expected.split(/\r?\n/)) {
    const c = raw.replace(/#.*$/, "").trim().split(/\s+/);
    if (c.length < 6 || c[5] !== "anchor") continue;
    const v = Number(c[3]);
    if (c[0] && c[1] && c[2] && Number.isFinite(v)) out.push([c[0], c[1], c[2], v]);
  }
  return out;
}

/** Every case under `root` that carries one, keyed as the GUI names it. */
export function collectAnchorRows(root = TUTORIALS): Record<string, AnchorTuple[]> {
  const out: Record<string, AnchorTuple[]> = {};
  const walk = (dir: string) => {
    const file = join(dir, "expected");
    if (existsSync(file)) {
      const rows = anchorRowsOf(readFileSync(file, "utf8"));
      if (rows.length > 0) out[relative(root, dir).split("\\").join("/")] = rows;
    }
    for (const e of readdirSync(dir, { withFileTypes: true }))
      if (e.isDirectory() && !/^(constant|system|0|postProcessing|design|reports|converged)$/.test(e.name))
        walk(join(dir, e.name));
  };
  if (existsSync(root)) walk(root);
  return out;
}

export function anchorRowsPlugin(): Plugin {
  return {
    name: "choupo-anchor-rows",
    resolveId(id) { return id === ANCHOR_ROWS_ID ? RESOLVED_ID : null; },
    load(id) {
      return id === RESOLVED_ID
        ? `export const ANCHOR_ROWS = ${JSON.stringify(collectAnchorRows())};` : null;
    },
  };
}
