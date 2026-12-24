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
  The chapter `electrolyte-side-by-side` (C1047): the four runs the page starts
  on open finish on the native choupoProps of this checkout, answer every
  measured row, and equal the recorded fixture the other test mounts the page
  with.  `SBS_RECORD=1` rewrites tests/fixtures/electrolyteSideBySide.json.
\*---------------------------------------------------------------------------*/

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import type { EsRun } from "../src/case/electrolyteSection.js";
import {
  GRID_N, SBS_SALTS, PAIR_MODELS, WEIGHED_PROBLEM, WEIGHED_SHOWN, curveOf, fitOp, saltOf, tableOf, bothModelsCaseFiles, valueAt, weighedAt,
} from "../src/ui/methods/electrolyteSideBySideData.js";
import { SBS_PROBLEMS } from "../src/ui/methods/electrolyteSideBySideLesson.js";
import { problemSolution, type SbsRuns } from "../src/ui/methods/ElectrolyteSideBySideTool.js";
import { runNativeProps } from "./nativeProps.js";

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "electrolyteSideBySide.json");

describe("electrolyte-side-by-side: the runs the page starts on open", () => {
  const rec: Record<string, EsRun> = {};
  for (const s of SBS_SALTS)
    it(`${s.id}: exits 0 and answers every measured row in both models`, () => {
      const r = runNativeProps(bothModelsCaseFiles(s));
      expect(r.status, r.out.split("\n").slice(-6).join(" | ")).toBe(0);
      for (const t of PAIR_MODELS) {
        expect(curveOf(r.run, s, t).length).toBe(GRID_N);
        for (const row of tableOf(s).rows) expect(valueAt(r.run, s, t, row.m), `${t} ${row.m}`).not.toBeNull();
        expect(r.run.operationResults!.some((o) => o.name === fitOp(s, t))).toBe(true);
      }
      rec[s.id] = r.run;
    }, 120_000);
  it("the weighed molalities are answered in both models", () => {
    for (const m of [...WEIGHED_SHOWN, WEIGHED_PROBLEM]) for (const t of PAIR_MODELS) expect(weighedAt(rec.CaCl2!, t, m)!.m).toBeCloseTo(m, 9);
  });
  it("the four problems are answered by the runs", () => {
    for (const p of SBS_PROBLEMS) expect(problemSolution(p, (id) => rec[id]!), `problem ${p.n}`).not.toBeNull();
    if (process.env.SBS_RECORD === "1") writeFileSync(FIXTURE, JSON.stringify(rec));
  });
  it("the recorded fixture is what the engine answers now", () => {
    const fixture = JSON.parse(readFileSync(FIXTURE, "utf-8")) as SbsRuns;
    expect(Object.keys(fixture)).toEqual(SBS_SALTS.map((s) => s.id));
    for (const s of SBS_SALTS) {
      for (const t of PAIR_MODELS) {
        const a = curveOf(fixture[s.id]!, s, t), b = curveOf(rec[s.id]!, saltOf(s.id), t);
        a.forEach((p, k) => { for (const c of ["gamma", "phi", "aw"] as const) expect(Math.abs(p[c] / b[k]![c] - 1), `${s.id} ${t} ${p.m} ${c}`).toBeLessThan(1e-8); });
      }
      for (const o of rec[s.id]!.operationResults!) {
        const f = fixture[s.id]!.operationResults!.find((x) => x.name === o.name)!;
        for (const [k, v] of Object.entries(o.diagnostics)) expect(Math.abs(f.diagnostics[k]! - v), `${o.name} ${k}`).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(v)));
      }
    }
  });
});
