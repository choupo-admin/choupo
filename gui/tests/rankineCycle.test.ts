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
  rankineCycle -- the chapter "Electricity from heat: the steam cycle" (tool
  id `rankine-cycle`; BACKLOG C675, slice R2) on the recorded native runs.

  WHAT IS HELD.
    (a) the chapter as data: six sections then the problems, in a handbook's order;
    (b) one number, one value: the opening number, the energy bar's label and the
        comparison table's row are the same efficiency, drawn by the same function;
    (c) the problems' numbers re-derived from the facts functions on the fixtures;
    (d) the page: every figure present, the dome and the cycle on the T-s diagram
        in the right order, origin marks, the convention stated, no multiple choice;
    (e) the wiring: registry entry, theory label, the curriculum node a tool.
  NOT HELD HERE: the live runs (a browser and the WASM engine).
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS, treeIndex } from "../src/ui/methods/registry.js";
import { CURRICULUM_TREE } from "../src/ui/methods/curriculumTree.js";
import {
  PROBLEM_KNOBS, RANKINE_THEORY_LABEL, RankineCycleTool, changedKnobs, declaredKnobs, pct, problemSolutions, rankineBlocks,
  rankinePredictions, type RankineRuns,
} from "../src/ui/methods/RankineCycleTool.js";
import { RANKINE_PROBLEMS, RANKINE_STEPS } from "../src/ui/methods/rankineCycleLesson.js";
import {
  backWorkRatio, carnotExtreme, carnotMean, cycleBalance, domeOverrides, efficiency, exhaustMoisture, meanHeatTemperature, perKg,
  specific, quality, steamTemperatureMin,
} from "../src/ui/methods/rankineCycleFacts.js";
import { fixture } from "./rankineFixtures.js";
import { commitPrediction, resetPredictions } from "../src/ui/methods/lessonPredict.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const runs: RankineRuns = {
  cycle: fixture("base"), dome: fixture("dome"),
  lowCondenser: fixture("condenser_0p05"), highCondenser: fixture("condenser_0p15"),
  betterTurbine: fixture("turbine_0p90"), betterPump: fixture("pump_1p00"), reversible: fixture("reversible"),
  base: fixture("base"), doublePressure: fixture("pressure_160"), weakPump: fixture("pump_0p60"), weakTurbine: fixture("turbine_0p80"),
  sources: { solar: fixture("source_solar"), nuclear: fixture("source_nuclear"), geothermal: fixture("source_geothermal") },
};
const IDS = ["rk-a", "rk-b", "rk-c", "rk-d", "rk-e"] as const;
/** The page with every prediction committed (the gates hide the cards behind them until then). */
const html = (commit = true): string => {
  resetPredictions();
  if (commit) IDS.forEach((id) => commitPrediction(id, 0));
  return renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" },
    createElement(RankineCycleTool as (p: { runs?: RankineRuns }) => JSX.Element, { runs }))));
};
const g = (v: number | null): string => (v === null ? "—" : String(Number(v.toPrecision(4))));

