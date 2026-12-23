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
  steamCycleEquipment -- the chapter "Inside the boiler, the condensers and the
  deaerator" (tool id `steam-cycle-equipment`; BACKLOG C1005, slice S2).
  What these tests hold:
    (a) the chapter as data: eleven steps in order, no digit of a run in the prose,
        the limits name their engine requests;
    (b) the page arithmetic: shares add to one, the gap and the margin are the
        differences of the rows, a crossed row is not a boiler, the chain equals the
        steam-cycle case's boiler duty, the engine's controlling code is the largest
        resistance, the sweeps are intensive in the air, the residual x vent product
        is constant;
    (c) the quiz keys equal the rows and the predictions agree with them;
    (d) the page renders, every repeated number is the same row, the banner of the
        drawings is on the page;
    (e) the wiring: the registry entry exists and is live.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { beforeAll, describe, expect, it } from "vitest";

import { commitPrediction } from "../src/ui/methods/lessonPredict.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { STEAM_EQUIPMENT_LIMITS, STEAM_EQUIPMENT_OPENING, STEAM_EQUIPMENT_STEPS } from "../src/ui/methods/steamCycleEquipmentLesson.js";
import { PREDICTIONS, SteamCycleEquipmentTool, steamEquipmentBlocks } from "../src/ui/methods/SteamCycleEquipmentTool.js";
import { STEAM_EQUIPMENT_QUIZ } from "../src/ui/methods/steamCycleEquipmentQuiz.js";
import { OWN_GAS_PER_WATER, boilerRow, condenser02Row, condenser03Row, deaeratorRow, fmtPower, residualVentProduct } from "../src/ui/methods/steamCycleEquipmentFacts.js";
import {
  AIR_VALUES, COOLANT_VALUES, CROSSED_SENTENCE, GAS_VALUES, SECTIONS, SHIPPED_AIR, SHIPPED_COOLANT_K, STEAM_VALUES, airRatios, controllingOf, crossedRow, dutyFraction,
  exhaustingAreaM2, gapAtBoiling, isBoiler, largestResistance, problemRows, productSpread, rankineCheck, stoppedCoolants, sectionShares, stackMarginK,
  uaDtKW, waterDutyKW, zoneReduction, distribution,
} from "../src/ui/methods/steamCycleEquipmentChapterFacts.js";

const html = (): string => renderToStaticMarkup(
  createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(SteamCycleEquipmentTool))));
const g4 = (v: number): string => String(Number(v.toPrecision(4)));

