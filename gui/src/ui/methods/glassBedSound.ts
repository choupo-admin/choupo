// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The sound of the glass adsorption column (C705 A5): two mappings and one
 *  controller, no React.  The gas hiss follows the feed velocity over the knob's
 *  maximum (a case input over an ILLUSTRATIVE scale); ONE blip marks the moment
 *  the outlet crosses 5 % of the feed, read from the engine's
 *  t_breakthrough_5pct_CO2 (glassBed.ts readout), never a time of the page.
 *  The timbre is synthesised and illustrative.  No AudioContext exists before
 *  the reader's click: createLabSound makes none until enable().
 */
import type { LabSound } from "../glassLab/labSound.js";
import { FEED_U_MAX_M_S } from "./glassBed3d/sceneParams.js";

/** Level of the `hiss` voice for a superficial velocity: u / u_max, clamped to [0, 1]. */
export function hissLevel(u_m_s: number): number {
  return Number.isFinite(u_m_s) && FEED_U_MAX_M_S > 0 ? Math.min(1, Math.max(0, u_m_s / FEED_U_MAX_M_S)) : 0;
}

/** Pitch ratios of the breakthrough blip: bed A, bed B (a fifth higher), so the two are told apart. */
export const BLIP_PITCH = { a: 1, b: 1.5 } as const;
export const BLIP_LEVEL = 0.8;

export interface BlipTarget { id: string; t5_s: number; pitch: number }

/** The cursor moved forward across the breakthrough time (the crossing is the first instant at or after it). */
export function crossedUp(prev_s: number, next_s: number, t5_s: number): boolean {
  return Number.isFinite(t5_s) && prev_s < t5_s && next_s >= t5_s;
}

export interface BedSoundController {
  readonly on: boolean;
  /** Called from a click: the first call creates the context. */
  toggle(u_m_s: number): Promise<boolean>;
  setVelocity(u_m_s: number): void;
  /** Report the cursor; returns the ids whose blip was due (played only when sound is on, not muted, and allowBlip). */
  move(cursor_s: number, targets: readonly BlipTarget[], allowBlip: boolean): string[];
  /** Forget the previous cursor (a new run): no crossing is invented. */
  reset(cursor_s?: number): void;
  dispose(): void;
}

export function createBedSoundController(snd: LabSound): BedSoundController {
  let on = false;
  let prev: number | null = null;
  return {
    get on() { return on; },
    async toggle(u) {
      if (on) { snd.setMuted(true); on = false; return false; }
      snd.setMuted(false);
      if (await snd.enable()) { on = true; snd.voice("hiss").set({ level: hissLevel(u) }); }
      return on;
    },
    setVelocity(u) { if (on) snd.voice("hiss").set({ level: hissLevel(u) }); },
    move(cursor, targets, allowBlip) {
      const due = prev === null ? [] : targets.filter((t) => crossedUp(prev!, cursor, t.t5_s));
      prev = cursor;
      if (on && allowBlip) for (const t of due) snd.ping(t.pitch, BLIP_LEVEL);
      return due.map((t) => t.id);
    },
    reset(cursor) { prev = cursor ?? null; },
    dispose() { on = false; snd.dispose(); },
  };
}
