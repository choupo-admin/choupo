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

/*---------------------------------------------------------------------------*\
  propertyOriginsTool.test -- the chapter "Origin of property data".

  What it holds: the pinned table of Joback increments equals
  data/standards/parameters/Joback.dat; the page's relations reproduce the
  goldens of the two witness cases (the expected files under tutorials/props/estimate) to
  their own tolerance; the references the page mirrors are the cases' own;
  every file the prose names has a line that says what it is named for; the
  catalogue records the page reads parse; the numerical problems have the
  answer they declare; no user-visible string addresses the reader.

  What it cannot hold: that the engine run finishes in a browser (that needs
  the bundled engine; the native run of the same cases is the goldens').
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { rawRecordFor } from "../src/case/catalogue.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import {
  CITATIONS, ORIGINS_LIMITS, ORIGINS_OPENING, ORIGINS_QUIZ, ORIGINS_SECTIONS,
} from "../src/ui/methods/propertyOriginsLesson.js";
import {
  antoinePsat_bar, COMPOUNDS, cpPolynomial, GROUPS, jobackEstimate, jobackSums, leeKeslerOmega, pctError,
  psatAtTr07_bar, recordScalars,
} from "../src/ui/methods/propertyOriginsJoback.js";
import {
  PropertyOriginsTool, recordOf, referenceFor,
} from "../src/ui/methods/PropertyOriginsTool.js";

const REPO = fileURLToPath(new URL("../../", import.meta.url));
const text = (rel: string): string => readFileSync(REPO + rel, "utf-8");
const lines = (rel: string): string[] => text(rel).split("\n");
const flat = (s: string): string => s.replace(/\s+/g, " ");
const html = (el: JSX.Element): string => renderToStaticMarkup(createElement(MantineProvider, null, el));

/** The golden rows of a case: "diag <op> <key> <value>". */
function golden(caseDir: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const ln of text(`tutorials/props/estimate/${caseDir}/expected`).split("\n")) {
    const t = ln.trim().split(/\s+/);
    if (t[0] === "diag" && t.length >= 5) m.set(`${t[1]} ${t[2]}`, Number(t[3]));
  }
  return m;
}

describe("the registry entry", () => {
  it("is live, notes-kind, on the Property data & parameters shelf, and names Joback", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "property-origins");
    expect(e, "the tool left the registry").toBeTruthy();
    expect(e!.kind).toBe("notes");
    expect(e!.status).toBe("live");
    expect(e!.discipline).toBe("Property data & parameters");
    expect(`${e!.label} ${e!.teaches}`).toContain("Joback");
  });
});

describe("the witnesses reach the browser and say what the page says they say", () => {
  it("each witness is bundled, with the groups and the reference the page mirrors", () => {
    for (const c of COMPOUNDS) {
      const t = tutorialByName(c.witness);
      expect(t, `${c.witness} is not bundled`).toBeTruthy();
      const p = flat(t!.files.rawFiles!["system/propsDict"]!);
      expect(p).toContain(`name ${c.op};`);
      expect(p).toContain("type estimateComponent;");
      const refBlock = p.slice(p.indexOf(`name ${c.op};`)).match(/reference\s*\{[^}]*\}/)![0];
      expect(refBlock).toContain(`source "${c.reference.source}";`);
      const num = (k: string): number => Number(new RegExp(`${k}\\s+([-\\d.eE+]+)`).exec(refBlock)![1]);
      expect(num("Tb")).toBe(c.reference.Tb_K);
      expect(num("Tc")).toBe(c.reference.Tc_K);
      expect(num("Pc")).toBe(c.reference.Pc_bar);
      expect(num("omega")).toBe(c.reference.omega);
      const groupBlock = p.slice(p.indexOf(`name ${c.op};`)).match(/groups\s*\(.*?\)\s*;/)![0];
      for (const [g, n] of c.groups) expect(groupBlock).toContain(`group ${g}; count ${n};`);
    }
  });
});

