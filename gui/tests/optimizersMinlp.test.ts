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
  The engine side of the chapter `minlp` (C1001; its own chapter since C1059).

  WHAT IS HELD.  (1) Every golden number of the generated table equals the
  case's `expected` row (the table is read, never typed).  (2) The hand
  checks H1-H8 of the design, each against an independent computation here.
  (3) The count of ordinary columns of MT1 by an enumeration written HERE with
  the engine's three refusals (the citation `relaxAdmissible`), equal
  to the generator's and to the closed sum of squares.  (4) Step 18 of `optimizers` and the column of 1993 in `minlp`
  show the same objective, from one function.  (5) The quiz keys are the
  computed values.  (6) The new citations hold their source lines.  (7) The
  recorded runs (optim14 whole, the paper's design, optim17 by both searches)
  agree with the golden rows and are drawn.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { INTEGER_FAMILIES, MINLP_LIMITS, MINLP_PROBLEMS, MINLP_QUIZ, MINLP_RECALL, MINLP_STEPS } from "../src/ui/methods/minlpLesson.js";
import { CITATIONS, MT1_LOG, MT1_RECORD, OPT_MADS_STEPS } from "../src/ui/methods/optimizersLesson.js";
import {
  MINLP_TABLE as T, MT1_PAPER, P2_INPUT, enumerationAgainstMads, f3, halfTray, integerCosts, integerSearchFacts, mt1Counts, mt1Facts, mt1Split, mt1Start,
  mt1Visited, neighbourhood, optim06BoxValues, problemSplit, stageBlock, thousands,
} from "../src/ui/methods/optimizersMinlpFacts.js";

const ROOT = new URL("../../", import.meta.url);
const text = (rel: string): string => readFileSync(new URL(rel, ROOT), "utf-8");
const DIR = "tutorials/steady/optimisation/";

function expectedRow(c: string, kind: string, name: string, key: string): number {
  for (const ln of text(`${DIR}${c}/expected`).split("\n")) {
    const p = ln.trim().split(/\s+/);
    if (p[0] === kind && p[1] === name && p[2] === key) return Number(p[3]);
  }
  throw new Error(`no row ${kind} ${name} ${key} in ${c}`);
}

describe("the generated table is the cases' golden rows", () => {
  it("every golden number equals the expected file", () => {
    let n = 0;
    for (const [id, rows] of Object.entries(T.golden)) {
      const c = (T.cases as Record<string, string>)[id]!;
      for (const [key, v] of Object.entries(rows as Record<string, number>)) {
        const m = /^(feed\d)_F$/.exec(key);
        const k = /^search_(.+)$/.exec(key);
        expect(v, `${id} ${key}`).toBe(m ? expectedRow(c, "stream", m[1]!, "F") : k ? expectedRow(c, "kpi", "integerSearch", k[1]!) : expectedRow(c, "kpi", "column01", key));
        n += 1;
      }
    }
    expect(n).toBeGreaterThanOrEqual(20);
  });
});

describe("hand checks H1 to H8", () => {
  const m = mt1Facts(), c = mt1Counts(), v = mt1Visited(), s = mt1Split();

  it("H1: the objective of the best column in both forms, against the paper", () => {
    expect(m.objectiveEngine).toBeCloseTo(T.golden.optim14.R + 26, 12);
    expect(f3(m.objectiveEngine)).toBe("27.890");
    expect(f3(m.objectivePaperForm)).toBe("26.890");
    expect(m.ratioToPaper).toBeCloseTo(0.8774, 4);
    expect(m.percentBelowPaper.toFixed(1)).toBe("12.3");
    //  the recorded run printed the same objective
    expect(m.objectiveEngine).toBeCloseTo(MT1_LOG.best.objective, 7);
  });

  it("H2: the split by the balance equals the golden distillate to its tolerance, and D + B closes", () => {
    expect(s.byBalance.F).toBe(100);
    expect(s.byBalance.lightFed).toBe(35);
    expect(s.byBalance.D).toBeCloseTo(100 * (0.35 - 0.001) / (0.999 - 0.001), 12);
    expect(Math.abs(s.byBalance.D - s.goldenD) / s.goldenD).toBeLessThan(1e-4);
    expect(s.goldenSum).toBeCloseTo(100, 6);
    expect(s.byBalance.D.toFixed(2)).toBe(MT1_PAPER.distillate_kmol_h.toFixed(2));
  });

  it("H3: the feed stages in the bottom numbering", () => {
    expect(m.feedFromBottom).toBe(11);
    expect(m.feedsFromBottom).toEqual([11, 15]);
    expect(m.feedsFromTop[0]).toBe(m.feedStageTop);
  });

  it("H4: the columns of the posed problem, enumerated here by the engine's three refusals", () => {
    const d = T.declared.optim14;
    const Nsup = d.nSuperstructure;
    const feeds = Object.values(d.feedCandidates);
    let n = 0;
    for (let N2 = 1; N2 <= Nsup; N2 += 1) {
      if (N2 < 3) continue;                                         // "fewer than 3 stages"
      if (!d.refluxCandidates.includes(Nsup - N2 + 1)) continue;    // reflux on a declared candidate
      for (let b1 = 1; b1 <= Nsup; b1 += 1) {
        for (let b2 = 1; b2 <= Nsup; b2 += 1) {
          const ok = [b1, b2].every((b, k) => {
            const st = N2 - b + 1;
            return st >= 2 && st <= N2 && feeds[k]!.includes(Nsup - b + 1);
          });
          if (ok) n += 1;
        }
      }
    }
    expect(n).toBe(c.columns);
    expect(c.byFormula).toBe(c.columns);
    expect(thousands(c.columns)).toBe("17 575");
    expect(c.relaxationVariables).toBe(114);
    //  the run's own listing gives the same count
    const sh = T.mt1Head.shares;
    expect(T.mt1Head.variables.length + sh.reflux.count + sh.feed1.count + sh.feed2.count).toBe(c.relaxationVariables);
  });

  it("H5: the neighbourhood of a fractional and of an integral relaxed count", () => {
    expect(v.counts).toEqual([24, 25, 26, 27]);
    expect(v.tuples).toBe(36);
    //  the recorded run: every row of the rule is run or skipped, and the best is the least feasible count
    expect(v.rows.map((r) => r.stages)).toEqual(v.counts);
    expect(v.ran + v.skipped).toBe(v.tuples);
    expect(v.ran).toBe(27);
    expect(v.optimisationsRun).toBe(54);
    expect(v.percentOfSpace.toFixed(2)).toBe("0.15");
    expect(v.skippedCounts).toEqual([24]);
    expect(v.infeasibleCounts).toEqual([25]);
    expect(v.feasibleCounts).toEqual([26, 27]);
    expect(m.nStages).toBe(Math.min(...v.feasibleCounts));
    expect(v.rows.find((r) => r.stages === m.nStages)!.leastR).toBeCloseTo(m.R, 6);
    expect(v.countsAboveToPaper).toBe(3);
    //  the Theory Guide's Biegler variant: an integral count, one moving feed, 18 runs
    const b = neighbourhood(8, 1);
    expect(b.counts).toEqual([7, 8, 9]);
    expect(b.optimisations).toBe(18);
    expect(neighbourhood(13.5, 0).counts).toEqual([12, 13, 14, 15]);   // F1: four counts for a fractional one
  });

  it("H6: MADS ends 0.088 % above the enumeration, on the same stage count", () => {
    const e = enumerationAgainstMads();
    expect(e.ratio.toFixed(5)).toBe("1.00088");
    expect(e.sameStages).toBe(true);
  });

  it("H7: the product and the lattice neighbours", () => {
    expect(optim06BoxValues()).toBe(7);
    expect([1, 2, 3].map((p) => integerCosts(p, 7).product)).toEqual([7, 49, 343]);
    expect([1, 2, 3].map((p) => integerCosts(p, 7).neighbours)).toEqual([2, 8, 26]);
  });

  it("H8: the relaxation's start by hand", () => {
    const st = mt1Start();
    expect(st.activeStages).toBe(20.5);
    expect(st.objective).toBeCloseTo(22.3, 12);
    expect(st.refluxStart).toBe(T.declared.optim14.refluxStart);
  });

  it("the paper's design in the case's model costs more than the best column, and nearly the paper's reflux ratio", () => {
    expect(m.paperDesign.stages).toBe(MT1_PAPER.stages);
    expect(T.mt1PaperDesign.feedsFromBottom).toEqual([...MT1_PAPER.feedsFromBottom]);
    expect(m.paperDesign.R.toFixed(4)).toBe("1.6204");
    expect(f3(m.paperDesign.objectiveEngine)).toBe("31.620");
    expect(m.paperDesign.objectiveEngine).toBeGreaterThan(m.objectiveEngine);
    expect(m.paperDesign.D_kmol_h).toBeCloseTo(s.byBalance.D, 3);
  });

  it("optim17: the neighbourhood and the exhaustive search end on the golden design", () => {
    const q = integerSearchFacts(), g = T.golden.optim17;
    expect(q.combinations).toBe((q.stages.max - q.stages.min + 1) * (q.feeds.max - q.feeds.min + 1));
    expect(q.combinations).toBe(550);
    expect(q.near.subproblems).toBe(g.search_subproblems);
    expect(q.all.subproblems).toBe(q.combinations);
    expect(q.sameDesign).toBe(true);
    for (const r of [q.near, q.all]) {
      expect([r.best.stages, r.best.feed]).toEqual([g.nStages, g.feedStage]);
      expect(r.best.objective).toBeCloseTo(g.nStages + q.weightVstrip * g.V_strip, 4);
      expect(r.byStatus.solved + r.byStatus.infeasible + r.byStatus.failed).toBe(r.subproblems);
    }
    expect(q.near.claim).toMatch(/^No combination that differs by one .* LOCAL optimum/);
    expect(q.all.claim).toMatch(/^Every combination was tried/);
    //  tried is not solved: the combinations with no state are counted, and the feed outside the column explains a part
    expect(q.all.unknown).toBe(q.all.byStatus.failed);
    let outside = 0;
    for (let N = q.stages.min; N <= q.stages.max; N += 1) for (let f = q.feeds.min; f <= q.feeds.max; f += 1) if (f >= N) outside += 1;
    expect(q.feedOutside).toBe(outside);
    expect(q.all.unknown).toBeGreaterThanOrEqual(outside);
    for (const r of T.integerSearch.neighbourhood.rows) if (r.feed >= r.stages) expect(r.status).toBe("failed");
    //  no row beside the best is better
    expect(q.secondBest.objective!).toBeGreaterThan(q.all.best.objective);
  });

  it("the stage blocks and the recorded run of a count with a fraction", () => {
    expect(stageBlock(12).unknowns).toBe(84);
    expect(stageBlock(13).unknowns).toBe(91);
    const h = halfTray();
    expect(h.written).toBe(12.5);
    expect(h.wholePart).toBe(true);
    expect(h.exitCode).toBe(0);
  });
});

describe("one quantity, one value", () => {
  it("step 18 of `optimizers` and the column of 1993 in `minlp` print the same objective, and the Theory Guide table's rounding agrees", () => {
    const s18 = OPT_MADS_STEPS.find((s) => s.n === 18)!.body, sMt1 = MINLP_STEPS.find((s) => s.n === 5)!.body;
    const m = mt1Facts();
    for (const body of [s18, sMt1]) {
      expect(body).toContain(f3(m.objectiveEngine));
      expect(body).toContain(f3(m.objectivePaperForm));
    }
    expect(s18).toContain("114 variables");
    expect(MT1_RECORD.rows.find((r) => r.what.startsWith("objective"))!.choupo).toBe(f3(m.objectivePaperForm));
    expect(MT1_RECORD.rows.find((r) => r.what.startsWith("objective"))!.paper).toBe(String(MT1_PAPER.objective));
    expect(MT1_RECORD.rows.find((r) => r.what.startsWith("best design"))!.paper).toBe(String(MT1_PAPER.stages));
    expect(MT1_RECORD.rows.find((r) => r.what.startsWith("feeds"))!.paper).toBe(MT1_PAPER.feedsFromBottom.join(", "));
  });

  it("the case header says 114 variables", () => {
    expect(text(`${DIR}optim14_column_relaxation_mt1/system/flowsheetDict`)).toContain("(114 variables with R and D)");
  });
});

describe("quiz, recall, problems, families", () => {
  it("six questions, keys computed", () => {
    expect(MINLP_QUIZ).toHaveLength(6);
    const q = (id: string) => MINLP_QUIZ.find((x) => x.id === id)!;
    expect(q("q-minlp-product").options[q("q-minlp-product").correct]).toBe(String(integerCosts(2, optim06BoxValues()).product));
    expect(new Set(q("q-minlp-product").options).size).toBe(4);
    expect(q("q-minlp-bound").q).toContain(f3(MT1_LOG.relaxed.objective));
    expect(MT1_LOG.relaxed.objective).toBeLessThan(mt1Facts().objectiveEngine);          // the right sign, and no proof
    expect(q("q-minlp-split").options[q("q-minlp-split").correct]).toContain(mt1Split().byBalance.D.toFixed(2));
    expect(q("q-minlp-whole-box").feedback).toContain(enumerationAgainstMads().vMads.toFixed(7));
    expect(q("q-minlp-edge").q).toContain("24 to 27");
    expect(q("q-minlp-edge").options[q("q-minlp-edge").correct]).toContain("assumption");
    for (const x of MINLP_QUIZ) for (const n of x.steps) expect(MINLP_STEPS.some((s) => s.n === n)).toBe(true);
  });

  it("P1 and P2 are solved by the facts functions", () => {
    expect(MINLP_PROBLEMS).toHaveLength(2);
    expect(MINLP_PROBLEMS[0]!.solution[0]).toContain("= 651");
    const p = problemSplit();
    expect(p.lightFed).toBe(32);
    expect(p.D).toBeCloseTo(100 * (0.32 - P2_INPUT.xB) / (P2_INPUT.xD - P2_INPUT.xB), 12);
    expect(p.D.toFixed(2)).toBe("31.82");
    expect(MINLP_PROBLEMS[1]!.solution[1]).toContain("31.82");
    expect(MINLP_RECALL).toHaveLength(4);
  });

  it("six families; every engine row cites lines that hold; the literature row cites none", () => {
    expect(INTEGER_FAMILIES).toHaveLength(6);
    for (const f of INTEGER_FAMILIES) {
      if (f.origin === "reference") expect(f.cites).toHaveLength(0);
      else expect(f.cites.length).toBeGreaterThan(0);
      for (const id of f.cites) expect(CITATIONS.some((c) => c.id === id), id).toBe(true);
    }
  });

  it("the new citations hold their source lines", () => {
    for (const id of ["severalIntegers", "searchUpTo", "searchEvery", "searchNeighbours", "searchUnknown", "optim17", "relaxSkip", "madsAxial", "madsFloor", "madsIntStop", "bayesRound", "relaxCounts", "relaxAdmissible", "relaxBounds", "stageCountRead"]) {
      const c = CITATIONS.find((x) => x.id === id)!;
      expect(text(c.file).split("\n")[c.line - 1], `${c.file}:${c.line}`).toContain(c.contains);
    }
    for (const s of Object.values(T.sentences)) expect(text(s.file).split("\n")[s.line - 1]).toContain(s.text.slice(0, 20));
  });
});

describe("structure", () => {
  it("seven steps, five homes, three limits", () => {
    expect(MINLP_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const homes = MINLP_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(homes).toEqual(["mixed-integer-program", "integer-variable", "continuous-relaxation", "integer-enumeration",
      "integer-neighbourhood"]);
    expect(MINLP_LIMITS.map((l) => l.id)).toEqual(["minlp-local", "minlp-truncation", "minlp-unknown"]);
  });

  it("no slot is left, and the recorded runs are drawn", () => {
    const src = text("gui/src/ui/methods/MinlpCards.tsx");
    expect(src).not.toContain("S-L44");
    for (const a of ["data-minlp-searches", "data-minlp-around", "data-minlp-counts", "data-minlp-paper-design"]) expect(src).toContain(a);
    expect(text("gui/src/ui/methods/MinlpTool.tsx")).toContain("<IntegerSearchCard />");
  });
});