describe("(a) the chapter as data", () => {
  it("eleven steps in order, limits stating what is not treated, and no digit of a run in the prose", () => {
    expect(STEAM_EQUIPMENT_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(STEAM_EQUIPMENT_OPENING.length).toBeGreaterThan(200);
    const prose = STEAM_EQUIPMENT_STEPS.map((s) => s.title + s.body + (s.note ?? "")).join(" ") + STEAM_EQUIPMENT_OPENING;
    expect(prose.replace(/\bE\d+\b/g, "")).not.toMatch(/\d/);   // an engine request id (E1...) is a name, not a result
    const limits = STEAM_EQUIPMENT_LIMITS.map((l) => l.body).join(" ");
    for (const w of ["cannot rate a side that changes phase", "no energy check", "blowdown", "film coefficient", "cannot handle", "pinch point"]) {
      expect(limits + STEAM_EQUIPMENT_STEPS.map((s) => s.body + (s.note ?? "")).join(" ")).toContain(w);
    }
  });
  it("the blocks follow the steps", () => {
    const keys = ["roundtrip", "sections", "tq", "crossed", "resistance", "coolant", "air", "oxygen", "henry", "vent", "closures", "problems"] as const;
    const b = steamEquipmentBlocks(Object.fromEntries(keys.map((k) => [k, "x"])) as never);
    expect(b.map((x) => x.title)).toEqual(STEAM_EQUIPMENT_STEPS.map((s) => s.title));
  });
  it("homes: eight concepts, each defined once", () => {
    const ids = STEAM_EQUIPMENT_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(ids.sort()).toEqual(["air-blanketing", "deaerator", "deaerator-vent", "economiser", "evaporator-section", "hotwell", "superheater", "surface-condenser"]);
  });
});

describe("(b) the arithmetic", () => {
  it("the shares add to one and the sum of the sections is the table's water duty", () => {
    for (const g of GAS_VALUES) {
      const r = boilerRow(g)!, sh = sectionShares(r);
      expect(SECTIONS.reduce((a, s) => a + sh[s], 0)).toBeCloseTo(1, 12);
      expect(waterDutyKW(r)).toBeCloseTo(r.water_Q_kW, 6);
      for (const s of SECTIONS) expect(sh[s]).toBeCloseTo(r.shares[s], 12);
      expect(r.tq.water[r.tq.water.length - 1]!.Q_kW).toBeCloseTo(waterDutyKW(r), 6);
    }
  });
  it("the water side is the same at every gas flow; the stack rises with the gas", () => {
    const lo = boilerRow(GAS_VALUES[0]!)!, hi = boilerRow(GAS_VALUES[GAS_VALUES.length - 1]!)!;
    for (const s of SECTIONS) expect(lo.sections[s].Q_kW / hi.sections[s].Q_kW).toBeCloseTo(1, 6);
    expect(hi.stack_T_K).toBeGreaterThan(lo.stack_T_K);
    expect(gapAtBoiling(hi)).toBeGreaterThan(gapAtBoiling(lo));
  });
  it("a crossed row is not a boiler; every offered row is; the engine's second-law line reports the crossed one", () => {
    for (const g of GAS_VALUES) expect(isBoiler(boilerRow(g)!)).toBe(true);
    const x = crossedRow();
    expect(isBoiler(x)).toBe(false);
    expect(stackMarginK(x)).toBeLessThan(0);
    expect(x.laws.secondLaw).toBe("VIOLATES");
    expect(x.laws.mass).toBe("HOLDS"); expect(x.laws.energy).toBe("HOLDS");
    for (const g of GAS_VALUES) expect(Object.values(boilerRow(g)!.laws).every((v) => v === "HOLDS")).toBe(true);
    expect(CROSSED_SENTENCE).toContain("not a boiler");
  });
  it("the chain at rankine05's feedwater equals that case's golden boiler duty (R9)", () => {
    const r = rankineCheck();
    expect(r.relative).toBeLessThan(1e-8);
  });
  it("the engine's controlling code is the largest resistance; U A dT is the engine's cross-check row", () => {
    for (const t of COOLANT_VALUES) {
      const c = condenser02Row(t)!;
      expect(RESISTANCES_OK(c)).toBe(true);
      expect(Math.abs(uaDtKW(c) / c.Q_UAdT_kW - 1)).toBeLessThan(1e-3);
    }
    const c = condenser02Row(SHIPPED_COOLANT_K)!;
    expect(dutyFraction(c)).toBeGreaterThan(0.999);
    expect(dutyFraction(condenser02Row(COOLANT_VALUES[COOLANT_VALUES.length - 1]!)!)).toBeLessThan(dutyFraction(c));
  });
  it("the coolant stops are the engine's sentences and name an area below the bundle's", () => {
    const refused = stoppedCoolants();
    expect(refused.length).toBeGreaterThanOrEqual(1);
    for (const r of refused) {
      const a = exhaustingAreaM2(r.message);
      expect(a).not.toBeNull();
      expect(a!).toBeLessThan(condenser02Row(SHIPPED_COOLANT_K)!.area);
    }
  });
  it("the air sweep is intensive in the air: the vent grows with it, the quotients stay", () => {
    const first = AIR_VALUES[0]!, last = AIR_VALUES[AIR_VALUES.length - 1]!;
    const r = airRatios(last, first)!;
    expect(r.vent / (last / first)).toBeCloseTo(1, 3);
    expect(r.steamPerAirCold).toBeCloseTo(1, 6);
    expect(r.steamPerAirMain).toBeCloseTo(1, 6);
    expect(r.hotwellO2).toBeCloseTo(1, 3);
    expect(zoneReduction(condenser03Row(SHIPPED_AIR)!)).toBeGreaterThan(5);
  });
  it("steam per air is the water-over-air quotient of the vent's composition rows", () => {
    const a = condenser03Row(SHIPPED_AIR)!, c = a.streams.ventOut.composition;
    const q = c.water! / ((c.O2 ?? 0) + (c.N2 ?? 0));
    expect(q / a.steam_per_mole_air.ventOut!).toBeCloseTo(1, 6);
  });
  it("the deaerator: residual x vent is constant within one per cent, the distribution ratio is large", () => {
    expect(productSpread()).toBeLessThan(0.01);
    const d = deaeratorRow(85)!;
    expect(distribution(d, "O2")).toBeGreaterThan(1e3);
    expect(residualVentProduct(d)).toBeCloseTo(d.residual_ug_per_kg.O2 * d.vent_kmol_h, 9);
  });
});
function RESISTANCES_OK(c: NonNullable<ReturnType<typeof condenser02Row>>): boolean { return controllingOf(c) === largestResistance(c); }

describe("(c) the quiz and the predictions", () => {
  it("twelve questions, keys inside the options, every step named exists", () => {
    expect(STEAM_EQUIPMENT_QUIZ.length).toBeGreaterThanOrEqual(10);
    const steps = new Set(STEAM_EQUIPMENT_STEPS.map((x) => x.n));
    for (const q of STEAM_EQUIPMENT_QUIZ) {
      expect(q.correct).toBeGreaterThanOrEqual(0);
      expect(q.correct).toBeLessThan(q.options.length);
      expect(new Set(q.options).size).toBe(q.options.length);
      for (const n of q.steps) expect(steps.has(n)).toBe(true);
    }
  });
  it("the keys are the rows' answers", () => {
    const by = Object.fromEntries(STEAM_EQUIPMENT_QUIZ.map((q) => [q.id, q.options[q.correct]]));
    expect(by["se-largest-section"]).toBe("the evaporator section");
    expect(by["se-latent-row"]).toBe("the section also heats the water over the last kelvin below boiling");
    expect(by["se-water-duties"]).toBe("they stay the same");
    expect(by["se-stack"]).toBe("it rises");
    expect(by["se-crossed"]).toBe("the run finishes but reports that the second law is violated");
    expect(by["se-controlling"]).toBe("coolant side");
    expect(by["se-warm-coolant"]).toBe("more of the feed is left uncondensed");
    expect(by["se-air-zone"]).toBe(`about ${Math.round(zoneReduction(condenser03Row(SHIPPED_AIR)!))} times`);
    expect(by["se-air-doubling"]).toContain("stay the same");
    expect(by["se-henry-ratio"]).toBe(`about ten to the power ${Math.round(Math.log10(distribution(deaeratorRow(85)!, "O2")))}`);
    expect(by["se-vent-product"]).toBe("it is constant to within one per cent");
    expect(by["se-not-judged"]).toBe("energy");
  });
  it("the predictions agree with the rows", () => {
    expect(PREDICTIONS.map((p) => p.observed)).toEqual([0, 2, 0, 0]);
  });
  it("the problems' rows agree with the table", () => {
    const r = problemRows();
    expect(r.boiler.sharesPct.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 9);
    expect(Math.abs(r.condenser.uaDtMW / r.condenser.engineMW - 1)).toBeLessThan(1e-3);
    expect(Math.abs(r.deaerator.ventRatio / r.deaerator.residualRatio - 1)).toBeLessThan(0.01);
    expect(r.deaerator.spreadPct).toBeLessThan(1);
  });
});

describe("(d) one quantity, one value, and the page renders", () => {
  beforeAll(() => { for (const p of PREDICTIONS) commitPrediction(p.id, p.observed ?? 0); });
  it("the opening's duty and stack are the sections card's rows", () => {
    const r = boilerRow(OWN_GAS_PER_WATER)!, out = html();
    expect(out.split(fmtPower(waterDutyKW(r))).length - 1).toBeGreaterThanOrEqual(2);
    expect(out.split(g4(r.stack_T_K)).length - 1).toBeGreaterThanOrEqual(3);
  });
  it("the cards are on the page, marked, and the drawing says it is a schematic", () => {
    const out = html();
    for (const c of ["roundtrip", "sections", "tq", "crossed", "resistance", "coolant", "air", "oxygen", "henry", "vent", "closures", "problems"]) expect(out).toContain(`data-card="${c}"`);
    expect(out).toContain("schematic");
    for (const f of ["roundtrip", "tq", "resistances", "residual"]) expect(out).toContain(`data-figure="${f}"`);
    for (const p of ["p1", "p2", "p3"]) expect(out).toContain(`data-problem="${p}"`);
  });
  it("the crossed exhibit carries the page's sentence and the shipped row does not", () => {
    const out = html();
    expect(out).toContain(`data-verdict="crossed">${CROSSED_SENTENCE}`);
    expect(out).toContain('data-verdict="knob">a boiler');
  });
  it("the knob grids are the recorded ones", () => {
    expect(STEAM_VALUES.length).toBeGreaterThanOrEqual(6);
    expect(GAS_VALUES[0]).toBeGreaterThanOrEqual(1.4 - 1e-9);
  });
});

describe("(e) the wiring", () => {
  it("the registry entry exists and is live", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "steam-cycle-equipment");
    expect(e).toBeDefined();
    expect(e?.status).toBe("live");
    expect(e?.theory).toBe("sec:steam-cycle-equipment");
  });
});
