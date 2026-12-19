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
  The Front-End Loading EduTool (C58), held to the tree.

  THE AACE TABLE HAS ONE HOME, src/postProcessing/EstimateClass.H, and this
  page carries a transcription because a browser cannot include a C++
  header.  The first block parses the header and requires every field of
  every class to agree -- the move bin/curate/check_estimate_class.py makes
  for the prose copy in docs/design-heuristics.md.  Without it this would be
  a third home held by nothing, which is how the table came to disagree with
  itself once already.

  The rest holds what the page QUOTES: the overlap and the separating ratios
  it states in prose (computed from the parsed header, never typed), the two
  reactor volumes (to the ammonia ladder's goldens), the deliverable matrix
  and the stage table (to the research record), and every case and EduTool
  the stage map names (to the tree and the registry).
\*---------------------------------------------------------------------------*/

import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  AACE_CLASSES, DELIVERABLE_ROWS, FEL_NUMBERINGS, FEL_STAGES, RECORDED_LADDER,
  RECORDED_STAGE_CASES, bandOf, bestEqualsWorst, decide, firstSeparatingClass,
  normalCdf, orderProbability, separatingRatio,
} from "../src/ui/methods/frontEndLoading.js";
import {
  FEL_LIMITS, FEL_OPENING, FEL_QUIZ, FEL_STEPS,
} from "../src/ui/methods/frontEndLoadingLesson.js";
import { DEFAULT_A, DEFAULT_B } from "../src/ui/methods/FrontEndLoadingTool.js";
import { texParses } from "../src/ui/methods/lessonTex.js";
import {
  METHOD_DISCIPLINES, METHOD_TOOLS,
} from "../src/ui/methods/registry.js";

const tree = (rel: string): string =>
  readFileSync(new URL(`../../${rel}`, import.meta.url), "utf-8");
const inTree = (rel: string): boolean =>
  existsSync(new URL(`../../${rel}`, import.meta.url));

const HEADER = tree("src/postProcessing/EstimateClass.H");
const RECORD = tree("docs/design/how-a-process-design-is-staged.md");
const prose = (s: string): string => s.replace(/\s+/g, " ").trim();
const step = (n: number): string => prose(FEL_STEPS.find((s) => s.n === n)!.body);

/** The header's rows: {cls, maturity lo/hi, L narrow/wide, H narrow/wide,
 *  "endUsage", "methodology"}. */
function headerRows() {
  const num = String.raw`\s*([-+]?[\d.]+)\s*,`;
  const re = new RegExp(String.raw`\{\s*(\d)\s*,` + num.repeat(6)
    + String.raw`\s*"([^"]*)"\s*,\s*"([^"]*)"\s*\}`, "g");
  return [...HEADER.matchAll(re)].map((m) => ({
    cls: Number(m[1]),
    maturityLo: Number(m[2]), maturityHi: Number(m[3]),
    accLoNarrow: Number(m[4]), accLoWide: Number(m[5]),
    accHiNarrow: Number(m[6]), accHiWide: Number(m[7]),
    endUsage: m[8], methodology: m[9],
  }));
}

