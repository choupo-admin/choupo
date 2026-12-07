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
  openMolecularToolsLesson.test -- the chapter "From molecular structure to
  properties: the open computational tools" (C535 handbook form).

  WHAT THIS HOLDS (no engine run, no network):
    * the programs' table: every program of the approved scope, with a
      licence, the document it was read from, a route, an example marked ran
      or not run (a Python example is balanced code), a meeting point and a
      possible study;
    * every claim about Choupo is true: each file:line the chapter names is
      read back against the tree, every case exists, every Theory Guide label
      is defined, the water and Table XI numbers typed in the chapter equal
      the case's own golden rows, and the RRHO arithmetic of
      openMolecularRrho.ts reproduces the value the PySCF row prints;
    * the problems' options and answers are computed from the same relations;
    * no string of the chapter addresses the reader;
    * the rendered chapter draws every program, every group, the chain, the
      six sections and the figure, and prints no NaN or "undefined".

  WHAT THIS CANNOT PROVE: that a licence or a description still reads, today,
  as it did on 2026-11-22, or that an example still runs with newer versions
  of its program (the page prints the date and the versions; re-reading is a
  person's work); and the engine's live numbers, which the tests that run the
  engine pin (the witness cases' golden rows are read here as files).
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { existsSync, readFileSync } from "node:fs";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  CITATIONS, OT_CARDS, OT_CASES, OT_CHAIN, OT_GROUPS, OT_LABELS, OT_LIMITS, OT_OPENING, OT_QUIZ, OT_STEPS,
  OT_WATER_RECORDED,
} from "../src/ui/methods/openMolecularToolsLesson.js";
import {
  formulaMass, R_GAS, waterInertia, waterRrho,
} from "../src/ui/methods/openMolecularRrho.js";
import { OpenMolecularToolsTool } from "../src/ui/methods/OpenMolecularToolsTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const ROOT = new URL("../../", import.meta.url);
const lines = (rel: string): string[] =>
  readFileSync(new URL(rel, ROOT), "utf-8").split("\n");
const words = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;

/** The value of a golden row `kind name key expected ...` of a case. */
function golden(caseDir: string, name: string, key: string): number {
  const row = lines(`${caseDir}/expected`).find((l) => {
    const t = l.trim().split(/\s+/);
    return t[0] === "diag" && t[1] === name && t[2] === key;
  });
  if (!row) throw new Error(`no golden row ${name} ${key} in ${caseDir}`);
  return Number(row.trim().split(/\s+/)[3]);
}
const UNIFAC_CASE = "tutorials/props/compare/unifacDortmund02_butanol_water_gamma_infinity";

describe("open-molecular-tools: the programs' table", () => {
  it("carries the programs of the approved scope, and the two Choupo rows", () => {
    expect(OT_CARDS.map((c) => c.id).sort()).toEqual([
      "cantera", "cassandra", "choupo-gc", "clapeyron", "coolprop", "cosmosac-choupo",
      "gomc", "opencosmo", "psi4", "pyscf", "raspa", "rdkit", "thermo", "ugropy", "xtb"]);
  });
  it("every row has every field", () => {
    for (const c of OT_CARDS) {
      for (const f of ["computes", "licenceHow", "browserRoute", "meets", "thesis"] as const)
        expect(c[f].trim().length, `${c.id}.${f}`).toBeGreaterThan(30);
      expect(c.licence.trim().length, c.id).toBeGreaterThan(2);
      expect(c.url, c.id).toMatch(/^https?:\/\//);
      expect(c.code.install.trim().length, `${c.id} install`).toBeGreaterThan(5);
      expect(c.code.evidence.trim().length, `${c.id} evidence`).toBeGreaterThan(30);
    }
  });
  it("every program's licence is one of the identifiers read, or says it was not verified", () => {
    const ok = /^(Apache-2\.0|LGPL-3\.0|MIT|BSD-3-Clause|GPL-3\.0|GPL-3\.0-or-later|licence not verified)/;
    for (const c of OT_CARDS) expect(c.licence, c.id).toMatch(ok);
  });
  it("every program sits in a group, and every group has a program", () => {
    const groups = new Set(OT_GROUPS.map((g) => g.id));
    for (const c of OT_CARDS) expect(groups.has(c.group), c.id).toBe(true);
    for (const g of OT_GROUPS)
      expect(OT_CARDS.some((c) => c.group === g.id), g.id).toBe(true);
  });
  it("an example that says ran has code or a case to run; one that says not run says why", () => {
    for (const c of OT_CARDS) {
      if (c.code.status === "ran")
        expect(c.code.lines.length > 0 || /^runCase /.test(c.code.install), c.id).toBe(true);
      if (c.code.status === "not run")
        expect(c.code.evidence, c.id).toMatch(/not executed|no pasteable|no example was run/);
    }
  });
  it("a Python example is real code: balanced brackets and no placeholder", () => {
    for (const c of OT_CARDS.filter((x) => x.code.language === "python")) {
      const src = c.code.lines.join("\n");
      for (const [o, cl] of [["(", ")"], ["[", "]"], ["{", "}"]] as const)
        expect(src.split(o).length, `${c.id} ${o}`).toBe(src.split(cl).length);
      expect(src, c.id).not.toMatch(/\.\.\.|TODO|<[a-z]+>/);
    }
  });
  it("the two programs that need a restricted program beside them say so", () => {
    const oc = OT_CARDS.find((c) => c.id === "opencosmo")!;
    expect(oc.code.evidence).toMatch(/not open source/);
    const cs = OT_CARDS.find((c) => c.id === "cosmosac-choupo")!;
    expect(cs.licenceHow).toMatch(/narrower licence than its code/);
    expect(cs.licenceHow).toMatch(/non-commercial/);
  });
  it("openCOSMO-RS names the licence disagreement it found", () => {
    const oc = OT_CARDS.find((c) => c.id === "opencosmo")!;
    expect(oc.licenceHow).toMatch(/GPL v2\.0/);
    expect(oc.licenceHow).toMatch(/LGPL/);
  });
  it("no row names a closed process simulator or a commercial property program", () => {
    const all = JSON.stringify(OT_CARDS) + JSON.stringify(OT_STEPS);
    expect(all).not.toMatch(/COSMOtherm|DMol3|BioVia|TURBOMOLE|Gaussian/i);
    expect(all.match(/ORCA/g)?.length ?? 0).toBeLessThanOrEqual(1);
    // The process-simulator names have ONE home, bin/curate/check_doctrine.py, which already
    // scans gui/src (this chapter included); repeating the list here would be a second home.
  });
});

describe("open-molecular-tools: what the chapter says about Choupo is true", () => {
  it("every file:line it names is in the tree and says what it is cited for", () => {
    expect(CITATIONS.length).toBeGreaterThanOrEqual(10);
    for (const c of CITATIONS) {
      const at = lines(c.file)[c.line - 1] ?? "";
      expect(at, `${c.file}:${c.line} should contain "${c.contains}"`).toContain(c.contains);
    }
  });
  it("every case it names exists", () => {
    for (const d of OT_CASES) {
      expect(existsSync(new URL(`${d}/system/controlDict`, ROOT)), d).toBe(true);
    }
  });
  it("every case written in a row is among the named cases", () => {
    const prose = OT_CARDS.map((c) => `${c.code.install} ${c.code.evidence} ${c.meets} ${c.computes}`).join("\n");
    const found = [...prose.matchAll(/tutorials\/[\w/]+/g)].map((m) => m[0]);
    expect(found.length).toBeGreaterThanOrEqual(2);
    for (const f of found) expect(OT_CASES, f).toContain(f);
  });
  it("every Theory Guide label it names is defined", () => {
    const tex = readFileSync(new URL("docs/theoryGuide.tex", ROOT), "utf-8");
    for (const l of OT_LABELS) expect(tex, l).toContain(`\\label{${l}}`);
    const prose = OT_CARDS.map((c) => c.meets).join("\n") + OT_STEPS.map((s) => s.note ?? "").join("\n");
    for (const m of prose.matchAll(/\b((?:sec|ch):[\w-]+)/g))
      expect(OT_LABELS, m[1]).toContain(m[1]);
  });
  it("the RRHO tool and records the chapter names exist in this tree", () => {
    const p = OT_CARDS.find((c) => c.id === "psi4")!;
    expect(p.thesis).toMatch(/bin\/curate\/rrho_thermo\.py, covers nine species/);
    expect(existsSync(new URL("bin/curate/rrho_thermo.py", ROOT))).toBe(true);
    expect(existsSync(new URL("data/standards/thermoTables/RRHO-computed/", ROOT))).toBe(true);
  });
  it("ethanol's catalogue groups are the ones ugropy's example prints", () => {
    const rec = lines("data/standards/components/ethanol.dat");
    const u = OT_CARDS.find((c) => c.id === "ugropy")!;
    expect(rec[102]).toMatch(/CH3.*CH2.*OH/);
    expect(u.code.evidence).toContain("{'CH3': 1, 'CH2': 1, 'OH': 1}");
    expect(rec[103]).toContain("OH_p");
    expect(u.code.evidence).toContain("'OH (P)'");
  });
  it("the xtb row's entropy gap is the arithmetic of its two numbers", () => {
    const x = OT_CARDS.find((c) => c.id === "xtb")!;
    expect(x.code.evidence).toContain("269.3 J/(mol K)");
    expect(x.meets).toContain("281.620");
    expect(281.620 - 269.3).toBeCloseTo(12.3, 1);
    expect(x.meets).toContain("12 J/(mol K)");
  });
  it("the water entropies printed by the two quantum rows are the recorded ones, within 0.5 % of each other", () => {
    const a = Number(/S = ([\d.]+) J\/\(mol K\) for water/.exec(
      OT_CARDS.find((c) => c.id === "pyscf")!.code.evidence)![1]);
    const b = Number(/S = ([\d.]+) J\/\(mol K\) at 298\.15 K/.exec(
      OT_CARDS.find((c) => c.id === "psi4")!.code.evidence)![1]);
    expect(Math.abs(a - b) / b).toBeLessThan(0.005);
    expect(OT_WATER_RECORDED.find((r) => r.id === "pyscf")!.S).toBe(a);
    expect(OT_WATER_RECORDED.find((r) => r.id === "psi4")!.S).toBe(b);
  });
});

describe("open-molecular-tools: the arithmetic against the engine's golden rows", () => {
  const rr = waterRrho(298.15, 101325);
  it("the RRHO entropy of the PySCF geometry and frequencies is the value the PySCF row prints", () => {
    expect(Math.abs(rr.total - 188.54)).toBeLessThan(0.01);
    expect(rr.trans + rr.rot + rr.vib).toBeCloseTo(rr.total, 10);
  });
  it("the principal moments of inertia of the geometry are those of the water molecule", () => {
    const [ia, ib, ic] = waterInertia();
    expect(ia * 1e47).toBeGreaterThan(2.9);
    expect(ia * 1e47).toBeLessThan(3.0);
    expect(ib * 1e47).toBeGreaterThan(1.0);
    expect(ib * 1e47).toBeLessThan(1.05);
    expect(ic * 1e47).toBeGreaterThan(1.9);
    expect(ic * 1e47).toBeLessThan(2.0);
  });
  it("the engine's S_ig of water is the record's s_298 corrected to 101325 Pa", () => {
    const rec = lines("data/standards/components/water.dat")[85]!;
    expect(rec).toContain("s_298     188.834");
    const expected = 188.834 - R_GAS * Math.log(101325 / 1e5);
    expect(Math.abs(golden(UNIFAC_CASE, "dortmund_25C", "S_ig") - expected)).toBeLessThan(0.001);
  });
  it("the deviation of the structure-based entropy from the engine is about 0.1 % and grows with temperature", () => {
    const dev = ["25C", "50C", "75C", "100C"].map((t, i) => {
      const T = [298.15, 323.15, 348.15, 373.15][i]!;
      const e = golden(UNIFAC_CASE, `dortmund_${t}`, "S_ig");
      return (waterRrho(T, 101325).total - e) / e * 100;
    });
    for (const d of dev) { expect(d).toBeLessThan(-0.09); expect(d).toBeGreaterThan(-0.15); }
    for (let i = 1; i < dev.length; i++) expect(dev[i]!).toBeLessThan(dev[i - 1]!);
  });
  it("Table XI as typed in the tool is the witness case's anchor rows for 1-butanol", () => {
    const tool = readFileSync(new URL("gui/src/ui/methods/OpenMolecularToolsTool.tsx", ROOT), "utf-8");
    const m = /dortmund: \[([^\]]+)\],\s*original: \[([^\]]+)\]/.exec(tool)!;
    const typed = (s: string): number[] => s.split(",").map((x) => Number(x.trim()));
    const tags = ["25C", "50C", "75C", "100C"];
    expect(typed(m[1]!)).toEqual(tags.map((t) => golden(UNIFAC_CASE, `dortmund_${t}`, "gamma_nButanol")));
    expect(typed(m[2]!)).toEqual(tags.map((t) => golden(UNIFAC_CASE, `unifac_${t}`, "gamma_nButanol")));
  });
  it("the molar mass of ethanol from its formula is the catalogue's MW", () => {
    expect(formulaMass({ C: 2, H: 6, O: 1 })).toBeCloseTo(46.069, 3);
    expect(lines("data/standards/components/ethanol.dat")[17]).toContain("46.069");
  });
  it("the COSMO-SAC score of the witness is below 1 K and the catalogue NRTL's is above 1.5 K", () => {
    expect(golden("tutorials/props/molecular/cosmoSAC03_ethanol_water_predictive", "cosmo_score", "aad")).toBeLessThan(1.0);
    expect(golden("tutorials/props/molecular/eval_nrtl_catalogue", "catalogue_as_assembled", "aad")).toBeGreaterThan(1.5);
  });
});

