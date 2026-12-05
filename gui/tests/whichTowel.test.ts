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
  whichTowel -- the Start chapter of Drying (C535 S5).  Defects each test
  would have caught: an engine panel drawn before the prediction is
  committed (the whole point of the chapter); a slider that writes into a
  dict key that is not unique; a dry mass that drifts from the case; a
  decision whose right answer is typed instead of read from the recording;
  a lead that gives the answer away.
  The engine is not run here (needs a browser); the interim witness's numbers
  come from its golden `expected`.
\*---------------------------------------------------------------------------*/

import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { applyDictOverride, type ScalarOverride } from "../src/case/methodRun.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import { leadProblems } from "../src/ui/methods/lessonDocument.js";
import { commitPrediction, resetPredictions } from "../src/ui/methods/lessonPredict.js";
import { WhichTowelTool } from "../src/ui/methods/WhichTowelTool.js";
import {
  TOWEL_LIMITS, TOWEL_PREDICTIONS, TOWEL_QUIZ, TOWEL_STEPS,
} from "../src/ui/methods/whichTowelLesson.js";
import {
  DECLARED_K_Y, DRY_AIR_Y, HUMID_AIR_KNOB, TOWEL_END_TIME, TOWEL_WITNESS, TRAY_SOLID_KG,
  humidityGap, observedFirst, observedFloor, smaller, towelOverrides, trayFacts, valueAt, waterLeft,
  type TrayFacts,
} from "../src/ui/methods/whichTowelFacts.js";
import {
  buildDecision, decisionTimes, fasterRoom, loadRecordedDecision, type RecordedDecision,
} from "../src/ui/methods/whichTowelDecision.js";
import { timeToReach } from "../src/ui/methods/dryingBalance.js";
import { METHOD_TOOLS, familyOf } from "../src/ui/methods/registry.js";
import { REPO } from "./witnessOutputs.js";

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (rec?: RecordedDecision | null): string => wrap(createElement(WhichTowelTool as FC<{ recorded?: RecordedDecision | null }>, { recorded: rec }));

/** A decision recording of the contract's SHAPE (the laptop's script writes the real one):
 *  room B's fan helps, so B wins; the numbers are a fixture, not the engine's. */
const fixture = (over?: { bFaster?: boolean }): RecordedDecision => {
  const t = [0, 100, 200, 300, 400];
  const fast = [0.3, 0.2, 0.1, 0.05, 0.04], slow = [0.3, 0.25, 0.2, 0.15, 0.1];
  const bFaster = over?.bFaster ?? true;
  return {
    case: "batch/drying/dryer04_two_rooms", engineCommit: "abc1234", target: 0.08,
    rooms: [
      { id: "A", label: "Room A", Y: 0.006, k_Y: 0.05, t, X: bFaster ? slow : fast,
        kpis: { R_constant: 0.0007, X_equilibrium: 0.01 } },
      { id: "B", label: "Room B", Y: 0.009, k_Y: 0.1, t, X: bFaster ? fast : slow,
        kpis: { R_constant: 0.0012, X_equilibrium: 0.02 } },
    ],
  };
};

beforeEach(() => resetPredictions());

describe("the predict gate", () => {
  it("draws no engine mark and no formula before both predictions are committed", () => {
    const h = draw(null);
    expect(h).toContain("Commit my prediction");
    expect(h).not.toContain("data-origin=");
    expect(h).not.toContain("katex");
    expect(h).not.toContain("data-card=");
    expect(h).toContain("data-waits-for-prediction");
  });
  it("one commit is not enough; both open the engine panel", () => {
    commitPrediction(TOWEL_PREDICTIONS[0].id, 0);
    expect(draw(null)).not.toContain("data-card=\"two-trays\"");
    commitPrediction(TOWEL_PREDICTIONS[1].id, 1);
    const h = draw(null);
    expect(h).toContain("data-card=\"two-trays\"");
    expect(h).toContain("data-origin=");
    expect(h).toContain("two trays in two warm air streams");
    expect(h).toContain("computed now by Choupo");
  });
  it("draws no question before the commit and every question after it (a hint on each)", () => {
    expect(draw(null)).not.toContain("data-quiz-question=");
    commitPrediction(TOWEL_PREDICTIONS[0].id, 0);
    commitPrediction(TOWEL_PREDICTIONS[1].id, 1);
    const h = draw(null);
    for (const q of TOWEL_QUIZ) {
      expect(h, q.id).toContain(`data-quiz-question="${q.id}"`);
      expect(q.hint, q.id).toBeTruthy();
      expect(TOWEL_STEPS.some((s) => s.n === q.hintStep), q.id).toBe(true);
    }
  });
  it("names the case it is the interim of, and draws the five anchors", () => {
    commitPrediction(TOWEL_PREDICTIONS[0].id, 0);
    commitPrediction(TOWEL_PREDICTIONS[1].id, 1);
    const h = draw(null);
    for (const a of ["question", "act", "explain", "check", "limits"]) expect(h).toContain(`data-lesson-anchor="${a}"`);
    expect(h).toContain("Two towels");
    expect(h).toContain("What the air carried away");
    expect(h).toContain("A floor that time cannot pass");
  });
});

