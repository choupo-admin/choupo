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
  nativeProps -- run a case the way the page sends it (the browser's exact
  file map) through the NATIVE choupoProps of this checkout, and read the
  structured result and the CSV files.  The binary is `$CHOUPO_PROPS` when
  set, else the repository root's `choupoProps`; absent means the test fails,
  it does not skip.  Not a test file: the section "Electrolyte activity
  models" (C704) chapters import it.
\*---------------------------------------------------------------------------*/

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";

import { ES_CASE_NAME, type EsRun } from "../src/case/electrolyteSection.js";
import { filesToCaseFiles } from "../src/cases/tutorials.js";
import { serialiseCase } from "../src/adapters/WasmAdapter.js";

const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO = join(HERE, "..", "..");

export function runNativeProps(files: Record<string, string>): { status: number | null; out: string; run: EsRun } {
  const bin = process.env.CHOUPO_PROPS ?? join(REPO, "choupoProps");
  expect(existsSync(bin), `${bin} is absent -- run \`make all\`; this test runs the native engine and must not skip`).toBe(true);
  const dir = mkdtempSync(join(tmpdir(), "choupo-et-"));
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