describe("open-molecular-tools: the problems", () => {
  it("each problem has a right answer inside its options and a feedback that states it", () => {
    for (const q of OT_QUIZ) {
      expect(q.correct, q.id).toBeGreaterThanOrEqual(0);
      expect(q.correct, q.id).toBeLessThan(q.options.length);
      expect(q.feedback.length, q.id).toBeGreaterThan(40);
      expect(new Set(q.options).size, `${q.id} distinct options`).toBe(q.options.length);
    }
  });
  it("the four earlier questions keep their ids and the position of the right answer varies", () => {
    const ids = OT_QUIZ.map((q) => q.id);
    for (const id of ["start-from-question", "frequencies-to-s", "open-chain", "thesis-shape"]) expect(ids).toContain(id);
    expect(new Set(OT_QUIZ.map((q) => q.correct)).size).toBeGreaterThanOrEqual(3);
  });
  it("the numerical answers equal the relations", () => {
    const q = (id: string) => OT_QUIZ.find((x) => x.id === id)!;
    const sAtm = 188.834 - R_GAS * Math.log(1.01325);
    expect(q("s-pressure").options[q("s-pressure").correct]).toContain(sAtm.toFixed(3));
    expect(q("rot-symmetry").options[q("rot-symmetry").correct]).toContain((R_GAS * Math.LN2).toFixed(2));
    expect(q("l-size").options[q("l-size").correct]).toBe("1.0");
    expect(q("gibbs-acceptance").options[q("gibbs-acceptance").correct]).toBe(Math.min(1, 100 / 51 * Math.exp(-2)).toFixed(2));
    expect(q("xtb-deviation").options[q("xtb-deviation").correct]).toContain("-4.4");
    expect(q("molar-mass").options[q("molar-mass").correct]).toContain("46.069");
  });
  it("every problem points at a section that exists", () => {
    const ns = new Set(OT_STEPS.map((s) => s.n));
    for (const q of OT_QUIZ) for (const n of q.steps) expect(ns.has(n), `${q.id} step ${n}`).toBe(true);
  });
});

