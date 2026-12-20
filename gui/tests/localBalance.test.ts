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
  localBalance -- the chapter "Local balances and fluxes" (tool id
  `local-balance`; BACKLOG C747 P7).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: seven sections, the seven homes it declares, no
        result number typed in the lesson;
    (b) the coefficients are the golden rows of headNumbers01 (the file the
        chapter on orders of magnitude reads), not a copy;
    (c) the engine reading on RECORDED RUNS (fixtures/c747_local_balance.json):
        the effective coefficient, the modulus and the centre concentration
        formed by the page are the engine's; the two effectivenesses agree by
        the engine's own deviation; the Prater rise formed from beta is the
        temperature field's; the surface flux and the layer are consistent;
    (d) the three problems close by the identities they use;
    (e) ONE QUANTITY, ONE VALUE: the effectiveness factors are printed in the
        opening and in the card by the same digits;
    (f) the wiring: registry entry, tree, theory label, flux laws marked in
        the chapter on dimensionless groups.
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
import { LOCAL_THEORY_LABEL, LocalBalanceTool, g4, g6, localBlocks, problemSolutions } from "../src/ui/methods/LocalBalanceTool.js";
import { LOCAL_LIMITS, LOCAL_OPENING, LOCAL_PROBLEMS, LOCAL_STEPS, LOCAL_VARIANTS } from "../src/ui/methods/localBalanceLesson.js";
import {
  centreFromModulus, coefficientRows, diffusivityRows, effectiveFromParts, layerThickness, modulusFromParts, pelletRun,
  praterRise, solveFilm, solvePellet, solveWall, surfaceConductance, surfaceFlux, temperatureRise, volumeVsFlux,
} from "../src/ui/methods/localBalanceFacts.js";
import { CASE_A, d } from "../src/ui/methods/ordersOfMagnitudeFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_local_balance.json"), "utf-8"));

const run = (k: "iso" | "thermal"): RunResult =>
  ({ status: "done", log: "", convergence: [], streams: [], operationResults: FX[k].operationResults, csvFiles: FX[k].csvFiles }) as unknown as RunResult;
