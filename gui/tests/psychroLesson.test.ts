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
  The psychrometric-chart lesson.  Prose is the part of a tool that rots with
  nothing failing, so the argument is held as data and asserted to still run
  end to end.

  Two of these tests are about HONESTY rather than about teaching, and they
  are the ones to keep if anything is ever trimmed: the chart is drawn at ONE
  total pressure, and the wet-bulb and adiabatic-saturation temperatures are
  two different quantities that air-water happens to bring together.  A page
  that quietly dropped either would still read well.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { PSYCHRO_LIMITS, PSYCHRO_STEPS } from "../src/ui/methods/psychroLesson.js";

//  C535 S4: the page moved to its own file and is drawn by LessonDocument.
const PSY = readFileSync(
  new URL("../src/ui/methods/PsychroTool.tsx", import.meta.url), "utf-8");
const prose = (s: string): string => s.replace(/\s+/g, " ");

//  The tool is the LAST function in the file, so its slice runs to the end.
//  Sliced by index, never matched across the file: this tool and McCabeTool
//  end with the same lines.
const psychroSlice = (): string => PSY;

describe("the lesson runs end to end", () => {
  it("has five steps, numbered without a gap", () => {
    expect(PSYCHRO_STEPS).toHaveLength(5);
    expect(PSYCHRO_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    for (const s of PSYCHRO_STEPS) {
      expect(s.title.length, `step ${s.n} has no title`).toBeGreaterThan(0);
      expect(s.body.length, `step ${s.n} has no body`).toBeGreaterThan(0);
    }
  });

  it("opens on the axes, and says WHY the basis is the dry gas", () => {
    //  The dry-air basis is the one thing about this chart a student is most
    //  often taught to use and never told the reason for.  It is the reason
    //  every balance on the chart is a subtraction.
    const s1 = PSYCHRO_STEPS[0]!;
    expect(prose(s1.body)).toContain("dry-bulb");
    expect(prose(s1.body)).toContain("humidity ratio Y");
    expect(prose(s1.body)).toContain("mass of dry carrier gas");
    expect(prose(s1.note!)).toContain(
      "passes through a heater, a dryer or a cooling coil unchanged");
    expect(prose(s1.formula!)).toContain(String.raw`Y = \frac{M_v}{M_c} \cdot \frac{p_v}{P - p_v}`);
  });

  it("makes the saturation curve a ceiling and RH a ratio of PRESSURES", () => {
    const s2 = PSYCHRO_STEPS.find((s) => s.n === 2)!;
    expect(prose(s2.body)).toContain("saturation curve");
    expect(prose(s2.body)).toContain("ratio of pressures and not of humidities");
    expect(prose(s2.formula!)).toContain(String.raw`\varphi &= \frac{p_v}{P_\mathrm{sat}(T)}`);
    //  RH moves with nothing added or removed -- which is why Y is the
    //  variable a mass balance can be written in and φ is not.
    expect(prose(s2.note!)).toContain("heat the gas at constant Y and φ falls");
    expect(prose(s2.note!)).toContain("dew point");
  });

  it("teaches wet bulb as a BALANCE, and NOT as the general floor of evaporative cooling", () => {
    const s3 = PSYCHRO_STEPS.find((s) => s.n === 3)!;
    expect(prose(s3.body)).toContain("where the two rates cancel");
    //  2026-09-28 (external review, verified against PsychrometricChart.cpp,
    //  which draws both families): the floor is T_as, and it equals T_wb
    //  only for Le ~ 1.  This pin used to hold the wrong claim.
    expect(prose(s3.body)).not.toContain("floor for any adiabatic humidification");
    expect(prose(s3.body)).toContain("the two coincide only when the Lewis number is close to one");
    //  The enthalpy argument is what makes an adiabatic line STRAIGHT.
    expect(prose(s3.body)).toContain("constant-enthalpy lines");
    const f = prose(s3.formula!);
    expect(f).toContain(String.raw`c_s (T - T_\mathrm{as}) = \left( Y_\mathrm{sat}(T_\mathrm{as}) - Y \right) \lambda(T_\mathrm{as})`);
    expect(f).toContain(String.raw`c_s = c_\mathrm{p,carrier} + Y\, c_\mathrm{p,vapour}`);
    expect(f).toContain(String.raw`h = c_s (T - T_0) + Y\, \lambda(T_0)`);
  });

  it("keeps the wet-bulb / adiabatic-saturation distinction, and calls Le ≈ 1 a coincidence", () => {
    //  THE HONESTY TEST.  The engine emits the two families SEPARATELY
    //  (`adiabatic:<Tas>` and `wetbulb:<Tas>`, the second scaled by
    //  Le^(2/3)).  A page that let the reader think they are one quantity
    //  would be describing a chart this tool does not draw, and would be
    //  wrong for every pair that is not air-water.
    const s3 = PSYCHRO_STEPS.find((s) => s.n === 3)!;
    const n = prose(s3.note!);
    expect(n).toContain("are not the same quantity");
    expect(n).toContain("Lewis number Le = α/D_AB");
    expect(n).toContain("coincide when Le ≈ 1");
    expect(n).toContain("not a law");
    expect(n).toContain("separate families");
    expect(prose(s3.formula!)).toContain(String.raw`\mathrm{Le}^{2/3}`);
  });

  it("draws all four processes, with the mixing lever rule named", () => {
    const s4 = PSYCHRO_STEPS.find((s) => s.n === 4)!;
    const b = prose(s4.body);
    for (const move of ["Heating", "Dehumidification",
      "Adiabatic humidification", "Mixing"])
      //  DEV.md 4c C277: the page no longer shouts the process names.
      expect(b.toLowerCase(), `the ${move} path is missing`).toContain(move.toLowerCase());
    //  Each move has a DIRECTION, and the direction is the lesson.
    expect(b).toContain("horizontal to the right");
    expect(b).toContain("horizontal to the left until the saturation curve");
    expect(b).toContain("dew point");
    expect(b).toContain("up an adiabatic-saturation line");
    expect(b).toContain("straight segment");
    //  The same lever rule as the flash and the extraction triangle.
    expect(prose(s4.note!)).toContain("lever rule");
    expect(prose(s4.note!)).toContain("extraction triangle");
    expect(prose(s4.formula!))
      .toContain(String.raw`Y_m = \frac{G_1 Y_1 + G_2 Y_2}{G_1 + G_2}`);
  });

  it("says the chart is drawn at ONE pressure, and names the altitude trap", () => {
    //  THE OTHER HONESTY TEST.  P is in the definition of Y and on neither
    //  axis, so a chart read at the wrong pressure is wrong with nothing
    //  looking wrong.
    const s5 = PSYCHRO_STEPS.find((s) => s.n === 5)!;
    const b = prose(s5.body);
    expect(b).toContain("nowhere on the axes");
    expect(b).toContain("Y rises as P falls");
    expect(b).toContain("altitude trap");
    expect(prose(s5.note!)).toContain("redraw the chart at the pressure you actually have");
  });

  it("keeps every limit, by id", () => {
    const ids = PSYCHRO_LIMITS.map((l) => l.id);
    for (const id of ["one-pressure", "ideal-gas", "pure-condensable",
      "wetbulb-needs-transport", "no-enthalpy-lines", "no-process-paths",
      "carrier-is-not-air"])
      expect(ids, `limit ${id} went missing`).toContain(id);
    expect(new Set(ids).size, "a limit id is duplicated").toBe(ids.length);
  });

  it("reports the absences as absences, not as agreement", () => {
    //  A missing wet-bulb family means missing transport data.  Reading it
    //  as "Le = 1, so the two coincide" is absence read as affirmation.
    const wb = PSYCHRO_LIMITS.find((l) => l.id === "wetbulb-needs-transport")!;
    expect(prose(wb.body)).toContain("never that Le = 1");
    //  The engine emits four curve families and no enthalpy scale; the page
    //  must not describe lines the reader cannot trace.
    const en = PSYCHRO_LIMITS.find((l) => l.id === "no-enthalpy-lines")!;
    expect(prose(en.body)).toContain("four families");
    //  Y scales with the carrier's molar mass; air is the default carrier and
    //  nitrogen, one pick away, reads high -- said out loud.
    const air = PSYCHRO_LIMITS.find((l) => l.id === "carrier-is-not-air")!;
    expect(prose(air.body)).toContain("28.013");
    expect(prose(air.body)).toContain("28.96");
  });
});

describe("the tool renders it as a scrolling lesson", () => {
  it("is drawn by the one renderer, which scrolls", () => {
    const fn = psychroSlice();
    expect(fn).toContain('<LessonDocument tool="psychro"');
    expect(fn, "still built as a MethodSetupRail panel")
      .not.toContain("MethodSetupRail");
    const doc = readFileSync(
      new URL("../src/ui/methods/lessonDocument.tsx", import.meta.url), "utf-8");
    expect(doc).toContain('overflowY: "auto"');
    expect(doc).toContain("maxWidth: 940");
  });

  it("renders step 1 before the chart and the other steps after (C535 S6: as anchored blocks)", () => {
    //  The interactive is EARNED by the paragraphs above it and by the prediction: step 1 is
    //  the question block, the prediction the next, the chart after it, steps 2-4 explain it,
    //  step 5 is the one failure worth a block (the altitude trap), the checks come last.
    const fn = psychroSlice();
    expect((fn.match(/<PsychroPlot/g) ?? []).length,
      "the chart is drawn more than once").toBe(1);
    const at = (s: string): number => fn.indexOf(s);
    expect(at("lead: {")).toBeGreaterThan(0);
    expect(at("lead: {")).toBeLessThan(at("steps: PSYCHRO_STEPS"));
    const order = ['id: "water", anchor: "question"', 'id: "predict", anchor: "act"',
      'id: "read", anchor: "act"', 'id: "made", anchor: "explain"',
      'id: "pressure", anchor: "diagnose"', 'id: "check", anchor: "check"',
      'id: "decide", anchor: "check"'];
    for (let n = 1; n < order.length; ++n)
      expect(at(order[n - 1]!), `${order[n - 1]} before ${order[n]}`).toBeLessThan(at(order[n]!));
    expect(at("{ kind: \"step\", n: 1 }")).toBeLessThan(at('id: "predict"'));
    //  The Lewis-number card sits right after step 3, the step that defines Le.
    expect(fn).toMatch(/\{ kind: "step", n: 2 \}, \{ kind: "step", n: 3 \},\s*\{ kind: "bench", node: leCard \}, \{ kind: "step", n: 4 \}/);
    expect(fn).toMatch(/pieces: gate\(\[\{ kind: "step", n: 5 \}\]\)/);
  });

  it("keeps the alerts and the hand-off the instrument panel had", () => {
    const fn = psychroSlice();
    //  The engine's own refusal, verbatim, and the pair guard.
    expect(fn).toContain("Pick a humid-gas pair");
    expect(fn).toContain("Solver advisory");
    expect(fn).toContain("alerts={alerts}");
    expect(fn).toContain("<HandOffFooter");
  });

  it("did not leak the neighbouring lesson into this one", () => {
    //  A whole-file replace once put the DISTILLATION lesson inside this
    //  tool, because both functions end with the same lines.  The two must
    //  stay disjoint, in both directions.
    const fn = psychroSlice();
    expect(fn, "the McCabe lesson leaked into the psychrometric chart")
      .not.toContain("MCCABE_");
    //  Two: the lesson's own steps, and the quiz that closes them (C158).
    expect((fn.match(/PSYCHRO_STEPS/g) ?? []).length).toBeGreaterThanOrEqual(1);
    expect((fn.match(/PSYCHRO_LIMITS/g) ?? []).length).toBeGreaterThanOrEqual(1);

    //  McCabe-Thiele moved to its own file (methods/McCabeTool.tsx) when the
    //  distillation family went onto the lesson skeleton (C535): the two
    //  lessons now live in two files, and each must hold only its own.
    const mccabe = readFileSync(
      new URL("../src/ui/methods/McCabeTool.tsx", import.meta.url), "utf-8");
    expect(mccabe, "the psychrometric lesson leaked into McCabe-Thiele")
      .not.toContain("PSYCHRO_");
    expect(mccabe).toContain("MCCABE_");
  });
});
