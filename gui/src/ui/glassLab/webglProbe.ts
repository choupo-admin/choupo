// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The WebGL2 probe and the choice it drives (C672 design 9).  three r170 has
 *  no WebGL1 path, so "no WebGL2" is "no 3D".  Pure functions over an injected
 *  canvas factory, so the fallback choice is tested without a browser.
 */
export type ViewChoice = "3d" | "fallback";

export const FALLBACK_LINE = "3D view unavailable on this device; this is the same run as a drawing.";

export function probeWebGL2(makeCanvas: () => { getContext(id: string): unknown }): boolean {
  try {
    return !!makeCanvas().getContext("webgl2");
  } catch {
    return false;
  }
}

/** 3d only when WebGL2 exists, nothing threw while starting, and the user did not take the offer of the drawing. */
export function chooseView(o: { webgl2: boolean; startError?: boolean; tooSlowAccepted?: boolean }): ViewChoice {
  return o.webgl2 && !o.startError && !o.tooSlowAccepted ? "3d" : "fallback";
}
