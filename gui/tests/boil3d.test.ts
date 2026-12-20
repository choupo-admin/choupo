// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  C679 L5: the glass boiling charge's pure mapping.  The scene reads the
 *  engine rows of boilModel.ts and nothing else; the piston rises with the
 *  vapour fraction, the liquid falls, bubbles exist only while both phases
 *  are present, the tint follows the composition; without WebGL2 the drawing
 *  is chosen.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BOIL_CHARGES, boilStates, type OpSource } from "../src/ui/methods/experiments/boilModel.js";
import {
  BOIL_DRAW, bubbleActivity, chooseView, liquidHeight, pistonRise, readout, sceneState, thermoFraction, tintPosition, vapourHeight,
} from "../src/ui/methods/experiments/boil3d/boilScene.js";
import { probeWebGL2 } from "../src/ui/glassLab/webglProbe.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const fx = JSON.parse(readFileSync(join(REPO, "gui", "tests", "fixtures", "c679_boil.json"), "utf-8")) as { ops: Record<string, Record<string, number>> };
const src: OpSource = (n) => fx.ops[n];

describe("the geometry follows the vapour fraction", () => {
  it("the liquid falls, the vapour and the piston rise, all inside the glass", () => {
    const Vs = [0, 0.25, 0.5, 0.75, 1];
    for (let i = 1; i < Vs.length; i++) {
      expect(liquidHeight(Vs[i]!)).toBeLessThan(liquidHeight(Vs[i - 1]!));
      expect(vapourHeight(Vs[i]!)).toBeGreaterThan(vapourHeight(Vs[i - 1]!));
    }
    for (const V of [-1, 0, 0.3, 1, 2, Number.NaN]) {
      expect(liquidHeight(V)).toBeGreaterThanOrEqual(0);
      expect(pistonRise(V)).toBeLessThan(BOIL_DRAW.height);
    }
    expect(liquidHeight(1)).toBe(0);
    expect(liquidHeight(0)).toBe(BOIL_DRAW.liqMax);
    expect(pistonRise(0.5)).toBeGreaterThan(pistonRise(0.25));
  });
  it("bubbles only while both phases are present", () => {
    expect(bubbleActivity(0)).toBe(0);
    expect(bubbleActivity(1)).toBe(0);
    for (const V of [0.25, 0.5, 0.75]) { expect(bubbleActivity(V)).toBeGreaterThan(0); expect(bubbleActivity(V)).toBeLessThanOrEqual(1); }
  });
  it("the thermometer and the tint are monotone and stop at the ends", () => {
    for (const [a, b] of [[300, 350], [350, 380], [380, 430]] as const) { expect(thermoFraction(b)).toBeGreaterThan(thermoFraction(a)); }
    expect(thermoFraction(900)).toBe(1);
    expect(thermoFraction(Number.NaN)).toBe(0);
    expect(tintPosition(0.7)).toBeGreaterThan(tintPosition(0.3));
  });
});

describe("the scene state is the engine's", () => {
  it("every row of every charge: T, V and the compositions are the row's; levels stay in the glass", () => {
    for (const z of BOIL_CHARGES) {
      const rows = boilStates(src, z);
      expect(rows.length).toBeGreaterThan(2);
      let prev = -1;
      for (const r of rows) {
        const s = sceneState(r);
        expect([s.T, s.V, s.z]).toEqual([r.T, r.V, r.z]);
        expect(s.x).toBe(r.x ?? r.z);
        expect(s.y).toBe(r.y ?? r.z);
        expect(s.V).toBeGreaterThanOrEqual(prev); prev = s.V;
        expect(s.V >= 0 && s.V <= 1).toBe(true);
        expect(thermoFraction(s.T)).toBeGreaterThan(0);
        expect(thermoFraction(s.T)).toBeLessThan(1);
      }
      expect(sceneState(rows[0]!).V).toBe(0);
      expect(sceneState(rows[rows.length - 1]!).V).toBe(1);
    }
  });
  it("the vapour is richer in benzene than the liquid and tints differently; absent phases are said", () => {
    const rows = boilStates(src, 0.5), mid = sceneState(rows.find((r) => r.state === "vf50")!);
    expect(mid.y).toBeGreaterThan(mid.x);
    expect(tintPosition(mid.y)).not.toBe(tintPosition(mid.x));
    expect(readout(sceneState(rows[0]!)).find((r) => r.label.startsWith("y"))!.value).toBe("no vapour");
    expect(readout(sceneState(rows[rows.length - 1]!)).find((r) => r.label.startsWith("x"))!.value).toBe("no liquid");
  });
});

describe("fallback", () => {
  it("the drawing is chosen without WebGL2, the glass with it", () => {
    expect(chooseView({ webgl2: probeWebGL2(() => ({ getContext: () => null })) })).toBe("fallback");
    expect(chooseView({ webgl2: probeWebGL2(() => ({ getContext: () => ({}) })) })).toBe("3d");
    expect(chooseView({ webgl2: true, startError: true })).toBe("fallback");
  });
});
