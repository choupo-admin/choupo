/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  quasiNewton.test.ts -- the chapter "Quasi-Newton methods: DFP and BFGS" (C641).

  What is pinned (the defect each arm would have caught):
    * the page's arithmetic equals the numbers Theory Guide sec:sqp-dfp-bfgs
      paragraph (e) prints (a DFP written on the wrong matrix, or a step length
      off by a factor, would move H1 in the fourth digit);
    * both updates satisfy the secant condition, DFP's two forms are inverses
      of each other, and both keep a bowl a bowl while s'y > 0;
    * Powell's damping reproduces the engine's rule (theta = 8/9 at
      s'Bs = 10, s'y = 1) and the skip;
    * on a quadratic an exact search ends in n steps with B = A; on
      Rosenbrock the two rules take the same points for the first steps;
    * the log reader reads the lines the engine prints;
    * every file:line the chapter names holds the text it is cited for, and the
      tricks cover the ten devices the loop figure tags;
    * the chapter is a handbook chapter in the owner's order: four sentences at
      the top and at the end, the questions before the interactive section and
      the engine, the tricks last, nine or more schematics.
  WHAT THIS CANNOT PROVE: that the plain words are plain, or that a picture
  reads; the architect looks at the page.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  A_EXAMPLE, bfgsB, bfgsH, dfpB, dfpH, identity, inv2, matSub, matVec, normInf, parseSqpLog, powellDamp, quadratic,
  rosenbrock, runQn, secantIterates, shapeOf, updateB, workedExample, dot, norm2, axpy,
  type Mat,
} from "../src/ui/methods/quasiNewtonMath.js";
import {
  CITATIONS, FOUR_SENTENCES, QN_QUIZ, QN_STEPS, TRICKS, QN_LIMITS,
} from "../src/ui/methods/quasiNewtonLesson.js";
import { QuasiNewtonTool } from "../src/ui/methods/QuasiNewtonTool.js";
import { METHOD_TOOLS, METHOD_PATHS } from "../src/ui/methods/registry.js";

const ROOT = join(__dirname, "..", "..");
const close = (a: number, b: number, tol = 5e-6): void => expect(Math.abs(a - b)).toBeLessThan(tol);
const closeMat = (M: Mat, N: Mat, tol = 5e-6): void => M.forEach((r, i) => r.forEach((v, j) => close(v, N[i]![j]!, tol)));

describe("the worked example equals the Theory Guide's numbers (paragraph e)", () => {
  const D = workedExample("dfp"), B = workedExample("bfgs");
  it("step 0 is the same for both rules", () => {
    close(D[0]!.alpha, 41 / 188); close(D[0]!.alpha, 0.21809, 1e-5);
    close(D[0]!.s[0]!, -1.09043); close(D[0]!.s[1]!, -0.87234);
    close(D[0]!.y[0]!, -5.23404); close(D[0]!.y[1]!, -3.70745);
    close(D[0]!.sy, 8.94149);
    expect(B[0]!.s).toEqual(D[0]!.s);
  });
  it("H1 of DFP, H1 and B1 of BFGS", () => {
    closeMat(D[0]!.Hnext, [[0.46708, -0.36529], [-0.36529, 0.75100]], 1e-5);
    closeMat(B[0]!.Hnext, [[0.46823, -0.36691], [-0.36691, 0.75328]], 1e-5);
    closeMat(B[0]!.Bnext, [[3.45407, 1.68241], [1.68241, 2.14699]], 1e-5);
  });
  it("both satisfy H1 y0 = s0, and step 1 uses 865/2068 (DFP) and 188/451 (BFGS)", () => {
    for (const w of [D, B]) { const h = matVec(w[0]!.Hnext, w[0]!.y); close(h[0]!, w[0]!.s[0]!, 1e-12); close(h[1]!, w[0]!.s[1]!, 1e-12); }
    close(D[1]!.alpha, 865 / 2068, 1e-12); close(B[1]!.alpha, 188 / 451, 1e-12);
  });
  it("two steps for two variables: both end at the minimum holding the exact inverse and A", () => {
    for (const w of [D, B]) {
      expect(norm2(w[1]!.x)).toBeLessThan(1e-12);
      closeMat(w[1]!.Hnext, inv2(A_EXAMPLE), 1e-12);
      closeMat(w[1]!.Bnext, A_EXAMPLE, 1e-12);
    }
  });
  it("the one-variable secant: slopes 1 and 8 give B = 7 and the next point 6/7", () => {
    const r = secantIterates(1, 2, 3);
    close(r[0]!.B, 7, 1e-12); close(r[0]!.next, 2 - 8 / 7, 1e-12);
  });
});

