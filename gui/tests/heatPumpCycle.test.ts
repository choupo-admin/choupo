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
  C776 slice A1).  Defects caught:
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

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement, type FC } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { extractStructured } from "../src/adapters/WasmAdapter.js";
import type { RunResult } from "../src/adapters/SolverAdapter.js";
import type { CaseFiles } from "../src/case/types.js";
import { carnotCooling, carnotHeating, copValue } from "../src/ui/methods/copArithmetic.js";
import { HeatPumpCycleTool, heatPumpBlocks } from "../src/ui/methods/HeatPumpCycleTool.js";
import {
  COND_ROW, EVAP_ROW, VALVE, boundaryResidual, carnot, carnotFraction, cops, energy, evaporatorFromProperties, kpi,
  leverRule, loopSum, saturationRow, state,
} from "../src/ui/methods/heatPumpCycleFacts.js";
import { HEATPUMP_LIMITS, HEATPUMP_OPENING, HEATPUMP_STEPS } from "../src/ui/methods/heatPumpCycleLesson.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { coilKW, workKW } from "../src/ui/methods/notVillainFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
type Fixture = { exit: number; result?: unknown; files: Record<string, string> };

function run(name: string): RunResult {
  const fx = JSON.parse(readFileSync(join(HERE, "fixtures", name), "utf-8")) as Fixture;
  expect(fx.exit).toBe(0);
  const log = `<<<Choupo:result-begin>>>\n${JSON.stringify(fx.result)}\n<<<Choupo:result-end>>>`;
  const ex = extractStructured(log, { thermoPackage: {}, controlDict: {}, flowsheet: { units: [
    { in: "liquidHP", outputs: ["twoPhaseLP"] }, { in: "twoPhaseLP", outputs: ["vapourLP"] },
    { in: "vapourLP", outputs: ["vapourHP"] }, { in: "vapourHP", outputs: ["liquidHP"] }] } } as unknown as CaseFiles);
  const reportFiles: Record<string, string> = {}, csvFiles: Record<string, string> = {};
  for (const [k, v] of Object.entries(fx.files)) (k.startsWith("reports/") ? reportFiles : csvFiles)[k] = v;
  return { status: "done", log: "", ...ex, reportFiles, csvFiles } as unknown as RunResult;
}
const CYCLE = run("c776_heatpump_base.json");
const DOME = run("c776_heatpump_dome.json");

describe("(a) the chapter as data", () => {
  it("five steps, the mechanism first, with limits and an opening, and no digit of a run in the prose", () => {
    expect(HEATPUMP_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    expect(HEATPUMP_STEPS[0]!.title).toMatch(/boils cold and condenses hot/);
    expect(HEATPUMP_LIMITS.length).toBeGreaterThan(2);
    expect(HEATPUMP_OPENING.length).toBeGreaterThan(200);
    const prose = HEATPUMP_STEPS.map((s) => s.body + (s.note ?? "")).join(" ") + HEATPUMP_OPENING;
    expect(prose).not.toMatch(/\d/);
    expect(prose).not.toMatch(/\b(you|your)\b/i);
  });
  it("the five homes are declared by the steps that decided them", () => {
    const ids = HEATPUMP_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id)).sort();
    expect(ids).toEqual(["coefficient-of-performance", "heat-pump", "temperature-lift", "throttling", "vapour-compression-cycle"]);
  });
  it("the blocks follow the steps", () => {
    const b = heatPumpBlocks({ mechanism: "a", devices: "b", energy: "c", cop: "d", carnot: "e" });
    expect(b.map((x) => x.title)).toEqual(HEATPUMP_STEPS.map((s) => s.title));
  });
});

describe("(b) the table of the case README, from the recorded run", () => {
  const e = energy(CYCLE);
  it("work and duties", () => {
    expect(e.W!).toBeCloseTo(5.064, 3);
    expect(e.Qe!).toBeCloseTo(18.467, 3);
    expect(e.Qc!).toBeCloseTo(-23.531, 3);
    expect(kpi(CYCLE, "compressor", "T_out")!).toBeCloseTo(402.88, 2);
    expect(kpi(CYCLE, "compressor", "T_out_isen")!).toBeCloseTo(373.51, 2);
    expect(kpi(CYCLE, VALVE.unit, "vf")!).toBeCloseTo(0.1634, 4);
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
      createElement(HeatPumpCycleTool as FC<{ result?: RunResult | null; dome?: RunResult | null }>, { result: CYCLE, dome: DOME }))));
  it("the opening and the cards show the same COP text", () => {
    const text = (n: number) => String(Number(n.toPrecision(4)));
    const c = cops(energy(CYCLE));
    expect(html).toContain(text(c.cooling!));
    expect(html).toContain(text(c.heating!));
    expect(html).toContain(text(carnot(CYCLE).cooling!));
  });
});

describe("(e) the wiring", () => {
  it("the entry exists, is planned, and the tool carries the Theory section it names", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "heat-pump-cycle");
    expect(t?.status).toBe("planned");
    expect(t?.theory).toBe("sec:heat-pump-cycle");
  });
});