describe("(a) the chapter as data", () => {
  it("nine sections in a handbook's order, then the problems", () => {
    const b = rankineBlocks({ plant: null, devices: null, cycle: null, entropy: null, carnot: null, ts: null, hs: null, problems: null, designer: null, moisture: null, sources: null });
    expect(b.map((x) => x.id)).toEqual(["plant", "devices", "cycle", "entropy", "ts-diagram", "hs-diagram", "designer", "moisture", "sources", "problems"]);
    expect(RANKINE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    // the plant before any entropy, the balance before the second law, the diagram last (design decision 2)
    expect(RANKINE_STEPS[0]!.title).toMatch(/four devices/);
    expect(RANKINE_STEPS[3]!.title).toMatch(/rejected/);
  });
});

describe("(b) one number, one value", () => {
  const out = html();
  const eta = pct(efficiency(runs.cycle));
  it("the opening number, the energy bar and the table of efficiencies print the same efficiency", () => {
    expect(eta).toMatch(/^\d\d\.\d %$/);
    const etaNum = String(Number((100 * efficiency(runs.cycle)!).toPrecision(3)));
    expect(out).toContain(`${etaNum} kJ`);
    expect(out).toContain(`η = ${eta}`);
    expect(out).toMatch(new RegExp(`data-carnot-row="cycle"[^>]*><td[^>]*>the engine&#x27;s cycle</td><td[^>]*>${eta}`));
    expect(out).toMatch(new RegExp(`text-align:right[^>]*>${eta}</td>`));
  });
  it("both Carnot numbers are drawn by the one function and ordered", () => {
    expect(out).toContain(pct(carnotMean(runs.cycle)));
    expect(out).toContain(pct(carnotExtreme(runs.cycle)));
    expect(efficiency(runs.cycle)!).toBeLessThan(carnotMean(runs.cycle)!);
    expect(carnotMean(runs.cycle)!).toBeLessThan(carnotExtreme(runs.cycle)!);
  });
  it("the state table prints the facts module's states", () => {
    for (const n of [1, 2, 3, 4] as const) expect(out).toContain(`data-state-row="${n}"`);
    expect(out).toContain(g(specific(runs.cycle, 3).h).slice(0, 4));
  });
});

describe("(c) the problems' numbers", () => {
  const sol = problemSolutions(runs);
  const w = (r: typeof runs.cycle): number => perKg(-cycleBalance(r).Wturbine!, r)!;
  it("problem 1: the work lost and the efficiencies", () => {
    expect(sol[1]!.lines[0]).toContain(`${g(w(runs.lowCondenser) - w(runs.highCondenser))} kJ/kg`);
    expect(w(runs.lowCondenser)).toBeGreaterThan(w(runs.highCondenser));
    expect(sol[1]!.lines[1]).toContain(pct(efficiency(runs.highCondenser)));
  });
  it("problem 2: the turbine upgrade gains more than the pump upgrade, as the back-work ratio says", () => {
    const base = efficiency(runs.cycle)!;
    const gt = efficiency(runs.betterTurbine)! - base, gp = efficiency(runs.betterPump)! - base;
    expect(gt).toBeGreaterThan(10 * gp);
    expect(gp).toBeGreaterThan(0);
    expect(gp).toBeLessThan(backWorkRatio(runs.cycle)! * base * 1.5);
    expect(sol[2]!.lines[2]).toContain(pct(backWorkRatio(runs.cycle)));
  });
  it("problem 3: the reversible cycle's efficiency is 1 - Tc / Tm", () => {
    const r = runs.reversible;
    expect(sol[3]!.lines[0]).toContain(pct(efficiency(r)));
    expect(sol[3]!.lines[1]).toContain(`${String(Number(meanHeatTemperature(r)!.toPrecision(5)))} K`);
    expect(Math.abs(efficiency(r)! - carnotMean(r)!)).toBeLessThan(5e-4);
  });
  it("problem 4: the exhaust quality quoted is the run's", () => {
    expect(sol[4]!.lines[0]).toContain(g(quality(runs.cycle)));
  });
  it("the problems' knob values are the statements' values", () => {
    expect(PROBLEM_KNOBS.lowCondenser.condenserPressure).toBe(0.05);
    expect(PROBLEM_KNOBS.reversible).toEqual({ turbineEta: 1, pumpEta: 1 });
    expect(RANKINE_PROBLEMS.map((p) => p.n)).toEqual([1, 2, 3, 4]);
    expect(RANKINE_PROBLEMS[0]!.statement).toContain("0.05");
  });
});

describe("(d) the page", () => {
  const out = html();
  it("draws the plant, the bar, both diagrams and the entropy account", () => {
    for (const c of ["plant", "energy-bar", "ts-diagram", "hs-diagram", "entropy-account", "state-table", "device-table", "cycle-balance", "carnot-table", "isentropic-table"])
      expect(out, c).toContain(`data-card="${c}"`);
  });
  it("the T-s diagram carries the cycle's legs and the mean temperature line", () => {
    const ts = out.slice(out.indexOf('data-card="ts-diagram"'), out.indexOf('data-card="hs-diagram"'));
    for (const leg of ["2-3", "3-4", "3-4s", "4-1", "1-2"]) expect(ts, leg).toContain(`data-leg="${leg}"`);
    expect(ts).toContain('data-line="Tm"');
    expect(ts).toContain("<polyline");
  });
  it("the problems are open with the solution folded and no multiple choice", () => {
    expect((out.match(/data-problem-solution/g) ?? []).length).toBe(4);
    expect(out).not.toContain("data-lesson-quiz");
  });
  it("the convention of the ledger is stated where the efficiencies are compared", () => {
    expect(out).toMatch(/hottest for a heat received and the coldest for a heat rejected/);
  });
  it("the assumed source and sink are marked as assumptions", () => {
    expect(out).toContain('data-carnot-row="assumed"');
  });
  it("the states are those of the circulating loop", () => {
    expect(specific(runs.cycle, 1).vf).toBe(0);
    expect(specific(runs.cycle, 3).vf).toBe(1);
  });
});

describe("(e) the wiring", () => {
  it("the registry entry opens the Theory Guide section the page names", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "rankine-cycle")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(RANKINE_THEORY_LABEL);
    expect(t.discipline).toBe("Thermodynamics");
    expect(treeIndex().homeOf.get("rankine-cycle")?.id).toBe("pure-fluids-cycles");
    expect(t.teaches.length).toBeGreaterThan(100);
  });
  it("the curriculum's node of the steam cycle is a tool and not a chapter to write", () => {
    const text = readFileSync(join(REPO, "gui", "src", "ui", "methods", "curriculumTree.ts"), "utf-8");
    expect(text).toContain('tool: "rankine-cycle"');
    expect(text).not.toContain('toWrite: "rankine-cycle"');
    expect(text).not.toContain("waits on C675");
    expect(JSON.stringify(CURRICULUM_TREE)).toContain("rankine-cycle");
  });
});

