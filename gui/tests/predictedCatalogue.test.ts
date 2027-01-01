// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The predicted catalogue in the browser: the packages and the worker must
 *  agree on where a record is, and a case must ask only for the names it needs. */
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import vm from "node:vm";
import { expect, it } from "vitest";
import { SHARDS, fnv1a, pack } from "../scripts/predictedCatalogue.mjs";
import { caseComponents } from "../src/case/catalogue.js";
import { searchPredicted, type PredictedRow } from "../src/case/predictedCatalogue.js";

const root = resolve(__dirname, "../..");
function worker(fetch: unknown) {
  const self = { postMessage() {}, addEventListener() {}, location: { href: "http://x/app/workers/solverWorker.js" } };
  const source = readFileSync(join(root, "gui/public/workers/solverWorker.js"), "utf8");
  const ctx = vm.createContext({ self, fetch, URL, TextEncoder, console });
  return vm.runInContext(`${source}\n;({ fnv1a, predictedNames, predictedRecords, PREDICTED_SHARDS });`, ctx) as {
    fnv1a(n: string): number; PREDICTED_SHARDS: number;
    predictedNames(files: Record<string, string>, standards: Set<string>): string[];
    predictedRecords(names: string[]): Promise<Record<string, string>>;
  };
}

it("packs every record once, and the worker finds it unchanged with one small file read", async () => {
  const source = mkdtempSync(join(tmpdir(), "pred-src-")), target = mkdtempSync(join(tmpdir(), "pred-out-"));
  const all = join(root, "data/groupEstimative/components");
  const names = readdirSync(all).filter((f) => f.endsWith(".dat")).slice(0, 300).map((f) => f.slice(0, -4));
  for (const n of names) writeFileSync(join(source, `${n}.dat`), readFileSync(join(all, `${n}.dat`)));
  expect(pack(source, target)).toBe(300);
  const index = JSON.parse(readFileSync(join(target, "index.json"), "utf8"));
  expect(index.rows.map((r: string[]) => r[0]).sort()).toEqual([...names].sort());
  const asked: string[] = [];
  const w = worker(async (url: string) => {
    asked.push(url);
    return { ok: true, json: async () => JSON.parse(readFileSync(join(target, url.split("/predicted/")[1]!), "utf8")) };
  });
  expect(w.PREDICTED_SHARDS).toBe(SHARDS);
  for (const n of names) expect(w.fnv1a(n)).toBe(fnv1a(n));
  const got = await w.predictedRecords([names[7]!, "aNameThatIsNowhere"]);
  expect(Object.keys(got)).toEqual([names[7]]);
  expect(got[names[7]!]).toBe(readFileSync(join(all, `${names[7]}.dat`), "utf8"));
  expect(asked.length).toBeLessThanOrEqual(2);
  expect(asked[0]).toContain("http://x/app/predicted/s/");
});

it("asks only when the case declares the predicted catalogue, and only for names found nowhere else", () => {
  const w = worker(async () => { throw new Error("no fetch expected"); });
  const std = new Set(["water"]);
  const dict = (head: string) => ({ "constant/thermoPhysPropDict": `${head}\ncomponents ( water limonene // benzene\n mine );`,
                                    "constant/components/mine.dat": "name mine;" });
  expect(w.predictedNames(dict(""), std)).toEqual([]);
  expect(w.predictedNames(dict("// speciesTables ( predicted );"), std)).toEqual([]);
  expect([...w.predictedNames(dict("speciesTables ( predicted );"), std)]).toEqual(["limonene"]);
});

it("searches by title, formula and CAS, exact first, and never offers a name a better record has", () => {
  const rows: PredictedRow[] = [
    ["limoneneOxide", "C10H16O", "1195-92-2", "limonene oxide", ""],
    ["limonene", "C10H16", "138-86-3", "", ""], ["toluene", "C7H8", "108-88-3", "", ""],
  ];
  expect(searchPredicted(rows, "limonene", new Set()).hits.map((r) => r[0])).toEqual(["limonene", "limoneneOxide"]);
  expect(searchPredicted(rows, "138-86-3", new Set()).hits.map((r) => r[0])).toEqual(["limonene"]);
  expect(searchPredicted(rows, "toluene", new Set(["toluene"])).total).toBe(0);
  expect(searchPredicted(rows, "li", new Set()).total).toBe(0);
  expect(searchPredicted(rows, "limonene", new Set(), 1)).toMatchObject({ total: 2, hits: [rows[1]] });
});

it("a copy of a predicted record inside a case keeps saying it is predicted", () => {
  const all = join(root, "data/groupEstimative/components");
  for (const f of ["110Diiododecane.dat", "limonene.dat"].filter((x) => readdirSync(all).includes(x))) {
    const got = caseComponents({ [`constant/components/${f}`]: readFileSync(join(all, f), "utf8") });
    expect(got.map((m) => m.origin)).toEqual(["predicted"]);
  }
});

it("names the reviewed record of the same compound when it exists under another name", () => {
  const target = mkdtempSync(join(tmpdir(), "pred-rev-")), source = mkdtempSync(join(tmpdir(), "pred-one-"));
  writeFileSync(join(source, "pentacosane.dat"), readFileSync(join(root, "data/groupEstimative/components/pentacosane.dat")));
  pack(source, target, join(root, "data/standards/components"));
  expect(JSON.parse(readFileSync(join(target, "index.json"), "utf8")).rows[0][4]).toBe("nPentacosane");
});

it("an address may name a predicted compound; a name nobody holds is not returned", async () => {
  const { predictedAmong } = await import("../src/case/predictedCatalogue.js");
  const real = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ shards: 1, count: 1, rows: [["1Nonanol", "C9H20O", "143-08-8", "nonan-1-ol", ""]] }))) as typeof fetch;
  try { expect(await predictedAmong(["1Nonanol", "nobodysCompound"])).toEqual(["1Nonanol"]); } finally { globalThis.fetch = real; }
});