describe("the AACE transcription is the engine's one home, field by field", () => {
  it("parses five classes out of EstimateClass.H", () => {
    //  A parse that finds nothing must fail, not compare an empty list.
    expect(headerRows().map((r) => r.cls)).toEqual([5, 4, 3, 2, 1]);
  });

  it("every field of every class agrees", () => {
    expect(AACE_CLASSES.map((r) => ({ ...r }))).toEqual(headerRows());
  });

  it("the line ranges the module cites are where the table is", () => {
    const lines = HEADER.split("\n");
    //  frontEndLoading.ts cites EstimateClass.H:99-115 for the rows.
    expect(lines[98]).toMatch(/static const std::vector<Row> t = \{/);
    expect(lines[99]).toMatch(/^\s*\{5,/);
    expect(lines[114]).toMatch(/^\s*\};/);
    //  The lesson cites :46-53 for the announced pessimistic-corner default.
    const cited = lines.slice(45, 53).join(" ");
    expect(cited).toContain("PESSIMISTIC CORNER");
    expect(cited).toContain("ANNOUNCES");
  });
});

describe("what the lesson says about the table is computed from it", () => {
  it("the overlap is exact: 5's best is 3's worst, 4's best is 2's worst", () => {
    expect(bestEqualsWorst()).toEqual([[5, 3], [4, 2]]);
    expect(step(4)).toContain("\\(i=5, j=3\\) (-20 %, +30 %)");
    expect(step(4)).toContain("\\(i=4, j=2\\) (-15 %, +20 %)");
  });

  it("the two separating ratios step 6 quotes are the table's", () => {
    const c4 = AACE_CLASSES.find((r) => r.cls === 4)!;
    const c3 = AACE_CLASSES.find((r) => r.cls === 3)!;
    expect(separatingRatio(c4, "pessimistic")).toBeCloseTo(1.5 / 0.7, 12);
    expect(separatingRatio(c3, "optimistic")).toBeCloseTo(1.1 / 0.9, 12);
    expect(step(6)).toContain("1.5/0.7");
    expect(step(6)).toContain("more than twice A");
    expect(1.5 / 0.7).toBeGreaterThan(2);
    expect(step(6)).toContain("1.1/0.9");
  });

  it("step 6: separated bands are SUFFICIENT, not NECESSARY (C112 point 9)", () => {
    //  Emphasis capitals lowered (DEV.md 4c C277); the claim is unchanged.
    expect(step(6)).toContain("sufficient to decide, not necessary");
    expect(step(6)).toContain("is not a probability distribution");
    expect(step(6)).toContain("the difference is known better than either total");
    expect(step(6)).toContain("expected cost and risk");
    expect(step(6)).toContain("follows the maturity of the definition");
    const f = FEL_STEPS.find((s) => s.n === 6)!.formula!;
    expect(f).toContain(String.raw`\text{(sufficient, not necessary)}`);
    expect(texParses(f)).toBe(true);
  });

  it("overlapping bands can still be decided: a SHARED error keeps the order", () => {
    //  A = 100, B = 120 at Class 4's pessimistic corner: the bands overlap, so
    //  the range-end test says nothing.  But if the error is one factor common
    //  to both (same team, same prices, same method), every outcome inside
    //  the band keeps B dearer -- the difference is decided while the bands
    //  are not.
    const c4 = AACE_CLASSES.find((r) => r.cls === 4)!;
    const v = decide(100, 120, "pessimistic").find((x) => x.cls === 4)!;
    expect(v.separated).toBe(false);
    expect(v.a.hi).toBeGreaterThan(v.b.lo);
    const band = bandOf(1, c4, "pessimistic");
    for (let k = 0; k <= 100; ++k) {
      const factor = band.lo + (k / 100) * (band.hi - band.lo);
      expect(120 * factor - 100 * factor).toBeGreaterThan(0);
    }
  });

  it("overlapping bands can still make A very probably cheaper", () => {
    //  Read each Class 4 optimistic band of A = 100, B = 130 as the 10-90 %
    //  interval of an independent normal (an illustration: the standard
    //  gives no shape).  The bands overlap, and P(A < B) is still ~0.9.
    const c4 = AACE_CLASSES.find((r) => r.cls === 4)!;
    const a = bandOf(100, c4, "optimistic"), b = bandOf(130, c4, "optimistic");
    expect(a.hi).toBeGreaterThan(b.lo);
    const z90 = 1.2815515655;
    const sA = (a.hi - a.lo) / (2 * z90), sB = (b.hi - b.lo) / (2 * z90);
    const mA = (a.hi + a.lo) / 2, mB = (b.hi + b.lo) / 2;
    const z = (mB - mA) / Math.hypot(sA, sB);
    //  Phi(z) through the Abramowitz-Stegun 7.1.26 erf, ample here.
    const erf = (x: number) => {
      const t = 1 / (1 + 0.3275911 * Math.abs(x));
      const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t
        - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
      return x >= 0 ? y : -y;
    };
    const p = 0.5 * (1 + erf(z / Math.SQRT2));
    expect(p).toBeGreaterThan(0.85);
    expect(p).toBeLessThan(1);
  });

  it("the correlated-difference numbers the chapter quotes", () => {
    const sD = (rho: number) => Math.sqrt(1 + 1 - 2 * rho);   // sigma_A = sigma_B = 1
    expect(sD(0.9)).toBeCloseTo(0.4472, 4);
    expect(sD(0)).toBeCloseTo(1.4142, 4);
    expect(sD(1)).toBe(0);
    expect(sD(0.75)).toBeCloseTo(0.7071, 4);
    expect(sD(0.5)).toBeCloseTo(1, 12);
  });

  it("the order probability: the normal law, the correlation, the limits", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 7);
    expect(normalCdf(1.2815515655)).toBeCloseTo(0.9, 6);
    expect(normalCdf(-1)).toBeCloseTo(1 - normalCdf(1), 12);
    //  A = 100, B = 130 at the Class 4 optimistic end: the bands overlap, and
    //  the order is still probable; the correlation raises it.
    const p0 = orderProbability(100, 130, 4, "optimistic", 0);
    const p9 = orderProbability(100, 130, 4, "optimistic", 0.9);
    expect(p0).toBeGreaterThan(0.85);
    expect(p0).toBeLessThan(1);
    expect(p9).toBeGreaterThan(p0);
    //  equal options: a coin
    expect(orderProbability(100, 100, 4, "optimistic", 0.3)).toBeCloseTo(0.5 + (0.5 - 0.5), 1);
  });

  it("step 3's Class 4 fractions are the table's", () => {
    const g = FEL_STEPS.find((s) => s.n === 3)!.where!;
    expect(g.find((x) => x.sym === "L")!.means).toContain("-0.15 and -0.30");
    expect(g.find((x) => x.sym === "H")!.means).toContain("+0.20 and +0.50");
    const c4 = AACE_CLASSES.find((r) => r.cls === 4)!;
    expect([c4.accLoNarrow, c4.accLoWide, c4.accHiNarrow, c4.accHiWide])
      .toEqual([-15, -30, 20, 50]);
  });
});

