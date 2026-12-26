// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// C672 G1: the glass lab kit's pure parts.  Defect each would have caught: a
// ramp that is not monotone (two compositions with the same colour), a tween
// that animates under reduced motion, a quality rule that never steps down on
// a slow machine, a second transmissive material (the transmission pass sees
// only opaque things: bubbles would vanish), a WebGL2-less device shown a blank.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { rampHue, rampRgb } from "../src/ui/glassLab/colourRamp.js";
import { createTween, lerpRecord } from "../src/ui/glassLab/tween.js";
import { createStepDownMonitor, decide, STEP_DOWN, TIERS, tierForWidth } from "../src/ui/glassLab/quality.js";
import { createMaterialKit, MATERIAL_REGISTRY } from "../src/ui/glassLab/materials.js";
import { chooseView, probeWebGL2 } from "../src/ui/glassLab/webglProbe.js";
import { modeProgress, modeWeights } from "../src/ui/glassLab/modes.js";
import { FROTH_R, makeRng, scatterFroth } from "../src/ui/glassLab/instances.js";

describe("colour ramp", () => {
  it("ends are blue (0) and amber (1); out-of-range and NaN clamp", () => {
    const [r0, , b0] = rampRgb(0), [r1, , b1] = rampRgb(1);
    expect(b0).toBeGreaterThan(r0);
    expect(r1).toBeGreaterThan(b1);
    expect(rampRgb(-3)).toEqual(rampRgb(0));
    expect(rampRgb(9)).toEqual(rampRgb(1));
    expect(rampRgb(NaN)).toEqual(rampRgb(0));
  });
  it("hue falls strictly with x and no two samples share a colour", () => {
    const xs = Array.from({ length: 21 }, (_, i) => i / 20);
    for (let i = 1; i < xs.length; i++) expect(rampHue(xs[i]!)).toBeLessThan(rampHue(xs[i - 1]!));
    const keys = new Set(xs.map((x) => rampRgb(x).map((c) => c.toFixed(3)).join(",")));
    expect(keys.size).toBe(xs.length);
  });
  it("channels stay in [0, 1]", () => {
    for (let i = 0; i <= 100; i++) for (const c of rampRgb(i / 100)) { expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(1); }
  });
});

describe("tween", () => {
  it("interpolates key by key and reaches the target at the duration", () => {
    expect(lerpRecord({ a: 0, b: 10 }, { a: 4, b: 20 }, 0.5)).toEqual({ a: 2, b: 15 });
    const t = createTween({ a: 0 }, { duration: 1 });
    t.retarget({ a: 10 });
    const mid = t.step(0.5).a!;
    expect(mid).toBeGreaterThan(0); expect(mid).toBeLessThan(10);
    expect(t.step(0.6).a).toBe(10);
    expect(t.done()).toBe(true);
  });
  it("is monotone between the states", () => {
    const t = createTween({ a: 0 }, { duration: 1 });
    t.retarget({ a: 1 });
    let prev = 0;
    for (let i = 0; i < 12; i++) { const v = t.step(0.1).a!; expect(v).toBeGreaterThanOrEqual(prev); prev = v; }
  });
  it("snaps under reduced motion", () => {
    const t = createTween({ a: 0 }, { duration: 1, reducedMotion: true });
    t.retarget({ a: 7 });
    expect(t.current().a).toBe(7); expect(t.done()).toBe(true);
  });
});

describe("quality tiers", () => {
  it("starts from the viewport width", () => {
    expect(tierForWidth(390)).toBe("low"); expect(tierForWidth(900)).toBe("medium"); expect(tierForWidth(1400)).toBe("high");
  });
  it("steps down when the median of a full window exceeds 28 ms, never on a partial window", () => {
    const slow = Array<number>(STEP_DOWN.window).fill(35), fast = Array<number>(STEP_DOWN.window).fill(12);
    expect(decide("high", slow).tier).toBe("medium");
    expect(decide("medium", slow).tier).toBe("low");
    expect(decide("high", fast).changed).toBe(false);
    expect(decide("high", slow.slice(1)).changed).toBe(false);
  });
  it("one spike frame does not step down (median, not mean)", () => {
    const f = Array<number>(STEP_DOWN.window).fill(12); f[3] = 900;
    expect(decide("high", f).changed).toBe(false);
  });
  it("offers the drawing, not forces it, on the lowest tier above 50 ms", () => {
    expect(decide("low", Array<number>(STEP_DOWN.window).fill(80))).toMatchObject({ tier: "low", offerFallback: true, changed: false });
    expect(decide("low", Array<number>(STEP_DOWN.window).fill(40)).offerFallback).toBe(false);
  });
  it("the monitor reports once per full window", () => {
    const m = createStepDownMonitor("high");
    let last = null;
    for (let i = 0; i < STEP_DOWN.window; i++) last = m.push(40);
    expect(last?.tier).toBe("medium"); expect(m.tier()).toBe("medium");
  });
  it("only the lowest tier gives up the transmission pass", () => {
    expect(TIERS.high.liquidTransmission && TIERS.medium.liquidTransmission).toBe(true);
    expect(TIERS.low.liquidTransmission).toBe(false);
  });
});

