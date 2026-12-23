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

// bjerrumLesson -- the chapter "Carbonate speciation against pH: the Bjerrum diagram"
// (tool bjerrum; C535).  What is pinned:
//   * the form: handbook, the figure first, one section per quantity titled by it,
//     examples where their quantity is defined, problems last, no second person;
//   * the page's reading of the engine (sorted by the pH that came out, absent is
//     not zero) and the arithmetic of bjerrumBench.ts, recomputed from the case's
//     own golden;
//   * the controls reach the case; the case still does what the chapter says.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { stripConceptMarks } from "../src/ui/methods/lessonTex.js";

import {
  BJERRUM_SPECIES, BJERRUM_SWEEP_T, BJERRUM_WITNESS, bjerrumOverrides, crossover, readBjerrum,
  type BjerrumPoint,
} from "../src/ui/methods/BjerrumTool.js";
import {
  apparentPK, baseRatio, BJERRUM_DAVIES, BJERRUM_DAVIES_RECORDER, closure, crossing, fractions, logGammaRatioAt, nearestRatio,
  pkSpread, readBeakers, titrantOf,
} from "../src/ui/methods/bjerrumBench.js";
import {
  BJERRUM_LIMITS, BJERRUM_OPENING, BJERRUM_QUIZ, BJERRUM_RECORDED, BJERRUM_STEPS,
} from "../src/ui/methods/bjerrumLesson.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const ROOT = join(__dirname, "..", "..");
const CASE = join(ROOT, "tutorials", BJERRUM_WITNESS);
const M = join(__dirname, "..", "src", "ui", "methods");
const TOOL = readFileSync(join(M, "BjerrumTool.tsx"), "utf8");
const LESSON = readFileSync(join(M, "bjerrumLesson.ts"), "utf8");
const BENCH = readFileSync(join(M, "bjerrumBench.ts"), "utf8");
const prose = (s: string): string => stripConceptMarks(s).replace(/\s+/g, " ");

/** The golden of the case, one diagnostics record per operation, as the engine's own keys. */
function golden(): { name: string; diagnostics: Record<string, number> }[] {
  const by: Record<string, Record<string, number>> = {};
  for (const ln of readFileSync(join(CASE, "expected"), "utf8").split("\n")) {
    const p = ln.trim().split(/\s+/);
    if (p.length >= 4 && p[0] === "diag") {
      const v = Number(p[3]);
      if (Number.isFinite(v)) (by[p[1]!] ??= {})[p[2]!] = v;
    }
  }
  return Object.entries(by).map(([name, diagnostics]) => ({ name, diagnostics }));
}

