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

/*---------------------------------------------------------------------------*\
  Temperature, the handbook chapter (C535 rollout, step 6).  The groups:
    * the table of contents and the form (handbook, figure first, nothing
      locked, no coaching chrome, no second person);
    * the engine's statements the section "Temperature in the engine" makes
      (every TEMPERATURE_CITES fragment must still be in its file);
    * the closed forms the examples print, recomputed here independently
      (contact, Callendar-Van Dusen, Wien);
    * the claims kept inside what the evidence supports (T and T90 given as
      an order of magnitude, the one uncertainty marked as assumed, the engine
      running nothing).
  Defects they would have caught: a section that states an engine relation the
  code no longer holds; a worked number that drifts from its closed form; the
  coaching frame of the old page coming back.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { texParses } from "../src/ui/methods/lessonTex.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import {
  CHAIN, C2_UM_K, CP_WATER, DEFAULT_CONTACT, INSTRUMENTS, REPORT_ITEMS,
  T_HOT_C, T_HOT_K, T_SILVER_K, T_SUBJECT_K, WhatIsTemperatureTool,
  contactAt, contactCapacities, contactFinal, emissivityBand_K, emissivitySensitivity,
  pt100Resistance, pt100Slope, pt100Temperature,
} from "../src/ui/methods/WhatIsTemperatureTool.js";
import {
  TEMPERATURE_CITES, TEMPERATURE_LIMITS, TEMPERATURE_OPENING, WHAT_IS_TEMPERATURE_QUIZ, WHAT_IS_TEMPERATURE_STEPS,
} from "../src/ui/methods/whatIsTemperatureLesson.js";
import { breaks, headingsOf } from "./chapterOrderKit.js";
import { resolveCite } from "./support/engineCite.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SRC = readFileSync(new URL("../src/ui/methods/WhatIsTemperatureTool.tsx", import.meta.url), "utf-8");
const LESSON = readFileSync(new URL("../src/ui/methods/whatIsTemperatureLesson.ts", import.meta.url), "utf-8");
const prose = (s: string): string => s.replace(/\s+/g, " ");
const step = (n: number) => WHAT_IS_TEMPERATURE_STEPS.find((s) => s.n === n)!;

/** The chapter's table of contents: the sections, in order, named by their quantity. */
const SECTIONS = [
  "Thermal contact and equilibrium", "Thermodynamic definition", "Units and scales",
  "Temperature in the engine", "Measurand and signal", "Reading and uncertainty",
  "The measurement chain", "Radiation thermometry", "Traceability",
];

describe("the registry entry", () => {
  it("is live and of the notes kind", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "what-is-temperature");
    expect(e, "the tool left the registry").toBeTruthy();
    expect(e!.kind).toBe("notes");
    expect(e!.status).toBe("live");
    expect(e!.origins).toEqual(["page", "reference", "assumption"]);
  });
});

describe("the chapter as data", () => {
  it("has the nine sections, numbered in order, each with prose", () => {
    expect(WHAT_IS_TEMPERATURE_STEPS.map((s) => s.title)).toEqual(SECTIONS);
    expect(WHAT_IS_TEMPERATURE_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const s of WHAT_IS_TEMPERATURE_STEPS) expect(s.body.length, s.title).toBeGreaterThan(300);
  });

  it("opens with its own summary, which names the definition, the unit and the chain", () => {
    for (const k of ["thermal equilibrium", "intensive", "kelvin", "ITS-90", "uncertainty"])
      expect(TEMPERATURE_OPENING, k).toContain(k);
  });

  it("every formula, derivation and symbol is mathematics that parses", () => {
    for (const s of WHAT_IS_TEMPERATURE_STEPS) {
      const srcs = [s.formula, ...(s.derivation ?? []).map((d) => d.eq), ...(s.where ?? []).map((w) => w.sym)];
      for (const t of srcs) if (t) expect(texParses(t), `${s.title}: ${t}`).toBe(true);
    }
    const inline = [...LESSON.matchAll(/\\\\\((.+?)\\\\\)/g)].map((m) => m[1]!.replace(/\\\\/g, "\\"));
    expect(inline.length).toBeGreaterThan(20);
    for (const t of inline) expect(texParses(t), t).toBe(true);
  });

  it("states the thermodynamic definition, the exact kelvin and the engine's offsets", () => {
    expect(step(2).formula).toContain("\\left(\\frac{\\partial S}{\\partial U}\\right)_{V,N}");
    expect(step(3).body).toContain("1.380649");
    expect(step(3).formula).toContain("T_0 = 273.15");
    expect(step(3).body).toContain("of the order of ten millikelvin");
  });

  it("keeps the quantity, the unit and the practical scale apart", () => {
    const t = prose(step(3).body);
    for (const k of ["the quantity", "its unit", "practical scale", "not the quantity"]) expect(t, k).toContain(k);
  });

  it("states the sign of the emissivity effect and its validity", () => {
    expect(step(8).body).toContain("a larger assumed emissivity yields a lower inferred temperature");
    expect(step(8).body).toContain("valid where");
  });
});

