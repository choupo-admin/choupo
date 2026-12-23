// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Synthesised laboratory sound (C672 design 5): Web Audio, no audio files.
 *  NO AudioContext exists before enable() (autoplay policy: the caller calls it
 *  from a click).  Voices: bed, blip, boil, trickle, drop, thud, hiss, pump; each has
 *  set({rate, level, pitch}).  Timbre is ILLUSTRATIVE.
 */
export interface VoiceSet { rate?: number; level?: number; pitch?: number }
export interface Voice { set(p: VoiceSet): void }
export type VoiceName = "bed" | "blip" | "boil" | "trickle" | "drop" | "thud" | "hiss" | "pump";
export interface LabSound {
  enable(): Promise<boolean>;
  readonly enabled: boolean;
  setMuted(m: boolean): void;
  readonly muted: boolean;
  voice(name: VoiceName): Voice;
  /** a one-off thud (a weight falling) */
  thud(level?: number): void;
  /** a one-off blip (an event), pitch as a ratio of the blip voice's 1300 Hz; silent before enable() or when muted */
  ping(pitch?: number, level?: number): void;
  dispose(): void;
}
type Ctor = new () => AudioContext;

export function createLabSound(ctor?: Ctor): LabSound {
  const Ctx: Ctor | undefined = ctor ?? (typeof window !== "undefined" ? ((window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor }).AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext) : undefined);
  let ctx: AudioContext | null = null, master: GainNode | null = null, noise: AudioBufferSourceNode | null = null;
  let muted = false, on = false, disposed = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const params: Record<VoiceName, Required<VoiceSet>> = {} as never;
  const gains: Partial<Record<VoiceName, GainNode>> = {};
  const filters: Partial<Record<VoiceName, BiquadFilterNode>> = {};
  const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

  function chain(name: VoiceName, type: BiquadFilterType, freq: number, q: number): void {
    const c = ctx!, f = c.createBiquadFilter(), g = c.createGain();
    f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    noise!.connect(f); f.connect(g); g.connect(master!);
    gains[name] = g; filters[name] = f;
  }
  function blip(f0: number, level: number, durS: number, sweep = 1.4): void {
    const c = ctx!; if (!c || !master) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * sweep, t + 0.04);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25 * level, t + 0.003); g.gain.linearRampToValueAtTime(0, t + durS);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + durS + 0.01);
  }
  /** the hum of a circulation pump: a low tone (55 Hz x pitch) whose loudness pulses `rate` times a second */
  let hum: { tone: OscillatorNode; beat: OscillatorNode } | null = null;
  function startHum(): void {
    const c = ctx!, tone = c.createOscillator(), beat = c.createOscillator(), g = c.createGain(), pulse = c.createGain(), depth = c.createGain();
    tone.type = "triangle"; tone.frequency.value = 55; g.gain.value = 0; pulse.gain.value = 0.75;
    beat.type = "sine"; beat.frequency.value = 0; depth.gain.value = 0.25;
    tone.connect(pulse); pulse.connect(g); g.connect(master!); beat.connect(depth); depth.connect(pulse.gain);
    tone.start(); beat.start(); gains.pump = g; hum = { tone, beat };
  }
  /** Poisson scheduler of a voice's blips at its current rate */
  function schedule(name: VoiceName, f0: (p: Required<VoiceSet>) => number, sweep: number, dur: number): void {
    const tick = () => {
      if (disposed) return;
      const p = params[name];
      if (on && !muted && p.rate > 0 && p.level > 0) blip(f0(p) * (1 + 0.3 * Math.random()), p.level, dur, sweep);
      const wait = p.rate > 0 ? Math.min(2000, -Math.log(1 - Math.random()) / p.rate * 1000) : 200;
      timers.add(setTimeout(tick, Math.max(15, wait)));
    };
    timers.add(setTimeout(tick, 100));
  }
  const voices: Record<VoiceName, Voice> = {} as never;
  (["bed", "blip", "boil", "trickle", "drop", "thud", "hiss", "pump"] as VoiceName[]).forEach((n) => {
    params[n] = { rate: 0, level: 0, pitch: 1 };
    voices[n] = { set(p) {
      params[n] = { rate: p.rate ?? params[n].rate, level: clamp01(p.level ?? params[n].level), pitch: p.pitch ?? params[n].pitch };
      if (n === "pump" && ctx && !hum && params[n].level > 0) startHum();   //  only a scene with a pump has the tone
      const g = gains[n], c = ctx;
      if (g && c) g.gain.setTargetAtTime(n === "bed" ? 0.5 * params[n].level : 0.4 * params[n].level, c.currentTime, 0.05);
      const f = filters[n];
      if (n === "pump" && hum && c) { hum.tone.frequency.setTargetAtTime(55 * params[n].pitch, c.currentTime, 0.05); hum.beat.frequency.setTargetAtTime(params[n].rate, c.currentTime, 0.05); }
      if (f && c && (n === "bed")) f.frequency.setTargetAtTime(700 * params[n].pitch, c.currentTime, 0.05);
    } };
  });

  return {
    get enabled() { return on; },
    get muted() { return muted; },
    async enable() {
      if (disposed || !Ctx) return false;
      if (!ctx) {
        ctx = new Ctx();
        master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5;
        const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
        const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true; noise.start();
        chain("bed", "bandpass", 700, 1.2); chain("boil", "lowpass", 250, 0.7); chain("trickle", "highpass", 2000, 0.7); chain("hiss", "highpass", 5000, 0.7);
        schedule("blip", (p) => 1300 * p.pitch, 1.4, 0.05);
        schedule("drop", () => 1800, 0.5, 0.04);
        for (const n of Object.keys(params) as VoiceName[]) voices[n].set({});
      }
      try { await ctx.resume(); } catch { /* ignore */ }
      on = true;
      return true;
    },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; },
    voice: (n) => voices[n],
    thud(level = 0.8) { if (on && !muted) blip(70, clamp01(level), 0.25, 0.5); },
    ping(pitch = 1, level = 0.8) { if (on && !muted) blip(1300 * pitch, clamp01(level), 0.12, 1.4); },
    dispose() {
      disposed = true; on = false;
      timers.forEach(clearTimeout); timers.clear();
      try { noise?.stop(); hum?.tone.stop(); hum?.beat.stop(); } catch { /* ignore */ }
      hum = null;
      void ctx?.close(); ctx = null; master = null; noise = null;
    },
  };
}