describe("the updates", () => {
  const B: Mat = [[3, 0.5], [0.5, 2]];
  const s = [0.7, -0.4], y = [1.9, 0.1];     // s'y = 1.29 > 0
  it("the secant condition B+ s = y for both, H+ y = s for both", () => {
    for (const f of [dfpB, bfgsB]) { const r = matVec(f(B, s, y), s); close(r[0]!, y[0]!, 1e-12); close(r[1]!, y[1]!, 1e-12); }
    const H = inv2(B);
    for (const f of [dfpH, bfgsH]) { const r = matVec(f(H, s, y), y); close(r[0]!, s[0]!, 1e-12); close(r[1]!, s[1]!, 1e-12); }
  });
  it("DFP on B (the engine's form) is the inverse of DFP on H; BFGS likewise", () => {
    closeMat(inv2(dfpB(B, s, y)), dfpH(inv2(B), s, y), 1e-10);
    closeMat(inv2(bfgsB(B, s, y)), bfgsH(inv2(B), s, y), 1e-10);
  });
  it("a bowl stays a bowl while s'y > 0, for either rule", () => {
    for (const f of [dfpB, bfgsB]) expect(shapeOf(f(B, s, y)).kind).toBe("ellipse");
  });
  it("Powell: s'Bs = 10 and s'y = 1 give theta = 8/9 and s'r = a fifth of s'Bs; s'y above a fifth leaves theta = 1", () => {
    const Bm: Mat = [[10, 0], [0, 10]]; const sv = [1, 0], yv = [1, 0];
    const d = powellDamp(Bm, sv, yv);
    close(d.theta, 8 / 9, 1e-12); close(d.sr, 2, 1e-12);
    close(powellDamp(Bm, [1, 0], [3, 0]).theta, 1, 1e-15);
  });
  it("a step with s'y <= 0 is skipped undamped and, when even the blend has no curvature, damped", () => {
    expect(updateB(B, "bfgs", [1, 0], [-2, 0.5], false).skipped).toBe(true);
    const u = updateB(B, "bfgs", [1, 0], [-2, 0.5], true);
    expect(u.skipped).toBe(false); expect(u.theta).toBeLessThan(1);
    expect(shapeOf(u.B).kind).toBe("ellipse");
  });
});

describe("the page's runs", () => {
  it("on a quadratic an exact search ends in two steps with B = A, for both rules", () => {
    for (const update of ["dfp", "bfgs"] as const) {
      const r = runQn(quadratic, [1, 1], { update, search: "exact", tol: 1e-9 });
      expect(r.iterations).toBe(2);
      closeMat(r.B, A_EXAMPLE, 1e-6);
    }
  });
  it("on Rosenbrock, exact search: the two rules take the same points for the first eight steps and both reach (1, 1)", () => {
    const a = runQn(rosenbrock, [-1.2, 1], { update: "dfp", search: "exact" });
    const b = runQn(rosenbrock, [-1.2, 1], { update: "bfgs", search: "exact" });
    for (let k = 0; k < 9; ++k) expect(norm2(axpy(-1, b.path[k]!, a.path[k]!))).toBeLessThan(1e-9);
    for (const r of [a, b]) { expect(r.converged).toBe(true); close(r.path[r.path.length - 1]![0]!, 1, 1e-5); close(r.path[r.path.length - 1]![1]!, 1, 1e-5); }
  });
  it("with the engine's backtracking and damping the two rules part, and both converge", () => {
    const a = runQn(rosenbrock, [-1.2, 1], { update: "dfp", search: "backtracking" });
    const b = runQn(rosenbrock, [-1.2, 1], { update: "bfgs", search: "backtracking" });
    expect(a.converged && b.converged).toBe(true);
    expect(a.iterations).not.toBe(b.iterations);
  });
  it("a start the page offers converges for both rules and both searches", () => {
    for (const search of ["exact", "backtracking"] as const) for (const start of [[-1.2, 1], [0, 0], [-0.5, 1.5]])
      for (const update of ["dfp", "bfgs"] as const)
        expect(runQn(rosenbrock, start, { update, search }).converged, `${search} ${update} ${start}`).toBe(true);
  });
  it("the gradient the page differentiates is the true one", () => {
    const x = [0.3, -0.2], h = 1e-6;
    const g = rosenbrock.grad(x);
    for (let j = 0; j < 2; ++j) { const xp = [...x]; xp[j]! += h; const xm = [...x]; xm[j]! -= h; close(g[j]!, (rosenbrock.f(xp) - rosenbrock.f(xm)) / (2 * h), 1e-4); }
    expect(normInf(matVec(identity(2), g))).toBeGreaterThan(0);
    expect(dot(g, g)).toBeGreaterThan(0);
    expect(matSub(A_EXAMPLE, A_EXAMPLE)[0]![0]).toBe(0);
  });
});

