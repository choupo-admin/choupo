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
  mixtureEquilibrium -- the chapter "A liquid mixture and its vapour:
  fugacity, activity and the models", the first chapter of the Liquid-mixture
  models family (tool id `mixture-equilibrium`; BACKLOG C674, review finding
  S2 of 2026-12-12).

  THE DEFECT THIS WOULD HAVE CAUGHT.  The family opened on pages that treated
  the activity models of non-electrolyte liquids and started from modified
  Raoult's law, not from the equality of fugacities, and its first paragraph
  promised mixtures it did not treat.  The chapter must start at the system,
  carry both routes (gamma-phi and phi-phi), and name the map of the family
  and what lies outside it.

  WHAT IS HELD.
    (a) the chapter as data: seven sections, the criterion first; the opening
        names the fugacity equality, both routes, the activity coefficient and
        the azeotrope;
    (b) the figures: the system, the routes with their reductions, the map
        (every model named in the family's tree);
    (c) the engine reading, on a RECORDED run (fixtures/c674_mixture_equilibrium.json,
        choupoProps, 2026-12-13): modified Raoult reproduces the engine's P and
        y from its gammas, the Gibbs-Duhem residual is a truncation error, the
        azeotrope lies between two rows, the liquid is stable;
    (d) the problems' arithmetic closes;
    (e) the page says whose each number is, draws open problems, no quiz;
    (f) the wiring: first chapter of the family and its entry, theory label,
        references, the live case builds from the shipped host.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_FAMILIES, METHOD_TOOLS, familyOf } from "../src/ui/methods/registry.js";
import {
  MIXTURE_ROUTES, MIXTURE_THEORY_LABEL, MixtureEquilibriumTool, mixtureBlocks, problemSolutions,
} from "../src/ui/methods/MixtureEquilibriumTool.js";
import {
  MIXTURE_LIMITS, MIXTURE_MAP, MIXTURE_OPENING, MIXTURE_OUTSIDE, MIXTURE_PROBLEM, MIXTURE_PROBLEMS, MIXTURE_STEPS,
} from "../src/ui/methods/mixtureEquilibriumLesson.js";
import {
  MIXTURE_CSV, MIXTURE_HOST, MIXTURE_ROWS, MIXTURE_T_K, mixtureCaseRaw, mixtureFacts, mixturePropsDict,
  solveExcess, solveMargules, solveReference, solveStability,
} from "../src/ui/methods/mixtureEquilibriumFacts.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");

/** The recorded run: the two CSVs as choupoProps wrote them (2026-12-13). */
const FIXTURE = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "fixtures", "c674_mixture_equilibrium.json"), "utf-8")) as
  { csvFiles: Record<string, string> };
