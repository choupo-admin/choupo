/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
/**
 * columnPartsView -- a column's top and bottom as the engine PUBLISHED them
 * (`columnParts` in the result JSON, C589 S2; Theory Guide sec:column-parts).
 *
 * PURE and numberless: it only reads which parts exist, in which order, and the
 * phase of each internal stream through the ONE classifier (palette.ts
 * classifyPhase).  Nothing is invented: a stream the engine did not publish has
 * no phase here (undefined), the reboiler's streams are not published yet and
 * so none are drawn.  A result without `columnParts` returns null and the node
 * falls back to the KPI reading (decanterView.ts).
 */
import type { ColumnPartRecord, ColumnPartsRecord } from "../adapters/SolverAdapter.js";
import { classifyPhase, type PhaseKind } from "../ui/plotting/palette.js";

export interface ColumnTopView {
  /** Condenser parts in physical order: more than one = zones (desuperheat, condense, subcool) as consecutive exchangers. */
  condensers: ColumnPartRecord[];
  /** The reflux drum or the decanter that follows. */
  receiver?: ColumnPartRecord;
  reboiler?: ColumnPartRecord;
  /** Phase of each published internal stream (overhead, condensate, reflux ...). */
  phases: { [stream: string]: PhaseKind };
  /** The condensate carries two liquid layers (organicLiquid published). */
  twoLiquid: boolean;
}

export function columnTopView(cp: ColumnPartsRecord | undefined): ColumnTopView | null {
  if (!cp || !Array.isArray(cp.parts) || cp.parts.length === 0) return null;
  const phases: { [s: string]: PhaseKind } = {};
  for (const [name, s] of Object.entries(cp.streams ?? {}))
    phases[name] = classifyPhase({ F: s.F, vf: s.vf, organicLiquid: s.organicLiquid });
  return {
    condensers: cp.parts.filter((p) => p.kind === "condenser"),
    receiver: cp.parts.find((p) => p.kind === "decanter" || p.kind === "refluxDrum"),
    reboiler: cp.parts.find((p) => p.kind === "reboiler"),
    phases,
    twoLiquid: phases["condensate"] === "twoLiquid",
  };
}

/** The phase a decanter's inner wire draws in: the published one when there is one, else `fallback`. */
export function topWirePhase(
  view: ColumnTopView | null, stream: "overhead" | "condensate" | "reflux", fallback: PhaseKind,
): PhaseKind {
  return view?.phases[stream] ?? fallback;
}
