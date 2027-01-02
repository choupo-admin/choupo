// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The component records the page does not carry: a light index, read once when
 *  a search first needs it, and one record at a time.  The files are written by
 *  gui/scripts/componentPackages.mjs; the package of a name is
 *  fnv1a(name) % shards, there, here and in the worker. */

export type PackagedRow = readonly [name: string, formula: string, cas: string, title: string];
export interface PackagedIndex { shards: number; count: number; rows: PackagedRow[] }

const url = (file: string) => `${import.meta.env.BASE_URL}components/${file}`;

async function json<T>(file: string): Promise<T> {
  const res = await fetch(url(file), { cache: "no-cache" });
  if (!res.ok) throw new Error(`HTTP ${res.status} reading ${url(file)}`);
  return await res.json() as T;
}

let index: Promise<PackagedIndex> | null = null;
export function packagedIndex(): Promise<PackagedIndex> {
  index ??= json<PackagedIndex>("index.json").catch((e) => { index = null; throw e; });
  return index;
}

function fnv1a(name: string): number {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(name)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h;
}

/** The record of one compound, as it is in the repository. */
export async function packagedRecord(name: string): Promise<string> {
  const { shards } = await packagedIndex();
  const text = (await json<Record<string, string>>(`s/${fnv1a(name) % shards}.json`))[name];
  if (!text) throw new Error(`'${name}' is not in the component catalogue`);
  return text;
}

/** Of the names an address asks for, those the packages hold. */
export async function packagedAmong(names: readonly string[]): Promise<string[]> {
  if (names.length === 0) return [];
  const have = new Set((await packagedIndex()).rows.map((r) => r[0]));
  return names.filter((n) => have.has(n));
}

/** Name, title, formula or CAS; exact first, then those that start with the
 *  text, then the rest, short names first.  `skip`: names already listed. */
export function searchPackaged(rows: readonly PackagedRow[], query: string, skip: ReadonlySet<string>,
                                limit = 40): { hits: PackagedRow[]; total: number } {
  const q = query.trim().toLowerCase();
  if (q.length < 3) return { hits: [], total: 0 };
  const found: { row: PackagedRow; rank: number }[] = [];
  for (const row of rows) {
    if (skip.has(row[0])) continue;
    const keys = [row[0].toLowerCase(), row[3].toLowerCase(), row[1].toLowerCase(), row[2]];
    if (!keys.some((k) => k.includes(q))) continue;
    found.push({ row, rank: keys.includes(q) ? 0 : keys.some((k) => k.startsWith(q)) ? 1 : 2 });
  }
  found.sort((a, b) => a.rank - b.rank || a.row[0].length - b.row[0].length || a.row[0].localeCompare(b.row[0]));
  return { hits: found.slice(0, limit).map((f) => f.row), total: found.length };
}
