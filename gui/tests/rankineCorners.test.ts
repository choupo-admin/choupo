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
  rankineCorners.test -- the 2^5 corners of the knob domain of the page
  `rankine-cycle` (C675 R3), each a native run of
  steady/power/rankine05_condensing_cycle recorded in fixtures/c675_corners.json
  (written 2026-12-14 by the sweep of the slice: 32 of 32 answered, exit 0, so
  no domain was narrowed; the low steam temperature is the boiler's saturation
  temperature of that run plus the page's margin).

  THE DEFECT IT WOULD HAVE CAUGHT: a knob end the engine refuses or answers
  with an impossible cycle (an efficiency above a Carnot bound, a negative
  entropy generation, a cycle that does not close), and a page whose facts
  disagree with the engine at the ends of a slider.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";

import { corners } from "./rankineFixtures.js";
import {
  KNOBS, carnotExtreme, carnotMean, cycleBalance, efficiency, entropyAccount, exhaustMoisture, parseCsv, quality,
  steamTemperatureMin,
} from "../src/ui/methods/rankineCycleFacts.js";

const C = corners();

describe("the 32 corners of the knob domain", () => {
  it("are all there, all distinct, and every corner is a knob end", () => {
    expect(C.runs).toHaveLength(32);
    expect(new Set(C.runs.map((c) => JSON.stringify(c.knobs))).size).toBe(32);
    for (const { knobs } of C.runs) {
      for (const k of KNOBS) {
        const v = knobs[k.id]!;
        if (k.id === "steamTemperature") expect(v === k.max || v > k.min).toBe(true);
        else expect([k.min, k.max]).toContain(v);
      }
    }
  });

  it("the low steam temperature of a corner is the page's bound from that run's own saturation temperature", () => {
    for (const { knobs, run } of C.runs) {
      const lo = steamTemperatureMin(run);
      if (knobs.steamTemperature !== 893.15) expect(knobs.steamTemperature).toBeCloseTo(lo, 2);
      else expect(lo).toBeLessThan(893.15);
    }
  });

  it("I1: the cycle closes, to the digits the engine prints", () => {
    for (const { knobs, run } of C.runs) {
      const b = cycleBalance(run);
      const scale = Math.abs(b.Qboiler!);
      expect(Math.abs(b.sum!) / scale, JSON.stringify(knobs)).toBeLessThan(1e-9);
      expect(Math.abs(b.boundaryResidual!) / scale, JSON.stringify(knobs)).toBeLessThan(1e-9);
    }
  });

  it("I2: efficiency <= Carnot at the mean temperature <= Carnot between the extremes", () => {
    for (const { knobs, run } of C.runs) {
      const e = efficiency(run)!, cm = carnotMean(run)!, ce = carnotExtreme(run)!;
      expect(e, JSON.stringify(knobs)).toBeGreaterThan(0);
      expect(e, JSON.stringify(knobs)).toBeLessThanOrEqual(cm * (1 + 1e-5));
      expect(cm, JSON.stringify(knobs)).toBeLessThanOrEqual(ce + 1e-9);
    }
  });

  it("I4: no device generates negative entropy beyond the ledger's own tolerance", () => {
    for (const { knobs, run } of C.runs) {
      const csv = run.reportFiles?.["reports/balances/entropyBalance_byUnit.csv"] ?? "";
      const t = parseCsv(csv);
      expect(t.rows.length, JSON.stringify(knobs)).toBeGreaterThanOrEqual(5);
      for (const row of t.rows)
        expect(Number(row["S_gen_W_per_K"]), `${row["unit"]} ${JSON.stringify(knobs)}`)
          .toBeGreaterThanOrEqual(-Number(row["tolerance_W_per_K"]));
      expect(entropyAccount(run).generated).toHaveLength(4);
    }
  });

  it("the exhaust is a state inside or on the dome and its moisture is the one function's", () => {
    for (const { run } of C.runs) {
      const x = quality(run)!;
      expect(x).toBeGreaterThan(0.5);
      expect(x).toBeLessThanOrEqual(1);
      expect(exhaustMoisture(run)!).toBeCloseTo(1 - x, 12);
    }
  });

  it("I3: with both efficiencies at 1 and a wet exhaust the efficiency is the Carnot efficiency of the mean temperature", () => {
    //  FOUND BY THE SWEEP: the identity needs the heat rejected at ONE temperature, i.e. an exhaust inside the
    //  dome.  A superheated exhaust (10 bar and 620 degC into 1 bar) is cooled to saturation first, the heat is
    //  rejected over a range and the efficiency lies below the Carnot value at the condensate temperature.
    const rev = C.runs.filter((c) => c.knobs.turbineEta === 1 && c.knobs.pumpEta === 1);
    const wet = rev.filter((c) => quality(c.run)! < 1), dry = rev.filter((c) => quality(c.run)! >= 1);
    expect(wet.length).toBeGreaterThan(0);
    for (const { knobs, run } of wet) expect(efficiency(run)!, JSON.stringify(knobs)).toBeCloseTo(carnotMean(run)!, 3);
    for (const { knobs, run } of dry) expect(efficiency(run)!, JSON.stringify(knobs)).toBeLessThan(carnotMean(run)!);
  });
});
