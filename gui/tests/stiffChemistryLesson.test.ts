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
  stiffChemistryLesson -- "Why is chemistry stiff, and how do solvers go fast?",
  held to what it claims about itself:

    * every file:line the page names is read back against the tree, every case
      and Theory Guide label exists;
    * the page's arithmetic is the arithmetic (RK4's limit 2.785, the Hermite
      defect scale) and the numbers it types equal the recorded documents;
    * the recorded counts agree with each other (steps against tolerance);
    * the chapter draws one live run (the ignition vessel under a chosen
      integrator) and marks every table that is a recorded run; the counters of
      the live run are read from the engine's own log lines, whose wording is
      held to the source; its dense-output status equals the source (the key
      `denseOutput` is in the engine iff DENSE_OUTPUT_LANDED);
    * the problems' answers are recomputed here, and no text of the chapter
      addresses the reader;
    * it is registered with a live Theory Guide destination, draws its
      references, and prints no NaN and no "undefined".

  WHAT THIS CANNOT PROVE: that the recorded runs would be reproduced on another
  machine to the last digit; the instruction counts are exact, the seconds
  are not.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { existsSync, readFileSync } from "node:fs";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  CALC_WINDOW, IGNITION_DELTA_T, IGNITION_WITNESS, INTEGRATORS, NOX03_ROWS, NOX03_SPARSE_MULTIPLY_ADDS, RECORDED, SC_OPENING,
  SC_QUIZ, SC_STEP_IDS, denseLuMultiplyAdds, integratorOverrides, readIntegration, rk4StableStep, rk4StepsPerInterval,
  stepCountRatio,
  CITATIONS, COUNT_ROWS, DENSE_OUTPUT_LANDED, IGNITION_ROWS, JACOBIAN_ROWS, JOURNEY_ROWS,
  DENSE_ROWS, VESSEL_ACCURACY_NOTE, VESSEL_ROWS, SC_CASES, SC_LABELS, SC_LIMITS, SC_STEPS,
  calc, hermiteDefect, implicitEulerAmplification, rk4Amplification, rk4StabilityLimit,
} from "../src/ui/methods/stiffChemistryLesson.js";
import { StiffChemistryTool } from "../src/ui/methods/StiffChemistryTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { applyWordOverride } from "../src/case/methodRun.js";

const ROOT = new URL("../../", import.meta.url);
const text = (rel: string): string => readFileSync(new URL(rel, ROOT), "utf-8");
const lines = (rel: string): string[] => text(rel).split("\n");
const words = (s: string): number => s.trim().split(/\s+/).filter(Boolean).length;

describe("stiff-chemistry: the arithmetic of the page", () => {
  it("RK4 is stable up to 2.785 and not beyond", () => {
    const L = rk4StabilityLimit();
    expect(L).toBeCloseTo(2.7853, 3);
    expect(Math.abs(rk4Amplification(-(L - 0.01)))).toBeLessThan(1);
    expect(Math.abs(rk4Amplification(-(L + 0.01)))).toBeGreaterThan(1);
  });
  it("an implicit Euler step damps every decaying mode", () => {
    for (const z of [1e-3, 1, 1e3, 1e9]) {
      const a = Math.abs(implicitEulerAmplification(-z));
      expect(a).toBeLessThan(1);
    }
  });
  it("the Hermite defect scale reproduces the written 1.6e-4 for 1e4 /s and 5e-5 s", () => {
    expect(hermiteDefect(1e4 * 5e-5)).toBeCloseTo(1.6e-4, 5);
  });
  it("the calculator at the radical corner says RK4 blows up and needs millions of steps", () => {
    const r = calc(1e9, 1e-8, 3e-3);
    expect(r.rk4Stable).toBe(false);
    expect(r.rk4Steps).toBeGreaterThan(1e6);
    expect(calc(1e3, 1e-6, 3e-3).rk4Stable).toBe(true);
  });
});

