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
  ionicSolutions -- the chapter "Ionic solutions" (tool id `ionic-solutions`;
  BACKLOG C747 P6).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: seven sections, the homes it declares
        (electroneutrality, molality, ionic strength, mean ionic activity
        coefficient, pH), no result number typed in the lesson;
    (b) the engine reading on a RECORDED RUN (fixtures/c747_ionic_solutions
        .json): the totals formed from the species return the analysis, the
        charges balance, the ionic strength formed from the molalities is the
        engine's, the pH formed from the activity is the engine's, and the
        hydroxide excess is the molality of the neutral pair;
    (c) the declarations of the page are the case's own: the charge numbers
        are those of the species records, the analysis is the dictionary's;
    (d) the three problems close by the identities they use;
    (e) ONE QUANTITY, ONE VALUE: the ionic strength and the pH are printed
        in the opening and in the cards by the same number;
    (f) the wiring: registry entry, tree, theory label, speciation not moved.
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
import { IONIC_THEORY_LABEL, IonicSolutionsTool, g3, g6, ionicBlocks, problemSolutions } from "../src/ui/methods/IonicSolutionsTool.js";
import { IONIC_LIMITS, IONIC_OPENING, IONIC_PROBLEMS, IONIC_STEPS, IONIC_VARIANTS } from "../src/ui/methods/ionicSolutionsLesson.js";
import {
  ANALYSIS_NACL, IONIC_OP, MASTERS, SPECIES, activity, charges, hydroxideExcess, ionicStrength, logSentences, masterTotal,
  meanGamma, pHFromActivity, solution, solveAcid, solveNeutral, solveStrength,
} from "../src/ui/methods/ionicSolutionsFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_ionic_solutions.json"), "utf-8"));

