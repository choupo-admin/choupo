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
  The fixed-bed adsorption chapter (tool `breakthrough`), a handbook chapter
  with a live engine (docs/design/c535-handbook-chapter.md).  Every ARITHMETIC
  claim the page makes about its chapter case is RECOMPUTED here from the
  case's dictionaries and its golden KPIs -- never quoted -- and the constants
  the page's arithmetic uses are held to the case files, so a page that
  drifted from the engine it explains would fail rather than mislead.
\*---------------------------------------------------------------------------*/

import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

// The tool's module graph reaches the Plotly bundle (browser-only: it needs
// `self`) through the plotting kit.  Nothing here draws; mock the kit at its
// one seam so the tool's constants load under node.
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

import {
  BREAKTHROUGH_LIMITS, BREAKTHROUGH_OPENING, BREAKTHROUGH_QUIZ, BREAKTHROUGH_STEPS,
} from "../src/ui/methods/breakthroughLesson.js";
import {
  BREAKTHROUGH_WITNESS, CHAPTER_CASE,
} from "../src/ui/methods/BreakthroughTool.js";
import { chapterSlug } from "../src/ui/methods/chapters.js";

const SRC = readFileSync(
  new URL("../src/ui/methods/BreakthroughTool.tsx", import.meta.url), "utf-8");
const LESSON = readFileSync(
  new URL("../src/ui/methods/breakthroughLesson.ts", import.meta.url), "utf-8");
/** Comments are not the page. */
const code = (t: string): string =>
  t.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/[^\n]*/g, "$1 ");

/** The chapter case, read from the repository tree (the GUI bundle's case
 *  glob does not reach the `expected` golden). */
const CASE = "../../tutorials/batch/adsorber/batch13_breakthrough_co2/";
const FLOWSHEET = readFileSync(
  new URL(CASE + "system/flowsheetDict", import.meta.url), "utf-8");
const GOLDEN = readFileSync(new URL(CASE + "expected", import.meta.url), "utf-8");
const RECORD = readFileSync(new URL(
  CASE + "constant/parameters/adsorption/equilibria/zeolite13X/CO2.dat",
  import.meta.url), "utf-8");
const ADSORBENT = readFileSync(new URL(
  CASE + "constant/adsorbents/zeolite13X.dat", import.meta.url), "utf-8");
import { stripConceptMarks } from "../src/ui/methods/lessonTex.js";

const prose = (s: string): string => stripConceptMarks(s).replace(/\s+/g, " ");
const step = (n: number) => BREAKTHROUGH_STEPS.find((s) => s.n === n)!;

/** One golden KPI of the `bed` unit, by key. */
function kpi(key: string): number {
  const m = new RegExp(`^kpi\\s+bed\\s+${key}\\s+(\\S+)`, "m").exec(GOLDEN);
  if (m === null) throw new Error(`golden has no KPI ${key}`);
  return Number(m[1]);
}

/** One declared scalar of the case's `operation {}` block. */
function declared(key: string): number {
  const m = new RegExp(`^\\s+${key}\\s+(?:\\[[-0-9 ]+\\]\\s+)?([0-9.eE+-]+)`, "m")
    .exec(FLOWSHEET);
  if (m === null) throw new Error(`flowsheetDict declares no ${key}`);
  return Number(m[1]);
}

const R = 8.314462618;

// ---------------------------------------------------------------------------

