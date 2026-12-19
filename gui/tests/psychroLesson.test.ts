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
  Psychrometrics, the handbook chapter (C535 pilot,
  docs/design/c535-handbook-chapter.md).  Prose is the part of a page that rots
  with nothing failing, so the chapter is held as data and asserted section by
  section, and the page is rendered and read.

  The defects each group would have caught:
    * a section that states a relation the engine does not run (every
      PSYCHRO_CITES fragment must still be inside the engine function);
    * the page waiting for an answer again, or the chart leaving the head of
      the chapter (the pilot's point: nothing is locked, the figure first);
    * coaching chrome coming back (a lead box, anchor tags, numbered steps,
      second-person prose);
    * a link written to the old page's headings opening nothing.

  Two groups are about HONESTY and are the ones to keep if anything is ever
  trimmed: the chart is drawn at ONE total pressure, and the wet-bulb and
  adiabatic-saturation temperatures are two quantities that air and water
  happen to bring together.
\*---------------------------------------------------------------------------*/

import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { describe, expect, it, vi } from "vitest";

import { CATALOGUE } from "../src/case/catalogue.js";
import { psychroSpec } from "../src/case/methodFeeds.js";
import { aliasesOf, chapterSlug } from "../src/ui/methods/chapters.js";
import { buildChartExample, loadChartDecision } from "../src/ui/methods/chartDecision.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import {
  EXAMPLE_P, PsychroTool, handHumidity, partialPressure, recordMolarMass, richerState,
} from "../src/ui/methods/PsychroTool.js";
import {
  EXAMPLE_STATES, PSYCHRO_CITES, PSYCHRO_LIMITS, PSYCHRO_OPENING, PSYCHRO_QUIZ, PSYCHRO_STEPS,
} from "../src/ui/methods/psychroLesson.js";
import { METHOD_FAMILIES, METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { breaks, headingsOf } from "./chapterOrderKit.js";
import { resolveCite } from "./support/engineCite.js";

// The Plotly kit never draws under node; mock it at its one seam (as the other tool tests do).
vi.mock("../src/ui/plotting/plotly.js", () => ({
  Plot: () => null,
  PLOT_COLORS: {
    background: "#1f1f1f", grid: "#3b3b3b", axis: "#828282", text: "#c9c9c9",
    accent: "#26c6da", accent2: "#80deea", warm: "#ffb74d", warm2: "#ff8a65",
    series: ["#26c6da", "#ffb74d"],
  },
  PLOT_CONFIG: {},
  darkLayout: { font: {}, xaxis: {}, yaxis: {}, legend: {} },
}));

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PSY = readFileSync(
  new URL("../src/ui/methods/PsychroTool.tsx", import.meta.url), "utf-8");
const prose = (s: string): string => s.replace(/\s+/g, " ");
const step = (n: number) => PSYCHRO_STEPS.find((s) => s.n === n)!;

/** The chapter's table of contents: the sections, in order, named by their quantity. */
const SECTIONS = [
  "The psychrometric chart", "Humidity ratio", "Saturation and relative humidity", "Dew point of humid air",
  "Adiabatic saturation temperature", "Wet-bulb temperature", "Enthalpy of humid gas",
  "Processes on the chart", "Effect of total pressure", "Other gas-vapour systems",
] as const;

describe("the chapter as data: one section per quantity", () => {
  it("has ten sections, numbered without a gap and titled by the quantity", () => {
    expect(PSYCHRO_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(PSYCHRO_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    for (const s of PSYCHRO_STEPS) expect(s.body.length, `section ${s.n} has no body`).toBeGreaterThan(0);
  });

  it("opens on a summary: what psychrometry is, what fixes a state, the chart, the relation, the default system", () => {
    const o = prose(PSYCHRO_OPENING);
    expect(o).toContain("Psychrometry is the determination of the properties");
    expect(o).toContain("fixed by two independent properties");
    expect(o).toContain("at one total pressure");
    expect(o).toContain("Y = (M_v/M_c)\\,p_v/(P - p_v)");
    expect(o).toContain("the default is air and water at 101 325 Pa");
    expect(EXAMPLE_P).toBe(101325);
  });

  it("is written as a handbook: no coaching, no promise of minutes, no second person", () => {
    const all = [PSYCHRO_OPENING,
      ...PSYCHRO_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", ...(s.where ?? []).map((w) => w.means)]),
      ...PSYCHRO_LIMITS.flatMap((l) => [l.title, l.body]),
      ...PSYCHRO_QUIZ.flatMap((q) => [q.q, q.feedback, q.hint ?? "", ...q.options])].join("\n");
    for (const re of [/\byou\b/i, /\byour\b/i, /in ten minutes/i, /by the end of/i, /misconception/i,
      /\bpredict/i, /\bthe lesson\b/i, /\bstep \d/i, /\btrap\b/i, /\bceiling\b/i])
      expect(all, String(re)).not.toMatch(re);
  });

  it("describes the chart the engine draws: pressure, both axes with units, four families", () => {
    const b = prose(step(1).body);
    expect(b).toContain("one total pressure");
    expect(b).toContain("Abscissa: the dry-bulb temperature");
    expect(b).toContain("in °C");
    expect(b).toContain("Ordinate: the humidity ratio");
    expect(b).toContain("in kg of vapour per kg of dry carrier gas");
    expect(b).toContain("four families of lines");
    for (const f of ["saturation curve", "constant relative humidity", "Adiabatic-saturation lines, dashed",
      "Wet-bulb lines, dotted"]) expect(b, f).toContain(f);
    expect(b).toContain("0.65 P");
  });

  it("defines the humidity ratio on the DRY gas and says why, with its validity", () => {
    const s = step(2);
    expect(prose(s.body)).toContain("mass of vapour carried by unit mass of dry carrier gas");
    expect(prose(s.body)).toContain("the carrier is conserved through a heater, a cooler, a dryer or a humidifier");
    expect(prose(s.body)).toContain("Validity: both species ideal gases");
    expect(prose(s.formula!)).toContain(String.raw`Y &= \frac{M_v}{M_c} \cdot \frac{p_v}{P - p_v}`);
    expect(prose(s.formula!)).toContain(String.raw`p_v &= \frac{Y\, P}{M_v / M_c + Y}`);
  });

  it("makes relative humidity a ratio of PRESSURES, and Y the variable of a balance", () => {
    const s = step(3);
    expect(prose(s.body)).toContain("a ratio of pressures, not of humidity ratios");
    expect(prose(s.formula!)).toContain(String.raw`\varphi &= \frac{p_v}{P_\mathrm{sat}(T)}`);
    expect(prose(s.note!)).toContain("although no vapour is removed");
    expect(prose(s.note!)).toContain("A mass balance is written in");
  });

  it("states the dew point as the engine finds it, with what it is NOT below freezing", () => {
    const b = prose(step(4).body);
    expect(b).toContain("constant total pressure and constant");
    expect(b).toContain("bisection between −60 °C and the dry-bulb temperature");
    expect(b).toContain("without a frost-point branch");
    expect(prose(step(4).formula!)).toContain(String.raw`P_\mathrm{sat}(T_\mathrm{dp}) = p_v`);
  });

  it("gives the adiabatic-saturation balance, the engine's humid heat and the textbook's, each named", () => {
    const s = step(5);
    const f = prose(s.formula!);
    expect(f).toContain(String.raw`c_s (T - T_\mathrm{as}) = \left( Y_\mathrm{sat}(T_\mathrm{as}) - Y \right) \lambda(T_\mathrm{as})`);
    expect(f).toContain(String.raw`\text{engine, state point:}\quad & c_s = c_\mathrm{p,carrier}(T_\mathrm{as}) + Y_\mathrm{sat}(T_\mathrm{as})\, c_\mathrm{p,vapour}(T_\mathrm{as})`);
    expect(f).toContain(String.raw`\text{textbook:}\quad & c_s = c_\mathrm{p,carrier} + Y\, c_\mathrm{p,vapour}`);
    expect(prose(s.body)).toContain("taken at the saturated end");
    // C633 F7: the old sentence presented the textbook form and the engine's as two alternatives; the textbook form is the energy balance itself and the engine's is biased high.
    expect(prose(s.body)).toContain("is the energy balance itself");
    expect(prose(s.body)).toContain("biased high");
    expect(prose(s.body)).toContain("not exactly on it");
  });

  it("keeps the wet bulb and adiabatic saturation apart, and calls their nearness for air-water a property of the pair", () => {
    //  THE HONESTY TEST.  The engine emits the two families SEPARATELY
    //  (`adiabatic:<Tas>` and `wetbulb:<Tas>`, the second scaled by Le^(2/3)).
    //  A page that let the reader take them for one quantity would describe a
    //  chart this tool does not draw, and would be wrong for every other pair.
    const s = step(6);
    expect(prose(s.body)).toContain("a balance of rates, not by an equilibrium");
    expect(prose(s.body)).toContain("only for \\(\\mathrm{Le} = 1\\)");
    expect(prose(s.body)).toContain("evaluated once, at the dry-bulb temperature and in the dry carrier");
    expect(prose(s.note!)).toContain("not a general result");
    expect(prose(s.note!)).toContain("draws the two families separately");
    const f = prose(s.formula!);
    expect(f).toContain(String.raw`\text{rate balance (textbook):}`);
    expect(f).toContain(String.raw`\frac{h_c}{k_Y} = c_s\, \mathrm{Le}^{2/3}`);
    expect(f).toContain(String.raw`\text{engine, state point:}\quad & \mathrm{Le}^{2/3}\, c_s (T - T_\mathrm{wb})`);
  });

  it("states the enthalpy with its datum, the engine's point heat capacities, and that the chart has no scale for it", () => {
    const s = step(7);
    expect(prose(s.body)).toContain("the carrier gas and the liquid condensable, both at 0 °C");
    expect(prose(s.body)).toContain("the textbook relation uses their mean values");
    expect(prose(s.body)).toContain("neither an enthalpy scale nor lines of constant");
    expect(prose(s.formula!)).toContain(String.raw`h = c_\mathrm{p,carrier}(T)\, t + Y \left[ \lambda_0 + c_\mathrm{p,vapour}(T)\, t \right]`);
  });

  it("gives the four processes as paths, and says the engine evaluates states, not processes", () => {
    const b = prose(step(8).body);
    expect(b).toContain("The engine's chart operation evaluates states");
    for (const path of ["Sensible heating and cooling", "Cooling below the dew point",
      "Adiabatic humidification", "Mixing of two streams"]) expect(b, path).toContain(path);
    expect(b).toContain("to the right on heating and to the left on cooling");
    expect(b).toContain("up an adiabatic-saturation line toward its anchor");
    expect(b).toContain("straight segment");
    expect(prose(step(8).note!)).toContain("lever rule");
    expect(prose(step(8).formula!)).toContain(String.raw`Y_m = \frac{G_1 Y_1 + G_2 Y_2}{G_1 + G_2}`);
  });

  it("says the chart is drawn at ONE pressure, and what reading it at another does", () => {
    //  THE OTHER HONESTY TEST.  P is in the definition of Y and on neither
    //  axis, so a chart read at the wrong pressure is wrong with nothing
    //  looking wrong.
    const b = prose(step(9).body);
    expect(b).toContain("appears on neither axis");
    expect(b).toContain("rises as \\(P\\) falls");
    expect(b).toContain("understates the humidity ratio");
    expect(b).toContain("The total pressure is a control of this chart");
  });

  it("every engine statement a section relies on is still inside the engine function", () => {
    expect(Object.keys(PSYCHRO_CITES).length).toBeGreaterThanOrEqual(10);
    for (const [name, c] of Object.entries(PSYCHRO_CITES))
      expect(() => resolveCite(REPO, c), name).not.toThrow();
  });

  it("keeps every limit, by id, each titled by a noun phrase", () => {
    const ids = PSYCHRO_LIMITS.map((l) => l.id);
    expect(ids).toEqual(["one-pressure", "curve-cut", "mixing-chord", "dry-basis-elsewhere", "ideal-gas",
      "pure-condensable", "wetbulb-needs-transport", "no-enthalpy-lines", "no-process-paths",
      "carrier-is-not-air"]);
    for (const l of PSYCHRO_LIMITS) expect(l.title, l.id).not.toMatch(/[.;]|\b(is|are)\b/);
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

describe("the page's own arithmetic is closed form and nothing more", () => {
  it("the hand calculation inverts the definition of Y and applies it again", () => {
    const P = 100000, ratio = 0.6, psat = 4000;
    const ysat = ratio * psat / (P - psat);
    expect(partialPressure(P, ratio, ysat)).toBeCloseTo(psat, 9);
    const full = handHumidity({ P, ratio, ysat, rhPct: 100 });
    expect(full.Y).toBeCloseTo(ysat, 12);
    const half = handHumidity({ P, ratio, ysat, rhPct: 50 });
    expect(half.pv).toBeCloseTo(2000, 9);
    expect(half.Y).toBeCloseTo(ratio * 2000 / (P - 2000), 12);
    expect(half.Y).toBeLessThan(0.5 * ysat);   // Y/Y_sat is below the relative humidity
  });
  it("the molar masses are read from the records the engine loads, a case-local file first", () => {
    const water = recordMolarMass("water", {}), air = recordMolarMass("air", {});
    expect(water).toBeGreaterThan(0);
    expect(air).toBeGreaterThan(0);
    const dat = (n: string): string => readFileSync(join(REPO, "data/standards/components", `${n}.dat`), "utf-8");
    expect(water).toBe(Number(/^MW\s+([0-9.]+);/m.exec(dat("water"))![1]));
    expect(air).toBe(Number(/^MW\s+([0-9.]+);/m.exec(dat("air"))![1]));
    expect(recordMolarMass("air", { "constant/components/air.dat": "name air;\nMW  30.5;\n" })).toBe(30.5);
    expect(recordMolarMass("no-such-component", {})).toBeNull();
  });
  it("each run of Example 1 starts its range at the state's dry bulb, so Y_sat_first is the saturation humidity there", () => {
    expect(PSY).toContain("TminK: st.TC + 273.15");
    expect(PSY).toContain('"Y_sat_first"');
    for (const st of EXAMPLE_STATES) {
      const spec = psychroSpec({ pair: ["air", "water"], catalogue: CATALOGUE, P: EXAMPLE_P,
        TminK: st.TC + 273.15, TmaxK: 373.15, gridN: 12, rhFrom: 50, rhTo: 50, rhStep: 50, wbStepC: 50, state: st });
      expect(spec.psychrometry!.TminC).toBeCloseTo(st.TC, 9);
      expect(spec.psychrometry!.state).toEqual(st);
    }
    const eng = readFileSync(join(REPO, "src/propertyOps/PsychrometricChart.cpp"), "utf-8");
    expect(eng).toContain('if (!diag_.count("Y_sat_first")) diag_["Y_sat_first"] = ys;');
  });
  it("which air holds more vapour is an ordering of two engine numbers; a tie is a tie", () => {
    expect(richerState(0.0133, 0.0072)).toBe(0);
    expect(richerState(0.0072, 0.0133)).toBe(1);
    expect(richerState(0.0100, 0.0102)).toBe(2);
    expect(richerState(null, 0.01)).toBeNull();
    expect(EXAMPLE_STATES).toEqual([{ TC: 30, RHpct: 50 }, { TC: 10, RHpct: 95 }]);
  });
});

describe("the page: a handbook chapter with the chart first and nothing locked", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null,
    createElement(OriginWordsProvider, { value: "words" },
      createElement(PsychroTool, { catalogue: [], componentFiles: {} }))));
  const heads = headingsOf(html);
  const at = (s: string): number => html.indexOf(s);

  it("is drawn by the one renderer, in its handbook form, with no gate and no lead", () => {
    expect(PSY).toContain('<LessonDocument tool="psychro"');
    expect(PSY).toMatch(/^\s+form: "handbook",/m);
    expect(PSY).toMatch(/quiz:\s*PSYCHRO_QUIZ\b/);
    for (const gone of ["usePredictionCommit", "gate(", "lead:", "PSYCHRO_PREDICTIONS", "data-waits-for-prediction",
      'kind: "predict"', "MethodSetupRail", "MCCABE_"]) expect(PSY, gone).not.toContain(gone);
    expect((PSY.match(/<PsychroPlot/g) ?? []).length, "the chart is drawn more than once").toBe(1);
    const doc = readFileSync(new URL("../src/ui/methods/lessonDocument.tsx", import.meta.url), "utf-8");
    expect(doc).toContain('overflowY: "auto"');
    expect(doc).toContain("maxWidth: 940");
  });

  it("draws the title, the opening and then the chart with its controls, with no commit", () => {
    expect(html).toContain(">Psychrometrics</h3>");
    expect(html).toContain("Psychrometry is the determination of the properties");
    for (const none of ["Commit my prediction", "data-waits-for-prediction", "This part draws once",
      "data-lesson-lead", "In ten minutes", "Short of time?", "data-lesson-anchor", "Predict first"])
      expect(html, none).not.toContain(none);
    // the chart block is the first section, directly after the opening and its one number
    expect(at("data-handbook-opening")).toBeLessThan(at("data-opening-number"));
    expect(at("data-opening-number")).toBeLessThan(at("data-chart-bench"));
    expect(html.indexOf("data-handbook-section=")).toBe(at('data-handbook-section="chart"'));
    expect(at("data-chart-bench")).toBeLessThan(at('data-handbook-section="humidity-ratio"'));
    // the caption states the pressure and both axes with their units; the controls are drawn
    expect(html).toContain("Total pressure:");
    expect(html).toContain("Abscissa: dry-bulb temperature, °C.");
    expect(html).toContain("Ordinate: humidity ratio Y, kg of vapour per kg of dry gas.");
    for (const c of ['data-testid="psychro-state-inputs"', 'data-testid="psychro-state-readout"',
      "carrier gas", "condensable", "T from (°C)", "RH % — from / to / step"]) expect(html, c).toContain(c);
    // in the DOM the chart precedes its controls (a narrow screen shows it first)
    expect(at("data-chart-caption")).toBeLessThan(at('data-testid="psychro-state-inputs"'));
  });

  it("lists in the state read-out what the engine reports, each with its unit", () => {
    const box = html.slice(at('data-testid="psychro-state-readout"'), at('data-testid="psychro-gloss"') + 400);
    for (const row of ["humidity ratio, Y", "kg/kg dry gas", "relative humidity, φ", "dew point", "wet-bulb temperature",
      "adiabatic-saturation temperature", "enthalpy, h", "kJ/kg dry gas", "°C"]) expect(box, row).toContain(row);
    expect(box).toContain('data-origin="engine"');
    expect(box).toContain("Enthalpy datum: carrier gas and liquid condensable at 0 °C.");
    for (const key of ["state_Y", "state_RH_pct", "state_dewPoint_C", "state_wetBulb_C", "state_adiabaticSat_C",
      "state_enthalpy_kJperKgDry"]) expect(PSY, key).toContain(`d["${key}"]`);
  });

  it("its index is the table of contents: the sections by quantity, then Problems, then Limits and sources", () => {
    expect(heads.filter((h) => h.level === 4).map((h) => h.title))
      .toEqual([...SECTIONS, "Problems", "Limits and sources"]);
    // a section's title is drawn once, as its h4; no step carries a number
    expect(heads.filter((h) => h.level === 5).some((h) => /^\d+ · /.test(h.title))).toBe(false);
    for (const t of SECTIONS) expect(heads.filter((h) => h.title === t), t).toHaveLength(1);
    // the chapter rules that bind any page: a title on every chapter, no two with one key, numbers ascending.
    // (R4, "at most two parts before the first numbered step", cannot hold on a chapter with no numbered step.)
    expect(breaks(heads).filter((r) => r !== "R4")).toEqual([]);
  });

  it("stands each worked example where its quantity is defined, headed Example", () => {
    const ex = heads.filter((h) => h.level === 5 && h.title.startsWith("Example")).map((h) => h.title);
    expect(ex).toEqual([
      "Example 1. Humidity ratio of two air states",
      "Example 2. Dew point of the state point",
      "Example 3. Wet bulb, adiabatic saturation and the Lewis number of the pair",
      "Example 4. Two intakes heated to one dryer temperature",
    ]);
    const within = (n: number, from: string, to: string): void => {
      const i = at(`data-example="${n}"`);
      expect(i, `Example ${n}`).toBeGreaterThan(at(`data-handbook-section="${from}"`));
      expect(i, `Example ${n}`).toBeLessThan(at(`data-handbook-section="${to}"`));
    };
    within(1, "saturation", "dew-point");
    within(2, "dew-point", "adiabatic-saturation");
    within(3, "wet-bulb", "enthalpy");
    within(4, "processes", "pressure");
    // Example 1 is the two airs: 30 °C at 50 % against 10 °C at 95 %, the engine's Y and the hand calculation
    const one = html.slice(at('data-example="1"'), at('data-example="2"'));
    for (const t of ["30 °C, 50 %", "10 °C, 95 %", "Y_sat(T), engine", "Y by hand, kg/kg", "Y, engine, kg/kg",
      "molar masses read from the component records"]) expect(one, t).toContain(t);
  });

  it("Example 4 is the recorded run, every sentence an ordering of its numbers", () => {
    const rec = loadChartDecision()!;
    const four = html.slice(at('data-example="4"'), at('data-handbook-section="pressure"'));
    expect(four).toContain("stored result of case");
    expect(four).toContain(rec.engineCommit);
    for (const t of buildChartExample(rec).sentences) expect(four, t).toContain(t);
    // the recording's day labels are not the example's words: the streams go by their ids
    for (const d of rec.days) expect(four).not.toContain(d.label);
  });

  it("puts the problems last, optional, pointing back to sections by name", () => {
    const p = at(">Problems</h4>");
    expect(p).toBeGreaterThan(at('data-handbook-section="systems"'));
    expect(p).toBeLessThan(at(">Limits and sources</h4>"));
    for (const q of PSYCHRO_QUIZ) {
      expect(at(`data-quiz-question="${q.id}"`), q.id).toBeGreaterThan(p);
      for (const n of q.steps) expect(PSYCHRO_STEPS.some((s) => s.n === n), `${q.id} -> ${n}`).toBe(true);
      expect(q.hint, q.id).toBeTruthy();
      expect(PSYCHRO_STEPS.some((s) => s.n === q.hintStep), q.id).toBe(true);
    }
    expect((html.match(/data-quiz-question=/g) ?? []).length).toBe(PSYCHRO_QUIZ.length);
  });

  it("marks where every number comes from, in the Drying family's words", () => {
    expect(html).toContain("computed now by Choupo");
    expect(html).toContain("stored result of case");
    for (const k of ["engine", "page", "reference", "assumption"]) expect(html, k).toMatch(new RegExp(`data-origin="[a-z ]*${k}`));
    const t = METHOD_TOOLS.find((m) => m.id === "psychro")!;
    expect(t.origins).toEqual(["engine", "page", "reference", "assumption"]);
  });

  it("keeps the alerts and the hand-off the instrument panel had", () => {
    //  The engine's own refusal, verbatim, and the pair guard.
    expect(PSY).toContain("Pick a humid-gas pair");
    expect(PSY).toContain("Solver advisory");
    expect(PSY).toContain("alerts={alerts}");
    expect(PSY).toContain("<HandOffFooter");
    expect(html).toContain("Pick a humid-gas pair");   // an empty catalogue has no pair: the guard speaks
  });

  it("every link written to the old page's headings opens a section of this one", () => {
    const keys = new Set(heads.map((h) => chapterSlug(h.title)));
    const mine = Object.entries(aliasesOf("psychro"));
    expect(mine.length).toBeGreaterThanOrEqual(5);
    for (const [old, key] of mine) {
      expect(keys.has(key), `${old} -> ${key}`).toBe(true);
      expect(keys.has(old), `${old} is a heading again: delete the alias`).toBe(false);
    }
    for (const title of ["Every point is a state of moist gas",
      "The saturation curve is the ceiling; relative humidity is the family under it",
      "Wet bulb is a balance, not another thermometer reading",
      "Four moves, and the common humid-gas processes are built from them",
      "One chart, one pressure", "Read the Lewis number of the pair on the chart"])
      expect(aliasesOf("psychro")[chapterSlug(title)], title).toBeDefined();
    // a link to the one-quiz page's check opens the problems
    expect(html).toContain('data-chapter-anchor="check-your-understanding"');
  });

  it("is registered as Psychrometrics, the gas-side chart chapter of the Drying family (C674: after the balances)", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "psychro")!;
    expect(t.label).toBe("Psychrometrics");
    expect(t.status).toBe("live");
    expect(t.theory).toBe("ch:drying");
    const fam = METHOD_FAMILIES.find((f) => f.id === "drying")!;
    expect(fam.steps.find((s) => s.tool === "psychro")!.label).toBe("Gas-side chart");
  });

  it("did not leak the neighbouring lesson into this one", () => {
    //  A whole-file replace once put the DISTILLATION lesson inside this
    //  tool, because both functions ended with the same lines.
    const mccabe = readFileSync(
      new URL("../src/ui/methods/McCabeTool.tsx", import.meta.url), "utf-8");
    expect(mccabe, "the psychrometric chapter leaked into McCabe-Thiele")
      .not.toContain("PSYCHRO_");
    expect(mccabe).toContain("MCCABE_");
  });
});

describe("the state point accepts 100 % relative humidity (C663 point 5)", () => {
  it("does not cap the state's RH field below 100 (typing 100 stayed 99 until 2026-12-12)", () => {
    expect(PSY).toMatch(/value=\{stRH\} min=\{1\} max=\{100\}/);
    expect(PSY).not.toMatch(/value=\{stRH\}[^>]*max=\{99\}/);
  });

  // The engine's own state block, run on a native build when one is present:
  // at phi = 100 % the dew point, the adiabatic-saturation and the wet-bulb
  // temperatures all equal the dry bulb (measured 2026-12-12: 30, 30, 30 for
  // air-water at 30 C, 101.325 kPa; nothing divides by 1 - phi).
  const bin = join(REPO, "build", "linux64Gcc", "choupoProps");
  it.skipIf(!existsSync(bin))("at 100 % the dew point, wet bulb and adiabatic saturation equal the dry bulb", () => {
    const dir = mkdtempSync(join(tmpdir(), "psy100-"));
    cpSync(join(REPO, "tutorials/props/heat/psychro02_air_water"), dir, { recursive: true });
    const dict = join(dir, "system/propsDict");
    writeFileSync(dict, readFileSync(dict, "utf-8").replace("RH 50;", "RH 100;"));
    const out = execFileSync(bin, [dir], { encoding: "utf-8", maxBuffer: 1 << 26 });
    const diag = JSON.parse(out.match(/"diagnostics": (\{[^}]*\})/)![1]!) as Record<string, number>;
    expect(diag["state_RH_pct"]).toBeCloseTo(100, 9);
    for (const k of ["state_dewPoint_C", "state_wetBulb_C", "state_adiabaticSat_C"])
      expect(Math.abs(diag[k]! - diag["state_T_C"]!), k).toBeLessThan(1e-6);
  });
});
