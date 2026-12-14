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
  The temperature chapter (tool `electrolyte-temperature`): every run the
  page starts finishes on THIS checkout's native choupoProps, the numbers of
  the design (docs/design/c704-electrolyte-models-section.md, D5 and 2.3) are
  what the engine answers, and the recorded fixture the page can be mounted
  with is what the engine answers now.  `ET_RECORD=1` rewrites
  tests/fixtures/electrolyteTemperature.json from a fresh run.
\*---------------------------------------------------------------------------*/

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { diffPct, type EsRun } from "../src/case/electrolyteSection.js";
import {
  KCL_TEMPERATURES, WINDOW_SALTS, declaredSpanK, gypsumCaseFiles, gypsumRow, kclCaseFiles, klOpName, pairSpanNote,
  windowCaseFiles, windowGamma, windowPointFiles,
} from "../src/ui/methods/electrolyteTemperatureData.js";
import { ET_PROBLEMS } from "../src/ui/methods/electrolyteTemperatureLesson.js";
import { GYPSUM_SHOWN_T_C, problemSolution, type EtRuns } from "../src/ui/methods/ElectrolyteTemperatureTool.js";
import { runNativeProps } from "./nativeProps.js";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ET_FIXTURE_PATH = join(HERE, "fixtures", "electrolyteTemperature.json");
const salt = (id: string) => WINDOW_SALTS.find((s) => s.id === id)!;
/** The single-temperature runs the page mounts with by default and the neighbours the tests read. */
export const POINTS: readonly (readonly [string, number])[] = [["CaCl2", 25], ["CaCl2", 60], ["NaCl", 60], ["KCl", 80]];

const ok = (r: { status: number | null; out: string }): void =>
  expect(r.status, r.out.split("\n").slice(-6).join(" | ")).toBe(0);

describe("electrolyte-temperature: the runs the page starts on open", () => {
  const rec: { kcl?: EsRun; gypsum?: EsRun; window: Record<string, EsRun>; point: Record<string, EsRun> } = { window: {}, point: {} };

  it("KCl: nine operations exit 0 and the nine AAD values are those of the design (D5)", () => {
    const r = runNativeProps(kclCaseFiles());
    ok(r);
    const want: Record<number, [number, number, number]> = { 40: [0.63, 1.96, 1.05], 60: [2.67, 2.96, 2.69], 80: [5.65, 2.87, 1.90] };
    for (const t of KCL_TEMPERATURES)
      (["pitzerHMW", "bromley", "meissner"] as const).forEach((f, i) => {
        const d = r.run.operationResults!.find((o) => o.name === klOpName(t, f))!.diagnostics;
        expect(d.gamma_nMeas, `${t.celsius}/${f} rows`).toBe(3);
        expect(d.gamma_AAD_pct, `${t.celsius}/${f}`).toBeCloseTo(want[t.celsius]![i]!, 2);
      });
    //  the Pitzer K-Cl record declares no span: the engine says nothing (backlog C711); when it does, the page's sentence changes
    expect((r.run.advisories ?? []).filter((a) => a.category === "validity" && a.locus.includes("'K-Cl'"))).toEqual([]);
    rec.kcl = r.run;
  }, 120_000);

  for (const s of WINDOW_SALTS)
    it(`${s.id}: the grid over temperature exits 0 and holds every point`, () => {
      const r = runNativeProps(windowCaseFiles(s));
      ok(r);
      for (const f of ["pitzerHMW", "bromley"] as const)
        expect(windowGamma(r.run, 60, f, 1)).toBeGreaterThan(0);
      rec.window[s.id] = r.run;
    }, 120_000);

  for (const [id, tc] of POINTS)
    it(`${id} at ${tc} C: the single-temperature run exits 0`, () => {
      const r = runNativeProps(windowPointFiles(salt(id), tc));
      ok(r);
      rec.point[`${id}|${tc}`] = r.run;
    }, 60_000);

  it("gypsum and anhydrite: nine operations exit 0", () => {
    const r = runNativeProps(gypsumCaseFiles());
    ok(r);
    rec.gypsum = r.run;
    if (process.env.ET_RECORD === "1") writeFileSync(ET_FIXTURE_PATH, JSON.stringify(rec));
  }, 240_000);

  it("CaCl2 at 1 mol/kg: Bromley from Pitzer is +1.2 % at 25, +4.0 % at 60 and +10.3 % at 100 C (design 2.1)", () => {
    const w = rec.window.CaCl2!;
    const d = (c: number) => diffPct(windowGamma(w, c, "bromley", 1), windowGamma(w, c, "pitzerHMW", 1));
    expect(d(25)).toBeCloseTo(1.2, 1);
    expect(d(60)).toBeCloseTo(4.0, 1);
    expect(d(100)).toBeCloseTo(10.3, 1);
  });

  it("the validity sentence: present for Ca-Cl at 60 C with its span, absent at 25 C, absent for Na-Cl at 60 C", () => {
    const at60 = pairSpanNote(rec.point["CaCl2|60"]!, "Ca-Cl");
    expect(at60).toMatch(/^used at T = 333\.15 K, ABOVE its declared validity span/);
    expect(declaredSpanK(at60)).toEqual([278.15, 318.15]);
    expect(pairSpanNote(rec.point["CaCl2|25"]!, "Ca-Cl")).toBeNull();
    expect(pairSpanNote(rec.point["NaCl|60"]!, "Na-Cl")).toBeNull();
    expect(pairSpanNote(rec.point["KCl|80"]!, "K-Cl")).toBeNull();
    //  the sweep run names the span too, which is what the figure shades and the problem reads
    expect(declaredSpanK(pairSpanNote(rec.window.CaCl2!, "Ca-Cl"))).toEqual([278.15, 318.15]);
  });

  it("gypsum -> anhydrite between 40 and 60 C, and the table of the design (2.3), to its digits", () => {
    const g = rec.gypsum!;
    const want: Record<number, [string, number, number]> = {
      10: ["gypsum", 0.01444, -0.543], 25: ["gypsum", 0.01505, -0.349], 40: ["gypsum", 0.01490, -0.174],
      60: ["anhydrite", 0.01281, -0.039], 80: ["anhydrite", 0.00774, -0.232], 100: ["anhydrite", 0.00460, -0.413],
      150: ["anhydrite", 0.00127, -0.833],
    };
    for (const [c, [stable, sol, si]] of Object.entries(want)) {
      const r = gypsumRow(g, Number(c))!;
      expect(r.stable, `${c} C`).toBe(stable);
      expect(r.solubility, `${c} C`).toBeCloseTo(sol, 5);
      expect(r.siOther, `${c} C`).toBeCloseTo(si, 2);
    }
    const swap = GYPSUM_SHOWN_T_C.map((c) => gypsumRow(g, c)!.stable);
    expect(swap.indexOf("anhydrite")).toBeGreaterThan(swap.lastIndexOf("gypsum"));
    //  the engine says the Ca-SO4 coefficients stayed at 25 C: all of the temperature effect is the constants
    expect(pairSpanNote(g, "Ca-SO4")).toMatch(/the record carries no temperature dependence of its own, so beta0, beta1 and Cphi stay at their 25 C values/);
  });

  it("both problems are answered by the runs", () => {
    for (const p of ET_PROBLEMS)
      expect(problemSolution(p, { window: rec.window.CaCl2!, gypsum: rec.gypsum! }), `problem ${p.n}`).not.toBeNull();
  });
});

