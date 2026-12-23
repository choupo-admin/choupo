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
  tankResponse -- the chapter "The tank in time" (tool id `tank-response`,
  BACKLOG C775).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) every number the page shows is a number of a RECORDED RUN
        (fixtures/c775_tank_response.json: four runs of choupoCtrl, 2026-12-19):
        the moles held ramp with the slope of the flow imbalance, the tracer
        covers 1 - exp(-1) of its step after one residence time N/F, the Bode
        point is the one the Bode tool draws (phase -45.1802 deg against the
        continuous -45, the gap being the zero-order hold's pi/1000 rad);
    (b) the step times the page assumes are the cases' own dictionaries;
    (c) the valve settles where the pump does not (imposed level keeps rising,
        valve inflow and outflow agree to 1 per cent at 6000 s);
    (d) the tool renders every card and the quiz; the tree, registry and
        theory label are wired, and Process formulation leads here.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { CURRICULUM_TREE } from "../src/ui/methods/curriculumTree.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { PHASE_BIAS_DEG_FOR_TEST } from "./tankResponseHelpers.js";
import {
  IMPOSED_T_STEP, IMPOSED_TIMES, TRACER_T_STEP, VALVE_TIMES, bodeFacts, coveredSeries, molesSlope, tankRows, tankSeries, tracerFacts,
} from "../src/ui/methods/tankResponseFacts.js";
import { TANK_QUIZ, TANK_STEPS } from "../src/ui/methods/tankResponseLesson.js";
import { TankResponseTool, type TankRuns } from "../src/ui/methods/TankResponseTool.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const FIX = JSON.parse(readFileSync(join(HERE, "fixtures", "c775_tank_response.json"), "utf-8")) as
  { imposed: RunResult; valve: RunResult; tracer: RunResult; bode: RunResult };
const read = (p: string) => readFileSync(join(REPO, p), "utf-8");

describe("tank-response: the runs", () => {
  const pump = tankRows(FIX.imposed, IMPOSED_TIMES)!;
  const valve = tankRows(FIX.valve, VALVE_TIMES)!;
  it("(a1) the moles held ramp with the slope of the flow imbalance", () => {
    expect(pump).not.toBeNull();
    const imbalance = pump[5]!.fIn - pump[5]!.fOut;
    expect(imbalance).toBeGreaterThan(5.5e-5);
    expect(molesSlope(pump[2]!, pump[5]!)).toBeCloseTo(imbalance, 9);
    expect(molesSlope(pump[2]!, pump[3]!)).toBeCloseTo(molesSlope(pump[4]!, pump[5]!), 9);
    // before the step the tank is steady
    expect(pump[1]!.n).toBeCloseTo(pump[0]!.n, 8);
  });
  it("(a2) the tracer covers 1 - exp(-1) of its step after one residence time", () => {
    const f = tracerFacts(FIX.tracer)!;
    expect(f.tau).toBeCloseTo(240, 6);
    expect(f.coveredTau).toBeCloseTo(1 - Math.exp(-1), 5);
    expect(f.coveredEnd).toBeCloseTo(1 - Math.exp(-(f.tEnd - f.tStep) / f.tau), 5);
    expect(f.nInf).toBeCloseTo(1.44e-3, 8);
    expect(f.tAtTau).toBe(540);
  });
  it("(a3) the Bode point is the Bode tool's: 0.7071 and -45.1802 deg, gap = pi/1000 rad", () => {
    const b = bodeFacts(FIX.bode)!;
    expect(b.wtau).toBeCloseTo(1, 9);
    expect(b.ar).toBeCloseTo(Math.SQRT1_2, 5);
    expect(b.phaseDeg.toFixed(4)).toBe("-45.1802");
    expect(b.phaseLawDeg).toBeCloseTo(-45, 9);
    expect(b.arLaw).toBeCloseTo(Math.SQRT1_2, 12);
    expect(b.phaseDeg - b.phaseLawDeg).toBeCloseTo(-Math.abs(b.biasDeg), 3);
    expect(Math.abs(b.biasDeg)).toBeCloseTo(PHASE_BIAS_DEG_FOR_TEST, 9);
    expect(b.residual).toBeLessThan(1e-5);
    //  the 0.18 degrees the prose types is the Bode chapter's constant
    const typed = `${PHASE_BIAS_DEG_FOR_TEST.toFixed(2)}`;
    expect(TANK_STEPS.map((s) => s.body).join(" ")).toContain(`by \\(${typed}^\\circ\\)`);
    expect(TANK_QUIZ.map((q) => q.feedback).join(" ")).toContain(`${typed} degrees`);
  });
  it("(c) the pump keeps raising the level, the valve settles", () => {
    expect(pump[5]!.level).toBeGreaterThan(pump[3]!.level);
    const last = valve[6]!;
    expect(Math.abs(last.fIn - last.fOut) / last.fIn).toBeLessThan(0.01);
    expect(valve[6]!.level - valve[5]!.level).toBeLessThan(0.5 * (pump[5]!.level - pump[0]!.level));
    expect(valve[6]!.level).toBeLessThan(0.5);
  });
});

describe("tank-response: the cases and the wiring", () => {
  it("(b) the step times of the page are the cases' own", () => {
    const imp = read("tutorials/ctrl/ctrl25_tank_imposed_outflow_step/system/flowsheetDict");
    expect(imp).toMatch(new RegExp(`tStep\\s+${IMPOSED_T_STEP}\\.0`));
    expect(imp).toMatch(/mode\s+flow/);
    const tr = read("tutorials/ctrl/ctrl26_tank_tracer_step/system/flowsheetDict");
    expect(tr).toMatch(new RegExp(`tStep\\s+${TRACER_T_STEP}\\.0`));
  });
  it("(d) steps, quiz, registry, tree, theory label", () => {
    expect(TANK_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4]);
    for (const q of TANK_QUIZ) for (const n of q.steps) expect(TANK_STEPS.some((s) => s.n === n)).toBe(true);
    const t = METHOD_TOOLS.find((m) => m.id === "tank-response")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe("sec:tank-response");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{sec:tank-response}");
    expect(JSON.stringify(CURRICULUM_TREE)).not.toContain('"toWrite":"tank-response"');
    expect(JSON.stringify(CURRICULUM_TREE)).toContain('"tool":"tank-response"');
    expect(read("gui/src/ui/methods/processFormulationLesson.ts")).toContain('tool: "tank-response"');
  });
  it("(d) the tool draws four cards, the numbers of the runs, and the quiz", () => {
    const html = renderToStaticMarkup(createElement(MantineProvider, null,
      createElement(TankResponseTool as (p: { results?: TankRuns }) => JSX.Element, { results: FIX as unknown as TankRuns })));
    for (const c of ["imposed", "tracer", "bode", "compare"]) expect(html).toContain(`data-card="${c}"`);
    expect(html).toContain("-45.1802");
    expect(html).toContain("0.632");
    for (const q of TANK_QUIZ) expect(html).toContain(`data-quiz-question="${q.id}"`);
  });
});

