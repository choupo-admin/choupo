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
  The text of the chapter "Pinch analysis: composite curves and energy
  targets" (tool pinch-composite; C535, docs/design/c535-handbook-chapter.md).
  Four kinds of claim are pinned here:

    * the FORM: one section per quantity or method, in the order of a
      handbook, in a handbook's tone (no coaching, no second person);
    * the ENGINE: every statement the sections make about the pinch pass is
      held to a fragment of src/postProcessing/PinchPass.cpp, read here;
    * the ARITHMETIC the chapter prints is RECOMPUTED from the chapter's own
      definitions, so a relation that does not follow from the lines above it
      fails rather than reading plausibly;
    * the WORDING doctrine of the engine's pinch pass -- no superlative, a
      feasible match is a "thermodynamically admissible candidate", a target
      never claims a network -- is asserted over the source of both page files
      AND this one.  The banned word is assembled at runtime so that it
      appears in none of the three.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  PINCH_CHAPTER_TITLE, PINCH_CITES, PINCH_LIMITS, PINCH_OPENING, PINCH_QUIZ, PINCH_STEPS,
} from "../src/ui/methods/pinchLesson.js";

const TOOL_SRC = readFileSync(
  new URL("../src/ui/methods/PinchCompositeTool.tsx", import.meta.url), "utf-8");
const LESSON_SRC = readFileSync(
  new URL("../src/ui/methods/pinchLesson.ts", import.meta.url), "utf-8");
const EXAMPLES_SRC = readFileSync(
  new URL("../src/ui/methods/pinchMoments.tsx", import.meta.url), "utf-8");
const THIS_SRC = readFileSync(new URL(import.meta.url), "utf-8");

const prose = (s: string): string => s.replace(/\s+/g, " ");
const titled = (t: string) => PINCH_STEPS.find((s) => s.title === t)!;
const limit = (id: string) => PINCH_LIMITS.find((l) => l.id === id)!;

/** Every sentence of the chapter a reader meets, as one string. */
const ALL_TEXT = [
  PINCH_CHAPTER_TITLE, PINCH_OPENING,
  ...PINCH_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", ...(s.where ?? []).map((g) => g.means)]),
  ...PINCH_LIMITS.flatMap((l) => [l.title, l.body]),
  ...PINCH_QUIZ.flatMap((q) => [q.q, ...q.options, q.feedback ?? ""]),
].join("\n");

