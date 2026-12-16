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
  The parameter-sets chapter (tool `electrolyte-parameter-sets`): the four runs
  the page starts on open finish on THIS checkout's native choupoProps, the
  solubilities are the ones the Theory Guide and the capability file print, and
  the recorded fixture the page can be mounted with is what the engine answers
  now.

  The binary is `$CHOUPO_PROPS` when set, else the repository root's
  `choupoProps`; the test does not skip when it is absent.  `EP_RECORD=1`
  rewrites tests/fixtures/electrolyteParameterSets.json from a fresh run.
\*---------------------------------------------------------------------------*/

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { filesToCaseFiles } from "../src/cases/tutorials.js";
import { serialiseCase } from "../src/adapters/WasmAdapter.js";
import {
  GYPSUM_STATES, GYP_CASE_NAME, GYP_NACL_ALL, GYP_NACL_SHOWN, chemistryNote, constantNote, daviesNote, gypsumCaseFiles, legacyNote,
  solubility, type GypRun, type GypsumState,
} from "../src/ui/methods/electrolyteParameterSetsData.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
export const FIXTURE_PATH = join(HERE, "fixtures", "electrolyteParameterSets.json");

export function runNative(files: Record<string, string>): { status: number | null; out: string; run: GypRun } {
  const bin = process.env.CHOUPO_PROPS ?? join(REPO, "choupoProps");
  expect(existsSync(bin), `${bin} is absent -- run \`make all\`; this test runs the native engine and must not skip`).toBe(true);
  const dir = mkdtempSync(join(tmpdir(), "choupo-ep-"));
  try {
    for (const [rel, body] of Object.entries(serialiseCase(filesToCaseFiles(GYP_CASE_NAME, files)))) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), body);
    }
    const r = spawnSync(bin, [dir], { cwd: REPO, encoding: "utf-8", maxBuffer: 256 * 1024 * 1024 });
    const out = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
    const j = /<<<Choupo:result-begin>>>([\s\S]*?)<<<Choupo:result-end>>>/.exec(out)?.[1];
    const parsed = j ? JSON.parse(j) as GypRun : {};
    //  the recorded run keeps only the log's [chemistry] lines: the page reads no other
    const log = out.split("\n").filter((l) => l.includes("[chemistry]")).join("\n");
    return { status: r.status, out, run: { operationResults: parsed.operationResults, advisories: parsed.advisories, log } };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The values of design section 2.2 (docs/design/c704-electrolyte-models-section.md), measured with the primary binary on
 *  2026-12-14, to the digits the design printed; and the Theory Guide table for A and B (four digits).  Since lowT E0 (the exact
 *  Pitzer J(x)) the NaCl-containing runs of A move by up to 5.3e-4 mol/kg (0.5 %, at 2 mol/kg NaCl) from the table, so those seven are held to
 *  6e-4 mol/kg (0.5 %); the pure-water runs keep the printed digits. */
const DESIGN: Record<"A" | "B" | "C", readonly number[]> = {
  A: [0.02041, 0.05198, 0.07011, 0.09212, 0.10292, 0.10739, 0.10840],
  B: [0.01651, 0.03806, 0.04832, 0.05849, 0.06085, 0.05886, 0.04952],
  C: [0.01505, 0.03549, 0.04519, 0.05484, 0.05712, 0.05530, 0.04656],
};
const DESIGN_DAVIES_WATER = 0.01527;

