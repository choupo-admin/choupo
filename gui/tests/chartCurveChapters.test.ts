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
  chartCurveChapters -- the Chart and the Curve chapters of Drying.  The Curve
  chapter is on the anchor skeleton (C535 S6); the Chart chapter is the
  handbook pilot since 2026-12-06 (docs/design/c535-handbook-chapter.md):
  nothing of it waits for a prediction, and its recorded decision is a worked
  example.  Defects each test would have caught: an engine
  panel or a check drawn before the prediction is committed; a lead or a
  question that states the answer of its own prediction or quiz; an engine
  mark without its run; a decision whose right answer is typed instead of read
  from the recording; a hint that points at a step the lesson does not have;
  the Chart card that still said the default pair is nitrogen.
  The engine is not run here (it needs a browser): the recordings are the
  engine's, written by bin/curate/c535_chart_decision.py and
  c535_curve_decision.py.
\*---------------------------------------------------------------------------*/

import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { leadProblems } from "../src/ui/methods/lessonDocument.js";
import { commitPrediction, resetPredictions } from "../src/ui/methods/lessonPredict.js";
import { PsychroTool, richerState } from "../src/ui/methods/PsychroTool.js";
import { DryingCurveTool } from "../src/ui/methods/DryingCurveTool.js";
import {
  EXAMPLE_STATES, PSYCHRO_LIMITS, PSYCHRO_OPENING, PSYCHRO_QUIZ, PSYCHRO_STEPS,
} from "../src/ui/methods/psychroLesson.js";
import {
  DRYING_LIMITS, DRYING_PREDICTIONS, DRYING_QUIZ, DRYING_STEPS,
} from "../src/ui/methods/dryingLesson.js";
import {
  buildChartExample, loadChartDecision, roomierDay, type ChartDecisionRecord,
} from "../src/ui/methods/chartDecision.js";
import {
  buildCurveDecision, loadCurveDecision, observedPace, sooner, timesToTarget, type CurveDecisionRecord,
} from "../src/ui/methods/curveDecision.js";

// The Plotly kit never draws under node; mock it at its one seam (as the other tool tests do).
vi.mock("../src/ui/plotting/plotly.js", () => ({
  Plot: () => null,
  PLOT_COLORS: {
    background: "#1f1f1f", grid: "#3b3b3b", axis: "#828282", text: "#c9c9c9",
    accent: "#26c6da", accent2: "#80deea", warm: "#ffb74d", warm2: "#ff8a65",
    series: ["#26c6da", "#ffb74d"],
  },
  PLOT_CONFIG: {},
  darkLayout: { font: {}, xaxis: {}, yaxis: {}, legend: {} },
}));

const src = (f: string): string => readFileSync(new URL(`../src/ui/methods/${f}`, import.meta.url), "utf-8");
const wrap = (n: ReturnType<typeof createElement>): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const drawChart = (rec?: ChartDecisionRecord | null): string =>
  wrap(createElement(PsychroTool, { catalogue: [], componentFiles: {}, recorded: rec }));
const drawCurve = (rec?: CurveDecisionRecord | null): string =>
  wrap(createElement(DryingCurveTool as FC<{ recorded?: CurveDecisionRecord | null }>, { recorded: rec }));

beforeEach(() => resetPredictions());

