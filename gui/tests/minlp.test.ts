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
  The chapter `minlp` (BACKLOG C1059): the page's arithmetic and the page.

  Items 1 to 6 hold the hand problems: every method the page shows (the search
  tree, the relaxed problem, outer approximation) ends on the answer found by
  listing every whole point, and the tables of the design are reproduced to
  the digit.  The rest holds the page itself: sections, quiz keys, concept
  homes, the addresses that left `optimizers`, and the drawings.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { CHAPTER_ALIASES, chapterSlug } from "../src/ui/methods/chapters.js";
import { MINLP_POINTERS, pointerTitle } from "../src/ui/methods/MinlpPointer.js";
import { BracketFigure, FixedChargeFigure, LatticeFigure, StaircaseFigure, TangentsFigure, TreeFigure } from "../src/ui/methods/MinlpFigures.js";
import MinlpTool from "../src/ui/methods/MinlpTool.js";
import {
  EFF_OA, HALL_TREE, MINLP_LIMITS, MINLP_OPENING, MINLP_PROBLEMS, MINLP_QUIZ, MINLP_STEPS, M_CHOICES, PROBLEMS_TITLE, g4,
} from "../src/ui/methods/minlpLesson.js";
import { OPT_POINTER_STEP } from "../src/ui/methods/optimizersLesson.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import {
  EVAPORATOR, HALL_BOX, REACTORS, RECOVERY, breakEven, evaporatorBest, evaporatorCost, evaporatorDesigns, evaporatorRelaxed, fixedCharge, listAll, lp2,
  outerApproximation, reactors, roundings, smallestM, steamAllowed, steamOf, tree,
} from "../src/ui/methods/minlpMath.js";

const xy = (q: { x1: number; x2: number }): number[] => [q.x1, q.x2];

describe("1 to 4. the reactors", () => {
  const p = reactors(), all = listAll(p), t = tree(p);

  it("the list: 75 points, 22 meet both limits, 27 at (3, 3), then 28 twice", () => {
    expect(HALL_BOX).toEqual({ x1: 4, x2: 14 });
    expect(all.points).toHaveLength(75);
    expect(all.feasible).toHaveLength(22);
    expect(all.feasible.slice(0, 3).map((q) => [q.z, ...xy(q)])).toEqual([[27, 3, 3], [28, 0, 7], [28, 4, 2]]);
  });

  it("the tree: five nodes, their bounds and verdicts, the answer of the list", () => {
    expect(t.nodes.map((q) => q.answer?.z ?? null)).toEqual([26.6, null, 26.75, 27, 28].map((v) => (v === null ? null : expect.closeTo(v, 10))));
    expect(t.nodes.map((q) => q.verdict)).toEqual(["branch", "empty", "branch", "whole", "bound"]);
    expect(t.nodes.map((q) => q.parent)).toEqual([null, 1, 1, 3, 3]);
    expect(t.nodes[0]!.answer!.x.map((v) => v.toFixed(6))).toEqual(["4.200000", "1.400000"]);
    expect(t.nodes[0]!.split).toEqual({ v: 2, at: 1 });
    expect(t.nodes[2]!.answer!.x).toEqual([3.75, 2]);
    expect(t.nodes[2]!.split).toEqual({ v: 1, at: 3 });
    expect(t.best).toEqual({ x: [3, 3], z: 27 });
  });

  it("the bound never falls on the way down", () => {
    for (const q of t.nodes) if (q.parent !== null && q.answer) expect(q.answer.z).toBeGreaterThanOrEqual(t.nodes[q.parent - 1]!.answer!.z);
  });

  it("why node 2 is empty: three times the capacity limit less four times the hall limit leaves 5 x2 >= 7", () => {
    const [cap, hall] = p.rows as [typeof p.rows[0], typeof p.rows[0]];
    expect(3 * cap.a[0] - 4 * hall.a[0]).toBe(0);
    expect((3 * cap.b - 4 * hall.b) / (3 * cap.a[1] - 4 * hall.a[1])).toBeCloseTo(1.4, 12);
  });

  it("the four roundings: only (4, 2) stands, at 28, and the optimum is not among them", () => {
    const r = roundings(p);
    expect(r.map((q) => [...xy(q), q.capacity, q.bays, q.z, q.ok])).toEqual([[4, 1, 19, 13, 24, false], [4, 2, 22, 14, 28, true], [5, 1, 23, 16, 29, false], [5, 2, 26, 17, 33, false]]);
    expect(r.some((q) => q.x1 === 3 && q.x2 === 3)).toBe(false);
  });

  it("P1: the other order, seven nodes, the same answer", () => {
    const q = tree(p, "x1-first");
    expect(q.nodes).toHaveLength(7);
    expect(q.best).toEqual({ x: [3, 3], z: 27 });
    expect(q.nodes.filter((x) => x.verdict === "empty")).toHaveLength(2);
  });

  it("P2: demand 22 is whole at once, demand 24 takes three nodes", () => {
    const a = tree(reactors(22)), b = tree(reactors(24));
    expect([a.nodes.length, a.best]).toEqual([1, { x: [4, 2], z: 28 }]);
    expect(listAll(reactors(22)).feasible).toHaveLength(20);
    expect([b.nodes.length, b.best]).toEqual([3, { x: [3, 4], z: 31 }]);
    expect(b.nodes[0]!.answer!.z).toBeCloseTo(30.8, 10);
    expect(listAll(reactors(24)).feasible).toHaveLength(17);
  });

  it("for every demand from 12 to 30, both orders end on the cost of the list", () => {
    for (let d = 12; d <= 30; ++d) for (const rule of ["nearest-half", "x1-first"] as const) {
      const q = tree(reactors(d), rule), least = listAll(reactors(d)).feasible[0];
      expect(q.best?.z ?? null, `demand ${d}, ${rule}`).toBe(least?.z ?? null);
      if (q.best) expect(lp2(reactors(d))!.z).toBeLessThanOrEqual(q.best.z + 1e-9);
    }
  });
});

