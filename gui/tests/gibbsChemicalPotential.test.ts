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
  gibbsChemicalPotential -- the chapter "Gibbs energy and chemical potential"
  (tool id `gibbs-chemical-potential`; BACKLOG C747 P2).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: seven sections, the five homes it declares, no
        result number typed in the lesson;
    (b) the engine reading, on RECORDED RUNS (fixtures/
        c747_gibbs_chemical_potential.json, the real output of the three
        cases): g and phi equal in the two phases of water (the criterion
        read on the engine), the stoichiometric sum of the page's chemical
        potentials zero for the shift (equilibrium on the engine), the equal
        activities of the pair;
    (c) the declared atoms and stoichiometry equal the case's own dictionary;
    (d) the three problems close by the identities they use;
    (e) ONE QUANTITY, ONE VALUE: the numbers of binary04 shown here are the
        ones the chapter on the number of phases shows (same reader, same
        digits); the element potentials are printed as the chapter on the
        approach to equilibrium prints them;
    (f) the wiring: registry entry, tree, theory label.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { CURRICULUM_TREE } from "../src/ui/methods/curriculumTree.js";
import {
  GIBBS_THEORY_LABEL, GibbsChemicalPotentialTool, gibbsBlocks, lambdaText, problemSolutions,
} from "../src/ui/methods/GibbsChemicalPotentialTool.js";
import {
  GIBBS_LIMITS, GIBBS_OPENING, GIBBS_PROBLEMS, GIBBS_STEPS, GIBBS_VARIANTS,
} from "../src/ui/methods/gibbsChemicalPotentialLesson.js";
import {
  PAIR_T_K, SHIFT_ATOMS, SHIFT_NU, pairFacts, pairFromRun, shiftFacts, solveMargules, solveSum, solveTransfer, waterFacts,
} from "../src/ui/methods/gibbsChemicalPotentialFacts.js";
import { HowManyPhasesView } from "../src/ui/methods/HowManyPhasesTool.js";
import { CASE_T_K } from "../src/ui/methods/HowManyPhasesTool.js";
import { phasesFromViews } from "../src/ui/methods/phaseTangent.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_gibbs_chemical_potential.json"), "utf-8"));

