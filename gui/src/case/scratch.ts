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
  The TINKERING scratch overlay.  A student may grab any numeric scalar shown
  in the Properties box and change it directly -- no need to declare a variable
  first (Vítor 2026-06-21: "without it, it's just AI").  The edits are TRANSIENT
  and LOUD: they live here as an in-memory overlay keyed by dict path, never
  written to disk; the case wears a persistent "tinkering -- not saved" badge
  while any edit exists, Run applies the overlay to the case JSON, and Reset
  snaps back to the file (the source of truth).

  This is the SAME no-save transient contract as the What-if clone+override,
  now on the MAIN Properties box instead of hidden in a tab.

  Each edit carries the value back as a unit-tagged string ("355 K", "1.2 bar")
  -- the same shape json.ts uses across the worker bridge -- so the engine's
  units-mandatory readers get their unit.  `from` is the original on-disk value
  (display units), kept so the box can show the "370 -> 355 K" diff.
\*---------------------------------------------------------------------------*/

import type { CaseFiles } from "./types.js";
import type { JsonDict, JsonValue } from "../dict/json.js";
import { scalarToSI } from "../dict/scalarSI.js";
import { streamStateSpec, zeroStatePath } from "./toGraph.js";
import { frozenStreamStateText } from "./resultSlice.js";
import { patchTopLevelScalar } from "./streamStatePatch.js";

/** One tinkered scalar.  `value`/`from` are in DISPLAY units (what the student
 *  typed / saw); `unit` is the display unit suffix the engine will read back
 *  ("K", "bar", "kmol/h", or undefined for a dimensionless knob like a reflux
 *  ratio).  `label` is a short human tag for the badge ("feed.T"). */
export interface ScratchEdit {
  value: number;
  from: number;
  unit?: string;
  label: string;
}

export type ScratchEdits = Record<string, ScratchEdit>;

/** Serialise an edit to the unit-tagged string the dict/worker bridge speaks
 *  (a dimensionless knob stays a bare number). */
export function scratchToJsonValue(e: ScratchEdit): JsonValue {
  return e.unit ? `${e.value} ${e.unit}` : e.value;
}

/** A dotted/indexed dict path the overlay addresses, e.g.
 *    streams.feed.T
 *    units[0].operation.refluxRatio
 *  Returns the parsed segments; array indices become numbers. */
export function parsePath(path: string): (string | number)[] {
  const out: (string | number)[] = [];
  for (const raw of path.split(".")) {
    const m = /^([^[\]]+)((?:\[\d+\])*)$/.exec(raw);
    if (!m) { out.push(raw); continue; }
    out.push(m[1]!);
    const idx = m[2]!;
    for (const im of idx.matchAll(/\[(\d+)\]/g)) out.push(Number(im[1]));
  }
  return out;
}

/** Immutably set `value` at `path` inside `root`, cloning ONLY the touched
 *  spine (every other branch is shared by reference).  Missing intermediate
 *  containers are created as objects; an array index into a non-array is a
 *  no-op (we never fabricate structure the dict didn't have). */
function setAtPath(root: JsonValue, segs: (string | number)[], value: JsonValue): JsonValue {
  if (segs.length === 0) return value;
  const [head, ...rest] = segs;
  if (typeof head === "number") {
    if (!Array.isArray(root)) return root;            // index into non-array: refuse
    const arr = [...(root as JsonValue[])];
    if (head < 0 || head >= arr.length) return root;  // out of range: refuse
    arr[head] = setAtPath(arr[head]!, rest, value);
    return arr as unknown as JsonValue;
  }
  const key = String(head);
  const obj = { ...((root as JsonDict) ?? {}) } as JsonDict;
  obj[key] = setAtPath((obj[key] as JsonValue) ?? {}, rest, value);
  return obj;
}

/** Apply every scratch edit to a fresh CaseFiles, returning a new object
 *  with only the touched pieces cloned.  A `streams.<name>.<F|T|P>` edit
 *  addresses the per-stream 0/ STATE PROJECTION (extraFiles) -- stream state
 *  never enters the flowsheet dict (the engine refuses a streams{} block).
 *  Every other path applies to the flowsheet JSON.  No edits -> the same
 *  object back (cheap identity), so callers can pass the result straight to
 *  the solver without a needless deep copy. */