describe("the engine statements of the section on the engine", () => {
  it("every cited fragment is in its file", () => {
    for (const [k, c] of Object.entries(TEMPERATURE_CITES))
      expect(() => resolveCite(REPO, { file: c.file, contains: c.contains }), k).not.toThrow();
  });

  it("the section names the files it was read in and the offsets", () => {
    const t = prose(step(4).body);
    expect(t).toContain("src/core/Units.H");
    expect(t).toContain("99.97 °C");
    expect(t).toContain("applies no correction between");
  });

  it("is honest that the engine evaluates no thermometer", () => {
    expect(prose(TEMPERATURE_LIMITS.find((l) => l.id === "engine-scope")!.body)).toContain("evaluates no sensor model");
    expect(SRC).not.toContain('mode: "live"');
  });
});

describe("thermal contact", () => {
  const c = DEFAULT_CONTACT;
  it("the final temperature is the energy balance, recomputed independently", () => {
    const C1 = 0.25 * 4.18 * 1000, C2 = 100 * 4.18 * 1000;
    expect(contactCapacities(c)).toEqual({ C1, C2 });
    expect(contactFinal(c)).toBeCloseTo((C1 * 80 + C2 * 30) / (C1 + C2), 12);
    expect(contactFinal(c)).toBeCloseTo(30.1247, 3);
    expect(CP_WATER).toBe(4.18);
  });

  it("the two curves start at the initial temperatures, meet at the final one and conserve energy", () => {
    const { C1, C2 } = contactCapacities(c);
    expect(contactAt(c, 0).T1).toBeCloseTo(80, 9);
    expect(contactAt(c, 0).T2).toBeCloseTo(30, 9);
    const far = contactAt(c, 40);
    expect(far.T1).toBeCloseTo(contactFinal(c), 9);
    expect(far.T2).toBeCloseTo(contactFinal(c), 9);
    for (const th of [0, 0.5, 2]) {
      const a = contactAt(c, th);
      expect(C1 * a.T1 + C2 * a.T2).toBeCloseTo(C1 * 80 + C2 * 30, 4);
      expect(a.T1 - a.T2).toBeCloseTo(50 * Math.exp(-th), 9);
    }
  });

  it("the difference of the two temperatures decays whatever the capacities", () => {
    const o = { T1: 10, T2: 90, m1: 3, m2: 1 };
    expect(contactAt(o, 1).T1 - contactAt(o, 1).T2).toBeCloseTo(-80 * Math.exp(-1), 9);
  });
});

describe("the platinum resistance thermometer", () => {
  it("inverts the Callendar-Van Dusen relation (round trip, 0 to 850 degC)", () => {
    for (const t of [0, 25, 50.01, 100, 400, 850]) expect(pt100Temperature(pt100Resistance(t))!).toBeCloseTo(t, 8);
    expect(pt100Resistance(0)).toBe(100);
  });

  it("reads 119.4 ohm as 50.0 degC, and refuses a resistance outside the relation's range", () => {
    expect(pt100Temperature(119.4)!).toBeCloseTo(50.01, 1);
    expect(pt100Temperature(99)).toBeNull();
    expect(pt100Temperature(pt100Resistance(850) + 5)).toBeNull();
  });

  it("the slope is the derivative of the calibration, checked by a central difference", () => {
    const t = 50, h = 1e-4;
    expect(pt100Slope(t)).toBeCloseTo((pt100Resistance(t + h) - pt100Resistance(t - h)) / (2 * h), 6);
    expect(pt100Slope(0)).toBeCloseTo(0.39083, 5);
  });
});

