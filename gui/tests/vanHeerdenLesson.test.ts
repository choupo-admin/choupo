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
  The ignition/extinction lesson is the one place in the EduTools corpus where
  the prose carries a SAFETY claim, so it is the one where prose rotting
  silently costs the most.  These cases pin what the page has to go on saying:
  the slope criterion in the form a reader can apply, the hysteresis that makes
  a runaway asymmetric with a shutdown, and every limit that keeps the diagram
  from reading as a sufficient safety argument.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  VAN_HEERDEN_LIMITS, VAN_HEERDEN_OPENING, VAN_HEERDEN_QUIZ, VAN_HEERDEN_STEPS,
} from "../src/ui/methods/vanHeerdenLesson.js";
import { stripConceptMarks } from "../src/ui/methods/lessonTex.js";

const SRC = readFileSync(
  new URL("../src/ui/methods/VanHeerdenTool.tsx", import.meta.url), "utf-8");
const LESSON = readFileSync(
  new URL("../src/ui/methods/vanHeerdenLesson.ts", import.meta.url), "utf-8");

/** Line breaks and run-on spacing are LAYOUT; asserting through them would
 *  make a re-wrap look like a changed claim. */
const prose = (s: string): string => stripConceptMarks(s).replace(/\s+/g, " ").trim();
const step = (n: number) => VAN_HEERDEN_STEPS.find((s) => s.n === n)!;

