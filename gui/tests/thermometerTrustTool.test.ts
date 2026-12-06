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
  The chapter "Thermometer validation and the temperature scale", in handbook
  form (2026-12-06).  The pins that carried over: the gas-thermometer witness
  and its knob, the Z-scan reader, ITS-90's fixed points, the platinum
  question, Chang's four circles, and the deleted Newton-iteration analogy.
  New: the extrapolation to zero pressure, the shared-reference example, the
  range of the platinum resistance thermometer, the handbook form and the
  absence of any address to the reader in the text of either file.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";

import { applyScalarOverride } from "../src/case/methodRun.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { readFileSync } from "node:fs";

import {
  CHANG_CIRCLES, CHANG_CITATION, ITS90_ABOVE_WATER, ITS90_TOP_K, SPRT_LO_K,
  T_PT_MELT_C, T_PT_MELT_K, TEMPERATURE_WITNESS, prtRange, readZScan,
  sharedReference, worstDeparturePct, worstReadingErrorK, zeroPressureReading,
} from "../src/ui/methods/ThermometerTrustTool.js";
import {
  THERMOMETER_LIMITS, THERMOMETER_OPENING, THERMOMETER_QUIZ, THERMOMETER_STEPS,
} from "../src/ui/methods/thermometerTrustLesson.js";
import { texParses } from "../src/ui/methods/lessonTex.js";
import { T_HOT_K, T_SILVER_K, T_SUBJECT_K }
  from "../src/ui/methods/WhatIsTemperatureTool.js";

const PROPS = "system/propsDict";

const SRC = readFileSync(
  new URL("../src/ui/methods/ThermometerTrustTool.tsx", import.meta.url),
  "utf-8");
const LESSON_SRC = readFileSync(
  new URL("../src/ui/methods/thermometerTrustLesson.ts", import.meta.url),
  "utf-8");

const prose = (src: string): string => src.replace(/\s+/g, " ");
/** The chapter's text as a reader meets it: the steps, the limits, the problems and the opening. */
const TEXT = prose([
  THERMOMETER_OPENING,
  ...THERMOMETER_STEPS.map((s) => `${s.title} ${s.body} ${s.note ?? ""}`),
  ...THERMOMETER_LIMITS.map((l) => `${l.title} ${l.body}`),
].join(" "));

describe("the registry entry", () => {
  it("is live, is of the notes kind, and names its tests", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "thermometer-trust");
    expect(e, "the chapter left the registry").toBeTruthy();
    expect(e!.kind).toBe("notes");
    expect(e!.status).toBe("live");
    for (const k of ["comparability", "convergence"]) {
      expect(e!.teaches.toLowerCase()).toContain(k);
    }
  });
});

describe("the witness reaches the browser", () => {
  it("is in the bundled corpus, with the dict the knob rewrites", () => {
    const t = tutorialByName(TEMPERATURE_WITNESS);
    expect(t, `${TEMPERATURE_WITNESS} is not bundled`).toBeTruthy();
    expect(Object.keys(t!.files.rawFiles ?? {})).toContain(PROPS);
  });

  it("runs choupoProps on a propertyScan1D that writes the CSV the chapter reads", () => {
    const props = tutorialByName(TEMPERATURE_WITNESS)!.files.rawFiles![PROPS]!;
    expect(props).toContain("propertyScan1D");
    expect(props).toContain("gasThermometer.csv");
    expect(props).toContain("Z");
  });

  it("scans at the temperature the chapter \"Temperature\" is about", () => {
    const props = tutorialByName(TEMPERATURE_WITNESS)!.files.rawFiles![PROPS]!;
    expect(props).toContain(`${T_SUBJECT_K} K`);
  });

  it("the pressure control rewrites a key that is there, exactly once", () => {
    const props = tutorialByName(TEMPERATURE_WITNESS)!.files.rawFiles![PROPS]!;
    const out = applyScalarOverride(props,
      { file: PROPS, key: "to", value: 2e7, occurrence: 1 });
    expect(out).not.toBe(props);
    expect(out).toMatch(/^[ \t]*to[ \t]+20000000[ \t]*Pa[ \t]*;/m);
  });
});

