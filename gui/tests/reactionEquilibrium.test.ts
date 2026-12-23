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
  reactionEquilibrium -- the chapter "Reaction equilibrium" (tool id
  `reaction-equilibrium`; BACKLOG C747 P5).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: six sections, the homes it declares, no result
        number typed in the lesson, the reader addressed as no one;
    (b) the engine reading on a RECORDED RUN (fixtures/c747_reaction_equilibrium
        .json): the extent of each species is the same number, the slope of G
        along the extent is zero, the two routes of the engine meet at one K,
        G = H - T S on every row, the slope of ln K is the enthalpy;
    (c) the declarations of the page are the cases' own: coefficients, feed,
        atoms and temperatures;
    (d) the quotient's signs follow Le Chatelier on the declared mixtures;
    (e) the three problems close by the identities they use;
    (f) ONE QUANTITY, ONE VALUE: K and the quotient at 800 K are printed in the
        opening and in the tables by the same digits;
    (g) the wiring: registry entry, tree, theory label, extent not re-homed.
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
import { REACTION_THEORY_LABEL, ReactionEquilibriumTool, g6, problemSolutions, reactionBlocks } from "../src/ui/methods/ReactionEquilibriumTool.js";
import { K_LINES } from "../src/ui/methods/ReactionEquilibriumFigures.js";
import { REACTION_LIMITS, REACTION_OPENING, REACTION_PROBLEMS, REACTION_STEPS, REACTION_VARIANTS } from "../src/ui/methods/reactionEquilibriumLesson.js";
import {
  ADDITION, ATOMS, ELEMENTS, FEED_N0, K_OP, K_TEMPERATURES, NU, R_GAS, SHIFT_T, SPECIES, atomRank, directionRows, elementSums, gibbsCurve, kRows, quotientAt, rowAt,
  routesMeet, shiftFacts, slopeAt, solveDirection, solveExtent, solveTemperature, sumNu, vantHoffEstimate,
} from "../src/ui/methods/reactionEquilibriumFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_reaction_equilibrium.json"), "utf-8"));