const ISO = run("iso"), THERMAL = run("thermal");

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (a: RunResult | null, b: RunResult | null): string => wrap(createElement(LocalBalanceTool as never, { results: { iso: a, thermal: b } }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");

const SECTIONS = [
  "The balance on a differential volume",
  "Three flux laws with one form",
  "The three coefficients and their units",
  "A species balance in a sphere with reaction",
  "Boundary conditions and the heat balance of the same volume",
  "From the gradient at a wall to a transfer coefficient",
  "Where the subject divides",
] as const;

describe("(a) the chapter as data", () => {
  it("has seven sections and the problems", () => {
    expect(LOCAL_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(LOCAL_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = localBlocks({ coefficients: null, pellet: null, boundary: null, flux: null, variants: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
    expect(LOCAL_OPENING.trim().endsWith("?")).toBe(false);
  });
  it("is the home of the seven concepts and of nothing else", () => {
    const ids = LOCAL_STEPS.flatMap((s) => (s.defines ?? []).map((x) => x.id));
    expect(ids).toEqual(["flux", "newtons-law-of-viscosity", "fouriers-law", "ficks-law", "boundary-condition", "driving-force", "boundary-layer"]);
  });
  it("names no engine result in the prose", () => {
    const prose = [LOCAL_OPENING, ...LOCAL_STEPS.map((s) => s.body + (s.note ?? "")), ...LOCAL_LIMITS.map((l) => l.body)].join(" ");
    for (const n of ["0.6657", "0.6658", "9.68", "6.457", "3.048", "0.2899", "0.03826", "1.74e-05", "0.0263", "2.5e-05"]) expect(prose).not.toContain(n);
  });
  it("addresses the reader as no one", () => {
    const prose = [LOCAL_OPENING, ...LOCAL_STEPS.map((s) => s.body + (s.note ?? "")), ...LOCAL_LIMITS.map((l) => l.body), ...LOCAL_PROBLEMS.map((p) => p.statement)].join(" ");
    expect(prose).not.toMatch(/\byou(r|rs)?\b/i);
  });
});

describe("(b) the coefficients are the golden rows of headNumbers01", () => {
  it("each coefficient is the row of the case's expected file", () => {
    const exp = read("tutorials/props/transport/headNumbers01_water_nitrogen_20C/expected");
    const row = (name: string, key: string): number => {
      const m = new RegExp(`^diag\\s+${name}\\s+${key}\\s+(\\S+)`, "m").exec(exp);
      return Number(m![1]);
    };
    const rows = coefficientRows();
    const find = (id: string): number => rows.find((r) => r.id === id)!.value;
    expect(find("mu-water")).toBe(row("water20", "viscosity_liquid"));
    expect(find("mu-gas")).toBe(row("n2gas20", "viscosity"));
    expect(find("k-water")).toBe(row("water20", "thermal_conductivity_liquid"));
    expect(find("k-gas")).toBe(row("n2gas20", "thermal_conductivity"));
    expect(find("d-gas")).toBe(row("dgas", "diffusivity"));
    expect(find("d-liquid")).toBe(row("dliq", "D_L_inf_ethanol_in_water"));
  });
  it("the diffusivity of momentum is the viscosity over the density of the same case", () => {
    const nu = diffusivityRows().find((r) => r.id === "nu-water")!.value;
    expect(nu).toBeCloseTo(d(CASE_A, "water20", "viscosity_liquid") / d(CASE_A, "refWater20", "rho"), 15);
    expect(nu).toBeGreaterThan(9e-7);
    expect(nu).toBeLessThan(1.1e-6);
  });
  it("the three coefficients rank as the chapter says", () => {
    const find = (id: string): number => coefficientRows().find((r) => r.id === id)!.value;
    expect(find("k-water") / find("k-gas")).toBeGreaterThan(20);
    expect(find("d-gas") / find("d-liquid")).toBeGreaterThan(1e4);
  });
});

describe("(c) the engine reading", () => {
  const iso = pelletRun(ISO)!, th = pelletRun(THERMAL)!;
  it("reads both runs, and nothing without a field", () => {
    expect(iso).not.toBeNull();
    expect(th.prater).not.toBeNull();
    expect(iso.prater).toBeNull();
    expect(pelletRun(null)).toBeNull();
    expect(iso.field.rows.length).toBe(401);
  });
  it("the effective coefficient formed from the three parts is the engine's", () => {
    expect(effectiveFromParts(iso)! / iso.diag.dEff!).toBeCloseTo(1, 9);
  });
  it("the modulus formed from the radius, the rate constant and the effective coefficient is the engine's", () => {
    expect(modulusFromParts(iso)! / iso.diag.phiChar!).toBeCloseTo(1, 9);
  });
  it("the centre concentration formed from the modulus is the closed form of the engine, and the finite differences agree", () => {
    expect(centreFromModulus(iso.diag.phiChar!)).toBeCloseTo(iso.diag.cCentreClosed!, 9);
    expect(Math.abs(iso.diag.cCentre! - iso.diag.cCentreClosed!)).toBeLessThan(1e-5);
  });
  it("the two effectivenesses agree by the engine's own deviation", () => {
    expect(volumeVsFlux(iso)!).toBeCloseTo(1.78568e-5, 9);
    expect(volumeVsFlux(iso)!).toBeLessThan(1e-4);
  });
  it("the field starts at the centre, ends at the surface at one", () => {
    expect(iso.field.rows[0]!.xi).toBe(0);
    expect(iso.field.rows[iso.field.rows.length - 1]!.xi).toBe(1);
    expect(iso.field.rows[iso.field.rows.length - 1]!.u).toBeCloseTo(1, 12);
    expect(iso.field.rows[0]!.u).toBeCloseTo(iso.diag.cCentre!, 9);
  });
  it("the temperature rise of the field is the Prater rise formed from beta", () => {
    expect(temperatureRise(th)!).toBeGreaterThan(0);
    expect(praterRise(th)! / temperatureRise(th)!).toBeCloseTo(1, 4);
    expect(temperatureRise(iso)).toBeNull();
    expect(praterRise(iso)).toBeNull();
  });
  it("the surface flux, the conductance and the layer are consistent with the engine's numbers", () => {
    const J = surfaceFlux(th)!, kc = surfaceConductance(th)!, delta = layerThickness(th)!;
    expect(J / th.prater!.cSurface).toBeCloseTo(kc, 15);
    expect(delta * kc).toBeCloseTo(th.diag.dEff!, 15);
    expect(delta).toBeLessThan(th.diag.dimension!);
    expect(delta).toBeGreaterThan(0.1 * th.diag.dimension!);
    expect(th.diag.dEff!).toBeCloseTo(iso.diag.dEff!, 12);
  });
});

describe("(d) the problems close by the identities they use", () => {
  it("the film, the wall and the pellet", () => {
    const f = solveFilm();
    expect(f.flux).toBeCloseTo(f.kc * f.drive, 15);
    const w = solveWall();
    expect(w.q).toBeCloseTo(100, 9);
    expect(w.Tx).toBeCloseTo(13.75, 9);
    const p = solvePellet();
    expect(p.centre).toBeCloseTo(p.phi / Math.sinh(p.phi), 15);
    expect(p.phiBig / p.phi).toBeCloseTo(2, 12);
    expect(p.centreBig).toBeLessThan(p.centre / 5);
    expect(LOCAL_PROBLEMS.map((q) => q.n)).toEqual([1, 2, 3]);
    const sol = problemSolutions();
    for (const n of [1, 2, 3]) { expect(sol[n]!.lines.length).toBeGreaterThanOrEqual(2); expect(sol[n]!.error.length).toBeGreaterThan(40); }
  });
});

describe("(e) one quantity, one value", () => {
  const h = text(draw(ISO, THERMAL));
  const iso = pelletRun(ISO)!;
  it("the effectiveness factors are printed in the opening and in the card by the same digits", () => {
    expect(h.split(g4(iso.diag.eta)).length - 1).toBeGreaterThanOrEqual(1);
    expect(h.split(g6(iso.diag.eta)).length - 1).toBeGreaterThanOrEqual(1);
    expect(h.split(g4(iso.diag.etaFlux)).length - 1).toBeGreaterThanOrEqual(3);
  });
  it("the effective coefficient is printed by the engine's row and by the page's formation with the same digits", () => {
    expect(g6(effectiveFromParts(iso))).toBe(g6(iso.diag.dEff));
    expect(g6(modulusFromParts(iso))).toBe(g6(iso.diag.phiChar));
  });
  it("the viscosity of water is the same number in this chapter's table and in the orders-of-magnitude table", () => {
    expect(h).toContain(g4(d(CASE_A, "water20", "viscosity_liquid")));
  });
});

describe("the page", () => {
  it("marks the numbers as the engine's or the page's and draws the cards and the chart", () => {
    const raw = draw(ISO, THERMAL);
    expect(text(raw)).toContain("computed now by Choupo");
    for (const c of ["coefficients", "pellet", "boundary", "flux", "variants"]) expect(raw).toContain(`data-card="${c}"`);
    expect(raw).toContain('data-chart="field"');
  });
  it("without a run it draws dashes, not numbers", () => {
    expect(text(draw(null, null))).toContain("gives —");
  });
  it("every chapter the table of divisions names is a live tool", () => {
    for (const v of LOCAL_VARIANTS) for (const c of v.chapters) expect(METHOD_TOOLS.find((m) => m.id === c)?.status, c).toBe("live");
  });
});

describe("(f) the wiring", () => {
  it("is a live tool of the transport branch, with a theory label that exists, and the entry of the branch", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "local-balance")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(LOCAL_THEORY_LABEL);
    const tree = JSON.stringify(CURRICULUM_TREE);
    expect(tree).toContain('"tool":"local-balance"');
    expect(tree).not.toContain('"toWrite":"local-balance"');
    expect(tree).toContain('"entry":"local-balance"');
    const tex = read("docs/theoryGuide.tex");
    expect(tex).toContain(`\\label{${LOCAL_THEORY_LABEL}}`);
    expect(tex).toContain("\\label{eq:local-balance-divergence}");
  });
  it("the chapter on dimensionless groups marks the three flux laws in its first step", () => {
    const src = read("gui/src/ui/methods/dimensionlessGroupsLesson.ts");
    for (const id of ["newtons-law-of-viscosity", "fouriers-law", "ficks-law"]) expect(src).toContain(`{@${id}|`);
  });
});
