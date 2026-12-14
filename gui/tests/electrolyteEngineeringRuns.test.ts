/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  The engineering-family chapter (tool `electrolyte-engineering`): the runs
  the page starts on open finish on THIS checkout's native choupoProps, and the
  recorded fixture the page can be mounted with is what the engine answers now.

  The binary is `$CHOUPO_PROPS` when set, else the repository root's
  `choupoProps`; the test does not skip when it is absent.  `ES_RECORD=1`
  rewrites tests/fixtures/electrolyteEngineering.json from a fresh run.
\*---------------------------------------------------------------------------*/

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { EM_SALTS } from "../src/case/electrolyteModels.js";
import {
  ES_CASE_NAME, ES_FAMILIES, ES_T_25, ionActivityCaseFiles, meissnerImax, meissnerQ, pairNote, readCurve,
  readDiagnostic, type EsRun,
} from "../src/case/electrolyteSection.js";
import { filesToCaseFiles } from "../src/cases/tutorials.js";
import { serialiseCase } from "../src/adapters/WasmAdapter.js";
import { measuredTableRaw } from "../src/ui/methods/electrolyteModelsData.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
export const FIXTURE_PATH = join(HERE, "fixtures", "electrolyteEngineering.json");

export function runNative(files: Record<string, string>): { status: number | null; out: string; run: EsRun } {
  const bin = process.env.CHOUPO_PROPS ?? join(REPO, "choupoProps");
  expect(existsSync(bin), `${bin} is absent -- run \`make all\`; this test runs the native engine and must not skip`).toBe(true);
  const dir = mkdtempSync(join(tmpdir(), "choupo-es-"));
  try {
    for (const [rel, body] of Object.entries(serialiseCase(filesToCaseFiles(ES_CASE_NAME, files)))) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), body);
    }
    const r = spawnSync(bin, [dir], { cwd: REPO, encoding: "utf-8", maxBuffer: 256 * 1024 * 1024 });
    const out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
    const j = /<<<Choupo:result-begin>>>([\s\S]*?)<<<Choupo:result-end>>>/.exec(out)?.[1];
    const parsed = j ? JSON.parse(j) as { operationResults?: EsRun["operationResults"]; advisories?: EsRun["advisories"] } : {};
    const csvFiles: { [k: string]: string } = {};
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".csv"))) csvFiles[f] = readFileSync(join(dir, f), "utf-8");
    return { status: r.status, out, run: { operationResults: parsed.operationResults, advisories: parsed.advisories, csvFiles } };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The files the page sends for a salt on open: one function, one home. */
export function onOpenFiles(saltIndex: number): Record<string, string> {
  const s = EM_SALTS[saltIndex]!;
  return ionActivityCaseFiles(s, ES_T_25, measuredTableRaw(s));
}

describe("electrolyte-engineering: the run the page starts on open, per salt", () => {
  const record: Record<string, EsRun> = {};
  EM_SALTS.forEach((s, k) => {
    it(`${s.id}: three families exit 0 and answer a curve and an AAD each`, () => {
      const r = runNative(onOpenFiles(k));
      expect(r.status, r.out.split("\n").slice(-6).join(" | ")).toBe(0);
      for (const f of ES_FAMILIES) {
        expect(readCurve(r.run, s, f).length, `${s.id}/${f} rows`).toBeGreaterThan(30);
        expect(readDiagnostic(r.run, s, f, "gamma_AAD_pct"), `${s.id}/${f} AAD`).toBeGreaterThan(0);
      }
      record[s.id] = r.run;
      //  the sentences the page picks out of the notes, by name
      expect(pairNote(r.run, "bromley", s)?.message, `${s.id} bromley note`).toMatch(/B = [-0-9.]+ kg\/mol/);
      expect(meissnerQ(r.run, s), `${s.id} q`).not.toBeNaN();
      if (process.env.ES_RECORD === "1" && Object.keys(record).length === EM_SALTS.length)
        writeFileSync(FIXTURE_PATH, JSON.stringify(record));
    }, 120_000);
  });

  it("the recorded fixture is what the engine answers now", () => {
    const fx = JSON.parse(readFileSync(FIXTURE_PATH, "utf-8")) as Record<string, EsRun>;
    const s = EM_SALTS[2]!; // CaCl2
    const r = runNative(onOpenFiles(2));
    for (const f of ES_FAMILIES) {
      const a = readCurve(fx[s.id]!, s, f), b = readCurve(r.run, s, f);
      expect(a.length).toBe(b.length);
      a.forEach((p, i) => expect(Math.abs(p.gamma / b[i]!.gamma - 1)).toBeLessThan(1e-6));
      expect(readDiagnostic(fx[s.id]!, s, f, "gamma_AAD_pct"))
        .toBeCloseTo(readDiagnostic(r.run, s, f, "gamma_AAD_pct"), 6);
    }
    expect(meissnerImax(fx[s.id]!, s)).toBe(meissnerImax(r.run, s));
  }, 120_000);
});
