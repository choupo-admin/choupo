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

// clausGibbsLesson -- the chapter "Gibbs equilibrium: the Claus thermal stage"
// (tool claus-gibbs; C535).  What is pinned:
//   * the form: handbook, the figure first, one section per quantity titled by
//     it, examples where their quantity is defined, problems last, no coaching;
//   * the arithmetic the page adds to the engine's numbers (element totals, a
//     Gibbs-energy difference implied by mole fractions, a fitted line);
//   * the typed inputs the page repeats from the case (the atom matrix, the
//     air) equal the case's own files, and the overrides apply to the bundled
//     case.
// No number of the witness run is typed in the prose: the engine owns them.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { methodCase } from "../src/case/methodRun.js";
import {
  AIR_N2, AIR_O2, ATOMS, CLAUS_WITNESS, ELEMENTS, P_STD, R_GAS, airOverrides, allotropeDeltaG, boilerT, crossing,
  dictNumber, elementTotals, linearFit, meanAllotrope, sulfurShares,
} from "../src/ui/methods/clausGibbsBench.js";
import { CLAUS_LIMITS, CLAUS_OPENING, CLAUS_QUIZ, CLAUS_STEPS } from "../src/ui/methods/clausGibbsLesson.js";

const CASE = join(__dirname, "..", "..", "tutorials", "steady", "gibbs", "claus01_thermal_stage");
const read = (rel: string): string => readFileSync(join(CASE, rel), "utf8");
const TOOL = readFileSync(join(__dirname, "..", "src", "ui", "methods", "ClausGibbsTool.tsx"), "utf8");
const LESSON = readFileSync(join(__dirname, "..", "src", "ui", "methods", "clausGibbsLesson.ts"), "utf8");
const BENCH = readFileSync(join(__dirname, "..", "src", "ui", "methods", "clausGibbsBench.ts"), "utf8");

const TITLES = [
  "Sulfur recovery: the Claus reactions",
  "Gibbs-energy minimisation with element balances",
  "Element potentials",
  "Standard-state Gibbs energy of a species",
  "Adiabatic furnace temperature",
  "Sulfur allotropes in the furnace and the boiler",
  "Hydrogen sulfide to sulfur dioxide ratio",
  "Species absent from the catalogue",
];

describe("the chapter's form", () => {
  it("is a handbook chapter: one section per quantity, titled by it", () => {
    expect(CLAUS_STEPS.map((s) => s.title)).toEqual(TITLES);
    expect(CLAUS_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const s of CLAUS_STEPS) expect(s.body.length, `section ${s.n}`).toBeGreaterThan(300);
    expect(TOOL).toContain('form: "handbook"');
    expect(TOOL).toContain("openingNumber");
    expect(TOOL).not.toMatch(/gate\(|data-waits-for-prediction|lead:|<LessonPredict|predictions:/);
  });

  it("opens on a summary that defines the minimisation and the potentials", () => {
    expect(CLAUS_OPENING).toContain("minimum Gibbs energy");
    expect(CLAUS_OPENING).toContain("element potentials");
  });

  it("puts the figure before the first section's text, and the examples where their quantity is defined", () => {
    const i = TOOL.indexOf("pieces: [bench(figureBench), { kind: \"step\", n: 1 }");
    expect(i).toBeGreaterThan(0);
    for (const [ex, sec] of [[1, "claus-reactions"], [2, "gibbs-minimisation"], [3, "element-potentials"],
      [4, "standard-gibbs-energy"], [5, "adiabatic-temperature"], [6, "sulfur-allotropes"], [7, "h2s-so2-ratio"]] as const)
      expect(TOOL, `Example ${ex}`).toMatch(new RegExp(`${sec}[^\\n]*|<Example n=\\{${ex}\\}`));
    expect((TOOL.match(/<Example n=\{\d\}/g) ?? []).length).toBe(7);
  });

  it("does not address the reader, coach or promise: no second person, no dash slogans", () => {
    const text = [CLAUS_OPENING,
      ...CLAUS_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", ...(s.where ?? []).map((w) => w.means),
        ...(s.derivation ?? []).map((d) => d.step)]),
      ...CLAUS_LIMITS.flatMap((l) => [l.title, l.body]),
      ...CLAUS_QUIZ.flatMap((q) => [q.q, q.feedback, ...q.options])].join(" ");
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
    expect(CLAUS_QUIZ.map((q) => q.id)).toEqual(["unknown-x", "no-reactions", "multipliers",
      "furnace-temperature", "same-species-different-answer", "two-to-one"]);
    for (const q of CLAUS_QUIZ) {
      expect(q.options[q.correct]).toBeTruthy();
      for (const n of q.steps) expect(CLAUS_STEPS.some((s) => s.n === n)).toBe(true);
    }
    expect(CLAUS_LIMITS.length).toBeGreaterThanOrEqual(5);
    for (const l of CLAUS_LIMITS) expect(l.title).not.toMatch(/ (is|are|does|do|has|have) /);
  });

  it("types no number of the witness run: the engine owns them", () => {
    const prose = CLAUS_STEPS.map((s) => s.body + (s.note ?? "")).join(" ")
      + CLAUS_LIMITS.map((l) => l.body).join(" ") + CLAUS_OPENING;
    const expected = read("expected");
    const golden = [...expected.matchAll(/^(?:stream|kpi)\s+\S+\s+\S+\s+(\S+)\s/gm)].map((m) => Number(m[1]));
    for (const v of golden) {
      if (!Number.isFinite(v) || Math.abs(v) < 10 || Number.isInteger(v) || v === 298.15) continue;   // 298.15 K is the datum
      for (const d of [1, 2]) expect(prose.includes(v.toFixed(d)), `the prose types ${v.toFixed(d)}`).toBe(false);
    }
  });
});