const WATER = { status: "done", log: "", convergence: [], streams: [], operationResults: FX.refEoS02.operationResults } as unknown as RunResult;
const SHIFT = { status: "done", log: "", convergence: [], streams: [], kpis: { [FX.gibbs01.unit]: FX.gibbs01.kpis } } as unknown as RunResult;
const csvFiles = Object.fromEntries(Object.entries(FX.binary04.views as Record<string, string>).map(([k, v]) => [`postProcessing/lle/${k}.csv`, v]));
const PAIR = { status: "done", log: "", convergence: [], streams: [], csvFiles } as unknown as RunResult;
const RUNS = { water: WATER, shift: SHIFT, pair: PAIR };

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: typeof RUNS | null): string =>
  wrap(createElement(GibbsChemicalPotentialTool as FC<{ results?: { water: RunResult | null; shift: RunResult | null; pair: RunResult | null } }>, { results: r ?? { water: null, shift: null, pair: null } }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const g4 = (v: number): string => String(Number(v.toPrecision(4)));
const g6 = (v: number): string => String(Number(v.toPrecision(6)));

const SECTIONS = [
  "A potential at fixed temperature and pressure",
  "Open systems: what a mole of a component adds",
  "Partial molar properties and the sum over components",
  "What cannot vary independently",
  "Equilibrium as the minimum of the Gibbs energy",
  "The chemical potential on a pressure scale and on a composition scale",
  "Where the subject divides",
] as const;

describe("(a) the chapter as data", () => {
  it("has seven sections, the Gibbs energy before any mixture", () => {
    expect(GIBBS_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(GIBBS_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = gibbsBlocks({ figure: null, shift: null, pair: null, duhem: null, water: null, fugacity: null, variants: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
    expect(GIBBS_OPENING.trim().endsWith("?")).toBe(false);
  });
  it("is the home of the six concepts and of nothing else (fugacity moved here by C747 M2)", () => {
    const ids = GIBBS_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(ids).toEqual(["gibbs-energy", "chemical-potential", "partial-molar-property", "gibbs-duhem", "equilibrium-criterion", "fugacity"]);
  });
  it("links the common tangent to its chapter and does not rederive it", () => {
    const step5 = GIBBS_STEPS[4]!;
    expect(step5.leadsTo?.tool).toBe("how-many-phases");
    expect(step5.body).not.toMatch(/lever rule|tangent-plane/);
  });
  it("names no engine result in the prose", () => {
    const prose = [GIBBS_OPENING, ...GIBBS_STEPS.map((s) => s.body + (s.note ?? ""))].join(" ");
    for (const n of ["-199", "0.9394", "932", "5549", "-60095", "-294758", "0.9855", "0.5958"]) expect(prose).not.toContain(n);
  });
  it("says the fugacity of a mixture component is not printed, and the datum of the potentials", () => {
    expect(GIBBS_LIMITS.find((l) => l.id === "no-mixture-fugacity")!.body).toContain("does not yet publish the fugacity");
    expect(GIBBS_LIMITS.find((l) => l.id === "element-datum")!.body).toContain("datum");
  });
});

describe("(b) the engine reading, on the recorded runs", () => {
  it("water on the saturation line: g and phi equal in the two phases, the states differ in everything else", () => {
    const w = waterFacts(WATER)!;
    expect(Math.abs(w.dg)).toBeLessThan(1e-6);
    expect(Math.abs(w.dphi)).toBeLessThan(1e-11);
    expect(w.liquid.rho / w.vapour.rho).toBeGreaterThan(100);
    expect(w.vapour.h).toBeGreaterThan(w.liquid.h);
    // g = h - T s in each phase: the difference of the two phases of h - T s is zero
    expect(w.dh - w.TdS).toBeCloseTo(0, 3);
    expect(w.fLiquid / w.fVapour).toBeCloseTo(1, 11);
  });
  it("the reacting gas: the stoichiometric sum of the page's potentials is zero at the engine's equilibrium", () => {
    const s = shiftFacts(SHIFT)!;
    expect(s.converged).toBe(true);
    expect(s.T).toBe(800);
    expect(Math.abs(s.stoichSum)).toBeLessThan(1e-6);
    expect(s.products).toBeCloseTo(s.reactants, 6);
    const mu = Object.fromEntries(s.species.map((x) => [x.species, x.mu]));
    expect(mu.CO).toBeCloseTo(s.lambda.C! + s.lambda.O!, 9);
    expect(mu.water).toBeCloseTo(2 * s.lambda.H! + s.lambda.O!, 9);
  });
  it("the liquid pair: equal activities of both components in the two liquids, to the engine's solve", () => {
    const p = pairFromRun(PAIR)!;
    expect(p.lo.x).toBeLessThan(p.hi.x);
    expect(Math.abs(p.da1)).toBeLessThan(1e-9);
    expect(Math.abs(p.da2)).toBeLessThan(1e-9);
    expect(p.dmu1).toBeCloseTo(8.314462618 * PAIR_T_K * Math.log(p.lo.a1), 9);
  });
  it("the Gibbs-Duhem terms of the engine's activity table cancel to the finite difference", () => {
    const p = pairFromRun(PAIR)!;
    expect(p.gd).not.toBeNull();
    expect(Math.abs(p.gd!.t1)).toBeGreaterThan(0.05);
    expect(Math.abs(p.gd!.sum) / (Math.abs(p.gd!.t1) + Math.abs(p.gd!.t2))).toBeLessThan(2e-3);
  });
});

describe("(c) the declared atoms and stoichiometry are the case's own", () => {
  it("the species and their atoms equal the case's flowsheetDict; the shift is CO + H2O = CO2 + H2", () => {
    const dict = read("tutorials/steady/gibbs/gibbs01_water_gas_shift/system/flowsheetDict");
    for (const [sp, a] of Object.entries(SHIFT_ATOMS)) {
      const m = new RegExp(`name\\s+${sp};\\s+atoms\\s+\\(\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)\\s*\\)`).exec(dict);
      expect(m, sp).not.toBeNull();
      expect([a.C, a.H, a.O]).toEqual([Number(m![1]), Number(m![2]), Number(m![3])]);
    }
    expect(dict).toMatch(/elements\s+\(\s*C\s+H\s+O\s*\)/);
    // the reaction conserves every element
    for (const e of ["C", "H", "O"]) {
      const net = Object.keys(SHIFT_NU).reduce((s, sp) => s + SHIFT_NU[sp]! * (SHIFT_ATOMS[sp]![e] ?? 0), 0);
      expect(net, e).toBe(0);
    }
  });
  it("the water case is the saturation pressure of refEoS01 on both branches", () => {
    const c = read("tutorials/props/thermo/refEoS02_water_saturation_phases/system/propsDict");
    expect(c).toContain("branch liquid");
    expect(c).toContain("branch vapour");
    expect(c.match(/932203\.563628 Pa/g)?.length).toBe(2);
  });
});

describe("(d) the three problems", () => {
  it("close by the identities they use", () => {
    const s = solveSum();
    expect(s.G).toBeCloseTo(-4800, 9);
    expect(s.dG).toBeCloseTo(-8, 9);
    const m = solveMargules();
    expect(m.lnG2).toBeCloseTo(0.108, 12);
    expect(m.gd).toBeCloseTo(0, 12);
    const t = solveTransfer();
    expect(t.from).toBe("beta");
    expect(t.dG).toBeCloseTo(-20, 9);
  });
  it("are drawn open: statement, folded worked solution, where it goes wrong, no multiple choice", () => {
    const h = draw(RUNS);
    expect(h.match(/data-problem="\d"/g)?.length).toBe(GIBBS_PROBLEMS.length);
    expect(h.match(/<details data-problem-solution=""/g)?.length).toBe(GIBBS_PROBLEMS.length);
    expect(h).not.toContain('type="radio"');
    const sol = problemSolutions();
    for (const p of GIBBS_PROBLEMS) {
      expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(3);
      expect(p.statement).not.toContain(sol[p.n]!.lines[sol[p.n]!.lines.length - 1]!);
    }
    expect(sol[2]!.lines.join(" ")).toContain("0.108");
    expect(sol[3]!.lines.join(" ")).toContain("-20.000 J");
  });
});

describe("(e) one quantity, one value", () => {
  const h = text(draw(RUNS));
  it("the binary04 numbers of this chapter are the ones the chapter on the number of phases shows", () => {
    const get = (v: string): string | undefined => FX.binary04.views[v];
    const d = phasesFromViews(get, CASE_T_K)!;
    expect(d.T).toBe(PAIR_T_K);
    const other = text(wrap(createElement(HowManyPhasesView, { d, log: null, busy: false, err: null, ran: true })));
    const p = pairFacts(d)!;
    for (const v of [p.lo.x, p.hi.x]) {
      expect(h, `here ${g4(v)}`).toContain(g4(v));
      expect(other, `there ${g4(v)}`).toContain(g4(v));
    }
  });
  it("the element potentials are printed as the chapter on the approach to equilibrium prints them (J/mol, one decimal)", () => {
    const s = shiftFacts(SHIFT)!;
    for (const e of ["C", "H", "O"]) expect(h).toContain(`λ_${e} ${lambdaText(s.lambda[e])}`);
    const src = read("gui/src/ui/methods/ApproachToEquilibriumTool.tsx");
    expect(src).toContain('fmt(rowBase[k] as number, 1)} J/mol');
    expect(src).toContain('k.replace("lambda_", "λ_")');
    expect(lambdaText(5549.05961227)).toBe("5549.1");
  });
  it("the opening number, the figure and the tables show the same g, and the fugacity tables repeat the same phi", () => {
    const w = waterFacts(WATER)!;
    expect(h.split(g6(w.liquid.g)).length - 1).toBeGreaterThanOrEqual(3);
    expect(h.split(g6(w.vapour.g)).length - 1).toBeGreaterThanOrEqual(3);
    expect(h.split(g4(w.liquid.T)).length - 1).toBeGreaterThanOrEqual(2);
    expect(h).toContain(g6(w.liquid.phi));
    expect(h).toContain(g6(w.vapour.phi));
  });
  it("marks the numbers as the engine's or the page's and draws the five examples", () => {
    expect(h).toContain("computed now by Choupo");
    const raw = draw(RUNS);
    for (const c of ["water", "shift", "pair", "duhem", "fugacity", "variants"]) expect(raw).toContain(`data-card="${c}"`);
  });
  it("without a run it draws dashes, not numbers", () => {
    expect(text(draw(null))).toContain("g = — J/kg");
  });
  it("every chapter the table of divisions names is a live tool, or it says none treats it", () => {
    for (const v of GIBBS_VARIANTS) {
      // C774: a case with no live chapter names the one to come by tool id (`pending`) or says none treats it.
      if (v.chapters.length === 0 && !(v.pending?.length)) expect(v.where.length, v.id).toBeGreaterThan(10);
      for (const c of v.chapters) expect(METHOD_TOOLS.find((m) => m.id === c)?.status, c).toBe("live");
    }
  });
});

describe("(f) the wiring", () => {
  it("is a live tool of the trunk of Thermodynamics, with a theory label that exists", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "gibbs-chemical-potential")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(GIBBS_THEORY_LABEL);
    expect(JSON.stringify(CURRICULUM_TREE)).toContain('"tool":"gibbs-chemical-potential"');
    expect(JSON.stringify(CURRICULUM_TREE)).not.toContain('"toWrite":"gibbs-chemical-potential"');
    const tex = read("docs/theoryGuide.tex");
    expect(tex).toContain(`\\label{${GIBBS_THEORY_LABEL}}`);
    expect(tex).toContain("\\label{eq:gcp-criterion}");
  });
});
