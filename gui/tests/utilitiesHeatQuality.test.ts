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
  "Heating and cooling utilities" (tool utilities-heat-quality), a handbook
  chapter (C535): the registry entry; the closed-form arithmetic against hand
  values; the steam saturation temperature against the two anchors the water
  record prints (SR1-86 Table 1: 101325 Pa at 373.1243 K; the critical point);
  the two transcribed tables against the tracked records they name (every
  number); the page's restatement of the engine's selection rule against the
  fragments of UtilityCatalogue.cpp it restates; the chapter's form and tone.

  The defects these would have caught: a transcribed T_in or Tb drifting from
  its record with nothing failing; the page's rule diverging from the engine's
  after an engine change; coaching chrome coming back (a lead, a second
  person, numbered steps); a prose number that no longer matches the table.
\*---------------------------------------------------------------------------*/

import { SATURATION_RANGE } from "../src/case/waterSaturation.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { describe, expect, it } from "vitest";

import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import {
  KELVIN, WATER_CRITICAL, carnotFactor, idealCop, idealWorkPerCold,
  realWorkPerCold, tsatWater, coldPrice, cycleCarnotCop, heatPumpPrice,
  REFRIGERANTS, canCondenseAt, coldestEvaporator,
  ENGINE_DTMIN_DEFAULT, UTILITY_LEVELS, canServe, levelMargin, pickForDuty,
} from "../src/ui/methods/utilitiesHeatMath.js";
import {
  UTILITIES_CITES, UTILITIES_LIMITS, UTILITIES_OPENING, UTILITIES_QUIZ, UTILITIES_STEPS,
} from "../src/ui/methods/utilitiesHeatLesson.js";
import { RATING_ROWS, dTminFallsWithArea, dutyRisesWithArea, lastGainShare, ratingAreas } from "../src/ui/methods/utilitiesHeatFacts.js";
import { texParses } from "../src/ui/methods/lessonTex.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { EXAMPLE_COLD_DUTY_K, UtilitiesHeatQualityTool } from "../src/ui/methods/UtilitiesHeatQualityTool.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string): string => readFileSync(join(REPO, rel), "utf-8");
const step = (n: number) => UTILITIES_STEPS.find((s) => s.n === n)!;

describe("the registry entry", () => {
  it("is live, notes-kind, and says money is not shown", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "utilities-heat-quality");
    expect(e, "the tool left the registry").toBeTruthy();
    expect(e!.status).toBe("live");
    expect(e!.kind).toBe("notes");
    expect(e!.label).toBe("Heating and cooling utilities");
    expect(e!.teaches).toContain("never money");
  });
});

describe("chapter 1 and 2: Carnot and the ideal refrigerator", () => {
  it("matches hand values at 25 C ambient", () => {
    const T0 = 25 + KELVIN;
    expect(carnotFactor(500 + KELVIN, T0)).toBeCloseTo(1 - 298.15 / 773.15, 12);
    expect(carnotFactor(T0, T0)).toBe(0);
    expect(carnotFactor(150 + KELVIN, T0)).toBeGreaterThan(carnotFactor(50 + KELVIN, T0));
  });
  it("the cold work is (T0 - Tc)/Tc, the inverse of the ideal COP, and scales as 1/fraction", () => {
    const T0 = 298.15;
    const Tc = 173.15; // -100 C
    expect(idealWorkPerCold(Tc, T0)).toBeCloseTo(125 / 173.15, 12);
    expect(idealCop(Tc, T0) * idealWorkPerCold(Tc, T0)).toBeCloseTo(1, 12);
    expect(realWorkPerCold(Tc, T0, 0.5)).toBeCloseTo(2 * idealWorkPerCold(Tc, T0), 12);
    expect(idealWorkPerCold(T0, T0)).toBe(0);
  });
});

describe("chapter 3: steam saturation from the engine's recorded saturation line", () => {
  it("gives 373.1243 K at 101325 Pa to a few mK", () => {
    expect(Math.abs((tsatWater(101325) as number) - 373.1243)).toBeLessThan(5e-3);
  });
  it("answers up to the last recorded row and is null beyond it, above the critical pressure and below the first row", () => {
    expect(tsatWater(SATURATION_RANGE.Pmax)).toBeCloseTo(SATURATION_RANGE.Tmax, 9);
    expect(WATER_CRITICAL.T - SATURATION_RANGE.Tmax).toBeLessThan(0.1);
    expect(tsatWater(WATER_CRITICAL.P)).toBeNull();
    expect(tsatWater(WATER_CRITICAL.P * 1.01)).toBeNull();
    expect(tsatWater(1)).toBeNull(); // below the triple point
  });
  it("rises with pressure", () => {
    expect(tsatWater(10e5) as number).toBeGreaterThan(tsatWater(3e5) as number);
  });
});

