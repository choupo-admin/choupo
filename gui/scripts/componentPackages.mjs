// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// The component catalogue for the browser.  data/standards/components holds one
// record per compound, about 42 000 of them (90 MB): too much to load with the
// page, and a case names a handful.  The records that hold a measured or fitted
// value of their own travel with the page and with the engine's data package, as
// they always did; those made by the prediction methods are read one at a time,
// from small packages.  It is a matter of loading only: same folder, same
// grammar, same search.  Runs on predev + prebuild; public/components/ is a
// build artefact and is not committed.
//
//   index.json      { shards, count, rows: [[name, formula, CAS, title], ...] }
//   s/<n>.json      { "<name>": "<the record, as in the repository>" }
//
// The package of a name is fnv1a(name) % shards.  The worker computes the same
// number (public/workers/solverWorker.js), so a run needs no index.
//
//   node scripts/componentPackages.mjs            writes public/components/
//   node scripts/componentPackages.mjs --stage D  links data/standards into D, less the packaged
//                                                 records: what make/wasm.mk packs for the engine
import { linkSync, mkdirSync, copyFileSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

export const SHARDS = 512;

export function fnv1a(name) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(name)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h;
}

/** A record made by the prediction methods: its molar mass is the sum of its formula, and says so. */
export const isPackaged = (text) => /^\s*MW\s*\{[^}]*method\s+"formula-sum"/m.test(text);

const field = (text, key) => (new RegExp(`^${key}\\s+([^;]+);`, "m").exec(text) ?? ["", ""])[1].trim();

/** The .dat files of a folder, [name, text], by name. */
export function* records(source) {
  for (const file of readdirSync(source).sort())
    if (file.endsWith(".dat")) yield [file.slice(0, -4), readFileSync(join(source, file), "utf8")];
}

export function pack(source, target) {
  rmSync(target, { recursive: true, force: true });
  mkdirSync(join(target, "s"), { recursive: true });
  const shards = Array.from({ length: SHARDS }, () => ({}));
  const rows = [];
  for (const [name, text] of records(source)) {
    if (!isPackaged(text)) continue;
    const title = (/^\s*Component:\s*(.*?)\s*\([^()]*\)\s*$/m.exec(text) ?? ["", ""])[1];
    rows.push([name, field(text, "formula"), field(text, "CAS"), title === name ? "" : title]);
    shards[fnv1a(name) % SHARDS][name] = text;
  }
  if (rows.length === 0) throw new Error(`[components] no record to package in ${source}`);
  shards.forEach((s, i) => writeFileSync(join(target, "s", `${i}.json`), JSON.stringify(s)));
  writeFileSync(join(target, "index.json"), JSON.stringify({ shards: SHARDS, count: rows.length, rows }));
  return rows.length;
}

export function stage(standards, target) {
  rmSync(target, { recursive: true, force: true });
  const walk = (from, to, components) => {
    mkdirSync(to, { recursive: true });
    for (const e of readdirSync(from, { withFileTypes: true })) {
      const a = join(from, e.name), b = join(to, e.name);
      if (e.isDirectory()) walk(a, b, e.name === "components" && from === standards);
      else if (!(components && e.name.endsWith(".dat") && isPackaged(readFileSync(a, "utf8")))) {
        try { linkSync(a, b); } catch { copyFileSync(a, b); }
      }
    }
  };
  walk(standards, target, false);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const here = dirname(fileURLToPath(import.meta.url)), standards = resolve(here, "../../data/standards");
  if (process.argv[2] === "--stage") stage(standards, resolve(process.argv[3]));
  else console.log(`[components] ${pack(join(standards, "components"), resolve(here, "../public/components"))} records in ${SHARDS} packages`);
}
