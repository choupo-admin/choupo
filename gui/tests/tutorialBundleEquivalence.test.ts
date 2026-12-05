// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*
  C607 S11: the tests read the tutorial glob from ONE pre-built module
  (scripts/tutorialBundlePlugin.ts); the browser build keeps Vite's own glob.
  This file is the control that the two are the same thing:

    * `tutorials.ts?production`   -- Vite's glob, not intercepted (pays the
                                     ~23 s collect, once, here);
    * `tutorials.ts?fresh-bundle` -- the plugin's bundle, re-read from disk.

  Equivalence on a clean disk proves nothing about the NEGATIVE patterns (the
  tracked tree holds no run output), so one file per negative pattern is
  PLANTED under a probe case, and both sides must drop it; a positive control
  per kind must appear on both.  The planted set is held equal to the
  negatives parsed from tutorials.ts, so a new negative without a probe fails
  here instead of passing vacuously.
*/
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const HERE = dirname(fileURLToPath(import.meta.url));
const TUTORIALS = join(HERE, "..", "..", "tutorials");
const SOURCE = readFileSync(join(HERE, "..", "src", "cases", "tutorials.ts"), "utf-8");
const PROBE = "zzS11probe";
const P = `steady/${PROBE}`;

/** negative pattern (as written in tutorials.ts) -> one file it must drop. */
const NEGATIVE_PROBES: Record<string, string> = {
  "!../../../tutorials/**/reports/**": `${P}/reports/a.txt`,
  "!../../../tutorials/**/design/**": `${P}/design/a.txt`,
  "!../../../tutorials/props/curation/fixtures/**": `props/curation/fixtures/${PROBE}.xml`,
  "!../../../tutorials/**/converged/**": `${P}/converged/a.txt`,
  "!../../../tutorials/**/archiveExtracts/**": `${P}/archiveExtracts/a.txt`,
  "!../../../tutorials/**/.build/**": `${P}/.build/a.txt`,
  "!../../../tutorials/**/log.*": `${P}/log.choupo`,
  "!../../../tutorials/**/!(experimental|reference)/*.csv": `${P}/out/txy.csv`,
  "!../../../tutorials/**/!(constant)/experimental/*.csv": `${P}/other/experimental/a.csv`,
  "!../../../tutorials/**/!(constant)/reference/*.csv": `${P}/other/reference/a.csv`,
  "!../../../tutorials/**/balanceTrajectory.meta": `${P}/balanceTrajectory.meta`,
  "!../../../tutorials/**/expected": `${P}/expected`,
  "!../../../tutorials/**/[1-9]*/**": `${P}/50/a.txt`,
  "!../../../tutorials/**/docs/**": `${P}/docs/a.tex`,
  "!../../../tutorials/**/ai/**": `${P}/ai/a.md`,
  "!../../../tutorials/**/.claude/**": `${P}/.claude/a.md`,
  "!../../../tutorials/**/AGENTS.md": `${P}/AGENTS.md`,
  "!../../../tutorials/**/CLAUDE.md": `${P}/CLAUDE.md`,
  "!../../../tutorials/**/constant/propertyData/**": `${P}/constant/propertyData/a.dat`,
  "!../../../tutorials/props/old/**": `props/old/${PROBE}/a.txt`,
};
/** Inputs that MUST be bundled, by both sides. */
const POSITIVE_PROBES = [
  `${P}/system/probeDict`,
  `${P}/constant/experimental/ok.csv`,
  `${P}/constant/reference/ok.csv`,
];

const key = (rel: string) => `../../../tutorials/${rel}`;
const planted: string[] = [];
const createdRoots: string[] = [];

type Files = Record<string, string>;
let production: Files;
let bundle: Files;

beforeAll(async () => {
  for (const root of [`steady/${PROBE}`, `props/curation/fixtures/${PROBE}.xml`, `props/old/${PROBE}`]) {
    createdRoots.push(join(TUTORIALS, root));
  }
  // `props/old` may not exist on a clean tree; remember so only ours is removed.
  for (const rel of [...Object.values(NEGATIVE_PROBES), ...POSITIVE_PROBES]) {
    const abs = join(TUTORIALS, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, `probe ${rel}\n`);
    planted.push(rel);
  }
  // Two module graphs, two ids: the production glob is NOT intercepted by the
  // plugin; the bundle id is, and is re-read from disk (not memoised).
  // (a `@vite-ignore` dynamic specifier: the query suffix has no type module)
  const load = (q: string): Promise<{ CASE_FILES: Files }> =>
    import(/* @vite-ignore */ `../src/cases/tutorials.ts?${q}`);
  production = (await load("production")).CASE_FILES;
  bundle = (await load("fresh-bundle")).CASE_FILES;
}, 300_000);

afterAll(() => {
  for (const r of createdRoots) rmSync(r, { recursive: true, force: true });
  // props/old held only our probe if it did not exist before; leave an
  // existing tracked folder alone (it is tracked, so it is non-empty).
});

describe("tutorial bundle equivalence (C607 S11)", () => {
  it("probes the negatives tutorials.ts really has, no more and no fewer", () => {
    const negatives = [...SOURCE.matchAll(/^\s*"(!\.\.\/\.\.\/\.\.\/tutorials\/[^"]+)",/gm)].map((m) => m[1]);
    expect(negatives.length).toBeGreaterThan(15);
    expect([...negatives].sort()).toEqual(Object.keys(NEGATIVE_PROBES).sort());
  });

  it("the planted positive controls reach both sides", () => {
    for (const rel of POSITIVE_PROBES) {
      expect(production[key(rel)], `production: ${rel}`).toBeDefined();
      expect(bundle[key(rel)], `bundle: ${rel}`).toBeDefined();
    }
  });

  it("every planted negative is dropped by both sides", () => {
    for (const [pattern, rel] of Object.entries(NEGATIVE_PROBES)) {
      expect(existsSync(join(TUTORIALS, rel)), `planted ${rel}`).toBe(true);
      expect(production[key(rel)], `production kept ${rel} (${pattern})`).toBeUndefined();
      expect(bundle[key(rel)], `bundle kept ${rel} (${pattern})`).toBeUndefined();
    }
  });

  it("the same keys, in the same order, with identical strings", () => {
    const pk = Object.keys(production);
    const bk = Object.keys(bundle);
    expect(pk.length).toBeGreaterThan(5000);
    expect(bk).toEqual(pk);
    const differing = pk.filter((k) => production[k] !== bundle[k]);
    expect(differing).toEqual([]);
  });
});
