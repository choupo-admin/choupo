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
  The group "Optimality conditions (KKT)" of the `optimizers` chapter (C1012 S1).

  WHAT IS HELD.  (1) The shipped run of the generated table equals the
  golden rows of optim04 (recovery, wall responses, element count).  (2)
  Every number the steps, the problem and the quiz show is read from the table
  by ONE function of optimizersKktFacts.ts, and each is recomputed here a
  second way (R8).  (3) Every run that did not converge carries no objective,
  no point and no certificate in the table, and the page reads none (R3).
  (4) The price over a step on one piece agrees with the mean multiplier; the
  backward step is flagged by the plateau of the constraint, whose level lies
  between its two limits, and its remainder lies in the bracket of the jump
  (R4).  (5) The quiz keys are the computed values.  (6) The home of
  `kkt-conditions` moved to step 21 and the QP chapter links forward.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { MantineProvider } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FLOW_HAND, orderOf } from "../src/ui/methods/globalOptimisationFacts.js";
import { KktEqualityCard } from "../src/ui/methods/OptimizersKktCards.js";
import { OPT_STEPS } from "../src/ui/methods/optimizersLesson.js";
import { OPT_KKT_LIMITS, OPT_KKT_QUIZ, OPT_KKT_STEPS, KKT_PROBLEM } from "../src/ui/methods/optimizersKktLesson.js";
import { QP_STEPS } from "../src/ui/methods/activeSetQpLesson.js";
import {
  CALCITE, GYPSUM, KKT_TABLE as T, backwardStep, certificateRows, complementarityRows, convergedOf, convergedRuns, insidePiece, largestProduct,
  multiplierOf, plainRuns, plateauAt, prediction, priceOver, runOf, secondPlateauStep, stoppedRuns, variablesOnBounds,
} from "../src/ui/methods/optimizersKktFacts.js";

const ROOT = new URL("../../", import.meta.url);
const text = (rel: string): string => readFileSync(new URL(rel, ROOT), "utf-8");
const CASE = "tutorials/steady/optimisation/optim04_membrane_recovery_scaling/";

function expectedRow(key: string): number {
  for (const ln of text(CASE + "expected").split("\n")) {
    const p = ln.trim().split(/\s+/);
    if (p[0] === "kpi" && p[1] === "vessel" && p[2] === key) return Number(p[3]);
  }
  throw new Error("no golden row " + key);
}

describe("the shipped run of the table is the case's golden", () => {
  const s = convergedOf("shipped");
  it("objective, wall responses and the element count equal the expected rows", () => {
    expect(Math.abs(s.objective - expectedRow("water_recovery"))).toBeLessThan(1e-6);
    expect(s.maxSI_calcite_wall).toBeCloseTo(expectedRow("maxSI_calcite_wall"), 12);
    expect(s.maxSI_gypsum_wall).toBeCloseTo(expectedRow("maxSI_gypsum_wall"), 12);
    expect(Math.ceil(s.nMods)).toBe(expectedRow("elements"));
  });
  it("the limit of the shipped run is the case's own", () => {
    expect(text(CASE + "system/outerDict")).toMatch(/kpi\s+vessel\.maxSI_calcite_wall;\s*atMost\s+0\.0;/);
    expect(s.limit).toBe(0);
  });
});

describe("what the engine printed is what the page reads", () => {
  it("the five certificate rows are within their tolerances for every converged run", () => {
    for (const r of convergedRuns()) {
      const c = r.certificate!;
      expect(c.stationarity).toBeLessThanOrEqual(c.stationarityTol);
      expect(c.feasIneq).toBeLessThanOrEqual(1e-6);
      expect(c.complementarity).toBeLessThanOrEqual(c.complementarityTol);
      expect(c.dualFeas).toBe(0);
      expect(r.status).toBe("CONVERGED");
    }
    expect(certificateRows()).toHaveLength(5);
    expect(certificateRows().every((r) => r.holds)).toBe(true);
  });

  it("complementarity: the largest |mu g| equals the engine's own line to the digits of the printed multiplier", () => {
    const rows = complementarityRows();
    const slack = rows.find((r) => r.path === GYPSUM)!, act = rows.find((r) => r.path === CALCITE)!;
    expect(slack.lambda).toBe(0);
    expect(slack.g).toBeLessThan(-0.9);
    expect(act.active).toBe(true);
    expect(Math.abs(act.g)).toBeLessThan(1e-6);
    const engine = convergedOf("shipped").certificate.complementarity;
    expect(Math.abs(largestProduct() - engine) / engine).toBeLessThan(2e-3);
  });

  it("the active bound of the shipped optimum is the feed pressure at its declared minimum", () => {
    const b = variablesOnBounds();
    expect(b).toHaveLength(1);
    expect(b[0]!.path).toBe("streams.feed.P");
    expect(b[0]!.bound).toBe("min");
    expect(b[0]!.limit).toBe(1.0e6);
    expect(text(CASE + "system/outerDict")).toMatch(/min\s+10\.0 bar;/);
  });
});

