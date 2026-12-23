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
  solventScreenLesson.test.ts -- the chapter "Every solvent in the catalogue"
  (C766, tool `solvent-screen`).  It holds:
    * the registry, the dispatch and the handbook form;
    * the case's knobs: the op's `target` and `R0` are single declarations in
      the propsDict, and the op's R0 equals the record's (one radius, two homes
      only because the op's declaration must exist for another solute);
    * the engine's CSV (a witness output) read by the chapter's reader: sorted
      by RED, every Ra recomputed from the triples, the counts equal to the
      case's golden, the best pair's average recomputed;
    * the quiz's hand arithmetic and the text rules of a handbook chapter.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { texParses } from "../src/ui/methods/lessonTex.js";
import {
  SOLVENT_SCREEN_CLAIMS, SOLVENT_SCREEN_LIMITS, SOLVENT_SCREEN_OPENING, SOLVENT_SCREEN_QUIZ, SOLVENT_SCREEN_STEPS,
} from "../src/ui/methods/solventScreenLesson.js";
import { pureRow, readScreenCsv, rowLabel, solventName } from "../src/ui/methods/solventScreenRead.js";
import { readHansenRecord } from "../src/ui/methods/solventMixtureRead.js";
import { distance, mixTriple } from "../src/ui/methods/solventMixtureHand.js";
import { applyDictOverride } from "../src/case/methodRun.js";
import { witnessOutput } from "./witnessRead.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tree = (rel: string): string => readFileSync(join(REPO, rel), "utf-8");
const CASE = "tutorials/props/solvents/solvent04_screen_polystyrene";
const TOOL = "gui/src/ui/methods/SolventScreenTool.tsx";
const READER = "gui/src/ui/methods/solventScreenRead.ts";
const code = (rel: string): string => tree(rel).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("solvent-screen: the shelf and the dispatch", () => {
  const t = METHOD_TOOLS.find((m) => m.id === "solvent-screen");
  it("is a live selection on the Thermodynamics shelf with its theory anchor in the guide", () => {
    expect(t?.status).toBe("live");
    expect(t?.kind).toBe("selection");
    expect(t?.discipline).toBe("Thermodynamics");
    expect(t?.theory).toBe("sec:hansen-screen");
    expect(tree("docs/theoryGuide.tex")).toContain("\\label{sec:hansen-screen}");
  });
  it("the workspace renders it, as a handbook document that runs choupoProps on the case", () => {
    expect(tree("gui/src/ui/MethodsWorkspace.tsx")).toContain('tool === "solvent-screen" ? <SolventScreenTool />');
    const src = tree(TOOL);
    expect(src).toContain('form: "handbook"');
    expect(src).toContain('<LessonDocument tool="solvent-screen" doc={doc} />');
    expect(src).toContain('"choupoProps"');
    expect(src).toContain('"props/solvents/solvent04_screen_polystyrene"');
    expect(src).toContain('"solvent_screen.csv"');
  });
  it("no arithmetic in the tool or the reader beyond drawing and the unit factor", () => {
    for (const rel of [TOOL, READER]) {
      const c = code(rel);
      for (const m of ["Math.sqrt", "Math.pow", "** 2", "4 * ("]) expect(c, `${rel} carries ${m}`).not.toContain(m);
    }
  });
});

describe("solvent-screen: the case's knobs", () => {
  const props = tree(`${CASE}/system/propsDict`);
  it("the op names its CSV, its target and its radius once each, and the knobs apply", () => {
    expect(props).toMatch(/^\s*output\s+\{\s*file\s+"solvent_screen\.csv";/m);
    const out = applyDictOverride(applyDictOverride(props,
      { file: "system/propsDict", key: "target", word: "toluene" }),
    { file: "system/propsDict", key: "R0", value: 5000, unit: "" });
    expect(out).toMatch(/^\s*target\s+toluene;/m);
    expect(out).toMatch(/^\s*R0\s+5000;/m);
  });
  it("the radius declared in the op is the record's own", () => {
    const rec = readHansenRecord(tree(`${CASE}/constant/components/polystyrene.dat`));
    const op = /^\s*R0\s+([0-9.eE+-]+);/m.exec(props);
    expect(rec?.R0).toBeGreaterThan(0);
    expect(Number(op?.[1]) / 1000).toBeCloseTo(rec!.R0, 9);
  });
});

describe("solvent-screen: the engine's rows", () => {
  const table = () => readScreenCsv(witnessOutput(CASE, "solvent_screen.csv"));
  const rec = () => readHansenRecord(tree(`${CASE}/constant/components/polystyrene.dat`))!;
  const golden = (key: string): number => {
    const m = new RegExp(`^diag\\s+screen\\s+${key}\\s+([0-9.eE+-]+)`, "m").exec(tree(`${CASE}/expected`));
    return Number(m?.[1]);
  };
  it("the pool is ranked by RED and its counts are the golden's", () => {
    const t = table();
    expect(t.pure.length).toBe(golden("n_pool"));
    for (let i = 1; i < t.pure.length; i++) expect(t.pure[i]!.RED).toBeGreaterThanOrEqual(t.pure[i - 1]!.RED);
    expect(t.pure.filter((r) => r.RED < 1).length).toBe(golden("n_inside_pure"));
    expect(t.pure[0]!.RED).toBeCloseTo(golden("RED_best_pure"), 8);
    expect(t.blend2[0]!.RED).toBeCloseTo(golden("RED_best_blend2"), 8);
    expect(t.blend3[0]!.RED).toBeCloseTo(golden("RED_best_blend3"), 8);
  });
  it("every Ra is recomputed from the triples and RED is Ra over the radius", () => {
    const r = rec();
    for (const row of table().pure) {
      const ra = distance({ dD: row.dD, dP: row.dP, dH: row.dH }, r);
      expect(ra, row.solvents[0]).toBeCloseTo(row.Ra, 3);
      expect(row.RED).toBeCloseTo(row.Ra / r.R0, 6);
    }
  });
  it("the best pair is the volume-fraction average of its parents' rows", () => {
    const t = table();
    const b = t.blend2[0]!;
    const a = pureRow(t, b.solvents[0]!)!, c = pureRow(t, b.solvents[1]!)!;
    const m = mixTriple({ dD: a.dD, dP: a.dP, dH: a.dH }, { dD: c.dD, dP: c.dP, dH: c.dH }, b.phi[1]!);
    expect(m.dD).toBeCloseTo(b.dD, 3);
    expect(m.dP).toBeCloseTo(b.dP, 3);
    expect(m.dH).toBeCloseTo(b.dH, 3);
    expect(distance(m, rec())).toBeCloseTo(b.Ra, 3);
    expect(b.phi[0]! + b.phi[1]!).toBeCloseTo(1, 9);
    expect(rowLabel(b)).toContain("+");
  });
  it("no blend of the shipped case is tested for one liquid", () => {
    const t = table();
    for (const r of [...t.blend2, ...t.blend3]) expect(r.oneLiquid).toBe("notChecked");
  });
});

describe("solvent-screen: one liquid, decided by the package's own components", () => {
  //  The engine's rule (SolventScreen.cpp, "the phase check"): a blend is tested for one liquid only where every
  //  solvent of its set is in the package's components() AND the liquid is a non-ideal activity model; any other
  //  blend carries the word notChecked.  A twoPhase blend is refused by the engine and never listed.
  const thermo = tree(`${CASE}/constant/thermoPhysPropDict`);
  const components = (): string[] => {
    const m = /^\s*components\s*\(([^)]*)\)/m.exec(thermo);
    return m ? m[1]!.trim().split(/\s+/).filter((w) => w !== "") : [];
  };
  const liquidModel = (): string => /liquid\s*\{[^}]*?activityModel\s+(\w+)/.exec(thermo)?.[1] ?? "";
  const expectedWord = (set: string[]): string =>
    liquidModel() !== "ideal" && set.every((s) => components().includes(s)) ? "homogeneous" : "notChecked";
  it("the case lists its solvents in components() under a liquid model the test reads", () => {
    expect(components().length).toBeGreaterThan(0);
    expect(liquidModel()).not.toBe("");
  });
  it("every listed blend carries the word the package decides, and none is two-phase", () => {
    const t = readScreenCsv(witnessOutput(CASE, "solvent_screen.csv"));
    const blends = [...t.blend2, ...t.blend3];
    expect(blends.length).toBeGreaterThan(0);
    for (const b of blends) {
      expect(b.oneLiquid, rowLabel(b)).not.toBe("twoPhase");
      expect(b.oneLiquid.startsWith(expectedWord(b.solvents)), `${rowLabel(b)}: ${b.oneLiquid}`).toBe(true);
    }
  });
  it("a blend of two package solvents under a non-ideal liquid is asked, a catalogue blend is not", () => {
    //  the rule itself, on declared sets: the shipped package is ideal, so its own solvents answer notChecked
    expect(expectedWord(["toluene", "acetone"])).toBe(liquidModel() === "ideal" ? "notChecked" : "homogeneous");
    expect(expectedWord(["toluene", "pyridine"])).toBe("notChecked");
  });
});

describe("solvent-screen: what the shipped case prints about the phase", () => {
  //  The golden carries no phase count; what the run prints is the word per blend (read in the witness test above):
  //  the shipped package is one ideal liquid of two components, so the engine asks no mixture question.
  const golden = tree(`${CASE}/expected`);
  const thermo = tree(`${CASE}/constant/thermoPhysPropDict`);
  it("the golden pins no phase count, and the package is ideal with two listed components", () => {
    expect(golden).not.toMatch(/phase|liquid|homogeneous|twoPhase/i);
    expect(/activityModel\s+(\w+)/.exec(thermo)?.[1]).toBe("ideal");
    expect(/^\s*components\s*\(([^)]*)\)/m.exec(thermo)![1]!.trim().split(/\s+/)).toEqual(["toluene", "acetone"]);
  });
  it("no solvent of the golden's ranked rows is a component of the package, so every blend is notChecked", () => {
    const comps = ["toluene", "acetone"];
    const ranked = [...golden.matchAll(/RED_(\w+)\s/g)].map((m) => m[1]!.toLowerCase());
    expect(ranked.length).toBeGreaterThan(0);
    for (const r of ranked) expect(comps, r).not.toContain(r);
  });
});

