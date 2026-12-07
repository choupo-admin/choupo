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
  tearChapter -- the handbook chapter on tear streams (C535).

  Holds what the chapter states against the arithmetic of tearMath: the
  counts of its worked problems, the derivation that the fewest tears of an
  order search equals a minimum feedback arc set (brute force over every
  subset of streams), the invariance of the spectrum of a two-unit loop under
  the cut, the engine's printed counts as the module reads them, and the
  owner's ruling that no user-visible string addresses the reader.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import {
  TEAR_LIMITS, TEAR_OPENING, TEAR_QUIZ, TEAR_STEPS,
} from "../src/ui/methods/tearLesson.js";
import {
  LOOP_J1, LOOP_J2, TEACH_GRAPHS, WEGSTEIN_OVERRIDES, bestOrder, cyclesOf, eig2,
  isInternal, judgeDeclaration, judgePlan, mul2, newtonTearVariables,
  recycleIterations, validOrder, type TeachGraph,
} from "../src/ui/methods/tearMath.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";

const here = dirname(fileURLToPath(import.meta.url));
const read = (f: string): string => readFileSync(resolve(here, "../src/ui/methods", f), "utf8");
const graph = (id: string): TeachGraph => TEACH_GRAPHS.find((g) => g.id === id) as TeachGraph;