const NACL = { status: "done", log: FX.nacl.log, convergence: [], streams: [], operationResults: FX.nacl.operationResults } as unknown as RunResult;

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: RunResult | null): string => wrap(createElement(IonicSolutionsTool as never, { results: { nacl: r } }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");

const SECTIONS = [
  "The species inside the solution",
  "One balance for each total",
  "Electroneutrality",
  "The molality scale and the chemical potential of an ion",
  "Ionic strength and the mean activity coefficient",
  "pH as an activity",
  "Where the subject divides",
] as const;

describe("(a) the chapter as data", () => {
  it("has seven sections and the problems", () => {
    expect(IONIC_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(IONIC_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = ionicBlocks({ species: null, balances: null, charge: null, activities: null, strength: null, ph: null, variants: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
    expect(IONIC_OPENING.trim().endsWith("?")).toBe(false);
  });
  it("is the home of the six concepts and of nothing else (speciation moved here by C747 M6)", () => {
    const ids = IONIC_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(ids).toEqual(["speciation", "electroneutrality", "molality", "ionic-strength", "mean-ionic-activity-coefficient", "ph"]);
  });
  it("names no engine result in the prose", () => {
    const prose = [IONIC_OPENING, ...IONIC_STEPS.map((s) => s.body + (s.note ?? "")), ...IONIC_LIMITS.map((l) => l.body)].join(" ");
    for (const n of ["7.00", "0.8212", "0.0500", "0.9982", "1.2096", "1.2237", "1.414", "4.68", "0.0411"]) expect(prose).not.toContain(n);
  });
  it("addresses the reader as no one", () => {
    const prose = [IONIC_OPENING, ...IONIC_STEPS.map((s) => s.body + (s.note ?? "")), ...IONIC_LIMITS.map((l) => l.body), ...IONIC_PROBLEMS.map((p) => p.statement)].join(" ");
    expect(prose).not.toMatch(/\byou(r|rs)?\b/i);
  });
});

describe("(b) the engine reading", () => {
  const s = solution(NACL)!;
  it("reads the five species, the ionic strength, the pH and the water activity", () => {
    expect(s).not.toBeNull();
    expect(solution(null)).toBeNull();
    expect(SPECIES.length).toBe(5);
    expect(s.I).toBeGreaterThan(0.049);
    expect(s.I).toBeLessThan(0.051);
    expect(s.pH).toBeGreaterThan(7);
    expect(s.pH).toBeLessThan(7.01);
    expect(s.aw).toBeLessThan(1);
  });
  it("each master total formed from the species returns the analysis the case declares", () => {
    for (const k of MASTERS) expect(masterTotal(s, k.id)).toBeCloseTo(ANALYSIS_NACL, 12);
  });
  it("the positive and the negative charge agree to the digits the engine prints, and the engine's residual is a rounding error", () => {
    const c = charges(s);
    expect(Math.abs(c.difference)).toBeLessThan(1e-12);
    expect(Math.abs(s.chargeResidual)).toBeLessThan(1e-12);
    expect(c.positive).toBeGreaterThan(0.049);
  });
  it("the ionic strength formed from the molalities is the engine's", () => {
    expect(ionicStrength(s)).toBeCloseTo(s.I, 9);
  });
  it("the pH formed from the activity of the hydrogen ion is the engine's", () => {
    expect(pHFromActivity(s)).toBeCloseTo(s.pH, 9);
  });
  it("the hydroxide excess is the molality of the neutral pair, by the two balances", () => {
    expect(hydroxideExcess(s)).toBeGreaterThan(0);
    expect(hydroxideExcess(s) / s.m.HClaq).toBeCloseTo(1, 6);
  });
  it("the mean coefficient of the symmetric salt is the coefficient of each ion; the activity is the coefficient times the molality", () => {
    expect(meanGamma(s.gamma.Na, s.gamma.Cl)).toBeCloseTo(s.gamma.Na, 12);
    expect(activity(s, "Na")).toBe(s.gamma.Na * s.m.Na);
    expect(activity(s, "Na")).toBeLessThan(s.m.Na);
  });
  it("the log carries the sentences the page quotes, and the species count of the run is the page's list", () => {
    const l = logSentences(NACL);
    expect(l.masters).toBe(MASTERS.length);
    expect(l.speciesCount).toBe(SPECIES.length);
    expect(l.system).toContain("electroneutrality sum z_i m_i = 0 closes the system");
    expect(l.charge).toContain("electroneutrality IMPOSED");
    expect(logSentences(null).system).toBeNull();
  });
});

describe("(c) the declarations are the case's own", () => {
  const dict = read("tutorials/props/electrolyte/composition02_nacl_dilute/system/propsDict");
  it("the operation, the analysis and the published species are the dictionary's", () => {
    expect(dict).toContain(`name ${IONIC_OP};`);
    expect(dict).toContain(`composition { NaCl ${ANALYSIS_NACL} mol/kg; }`);
    expect(dict).toContain(`diagSpecies ( ${SPECIES.map((x) => x.id).join(" ")} )`);
    expect(dict).toContain("pH solve;");
  });
  it("the charge number of each species is the one of its record", () => {
    for (const sp of SPECIES) {
      if (sp.z === 0) continue;
      const rec = read(`tutorials/props/electrolyte/composition02_nacl_dilute/constant/species/${sp.id}.dat`);
      expect(rec, sp.id).toMatch(new RegExp(`charge\\s+\\${sp.z > 0 ? "+" : "-"}${Math.abs(sp.z)};`));
    }
  });
});

describe("(d) the problems close by the identities they use", () => {
  it("ionic strength, charge closure and the third problem", () => {
    const st = solveStrength();
    expect(st.I).toBeCloseTo(0.07, 12);
    expect(st.Ireplaced).toBeCloseTo(0.03, 12);
    expect(st.ions.length).toBe(4);
    const ne = solveNeutral();
    expect(ne.missing).toBeCloseTo(0.03, 12);
    const ac = solveAcid();
    expect(ac.molality).toBeCloseTo(0.8556, 4);
    expect(ac.pHActivity).toBeGreaterThan(ac.pHConcentration);
    expect(ac.mean).toBeCloseTo(Math.sqrt(0.8 * 0.72), 12);
    expect(IONIC_PROBLEMS.map((p) => p.n)).toEqual([1, 2, 3]);
    const sol = problemSolutions();
    for (const n of [1, 2, 3]) { expect(sol[n]!.lines.length).toBeGreaterThanOrEqual(2); expect(sol[n]!.error.length).toBeGreaterThan(40); }
  });
});

describe("(e) one quantity, one value", () => {
  const h = text(draw(NACL));
  const s = solution(NACL)!;
  it("the ionic strength is printed in the opening and in the card by the same number, and the page's own sum prints it too", () => {
    expect(h.split(g6(s.I)).length - 1).toBeGreaterThanOrEqual(3);
    expect(g6(ionicStrength(s))).toBe(g6(s.I));
  });
  it("the pH is printed in the opening and in the card, and the pH of the activity prints the same", () => {
    expect(h.split(g6(s.pH)).length - 1).toBeGreaterThanOrEqual(3);
    expect(g6(pHFromActivity(s))).toBe(g6(s.pH));
  });
  it("the residual of the charge balance is printed in the table and in the engine's own sentence by the same digits", () => {
    expect(g3(s.chargeResidual)).toBe("-4.68e-15");
    expect(h.split("-4.68e-15").length - 1).toBeGreaterThanOrEqual(2);
  });
  it("the molality of the neutral pair is printed beside the hydroxide excess by the same digits", () => {
    expect(g6(hydroxideExcess(s))).toBe(g6(s.m.HClaq));
  });
});

describe("the page", () => {
  it("marks the numbers as the engine's or the page's and draws the cards", () => {
    const raw = draw(NACL);
    expect(text(raw)).toContain("computed now by Choupo");
    for (const c of ["species", "balances", "charge", "activities", "strength", "ph", "variants"]) expect(raw).toContain(`data-card="${c}"`);
  });
  it("without a run it draws dashes, not numbers", () => {
    expect(text(draw(null))).toContain("an ionic strength of — mol/kg");
  });
  it("every chapter the table of divisions names is a live tool", () => {
    for (const v of IONIC_VARIANTS) for (const c of v.chapters) expect(METHOD_TOOLS.find((m) => m.id === c)?.status, c).toBe("live");
  });
});

describe("(f) the wiring", () => {
  it("is a live tool of the sub-branch of electrolytes, with a theory label that exists, and the entry of the node", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "ionic-solutions")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(IONIC_THEORY_LABEL);
    const tree = JSON.stringify(CURRICULUM_TREE);
    expect(tree).toContain('"tool":"ionic-solutions"');
    expect(tree).not.toContain('"toWrite":"ionic-solutions"');
    expect(tree).toContain('"entry":"ionic-solutions"');
    const tex = read("docs/theoryGuide.tex");
    expect(tex).toContain(`\\label{${IONIC_THEORY_LABEL}}`);
    expect(tex).toContain("\\label{eq:ion-electroneutrality}");
  });
  it("speciation is homed here (step 1) and marked in the sour-water chapter", () => {
    expect(read("gui/src/ui/methods/ionicSolutionsLesson.ts")).toContain('id: "speciation"');
    expect(read("gui/src/ui/methods/sourWaterLesson.ts")).not.toContain('id: "speciation"');
    expect(read("gui/src/ui/methods/sourWaterLesson.ts")).toContain("{@speciation|speciation}");
    expect(IONIC_STEPS[0]!.defines!.map((d) => d.id)).toEqual(["speciation"]);
  });
});