describe("the radiation thermometer", () => {
  it("puts the furnace reading above the silver point and carries c2", () => {
    expect(T_HOT_K).toBeGreaterThan(T_SILVER_K);
    expect(T_HOT_K).toBeCloseTo(T_HOT_C + 273.15, 9);
    expect(C2_UM_K).toBeCloseTo(14387.769, 0);
  });

  it("the sensitivity is Wien's, recomputed independently, and grows with wavelength and temperature", () => {
    expect(emissivitySensitivity(0.65, T_HOT_K)).toBeCloseTo((0.65 * 1881.25) / 14388, 9);
    expect(emissivitySensitivity(5, T_HOT_K)).toBeGreaterThan(emissivitySensitivity(0.65, T_HOT_K));
    expect(emissivitySensitivity(0.65, 2 * T_HOT_K)).toBeGreaterThan(emissivitySensitivity(0.65, T_HOT_K));
  });

  it("a ten per cent emissivity error costs about sixteen kelvin at the default", () => {
    expect(emissivityBand_K(0.65, T_HOT_K, 0.1)).toBeCloseTo(16, 0);
    expect(emissivityBand_K(0.65, T_HOT_K, 0)).toBe(0);
  });

  it("the first-order relation agrees with the exact Wien inversion to second order", () => {
    //  L ~ eps exp(-c2/(lambda T)): the temperature that gives the same radiance with eps(1+d).
    const lam = 0.65, T = T_HOT_K, d = 0.01;
    const Tinf = 1 / (1 / T + (lam / C2_UM_K) * Math.log(1 + d));
    expect(Math.abs(Tinf - T)).toBeCloseTo(emissivityBand_K(lam, T, d), 0);
    expect(Tinf).toBeLessThan(T);
  });
});

describe("the data of the figures", () => {
  it("every instrument has a measurand of temperature and observes something else", () => {
    expect(INSTRUMENTS.map((i) => i.name)).toEqual(["Pt100", "thermocouple", "pyrometer"]);
    for (const i of INSTRUMENTS) {
      expect(i.measurand).toBe("temperature");
      expect(i.observe).not.toContain("temperature");
    }
    const all = INSTRUMENTS.map((i) => i.bridge).join(" ");
    for (const k of ["R(T) calibration", "Seebeck", "Planck"]) expect(all).toContain(k);
  });

  it("the chain runs from the state to a reported value with its uncertainty", () => {
    expect(CHAIN).toHaveLength(8);
    expect(CHAIN[0]).toBe("physical state");
    expect(CHAIN[1]).toContain("thermodynamic temperature");
    expect(CHAIN.at(-1)).toContain("uncertainty");
    expect(REPORT_ITEMS).toHaveLength(7);
  });

  it("the subject temperature of the reading section is the one the thermometer chapter solves", () => {
    expect(T_SUBJECT_K).toBeCloseTo(500.012, 6);
  });
});

