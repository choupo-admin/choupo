// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Pure mappings from the column's scene numbers to voice parameters (C672
 *  design 5).  Rate and loudness follow engine numbers; the TIMBRE (band,
 *  pitch, envelope) is ILLUSTRATIVE, a synthesised sound, never a measurement.
 *  Every output is clamped to [0, 1] (level) or [0, MAX_RATE] (events/s); zero
 *  flow gives a silent voice.  Engine keys read (the flat state of
 *  sceneParams.stateFromScene): V<j> plate vapour flow (kmol/h), fl<j> flooded
 *  flag, QR reboiler duty (kW), reflux L_0 (kmol/h), Vmax.
 */
export interface VoiceParams { rate: number; level: number; pitch: number }
export const SILENT: VoiceParams = { rate: 0, level: 0, pitch: 1 };
export const MAX_RATE = 40;
/** reboiler duty that sounds as a full boil, kW (an illustrative scale) */
export const Q_REF_KW = 1000;
/** reflux that sounds as a full trickle, kmol/h (illustrative) */
export const REFLUX_REF = 100;

/** The references a case sounds against: a full boil and a full trickle.  A table per case, set at twice the
 *  case's own default run (glassColumnKnobs.ts COLUMN_SOUND_REF), so the shipped state sounds at half level and
 *  a raised reflux is audible as more.  The constants above stay the fallback. */
export interface SoundRef { QR_kW: number; reflux_kmolh: number }
export const DEFAULT_SOUND_REF: SoundRef = { QR_kW: Q_REF_KW, reflux_kmolh: REFLUX_REF };

const clamp = (v: number, lo: number, hi: number): number => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);
const norm = (v: number, ref: number): number => (ref > 0 ? clamp(v / ref, 0, 1) : 0);

/** bubbling at plate j: rate and level rise with V_j / Vmax; flooding lowers the pitch (design 5). */
export function bubbleVoice(s: Record<string, number>, j: number): VoiceParams {
  const u = norm(s[`V${j}`] ?? 0, s.Vmax ?? 0);
  if (u === 0) return SILENT;
  const flooded = (s[`fl${j}`] ?? 0) > 0;
  return { rate: clamp(MAX_RATE * u, 0, MAX_RATE), level: flooded ? 1 : u * u, pitch: flooded ? 0.5 : 1 };
}
/** boiling in the flask from Q_R. */
export function boilVoice(s: Record<string, number>, ref: SoundRef = DEFAULT_SOUND_REF): VoiceParams {
  const q = norm(s.QR ?? 0, ref.QR_kW);
  return q === 0 ? SILENT : { rate: clamp(12 * q, 0, MAX_RATE), level: q, pitch: 1 };
}
/** the drip and trickle of the reflux L_0. */
export function dripVoice(s: Record<string, number>, ref: SoundRef = DEFAULT_SOUND_REF): VoiceParams {
  const r = norm(s.reflux ?? 0, ref.reflux_kmolh);
  return r === 0 ? SILENT : { rate: clamp(8 * r, 0, MAX_RATE), level: r, pitch: 1 };
}
/** the whole bubbling bed: the mean of the plates' levels, rate of the busiest. */
export function bedVoice(s: Record<string, number>, plates: number[]): VoiceParams {
  const vs = plates.map((j) => bubbleVoice(s, j));
  if (vs.length === 0) return SILENT;
  const level = clamp(vs.reduce((a, v) => a + v.level, 0) / vs.length, 0, 1);
  const rate = clamp(Math.max(...vs.map((v) => v.rate)), 0, MAX_RATE);
  return level === 0 ? SILENT : { rate, level, pitch: Math.min(...vs.map((v) => v.pitch)) };
}
export interface SoundMix { bed: VoiceParams; blip: VoiceParams; boil: VoiceParams; drop: VoiceParams }
export function soundMix(s: Record<string, number>, plates: number[], ref: SoundRef = DEFAULT_SOUND_REF): SoundMix {
  const bed = bedVoice(s, plates);
  return { bed, blip: { rate: bed.rate, level: bed.level, pitch: bed.pitch }, boil: boilVoice(s, ref), drop: dripVoice(s, ref) };
}
