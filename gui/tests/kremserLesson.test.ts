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
  The absorption lesson.  The arithmetic claims are RECOMPUTED here, not
  quoted: a step that asserted "A < 1 pinches" while the closed form said
  otherwise would be a page teaching against its own engine.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { KREMSER_LIMITS, KREMSER_STEPS } from "../src/ui/methods/kremserLesson.js";
import { kremserRecovery } from "../src/ui/methods/KremserTool.js";

const SRC = readFileSync(
  new URL("../src/ui/methods/KremserTool.tsx", import.meta.url), "utf-8");
const prose = (s: string): string => s.replace(/\s+/g, " ");

describe("the lesson runs end to end", () => {
  it("has four steps, numbered without a gap", () => {
    expect(KREMSER_STEPS).toHaveLength(4);
    expect(KREMSER_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4]);
  });

  it("ties the construction back to the two before it", () => {
    //  Flash -> McCabe -> Kremser is the same idea three times, and the
    //  ordering of the EduTools list only pays off if each page says so.
    expect(prose(KREMSER_STEPS[0]!.body)).toContain("McCabe staircase again");
  });

  it("explains why absorption is written in mole RATIOS", () => {
    const s1 = KREMSER_STEPS[0]!;
    expect(s1.formula).toContain(String.raw`Y = \frac{y}{1-y}`);
    expect(prose(s1.note!)).toContain("straight even when the total flows");
  });

  it("defines the absorption factor and says which way it decides", () => {
    const s2 = KREMSER_STEPS.find((s) => s.n === 2)!;
    expect(s2.formula).toContain(String.raw`A = \frac{L}{K \cdot V}`);
    expect(prose(s2.note!)).toContain("A > 1");
    expect(prose(s2.note!)).toContain("A < 1");
    //  The design consequence, not just the inequality: below one, a taller
    //  column does not fix it.
    expect(prose(s2.note!)).toContain("not a taller column");
  });
});

describe("the claims are true of the closed form the tool ships", () => {
  it("A < 1 really does pinch: recovery saturates below 1", () => {
    //  The lesson says more stages stop buying recovery when A < 1.  Checked
    //  against kremserRecovery itself, so the page cannot teach against its
    //  own engine.
    //  The SHARP form of the claim, rather than an arbitrary delta: for
    //  A < 1 the closed form tends to A itself as N grows, so the recovery is
    //  capped by the absorption factor no matter how tall the column gets.
    //  (The first version of this test compared two stage counts against a
    //  hand-picked tolerance and failed on a page that was correct.)
    const A = 0.6;
    expect(kremserRecovery(A, 200)).toBeCloseTo(A, 6);
    expect(kremserRecovery(A, 40)).toBeLessThan(A + 1e-9);
    expect(kremserRecovery(A, 40) - kremserRecovery(A, 10)).toBeLessThan(0.01);
  });

  it("A > 1 really does keep buying: recovery approaches 1", () => {
    expect(kremserRecovery(1.4, 5)).toBeGreaterThan(kremserRecovery(1.4, 3));
    expect(kremserRecovery(1.4, 40)).toBeGreaterThan(0.999);
  });

  it("A = 1 is a removable singularity, and the branches meet there", () => {
    //  The step calls it removable rather than special physics.  Approaching
    //  from either side must converge on N/(N+1).
    const N = 7;
    expect(kremserRecovery(1, N)).toBeCloseTo(N / (N + 1), 12);
    expect(kremserRecovery(1 - 1e-6, N)).toBeCloseTo(N / (N + 1), 5);
    expect(kremserRecovery(1 + 1e-6, N)).toBeCloseTo(N / (N + 1), 5);
  });

  it("the formula the page prints is the formula the code evaluates", () => {
    //  Recomputed independently from the printed expression, so a typo in
    //  either would separate them.
    const s3 = KREMSER_STEPS.find((s) => s.n === 3)!;
    expect(s3.formula).toContain(String.raw`\frac{A^{N+1} - A}{A^{N+1} - 1}`);
    expect(s3.formula).toContain(String.raw`\frac{N}{N+1}`);
    for (const [A, N] of [[0.8, 4], [1.4, 6], [2.5, 3]] as const) {
      const p = Math.pow(A, N + 1);
      expect(kremserRecovery(A, N)).toBeCloseTo((p - A) / (p - 1), 12);
    }
  });
});