describe("open-molecular-tools: the registry and the references", () => {
  const tool = METHOD_TOOLS.find((m) => m.id === "open-molecular-tools");
  it("is a live notes page on the property-data shelf with a real Theory Guide label", () => {
    expect(tool).toBeTruthy();
    expect(tool!.kind).toBe("notes");
    expect(tool!.status).toBe("live");
    expect(tool!.discipline).toBe("Property data & parameters");
    expect(OT_LABELS).toContain(tool!.theory);
    expect(tool!.origins).toContain("reference");
  });
  it("its blurb is twelve words or fewer", () => {
    expect(words(tool!.blurb)).toBeLessThanOrEqual(12);
  });
  it("its reference list covers every program that has a paper", () => {
    const refs = JSON.parse(readFileSync(
      new URL("gui/src/ui/methods/lessonReferences.json", ROOT), "utf-8"))
      .lessons["open-molecular-tools"];
    expect(refs.pageSources).toBe("The cards");
    const text = refs.references.map((r: { text: string }) => r.text).join("\n");
    for (const needle of ["PySCF", "PSI4", "GFN2-xTB", "COSMO-SAC", "COSMO-RS", "UNIFAC",
      "Perturbed-Chain", "Clapeyron", "Cassandra", "GOMC", "RASPA", "CoolProp",
      "thermo", "ugropy", "RDKit", "Cantera", "quantum-chemistry program"])
      expect(text, needle).toContain(needle);
  });
});

