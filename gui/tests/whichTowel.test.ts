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
  whichTowel -- the chapter "Equilibrium moisture content" of the Drying
  family (tool id `equilibrium-moisture`; handbook form, C535,
  docs/design/c535-handbook-chapter.md).  Defects each group would have caught:
    * a section that states a relation the engine does not run (every
      TOWEL_CITES fragment must still be inside the engine function);
    * the page waiting for an answer again, or the figure leaving the head of
      the chapter (nothing is locked, the figure first);
    * coaching chrome coming back (a lead box, anchor tags, numbered steps,
      second-person prose, household objects);
    * a slider that writes into a dict key that is not unique; a declared
      value typed instead of read from the case;
    * Example 2 stating a result that is typed instead of read from the
      recording, or drawn with no recording behind it.
  The engine is not run here (needs a browser): under node the two runs have
  not arrived, so the page's engine numbers are dashes and the structure is
  what is asserted.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { applyDictOverride, type ScalarOverride } from "../src/case/methodRun.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import { WhichTowelTool, towelBlocks } from "../src/ui/methods/WhichTowelTool.js";
import {
  TOWEL_CITES, TOWEL_LIMITS, TOWEL_OPENING, TOWEL_QUIZ, TOWEL_STEPS,
} from "../src/ui/methods/whichTowelLesson.js";
import {
  DECLARED_K_Y, DRY_AIR_Y, HUMID_AIR_KNOB, TOWEL_DECLARED, TOWEL_END_TIME, TOWEL_WITNESS,
  firstToCritical, freeMoisture, humidityGap, lowerEquilibrium, moistureAt, smaller, towelOverrides,
  trayFacts, valueAt, type TrayFacts,
} from "../src/ui/methods/whichTowelFacts.js";
import {
  buildRoomsExample, decisionTimes, fasterRoom, loadRecordedDecision, type RecordedDecision,
} from "../src/ui/methods/whichTowelDecision.js";
import { timeToReach } from "../src/ui/methods/dryingBalance.js";
import { METHOD_TOOLS, familyOf } from "../src/ui/methods/registry.js";
import { breaks, headingsOf } from "./chapterOrderKit.js";
import { resolveCite } from "./support/engineCite.js";
import { stripConceptMarks } from "../src/ui/methods/lessonTex.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SRC = readFileSync(new URL("../src/ui/methods/WhichTowelTool.tsx", import.meta.url), "utf-8");
const prose = (s: string): string => stripConceptMarks(s).replace(/\s+/g, " ");
const step = (n: number) => TOWEL_STEPS.find((s) => s.n === n)!;

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (rec?: RecordedDecision | null): string => wrap(createElement(WhichTowelTool as FC<{ recorded?: RecordedDecision | null }>, { recorded: rec }));

/** A recording of the contract's SHAPE (the laptop's script writes the real one):
 *  room B's larger k_Y helps, so B wins; the numbers are a fixture, not the engine's. */
const fixture = (over?: { bFaster?: boolean }): RecordedDecision => {
  const t = [0, 100, 200, 300, 400];
  const fast = [0.3, 0.2, 0.1, 0.05, 0.04], slow = [0.3, 0.25, 0.2, 0.15, 0.1];
  const bFaster = over?.bFaster ?? true;
  return {
    case: "batch/drying/dryer04_two_rooms", engineCommit: "abc1234", target: 0.08,
    rooms: [
      { id: "A", label: "Room A", Y: 0.006, k_Y: 0.05, t, X: bFaster ? slow : fast,
        kpis: { R_constant: 0.0007, X_equilibrium: 0.01 } },
      { id: "B", label: "Room B", Y: 0.009, k_Y: 0.1, t, X: bFaster ? fast : slow,
        kpis: { R_constant: 0.0012, X_equilibrium: 0.02 } },
    ],
  };
};

/** The chapter's table of contents: the sections, in order, named by their quantity. */
const SECTIONS = [
  "Moisture content against time in two gas states",
  "Equilibrium moisture content and the sorption isotherm",
  "Free moisture",
  "Gas humidity and the constant drying rate",
  "The limit set by the gas state",
  "The witness case",
] as const;

