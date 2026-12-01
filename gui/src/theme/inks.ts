// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// The ONE door for a semantic / phase ink outside a Mantine component (C579 S3).
// Style props and CSS take `inkVar.<kind>` (follows palette and mode live);
// code that must hand a literal to Plotly, canvas or xterm takes `ink(kind)`
// (resolved from <html data-mode> at CALL time, so call it inside a render or
// a function, not in a module-level constant that must follow a mode flip).
import { SEMANTIC, PHASE_SCHEMES } from "./tokens.generated";

export type SemanticKind = "error" | "warning" | "success" | "info" | "experimental" | "model" | "heat" | "work";
export type PhaseInkKind = keyof typeof PHASE_SCHEMES["default"]["dark"];

export const inkVar: Record<SemanticKind, string> = {
  error: "var(--choupo-error)", warning: "var(--choupo-warning)", success: "var(--choupo-success)",
  info: "var(--choupo-info)", experimental: "var(--choupo-experimental)", model: "var(--choupo-model)",
  heat: "var(--choupo-heat)", work: "var(--choupo-work)",
};
export const phaseVar = (k: PhaseInkKind): string => `var(--choupo-phase-${k})`;

function currentMode(): "light" | "dark" {
  try { return document.documentElement.getAttribute("data-mode") === "light" ? "light" : "dark"; } catch { return "dark"; }
}
export function ink(kind: SemanticKind): string { return SEMANTIC[currentMode()][kind]; }
export function phaseInk(k: PhaseInkKind): string { return PHASE_SCHEMES.default[currentMode()][k]; }