describe("chapter 4: Example 8 rates a declared area (recorded engine rows)", () => {
  const golden = (key: string): number => {
    const line = readFileSync(join(REPO, "tutorials/steady/heat/heatExchanger01_water_water/expected"), "utf-8").split("\n")
      .find((l) => l.trim().split(/\s+/).slice(0, 3).join(" ") === `kpi hx ${key}`)!;
    return Number(line.trim().split(/\s+/)[3]);
  };
  const at10 = RATING_ROWS.find((r) => r.area === 10)!;
  it("the recorded row at the case's own area is the case's golden row", () => {
    for (const [k, g] of [["Q_kW", "Q_kW"], ["T_hot_out", "T_hot_out"], ["T_cold_out", "T_cold_out"], ["LMTD", "LMTD"], ["effectiveness", "effectiveness"], ["dT_min_segments", "dT_min_segments"]] as const)
      expect((at10 as unknown as Record<string, number>)[k]).toBeCloseTo(golden(g), 6);
  });
  it("the areas increase, the smallest difference falls and the duty rises at every step, and the duty flattens", () => {
    const a = ratingAreas();
    expect([...a].sort((x, y) => x - y)).toEqual(a);
    expect(dTminFallsWithArea()).toBe(true);
    expect(dutyRisesWithArea()).toBe(true);
    expect(lastGainShare()).toBeLessThan(0.01);
  });
  it("each row closes the first law on the two streams (C_hot and C_cold are the engine's) and the hot stream has the smaller heat-capacity flow", () => {
    for (const r of RATING_ROWS) {
      // C is the engine's printed heat-capacity flow at the unit's own state: the heat balance holds to its 1e-4 band, not to the digit
      expect(Math.abs(r.C_hot * (r.T_hot_in - r.T_hot_out) / (r.Q_kW * 1000) - 1)).toBeLessThan(1e-3);
      expect(Math.abs(r.C_cold * (r.T_cold_out - r.T_cold_in) / (r.Q_kW * 1000) - 1)).toBeLessThan(1e-3);
      expect(r.C_hot).toBeLessThan(r.C_cold);
    }
  });
  it("the example draws the table, the chart and the reading from those rows", () => {
    const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(UtilitiesHeatQualityTool))));
    expect(html).toContain('data-chart="dtmin-vs-area"');
    expect(html.match(/data-rating-row=/g)!.length).toBe(RATING_ROWS.length);
    expect(html.match(/data-point="dtmin-/g)!.length).toBe(RATING_ROWS.length);
    expect(html).toContain("data-rating-claim");
  });
});