/**
 * The operation edits IN FORCE for one unit, keyed by field.
 *
 * WHY THIS EXISTS.  Vítor, on the first tutorial: the Properties box let him
 * change the flash pressure, the outlet streams came back at the new
 * pressure -- and the NODE went on drawing the old one.  `UnitNode` renders
 * `unit.operation`, which is the value ON DISK, while the run is solved from
 * the scratch overlay.  So after a tinker the box says `P = 1.01 bar` and the
 * stream leaving it says `1.5 bar`, and nothing on the canvas reconciles
 * them.
 *
 * The overlay's own contract calls tinkering "LOUD -- a yellow amber state, a
 * from->to diff and a per-field reset", and it is: INSIDE THE PROPERTIES
 * PANEL, which is open on one unit at a time.  The canvas, which is what a
 * student actually looks at, carried no mark at all.  *A value with two homes
 * and a surface that shows the wrong one* is this project's oldest defect
 * shape, here on the surface a class sees first.
 *
 * Keyed by NAME rather than by index on purpose: the caller has a node, and
 * a node knows its name.  A unit the flowsheet does not carry returns an
 * EMPTY map, so the canvas falls back to the declared value -- the right
 * failure, because showing the declared number is merely incomplete while
 * showing someone else's edit would be wrong.
 */
export function operationScratch(
  flowsheet: JsonValue | undefined,
  unitName: string,
  edits: ScratchEdits,
): Record<string, ScratchEdit> {
  const out: Record<string, ScratchEdit> = {};
  if (!flowsheet || typeof flowsheet !== "object" || Array.isArray(flowsheet))
    return out;
  const units = (flowsheet as { units?: unknown }).units;
  if (!Array.isArray(units)) return out;
  const idx = units.findIndex(
    (u) => u !== null && typeof u === "object"
        && (u as { name?: unknown }).name === unitName);
  if (idx < 0) return out;
  //  The path the Properties panel writes: `units[i].operation.<key>`.
  const head = `units[${idx}].operation.`;
  for (const [path, edit] of Object.entries(edits))
    if (path.startsWith(head)) {
      const key = path.slice(head.length);
      //  A nested path (`a.b`) is not an operation FIELD the node draws.
      if (key.length > 0 && !key.includes(".")) out[key] = edit;
    }
  return out;
}

export function applyScratch(files: CaseFiles, edits: ScratchEdits): CaseFiles {
  const keys = Object.keys(edits);
  if (keys.length === 0) return files;
  let flowsheet = files.flowsheet as JsonValue | undefined;
  let extra: { [relPath: string]: string } | null = null;
  for (const path of keys) {
    const segs = parsePath(path);
    if (segs[0] === "streams" && segs.length === 3
        && typeof segs[1] === "string" && typeof segs[2] === "string") {
      const nm = segs[1];
      const field = segs[2];
      const merged = { ...(files.rawFiles ?? {}), ...(files.extraFiles ?? {}),
                       ...(extra ?? {}) };
      const rel = zeroStatePath(merged, nm);
      const spec = streamStateSpec(rel !== undefined ? merged[rel] : undefined);
      if (rel === undefined || !spec) continue;   // no authored 0/ state
      const si = scalarToSI(scratchToJsonValue(edits[path]!));
      if (!Number.isFinite(si)) continue;
      //  T and P: patch the ONE token of the authored text, so a declared
      //  `phase` / `vaporFraction` / phases{} survives (C590).  F rescales
      //  every component line and keeps the projection below.
      if (field === "T" || field === "P") {
        const patched = patchTopLevelScalar(
          merged[rel]!, field, String(scratchToJsonValue(edits[path]!)));
        if (patched !== undefined) {
          extra = { ...(extra ?? files.extraFiles ?? {}) };
          extra[rel] = patched;
          continue;
        }
      }
      if (field === "F") spec.F = si;
      else if (field === "T") spec.T = si;
      else if (field === "P") spec.P = si;
      else continue;
      extra = { ...(extra ?? files.extraFiles ?? {}) };
      extra[rel] = frozenStreamStateText(spec);
      continue;
    }
    if (flowsheet !== undefined)
      flowsheet = setAtPath(flowsheet, segs, scratchToJsonValue(edits[path]!));
  }
  let out = files;
  if (flowsheet !== undefined && flowsheet !== files.flowsheet)
    out = { ...out, flowsheet: flowsheet as JsonDict };
  if (extra !== null) out = { ...out, extraFiles: extra };
  return out;
}