describe("solvent-screen: the quiz's hand arithmetic", () => {
  it("Ra and RED of the worked question", () => {
    const ra = distance({ dD: 16, dP: 4, dH: 8 }, { dD: 18, dP: 8, dH: 10 });
    expect(ra).toBeCloseTo(6, 12);
    expect(ra / 8).toBeCloseTo(0.75, 12);
    expect(SOLVENT_SCREEN_QUIZ.find((q) => q.id === "ra-by-hand")!.correct).toBe(0);
  });
});

describe("solvent-screen: the lesson text", () => {
  const all = [SOLVENT_SCREEN_OPENING, ...SOLVENT_SCREEN_STEPS.map((s) => [s.title, s.body, s.note ?? "",
    ...(s.derivation ?? []).map((d) => d.step), ...(s.where ?? []).map((g) => g.means)].join(" ")),
  ...SOLVENT_SCREEN_LIMITS.map((l) => `${l.title} ${l.body}`),
  ...SOLVENT_SCREEN_QUIZ.map((x) => `${x.q} ${x.options.join(" ")} ${x.feedback}`)].join(" ");
  it("draws every step", () => {
    expect(SOLVENT_SCREEN_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    const src = tree(TOOL);
    for (const s of SOLVENT_SCREEN_STEPS) expect(src, `step ${s.n}`).toContain(`n: ${s.n} }`);
  });
  it("addresses no reader and quotes nothing", () => {
    expect(all).not.toMatch(/\byou(r|rs|rself|rselves)?\b/i);
    expect(all).not.toMatch(/["“”]/);
    for (const rel of [TOOL, READER]) expect(code(rel), rel).not.toMatch(/\byou(r|rs|rself)?\b/i);
  });
  it("every equation parses", () => {
    for (const s of SOLVENT_SCREEN_STEPS) {
      if (s.formula) expect(texParses(s.formula), `step ${s.n}`).toBe(true);
      for (const g of s.where ?? []) expect(texParses(g.sym), `step ${s.n} ${g.sym}`).toBe(true);
    }
  });
  it("every engine statement is found in the tree, and each file is named in a note", () => {
    for (const c of SOLVENT_SCREEN_CLAIMS) expect(tree(c.file), `${c.file}: ${c.says}`).toContain(c.fragment);
    const notes = SOLVENT_SCREEN_STEPS.map((s) => s.note ?? "").join(" ");
    for (const f of new Set(SOLVENT_SCREEN_CLAIMS.map((c) => c.file.split("/").pop()!))) expect(notes, f).toContain(f);
  });
});

describe("the names a reader sees", () => {
  it("a catalogue identifier is written as a chemical name, and no ranked solvent keeps its camel case", () => {
    expect(["14Dioxane", "1Chlorobutane", "2Ethyl1Hexanol", "oDichlorobenzene", "nNDimethylformamide", "methylIsobutylKetone", "CS2", "toluene"].map(solventName))
      .toEqual(["1,4-dioxane", "1-chlorobutane", "2-ethyl-1-hexanol", "o-dichlorobenzene", "N,N-dimethylformamide", "methyl isobutyl ketone", "CS2", "toluene"]);
  });
});
