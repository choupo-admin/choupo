/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later

  saveValue -- what the "Save to case" action of the property panel sends
  (C590).  A PATH and a VALUE, never dictionary text: the engine
  (bin/choupo-set) is the one writer.  This file only turns the panel's
  what-if address into the engine's `<file>:<path>` target and words the diff
  the student confirms.
\*---------------------------------------------------------------------------*/
import { zeroStatePath } from "./toGraph.js";
import type { ScratchEdit } from "./scratch.js";

/** The engine's target for a pending edit, or null when that edit cannot be
 *  saved in this slice (a stream's total F, a unit not addressed by index). */
export function saveTarget(
  path: string,
  rawFiles: { [relPath: string]: string } | undefined,
): string | null {
  if (/^units\[\d+\]\.operation\.[A-Za-z_][A-Za-z0-9_.]*$/.test(path)) return path;
  const m = /^streams\.([^.]+)\.(T|P)$/.exec(path);
  if (!m) return null;
  const rel = zeroStatePath(rawFiles, m[1]!);
  return rel === undefined ? null : `${rel}:${m[2]}`;
}

/** The value as the engine takes it: "380 K" / "2.5". */
export function saveValueText(e: ScratchEdit): string {
  return e.unit ? `${e.value} ${e.unit}` : String(e.value);
}

/** The diff line shown before the write: `0/feed: T 350 K -> 380 K`. */
export function diffText(d: { file: string; path: string; old: string; new: string }): string {
  const leaf = d.path.replace(/^units\[\d+\]\.operation\./, "operation.");
  return `${d.file}: ${leaf} ${d.old} -> ${d.new}`;
}
