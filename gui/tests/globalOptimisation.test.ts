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
  The chapter `global-optimisation` (C1012 S4).

  WHAT IS HELD.  (1) Every bound of the generated relaxation table is recomputed
  here by a SECOND ROUTE, vertex enumeration of the node's polytope, written from
  the declared numbers of the cases (not from the generator's rows or its simplex):
  the table's number equals the enumeration's to 1e-6.  (2) The relation of the
  bounds to every engine number: each node's bound is at least the profit of every
  converged engine run inside its interval, the root and the final bound are at
  least the incumbent, a closed node's bound is within the tolerance of the
  incumbent, and the incumbent equals the recorded engine row AND the profit by
  the balance of the cases' golden streams.  (3) The envelope rows against a direct
  evaluation, and the width at the centre against its closed form.  (4) The quiz
  keys are the computed values.  (5) The word "global" never speaks for the engine.
  (6) A stopped run carries no objective.  (7) The page draws the label of the
  relaxation and every table.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { beforeAll, describe, expect, it } from "vitest";

import { commitPrediction } from "../src/ui/methods/lessonPredict.js";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { GLOBAL_CLAIMS, GLOBAL_LIMITS, GLOBAL_OPENING, GLOBAL_QUIZ, GLOBAL_STEPS, MC_QUESTION } from "../src/ui/methods/globalOptimisationLesson.js";
import { GlobalOptimisationTool, PREDICTIONS } from "../src/ui/methods/GlobalOptimisationTool.js";
import {
  DECL, FLOW_HAND, FLOW_STARTS, RELAX, RUNS, answerOf, bestRunIn, convergedStarts, flowBound, orderOf, envelopeAt, incumbent, mccormick, nodeBound, nodes, profitByBalance, rootGap, startRun, stoppedRuns,
} from "../src/ui/methods/globalOptimisationFacts.js";

const ROOT = new URL("../../", import.meta.url);
const text = (rel: string): string => readFileSync(new URL(rel, ROOT), "utf-8");
const g4 = (v: number): string => String(Number(v.toPrecision(4)));

// ---- the second route: vertex enumeration ------------------------------------------------------------------------------

/** Solve a x = b for a square system by Gaussian elimination with partial pivoting; null when singular. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length, m = a.map((r, i) => [...r, b[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    if (Math.abs(m[p]![c]!) < 1e-11) return null;
    [m[c], m[p]] = [m[p]!, m[c]!];
    for (let r = c + 1; r < n; r++) {
      const f = m[r]![c]! / m[c]![c]!;
      if (f !== 0) for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = m[r]![n]!;
    for (let k = r + 1; k < n; k++) s -= m[r]![k]! * x[k]!;
    x[r] = s / m[r]![r]!;
  }
  return x;
}

// Variables x = [a, b, c, uX, cX, q, wX]; uY = a + b - uX, cY = c - cX, wY = zA a + zB b - wX are substituted.
type Row = { g: number[]; h: number };      // g . x <= h

function rowsOf(qLo: number, qHi: number): Row[] {
  const d = RELAX.declared, k = d.k, uXmax = d.demX - k, uYmax = d.demY - k;
  const R: Row[] = [];
  const add = (g: number[], h: number): void => { R.push({ g, h }); };
  const e = (o: Record<number, number>): number[] => { const g = new Array<number>(7).fill(0); for (const [i, v] of Object.entries(o)) g[Number(i)] = v; return g; };
  for (let i = 0; i < 5; i++) add(e({ [i]: -1 }), 0);                               // a, b, c, uX, cX >= 0
  add(e({ 0: -1, 1: -1, 3: 1 }), 0);                                                // uY >= 0
  add(e({ 2: -1, 4: 1 }), 0);                                                       // cY >= 0
  for (let i = 0; i < 3; i++) add(e({ [i]: 1 }), 300);                              // feed caps of the case
  add(e({ 3: 1, 4: 1 }), d.demX - k);                                               // demand of X
  add(e({ 0: 1, 1: 1, 3: -1, 2: 1, 4: -1 }), d.demY - k);                           // demand of Y: uY + cY
  add(e({ 6: 1, 4: d.zC - d.limX, 3: -d.limX }), d.limX * k);                       // quality of X
  // quality of Y: wY + zC cY <= limY (uY + cY + k), wY = zA a + zB b - wX
  add(e({ 0: d.zA - d.limY, 1: d.zB - d.limY, 2: d.zC - d.limY, 3: d.limY, 4: d.limY - d.zC, 6: -1 }), d.limY * k);
  add(e({ 5: -1 }), -qLo); add(e({ 5: 1 }), qHi);
  // McCormick of wX = q uX on [qLo,qHi] x [0,uXmax]
  add(e({ 6: -1, 3: qLo }), 0);
  add(e({ 6: -1, 3: qHi, 5: uXmax }), qHi * uXmax);
  add(e({ 6: 1, 3: -qHi }), 0);
  add(e({ 6: 1, 3: -qLo, 5: -uXmax }), -qLo * uXmax);
  // McCormick of wY = q uY, wY and uY substituted
  const wY = (s: number): number[] => e({ 0: s * d.zA, 1: s * d.zB, 6: -s });
  const uY = (s: number): number[] => e({ 0: s, 1: s, 3: -s });
  const sum = (...v: number[][]): number[] => v[0]!.map((_, i) => v.reduce((t, r) => t + r[i]!, 0));
  const sc = (v: number[], f: number): number[] => v.map((x) => x * f);
  add(sum(wY(-1), sc(uY(1), qLo)), 0);                                              // wY >= qLo uY
  add(sum(wY(-1), sc(uY(1), qHi), e({ 5: uYmax })), qHi * uYmax);                   // wY >= qHi uY + uYmax q - qHi uYmax
  add(sum(wY(1), sc(uY(-1), qHi)), 0);                                              // wY <= qHi uY
  add(sum(wY(1), sc(uY(-1), qLo), e({ 5: -uYmax })), -qLo * uYmax);                 // wY <= qLo uY + uYmax q - qLo uYmax
  return R;
}

function enumerateMax(qLo: number, qHi: number): number | null {
  const d = RELAX.declared, k = d.k, R = rowsOf(qLo, qHi), n = 7;
  // objective: pX (uX + cX + k) + pY (uY + cY + k) - cost; uY + cY = a + b - uX + c - cX
  const c = [d.priceY - d.costA, d.priceY - d.costB, d.priceY - d.costC, d.priceX - d.priceY, d.priceX - d.priceY, 0, 0];
  const konst = (d.priceX + d.priceY) * k;
  let best: number | null = null;
  const idx = [0, 1, 2, 3, 4, 5, 6];
  const feasible = (x: number[]): boolean => R.every((r) => r.g.reduce((s, gi, i) => s + gi * x[i]!, 0) <= r.h + 1e-7);
  const pick = (start: number, depth: number): void => {
    if (depth === n) {
      const x = solve(idx.map((i) => R[i]!.g.slice()), idx.map((i) => R[i]!.h));
      if (x && feasible(x)) {
        const v = c.reduce((s, ci, i) => s + ci * x[i]!, 0) + konst;
        if (best === null || v > best) best = v;
      }
      return;
    }
    for (let i = start; i <= R.length - (n - depth); i++) { idx[depth] = i; pick(i + 1, depth + 1); }
  };
  pick(0, 0);
  return best;
}

describe("(1) every bound of the table, by a second route", () => {
  for (const nd of RELAX.nodes) {
    it(`node ${nd.id}: the table's bound equals the vertex enumeration of its polytope`, () => {
      const v = enumerateMax(nd.qLo, nd.qHi);
      expect(v).not.toBeNull();
      expect(Math.abs(v! - nodeBound(nd))).toBeLessThan(1e-6);
    }, 120000);
  }
});

describe("(1b) the problem with its limits in flows and no carrier", () => {
  const made = (a: string) => FLOW_STARTS.filter((r) => answerOf(r) === a);
  it("the two blends are the hand figures, and a third answer makes nothing", () => {
    expect(FLOW_HAND.Y.profit).toBeCloseTo(800 / 3, 9);
    expect(FLOW_HAND.X.profit).toBeCloseTo(40, 9);
    for (const [a, p] of [["Y", 800 / 3], ["X", 40], ["nothing", 0]] as const) {
      expect(made(a).length).toBeGreaterThan(0);
      for (const r of made(a)) expect(Math.abs(r.profit! - p)).toBeLessThan(1e-4);
    }
    for (const r of made("stopped")) expect(r.profit).toBeUndefined();
  });
  it("one blend in both products costs more than it sells for (a grid over every blend that meets the limit of Y)", () => {
    const { prices: p, quality: z, limits } = FLOW_HAND;
    let best = -Infinity;
    for (let a = 0; a <= 1; a += 0.005) for (let b = 0; a + b <= 1 + 1e-12; b += 0.005) {
      const c = 1 - a - b;
      if (a * z.A + b * z.B + c * z.C <= limits.Y + 1e-12) best = Math.max(best, (p.X + p.Y) / 2 + a * p.A + b * p.B + c * p.C);
    }
    expect(best).toBeLessThan(0);
    expect(best).toBeLessThanOrEqual(FLOW_HAND.halvesMargin + 1e-9);
    expect(best).toBeGreaterThan(FLOW_HAND.halvesMargin - 0.05);
  });
  it("the bound without a carrier is the profit of the blend for Y", () => {
    expect(flowBound()).toBeCloseTo(FLOW_HAND.Y.profit, 9);
    expect(RELAX.noCarrier.right).toBeCloseTo(FLOW_HAND.X.profit, 9);
  });
  it("the printed price of an order is the difference of two problems solved again, with its sign", () => {
    for (const s of ["X", "Y"] as const) {
      const o = orderOf(s);
      expect(Math.abs(o.pricePerKmol - (o.above - o.below) / 2)).toBeLessThan(1e-3);
      expect(o.pricePerKmol).toBeCloseTo(o.priceLine / 3600, 12);
    }
    expect(orderOf("Y").pricePerKmol).toBeCloseTo(FLOW_HAND.Y.margin, 4);
    expect(orderOf("X").pricePerKmol).toBeCloseTo(FLOW_HAND.marginXfromC, 4);
  });
});

describe("(2) the bounds against the engine's numbers", () => {
  const INC = incumbent();
  it("the incumbent is the recorded engine row with the largest objective, and equals the profit by the balance of the golden streams", () => {
    expect(RELAX.incumbent.objective).toBe(INC.objective);
    expect(RELAX.incumbent.id).toBe(INC.id);
    expect((RUNS.starts as { id: string; objective: number }[]).filter((r) => r.id === INC.id)[0]!.objective).toBe(INC.objective);
    for (const [id, caseName] of [["start1", RUNS.cases.start1], ["start2", RUNS.cases.start2]] as const) {
      const golden = text(`tutorials/steady/optimisation/${caseName}/expected`);
      const F = (s: string): number => Number(golden.split("\n").map((l) => l.trim().split(/\s+/)).find((p) => p[0] === "stream" && p[1] === s && p[2] === "F")![3]) * 3600;
      const profit = Object.entries(DECL.prices_per_kmol).reduce((t, [s, p]) => t + p * F(s), 0);
      const run = startRun(id);
      expect(Math.abs(profit - run.objective)).toBeLessThan(1e-3);
      expect(Math.abs(profitByBalance(run) - run.objective)).toBeLessThan(1e-5);
    }
  });
  it("each node's bound is at least the profit of every converged engine run inside its interval", () => {
    for (const nd of nodes()) {
      for (const r of convergedStarts()) {
        if ((nd.engineRuns as string[]).includes(r.id)) expect(nodeBound(nd) + 1e-6).toBeGreaterThanOrEqual(profitByBalance(r));
      }
    }
  });
  it("the root and the final bound are at least the incumbent; the gap fields are their differences", () => {
    expect(nodeBound(nodes()[0]!)).toBeGreaterThan(INC.objective);
    expect(RELAX.final.upperBound + 1e-6).toBeGreaterThanOrEqual(INC.objective);
    expect(RELAX.final.gapAbsolute).toBeCloseTo(RELAX.final.upperBound - INC.objective, 9);
    expect(rootGap(INC).absolute).toBeCloseTo(nodeBound(nodes()[0]!) - INC.objective, 9);
  });
  it("a closed node's bound is within the tolerance of the incumbent; a branched node's bound is above it; children never exceed the parent", () => {
    for (const nd of nodes()) {
      if (nd.verdict.startsWith("closed")) expect(nodeBound(nd)).toBeLessThanOrEqual(INC.objective + RELAX.tolerance.absolute);
      if (nd.verdict === "branched") {
        expect(nodeBound(nd)).toBeGreaterThan(INC.objective + RELAX.tolerance.absolute);
        for (const c of nd.children as number[]) expect(nodeBound(nodes()[c]!)).toBeLessThanOrEqual(nodeBound(nd) + 1e-9);
      }
    }
    expect(nodes().every((n) => n.verdict !== "branched" || (n.children as number[]).length === 2)).toBe(true);
  });
  it("the best engine run in each half is the run whose pool quality lies inside it", () => {
    for (const nd of nodes()) {
      const r = bestRunIn(nd);
      if (r) expect(r.streams.P!.x_toluene).toBeGreaterThanOrEqual(nd.qLo - 1e-9);
    }
  });
  it("the declared numbers of the table are the case's (read from the case files)", () => {
    const flow = text(`tutorials/steady/optimisation/${RUNS.cases.start1}/system/flowsheetDict`);
    expect(flow).toMatch(/name pool;\s+type mixer;\s+inputs \( A B \);/);
    expect(RELAX.declared.k).toBe(DECL.carrier_kmolh.KX);
    expect(RELAX.declared.limY).toBe(DECL.limits["Y.x_toluene"]);
    expect(RELAX.qRange).toEqual([DECL.feedQuality.B, DECL.feedQuality.A]);
  });
});

describe("(3) the envelope", () => {
  it("each generated row equals a direct evaluation of the four inequalities, and the product lies between the bounds", () => {
    for (const e of RELAX.envelope) {
      const b = { qLo: e.qLo, qHi: e.qHi, uLo: 0, uHi: e.uHi };
      const at = envelopeAt(b, e.qCentre, e.uCentre);
      expect(at.upper).toBeCloseTo(e.upper, 9);
      expect(at.lower).toBeCloseTo(e.lower, 9);
      expect(at.lower).toBeLessThanOrEqual(e.product);
      expect(at.upper).toBeGreaterThanOrEqual(e.product);
      expect(e.width).toBeCloseTo((e.qHi - e.qLo) * e.uHi / 2, 9);          // closed form of the width at the centre
    }
    for (let i = 1; i < RELAX.envelope.length; i++) expect(RELAX.envelope[i]!.width / RELAX.envelope[i - 1]!.width).toBeCloseTo(0.5, 9);
  });
  it("w = q u lies inside the envelope everywhere on a grid of the declared box, and on the faces it is exact", () => {
    const b = { qLo: DECL.feedQuality.B, qHi: DECL.feedQuality.A, uLo: 0, uHi: RELAX.uMax.Y };
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
      const q = b.qLo + ((b.qHi - b.qLo) * i) / 10, u = (b.uHi * j) / 10, env = envelopeAt(b, q, u);
      expect(env.lower).toBeLessThanOrEqual(q * u + 1e-9);
      expect(env.upper).toBeGreaterThanOrEqual(q * u - 1e-9);
      if (i === 0 || i === 10) { expect(env.lower).toBeCloseTo(q * u, 9); expect(env.upper).toBeCloseTo(q * u, 9); }
    }
    expect(mccormick(b)).toHaveLength(4);
  });
});

describe("(4) the quiz", () => {
  it("the McCormick key is the smaller upper row at the stated point, worked by hand", () => {
    const m = MC_QUESTION, { qLo, qHi, uLo, uHi } = m.b;
    const up1 = qHi * m.u + uLo * m.q - qHi * uLo, up2 = qLo * m.u + uHi * m.q - qLo * uHi;
    expect(m.upper).toBeCloseTo(Math.min(up1, up2), 12);
    const q = GLOBAL_QUIZ.find((x) => x.id === "q-glob-mccormick")!;
    expect(q.options[q.correct]).toBe(g4(Math.min(up1, up2)));
    expect(new Set(q.options).size).toBe(q.options.length);
  });
  it("the closed-node key is the half with the lowest bound", () => {
    const q = GLOBAL_QUIZ.find((x) => x.id === "q-glob-closed")!;
    const halves = nodes().filter((n) => n.depth > 0);
    const lowest = halves.reduce((a, b) => (nodeBound(b) < nodeBound(a) ? b : a));
    expect(q.options[q.correct]).toContain(`Node ${lowest.id},`);
  });
  it("seven questions, each pointing at steps of the chapter, one correct option inside range", () => {
    expect(GLOBAL_QUIZ).toHaveLength(7);
    for (const q of GLOBAL_QUIZ) {
      expect(q.correct).toBeGreaterThanOrEqual(0);
      expect(q.correct).toBeLessThan(q.options.length);
      for (const s of q.steps) expect(GLOBAL_STEPS.some((x) => x.n === s)).toBe(true);
    }
  });
  it("the predictions' observed answers are in range", () => {
    for (const p of PREDICTIONS) expect(p.observed).toBeLessThan(p.options.length);
    expect(PREDICTIONS.find((p) => p.id === "go-b")!.observed).toBe(2);
  });
});

describe("(5) the word global never speaks for the engine", () => {
  it("no text the engine printed (status, reason, sentence) carries the word", () => {
    const rows = [...(RUNS.starts as { status: string; reason: string }[]), ...(RUNS.carrier as { status: string; reason: string }[]), ...(RUNS.stopped as { status: string; reason: string }[])];
    for (const r of rows) expect(`${r.status} ${r.reason}`).not.toMatch(/global/i);
  });
  it("a sentence of the lesson that names the engine and the word together is a negation; typed claims have an author other than the engine", () => {
    const prose = [GLOBAL_OPENING, ...GLOBAL_STEPS.flatMap((s) => [s.title, s.body, s.note ?? ""]), ...GLOBAL_LIMITS.flatMap((l) => [l.title, l.body])].join(" ");
    for (const sentence of prose.split(/(?<=[.?!])\s+/)) {
      if (/global/i.test(sentence) && /engine/i.test(sentence)) expect(sentence).toMatch(/\b(nothing|no|never|not|neither)\b/i);
    }
    for (const c of GLOBAL_CLAIMS) expect(["page", "definition"]).toContain(c.author);
    expect(/global/i.test(prose)).toBe(true);
  });
  it("the two incumbents are certified local points: five lines each, stationarity inside its tolerance", () => {
    for (const r of convergedStarts()) {
      expect(r.certificate.stationarity).toBeLessThan(r.certificate.stationarityTol);
      expect(r.certificate.complementarity).toBeLessThan(r.certificate.complementarityTol);
      expect(r.certified).toBe(true);
    }
  });
});

describe("(6) a stopped run carries no objective", () => {
  it("the stopped rows have the engine's sentence and no objective, and the table of the page names the sentence", () => {
    for (const r of stoppedRuns()) {
      expect(r.status).toBe("STOPPED");
      expect((r as unknown as Record<string, unknown>).objective).toBeUndefined();
      expect(r.reason).toMatch(/did not settle within 200 working-set changes/);
    }
  });
});

describe("(7) the page", () => {
  beforeAll(() => { for (const p of PREDICTIONS) commitPrediction(p.id, p.observed ?? 0); });
  const page = (): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(GlobalOptimisationTool))));
  it("draws every table and the label of the relaxation", () => {
    for (const t of ["instance", "optima", "stopped", "carrier", "flows", "envelope", "relaxation", "tree", "statements", "problems"]) expect(page()).toContain(`data-card="${t}"`);
    expect(page()).toMatch(/worked out on this page/i);
  });
  it("is a live chapter with the Theory anchor and two origins", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "global-optimisation")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe("sec:pooling-bilinear");
    expect([...t.origins].sort()).toEqual(["engine", "page"]);
  });
  it("nine steps in order; the homes of the design are declared once", () => {
    expect(GLOBAL_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const ids = GLOBAL_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id)).sort();
    expect(ids).toEqual(["bilinear-term", "branch-and-bound", "convex-relaxation", "global-optimum", "local-optimum", "mccormick-envelope", "multi-start", "optimality-gap", "pooling-problem"]);
  });
  it("the brand names of solvers and modelling languages appear nowhere in the chapter's files", () => {
    for (const f of ["GlobalOptimisationTool.tsx", "globalOptimisationLesson.ts", "globalOptimisationFacts.ts"]) {
      expect(readFileSync(new URL(`../src/ui/methods/${f}`, import.meta.url), "utf-8")).not.toMatch(/\b(gurobi|cplex|baron|couenne|antigone|gams|ampl|pyomo|scip|ipopt|matlab)\b/i);
    }
  });
});