const run = { status: "done", log: "", convergence: [], kpis: {}, streams: [], csvFiles: FIXTURE.csvFiles } as unknown as RunResult;
const f = mixtureFacts(run);

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: RunResult | null): string =>
  wrap(createElement(MixtureEquilibriumTool as FC<{ result?: RunResult | null }>, { result: r }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

const SECTIONS = [
  "The system and the criterion of equilibrium",
  "Two ways to write the fugacity of the liquid",
  "Low pressure: modified Raoult's law and Raoult's law",
  "The activity coefficient and the excess Gibbs energy",
  "Deviations, azeotropes and two liquids",
  "The map of the family and what lies outside it",
  "Example: ethanol and water at 343.15 K",
] as const;

describe("(a) the chapter as data", () => {
  it("has seven sections, the criterion of equilibrium first", () => {
    expect(MIXTURE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(MIXTURE_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = mixtureBlocks({ system: null, routes: null, curves: null, tables: null, map: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
  });
  it("opens on the equality of fugacities and names both routes, the activity coefficient and the azeotrope", () => {
    expect(MIXTURE_OPENING.startsWith("A liquid mixture in contact with its vapour")).toBe(true);
    for (const w of ["fugacity", "gamma-phi", "phi-phi", "modified Raoult", "Gibbs-Duhem", "azeotrope", "splits the liquid in two"])
      expect(MIXTURE_OPENING).toContain(w);
  });
  it("the first equation is the equality of fugacities; the second section writes both routes", () => {
    expect(MIXTURE_STEPS[0]!.formula).toContain("f_i^{\\mathrm{L}}(T,P,x_1,\\dots,x_N) = f_i^{\\mathrm{V}}(T,P,y_1,\\dots,y_N)");
    const k = MIXTURE_STEPS[1]!.formula!;
    expect(k).toContain("\\text{gamma-phi:}");
    expect(k).toContain("\\text{phi-phi:}");
    expect(k).toContain("\\varphi_i^{\\mathrm{sat}}");
    expect(k).toContain("\\exp");
  });
  it("modified Raoult is the third section and Gibbs-Duhem the fourth", () => {
    expect(MIXTURE_STEPS[2]!.formula).toContain("y_i\\,P = x_i\\,\\gamma_i\\,P_i^{\\mathrm{sat}}");
    expect(MIXTURE_STEPS[3]!.formula).toContain("\\mathrm{d}\\ln\\gamma_i = 0");
  });
});

describe("(b) the figures", () => {
  const raw = draw(run);
  it("draws the system and the routes, from general to Raoult", () => {
    expect(raw).toContain('data-card="mixture-system"');
    expect(MIXTURE_ROUTES.map((r) => r.id)).toEqual(["phi-phi", "gamma-phi", "modified-raoult", "raoult"]);
    for (const r of MIXTURE_ROUTES) expect(raw).toContain(`data-route="${r.id}"`);
  });
  it("the map names the models of the family and what lies outside it", () => {
    expect(MIXTURE_MAP.map((m) => m.id)).toEqual(["wilson-nrtl-uniquac", "unifac", "cosmo-sac", "pc-saft"]);
    expect(MIXTURE_MAP.find((m) => m.id === "pc-saft")!.frame).toBe("phi-phi");
    expect(MIXTURE_OUTSIDE.map((o) => o.id)).toEqual(["electrolytes", "dissolved-gases"]);
    for (const m of MIXTURE_MAP) expect(raw).toContain(`data-model="${m.id}"`);
    for (const o of MIXTURE_OUTSIDE) expect(raw).toContain(`data-outside="${o.id}"`);
  });
  it("every model of the map is a chapter of the family it opens", () => {
    const names = METHOD_FAMILIES.find((x) => x.id === "mixtures")!.steps.map((s) => s.tool);
    for (const t of ["four-ways-mixture", "local-composition", "unifac-theory", "cosmo-sac-theory", "database-to-parameters", "fitted-model-limits"])
      expect(names).toContain(t);
  });
});

describe("(c) the engine reading, on the recorded run", () => {
  it("is a pair of scans: forty-one rows each at 343.15 K, ethanol 0 to 1", () => {
    expect(MIXTURE_ROWS).toBe(41);
    expect(MIXTURE_T_K).toBe(343.15);
    expect(f.real!.x.length).toBe(41);
    expect(f.ideal!.x.length).toBe(41);
    expect(f.real!.x[0]).toBe(0);
    expect(f.real!.x[40]).toBe(1);
  });
  it("the ideal run has gamma one, the NRTL run a positive deviation, and the pure ends give gamma one", () => {
    for (const g of [...f.ideal!.g1, ...f.ideal!.g2]) expect(g).toBe(1);
    expect(f.real!.g1[40]).toBeCloseTo(1, 12);
    expect(f.real!.g2[0]).toBeCloseTo(1, 12);
    for (let i = 0; i < 41; ++i) { expect(f.real!.g1[i]!).toBeGreaterThanOrEqual(1 - 1e-12); expect(f.real!.g2[i]!).toBeGreaterThanOrEqual(1 - 1e-12); }
    expect(f.real!.g1[0]!).toBeCloseTo(4.49141573, 6);          // ln gamma_inf of ethanol in water
    expect(f.real!.g2[40]!).toBeCloseTo(2.6667157, 6);
    expect(f.minGE!).toBeGreaterThanOrEqual(0);
    expect(f.maxGE!).toBeGreaterThan(0.25);
  });
  it("Raoult: the ideal run is the straight line between the two vapour pressures", () => {
    expect(f.Psat1!).toBeCloseTo(72217.58, 1);
    expect(f.Psat2!).toBeCloseTo(31202.2, 1);
    expect(f.maxRelGapIdeal).toBeLessThan(1e-7);
    for (let i = 0; i < 41; ++i) expect(f.real!.P[i]!).toBeGreaterThanOrEqual(f.ideal!.P[i]! * (1 - 1e-12));
  });
  it("modified Raoult reproduces the engine's bubble pressure and vapour composition from its gammas", () => {
    expect(f.maxRelGapP).toBeLessThan(1e-7);
    expect(f.maxGapY).toBeLessThan(1e-7);
  });
  it("the Gibbs-Duhem residual is a truncation error: far under the terms it balances, and it falls with the step", () => {
    expect(f.maxGd).toBeLessThan(0.01 * f.maxGdTerm);
    expect(f.maxGd).toBeGreaterThan(0);
    //  doubling the step (every second row) must raise the residual: it is the step's, not the engine's
    const R = f.real!, l1 = R.g1.map(Math.log), l2 = R.g2.map(Math.log);
    let wide = 0;
    for (let i = 2; i + 2 < 41; ++i) {
      const h = R.x[i + 2]! - R.x[i - 2]!;
      wide = Math.max(wide, Math.abs(R.x[i]! * (l1[i + 2]! - l1[i - 2]!) / h + (1 - R.x[i]!) * (l2[i + 2]! - l2[i - 2]!) / h));
    }
    expect(wide).toBeGreaterThan(2 * f.maxGd);
  });
  it("the azeotrope is a pressure maximum above pure ethanol, bracketed by two rows, and the liquid is one stable phase", () => {
    const a = f.azeo!;
    expect(a.xLo).toBeCloseTo(0.875, 12);
    expect(a.xHi).toBeCloseTo(0.9, 12);
    expect(a.x).toBeGreaterThan(a.xLo);
    expect(a.x).toBeLessThan(a.xHi);
    expect(f.real!.P[f.iPmax!]!).toBeGreaterThan(f.Psat1!);
    expect(f.real!.x[f.iPmax!]!).toBeCloseTo(0.9, 12);
    expect(f.minCurv!.c).toBeGreaterThan(1);
    for (const r of f.curv) expect(r.c).toBeGreaterThan(0);
  });
  it("the stability curvature of a symmetric G^E check: 1/(x1 x2) - 2A reproduces the page's rule", () => {
    expect(solveStability().a.cHalf).toBeCloseTo(4 - 2 * MIXTURE_PROBLEM.A4a, 12);
  });
  it("no run, no numbers", () => {
    const e = mixtureFacts(null);
    expect([e.real, e.ideal, e.Psat1, e.azeo, e.minCurv]).toEqual([null, null, null, null, null]);
  });
});

describe("(d) the page's arithmetic on problems", () => {
  it("problem 1: the partial pressures add to P, the azeotrope satisfies gamma1 P1 = gamma2 P2", () => {
    const m = solveMargules(), B = MIXTURE_PROBLEM;
    expect(m.p1 + m.p2).toBeCloseTo(m.P, 12);
    expect(m.y1).toBeCloseTo(m.p1 / m.P, 12);
    expect(m.P).toBeGreaterThan(m.ideal);
    expect(m.azeotropic).toBe(true);
    expect(m.PAz).toBeCloseTo(m.PAz2, 9);
    expect(m.PAz).toBeGreaterThan(Math.max(B.P1, B.P2));
    expect(m.xAz).toBeCloseTo(0.7534, 3);
  });
  it("problem 2: the sum of x ln gamma is G^E/RT, the Gibbs-Duhem sum is zero, the infinite dilution is B", () => {
    const e = solveExcess();
    expect(e.check).toBeCloseTo(e.GE, 12);
    expect(e.gd).toBeCloseTo(0, 12);
    expect(e.lInf).toBe(MIXTURE_PROBLEM.B);
  });
  it("problem 3: the factors multiply to the ratio of the two equilibrium ratios", () => {
    const r = solveReference(), B = MIXTURE_PROBLEM;
    expect(r.K / r.Kmr).toBeCloseTo(B.phiSat * r.poy / B.phiV, 12);
    expect(r.poy).toBeCloseTo(1.0305, 4);
    expect(r.fPhiV).toBeGreaterThan(r.poy);
  });
  it("problem 4: A = 2.5 is unstable at one half with spinodals at 0.2764 and 0.7236; A = 1.8 is stable", () => {
    const s = solveStability();
    expect(s.a.stable).toBe(false);
    expect(s.a.xs![0]).toBeCloseTo(0.2764, 4);
    expect(s.a.xs![1]).toBeCloseTo(0.7236, 4);
    expect(s.a.xs![0]! * (1 - s.a.xs![0]!)).toBeCloseTo(1 / (2 * MIXTURE_PROBLEM.A4a), 12);
    expect(s.b.stable).toBe(true);
    expect(s.b.xs).toBeNull();
  });
  it("the worked solutions carry the numbers of the statements", () => {
    const sol = problemSolutions();
    expect(sol[1]!.lines.join(" ")).toContain("0.7534");
    expect(sol[4]!.lines.join(" ")).toContain("0.2764");
    for (const p of MIXTURE_PROBLEMS) expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(3);
  });
});

describe("(e) the page", () => {
  const raw = draw(run);
  const h = text(raw);
  it("draws the engine tables with their numbers and says whose each number is", () => {
    expect(h).toContain("Table 1. Activity coefficients, excess Gibbs energy and bubble pressure (engine run)");
    expect(h).toContain("Table 2. Two checks of the chapter's equations on the engine's numbers");
    expect(h).toContain("Table 3. The azeotrope and the stability of the liquid");
    expect(h).toContain("computed now by Choupo");
    expect(h).toContain("4.491");
    expect(raw.match(/data-row="\d+"/g)?.length).toBe(11);
    expect(raw).toContain("data-azeo-read");
    expect(raw).toContain('data-check="gibbs-duhem"');
  });
  it("without a run it draws dashes and defers the readings", () => {
    const e = text(draw(null));
    expect(e).toContain("The curves are drawn when the engine run has ended.");
    expect(e).toContain("The azeotrope and the curvature are read when the engine run has ended.");
  });
  it("draws four open problems, the solution apart from the statement, and no multiple choice", () => {
    expect(raw.match(/data-problem="\d"/g)?.length).toBe(MIXTURE_PROBLEMS.length);
    expect(raw.match(/<details data-problem-solution=""/g)?.length).toBe(MIXTURE_PROBLEMS.length);
    expect(raw).not.toContain('type="radio"');
    expect(MIXTURE_PROBLEMS.length).toBeGreaterThanOrEqual(2);
    expect(MIXTURE_PROBLEMS.length).toBeLessThanOrEqual(4);
  });
  it("ends with Limits and sources, and cites the primaries", () => {
    expect(h).toContain("Limits and sources");
    for (const w of ["Lewis", "Molecular Thermodynamics of Fluid-Phase Equilibria", "Renon", "Abrams", "Wilson"]) expect(h).toContain(w);
    expect(MIXTURE_LIMITS.length).toBeGreaterThanOrEqual(4);
  });
});

describe("(f) the wiring", () => {
  it("is a live tool, the first chapter and the entry of Liquid-mixture models, before Models", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "mixture-equilibrium")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(MIXTURE_THEORY_LABEL);
    const fam = METHOD_FAMILIES.find((x) => x.id === "mixtures")!;
    expect(fam.steps[0]!.tool).toBe("mixture-equilibrium");
    expect(fam.steps[1]!.tool).toBe("four-ways-mixture");
    expect(familyOf("mixture-equilibrium")?.id).toBe("mixtures");
    expect(t.discipline).toBe(METHOD_TOOLS.find((m) => m.id === "four-ways-mixture")!.discipline);
  });
  it("its Theory Guide section exists", () => {
    expect(read("docs/theoryGuide.tex")).toContain(`\\label{${MIXTURE_THEORY_LABEL}}`);
  });
  it("the live case is the shipped host with only its propsDict replaced, and asks the two scans of the fixture", () => {
    const dict = mixturePropsDict();
    for (const n of Object.values(MIXTURE_CSV)) { expect(dict).toContain(n); expect(FIXTURE.csvFiles[n]).toBeDefined(); }
    expect(dict).toContain("P_bubble y_eqT_ethanol gamma_ethanol gamma_water");
    expect(dict).toContain(`T ${MIXTURE_T_K} K`);
    const raw = mixtureCaseRaw();
    expect(raw["system/propsDict"]).toBe(dict);
    expect(raw["constant/thermoPhysPropDict"]).toBe(read(`tutorials/${MIXTURE_HOST}/constant/thermoPhysPropDict`));
  });
});