describe("electrolyte-temperature: the recorded fixture is what the engine answers now", () => {
  it("every recorded run equals a fresh one", () => {
    const fx = JSON.parse(readFileSync(ET_FIXTURE_PATH, "utf-8")) as Required<EtRuns>;
    const kcl = runNativeProps(kclCaseFiles()).run;
    for (const t of KCL_TEMPERATURES)
      for (const f of ["pitzerHMW", "bromley", "meissner"] as const) {
        const get = (r: EsRun) => r.operationResults!.find((o) => o.name === klOpName(t, f))!.diagnostics.gamma_AAD_pct!;
        expect(get(fx.kcl)).toBeCloseTo(get(kcl), 6);
      }
    const gyp = runNativeProps(gypsumCaseFiles()).run;
    for (const c of GYPSUM_SHOWN_T_C) {
      expect(gypsumRow(fx.gypsum, c)!.solubility).toBeCloseTo(gypsumRow(gyp, c)!.solubility, 8);
      expect(gypsumRow(fx.gypsum, c)!.stable).toBe(gypsumRow(gyp, c)!.stable);
    }
    for (const s of WINDOW_SALTS) {
      const w = runNativeProps(windowCaseFiles(s)).run;
      for (const f of ["pitzerHMW", "bromley"] as const)
        expect(windowGamma(fx.window[s.id]!, 80, f, 2)).toBeCloseTo(windowGamma(w, 80, f, 2), 8);
    }
    for (const [id, tc] of POINTS) {
      const p = runNativeProps(windowPointFiles(salt(id), tc)).run;
      const pair = `${salt(id).cation}-${salt(id).anion}`;
      expect(pairSpanNote(fx.point[`${id}|${tc}`]!, pair)).toBe(pairSpanNote(p, pair));
    }
  }, 300_000);
});
