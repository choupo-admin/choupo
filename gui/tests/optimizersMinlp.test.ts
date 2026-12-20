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
  The group "Integer decisions (MINLP)" of the `optimizers` chapter (C1001).

  WHAT IS HELD.  (1) Every golden number of the generated table equals the
  case's `expected` row (the table is read, never typed).  (2) The hand
  checks H1-H8 of the design, each against an independent computation here.
  (3) The count of ordinary columns of MT1 by an enumeration written HERE with
  the engine's three refusals (the citation `relaxAdmissible`), equal
  to the generator's and to the closed sum of squares.  (4) Steps 18 and 24
  show the same objective, from one function.  (5) The quiz keys are the
  computed values.  (6) The new citations hold their source lines.  (7) The
  two slots are drawn, named, and carry no number of lote 44.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  CITATIONS, INTEGER_FAMILIES, MINLP_PROBLEMS, MINLP_RECALL, MT1_LOG, MT1_RECORD, OPT_MADS_STEPS, OPT_MINLP_LIMITS, OPT_MINLP_QUIZ,
  OPT_MINLP_STEPS,
} from "../src/ui/methods/optimizersLesson.js";
import {
  MINLP_TABLE as T, MT1_PAPER, P2_INPUT, enumerationAgainstMads, f3, halfTray, integerCosts, mt1Counts, mt1Facts, mt1Split, mt1Start,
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
        expect(v, `${id} ${key}`).toBe(m ? expectedRow(c, "stream", m[1]!, "F") : expectedRow(c, "kpi", "column01", key));
        n += 1;
      }
    }
    expect(n).toBeGreaterThanOrEqual(20);
  });
});