describe("the table of increments is the engine's data file", () => {
  it("every group of the table equals its line of Joback.dat", () => {
    const dat = text("data/standards/parameters/Joback.dat");
    for (const [name, g] of Object.entries(GROUPS)) {
      const ln = dat.split("\n").find((l) => new RegExp(`\\{\\s*name ${name};`).test(l));
      expect(ln, `${name} is not in Joback.dat`).toBeTruthy();
      const v = (k: string): number => Number(new RegExp(`\\b${k}\\s+([-\\d.eE+]+);`).exec(ln!)![1]);
      expect(g.nA).toBe(v("nA"));
      expect(g.dTc).toBe(v("dTc")); expect(g.dPc).toBe(v("dPc")); expect(g.dVc).toBe(v("dVc"));
      expect(g.dTb).toBe(v("dTb")); expect(g.dHf).toBe(v("dHf")); expect(g.dGf).toBe(v("dGf"));
      expect(g.dHv).toBe(v("dHv"));
      expect(g.cp).toEqual([v("cpa"), v("cpb"), v("cpc"), v("cpd")]);
    }
  });
});

describe("the page's relations are the engine's", () => {
  it("reproduce every golden estimate of the witnesses to the golden's tolerance", () => {
    const g = { acetone: golden("estimate_acetone"), other: golden("estimate_ethanol_benzene") };
    const keys = {
      Tb_K: "Tb_K", Tc_K: "Tc_K", Pc_bar: "Pc_bar", omega: "omega", dHf_kJmol: "dHf_kJmol",
      dGf_kJmol: "dGf_kJmol", Hvap_kJmol: "Hvap_kJmol", Cp298: "Cp298", Vc_cm3mol: "Vc_cm3mol",
    } as const;
    for (const c of COMPOUNDS) {
      const rows = c.id === "acetone" ? g.acetone : g.other;
      const est = jobackEstimate(c.groups);
      for (const k of Object.keys(keys) as (keyof typeof keys)[]) {
        const want = rows.get(`${c.op} ${keys[k]}`);
        expect(want, `${c.op} ${k} is not in the golden`).not.toBeUndefined();
        expect(Math.abs(est[k] - want!) / Math.abs(want!), `${c.id} ${k}`).toBeLessThan(1e-4);
      }
    }
  });

  it("the Lee-Kesler factor of a simple fluid is read from the same definition: omega 0 at Psat/Pc = 0.1", () => {
    expect(psatAtTr07_bar(40, 0)).toBeCloseTo(4.0, 12);
    expect(leeKeslerOmega(322.11, 500.559, 48.025 / 1.01325)).toBeCloseTo(0.29678, 4);
  });

  it("pctError is exact and signed", () => {
    expect(pctError(103, 100)).toBeCloseTo(3, 12);
    expect(pctError(97, 100)).toBeCloseTo(-3, 12);
    expect(pctError(47.0, 47.0)).toBe(0);
  });
});

