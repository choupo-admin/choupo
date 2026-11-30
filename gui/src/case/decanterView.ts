/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
/**
 * decanterView -- the decanter of a column, as a drawn node.
 *
 * `condenser { type decanter; T ..; reflux organic; }` is declared INSIDE the
 * column; the canvas draws it as its own child node above the column top, with
 * the overhead vapour going up into it, the returned layer coming back down and
 * the drawn layer leaving.  PURE; the GUI computes no physics: after a run
 * every number is a KPI DistillationColumn.cpp published (decanterT_K,
 * decanterCondensate/Reflux/Draw_kmol_h, decanterOrganicFraction,
 * decanterRefluxRatio, decanterY1_/Xorg_/Xaq_/Xreflux_/Xdraw_<component>).
 * A key the run did not publish stays undefined -- never filled in.
 */
import type { JsonDict } from "../dict/index.js";
import type { UnitSpec } from "./types.js";
import { stubNodeId } from "./stubDocking.js";
import { COLUMN_TYPES } from "./dutyTypes.js";

//  A docked child of its column: the SAME id family as a duty stub (`duty:<unit>:<port>`,
//  case/stubDocking.ts), so it follows the column when the reader drags it.
export const decanterNodeId = (unit: string): string => stubNodeId(unit, "decanter");

export interface DecanterDeclared { reflux: string | undefined; T: unknown }

/** What the dict declares, or null when the column has no decanter. */
export function decanterOf(u: UnitSpec): DecanterDeclared | null {
  if (!COLUMN_TYPES.has(u.type)) return null;
  const c = (u.operation as JsonDict | undefined)?.["condenser"] as JsonDict | undefined;
  if (!c || typeof c !== "object" || c["type"] !== "decanter") return null;
  return { reflux: typeof c["reflux"] === "string" ? (c["reflux"] as string) : undefined, T: c["T"] };
}

export interface DecanterRun {
  T_K?: number;
  /** kmol/h */
  condensate?: number; reflux?: number; draw?: number;
  organicFraction?: number; refluxRatio?: number; llClosure?: number;
  components: string[];
  vapour: { [c: string]: number };
  organic: { [c: string]: number };
  aqueous: { [c: string]: number };
  returned: { [c: string]: number };
  drawn: { [c: string]: number };
}

const byPrefix = (k: { [key: string]: number }, p: string): { [c: string]: number } => {
  const o: { [c: string]: number } = {};
  for (const key of Object.keys(k)) if (key.startsWith(p)) o[key.slice(p.length)] = k[key]!;
  return o;
};

/** The published numbers, or null before a run / when the unit published none. */
export function decanterRun(kpis: { [k: string]: number } | undefined): DecanterRun | null {
  if (!kpis || !Number.isFinite(kpis["decanterT_K"])) return null;
  const organic = byPrefix(kpis, "decanterXorg_");
  const num = (k: string) => (Number.isFinite(kpis[k]) ? kpis[k] : undefined);
  return {
    T_K: num("decanterT_K"),
    condensate: num("decanterCondensate_kmol_h"), reflux: num("decanterReflux_kmol_h"),
    draw: num("decanterDraw_kmol_h"),
    organicFraction: num("decanterOrganicFraction"), refluxRatio: num("decanterRefluxRatio"),
    llClosure: num("decanterLLclosure"),
    components: Object.keys(organic),
    vapour: byPrefix(kpis, "decanterY1_"), organic, aqueous: byPrefix(kpis, "decanterXaq_"),
    returned: byPrefix(kpis, "decanterXreflux_"), drawn: byPrefix(kpis, "decanterXdraw_"),
  };
}

/** The component with the largest fraction of a layer, for the node's one-line label. */
export function dominant(x: { [c: string]: number }): string | undefined {
  let best: string | undefined; let v = -Infinity;
  for (const [c, f] of Object.entries(x)) if (f > v) { v = f; best = c; }
  return best;
}