describe("the readings, over the engine's own CSV", () => {
  const csv = "P,Z,v_molar\n1.0e+03,1.0000047,4.157\n5.0e+06,1.0244,0.000851\n";

  it("reads the two columns it needs and ignores the rest", () => {
    const rows = readZScan(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.P).toBeCloseTo(1000, 6);
    expect(rows[1]!.Z).toBeCloseTo(1.0244, 6);
  });

  it("returns nothing for a header it does not recognise", () => {
    expect(readZScan("a,b\n1,2\n")).toHaveLength(0);
    expect(readZScan("")).toHaveLength(0);
  });

  it("measures the worst departure from ideality, in per cent", () => {
    expect(worstDeparturePct(readZScan(csv))).toBeCloseTo(2.44, 2);
  });

  it("has no departure to report when there are no rows", () => {
    expect(worstDeparturePct([])).toBeNull();
  });

  it("gives the reading error in kelvin as (Z - 1) T, signed", () => {
    expect(worstReadingErrorK([{ P: 1, Z: 1.02 }, { P: 2, Z: 0.97 }], 500)).toBeCloseTo(-15, 9);
    expect(worstReadingErrorK([{ P: 1, Z: 1.02 }], 500)).toBeCloseTo(10, 9);
    expect(worstReadingErrorK([], 500)).toBeNull();
  });
});

describe("the extrapolation to zero pressure", () => {
  it("recovers T from readings that are exactly linear in P", () => {
    const T = 500;
    const rows = [0, 1, 2, 3, 4].map((k) => ({ P: 1e6 * k + 1000, Z: 1 + 4e-9 * (1e6 * k + 1000) }));
    const f = zeroPressureReading(rows, T)!;
    expect(f.Z0).toBeCloseTo(1, 12);
    expect(f.T_fit).toBeCloseTo(T, 9);
    expect(f.slope_K_per_Pa).toBeCloseTo(T * 4e-9, 15);
  });

  it("refuses fewer than two rows and a scan at one pressure", () => {
    expect(zeroPressureReading([], 500)).toBeNull();
    expect(zeroPressureReading([{ P: 1, Z: 1 }], 500)).toBeNull();
    expect(zeroPressureReading([{ P: 1, Z: 1 }, { P: 1, Z: 1.1 }], 500)).toBeNull();
  });
});

describe("comparability and a shared error", () => {
  it("shows the spread of the individual errors and not the common one", () => {
    const r = sharedReference(500, 0.4, [0.01, -0.01]);
    expect(r.spread).toBeCloseTo(0.02, 12);
    expect(r.meanOffset).toBeCloseTo(0.4, 12);
    expect(r.readings[0]).toBeCloseTo(500.41, 12);
  });
});

describe("ITS-90's own ladder, and where it ends", () => {
  it("the points are sorted and stop at copper", () => {
    const T = ITS90_ABOVE_WATER.map((f) => f.T);
    expect([...T].sort((a, b) => a - b)).toEqual(T);
    expect(Math.max(...T)).toBeCloseTo(ITS90_TOP_K, 6);
    expect(ITS90_ABOVE_WATER.at(-1)!.what).toContain("copper");
  });

  it("every point is above the triple point of water", () => {
    for (const f of ITS90_ABOVE_WATER) expect(f.T).toBeGreaterThan(273.16);
  });

  it("agrees with the chapter \"Temperature\" about the silver point", () => {
    const ag = ITS90_ABOVE_WATER.find((f) => f.what.startsWith("silver"))!;
    expect(ag.T).toBeCloseTo(T_SILVER_K, 6);
  });

  it("puts platinum outside the scale's defining points, by a long way", () => {
    expect(T_PT_MELT_K).toBeCloseTo(T_PT_MELT_C + 273.15, 9);
    expect(T_PT_MELT_K).toBeGreaterThan(ITS90_TOP_K);
    expect(T_PT_MELT_K - ITS90_TOP_K).toBeGreaterThan(500);
  });

  it("the silver point lies below both temperatures the chapters argue about", () => {
    expect(T_SILVER_K).toBeLessThan(T_HOT_K);
    expect(T_SILVER_K).toBeLessThan(T_PT_MELT_K);
  });

  it("calls gallium a melting point where its own table says melting", () => {
    expect(ITS90_ABOVE_WATER[0]!.what).toContain("melting");
    expect(TEXT).toContain("melting and freezing points of metals");
  });
});