describe("the page: a handbook chapter with the figure first and nothing locked", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null,
    createElement(OriginWordsProvider, { value: "words" }, createElement(WhatIsTemperatureTool)))).replace(/<!-- -->/g, "");
  const heads = headingsOf(html);
  const at = (s: string): number => html.indexOf(s);

  it("is drawn by the one renderer in its handbook form, with no gate and no lead", () => {
    expect(SRC).toContain('<LessonDocument tool="what-is-temperature"');
    expect(SRC).toMatch(/^\s+form: "handbook",/m);
    expect(SRC).toMatch(/quiz:\s*WHAT_IS_TEMPERATURE_QUIZ\b/);
    for (const gone of ["usePredictionCommit", "gate(", "lead:", "data-waits-for-prediction", 'kind: "predict"',
      "<LessonQuiz", "<Layer", "<Check"]) expect(SRC, gone).not.toContain(gone);
  });

  it("draws the title, the opening, its number and then the figure with its controls", () => {
    expect(html).toContain(">Temperature</h3>");
    expect(html).toContain("Temperature is the property of a system that fixes the direction");
    for (const none of ["data-lesson-lead", "In ten minutes", "Predict first", "data-lesson-anchor", "Part A",
      "Check yourself", "Commit"]) expect(html, none).not.toContain(none);
    expect(at("data-handbook-opening")).toBeLessThan(at("data-opening-number"));
    expect(at("data-opening-number")).toBeLessThan(at("data-contact-bench"));
    expect(html.indexOf("data-handbook-section=")).toBe(at('data-handbook-section="contact"'));
    expect(at("data-contact-bench")).toBeLessThan(at('data-handbook-section="definition"'));
    expect(at("data-chart-caption")).toBeLessThan(at("data-contact-plot"));
    for (const c of ["body 1: initial temperature (°C)", "body 2: mass of water (kg)", "t / τ", "temperature, °C"])
      expect(html, c).toContain(c);
  });

  it("its index is the table of contents, then Problems, then Limits and sources", () => {
    expect(heads.filter((h) => h.level === 4).map((h) => h.title))
      .toEqual([...SECTIONS, "Problems", "Limits and sources"]);
    expect(heads.filter((h) => h.level === 5).some((h) => /^\d+ · /.test(h.title))).toBe(false);
    expect(breaks(heads).filter((r) => r !== "R4")).toEqual([]);
  });

  it("stands each worked example where its quantity is defined, headed Example", () => {
    const ex = heads.filter((h) => h.level === 5 && h.title.startsWith("Example")).map((h) => h.title);
    expect(ex).toEqual([
      "Example 1. Final temperature and heat exchanged by two bodies of water",
      "Example 2. Temperature from the resistance of a Pt100",
      "Example 3. Uncertainty of the temperature from the resistance measurement",
      "Example 4. Temperature error from an assumed emissivity",
    ]);
    const sec = (id: string) => html.slice(at(`data-handbook-section="${id}"`));
    expect(sec("contact").indexOf("data-example=\"1\"")).toBeLessThan(sec("contact").indexOf('data-handbook-section="definition"'));
    expect(at('data-example="2"')).toBeGreaterThan(at('data-handbook-section="signal"'));
    expect(at('data-example="3"')).toBeGreaterThan(at('data-handbook-section="uncertainty"'));
    expect(at('data-example="4"')).toBeGreaterThan(at('data-handbook-section="radiation"'));
  });

  it("prints the engine-free numbers of its closed forms, each with an origin of the page", () => {
    expect(html).toContain("final temperature 30.12");
    expect(html).toContain("= 30.125 °C");
    expect(html).toContain("t = 50.01 °C");
    expect(html).toContain("°C, that is T = 323.16 K");
    expect(html).toContain("about 16 K");
    expect(html).toMatch(/data-origin="[^"]*\bpage\b/);
    expect(html).not.toMatch(/data-origin="[^"]*\bengine\b/);
  });

  it("marks the one uncertainty it states as assumed, and gives no value of T90 minus T", () => {
    expect(prose(step(6).body)).toContain("is assumed, for the shape of the statement only");
    expect(prose(step(6).body)).toContain("500.012");
    expect(prose(TEMPERATURE_LIMITS.find((l) => l.id === "scale-difference")!.body)).toContain("has not been read back");
  });

  it("addresses no reader: no second person, no imperative frame, in the drawn text or the sources", () => {
    const text = html.replace(/<[^>]+>/g, " ");
    for (const w of [/\byou\b/i, /\byour\b/i, /\byourself\b/i, /\btry\b/i, /\bnotice\b/i, /\bwatch\b/i, /\bimagine\b/i,
      /\bpredict\b/i, /\bexpect\b/i])
      expect(text, String(w)).not.toMatch(w);
    const strings = [...(SRC + LESSON).matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map((m) => m[1]!).join(" ");
    expect(strings).not.toMatch(/\byou(r|rself)?\b/i);
  });

  it("never uses the retired frames of the old page", () => {
    for (const g of ["Check your understanding", "Where to go deeper", "What this page is not", "Newton iteration",
      "coherentist", "rung_glycerol", "A temperature reading is the end of a measurement chain, not a number that nature"])
      expect(html + SRC + LESSON, g).not.toContain(g);
  });
});

describe("the problems", () => {
  it("keep their ids, point at sections the chapter has, and end in a question mark", () => {
    expect(WHAT_IS_TEMPERATURE_QUIZ.map((q) => q.id)).toEqual(["heat-direction", "bridge", "digits", "emissivity"]);
    for (const q of WHAT_IS_TEMPERATURE_QUIZ) {
      expect(q.q.trim().endsWith("?"), q.id).toBe(true);
      for (const n of q.steps) expect(WHAT_IS_TEMPERATURE_STEPS.some((s) => s.n === n), `${q.id} step ${n}`).toBe(true);
      expect(q.options[q.correct]).toBeTruthy();
    }
  });
});
