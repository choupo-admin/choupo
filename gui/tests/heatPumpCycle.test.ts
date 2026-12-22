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
  heatPumpCycle -- the chapter "How a heat pump works" (tool id `heat-pump-cycle`,
  C776 slices A1-A3).  Defects caught:
    (a) a result number typed in the prose; the steps out of order or the mechanism
        not first (decision 8);
    (b) the facts reading anything but the recorded native runs: the work, the duties,
        the vapour fraction, the COP and the Carnot bounds reproduce the README's table
        to the digits shown (fixtures c776_heatpump_*.json, real engine output);
    (c) the identities: the loop sums to zero, the valve conserves the enthalpy, the
        lever rule reproduces the engine's vapour fraction, COP_h = COP_c + 1, the
        evaporator duty equals m (hV - hL) of the properties case, the pressures of the
        two cases are one number, the run stays below its Carnot bound;
    (d) one quantity, one value: the COP is ONE function, shared with the column
        chapter (copArithmetic.ts); the page shows the same text everywhere;
    (e) the wiring: the entry exists, is planned and mounted.
\*---------------------------------------------------------------------------*/

import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { carnotCooling, carnotHeating, copValue } from "../src/ui/methods/copArithmetic.js";
import { HeatPumpCycleTool, heatPumpBlocks, type HeatPumpRuns } from "../src/ui/methods/HeatPumpCycleTool.js";
import {
  COND_ROW, EVAP_ROW, VALVE, boundaryResidual, carnot, carnotFraction, cops, energy, evaporatorFromProperties, kpi,
  leverRule, loopSum, saturationRow, state,
} from "../src/ui/methods/heatPumpCycleFacts.js";
import { HEATPUMP_LIMITS, HEATPUMP_OPENING, HEATPUMP_STEPS } from "../src/ui/methods/heatPumpCycleLesson.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { AMMONIA_CASE, CYCLE, DOME, RECORDED_RUNS, golden, sameTo } from "./heatPumpFixtures.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { coilKW, workKW } from "../src/ui/methods/notVillainFacts.js";

describe("(a) the chapter as data", () => {
  it("twenty-two steps (the cycle, the fluid comparison and the law between the working fluid and the butane splitter), the mechanism first, with limits and an opening, and no digit of a run in the prose", () => {
    expect(HEATPUMP_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]);
    expect(HEATPUMP_STEPS[0]!.title).toMatch(/boils cold and condenses hot/);
    expect(HEATPUMP_LIMITS.length).toBeGreaterThan(2);
    expect(HEATPUMP_OPENING.length).toBeGreaterThan(200);
    const prose = HEATPUMP_STEPS.filter((s) => s.n <= 10 || s.n === 22).map((s) => s.body + (s.note ?? "")).join(" ") + HEATPUMP_OPENING;
    expect(prose).not.toMatch(/\d/);
    expect(prose).not.toMatch(/\b(you|your)\b/i);
  });
  it("the homes are declared by the steps that decided them: five of the cycle, six of the law, two of the fluid comparison", () => {
    const ids = HEATPUMP_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id)).sort();
    expect(ids).toEqual(["co2-equivalent", "coefficient-of-performance", "fluorinated-greenhouse-gas", "global-warming-potential", "heat-pump", "hfc-phase-down",
      "natural-refrigerant", "refrigerant", "temperature-lift", "throttling", "transcritical-cycle", "vapour-compression-cycle", "volumetric-heating-capacity"]);
  });
  it("the law steps carry no pronoun of address", () => {
    const prose = HEATPUMP_STEPS.filter((s) => s.n >= 11 && s.n <= 21).map((s) => s.body + (s.note ?? "")).join(" ");
    expect(prose).not.toMatch(/\b(you|your)\b/i);
  });
  it("the blocks follow the steps", () => {
    const parts = Object.fromEntries(["mechanism", "devices", "energy", "cop", "carnot", "ts", "ph", "exergy", "utility", "fluid", "splitter", "lawIntro", "lawGwp", "lawMarket", "lawSafety", "lawMoving", "fluidCycles", "fluidSize", "fluidValve", "fluidDischarge", "fluidCo2", "fluidTradeoff", "problems"].map((k) => [k, k])) as never;
    const b = heatPumpBlocks(parts);
    expect(b.slice(0, 22).map((x) => x.title)).toEqual(HEATPUMP_STEPS.map((s) => s.title));
    expect(b[22]!.title).toBe("Open problems");
  });
});