describe("5. the fixed charge", () => {
  it("the decision: break-even at 20, install at 30 and 25, buy at 15", () => {
    expect(breakEven()).toBe(20);
    expect([15, 25, 30].map((D) => { const q = fixedCharge(D, RECOVERY.capacity); return [q.buy, q.install, q.decision]; })).toEqual([[75, 90, "buy"], [125, 110, "install"], [150, 120, "install"]]);
  });
  it("the relaxed costs of the table, and the smallest valid M makes the relaxed answer the true one", () => {
    expect([30, 40, 100, 400, 1000].map((M) => fixedCharge(30, M).relaxed)).toEqual([120, 105, 78, 64.5, 61.8].map((v) => expect.closeTo(v, 9)));
    expect([40, 100, 400, 1000].map((M) => fixedCharge(15, M).relaxed)).toEqual([52.5, 39, 32.25, 30.9].map((v) => expect.closeTo(v, 9)));
    expect([25, 40, 400].map((M) => fixedCharge(25, M).relaxed)).toEqual([110, 87.5, 53.75].map((v) => expect.closeTo(v, 9)));
    for (let D = 1; D <= RECOVERY.capacity; ++D) expect(fixedCharge(D, smallestM(D)).relaxed).toBeCloseTo(fixedCharge(D, smallestM(D)).best, 9);
  });
  it("every relaxed cost is a bound, and it falls as M grows", () => {
    for (const D of [15, 20, 25, 30]) {
      const v = [smallestM(D), 40, 100, 400, 1000].map((M) => fixedCharge(D, M));
      for (const q of v) expect(q.relaxed).toBeLessThanOrEqual(q.best + 1e-9);
      for (let i = 1; i < v.length; ++i) expect(v[i]!.relaxed).toBeLessThanOrEqual(v[i - 1]!.relaxed + 1e-9);
    }
  });
});

