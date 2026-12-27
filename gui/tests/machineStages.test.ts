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
  machineStages -- the chapter "Turbine and compressor, stage by stage" (tool id
  `machine-stages`; BACKLOG C1004, slice S2a).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: seven steps in order, no digit of a run typed in
        the prose, the limits say what is not treated;
    (b) the selection: a knob position returns the recorded run it names, and
        an efficiency off the base value only where the sweep exists;
    (c) the arithmetic: shares add to one, the chain total is the sum of the
        stage rows, an intercooled chain's stages do equal work, the sweep's
        least work lies at the geometric mean, and every prediction's
        `observed` is the ordering of the table's own rows;
    (d) one quantity, one value: the overall efficiency in the opening is the
        row of the count table, and the page renders the six cards;
    (e) the wiring: the registry entry exists and is live;
    (g) the steam turbine (slice S4): the stage of the first drops, the reheat
        factor by hand against the recorded quotient, the works in falling
        order, and no sentence left that says steam is not shown.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { beforeAll, describe, expect, it } from "vitest";

import { commitPrediction } from "../src/ui/methods/lessonPredict.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { MACHINE_LIMITS, MACHINE_OPENING, MACHINE_STEPS } from "../src/ui/methods/machineStagesLesson.js";
import { MachineStagesTool, PREDICTIONS, machineBlocks } from "../src/ui/methods/MachineStagesTool.js";
import { MACHINE_QUIZ } from "../src/ui/methods/machineStagesQuiz.js";
import { CONSTANTS, SATURATED_VAPOR, chainWorkKW, intercoolingRows, recordedRun, steamInletRows } from "../src/ui/methods/machineStagesFacts.js";
import {
  BASE_ETA, COUNTS, problemRows, coolingSaving, etaIsFree, firstDrops, geometricMeanBar, isentropicSumRatio, steamLimit, steamProblem, steamWork, lastOverFirst, overallEta, selectedRun, stationsOf, sweepOptimumBar, workShares,
} from "../src/ui/methods/machineStagesChapterFacts.js";

const html = (): string => renderToStaticMarkup(
  createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(MachineStagesTool))));