describe("(b) the table of the case README, from the recorded run", () => {
  const e = energy(CYCLE);
  it("work and duties", () => {
    //  the golden rows of the case (1 kg/s), not retyped numbers: the fixture is the same run
    const g = (kind: string, name: string, key: string): number => golden(AMMONIA_CASE, kind, name, key);
    expect(sameTo(e.W!, g("kpi", "compressor", "W_shaft_kW"))).toBe(true);
    expect(sameTo(e.Qe!, g("kpi", "evaporator", "Q_kW"))).toBe(true);
    expect(sameTo(e.Qc!, g("kpi", "condenser", "Q_kW"))).toBe(true);
    expect(sameTo(kpi(CYCLE, "compressor", "T_out")!, g("kpi", "compressor", "T_out"))).toBe(true);
    expect(sameTo(kpi(CYCLE, "compressor", "T_out_isen")!, g("kpi", "compressor", "T_out_isen"))).toBe(true);
    expect(sameTo(kpi(CYCLE, VALVE.unit, "vf")!, g("kpi", "expansionValve", "vf"))).toBe(true);
    expect(sameTo(state(CYCLE, VALVE.inlet).m!, g("kpi", "expansionValve", "massFlow"))).toBe(true);
    expect(state(CYCLE, VALVE.inlet).m!).toBe(1);
  });
  it("COP and Carnot", () => {
    const c = cops(e), b = carnot(CYCLE);
    expect(c.cooling!).toBeCloseTo(3.647, 3);
    expect(c.heating!).toBeCloseTo(4.647, 3);
    expect(b.cooling!).toBeCloseTo(5.85, 2);
    expect(b.heating!).toBeCloseTo(6.85, 2);
    expect(carnotFraction(CYCLE)!).toBeCloseTo(0.6234, 3);
  });
});

describe("(c) the identities", () => {
  const e = energy(CYCLE);
  it("the loop sums to zero and the engine's boundary agrees", () => {
    expect(Math.abs(loopSum(e)!)).toBeLessThan(1e-3);
    expect(Math.abs(boundaryResidual(CYCLE)!)).toBeLessThan(1e-9);
  });
  it("the valve keeps the enthalpy and the lever rule gives the engine's vapour fraction", () => {
    const a = state(CYCLE, VALVE.inlet), b = state(CYCLE, VALVE.outlet);
    expect(Math.abs(a.h! - b.h!) / a.h!).toBeLessThan(1e-9);
    const ev = saturationRow(DOME, EVAP_ROW);
    expect(leverRule(b.h, ev.hL, ev.hV)!).toBeCloseTo(kpi(CYCLE, VALVE.unit, "vf")!, 4);
  });
  it("COP of heating is COP of cooling plus one", () => {
    const c = cops(e);
    expect(c.heating! - c.cooling!).toBeCloseTo(1, 6);
  });
  it("the evaporator duty is m (hV - hL) of the properties case, to 1e-6 relative", () => {
    const m = state(CYCLE, VALVE.inlet).m!;
    expect(Math.abs(m * evaporatorFromProperties(DOME)! - e.Qe!) / e.Qe!).toBeLessThan(1e-6);
  });
  it("the pressures of the two cases are one number", () => {
    expect(Math.abs(saturationRow(DOME, EVAP_ROW).psat! - state(CYCLE, VALVE.outlet).P!) / state(CYCLE, VALVE.outlet).P!).toBeLessThan(1e-6);
    expect(Math.abs(saturationRow(DOME, COND_ROW).psat! - state(CYCLE, VALVE.inlet).P!) / state(CYCLE, VALVE.inlet).P!).toBeLessThan(1e-6);
  });
  it("the run stays below its Carnot bound", () => {
    expect(cops(e).cooling!).toBeLessThan(carnot(CYCLE).cooling!);
    expect(cops(e).heating!).toBeLessThan(carnot(CYCLE).heating!);
  });
});

describe("(d) one quantity, one value", () => {
  it("the COP function is the column chapter's", () => {
    expect(copValue(coilKW(), workKW())).toBeCloseTo(10.396, 3);
    expect(cops(energy(CYCLE)).cooling).toBe(copValue(energy(CYCLE).Qe!, energy(CYCLE).W!));
  });
  it("the Carnot heating bound is the cooling bound plus one", () => {
    expect(carnotHeating(263.15, 308.15) - carnotCooling(263.15, 308.15)).toBeCloseTo(1, 12);
  });
  const html = renderToStaticMarkup(
    createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" },
      createElement(HeatPumpCycleTool as FC<{ runs?: HeatPumpRuns }>, { runs: RECORDED_RUNS }))));
  it("the opening and the cards show the same COP text", () => {
    const text = (n: number) => String(Number(n.toPrecision(4)));
    const c = cops(energy(CYCLE));
    expect(html).toContain(text(c.cooling!));
    expect(html).toContain(text(c.heating!));
    expect(html).toContain(text(carnot(CYCLE).cooling!));
  });
});

describe("(e) the wiring", () => {
  it("the entry is live and the tool carries the Theory section it names", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "heat-pump-cycle");
    expect(t?.status).toBe("live");
    expect(t?.theory).toBe("sec:heat-pump-cycle");
  });
});
