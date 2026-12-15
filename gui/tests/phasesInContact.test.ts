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


/*---------------------------------------------------------------------------*\
  phasesInContact -- the chapter "Phases in contact" (tool id
  `phases-in-contact`; BACKLOG C747 P4, with the move M4).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: six sections, the six homes it declares (phase
        rule, partial pressure, K-value, bubble point, dew point, tie line), no
        result number typed in the lesson;
    (b) the engine reading on a RECORDED RUN (fixtures/c747_phases_in_contact
        .json): the temperatures order bubble < between < dew, the partial
        pressures add up to the pressure, the K-values are the ratio of the
        two mole fractions, the lever rule returns the vapour fraction asked;
    (c) the declared fractions are the case's own dictionary;
    (d) the three problems close by the identities they use;
    (e) ONE QUANTITY, ONE VALUE: the two states of water at 450 K are read
        through the reader of the Gibbs chapter, and the numbers they print are
        the same strings; the feed of the case is the feed of column01;
    (f) the wiring: registry entry, tree, theory label, the moved homes.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { CURRICULUM_TREE } from "../src/ui/methods/curriculumTree.js";
import { PHASES_THEORY_LABEL, PhasesInContactTool, g4, g6, phasesBlocks, problemSolutions } from "../src/ui/methods/PhasesInContactTool.js";
import { PHASES_LIMITS, PHASES_OPENING, PHASES_PROBLEMS, PHASES_STEPS, PHASES_VARIANTS } from "../src/ui/methods/phasesInContactLesson.js";
import {
  FEED_BENZENE, RULE_ROWS, STATE_ASKED, STATE_OPS, binaryStates, freeVariables, kValues, leverFraction, partials,
  solveDalton, solveK, solveRule,
} from "../src/ui/methods/phasesInContactFacts.js";
import { waterFacts } from "../src/ui/methods/gibbsChemicalPotentialFacts.js";
import { GibbsChemicalPotentialTool } from "../src/ui/methods/GibbsChemicalPotentialTool.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_phases_in_contact.json"), "utf-8"));
const GX = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_gibbs_chemical_potential.json"), "utf-8"));

const WATER = { status: "done", log: "", convergence: [], streams: [], operationResults: GX.refEoS02.operationResults } as unknown as RunResult;
const STATES = { status: "done", log: "", convergence: [], streams: [], operationResults: FX.bubbleDew.operationResults } as unknown as RunResult;
const RUNS = { water: WATER, states: STATES };

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: typeof RUNS | null): string =>
  wrap(createElement(PhasesInContactTool as never, { results: r ?? { water: null, states: null } }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");

const SECTIONS = [
  "Two phases in one closed vessel",
  "What the two phases share",
  "How many variables are free: the phase rule",
  "Partial pressure and the K-value",
  "The first bubble and the last drop",
  "Where the subject divides",
] as const;

describe("(a) the chapter as data", () => {
  it("has six sections and the problems", () => {
    expect(PHASES_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(PHASES_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = phasesBlocks({ water: null, rule: null, partial: null, states: null, figure: null, lever: null, variants: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
    expect(PHASES_OPENING.trim().endsWith("?")).toBe(false);
  });
  it("is the home of the six concepts and of nothing else", () => {
    const ids = PHASES_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(ids).toEqual(["phase-rule", "partial-pressure", "k-value", "bubble-point", "dew-point", "tie-line"]);
  });
  it("names no engine result in the prose", () => {
    const prose = [PHASES_OPENING, ...PHASES_STEPS.map((s) => s.body + (s.note ?? "")), ...PHASES_LIMITS.map((l) => l.body)].join(" ");
    for (const n of ["365.2", "371.9", "368.6", "0.7135", "0.7136", "0.2910", "0.3891", "0.6108", "932203", "199734"]) expect(prose).not.toContain(n);
  });
});

describe("(b) the engine reading", () => {
  const s = binaryStates(STATES)!;
  it("reads the three states", () => {
    expect(s).not.toBeNull();
    expect(binaryStates(null)).toBeNull();
    expect(s.bubble.T).toBeLessThan(s.between.T);
    expect(s.between.T).toBeLessThan(s.dew.T);
    expect(s.bubble.xB).toBe(FEED_BENZENE);
    expect(s.dew.yB).toBe(FEED_BENZENE);
  });
  it("the partial pressures add up to the pressure in every state", () => {
    for (const n of STATE_OPS) expect(partials(s[n]).sum / s[n].P).toBeCloseTo(1, 12);
  });
  it("the K-value of benzene is above one and that of toluene below one in every state, and the K-values are y over x", () => {
    for (const n of STATE_OPS) {
      const k = kValues(s[n]);
      expect(k.benzene).toBeGreaterThan(1);
      expect(k.toluene).toBeLessThan(1);
      expect(k.benzene).toBe(s[n].yB / s[n].xB);
    }
  });
  it("the sum of K x is one at the bubble point and the sum of y over K is one at the dew point", () => {
    const b = kValues(s.bubble), d = kValues(s.dew);
    expect(b.benzene * s.bubble.xB + b.toluene * s.bubble.xT).toBeCloseTo(1, 10);
    expect(s.dew.yB / d.benzene + s.dew.yT / d.toluene).toBeCloseTo(1, 10);
  });
  it("the lever rule on the tie line returns the vapour fraction asked of the flash", () => {
    expect(leverFraction(s.between)).toBeCloseTo(s.between.vf, 9);
    expect(leverFraction(s.bubble)).toBeCloseTo(0, 9);
    expect(leverFraction(s.dew)).toBeCloseTo(1, 9);
  });
  it("the feed of the first distillation tutorial lies between the bubble and the dew temperature", () => {
    const feed = read("tutorials/steady/distillation/column01_benzene_toluene/0/feed");
    expect(feed).toMatch(/benzene\s+50 kmol\/h/);
    expect(feed).toMatch(/toluene\s+50 kmol\/h/);
    expect(feed).toMatch(/T\s+370 K/);
    expect(feed).toMatch(/P\s+101325 Pa/);
    expect(s.bubble.T).toBeLessThan(370);
    expect(s.dew.T).toBeGreaterThan(370);
    expect(s.bubble.P).toBe(101325);
  });
});

describe("(c) the declared fractions are the case's own", () => {
  const dict = read("tutorials/props/thermo/flashSpec04_benzene_toluene_bubble_dew/system/propsDict");
  it("each operation asks the fraction the page says and the declared feed and pressure", () => {
    for (const n of STATE_OPS) {
      const at = dict.indexOf(`name          ${n};`);
      expect(at, n).toBeGreaterThan(0);
      expect(dict.slice(at, at + 300)).toMatch(new RegExp(`pair PVF; P 101325 Pa; vaporFraction ${STATE_ASKED[n]};`));
      expect(dict.slice(at, at + 300)).toContain("benzene 0.5; toluene 0.5;");
    }
  });
});

describe("(d) the problems close by the identities they use", () => {
  it("counts, partial pressures and a vapour from K-values", () => {
    expect(solveRule().map((x) => x.F)).toEqual([1, 3, 0]);
    expect(freeVariables(1, 2)).toBe(1);
    expect(RULE_ROWS.map((r) => freeVariables(r.C, r.Pi))).toEqual([1, 2, 0, 3]);
    const d = solveDalton();
    expect(d.sum).toBeCloseTo(200000, 8);
    const k = solveK();
    expect(k.y[0]).toBeCloseTo(0.5, 12);
    expect(k.sumY).toBeLessThan(1);
    expect(PHASES_PROBLEMS.map((p) => p.n)).toEqual([1, 2, 3]);
    const sol = problemSolutions();
    for (const n of [1, 2, 3]) { expect(sol[n]!.lines.length).toBeGreaterThanOrEqual(2); expect(sol[n]!.error.length).toBeGreaterThan(40); }
  });
});

describe("(e) one quantity, one value", () => {
  const h = text(draw(RUNS));
  it("the two states of water at 450 K print the same numbers here and in the chapter on the Gibbs energy", () => {
    const w = waterFacts(WATER)!;
    const gibbs = text(wrap(createElement(GibbsChemicalPotentialTool as never, { results: { water: WATER, shift: null, pair: null } })));
    for (const v of [g6(w.liquid.g), g6(w.vapour.g), g4(w.liquid.T)]) { expect(h, v).toContain(v); expect(gibbs, v).toContain(v); }
  });
  it("the temperatures of the three states are printed in the table, the opening and the figure", () => {
    const s = binaryStates(STATES)!;
    expect(h.split(g6(s.bubble.T)).length - 1).toBeGreaterThanOrEqual(3);
    expect(h.split(g6(s.dew.T)).length - 1).toBeGreaterThanOrEqual(3);
  });
});

describe("the page", () => {
  it("marks the numbers as the engine's or the page's and draws the cards and the figure", () => {
    const raw = draw(RUNS);
    expect(text(raw)).toContain("computed now by Choupo");
    for (const c of ["water", "rule", "partial", "states", "binary-figure", "lever", "variants"]) expect(raw).toContain(`data-card="${c}"`);
  });
  it("without a run it draws dashes, not numbers", () => {
    expect(text(draw(null))).toContain("first bubble at — K");
  });
  it("every chapter the table of divisions names is a live tool, or it says none treats it", () => {
    for (const v of PHASES_VARIANTS) {
      if (v.chapters.length === 0) expect(v.where.length, v.id).toBeGreaterThan(10);
      for (const c of v.chapters) expect(METHOD_TOOLS.find((m) => m.id === c)?.status, c).toBe("live");
    }
  });
});

describe("(f) the wiring", () => {
  it("is a live tool of the sub-branch of phase equilibrium, with a theory label that exists", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "phases-in-contact")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(PHASES_THEORY_LABEL);
    expect(JSON.stringify(CURRICULUM_TREE)).toContain('"tool":"phases-in-contact"');
    expect(JSON.stringify(CURRICULUM_TREE)).not.toContain('"toWrite":"phases-in-contact"');
    const tex = read("docs/theoryGuide.tex");
    expect(tex).toContain(`\\label{${PHASES_THEORY_LABEL}}`);
    expect(tex).toContain("\\label{eq:pic-phase-rule}");
  });
  it("the three moved homes are declared here and not in the flash chapter", () => {
    const flash = read("gui/src/ui/methods/flashOperatingLineLesson.ts");
    expect(flash).not.toContain('id: "k-value"');
    expect(flash).not.toContain('id: "bubble-point"');
    expect(flash).not.toContain('id: "dew-point"');
  });
});