describe("(a) the chapter as data", () => {
  it("seven steps in order, limits, and no digit of a run in the prose", () => {
    expect(MACHINE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(MACHINE_OPENING.length).toBeGreaterThan(200);
    const prose = MACHINE_STEPS.map((s) => s.body + (s.note ?? "")).join(" ") + MACHINE_OPENING;
    expect(prose).not.toMatch(/\d/);
    const limits = MACHINE_LIMITS.map((l) => l.body).join(" ");
    for (const w of ["blade", "ideal gas"]) expect(limits).toContain(w);
  });
  it("the blocks follow the steps", () => {
    const b = machineBlocks({ strip: "a", hs: "b", efficiency: "c", count: "d", work: "e", optimum: "f", steam: "h", steamWork: "i", problems: "g" });
    expect(b.map((x) => x.title)).toEqual(MACHINE_STEPS.map((s) => s.title));
  });
  it("the reheat and preheat factors are named and defined where the ratio is read", () => {
    const notes = MACHINE_STEPS.map((s) => s.note ?? "").join(" ");
    expect(notes).toContain("reheat factor");
    expect(notes).toContain("preheat factor");
    expect(notes).toContain("sum of the isentropic works of the stages");
  });
});

describe("(b) the selection", () => {
  it("a stage count returns its recorded run, in both machines", () => {
    for (const n of COUNTS) {
      expect(selectedRun("compressor", n, BASE_ETA, false)?.n).toBe(n);
      expect(selectedRun("turbine", n, BASE_ETA, false)?.n).toBe(n);
      expect(selectedRun("compressor", n, BASE_ETA, true)?.intercooled).toBe(true);
    }
  });
  it("the efficiency sweep exists at four stages without cooling only", () => {
    expect(etaIsFree(4, false)).toBe(true);
    expect(etaIsFree(3, false)).toBe(false);
    expect(etaIsFree(4, true)).toBe(false);
    expect(selectedRun("compressor", 4, 0.7, false)?.eta_stage).toBeCloseTo(0.7, 12);
    expect(selectedRun("compressor", 3, 0.7, false)?.eta_stage).toBeCloseTo(BASE_ETA, 12);
  });
});

describe("(c) the arithmetic", () => {
  it("shares add to one and the chain total is the sum of the stage rows, as the table stores it", () => {
    for (const n of COUNTS) {
      const r = recordedRun("compressor", n)!;
      expect(workShares(r).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
      expect(chainWorkKW(r.stages)).toBeCloseTo(r.chain.W_shaft_kW, 9);
    }
  });
  it("with cooling to the feed temperature every stage does the same work", () => {
    const r = recordedRun("compressorIntercooled", 4)!;
    for (const s of r.stages) expect(s.W_shaft_kW).toBeCloseTo(r.stages[0]!.W_shaft_kW, 6);
    expect(coolingSaving(4)!).toBeGreaterThan(0);
    expect(lastOverFirst(recordedRun("compressor", 4)!)).toBeGreaterThan(1);
  });
  it("the intercooling sweep is least at the geometric mean of the end pressures", () => {
    expect(sweepOptimumBar()).toBeCloseTo(geometricMeanBar(), 9);
    const w = intercoolingRows().map((r) => r.W_shaft_kW);
    expect(Math.min(...w)).toBe(w[intercoolingRows().findIndex((r) => r.interstage_bar === sweepOptimumBar())]);
  });
  it("the overall efficiencies sit on the sides of the stage's the chapter says", () => {
    expect(overallEta(recordedRun("compressor", 4)!)!).toBeLessThan(BASE_ETA);
    expect(overallEta(recordedRun("turbine", 4)!)!).toBeGreaterThan(BASE_ETA);
    expect(PREDICTIONS.map((p) => p.observed)).toEqual([0, 0, 0, 1, 1, 0]);
  });
  it("the strip's stations are the run's: the feed first, one more than the stages (plus the coolers)", () => {
    expect(stationsOf(recordedRun("compressor", 4)!).length).toBe(5);
    expect(stationsOf(recordedRun("compressorIntercooled", 4)!).length).toBe(8);
  });
});

describe("(d) one quantity, one value, and the page renders", () => {
  beforeAll(() => { for (const p of PREDICTIONS) commitPrediction(p.id, p.observed ?? 0); });
  it("the overall efficiency of the opening is the count table's row", () => {
    const v = String(Number(overallEta(recordedRun("compressor", 4)!)!.toPrecision(4)));
    expect(html().split(v).length - 1).toBeGreaterThanOrEqual(3);
  });
  it("the cards are on the page, marked, and the strip says it is a schematic", () => {
    const out = html();
    for (const c of ["strip", "hs", "efficiency", "count", "work", "optimum", "steam", "steam-work"]) expect(out).toContain(`data-card="${c}"`);
    expect(out).toContain("schematic");
    expect(out).toContain('data-figure="strip"');
  });
});

describe("(f) the quiz and the problems (S2b)", () => {
  it("seven questions, keys inside the options, every step named exists, keys computed from the rows", () => {
    expect(MACHINE_QUIZ.length).toBeGreaterThanOrEqual(5);
    const steps = new Set(MACHINE_STEPS.map((x) => x.n));
    for (const q of MACHINE_QUIZ) {
      expect(q.correct).toBeGreaterThanOrEqual(0);
      expect(q.correct).toBeLessThan(q.options.length);
      expect(new Set(q.options).size).toBe(q.options.length);
      for (const n of q.steps) expect(steps.has(n)).toBe(true);
    }
    const byId = Object.fromEntries(MACHINE_QUIZ.map((q) => [q.id, q]));
    expect(byId["ms-machine-vs-stage"]!.options[byId["ms-machine-vs-stage"]!.correct]).toBe("the compressor is below the stage and the turbine above");
    expect(byId["ms-isentropic-sum"]!.options[byId["ms-isentropic-sum"]!.correct]).toBe("above one");
    expect(byId["ms-cooled-stage-work"]!.options[byId["ms-cooled-stage-work"]!.correct]).toBe("the same");
    expect(byId["ms-interstage"]!.options[byId["ms-interstage"]!.correct]).toBe("at the geometric mean of the end pressures");
    expect(byId["ms-count-trend"]!.options[byId["ms-count-trend"]!.correct]).toBe("it falls");
    expect(byId["ms-eta-one"]!.options[byId["ms-eta-one"]!.correct]).toBe("equal to one");
    expect(byId["ms-cooling-saving"]!.options[byId["ms-cooling-saving"]!.correct]).toBe(`${Math.round(100 * coolingSaving(4)!)} %`);
  });
  it("the problems' rows agree with the table: the optimum is the geometric mean, the efficiencies are the quotients", () => {
    const r = problemRows();
    expect(r.interstage.optimumBar).toBeCloseTo(r.interstage.geometricBar, 9);
    expect(r.interstage.lowOverOptimum).toBeGreaterThan(1);
    expect(r.interstage.highOverOptimum).toBeGreaterThan(1);
    expect(r.interstage.stageWorksEqual).toBe(true);
    expect(r.machine.compressorWholeKW / r.machine.compressorChainKW).toBeCloseTo(r.machine.compressorEta, 9);
    expect(r.machine.turbineChainKW / r.machine.turbineWholeKW).toBeCloseTo(r.machine.turbineEta, 9);
    expect(r.count.compressorStep).toBeGreaterThan(0);
    expect(r.count.turbineStep).toBeGreaterThan(0);
  });
  it("the page draws the four problems and the quiz", () => {
    const out = html();
    for (const p of ["p1", "p2", "p3", "p4"]) expect(out).toContain(`data-problem="${p}"`);
    expect(out).toContain("Open problems, with worked solutions");
  });
});

describe("(g) the steam turbine (S4)", () => {
  beforeAll(() => { for (const p of PREDICTIONS) commitPrediction(p.id, p.observed ?? 0); });
  const run = recordedRun("steamTurbine", 4)!;
  it("the first drops: stage 2 of four, between a dry and a wet pressure; more stages never widen the place", () => {
    const f = firstDrops(run)!;
    expect(f.stage).toBe(2);
    expect(run.stations[1]!.vf).toBe(1);
    expect(run.stations[2]!.vf).toBeLessThan(1);
    expect(f.dryBar).toBeCloseTo(run.stages[1]!.P_in / 1e5, 6);
    expect(f.wetBar).toBeCloseTo(run.stages[1]!.P_out / 1e5, 6);
    const width = (n: number) => { const x = firstDrops(recordedRun("steamTurbine", n)!)!; return x.dryBar / x.wetBar; };
    for (let i = 1; i < COUNTS.length; i++) expect(width(COUNTS[i]!)).toBeLessThan(width(COUNTS[i - 1]!));
    expect(firstDrops(recordedRun("turbine", 4)!)).toBeNull();
  });
  it("a wet station sits on the saturation line: its temperature is between the two rows of the line around its pressure", () => {
    for (const s of run.stations.filter((x) => x.vf < 1)) {
      const i = SATURATED_VAPOR.findIndex((r) => r.P > s.P);
      expect(s.T).toBeGreaterThan(SATURATED_VAPOR[i - 1]!.T);
      expect(s.T).toBeLessThan(SATURATED_VAPOR[i]!.T);
      expect(s.h_kJ_per_kg).toBeLessThan(SATURATED_VAPOR[i]!.h_kJ_per_kg);
    }
  });
  it("the reheat factor by hand is the recorded quotient, and the overall efficiency is the stage's times it", () => {
    const p = steamProblem();
    expect(p.reheat).toBeCloseTo(isentropicSumRatio(run)!, 9);
    expect(p.reheat).toBeGreaterThan(1);
    expect(p.etaByFactor).toBeCloseTo(overallEta(run)!, 9);
    expect(p.etaByWork).toBeCloseTo(overallEta(run)!, 9);
    //  first law of the chain: the works add to the enthalpy the steam loses between its two ends
    const h = run.stations.map((s) => s.h_kJ_per_kg);
    expect(p.kJPerKg).toBeCloseTo(h[0]! - h[h.length - 1]!, 5);
    expect(p.steamKgS * p.kJPerKg).toBeCloseTo(50000, 6);
  });
  it("every stage gives less than the one before, and the ideal work per mole over the mean of xT stays within a tenth of R ln r", () => {
    const w = steamWork(run);
    for (let i = 1; i < w.length; i++) { expect(w[i]!.workKW).toBeLessThan(w[i - 1]!.workKW); expect(w[i]!.meanXT).toBeLessThan(w[i - 1]!.meanXT); }
    for (const r of w) expect(Math.abs(r.perMolK / steamLimit(run) - 1)).toBeLessThan(0.1);
  });
  it("an ideal stage leaves its steam wetter than the real one, once the outlet is wet", () => {
    for (const [i, s] of run.stages.entries()) if (run.stations[i + 1]!.vf < 1) expect(s.vf_out_isen!).toBeLessThan(run.stations[i + 1]!.vf);
  });
  it("hotter steam moves the first drops to a later stage and dries the outlet", () => {
    const rows = steamInletRows();
    expect(rows.map((r) => r.T_in_K)).toEqual(CONSTANTS.steam.T_in_sweep_K);
    const stage = rows.map((r) => firstDrops(r.run)!.stage), out = rows.map((r) => r.run.stations[4]!.vf);
    for (let i = 1; i < rows.length; i++) { expect(stage[i]!).toBeGreaterThanOrEqual(stage[i - 1]!); expect(out[i]!).toBeGreaterThan(out[i - 1]!); }
    expect(stage[stage.length - 1]!).toBe(4);
  });
  it("the page shows the crossing stage, one reheat factor in every place, and keeps no sentence that hides the steam turbine", () => {
    const out = html(), f = String(Number(isentropicSumRatio(run)!.toPrecision(5)));
    expect(out).toContain("first drops appear in stage");
    expect(out.split(f).length - 1).toBeGreaterThanOrEqual(3);
    expect(out).toContain("data-saturated-vapor");
    const text = [MACHINE_OPENING, ...MACHINE_STEPS.map((s) => s.body + (s.note ?? "")), ...MACHINE_LIMITS.map((l) => l.body)].join(" ");
    expect(text).not.toMatch(/steam turbine is not shown|changes of phase are not treated/);
    const limits = MACHINE_LIMITS.map((l) => l.id);
    for (const id of ["equilibrium-drops", "no-moisture-loss", "no-measured-machine"]) expect(limits).toContain(id);
  });
});

describe("(e) the wiring", () => {
  it("the registry entry exists and is live", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "machine-stages");
    expect(e).toBeDefined();
    expect(e?.status).toBe("live");
  });
});