describe("R3: a run that did not converge carries nothing to quote", () => {
  it("stopped runs hold no objective, point, multiplier or certificate", () => {
    expect(stoppedRuns().length).toBeGreaterThanOrEqual(1);
    for (const r of stoppedRuns()) {
      const x = r as unknown as Record<string, unknown>;
      for (const k of ["objective", "nMods", "variables", "certificate", "multipliers", "maxSI_calcite_wall"]) expect(x[k], `${r.id}.${k}`).toBeUndefined();
      expect(r.certified).toBe(false);
      expect(() => convergedOf(r.id)).toThrow(/did not converge/);
    }
    expect(runOf("minus002").status).toBe("STOPPED");
    expect(JSON.stringify(OPT_KKT_STEPS.map((s) => s.body))).toContain("stopped");
  });
});

describe("R4 and the shadow price, each recomputed a second way", () => {
  it("forward price: the slope of the objective equals the mean of the end multipliers to 1e-3", () => {
    const a = convergedOf("shipped"), b = convergedOf("plus001");
    const slope = (b.objective - a.objective) / (b.limit - a.limit);
    const mean = (multiplierOf("shipped", CALCITE).lambda + multiplierOf("plus001", CALCITE).lambda) / 2;
    expect(priceOver("shipped", "plus001").slope).toBe(slope);
    expect(Math.abs(slope - mean) / mean).toBeLessThan(1e-3);
    expect(slope).toBeGreaterThan(0);      // a maximisation: the optimal value rises with the limit
  });

  it("inside one piece the price holds to 1e-3, both limits below the plateau's level", () => {
    const p = insidePiece();
    expect(p.below).toBe(true);
    expect(Math.abs(p.slope - p.lambdaMean) / p.lambdaMean).toBeLessThan(1e-3);
  });

  it("the plateau: flat to every printed digit, the recovery rising through it", () => {
    for (const whole of [6, 7]) {
      const p = plateauAt(whole);
      expect(p.flat.length).toBeGreaterThanOrEqual(3);
      for (const f of p.flat) expect(f.maxSI_calcite_wall).toBe(p.level);
      for (let i = 1; i < p.flat.length; i += 1) expect(p.flat[i]!.water_recovery).toBeGreaterThan(p.flat[i - 1]!.water_recovery);
      expect(p.rising.maxSI_calcite_wall).toBeGreaterThan(p.level);
      expect(p.before.maxSI_calcite_wall).toBeLessThan(p.level);
      expect(p.gainAtRising).toBeGreaterThan(p.gainAtLastFlat);
    }
    expect(plainRuns().every((r) => r.maxSI_calcite_wall < 0.1)).toBe(true);
  });

  it("the backward step straddles the plateau and its remainder lies in the bracket of the jump", () => {
    const b = backwardStep(), p = plateauAt(6);
    expect(b.levelBetweenLimits).toBe(true);
    expect(b.slope).toBeGreaterThan(1.3 * b.lambdaMean);               // the step is far above the price
    expect(b.rest).toBeGreaterThan(p.gainAtLastFlat);
    expect(b.rest).toBeLessThan(p.gainAtRising);
    expect(b.pricePart + b.rest).toBeCloseTo(b.dObjective, 12);
  });

  it("the step across the second element crosses it, and the run gains more than the trapezoid", () => {
    const s = secondPlateauStep();
    expect(s.crosses).toBe(true);
    expect(s.missed).toBeGreaterThan(0.003);
    expect(s.missed).toBeLessThan(0.005);
  });

  it("the +0.02 prediction: the mean of the end multipliers is 100 times nearer than the shipped multiplier", () => {
    const p = prediction("plus002");
    expect(Math.abs(p.errMean)).toBeLessThan(1e-5);
    expect(Math.abs(p.errShipped)).toBeGreaterThan(100 * Math.abs(p.errMean));
  });
});

describe("the engine lines the page cites hold what the page says they hold", () => {
  const ANCHORS: [string, number, string][] = [
    ["src/outerDriver/OptimizationDriver.cpp", 1597, "(resp - c.rhs) / c.tol"],
    ["src/outerDriver/OptimizationDriver.cpp", 1971, "lam / constraints_[eqIdx[e]].tol"],
    ["src/outerDriver/OptimizationDriver.cpp", 2083, "Lagrange multipliers (shadow prices)"],
    ["src/outerDriver/OptimizationDriver.cpp", 2096, "<- ACTIVE"],
    ["src/outerDriver/OptimizationDriver.cpp", 2129, "KKT certificate (N&W 18.1)"],
    ["src/outerDriver/OptimizationDriver.cpp", 2151, "NOT a certified optimum"],
    ["src/outerDriver/OptimizationDriverIP.cpp", 470, "active bounds"],
    ["src/solver/SQP.cpp", 888, "Damped-BFGS Hessian of the LAGRANGIAN"],
    ["src/solver/SQP.cpp", 1110, "drop the bound"],
    ["src/solver/SQP.cpp", 1257, "gL[boundRow[r].first]"],
    ["src/solver/SQP.cpp", 1259, "normInf(gL)"],
    ["src/solver/SQP.cpp", 1625, "damped-BFGS update of the LAGRANGIAN"],
  ];
  it("each anchor line carries its needle", () => {
    for (const [file, line, needle] of ANCHORS) {
      expect(text(file).split("\n")[line - 1] ?? "", `${file}:${line}`).toContain(needle);
    }
  });
});

