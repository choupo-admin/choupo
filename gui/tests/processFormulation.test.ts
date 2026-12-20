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
  processFormulation -- the chapter "Process formulation", the entry chapter
  of the branch "Process formulation and balances" (tool id
  `process-formulation`; BACKLOG C747 P1).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: seven sections in a handbook's order, opening on
        the boundary and the streams before any equation; the homes it
        declares; no result number typed in the lesson;
    (b) the engine reading, on a RECORDED RUN of the witness (the fixture is
        the choupoSolve result of the case, 2026-12-19) held to the case's
        own golden rows: the page's sums equal the engine's reports (mass,
        elements, energy), so a page that drifts from the reports fails;
    (c) the count: the page's N_var, N_eq and N_spec for the witness equal the
        feed numbers its two feed files carry;
    (d) the two refusals of the damaged copies are the engine's, recorded;
    (e) the three problems: solutions close by the balances they use, drawn
        open, the solution folded apart, no multiple choice;
    (f) one quantity, one value: the figure, the opening number and the
        tables show the same flows, temperatures and closure;
    (g) the wiring: registry entry, the entry of its branch, theory label.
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
  FORMULATION_BREAKS, FORMULATION_THEORY_LABEL, ProcessFormulationTool, formulationBlocks, problemSolutions,
} from "../src/ui/methods/ProcessFormulationTool.js";
import {
  FORMULATION_LIMITS, FORMULATION_OPENING, FORMULATION_PROBLEMS, FORMULATION_STEPS, FORMULATION_VARIANTS,
} from "../src/ui/methods/processFormulationLesson.js";
import {
  FORMULATION_WITNESS, countFor, formulationFacts, solveClosure, solveCount, solveMix,
} from "../src/ui/methods/processFormulationFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const CASE = `tutorials/${FORMULATION_WITNESS}`;
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_tank01_two_feeds.json"), "utf-8"));

/** The golden rows of the witness: "kind name key" -> value. */
const GOLDEN = new Map<string, number>();
for (const l of read(`${CASE}/expected`).split("\n")) {
  const m = /^(\w+)\s+(\S+)\s+(\S+)\s+([-+0-9.eE]+)/.exec(l);
  if (m) GOLDEN.set(`${m[1]} ${m[2]} ${m[3]}`, Number(m[4]));
}
const gold = (k: string): number => {
  const v = GOLDEN.get(k);
  if (v === undefined) throw new Error(`no golden row ${k}`);
  return v;
};

