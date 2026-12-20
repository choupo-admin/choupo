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
  The chapter "Batch drying: the drying curve" (tool `drying`), a handbook
  chapter since the C535 rollout.  What CAN be checked is checked rather than
  quoted:

    * every engine statement the chapter relies on (DRYING_CITES) is read back
      out of the engine source, so a chapter stating a relation the engine
      does not evaluate fails here;
    * the closed forms the chapter prints are recomputed against each other
      and against the page's hand check (handDryingTime);
    * the strict inequality at X_c is asserted against the tool's classifier.

  Where the engine is not the textbook the chapter must go on saying so, and
  those sentences are pinned as prose: X_c is DECLARED, the falling-rate curve
  is a CHOICE, the wet bulb is the adiabatic-saturation temperature at Le = 1,
  k_Y is declared data, the solid's temperature is NOT integrated.  Each is
  the kind of sentence a later edit removes for reading smoothly.

  Defects these tests would have caught: the limit that said the evaporated
  water is "matter the declared closure destroys" after C258 made it an outlet
  stream; a time typed in the prose (1.03 ks) that a re-record moves; a step
  renumbered under a problem that still points at the old number.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  DRYING_CITES, DRYING_LIMITS, DRYING_OPENING, DRYING_QUIZ, DRYING_STEPS,
} from "../src/ui/methods/dryingLesson.js";
import {
  CHAPTER_TITLE, EXAMPLES, classifyPeriods, declaredKY, drySolidOf, extractEquilibriumNotice, wetBasis,
} from "../src/ui/methods/DryingCurveTool.js";
import { CARD_TITLES, handDryingTime } from "../src/ui/methods/DryingCards.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import { stripConceptMarks } from "../src/ui/methods/lessonTex.js";

const read = (rel: string): string => readFileSync(new URL(`../../${rel}`, import.meta.url), "utf-8");
const SRC = read("gui/src/ui/methods/DryingCurveTool.tsx");
const CARDS = read("gui/src/ui/methods/DryingCards.tsx");
const LESSON = read("gui/src/ui/methods/dryingLesson.ts");

const prose = (s: string): string => stripConceptMarks(s).replace(/\s+/g, " ");
const step = (n: number) => DRYING_STEPS.find((s) => s.n === n)!;
const limit = (id: string) => DRYING_LIMITS.find((l) => l.id === id)!;