describe("the platinum resistance thermometer's real range", () => {
  it("keeps the cold end inside the instrument that covers it", () => {
    //  The substantive claim is held, not the absolute: "does not escape at
    //  all" is false of helium refrigeration, which is real process
    //  engineering below 13.8 K, and the text names the exception.
    expect(TEXT).not.toContain("outside the platinum resistor");
    expect(TEXT).toContain("The cold end essentially stays inside it");
    expect(TEXT).toContain("liquid hydrogen at 20.39 K lies above 13.8033 K");
    expect(TEXT).toContain("Helium refrigeration lies below the interval");
  });

  it("classifies temperatures against the interval", () => {
    expect(SPRT_LO_K).toBe(13.8033);
    expect(prtRange(20.39)).toBe("inside");
    expect(prtRange(10)).toBe("below");
    expect(prtRange(T_HOT_K)).toBe("above");
    expect(prtRange(T_SILVER_K)).toBe("inside");
  });

  it("states the instrument bounds as numbers, so a claim can be checked", () => {
    expect(TEXT).toContain("13.8033");
    expect(TEXT).toContain("1234.93");
  });

  it("says the instrument ranges overlap rather than abut", () => {
    expect(TEXT).toContain("overlap");
    expect(TEXT).toContain("24.5561");
  });
});

describe("platinum's last digit, held to the evidence", () => {
  it("does not declare it decorative, and asks for the budget instead", () => {
    expect(TEXT).not.toContain("is decoration");
    expect(TEXT).toContain("uncertainty budget");
  });

  it("marks the fixed-point values as declared, with their citation", () => {
    expect(prose(SRC)).toContain("declared, not read back here");
    expect(SRC).toContain("Preston-Thomas");
  });
});

describe("Chang's four circles, each with its way out", () => {
  it("carries all four", () => {
    expect(CHANG_CIRCLES).toHaveLength(4);
    expect(CHANG_CIRCLES.map((c) => c.ch)).toEqual([1, 2, 3, 4]);
    for (const c of CHANG_CIRCLES) {
      expect(c.circle.length, `circle ${c.ch} has no circularity`).toBeGreaterThan(80);
      expect(c.escape.length, `circle ${c.ch} has no way out`).toBeGreaterThan(60);
    }
  });

  it("names the four escapes the book reports", () => {
    const all = CHANG_CIRCLES.map((c) => c.escape).join(" ").toLowerCase();
    for (const key of ["spiral", "comparability", "convergence", "iteration"]) {
      expect(all, `the escape "${key}" went missing`).toContain(key);
    }
  });

  it("cites the book once, in one place, with its publisher and year", () => {
    expect(CHANG_CITATION).toContain("Hasok Chang");
    expect(CHANG_CITATION).toContain("Inventing Temperature");
    expect(CHANG_CITATION).toContain("2004");
    expect(SRC.match(/Oxford University Press/g) ?? []).toHaveLength(1);
  });

  it("says the compression is severe and the history Chang's", () => {
    expect(TEXT).toContain("a compression of four chapters");
    expect(TEXT).toContain("is his");
  });

  it("maps its circles onto the chapter on property data by subject, with no number typed", () => {
    expect(TEXT).toContain("chapter on consistency of property data");
    expect(TEXT).not.toContain("0.70 K");
    expect(TEXT).not.toContain("factor-of-19");
  });
});

describe("what the ruling deleted stays deleted", () => {
  it("carries no Newton-iteration analogy", () => {
    for (const s of [SRC, LESSON_SRC]) {
      expect(s).not.toContain("Newton iteration");
      expect(s).not.toContain("Circle 4 is every solver");
    }
  });
});