describe("stiff-chemistry: what the page says about Choupo is true", () => {
  it("every file:line it names is in the tree and says what it is cited for", () => {
    expect(CITATIONS.length).toBeGreaterThanOrEqual(25);
    for (const c of CITATIONS) {
      const at = lines(c.file)[c.line - 1] ?? "";
      expect(at, `${c.file}:${c.line} should contain "${c.contains}"`).toContain(c.contains);
    }
  });
  it("every case it names exists", () => {
    for (const d of SC_CASES) expect(existsSync(new URL(`${d}/system/controlDict`, ROOT)), d).toBe(true);
  });
  it("the two deliberate failures are declared expected failures, and the other cases are not", () => {
    for (const c of ["ignition01_h2o2_rk4", "ignition01_h2o2_eulersi"])
      expect(existsSync(new URL(`tutorials/batch/combustion/${c}/.expect-nonconvergence`, ROOT)), c).toBe(true);
    expect(existsSync(new URL("tutorials/batch/combustion/ignition01_h2o2_seulex/.expect-nonconvergence", ROOT))).toBe(false);
  });
  it("every Theory Guide label it names is defined", () => {
    const tex = text("docs/theoryGuide.tex");
    for (const l of SC_LABELS) expect(tex, l).toContain(`\\label{${l}}`);
  });
  it("T_final 3037 K is the seulex golden, and the integrators registered are the four the page names", () => {
    expect(text("tutorials/batch/combustion/ignition01_h2o2_seulex/expected")).toMatch(/T_final\s+3037\.0/);
    for (const r of IGNITION_ROWS.filter((x) => x.tFinal !== "none")) expect(r.tFinal).toBe("3037 K");
    const reg = text("src/solver/ODE/ODEIntegrator.cpp");
    for (const n of ["RK4", "EulerSI", "Rosenbrock23", "Rodas4", "seulex"])
      expect(reg, n).toContain(`registerType("${n}"`);
  });
  it("the Jacobian is on by default where every law has a derivative, and its audit is in the engine", () => {
    expect(JACOBIAN_ROWS.map((j) => j.id)).toEqual(["fd", "analytic", "openfoam"]);
    expect(text("src/unitOperations/batch/BatchReactor.cpp")).toContain("jacobianAnalytic_ = allAnalytic;");
    expect(existsSync(new URL("bin/curate/check_kinetics_jacobian.py", ROOT))).toBe(true);
  });
  it("the dense-output status on the page equals the source", () => {
    const main = text("src/applications/choupoBatch/main.cpp");
    expect(main.includes("denseOutput"), "DENSE_OUTPUT_LANDED must follow the key in the engine").toBe(DENSE_OUTPUT_LANDED);
  });
  it("the per-vessel table equals the fair-timing record, and the accuracy note carries its atol", () => {
    const d = text("docs/reviews/2026-11-22-fair-timing/README.md");
    for (const r of VESSEL_ROWS) {
      const row = new RegExp(`\\| ${r.integrator} \\| ${r.rtol} \\| [\\d.]+ \\(${r.coupled.replace("x", "x")}\\) \\| [\\d.]+ \\(${r.one}\\) \\| [\\d.]+ \\(${r.two}\\) \\| [\\d.]+ \\(${r.four}\\)`);
      expect(d, r.id).toMatch(row);
    }
    expect(VESSEL_ACCURACY_NOTE).toContain("1e-19");
    expect(SC_LIMITS.some((l) => /Accuracy at equal tolerance/.test(l.title))).toBe(true);
    expect(JOURNEY_ROWS[0]!.lesson).toMatch(/first timing, whose table was not kept/);
  });
  it("the dense-output numbers are the recorded ones and the moved-rows list is in the tree", () => {
    expect(DENSE_OUTPUT_LANDED).toBe(true);
    expect(DENSE_ROWS.map((r) => [r.id, r.before, r.after])).toEqual([
      ["seulex", "4.0e-2", "6.8e-5"], ["rodas4", "1.9e-4", "6.1e-5"],
      ["rosenbrock23", "level", "level (the step end dominates)"]]);
    expect(existsSync(new URL("docs/reviews/2026-11-22-dense-output/moved_rows.tsv", ROOT))).toBe(true);
    const tex = text("docs/theoryGuide.tex");
    expect(tex).toContain("CONTRO");
    expect(tex).toContain("ntrp23s");
    expect(tex).toContain("denseOutput hermite");
    expect(tex).not.toContain("so the interpolated rows carry no more error than the step that contains them");
  });
});