describe("tank-response: the figures (C1030)", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null,
    createElement(TankResponseTool as (p: { results?: TankRuns }) => JSX.Element, { results: FIX as unknown as TankRuns })));
  const pump = tankSeries(FIX.imposed)!, valve = tankSeries(FIX.valve)!, f = tracerFacts(FIX.tracer)!, cov = coveredSeries(FIX.tracer)!;
  it("draws the three figures from the whole trajectories, and nothing before a run ends", () => {
    for (const id of ["gap-and-ramp", "time-constant", "pump-or-valve"]) expect(html).toContain(`data-figure="${id}"`);
    expect(html).not.toContain("NaN");
    expect(pump.length).toBeGreaterThan(IMPOSED_TIMES.length); expect(tankSeries(null)).toBeNull(); expect(coveredSeries(null)).toBeNull();
    const added = [...html.matchAll(/data-added="([^"]+)"/g)].map((m) => Number(m[1]));
    expect(added[0]).toBeCloseTo(pump[pump.length - 1]!.n - pump[0]!.n, 12);
    expect(added[2]).toBeCloseTo(valve[valve.length - 1]!.level - valve[0]!.level, 12);
  });
  it("the shaded gap is what the tank gained, in both runs", () => {
    //  the inlet of a written row is the one of the interval that ends there; the outlet is read by trapezes
    for (const [s, tol] of [[pump, 1e-6], [valve, 0.01]] as const) {
      let area = 0;
      for (let i = 1; i < s.length; i++) area += (s[i]!.t - s[i - 1]!.t) * (s[i]!.fIn - (s[i]!.fOut + s[i - 1]!.fOut) / 2);
      expect(Math.abs(area / (s[s.length - 1]!.n - s[0]!.n) - 1)).toBeLessThan(tol);
    }
  });
  it("a tangent of the run meets the final value one time constant later", () => {
    for (const p of [0, f.tau]) {
      const i = cov.findIndex((r) => Math.abs(r.t - p) < 1e-6), a = cov[i]!, b = cov[i + 1]!, h = b.t - a.t;
      const slope = (b.covered - a.covered) / h, exact = (1 - a.covered) / f.tau;
      expect(Math.abs(slope / exact - 1)).toBeLessThan(h / f.tau);
    }
    expect(Number(/data-covered="([^"]+)"/.exec(html)![1])).toBe(f.coveredTau);
  });
});
