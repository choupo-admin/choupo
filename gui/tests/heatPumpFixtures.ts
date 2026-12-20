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
  heatPumpFixtures -- loads the recorded native runs of C776 (fixtures
  c776_heatpump_*.json) into the RunResult shape the chapter reads, for the
  tests of the chapter.  Not a test file.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";

import { extractStructured } from "../src/adapters/WasmAdapter.js";
import type { RunResult } from "../src/adapters/SolverAdapter.js";
import type { CaseFiles } from "../src/case/types.js";
import type { HeatPumpRuns } from "../src/ui/methods/HeatPumpCycleTool.js";

const HERE = dirname(fileURLToPath(import.meta.url));
export type Fixture = { exit: number; result?: unknown; files: Record<string, string> };

export function runOf(fx: Fixture): RunResult {
  expect(fx.exit).toBe(0);
  const log = `<<<Choupo:result-begin>>>\n${JSON.stringify(fx.result)}\n<<<Choupo:result-end>>>`;
  const ex = extractStructured(log, { thermoPackage: {}, controlDict: {}, flowsheet: { units: [
    { in: "liquidHP", outputs: ["twoPhaseLP"] }, { in: "twoPhaseLP", outputs: ["vapourLP"] },
    { in: "vapourLP", outputs: ["vapourHP"] }, { in: "vapourHP", outputs: ["liquidHP"] }] } } as unknown as CaseFiles);
  const reportFiles: Record<string, string> = {}, csvFiles: Record<string, string> = {};
  for (const [k, v] of Object.entries(fx.files)) (k.startsWith("reports/") ? reportFiles : csvFiles)[k] = v;
  return { status: "done", log: "", ...ex, reportFiles, csvFiles } as unknown as RunResult;
}
export const fixture = (name: string): Fixture => JSON.parse(readFileSync(join(HERE, "fixtures", name), "utf-8")) as Fixture;
export const run = (name: string): RunResult => runOf(fixture(name));
/** One golden row of a shipped case: the value the engine printed when `bin/runTests --record` last ran (the case's `expected`). */
export function golden(caseDir: string, kind: string, name: string, key: string): number {
  const txt = readFileSync(join(HERE, "..", "..", "tutorials", caseDir, "expected"), "utf-8");
  for (const line of txt.split("\n")) {
    if (line.startsWith("#")) continue;
    const t = line.trim().split(/\s+/);
    if (t[0] === kind && t[1] === name && t[2] === key) return Number(t[3]);
  }
  throw new Error(`no golden row ${kind} ${name} ${key} in ${caseDir}`);
}
/** a and b equal to a relative 1e-6 (two runs of one case differ by the print digits of their pressures). */
export const sameTo = (a: number, b: number, rel = 1e-6): boolean => Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b));
export const AMMONIA_CASE = "steady/power/heatPump01_ammonia_cycle";
export const WATER_CASE = "steady/power/heatPump02_water_vacuum_cycle";
export const CYCLE = run("c776_heatpump_base.json");
export const DOME = run("c776_heatpump_dome.json");
type NamedFx = { exitProps: number; exitCycle: number; result: unknown; files: Record<string, string> };
export const NAMED_FX = (JSON.parse(readFileSync(join(HERE, "fixtures", "c776_heatpump_runs.json"), "utf-8")) as { runs: Record<string, NamedFx> }).runs;
/** The recorded runs of the page's named knob sets, in the shape the tool takes in place of its live ones. */
export const RECORDED_RUNS: HeatPumpRuns = {
  panel: { cycle: CYCLE, props: DOME },
  named: Object.fromEntries(Object.entries(NAMED_FX).map(([id, f]) => [id, {
    cycle: runOf({ exit: f.exitCycle, result: f.result, files: f.files }),
    props: runOf({ exit: f.exitProps, result: { converged: true }, files: { "Gao2023_evap.csv": f.files["Gao2023_evap.csv"]!, "Gao2023_cond.csv": f.files["Gao2023_cond.csv"]! } }),
  }])),
};

