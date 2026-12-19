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
  equationsToResult -- the chapter "From equations to a result" (tool id
  `equations-to-result`; BACKLOG C747 P11).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the parsers read the tables under the headers the engine prints, on a
        RECORDED RUN (fixtures/c747_equations_to_result.json); a log that prints
        another header yields no rows (a renamed column cannot be read silently);
    (b) the engine's own relations on the tables: the printed correction is
        -f / (df/dT), the verdict counts equal the rows, the order of the scalar
        Newton table settles near two and the direct substitution ratio near
        one half;
    (c) the anchor rows recorded in the page equal the case's expected file;
    (d) the problems close by the identities they use;
    (e) ONE QUANTITY, ONE VALUE: the iteration counts of the opening are those
        of the loop card; the figure's points are the parsed rows;
    (f) the wiring: registry entry, tree, the homes it declares, newton-method
        marked and not homed here.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { CURRICULUM_TREE } from "../src/ui/methods/curriculumTree.js";
import { EquationsToResultTool, equationsBlocks, figureTraces, problemSolutions } from "../src/ui/methods/EquationsToResultTool.js";
import { EQUATIONS_LIMITS, EQUATIONS_PROBLEMS, EQUATIONS_STEPS, EQUATIONS_VARIANTS } from "../src/ui/methods/equationsToResultLesson.js";
import {
  ANCHOR_ROWS, declaredTol, equationsFacts, impliedStep, judgeAnchor, orderEstimates, parseLoopTable, parseScalarTable,
  solveCubic, solveFixed, solveMeasurement, type RunLogs,
} from "../src/ui/methods/equationsToResultFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_equations_to_result.json"), "utf-8"));
const LOGS: RunLogs = {
  bubble: FX.bubble, newton: FX.newton, wegstein: FX.wegstein, direct: FX.direct, failed: FX.failed,
  massReport: FX.massReport, solverDict: `recycleTol ${FX.recycleTolDeclared};\n`,
};
const F = equationsFacts(LOGS);

describe("(a) the tables are read under the engine's headers", () => {
  it("the scalar table has five rows, the verdict and the final residual", () => {
    expect(F.scalar.rows.length).toBe(5);
    expect(F.scalar.iterations).toBe(5);
    expect(F.scalar.finalAbs).toBeCloseTo(1.416e-12, 15);
  });
  it("the loop tables carry their solver words and verdict lines", () => {
    expect(F.newton.solver).toBe("Newton");
    expect(F.wegstein.solver).toBe("Wegstein");
    expect(F.direct.solver).toBe("DirectSubstitution");
    expect(F.newton.converged?.count).toBe(F.newton.rows.length);
    expect(F.direct.converged?.count).toBe(F.direct.rows.length);
  });
  it("another header yields no rows", () => {
    expect(parseScalarTable(FX.bubble.replace("f(T)", "g(T)")).rows).toEqual([]);
    expect(parseLoopTable(FX.newton.replace("|r|2 (relative)", "|r|1")).rows).toEqual([]);
    expect(parseLoopTable(undefined).rows).toEqual([]);
  });
  it("the stderr prefix of the browser worker is removed", () => {
    const prefixed = FX.newton.split("\n").map((l: string) => `[stderr] ${l}`).join("\n");
    expect(parseLoopTable(prefixed).rows).toEqual(parseLoopTable(FX.newton).rows);
  });
  it("the declared tolerance is read from the solver dictionary", () => {
    expect(F.recycleTol).toBe(Number(FX.recycleTolDeclared));
    expect(declaredTol("recycleTol 1e-8;")).toBe(1e-8);
    expect(declaredTol(undefined)).toBeNull();
  });
  it("the run with an iteration limit of one prints the sentence of non-convergence", () => {
    expect(F.failedSentence).toBe("The run did not converge.");
  });
});

describe("(b) the relations on the tables", () => {
  it("the printed correction is -f / (df/dT) on every row but the last", () => {
    for (const r of F.scalar.rows.slice(0, -1)) expect(impliedStep(r).relDiff).toBeLessThan(2e-4);
  });
  it("the order of the scalar Newton table settles near two", () => {
    expect(F.scalarOrders.length).toBe(3);
    expect(F.scalarOrders.at(-1)!).toBeGreaterThan(1.9);
    expect(F.scalarOrders.at(-1)!).toBeLessThan(2.1);
  });
  it("direct substitution contracts by about one half per iteration, order near one", () => {
    expect(F.directRatios.at(-1)!).toBeGreaterThan(0.4);
    expect(F.directRatios.at(-1)!).toBeLessThan(0.55);
    expect(F.directOrders.at(-1)!).toBeGreaterThan(0.9);
    expect(F.directOrders.at(-1)!).toBeLessThan(1.1);
  });
  it("the three solvers reach their tolerances in the counts the verdicts state", () => {
    expect(F.iterations.newton).toBe(F.newton.converged!.count);
    expect(F.iterations.newton!).toBeLessThan(F.iterations.wegstein!);
    expect(F.iterations.wegstein!).toBeLessThanOrEqual(F.iterations.direct!);
  });
  it("the mass of the Newton run closes", () => {
    expect(F.massClosurePct).toBeCloseTo(100, 3);
  });
  it("a norm below the declared tolerance is the criterion the verdict reports", () => {
    expect(F.newton.converged!.norm).toBeLessThan(F.recycleTol!);
  });
});