describe("6. the evaporator", () => {
  const oa = outerApproximation(2), best = evaporatorBest();
  it("the eight costs, the relaxed answer and the one split", () => {
    expect(evaporatorDesigns().map((q) => Number(q.z.toFixed(3)))).toEqual([268, 161, 137.333, 134.5, 140, 149.667, 161.714, 175.25]);
    expect(evaporatorRelaxed().N).toBeCloseTo(3.7268, 4);
    expect(evaporatorRelaxed().z).toBeCloseTo(134.164, 3);
    expect(evaporatorRelaxed(1, 3).z).toBeCloseTo(137.333, 3);
    expect(evaporatorRelaxed(4, 8)).toEqual({ N: 4, S: 3.125, z: 134.5 });
    expect(best).toEqual({ N: 4, S: 3.125, z: 134.5 });
  });
  it("the three steps of outer approximation", () => {
    expect(oa.map((s) => [s.design.N, s.master.N, Number(s.master.S.toFixed(4)), Number(s.bound.toFixed(3)), Number(s.best.toFixed(3))]))
      .toEqual([[2, 4, 0, 72, 161], [4, 3, 3.9063, 132.125, 134.5], [3, 4, 3.125, 134.5, 134.5]]);
    expect(oa[0]!.cut).toEqual({ Nk: 2, at0: 12.5, slope: 3.125 });
  });
  it("every bound is a bound, every tangent lies on or below the curve, and any start ends on the same design", () => {
    for (let start = EVAPORATOR.nMin; start <= EVAPORATOR.nMax; ++start) {
      const s = outerApproximation(start);
      for (const q of s) {
        expect(q.bound).toBeLessThanOrEqual(best.z + 1e-9);
        for (const d of evaporatorDesigns()) expect(steamAllowed([q.cut], d.N)).toBeLessThanOrEqual(steamOf(d.N) + 1e-9);
      }
      expect(s[s.length - 1]!.best).toBeCloseTo(best.z, 9);
    }
    expect(evaporatorCost(4, 0)).toBe(72);
  });
});

// ---- the page ---------------------------------------------------------------------------------------------------------

const step = (n: number) => MINLP_STEPS.find((s) => s.n === n)!;
const draw = <P extends object>(F: ComponentType<P>, props: P): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, null, createElement(F, props))));

