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
  PROBLEM_KNOBS, RANKINE_THEORY_LABEL, RankineCycleTool, pct, problemSolutions, rankineBlocks, type RankineRuns,
} from "../src/ui/methods/RankineCycleTool.js";
import { RANKINE_PROBLEMS, RANKINE_STEPS } from "../src/ui/methods/rankineCycleLesson.js";
import {
  backWorkRatio, carnotExtreme, carnotMean, cycleBalance, efficiency, meanHeatTemperature, perKg, specific, quality,
} from "../src/ui/methods/rankineCycleFacts.js";
import { fixture } from "./rankineFixtures.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const runs: RankineRuns = {
  cycle: fixture("base"), dome: fixture("dome"),
  lowCondenser: fixture("condenser_0p05"), highCondenser: fixture("condenser_0p15"),
  betterTurbine: fixture("turbine_0p90"), betterPump: fixture("pump_1p00"), reversible: fixture("reversible"),
};
const html = (): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" },
    createElement(RankineCycleTool as (p: { runs?: RankineRuns }) => JSX.Element, { runs }))));
const g = (v: number | null): string => (v === null ? "—" : String(Number(v.toPrecision(4))));

describe("(a) the chapter as data", () => {
  it("six sections in a handbook's order, then the problems", () => {
    const b = rankineBlocks({ plant: null, devices: null, cycle: null, entropy: null, carnot: null, ts: null, hs: null, problems: null });
    expect(b.map((x) => x.id)).toEqual(["plant", "devices", "cycle", "entropy", "ts-diagram", "hs-diagram", "problems"]);
    expect(RANKINE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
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
