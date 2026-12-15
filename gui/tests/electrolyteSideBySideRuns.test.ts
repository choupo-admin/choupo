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
  The side-by-side chapter (tool `electrolyte-side-by-side`): every run the
  page starts finishes on THIS checkout's native choupoProps; the three states
  of the published case reproduce its `expected` rows (one value, in the page
  and in the golden); the CaCl2 difference of chapter 4's grid equals the
  engine's own sbs_diffPct row (one number across the chapters); and the
  recorded fixture the page can be mounted with is what the engine answers
  now.  `SBS_RECORD=1` rewrites tests/fixtures/electrolyteSideBySide.json.
\*---------------------------------------------------------------------------*/

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { diffPct, type EsRun } from "../src/case/electrolyteSection.js";
import {
  BOTH_FAMILIES, BOTH_M, BOTH_T_C, SBS_CASE_DIR, SBS_SALTS, SHIPPED_STATES, bothGamma, bothWrongCaseFiles, expectedRaw, expectedValue,
  sbsRow, sbsShippedFiles, sbsUserFiles,
} from "../src/ui/methods/electrolyteSideBySideData.js";
import { WINDOW_SALTS, windowCaseFiles, windowGamma } from "../src/ui/methods/electrolyteTemperatureData.js";
import { SBS_PROBLEMS } from "../src/ui/methods/electrolyteSideBySideLesson.js";
import { SBS_MOLALITY_CHOICES, SBS_TEMPERATURE_CHOICES, problemSolution, userKey, type SbsRuns } from "../src/ui/methods/ElectrolyteSideBySideTool.js";
import { runNativeProps } from "./nativeProps.js";

const HERE = dirname(fileURLToPath(import.meta.url));
export const SBS_FIXTURE_PATH = join(HERE, "fixtures", "electrolyteSideBySide.json");
const ok = (r: { status: number | null; out: string }): void => expect(r.status, r.out.split("\n").slice(-6).join(" | ")).toBe(0);
/** The reader's states the page starts on and the corners of the selectors' domain. */
export const USER_STATES: readonly (readonly [string, string, string])[] = [
  ["CaCl2", "2", "100"],
  ...SBS_SALTS.flatMap((s) => (["0.5", "3"] as const).flatMap((m) => (["25", "100"] as const).map((t) => [s.id, m, t] as const))),
];