describe("quiz, problem, homes", () => {
  it("five questions, keys computed, every option distinct", () => {
    expect(OPT_KKT_QUIZ).toHaveLength(5);
    const q = (id: string) => OPT_KKT_QUIZ.find((x) => x.id === id)!;
    const pr = prediction("plus002");
    const k = q("q-kkt-predict");
    expect(k.options[k.correct]).toBe(pr.byMean.toFixed(5));
    expect(new Set(k.options).size).toBe(4);
    expect(q("q-kkt-slack").q).toContain(complementarityRows().find((r) => r.path === GYPSUM)!.g.toFixed(4));
    expect(q("q-kkt-backward").feedback).toContain(insidePiece().slope.toFixed(5));
    for (const x of OPT_KKT_QUIZ) {
      expect(new Set(x.options).size).toBe(x.options.length);
      for (const n of x.steps) expect(OPT_KKT_STEPS.some((s) => s.n === n)).toBe(true);
    }
  });

  it("the problem's solution quotes the facts functions' numbers", () => {
    const p = prediction("plus005");
    expect(KKT_PROBLEM.solution[0]).toContain(p.byShipped.toFixed(5));
    expect(KKT_PROBLEM.solution[1]).toContain(p.byMean.toFixed(5));
    expect(Math.abs(p.errShipped)).toBeLessThan(Math.abs(p.errMean));      // the shipped multiplier is nearer
    expect(KKT_PROBLEM.solution[2]).toContain(plateauAt(7).gainAtLastFlat.toFixed(5));
  });

  it("steps 21 to 26 follow step 20, carry the symbols once, and the five-number sentence agrees", () => {
    expect(OPT_KKT_STEPS.map((s) => s.n)).toEqual([21, 22, 23, 24, 25, 26]);
    expect(OPT_KKT_STEPS[0]!.body).toContain("λ for an equality row and μ for an inequality row");
    expect(OPT_STEPS.length).toBeGreaterThan(0);
    const gives = text("gui/src/ui/methods/optimizersLesson.ts");
    expect(gives).toContain("A KKT certificate with five numbers.");
    expect(gives).not.toContain("KKT certificate with four numbers");
    expect(certificateRows()).toHaveLength(5);
  });

  it("the home of kkt-conditions is step 21, the QP chapter links to it, and lagrange-multiplier carries 'shadow price'", () => {
    expect(OPT_KKT_STEPS[0]!.defines!.map((d) => d.id)).toContain("kkt-conditions");
    expect(JSON.stringify(QP_STEPS)).not.toContain('"id":"kkt-conditions"');
    expect(QP_STEPS[0]!.body).toContain("{@kkt-conditions|");
    expect(text("gui/src/ui/methods/optimizersLesson.ts")).toContain('"shadow price"');
    expect(OPT_KKT_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id))).toEqual(
      ["kkt-conditions", "complementary-slackness", "active-constraint", "stationarity-condition"]);
  });

  it("the price of an equality equals the re-solved slope and the hand value, with either sign (C1012 E7)", () => {
    const y = orderOf("Y"), x = orderOf("X");
    for (const o of [y, x]) expect(o.pricePerKmol).toBeCloseTo((o.above - o.below) / 2, 3);
    expect(y.pricePerKmol).toBeCloseTo(FLOW_HAND.Y.margin, 3);
    expect(x.pricePerKmol).toBeCloseTo(FLOW_HAND.marginXfromC, 3);
    expect(y.pricePerKmol > 0 && x.pricePerKmol < 0).toBe(true);
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(KktEqualityCard)));
    expect((html.match(/data-row="[XY]"/g) ?? []).length).toBe(2);
  });
  it("the limits name the slot and the equality scaling", () => {
    expect(OPT_KKT_LIMITS.map((l) => l.id)).toEqual(["kkt-first-order", "kkt-one-case", "kkt-slot", "kkt-equality"]);
  });

  it("the engine sentence read from the source is the one the page quotes, and it is in the source", () => {
    const s = T.sentences.noCertificate;
    expect(text(s.file).split("\n")[s.line - 1]).toContain("NOT a certified optimum");
    const m = T.sentences.multipliers;
    expect(text(m.file).split("\n")[m.line - 1]).toContain("Lagrange multipliers (shadow prices)");
  });
});
