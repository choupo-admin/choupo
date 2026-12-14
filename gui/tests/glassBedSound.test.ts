// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// C705 A5: the sound of the glass adsorption column.  Defects caught: a hiss
// that does not follow u / u_max, a blip that sounds twice (or never) per
// crossing of the engine's 5 % time, a time of the page instead of the
// engine's, an AudioContext made before a click, a blip under mute.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createLabSound } from "../src/ui/glassLab/labSound.js";
import { BLIP_PITCH, createBedSoundController, crossedUp, hissLevel } from "../src/ui/methods/glassBedSound.js";
import { FEED_U_M_S, FEED_U_MAX_M_S } from "../src/ui/methods/glassBed3d/sceneParams.js";
import { GLASS_BED_UNIT, readGlassBed } from "../src/case/glassBed.js";
import type { RunResult } from "../src/adapters/SolverAdapter.js";

function stub() {
  const rec = { contexts: 0, oscillators: 0, hissGain: [] as number[] };
  const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = () => ({ connect() {}, disconnect() {}, start() {}, stop() {}, gain: param(), frequency: param(), Q: param(), type: "", buffer: null, loop: false });
  class Stub {
    state = "suspended"; currentTime = 0; sampleRate = 8000; destination = {};
    constructor() { rec.contexts++; }
    createGain() { return node(); }
    createBiquadFilter() { return node(); }
    createOscillator() { rec.oscillators++; return node(); }
    createBufferSource() { return node(); }
    createDynamicsCompressor() { return node(); }
    createBuffer(_c: number, len: number) { const d = new Float32Array(len); return { getChannelData: () => d }; }
    async resume() { this.state = "running"; }
    async close() {}
  }
  return { rec, Ctor: Stub as unknown as new () => AudioContext };
}

describe("hiss level", () => {
  it("is u over the knob's maximum, clamped", () => {
    expect(FEED_U_MAX_M_S).toBe(0.15);
    expect(hissLevel(0)).toBe(0);
    expect(hissLevel(0.075)).toBeCloseTo(0.5, 12);
    expect(hissLevel(FEED_U_M_S)).toBeCloseTo(FEED_U_M_S / 0.15, 12);
    expect(hissLevel(0.3)).toBe(1);
    expect(hissLevel(-1)).toBe(0);
    expect(hissLevel(NaN)).toBe(0);
  });
});

describe("blip on the 5 % crossing", () => {
  it("crossedUp is forward only and fires at the first instant at or after t5", () => {
    expect(crossedUp(99, 100, 100)).toBe(true);
    expect(crossedUp(100, 101, 100)).toBe(false);
    expect(crossedUp(101, 99, 100)).toBe(false);
    expect(crossedUp(0, 50, 100)).toBe(false);
  });
  it("exactly once per crossing, per bed, with two pitches, and none before the click", async () => {
    const { rec, Ctor } = stub();
    const ctl = createBedSoundController(createLabSound(Ctor));
    const targets = [{ id: "A", t5_s: 100, pitch: BLIP_PITCH.a }, { id: "B", t5_s: 300, pitch: BLIP_PITCH.b }];
    expect(rec.contexts).toBe(0);
    expect(ctl.move(0, targets, true)).toEqual([]);
    expect(ctl.move(150, targets, true)).toEqual(["A"]);
    expect(rec.contexts).toBe(0);            // due, but no click yet: no context, no sound
    expect(rec.oscillators).toBe(0);
    ctl.reset(0);
    await ctl.toggle(FEED_U_M_S);
    expect(rec.contexts).toBe(1);
    expect(ctl.on).toBe(true);
    let steps = 0;
    for (let t = 0; t <= 400; t += 10) { ctl.move(t, targets, true); steps++; }
    expect(steps).toBe(41);
    expect(rec.oscillators).toBe(2);         // one for A, one for B
    ctl.move(400, targets, true); ctl.move(200, targets, true); ctl.move(250, targets, true);
    expect(rec.oscillators).toBe(2);         // back and forth inside the span: nothing
    ctl.move(50, targets, true); ctl.move(120, targets, true);
    expect(rec.oscillators).toBe(3);         // going back before t5 and forward again crosses A once more
    ctl.move(130, targets, false);
    ctl.move(50, targets, false); ctl.move(400, targets, false);   // reduced motion: no blip
    expect(rec.oscillators).toBe(3);
    ctl.dispose();
  });
  it("muted sound is silent; unmuting does not replay", async () => {
    const { rec, Ctor } = stub();
    const ctl = createBedSoundController(createLabSound(Ctor));
    const t = [{ id: "A", t5_s: 100, pitch: 1 }];
    await ctl.toggle(0.05); ctl.move(0, t, true);
    await ctl.toggle(0.05);
    expect(ctl.on).toBe(false);
    ctl.move(150, t, true);
    expect(rec.oscillators).toBe(0);
    ctl.dispose();
  });
  it("the time is the engine's KPI, not a number of the page", () => {
    const f = JSON.parse(readFileSync(new URL("./fixtures/c705_beads13X_4mm.json", import.meta.url), "utf-8"));
    const res = { status: "done", log: "", convergence: [], streams: [], kpis: { [GLASS_BED_UNIT]: f.kpis }, trajectory: f.trajectory } as unknown as RunResult;
    const run = readGlassBed(res, "beads13X_4mm");
    expect(run.readout.tBreakthrough_s).toBe(f.kpis.t_breakthrough_5pct_CO2);
    const src = readFileSync(new URL("../src/ui/methods/GlassAdsorberTool.tsx", import.meta.url), "utf-8");
    expect(src).toContain("readout.tBreakthrough_s, pitch");
  });
});
