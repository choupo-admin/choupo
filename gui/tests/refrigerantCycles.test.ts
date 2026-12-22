/*---------------------------------------------------------------------------*\
  refrigerantCycles.test -- the recorded fluid comparison of the heat-pump
  chapter (C1011 L2/L3): every row of the table equals the golden rows of its
  case, the page quotients are the ones the chapter shows, the quiz keys follow
  the table.
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  CYCLES, CONDENSE_ANSWER, best, carnotShare, compared, copHeating, cycleRow, lawColumns, suctionPerMW, transcriticalRows,
} from "../src/ui/methods/refrigerantCyclesFacts.js";
import { HEATPUMP_FLUID_QUIZ, HEATPUMP_FLUID_PROBLEMS } from "../src/ui/methods/heatPumpCycleLesson.js";

const ROOT = join(__dirname, "..", "..", "tutorials");
const golden = (c: string): Map<string, number> => {
  const m = new Map<string, number>();
  for (const line of readFileSync(join(ROOT, c, "expected"), "utf-8").split("\n")) {
    const [kind, name, key, value] = line.trim().split(/\s+/);
    if (kind === "kpi" && value !== undefined) m.set(`${name}.${key}`, Number(value));
  }
  return m;
};
const close = (a: number, b: number | undefined): void => {
  expect(b).toBeDefined();
  expect(Math.abs(a - b!)).toBeLessThanOrEqual(1e-6 * Math.abs(b!) + 1e-9);
};

describe("recorded fluid cycles", () => {
  it("each row equals the goldens of its case", () => {
    expect(CYCLES.length).toBe(15);
    for (const r of CYCLES) {
      const g = golden(r.case);
      const hot = r.kind === "transcritical" ? "gasCooler" : "condenser";
      close(r.W_kW, g.get("compressor.W_shaft_kW"));
      close(r.T_discharge, g.get("compressor.T_out"));
      close(r.Q_evap_kW, g.get("evaporator.Q_kW"));
      close(-r.Q_hot_kW, g.get(`${hot}.Q_kW`));
      close(r.vf_valve, g.get("expansionValve.vf"));
      close(r.rho_suction, g.get("expansionValve.rho_V_out"));
      close(r.P_high_Pa, g.get("compressor.P_out"));
      //  the first law of the closed loop
      expect(Math.abs(r.W_kW + r.Q_evap_kW - r.Q_hot_kW)).toBeLessThanOrEqual(1e-4 * r.Q_hot_kW);
      for (const d of Object.values(r.destroyed_kW)) expect(d).toBeGreaterThanOrEqual(-1e-9 * r.W_kW);
    }
  });

  it("the compared fluids share one lift, and the reference row is heatPump01", () => {
    for (const r of compared()) expect([r.T_cold, r.T_hot]).toEqual([263.15, 308.15]);
    expect(cycleRow("ammonia-reference").case).toBe("steady/power/heatPump01_ammonia_cycle");
    for (const r of transcriticalRows()) expect(carnotShare(r)).toBeNull();
    expect(CONDENSE_ANSWER.exit).not.toBe(0);
  });

  it("the law columns follow the dated reading", () => {
    expect(lawColumns(cycleRow("propane")).belowLow).toBe(true);
    expect(lawColumns(cycleRow("r134a")).belowHigh).toBe(false);
    expect(lawColumns(cycleRow("r32"))).toMatchObject({ belowLow: false, belowHigh: true });
    expect(lawColumns(cycleRow("co2-90")).gwp).toBeNull();
  });

  it("quiz keys and problems are formed from the rows", () => {
    const [size, co2] = HEATPUMP_FLUID_QUIZ;
    const three = ["propane", "isobutane", "r32"].map(cycleRow);
    expect(size!.options[size!.correct]).toBe(best(three, suctionPerMW).name);
    expect(co2!.correct).toBe(0);
    const lines = HEATPUMP_FLUID_PROBLEMS[1]!.solution().join(" ");
    expect(lines).toContain(best(compared(), copHeating).name);
  });
});
