/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

// sourWaterLesson -- the chapter "Sour-water stripping: speciation and the reactive column"
// (tool sour-water; C535).  What is pinned:
//   * the form: handbook, the figure first, one section per quantity titled by it,
//     examples where their quantity is defined, problems last, no coaching;
//   * the arithmetic the page adds to the engine's profile columns (an apparent
//     dissociation exponent, a charge balance, a share, an effective ratio);
//   * the two typed constants of the sulfide record equal the case's own file, the
//     control applies to the bundled case, and the stored table equals the golden.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { methodCase } from "../src/case/methodRun.js";
import { SOURWATER_TABLE } from "../src/ui/methods/SourWaterTool.js";
import {
  DH_H2S, LOGK25_H2S, SOURWATER_WITNESS, chargeBalance, dictNumber, effectiveK, gammaH, molecularShare, pK1Apparent,
  pK1Record, profileOf, refluxOverride,
} from "../src/ui/methods/sourWaterBench.js";
import {
  SOURWATER_LIMITS, SOURWATER_OPENING, SOURWATER_QUIZ, SOURWATER_STEPS,
} from "../src/ui/methods/sourWaterLesson.js";

const CASE = join(__dirname, "..", "..", "tutorials", "steady", "distillation", "stripper02_sour_water_h2s");
const read = (rel: string): string => readFileSync(join(CASE, rel), "utf8");
const M = join(__dirname, "..", "src", "ui", "methods");
const TOOL = readFileSync(join(M, "SourWaterTool.tsx"), "utf8");
const LESSON = readFileSync(join(M, "sourWaterLesson.ts"), "utf8");
const BENCH = readFileSync(join(M, "sourWaterBench.ts"), "utf8");

const TITLES = [
  "Weak-electrolyte equilibria of dissolved gases",
  "Speciation equations and electroneutrality",
  "K-values of a reactive stage",
  "pH profile of a three-family stripper",
  "Anchors and status of the numbers",
];

describe("the chapter's form", () => {
  it("is a handbook chapter: one section per quantity, titled by it", () => {
    expect(SOURWATER_STEPS.map((s) => s.title)).toEqual(TITLES);
    expect(SOURWATER_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    for (const s of SOURWATER_STEPS) expect(s.body.length, `section ${s.n}`).toBeGreaterThan(300);
    expect(TOOL).toContain('form: "handbook"');
    expect(TOOL).toContain("openingNumber");
    expect(TOOL).not.toMatch(/gate\(|data-waits-for-prediction|lead:|<LessonPredict|predictions:/);
  });
  it("opens on a summary that names the apparent components and the per-stage equilibrium", () => {
    expect(SOURWATER_OPENING).toContain("apparent components");
    expect(SOURWATER_OPENING).toContain("effective K-value");
  });
  it("puts the figure before the first section's text, and the examples where their quantity is defined", () => {
    expect(TOOL).toContain("pieces: [bench(figureBench), { kind: \"step\", n: 1 }, bench(exampleK1)]");
    for (const [ex, sec] of [[2, "speciation-equations"], [3, "reactive-stage-k"], [4, "ph-profile"]] as const)
      expect(TOOL, `Example ${ex}`).toContain(`section("${sec}"`);
    expect((TOOL.match(/<Example n=\{\d\}/g) ?? []).length).toBe(5);
  });
  it("does not address the reader, coach or promise: no second person, no dash slogans", () => {
    const text = [SOURWATER_OPENING,
      ...SOURWATER_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", ...(s.where ?? []).map((w) => w.means),
        ...(s.derivation ?? []).map((d) => d.step)]),
      ...SOURWATER_LIMITS.flatMap((l) => [l.title, l.body]),
      ...SOURWATER_QUIZ.flatMap((q) => [q.q, q.feedback, ...q.options])].join(" ");
    const bad = /\byou(r|rs|rself)?\b|\bwatch\b|\bnotice\b|\btry\b|misconception|in ten minutes|by the end of|\bimagine\b/i;
    expect(text).not.toMatch(bad);
    expect(text).not.toContain("—");
    expect(text).not.toMatch(/\(step \d+\)/);
    const body = (s: string): string => s.replace(/^\/\*[\s\S]*?\*\/\s*/, "");   // past the licence header
    for (const [name, src] of [["tool", body(TOOL)], ["lesson", body(LESSON)], ["bench", body(BENCH)]] as const) {
      expect(src, `${name} addresses the reader`).not.toMatch(/\byou(r|rs|rself)?\b/i);
      expect(src, `${name} has a dash slogan`).not.toContain("—");
    }
  });
  it("keeps the problems' ids and points each at a section", () => {
    expect(SOURWATER_QUIZ.map((q) => q.id)).toEqual(["which-species", "ions-in-jacobian", "ph-trend", "what-anchored"]);
    for (const q of SOURWATER_QUIZ) {
      expect(q.options[q.correct]).toBeTruthy();
      for (const n of q.steps) expect(SOURWATER_STEPS.some((s) => s.n === n)).toBe(true);
    }
    expect(SOURWATER_LIMITS.length).toBeGreaterThanOrEqual(5);
    for (const l of SOURWATER_LIMITS) expect(l.title).not.toMatch(/ (is|are|does|do|has|have) /);
  });
  it("types no golden number in the prose: the engine and the stored table own them", () => {
    const prose = SOURWATER_STEPS.map((s) => s.body + (s.note ?? "")).join(" ")
      + SOURWATER_LIMITS.map((l) => l.body).join(" ") + SOURWATER_OPENING;
    const expected = read("expected");
    const golden = [...expected.matchAll(/^(?:stream|kpi|csv)\s+\S+\s+\S+\s+(\S+)\s/gm)].map((m) => Number(m[1]));
    for (const v of golden) {
      if (!Number.isFinite(v) || Math.abs(v) < 5 || Number.isInteger(v)) continue;
      for (const d of [1, 2]) expect(prose.includes(v.toFixed(d)), `the prose types ${v.toFixed(d)}`).toBe(false);
    }
  });
});

