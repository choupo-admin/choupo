// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  C679 L4: the glass valve's pure mapping.  The scene reads the engine rows
 *  of throttleModel.ts and nothing else; the tint, the thermometer and the
 *  gauges are monotone and stop at the ends; without WebGL2 the drawing is
 *  chosen.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { P_OUT_BAR, THROTTLE_BAR, pistonRow, valveRow, type OpSource } from "../src/ui/methods/experiments/throttleModel.js";
import {
  GAUGE_ARC, P_HIGH_MAX, P_LOW_MAX, chooseView, gaugeAngle, readout, sceneState, thermoFraction, tintPosition,
} from "../src/ui/methods/experiments/throttle3d/throttleScene.js";
import { probeWebGL2 } from "../src/ui/glassLab/webglProbe.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const fx = JSON.parse(readFileSync(join(REPO, "gui", "tests", "fixtures", "c679_throttle.json"), "utf-8")) as { ops: Record<string, Record<string, number>> };
const src: OpSource = (n) => fx.ops[n];

describe("the instruments", () => {
  it("the tint, the thermometer and the gauges are monotone and stop at the ends", () => {
    const Ts = [100, 150, 266, 300, 350];
    for (let i = 1; i < Ts.length; i++) {
      expect(tintPosition(Ts[i]!)).toBeGreaterThan(tintPosition(Ts[i - 1]!));
      expect(thermoFraction(Ts[i]!)).toBeGreaterThan(thermoFraction(Ts[i - 1]!));
    }
    expect(thermoFraction(900)).toBe(1);
    expect(thermoFraction(Number.NaN)).toBe(0);
    for (const max of [P_HIGH_MAX, P_LOW_MAX]) {
      expect(gaugeAngle(0, max)).toBe(GAUGE_ARC.from);
      expect(gaugeAngle(max, max)).toBe(GAUGE_ARC.to);
      expect(gaugeAngle(0.5 * max, max)).toBeGreaterThan(gaugeAngle(0.25 * max, max));
      expect(gaugeAngle(3 * max, max)).toBe(gaugeAngle(max, max));
    }
  });
});

describe("the scene state is the engine's", () => {
  it("every gas and pressure of the case: the readings equal the rows, the high side is above the low side", () => {
    for (const gas of ["N2", "H2", "CO2"] as const) {
      const piston = pistonRow(src, gas);
      for (const bar of THROTTLE_BAR[gas]) {
        const v = valveRow(src, gas, bar)!;
        const s = sceneState(v, piston, P_OUT_BAR);
        expect([s.Tin, s.Tout, s.Pin, s.Pout]).toEqual([v.Tin, v.Tout, bar * 1e5, P_OUT_BAR * 1e5]);
        expect(s.Pin).toBeGreaterThan(s.Pout);
        expect(s.Pin).toBeLessThanOrEqual(P_HIGH_MAX);
        expect(thermoFraction(s.Tin)).toBeGreaterThan(0);
        expect(thermoFraction(s.Tout)).toBeLessThan(1);
        expect(s.hasPiston).toBe(1);
        expect(s.Tpis).toBe(piston!.Tout);
      }
    }
  });
  it("the gas that cools reads colder on the low side; the tint follows the temperature", () => {
    const v = valveRow(src, "N2", 200)!;
    const s = sceneState(v, null, P_OUT_BAR);
    expect(s.Tout).toBeLessThan(s.Tin);
    expect(tintPosition(s.Tout)).toBeLessThan(tintPosition(s.Tin));
    expect(s.hasPiston).toBe(0);
    expect(readout(s).map((r) => r.label)).toEqual(["upstream", "downstream, valve"]);
    expect(readout(sceneState(v, pistonRow(src, "N2"), P_OUT_BAR)).map((r) => r.label)).toContain("reversible piston, outlet");
  });
});

describe("fallback", () => {
  it("the drawing is chosen without WebGL2, the glass with it", () => {
    expect(chooseView({ webgl2: probeWebGL2(() => ({ getContext: () => null })) })).toBe("fallback");
    expect(chooseView({ webgl2: probeWebGL2(() => ({ getContext: () => ({}) })) })).toBe("3d");
    expect(chooseView({ webgl2: true, startError: true })).toBe("fallback");
  });
});