describe("hand checks H1 to H8", () => {
  const m = mt1Facts(), c = mt1Counts(), v = mt1Visited(MT1_LOG.relaxed.nActive), s = mt1Split();

  it("H1: the objective of the best column in both forms, against the paper", () => {
    expect(m.objectiveEngine).toBeCloseTo(T.golden.optim14.R + 36, 12);
    expect(f3(m.objectiveEngine)).toBe("37.324");
    expect(f3(m.objectivePaperForm)).toBe("36.324");
    expect(m.ratioToPaper).toBeCloseTo(1.1853, 4);
    expect(m.percentAbovePaper.toFixed(1)).toBe("18.5");
    //  the recorded log of 2026-12-08 printed the same objective
    expect(m.objectiveEngine).toBeCloseTo(MT1_LOG.best.objective, 2);   // the log predates the lote-42 data records: 6.8e-4 apart
  });

  it("H2: the split by the balance equals the golden distillate to its tolerance, and D + B closes", () => {
    expect(s.byBalance.F).toBe(100);
    expect(s.byBalance.lightFed).toBe(35);
    expect(s.byBalance.D).toBeCloseTo(100 * (0.35 - 0.001) / (0.999 - 0.001), 12);
    expect(Math.abs(s.byBalance.D - s.goldenD) / s.goldenD).toBeLessThan(1e-4);
    expect(s.goldenSum).toBeCloseTo(100, 6);
    expect(s.byBalance.D.toFixed(2)).toBe(MT1_PAPER.distillate_kmol_h.toFixed(2));
  });

  it("H3: the feed stage in the bottom numbering", () => {
    expect(m.feedFromBottom).toBe(13);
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
    expect(v.counts).toEqual([36, 37, 38, 39]);
    expect(v.tuples).toBe(36);
    expect(v.optimisations).toBe(72);
    expect(v.percentOfSpace.toFixed(2)).toBe("0.20");
    expect(v.bestOnLowerEdge).toBe(true);
    expect(v.countsBelowToPaper).toBe(6);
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
  it("steps 18 and 24 print the same objective, and the Theory Guide table's rounding agrees", () => {
    const s18 = OPT_MADS_STEPS.find((s) => s.n === 18)!.body, s24 = OPT_MINLP_STEPS.find((s) => s.n === 24)!.body;
    const m = mt1Facts();
    for (const body of [s18, s24]) {
      expect(body).toContain(f3(m.objectiveEngine));
      expect(body).toContain(f3(m.objectivePaperForm));
    }
    expect(s18).toContain("114 variables");
    expect(MT1_RECORD.rows.find((r) => r.what.startsWith("objective"))!.at100).toBe(f3(m.objectivePaperForm));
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
    expect(OPT_MINLP_QUIZ).toHaveLength(6);
    const q = (id: string) => OPT_MINLP_QUIZ.find((x) => x.id === id)!;
    expect(q("q-minlp-product").options[q("q-minlp-product").correct]).toBe(String(integerCosts(2, optim06BoxValues()).product));
    expect(new Set(q("q-minlp-product").options).size).toBe(4);
    expect(q("q-minlp-bound").q).toContain(f3(MT1_LOG.relaxed.objective));
    expect(MT1_LOG.relaxed.objective).toBeGreaterThan(mt1Facts().objectiveEngine);       // the wrong sign for a bound
    expect(q("q-minlp-split").options[q("q-minlp-split").correct]).toContain(mt1Split().byBalance.D.toFixed(2));
    expect(q("q-minlp-whole-box").feedback).toContain(enumerationAgainstMads().vMads.toFixed(7));
    expect(q("q-minlp-edge").q).toContain("36 to 39");
    for (const x of OPT_MINLP_QUIZ) for (const n of x.steps) expect(OPT_MINLP_STEPS.some((s) => s.n === n)).toBe(true);
  });

  it("P1 and P2 are solved by the facts functions", () => {
    expect(MINLP_PROBLEMS).toHaveLength(2);
    expect(MINLP_PROBLEMS[0]!.solution[0]).toContain("= 488");
    const p = problemSplit();
    expect(p.lightFed).toBe(32);
    expect(p.D).toBeCloseTo(100 * (0.32 - P2_INPUT.xB) / (P2_INPUT.xD - P2_INPUT.xB), 12);
    expect(p.D.toFixed(2)).toBe("31.82");
    expect(MINLP_PROBLEMS[1]!.solution[1]).toContain("31.82");
    expect(MINLP_RECALL).toHaveLength(4);
  });

  it("five families; every engine row cites lines that hold; the literature row cites none", () => {
    expect(INTEGER_FAMILIES).toHaveLength(5);
    for (const f of INTEGER_FAMILIES) {
      if (f.origin === "reference") expect(f.cites).toHaveLength(0);
      else expect(f.cites.length).toBeGreaterThan(0);
      for (const id of f.cites) expect(CITATIONS.some((c) => c.id === id), id).toBe(true);
    }
  });

  it("the new citations hold their source lines", () => {
    for (const id of ["secondInteger", "madsFloor", "madsIntStop", "bayesRound", "relaxCounts", "relaxAdmissible", "relaxBounds", "stageCountRead"]) {
      const c = CITATIONS.find((x) => x.id === id)!;
      expect(text(c.file).split("\n")[c.line - 1], `${c.file}:${c.line}`).toContain(c.contains);
    }
    for (const s of Object.values(T.sentences)) expect(text(s.file).split("\n")[s.line - 1]).toContain(s.text.slice(0, 20).replace("OptimizationDriver: ", ""));
  });
});

describe("structure and the slots", () => {
  it("steps 20 to 26, seven homes, three limits", () => {
    expect(OPT_MINLP_STEPS.map((s) => s.n)).toEqual([20, 21, 22, 23, 24, 25, 26]);
    const homes = OPT_MINLP_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(homes).toEqual(["mixed-integer-program", "integer-variable", "continuous-relaxation", "integer-enumeration",
      "integer-neighbourhood", "global-optimum", "local-optimum"]);
    expect(OPT_MINLP_LIMITS.map((l) => l.id)).toEqual(["minlp-local", "minlp-truncation", "minlp-lote44"]);
  });

  it("the two slots are named in the cards and carry no result of lote 44", () => {
    const src = text("gui/src/ui/methods/OptimizersMinlpCards.tsx");
    for (const id of ["S-L44a", "S-L44b"]) expect(src).toContain(`<Slot id="${id}"`);
    expect(src).not.toMatch(/optim17[^.]*\d+\.\d+/);
  });
});
