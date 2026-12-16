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

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { applyDictOverride } from "../src/case/methodRun.js";
import {
  WEGSTEIN_LIMITS, WEGSTEIN_OPENING, WEGSTEIN_QUIZ, WEGSTEIN_STEPS,
} from "../src/ui/methods/wegsteinLesson.js";
import {
  ENGINE_RUNS, TOY_DEFAULTS, clampSummary, driveDirect, driveNewton, driveWegstein,
  engineRunOverrides, wegsteinStep,
} from "../src/ui/methods/wegsteinMath.js";
import { asymptoticRatio, passCount, tearDeltas } from "../src/ui/methods/relaxationMath.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const GUI = join(__dirname, "..");
const REPO = join(GUI, "..");
const METHODS = join(GUI, "src", "ui", "methods");

/** The log of the witness under direct substitution, as the engine printed it
 *  (choupoSolve, 2026-12-06): the table the chapter's engine examples read. */
const DIRECT_LOG = [
  "Recycle outer loop (DirectSubstitution over 1 tear stream(s)):",
  "   it    |Δtear|2     |F_tear|                      γ-info",
  "  ----  -----------  ----------",
  "  0     4.000e+00    0.8340      kmol/h",
  "  1     8.956e-03    0.8216      kmol/h",
  "  2     3.528e-03    0.8205      kmol/h",
  "  3     1.992e-03    0.8208      kmol/h",
  "  4     1.020e-03    0.8214      kmol/h",
  "  5     5.137e-04    0.8219      kmol/h",
  "  6     2.567e-04    0.8223      kmol/h",
  "  7     1.273e-04    0.8226      kmol/h",
  "  8     6.251e-05    0.8228      kmol/h",
  "  9     3.035e-05    0.8229      kmol/h",
  "  10    1.453e-05    0.8230      kmol/h",
  "  11    6.836e-06    0.8231      kmol/h",
  "Recycle converged in 12 DirectSubstitution iteration(s)  (|Δtear|2 = 6.836e-06).",
].join("\n");
const WEG_LOG = "  [aid] Wegstein q clamped to [-1.0000, 0.0000] in 24 of 41 updates on tear 'recycle' (3 up to qMin, 21 down to qMax)\n"
  + "Recycle converged in 10 Wegstein iteration(s)  (|Δtear|2 = 5.454e-06).";