describe("the chapter as data", () => {
  it("has twelve sections titled by their subject, every equation parses, the problems point at real sections", () => {
    expect(UTILITIES_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(UTILITIES_STEPS.map((s) => s.title)).toEqual([
      "Utility levels and the choice by temperature", "Carnot factor of heat", "Steam",
      "Hot oil, molten salt and fired heat", "Cooling water and air", "Refrigeration: work per unit of cold",
      "Refrigerants and their temperature ranges", "Heat pumps", "Heat recovery before the cold utility",
      "Steam generation: critical pressure and feedwater",
      "Boiling and its absence: water below and above the critical pressure", "The pH of pure water",
    ]);
    for (const s of UTILITIES_STEPS) {
      if (s.formula) expect(texParses(s.formula), `section ${s.n}`).toBe(true);
    }
    for (const q of UTILITIES_QUIZ) {
      for (const n of q.steps) expect(UTILITIES_STEPS.some((s) => s.n === n)).toBe(true);
    }
    //  The ids other files may name are kept.
    expect(UTILITIES_QUIZ.map((q) => q.id)).toEqual(["carnot-ranks", "cold-costs-work", "area-vs-utility",
      "steam-temperature-from-pressure", "why-pure-water", "supercritical-isobar", "neutral-ph-moves"]);
    expect(UTILITIES_LIMITS.some((l) => l.id === "chemistry-is-text")).toBe(true);
  });
  it("is written as a handbook: no coaching, no second person, no price", () => {
    const all = [UTILITIES_OPENING,
      ...UTILITIES_STEPS.flatMap((s) => [s.title, s.body, s.note ?? "", ...(s.where ?? []).map((w) => w.means)]),
      ...UTILITIES_LIMITS.flatMap((l) => [l.title, l.body]),
      ...UTILITIES_QUIZ.flatMap((q) => [q.q, q.feedback, q.hint ?? "", ...q.options])].join("\n");
    for (const re of [/\byou\b/i, /\byour\b/i, /in ten minutes/i, /by the end of/i, /misconception/i,
      /\bpredict/i, /\bthe lesson\b/i, /\bstep \d/i, /\btrap\b/i, /\bceiling\b/i, /eur\//i, /€/])
      expect(all, String(re)).not.toMatch(re);
  });
  it("every statement about the engine and its records resolves to a fragment of the file it names", () => {
    for (const [name, c] of Object.entries(UTILITIES_CITES))
      expect(read(c.file).includes(c.contains), `${name}: ${c.file} no longer holds "${c.contains}"`).toBe(true);
  });
  it("the prose numbers are the tables' numbers", () => {
    //  Steam: pressure, typed temperature and latent heat of each record, as the Steam section types them.
    for (const u of UTILITY_LEVELS.filter((x) => x.mechanism === "condensation")) {
      expect(step(3).body, u.name).toContain(`${u.name} ${u.pBar} bar and ${u.tIn} K`);
      expect(step(3).body, u.name).toContain(`${u.dutyPerKg / 1000} kJ/kg at ${u.pBar} bar`);
    }
    //  Refrigerants: Tb and Tc in kelvin as typed, and the rounded degrees Celsius of each Tb.
    for (const r of REFRIGERANTS) {
      expect(step(7).body, r.name).toContain(`${r.tb.toFixed(2)} K`);
      expect(step(7).body, r.name).toContain(`${r.tc.toFixed(2)} K`);
      expect(step(7).body, r.name).toContain(`${Math.round(r.tb - KELVIN)}`);
    }
    //  The ammonia record's own arithmetic, as the Refrigeration section quotes it.
    const nh3 = UTILITY_LEVELS.find((u) => u.name === "refrigerationNH3")!;
    const cw = UTILITY_LEVELS.find((u) => u.name === "coolingWater")!;
    const p = coldPrice(nh3.tIn, 0, cw.tOut, 0.5)!;
    expect(step(6).body).toContain(`Carnot COP ${p.carnotCop.toFixed(4)}`);
    expect(step(6).body).toContain(`real COP ${p.cop.toFixed(4)}`);
    expect(step(6).body).toContain(`${p.electricityPerCold.toFixed(4)} units of electricity`);
    //  The duties the oil and the salt serve at the engine's default dTmin.
    for (const [name, c] of [["dowthermA", 340], ["hitecSalt", 490]] as const) {
      const u = UTILITY_LEVELS.find((x) => x.name === name)!;
      expect(u.tIn - ENGINE_DTMIN_DEFAULT - KELVIN).toBeCloseTo(c, 9);
      expect(step(4).body).toContain(`${c} °C`);
    }
  });
});

describe("the transcribed tables against the tracked records", () => {
  //  The first number after a key at the start of a line of a record.
  const key = (text: string, k: string): number => {
    const m = new RegExp(`^\\s*${k}\\s+(-?[0-9.]+)`, "m").exec(text);
    if (!m) throw new Error(`no key ${k}`);
    return Number(m[1]);
  };
  it("every utility level is its record's tier, mechanism, P, T_in, T_out and dutyPerKg", () => {
    expect(UTILITY_LEVELS).toHaveLength(9);
    for (const u of UTILITY_LEVELS) {
      const dat = read(`data/standards/utilities/${u.file}`);
      expect(dat, u.file).toMatch(new RegExp(`^utility\\s+${u.name};`, "m"));
      expect(dat, u.file).toMatch(new RegExp(`^tier\\s+${u.tier};`, "m"));
      expect(dat, u.file).toMatch(new RegExp(`^mechanism\\s+${u.mechanism};`, "m"));
      expect(key(dat, "P"), `${u.file} P`).toBe(u.pBar);
      expect(dat, `${u.file} P unit`).toMatch(/^P\s+[0-9.]+ bar;/m);
      expect(key(dat, "T_in"), `${u.file} T_in`).toBe(u.tIn);
      expect(key(dat, "T_out"), `${u.file} T_out`).toBe(u.tOut);
      expect(key(dat, "dutyPerKg"), `${u.file} dutyPerKg`).toBe(u.dutyPerKg);
    }
  });
  it("every refrigerant is its component record's Tb and Tc", () => {
    for (const r of REFRIGERANTS) {
      const dat = read(`data/standards/components/${r.file}`);
      expect(key(dat, "Tb"), `${r.file} Tb`).toBe(r.tb);
      expect(key(dat, "Tc"), `${r.file} Tc`).toBe(r.tc);
    }
  });
});

describe("the choice of a level: the engine's rule restated", () => {
  it("the engine's default dTmin is the page's", () => {
    expect(UTILITIES_CITES["dTminDefault"]!.contains).toContain(`${ENGINE_DTMIN_DEFAULT}.0`);
  });
  it("heating: supply at least dTmin above the duty, the closest taken", () => {
    //  160 C: LP (400.3 K) fails, MP, HP, oil and salt pass; MP is the closest.
    expect(pickForDuty(true, 160 + KELVIN, 10)!.name).toBe("steamMP");
    expect(pickForDuty(true, 100 + KELVIN, 10)!.name).toBe("steamLP");
    expect(pickForDuty(true, 300 + KELVIN, 10)!.name).toBe("dowthermA");
    expect(pickForDuty(true, 600 + KELVIN, 10)).toBeNull();
    //  The boundary is inclusive, as `u.T_in < T + dTmin` refuses only below it.
    const lp = UTILITY_LEVELS.find((u) => u.name === "steamLP")!;
    expect(canServe(lp, true, lp.tIn - 10, 10)).toBe(true);
    expect(canServe(lp, true, lp.tIn - 9.99, 10)).toBe(false);
    expect(canServe(lp, false, 500, 10)).toBe(false); // wrong tier
  });
  it("cooling: the record's own point, 250 K, passes on ammonia by 10.18 K and on nothing at 11 K", () => {
    const u = pickForDuty(false, EXAMPLE_COLD_DUTY_K, ENGINE_DTMIN_DEFAULT)!;
    expect(u.name).toBe("refrigerationNH3");
    expect(levelMargin(u, false, EXAMPLE_COLD_DUTY_K)).toBeCloseTo(10.18, 9);
    expect(pickForDuty(false, EXAMPLE_COLD_DUTY_K, 11)).toBeNull();
    expect(read("data/standards/utilities/refrigerationNH3.dat")).toContain("250 - 239.82 = 10.18 K");
    expect(pickForDuty(false, 60 + KELVIN, 10)!.name).toBe("coolingWater");
    expect(pickForDuty(false, 20 + KELVIN, 10)!.name).toBe("chilledWater");
  });
});

describe("the page: a handbook chapter with the levels first and nothing locked", () => {
  const SRC = read("gui/src/ui/methods/UtilitiesHeatQualityTool.tsx");
  const html = renderToStaticMarkup(createElement(MantineProvider, null,
    createElement(OriginWordsProvider, { value: "words" }, createElement(UtilitiesHeatQualityTool))));
  const at = (t: string): number => html.indexOf(t);
  it("is drawn by the one renderer in its handbook form, with no lead and no gate", () => {
    expect(SRC).toContain('<LessonDocument tool="utilities-heat-quality"');
    expect(SRC).toMatch(/^\s+form: "handbook",/m);
    for (const gone of ["lead:", "UTILITIES_LEAD", "gate(", "data-waits-for-prediction", 'kind: "predict"', "your input"])
      expect(SRC, gone).not.toContain(gone);
    expect(html).toContain("data-handbook-opening");
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("data-lesson-anchor-tag");
  });
  it("the figure of the levels stands before the first section's text, drawn at once with a chosen level", () => {
    expect(at('data-figure="utility-levels"')).toBeGreaterThan(at("data-handbook-opening"));
    expect(at('data-figure="utility-levels"')).toBeLessThan(at("For the purpose of assigning it to a duty"));
    expect(html).toContain('data-chosen-level="steamMP"');
    for (const u of UTILITY_LEVELS) expect(html, u.file).toContain(u.file);
  });
  it("one section per subject, nine examples in order, then the problems and the limits", () => {
    let last = -1;
    for (const s of UTILITIES_STEPS) {
      const i = at(`>${s.title.replace(/&/g, "&amp;")}</h4>`);
      expect(i, s.title).toBeGreaterThan(last);
      last = i;
    }
    for (let n = 1; n <= 9; n++) {
      const i = at(`data-example="${n}"`);
      expect(i, `Example ${n}`).toBeGreaterThan(-1);
      if (n > 1) expect(i).toBeGreaterThan(at(`data-example="${n - 1}"`));
    }
    expect(at(">Problems</h4>")).toBeGreaterThan(at('data-example="9"'));
    expect(at(">Limits and sources</h4>")).toBeGreaterThan(at(">Problems</h4>"));
  });
  it("keeps what the owner asked for: the seven cold fluids, Carnot and real COP, the heat pump from 20 °C", () => {
    for (const f of ["ammonia", "propane", "propylene", "ethane", "ethylene", "methane", "nitrogen"])
      expect(html, f).toContain(`>${f}</td>`);
    expect(html).toContain("Work per kW of cold: Carnot and real coefficient of performance");
    expect(html).toContain("Heat pump raising heat from a source at 20 °C to 80 °C");
    //  The fixed column of Example 7: 288.15 K and 358.15 K, Carnot 5.12, 2.56 at half of Carnot.
    const h = heatPumpPrice(20 + KELVIN, 80 + KELVIN, 5, 5, 0.5)!;
    expect(html).toContain(">288.15 / 358.15<");
    expect(html).toContain(`>${Number(h.carnotCop.toPrecision(3))}<`);
    expect(html).toContain(`>${Number(h.heatPerWork.toPrecision(3))}<`);
  });
  it("every card says where its numbers come from", () => {
    const cards = (html.match(/data-example="\d"/g) ?? []).length + 1; // the nine examples and the figure
    expect((html.match(/data-origin/g) ?? []).length).toBeGreaterThanOrEqual(cards);
  });
});

describe("the price of cold: evaporate below, condense above", () => {
  it("Tc 8 C, 5 K, condensing 35 C: Carnot 276.15/32, 4.3148 at 0.5, 0.2317 kW/kW", () => {
    const p = coldPrice(8 + KELVIN, 5, 35 + KELVIN, 0.5)!;
    expect(p.tEvap).toBeCloseTo(276.15, 9);
    expect(p.carnotCop).toBeCloseTo(276.15 / 32, 9);
    expect(p.cop).toBeCloseTo(4.3148, 3);
    expect(p.electricityPerCold).toBeCloseTo(0.2317, 3);
  });
  it("the ammonia record's own point: 239.82 K to 308.15 K at 0.5 gives its COP 1.75", () => {
    const p = coldPrice(239.82 + 5, 5, 308.15, 0.5)!;
    expect(p.carnotCop).toBeCloseTo(3.5097, 4);
    expect(p.cop).toBeCloseTo(1.755, 3);
  });
  it("no silent clamp: an evaporator at or above the condenser has no price", () => {
    expect(coldPrice(40 + KELVIN, 5, 35 + KELVIN, 0.5)).toBeNull();
    expect(cycleCarnotCop(308.15, 308.15)).toBeNull();
  });
});

describe("the heat pump that raises heat", () => {
  it("20 C to 80 C, 5 K each side: 288.15 K, 358.15 K, Carnot 5.116, 2.56 at 0.5; heat = cold + work", () => {
    const h = heatPumpPrice(20 + KELVIN, 80 + KELVIN, 5, 5, 0.5)!;
    expect(h.tEvap).toBeCloseTo(288.15, 9);
    expect(h.tCond).toBeCloseTo(358.15, 9);
    expect(h.carnotCop).toBeCloseTo(358.15 / 70, 9);
    expect(h.carnotCop).toBeCloseTo(5.116, 3);
    expect(h.heatPerWork).toBeCloseTo(2.558, 3);
    expect(h.heatPerWork).toBeCloseTo(h.coldPerWork + 1, 12);
  });
  it("is undefined when the source is hotter than the delivery", () => {
    expect(heatPumpPrice(100 + KELVIN, 80 + KELVIN, 5, 5, 0.5)).toBeNull();
  });
});

describe("the refrigerant ladder (catalogue Tb and Tc)", () => {
  it("falls in boiling point, and the two rules follow", () => {
    const tb = REFRIGERANTS.map((r) => r.tb);
    expect([...tb].sort((a, b) => b - a)).toEqual(tb);
    const by = (n: string) => REFRIGERANTS.find((r) => r.name === n)!;
    expect(coldestEvaporator(by("ammonia"))).toBeCloseTo(239.82, 2);
    expect(canCondenseAt(by("ammonia"), 308.15)).toBe(true);
    expect(canCondenseAt(by("ethane"), 308.15)).toBe(false); // Tc 305.32 K
    expect(canCondenseAt(by("propane"), 308.15)).toBe(true);
  });
});