describe("stiff-chemistry: the recorded counts agree with each other", () => {
  const get = (id: string) => COUNT_ROWS.find((r) => r.id === id)!;
  it("Rodas4's step count grows about as the tolerance to the power -1/4; seulex's barely moves", () => {
    const r = (a: string, b: string) => Number(get(b).accepted) / Number(get(a).accepted);
    expect(r("r4-8", "r4-10")).toBeGreaterThan(3.5);
    expect(r("r4-6", "r4-8")).toBeGreaterThan(2.5);
    expect(r("sx-6", "sx-10")).toBeLessThan(1.5);
  });
  it("a factorisation costs more steps in seulex than in Rodas4 and the Jacobians follow the steps", () => {
    expect(Number(get("sx-8").factors)).toBeGreaterThan(Number(get("sx-8").jacobians));
    expect(Number(get("r4-8").factors)).toBeGreaterThanOrEqual(Number(get("r4-8").accepted));
  });
  it("the page's reading of the table is the table: 25 times worse at the loose step end", () => {
    expect(1.9e-2 / 6.5e-5).toBeGreaterThan(25);
    expect(get("sx-6").stepEnd).toBe("1.9e-2");
    expect(get("r4-6").stepEnd).toBe("6.5e-5");
    expect(get("r4-10").cpu).toBe("1.196 s");
    expect(get("sx-10").cpu).toBe("0.268 s");
    expect(1.196 / 0.268).toBeGreaterThan(4.4);
  });
  it("the Hermite grid defect is the recorded one and an interior 1e5 amplification", () => {
    const d = text("docs/reviews/2026-11-22-densesparse/README.md");
    expect(d).toContain("7.67e-3");
    expect(d).toContain("4.0e-2");
    expect(1e-12 * 1e5).toBeCloseTo(1e-7, 12);
  });
});

describe("stiff-chemistry: the registry and the references", () => {
  const tool = METHOD_TOOLS.find((m) => m.id === "stiff-chemistry");
  it("is a live notes page on the numerics shelf with a real Theory Guide label", () => {
    expect(tool).toBeTruthy();
    expect(tool!.kind).toBe("notes");
    expect(tool!.status).toBe("live");
    expect(tool!.discipline).toBe("Flowsheeting & numerics");
    expect(SC_LABELS).toContain(tool!.theory);
    expect(tool!.origins).toEqual(["engine", "page", "assumption"]);
  });
  it("its blurb is twelve words or fewer", () => {
    expect(words(tool!.blurb)).toBeLessThanOrEqual(12);
  });
  it("its reference list covers the sources the page names", () => {
    const refs = JSON.parse(text("gui/src/ui/methods/lessonReferences.json")).lessons["stiff-chemistry"];
    const t = refs.references.map((r: { text: string }) => r.text).join("\n");
    for (const needle of ["Hairer", "SUNDIALS", "approximate minimum degree", "Miller", "Cantera", "Weller"])
      expect(t, needle).toContain(needle);
    for (const r of refs.references) expect(r.verified.date).toBe("2026-11-22");
  });
  //  Closed programs are NOT named here: bin/curate/check_doctrine.py has the one list and
  //  already scans gui/src and gui/tests.
});