const SHIFT = { status: "done", log: "", convergence: [], streams: [], kpis: { wgs: FX.gibbs01.kpis } } as unknown as RunResult;
const KRUN = { status: "done", log: "", convergence: [], streams: [], operationResults: [FX.shiftK] } as unknown as RunResult;

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (a: RunResult | null, b: RunResult | null): string => wrap(createElement(ReactionEquilibriumTool as never, { results: { shift: a, k: b } }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");

const SECTIONS = [
  "Species, stoichiometry and the extent",
  "The Gibbs energy along the extent",
  "The equilibrium constant from the chemical potentials",
  "The quotient and the direction of change",
  "Several reactions and the element balances",
  "Where the subject divides",
] as const;

describe("(a) the chapter as data", () => {
  it("has six sections and the problems", () => {
    expect(REACTION_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = reactionBlocks({ extent: null, potentials: null, constant: null, direction: null, atoms: null, variants: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
    expect(REACTION_OPENING.trim().endsWith("?")).toBe(false);
  });
  it("is the home of the concepts it founds (the equilibrium constant moved here by C747 M5) and not of the extent of reaction", () => {
    const ids = REACTION_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(ids).toEqual(["stoichiometric-coefficient", "reaction-gibbs-energy", "equilibrium-constant", "reaction-quotient", "le-chatelier"]);
    expect(read("gui/src/ui/methods/standardStateLesson.ts")).not.toContain('id: "equilibrium-constant"');
    expect(read("gui/src/ui/methods/standardStateLesson.ts")).toContain('id: "vant-hoff-equation"');
    expect(read("gui/src/ui/methods/reactorBalancesLesson.ts")).toContain('id: "extent-of-reaction"');
  });
  it("names no engine result in the prose", () => {
    const prose = [REACTION_OPENING, ...REACTION_STEPS.map((s) => s.body + (s.note ?? "")), ...REACTION_LIMITS.map((l) => l.body)].join(" ");
    for (const n of ["4.19", "1.43", "9.53", "0.3359", "0.1641", "36.87"]) expect(prose).not.toContain(n);
  });
  it("addresses the reader as no one", () => {
    const prose = [REACTION_OPENING, ...REACTION_STEPS.map((s) => s.body + (s.note ?? "")), ...REACTION_LIMITS.map((l) => l.body), ...REACTION_PROBLEMS.map((p) => p.statement)].join(" ");
    expect(prose).not.toMatch(/\byou(r|rs)?\b/i);
  });
});

describe("(b) the engine reading", () => {
  const s = shiftFacts(SHIFT)!;
  const rows = kRows(KRUN)!;
  it("reads the reactor and the seven rows; a missing run gives null", () => {
    expect(s).not.toBeNull();
    expect(rows.map((r) => r.T)).toEqual([...K_TEMPERATURES]);
    expect(shiftFacts(null)).toBeNull();
    expect(kRows(null)).toBeNull();
  });
  it("the four species give the same extent", () => {
    const x = SPECIES.map((sp) => s.xi[sp]);
    for (const v of x) expect(v).toBeCloseTo(x[0]!, 9);
    expect(x[0]).toBeGreaterThan(0.3);
  });
  it("the slope of G along the extent, the sum of nu_i mu_i, is zero to rounding", () => {
    expect(Math.abs(s.slope)).toBeLessThan(1e-6);
    for (const e of ELEMENTS) expect(elementSums()[e]).toBe(0);
  });
  it("the two routes of the engine meet: the quotient of the reactor equals the K of the reaction pricing", () => {
    const m = routesMeet(s, rows)!;
    expect(m.ratio).toBeCloseTo(1, 6);
    expect(m.K).toBeCloseTo(Math.exp(rowAt(rows, SHIFT_T)!.lnK), 12);
  });
  it("dG equals dH minus T dS on every row, and dG is minus R T ln K", () => {
    for (const r of rows) {
      expect(r.dGfromHS_kJ).toBeCloseTo(r.dG_kJ, 6);
      expect((-R_GAS * r.T * r.lnK) / 1000).toBeCloseTo(r.dG_kJ, 6);
    }
  });
  it("K falls with temperature (exothermic) and the slope of ln K gives the enthalpy of the run within one percent", () => {
    for (let i = 1; i < rows.length; i++) expect(rows[i]!.K).toBeLessThan(rows[i - 1]!.K);
    const est = vantHoffEstimate(rowAt(rows, 700)!, rowAt(rows, 900)!);
    expect(Math.abs(est / rowAt(rows, SHIFT_T)!.dH_kJ - 1)).toBeLessThan(0.01);
  });
});

describe("(c) the declarations are the cases' own", () => {
  const reactions = read("tutorials/props/gibbs/reactionEquilibrium01_water_gas_shift_K/constant/reactions");
  const props = read("tutorials/props/gibbs/reactionEquilibrium01_water_gas_shift_K/system/propsDict");
  const flow = read("tutorials/steady/gibbs/gibbs01_water_gas_shift/system/flowsheetDict");
  const feed = read("tutorials/steady/gibbs/gibbs01_water_gas_shift/0/feed");
  it("the coefficients are the reaction record's", () => {
    for (const sp of SPECIES) expect(reactions).toMatch(new RegExp(`component ${sp};\\s+nu\\s+${NU[sp] < 0 ? "-" : ""}${Math.abs(NU[sp])};`));
  });
  it("the atoms are the Gibbs reactor's species block", () => {
    for (const sp of SPECIES) {
      const m = flow.match(new RegExp(`name\\s+${sp};\\s+atoms\\s+\\(\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)\\s*\\)`));
      expect(m, sp).not.toBeNull();
      expect([Number(m![1]), Number(m![2]), Number(m![3])]).toEqual(ELEMENTS.map((e) => ATOMS[sp][e]));
    }
  });
  it("the feed, the temperatures and the operation are the dictionaries'", () => {
    expect(feed).toContain(`CO    ${FEED_N0.CO} kmol/h`);
    expect(feed).toContain(`water    ${FEED_N0.water} kmol/h`);
    expect(props).toContain(`name         ${K_OP};`);
    expect(props).toContain(`temperatures ( ${K_TEMPERATURES.join(" ")} );`);
    expect(flow).toContain(`T          ${SHIFT_T}.0 K;`);
  });
  it("the golden of the reaction-pricing case holds the rows the page reads", () => {
    const exp = read("tutorials/props/gibbs/reactionEquilibrium01_water_gas_shift_K/expected");
    const r = rowAt(kRows(KRUN), SHIFT_T)!;
    expect(exp).toContain(`waterGasShift_T${SHIFT_T}K_lnK ${Number(r.lnK.toPrecision(12))}`);
  });
});

describe("(d) the quotient and the direction", () => {
  const dr = directionRows(shiftFacts(SHIFT), kRows(KRUN))!;
  const by = (id: string) => dr.find((x) => x.id === id)!;
  it("the feed moves forward, the equilibrium rests, a product added turns back, a reactant added goes forward", () => {
    expect(by("feed").direction).toBe("forward");
    expect(by("feed").q).toBeNull();
    expect(by("equilibrium").direction).toBe("rest");
    expect(by("addCO2").direction).toBe("backward");
    expect(by("addCO2").slope_kJ!).toBeGreaterThan(0);
    expect(by("addCO").direction).toBe("forward");
    expect(by("addCO").slope_kJ!).toBeLessThan(0);
    expect(ADDITION.CO2).toBeGreaterThan(0);
  });
  it("the sum of the coefficients is zero and the matrix of atoms has rank three: one independent reaction", () => {
    expect(sumNu()).toBe(0);
    expect(atomRank()).toBe(3);
    expect(SPECIES.length - atomRank()).toBe(1);
  });
});

describe("(e) the problems close by the identities they use", () => {
  it("extent, direction and temperature", () => {
    const e = solveExtent();
    expect(e.K).toBeCloseTo(Math.exp(5000 / (R_GAS * 500)), 12);
    expect(e.K / (1 + e.K)).toBeCloseTo(e.xi, 12);
    expect(e.yA + e.yB).toBeCloseTo(1, 12);
    const d = solveDirection();
    expect(d.q).toBeCloseTo((1 / 9) / ((3 / 9) * (5 / 9)), 12);
    expect(d.direction).toBe("forward");
    const t = solveTemperature();
    expect(t.K2).toBeLessThan(5);
    expect(REACTION_PROBLEMS.map((p) => p.n)).toEqual([1, 2, 3]);
    const sol = problemSolutions();
    for (const n of [1, 2, 3]) { expect(sol[n]!.lines.length).toBeGreaterThanOrEqual(2); expect(sol[n]!.error.length).toBeGreaterThan(40); }
  });
});

describe("(f) one quantity, one value", () => {
  const h = text(draw(SHIFT, KRUN));
  const m = routesMeet(shiftFacts(SHIFT), kRows(KRUN))!;
  it("K at 800 K is printed in the opening, in the table and in the routes table by the same digits", () => {
    expect(h.split(g6(m.K)).length - 1).toBeGreaterThanOrEqual(3);
  });
  it("the quotient of the reactor is printed in the opening and in the routes table by the same digits", () => {
    expect(h.split(g6(m.q)).length - 1).toBeGreaterThanOrEqual(2);
  });
  it("the standard enthalpy at 800 K is printed in the table and beside the slope estimate", () => {
    expect(h.split(g6(rowAt(kRows(KRUN), SHIFT_T)!.dH_kJ)).length - 1).toBeGreaterThanOrEqual(2);
  });
});

describe("the page", () => {
  it("marks the numbers as the engine's or the page's and draws the cards", () => {
    const raw = draw(SHIFT, KRUN);
    expect(text(raw)).toContain("computed now by Choupo");
    for (const c of ["extent", "potentials", "constant", "direction", "atoms", "variants"]) expect(raw).toContain(`data-card="${c}"`);
  });
  it("without a run it draws dashes, not numbers", () => {
    expect(text(draw(null, null))).toContain("equilibrium constant of the shift reaction is —");
  });
  it("every chapter the table of divisions names is a live tool", () => {
    for (const v of REACTION_VARIANTS) for (const c of v.chapters) expect(METHOD_TOOLS.find((x) => x.id === c)?.status, c).toBe("live");
  });
});

describe("(g) the wiring", () => {
  it("is a live tool of the node of chemical equilibrium, with a theory label that exists, and the entry of the node", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "reaction-equilibrium")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(REACTION_THEORY_LABEL);
    const tree = JSON.stringify(CURRICULUM_TREE);
    expect(tree).toContain('"tool":"reaction-equilibrium"');
    expect(tree).not.toContain('"toWrite":"reaction-equilibrium"');
    expect(tree).toContain('"entry":"reaction-equilibrium"');
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${REACTION_THEORY_LABEL}}`);
  });
});

describe("(h) the figures (C1030)", () => {
  const s = shiftFacts(SHIFT)!, rows = kRows(KRUN)!, K = rowAt(rows, SHIFT_T)!.K, c = gibbsCurve(), html = draw(SHIFT, KRUN);
  it("the curve of G is lowest at the extent of the Gibbs reactor, a third route to the same point", () => {
    const i = c.reduce((m, r, j) => (r.g_kJ < c[m]!.g_kJ ? j : m), 0);
    expect(c[i - 1]!.xi).toBeLessThan(s.xi.CO); expect(c[i + 1]!.xi).toBeGreaterThan(s.xi.CO);
    expect(c[0]!.xi).toBe(0); expect(c[c.length - 1]!.xi).toBe(FEED_N0.CO);
  });
  it("its differences are the integral of R T ln(Q/K): the slope drawn is the slope of the curve", () => {
    for (let i = 10; i < 24; i++) {
      const a = c[i]!, b = c[i + 1]!, m = (a.xi + b.xi) / 2, simpson = (slopeAt(a.xi, K) + 4 * slopeAt(m, K) + slopeAt(b.xi, K)) / 6;
      expect((b.g_kJ - a.g_kJ) / (b.xi - a.xi)).toBeCloseTo(simpson, 1);
    }
    expect(quotientAt(s.xi.CO)).toBeCloseTo(s.q, 6);
    const sl = (id: string): number => Number(new RegExp(`data-slope="${id}" data-value="([^"]+)"`).exec(html)![1]);
    expect(sl("forward")).toBeLessThan(0); expect(sl("backward")).toBeGreaterThan(0);
  });
  it("the curve sags below the line of the unmixed gases everywhere inside", () => {
    const e = c[c.length - 1]!;
    for (const r of c.slice(1, -1)) expect(r.g_kJ).toBeLessThan((r.xi / e.xi) * e.g_kJ);
  });
  it("both figures are drawn, with the constant at three temperatures of the table", () => {
    for (const id of ["gibbs-along-extent", "quotient-and-constant"]) expect(html).toContain(`data-figure="${id}"`);
    for (const t of K_LINES) { expect(html).toContain(`data-k-line="${t}"`); expect(rowAt(rows, t)).not.toBeNull(); }
    expect(html).not.toContain("NaN");
    expect(draw(null, null)).not.toContain("NaN");
  });
});