describe("the predict gate", () => {
  it("Chart (the handbook pilot): the chart, its controls, every section and the problems are drawn with no commit", () => {
    const h = drawChart(null);
    expect(h).not.toContain("Commit my prediction");
    expect(h).not.toContain("data-waits-for-prediction");
    expect(h).toContain("data-chart-bench");
    expect(h).toContain("data-origin=");
    expect(h).toContain(">Saturation and relative humidity</h4>");
    expect(h).toContain("katex");
    for (const q of PSYCHRO_QUIZ) expect(h, q.id).toContain(`data-quiz-question="${q.id}"`);
  });
  it("Curve: no engine mark, no check and no formula before the commit, and only two parts (chapter rule R4)", () => {
    const h = drawCurve(null);
    expect((h.match(/<h4/g) ?? []).length).toBe(2);   // the question block and the limits
    expect(h).toContain("Commit my prediction");
    expect(h).toContain("data-waits-for-prediction");
    expect(h).not.toContain("data-origin=");
    expect(h).not.toContain("katex");
    expect(h).not.toContain("data-quiz-question=");
  });
  it("after the commit the Curve page draws its five anchors, its checks and its marks in words; the Chart has no anchors", () => {
    commitPrediction(DRYING_PREDICTIONS[0].id, 1);
    const h = drawCurve(null);
    for (const a of ["question", "act", "explain", "check", "limits"]) expect(h).toContain(`data-lesson-anchor="${a}"`);
    for (const q of DRYING_QUIZ) expect(h, q.id).toContain(`data-quiz-question="${q.id}"`);
    expect(h).toContain("computed now by Choupo");
    expect(h).toContain('data-lesson-anchor="diagnose"');
    expect(drawChart(null)).toContain("computed now by Choupo");
    expect(drawChart(null)).not.toContain("data-lesson-anchor");
  });
});

describe("leads and questions give no answer", () => {
  const curveLead = "A tray of wet sugar dries in warm air.  You predict how it loses water, then read the "
    + "engine's curve and what it means for a dryer's size.";
  it("the Curve lead holds no digit and no right-answer text; the Chart, a handbook chapter, has no lead box", () => {
    expect(leadProblems({ title: "", question: "", steps: DRYING_STEPS, quiz: DRYING_QUIZ, limits: DRYING_LIMITS }, curveLead)).toEqual([]);
    expect(drawChart(null)).not.toContain("Short of time?");
    expect(drawChart(null)).not.toContain("data-lesson-lead");
    commitPrediction(DRYING_PREDICTIONS[0].id, 1);
    expect(drawCurve(null)).toContain("Short of time?");
  });
  it("the Chart question no longer says relative humidity falls; the Curve question no longer says it does not", () => {
    const c = src("PsychroTool.tsx"), d = src("DryingCurveTool.tsx");
    expect(c).not.toMatch(/falls, so that percentage/);
    expect(c).not.toMatch(/keep its humidity/);
    expect(d).not.toMatch(/it does not, and a dryer/);
    expect(d).not.toMatch(/1\.43 ks|1\.69 ks/);
    expect(c).not.toMatch(/Y = 0\.1525/);
  });
  it("the Chart card no longer says the default pair is nitrogen", () => {
    expect(src("PsychroTool.tsx")).not.toMatch(/default pair, nitrogen/);
    expect(PSYCHRO_OPENING).toMatch(/the default is air and water at 101 325 Pa/);
    const lim = PSYCHRO_LIMITS.find((l) => l.id === "carrier-is-not-air")!;
    expect(lim.title).not.toMatch(/default carrier is nitrogen/);
  });
});

describe("hints", () => {
  it("every quiz question of both pages has a hint that points at a step the lesson has", () => {
    for (const [quiz, steps] of [[PSYCHRO_QUIZ, PSYCHRO_STEPS], [DRYING_QUIZ, DRYING_STEPS]] as const)
      for (const q of quiz) {
        expect(q.hint, q.id).toBeTruthy();
        expect(steps.some((s) => s.n === q.hintStep), q.id).toBe(true);
        // a hint says where to look; it does not repeat the right answer
        expect(q.hint!.toLowerCase(), q.id).not.toContain(q.options[q.correct]!.toLowerCase());
      }
  });
});