describe("the honest half", () => {
  it("names the mechanism behind the deviation, not just its size", () => {
    //  Exothermic absorption warms the liquid, K rises, A falls.  A page that
    //  showed the gap without the mechanism would leave the reader thinking
    //  the engine or the formula was simply inaccurate.
    const s4 = KREMSER_STEPS.find((s) => s.n === 4)!;
    expect(prose(s4.body)).toContain("K rises with temperature, and A falls");
    expect(prose(s4.note!)).toContain("fewer conditions than the column obeys");
  });

  it("keeps every limit, including the two the formula depends on", () => {
    const ids = KREMSER_LIMITS.map((l) => l.id);
    for (const id of ["straight-equilibrium", "isothermal", "dilute",
      "ideal-stages"])
      expect(ids, `limit ${id} went missing`).toContain(id);
    expect(KREMSER_LIMITS.find((l) => l.id === "straight-equilibrium")!.body)
      .toContain("geometric series");
    //  Stages are not height: a packed column needs an HTU or HETP.
    expect(KREMSER_LIMITS.find((l) => l.id === "ideal-stages")!.body)
      .toMatch(/HTU|HETP/);
  });
});

describe("the tool renders it as a scrolling lesson", () => {
  it("scrolls (through the family skeleton) and is no longer a panel", () => {
    expect(SRC).toContain('<LessonDocument tool="kremser"');
    expect(SRC).not.toContain("MethodSetupRail");
  });

  it("renders step 1 before the plot and the derivations after it", () => {
    //  The RENDER site, not the lazy import at the top of the file -- which
    //  is what the first version matched, so it compared the steps against a
    //  line 15 000 characters above where the plot actually appears.
    //  The doc's `sections` place the pieces: step 1 in "question", the
    //  engine run and its plot in "try", steps 2-4 in "see" (the renderer
    //  draws the sections in that fixed order).
    const doc = SRC.indexOf("const doc: LessonDoc = ");
    expect(doc).toBeGreaterThan(0);
    const sec = SRC.slice(doc);
    const at = (needle: string): number => sec.indexOf(needle);
    const plot = SRC.indexOf("<KremserFanPlot");
    expect(plot, "the plot is built before the doc").toBeGreaterThan(0);
    expect(plot).toBeLessThan(doc);
    //  DEV.md 4c C277: the figure comes second -- step 1 opens the page and
    //  steps 2-3 explain what the student has just watched.
    expect(at('{ kind: "step", n: 1 }')).toBeLessThan(at("node: runBench"));
    for (const n of [2, 3, 4])
      expect(at(`{ kind: "step", n: ${n} }`), `step ${n} is before the plot`)
        .toBeGreaterThan(at("node: runBench"));
  });

  it("still prints the engine's refusal verbatim", () => {
    //  A refusal is a teaching surface and must never be paraphrased away by
    //  a layout change.
    expect(SRC).toContain("{classroom.err}");
    expect(SRC).toContain('title="choupoSolve (WASM)"');
  });
});

describe("the symbols name what the ENGINE computes (audited 2026-08-31)", () => {
  //  Four claims on this page were checked against src/unitOperations/
  //  separation/Absorber.cpp and the witness golden, and all four were
  //  wrong.  The sharpest was quantified: the page defined L and V on the
  //  SOLUTE-FREE basis while the engine reads the declared stream F, so a
  //  student recomputing A by hand got 1.706 against the 1.535 on screen --
  //  11 % apart, and the wrong number is the one the page told them to
  //  compute.  These pins hold the corrected statements.
  const gloss = (n: number, sym: string): string => {
    const s = KREMSER_STEPS.find((x) => x.n === n)!;
    return prose(s.where!.find((w) => w.sym === sym)!.means);
  };

  it("L and V are the TOTAL stream flows, not a solute-free basis", () => {
    for (const sym of ["L", "V"]) {
      const g = gloss(2, sym);
      expect(g, `${sym} still claims a solute-free basis`)
        .not.toMatch(/(?<!not a )solute-free basis/);  // C277: the page now says "not a solute-free basis" in lower case
      expect(g).toMatch(/whole stream/);
    }
    //  the witness's own number, which is what makes the basis checkable
    expect(gloss(2, "V")).toContain("150/100");
  });

  it("K is the reference value at the GAS FEED temperature", () => {
    const g = gloss(2, "K");
    expect(g).toContain("feed temperature");
    //  and the page says the stages do NOT use it
    expect(g).toMatch(/K\(T_j\)|own K/);
    expect(g, "the old 'at the stage conditions' gloss is back")
      .not.toMatch(/at the stage conditions/);
  });

  it("the ratio framing does not claim the engine escapes constant flows", () => {
    const s1 = prose(KREMSER_STEPS[0]!.note ?? "");
    expect(s1).toContain("mole fractions");
    expect(s1).toContain("constant total L and V");
  });

  it("a curved equilibrium is refused, not silently solved", () => {
    const lim = KREMSER_LIMITS.find((l) => l.id === "straight-equilibrium")!;
    expect(prose(lim.body)).toMatch(/refuses/);
    expect(prose(lim.body), "the old 'solves the stages regardless' is back")
      .not.toMatch(/solves the stages regardless/);
  });
});