describe("the chapter as data: one section per quantity", () => {
  it("has six sections, numbered without a gap and titled by the quantity", () => {
    expect(TOWEL_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(TOWEL_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    for (const s of TOWEL_STEPS) expect(s.body.length, `section ${s.n} has no body`).toBeGreaterThan(0);
  });

  it("opens on a summary: the definition, the relation, what does not change it", () => {
    const o = prose(TOWEL_OPENING);
    expect(o).toContain("dries toward the moisture content at which the vapour pressure of its moisture equals the partial pressure");
    expect(o).toContain("equilibrium moisture content \\(X_\\mathrm{eq}\\), in kg of moisture per kg of dry solid");
    expect(o).toContain("a_w = p_v/P_\\mathrm{sat}(T)");
    expect(o).toContain("a property of the solid and of the state of the gas");
    expect(o).toContain("no drying time takes the solid below it");
    expect(o).not.toMatch(/\d/);   // its one number is the engine's, drawn under it
  });

  it("is written as a handbook: no coaching, no promise of minutes, no second person, no household object", () => {
    const all = [TOWEL_OPENING,
      ...TOWEL_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", ...(s.where ?? []).map((w) => w.means)]),
      ...TOWEL_LIMITS.flatMap((l) => [l.title, l.body]),
      ...TOWEL_QUIZ.flatMap((q) => [q.q, q.feedback, q.hint ?? "", ...q.options])].join("\n");
    for (const re of [/\byou\b/i, /\byour\b/i, /in ten minutes/i, /by the end of/i, /misconception/i,
      /\bpredict/i, /\bthe lesson\b/i, /\bstep \d/i, /\btowel/i, /\bbathroom\b/i, /\bfloor\b/i, /\bcommit/i])
      expect(all, String(re)).not.toMatch(re);
    //  and the page's own words (captions, examples), as drawn; the second person of the
    //  origin marks is the shared origin.tsx's, not this page's
    const drawn = draw(null).replace(/<[^>]*>/g, " ");
    for (const re of [/towel/i, /\bpredict/i, /\bbathroom\b/i, /\bfloor\b/i])
      expect(drawn, String(re)).not.toMatch(re);
  });

  it("describes the figure the page draws: both axes with units, the three kinds of line, the control", () => {
    const b = prose(step(1).body);
    expect(b).toContain("Abscissa: time \\(t\\), in s.");
    expect(b).toContain("in kg of water per kg of dry solid");
    expect(b).toContain("Dotted horizontal lines");
    expect(b).toContain("Dashed grey line: the critical moisture");
    expect(b).toContain("that of gas B is the control of the figure");
  });

  it("gives the isotherm as the engine evaluates it, with its validity against measured isotherms", () => {
    const s = step(2);
    const f = prose(s.formula!);
    expect(f).toContain(String.raw`a_w &= \frac{p_v}{P_\mathrm{sat}(T)}`);
    expect(f).toContain(String.raw`p_v = \frac{Y\, P}{M_v / M_c + Y}`);
    expect(f).toContain(String.raw`X_\mathrm{eq} &= \frac{X_m\, C\, K\, a_w}{(1 - K a_w)(1 - K a_w + C\, K a_w)}`);
    const b = prose(s.body);
    expect(b).toContain("Guggenheim-Anderson-de Boer (GAB)");
    expect(b).toContain("The three parameters are constants");
    expect(b).toContain("measured isotherms shift with temperature and differ between desorption and adsorption");
    expect(b).toContain("to the interval from 0 to 0.99");
    expect(b).toContain("stops with an error");
    expect(b).toContain("evaluated at the temperature of the gas");
  });

  it("defines free moisture against the gas, and writes the falling rate in it", () => {
    const s = step(3);
    expect(prose(s.body)).toContain("the moisture it holds above equilibrium with that gas");
    expect(prose(s.body)).toContain("has less free moisture in a more humid gas");
    expect(prose(s.body)).toContain("does not pass below");
    expect(prose(s.body)).toContain("it models drying only");
    const f = prose(s.formula!);
    expect(f).toContain(String.raw`\Phi &= \frac{X - X_\mathrm{eq}}{X_c - X_\mathrm{eq}}`);
    expect(f).toContain(String.raw`R = R_c\, f(\Phi)`);
    expect(f).toContain(String.raw`\tau = \frac{m_s (X_c - X_\mathrm{eq})}{R_c\, A}`);
  });

  it("gives the constant rate with the engine's wet bulb, and names the general relation", () => {
    const s = step(4);
    const f = prose(s.formula!);
    expect(f).toContain(String.raw`R_c &= k_Y \left( Y_\mathrm{sat}(T_\mathrm{wb}) - Y \right)`);
    expect(f).toContain(String.raw`\text{engine, Le} = 1:`);
    expect(f).toContain(String.raw`\frac{\left( c_\mathrm{p,c} + Y c_\mathrm{p,v} \right) (T - T_\mathrm{wb})}{\lambda(T_\mathrm{wb})}`);
    const b = prose(s.body);
    expect(b).toContain("with the Lewis number taken as 1");
    expect(b).toContain("The general wet-bulb relation is a balance of rates");
    expect(b).toContain("the unit computes it from no correlation");
    expect(b).toContain("contains neither");
    expect(prose(s.note!)).toContain("the page's arithmetic, not a second engine number");
  });

  it("keeps the rate and the equilibrium value apart, and says where an infeasible specification is met", () => {
    const b = prose(step(5).body);
    expect(b).toContain("They are separate quantities.");
    expect(b).toContain("is infeasible at any drying time, gas velocity or area");
    expect(b).toContain("by a lower humidity ratio or a higher temperature");
  });

  it("names the witness: two runs of dryer01 with the gas moved, and the recorded case of Example 2", () => {
    const b = prose(step(6).body);
    expect(b).toContain("two runs of one tutorial case, batch/drying/dryer01_sucrose_tray");
    expect(b).toContain("a hypothetical case");
    expect(b).toContain("`operation.air.Y`");
    expect(b).toContain("Example 2 is a recorded run of a second case, dryer04_two_rooms");
    expect(b).toContain("where the recording is absent the example is not drawn");
    //  the recorded case is bundled (landed 2026-12-20)
    expect(tutorialByName("batch/drying/dryer04_two_rooms")).toBeTruthy();
    //  the carrier the chapter calls nitrogen is the case's
    expect(tutorialByName(TOWEL_WITNESS)!.files.rawFiles!["system/flowsheetDict"]).toMatch(/carrier\s+N2;/);
  });

  it("every engine statement a section relies on is still inside the engine function", () => {
    expect(Object.keys(TOWEL_CITES).length).toBeGreaterThanOrEqual(12);
    for (const [name, c] of Object.entries(TOWEL_CITES))
      expect(() => resolveCite(REPO, c), name).not.toThrow();
  });

  it("keeps every limit, by id, each titled by a noun phrase", () => {
    expect(TOWEL_LIMITS.map((l) => l.id)).toEqual(["trays-not-towels", "declared-air", "declared-isotherm",
      "declared-film", "stored-decision"]);
    for (const l of TOWEL_LIMITS) expect(l.title, l.id).not.toMatch(/[.;]|\b(is|are)\b/);
    //  the sorption block of the record carries no comment that could be a source
    const dat = readFileSync(join(REPO, "tutorials", TOWEL_WITNESS, "constant/components/sucrose.dat"), "utf-8");
    const block = /sorption\s*\{([^}]*)\}/.exec(dat)![1]!;
    expect(block).not.toMatch(/\/\/|\/\*/);
    expect(prose(TOWEL_LIMITS[2]!.body)).toContain("The record states no measurement behind them");
  });

  it("keeps the problems' ids, each pointing to a section and carrying a hint", () => {
    expect(TOWEL_QUIZ.map((q) => q.id)).toEqual(["room-for-water", "fan-doubles-k", "what-sets-floor", "what-is-y",
      "free-moisture"]);
    for (const q of TOWEL_QUIZ) {
      for (const n of q.steps) expect(TOWEL_STEPS.some((s) => s.n === n), `${q.id} -> ${n}`).toBe(true);
      expect(q.hint, q.id).toBeTruthy();
      expect(TOWEL_STEPS.some((s) => s.n === q.hintStep), q.id).toBe(true);
    }
  });
});

describe("the page: a handbook chapter with the figure first and nothing locked", () => {
  const html = draw(null);
  const heads = headingsOf(html);
  const at = (s: string): number => html.indexOf(s);

  it("is drawn by the one renderer, in its handbook form, with no gate and no lead", () => {
    expect(SRC).toContain('<LessonDocument tool="equilibrium-moisture"');
    expect(SRC).toMatch(/^\s+form: "handbook",/m);
    expect(SRC).toMatch(/quiz:\s*TOWEL_QUIZ\b/);
    for (const gone of ["usePredictionCommit", "gate(", "lead:", "TOWEL_PREDICTIONS", "data-waits-for-prediction",
      'kind: "predict"', "anchor:"]) expect(SRC, gone).not.toContain(gone);
    //  the two runs start with the page: the witness is never null
    expect(SRC).toContain("useMethodRunSweep(TOWEL_WITNESS, sets,");
    expect((SRC.match(/<DryChart/g) ?? []).length, "the figure is drawn more than once").toBe(1);
  });

  it("draws the title, the opening with its one number, then the figure and its control, with no commit", () => {
    expect(html).toContain(">Equilibrium moisture content</h3>");
    //  the concept mark splits the phrase in the markup: each side is pinned apart
    expect(html).toContain("dries toward the");
    expect(html).toContain("at which the vapour pressure of its moisture equals the partial pressure of");
    for (const none of ["Commit my prediction", "data-waits-for-prediction", "This part draws once",
      "data-lesson-lead", "In ten minutes", "Short of time?", "data-lesson-anchor", "Predict first"])
      expect(html, none).not.toContain(none);
    expect(at("data-handbook-opening")).toBeLessThan(at("data-opening-number"));
    expect(at("data-opening-number")).toBeLessThan(at("data-figure-bench"));
    expect(html.indexOf("data-handbook-section=")).toBe(at('data-handbook-section="figure"'));
    expect(at("data-figure-bench")).toBeLessThan(at('data-handbook-section="equilibrium"'));
    //  the caption states both axes with their units and the declared conditions; the control is drawn after the figure
    const cap = html.slice(at("data-figure-caption"), at("data-figure-control"));
    for (const t of ["Abscissa: time, s.", "Ordinate: moisture content X, kg of water", "in nitrogen at 333.1 K",
      "Dotted: equilibrium moisture content", "Dashed: critical"]) expect(cap, t).toContain(t);
    expect(at("<svg")).toBeLessThan(at("data-figure-control"));
    expect(html.slice(at("data-figure-control"))).toContain("humidity ratio Y of gas B");
    expect(html).toContain("computed now by Choupo");
  });

  it("its index is the table of contents: the sections by quantity, then Problems, then Limits and sources", () => {
    expect(heads.filter((h) => h.level === 4).map((h) => h.title))
      .toEqual([...SECTIONS, "Problems", "Limits and sources"]);
    expect(heads.filter((h) => h.level === 5).some((h) => /^\d+ · /.test(h.title))).toBe(false);
    for (const t of SECTIONS) expect(heads.filter((h) => h.title === t), t).toHaveLength(1);
    //  (R4, "at most two parts before the first numbered step", cannot hold on a chapter with no numbered step.)
    expect(breaks(heads).filter((r) => r !== "R4")).toEqual([]);
    expect(towelBlocks({ figure: null, record: null, trays: null, rooms: null }).map((b) => b.title)).toEqual([...SECTIONS]);
  });

  it("stands the two examples in the section on the limit, headed Example", () => {
    const ex = heads.filter((h) => h.level === 5 && h.title.startsWith("Example")).map((h) => h.title);
    expect(ex).toEqual(["Example 1. Two trays of wet sucrose in two gases",
      "Example 2. Two gas states and one target moisture content"]);
    for (const n of [1, 2]) {
      expect(at(`data-example="${n}"`)).toBeGreaterThan(at('data-handbook-section="limit"'));
      expect(at(`data-example="${n}"`)).toBeLessThan(at('data-handbook-section="witness"'));
    }
    const one = html.slice(at('data-example="1"'), at('data-example="2"'));
    for (const t of ["T_wb, K", "Y_sat(T_wb) − Y, kg/kg", "R_c, kg/(m² s)", "t_c, s", "X_eq, kg/kg dry solid",
      "free moisture at 1000 s", "gas A", "gas B", "data-two-trays-pending"]) expect(one, t).toContain(t);
    expect(one).toMatch(/data-origin="[a-z ]*engine/);
  });

  it("quotes the isotherm's parameters as read from the case's record, never typed", () => {
    const dat = readFileSync(join(REPO, "tutorials", TOWEL_WITNESS, "constant/components/sucrose.dat"), "utf-8");
    const of = (k: string): number => Number(new RegExp(`\\s${k}\\s+([0-9.]+);`).exec(/sorption\s*\{([^}]*)\}/.exec(dat)![1]!)![1]);
    expect(TOWEL_DECLARED.Xm).toBe(of("Xm"));
    expect(TOWEL_DECLARED.C).toBe(of("C"));
    expect(TOWEL_DECLARED.K).toBe(of("K"));
    const card = html.slice(at('data-card="gab-record"'), at('data-handbook-section="free-moisture"'));
    expect(card).toContain(`X_m = ${TOWEL_DECLARED.Xm}`);
    expect(card).toContain(`K = ${TOWEL_DECLARED.K}`);
    expect(card).toContain("The record gives no source");
    expect(at('data-card="gab-record"')).toBeGreaterThan(at('data-handbook-section="equilibrium"'));
  });

  it("puts the problems last, optional, every one drawn", () => {
    const p = at(">Problems</h4>");
    expect(p).toBeGreaterThan(at('data-handbook-section="witness"'));
    expect(p).toBeLessThan(at(">Limits and sources</h4>"));
    for (const q of TOWEL_QUIZ) expect(at(`data-quiz-question="${q.id}"`), q.id).toBeGreaterThan(p);
    expect((html.match(/data-quiz-question=/g) ?? []).length).toBe(TOWEL_QUIZ.length);
  });
});

describe("the overrides resolve against the bundled witness", () => {
  const raws = (): { [k: string]: string } => tutorialByName(TOWEL_WITNESS)!.files.rawFiles!;
  it("both sets write Y once and endTime once", () => {
    for (const set of towelOverrides(HUMID_AIR_KNOB.def)) {
      let fs = raws()["system/flowsheetDict"]!;
      let cd = raws()["system/controlDict"]!;
      for (const o of set) {
        if (o.file === "system/flowsheetDict") fs = applyDictOverride(fs, o);
        else cd = applyDictOverride(cd, o);
      }
      expect(cd).toMatch(new RegExp(`endTime\\s+${TOWEL_END_TIME};`));
    }
    expect((towelOverrides(0.02)[1]!.find((o) => (o as ScalarOverride).key === "Y") as ScalarOverride).value).toBe(0.02);
    expect((towelOverrides(0.02)[0]!.find((o) => (o as ScalarOverride).key === "Y") as ScalarOverride).value).toBe(DRY_AIR_Y);
  });
  it("the control keeps its id and its box, which holds its default and lies above gas A", () => {
    expect(HUMID_AIR_KNOB.id).toBe("humidY");
    expect(HUMID_AIR_KNOB.min).toBe(0.008);
    expect(HUMID_AIR_KNOB.max).toBe(0.03);
    expect(HUMID_AIR_KNOB.def).toBeGreaterThanOrEqual(HUMID_AIR_KNOB.min);
    expect(HUMID_AIR_KNOB.def).toBeLessThanOrEqual(HUMID_AIR_KNOB.max);
    expect(DRY_AIR_Y).toBeLessThan(HUMID_AIR_KNOB.min);
  });
  it("k_Y, the gas temperature, the area and the curve's exponent are read from the case, not typed", () => {
    expect(DECLARED_K_Y).toBeCloseTo(0.05, 12);
    const fs = raws()["system/flowsheetDict"]!.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(TOWEL_DECLARED.gasT).toBe(Number(/\sT\s+([0-9.]+) K;/.exec(fs)![1]));
    expect(TOWEL_DECLARED.area).toBe(Number(/\sarea\s+([0-9.]+) m2;/.exec(fs)![1]));
    expect(TOWEL_DECLARED.exponent).toBe(Number(/\sexponent\s+([0-9.]+);/.exec(fs)![1]));
    expect(TOWEL_DECLARED.exponent).toBe(1);   // the chapter's n = 1 relation is the witness's
  });
});

describe("the orderings read engine numbers only", () => {
  const f = (o: Partial<TrayFacts>): TrayFacts => ({
    Y: 0.01, R_constant: 7e-4, X_equilibrium: 0.01, X_initial: 0.3, X_critical: 0.12, t_critical: 1000, T_wb: 300,
    t: [0, 1000, 2000], X: [0.3, 0.12, 0.05], ...o,
  });
  it("smaller: order, tie, missing", () => {
    expect(smaller(1, 2)).toBe(0);
    expect(smaller(2, 1)).toBe(1);
    expect(smaller(1, 1.01)).toBe(2);
    expect(smaller(null, 1)).toBeNull();
  });
  it("which tray reaches the critical moisture first, and which equilibrium value is the lower", () => {
    expect(firstToCritical(f({ t_critical: 900 }), f({ t_critical: 1200 }))).toBe(0);
    expect(firstToCritical(f({ t_critical: 1200 }), f({ t_critical: 900 }))).toBe(1);
    expect(firstToCritical(f({}), f({}))).toBe(2);
    expect(lowerEquilibrium(f({ X_equilibrium: 0.01 }), f({ X_equilibrium: 0.025 }))).toBe(0);
    expect(lowerEquilibrium(f({}), f({}))).toBe(2);
    expect(firstToCritical(f({ t_critical: null }), f({}))).toBeNull();
  });
  it("valueAt interpolates between the bracketing samples; free moisture and the humidity difference are page arithmetic", () => {
    expect(valueAt([0, 100], [0.3, 0.1], 50)).toBeCloseTo(0.2, 12);
    expect(valueAt([0, 100], [0.3, 0.1], 200)).toBeNull();
    expect(moistureAt(f({}), 1000)).toBeCloseTo(0.12, 12);
    expect(freeMoisture(f({}), 1000)).toBeCloseTo(0.12 - 0.01, 12);
    expect(freeMoisture(f({ X_equilibrium: null }), 1000)).toBeNull();
    expect(humidityGap(f({ R_constant: 7e-4 }))).toBeCloseTo(7e-4 / DECLARED_K_Y, 12);
    expect(trayFacts(null, 0.01).t).toEqual([]);
    expect(trayFacts(null, 0.01).T_wb).toBeNull();
  });
});

describe("Example 2, from a recording", () => {
  it("is the recorded run of dryer04_two_rooms: the file exists, names the case and agrees with the case's dictionary", () => {
    const rec = loadRecordedDecision()!;
    expect(rec).not.toBeNull();
    expect(rec.case).toBe("batch/drying/dryer04_two_rooms");
    expect(rec.rooms.map((r) => r.id)).toEqual(["dryRoom", "humidRoom"]);
    const fs = readFileSync(join(REPO, "tutorials", rec.case, "system/flowsheetDict"), "utf-8");
    for (const r of rec.rooms) {
      const blk = fs.slice(fs.indexOf(`name        ${r.id};`));
      expect(Number(/\bk_Y\s+\[[^\]]*\]\s+([0-9.eE+-]+)/.exec(blk)![1]), r.id).toBe(r.k_Y);
      expect(Number(/\bY\s+([0-9.eE+-]+);/.exec(blk)![1]), r.id).toBe(r.Y);
      expect(r.t.length).toBe(r.X.length);
    }
    const ex = buildRoomsExample(rec)!;
    expect(ex).not.toBeNull();
    expect(ex.winner).toBe(fasterRoom(rec));
    const h = draw();
    expect(h).toContain("stored result of case");
    expect(h).toContain("data-two-rooms-table");
    expect(h).not.toContain("data-example-unrecorded");
  });
  it("is stated as unrecorded, in one paragraph, when the recording is absent", () => {
    const h = draw(null);
    expect(h).toContain("data-example-unrecorded");
    expect(h).toContain("The recording of that run is absent");
    expect(h).not.toContain("stored result of case");
    expect(h).not.toContain("data-two-rooms-table");
    expect(h).not.toContain('data-quiz-question="decide"');
  });
  it("every statement is built from the recording; the winner is the ordering of its times", () => {
    for (const bFaster of [true, false]) {
      const rec = fixture({ bFaster });
      const ex = buildRoomsExample(rec)!;
      const times = decisionTimes(rec);
      expect(times.A).toBe(timeToReach(rec.rooms[0].t, rec.rooms[0].X, rec.target));
      expect(fasterRoom(rec)).toBe(bFaster ? 1 : 0);
      expect(ex.winner).toBe(fasterRoom(rec));
      expect(ex.rows[0].time).toBe(times.A);
      expect(ex.rows[1].time).toBe(times.B);
      const win = rec.rooms[ex.winner], lose = rec.rooms[ex.winner === 0 ? 1 : 0];
      expect(ex.facts.rate).toBe(win.kpis.R_constant > lose.kpis.R_constant);
      expect(ex.facts.floor).toBe(win.kpis.X_equilibrium < lose.kpis.X_equilibrium);
      expect(ex.sentences[0]).toContain(`${win.label} reaches X = 0.08 kg/kg first`);
      expect(ex.sentences[1]).toContain(ex.facts.rate ? "the higher constant rate" : "the lower constant rate");
      expect(ex.sentences[1]).toContain(ex.facts.floor ? "the lower equilibrium moisture content" : "the higher equilibrium moisture content");
      expect(ex.sentences[2]).toContain("above both equilibrium moisture contents");
    }
  });
  it("says when the target lies at or below the loser's equilibrium moisture content", () => {
    const rec = fixture({ bFaster: false });   // room A wins; room B's X_eq is 0.02
    const ex = buildRoomsExample({ ...rec, target: 0.045 })!;
    expect(ex.sentences[2]).toContain("above both");
    const low = buildRoomsExample({ ...rec, target: 0.05, rooms: [rec.rooms[0],
      { ...rec.rooms[1], kpis: { ...rec.rooms[1].kpis, X_equilibrium: 0.06 } }] })!;
    expect(low.sentences[2]).toContain("no drying time brings the tray there in that gas");
  });
  it("is null when neither room reaches the target", () => {
    const rec = fixture();
    expect(buildRoomsExample({ ...rec, target: 0.001 })).toBeNull();
    expect(fasterRoom({ ...rec, target: 0.001 })).toBe(2);
  });
  it("draws with its stored mark, its table and its sentences once recorded", () => {
    const rec = fixture();
    const h = draw(rec);
    const two = h.slice(h.indexOf('data-example="2"'), h.indexOf('data-handbook-section="witness"'));
    expect(two).toContain("stored result of case");
    expect(two).toContain(rec.engineCommit);
    expect(two).toContain("data-two-rooms-table");
    for (const t of buildRoomsExample(rec)!.sentences) expect(two, t).toContain(t);
    expect(two).not.toContain("data-example-unrecorded");
  });
});

describe("registry", () => {
  it("is a live tool of the Drying family, on psychro's shelf, with its theory label", () => {
    //  The entry's label, blurb, level and the family step's label are the architect's to change
    //  at integration (the builders do not edit registry.ts); what is held here does not move.
    const t = METHOD_TOOLS.find((m) => m.id === "equilibrium-moisture")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe("sec:drying-two-rooms");
    expect(t.origins).toEqual(["engine", "page", "assumption"]);
    expect(t.discipline).toBe(METHOD_TOOLS.find((m) => m.id === "psychro")!.discipline);
    expect(familyOf("equilibrium-moisture")?.id).toBe(familyOf("psychro")?.id);
  });
});