describe("the page's arithmetic", () => {
  it("derives the apparent exponent by the relation of the chapter, and refuses an empty family", () => {
    expect(pK1Apparent(7, 0.1, 0.001)).toBeCloseTo(7 - 2, 12);
    expect(pK1Apparent(7, 0, 0.001)).toBeNull();
    expect(pK1Apparent(7, 0.1, 0)).toBeNull();
    expect(molecularShare(0, 0)).toBeNull();
    expect(molecularShare(3, 1)).toBeCloseTo(0.25, 12);
  });
  it("evaluates van't Hoff's relation: the record's own exponent at the reference temperature, and a lower one when hotter", () => {
    expect(pK1Record(298.15)).toBeCloseTo(LOGK25_H2S, 12);
    // an exothermic formation (dH < 0) has a smaller constant, so a smaller exponent, when hotter
    expect(pK1Record(371.45)).toBeLessThan(LOGK25_H2S);
    expect(pK1Record(371.45)).toBeCloseTo(LOGK25_H2S + DH_H2S / (8.314462618 * Math.LN10) * (1 / 298.15 - 1 / 371.45), 12);
  });
  it("balances charge of a profile column and inverts the hydrogen-ion activity coefficient", () => {
    const p = { m_NH4: [0.3], m_H: [1e-8], m_HCO3: [0.1], m_CO3: [0.05], m_HS: [0.1], m_OH: [1e-4] };
    const b = chargeBalance(p, 0);
    expect(b.pos).toBeCloseTo(0.3 + 1e-8, 12);
    expect(b.neg).toBeCloseTo(0.1 + 0.1 + 0.1 + 1e-4, 12);
    expect(chargeBalance({ m_NH4: [0.2], m_HS: [0.2] }, 0).rel).toBeCloseTo(0, 12);
    expect(gammaH(8, 1e-8 / 0.7)).toBeCloseTo(0.7, 12);
    expect(gammaH(8, 0)).toBeNull();
  });
  it("forms the effective ratio y/x and refuses a component absent from the liquid", () => {
    const p = { x_NH3: [0.01, 0], y_NH3: [0.07, 0.1], x_H2S: [0.005], y_H2S: [0] };
    expect(effectiveK(p, "NH3", 0)).toBeCloseTo(7, 12);
    expect(effectiveK(p, "NH3", 1)).toBeNull();
    expect(effectiveK(p, "H2S", 0)).toBe(0);
  });
  it("reads the tower profile from a result and nothing else", () => {
    expect(profileOf(undefined, "tower")).toBeNull();
    expect(profileOf([{ unit: "other", columns: { pH: [7] } }], "tower")).toBeNull();
    expect(profileOf([{ unit: "tower", columns: { pH: [7, 8] } }], "tower")!.pH).toEqual([7, 8]);
    expect(dictNumber(0.1 * 3)).toBe(0.3);
  });
});