describe("the chapter's form", () => {
  it("is a handbook chapter: one section per quantity, titled by it", () => {
    expect(BJERRUM_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(BJERRUM_STEPS.map((s) => s.title)).toEqual([
      "Dissociation equilibria of dissolved carbon dioxide",
      "Electroneutrality and the pH",
      "Titration coordinate and the composition of each solution",
      "Distribution fractions and the crossings",
      "Ion pairing and the closure of the three forms",
      "Temperature and ionic strength",
    ]);
    for (const s of BJERRUM_STEPS) expect(s.body.length, `section ${s.n}`).toBeGreaterThan(300);
    expect(TOOL).toContain('form: "handbook"');
    expect(TOOL).toContain("openingNumber");
    expect(TOOL).not.toMatch(/gate\(|data-waits-for-prediction|lead:|<LessonPredict|predictions:|LessonQuiz|lessonStepper/);
  });

  it("opens on a summary and draws the figure before the first section's text", () => {
    expect(BJERRUM_OPENING).toContain("distribution (Bjerrum)");
    expect(BJERRUM_OPENING).toContain("a result of its own charge balance");
    const fig = TOOL.indexOf("pieces: [bench(figureBench), { kind: \"step\", n: 1 }");
    expect(fig).toBeGreaterThan(0);
  });

  it("puts each example in the section that defines its quantity", () => {
    const at = (s: string): number => TOOL.indexOf(s);
    expect(at("{ kind: \"step\", n: 1 }, bench(example1)")).toBeGreaterThan(0);
    expect(at("{ kind: \"step\", n: 2 }, bench(example2)")).toBeGreaterThan(0);
    expect(at("{ kind: \"step\", n: 3 }, bench(example3)")).toBeGreaterThan(0);
    expect(at("{ kind: \"step\", n: 4 }, bench(example4)")).toBeGreaterThan(0);
    expect(at("{ kind: \"step\", n: 5 }, bench(example5)")).toBeGreaterThan(0);
    expect(at("{ kind: \"step\", n: 6 }, bench(example6), bench(example7)")).toBeGreaterThan(0);
    for (let n = 1; n <= 7; n++) expect(TOOL).toContain(`<Example n={${n}}`);
  });

  it("addresses no reader in any user-visible string of its files", () => {
    for (const [name, src] of [["tool", TOOL], ["lesson", LESSON], ["bench", BENCH]] as const) {
      const strings = src.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");
      expect(strings, name).not.toMatch(/\byou(r|rs|rself)?\b/i);
      expect(strings, name).not.toMatch(/\b(Try|Notice|Watch|Imagine|Raise|Choose|Predict)\b/);
    }
  });
});

describe("the text", () => {
  it("states the two mass-action steps and the exact identity", () => {
    const f1 = BJERRUM_STEPS[0]?.formula ?? "";
    expect(f1).toContain("K_1");
    expect(f1).toContain("K_2");
    expect(f1).toContain("a_i &= \\gamma_i\\,m_i");
    const f3 = BJERRUM_STEPS[2]?.formula ?? "";
    expect(f3).toContain("\\tfrac{1}{2}\\log_{10}\\frac{a_{\\mathrm{CO_3}}}{a_{\\mathrm{CO_2}}}");
  });

  it("gives the given-pH mode and what it costs, and names what this case picked", () => {
    const b = prose(BJERRUM_STEPS[1]?.body ?? "");
    expect(b).toMatch(/pH 7\.8;/);
    expect(b).toMatch(/pH solve;/);
    expect(b).toMatch(/electroneutrality/i);
    expect(b).not.toMatch(/no pH input|has no pH knob/i);
    expect(BJERRUM_STEPS[1]?.formula ?? "").toContain("\\sum_i z_i\\,m_i = 0");
    expect(prose(BJERRUM_STEPS[1]?.note ?? "")).toContain("totalsBasis stoichiometric");
  });

  it("says where the engine differs from the textbook: analytic K(T), activities, ion pair", () => {
    const t = prose(BJERRUM_STEPS[5]?.body ?? "");
    expect(t).toContain("PHREEQC analytic expression");
    expect(t).toContain("constant-enthalpy van't Hoff");
    expect(prose(BJERRUM_STEPS[3]?.note ?? "")).toContain("takes every activity coefficient as 1");
    expect(prose(BJERRUM_STEPS[4]?.body ?? "")).toContain("0.9997");
  });

  it("quotes the recorded numbers the prose gate recomputes", () => {
    for (const q of ["6.341", "10.262", "0.90", "0.81", "0.9997"]) expect(LESSON, q).toContain(q);
  });

  it("keeps every limit id, titled by a noun phrase, and the pinned claim of the missing control", () => {
    expect(BJERRUM_LIMITS.map((l) => l.id).sort()).toEqual([
      "background-electrolyte", "complete-only-to-the-reaction-list", "davies-band", "no-gas-phase",
      "no-precipitation", "not-validated", "one-family",
    ]);
    for (const l of BJERRUM_LIMITS) {
      expect(l.title.length).toBeGreaterThan(8);
      expect(l.title).not.toMatch(/[.,;]|\bis\b|\bare\b/);
      expect(l.body.length).toBeGreaterThan(40);
    }
    expect(prose(BJERRUM_LIMITS.find((l) => l.id === "not-validated")!.body)).toMatch(/not agreement with an experiment/);
    expect(LESSON).toContain("outside the chapter's controls");
    expect(TOOL).not.toMatch(/[Bb]ackground/);
  });

  it("keeps the four problems with their ids and no second person", () => {
    expect(BJERRUM_QUIZ.map((q) => q.id)).toEqual(["which-form", "ph-not-a-knob", "crossovers", "temperature-vs-ionic"]);
    for (const q of BJERRUM_QUIZ) {
      expect(q.q).not.toMatch(/\byou(r)?\b/i);
      expect(q.feedback).not.toMatch(/\byou(r)?\b/i);
      expect(q.options[q.correct]).toBeTruthy();
    }
  });

  it("registers the origins the chapter draws", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "bjerrum");
    expect(t?.status).toBe("live");
    for (const k of ["engine", "page", "reference", "assumption"]) expect(TOOL).toContain(`of="${k}"`);
  });
});

