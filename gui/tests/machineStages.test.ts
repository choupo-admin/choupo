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
    (a) the chapter as data: five steps in order, no digit of a run typed in
        the prose, the limits name what waits (E1, E4, the ratio's name);
    (b) the selection: a knob position returns the recorded run it names, and
        an efficiency off the base value only where the sweep exists;
    (c) the arithmetic: shares add to one, the chain total is the sum of the
        stage rows, an intercooled chain's stages do equal work, the sweep's
        least work lies at the geometric mean, and every prediction's
        `observed` is the ordering of the table's own rows;
    (d) one quantity, one value: the overall efficiency in the opening is the
        row of the count table, and the page renders the six cards;
    (e) the wiring: the registry entry exists and is not yet live.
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
import { chainWorkKW, intercoolingRows, recordedRun } from "../src/ui/methods/machineStagesFacts.js";
import {
  BASE_ETA, COUNTS, coolingSaving, etaIsFree, geometricMeanBar, lastOverFirst, overallEta, selectedRun, stationsOf, sweepOptimumBar, workShares,
} from "../src/ui/methods/machineStagesChapterFacts.js";

const html = (): string => renderToStaticMarkup(
  createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(MachineStagesTool))));

describe("(a) the chapter as data", () => {
  it("five steps in order, limits, and no digit of a run in the prose", () => {
    expect(MACHINE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    expect(MACHINE_OPENING.length).toBeGreaterThan(200);
    const prose = MACHINE_STEPS.map((s) => s.body + (s.note ?? "")).join(" ") + MACHINE_OPENING;
    expect(prose).not.toMatch(/\d/);
    const limits = MACHINE_LIMITS.map((l) => l.body).join(" ");
    for (const w of ["E1", "E4", "source read in hand", "blade", "ideal gas"]) expect(limits).toContain(w);
  });
  it("the blocks follow the steps", () => {
    const b = machineBlocks({ strip: "a", hs: "b", efficiency: "c", count: "d", work: "e", optimum: "f" });
    expect(b.map((x) => x.title)).toEqual(MACHINE_STEPS.map((s) => s.title));
  });
  it("the names of the reheat and preheat factors are not written (decision R6)", () => {
    const all = MACHINE_STEPS.map((s) => s.title + s.body + (s.note ?? "")).join(" ") + MACHINE_LIMITS.map((l) => l.body).join(" ") + MACHINE_OPENING;
    expect(all.toLowerCase()).not.toMatch(/reheat factor|preheat factor/);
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
    expect(PREDICTIONS.map((p) => p.observed)).toEqual([0, 0, 0, 1]);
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
    for (const c of ["strip", "hs", "efficiency", "count", "work", "optimum"]) expect(out).toContain(`data-card="${c}"`);
    expect(out).toContain("schematic");
    expect(out).toContain('data-figure="strip"');
  });
});

describe("(e) the wiring", () => {
  it("the registry entry exists and is not live", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "machine-stages");
    expect(e).toBeDefined();
    expect(e?.status).toBe("planned");
  });
});