const RUN = {
  status: "done", log: "", convergence: [], converged: FX.converged, kpis: FX.kpis,
  componentMolarMass: FX.componentMolarMass, globalEnergyBoundary: FX.globalEnergyBoundary,
  reportFiles: FX.reportFiles,
  streams: Object.entries(FX.streams).map(([name, s]) => ({ name, role: name === "outlet" ? "product" : "feed", ...(s as object) })),
} as unknown as RunResult;

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: RunResult | null): string =>
  wrap(createElement(ProcessFormulationTool as FC<{ result?: RunResult | null }>, { result: r }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const g4 = (v: number): string => String(Number(v.toPrecision(4)));
const g6 = (v: number): string => String(Number(v.toPrecision(6)));

const SECTIONS = [
  "Boundary and streams",
  "Stream variables and the basis",
  "Balances at steady state",
  "The energy balance of the same boundary",
  "Unknowns, equations and specifications",
  "Closure of a solved problem",
  "Where the subject divides",
] as const;

describe("(a) the chapter as data", () => {
  it("has seven sections in a handbook's order, the boundary before any equation", () => {
    expect(FORMULATION_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(FORMULATION_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = formulationBlocks({ figure: null, streams: null, balances: null, energy: null, count: null, closure: null, variants: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
    expect(FORMULATION_STEPS[0]!.formula).toBeUndefined();
  });
  it("opens on the drawing, not on an equation or a method", () => {
    expect(FORMULATION_OPENING.startsWith("A process problem begins with a drawing")).toBe(true);
    expect(FORMULATION_OPENING).not.toMatch(/Newton|equilibrium curve|\\\(/);
    expect(FORMULATION_OPENING.trim().endsWith("?")).toBe(false);
  });
  it("is the home of the eight concepts the branch presupposes (degrees-of-freedom moved here by C747 M1)", () => {
    const ids = FORMULATION_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(ids).toEqual(["system-boundary", "stream-specification", "basis-of-calculation", "steady-state",
      "component-balance", "element-balance", "degrees-of-freedom", "balance-closure"]);
  });
  it("says the liquid is ideal, in the energy step and in a limit", () => {
    expect(FORMULATION_STEPS[3]!.body).toContain("ideal mixture");
    expect(FORMULATION_STEPS[3]!.body).toContain("heat of mixing");
    expect(FORMULATION_LIMITS.find((l) => l.id === "ideal-liquid")!.body).toContain("heat on mixing");
  });
  it("names no result of the engine: every digit string of the prose is a count or a statement", () => {
    const prose = [FORMULATION_OPENING, ...FORMULATION_STEPS.map((s) => s.body + (s.note ?? ""))].join(" ");
    for (const n of ["322", "156", "52.86", "2.0 kmol", "0.7"]) expect(prose).not.toContain(n);
  });
});

describe("(b) the engine reading, on the recorded run", () => {
  const f = formulationFacts(RUN)!;
  it("reads the three streams of the witness as the golden rows have them", () => {
    expect(f.a.F / 3600).toBeCloseTo(gold("stream feedA F"), 12);
    expect(f.b.T).toBeCloseTo(gold("stream feedB T"), 9);
    expect(f.out.F / 3600).toBeCloseTo(gold("stream outlet F"), 12);
    expect(f.out.T).toBeCloseTo(gold("stream outlet T"), 6);
    expect(f.nIn).toBe(gold("kpi tank n_in"));
    expect(f.H_in).toBeCloseTo(gold("boundary global H_feeds_kW"), 6);
    expect(f.H_out).toBeCloseTo(gold("boundary global H_products_kW"), 6);
    expect(f.converged).toBe(true);
  });
  it("the page's component balances equal the engine's mass report", () => {
    expect(f.massReport.length).toBe(f.components.length);
    for (const r of f.rows) {
      const rep = f.massReport.find((x) => x.component === r.component)!;
      expect(r.massIn, r.component).toBeCloseTo(rep.inKgH, 3);
      expect(r.massOut, r.component).toBeCloseTo(rep.outKgH, 3);
      expect(r.moleResidual, r.component).toBeCloseTo(0, 9);
    }
    expect(f.massReportClosurePct).toBeCloseTo(100, 3);
    expect(f.massClosurePct).toBeCloseTo(100, 6);
    expect(f.molesIn).toBeCloseTo(f.molesOut, 9);
  });
  it("the element balance is FULL and closes for every element; the energy residual is zero to 1e-9 kW", () => {
    expect(f.elementStatus).toBe("FULL");
    expect(f.elements.map((e) => e.element).sort()).toEqual(["C", "H", "O"]);
    for (const e of f.elements) expect(e.closurePct, e.element).toBeCloseTo(100, 4);
    expect(Math.abs(f.energyResidualPage!)).toBeLessThan(1e-9);
    expect(Math.abs(f.energyResidualEngine!)).toBeLessThan(1e-9);
  });
  it("the outlet temperature is not the mean of the feeds, and the page says it is the balance's", () => {
    expect(f.out.T).toBeGreaterThan(f.meanFeedT);
    expect(f.out.T - f.meanFeedT).toBeLessThan(5);
  });
});

describe("(c) the count", () => {
  it("is N_spec = S (N_c + 2): for the witness, the numbers its feed files give", () => {
    const f = formulationFacts(RUN)!;
    expect(f.count).toEqual(countFor(2, 2));
    expect(f.count.specs).toBe(f.count.feedNumbers);
    expect(f.count.specs).toBe(8);
    expect(f.count.variables - f.count.equations).toBe(f.count.specs);
    for (const [S, Nc] of [[1, 1], [2, 3], [3, 4], [5, 7]] as const) expect(countFor(S, Nc).specs).toBe(S * (Nc + 2));
  });
});

describe("(d) the two refusals of the damaged copies", () => {
  it("are the first lines of what the engine printed, recorded, exit 2", () => {
    expect(FX.refusals.noOutletFile.exit).toBe(2);
    expect(FX.refusals.noOutletFile.error).toContain("COMPLETENESS violated BEFORE the solve");
    expect(FX.refusals.noOutletFile.error).toContain("0/outlet");
    expect(FX.refusals.noTemperature.error).toContain("declares P but no T");
  });
  it("each break edits a file the case has, exactly once, and the page offers both", () => {
    const raw = (): Record<string, string> => ({
      "0/outlet": read(`${CASE}/0/outlet`), "0/feedA": read(`${CASE}/0/feedA`),
    });
    for (const b of FORMULATION_BREAKS) {
      const body = raw()[b.edit.file];
      expect(body, b.id).toBeDefined();
      if (b.edit.kind === "replace") expect(body!.split(b.edit.find).length - 1, b.id).toBe(1);
    }
    const h = draw(RUN);
    for (const b of FORMULATION_BREAKS) expect(h).toContain(`data-break="${b.id}"`);
  });
});

describe("(e) the three problems", () => {
  it("close by the balances they use", () => {
    const m = solveMix();
    expect(m.F).toBe(200);
    expect(m.x).toBeCloseTo(0.3, 12);
    expect(m.fA + m.fB).toBeCloseTo(100, 12);
    expect(m.light + 0).toBeCloseTo(m.lightA + m.lightB, 12);
    const k = solveCount();
    expect(k.count.variables).toBe(4 * 6);
    expect(k.count.specs).toBe(18);
    expect(k.proposal).toBe(19);
    const c = solveClosure();
    expect(c.closureTotal).toBeCloseTo(100, 12);
    expect(c.closureA).toBeCloseTo(112.5, 9);
    expect(c.xOutCorrect).toBeCloseTo(0.4, 12);
    expect(c.inA + c.inB).toBeCloseTo(c.inTotal, 12);
  });
  it("are drawn open, the solution apart and folded, with where it goes wrong, no multiple choice", () => {
    const raw = draw(RUN);
    expect(raw.match(/data-problem="\d"/g)?.length).toBe(FORMULATION_PROBLEMS.length);
    expect(raw.match(/<details data-problem-solution=""/g)?.length).toBe(FORMULATION_PROBLEMS.length);
    expect(raw).not.toContain('type="radio"');
    expect(text(raw)).toContain("Where it goes wrong.");
    const sol = problemSolutions();
    for (const p of FORMULATION_PROBLEMS) {
      expect(sol[p.n]!.lines.length).toBeGreaterThanOrEqual(3);
      expect(sol[p.n]!.error.length).toBeGreaterThan(30);
      expect(p.statement).not.toContain(sol[p.n]!.lines[sol[p.n]!.lines.length - 1]!);
    }
    expect(sol[1]!.lines.join(" ")).toContain("0.3000");
    expect(sol[3]!.lines.join(" ")).toContain("112.5 %");
  });
});

describe("(f) one quantity, one value", () => {
  const f = formulationFacts(RUN)!;
  const h = text(draw(RUN));
  it("the figure, the opening number and the tables show the same flows and temperatures", () => {
    for (const v of [f.a.F, f.b.F, f.out.F, f.a.T, f.b.T]) expect(h.split(g4(v)).length - 1, String(v)).toBeGreaterThanOrEqual(2);
    expect(h.split(g4(f.out.T)).length - 1).toBeGreaterThanOrEqual(3);
  });
  it("the closure shown in the opening is the engine's report, and the tables repeat it", () => {
    expect(h.split(g6(f.massReportClosurePct!)).length - 1).toBeGreaterThanOrEqual(2);
  });
  it("marks the numbers as the engine's or the page's and draws the five examples and the variants", () => {
    expect(h).toContain("computed now by Choupo");
    for (const t of ["streams", "balances", "energy", "count", "closure", "variants"]) expect(draw(RUN)).toContain(`data-card="${t}"`);
  });
  it("without a run it draws dashes, not numbers", () => {
    expect(text(draw(null))).toContain("F = — kmol/h");
  });
  it("every chapter the table of variants names is a live tool, or it says none treats it", () => {
    for (const v of FORMULATION_VARIANTS) {
      if (v.chapters.length === 0) expect(v.where.length, v.id).toBeGreaterThan(10);
      for (const c of v.chapters) expect(METHOD_TOOLS.find((m) => m.id === c)?.status, c).toBe("live");
    }
  });
});

describe("(g) the wiring", () => {
  it("is a live tool, the entry of the branch Process formulation and balances", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "process-formulation")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(FORMULATION_THEORY_LABEL);
    expect(t.origins).toEqual(["engine", "page", "assumption"]);
    expect(JSON.stringify(CURRICULUM_TREE)).toContain('"entry":"process-formulation"');
  });
  it("its Theory Guide section exists and states the count", () => {
    const tex = read("docs/theoryGuide.tex");
    expect(tex).toContain(`\\label{${FORMULATION_THEORY_LABEL}}`);
    expect(tex).toContain("\\label{eq:pf-count}");
  });
});
