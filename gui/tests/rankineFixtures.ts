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
  rankineFixtures -- the recorded native runs of the chapter `rankine-cycle`
  (tests/fixtures/c675_*.json) as RunResults, through the adapter's own
  `extractStructured`, so a test reads what the page reads.
\*---------------------------------------------------------------------------*/

import { expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { extractStructured } from "../src/adapters/WasmAdapter.js";
import type { RunResult } from "../src/adapters/SolverAdapter.js";
import type { CaseFiles } from "../src/case/types.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
//  the flowsheet's units are what the adapter classifies the streams by (steady/power/rankine05's own topology)
const cycleCase = {
  thermoPackage: {}, controlDict: {},
  flowsheet: { units: [
    { in: "condensate", outputs: ["feedwater"] }, { in: "feedwater", outputs: ["superheatedSteam"] },
    { in: "superheatedSteam", outputs: ["wetExhaust"] }, { in: "wetExhaust", outputs: ["condensate"] },
  ] },
} as unknown as CaseFiles;

type FixtureObject = { exit: number; result?: unknown; files: Record<string, string> };

/** A recorded run object (a fixture file's content, or one corner of c675_corners.json) as the page's RunResult. */
export function runFromRecord(name: string, fx: FixtureObject): RunResult {
  expect(fx.exit, `fixture ${name}: the engine run exited 0`).toBe(0);
  const log = `<<<Choupo:result-begin>>>\n${JSON.stringify(fx.result)}\n<<<Choupo:result-end>>>`;
  const ex = extractStructured(log, name === "dome" ? ({ thermoPackage: {}, controlDict: {} } as CaseFiles) : cycleCase);
  const reportFiles: Record<string, string> = {}, csvFiles: Record<string, string> = {};
  for (const [k, v] of Object.entries(fx.files)) (k.startsWith("reports/") ? reportFiles : csvFiles)[k] = v;
  return { status: "done", log: "", ...ex, reportFiles, csvFiles } as unknown as RunResult;
}

export function fixture(name: string): RunResult {
  const fx = JSON.parse(readFileSync(join(REPO, "gui", "tests", "fixtures", `c675_${name}.json`), "utf-8")) as FixtureObject;
  return runFromRecord(name, fx);
}

export interface Corner { knobs: Record<string, number>; exit: number; result?: unknown; files: Record<string, string> }

/** The 2^5 corners of the knob domain, recorded natively (c675_corners.json). */
export function corners(): { Tsat: Record<string, number>; runs: { knobs: Record<string, number>; run: RunResult }[] } {
  const c = JSON.parse(readFileSync(join(REPO, "gui", "tests", "fixtures", "c675_corners.json"), "utf-8")) as
    { Tsat: Record<string, number>; corners: Corner[] };
  return { Tsat: c.Tsat, runs: c.corners.map((k, i) => ({ knobs: k.knobs, run: runFromRecord(`corner${i}`, k) })) };
}
