// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The three views of the glass lab, in ONE scene with ONE camera:
 *  Real glass, Augmented (colour stands for a number), Schematic (flat fills,
 *  dark outlines, a plain light background, the classroom diagram).  Pure.
 *
 *  `modeWeights(mode, t, from)` is the blend at transition progress t in [0, 1]
 *  from `from` towards `mode`: `augmented` is the weight of the tinted liquid,
 *  `schematic` the weight of the diagram (glass, liquid and bubbles fade by
 *  1 - schematic, outlines and arrows by schematic).
 */
import { ease } from "./tween.js";

export type ViewMode = "real" | "augmented" | "schematic";
export const VIEW_MODES: readonly ViewMode[] = ["real", "augmented", "schematic"];
export const MODE_LABEL: Record<ViewMode, string> = {
  real: "Real glass", augmented: "Augmented", schematic: "Schematic",
};
export const MODE_SECONDS = 0.6;

export interface ModeWeights { augmented: number; schematic: number }

export function steadyWeights(mode: ViewMode): ModeWeights {
  return { augmented: mode === "augmented" ? 1 : 0, schematic: mode === "schematic" ? 1 : 0 };
}

export function modeWeights(mode: ViewMode, t: number, from: ViewMode = mode): ModeWeights {
  const k = ease(t), a = steadyWeights(from), b = steadyWeights(mode);
  return {
    augmented: a.augmented + (b.augmented - a.augmented) * k,
    schematic: a.schematic + (b.schematic - a.schematic) * k,
  };
}

/** Progress of a transition after `elapsed` seconds; a reduced-motion request is a cut. */
export function modeProgress(elapsed: number, reducedMotion: boolean, duration = MODE_SECONDS): number {
  if (reducedMotion || duration <= 0) return 1;
  return Math.min(1, Math.max(0, elapsed / duration));
}
