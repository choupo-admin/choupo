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
  The step "State functions and path quantities: d and delta" (BACKLOG C751),
  on the numbers the ENGINE printed for its case
  props/thermo/stateFunction01_two_paths_ideal_gas (the golden rows):

    the entropy change A -> B is one number by both paths;
    the heats of the two paths differ;
    the entropy returns to its value around the cycle (to the rounding of
      the printed digits) and the heat does not;
    the entropy gained by doubling the volume, over ln 2, is the engine's
      gas constant (src/core/Constants.H).

  Defect each would catch: a page that drew two paths with equal heats (a
  path quantity shown as a state function); a cycle that does not close in
  entropy (a leg mislabelled); an engine whose ideal gas had a different R
  in its entropy than in its constants.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { SYSTEM_STEPS } from "../src/ui/methods/thermodynamicSystemLesson.js";
import { arrangements, gasStates, problemPaths, twoPaths } from "../src/ui/methods/stateFunctionFacts.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const CASE = "tutorials/props/thermo/stateFunction01_two_paths_ideal_gas";

/** The golden rows of the case as the run result the page reads. */
function goldenRun(): RunResult {
  const rows = new Map<string, number>();
  for (const l of read(`${CASE}/expected`).split("\n")) {
    const m = /^(\w+)\s+(\S+)\s+(\S+)\s+([-+0-9.eE]+)/.exec(l);
    if (m) rows.set(`${m[1]} ${m[2]} ${m[3]}`, Number(m[4]));
  }
  return { operationResults: ["A", "C1", "B", "C2", "D", "E"].map((name) => ({
    name, diagnostics: Object.fromEntries(["T", "P", "H_real", "S_real"].map((k) => [k, rows.get(`diag ${name} ${k}`)])),
  })) } as unknown as RunResult;
}
const run = goldenRun();

describe("C751 the two paths of one gas, from the engine's rows", () => {
  const p = twoPaths(run)!;
  it("reads the six states", () => {
    const g = gasStates(run);
    for (const n of ["A", "C1", "B", "C2", "D", "E"] as const) expect(g[n], n).not.toBeNull();
    expect(g.A!.T).toBe(300); expect(g.C1!.T).toBe(600); expect(g.B!.P).toBe(500000); expect(g.D!.P).toBe(50000);
  });
  it("the change of entropy A -> B is the same by both paths", () => {
    expect(Math.abs(p.dS1 - p.dS2)).toBeLessThan(1e-8);
    const g = gasStates(run);
    expect(p.dS1).toBeCloseTo(g.B!.s - g.A!.s, 9);
    expect(p.dS1).toBeGreaterThan(1);
  });
  it("the heats of the two paths differ, by the isothermal legs", () => {
    expect(Math.abs(p.Q1 - p.Q2)).toBeGreaterThan(1000);
    const iso = (ls: typeof p.path1) => ls.find((l) => l.kind === "isotherm")!.Q;
    const bar = (ls: typeof p.path1) => ls.find((l) => l.kind === "isobar")!.Q;
    // an ideal gas: the enthalpy depends on T alone, the isobaric legs have one heat
    expect(bar(p.path1)).toBeCloseTo(bar(p.path2), 6);
    expect(p.Q1 - p.Q2).toBeCloseTo(iso(p.path1) - iso(p.path2), 6);
  });
  it("around the cycle the entropy returns and the heat does not", () => {
    expect(p.cycle).toHaveLength(4);
    expect(Math.abs(p.cycleDS)).toBeLessThan(1e-8);
    expect(Math.abs(p.cycleQ)).toBeGreaterThan(1000);
    expect(p.cycleQ).toBeCloseTo(p.Q1 - p.Q2, 6);   // path 1 then path 2 backwards
    expect(p.cycleW).toBeCloseTo(-p.cycleQ, 9);
  });
  it("the entropy of doubling the volume over ln 2 is the engine's gas constant", () => {
    const a = arrangements(run)!;
    const R = Number(/constexpr scalar R\s*=\s*([0-9.]+);/.exec(read("src/core/Constants.H"))![1]);
    expect(R).toBeGreaterThan(8.3);
    expect(a.dsDoubling).toBeGreaterThan(0);
    expect(Math.abs(a.ratio - R) / R).toBeLessThan(1e-6);
  });
  it("problem 4: the same entropy change, two heats", () => {
    const q = problemPaths(run)!;
    expect(Math.abs(q.dSi - q.dSii)).toBeLessThan(1e-8);
    expect(Math.abs(q.Qi - q.Qii)).toBeGreaterThan(1000);
  });
  it("is absent without a run", () => {
    expect(twoPaths(null)).toBeNull();
    expect(arrangements(null)).toBeNull();
    expect(problemPaths(undefined)).toBeNull();
  });
});

describe("C751 the step as data", () => {
  const step = SYSTEM_STEPS.find((s) => s.title.startsWith("State functions and path quantities"))!;
  it("sits after 'State and its variables' and the next steps are renumbered in order", () => {
    expect(SYSTEM_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(SYSTEM_STEPS[3]).toBe(step);
    expect(SYSTEM_STEPS[2]!.title).toBe("State and its variables");
  });
  it("is the home of both concepts", () => {
    expect(step.defines!.map((d) => d.id)).toEqual(["exact-differential", "path-quantity"]);
    expect(step.defines![0]!.terms).toEqual(["exact differential", "state function", "function of state"]);
    expect(step.defines![1]!.terms).toEqual(["inexact differential", "path function", "path quantity"]);
  });
  it("writes the three arguments, the crossed derivatives and the count, in order", () => {
    const eqs = step.derivation!.map((d) => d.eq ?? "").join("\n");
    const at = (s: string): number => eqs.indexOf(s);
    expect(at(String.raw`\frac{Q_h}{T_h} + \frac{Q_c}{T_c} = 0`)).toBeGreaterThanOrEqual(0);
    expect(at(String.raw`\frac{\partial C_v}{\partial V} = 0 \;\ne\;`)).toBeGreaterThan(at(String.raw`\oint \frac{\delta Q_\mathrm{rev}}{T} = 0`));
    expect(at(String.raw`S = k\,\ln\Omega`)).toBeGreaterThan(at(String.raw`\frac{\partial C_v}{\partial V} = 0 \;\ne\;`));
    expect(eqs).toContain(String.raw`\Delta S = k\ln\frac{\Omega_2}{\Omega_1} = N k \ln 2 = n R \ln 2`);
    expect(step.formula).toContain(String.raw`\mathrm{d}S = \frac{\delta Q}{T_b} + \delta S_\mathrm{gen}`);
  });
  it("keeps quantum mechanics to one place, after the classical count", () => {
    expect(step.note).toContain("Planck");
    expect(step.derivation!.map((d) => d.step).join(" ")).not.toMatch(/quantum/i);
  });
});
