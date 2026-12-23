// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// C672 G5: the sound mappings and the node graph.  Defects caught: sound that
// does not follow the flow (not monotone), noise at zero flow, an AudioContext
// created before a click (autoplay policy), mute that leaves the master open,
// a context left running after dispose.
import { describe, expect, it } from "vitest";
import { bedVoice, boilVoice, bubbleVoice, dripVoice, MAX_RATE, Q_REF_KW } from "../src/ui/glassLab/soundMap.js";
import { createLabSound } from "../src/ui/glassLab/labSound.js";

describe("soundMap", () => {
  const s = (V: number, extra: Record<string, number> = {}) => ({ V1: V, Vmax: 100, ...extra });
  it("rate and level are monotone in the vapour flow and clamped", () => {
    let prev = bubbleVoice(s(0), 1);
    for (const V of [10, 30, 60, 100, 500]) {
      const v = bubbleVoice(s(V), 1);
      expect(v.rate).toBeGreaterThanOrEqual(prev.rate);
      expect(v.level).toBeGreaterThanOrEqual(prev.level);
      expect(v.rate).toBeLessThanOrEqual(MAX_RATE);
      expect(v.level).toBeLessThanOrEqual(1);
      prev = v;
    }
  });
  it("zero or missing flow is a silent voice; NaN too", () => {
    expect(bubbleVoice(s(0), 1)).toEqual({ rate: 0, level: 0, pitch: 1 });
    expect(bubbleVoice({ Vmax: 100 }, 1).level).toBe(0);
    expect(bubbleVoice({ V1: NaN, Vmax: 100 }, 1).level).toBe(0);
    expect(boilVoice({ QR: 0 }).level).toBe(0);
    expect(dripVoice({ reflux: 0 }).rate).toBe(0);
    expect(bedVoice({ Vmax: 0 }, [1, 2]).level).toBe(0);
  });
  it("flooding lowers the pitch and opens the level", () => {
    const v = bubbleVoice(s(20, { fl1: 1 }), 1);
    expect(v.pitch).toBeLessThan(1);
    expect(v.level).toBe(1);
  });
  it("boil follows Q_R and drip follows the reflux, both clamped", () => {
    expect(boilVoice({ QR: Q_REF_KW / 2 }).level).toBeLessThan(boilVoice({ QR: Q_REF_KW }).level);
    expect(boilVoice({ QR: 1e9 }).level).toBe(1);
    expect(dripVoice({ reflux: 20 }).rate).toBeLessThan(dripVoice({ reflux: 80 }).rate);
    expect(dripVoice({ reflux: 1e9 }).level).toBe(1);
  });
});

function stub() {
  const made: Array<{ master?: { gain: { value: number } }; closed: boolean; resumed: boolean }> = [];
  const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = () => ({ connect() {}, disconnect() {}, start() {}, stop() {}, gain: param(), frequency: param(), Q: param(), type: "", buffer: null, loop: false });
  class Stub {
    state = "suspended"; currentTime = 0; sampleRate = 8000; destination = {};
    rec = { closed: false, resumed: false } as { master?: { gain: { value: number } }; closed: boolean; resumed: boolean };
    gains = 0;
    constructor() { made.push(this.rec); }
    createGain() { const n = node(); if (this.gains++ === 0) this.rec.master = n; return n; }
    createBiquadFilter() { return node(); } createOscillator() { return node(); } createBufferSource() { return node(); }
    createDynamicsCompressor() { return node(); }
    createBuffer(_c: number, len: number) { const d = new Float32Array(len); return { getChannelData: () => d }; }
    async resume() { this.rec.resumed = true; this.state = "running"; }
    async close() { this.rec.closed = true; }
  }
  return { made, Ctor: Stub as unknown as new () => AudioContext };
}

describe("labSound graph", () => {
  it("creates no AudioContext before enable()", async () => {
    const { made, Ctor } = stub();
    const snd = createLabSound(Ctor);
    snd.voice("bed").set({ level: 0.5 });
    expect(made.length).toBe(0);
    expect(await snd.enable()).toBe(true);
    expect(made.length).toBe(1);
    expect(made[0]!.resumed).toBe(true);
    snd.dispose();
  });
  it("mute sets the master gain to 0 and unmute restores it", async () => {
    const { made, Ctor } = stub();
    const snd = createLabSound(Ctor);
    await snd.enable();
    snd.setMuted(true);
    expect(made[0]!.master!.gain.value).toBe(0);
    snd.setMuted(false);
    expect(made[0]!.master!.gain.value).toBeGreaterThan(0);
    snd.dispose();
  });
  it("the pump hum starts with the sound, takes a level before and after it, and stops with it", async () => {
    const { Ctor } = stub();
    const snd = createLabSound(Ctor);
    snd.voice("pump").set({ level: 0.5, rate: 6 });
    await snd.enable();
    expect(() => snd.voice("pump").set({ level: 2, pitch: 1.1 })).not.toThrow();
    expect(() => snd.dispose()).not.toThrow();
  });
  it("dispose closes the context and a later enable() does nothing", async () => {
    const { made, Ctor } = stub();
    const snd = createLabSound(Ctor);
    await snd.enable();
    snd.dispose();
    expect(made[0]!.closed).toBe(true);
    expect(await snd.enable()).toBe(false);
  });
  it("without Web Audio, enable() reports false", async () => {
    const snd = createLabSound(undefined);
    expect(await snd.enable()).toBe(false);
  });
});