describe("the catalogue records the chapter reads", () => {
  it("parse for the three compounds, and give the record's own numbers", () => {
    for (const c of COMPOUNDS) {
      const r = recordOf(c.name);
      expect(r, `the record of ${c.name} did not parse`).not.toBeNull();
      expect(r!.antoine).toHaveLength(3);
      expect(r!.antoineRange[0]).toBeLessThan(r!.antoineRange[1]);
      expect(r!.HvapTb_Jmol).toBeGreaterThan(1e4);
    }
    const a = recordScalars(rawRecordFor("acetone")!);
    expect(a.dHf_298_Jmol).toBe(-217100);
    expect(a.antoine).toEqual([4.42448, 1312.253, -32.445]);
    expect(a.cpPoly[0]).toBe(6.301);
  });

  it("the acentric factor of acetone and its Antoine fit give one vapour pressure at Tr = 0.7 (within 1 %)", () => {
    const a = recordScalars(rawRecordFor("acetone")!);
    const T = 0.7 * a.Tc_K;
    expect(T).toBeGreaterThan(a.antoineRange[0]);
    expect(T).toBeLessThan(a.antoineRange[1]);
    const diff = pctError(psatAtTr07_bar(a.Pc_bar, a.omega), antoinePsat_bar(a.antoine, T));
    expect(Math.abs(diff)).toBeLessThan(1);
  });

  it("the references of the figure are the case's for four rows and the record's for three", () => {
    const c = COMPOUNDS[0]!;
    const r = recordOf("acetone");
    expect(referenceFor(c, r, "Tb_K")!.from).toBe("case");
    expect(referenceFor(c, r, "Hvap_kJmol")!.from).toBe("record");
    expect(referenceFor(c, r, "Cp298")!.value).toBeCloseTo(cpPolynomial(r!.cpPoly, 298.15), 12);
    expect(referenceFor(c, null, "dHf_kJmol")).toBeNull();
  });

  it("the claims of the chapter about its own default figure hold on the default numbers", () => {
    //  Example 4: the aromatic ring within a few percent in every column; the alcohol departs most in each.
    const err = (id: string, k: "Tb_K" | "Tc_K" | "Pc_bar" | "omega"): number => {
      const c = COMPOUNDS.find((x) => x.id === id)!;
      return Math.abs(pctError(jobackEstimate(c.groups)[k], c.reference[k]));
    };
    for (const k of ["Tb_K", "Tc_K", "Pc_bar", "omega"] as const) {
      expect(err("benzene", k), `benzene ${k}`).toBeLessThan(4);
      expect(err("ethanol", k), `ethanol ${k}`).toBeGreaterThan(err("benzene", k));
      expect(err("ethanol", k), `ethanol ${k}`).toBeGreaterThan(err("acetone", k));
    }
    //  Example 3: the Tb error enters Tc with its own sign.
    const ac = COMPOUNDS[0]!;
    expect(pctError(jobackEstimate(ac.groups).Tb_K, ac.reference.Tb_K)).toBeLessThan(0);
    expect(pctError(jobackEstimate(ac.groups).Tc_K, ac.reference.Tc_K)).toBeLessThan(0);
  });
});

describe("every claim about Choupo has a line", () => {
  it("each citation is in the tree and says what it is cited for", () => {
    expect(CITATIONS.length).toBeGreaterThanOrEqual(10);
    for (const c of CITATIONS) {
      const at = lines(c.file)[c.line - 1] ?? "";
      expect(at, `${c.file}:${c.line} should contain "${c.contains}"`).toContain(c.contains);
    }
  });

  it("the prose names files without line numbers, and every file it names has a line in CITATIONS", () => {
    const cited = new Set(CITATIONS.map((c) => c.file));
    const prose = [ORIGINS_OPENING, ...ORIGINS_SECTIONS.flatMap((s) => [s.body, s.note ?? ""]),
      ...ORIGINS_LIMITS.map((l) => l.body)].join("\n");
    expect(prose).not.toMatch(/(?:\.H|\.cpp|\.md|\.dat|\.py):\d/);
    let n = 0;
    for (const m of prose.matchAll(/(?:src|bin|docs|data)\/[\w./-]*[\w-]/g)) {
      n++;
      expect(cited.has(m[0]), `${m[0]} is named in the chapter but has no line in CITATIONS`).toBe(true);
    }
    expect(n).toBeGreaterThanOrEqual(8);
  });

  it("carries one 'In the engine' note per section at most, and none in the body", () => {
    for (const s of ORIGINS_SECTIONS) {
      expect(/(?:src|bin)\/[\w./-]+/.test(s.body), `section ${s.n}: a file named in the body`).toBe(false);
      if (s.note) expect(s.note.startsWith("In the engine:")).toBe(true);
    }
  });
});

