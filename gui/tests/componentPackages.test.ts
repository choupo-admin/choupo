// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The records read one at a time: the packages and the worker must
 *  agree on where a record is, and a case must ask only for the names it needs. */
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import vm from "node:vm";
import { expect, it } from "vitest";
// @ts-expect-error -- plain JavaScript, run by node before the build
import { SHARDS, fnv1a, isPackaged, pack, records, stage } from "../scripts/componentPackages.mjs";
import { caseComponents } from "../src/case/catalogue.js";
import { searchPackaged, type PackagedRow } from "../src/case/componentPackages.js";

const root = resolve(__dirname, "../..");
function worker(fetch: unknown) {
  const self = { postMessage() {}, addEventListener() {}, location: { href: "http://x/app/workers/solverWorker.js" } };
  const source = readFileSync(join(root, "gui/public/workers/solverWorker.js"), "utf8");
  const ctx = vm.createContext({ self, fetch, URL, TextEncoder, console });
  return vm.runInContext(`${source}\n;({ fnv1a, packagedNames, packagedRecords, PACKAGE_SHARDS });`, ctx) as {
    fnv1a(n: string): number; PACKAGE_SHARDS: number;
    packagedNames(files: Record<string, string>, standards: Set<string>): string[];
    packagedRecords(names: string[]): Promise<Record<string, string>>;
  };
}

it("packs every record once, and the worker finds it unchanged with one small file read", async () => {
  const source = mkdtempSync(join(tmpdir(), "pred-src-")), target = mkdtempSync(join(tmpdir(), "pred-out-"));
  const all = join(root, "data/standards/components");
  const names = [...records(all)].filter(([, t]) => isPackaged(t)).slice(0, 300).map(([n]) => n);
  for (const n of names) writeFileSync(join(source, `${n}.dat`), readFileSync(join(all, `${n}.dat`)));
  expect(pack(source, target)).toBe(300);
  const index = JSON.parse(readFileSync(join(target, "index.json"), "utf8"));
  expect(index.rows.map((r: string[]) => r[0]).sort()).toEqual([...names].sort());
  const asked: string[] = [];
  const w = worker(async (url: string) => {
    asked.push(url);
    return { ok: true, json: async () => JSON.parse(readFileSync(join(target, url.split("/components/")[1]!), "utf8")) };
  });
  expect(w.PACKAGE_SHARDS).toBe(SHARDS);
  for (const n of names) expect(w.fnv1a(n)).toBe(fnv1a(n));
  const got = await w.packagedRecords([names[7]!, "aNameThatIsNowhere"]);
  expect(Object.keys(got)).toEqual([names[7]]);
  expect(got[names[7]!]).toBe(readFileSync(join(all, `${names[7]}.dat`), "utf8"));
  expect(asked.length).toBeLessThanOrEqual(2);
  expect(asked[0]).toContain("http://x/app/components/s/");
});

it("asks only for the names a case lists that are found nowhere else", () => {
  const w = worker(async () => { throw new Error("no fetch expected"); });
  const std = new Set(["water"]);
  const dict = (t: string) => ({ "constant/thermoPhysPropDict": t, "constant/components/mine.dat": "name mine;" });
  expect(w.packagedNames(dict("components ( water mine );"), std)).toEqual([]);
  expect([...w.packagedNames(dict("components ( water limonene // benzene\n mine );"), std)]).toEqual(["limonene"]);
  expect([...w.packagedNames(dict("operations ( { type componentLookup; component myrcene; } { solute carvone; solvents ( water pinene ); } );"), std)])
    .toEqual(["myrcene", "carvone", "pinene"]);
});

it("the engine's package and the packages together hold every record once", () => {
  const stageDir = mkdtempSync(join(tmpdir(), "stage-"));
  mkdirSync(join(stageDir, "std/components"), { recursive: true });
  for (const f of ["water.dat", "2Methoxypyridine.dat"]) copyFileSync(join(root, "data/standards/components", f), join(stageDir, "std/components", f));
  stage(join(stageDir, "std"), join(stageDir, "out"));
  expect(readdirSync(join(stageDir, "out/components"))).toEqual(["water.dat"]);
  expect(pack(join(stageDir, "std/components"), join(stageDir, "packed"))).toBe(1);
});

it("searches by title, formula and CAS, exact first, and never offers a name a better record has", () => {
  const rows: PackagedRow[] = [
    ["limoneneOxide", "C10H16O", "1195-92-2", "limonene oxide"],
    ["limonene", "C10H16", "138-86-3", ""], ["toluene", "C7H8", "108-88-3", ""],
  ];
  expect(searchPackaged(rows, "limonene", new Set()).hits.map((r) => r[0])).toEqual(["limonene", "limoneneOxide"]);
  expect(searchPackaged(rows, "138-86-3", new Set()).hits.map((r) => r[0])).toEqual(["limonene"]);
  expect(searchPackaged(rows, "toluene", new Set(["toluene"])).total).toBe(0);
  expect(searchPackaged(rows, "li", new Set()).total).toBe(0);
  expect(searchPackaged(rows, "limonene", new Set(), 1)).toMatchObject({ total: 2, hits: [rows[1]] });
});

it("a copy of a predicted record inside a case keeps saying it is predicted", () => {
  const all = join(root, "data/standards/components");
  for (const f of ["110Diiododecane.dat", "limonene.dat"].filter((x) => readdirSync(all).includes(x))) {
    const got = caseComponents({ [`constant/components/${f}`]: readFileSync(join(all, f), "utf8") });
    expect(got.map((m) => m.origin)).toEqual(["predicted"]);
  }
});

it("an address may name a predicted compound; a name nobody holds is not returned", async () => {
  const { packagedAmong } = await import("../src/case/componentPackages.js");
  const real = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ shards: 1, count: 1, rows: [["1Nonanol", "C9H20O", "143-08-8", "nonan-1-ol"]] }))) as typeof fetch;
  try { expect(await packagedAmong(["1Nonanol", "nobodysCompound"])).toEqual(["1Nonanol"]); } finally { globalThis.fetch = real; }
});