describe("the chapter on ignition and extinction", () => {
  it("has five sections, numbered without a gap, each with a formula and glosses", () => {
    expect(VAN_HEERDEN_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    for (const s of VAN_HEERDEN_STEPS) {
      expect(s.formula, `step ${s.n} lost its formula`).toBeTruthy();
      expect((s.where ?? []).length, `step ${s.n} lost its glosses`).toBeGreaterThan(0);
    }
  });

  it("opens with its summary: the two curves, three states, the slope condition, hysteresis", () => {
    const o = prose(VAN_HEERDEN_OPENING);
    for (const w of ["heat generated", "sigmoid", "three", "middle state", "hysteresis"])
      expect(o, w).toContain(w);
  });

  it("derives the two curves from the ONE residual the engine solves", () => {
    const s1 = step(1);
    expect(prose(s1.formula!)).toContain(String.raw`\varphi(T) &= \dot H_\mathrm{out}(T) - \dot H_\mathrm{in} - \dot Q_\mathrm{ext}(T) = 0`);
    expect(prose(s1.formula!)).toContain(String.raw`G(T) &= \dot H_\mathrm{in} - \dot H\bigl(T_\mathrm{in}, x(T)\bigr)`);
    expect(prose(s1.note!)).toContain("identity");
    expect(prose(s1.note!)).toContain("R − G reproduces the engine's residual phi");
  });

  it("states the textbook line and the engine's exact enthalpy difference, both named", () => {
    const s2 = step(2);
    expect(prose(s2.body)).toContain("straight line in");
    expect(prose(s2.body)).toContain("intersect a sigmoid once, twice or three times");
    expect(prose(s2.formula!)).toContain(String.raw`R(T) &= F\, c_p\,(T - T_\mathrm{in}) + \mathrm{UA}\,(T - T_\mathrm{coolant})`);
    expect(prose(s2.body)).toContain("The engine does not use a constant heat capacity");
  });

  it("states the slope condition as necessary, not sufficient", () => {
    const s3 = step(3);
    expect(prose(s3.formula!)).toContain(String.raw`\frac{\mathrm{d}R}{\mathrm{d}T} > \frac{\mathrm{d}G}{\mathrm{d}T}`);
    expect(prose(s3.body)).toContain("necessary and not sufficient");
    expect(prose(s3.body)).toContain("the middle one is crossed by the generation curve from below");
  });

  it("makes ignition and extinction a tangency and the two limits distinct", () => {
    const s4 = step(4);
    expect(prose(s4.formula!)).toContain(String.raw`\frac{\mathrm{d}G}{\mathrm{d}T} = \frac{\mathrm{d}R}{\mathrm{d}T}`);
    expect(prose(s4.body)).toContain("tangent");
    expect(prose(s4.body)).toContain("hysteresis");
  });

  it("gives the removal line's slope and intercept and the multiplicity bound", () => {
    const s5 = step(5);
    expect(prose(s5.formula!))
      .toContain(String.raw`R(T) &= (F c_p + \mathrm{UA})\, T - (F c_p T_\mathrm{in} + \mathrm{UA}\, T_\mathrm{coolant})`);
    expect(prose(s5.formula!)).toContain(String.raw`> \frac{4\gamma}{\gamma - 4}`);
    expect(prose(s5.body)).toContain("coolant temperature enters the intercept only");
    expect(prose(s5.note!)).toContain("tutorials/steady/reactors/cstr06_jacketed");
  });

  it("the chapter case still declares what the chapter says of it", () => {
    const CASE = "../../tutorials/steady/reactors/cstr08_furusawa_bistable/";
    const read = (f: string) => readFileSync(new URL(CASE + f, import.meta.url), "utf-8");
    const golden = read("expected");
    expect(Number(/^kpi\s+reactor\s+steadyStates\s+(\S+)/m.exec(golden)![1])).toBe(3);
    const fd = read("system/flowsheetDict");
    expect(fd).toContain("adiabatic rise of 57.9 K");
    expect(fd).toMatch(/thermalMode\s+adiabatic;/);
    expect(prose(VAN_HEERDEN_LIMITS.find((l) => l.id === "one-reaction-here")!.body))
      .toContain("57.9 K");
  });
});

describe("the limits keep the chapter from reading as a safety argument", () => {
  const limit = (id: string) => VAN_HEERDEN_LIMITS.find((l) => l.id === id)!;

  it("carries all eight, each titled by a noun phrase", () => {
    const ids = VAN_HEERDEN_LIMITS.map((l) => l.id);
    for (const id of [
      "steady-state-only", "static-criterion", "ordering-not-analysis",
      "scan-resolution", "lumped-cstr", "one-reaction-here",
      "not-a-safety-analysis", "property-windows",
    ]) expect(ids, `limit ${id} went missing`).toContain(id);
    expect(ids).toHaveLength(8);
    for (const l of VAN_HEERDEN_LIMITS) expect(l.title, l.id).not.toMatch(/[.:?]$/);
  });

  it("says plainly that the diagram is not a hazard assessment", () => {
    expect(prose(limit("not-a-safety-analysis").body)).toContain("Loss of coolant");
    expect(prose(limit("not-a-safety-analysis").body)).toContain("does not replace any of them");
  });

  it("keeps the slope test necessary and the middle marking an ordering", () => {
    expect(prose(limit("static-criterion").body)).toContain("sustained oscillation");
    expect(prose(limit("ordering-not-analysis").body)).toContain("by ordering");
    expect(prose(limit("ordering-not-analysis").body)).toContain("finite difference");
  });

  it("states the scan resolution of the root count", () => {
    expect(prose(limit("scan-resolution").body)).toContain("change of sign");
  });

  it("sends the transient to the unit that integrates one", () => {
    expect(prose(limit("steady-state-only").body)).toContain("dynamicCSTR");
  });

  it("does not claim to replay the engine's extrapolation advisories", () => {
    expect(prose(limit("property-windows").body)).toContain("which this chapter does not repeat");
    const code = SRC.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
    expect(code, "the chapter grew an advisory surface — update the limit").not.toContain("advisor");
  });
});

describe("the problems keep their ids and point at their sections", () => {
  it("has the four problems of the old page", () => {
    expect(VAN_HEERDEN_QUIZ.map((q) => q.id))
      .toEqual(["two-curves", "which-crossing", "hysteresis", "removal-line"]);
    for (const q of VAN_HEERDEN_QUIZ)
      for (const n of q.steps) expect(VAN_HEERDEN_STEPS.some((s) => s.n === n)).toBe(true);
  });
});

describe("the tool draws it as a handbook chapter with a live engine", () => {
  it("sets the handbook form and carries no prediction gate, lead or anchor tag", () => {
    expect(SRC).toContain('form: "handbook"');
    const code = SRC.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
    for (const w of ["gate(", "data-waits-for-prediction", "lead:", "LessonQuiz"])
      expect(code, w).not.toContain(w);
  });

  it("puts the figure before the first section's text, then the examples in order", () => {
    const at = (needle: string) => {
      const i = SRC.lastIndexOf(needle);
      expect(i, needle).toBeGreaterThan(0);
      return i;
    };
    const blocks = SRC.indexOf("const blocks: LessonBlock[]");
    expect(SRC.indexOf("bench(figureBench), { kind: \"step\", n: 1 }", blocks)).toBeGreaterThan(blocks);
    for (let n = 1; n < 5; ++n)
      expect(SRC.indexOf(`bench(example${n})`, blocks)).toBeLessThan(SRC.indexOf(`bench(example${n + 1})`, blocks));
    expect(at("<VanHeerdenSvg")).toBeGreaterThan(0);
  });

  it("keeps the knobs in a two-column grid beside the plot and an explicit SVG height", () => {
    expect(SRC).toContain('gridTemplateColumns: "minmax(200px, 240px) 1fr"');
    expect(SRC).toContain("height: 460");
  });

  it("keeps the engine's refusal verbatim", () => {
    expect(SRC).toContain("The run refused or failed — the engine's message, verbatim");
    expect(SRC).toContain("{run.err}");
  });

  it("marks each example's origin and the recorded one with its case and commit", () => {
    expect(SRC).toContain('mode: "recorded"');
    expect(SRC).toContain("engineCommit");
    for (let n = 1; n <= 5; ++n) expect(SRC).toContain(`<Example n={${n}}`);
  });
});

describe("the page does not address the reader", () => {
  it("has no you/your in its strings", () => {
    const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
    for (const [name, text] of [["tool", SRC], ["lesson", LESSON]] as const)
      expect(strip(text), name).not.toMatch(/\b[Yy]ou(r|rs|rself)?\b/);
  });
});