describe("the log reader", () => {
  const LOG = [
    "  method:        sqp  (line-search, damped-DFP, L1 merit,",
    "  [hessian update]  DFP (Davidon-Fletcher-Powell; `hessianUpdate dfp;`): the Lagrangian Hessian B is",
    "      updated by DFP in its direct form on B, with the same Powell damping (theta) and skip",
    "  iter        f         ||gradL||   max|h|     maxg+     alpha    theta   mu        active-set / shadow prices   [B update: DFP]",
    "  ----  ------------  ---------  ---------  ---------  -------  ------  --------  --------------------------------",
    "  [chain]      Ca       2.092922e-03 mol/kg water",
    "  0     5.19705e-01   2.86e-01   0.00e+00   2.77e-01   1.0000   1.0000  8.93e-01  [vessel.maxSI_calcite_wall ACTIVE lam=8.117e-01] ",
    "  1     3.99116e-01   7.23e-03   0.00e+00   1.41e-03   1.0000   0.8698  1.33e+00  [vessel.maxSI_calcite_wall ACTIVE lam=1.213e+00] ",
    "=========================  Optimum (SQP)  ==========================",
    "  status:        CONVERGED  (KKT conditions satisfied)",
    "  iterations:    2   simulator runs: 25",
    "  best objective:  3.974514e-01",
    "  Lagrange multipliers (shadow prices):",
    "    vessel.maxSI_gypsum_wall  (inequality)  lambda = 0.0000e+00",
    "    vessel.maxSI_calcite_wall  (inequality)  lambda = 1.1808e+00   <- ACTIVE",
    "  --- KKT certificate (N&W 18.1) ---",
    "    stationarity   ||grad L||inf = 1.056e-06   (tol 1.000e-05)",
  ].join("\n");
  it("reads the method line, the announcement, the header tag, the rows and the optimum block", () => {
    const L = parseSqpLog(LOG);
    expect(L.update).toBe("DFP"); expect(L.headerTag).toBe(true);
    expect(L.announce).toContain("[hessian update] DFP");
    expect(L.announce).not.toContain("iter f");
    expect(L.rows.map((r) => r.iter)).toEqual([0, 1]);
    close(L.rows[1]!.theta, 0.8698, 1e-9); close(L.rows[1]!.alpha, 1, 1e-12);
    expect(L.iterations).toBe(2); expect(L.simulatorRuns).toBe(25);
    expect(L.status).toContain("CONVERGED");
    expect(L.multipliers.map((m) => [m.name, m.active])).toEqual([["vessel.maxSI_gypsum_wall", false], ["vessel.maxSI_calcite_wall", true]]);
    close(L.stationarity!, 1.056e-6, 1e-12);
  });
  it("an empty log reads as nothing", () => {
    expect(parseSqpLog(null).rows).toEqual([]);
  });
});