describe("(c) the anchor rows are the case's expected file", () => {
  it("every recorded row equals the anchor row and the golden row of the expected file", () => {
    const text = readFileSync(join(REPO, "tutorials/props/electrolyte/borate01_felmyWeare/expected"), "utf-8");
    const gold = new Map<string, number>(), anchors = new Map<string, [number, number]>();
    for (const l of text.split("\n")) {
      if (!l.startsWith("diag")) continue;
      const c = l.trim().split(/\s+/);
      const key = `${c[1]} ${c[2]}`;
      if (c[5] === "anchor") anchors.set(key, [Number(c[3]), Number(c[4])]);
      else if (c.length >= 5) gold.set(key, Number(c[3]));
    }
    expect(ANCHOR_ROWS.length).toBe(anchors.size);
    for (const r of ANCHOR_ROWS) {
      const k = `${r.name} ${r.key}`;
      expect([r.published, r.tolerance]).toEqual(anchors.get(k));
      expect(r.engine).toBe(gold.get(k));
    }
  });
  it("the picked row lies inside its declared tolerance", () => {
    expect(F.anchor!.judged.inside).toBe(true);
    expect(judgeAnchor({ name: "x", key: "y", published: 1, tolerance: 0.01, engine: 1.05 }).inside).toBe(false);
  });
});

describe("(d) the problems close", () => {
  it("problem 1: Newton on the cubic reaches the root with order near two", () => {
    const c = solveCubic();
    expect(c.root).toBeCloseTo(2.0945514815, 9);
    expect(c.rows[0]!.dx).toBeCloseTo(-(8 - 4 - 5) / (12 - 2), 12);
    expect(c.orders.length).toBeGreaterThan(0);
    expect(c.orders[0]!).toBeGreaterThan(1.8);
  });
  it("problem 2: the predicted count is within three of the counted", () => {
    const x = solveFixed();
    expect(x.factor).toBeCloseTo(Math.sin(0.7390851332), 6);
    expect(Math.abs(x.predicted - x.counted)).toBeLessThanOrEqual(3);
  });
  it("problem 3: the difference, the temperature equivalent and the ratio", () => {
    const m = solveMeasurement();
    expect(m.z).toBeCloseTo(-2.2, 12);
    expect(m.uT).toBeCloseTo(0.5 / 3.6, 12);
    expect(m.ratio).toBeCloseTo(m.uT / 1e-6, 6);
  });
  it("every problem has a worked solution of lines and a stated error", () => {
    const s = problemSolutions();
    for (const p of EQUATIONS_PROBLEMS) { expect(s[p.n]!.lines.length).toBeGreaterThan(1); expect(s[p.n]!.error.length).toBeGreaterThan(20); }
  });
  it("orderEstimates of an exact quadratic sequence is two", () => {
    expect(orderEstimates([0.1, 0.01, 0.0001, 1e-8])[1]).toBeCloseTo(2, 9);
  });
});

describe("(e) one quantity, one value", () => {
  const html = (() => {
    const tree = createElement(MantineProvider, null,
      createElement(OriginWordsProvider, null, createElement(EquationsToResultTool as never, {
        results: { bubble: { log: FX.bubble } as never, newton: { log: FX.newton, reportFiles: { "reports/balances/massBalance.csv": FX.massReport } } as never,
          wegstein: { log: FX.wegstein } as never, direct: { log: FX.direct } as never, failed: { log: FX.failed } as never },
      } as never)));
    return renderToStaticMarkup(tree);
  })();
  it("the opening and the loop card print the same counts", () => {
    expect(html).toContain(`in ${F.scalar.iterations} iterations`);
    expect(html).toContain(`${F.iterations.newton} Newton iterations`);
    expect(html).toContain(`${F.iterations.direct} of direct substitution`);
  });
  it("the figure draws one point per parsed row", () => {
    const t = figureTraces(F);
    expect(t.map((x) => x.id)).toEqual(["bubble", "newton", "wegstein", "direct"]);
    expect(t[0]!.pts.length).toBe(F.scalar.rows.length);
    expect(t[3]!.pts.length).toBe(F.direct.rows.length);
  });
  it("every number of the cards is marked engine or page", () => {
    const cells = html.match(/data-number-of="[a-z]+"/g) ?? [];
    expect(cells.length).toBeGreaterThan(40);
    for (const c of cells) expect(["engine", "page"]).toContain(c.slice(16, -1));
  });
});

describe("(f) the wiring", () => {
  it("eight steps, seven homes, newton-method homed in step 3 (M8)", () => {
    expect(EQUATIONS_STEPS.length).toBe(8);
    const ids = EQUATIONS_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(ids.sort()).toEqual(["convergence-criterion", "fixed-point-iteration", "initial-estimate", "measurement-uncertainty", "newton-method", "order-of-convergence", "residual"]);
    expect(EQUATIONS_STEPS[2]!.body).toContain("Newton's method uses the slope");
    expect(EQUATIONS_STEPS[2]!.body).not.toContain("{@newton-method|");
    expect(EQUATIONS_LIMITS.length).toBe(5);
    expect(EQUATIONS_VARIANTS.length).toBe(6);
  });
  it("registry entry, theory label and tree", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "equations-to-result")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe("sec:equations-to-result");
    const tree = JSON.stringify(CURRICULUM_TREE);
    expect(tree).toContain('"tool":"equations-to-result"');
    expect(tree).not.toContain('"toWrite":"equations-to-result"');
    expect(tree).toContain('"entry":"equations-to-result"');
    expect(readFileSync(join(REPO, "docs/theoryGuide.tex"), "utf-8")).toContain("\\label{sec:equations-to-result}");
  });
  it("the blocks give every step a section and end with the problems", () => {
    const n = (x: unknown): never => x as never;
    const b = equationsBlocks({ scalar: n(1), implied: n(1), loop: n(1), order: n(1), tolerance: n(1), failed: n(1), anchor: n(1), variants: n(1), problems: n(1) });
    expect(b.length).toBe(EQUATIONS_STEPS.length + 1);
    expect(b.at(-1)!.id).toBe("problems");
  });
});
