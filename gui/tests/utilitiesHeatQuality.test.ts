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
  "Utilities and the quality of heat": the registry entry, the closed-form
  arithmetic against hand values, the steam saturation temperature against
  the two anchors the water record prints (SR1-86 Table 1: 101325 Pa at
  373.1243 K; the critical point), and the lesson's shape.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";

import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import {
  KELVIN, WATER_CRITICAL, carnotFactor, exchanger, idealCop, idealWorkPerCold,
  lmtd, realWorkPerCold, tsatWater, coldPrice, cycleCarnotCop, heatPumpPrice,
  REFRIGERANTS, canCondenseAt, coldestEvaporator,
} from "../src/ui/methods/utilitiesHeatMath.js";
import {
  UTILITIES_LIMITS, UTILITIES_QUIZ, UTILITIES_STEPS,
} from "../src/ui/methods/utilitiesHeatLesson.js";
import { texParses } from "../src/ui/methods/lessonTex.js";

describe("the registry entry", () => {
  it("is live, notes-kind, and says money is not shown", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "utilities-heat-quality");
    expect(e, "the tool left the registry").toBeTruthy();
    expect(e!.status).toBe("live");
    expect(e!.kind).toBe("notes");
    expect(e!.label).toBe("Utilities and the quality of heat");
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

describe("chapter 3: steam saturation from the water record's equation", () => {
  it("reproduces SR1-86's 101325 Pa at 373.1243 K to a few mK", () => {
    expect(Math.abs((tsatWater(101325) as number) - 373.1243)).toBeLessThan(5e-3);
  });
  it("returns the critical temperature at the critical pressure and refuses above it", () => {
    expect(Math.abs((tsatWater(WATER_CRITICAL.P) as number) - WATER_CRITICAL.T)).toBeLessThan(1e-3);
    expect(tsatWater(WATER_CRITICAL.P * 1.01)).toBeNull();
    expect(tsatWater(1)).toBeNull(); // below the triple point
  });
  it("rises with pressure", () => {
    expect(tsatWater(10e5) as number).toBeGreaterThan(tsatWater(3e5) as number);
  });
});

describe("chapter 4: the recovery exchanger", () => {
  const base = { thIn: 453.15, thTarget: 313.15, cph: 10, tcIn: 333.15, cpc: 10, u: 0.5 };
  it("balanced streams: both ends sit at dTmin, LMTD = dTmin, A = Q/(U dTmin)", () => {
    const r = exchanger({ ...base, dtMin: 20 });
    expect(r.qRecovered).toBeCloseTo(10 * (453.15 - 333.15 - 20), 9);
    expect(r.lmtd).toBeCloseTo(20, 9);
    expect(r.area).toBeCloseTo(r.qRecovered / (0.5 * 20), 9);
    expect(r.qCooling).toBeCloseTo(10 * (r.thOut - 313.15), 9);
  });
  it("a smaller minimum approach recovers more heat and needs more area", () => {
    const a = exchanger({ ...base, dtMin: 30 });
    const b = exchanger({ ...base, dtMin: 5 });
    expect(b.qRecovered).toBeGreaterThan(a.qRecovered);
    expect(b.area).toBeGreaterThan(a.area);
    expect(b.qCooling).toBeLessThan(a.qCooling);
  });
  it("closes the heat balance on both streams and refuses an impossible approach", () => {
    const r = exchanger({ ...base, cpc: 25, dtMin: 10 });
    expect(r.qRecovered).toBeCloseTo(10 * (453.15 - r.thOut), 9);
    expect(r.qRecovered).toBeCloseTo(25 * (r.tcOut - 333.15), 9);
    expect(exchanger({ ...base, dtMin: 200 }).feasible).toBe(false);
  });
  it("the log mean tends to the common difference", () => {
    expect(lmtd(20, 20.0000001)).toBeCloseTo(20, 6);
    expect(lmtd(10, 40)).toBeCloseTo(30 / Math.log(4), 12);
  });
});

describe("the lesson", () => {
  it("has five steps, every equation parses, the quiz points at real steps", () => {
    expect(UTILITIES_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    for (const s of UTILITIES_STEPS) {
      if (s.formula) expect(texParses(s.formula), `step ${s.n}`).toBe(true);
    }
    for (const q of UTILITIES_QUIZ) {
      for (const n of q.steps) expect(UTILITIES_STEPS.some((s) => s.n === n)).toBe(true);
    }
    expect(UTILITIES_LIMITS.some((l) => l.id === "chemistry-is-text")).toBe(true);
  });
  it("labels the inputs as the student's, and states no price", () => {
    const all = UTILITIES_STEPS.map((s) => s.body).join(" ");
    expect(all).toContain("YOUR");
    expect(all.toLowerCase()).not.toContain("eur/");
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