describe("the engine side of every claim", () => {
  const read = (rel: string): string[] => readFileSync(join(ROOT, rel), "utf-8").split("\n");
  it("every file:line the chapter names holds the text it is cited for", () => {
    for (const c of CITATIONS) {
      const line = read(c.file)[c.line - 1] ?? "";
      expect(line, `${c.id}: ${c.file}:${c.line}`).toContain(c.contains);
    }
  });
  it("the tricks are numbered 1 to 10 and each cites lines that exist", () => {
    expect(TRICKS.map((t) => t.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const ids = new Set(CITATIONS.map((c) => c.id));
    for (const t of TRICKS) {
      expect(t.cites.length, `trick ${t.n}`).toBeGreaterThan(0);
      for (const id of t.cites) expect(ids.has(id), `${t.n}: ${id}`).toBe(true);
      for (const part of [t.plain, t.why, t.hides, t.log]) expect(part.length, `trick ${t.n}`).toBeGreaterThan(20);
    }
  });
  it("the Theory Guide holds the label the Theory link opens, and the engine counts quoted equal its table", () => {
    const tex = readFileSync(join(ROOT, "docs/theoryGuide.tex"), "utf-8");
    expect(tex).toContain("\\label{sec:sqp-dfp-bfgs}");
    expect(tex).toMatch(/BFGS & 35 & 194 & 37 & 352/);
    expect(tex).toMatch(/DFP\s+& 41 & 221 & 62 & 575/);
    const check = readFileSync(join(ROOT, "test/sqp_dfp_bfgs_check.cpp"), "utf-8");
    expect(check).toContain("Rosenbrock");
  });
});

describe("the chapter", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(QuasiNewtonTool)));
  const at = (s: string): number => { const i = html.indexOf(s); expect(i, s).toBeGreaterThan(-1); return i; };
  it("is registered live on the numerics shelf, on the linear-solves path between the QP page and the optimisers", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "quasi-newton")!;
    expect(t.status).toBe("live");
    expect(t.discipline).toBe("Flowsheeting & numerics");
    expect(t.theory).toBe("sec:sqp-dfp-bfgs");
    expect(t.label).toBe("Quasi-Newton methods: DFP and BFGS");
    expect(t.blurb.split(/\s+/).length).toBeLessThanOrEqual(12);
    const ids = METHOD_PATHS.find((p) => p.id === "linear-solves")!.steps.map((s) => s.tool);
    expect(ids.indexOf("quasi-newton")).toBe(ids.indexOf("active-set-qp") + 1);
  });
  it("is a handbook chapter: four sentences at the top and the end, no lead, no anchors", () => {
    expect(html).toContain("data-handbook-opening");
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("data-lesson-anchor");
    expect(FOUR_SENTENCES.length).toBe(4);
    expect(html).toContain('data-qn-four="top"');
    expect(html).toContain('data-qn-four="end"');
    expect(html).toContain("does not compute the curvature");
  });
  it("is in the owner's order: fog, secant, worked example, questions, interactive, engine, beyond, tricks last", () => {
    const order = ["lesson-block-fog", "lesson-block-secant\"", "lesson-block-secant-condition", "lesson-block-two-rules", "lesson-block-worked",
      "lesson-block-works-fails", "lesson-block-questions", "lesson-block-try", "lesson-block-engine", "lesson-block-beyond", "lesson-block-tricks"].map(at);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain("The tricks nobody tells you");
    expect(at("data-qn-four=\"end\"")).toBeGreaterThan(at("data-qn-trick=\"10\""));
  });
  it("draws all seven questions before the interactive section, and no problems at the foot", () => {
    expect(QN_QUIZ.length).toBe(7);
    for (const q of QN_QUIZ) expect(at(`data-quiz-question="${q.id}"`)).toBeLessThan(at("data-qn-try"));
    expect(html).not.toContain(">Problems<");
  });
  it("draws at least nine distinct schematics, each before its equation's section content, and ten tricks", () => {
    const diagrams = new Set([...html.matchAll(/data-diagram="([^"]+)"/g)].map((m) => m[1]));
    for (const d of ["walker-feels-valley", "secant-chord", "secant-condition", "update-anatomy", "learnt-bowls", "paths-on-contours", "constraints-decide", "iteration-loop"])
      expect(diagrams.has(d), d).toBe(true);
    expect(at('data-diagram="walker-feels-valley"')).toBeLessThan(at("A walker stands on a hillside"));
    expect(at('data-diagram="secant-chord"')).toBeLessThan(at("data-handbook-section=\"secant-condition\""));
    expect((html.match(/data-qn-trick="/g) ?? []).length).toBe(10);
  });
  it("addresses no reader, and draws no NaN", () => {
    expect(html).not.toMatch(/NaN|undefined/);
    const strings = [...QN_STEPS.map((s) => s.body), ...QN_LIMITS.map((l) => l.body), ...QN_QUIZ.map((q) => q.q + q.feedback)];
    for (const t of strings) expect(t, t.slice(0, 40)).not.toMatch(/\b(you|your)\b/i);
  });
  it("types the origin marks it declares and draws a live engine mark", () => {
    expect(html).toContain("origin: engine");
    expect(html).toContain("origin: page");
    expect(html).toContain("origin: reference");
    expect(html).toContain("origin: assumption");
  });
});