describe("the chapter's form", () => {
  it("eight sections, steps 1 to 8, each with a distinct chapter key", () => {
    expect(TEAR_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const keys = TEAR_STEPS.map((s) => chapterSlug(s.title));
    expect(new Set(keys).size).toBe(8);
    expect(keys[0]).toBe("sequential-solution-in-declared-order");
    expect(keys[7]).toBe("plan-validation-and-the-named-refusals");
  });

  it("the opening is a summary that states the criterion and the division of labour", () => {
    expect(TEAR_OPENING).toMatch(/x = G\(x\)/);
    expect(TEAR_OPENING).toMatch(/at or before its producer/);
    expect(TEAR_OPENING).toMatch(/feedback arc set/);
  });

  it("the limits are titled by noun phrases and the tool declares the handbook form", () => {
    for (const l of TEAR_LIMITS) expect(l.title.endsWith("."), l.id).toBe(false);
    expect(read("TearStreamsTool.tsx")).toMatch(/^\s+form: "handbook"/m);
  });

  it("no user-visible string addresses the reader (the owner's ruling, 2026-12-06)", () => {
    const you = /\b(you|your|yours|yourself)\b/i;
    for (const f of ["tearLesson.ts", "TearStreamsTool.tsx", "tearMath.ts"])
      expect(read(f).split("\n").filter((l) => you.test(l)), f).toEqual([]);
  });
});

describe("the problems recomputed", () => {
  const q = (id: string) => TEAR_QUIZ.find((x) => x.id === id)!;
  const right = (id: string): string => q(id).options[q(id).correct] as string;

  it("newton-cost: 2 tears and 5 components give 28 sweeps per Jacobian", () => {
    const nN = 2 * (5 + 2);
    expect(2 * nN).toBe(28);
    expect(right("newton-cost")).toBe("28");
  });

  it("extra-tear: a second tear on 5 components adds 14 sweeps and 8 Wegstein variables", () => {
    expect(2 * (5 + 2)).toBe(14);
    expect(5 + 3).toBe(8);
    expect(right("extra-tear")).toBe("14 sweeps and 8 variables");
  });

  it("invariance: J2 J1 and J1 J2 share trace, determinant and the radius 0.468", () => {
    const a = mul2(LOOP_J2, LOOP_J1), b = mul2(LOOP_J1, LOOP_J2);
    const [la] = eig2(a), [lb] = eig2(b);
    expect(la).toBeCloseTo(lb, 12);
    expect(la.toFixed(3)).toBe("0.468");
    expect(a[0][0] + a[1][1]).toBeCloseTo(b[0][0] + b[1][1], 12);
    expect(right("invariance")).toBe("0.468");
  });

  it("invalid-order: the permuted independent graph is refused as INVALID ORDER on inter", () => {
    const g = graph("independent"), order = [3, 4, 5, 0, 1, 2];
    const v = judgePlan(g, order);
    expect(v.tears).toEqual(["recycleA", "recycleB"]);
    expect(v.orderMistakes.map((b) => b.name)).toEqual(["inter"]);
    const d = judgeDeclaration(g, order, v.tears);
    expect(d.findings.map((f) => f.kind)).toEqual(["INVALID ORDER"]);
    expect(right("invalid-order")).toMatch(/^INVALID ORDER on inter/);
    //  the order the engine prints for the paste: declared position breaks ties
    expect(validOrder(g, v.tears, order)!.map((u) => g.units[u]!.name))
      .toEqual(["mix1", "react1", "sep1", "mix2", "react2", "sep2"]);
  });

  it("the correct options are spread over the positions", () => {
    expect(new Set(TEAR_QUIZ.map((x) => x.correct)).size).toBeGreaterThanOrEqual(3);
  });
});

describe("the minimum number of tears is the minimum feedback arc set (section 6)", () => {
  /** Smallest set of internal streams whose removal leaves the unit graph acyclic. */
  const minFeedbackArcSet = (g: TeachGraph): number => {
    const internal = g.edges.filter(isInternal);
    const acyclic = (removed: Set<string>): boolean => {
      const kept = internal.filter((e) => !removed.has(e.name));
      const sub: TeachGraph = { ...g, edges: kept };
      return cyclesOf(sub).length === 0;
    };
    for (let k = 0; k <= internal.length; ++k) {
      const pick = (from: number, left: number, chosen: string[]): boolean => {
        if (left === 0) return acyclic(new Set(chosen));
        for (let i = from; i < internal.length; ++i)
          if (pick(i + 1, left - 1, [...chosen, internal[i]!.name])) return true;
        return false;
      };
      if (pick(0, k, [])) return k;
    }
    return internal.length;
  };

  for (const g of TEACH_GRAPHS)
    it(`${g.id}: fewest tears over the valid orders equals the minimum feedback arc set`, () => {
      expect(bestOrder(g).fewest).toBe(minFeedbackArcSet(g));
    });

  it("the search sizes quoted in the figures: N_u! orders, and how many are valid", () => {
    expect(TEACH_GRAPHS.map((g) => bestOrder(g).ordersSearched)).toEqual([24, 120, 720]);
    expect(TEACH_GRAPHS.map((g) => bestOrder(g).validOrders)).toEqual([24, 120, 360]);
  });

  it("the shared-stream graph needs 2 tears as declared and 1 in an order with the stream backward", () => {
    const g = graph("shared");
    expect(judgePlan(g, g.declaredOrder).tears).toHaveLength(2);
    expect(bestOrder(g).tears).toEqual(["toReactor"]);
  });
});

describe("the engine's counts, as the module reads them", () => {
  const log = "Recycle outer loop (Newton over 1 tear stream(s), 6 variables):\n"
    + "Recycle converged in 2 Newton iteration(s)  (|r|2 = 6.780e-07).\n";
  it("the printed variable count equals N_t (N_c + 2) for process03_recycle (4 components)", () => {
    expect(newtonTearVariables(log)).toBe(6);
    expect(newtonTearVariables(log)).toBe(judgePlan(graph("rsr"), graph("rsr").declaredOrder).variablesNewton);
    expect(newtonTearVariables("no such line")).toBeNull();
  });
  it("the iteration count is read from the closing line, for either solver", () => {
    expect(recycleIterations(log)).toBe(2);
    expect(recycleIterations("Recycle converged in 10 Wegstein iteration(s)  (|Δtear|2 = 5.454e-06).")).toBe(10);
  });
  it("the Wegstein override is a word override of recycleSolver", () => {
    expect(WEGSTEIN_OVERRIDES).toEqual([{ file: "system/solverDict", key: "recycleSolver", word: "Wegstein" }]);
  });
});