describe("electrolyte-side-by-side: the runs the page starts on open", () => {
  const rec: { shipped?: EsRun; both?: EsRun; window: Record<string, EsRun>; user: Record<string, EsRun> } = { window: {}, user: {} };

  it("the three states of the published case exit 0 and every sbs_ row equals the case's expected row", () => {
    const r = runNativeProps(sbsShippedFiles());
    ok(r);
    const raw = expectedRaw(SBS_CASE_DIR);
    for (const st of SHIPPED_STATES) {
      const row = sbsRow(r.run, st.op, st.salt)!;
      const k = `${st.salt.cation}_${st.salt.anion}`;
      const want = (key: string): number => expectedValue(raw, "diag", st.op, key);
      expect(row.gPitzer, st.op).toBeCloseTo(want(`sbs_gPitzer_${k}`), 4);
      expect(row.gBromley, st.op).toBeCloseTo(want(`sbs_gBromley_${k}`), 4);
      expect(row.diffPct, st.op).toBeCloseTo(want(`sbs_diffPct_${k}`), 3);
      expect(row.awBromley, st.op).toBeCloseTo(want("sbs_aw_bromley"), 5);
      expect(row.aw, st.op).toBeCloseTo(want("aw"), 5);
      expect(row.tNotes, st.op).toBe(want("sbs_tNotes"));
    }
    rec.shipped = r.run;
  }, 120_000);

  for (const [s, m, t] of USER_STATES)
    it(`the reader's state ${s} ${m} mol/kg ${t} C exits 0 and prints the table`, () => {
      const salt = SBS_SALTS.find((x) => x.id === s)!;
      const r = runNativeProps(sbsUserFiles({ op: "sbs_user", salt, m: Number(m), tc: Number(t) }));
      ok(r);
      const row = sbsRow(r.run, "sbs_user", salt);
      expect(row, "the engine printed no side-by-side row").not.toBeNull();
      expect(row!.gPitzer).toBeGreaterThan(0);
      rec.user[userKey(s, m, t)] = r.run;
    }, 120_000);

  for (const s of SBS_SALTS)
    it(`${s.id}: the grid of chapter 4 exits 0`, () => {
      const r = runNativeProps(windowCaseFiles(WINDOW_SALTS.find((x) => x.id === s.id)!));
      ok(r);
      expect(windowGamma(r.run, 60, "bromley", 1)).toBeGreaterThan(0);
      rec.window[s.id] = r.run;
    }, 120_000);

  it("sodium sulfate to 6 mol/kg: six operations exit 0 and hold every point", () => {
    const r = runNativeProps(bothWrongCaseFiles());
    ok(r);
    for (const tc of BOTH_T_C) for (const f of BOTH_FAMILIES) for (const m of BOTH_M)
      expect(bothGamma(r.run, tc, f, m), `${tc} ${f} ${m}`).toBeGreaterThan(0);
    rec.both = r.run;
    if (process.env.SBS_RECORD === "1") writeFileSync(SBS_FIXTURE_PATH, JSON.stringify(rec));
  }, 120_000);

  it("one number: chapter 4's CaCl2 difference at 1 mol/kg equals the engine's own sbs_diffPct row at 25 and 60 C, and NaCl's at 60 C", () => {
    const raw = expectedRaw(SBS_CASE_DIR);
    const d = (id: string, c: number): number => diffPct(windowGamma(rec.window[id]!, c, "bromley", 1), windowGamma(rec.window[id]!, c, "pitzerHMW", 1));
    expect(d("CaCl2", 25)).toBeCloseTo(expectedValue(raw, "diag", "cacl2_25C", "sbs_diffPct_Ca_Cl"), 1);
    expect(d("CaCl2", 60)).toBeCloseTo(expectedValue(raw, "diag", "cacl2_60C", "sbs_diffPct_Ca_Cl"), 1);
    expect(d("NaCl", 60)).toBeCloseTo(expectedValue(raw, "diag", "nacl_60C", "sbs_diffPct_Na_Cl"), 1);
  });

  it("both problems are answered by the runs", () => {
    for (const p of SBS_PROBLEMS) expect(problemSolution(p, { window: rec.window.NaCl! }), `problem ${p.n}`).not.toBeNull();
  });

  it("every selector choice is a molality and a temperature the runs cover", () => {
    for (const m of SBS_MOLALITY_CHOICES) expect(windowGamma(rec.window.CaCl2!, 60, "pitzerHMW", Number(m))).toBeGreaterThan(0);
    for (const t of SBS_TEMPERATURE_CHOICES) expect(windowGamma(rec.window.CaCl2!, Number(t), "pitzerHMW", 1)).toBeGreaterThan(0);
  });
});

describe("electrolyte-side-by-side: the recorded fixture is what the engine answers now", () => {
  it("every recorded run equals a fresh one", () => {
    const fx = JSON.parse(readFileSync(SBS_FIXTURE_PATH, "utf-8")) as Required<SbsRuns>;
    const sh = runNativeProps(sbsShippedFiles()).run;
    for (const st of SHIPPED_STATES) expect(sbsRow(fx.shipped, st.op, st.salt)!.diffPct).toBeCloseTo(sbsRow(sh, st.op, st.salt)!.diffPct, 8);
    const both = runNativeProps(bothWrongCaseFiles()).run;
    for (const f of BOTH_FAMILIES) expect(bothGamma(fx.both, 100, f, 6)).toBeCloseTo(bothGamma(both, 100, f, 6), 8);
    for (const s of WINDOW_SALTS.filter((x) => SBS_SALTS.some((y) => y.id === x.id))) {
      const w = runNativeProps(windowCaseFiles(s)).run;
      expect(windowGamma(fx.window[s.id]!, 80, "bromley", 2)).toBeCloseTo(windowGamma(w, 80, "bromley", 2), 8);
    }
  }, 300_000);
});