describe("the problems", () => {
  const q = (id: string) => ORIGINS_QUIZ.find((x) => x.id === id)!;
  const val = (id: string): number => parseFloat(q(id).options[q(id).correct]!);

  it("keep the four ids of the earlier page and add four numerical ones", () => {
    for (const id of ["fitted", "estimate-trust", "curation-time", "consumer"]) expect(q(id)).toBeTruthy();
    expect(ORIGINS_QUIZ).toHaveLength(8);
  });

  it("each declared answer is the independent computation", () => {
    expect(val("tb-butanone")).toBeCloseTo(198.2 + 2 * 23.58 + 22.88 + 76.75, 1);
    const sTc = 0.0141 + 0.0189 + 0.0741;
    expect(val("tc-cited-tb")).toBeCloseTo(351.4 / (0.584 + 0.965 * sTc - sTc * sTc), 1);
    const nA = 2 * 4 + 4 * 3;
    expect(val("pc-hexane")).toBeCloseTo(1 / (0.113 + 0.0032 * nA + 0.0024) ** 2, 1);
    expect(q("omega-definition").options[q("omega-definition").correct]).toBe("0.0");
  });

  it("every numerical problem offers four different values, and the position of the answer varies", () => {
    for (const id of ["tb-butanone", "tc-cited-tb", "pc-hexane", "omega-definition"]) {
      expect(new Set(q(id).options).size, id).toBe(4);
    }
    const positions = new Set(ORIGINS_QUIZ.map((x) => x.correct));
    expect(positions.size).toBeGreaterThanOrEqual(3);
  });

  it("every question points at a section that exists", () => {
    const ns = new Set(ORIGINS_SECTIONS.map((s) => s.n));
    for (const x of ORIGINS_QUIZ) for (const n of x.steps) expect(ns.has(n), `${x.id}: step ${n}`).toBe(true);
  });
});

describe("the chapter as drawn", () => {
  const page = html(createElement(PropertyOriginsTool));

  it("is a handbook chapter: sections in order, five examples, problems, no coaching frame", () => {
    let at = -1;
    for (const s of ORIGINS_SECTIONS) {
      const i = page.indexOf(s.title.replace(/&/g, "&amp;"));
      expect(i, `section "${s.title}" is not drawn after the previous one`).toBeGreaterThan(at);
      at = i;
    }
    for (const n of [1, 2, 3, 4, 5]) expect(page).toContain(`Example ${n}.`);
    for (const dead of ["data-waits-for-prediction", "Check your understanding", "Try it with the engine"])
      expect(page).not.toContain(dead);
  });

  it("the figure stands before the first section's text", () => {
    expect(page.indexOf("data-card=\"estimate-table\"")).toBeGreaterThan(0);
    expect(page.indexOf("data-card=\"estimate-table\"")).toBeLessThan(page.indexOf(ORIGINS_SECTIONS[0]!.body.slice(0, 40)));
  });

  it("draws the fields table and the record's values without the engine", () => {
    expect(page).toContain("data-fields");
    expect(page).toContain("-217.10");
  });
});

describe("no user-visible string addresses the reader", () => {
  const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  const SECOND = /\b(you|your|yourself|yours)\b/i;
  it("the three files carry no 'you' or 'your' outside the licence block", () => {
    for (const f of ["PropertyOriginsTool.tsx", "propertyOriginsLesson.ts", "propertyOriginsJoback.ts"]) {
      const src = strip(readFileSync(new URL(`../src/ui/methods/${f}`, import.meta.url), "utf-8"));
      expect(src.match(SECOND), f).toBeNull();
    }
  });
  it("the drawn chapter and its problems carry none either", () => {
    const page = html(createElement(PropertyOriginsTool));
    expect(page.replace(/<[^>]+>/g, " ").match(SECOND)).toBeNull();
    const quiz = JSON.stringify(ORIGINS_QUIZ);
    expect(quiz.match(SECOND)).toBeNull();
  });
});

describe("sums of the groups", () => {
  it("acetone: S_Tb = 2 x 23.58 + 76.75 and n_A = 10", () => {
    const s = jobackSums(COMPOUNDS[0]!.groups);
    expect(s.Tb).toBeCloseTo(2 * 23.58 + 76.75, 10);
    expect(s.nA).toBe(10);
  });
});