describe("the chapter: one section per quantity, titled by it", () => {
  it("has nine sections, numbered without a gap, in the order of the table of contents", () => {
    expect(DRYING_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(DRYING_STEPS.map((s) => s.title)).toEqual([
      "The drying curve", "Moisture content", "Constant-rate period", "Critical moisture content",
      "Falling-rate period", "Equilibrium moisture content", "Drying time",
      "Sizing a batch dryer from the drying time", "Residence time in a spray chamber",
    ]);
    expect(CHAPTER_TITLE).toBe("Batch drying: the drying curve");
  });

  it("gives every section a body, a relation and the definition of its symbols", () => {
    for (const s of DRYING_STEPS) {
      expect(s.body.length, `section ${s.n} has no body`).toBeGreaterThan(300);
      expect(s.formula, `section ${s.n} has no relation`).toBeTruthy();
      expect(s.where?.length ?? 0, `section ${s.n} defines no symbol`).toBeGreaterThan(0);
      for (const w of s.where!) expect(w.unit, `${s.n}: ${w.sym} has no unit`).toBeTruthy();
    }
  });

  it("is drawn in the handbook form, the figure first, each section from the lesson's own title", () => {
    expect(SRC).toContain('form: "handbook"');
    expect(SRC).toContain("question: DRYING_OPENING");
    expect(SRC).toContain("steps: DRYING_STEPS");
    expect(SRC).toContain("limits: DRYING_LIMITS");
    expect(SRC.match(/<LessonDocument /g)).toHaveLength(1);
    const blk = SRC.slice(SRC.indexOf("const blocks: LessonBlock[]"));
    const order = ['id: "curve"', "bench(figure)", '{ kind: "step", n: 1 }', 'section("moisture-content", 2',
      'section("constant-rate", 3', 'section("critical-moisture", 4', 'section("falling-rate", 5',
      "<HotProductCard", 'section("equilibrium", 6', 'section("drying-time", 7', "<LastPercentCard",
      "<LoadingCollapseCard", 'section("sizing", 8', "<TrayDayCard", 'section("spray-chamber", 9',
      "<SprayChamberCard"];
    for (let n = 1; n < order.length; ++n)
      expect(blk.indexOf(order[n - 1]!), `${order[n - 1]} before ${order[n]}`).toBeLessThan(blk.indexOf(order[n]!));
    expect(blk.indexOf(order[0]!)).toBeGreaterThan(0);
  });

  it("numbers its ten worked examples in the order the chapter meets them, each headed by what it computes", () => {
    expect(Object.values(EXAMPLES)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const blk = SRC.slice(SRC.indexOf("const blocks: LessonBlock[]"));
    const order = ["exMoisture", "exConstant", "exBreak", "exFalling", "EXAMPLES.solidTemperature",
      "exEquilibrium", "EXAMPLES.timeToTarget", "EXAMPLES.loading", "EXAMPLES.trayDay", "EXAMPLES.sprayChamber"];
    for (let n = 1; n < order.length; ++n)
      expect(blk.indexOf(order[n - 1]!), `${order[n - 1]} before ${order[n]}`).toBeLessThan(blk.indexOf(order[n]!));
    for (const t of Object.values(CARD_TITLES)) expect(t).not.toMatch(/[?!]|\byou\b/i);
    expect(CARDS.match(/<ExampleTitle n=\{n\}/g)).toHaveLength(5);
    //  the old slogans are gone from the cards
    for (const gone of ["The last percent", "Where is the product hot?", "The day of a tray dryer", "against the clock"])
      expect(CARDS, gone).not.toContain(`>${gone}`);
  });
});

describe("every relation is the engine's: the citations are read back out of the source", () => {
  for (const [key, c] of Object.entries(DRYING_CITES)) {
    it(`${key}: ${c.symbol} holds its fragment`, () => {
      const text = prose(read(c.file));
      expect(text, `${c.file} lost: ${c.contains}`).toContain(prose(c.contains));
      //  the symbol is defined in that file (a qualified name for the unit, the function's name for the header)
      const bare = c.symbol.split("::").pop()!;
      expect(text).toMatch(new RegExp(`\\b${bare}\\s*\\(`));
    });
  }
  it("no citation is a line number, in the lesson or in the page", () => {
    expect(LESSON).not.toMatch(/\.(cpp|H):\d/);
    expect(SRC.slice(SRC.indexOf("export function DryingCurveTool"))).not.toMatch(/\.(cpp|H):\d/);
  });
});

describe("where the engine is not the textbook, the chapter gives both and names them", () => {
  it("the wet bulb is the adiabatic-saturation temperature at Le = 1, with the humid heat at the gas temperature", () => {
    const b = prose(step(3).body);
    expect(b).toContain("adiabatic-saturation balance");
    expect(b).toContain("Lewis number of the pair is 1");
    expect(b).toContain("bisection between 273.65 K");
    expect(b).toContain("humid heat is evaluated at the gas temperature");
    expect(b).toMatch(/Psychrometrics chapter multiplies the right-hand side by \\\(\\mathrm\{Le\}\^\{2\/3\}\\\)/);
    expect(step(3).formula).toContain(String.raw`R_c &= k_Y`);
    expect(step(3).formula).toContain(String.raw`Y_\mathrm{sat}(T_\mathrm{wb}) - Y`);
    const note = prose(limit("wet-bulb-solver").body);
    expect(note).toContain("Lewis = 1");
    expect(note).toContain("declared sample and equipment data");
    expect(note).toContain("not a correlation");
  });

  it("k_Y is declared data, and the heat-side textbook form is given with the coefficient that makes it the same", () => {
    const b = prose(step(3).body);
    expect(b).toContain("declared sample and equipment data");
    expect(b).toContain("no correlation in gas velocity or geometry is evaluated");
    expect(b).toContain(String.raw`\(R_c = h\,(T - T_\mathrm{wb})/\lambda\)`);
    expect(b).toContain(String.raw`\(h = k_Y (c_c + Y c_v)\)`);
    expect(prose(limit("declared-transfer-coefficient").body)).toContain("Sherwood");
    //  the number the example uses is read from the case, not typed
    const raw = tutorialByName("batch/drying/dryer01_sucrose_tray")!.files.rawFiles!["system/flowsheetDict"]!;
    expect(declaredKY(raw)).toBe(0.05);
    expect(declaredKY("k_Y 0.05;")).toBeNull();
    expect(declaredKY(undefined)).toBeNull();
  });

  it("X_c is a declared input, said in its section and in its limit", () => {
    const b = prose(step(4).body);
    expect(b).toContain("declared input of the case (operation.criticalMoisture)");
    expect(b).toContain("nothing in the engine predicts it");
    expect(b).toContain("not a property of the material alone");
    expect(b).toContain("published only when the run saw the crossing");
    const note = prose(limit("declared-critical-moisture").body);
    expect(note).toContain("is an input");
    expect(note).toContain("operation.criticalMoisture");
    expect(note).toContain("recovers what was");
    expect(note).toContain("t_critical");
  });

  it("the falling-rate curve is a modelling choice, and the section says which the engine accepts and which this case declares", () => {
    const b = prose(step(5).body);
    expect(b).toContain("modelling choice and not a transport mechanism");
    expect(b).toContain("van Meel, 1958");
    for (const shape of ["linear", "a power law", "a measured table"]) expect(b).toContain(shape);
    expect(b).toContain("hypothetical teaching curve");
    expect(b).toContain("no diffusion coefficient or internal profile exists in this engine");
    expect(b).toContain("carries its temperature at the charged value");
    const note = prose(limit("falling-rate-law").body);
    expect(note).toContain("no internal diffusion coefficient");
    expect(note).toContain("case hardening");
    expect(note).toContain("one falling-rate period");
    expect(note).toContain("two falling-rate periods");
    expect(note).not.toContain("only ONE falling-rate period");
  });

  it("X_eq is a result of the GAB isotherm at the water activity of the gas, with the engine's two bounds", () => {
    const b = prose(step(6).body);
    expect(b).toContain("The engine computes");
    expect(b).toContain("it is not declared");
    expect(b).toContain("Guggenheim-Anderson-de Boer (GAB)");
    expect(b).toContain("at most 0.99");
    expect(b).toContain("a longer run does not pass it");
    expect(b).toContain("drier or hotter");
    expect(prose(limit("time-to-target-and-floor").body)).toContain("GAB isotherm");
    expect(extractEquilibriumNotice(
      "  [batchDryer 'dryer'] X_eq = 0.01586 kg/kg -- GAB (Xm = 0.04500, C = 6.000, K = 0.960) at the air's own a_w = 0.0774, NOT a declared number\n",
      "dryer")).toBe("X_eq = 0.01586 kg/kg -- GAB (Xm = 0.04500, C = 6.000, K = 0.960) at the air's own a_w = 0.0774, NOT a declared number");
    expect(extractEquilibriumNotice("  [batchDryer 'other'] X_eq = 1 -- GAB (Xm = 1\n", "dryer")).toBeNull();
    expect(extractEquilibriumNotice(undefined, "dryer")).toBeNull();
  });

  it("the drying time is integrated by the engine and read off its curve; the closed forms are the hand check", () => {
    const b = prose(step(7).body);
    expect(b).toContain("The engine does not use the closed forms");
    expect(b).toContain("fourth-order Runge-Kutta step of fixed size");
    expect(b).toContain("underestimates the time for every target below");
    expect(b).toContain("proportional to the loading");
    expect(b).toContain("a drying test at the real loading decides");
    expect(read("src/unitOperations/batch/BatchDryer.cpp")).toContain("Classical RK4 on the packed vector");
  });

  it("the evaporated moisture is an outlet stream and the energy claim is unavailable, as the engine has it", () => {
    const note = prose(limit("energy-from-outside").body);
    expect(note).toContain("UNAVAILABLE");
    expect(note).toContain("booked as an outlet stream of the campaign");
    expect(note).not.toContain("destroys");
    const eng = read("src/unitOperations/batch/BatchDryer.cpp");
    expect(eng).toContain("THE EVAPORATED WATER IS AN OUTLET STREAM OF THE CAMPAIGN");
    expect(eng).toContain("outside the campaign boundary");
    expect(eng).toContain("latentDuty_kW");
  });
});

describe("the printed arithmetic is the arithmetic the engine runs", () => {
  it("prints the two-branch flux with the engine's strict inequality", () => {
    const f = step(1).formula!.replace(/\s+/g, "");
    expect(f).toContain(String.raw`R_c,&X>X_c`);
    expect(f).toContain(String.raw`R_c\,f(\Phi),&X\leX_c`);
    expect(f).toContain(String.raw`\Phi=\frac{X-X_\mathrm{eq}}{X_c-X_\mathrm{eq}}`);
    expect(classifyPeriods([0.2, 0.12, 0.05], 0.12)).toEqual(["constant", "falling", "falling"]);
    expect(step(5).formula!.replace(/\s+/g, "")).toContain(String.raw`f(\Phi)=\Phi^{n}`);
  });

  it("prints the dry basis the engine integrates, and the wet basis as a definition", () => {
    expect(step(2).formula).toContain(String.raw`X &= \frac{n_w\, M_w}{m_s}`);
    expect(step(2).formula).toContain(String.raw`w &= \frac{X}{1 + X}`);
    expect(prose(step(2).body)).toContain("it reports the dry basis only");
    expect(wetBasis(0.3)).toBeCloseTo(0.3 / 1.3, 14);
    expect(drySolidOf(2.6, 0.3)).toBeCloseTo(2.0, 12);
    expect(wetBasis(1)).toBe(0.5);          // X = 1 is half the wet mass
  });

  it("the times of the section Drying time are those of the engine's hand check", () => {
    expect(step(4).formula).toContain(String.raw`t_c = \frac{m_s\,(X_0 - X_c)}{R_c\, A}`);
    expect(step(5).formula).toContain(String.raw`\tau = \frac{m_s\,(X_c - X_\mathrm{eq})}{R_c\, A}`);
    expect(step(5).formula).toContain(String.raw`\exp\!\left(-\frac{t - t_c}{\tau}\right)`);
    expect(step(7).formula).toContain(String.raw`\tau \ln\!\left(\frac{X_c - X_\mathrm{eq}}{X - X_\mathrm{eq}}\right)`);
    expect(step(7).formula).toContain(String.raw`\tau\, \frac{1 - \Phi^{\,1 - n}}{1 - n}`);
  });

  it("the page's hand check is the inverse of the curves the section prints, for n = 1, below and above it", () => {
    const base = { L: 4, Rc: 7e-4, X0: 0.3, Xc: 0.12, Xeq: 0.016 };
    const tc = (4 / 7e-4) * 0.18, tau = (4 / 7e-4) * 0.104;
    for (const n of [1, 0.5, 2]) {
      for (const dt of [50, 400, 900]) {
        //  the forward curve of the section Falling-rate period ...
        const phi = n === 1 ? Math.exp(-dt / tau) : Math.pow(1 - (1 - n) * dt / tau, 1 / (1 - n));
        if (!(phi > 0)) continue;
        const X = base.Xeq + phi * (base.Xc - base.Xeq);
        //  ... and its inverse, the hand check of the example
        const h = handDryingTime({ ...base, n, X });
        expect(h.tc).toBeCloseTo(tc, 9);
        expect(h.tau).toBeCloseTo(tau, 9);
        expect(h.t!, `n = ${n}, t' = ${dt}`).toBeCloseTo(tc + dt, 6);
        expect(h.atConstantRate).toBeLessThan(h.t!);      // the constant-rate estimate is a lower bound
      }
    }
    //  above X_c the time is the constant-rate one; at X_eq it is unbounded for n >= 1 and finite below
    expect(handDryingTime({ ...base, n: 1, X: 0.2 }).t).toBeCloseTo((4 / 7e-4) * 0.1, 9);
    expect(handDryingTime({ ...base, n: 1, X: base.Xeq }).t).toBeNull();
    expect(handDryingTime({ ...base, n: 2, X: base.Xeq }).t).toBeNull();
    expect(handDryingTime({ ...base, n: 0.5, X: base.Xeq }).t).toBeCloseTo(tc + tau / 0.5, 9);
    //  a charge that starts below X_c has no constant-rate period
    const low = handDryingTime({ ...base, X0: 0.1, n: 1, X: 0.05 });
    expect(low.tc).toBe(0);
    expect(low.t).toBeCloseTo(tau * Math.log((0.1 - 0.016) / (0.05 - 0.016)), 9);
  });
});

describe("no number of a run is typed in the prose", () => {
  it("the sections carry no time in ks and no KPI value; the one literal of a run is the registered wet bulb", () => {
    for (const s of DRYING_STEPS) {
      expect(s.body, `section ${s.n}`).not.toMatch(/\d\s*ks\b/);
      expect(s.body, `section ${s.n}`).not.toMatch(/7\.0\d*e-4|1027|0\.0158/);
    }
    expect(LESSON.match(/300\.6169/g)).toHaveLength(1);
    expect(read("bin/curate/check_lesson_typed_numbers.py")).toContain('"dryingLesson.ts", "300.6169"');
  });
  it("the examples take their numbers from the run: an engine mark with its run, and the page's arithmetic written out", () => {
    const tail = SRC.slice(SRC.indexOf("the worked examples on the figure's run"));
    expect(tail.match(/\{marks\(/g)!.length).toBe(5);
    expect(SRC).toContain('<OriginMark of={["engine", "assumption"]} run={engineRun} set={["the controls of the figure"]} />');
    expect(SRC).toContain('<OriginMark of="page" arithmetic={arithmetic} note={note} />');
    expect(CARDS.match(/<OriginMark of="page"/g)!.length).toBeGreaterThanOrEqual(5);
  });
});

describe("the problems", () => {
  it("keep the seven ids of the page before, each pointing at a section the chapter has", () => {
    expect(DRYING_QUIZ.map((q) => q.id)).toEqual(
      ["two-periods", "break-time", "critical-moisture", "falling-rate", "size-the-time", "loading", "last-percent"]);
    for (const q of DRYING_QUIZ) {
      for (const n of q.steps) expect(DRYING_STEPS.some((s) => s.n === n), `${q.id}: step ${n}`).toBe(true);
      expect(DRYING_STEPS.some((s) => s.n === q.hintStep), q.id).toBe(true);
      //  a handbook chapter's sections have no numbers: nothing says "step n"
      for (const t of [q.q, q.feedback, q.hint ?? "", ...q.options]) {
        expect(t, q.id).not.toMatch(/\bsteps? \d/);
        expect(t, q.id).not.toMatch(/\b(you|your)\b/i);
      }
    }
  });
  it("the arithmetic of the two numerical problems holds", () => {
    expect((4 * 0.18) / 7.0e-4 / 1000).toBeCloseTo(1.03, 2);
    const tail = 0.60 * Math.log(0.104 / 0.034);
    expect(tail).toBeCloseTo(0.67, 1);
    expect((4 * 0.25) / 7.0e-4 / 1000).toBeCloseTo(1.43, 2);
    expect(1.03 + tail).toBeGreaterThan(1.43);
  });
});

describe("every limit survives, titled as a plain statement", () => {
  it("keeps all ten ids", () => {
    expect(DRYING_LIMITS.map((l) => l.id).sort()).toEqual([
      "declared-critical-moisture", "falling-rate-law", "solid-temperature",
      "constant-air", "no-spatial-resolution",
      "declared-transfer-coefficient", "energy-from-outside",
      "wet-bulb-solver", "time-to-target-and-floor", "spray-numbers",
    ].sort());
  });
  it("no title is a slogan or speaks to the reader, and no body does", () => {
    for (const l of DRYING_LIMITS) {
      expect(l.title, l.id).not.toMatch(/[.;]|\b(is|are)\b/);
      expect(l.title, l.id).not.toMatch(/\b(you|your)\b|, and deliberately|, so the corner/i);
      expect(l.body, l.id).not.toMatch(/\b(you|your)\b/i);
    }
  });
  it("names the absences that were read in the source", () => {
    expect(prose(limit("solid-temperature").body)).toContain("gives no product temperature after the break");
    expect(prose(limit("constant-air").body)).toContain("does not humidify");
    expect(prose(limit("no-spatial-resolution").body)).toContain("shrinkage");
    expect(prose(limit("no-spatial-resolution").body)).toContain("bed depth");
    expect(read("src/unitOperations/batch/BatchDryer.cpp")).toContain("named gap: the solid's");
  });
});

describe("the page keeps its glass box", () => {
  it("still prints the engine's refusal verbatim", () => {
    expect(SRC).toContain("{err}");
    expect(SRC).toContain('title="The run refused or failed — the engine\'s message, verbatim"');
  });
  it("keeps the provenance chips and the reasoned absence of a break time", () => {
    expect(SRC).toContain("(declared input)");
    expect(SRC).toContain("(GAB result)");
    expect(SRC).toContain("falling-rate law: a MODELLING CHOICE");
    expect(SRC).toContain("t_critical NOT PUBLISHED");
    expect(SRC).toContain("Engine, verbatim:");
  });
  it("draws the figure beside its controls, the figure first in the document", () => {
    const fig = SRC.slice(SRC.indexOf("const figure = ("), SRC.indexOf("const figureNotes"));
    expect(fig).toContain('direction={{ base: "column", sm: "row-reverse" }}');
    expect(fig.indexOf("<XversusTSvg")).toBeLessThan(fig.indexOf("{controls}"));
    expect(fig).toContain("data-curve-caption");
    //  the run starts at once: no gate on the engine call
    expect(SRC).toContain('src === "classroom" ? DRYING_WITNESS : null');
  });
  it("the opening paragraph is the chapter's summary", () => {
    for (const w of ["moisture content", "constant drying conditions", "constant-rate period", "falling-rate period",
      "critical moisture content", "equilibrium moisture content", "drying time"])
      expect(DRYING_OPENING.toLowerCase(), w).toContain(w);
  });
});