describe("the absolutes an external review caught (2026-09-28), held in the handbook text", () => {
  it("platinum: no prohibition, a demand for source and budget", () => {
    expect(TEXT).not.toContain("cannot say it to a tenth of a degree");
    expect(TEXT).not.toContain("cannot carry the precision");
    expect(TEXT).toContain("states nothing, by itself, about how good the measurement is");
    expect(TEXT).toContain("uncertainty budget");
  });

  it("defining the scale is not the same as sensors existing", () => {
    expect(TEXT).not.toContain("where nothing can be touched");
    expect(TEXT).not.toContain("there is no RESISTOR");
    expect(TEXT).toContain("These are the instruments that define the scale");
    expect(TEXT).toContain("platinum-rhodium thermocouples");
  });

  it("Z = 1 at a finite pressure is a coincidence, not ideality", () => {
    expect(TEXT).not.toContain("leaves 1 the moment the pressure is real");
    expect(TEXT).toContain("which does not make it ideal at that state");
  });

  it("T_reading = Z T is the idealised thermometer, said so", () => {
    expect(LESSON_SRC).toContain("T_{\\mathrm{reading}} &= \\frac{P\\,v}{R} = Z\\,T");
    expect(TEXT).toContain("A real gas thermometer is not this idealised one");
    expect(TEXT).toContain("pressure ratios against a reference state");
  });

  it("Chang's synthesis is labelled as his reading", () => {
    expect(TEXT).toContain("Chang's reading in the philosophy of science and not a settled fact of metrology");
  });

  it("comparability's limit: agreement under a shared error", () => {
    expect(TEXT).toContain("Agreement is therefore evidence of consistency");
    expect(TEXT).toContain("the shared error remains");
  });

  it("the DECLINED re-layering stays declined: no second home for traceability", () => {
    expect(SRC).not.toContain('letter="A"');
    expect(SRC).not.toContain("<strong>repeatability</strong>");
  });

  it("sets its variables and equations as mathematics, and every one parses", () => {
    const tex: string[] = [];
    for (const s of THERMOMETER_STEPS) {
      if (s.formula) tex.push(s.formula);
      for (const d of s.derivation ?? []) if (d.eq) tex.push(d.eq);
      for (const w of s.where ?? []) tex.push(w.sym);
    }
    expect(tex.length).toBeGreaterThan(8);
    for (const t of tex) expect(texParses(t), `does not parse: ${t}`).toBe(true);
    for (const t of [...SRC.matchAll(/<M t="([^"]+)"/g)].map((m) => m[1]!))
      expect(texParses(t), `does not parse: ${t}`).toBe(true);
  });
});

describe("the handbook form", () => {
  it("the problems point back to sections that exist", () => {
    const ns = new Set(THERMOMETER_STEPS.map((s) => s.n));
    for (const q of THERMOMETER_QUIZ) for (const n of q.steps) expect(ns.has(n), q.id).toBe(true);
    expect(THERMOMETER_QUIZ.map((q) => q.id)).toEqual(
      ["ideal-limit", "platinum-melting", "which-end-leaves", "shared-error"]);
  });

  it("draws through LessonDocument in handbook form, with no prediction gate", () => {
    expect(SRC).toContain('form: "handbook"');
    expect(SRC).toContain("<LessonDocument");
    expect(SRC).not.toContain("LessonPredict");
    expect(SRC).not.toContain("data-waits-for-prediction");
  });

  it("addresses the reader nowhere: no second person, no coaching imperative", () => {
    const strip = (s: string): string => s.slice(s.indexOf("\\*---------------------------------------------------------------------------*/") + 1);
    for (const s of [strip(SRC), strip(LESSON_SRC)]) {
      const lit = [...s.matchAll(/"([^"\n]*)"/g)].map((m) => m[1]!).join(" ")
        + " " + [...s.matchAll(/>([^<>{}\n]+)</g)].map((m) => m[1]!).join(" ");
      expect(lit).not.toMatch(/\b(you|your|yourself)\b/i);
      expect(lit).not.toMatch(/\b(try|notice|watch|imagine|drag)\b/i);
    }
  });
});
