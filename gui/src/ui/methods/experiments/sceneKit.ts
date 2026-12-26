// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Pure pieces the glass scenes of the EduTools share (C1004 S3 stage scene,
 *  C1010 heat-pump scene): the tint ramp (one table of sRGB stops), its
 *  lightness, the tint position of a temperature over the range of the run
 *  shown, and the clamp.  No physics: a ramp and a clamp are a drawing.
 */
import { rampPosition } from "../../../case/glassColumn.js";

/** The tint ramp, dark to light (a perceptually ordered sequential ramp): ONE table of sRGB stops. */
export const RAMP_STOPS: readonly (readonly [number, number, number])[] = [
  [68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37],
];
/** x clamped to [0, 1] (NaN gives 0). */
export const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);
/** The ramp colour at x in [0, 1], sRGB 0..255 (linear between the stops). */
export function rampRgb(x: number): [number, number, number] {
  const u = clamp01(x) * (RAMP_STOPS.length - 1), i = Math.min(RAMP_STOPS.length - 2, Math.floor(u)), f = u - i;
  const a = RAMP_STOPS[i]!, b = RAMP_STOPS[i + 1]!;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
/** Relative luminance of an sRGB colour (the lightness the ramp must raise at every step). */
export function lightness(c: readonly [number, number, number]): number {
  const l = c.map((v) => { const t = v / 255; return t <= 0.04045 ? t / 12.92 : Math.pow((t + 0.055) / 1.055, 2.4); });
  return 0.2126 * l[0]! + 0.7152 * l[1]! + 0.0722 * l[2]!;
}
/** The ramp position of a temperature over the range of the run shown. */
export const tintPosition = (T: number, lo: number, hi: number): number => rampPosition(T, lo, hi);
/** One colour bar beside a scene: what the tint stands for and the values at its two ends. */
export interface TintScale { label: string; lo: string; hi: string }
/** The colour bar of a temperature tint over the range of the run shown. */
export const temperatureScale = (lo: number, hi: number, digits = 4): TintScale => ({
  label: "tint: temperature", lo: `${Number(lo.toPrecision(digits))} K`, hi: `${Number(hi.toPrecision(digits))} K`,
});
/** The CSS gradient of the ramp (computed from the one table of stops). */
export function rampGradient(): string {
  const hex = (v: number): string => Math.round(v).toString(16).padStart(2, "0");
  const n = RAMP_STOPS.length - 1;
  return `linear-gradient(to right, ${RAMP_STOPS.map(([r, g, b], i) => `#${hex(r)}${hex(g)}${hex(b)} ${(100 * i) / n}%`).join(", ")})`;
}
