// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Quality tiers of the glass lab (C672 section 2 budget) and the rule that
 *  steps DOWN when frames are slow.  Pure.  Frame time on real hardware is NOT
 *  MEASURED here; the limits are the design's (28 ms median over 60 frames
 *  steps down; more than 50 ms on the lowest tier offers the SVG).
 */

export type TierName = "high" | "medium" | "low";

export interface Tier {
  name: TierName;
  maxPixelRatio: number;
  /** bubble plus froth instances for the whole scene, per plate budget is the consumer's */
  instances: number;
  /** instanced particles of a packed bed's wall layer (C705); above it the bed is a packing skin */
  packingInstances: number;
  triangleBudget: number;
  shadows: boolean;
  /** composer chain pieces, dropped in the order of design 11.3 */
  gtao: boolean;
  msaa: boolean;
  bloom: boolean;
  composer: boolean;
  /** false: the liquid is a tinted alpha skin and the transmission pass is skipped */
  liquidTransmission: boolean;
  /** icosahedron detail of a bubble */
  bubbleDetail: number;
}

export const TIERS: Record<TierName, Tier> = {
  high: { name: "high", maxPixelRatio: 2, instances: 2500, packingInstances: 12000, triangleBudget: 250000, shadows: true,
    gtao: true, msaa: true, bloom: true, composer: true, liquidTransmission: true, bubbleDetail: 2 },
  medium: { name: "medium", maxPixelRatio: 1.5, instances: 1200, packingInstances: 6000, triangleBudget: 150000, shadows: false,
    gtao: false, msaa: true, bloom: true, composer: true, liquidTransmission: true, bubbleDetail: 1 },
  low: { name: "low", maxPixelRatio: 1, instances: 600, packingInstances: 3000, triangleBudget: 80000, shadows: false,
    gtao: false, msaa: false, bloom: false, composer: false, liquidTransmission: false, bubbleDetail: 1 },
};

const ORDER: TierName[] = ["high", "medium", "low"];

/** The tier a viewport starts on. */
export function tierForWidth(widthPx: number): TierName {
  if (widthPx < 600) return "low";
  if (widthPx < 1000) return "medium";
  return "high";
}

export function lowerTier(t: TierName): TierName {
  return ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(t) + 1)] ?? "low";
}

export function median(xs: readonly number[]): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export const STEP_DOWN = { window: 60, limitMs: 28, offerSvgMs: 50 } as const;

export interface StepDecision {
  tier: TierName;
  /** true when the lowest tier is still slower than offerSvgMs: offer, never force, the drawing */
  offerFallback: boolean;
  changed: boolean;
}

/** The decision for one full window of frame times (ms). */
export function decide(tier: TierName, frameMs: readonly number[]): StepDecision {
  if (frameMs.length < STEP_DOWN.window) return { tier, offerFallback: false, changed: false };
  const m = median(frameMs);
  if (tier === "low") return { tier, offerFallback: m > STEP_DOWN.offerSvgMs, changed: false };
  if (m > STEP_DOWN.limitMs) return { tier: lowerTier(tier), offerFallback: false, changed: true };
  return { tier, offerFallback: false, changed: false };
}

/** A running monitor: push frame times, get a decision each time a window fills. */
export function createStepDownMonitor(start: TierName) {
  let tier = start, buf: number[] = [];
  return {
    tier: () => tier,
    push(ms: number): StepDecision | null {
      buf.push(ms);
      if (buf.length < STEP_DOWN.window) return null;
      const d = decide(tier, buf);
      buf = [];
      tier = d.tier;
      return d;
    },
  };
}