describe("the page reads the engine and holds no constant", () => {
  it("holds no equilibrium constant or pK in its arithmetic, and reads the quoted crossings from the lesson", () => {
    expect(BENCH.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/\b(6\.352|10\.329)\b/);
    expect(TOOL).not.toMatch(/Math\.pow\(10|\bpK[12]?\s*=\s*[0-9]/);
    expect(TOOL).toContain("BJERRUM_RECORDED.crossing1");
    expect(BJERRUM_RECORDED.crossing1).toBe("6.341");
    expect(BJERRUM_RECORDED.crossing2).toBe("10.262");
  });

  it("reads the three species out of diagnostics, by key", () => {
    expect(BJERRUM_SPECIES.map((s) => s.key)).toEqual(["m_CO2aq", "m_HCO3", "m_CO3"]);
  });

  it("sorts the points by the pH that came out", () => {
    const pts = readBjerrum([
      { diagnostics: { pH: 9, m_CO2aq: 1, m_HCO3: 1, m_CO3: 8 } },
      { diagnostics: { pH: 4, m_CO2aq: 8, m_HCO3: 1, m_CO3: 1 } },
      { diagnostics: { pH: 7, m_CO2aq: 1, m_HCO3: 8, m_CO3: 1 } },
    ]);
    expect(pts.map((p) => p.pH)).toEqual([4, 7, 9]);
  });

  it("reads closure as 1 without an ion pair, below 1 with one; skips an incomplete operation", () => {
    const none = readBjerrum([{ diagnostics: { pH: 7, m_CO2aq: 1, m_HCO3: 1, m_CO3: 1 } }]);
    expect(none[0]?.closure).toBeCloseTo(1, 12);
    const pair = readBjerrum([{ diagnostics: { pH: 7, m_CO2aq: 1, m_HCO3: 1, m_CO3: 1, m_NaHCO3aq: 1 } }]);
    expect(pair[0]?.closure).toBeCloseTo(0.75, 12);
    expect(readBjerrum([{ diagnostics: { pH: 7, m_CO2aq: 1, m_HCO3: 1 } }])).toHaveLength(0);
  });

  it("finds a crossover by interpolation and returns null when there is none", () => {
    const pts: BjerrumPoint[] = [
      { pH: 6, f: [0.6, 0.4, 0], closure: 1, gammaCO3: 1, I: 0 },
      { pH: 7, f: [0.4, 0.6, 0], closure: 1, gammaCO3: 1, I: 0 },
    ];
    expect(crossover(pts, 0, 1)).toBeCloseTo(6.5, 9);
    expect(crossover(pts, 1, 2)).toBeNull();
  });
});

describe("the arithmetic of the chapter, against the case's own golden", () => {
  const bs = readBeakers(golden());

  it("reads the 44 solutions of the golden, sorted by pH", () => {
    expect(bs).toHaveLength(44);
    for (let i = 1; i < bs.length; i++) expect(bs[i]!.pH).toBeGreaterThanOrEqual(bs[i - 1]!.pH);
  });

  it("returns the exponents of the records in every solution within a decade (Example 1)", () => {
    const s1 = pkSpread(bs, 0)!, s2 = pkSpread(bs, 1)!;
    expect(s1.mean).toBeCloseTo(6.352, 2);
    expect(s2.mean).toBeCloseTo(10.329, 2);
    expect(s1.hi - s1.lo).toBeLessThan(2e-3);
    expect(s2.hi - s2.lo).toBeLessThan(2e-3);
    expect(Math.min(...bs.map((b) => b.aw))).toBeCloseTo(0.99973, 5);
  });

  it("closes the charge balance at round-off, imposed in every solution (Example 2)", () => {
    expect(Math.max(...bs.map((b) => Math.abs(b.chargeResidual)))).toBeLessThan(1e-12);
    expect(bs.every((b) => b.chargeImposed === 1)).toBe(true);
  });

  it("holds the identity of step 3 in the three landmark solutions (Example 3)", () => {
    const m1 = pkSpread(bs, 0)!.mean, m2 = pkSpread(bs, 1)!.mean;
    for (const r of [0, 1, 2]) {
      const b = nearestRatio(bs, 1, r)!;
      expect(baseRatio(b.name, 1)).toBeCloseTo(r, 9);
      const shift = 0.5 * Math.log10((b.g[2] * b.m[2]) / (b.g[0] * b.m[0]));
      expect(0.5 * (m1 + m2) + shift).toBeCloseTo(b.pH, 2);
    }
    expect(nearestRatio(bs, 1, 1)!.name).toBe("base_1p0");
  });

  it("finds the two crossings the lesson quotes, and the shift equals the log of the coefficient ratio (Example 4)", () => {
    const c1 = crossing(bs, 0, 1)!, c2 = crossing(bs, 1, 2)!;
    expect(c1.pH.toFixed(3)).toBe("6.341");
    expect(c2.pH.toFixed(3)).toBe("10.262");
    const pk1 = pkSpread(bs, 0)!.mean, pk2 = pkSpread(bs, 1)!.mean;
    expect(c1.pH - pk1).toBeCloseTo(logGammaRatioAt(bs, c1, 0, 1), 2);
    expect(c2.pH - pk2).toBeCloseTo(logGammaRatioAt(bs, c2, 1, 2), 2);
    expect(crossing(bs.slice(0, 5), 1, 2)).toBeNull();
  });

  it("gives a closure of 0.9997 at the smallest and counts the solutions without the pair (Example 5)", () => {
    const worst = Math.min(...bs.map(closure));
    expect(worst.toFixed(4)).toBe("0.9997");
    expect(bs.filter((b) => b.pair === null)).toHaveLength(11);
    const f = fractions(bs[20]!);
    expect(f[0] + f[1] + f[2]).toBeCloseTo(1, 12);
    expect(apparentPK(bs[20]!, 0)).toBeGreaterThan(6);
  });

  it("names the titrant of an operation as the case does, and nothing else", () => {
    expect(titrantOf("base_1p02")).toEqual({ kind: "Na", mmol: 1.02 });
    expect(titrantOf("acid_0p6")).toEqual({ kind: "Cl", mmol: 0.6 });
    expect(titrantOf("blank")).toBeNull();
    expect(baseRatio("acid_2p0", 1)).toBe(-2);
    expect(baseRatio("base_1p0", 0)).toBeNull();
  });

  it("Example 7 reads the engine's recorded rows, and they obey Davies' relation as the lesson states it", () => {
    //  C633 criterion 6 (A7, D3): the page typed the law with A = 0.51; the rows are the engine's now.  The law is
    //  evaluated HERE, in the test, to hold the lesson's sentence to the rows: the engine's A at the case's temperature
    //  rounds to the 0.51 the lesson states, and a divalent ion's coefficient is the fourth power of a univalent's.
    expect(BJERRUM_DAVIES.rows.length).toBe(4);
    for (const r of BJERRUM_DAVIES.rows) {
      const f = Math.sqrt(r.I) / (1 + Math.sqrt(r.I)) - 0.3 * r.I;
      const A = -Math.log10(r.gamma_z1) / f;
      expect(A.toFixed(2)).toBe("0.51");
      expect(r.gamma_z2 / r.gamma_z1 ** 4).toBeCloseTo(1, 5);
      expect(r.I).toBeLessThanOrEqual(r.Cl_molkg * 1.001);
      expect(r.I).toBeGreaterThan(0.9 * r.Cl_molkg);
    }
    const dict = readFileSync(new URL("../../tutorials/props/electrolyte/bjerrum01_carbonate_pH/system/propsDict", import.meta.url), "utf-8");
    expect(dict).toMatch(new RegExp(`^\\s*T\\s+${BJERRUM_DAVIES.T_K}\\s+K;`, "m"));
    const bench = readFileSync(new URL("../src/ui/methods/bjerrumBench.ts", import.meta.url), "utf-8");
    const tool = readFileSync(new URL("../src/ui/methods/BjerrumTool.tsx", import.meta.url), "utf-8");
    expect(bench).not.toContain("export function daviesGamma");
    expect(tool).toContain("BJERRUM_DAVIES.rows.map(");
    expect(readFileSync(new URL(`../../${BJERRUM_DAVIES_RECORDER}`, import.meta.url), "utf-8")).toContain("bjerrum01_carbonate_pH");
  });
});

describe("the controls reach the case", () => {
  const dict = readFileSync(join(CASE, "system/propsDict"), "utf8");
  it("write the two keys the case declares in its variables block, once each", () => {
    for (const o of bjerrumOverrides({ T: 300, C_T: 2 })) {
      const re = new RegExp(`^\\s*${o.key}\\s+[-0-9.eE+]+\\s*${o.unit ? o.unit.replace("/", "\\/") : ""}\\s*;`, "gm");
      expect(dict.match(re) ?? [], `${o.key} appears exactly once`).toHaveLength(1);
    }
  });
  it("declares the unit each slot carries and converts mmol/kg to the slot's mol/kg", () => {
    expect(dict).toMatch(/^\s*T\s+[0-9.]+\s+K;/m);
    expect(dict).toMatch(/^\s*C_T\s+[0-9.]+\s+mol\/kg;/m);
    expect(bjerrumOverrides({ T: 298.15, C_T: 1 }).find((x) => x.key === "C_T")?.value).toBeCloseTo(0.001, 12);
  });
  it("sweeps four temperatures that include the case's own", () => {
    expect(BJERRUM_SWEEP_T).toHaveLength(4);
    expect(BJERRUM_SWEEP_T).toContain(298.15);
  });
});

describe("the case still does what the chapter says it does", () => {
  const raw = readFileSync(join(CASE, "system/propsDict"), "utf8");
  const dict = raw.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/\/\/.*$/, "")).join("\n");
  it("solves the pH at every point rather than declaring one", () => {
    const ops = dict.match(/type speciate;/g) ?? [];
    expect(ops).toHaveLength(44);
    expect(dict.match(/pH solve;/g) ?? []).toHaveLength(ops.length);
    expect(dict).not.toMatch(/pH\s+[0-9]/);
  });
  it("declares the stoichiometric basis and one total carbonate on every operation", () => {
    expect(dict.match(/totalsBasis stoichiometric;/g) ?? []).toHaveLength(44);
    expect(dict.match(/HCO3 \$C_T;/g) ?? []).toHaveLength(44);
  });
});