describe("(f) the live part: knobs, predictions, moisture (R3)", () => {
  it("the five predictions are checked against the runs, each with its own ordering", () => {
    const p = rankinePredictions(runs);
    expect(p.map((x) => x.id)).toEqual([...IDS]);
    const base = runs.cycle!;
    //  A: the efficiency (about a third) is nearest the third option
    expect(p[0]!.options[p[0]!.observed!]).toBe("about 33 kJ");
    //  B: vacuum raises the efficiency and makes the exhaust wetter
    expect(efficiency(runs.lowCondenser)!).toBeGreaterThan(efficiency(base)!);
    expect(quality(runs.lowCondenser)!).toBeLessThan(quality(base)!);
    expect(p[1]!.options[p[1]!.observed!]).toBe("the efficiency rises and the exhaust is wetter");
    //  C: the doubled pressure at the same steam temperature is wetter
    expect(quality(runs.doublePressure)!).toBeLessThan(quality(base)!);
    expect(p[2]!.options[p[2]!.observed!]).toBe("wetter");
    //  D: the weak turbine hurts far more than the weak pump
    expect(efficiency(base)! - efficiency(runs.weakTurbine)!).toBeGreaterThan(efficiency(base)! - efficiency(runs.weakPump)!);
    expect(p[3]!.options[p[3]!.observed!]).toBe("the weak turbine");
    //  E: the ideal cycle stays below the Carnot efficiency of the extreme temperatures
    expect(p[4]!.options[p[4]!.observed!]).toBe("no, it stays below it");
    expect(efficiency(runs.reversible)!).toBeLessThan(carnotExtreme(runs.reversible)!);
  });
  it("a prediction card quotes the numbers of the same run the page prints", () => {
    const p = rankinePredictions(runs);
    expect(p[3]!.why).toContain(pct(efficiency(runs.weakTurbine)));
    expect(p[4]!.why).toContain(pct(carnotExtreme(runs.reversible)));
  });
  it("the knob panel draws five sliders, the case's values and a way back", () => {
    const out = html();
    for (const id of ["boilerPressure", "steamTemperature", "condenserPressure", "turbineEta", "pumpEta"])
      expect(out, id).toContain(`data-knob="${id}"`);
    expect(out).toContain("data-knob-reset");
    expect(out).toContain('data-card="knob-panel"');
    //  the steam temperature's lower end is the last run's saturation temperature plus the margin, shown in degC
    expect(out).toContain(`from ${Math.round(steamTemperatureMin(runs.cycle) - 273.15)} to 620 °C`);
  });
  it("the cards behind a prediction wait for its commit", () => {
    const out = html(false);
    expect(out).not.toContain('data-card="cycle-balance"');
    expect(out).not.toContain('data-card="knob-panel"');
    expect(out).toContain('data-lesson-predict="rk-a"');
  });
  it("the moisture of the exhaust is 1 - x by the one function, and no usual limit is typed", () => {
    const out = html();
    expect(out).toContain('data-card="moisture-table"');
    expect(exhaustMoisture(runs.cycle)!).toBeCloseTo(1 - quality(runs.cycle)!, 12);
    expect(out).toContain(pct(exhaustMoisture(runs.cycle)));
    expect(RANKINE_STEPS[7]!.body).not.toMatch(/\d\s*%|per cent/);
  });
  it("the dome follows the boiler pressure through three overrides, and none at the case's own pressure", () => {
    expect(domeOverrides(80, 568.159)).toEqual([]);
    expect(domeOverrides(null, 568)).toEqual([]);
    const o = domeOverrides(160, 620.5);
    expect(o.map((x) => [x.key, x.occurrence ?? 1, x.unit])).toEqual([["P", 1, "bar"], ["from", 3, "K"], ["to", 3, "K"]]);
    expect(o[2]!.value).toBeGreaterThan(o[1]!.value);
  });
  it("the knob panel's changes are the values that differ from the case", () => {
    expect(changedKnobs(declaredKnobs())).toEqual({});
    expect(changedKnobs({ ...declaredKnobs(), turbineEta: 0.9 })).toEqual({ turbineEta: 0.9 });
  });
});