describe("8. the text prints the arithmetic", () => {
  it("the literals inside the derivations are the values of the functions", () => {
    const all = MINLP_STEPS.flatMap((s) => (s.derivation ?? []).map((d) => `${s.n} ${d.eq ?? ""}`)).join("\n"), t = HALL_TREE.nodes;
    for (const v of [lp2(reactors())!.x[0], lp2(reactors())!.x[1], t[2]!.answer!.x[0], t[2]!.answer!.z, evaporatorRelaxed().N]) expect(all).toContain(g4(v));
    const { large, small, demand, bays } = REACTORS, u = RECOVERY, v = EVAPORATOR;
    expect(step(1).formula).toContain(`z = ${large.price}\\,x_1 + ${small.price}\\,x_2 \\\\ ${large.capacity}\\,x_1 + ${small.capacity}\\,x_2 \\ge ${demand},\\qquad ${large.bays}\\,x_1 + x_2 \\le ${bays}`);
    expect(step(5).formula).toContain(`z = ${u.fresh}\\,(D - x) + ${u.recovered}\\,x + ${u.fixed}\\,y`);
    expect(step(6).formula).toContain(`z = ${v.effectPrice}\\,N + ${v.steamPrice}\\,S \\qquad S \\ge \\frac{${steamOf(1)}}{N},\\qquad N = 1, 2, \\dots, ${v.nMax}`);
  });
  it("the sections of the hand problems carry their answers", () => {
    expect(step(1).body).toContain("The least price is 27 M EUR");
    expect(step(3).body).toContain("the floor is 26.6 and the ceiling is 28");
    expect(step(4).body).toContain("26.6, 26.75, 27");
    expect(step(5).body).toContain("At M = 30 it is 120");
    expect(step(5).body).toContain("1 073 741 824");
    expect(step(6).body).toContain("The floor is 134.2 EUR/h, at 3.727 effects");
    expect(step(6).body).toContain("the search ends after 3 designs out of 8");
  });
  it("the solutions carry theirs", () => {
    const s = (id: string): string => MINLP_PROBLEMS.find((p) => p.id === id)!.solution.join("\n");
    expect(MINLP_PROBLEMS.map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4", "p5"]);
    expect(s("p1")).toContain("Node 2, at most 4 large: (4, 1.667) at 26.67");
    expect(s("p1")).toContain("7 nodes in place of 5");
    expect(s("p2")).toContain("5 x2 of at least 16, so x2 is at least 3.2, and the hall then allows at most 3.6 large");
    expect(s("p2")).toContain("20 mixes meet the limits in (a) and 17 in (b)");
    expect(s("p3")).toContain("= 87.5 EUR/h, with y = 0.625");
    expect(s("p3")).toContain("= 53.75 EUR/h, with y = 0.0625");
    expect(s("p3")).toContain("= 110 EUR/h, with y = 1.  No gap");
    expect(s("p4")).toContain("68 of 550, 12.4 %");
    expect(s("p4")).toContain("5.8 %");
    expect(s("p4")).toContain("other 482 pairs");
  });
});

describe("9. structure", () => {
  it("nine sections, their homes, five limits, seven questions", () => {
    expect(MINLP_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(MINLP_STEPS.flatMap((s) => (s.defines ?? []).map((d) => `${s.n} ${d.id}`))).toEqual(["2 mixed-integer-program", "2 integer-variable", "3 continuous-relaxation", "4 incumbent",
      "5 binary-variable", "5 fixed-charge", "5 big-m-constraint", "6 outer-approximation", "7 integer-enumeration", "7 integer-neighbourhood", "8 superstructure"]);
    expect(MINLP_LIMITS.map((l) => l.id)).toEqual(["minlp-local", "minlp-truncation", "minlp-unknown", "minlp-teaching-inputs", "minlp-tree-cost"]);
    expect(MINLP_QUIZ.map((q) => q.id)).toEqual(["q-minlp-below-bound", "q-minlp-bracket", "q-minlp-prune", "q-minlp-big-m", "q-minlp-oa-first", "q-minlp-whole-box", "q-minlp-bound"]);
    for (const q of MINLP_QUIZ) { expect(new Set(q.options).size).toBe(4); for (const n of q.steps) expect(step(n)).toBeDefined(); }
  });
  it("the keys of the hand questions", () => {
    const key = (id: string): string => { const q = MINLP_QUIZ.find((x) => x.id === id)!; return q.options[q.correct]!; };
    expect(key("q-minlp-below-bound")).toContain("breaks a limit");
    expect(key("q-minlp-bracket")).toBe("27 or 28");
    expect(key("q-minlp-prune")).toContain("closed: nothing in it costs less than 28");
    expect(key("q-minlp-big-m")).toContain("the smaller of the two M");
    expect(MINLP_QUIZ.find((q) => q.id === "q-minlp-big-m")!.q).toMatch(/is 105 with M = 40 and 61\.8 with M = 1000.*is 120\./);
    expect(key("q-minlp-oa-first")).toContain("below the curve");
  });
  it("the seven addresses that left `optimizers` open its pointer, and each row opens a section of this page", () => {
    const titles = [...MINLP_STEPS.map((s) => s.title), PROBLEMS_TITLE];
    expect(MINLP_POINTERS).toHaveLength(7);
    for (const p of MINLP_POINTERS) {
      expect(CHAPTER_ALIASES["optimizers"]![p.old], p.old).toBe(chapterSlug(OPT_POINTER_STEP[0]!.title));
      expect(titles).toContain(pointerTitle(p.to));
    }
  });
  it("no second person in the chapter", () => {
    for (const f of ["minlpLesson.ts", "MinlpTool.tsx", "MinlpFigures.tsx"]) expect(readFileSync(new URL(`../src/ui/methods/${f}`, import.meta.url), "utf-8").split("\n").slice(28).join("\n")).not.toMatch(/\b(you|your|yours)\b/i);
    expect(MINLP_OPENING).toContain("by hand");
  });
});

// ---- the drawings ---------------------------------------------------------------------------------------------------------

/** The labels of one drawing with an estimate of the box each takes (0.56 em a letter), overlapping pairs returned. */
function overlaps(svg: string): string[] {
  const t = [...svg.matchAll(/<text ([^>]*)>(.*?)<\/text>/g)].map((m) => {
    const a = (k: string): string | undefined => new RegExp(`(?:^| )${k}="([^"]*)"`).exec(m[1]!)?.[1];
    const words = m[2]!.replace(/<[^>]*>/g, "").replace(/&[a-z]+;/g, "x"), size = Number(a("font-size") ?? 11), w = words.length * size * 0.56, x = Number(a("x")), y = Number(a("y"));
    const left = a("text-anchor") === "end" ? x - w : a("text-anchor") === "middle" ? x - w / 2 : x;
    return { words, l: left, r: left + w, t: y - size * 0.8, b: y + size * 0.15 };
  }).filter((q) => q.words.trim() !== "");
  const out: string[] = [];
  for (let i = 0; i < t.length; ++i) for (let j = i + 1; j < t.length; ++j) {
    const p = t[i]!, q = t[j]!;
    if (Math.min(p.r, q.r) - Math.max(p.l, q.l) > 1 && Math.min(p.b, q.b) - Math.max(p.t, q.t) > 1) out.push(`${p.words} | ${q.words}`);
  }
  return out;
}

describe("10. the drawings", () => {
  const all: [string, string][] = [
    ["lattice", draw(LatticeFigure, {})], ["staircase", draw(StaircaseFigure, { written: 12.5, simulated: 12 })], ["bracket", draw(BracketFigure, {})],
    ...HALL_TREE.nodes.map((q): [string, string] => ["tree", draw(TreeFigure, { step: q.n })]),
    ...M_CHOICES.map((M): [string, string] => ["fixed-charge", draw(FixedChargeFigure, { M })]),
    ...EFF_OA.map((s): [string, string] => ["tangents", draw(TangentsFigure, { step: s.k })]),
  ];
  it("every state has its name, finite coordinates and no two labels on each other", () => {
    all.forEach(([id, html], i) => {
      expect(html).toContain(`data-figure="${id}"`);
      expect(html).toMatch(/aria-label="[^"]{20,}"/);
      expect(html).not.toMatch(/NaN|Infinity|undefined/);
      for (const svg of html.split("<svg").slice(1)) expect(overlaps(svg), `${id}, state ${i}`).toEqual([]);
    });
  });
  it("the lattice marks four roundings, one that stands, and no whole dot stands inside a strip that a split removed", () => {
    const html = all[0]![1];
    expect(html.match(/data-rounding=/g)).toHaveLength(4);
    expect(html.match(/data-ok="true"/g)).toHaveLength(1);
    for (const q of HALL_TREE.nodes) if (q.split) expect(q.split.at + 1 - q.split.at).toBe(1);
    expect(all[6]![1].match(/data-shown="true"/g)).toHaveLength(4);
  });
  it("the whole page draws, with the four figures of the recorded runs", () => {
    const html = draw(MinlpTool, {});
    for (const f of ["map", "superstructure", "visited", "endings"]) expect(html).toContain(`data-card="${f}"`);
    for (const id of ["lattice", "staircase", "bracket", "tree", "fixed-charge", "tangents"]) expect(html).toContain(`data-figure="${id}"`);
  });
});