describe("open-molecular-tools: the form", () => {
  it("the chapter has six sections, each with a title, a body and a statement of its limits", () => {
    expect(OT_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const s of OT_STEPS) expect(words(s.body), `step ${s.n}`).toBeGreaterThan(60);
    expect(OT_LIMITS.length).toBeGreaterThanOrEqual(3);
    for (const l of OT_LIMITS) expect(l.title, l.id).not.toMatch(/[.?:]$/);
  });
  it("no string of the lesson file addresses the reader", () => {
    const all = JSON.stringify([OT_OPENING, OT_STEPS, OT_LIMITS, OT_QUIZ, OT_GROUPS, OT_CHAIN, OT_CARDS]);
    expect(all).not.toMatch(/\b(you|your|yours|yourself)\b/i);
  });
  it("the opening paragraph names the figure and no learning objective", () => {
    expect(OT_OPENING).toMatch(/figure below/);
    expect(OT_OPENING).not.toMatch(/by the end|in ten minutes|learning objective/i);
  });
});

describe("open-molecular-tools: the rendered chapter", () => {
  const html = renderToStaticMarkup(
    createElement(MantineProvider, null, createElement(OpenMolecularToolsTool)));
  it("draws every program with its code, its meeting point and its possible study", () => {
    for (const c of OT_CARDS) {
      expect(html, c.id).toContain(`data-ot-card="${c.id}"`);
      expect(html, `${c.id} code`).toContain(`data-ot-code="${c.id}"`);
      expect(html, `${c.id} study`).toContain(`data-ot-thesis="${c.id}"`);
    }
  });
  it("draws every group, every chain box and every section", () => {
    for (const g of OT_GROUPS) expect(html, g.id).toContain(`data-ot-group="${g.id}"`);
    for (const b of OT_CHAIN) expect(html, b.id).toContain(`data-ot-chain-box="${b.id}"`);
    for (const s of OT_STEPS) expect(html, `step ${s.n}`).toContain(s.title);
  });
  it("draws the figure before the second section, and the four examples", () => {
    expect(html.indexOf('data-card="entropy-figure"')).toBeGreaterThan(0);
    expect(html.indexOf('data-card="entropy-figure"')).toBeLessThan(html.indexOf(OT_STEPS[1]!.title));
    for (const n of [1, 2, 3, 4]) expect(html, `example ${n}`).toContain(`data-example="${n}"`);
  });
  it("prints the example lines of a program", () => {
    expect(html).toContain("from ugropy import Groups");
    expect(html).toContain("ran 2026-11-22");
    expect(html).toContain("not run");
  });
  it("draws the references, addresses no reader, and prints no NaN and no undefined", () => {
    expect(html).toContain("data-lesson-references");
    expect(html).not.toMatch(/NaN|undefined/);
    expect(html.replace(/<[^>]+>/g, " ")).not.toMatch(/\b(you|your|yourself)\b/i);
  });
});