describe("the case behind the page", () => {
  it("carries the two constants of the sulfide record the page types", () => {
    const rec = read("constant/chemistry/H2Saq-formation.dat");
    expect(rec).toMatch(new RegExp(`logK25\\s+${LOGK25_H2S};`));
    expect(rec).toMatch(new RegExp(`dH\\s+${DH_H2S};`));
  });
  it("declares the volatile list, the activity model and the reflux the chapter states", () => {
    const tp = read("constant/thermoPhysPropDict");
    expect(tp).toMatch(/volatiles\s+\(\s*NH3\s+CO2\s+water\s*\)/);
    expect(tp).toMatch(/model\s+davies/);
    expect(tp).toMatch(/fugacityModel\s+idealGas/);
    const fs = read("system/flowsheetDict");
    expect(fs).toMatch(/nStages\s+8;/);
    expect(fs).toMatch(/feedStage\s+2;/);
    expect(fs).toMatch(/refluxRatio\s+0\.5;/);
    expect(fs).toMatch(/distillateRate\s+5\.0 kmol\/h;/);
    expect(fs).toMatch(/newton\s+legacy;/);
  });
  it("has gas-liquid records for CO2 and NH3 and none for H2S", () => {
    const dir = join(CASE, "constant", "chemistry");
    const names = require("node:fs").readdirSync(dir) as string[];
    expect(names).toContain("CO2-dissolution.dat");
    expect(names).toContain("NH3-dissolution.dat");
    expect(names.some((n) => /^H2S-/.test(n))).toBe(false);
  });
  it("accepts the control as an override of the bundled case, at both ends of its range", () => {
    for (const R of [0.3, 0.5, 1.0]) {
      const c = methodCase(SOURWATER_WITNESS, [refluxOverride(R)]);
      expect(JSON.stringify(c)).toMatch(new RegExp(`refluxRatio\\s+${String(R).replace(".", "\\.")}\\b`));
    }
  });
  it("prints, in the stored table, the golden's own rows", () => {
    const g = read("expected");
    const row = (stage: number, key: string): number =>
      Number(g.match(new RegExp(`csv\\s+reports/unitOperations/tower/profile.csv\\s+${stage}:${key}\\s+(\\S+)`))![1]);
    const cells = (q: string): readonly string[] => {
      const r = SOURWATER_TABLE.find((t) => t.q.startsWith(q))!;
      return [r.s1, r.s2, r.s8];
    };
    const rel = (typed: string, v: number): number => Math.abs(Number(typed) - v) / Math.max(Math.abs(v), 1e-300);
    expect(rel(cells("pH")[0]!, row(0, "pH"))).toBeLessThan(1e-7);
    expect(rel(cells("pH")[1]!, row(1, "pH"))).toBeLessThan(1e-7);
    expect(rel(cells("pH")[2]!, row(7, "pH"))).toBeLessThan(1e-7);
    expect(rel(cells("m_HCO3")[1]!, row(1, "m_HCO3"))).toBeLessThan(1e-6);
    expect(rel(cells("m_HCO3")[2]!, row(7, "m_HCO3"))).toBeLessThan(1e-6);
    expect(rel(cells("m_HS")[1]!, row(1, "m_HS"))).toBeLessThan(1e-7);
    expect(rel(cells("m_HS")[2]!, row(7, "m_HS"))).toBeLessThan(1e-7);
    expect(rel(cells("m_H2Saq")[2]!, row(7, "m_H2Saq"))).toBeLessThan(1e-6);
    expect(g).toMatch(/kpi\s+tower\s+T_top\s+356\.19446911/);
    expect(g).toMatch(/kpi\s+tower\s+T_bottom\s+371\.451137452/);
  });
});
