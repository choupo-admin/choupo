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
-------------------------------------------------------------------------------
  waterSaturation.test.ts -- the saturation line two chapters read at the
  position of a control is the ENGINE's recorded rows (C633 criterion 6,
  items A2 and A4), and the one step the page adds between two rows is far
  inside the uncertainty of the rows.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import curve from "../src/case/waterSaturationCurve.json";
import {
  isRecordedTemperature, psatRecorded, SATURATION_RANGE, SATURATION_RECORDER, SATURATION_ROWS, SATURATION_WITNESS,
  tsatRecorded,
} from "../src/case/waterSaturation.js";
import { psatWater, STORY_SENSORS, WAGNER } from "../src/ui/methods/faultDiagnosisMath.js";
import { tsatWater } from "../src/ui/methods/utilitiesHeatMath.js";

const ROOT = resolve(__dirname, "../..");
const text = (rel: string): string => readFileSync(resolve(ROOT, rel), "utf8");
const golden = (dir: string, op: string, key: string): number => {
  const ln = text(`${dir}/expected`).split("\n").find((l) => {
    const c = l.trim().split(/\s+/);
    return c[1] === op && c[2] === key;
  });
  if (!ln) throw new Error(`no golden row ${op} ${key}`);
  return Number(ln.trim().split(/\s+/)[3]);
};

describe("the recorded saturation line", () => {
  it("is the rows the recorder wrote from its witness case, increasing in T and in psat", () => {
    expect(SATURATION_ROWS.length).toBe(curve.stretches.reduce((s, x) => s + x.n, 0));
    for (let i = 1; i < SATURATION_ROWS.length; i++) {
      expect(SATURATION_ROWS[i]![0]).toBeGreaterThan(SATURATION_ROWS[i - 1]![0]);
      expect(SATURATION_ROWS[i]![1]).toBeGreaterThan(SATURATION_ROWS[i - 1]![1]);
    }
    const dict = text(`tutorials/${SATURATION_WITNESS}/system/propsDict`);
    expect(dict).toMatch(/name\s+dome;\s+type\s+steamTables;\s+saturation/);
    expect(text(SATURATION_RECORDER)).toContain(SATURATION_WITNESS.split("/").pop()!);
  });
  it("a temperature that is a row returns the row itself", () => {
    for (const [T, P] of SATURATION_ROWS) expect(psatRecorded(T)).toBe(P);
    expect(psatRecorded(SATURATION_RANGE.Tmin - 1)).toBeNaN();
    expect(psatRecorded(SATURATION_RANGE.Tmax + 1)).toBeNaN();
  });
  it("the step between two rows: a row left out is recovered from its two neighbours within 5e-5 of the pressure", () => {
    //  neighbours 2 K apart here, twice the spacing the pages read across: the pages' step is about four times smaller
    let worst = 0;
    for (let i = 1; i < SATURATION_ROWS.length - 1; i++) {
      const [lo, mid, hi] = [SATURATION_ROWS[i - 1]!, SATURATION_ROWS[i]!, SATURATION_ROWS[i + 1]!];
      const w = (1 / mid[0] - 1 / lo[0]) / (1 / hi[0] - 1 / lo[0]);
      const est = Math.exp(Math.log(lo[1]) + w * (Math.log(hi[1]) - Math.log(lo[1])));
      worst = Math.max(worst, Math.abs(est / mid[1] - 1));
    }
    expect(worst).toBeLessThan(5e-5);
  });
  it("tsatRecorded inverts psatRecorded between rows", () => {
    for (const T of [300.004, 373.6, 455.55, 600.5, 646.9]) expect(tsatRecorded(psatRecorded(T))!).toBeCloseTo(T, 8);
  });
});

describe("held to the engine's golden rows (one quantity, one value)", () => {
  const STEAM = "tutorials/props/thermo/steamLevels01_utility_ladder_supercritical";
  it("the boiling temperature at 2.5, 11 and 41 bar is the golden Tsat_K of the steam-tables isobars within 1 mK", () => {
    for (const [op, bar] of [["tsatLP", 2.5], ["tsatMP", 11], ["tsatHP", 41]] as const)
      expect(Math.abs(tsatWater(bar * 1e5)! - golden(STEAM, op, "Tsat_K"))).toBeLessThan(1e-3);
  });
  it("the two formulations of the engine (the steam tables' rows, the water record's Wagner form) agree within 0.02 % of the pressure over the room temperatures", () => {
    //  the Wagner form is evaluated HERE, in the test, from the record's constants: the pages no longer evaluate it
    const wagner = (T: number): number => {
      const u = 1 - T / WAGNER.Tc;
      let s = 0;
      for (let i = 0; i < 6; i++) s += WAGNER.coefficients[i]! * Math.pow(u, WAGNER.exponents[i]!);
      return WAGNER.Pc * Math.exp((WAGNER.Tc / T) * s);
    };
    for (const [T, P] of SATURATION_ROWS.filter((r) => r[0] <= 333.15)) expect(Math.abs(wagner(T) / P - 1)).toBeLessThan(2e-4);
  });
});

describe("the pages read it", () => {
  it("fault-diagnosis: the two sensors of the story sit on recorded rows, so their p_sat is the engine's own number", () => {
    for (const s of STORY_SENSORS) {
      expect(isRecordedTemperature(s.T + 273.15)).toBe(true);
      expect(psatWater(s.T)).toBe(psatRecorded(s.T + 273.15));
    }
  });
  it("the two math modules evaluate no vapour-pressure equation of their own", () => {
    for (const f of ["gui/src/ui/methods/faultDiagnosisMath.ts", "gui/src/ui/methods/utilitiesHeatMath.ts"]) {
      const src = text(f);
      expect(src).not.toMatch(/WAGNER\.coefficients\[/);
      expect(src).toMatch(/(psat|tsat)Recorded\(/);
    }
  });
});