describe("the lead and the question", () => {
  it("the lead holds no digit and no right-answer text", () => {
    const lead = "Two wet towels and one question about the air.  You predict, the engine "
      + "dries two trays, and you find out what the air did with the water.  Short of time: "
      + "the answer is under What the air carried away.";
    expect(leadProblems({ title: "", question: "", steps: TOWEL_STEPS, quiz: TOWEL_QUIZ, limits: TOWEL_LIMITS }, lead)).toEqual([]);
    expect(draw(null)).toContain("Short of time?");
  });
  it("the first step (the question) holds no formula and no number", () => {
    expect(TOWEL_STEPS[0]!.formula).toBeUndefined();
    expect(TOWEL_STEPS[0]!.body).not.toMatch(/\d/);
  });
});

describe("the overrides resolve against the bundled witness", () => {
  const raws = (): { [k: string]: string } => tutorialByName(TOWEL_WITNESS)!.files.rawFiles!;
  it("both sets write Y once and endTime once", () => {
    for (const set of towelOverrides(HUMID_AIR_KNOB.def)) {
      let fs = raws()["system/flowsheetDict"]!;
      let cd = raws()["system/controlDict"]!;
      for (const o of set) {
        if (o.file === "system/flowsheetDict") fs = applyDictOverride(fs, o);
        else cd = applyDictOverride(cd, o);
      }
      expect(cd).toMatch(new RegExp(`endTime\\s+${TOWEL_END_TIME};`));
    }
    expect((towelOverrides(0.02)[1]!.find((o) => (o as ScalarOverride).key === "Y") as ScalarOverride).value).toBe(0.02);
    expect((towelOverrides(0.02)[0]!.find((o) => (o as ScalarOverride).key === "Y") as ScalarOverride).value).toBe(DRY_AIR_Y);
  });
  it("the knob's box holds its default and the dry air", () => {
    expect(HUMID_AIR_KNOB.def).toBeGreaterThanOrEqual(HUMID_AIR_KNOB.min);
    expect(HUMID_AIR_KNOB.def).toBeLessThanOrEqual(HUMID_AIR_KNOB.max);
    expect(DRY_AIR_Y).toBeLessThan(HUMID_AIR_KNOB.min);
  });
  it("k_Y is read from the case, not typed", () => {
    expect(DECLARED_K_Y).toBeCloseTo(0.05, 12);
  });
  it("the dry mass is the campaign's: initial mass / (1 + X_0) from the golden", () => {
    const g: { [u: string]: { [k: string]: number } } = {};
    const dir = "tutorials/batch/drying/dryer01_sucrose_tray";
    for (const line of readFileSync(join(REPO, dir, "expected"), "utf-8").split("\n")) {
      const m = /^kpi\s+(\S+)\s+(\S+)\s+(\S+)/.exec(line);
      if (m) (g[m[1]!] ??= {})[m[2]!] = Number(m[3]);
    }
    expect(g["campaign"]!["mass_kg_initial"]! / (1 + g["dryer"]!["X_initial"]!)).toBeCloseTo(TRAY_SOLID_KG, 6);
  });
});

