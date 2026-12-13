// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  C679 P1: the glass adiabatic piston's pure mapping.  The scene reads the
 *  PistonResult and nothing else: every resting state equals the engine's
 *  number, the needle and the thermometer are monotone, the lots add up, and
 *  without WebGL2 the drawing (the SVG bench) is chosen.  The oracle is the
 *  constant-heat-capacity gas of thermoExperiments.test.ts.
 */
import { describe, expect, it } from "vitest";
import { pistonRun, R_GAS, type PistonEngine, type PistonOp, type PistonSpec, type StateOut } from "../src/ui/methods/experiments/pistonModel.js";
import {
  DRAW, chooseView, gasHeight, gasTintPosition, gaugeAngle, lotThickness, makePlan, pistonY, platformTop, readout, thermoFraction,
} from "../src/ui/methods/experiments/piston3d/sceneParams.js";
import { probeWebGL2 } from "../src/ui/glassLab/webglProbe.js";

const CP = 29.176, T0 = 300, P0 = 1e5, S0 = 191.77;
const out = (T: number, P: number): StateOut => ({ T, P, H: CP * (T - T0), S: S0 + CP * Math.log(T / T0) - R_GAS * Math.log(P / P0), v: R_GAS * T / P, Cp_ig: CP });
const oracle: PistonEngine = async (ops: readonly PistonOp[]) => {
  const r: Record<string, StateOut> = {};
  for (const o of ops) r[o.name] = o.kind === "point" ? out(o.T, o.P) : o.kind === "ps" ? out(o.fromT * Math.pow(o.P / o.fromP, R_GAS / CP), o.P) : out(o.H / CP + T0, o.P);
  return r;
};
const spec = (Pext: number, steps: 1 | 2 | 4 | 8, ratio = 1): PistonSpec => ({ T1: 300, P1: 1e5, Pext, steps, volumeRatio: ratio });

describe("instruments", () => {
  it("the gauge angle is monotone in P and the thermometer height in T", () => {
    const Ps = [0, 1e5, 2e5, 5e5, 10e5, 12e5, 20e5];
    for (let i = 1; i < Ps.length - 1; i++) expect(gaugeAngle(Ps[i]!)).toBeGreaterThan(gaugeAngle(Ps[i - 1]!));
    expect(gaugeAngle(30e5)).toBe(gaugeAngle(12e5));       // the needle stops at the end of the dial
    const Ts = [200, 300, 575.6, 1030.2, 1200];
    for (let i = 1; i < Ts.length; i++) expect(thermoFraction(Ts[i]!)).toBeGreaterThan(thermoFraction(Ts[i - 1]!));
    expect(thermoFraction(Number.NaN)).toBe(0);
    for (let i = 1; i < Ts.length; i++) expect(gasTintPosition(Ts[i]!)).toBeGreaterThan(gasTintPosition(Ts[i - 1]!));
  });
  it("the piston stands higher for a larger volume and the platform clears the rim at the smallest", () => {
    expect(gasHeight(2, 4)).toBeLessThan(gasHeight(3, 4));
    expect(pistonY(4, 4)).toBeCloseTo(DRAW.floorY + DRAW.gasMax, 12);
    // the reversible end of the 1 -> 10 bar run is the smallest volume drawn
    expect(platformTop(pistonY(0.0048 / 0.0249, 1))).toBeGreaterThan(DRAW.rimY);
  });
});

describe("the plan reads the engine's numbers", () => {
  it("one sudden step: start and end are PistonResult's states, work and entropy are its differences", async () => {
    const r = await pistonRun(oracle, spec(10e5, 1));
    const plan = makePlan(r, false);
    expect(plan.frames).toHaveLength(2);
    const [a, b] = plan.frames.map((f) => f.state);
    expect([a!.T, a!.P, a!.v]).toEqual([r.start.T, r.start.P, r.start.v]);
    expect([b!.T, b!.P, b!.v]).toEqual([r.path[1]!.T, r.path[1]!.P, r.path[1]!.v]);
    expect(b!.work).toBeCloseTo(r.work, 9);
    expect(b!.sgen).toBeCloseTo(r.Sgen, 9);
    expect(a!.work).toBe(0);
    expect(plan.lots).toBe(1);
    expect(readout(b!).map((x) => x.label)).toEqual(["T", "P", "V", "W received", "S generated"]);
  });
  it("lot by lot: one frame per lot, each lot's state is the engine's, the lots sum to the whole load", async () => {
    for (const n of [2, 4, 8] as const) {
      const r = await pistonRun(oracle, spec(10e5, n));
      const plan = makePlan(r, false);
      expect(plan.frames).toHaveLength(n + 1);
      plan.frames.forEach((f, k) => { expect(f.state.T).toBe(r.path[k]!.T); expect(f.state.v).toBe(r.path[k]!.v); expect(f.state.dropped).toBe(k); });
      expect(plan.thickness.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
      expect(lotThickness(plan).every((t) => t >= 0.006)).toBe(true);
      // equal pressure ratio: each lot is heavier than the one before
      for (let k = 1; k < n; k++) expect(plan.thickness[k]!).toBeGreaterThan(plan.thickness[k - 1]!);
    }
  });
  it("the reversible way ends at the engine's reversible state, poured as sand", async () => {
    const r = await pistonRun(oracle, spec(10e5, 1));
    const plan = makePlan(r, true);
    expect(plan.sand).toBe(true);
    const e = plan.frames[1]!.state;
    expect(e.T).toBe(r.reversible!.T);
    expect(e.work).toBeCloseTo(r.workReversible!, 9);
    expect(Math.abs(e.sgen)).toBeLessThan(1e-9);
  });
  it("free expansion has no lots and the piston rises", async () => {
    const r = await pistonRun(oracle, spec(0, 1, 5));
    const plan = makePlan(r, false);
    expect(plan.lots).toBe(0);
    expect(plan.frames[1]!.state.v).toBeGreaterThan(plan.frames[0]!.state.v);
    expect(plan.vmax).toBe(plan.frames[1]!.state.v);
  });
});

describe("fallback", () => {
  it("the drawing is chosen without WebGL2, the glass with it", () => {
    const none = probeWebGL2(() => ({ getContext: () => null }));
    expect(none).toBe(false);
    expect(chooseView({ webgl2: none })).toBe("fallback");
    expect(chooseView({ webgl2: probeWebGL2(() => ({ getContext: () => ({}) })) })).toBe("3d");
    expect(chooseView({ webgl2: true, startError: true })).toBe("fallback");
    expect(probeWebGL2(() => { throw new Error("no canvas"); })).toBe(false);
  });
});