describe("the page's arithmetic", () => {
  it("closes the element totals of the case's feed: 90 H2S, 10 CO2, 45 O2, 169.285714 N2", () => {
    const n = { H2S: 90, CO2: 10, O2: AIR_O2, N2: AIR_N2 };
    const tot = Object.values(n).reduce((s, v) => s + v, 0);
    const y = Object.fromEntries(Object.entries(n).map(([k, v]) => [k, v / tot]));
    const b = elementTotals(y, tot);
    expect(b.C).toBeCloseTo(10, 9);
    expect(b.H).toBeCloseTo(180, 9);
    expect(b.N).toBeCloseTo(2 * AIR_N2, 9);
    expect(b.O).toBeCloseTo(2 * AIR_O2 + 20, 9);
    expect(b.S).toBeCloseTo(90, 9);
  });

  it("derives the dimerisation Gibbs energy by the relation of the chapter, and inverts it", () => {
    const T = 600, P = 1.4e5, dg = -125000;
    const y2 = 1e-3;
    const y8 = y2 ** 4 * (P / P_STD) ** 3 * Math.exp(-dg / (R_GAS * T));
    expect(allotropeDeltaG(T, P, y2, y8)).toBeCloseTo(dg, 6);
    expect(allotropeDeltaG(T, P, 0, y8)).toBeNull();
    expect(allotropeDeltaG(T, P, y2, 0)).toBeNull();
  });

  it("fits a line, finds a crossing and a mean molecule size", () => {
    const f = linearFit([[500, -400 + 0.5 * 500], [700, -400 + 0.5 * 700], [900, -400 + 0.5 * 900]])!;
    expect(f.a).toBeCloseTo(-400, 9);
    expect(f.b).toBeCloseTo(0.5, 12);
    expect(linearFit([[1, 1]])).toBeNull();
    expect(crossing([500, 600, 700], [0.1, 0.3, 0.5], [0.4, 0.2, 0.1])).toBeCloseTo(575, 9);
    expect(crossing([500, 600], [0.1, 0.2], [0.5, 0.4])).toBeNull();
    expect(meanAllotrope({ S2: 0.5, S8: 0.5 })).toBeCloseTo(5, 12);
    expect(meanAllotrope({ S2: 0 })).toBeNull();
    const sh = sulfurShares({ S2: 0.1, S8: 0.1, H2S: 0.8 });
    expect(sh.reduce((s, r) => s + r.share, 0)).toBeCloseTo(1, 12);
  });

  it("writes an override number without a floating-point tail", () => {
    expect(dictNumber(45 * 1.1)).toBe(49.5);
  });
});

describe("the case behind the page", () => {
  it("has the atom matrix the page repeats, in the order of the elements", () => {
    expect(ELEMENTS).toEqual(["C", "H", "N", "O", "S"]);
    const fs = read("system/flowsheetDict");
    for (const unit of ["furnace", "boiler"]) {
      const body = fs.split(/\n {8}name {8}/).find((u) => u.startsWith(`${unit};`))!;
      for (const [sp, a] of Object.entries(ATOMS)) {
        const re = new RegExp(`name\\s+${sp};\\s+atoms\\s+\\(\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)\\s+(\\d+)\\s+(\\d+)\\s*\\)`);
        const m = body.match(re);
        expect(m, `${unit}: species ${sp}`).not.toBeNull();
        expect(m!.slice(1).map(Number), `${unit}: ${sp}`).toEqual([...a]);
      }
    }
  });

  it("carries the air the page scales, and one third of the hydrogen sulfide needs half a mole of oxygen per mole", () => {
    const air = read("0/air");
    expect(air).toMatch(new RegExp(`O2\\s+${AIR_O2}(\\.0)?\\s+kmol/h`));
    expect(air).toMatch(new RegExp(`N2\\s+${AIR_N2}\\s+kmol/h`));
    expect(AIR_O2).toBe(90 / 2);
    expect(AIR_N2 / AIR_O2).toBeCloseTo(79 / 21, 6);
    expect(read("0/acidGas")).toMatch(/H2S\s+90\.0\s+kmol\/h/);
  });

  it("accepts the two controls as overrides of the bundled case, at both ends of their ranges", () => {
    for (const [a, Tb] of [[0.8, 500], [1, 600], [1.2, 900]] as const) {
      const c = methodCase(CLAUS_WITNESS, [...airOverrides(a), boilerT(Tb)]);
      const text = JSON.stringify(c);
      expect(text).toContain(String(dictNumber(AIR_O2 * a)));
      expect(text).toContain(`${Tb}`);
    }
  });
});