describe("the orderings read engine numbers only", () => {
  const f = (o: Partial<TrayFacts>): TrayFacts => ({
    Y: 0.01, R_constant: 7e-4, X_equilibrium: 0.01, X_initial: 0.3, X_critical: 0.12, t_critical: 1000,
    t: [0, 1000, 2000], X: [0.3, 0.12, 0.05], ...o,
  });
  it("smaller: order, tie, missing", () => {
    expect(smaller(1, 2)).toBe(0);
    expect(smaller(2, 1)).toBe(1);
    expect(smaller(1, 1.01)).toBe(2);
    expect(smaller(null, 1)).toBeNull();
  });
  it("the two predictions' observed options", () => {
    expect(observedFirst(f({ t_critical: 900 }), f({ t_critical: 1200 }))).toBe(0);
    expect(observedFirst(f({ t_critical: 1200 }), f({ t_critical: 900 }))).toBe(1);
    expect(observedFirst(f({}), f({}))).toBe(2);
    expect(observedFloor(f({ X_equilibrium: 0.01 }), f({ X_equilibrium: 0.025 }))).toBe(1);
    expect(observedFloor(f({}), f({}))).toBe(0);
    expect(observedFirst(f({ t_critical: null }), f({}))).toBeNull();
  });
  it("valueAt interpolates between the bracketing samples; waterLeft and the gap are page arithmetic", () => {
    expect(valueAt([0, 100], [0.3, 0.1], 50)).toBeCloseTo(0.2, 12);
    expect(valueAt([0, 100], [0.3, 0.1], 200)).toBeNull();
    expect(waterLeft(f({}), 1000)).toBeCloseTo(TRAY_SOLID_KG * (0.3 - 0.12), 12);
    expect(humidityGap(f({ R_constant: 7e-4 }))).toBeCloseTo(7e-4 / DECLARED_K_Y, 12);
    expect(trayFacts(null, 0.01).t).toEqual([]);
  });
});

describe("the decision, from a recording", () => {
  it("is disabled, with one sentence, while the recording does not exist", () => {
    expect(loadRecordedDecision()).toBeNull();
    commitPrediction(TOWEL_PREDICTIONS[0].id, 0);
    commitPrediction(TOWEL_PREDICTIONS[1].id, 1);
    const h = draw(null);
    expect(h).toContain("data-decision-disabled");
    expect(h).toContain("waits for the recorded run");
    expect(h).not.toContain("stored result of case");
  });
  it("every option is built from the recording; the right index is the ordering of its times", () => {
    for (const bFaster of [true, false]) {
      const rec = fixture({ bFaster });
      const q = buildDecision(rec)!;
      const times = decisionTimes(rec);
      expect(times.A).toBe(timeToReach(rec.rooms[0].t, rec.rooms[0].X, rec.target));
      expect(fasterRoom(rec)).toBe(bFaster ? 1 : 0);
      expect(q.correct).toBe(fasterRoom(rec));
      expect(q.options[q.correct]).toBe(rec.rooms[q.correct]!.label);
      // the justification's right option is the combination the kpis show
      const win = rec.rooms[fasterRoom(rec) as 0 | 1];
      const lose = rec.rooms[fasterRoom(rec) === 0 ? 1 : 0];
      const right = q.justify!.options[q.justify!.correct]!;
      expect(right.includes("the higher constant rate")).toBe(win.kpis.R_constant > lose.kpis.R_constant);
      expect(right.includes("the lower floor")).toBe(win.kpis.X_equilibrium < lose.kpis.X_equilibrium);
      expect(new Set(q.justify!.options).size).toBe(4);
      // each datum carries its own origin, and the engine rows say they are stored
      expect(q.data!.some((d) => d.origin === "engine" && /stored run/.test(d.note ?? ""))).toBe(true);
      expect(q.hint).toBeTruthy();
    }
  });
  it("is null when neither room reaches the target", () => {
    const rec = fixture();
    expect(buildDecision({ ...rec, target: 0.001 })).toBeNull();
    expect(fasterRoom({ ...rec, target: 0.001 })).toBe(2);
  });
  it("draws with its stored mark and the quiz item once recorded and committed", () => {
    commitPrediction(TOWEL_PREDICTIONS[0].id, 0);
    commitPrediction(TOWEL_PREDICTIONS[1].id, 1);
    const h = draw(fixture());
    expect(h).toContain("stored result of case");
    expect(h).toContain("Which room brings the tray");
    expect(h).not.toContain("data-decision-disabled");
  });
});

describe("registry", () => {
  it("is a live intro tool in the Drying family, first, on psychro's shelf", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "which-towel-dries-first")!;
    expect(t.status).toBe("live");
    expect(t.level).toBe("intro");
    expect(t.theory).toBe("sec:drying-two-rooms");
    expect(t.discipline).toBe(METHOD_TOOLS.find((m) => m.id === "psychro")!.discipline);
    expect(familyOf("which-towel-dries-first")?.steps[0]!.tool).toBe("which-towel-dries-first");
    expect(familyOf("which-towel-dries-first")?.steps[0]!.label).toBe("Start");
  });
});
