// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  bedProfiles -- the axial profile a fixed bed leaves in every time directory
 *  (`<t>/<unit>.profile`, C706), read into columns.
 *
 *  The file is the engine's own table (FixedBedAdsorber::profileText_): comment
 *  lines, one line of column names, one row per cell from the inlet to the
 *  outlet.
 *      z [m]   P [Pa] (Ergun closure only)   c_<component> [mol/m3]
 *      q_<adsorbate> [mol/kg]   T [K] (thermal bed only)
 *
 *  It is not a dictionary and it is not a state of the bed, so
 *  parseDynamicInstants drops it; this is its reader.  Pure: no number is
 *  changed, filled or removed.  A file that does not read is NAMED in
 *  `unreadable`, never skipped in silence: a reader that interpolates between
 *  two instants must know that one between them is missing.
 *
 *  An engine built before C706 leaves the file in `0/` alone; the map then
 *  holds one instant, and the page says that there is no profile to show.
 */

/** The profile of one bed at one written instant. */
export interface BedProfileInstant {
  /** Physical time, s (the directory's name). */
  t: number;
  /** Column name as written -> one value per cell, inlet to outlet. */
  columns: { [name: string]: number[] };
}

/** Unit name -> its instants, in time order. */
export interface BedProfiles { [unit: string]: BedProfileInstant[] }

const LEAF = /^([0-9]+(?:\.[0-9]+)?)\/([^/]+)\.profile$/;

/** One `.profile` table; null when it is not one (no row, a ragged row, a cell that is no number, z not increasing). */
export function parseBedProfile(text: string): BedProfileInstant["columns"] | null {
  const lines = text.split("\n").map((l) => l.trim()).filter((l) => l !== "" && !l.startsWith("#"));
  const head = lines[0]?.split(/\s+/);
  if (!head || head[0] !== "z" || new Set(head).size !== head.length || lines.length < 2) return null;
  const columns: { [name: string]: number[] } = Object.fromEntries(head.map((h) => [h, [] as number[]]));
  for (const line of lines.slice(1)) {
    const cells = line.split(/\s+/).map(Number);
    if (cells.length !== head.length || cells.some((v) => !Number.isFinite(v))) return null;
    cells.forEach((v, i) => columns[head[i]!]!.push(v));
  }
  const z = columns["z"]!;
  return z.every((v, i) => i === 0 || v > z[i - 1]!) ? columns : null;
}

/** Every `<t>/<unit>.profile` of a bag of files keyed by path relative to the case root. */
export function parseBedProfiles(files: { [relPath: string]: string }): { profiles: BedProfiles | null; unreadable: string[] } {
  const profiles: BedProfiles = {}, unreadable: string[] = [];
  for (const rel of Object.keys(files)) {
    const m = LEAF.exec(rel);
    if (!m) continue;
    const columns = parseBedProfile(files[rel]!);
    if (columns) (profiles[m[2]!] ??= []).push({ t: Number(m[1]), columns });
    else unreadable.push(rel);
  }
  for (const list of Object.values(profiles)) list.sort((a, b) => a.t - b.t);
  return { profiles: Object.keys(profiles).length ? profiles : null, unreadable: unreadable.sort() };
}