describe("the chapter: one section per quantity, titled by it", () => {
  it("has ten sections, numbered without a gap, each titled by its quantity", () => {
    expect(BREAKTHROUGH_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(BREAKTHROUGH_STEPS.map((s) => s.title)).toEqual([
      "Breakthrough curve",
      "Bed balance and linear driving force",
      "Adsorption isotherm",
      "Stoichiometric front",
      "Favourable and unfavourable isotherms",
      "Mass-transfer zone",
      "Breakthrough time and bed utilisation",
      "Temperature and pressure",
      "Constant-velocity closure",
      "Transport coefficients",
    ]);
    //  A heading's key is the whole title (80 characters at most).
    for (const s of BREAKTHROUGH_STEPS) expect(chapterSlug(s.title).length).toBeLessThan(80);
  });

  it("is a handbook chapter: the form, the opening paragraph, no lead, no gate", () => {
    const c = code(SRC);
    expect(c).toContain('form: "handbook"');
    expect(c).toContain("question: BREAKTHROUGH_OPENING");
    expect(c).toContain("openingNumber:");
    expect(c).not.toMatch(/\blead:/);
    expect(c).not.toContain("data-waits-for-prediction");
    expect(c).not.toMatch(/kind: "predict"/);
    expect(c).not.toMatch(/anchor:/);
    //  One document, one renderer, the limits and the problems in it.
    expect((c.match(/const doc: LessonDoc = /g) ?? []).length).toBe(1);
    expect((c.match(/<LessonDocument /g) ?? []).length).toBe(1);
    expect(c).toContain("limits: BREAKTHROUGH_LIMITS");
    expect(c).toContain("quiz: BREAKTHROUGH_QUIZ");
    expect(c).toContain("steps: BREAKTHROUGH_STEPS");
  });

  it("the opening paragraph is the chapter's summary", () => {
    const o = prose(BREAKTHROUGH_OPENING);
    for (const w of ["breakthrough curve", "stoichiometric time", "mass-transfer zone",
      "breakthrough time", "length of unused bed", "zeolite 13X", "0.15"])
      expect(o, `the opening lost "${w}"`).toContain(w);
    expect(declared("u")).toBeGreaterThan(0);
    //  the feed mole fraction it states is the case's
    expect(FLOWSHEET).toMatch(/feed\s*\{\s*molarComposition\s*\{\s*CO2\s+0\.15;/);
  });

  it("the figure and its controls stand before the text of the first section", () => {
    const c = code(SRC);
    expect(c).toContain("pieces: [bench(figure), { kind: \"step\", n: 1 }, ...(bedFronts ? [bench(bedFronts)] : []), bench(exampleTimes)]");
    expect(c).toContain("<TrajectoryPlot");
    //  every section is placed, in order
    const order = ["bench(figure)", "section(\"bed-balance\", 2", "section(\"isotherm\", 3",
      "section(\"stoichiometric-front\", 4", "section(\"isotherm-shape\", 5",
      "section(\"mass-transfer-zone\", 6", "section(\"bed-utilisation\", 7",
      "section(\"temperature-pressure\", 8", "section(\"constant-velocity\", 9",
      "section(\"transport-coefficients\", 10"];
    let at = -1;
    for (const o of order) {
      const i = c.indexOf(o);
      expect(i, `${o} is not placed, or out of order`).toBeGreaterThan(at);
      at = i;
    }
  });

  it("carries eight worked examples, each under an engine mark and a page mark", () => {
    const c = code(SRC);
    const ns = [...c.matchAll(/<Example n=\{(\d+)\} title="([^"]+)"/g)];
    expect(ns.map((m) => Number(m[1]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const m of ns) {
      const key = chapterSlug(`Example ${m[1]}. ${m[2]}`);
      expect(key.length, `the title of Example ${m[1]} is cut in its key`).toBeLessThan(80);
    }
    //  each example opens with the live engine mark, then the arithmetic written out
    expect((c.match(/\{liveMark\(\)\}\s*<OriginMark of="page" arithmetic=/g) ?? []).length)
      .toBe(10);                                  // eight examples, the summary and the figure of the bed
  });

  it("speaks in a handbook's voice: no coaching, no second person, no classroom", () => {
    const text = code(LESSON) + code(SRC).replace(/"classroom"/g, "");
    for (const rx of [/\byou(r)?\b/i, /in ten minutes/i, /by the end of/i, /misconception/i,
      /\bpredict(ion)?\b/i, /\bClassroom\b/, /\bclassroom run\b/i])
      expect(text, `found ${rx}`).not.toMatch(rx);
    //  the case is named by its bundled identifier, never with a tutorials/ prefix
    expect(code(SRC)).not.toContain("tutorials/");
    expect(BREAKTHROUGH_WITNESS).toBe("batch/adsorber/batch13_breakthrough_co2");
  });
});

describe("each relation as the engine evaluates it", () => {
  it("the breakthrough levels are the engine's three fixed ones", () => {
    const s = step(1);
    expect(s.formula).toContain("X(t_b) = 0.05");
    expect(s.formula).toContain("X(t_e) = 0.95");
    expect(prose(s.body)).toContain("t_breakthrough_5pct");
    expect(prose(s.body)).toContain("not inputs of a case");
    //  the engine's source: three fixed crossings, and the KPI keys
    const cpp = readFileSync(new URL(
      "../../src/unitOperations/batch/FixedBedAdsorber.cpp", import.meta.url), "utf-8");
    expect(cpp).toContain("cross(0.05, tCross5_[a]);");
    expect(cpp).toContain("cross(0.50, tCross50_[a]);");
    expect(cpp).toContain("cross(0.95, tCross95_[a]);");
    expect(cpp).toContain('k["t_breakthrough_5pct_" + nm]');
  });

  it("prints the two equations the unit integrates, and the textbook form beside them", () => {
    const s = step(2);
    expect(s.formula).toContain(String.raw`\rho_b \frac{\partial q_i}{\partial t}`);
    expect(s.formula).toContain(String.raw`D_\mathrm{ax} \frac{\partial^2 c_i}{\partial z^2}`);
    expect(s.formula).toContain(String.raw`\frac{\partial q_i}{\partial t} &= k_{\mathrm{LDF},i} \left( q^*_i - q_i \right)`);
    expect(prose(s.body)).toContain("linear driving force");
    expect(prose(s.body)).toContain("Danckwerts");
    expect(s.derivation![0]!.eq).toContain(String.raw`\frac{1-\varepsilon}{\varepsilon}\, \rho_p`);
    //  the interstitial coefficient the engine publishes is Dax/eps, and Pe is uL/Dax
    expect(kpi("D_axial_interstitial")).toBeCloseTo(declared("Dax") / declared("eps"), 12);
    expect(kpi("Pe")).toBeCloseTo(declared("u") * declared("L") / declared("Dax"), 9);
    //  the scheme is in Limits
    const num = prose(BREAKTHROUGH_LIMITS.find((l) => l.id === "numerics")!.body);
    expect(num).toContain("first-order upwind");
    expect(num).toContain("van Leer");
  });

  it("prints the isotherm the engine uses: competitive Langmuir, van't Hoff, declared basis", () => {
    const s = step(3);
    expect(s.formula).toContain(String.raw`q^*_i &= \frac{q_{\mathrm{max},i}\, b_i(T)\, p_i}{1 + \sum_j b_j(T)\, p_j}`);
    expect(s.formula).toContain(String.raw`b(T) &= b(T_\mathrm{ref}) \exp\!\left[ -\frac{\Delta H_\mathrm{ads}}{R} \left( \frac{1}{T} - \frac{1}{T_\mathrm{ref}} \right) \right]`);
    //  the record's numbers the section states
    expect(Number(/q_max\s+([0-9.]+)/.exec(RECORD)![1])).toBe(5);
    expect(Number(/b_298\s+([0-9.]+)/.exec(RECORD)![1])).toBe(9);
    const dH = Number(/dH_ads\s+(-?[0-9.eE+-]+)/.exec(RECORD)![1]);
    expect(dH).toBe(-45000);
    expect(RECORD).toContain("partialPressureBar");
    expect(prose(s.body)).toContain("5 mol/kg");
    expect(prose(s.body)).toContain("9 per bar at 298 K");
    expect(prose(s.body)).toContain("−45 kJ/mol");
    const b = s.where!.find((w) => w.sym === "b_i")!;
    expect(prose(b.means)).toContain("pressureBasis");
    expect(b.unit).not.toBe("1/Pa");
    expect(s.where!.find((w) => w.sym === "b")!.unit).not.toBe("1/Pa");
    //  the two isotherm models the section names are the two the engine registers
    const iso = readFileSync(new URL(
      "../../src/thermo/adsorbent/IsothermModel.cpp", import.meta.url), "utf-8");
    expect([...iso.matchAll(/registerType\("([a-zA-Z]+)"/g)].map((m) => m[1]).sort())
      .toEqual(["henry", "langmuir"]);
    expect(prose(s.body)).toContain("are henry, which is linear, and langmuir");
  });

  it("the stoichiometric front: R_f, u_sh, t_st and the integral, against the golden", () => {
    const s = step(4);
    expect(s.formula).toContain(String.raw`R_f &= \varepsilon + \rho_b \frac{q^*(c_\mathrm{in})}{c_\mathrm{in}}`);
    expect(s.formula).toContain(String.raw`u_\mathrm{sh} &= \frac{u}{R_f}`);
    expect(s.formula).toContain(String.raw`t_\mathrm{st} &= \frac{L}{u}\, R_f`);
    expect(s.formula).toContain(String.raw`\int_0^\infty \left( 1 - \frac{c_\mathrm{out}}{c_\mathrm{in}} \right) \mathrm{d}t &= t_\mathrm{st}`);
    const Rf = kpi("retention_factor_CO2");
    const tst = kpi("t_stoichiometric_CO2");
    expect((declared("L") / declared("u")) * Rf).toBeCloseTo(tst, 6);
    //  the integral the engine publishes equals t_st once the bed is exhausted
    expect(Math.abs(kpi("integral_anchor_CO2") - tst) / tst).toBeLessThan(1e-6);
    //  the retention factor recomputed from the page's own constants (Example 3 backwards)
    const cIn = CHAPTER_CASE.yFeed * declared("P") * 1e5 / (R * declared("T"));
    const qStar = CHAPTER_CASE.qMax * 9 * 0.15 / (1 + 9 * 0.15);
    expect(CHAPTER_CASE.eps + CHAPTER_CASE.rhoBulk * qStar / cIn).toBeCloseTo(Rf, 3);
    //  and the bed, exhausted, holds that loading
    expect(kpi("qbar_CO2_final")).toBeCloseTo(qStar, 6);
    //  t_50 is not t_st: the curve is not symmetric
    expect(kpi("t_50_CO2")).toBeLessThan(tst);
    expect(prose(s.body)).toContain("only for a curve symmetric about its middle");
  });

  it("names both directions of the isotherm's effect on the front", () => {
    const s = step(5);
    expect(prose(s.body)).toContain("favourable isotherm");
    expect(prose(s.body)).toContain("constant pattern");
    expect(prose(s.body)).toContain("unfavourable isotherm");
    expect(prose(s.body)).toContain("proportionate pattern");
    expect(prose(s.body)).toContain("The engine uses none of these wave relations");
    expect(s.formula).toContain(String.raw`\dfrac{\mathrm{d}q^*}{\mathrm{d}c}`);
  });

  it("the constant-pattern closed form of the zone is the integral of its own rate equation", () => {
    //  k (1-r) (t2 - t1) = r ln(X2/X1) + ln((1-X1)/(1-X2)), checked by quadrature of
    //  dX/dt = k (1-r) X (1-X) / (r + (1-r) X) between the 0.05 and 0.95 levels.
    const s = step(6);
    expect(s.formula).toContain(String.raw`k_\mathrm{LDF}\,(1-r)\,(t_2 - t_1) &= r \ln\frac{X_2}{X_1} + \ln\frac{1-X_1}{1-X_2}`);
    const k = CHAPTER_CASE.kLdf;
    const r = 1 / (1 + 9 * 0.15);
    const n = 200000;
    let t = 0;
    for (let i = 0; i < n; i++) {
      const X = 0.05 + (i + 0.5) * 0.9 / n;
      t += (r + (1 - r) * X) / (k * (1 - r) * X * (1 - X)) * 0.9 / n;
    }
    const closed = (1 + r) * Math.log(19) / (k * (1 - r));
    expect(t).toBeCloseTo(closed, 4);
    expect(prose(s.derivation![3]!.step)).toContain("(1+r)\\ln 19 / [k_\\mathrm{LDF}\\,(1-r)]");
    //  the engine's zone is wider than this limit: dispersion and the mesh are in it
    expect(kpi("t_breakthrough_95pct_CO2") - kpi("t_breakthrough_5pct_CO2"))
      .toBeGreaterThan(closed);
    expect(prose(s.body)).toContain("The engine evaluates no closed form of the zone");
  });

  it("the length of unused bed and the utilisation, recomputed from the golden", () => {
    const s = step(7);
    expect(s.formula).toContain(String.raw`\mathrm{LUB} &= L \left( 1 - \frac{t_b}{t_\mathrm{st}} \right)`);
    expect(s.formula).toContain(String.raw`\eta &= \frac{t_u}{t_\mathrm{st}} \approx \frac{t_b}{t_\mathrm{st}}`);
    const tb = kpi("t_breakthrough_5pct_CO2");
    const tst = kpi("t_stoichiometric_CO2");
    const L = declared("L");
    //  the problem that types these numbers is held to them
    const q = BREAKTHROUGH_QUIZ.find((x) => x.id === "unused-length")!;
    expect(Math.round(tb)).toBe(2934);
    expect(Math.round(tst)).toBe(3041);
    expect(L).toBe(0.5);
    const lub = L * (1 - tb / tst);
    expect(lub).toBeGreaterThan(0.0170);
    expect(lub).toBeLessThan(0.0180);
    expect((1 - tb / tst) * 100).toBeCloseTo(3.50, 1);
    for (const w of ["0.5 m", "3041 s", "2934 s"]) expect(q.q).toContain(w);
    expect(q.options[q.correct]).toBe("About 1.75 cm, 3.5 % of the bed");
  });

  it("gets the sign of the temperature and pressure effects right", () => {
    const s = step(8);
    expect(prose(s.body)).toContain("the front arrives sooner");
    expect(prose(s.body)).toContain("the retention factor and the stoichiometric time fall");
    expect(prose(s.body)).toContain("the loading step ends at \\(t_b\\) at the latest");
    //  Langmuir: q*/c_in falls as P rises at fixed composition
    const ratio = (P: number): number => (5 * 9 * 0.15 * P / (1 + 9 * 0.15 * P)) / P;
    expect(ratio(2)).toBeLessThan(ratio(1));
  });

  it("states the price of the constant-velocity closure with the engine's own KPIs", () => {
    const s = step(9);
    expect(prose(s.body)).toContain("carrier_fabricated_mol");
    expect(prose(s.body)).toContain("carrierMakeUp");
    //  the page's arithmetic of Example 8 equals the engine's number on the golden
    const n = CHAPTER_CASE.rhoBulk * CHAPTER_CASE.area * declared("L") * kpi("qbar_CO2_final");
    expect(n).toBeCloseTo(kpi("carrier_fabricated_mol"), 6);
    expect(Math.abs(kpi("mass_closure_CO2"))).toBeLessThan(1e-12);
  });
});

describe("the constants of the page's arithmetic are the case's own", () => {
  it("each one equals what the chapter case declares", () => {
    expect(CHAPTER_CASE.eps).toBe(declared("eps"));
    expect(CHAPTER_CASE.area).toBe(declared("area"));
    expect(CHAPTER_CASE.Dax).toBe(declared("Dax"));
    expect(CHAPTER_CASE.rhoBulk).toBe(Number(/rho_bulk\s+([0-9.]+)/.exec(ADSORBENT)![1]));
    expect(CHAPTER_CASE.qMax).toBe(Number(/q_max\s+([0-9.]+)/.exec(RECORD)![1]));
    expect(CHAPTER_CASE.yFeed)
      .toBe(Number(/feed\s*\{\s*molarComposition\s*\{\s*CO2\s+([0-9.]+);/.exec(FLOWSHEET)![1]));
    expect(CHAPTER_CASE.kLdf)
      .toBe(Number(/CO2\s+\[0 0 -1 0 0\]\s+([0-9.]+);/.exec(FLOWSHEET)![1]));
    //  The case is isothermal and declares one LDF coefficient, on CO2 alone.
    expect(FLOWSHEET).not.toContain("energyBalance");
    const ks = FLOWSHEET.slice(FLOWSHEET.indexOf("kLDF")).match(/\[0 0 -1 0 0\]/g) ?? [];
    expect(ks).toHaveLength(1);
  });
});

describe("limits: every one kept, titled by a noun phrase, its arithmetic recomputed", () => {
  it("keeps every limit id, and no title is a sentence", () => {
    const ids = BREAKTHROUGH_LIMITS.map((l) => l.id);
    expect(ids).toEqual(["numerics", "isothermal-witness", "constant-velocity",
      "single-adsorbate", "one-dimension", "mesh", "one-loading-step"]);
    for (const l of BREAKTHROUGH_LIMITS) {
      expect(l.title, `${l.id}: a title ends like a sentence`).not.toMatch(/[.!?]$/);
      expect(l.title, `${l.id}: a title holds a verb phrase`).not.toMatch(/\b(is|are|can|you)\b/);
    }
  });

  it("says the heat is absent from this run, not from the engine", () => {
    const l = BREAKTHROUGH_LIMITS.find((x) => x.id === "isothermal-witness")!;
    expect(prose(l.body)).toContain("The engine does carry adiabatic and wall-cooled beds");
    expect(prose(l.body)).toContain("declaration");
    expect(declared("T")).toBe(298);
  });

  it("carries the constant-velocity price the engine itself announces", () => {
    const l = BREAKTHROUGH_LIMITS.find((x) => x.id === "constant-velocity")!;
    expect(kpi("carrier_fabricated_mol")).toBeCloseTo(9.19, 2);
    expect(kpi("carrier_makeup_rel")).toBeCloseTo(0.108, 3);
    expect(prose(l.body)).toContain("9.19 mol");
    expect(prose(l.body)).toContain("carrier_makeup_rel ≈ 0.108");
    expect(prose(l.body)).toContain("closes at machine level");
  });

  it("does not claim competition is absent from the engine, only from the plot", () => {
    const l = BREAKTHROUGH_LIMITS.find((x) => x.id === "single-adsorbate")!;
    expect(prose(l.body)).toContain("competitive extended Langmuir");
    expect(prose(l.body)).toContain("no fixed-bed tutorial runs two adsorbing species");
  });

  it("the mesh arithmetic is right, and recomputed from the case", () => {
    const u = declared("u"), L = declared("L"), n = declared("nCells");
    const dax = declared("Dax");
    const dNum = (u * (L / n)) / 2;
    expect(dNum).toBeCloseTo(1.25e-4, 10);
    expect(dNum).toBeGreaterThan(dax);
    const l = BREAKTHROUGH_LIMITS.find((x) => x.id === "mesh")!;
    expect(prose(l.body)).toContain("u·Δz/2");
    expect(prose(l.body)).toContain("1.25e-4 m²/s");
    expect(prose(l.body)).toContain("1e-4 m²/s");
    expect(prose(l.body)).toContain("at least as much spreading as the physics");
    //  the 5-95 % width it quotes for the default scheme is the golden's
    expect(kpi("t_breakthrough_95pct_CO2") - kpi("t_breakthrough_5pct_CO2")).toBeCloseTo(231.5, 1);
    expect(prose(l.body)).toContain("231.5 s");
  });

  it("the transit time names the superficial velocity it is measured on", () => {
    const note = prose(BREAKTHROUGH_LIMITS.find((l) => l.id === "numerics")!.body);
    expect(note).toContain("superficial");
    expect(note).toContain("u/ε");
    expect(note).toContain("4 s");
    expect(note).not.toMatch(/\bstep \d/);
  });

  it("names channelling and the radial profile, and the clean start", () => {
    const d = BREAKTHROUGH_LIMITS.find((x) => x.id === "one-dimension")!;
    expect(prose(d.body)).toContain("channels gas past whole regions");
    expect(prose(d.body)).toContain("radial velocity and temperature profiles");
    const c = BREAKTHROUGH_LIMITS.find((x) => x.id === "one-loading-step")!;
    expect(prose(c.body)).toContain("usable swing is smaller than q*");
    expect(prose(c.body)).toContain("shorter than the one drawn from a clean bed");
  });
});

describe("what the page keeps of the engine's own words", () => {
  it("keeps the engine's refusal verbatim, in one place", () => {
    expect(SRC).toContain("its message, verbatim");
    expect(SRC).toContain("{err}");
    expect((SRC.match(/its message, verbatim/g) ?? []).length).toBe(1);
    expect((SRC.match(/alerts=\{alerts\}/g) ?? []).length).toBe(1);
  });

  it("keeps the normalisation provenance and the KPI glossary", () => {
    expect(SRC).toContain("{view.norm.caption}");
    expect(SRC).toContain("retention_factor R_f: the front arrives R_f times later than the superficial");
    expect(SRC).toContain("R_f/ε carrier hold-up times");
    expect(SRC).toContain("c_out/c_in final: the late plateau");
  });

  it("the problems keep their ids and point at sections the chapter has", () => {
    expect(BREAKTHROUGH_QUIZ.map((q) => q.id)).toEqual(
      ["history", "zone-speed", "s-curve", "partly-used", "unused-length", "sharpening"]);
    for (const q of BREAKTHROUGH_QUIZ) {
      for (const n of q.steps) expect(step(n), `${q.id} names step ${n}`).toBeTruthy();
      expect(q.feedback).not.toMatch(/\(step \d\)/);
    }
  });
});

describe("R_f is the RETENTION factor, everywhere (audited 2026-08-31)", () => {
  //  The engine, the KPI key (`retention_factor_<i>`), the table header and
  //  this page all say RETENTION; three OTHER lesson modules that only
  //  reference the quantity once said RETARDATION.  The pin reaches across
  //  files: R_f is this page's quantity, and the others borrow the name.
  it("the gloss uses the engine's own word and its KPI key", () => {
    const g = prose(step(4).where!.find((w) => w.sym === "R_f")!.means);
    expect(g).toContain("retention factor");
    expect(g).toContain("retention_factor_");
    expect(g).not.toMatch(/RETARDATION/i);
  });

  it("no lesson module anywhere calls it a retardation factor", () => {
    const dir = new URL("../src/ui/methods/", import.meta.url);
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
    const offenders = files.filter((f) =>
      /retardation/i.test(readFileSync(new URL(f, dir), "utf-8")));
    expect(offenders, "the vocabulary drifted again").toEqual([]);
  });
});