describe("the recursion of the problems and examples", () => {
  const q = (id: string) => WEGSTEIN_QUIZ.find((x) => x.id === id)!;

  it("slow-loop: ln(1e-6)/ln(0.95) rounds up to 270", () => {
    expect(Math.ceil(Math.log(1e-6) / Math.log(0.95))).toBe(270);
    expect(q("slow-loop").options[q("slow-loop").correct]).toBe("270");
  });

  it("secant-slope: two points of 0.5 x + 0.5 give s = 0.5, q = -1, next 1.0", () => {
    const st = wegsteinStep([2], [1.5], { x: [1], gx: [1] }, -1e9, 1e9)[0]!;
    expect(st.s).toBeCloseTo(0.5, 12);
    expect(st.q).toBeCloseTo(-1, 12);
    expect(st.next).toBeCloseTo(1.0, 12);
    expect(q("secant-slope").options[q("secant-slope").correct]).toBe("Wegstein 1.0, direct 1.5");
  });

  it("clamp-binding: s = 0.98 gives q = -49 unclamped (next -4.0) and -1 clamped (next 0.8)", () => {
    const prev = { x: [0], gx: [0.9 - 0.98] };
    const free = wegsteinStep([1], [0.9], prev, -1e9, 1e9)[0]!;
    expect(free.s).toBeCloseTo(0.98, 12);
    expect(free.qRaw).toBeCloseTo(-49, 9);
    expect(free.next).toBeCloseTo(-4.0, 9);
    const eng = wegsteinStep([1], [0.9], prev, -1, 0)[0]!;
    expect(eng.q).toBe(-1);
    expect(eng.next).toBeCloseTo(0.8, 12);
    expect(q("clamp-binding").options[q("clamp-binding").correct]).toBe("0.8");
  });

  it("positive-q: G(x) = 2x - 2 from 5 reaches 2 on the second step; the engine clamp gives direct substitution", () => {
    const g = (x: number) => 2 * x - 2;
    const x1 = g(5);
    expect(x1).toBe(8);
    const free = wegsteinStep([x1], [g(x1)], { x: [5], gx: [x1] }, -1e9, 1e9)[0]!;
    expect(free.q).toBeCloseTo(2, 12);
    expect(free.next).toBeCloseTo(2, 12);
    const eng = wegsteinStep([x1], [g(x1)], { x: [5], gx: [x1] }, -1, 0)[0]!;
    expect(eng.next).toBe(14);
    expect(q("positive-q").options[q("positive-q").correct]).toBe("Wegstein 2, direct 14");
  });

  it("units-and-coupling: a Celsius shift leaves s and q unchanged", () => {
    const shift = (v: number) => v - 273.15;
    const a = wegsteinStep([360], [358], { x: [350], gx: [352] }, -5, 0)[0]!;
    const b = wegsteinStep([shift(360)], [shift(358)], { x: [shift(350)], gx: [shift(352)] }, -5, 0)[0]!;
    expect(b.s).toBeCloseTo(a.s as number, 9);
    expect(b.q).toBeCloseTo(a.q, 9);
    expect(b.next + 273.15).toBeCloseTo(a.next, 9);
    expect(0.6 / (0.6 - 1)).toBeCloseTo(-1.5, 12);
  });

  it("stopping-test: the unscaled norm of (2e-5, 3e-3) is 3.0e-3, below 5e-3", () => {
    const n = Math.hypot(2e-5, 3e-3);
    expect(n).toBeCloseTo(3.0e-3, 5);
    expect(n).toBeLessThan(5e-3);
    expect(2e-5 / 1e-4).toBeCloseTo(0.2, 12);
    expect(q("stopping-test").correct).toBe(0);
  });

  it("clamp-estimate: a = 0.6 gives q = -1.5, cut to -1, w = 2 against 2.5", () => {
    expect(0.6 / (0.6 - 1)).toBeCloseTo(-1.5, 12);
    expect(1 - -1).toBe(2);
    expect(1 / (1 - 0.6)).toBeCloseTo(2.5, 12);
    expect(q("clamp-estimate").options[q("clamp-estimate").correct]).toBe("q = -1.5, clamped to -1");
  });

  it("the correct options are not all in one position", () => {
    expect(new Set(WEGSTEIN_QUIZ.map((x) => x.correct)).size).toBeGreaterThanOrEqual(3);
    expect(WEGSTEIN_QUIZ.length).toBeLessThanOrEqual(7);
  });
});

describe("the toy claims of Examples 4 and 5", () => {
  const o = { tol: 1e-10, maxIter: 40 };
  it("clamp [0, 0] is direct substitution", () => {
    const d = driveDirect(TOY_DEFAULTS, { ...o, qMin: 0, qMax: 0 });
    const w = driveWegstein(TOY_DEFAULTS, { ...o, qMin: 0, qMax: 0 });
    expect(w.iterates.length).toBe(d.iterates.length);
  });
  it("Newton lands in the same number of sweeps at every coupling; the scalar secants do not", () => {
    const n = [0, 0.1, 0.2].map((c) => driveNewton({ ...TOY_DEFAULTS, c }, { ...o, qMin: -1, qMax: 0 }).iterates.length);
    expect(new Set(n).size).toBe(1);
    const w = [0, 0.1, 0.2].map((c) => driveWegstein({ ...TOY_DEFAULTS, c }, { ...o, qMin: -1, qMax: 0 }).iterates.length);
    expect(w[2]).toBeGreaterThan(w[0] as number);
  });
});