describe("stiff-chemistry: the text budget", () => {
  it("each step keeps at most 140 words in its body and 45 in its note", () => {
    for (const s of SC_STEPS) {
      expect(words(s.body), `step ${s.n} body`).toBeLessThanOrEqual(140);
      if (s.note) expect(words(s.note), `step ${s.n} note`).toBeLessThanOrEqual(45);
    }
    expect(SC_STEPS.length).toBe(8);
    expect(SC_LIMITS.length).toBeGreaterThanOrEqual(3);
    expect(words(SC_OPENING)).toBeLessThanOrEqual(190);
  });
});

describe("stiff-chemistry: the live run and its counters", () => {
  const rosen = [
    "  [ODE] Rodas4 (L-stable, linearly-implicit, order 4(3))",
    "        steps: 3 accepted, 1 rejected",
    "        |lambda|_max ~ 2.5e+08 1/s   explicit-stable step ~ 1.12e-08 s",
    "  [ODE] Rodas4 (L-stable, linearly-implicit, order 4(3))",
    "        steps: 5 accepted, 0 rejected",
    "        |lambda|_max ~ 4e+08 1/s   explicit-stable step ~ 7e-09 s",
  ].join("\n");
  const seu = [
    "  [ODE] seulex (extrapolated linearly-implicit Euler, order 6 at most this interval)",
    "        steps: 2 accepted, 0 rejected;  Jacobians 2, factorisations 9, right-hand sides 40",
    "        |lambda|_max ~ 1e+08 1/s   explicit-stable step ~ 2.8e-08 s;  mean order 4,  theta max 0.1",
    "  [jacobian] batchReactor 'bomb': analytic Jacobian #1 AUDITED at t = 1.0000e-06 s (T = 1100 K): worst column d(n_H)/d(n_O) 3.200e-09 of the column's scale from the finite difference (tolerance 1e-05)",
    "  [jacobian] batchReactor 'bomb': analytic Jacobian #2 AUDITED at t = 2.0000e-06 s (T = 1101 K): worst column d(T)/d(n_H) 1.500e-08 of the column's scale from the finite difference (tolerance 1e-05)",
  ].join("\n");
  it("sums the steps, keeps the largest |lambda|, and reads seulex's own counters and the audits", () => {
    const a = readIntegration(rosen);
    expect([a.intervals, a.accepted, a.rejected, a.lambdaMax, a.jacobians]).toEqual([2, 8, 1, 4e8, null]);
    const b = readIntegration(seu);
    expect([b.accepted, b.jacobians, b.factorisations, b.rhs, b.lambdaMax]).toEqual([2, 2, 9, 40, 1e8]);
    expect([b.audits, b.auditWorst]).toEqual([2, 1.5e-8]);
    expect(readIntegration("")).toMatchObject({ intervals: 0, lambdaMax: null, auditWorst: null });
  });
  it("the wording the reader looks for is the wording the engine prints", () => {
    const rb = text("src/solver/ODE/Rosenbrock23.cpp"), sx = text("src/solver/ODE/Seulex.cpp");
    for (const f of [rb, sx]) {
      expect(f).toContain('"        |lambda|_max ~ "');
      expect(f).toContain('" accepted, "');
    }
    expect(sx).toContain('" rejected;  Jacobians "');
    expect(sx).toContain('", factorisations "');
    expect(sx).toContain('", right-hand sides "');
    expect(text("src/unitOperations/batch/BatchReactor.cpp")).toContain("of the column's scale from the finite difference");
    expect(text("src/unitOperations/batch/BatchReactor.cpp")).toContain("AUDITED at t = ");
  });
  it("the integrator override finds exactly one line of the witness's flowsheetDict, and changes only it", () => {
    const rel = "tutorials/batch/combustion/ignition01_h2o2/system/flowsheetDict";
    expect(IGNITION_WITNESS).toBe("batch/combustion/ignition01_h2o2");
    for (const n of INTEGRATORS) {
      const o = integratorOverrides(n)[0] as { file: string; key: string; word: string };
      expect(o.file).toBe("system/flowsheetDict");
      const out = applyWordOverride(text(rel), o);
      expect(out.split("\n").filter((l) => l.trim().startsWith(`integrator  ${n};`) || l.trim().startsWith(`integrator ${n};`)).length).toBe(1);
      expect(out.length - text(rel).length).toBe(n.length - "Rosenbrock23".length);
    }
    expect(text("tutorials/batch/combustion/ignition01_h2o2/system/controlDict")).toMatch(/deltaT\s+1\.0e-6;/);
    expect(IGNITION_DELTA_T).toBe(1e-6);
  });
  it("the RK4 lines of the live table are the derived limit applied to the printed bound", () => {
    expect(rk4StableStep(4e8)).toBeCloseTo(2.7853 / 4e8, 12);
    expect(rk4StepsPerInterval(4e8, 1e-6)).toBe(Math.ceil(1e-6 / (2.7853 / 4e8)));
    expect(rk4StepsPerInterval(1e9, 1e-6)).toBeGreaterThan(300);
  });
  it("every recorded table names its case and a record", () => {
    for (const r of Object.values(RECORDED)) { expect(r.case).toMatch(/^batch\/combustion\//); expect(r.commit.length).toBeGreaterThan(8); }
    expect(existsSync(new URL(`tutorials/${RECORDED.nox03Sparse.case}/system/controlDict`, ROOT))).toBe(true);
    expect(existsSync(new URL(`tutorials/${RECORDED.nox02Fair.case}/system/controlDict`, ROOT))).toBe(true);
  });
});

describe("stiff-chemistry: the problems' answers are the arithmetic", () => {
  const q = (id: string) => SC_QUIZ.find((x) => x.id === id)!;
  const right = (id: string) => q(id).options[q(id).correct]!;
  it("keeps the seven ids and varies the position of the correct option", () => {
    expect(SC_QUIZ.map((x) => x.id)).toEqual(["rk4-limit", "jacobian-wrong", "sparse-gain", "step-counts", "like-with-like", "vessel-steps", "dense-output"]);
    expect(new Set(SC_QUIZ.map((x) => x.correct)).size).toBeGreaterThanOrEqual(3);
  });
  it("each answer is recomputed", () => {
    expect(rk4StableStep(4e8)).toBeCloseTo(6.96e-9, 11);
    expect(right("rk4-limit")).toBe("7.0e-9 s");
    expect(CALC_WINDOW / rk4StableStep(4e8)).toBeCloseTo(4.3e5, -4);
    expect(8724 / 117).toBeCloseTo(74.6, 1);
    expect(right("jacobian-wrong")).toBe("75");
    expect(denseLuMultiplyAdds(NOX03_ROWS)).toBeCloseTo(46869.33, 1);
    expect(denseLuMultiplyAdds(NOX03_ROWS) / NOX03_SPARSE_MULTIPLY_ADDS).toBeCloseTo(1.23, 2);
    expect(right("sparse-gain")).toBe("1.23");
    expect(stepCountRatio(100, 4)).toBeCloseTo(3.16, 2);
    expect(3568 / 728).toBeCloseTo(4.9, 1);
    expect(right("step-counts")).toBe("3.2 and 4.9");
    expect(0.212 - 0.103).toBeCloseTo(0.109, 3);
    expect(0.251 - 0.046).toBeCloseTo(0.205, 3);
    expect(right("like-with-like")).toBe("0.109 s");
    expect(3.3 / 1.1).toBeCloseTo(3.0, 5);
    expect(5.8 / 3.2).toBeCloseTo(1.8, 1);
    expect(right("vessel-steps")).toBe("3.0");
    expect(hermiteDefect(1)).toBeCloseTo(2.6e-3, 4);
    expect(hermiteDefect(0.5)).toBeCloseTo(1.6e-4, 5);
    expect(right("dense-output")).toBe("2.6e-3");
  });
  it("the Robertson, sparse and counts numbers the problems quote are in the recorded documents", () => {
    const sx = text("docs/reviews/2026-11-22-seulex/README.md");
    expect(sx).toMatch(/8724/);
    expect(sx).toMatch(/\b117\b/);
    expect(get("r4-8").accepted).toBe("728");
    expect(get("r4-10").accepted).toBe("3568");
    expect(text("docs/reviews/2026-11-22-fair-timing/README.md")).toContain("| nox03 | seulex | 1e-8 | 0.103 | 0.046 | 2.25 | 0.212 | 0.251 | 0.84");
  });
  function get(id: string) { return COUNT_ROWS.find((r) => r.id === id)!; }
});

describe("stiff-chemistry: tone", () => {
  const strings = (): string[] => {
    const out: string[] = [SC_OPENING];
    for (const s of SC_STEPS) {
      out.push(s.title, s.body, s.note ?? "");
      for (const w of s.where ?? []) out.push(w.means);
      for (const d of s.derivation ?? []) out.push(d.step);
    }
    for (const l of SC_LIMITS) out.push(l.title, l.body);
    for (const x of SC_QUIZ) out.push(x.q, x.feedback, ...x.options);
    for (const j of JOURNEY_ROWS) out.push(j.lesson);
    for (const j of JACOBIAN_ROWS) out.push(j.how, j.cost, j.risk);
    out.push(VESSEL_ACCURACY_NOTE);
    return out;
  };
  it("no text of the lesson addresses the reader", () => {
    for (const t of strings()) expect(t, t).not.toMatch(/\byou(r|rs|rself|rselves)?\b/i);
  });
  it("the tool file draws no second person and no coaching verb at the start of a text", () => {
    const src = text("gui/src/ui/methods/StiffChemistryTool.tsx");
    expect(src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")).not.toMatch(/\byou(r|rself)?\b/i);
    expect(src).not.toMatch(/try it|Check your understanding|recorded, not live/);
  });
  it("the chapter's section ids and titles are those of the steps", () => {
    expect(Object.keys(SC_STEP_IDS).length).toBe(SC_STEPS.length);
  });
});

describe("stiff-chemistry: the rendered chapter", () => {
  const html = renderToStaticMarkup(
    createElement(MantineProvider, null, createElement(StiffChemistryTool)));
  it("is a handbook chapter: every step title, the examples, the tables and the sequence", () => {
    for (const s of SC_STEPS) expect(html, `step ${s.n}`).toContain(s.title);
    for (let n = 1; n <= 8; n += 1) expect(html, `example ${n}`).toContain(`data-example="${n}"`);
    expect(html).toContain("data-sc-live");
    expect(html).toContain("data-sc-calculator");
    for (const t of ["ignition", "jacobians", "sparse", "counts", "cost", "split", "timing", "vessels", "dense", "sequence"])
      expect(html, t).toContain(`data-sc-table="${t}"`);
    expect(html).toContain("data-sc-journey");
    expect(html).toContain("Problems");
  });
  it("the live example comes before the first section's text, and its marks say live and recorded", () => {
    expect(html.indexOf("data-example=\"1\"")).toBeLessThan(html.indexOf("Stiffness and the stability function</h5>") === -1 ? Infinity : html.indexOf("Stiffness and the stability function</h5>"));
    expect(html).toMatch(/origin: engine/);
  });
  it("shows the landed dense output and draws the references without NaN or undefined", () => {
    expect(html).toContain(`data-sc-dense-status="${DENSE_OUTPUT_LANDED ? "landed" : "pending"}"`);
    expect(html).toContain("data-lesson-references");
    expect(html).not.toMatch(/NaN|undefined/);
  });
});
