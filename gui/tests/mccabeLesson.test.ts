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
  The McCabe-Thiele lesson.  Prose is the part of a tool that rots with
  nothing failing, so the argument is held as data and asserted to still run
  end to end.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { buildMccabe, constantAlphaCurve, defaultSpec } from "../src/case/mccabeThiele.js";
import { MCCABE_LEAD, MCCABE_LIMITS, MCCABE_STEPS } from "../src/ui/methods/mccabeLesson.js";

const WS = readFileSync(
  new URL("../src/ui/MethodsWorkspace.tsx", import.meta.url), "utf-8");
const TOOL = readFileSync(
  new URL("../src/ui/methods/McCabeTool.tsx", import.meta.url), "utf-8");
const prose = (s: string): string => s.replace(/\s+/g, " ");

describe("the lesson runs end to end", () => {
  it("has five steps, numbered without a gap", () => {
    expect(MCCABE_STEPS).toHaveLength(5);
    expect(MCCABE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
  });

  it("opens by tying the staircase back to the flash", () => {
    //  THE REASON THE FLASH TOOL COMES FIRST.  A student who meets the
    //  staircase cold learns a drawing procedure; one who has drawn a single
    //  flash learns that the staircase is that step repeated.  If this link
    //  is cut, the ordering of the whole EduTools list loses its point.
    const s1 = MCCABE_STEPS[0]!;
    expect(prose(s1.body)).toContain("A flash is one equilibrium stage");
    expect(prose(s1.body)).toContain("A horizontal move to the curve");
    expect(prose(s1.body)).toContain("A vertical move to a line");
  });

  it("carries the three lines a column actually has", () => {
    const f = MCCABE_STEPS.filter((s) => s.formula).map((s) => s.formula!);
    const all = f.join("\n");
    //  rectifying, stripping, q-line -- and the slope of the first is what
    //  the reflux knob turns, so R must appear in it.
    expect(all).toContain(String.raw`\frac{R}{R+1}`);
    expect(all).toContain(String.raw`\frac{x_D}{R+1}`);
    expect(all).toContain(String.raw`\frac{q}{q-1}`);
    expect(all).toContain(String.raw`\frac{z_F}{q-1}`);
  });

  it("says the straight lines are an assumption, in both places", () => {
    //  Constant molar overflow is what makes the operating lines straight.
    //  A page that draws them straight and never says why has taught a
    //  procedure and hidden its condition.
    const s2 = MCCABE_STEPS.find((s) => s.n === 2)!;
    expect(prose(s2.note!)).toContain("straight, and that is an assumption");
    const cmo = MCCABE_LIMITS.find((l) => l.id === "cmo")!;
    expect(cmo.body).toContain("Constant molar overflow");
  });

  it("brackets the design between the two limits, and names the working range", () => {
    //  Total reflux and minimum reflux are both unbuildable, and that is what
    //  makes them useful.  A step that gave the limits without the range
    //  between them would be algebra with no decision in it.
    const s4 = MCCABE_STEPS.find((s) => s.n === 4)!;
    expect(s4.body).toContain("Total reflux");
    expect(s4.body).toContain("Minimum reflux");
    expect(prose(s4.body)).toContain("1.1 to 1.5");
  });

  it("explains the azeotrope as physics, not as a failure to converge", () => {
    const s5 = MCCABE_STEPS.find((s) => s.n === 5)!;
    expect(s5.body).toContain("azeotrope");
    expect(prose(s5.body)).toContain("not a numerical problem");
  });

  it("keeps the ideal-stage and binary limits", () => {
    const ids = MCCABE_LIMITS.map((l) => l.id);
    for (const id of ["cmo", "ideal-stages", "binary", "one-pressure"])
      expect(ids, `limit ${id} went missing`).toContain(id);
    //  A step is not a tray, and the gap is a factor a designer must apply.
    expect(MCCABE_LIMITS.find((l) => l.id === "ideal-stages")!.body)
      .toContain("efficiency");
  });
});

describe("the tool builds it as a lesson document", () => {
  //  C535: the page left MethodsWorkspace.tsx for methods/McCabeTool.tsx and is
  //  drawn by the one renderer.  The order is read from the document the tool
  //  builds, not from where a constant is declared.
  it("hands its own quiz, steps, limits and lead to the one renderer", () => {
    expect(TOOL).toContain("<LessonDocument");
    expect(TOOL).toMatch(/steps:\s*MCCABE_STEPS\b/);
    expect(TOOL).toMatch(/quiz:\s*MCCABE_QUIZ\b/);
    expect(TOOL).toMatch(/limits:\s*MCCABE_LIMITS\b/);
    expect(TOOL).toContain("MCCABE_LEAD");
    expect(TOOL, "no hand-drawn quiz left beside the document").not.toContain("<LessonQuiz");
  });

  it("renders step 1 before the diagram and the other steps after", () => {
    //  DEV.md 4c C277: the figure follows step 1; steps 2-5 follow it.
    const q = TOOL.indexOf("question: [{ kind: \"step\", n: 1 }]");
    const bench = TOOL.indexOf("{plotPane}");
    const see = TOOL.indexOf("see: [");
    const why = TOOL.indexOf("why: [");
    expect(q).toBeGreaterThan(0);
    expect(bench).toBeGreaterThan(q);
    expect(see).toBeGreaterThan(bench);
    expect(why).toBeGreaterThan(see);
    expect(TOOL).toMatch(/see: \[\{ kind: "step", n: 2 \}, \{ kind: "step", n: 3 \}, \{ kind: "step", n: 4 \}\]/);
    expect(TOOL).toMatch(/why: \[\{ kind: "step", n: 5 \}\]/);
  });

  it("is mounted lazily by the workspace and no longer defined there", () => {
    expect(WS).toContain('import("./methods/McCabeTool.js")');
    expect(WS).not.toContain("function McCabeTool(");
    expect(WS).not.toContain("MCCABE_");
  });
});

describe("the lead's numbers are the page's own arithmetic (constant alpha = 2.5)", () => {
  //  Re-derived here so a changed default cannot leave the lead stale.
  const curve = constantAlphaCurve(2.5, 401);
  const at = (R: number) => buildMccabe(curve, defaultSpec({ R }));
  it("R_min 1.10, N_min 7, and 11, 12, 15 stages at R = 2, 1.65, 1.3", () => {
    expect(at(2).rMin).toBeCloseTo(1.1, 3);
    expect(at(2).nMin).toBe(7);
    expect(Math.log(19 * 19) / Math.log(2.5)).toBeCloseTo(6.4, 1);
    expect(at(2).nStages).toBe(11);
    expect(at(1.65).nStages).toBe(12);
    expect(at(1.3).nStages).toBe(15);
    for (const frag of ["R_min = (0.95 − 0.714)/(0.714 − 0.5) = 1.10",
      "6.4, so 7 stages", "11 stages", "12, at R = 1.3 15"])
      expect(prose(MCCABE_LEAD.number), frag).toContain(frag);
  });
});