describe("the engine runs", () => {
  const solverDict = readFileSync(join(REPO, "tutorials", "steady", "flowsheets",
    "process03_recycle", "system", "solverDict"), "utf8");

  it("every run's overrides apply to the witness solverDict", () => {
    for (const r of ENGINE_RUNS) {
      let text = solverDict;
      for (const ov of engineRunOverrides(r)) text = applyDictOverride(text, ov);
      expect(text, r.id).toMatch(new RegExp(`^recycleSolver\\s+${r.solver};`, "m"));
      if (r.clamp) {
        expect(text).toMatch(new RegExp(`^recycleWegsteinQmin\\s+${r.clamp.qMin};`, "m"));
        expect(text).toMatch(new RegExp(`^recycleWegsteinQmax\\s+${r.clamp.qMax};`, "m"));
      } else {
        expect(text).not.toMatch(/^recycleWegsteinQmin/m);
      }
    }
  });

  it("the log readers: passes, tear changes, the decay ratio and the clamp summary", () => {
    expect(passCount(DIRECT_LOG)).toBe(12);
    const d = tearDeltas(DIRECT_LOG);
    expect(d.length).toBe(12);
    const rho = asymptoticRatio(d, 3) as number;
    expect(rho).toBeCloseTo(0.478, 3);
    expect(rho / (rho - 1)).toBeCloseTo(-0.916, 3);
    expect(clampSummary(WEG_LOG)).toEqual({ cut: 24, updates: 41 });
    expect(passCount(WEG_LOG)).toBe(10);
    expect(clampSummary(DIRECT_LOG)).toBeNull();
  });
});

describe("the handbook form", () => {
  const read = (f: string) => readFileSync(join(METHODS, f), "utf8");
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  it("sets form handbook, keeps no lead, prediction or gate", () => {
    const tool = read("WegsteinTool.tsx");
    expect(tool).toContain('form: "handbook"');
    expect(tool).not.toMatch(/lead:|LessonPredict|gate\(/);
  });

  it("no string of the page's files addresses the reader", () => {
    const src = ["wegsteinLesson.ts", "WegsteinTool.tsx", "WegsteinCobweb.tsx", "RelaxationFigures.tsx"]
      .map((f) => strip(read(f))).join("\n");
    expect(src.match(/\b(you|your|yours|yourself)\b/gi) ?? []).toEqual([]);
    expect(src).not.toMatch(/Drag to set|drag: /);
    expect(WEGSTEIN_OPENING).not.toMatch(/\b(you|your)\b/i);
  });

  it("sections are titled by quantity or method, and step 4 keeps the title the relaxation chapter links to", () => {
    expect(WEGSTEIN_STEPS.map((s) => s.title)).toEqual([
      "Fixed-point form of a recycle", "The tear vector", "Direct substitution and the loop gain",
      "Wegstein: two points make a line", "One secant per variable and the invariance to units",
      "The clamp on the coefficient", "Coupling and the cost of Newton's Jacobian",
      "The stopping test and its scaling", "Wegstein in the engine: keys and a measured recycle"]);
    expect(WEGSTEIN_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(WEGSTEIN_LIMITS.length).toBeGreaterThanOrEqual(4);
    expect(read("relaxationLesson.ts")).toContain('stepTitle: "Wegstein: two points make a line"');
  });

  it("every formula carries a derivation and the registry entry exists", () => {
    for (const s of WEGSTEIN_STEPS)
      // step 1 restates the fixed-point form of the tear-stream home (C720 case 11): no derivation here.
      if (s.formula && s.n !== 1) expect(s.derivation?.length ?? 0, `step ${s.n}`).toBeGreaterThan(0);
    expect(METHOD_TOOLS.some((t) => t.id === "wegstein")).toBe(true);
  });
});
