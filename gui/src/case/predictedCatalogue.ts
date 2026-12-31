// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The predicted catalogue as the browser sees it: a light index, read once
 *  when a search first needs it, and one record at a time.  The files are
 *  written by gui/scripts/predictedCatalogue.mjs; the package of a name is
 *  fnv1a(name) % shards, there, here and in the worker. */

export type PredictedRow = readonly [name: string, formula: string, cas: string, title: string,
  /** the reviewed record of the same compound, under another name; "" when none */ reviewed: string];
export interface PredictedIndex { shards: number; count: number; rows: PredictedRow[] }

const url = (file: string) => `${import.meta.env.BASE_URL}predicted/${file}`;

async function json<T>(file: string): Promise<T> {
  const res = await fetch(url(file), { cache: "no-cache" });
  if (!res.ok) throw new Error(`HTTP ${res.status} reading ${url(file)}`);
  return await res.json() as T;
}

let index: Promise<PredictedIndex> | null = null;
export function predictedIndex(): Promise<PredictedIndex> {
  index ??= json<PredictedIndex>("index.json").catch((e) => { index = null; throw e; });
  return index;
}

function fnv1a(name: string): number {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(name)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h;
}

/** The record of one compound, as it is in the repository. */
export async function predictedRecord(name: string): Promise<string> {
  const { shards } = await predictedIndex();
  const text = (await json<Record<string, string>>(`s/${fnv1a(name) % shards}.json`))[name];
  if (!text) throw new Error(`'${name}' is not in the predicted catalogue`);
  return text;
}

/** Of the names an address asks for, those the predicted catalogue holds. */
export async function predictedAmong(names: readonly string[]): Promise<string[]> {
  if (names.length === 0) return [];
  const have = new Set((await predictedIndex()).rows.map((r) => r[0]));
  return names.filter((n) => have.has(n));
}

/** Name, title, formula or CAS; exact first, then those that start with the
 *  text, then the rest, short names first.  `skip`: names a better record has. */
export function searchPredicted(rows: readonly PredictedRow[], query: string, skip: ReadonlySet<string>,
                                limit = 40): { hits: PredictedRow[]; total: number } {
  const q = query.trim().toLowerCase();
  if (q.length < 3) return { hits: [], total: 0 };
  const found: { row: PredictedRow; rank: number }[] = [];
  for (const row of rows) {
    if (skip.has(row[0])) continue;
    const keys = [row[0].toLowerCase(), row[3].toLowerCase(), row[1].toLowerCase(), row[2]];
    if (!keys.some((k) => k.includes(q))) continue;
    found.push({ row, rank: keys.includes(q) ? 0 : keys.some((k) => k.startsWith(q)) ? 1 : 2 });
  }
  found.sort((a, b) => a.rank - b.rank || a.row[0].length - b.row[0].length || a.row[0].localeCompare(b.row[0]));
  return { hits: found.slice(0, limit).map((f) => f.row), total: found.length };
}