describe("the arithmetic", () => {
  it("draws C(1+L), C(1+H), and the multiplier widens the high side only", () => {
    const c4 = AACE_CLASSES.find((r) => r.cls === 4)!;
    expect(bandOf(100, c4, "pessimistic")).toEqual({ lo: 70, hi: 150 });
    expect(bandOf(100, c4, "optimistic")).toEqual({ lo: 85, hi: 120 });
    expect(bandOf(100, c4, "pessimistic", 2)).toEqual({ lo: 70, hi: 200 });
  });

  it("the default options separate at Class 3 optimistic and Class 1 pessimistic", () => {
    //  The page's own pedagogy: the corner moves the answer by two classes.
    expect(firstSeparatingClass(DEFAULT_A, DEFAULT_B, "optimistic")).toBe(3);
    expect(firstSeparatingClass(DEFAULT_A, DEFAULT_B, "pessimistic")).toBe(1);
  });

  it("once separated, every better-defined class keeps them separated", () => {
    for (const corner of ["optimistic", "pessimistic"] as const)
      for (const m of [1, 2, 3] as const)
        for (const ratio of [1.05, 1.2, 1.5, 2, 3, 5]) {
          const v = decide(100, 100 * ratio, corner, m).map((x) => x.separated);
          const i = v.indexOf(true);
          if (i >= 0) expect(v.slice(i).every(Boolean)).toBe(true);
        }
  });

  it("equal options are never separated, and the order of A and B does not matter", () => {
    expect(firstSeparatingClass(100, 100, "optimistic")).toBeNull();
    expect(firstSeparatingClass(140, 100, "optimistic"))
      .toBe(firstSeparatingClass(100, 140, "optimistic"));
  });
});