describe("the chapter has a handbook's sections, in a handbook's order", () => {
  it("one section per quantity or method, numbered without a gap", () => {
    expect(PINCH_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(PINCH_STEPS.map((s) => s.title)).toEqual([
      "Hot and cold composite curves",
      "Stream data",
      "Temperature-enthalpy diagram",
      "Minimum approach temperature",
      "Total annual cost and the choice of the approach",
      "Problem table and heat cascade",
      "Minimum utility targets",
      "The pinch",
      "The three pinch rules",
      "Feasible matches and the CP rule",
      "Grand composite curve and the placement of utilities",
    ]);
    for (const s of PINCH_STEPS) {
      expect(s.body.length, `section ${s.title} has no body`).toBeGreaterThan(200);
      expect(s.formula, `section ${s.title} states no relation`).toBeTruthy();
      expect((s.where ?? []).length, `section ${s.title} defines no symbol`).toBeGreaterThan(0);
    }
  });

  it("the opening paragraph is the chapter's summary", () => {
    const o = prose(PINCH_OPENING);
    for (const w of ["least hot utility", "least cold utility", "hot composite curve", "problem table",
      "The pinch is the temperature at which the cascade carries no heat", "grand composite curve",
      "src/postProcessing/PinchPass.cpp"])
      expect(o, w).toContain(w);
  });

  it("is written as a handbook: no coaching, no second person, no promise of minutes", () => {
    for (const rx of [/\byou(r|rs)?\b/i, /in ten minutes/i, /by the end of/i, /misconception/i,
      /\bpredict/i, /\bguess\b/i, /worth remembering/i, /examined on/i, /\bwatch\b/i])
      expect(rx.test(ALL_TEXT), `the chapter's text matches ${rx}`).toBe(false);
  });

  it("types no number of a run: the examples take theirs from the engine", () => {
    //  The four-stream problem's targets and pinch are numbers of a run; none
    //  may be typed in the text (bin/curate/check_lesson_typed_numbers.py).
    for (const n of ["107.5", "353.15", "487.5", "67.5"])
      expect(LESSON_SRC.includes(n), `the lesson types ${n}`).toBe(false);
  });
});

describe("every statement about the engine is held to the engine's source", () => {
  it("each cited fragment is in the cited file", () => {
    expect(Object.keys(PINCH_CITES).length).toBeGreaterThanOrEqual(15);
    for (const [name, c] of Object.entries(PINCH_CITES)) {
      const src = readFileSync(new URL(`../../${c.file}`, import.meta.url), "utf-8");
      expect(src.includes(c.contains), `${name}: ${c.file} no longer holds "${c.contains}"`).toBe(true);
    }
  });

  it("stream data: one segment per duty-carrying unit, CP by division, a latent slice of declared width", () => {
    const s = titled("Stream data");
    expect(s.formula).toContain(String.raw`\dfrac{\lvert Q \rvert}{\lvert T_\mathrm{out} - T_\mathrm{in} \rvert}`);
    const b = prose(s.body);
    expect(b).toContain("The engine extracts it from a converged flowsheet");
    expect(b).toContain("latentWidth");
    expect(b).toContain("round-off and skipped");
    //  the textbook's declared table and the engine's extraction are both named
    expect(b).toContain("A textbook problem declares this table.");
  });

  it("the composites are not slid: the displacement is the problem table's Q_C,min", () => {
    const n = prose(titled("Hot and cold composite curves").note!);
    expect(n).toContain("the engine performs no sliding");
    expect(n).toContain("cold_curve_offset_kW");
    expect(prose(titled("Temperature-enthalpy diagram").body)).toContain("contains the interval's midpoint");
  });

  it("the problem table: surplus positive, cascade from zero, Q_H,min from its lowest value", () => {
    const s = titled("Problem table and heat cascade");
    expect(s.formula).toContain(String.raw`Q_\mathrm{H,min} &= -\min\bigl(0,\ \min_k R_k\bigr)`);
    expect(s.formula).toContain(String.raw`Q_\mathrm{C,min} = R'_N`);
    expect(prose(s.note!)).toContain("the engine tabulates the surplus (hot minus cold) as positive");
    expect(prose(s.note!)).toContain("reports/pinch/problemTable.csv");
  });

  it("the pinch: every interior zero, with the engine's tolerance and its five classes", () => {
    const s = titled("The pinch");
    expect(s.body).toContain("10^{-9} \\sum_j |\\Delta H_j| + 10^{-6}");
    const n = prose(s.note!);
    for (const c of ["interiorPinch", "severalPinches", "thresholdNoHotUtility", "thresholdNoColdUtility",
      "thresholdNoUtility"]) expect(n, c).toContain(c);
    expect(n).toContain("A textbook reads the pinch at the minimum of the uncorrected cascade.");
    expect(prose(s.body)).toMatch(/net heat sink[\s\S]*net heat source/);
  });

  it("the match bound and the CP rule are the engine's", () => {
    const s = titled("Feasible matches and the CP rule");
    expect(s.formula).toContain(String.raw`\min(\mathrm{CP}_\mathrm{hot}, \mathrm{CP}_\mathrm{cold})\,(T_\mathrm{hot,hi} - T_\mathrm{cold,lo} - \Delta T_\mathrm{min})`);
    expect(prose(s.note!)).toContain("thermodynamically admissible candidate");
    expect(prose(s.note!)).toContain("targetPenalty_kW");
  });

  it("the grand composite: the corrected cascade; no utility level is placed by the engine", () => {
    const s = titled("Grand composite curve and the placement of utilities");
    expect(prose(s.note!)).toContain("the pinch pass evaluates no utility level");
    expect(prose(s.note!)).toContain("gui/src/case/gccPockets.ts");
  });
});

describe("the three rules, and the cost of breaking each", () => {
  const s9 = titled("The three pinch rules");
  it("states all three and the single balance behind them", () => {
    const b = prose(s9.body);
    expect(b).toContain("(1) no heat is transferred across the pinch");
    expect(b).toContain("(2) no hot utility is used below the pinch");
    expect(b).toContain("(3) no cold utility is used above the pinch");
    expect(b).toContain("both utility duties exceed their targets by the same amount");
    //  The DUTIES rise above the targets; the targets do not move (C22 slice 2).
    expect(b).toContain("the targets themselves do not move");
  });
  it("hands the violation terms back to the engine, by their KPI names", () => {
    const g = (s9.where ?? []).map((w) => w.means).join(" ");
    expect(g).toContain("violation_heat_below_pinch_kW");
    expect(g).toContain("violation_cool_above_pinch_kW");
    expect(prose(s9.note!)).toContain("does not rewire the flowsheet");
  });
});

describe("the printed arithmetic follows from the printed definitions", () => {
  it("the target identity is the two definitions subtracted", () => {
    const f = titled("Minimum utility targets").formula!;
    expect(f).toContain(String.raw`Q_\mathrm{rec,max} &= \sum \Delta H_\mathrm{hot} - Q_\mathrm{C,min} = \sum \Delta H_\mathrm{cold} - Q_\mathrm{H,min}`);
    expect(f).toContain(String.raw`Q_\mathrm{H,min} - Q_\mathrm{C,min} &= \sum \Delta H_\mathrm{cold} - \sum \Delta H_\mathrm{hot}`);
    for (const [Hhot, Hcold, Qrec] of
      [[100, 60, 40], [250, 250, 175], [30, 500, 12]] as const) {
      const QH = Hcold - Qrec;
      const QC = Hhot - Qrec;
      expect(QH - QC).toBeCloseTo(Hcold - Hhot, 12);
    }
  });

  it("the identity is independent of the approach, as the section says", () => {
    expect(prose(titled("Minimum utility targets").body)).toContain("moves both targets by the same amount");
    const Hhot = 320, Hcold = 410;
    const before = { QH: Hcold - 200, QC: Hhot - 200 };
    const after = { QH: Hcold - 185, QC: Hhot - 185 };
    expect(after.QH - before.QH).toBeCloseTo(15, 12);
    expect(after.QC - before.QC).toBeCloseTo(15, 12);
    expect(after.QH - after.QC).toBeCloseTo(before.QH - before.QC, 12);
  });

  it("the shifted scale puts the two curves the approach apart", () => {
    expect(titled("Minimum approach temperature").formula)
      .toContain(String.raw`T^* &= T_\mathrm{hot} - \tfrac{1}{2}\Delta T_\mathrm{min} = T_\mathrm{cold} + \tfrac{1}{2}\Delta T_\mathrm{min}`);
    for (const [Tstar, dT] of [[350, 10], [400, 20], [300, 5]] as const) {
      const Thot = Tstar + dT / 2;
      const Tcold = Tstar - dT / 2;
      expect(Thot - Tcold).toBeCloseTo(dT, 12);
    }
  });

  it("the cascade relations give the targets of a table worked by hand", () => {
    //  Two intervals: a deficit of 30 then a surplus of 50 (surplus positive).
    const dH = [-30, 50];
    const R = dH.map((_, k) => dH.slice(0, k + 1).reduce((a, b) => a + b, 0));
    const QH = -Math.min(0, ...R);
    const corrected = R.map((r) => r + QH);
    expect(QH).toBe(30);
    expect(corrected).toEqual([0, 50]);          // a zero at the interior boundary: a pinch
    expect(corrected[corrected.length - 1]).toBe(50);   // Q_C,min
    //  A utility at a level above the pinch is bounded by the lowest value of R' at or above it.
    expect(titled("Grand composite curve and the placement of utilities").formula)
      .toContain(String.raw`q_u \le \min_{T^* \ge T^*_u} R'(T^*)`);
  });

  it("the excess over target is the sum of the three named terms", () => {
    expect(titled("The three pinch rules").formula)
      .toContain(String.raw`Q_\mathrm{cross} + Q_\mathrm{heat,below} + Q_\mathrm{cool,above}`);
  });
});

describe("the limits", () => {
  it("keeps every limit, under its id", () => {
    const ids = PINCH_LIMITS.map((l) => l.id);
    for (const id of ["targets-not-a-network", "no-ranking", "constant-cp",
      "stream-population", "no-area-or-cost", "utility-levels"])
      expect(ids, `limit ${id} went missing`).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("a target is a target: it claims no network and nothing is designed", () => {
    const l = prose(limit("targets-not-a-network").body);
    expect(l).toContain("not a claim that the flowsheet analysed reaches them");
    expect(l).toContain("writes no match into the flowsheet");
    expect(l).toContain("changes no topology");
  });

  it("the candidate table is exhaustive, unranked and in the engine's words", () => {
    const l = prose(limit("no-ranking").body);
    expect(l).toContain("thermodynamically admissible candidate");
    expect(l).toContain("No row is ranked, preferred or recommended");
    expect(l).toContain("away-from-pinch duty");
  });

  it("states the engine's own method hypotheses", () => {
    expect(prose(limit("constant-cp").body)).toContain("CP = |Q| / |T_out − T_in|");
    expect(prose(limit("constant-cp").body)).toContain("latentWidth");
    //  C150 R16 (2026-10-25): every other duty is listed as excluded, and an
    //  exchanger's recovered heat is never offered back as a saving.
    const pop = prose(limit("stream-population").body);
    expect(pop).not.toContain("net duty");
    expect(pop).toContain("Every other heat duty is not in it");
    expect(pop).toContain("reports/pinch/population.csv");
    expect(pop).toContain("counted in neither current-utility total");
  });

  it("the capital term of the approach is stated and not computed", () => {
    const l = prose(limit("no-area-or-cost").body);
    expect(l).toContain("computed nowhere in it");
    expect(l).toContain("has not been authorised or built");
    expect(prose(titled("Total annual cost and the choice of the approach").body))
      .toContain("reports the energy targets only");
  });

  it("the targets select no utility", () => {
    expect(prose(limit("utility-levels").body)).toContain("this pass does not take");
  });
});

describe("the problems", () => {
  it("keep the ids of the page's earlier questions, each pointing to a section that exists", () => {
    expect(PINCH_QUIZ.map((q) => q.id)).toEqual(["cp", "overhangs", "dtmin", "cross-pinch"]);
    const ns = new Set(PINCH_STEPS.map((s) => s.n));
    for (const q of PINCH_QUIZ) for (const n of q.steps ?? []) expect(ns.has(n), `${q.id} -> ${n}`).toBe(true);
  });
});

describe("the wording doctrine the pinch pass enforces", () => {
  it("the banned superlative appears in NONE of the files", () => {
    //  Gate-enforced in the repository (bin/curate/check_pinch.py, arm pinch_p2, and
    //  tests/pinchCompositeTool.test.ts for the tool).  Assembled at runtime
    //  so this test file is not itself a violation.
    const banned = new RegExp("opt" + "imal", "i");
    expect(banned.test(LESSON_SRC), "the lesson uses the banned word").toBe(false);
    expect(banned.test(TOOL_SRC), "the tool uses the banned word").toBe(false);
    expect(banned.test(EXAMPLES_SRC), "the examples use the banned word").toBe(false);
    expect(banned.test(THIS_SRC), "this test uses the banned word").toBe(false);
    const near = new RegExp("opt" + "imum", "i");
    expect(near.test(LESSON_SRC)).toBe(false);
    expect(near.test(TOOL_SRC)).toBe(false);
    expect(near.test(EXAMPLES_SRC)).toBe(false);
  });
});

describe("the tool draws it as a handbook chapter", () => {
  const code = TOOL_SRC.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");

  it("through LessonDocument, in the handbook form, with no lead and no prediction gate", () => {
    expect(code).toContain('form: "handbook"');
    expect(code).toContain('<LessonDocument tool="pinch-composite"');
    for (const gone of ["LessonLead", "lead:", "data-waits-for-prediction", "gate(", "MomentsNav",
      "DtminPrediction", "MethodSetupRail"]) expect(code, gone).not.toContain(gone);
  });

  it("the two runs of the example on the approach start with the page", () => {
    //  The sweep's witness is conditioned on the source only: nothing a reader types starts it.
    expect(code).toMatch(/useMethodRunSweep\(\s*source === "classroom" && !fixedSource \? PINCH_WITNESS : null,/);
  });

  it("the case tab's two sections come from ONE stepper over the chapter's steps", () => {
    expect(TOOL_SRC).toMatch(/lessonStepper\(PINCH_STEPS[,)]/);
    expect((code.match(/lessonStepper\(/g) ?? []).length).toBe(1);
    expect((code.match(/const lessonLimits = /g) ?? []).length).toBe(1);
    //  And the plot is drawn by one definition, placed where each layout wants it.
    expect((TOOL_SRC.match(/<CompositeSvg hot=/g) ?? []).length).toBe(1);
  });

  it("puts the controls beside the figure, and above it on a narrow screen", () => {
    expect(TOOL_SRC).toContain('gridTemplateColumns: "repeat(2, minmax(0, 1fr))"');
    expect(TOOL_SRC).toContain('flexWrap: "wrap"');
    expect(TOOL_SRC).toContain("data-pinch-figure");
  });

  it("still prints the engine's own error text verbatim", () => {
    expect(TOOL_SRC).toContain("{method.err}");
    expect(TOOL_SRC).toContain('title="choupoSolve (WASM)"');
    expect(TOOL_SRC).toContain('ff="monospace"');
  });

  it("keeps the honesty surfaces", () => {
    //  Each of these is a claim about where a number came from; losing one
    //  to a layout change would leave a derived number reading as engine output.
    expect(TOOL_SRC).toContain("PINCH_CLASS_TEXT");
    expect(TOOL_SRC).toContain("Q_recovery,max");
    expect(TOOL_SRC).toContain("engine targets · Q_H,min");
    expect(TOOL_SRC).toContain("thermodynamically admissible candidate");
    expect(TOOL_SRC).toContain("No pinch targets in this run.");
    //  every worked example carries its origin marks
    expect((EXAMPLES_SRC.match(/<Marks run=\{run\}/g) ?? []).length).toBeGreaterThanOrEqual(9);
  });
});