describe("electrolyte-parameter-sets: the runs the page starts on open", () => {
  const record: Partial<Record<GypsumState, GypRun>> = {};
  for (const s of GYPSUM_STATES) {
    it(`set ${s}: exits 0 and answers a precipitated amount at every NaCl molality`, () => {
      const r = runNative(gypsumCaseFiles(s));
      expect(r.status, r.out.split("\n").slice(-6).join(" | ")).toBe(0);
      for (const n of GYP_NACL_ALL) expect(solubility(r.run, n), `${s} at ${n}`).toBeGreaterThan(0);
      record[s] = r.run;
      if (process.env.EP_RECORD === "1" && Object.keys(record).length === GYPSUM_STATES.length)
        writeFileSync(FIXTURE_PATH, JSON.stringify(record));
    }, 240_000);
  }

  it("states A, B and C equal the design's table at the seven NaCl molalities", () => {
    for (const s of ["A", "B", "C"] as const) {
      const r = runNative(gypsumCaseFiles(s, GYP_NACL_SHOWN));
      GYP_NACL_SHOWN.forEach((n, k) =>
        expect(Math.abs(solubility(r.run, n) - DESIGN[s][k]!), `${s} at ${n}`).toBeLessThan(6e-4));
    }
  }, 240_000);

  it("Davies agrees with the set in pure water and is far from it in salt", () => {
    const d = runNative(gypsumCaseFiles("D", [0, 3]));
    const c = runNative(gypsumCaseFiles("C", [0, 3]));
    expect(Math.abs(solubility(d.run, 0) - DESIGN_DAVIES_WATER)).toBeLessThan(0.6e-5);
    expect(solubility(c.run, 3) / solubility(d.run, 3)).toBeGreaterThan(2);
  }, 240_000);

  it("the sentences the page quotes are on the engine's notes, by their shape: on C, absent on A, and Davies's own", () => {
    const c = runNative(gypsumCaseFiles("C", [0])).run, a = runNative(gypsumCaseFiles("A", [0])).run;
    expect(chemistryNote(c)).toMatch(/CaSO4aq \(Ca-SO4\)/);
    expect(constantNote(c)).toMatch(/log K\(25 C\) -4\.6006/);
    expect(chemistryNote(a), "state A keeps the ion pairs: nothing is left out of the Ca-SO4 list").toBeNull();
    expect(legacyNote(a, "Ca-SO4")).toMatch(/declares no `complexes/);
    const dv = runNative(gypsumCaseFiles("D", [0, 0.5])).run;
    expect(daviesNote(dv, 0.5)).toMatch(/Davies activity at I = 0\.5/);
    expect(daviesNote(dv, 0), "inside the trust range the engine is silent").toBeNull();
  }, 240_000);

  it("the totals offered do not move the solubility: 0.1 against 0.2 mol/kg of Ca and SO4 at 3 mol/kg NaCl (both above the solubility, so a solid is present)", () => {
    const f = gypsumCaseFiles("C", [3]);
    const lo = { ...f, "system/propsDict": f["system/propsDict"]!.replace("Ca 0.2 mol/kg", "Ca 0.1 mol/kg").replace("SO4 0.2 mol/kg", "SO4 0.1 mol/kg") };
    const hi = runNative(f), small = runNative(lo);
    const sHi = solubility(hi.run, 3);
    const sLo = 0.1 - (small.run.operationResults!.find((o) => o.name === "gyp_nacl_3")!.diagnostics.n_gypsum as number);
    expect(Math.abs(sLo / sHi - 1)).toBeLessThan(1e-4);
  }, 240_000);

  it("the recorded fixture is what the engine answers now, for all four sets", () => {
    const fx = JSON.parse(readFileSync(FIXTURE_PATH, "utf-8")) as Record<GypsumState, GypRun>;
    for (const s of GYPSUM_STATES) {
      const r = runNative(gypsumCaseFiles(s));
      for (const n of GYP_NACL_ALL)
        expect(Math.abs(solubility(fx[s], n) / solubility(r.run, n) - 1), `${s} at ${n}`).toBeLessThan(1e-6);
      expect(chemistryNote(fx[s])).toBe(chemistryNote(r.run));
      expect(constantNote(fx[s])).toBe(constantNote(r.run));
    }
  }, 480_000);

  //  ONE NUMBER, ONE VALUE: the page's C at zero NaCl is the number the capability file and the Theory Guide print.
  it("state C in pure water is the 0.01505 of the capability file; A and B are the Theory Guide's rows", () => {
    const fx = JSON.parse(readFileSync(FIXTURE_PATH, "utf-8")) as Record<GypsumState, GypRun>;
    const cap = readFileSync(join(REPO, "docs/ai/capabilities/properties-models.md"), "utf-8");
    const v = Number(/Computed gypsum solubility at 25 C on the set's own constant: ([0-9.]+) mol\/kg in water/.exec(cap)![1]);
    expect(Math.abs(solubility(fx.C, 0) - v)).toBeLessThan(0.6e-5);
    const tex = readFileSync(join(REPO, "docs/theoryGuide.tex"), "utf-8");
    const row = (label: string): number[] =>
      new RegExp(`${label}\\s*&([^\\\\]*)\\\\\\\\`).exec(tex)![1]!.split("&").map((x) => Number(x.trim()));
    const tgA = row("pair and coefficients together"), tgB = row("coefficients alone\\s*");
    GYP_NACL_SHOWN.forEach((n, k) => {
      expect(Math.abs(solubility(fx.A, n) - tgA[k]!), `A ${n}`).toBeLessThan(0.6e-4);
      expect(Math.abs(solubility(fx.B, n) - tgB[k]!), `B ${n}`).toBeLessThan(0.6e-4);
    });
  });
});