describe("one-layer rule: only liquid is transmissive", () => {
  it("in the registry", () => {
    expect(MATERIAL_REGISTRY.filter((m) => m.transmissive).map((m) => m.name)).toEqual(["liquid"]);
  });
  it("in the materials the kit actually builds", () => {
    const kit = createMaterialKit(THREE, TIERS.high);
    kit.glassSkin("wall"); kit.glassSkin("plate"); kit.glassSkin("tube"); kit.glassSkin("meniscus");
    kit.groundGlass(); kit.bubble(); kit.froth(); kit.steel(); kit.ptfe();
    kit.legendBand(new THREE.Color(0x336699)); kit.schematicFill(0xffffff); kit.schematicLine();
    kit.liquid({ tint: new THREE.Color(0x336699) });
    const transmissive = kit.all.filter((m) => (m as THREE.MeshPhysicalMaterial).transmission > 0);
    expect(transmissive).toHaveLength(1);
    expect(transmissive[0]).toBe(kit.liquids[0]);
    for (const s of kit.skins) { expect(s.transparent).toBe(true); expect(s.depthWrite).toBe(false); }
    expect(kit.liquids[0]!.depthWrite).toBe(false);
  });
  it("on the low tier nothing is transmissive", () => {
    const kit = createMaterialKit(THREE, TIERS.low);
    kit.liquid({ tint: new THREE.Color(0x336699) });
    expect(kit.all.some((m) => (m as THREE.MeshPhysicalMaterial).transmission > 0)).toBe(false);
  });
  //  real defect (C672, seen at 390 px): the skin that stands for the liquid kept the color it was built with, so every plate of a
  //  column was one green on a phone, from benzene to toluene
  it("on the low tier the liquid takes the tint of its composition in augmented mode", () => {
    const kit = createMaterialKit(THREE, TIERS.low), m = kit.liquid({ tint: new THREE.Color(0x336699) });
    (m.userData.tint as THREE.Color).set(0xcc3311);
    kit.setWeights({ augmented: 1, schematic: 0 });
    expect((m.userData.uTint as { value: THREE.Color }).value.getHex()).toBe(0xcc3311);
  });
});

describe("view modes", () => {
  it("endpoints: the target at t=1, the source at t=0", () => {
    expect(modeWeights("schematic", 1, "real")).toEqual({ augmented: 0, schematic: 1 });
    expect(modeWeights("schematic", 0, "augmented")).toEqual({ augmented: 1, schematic: 0 });
    expect(modeWeights("augmented", 1)).toEqual({ augmented: 1, schematic: 0 });
    expect(modeWeights("real", 1)).toEqual({ augmented: 0, schematic: 0 });
  });
  it("is monotone from real to schematic", () => {
    let prev = -1;
    for (let i = 0; i <= 20; i++) { const w = modeWeights("schematic", i / 20, "real").schematic; expect(w).toBeGreaterThanOrEqual(prev); prev = w; }
  });
  it("reduced motion is a cut, otherwise 0.6 s", () => {
    expect(modeProgress(0, true)).toBe(1);
    expect(modeProgress(0.3, false)).toBeCloseTo(0.5);
    expect(modeProgress(5, false)).toBe(1);
  });
  it("schematic variants follow the weights", () => {
    const kit = createMaterialKit(THREE, TIERS.high);
    const wall = kit.glassSkin("wall"), fill = kit.schematicFill(0xffffff, 0.5), line = kit.schematicLine();
    const liq = kit.liquid({ tint: new THREE.Color(0x336699) });
    kit.setWeights({ augmented: 0, schematic: 1 });
    expect((wall.userData.uFade as { value: number }).value).toBe(0);
    expect(fill.opacity).toBeCloseTo(0.5); expect(line.opacity).toBe(1); expect(liq.transmission).toBe(0);
    kit.setWeights({ augmented: 0, schematic: 0 });
    expect((wall.userData.uFade as { value: number }).value).toBe(1);
    expect(fill.opacity).toBe(0); expect(liq.transmission).toBe(1);
  });
});

describe("fallback choice", () => {
  it("falls back when the WebGL2 probe fails or throws", () => {
    expect(probeWebGL2(() => ({ getContext: () => null }))).toBe(false);
    expect(probeWebGL2(() => { throw new Error("no canvas"); })).toBe(false);
    expect(probeWebGL2(() => ({ getContext: (id: string) => (id === "webgl2" ? {} : null) }))).toBe(true);
    expect(chooseView({ webgl2: false })).toBe("fallback");
    expect(chooseView({ webgl2: true, startError: true })).toBe("fallback");
    expect(chooseView({ webgl2: true, tooSlowAccepted: true })).toBe("fallback");
    expect(chooseView({ webgl2: true })).toBe("3d");
  });
});

describe("instances", () => {
  it("is deterministic and keeps froth cells in 1.3 to 4.3 mm", () => {
    const a = scatterFroth(makeRng(7), 300, 0.047), b = scatterFroth(makeRng(7), 300, 0.047);
    expect(a).toEqual(b);
    for (const c of a) { expect(c.r).toBeGreaterThanOrEqual(FROTH_R.min); expect(c.r).toBeLessThanOrEqual(FROTH_R.max + 1e-9); }
  });
  it("keeps cells out of an avoided disc", () => {
    for (const c of scatterFroth(makeRng(3), 200, 0.047, [[0.03, 0, 0.01]])) expect(Math.hypot(c.x - 0.03, c.z)).toBeGreaterThanOrEqual(0.01);
  });
});