describe("the comparisons are answered by an ordering of engine numbers", () => {
  it("Chart (Example 1): which air holds more vapour; a tie is a tie", () => {
    //  The Chart's comparison is Example 1 of the handbook chapter now: an ordering, no prediction.
    expect(richerState(0.0133, 0.0072)).toBe(0);
    expect(richerState(0.0072, 0.0133)).toBe(1);
    expect(richerState(0.0100, 0.0102)).toBe(2);
    expect(richerState(null, 0.01)).toBeNull();
    expect(EXAMPLE_STATES).toHaveLength(2);
  });
  it("Curve: steady to the end / steady then slower / slower from the start", () => {
    expect(observedPace([1, 1, 1, 1], 1)).toBe(0);
    expect(observedPace([1, 1, 0.5, 0.1], 1)).toBe(1);
    expect(observedPace([0.6, 0.4, 0.2], 1)).toBe(2);
    expect(observedPace([], 1)).toBeNull();
    expect(DRYING_PREDICTIONS[0].options).toHaveLength(3);
  });
});

describe("every engine mark carries its run", () => {
  it("in the Chart page, the Curve page and its cards", () => {
    for (const f of ["PsychroTool.tsx", "DryingCurveTool.tsx", "DryingCards.tsx"]) {
      const t = src(f);
      for (const m of t.matchAll(/<OriginMark\s+of=(\{\[[^\]]*\]\}|"[a-z]+")[\s\S]*?\/>/g)) {
        if (/engine/.test(m[1]!)) expect(m[0], `${f}: ${m[0].slice(0, 70)}`).toMatch(/\brun=/);
      }
    }
  });
});

// ---- the decisions ---------------------------------------------------------------

describe("Chart example (Example 4 of the handbook chapter), read from the recording", () => {
  const rec = loadChartDecision()!;
  it("the recording exists, names its case and the engine commit", () => {
    expect(rec).not.toBeNull();
    expect(rec.case).toBe("props/heat/psychro02_air_water");
    expect(rec.engineCommit).toMatch(/^[0-9a-f]{7,}$/);
  });
  it("the stream named is the one whose heated air has the lower wet bulb, and the sentence names both orderings", () => {
    const ex = buildChartExample(rec);
    const [a, b] = rec.days;
    const win = a.heated.wetBulb_C < b.heated.wetBulb_C ? 0 : 1;
    expect(ex.larger).toBe(win);
    expect(roomierDay(rec)).toBe(win);
    const W = rec.days[win]!, L = rec.days[1 - win]!;
    expect(ex.sentences[1]).toContain(`stream ${W.id} has the lower wet-bulb temperature`);
    expect(ex.sentences[1]).toContain(W.heated.Y < L.heated.Y ? "the lower humidity ratio" : "the higher humidity ratio");
    // the depression is the page's one subtraction, on two recorded numbers
    for (const r of ex.rows) expect(r.depression_K).toBeCloseTo(r.heated.T_C - r.heated.wetBulb_C, 12);
    expect(ex.rows[win]!.depression_K).toBeGreaterThan(ex.rows[1 - win]!.depression_K);
  });
  it("flipping the recorded wet bulbs flips the stream named (nothing is typed)", () => {
    const flipped: ChartDecisionRecord = JSON.parse(JSON.stringify(rec));
    const [x, y] = [flipped.days[0].heated.wetBulb_C, flipped.days[1].heated.wetBulb_C];
    flipped.days[0].heated.wetBulb_C = y; flipped.days[1].heated.wetBulb_C = x;
    expect(buildChartExample(flipped).larger).not.toBe(buildChartExample(rec).larger);
    expect(buildChartExample(flipped).sentences[1]).not.toBe(buildChartExample(rec).sentences[1]);
  });
  it("the intake relative humidity is called misleading only when the recording shows it", () => {
    const ex = buildChartExample(rec);
    const W = rec.days[ex.larger as 0 | 1]!, L = rec.days[1 - (ex.larger as 0 | 1)]!;
    expect(ex.sentences.some((t) => t.includes("orders the two streams the other way")))
      .toBe(W.intake.RH_pct > L.intake.RH_pct);
    const tie: ChartDecisionRecord = JSON.parse(JSON.stringify(rec));
    tie.days[1].heated.wetBulb_C = tie.days[0].heated.wetBulb_C;
    expect(buildChartExample(tie).larger).toBe(2);
    expect(buildChartExample(tie).sentences).toHaveLength(2);
  });
  it("draws the stored run with its mark at once; without a recording the example says so and the page stands", () => {
    expect(drawChart(null)).toContain("data-example-unrecorded");
    expect(drawChart(null)).not.toContain("data-two-intakes");
    expect(drawChart(rec)).toContain("data-two-intakes");
    expect(drawChart(rec)).toContain("stored result of case");
    expect(drawChart(rec)).not.toContain('data-quiz-question="decide"');
  });
});