describe("the lesson", () => {
  it("every equation and glossed symbol parses", () => {
    const formulas = FEL_STEPS.filter((s) => s.formula);
    expect(formulas.length).toBeGreaterThanOrEqual(2);
    for (const s of formulas) {
      expect(texParses(s.formula!), `step ${s.n}`).toBe(true);
      for (const g of s.where ?? []) expect(texParses(g.sym), g.sym).toBe(true);
    }
    expect(FEL_LIMITS.length).toBeGreaterThan(0);
  });

  it("every quotation it attributes is in the research record", () => {
    const rec = prose(RECORD.replace(/\*/g, ""));
    const quotes = FEL_STEPS.flatMap((s) =>
      [...s.body.matchAll(/"([^"]{12,})"/g)].map((m) => prose(m[1]!)));
    expect(quotes.length).toBeGreaterThanOrEqual(6);
    for (const q of quotes) expect(rec, q).toContain(q);
  });

  it("the two reactor volumes of Example 5 are the ladder's goldens", () => {
    const golden = (c: string, re: RegExp): number => {
      const m = tree(`tutorials/steady/reactors/${c}/expected`).match(re);
      expect(m, c).not.toBeNull();
      return Number(m![1]);
    };
    const vC = golden("ammoniaReactor03_equilibriumApproach",
      /^equipment\s+converter\s+values\.V_R\s+(\S+)/m);
    const vD = golden("ammoniaReactor04_kineticSizing",
      /^kpi\s+converter\s+V_R\s+(\S+)/m);
    expect(RECORDED_LADDER.approach.volume).toBe(vC);
    expect(RECORDED_LADDER.kinetic.volume).toBe(vD);
    //  ... and rung 4's volume is solved to the 5 K approach the step names.
    expect(tree("tutorials/steady/reactors/ammoniaReactor04_kineticSizing/system/outerDict"))
      .toMatch(/path converter\.approach_K;\s+value 5\.0;/);
    expect(tree("tutorials/steady/reactors/ammoniaReactor03_equilibriumApproach/system/postDict"))
      .toMatch(/^\s*spaceVelocity\s/m);
  });
});

describe("the stages are the research record's", () => {
  it("the deliverable rows are AACE Figure 4 as the record transcribes it", () => {
    for (const d of DELIVERABLE_ROWS) {
      const key = d.name.replace(/ \(.*\)$/, "").toLowerCase()
        .split(" ").slice(0, 2).join(" ");
      const line = RECORD.split("\n").find((l) => l.startsWith("| ")
        && l.replace(/\*/g, "").toLowerCase().includes(key)
        && /\|\s*(—|S|S\/P|P|P\/C|C)\s*\|/.test(l));
      expect(line, d.name).toBeTruthy();
      const cells = line!.split("|").slice(2, 7).map((c) => c.replace(/\*/g, "").trim());
      expect(cells, d.name).toEqual([...d.byClass]);
    }
  });

  it("each stage's decision and class are the §2.3 table's", () => {
    const table = RECORD.slice(RECORD.indexOf("### 2.3"), RECORD.indexOf("### 2.4"));
    const rows = table.split("\n").filter((l) => l.startsWith("| ")
      && !l.startsWith("| Stage") && !l.startsWith("|---"));
    expect(rows.length).toBe(FEL_STAGES.length);
    FEL_STAGES.forEach((s, i) => {
      const cells = rows[i]!.split("|").map((c) => c.trim());
      expect(cells[2], s.id).toBe(s.aace);
      expect(prose(cells[3]!.replace(/\*/g, ""))).toBe(prose(s.decides));
    });
  });

  it("the five-phase numbering is the one the record reports", () => {
    for (const st of FEL_NUMBERINGS[0]!.stages) {
      const name = st.name.replace(/ \(.*\)$/, "");
      expect(prose(RECORD)).toContain(`${st.label} ${name}`);
    }
    //  Both numberings shown put FEED at FEL 3, as many widely used
    //  three-stage schemes do; the page says to check the owner's own
    //  stage definitions, so this holds the two it draws, not a rule.
    for (const nb of FEL_NUMBERINGS)
      expect(nb.stages.find((s) => /^FEL.3$/.test(s.label))!.name)
        .toMatch(/FEED|basic engineering/i);
  });

  it("every case the stage map names exists, and every EduTool is live", () => {
    for (const s of FEL_STAGES) {
      for (const c of s.choupoCases)
        expect(inTree(`tutorials/${c}/system/controlDict`), c).toBe(true);
      for (const id of s.choupoTools)
        expect(METHOD_TOOLS.find((m) => m.id === id)?.status, id).toBe("live");
    }
  });

  it("the claims about the cases hold", () => {
    //  Screening stages carry no cost: no postDict.
    expect(inTree("tutorials/steady/reactors/ammoniaReactor01_fixedConversion/system/postDict")).toBe(false);
    expect(inTree("tutorials/steady/reactors/ammoniaReactor02_equilibrium/system/postDict")).toBe(false);
    //  The base case declares Class 4, designs eight exchangers by Kern (six
    //  plus the two interbed steam boilers), and its converter is three
    //  catalyst beds sized by their kinetics (C440).
    const pd = tree("tutorials/plant/ammoniaPEQ_baseCase/system/postDict");
    expect(pd).toMatch(/^\s*estimateClass\s+4;/m);
    expect([...pd.matchAll(/design\s*\{\s*method Kern;/g)].length).toBe(8);
    const bed = tree("tutorials/plant/ammoniaPEQ_baseCase/CONVERTER/Bed3/system/flowsheetDict");
    expect(bed).toMatch(/^type\s+pfr;/m);
    expect(bed).toMatch(/V_R\s+\$V_Bed3;/);
  });
});

describe("the stored results of the stage cases are their goldens", () => {
  it("each fixed capital is the case's `kpi economics FCI` row", () => {
    for (const c of RECORDED_STAGE_CASES) {
      const m = tree(`tutorials/${c.case}/expected`)
        .match(/^kpi\s+economics\s+FCI\s+(\S+)/m);
      expect(m, c.case).not.toBeNull();
      expect(c.fci, c.case).toBe(Number(m![1]));
      expect(c.commit, c.case).toMatch(/^[0-9a-f]{10}$/);
    }
  });

  it("the ratios of Example 6 and its problem", () => {
    const [f, b, r] = RECORDED_STAGE_CASES.map((c) => c.fci) as [number, number, number];
    const c4 = AACE_CLASSES.find((x) => x.cls === 4)!;
    const need = separatingRatio(c4, "pessimistic");
    expect(b / f).toBeCloseTo(1.5046, 3);
    expect(r / f).toBeCloseTo(2.8691, 3);
    expect(b / f).toBeLessThan(need);
    expect(r / f).toBeGreaterThan(need);
    expect(need).toBeCloseTo(2.142857, 5);
    //  the ratios the problem types are these two, to its digits
    const qq = FEL_QUIZ.find((x) => x.id === "stage-capital-ratio")!;
    expect(qq.q).toContain(`${(b / f).toFixed(2)} times`);
    expect(qq.feedback).toContain(`${(r / f).toFixed(2)} times`);
  });
});

describe("the problems and their answers", () => {
  const q = (id: string) => FEL_QUIZ.find((x) => x.id === id)!;
  const c = (n: number) => AACE_CLASSES.find((r) => r.cls === n)!;

  it("keeps the ids of the earlier questions", () => {
    for (const id of ["fel-and-feed", "which-numbering", "range-of-ranges",
      "overlapping-bands", "size-more-than-once", "choupo-class"])
      expect(q(id), id).toBeTruthy();
  });

  it("the quantitative answers are the table's arithmetic", () => {
    const b5 = bandOf(50, c(5), "pessimistic");
    expect([b5.lo, b5.hi]).toEqual([25, 100]);
    expect(q("band-class-5").options[q("band-class-5").correct]).toContain("25 to 100");
    expect(separatingRatio(c(3), "optimistic")).toBeCloseTo(1.2222, 4);
    expect(q("separating-ratio-class-3").options[q("separating-ratio-class-3").correct]).toBe("1.22");
    expect(separatingRatio(c(4), "pessimistic", 2)).toBeCloseTo(2.857, 3);
    expect(q("high-range-multiplied").options[q("high-range-multiplied").correct]).toBe("2.86");
    expect(Math.sqrt(2 * (1 - 0.75))).toBeCloseTo(0.7071, 4);
    expect(q("correlated-difference").options[q("correlated-difference").correct]).toBe("0.71 σ");
  });

  it("the correct option does not always sit in the same place", () => {
    const pos = new Set(FEL_QUIZ.map((x) => x.correct));
    expect(pos.size).toBeGreaterThanOrEqual(3);
  });

  it("every question names steps that exist", () => {
    for (const x of FEL_QUIZ)
      for (const n of x.steps) expect(FEL_STEPS.some((s) => s.n === n), x.id).toBe(true);
  });
});

describe("the chapter addresses no reader", () => {
  const src = (f: string) => readFileSync(new URL(`../src/ui/methods/${f}`, import.meta.url), "utf-8");
  const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").split("\n")
    .filter((l) => !/^\s*\/\//.test(l)).join("\n");

  it("no you / your in the strings of the lesson, the tool and the data", () => {
    for (const f of ["frontEndLoadingLesson.ts", "FrontEndLoadingTool.tsx", "frontEndLoading.ts"])
      expect(strip(src(f)), f).not.toMatch(/\b(you|your|yours|yourself)\b/i);
    expect(FEL_OPENING).not.toMatch(/\b(you|your)\b/i);
  });

  it("no coaching imperative opens a sentence of the prose", () => {
    const texts = [FEL_OPENING, ...FEL_STEPS.map((s) => s.body),
      ...FEL_QUIZ.map((x) => x.q + " " + x.feedback)];
    for (const t of texts)
      expect(t).not.toMatch(/(^|\. )(Try|Notice|Watch|Imagine|Raise|Choose|Predict|Read|Look|Do not|Click)\b/);
  });

  it("is a handbook chapter with no prediction gate", () => {
    const t = src("FrontEndLoadingTool.tsx");
    expect(t).toContain('form: "handbook"');
    expect(t).not.toContain("gate(");
    expect(t).not.toContain("data-waits-for-prediction");
  });
});

describe("the registry", () => {
  it("is live on its own shelf, placed before the numerics", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "front-end-loading");
    expect(t?.status).toBe("live");
    expect(t?.discipline).toBe("Process design & economics");
    const d = [...METHOD_DISCIPLINES];
    //  Before the numerics, with only the process-safety shelf (C60, which
    //  builds on a process designed and costed) between them.
    expect(d.slice(d.indexOf("Process design & economics") + 1,
      d.indexOf("Flowsheeting & numerics"))).toEqual(["Process safety"]);
    expect(`${t!.label} ${t!.teaches}`).toContain("Front-End Loading");
    expect(t!.teaches).toContain("FEED");
  });
});
