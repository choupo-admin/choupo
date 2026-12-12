// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The augmented-colour ramp of the glass lab (C672 section 4).
 *
 *  One number in [0, 1] (a light-key mole fraction, a temperature scaled to a
 *  range ...) becomes one colour: blue (0, the heavy end) through teal and
 *  yellow to amber (1, the light end).  Pure: float triples in sRGB, no three.js,
 *  so the ends and the monotonicity are tested without a browser.  The ramp is
 *  the only palette of the kit; no other colour literal is a ramp stop.
 *
 *  Hue falls linearly with x (0.60 -> 0.08 of the colour wheel) at fixed
 *  saturation and lightness, so the hue is strictly monotone and two values
 *  that differ by 0.1 differ by 0.052 of a turn, which is visible.
 */

export type Rgb = readonly [number, number, number];

export const RAMP = { hueStart: 0.6, hueSpan: 0.52, saturation: 0.9, lightness: 0.55 } as const;

/** x clamped into [0, 1]; NaN reads as 0 (a missing number must not paint amber). */
export function clamp01(x: number): number {
  return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
}

/** The hue of the ramp at x, in turns of the colour wheel. */
export function rampHue(x: number): number {
  return RAMP.hueStart - RAMP.hueSpan * clamp01(x);
}

function hueToChannel(p: number, q: number, t0: number): number {
  const t = ((t0 % 1) + 1) % 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}

/** The ramp colour at x as a float triple in sRGB. */
export function rampRgb(x: number): Rgb {
  const h = rampHue(x), s = RAMP.saturation, l = RAMP.lightness;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hueToChannel(p, q, h + 1 / 3), hueToChannel(p, q, h), hueToChannel(p, q, h - 1 / 3)];
}

/** The "augmented colours" switch: a tiny observable flag, so the legend and
 *  the liquids read one truth. */
export interface AugmentedFlag {
  get(): boolean;
  set(on: boolean): void;
  subscribe(fn: (on: boolean) => void): () => void;
}

export function createAugmentedFlag(initial = true): AugmentedFlag {
  let on = initial;
  const subs = new Set<(on: boolean) => void>();
  return {
    get: () => on,
    set(v) {
      if (v === on) return;
      on = v;
      subs.forEach((f) => f(on));
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}