describe("Curve decision, read from the recording", () => {
  const rec = loadCurveDecision()!;
  it("the recording exists, names its case and the engine commit", () => {
    expect(rec).not.toBeNull();
    expect(rec.case).toBe("batch/drying/dryer01_sucrose_tray");
    expect(rec.engineCommit).toMatch(/^[0-9a-f]{7,}$/);
    expect(rec.runs.map((r) => r.id)).toEqual(["base", "halve", "heat"]);
  });
  it("the right option orders the two recorded times and the winner meets the deadline", () => {
    const t = timesToTarget(rec);
    expect(t.base === null || t.base > rec.deadline_s).toBe(true);   // the problem is real
    const win = sooner(rec);
    expect(win).toBe(t.halve! <= t.heat! ? 0 : 1);
    expect(buildCurveDecision(rec)!.correct).toBe(win);
    expect(Math.min(t.halve!, t.heat!)).toBeLessThanOrEqual(rec.deadline_s);
  });
  it("the justification is the ordering of R_constant and X_equilibrium against the case as it stands", () => {
    const q = buildCurveDecision(rec)!;
    const [base, halve, heat] = rec.runs;
    const W = sooner(rec) === 0 ? halve : heat;
    const rateUp = W.kpis.R_constant > base.kpis.R_constant * 1.001;
    const floorDown = W.kpis.X_equilibrium < base.kpis.X_equilibrium * 0.999;
    const right = q.justify!.options[q.justify!.correct]!;
    expect(right).toContain(rateUp ? "R_constant is higher" : "R_constant is unchanged");
    expect(right).toContain(floorDown ? "X_equilibrium is lower" : "X_equilibrium is unchanged");
    expect(new Set(q.justify!.options).size).toBe(4);
    expect(q.hint && q.hintStep).toBeTruthy();
  });
  it("a deadline nobody meets makes 'neither' the answer; one change only makes it the answer", () => {
    const tight: CurveDecisionRecord = { ...rec, deadline_s: 1 };
    expect(sooner(tight)).toBe(2);
    expect(buildCurveDecision(tight)).toBeNull();
    const t = timesToTarget(rec);
    const between: CurveDecisionRecord = { ...rec, deadline_s: Math.max(t.halve!, t.heat!) - 1 };
    expect(sooner(between)).toBe(t.halve! > t.heat! ? 1 : 0);
  });
  it("draws the stored run with its mark and the check once committed", () => {
    commitPrediction(DRYING_PREDICTIONS[0].id, 1);
    expect(drawCurve(rec)).toContain('data-quiz-question="decide"');
    expect(drawCurve(rec)).toContain("stored result of case");
    expect(drawCurve(null)).toContain("data-decision-disabled");
  });
});

describe("the recorders", () => {
  it("each script says it computes nothing and names its output", () => {
    for (const f of ["c535_chart_decision.py", "c535_curve_decision.py"]) {
      const t = readFileSync(new URL(`../../bin/curate/${f}`, import.meta.url), "utf-8");
      expect(t).toMatch(/Recorded/i);
      expect(t).toMatch(/DecisionRecorded\.json/);
    }
  });
});
