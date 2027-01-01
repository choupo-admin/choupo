// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// The predicted catalogue for the browser: a light index, and the records in
// small packages read one at a time.  data/groupEstimative/components holds
// tens of thousands of records (about 90 MB): too much to load with the page,
// and a case names a handful.  Runs on predev + prebuild; public/predicted/ is
// a build artefact and is not committed.
//
//   index.json      { shards, count, rows: [[name, formula, CAS, title, reviewed], ...] }
//                   reviewed: the name of the reviewed record of the same
//                   compound (same InChIKey or CAS), when there is one
//   s/<n>.json      { "<name>": "<the record, as in the repository>" }
//
// The package of a name is fnv1a(name) % shards.  The worker computes the same
// number (public/workers/solverWorker.js), so a run needs no index.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

export const SHARDS = 512;

export function fnv1a(name) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(name)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h;
}

const field = (text, key) => (new RegExp(`^${key}\\s+([^;]+);`, "m").exec(text) ?? ["", ""])[1].trim();

/** InChIKey and CAS of every reviewed record -> its name. */
function reviewedNames(standards) {
  const by = new Map();
  for (const file of standards ? readdirSync(standards) : []) {
    if (!file.endsWith(".dat")) continue;
    const text = readFileSync(join(standards, file), "utf8");
    for (const key of [field(text, "\\s*InChIKey"), field(text, "\\s*CAS")])
      if (key) by.set(key.replace(/"/g, ""), file.slice(0, -4));
  }
  return by;
}

export function pack(source, target, standards) {
  const reviewed = reviewedNames(standards);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(join(target, "s"), { recursive: true });
  const shards = Array.from({ length: SHARDS }, () => ({}));
  const rows = [];
  for (const file of readdirSync(source).sort()) {
    if (!file.endsWith(".dat")) continue;
    const name = file.slice(0, -4);
    const text = readFileSync(join(source, file), "utf8");
    const title = (/^\s*Component:\s*(.*?)\s*\([^()]*\)\s*$/m.exec(text) ?? ["", ""])[1];
    rows.push([name, field(text, "formula"), field(text, "CAS"), title === name ? "" : title,
      reviewed.get(field(text, "InChIKey")) ?? reviewed.get(field(text, "CAS")) ?? ""]);
    shards[fnv1a(name) % SHARDS][name] = text;
  }
  if (rows.length === 0) throw new Error(`[predicted] no record in ${source}`);
  shards.forEach((s, i) => writeFileSync(join(target, "s", `${i}.json`), JSON.stringify(s)));
  writeFileSync(join(target, "index.json"), JSON.stringify({ shards: SHARDS, count: rows.length, rows }));
  return rows.length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const here = dirname(fileURLToPath(import.meta.url));
  const n = pack(resolve(here, "../../data/groupEstimative/components"), resolve(here, "../public/predicted"),
    resolve(here, "../../data/standards/components"));
  console.log(`[predicted] ${n} records in ${SHARDS} packages`);
}
