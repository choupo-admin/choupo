/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  Project a flowsheet JSON into React Flow nodes + edges.

  Nodes:
    - feed terminals  (input streams with no producer)
    - units           (reactor, flash, column,...)
    - product terminals (output streams not consumed by any unit)

  Edges are streams with a label.

  Layout: a layered (Sugiyama) drawing, flow left to right -- see
  flowsheetLayout.ts (DEV.md 4c C59); this file only describes the boxes,
  their ports, the room their stubs need and the wires.  No dependency.
\*---------------------------------------------------------------------------*/

import type { Edge, Node } from "@xyflow/react";

import { parse, toJson } from "../dict/index.js";
import type { JsonDict, JsonValue } from "../dict/index.js";
import { scalarToSI } from "../dict/scalarSI.js";
import type { FlowsheetView, StreamSpec, UnitSpec } from "./types.js";
// The duty/work unit-type sets — SHARED with UnitNode.tsx (single source of
// truth), so the stub node + edge here always match the handle there.
import {
  DEFAULT_FOLD_OPTIONS, layoutFlowsheet, type LayoutEdge, type LayoutNode,
} from "./flowsheetLayout.js";
import { measureLayout } from "./layoutMetrics.js";
import { stubNodeId, stubPortOf } from "./stubDocking.js";
import { dashSpec } from "./edgeDashes.js";

/** A kind's dash, from the ONE table (case/edgeDashes.ts): these edges used
 *  to carry their own literals, which the canvas then overrode -- two homes
 *  that agreed only until the table moved (C168 slice 2 moved it). */
const DASH = (k: "energy" | "duty" | "recipe"): string => dashSpec(k).dash!;
import { DUTY_TIER_COLOUR, preRunDutyTier, type DutyTier } from "./dutySign.js";
import { decanterOf, decanterNodeId } from "./decanterView.js";
import { COLUMN_TYPES, hasSingleHeatDuty, namedDuties, WORK_EXPORT_TYPES, type NamedDuty, POWER_DRAW_TYPES, POWER_DRAWING_FEEDER_TYPES, PHASE_SPLIT_TYPES, DYNAMIC_HOLDUP_TYPES } from "./dutyTypes.js";

import { ink, phaseInk } from "../theme/inks";
export interface FlowsheetGraph {
  nodes: Node[];
  edges: Edge[];
  view: FlowsheetView;
  /** Deterministic per-stream number (PFD convention), keyed by stream name.
   *  Display-only (GUI-derived, never written to the dict); the same map keys
   *  the canvas badges AND the Streams-table `#` column so they agree. */
  streamNumbers: Map<string, number>;
  /** The ESTIMATED size of every node, the one the automatic layout used
   *  (flowsheetLayout.ts) -- so a node placed later beside a saved
   *  arrangement, and the layout metric, measure boxes the same way. */
  sizes: Map<string, { width: number; height: number }>;
  /** at least one stub asked for no room (StubPlan `light`) */
  lightStubs?: true;
}

// Assign a stable PFD number to every stream in a view: feeds first (in unit
// input order), then every produced stream in unit/output order.  Deterministic
// for a given flowsheet (so the canvas and the Streams table never disagree);
// it is a presentation INDEX, not a persistent id -- editing the topology may
// renumber, like figure captions (an honest trade-off, see the forum verdict).
function assignStreamNumbers(view: FlowsheetView): Map<string, number> {
  const num = new Map<string, number>();
  let n = 0;
  const add = (s: string) => { if (s && !num.has(s)) num.set(s, ++n); };
  const produced = new Set<string>();
  for (const u of view.units) for (const o of u.outputs) produced.add(o);
  // Order intent (kept stable so the canvas badge and the Streams `#` column
  // agree): boundary feeds first, then every produced stream, THEN any stream
  // that still has no number -- interior pipes, declared tears, and inputs that
  // are not a unit output.  Without that last sweep a sectored/flattened view
  // left interior streams unnumbered ("muitas correntes nao tem numero"); now
  // EVERY stream that appears in the view (edge or table row) gets one.
  for (const u of view.units) {
    const ins = Array.isArray(u.in) ? u.in : [u.in];
    for (const s of ins) if (!produced.has(s)) add(s);   // boundary feeds first
  }
  for (const u of view.units) for (const o of u.outputs) add(o);   // then products
  // Backstop -- cover everything still missed, deterministically:
  for (const u of view.units) {                          // any input not yet seen
    const ins = Array.isArray(u.in) ? u.in : [u.in];
    for (const s of ins) add(s);
  }
  for (const s of view.tearStreams ?? []) add(s);        // declared tears
  for (const s of Object.keys(view.streams)) add(s);     // declared streams
  return num;
}

/** Stream numbers for a flowsheet, deterministic and matching the canvas.
 *  Used by the Streams table so its `#` column agrees with the diagram. */
export function streamNumbersForFlowsheet(
  flowsheet: JsonDict, rawFiles?: { [relPath: string]: string },
): Map<string, number> {
  return assignStreamNumbers(readFlowsheet(flowsheet, rawFiles));
}

//  Horizontal air between two columns of the layout: room for the wire, its
//  arrow and its number badge.  A composite view (sectors as boxes) carries
//  the `Producer/Port` namespaced label on inter-sector edges, so it gets more.
const X_GAP = 110;
const X_GAP_COMPOSITE = 150;
const X_ORIGIN = 80;
const Y_ORIGIN = 80;

/*  ESTIMATED CARD SIZES.  The layout must exist before the first paint, so it
    cannot measure; these are the sizes UnitNode / StreamTerminal render at the
    default (full) detail level, MEASURED in Chromium on 2026-10-10 and
    rounded UP -- an over-estimate costs a little air, an under-estimate costs
    an overlap.  A NUMBER A HUMAN MUST CHECK BY LOOKING (nodeDetail.ts says the
    same of its own): no test here renders a pixel.  */
const UNIT_MIN_W = 190;          // UnitNode minWidth
const UNIT_BASE_H = 84;          // header + type badge, no parameter lines
const UNIT_LINE_H = 21;          // one `k = v` parameter line (xs mono + gap)
const TERMINAL_W = 230;          // a feed/product terminal with its state line
const TERMINAL_H = 64;
const STUB_H = 42;               // a docked utility / power stub
const STUB_WITH_PRICE = 196;     // its width once a run writes its utility and its price
const DECANTER_H = 62;
const CONDPART_H = 62;           // a column's condenser part (C589 S3), above the top
const REBPART_H = 50;            // a column's reboiler part, below the base            // the decanter box docked above a column top
const STUB_GAP = 44;             // air between a box and its stub

/** Port fraction along a side -- the same rule UnitNode's defaultFrac uses. */
export function portFracOf(i: number, n: number): number {
  if (n <= 1) return 0.5;
  return 0.25 + 0.5 * (i / (n - 1));
}

/** How many `k = v` lines UnitNode's summarise() draws (at most three). */
function summaryLines(u: UnitSpec): { n: number; chars: number } {
  let n = 0;
  let chars = 0;
  for (const [k, v] of Object.entries(u.operation ?? {})) {
    if (typeof v !== "number" && typeof v !== "string") continue;
    n++;
    chars = Math.max(chars, k.length + 3 + Math.min(14, String(v).length + 3));
    if (n >= 3) break;
  }
  return { n, chars };
}

/** The estimated rendered size of a unit card. */
export function unitCardSize(u: UnitSpec, composite: boolean): { width: number; height: number } {
  const ins = Array.isArray(u.in) ? u.in.length : 1;
  const lines = composite ? { n: 0, chars: 0 } : summaryLines(u);
  //  The name term is the card at the OVERVIEW zoom, not at 100 %: at fit the
  //  legibility floor draws a unit's name at 11 px / zoom (case/legibility.ts),
  //  about 1.5-1.9x its declared size, and a card sized for the declared name
  //  was overrun by its neighbour in the next column (swro01: IntakeChamber,
  //  Remineralisation; measured real widths 360 and 385 against estimates of
  //  227 and 250; C266 item 4).  80 + 14/char keeps every swro01 card inside
  //  its column plus the gap.
  const width = Math.max(UNIT_MIN_W, 80 + 14 * u.name.length, 30 + 7.3 * lines.chars);
  const height = Math.max(
    UNIT_BASE_H + (lines.n > 0 ? 4 + UNIT_LINE_H * lines.n : 0),
    22 * Math.max(ins, u.outputs.length) + 20,
  );
  return { width: Math.round(width), height: Math.round(height) };
}

/** The estimated rendered size of a feed / product terminal. */
export function terminalSize(name: string): { width: number; height: number } {
  return { width: Math.round(Math.max(TERMINAL_W, 120 + 9 * name.length)), height: TERMINAL_H };
}

/** The estimated rendered size of a docked utility / power stub. */
export function stubSize(port: string): { width: number; height: number } {
  if (port === "decanter") return { width: 150, height: DECANTER_H };
  if (port === "condPart") return { width: 150, height: CONDPART_H };
  if (port === "reboilerPart") return { width: 130, height: REBPART_H };
  if (port.startsWith("eout:") || port.startsWith("ein:")) return { width: 150, height: STUB_H };
  if (port.startsWith("duty-")) return { width: 150, height: STUB_H };
  return { width: port === "power" ? 150 : 96, height: STUB_H };
}

/** A utility stub docked to a unit, and on which side of the box it sits. */
export interface StubPlan {
  port: "reboiler" | "condenser" | "Q" | "jacket" | "power" | "decanter" | "condPart" | "reboilerPart"
    | `eout:${string}` | `ein:${string}` | `duty-${string}`;
  side: "above" | "below";
  width: number;
  /** a stub that asks the layout for no room of its own unless the drawing has
   *  none for it (`flowsheetToGraph`), so the boxes stay where they were */
  light?: true;
  /** docked to the LEFT of the side's other stubs, which keep their places
   *  (the products leave on the right) */
  beside?: true;
}

/** The stub port of a named duty (dutyTypes.ts `namedDuties`). */
export const namedDutyPort = (d: NamedDuty): `duty-${string}` => `duty-${d.port}`;

/** Heating or cooling, for a dynamicCSTR's jacket (pre-run sign). */
function jacketHeating(
  u: UnitSpec, flowsheet: JsonDict, rawFiles?: { [relPath: string]: string },
): boolean {
  const op = u.operation as { [k: string]: JsonValue } | undefined;
  const tJacket = scalarToSI(op?.["T_jacket"]);
  // Holdup initial T sets the pre-run jacket tier sign.  It lives in the
  // vessel's own record, 0/internalStates/<unit> (task #186); the inline
  // initial{} read below is refused by the engine and kept only so a draft
  // on the canvas still draws a tier.
  const rawUnits = (flowsheet["units"] ?? []) as JsonDict[];
  const rawUnit = Array.isArray(rawUnits)
    ? rawUnits.find((ru) => String(ru["name"]) === u.name) : undefined;
  const tInitInline = scalarToSI((rawUnit?.["initial"] as JsonDict | undefined)?.["T"]);
  const tInit = Number.isFinite(tInitInline)
    ? tInitInline : (zeroInternalT(rawFiles, u.name) ?? NaN);
  return !(Number.isFinite(tJacket) && Number.isFinite(tInit) && tJacket < tInit);
}

/** An energy port nobody pairs: an `energyOutputs` entry no unit consumes, or an
 *  `energyInputs` entry whose producer is not a unit of this flowsheet.  It is
 *  drawn as a docked stub + a dashed energy wire (heat/work is a STREAM, never
 *  a node label), valued from the run's own kpi by the canvas. */
export interface UnpairedEnergyPort {
  dir: "out" | "in";
  name: string;
  kind: "work" | "heat";
  /** the unit kpi the stub reads (without `_kW`), from the declared expression */
  quantity?: string;
  /** the dictionary declares no such port: what the unit is implies it */
  implied?: true;
}

export function unpairedEnergyPorts(
  units: UnitSpec[], workCoupled: ReadonlySet<string> = new Set(),
): Map<string, UnpairedEnergyPort[]> {
  const names = new Set(units.map((u) => u.name));
  const consumed = new Set<string>();
  for (const cu of units)
    for (const ein of cu.energyInputs ?? [])
      if (typeof ein.from === "string") consumed.add(ein.from);
  const out = new Map<string, UnpairedEnergyPort[]>();
  for (const u of units) {
    const list: UnpairedEnergyPort[] = [];
    for (const eo of u.energyOutputs ?? []) {
      if (consumed.has(`${u.name}.${eo.name}`)) continue;
      const m = /[A-Za-z_][A-Za-z0-9_]*/.exec(eo.expression ?? "");
      list.push({ dir: "out", name: eo.name, kind: eo.kind,
                  ...(m ? { quantity: m[0] } : {}) });
    }
    for (const ein of u.energyInputs ?? []) {
      const d = typeof ein.from === "string" ? ein.from.indexOf(".") : -1;
      if (d > 0 && names.has(ein.from.slice(0, d))) continue;
      list.push({ dir: "in", name: ein.target, kind: ein.kind });
    }
    //  A unit that makes shaft work and declares no port for it (C716): the
    //  work still leaves it, so it is drawn like a declared one.
    if (WORK_EXPORT_TYPES.has(u.type) && !workCoupled.has(u.name)
        && !(u.energyOutputs ?? []).some((eo) => (eo.kind ?? "work") === "work"))
      list.push({ dir: "out", name: "shaft", kind: "work", quantity: "W_shaft", implied: true });
    if (list.length > 0) out.set(u.name, list);
  }
  return out;
}

/** Every stub flowsheetToGraph docks to this unit -- the SAME conditions as the
 *  stub nodes it builds, gathered once so the layout can keep their room free. */
function stubPlanFor(
  u: UnitSpec, flowsheet: JsonDict, rawFiles: { [relPath: string]: string } | undefined,
  heatLinked: Set<string>, workCoupled: Set<string>,
  /** the pre-run sign of the unit's one generic duty; undefined: it has none */
  dutyTier: DutyTier | undefined,
  op: JsonDict, unpaired?: UnpairedEnergyPort[],
): StubPlan[] {
  const plan: StubPlan[] = [];
  if (COLUMN_TYPES.has(u.type)) {
    if (!heatLinked.has(`${u.name}:reboiler`))
      plan.push({ port: "reboiler", side: "below", width: stubSize("reboiler").width });
    if (!heatLinked.has(`${u.name}:condenser`))
      plan.push({ port: "condenser", side: "above", width: stubSize("condenser").width });
    //  A decanter column draws its PARTS (C589 S3): physical order left to right above the
    //  top -- the condenser's utility, the condenser, the decanter -- and the reboiler
    //  part below the base beside its utility.
    if (decanterOf(u)) {
      plan.push({ port: "condPart", side: "above", width: stubSize("condPart").width });
      plan.push({ port: "decanter", side: "above", width: stubSize("decanter").width });
      plan.push({ port: "reboilerPart", side: "below", width: stubSize("reboilerPart").width });
    }
  }
  //  A heat and a power stub on one side: each needs the width its run fills.
  const both = dutyTier !== undefined && POWER_DRAW_TYPES.has(u.type);
  if (dutyTier !== undefined)
    plan.push({ port: "Q", side: dutyQSide(dutyTier), width: both ? STUB_WITH_PRICE : stubSize("Q").width,
                ...(LIGHT_STUB_TYPES.has(u.type) ? { light: true as const } : {}) });
  if (DYNAMIC_HOLDUP_TYPES.has(u.type)) {
    const ua = scalarToSI((u.operation as { [k: string]: JsonValue } | undefined)?.["UA"]);
    if (Number.isFinite(ua) && ua > 0)
      plan.push({ port: "jacket", side: jacketHeating(u, flowsheet, rawFiles) ? "below" : "above",
                  width: stubSize("jacket").width });
  }
  const isDraw = POWER_DRAW_TYPES.has(u.type);
  if (u.type === "electricLoad" || (isDraw && !workCoupled.has(u.name)))
    plan.push({ port: "power", side: "below", width: both ? STUB_WITH_PRICE : stubSize("power").width,
                ...(LIGHT_STUB_TYPES.has(u.type) ? { light: true as const } : {}) });
  for (const ep of unpaired ?? [])
    plan.push({ port: `${ep.dir === "out" ? "eout" : "ein"}:${ep.name}`, side: "below",
                width: stubSize("eout:").width, ...(ep.implied ? { light: true as const } : {}) });
  for (const d of namedDuties(u.type, op)) {
    const port = namedDutyPort(d);
    plan.push({ port, side: d.tier === "cooling" ? "above" : "below",
                width: stubSize(port).width, beside: true, light: true });
  }
  return plan;
}

/** Where a single-duty stub docks: a cooling duty above the box, a heating
 *  or a not-yet-known one below.  ONE home: the stub's position, its
 *  handle (StreamTerminal) and the unit's anchor (UnitNode) all read it, so
 *  a sign the run later reveals never moves the stub off its anchor. */
export function dutyQSide(tier: DutyTier): "above" | "below" {
  return tier === "cooling" ? "above" : "below";
}

/** The unit types whose stubs joined the drawing in C716, when the shipped
 *  drawings were already arranged: their stubs are `light` (StubPlan). */
const LIGHT_STUB_TYPES = new Set(["mixer", "agitatedVessel", "packedAbsorber",
  "spiralWoundModule", "membraneSW", "mill"]);

/** The room a unit's stubs need on one side of its box. */
function stubClearance(plan: StubPlan[], side: "above" | "below", reserveLight: boolean): number {
  const hs = plan.filter((s) => s.side === side && !(s.light && !reserveLight)).map((s) => stubSize(s.port).height);
  return hs.length > 0 ? STUB_GAP + Math.max(...hs) : 0;
}

export function flowsheetToGraph(
  flowsheet: JsonDict,
  rawFiles?: { [relPath: string]: string },
): FlowsheetGraph {
  //  A drawing the layout FOLDED into two rows (flowsheetLayout.ts step 7)
  //  is kept only if, measured with the C59 yardstick (layoutMetrics.ts) on
  //  the wires the canvas actually draws -- energy wires and utility stubs
  //  included, which the layout does not see -- it has no more overlapping
  //  boxes, wires through boxes or crossings than the unfolded one; else
  //  the next-ranked fold is tried (up to FOLD_TRIES), else no fold.  A
  //  return wire has more corners than the wire it replaces: that is the
  //  price of a fold, and the only one it may charge.
  const build = (rank: number | null) => buildRoomy(flowsheet, rawFiles, rank);
  const first = build(0);
  if (!isFolded(first)) return first;
  const flat = build(null);
  const b = measureLayout(flat);
  let g: FlowsheetGraph = first;
  for (let rank = 0; rank < FOLD_TRIES; rank++) {
    if (rank > 0) g = build(rank);
    if (!isFolded(g)) break;
    const a = measureLayout(g);
    if (a.overlaps <= b.overlaps && a.throughNodes <= b.throughNodes && a.crossings <= b.crossings)
      return g;
  }
  return flat;
}

/** The drawing with the boxes where they are without the `light` stubs, unless
 *  one of those stubs then lands on something: only then does the layout make
 *  room for them (C716). */
function buildRoomy(
  flowsheet: JsonDict, rawFiles: { [relPath: string]: string } | undefined, rank: number | null,
): FlowsheetGraph {
  const tight = buildGraph(flowsheet, rawFiles, rank, false);
  if (!tight.lightStubs) return tight;
  const roomy = buildGraph(flowsheet, rawFiles, rank, true);
  const hits = (g: FlowsheetGraph) => { const m = measureLayout(g); return m.overlaps + m.throughNodes; };
  return hits(tight) <= hits(roomy) ? tight : roomy;
}

const FOLD_TRIES = 3;
const isFolded = (g: FlowsheetGraph) =>
  g.edges.some((e) => (e.data as { wrap?: boolean } | undefined)?.wrap === true);

function buildGraph(
  flowsheet: JsonDict,
  rawFiles: { [relPath: string]: string } | undefined,
  foldRank: number | null,
  reserveLight: boolean,
): FlowsheetGraph {
  const view = readFlowsheet(flowsheet, rawFiles);

  const producers = new Map<string, string>(); // stream -> unit name
  const consumers = new Map<string, string[]>();
  for (const u of view.units) {
    for (const out of u.outputs) producers.set(out, u.name);
    const ins = Array.isArray(u.in) ? u.in : [u.in];
    for (const s of ins) {
      const list = consumers.get(s) ?? [];
      list.push(u.name);
      consumers.set(s, list);
    }
  }

  // All stream names = explicit streams + every output mentioned.
  const allStreams = new Set<string>();
  for (const s of Object.keys(view.streams)) allStreams.add(s);
  for (const u of view.units) for (const o of u.outputs) allStreams.add(o);

  // Feeds: streams declared as inputs to a unit but never produced.
  const feeds = new Set<string>();
  for (const u of view.units) {
    const ins = Array.isArray(u.in) ? u.in : [u.in];
    for (const s of ins) if (!producers.has(s)) feeds.add(s);
  }

  // Products: streams produced but never consumed.
  const products = new Set<string>();
  for (const s of allStreams) {
    if (producers.has(s) && !consumers.has(s)) products.add(s);
  }

  // Column ports that are HEAT-LINKED (consumed by some unit's energyInputs
  // `from <col>.<port>`, kind heat): their auto utility-stub is suppressed
  // and the column handle becomes a SOURCE feeding the link, not a target
  // for a utility stub.  Keyed "<col>:<port>".
  const heatLinked = new Set<string>();
  for (const cu of view.units)
    for (const ein of cu.energyInputs ?? [])
      if (ein.kind === "heat" && typeof ein.from === "string") {
        const d = ein.from.indexOf(".");
        if (d > 0) heatLinked.add(ein.from.slice(0, d) + ":" + ein.from.slice(d + 1));
      }

  // Units mechanically coupled by a WORK wire -- driven by one (an energyInput
  // of kind work) OR exporting their shaft to one (their port is some unit's
  // `from`).  Their W is mechanical, not grid electricity, so they get NO power
  // stub (mirrors the engine's allocateUtilities skip; no double-count).
  const workCoupled = new Set<string>();
  for (const cu of view.units)
    for (const ein of cu.energyInputs ?? [])
      if ((ein.kind ?? "work") === "work") {
        workCoupled.add(cu.name);
        if (typeof ein.from === "string") {
          const d = ein.from.indexOf(".");
          workCoupled.add(d > 0 ? ein.from.slice(0, d) : ein.from);
        }
      }

  // THE LAYOUT (DEV.md 4c C59): a layered drawing computed by
  // case/flowsheetLayout.ts -- declared tears are the back edges, feeds sit
  // just before their consumer and products just after their producer,
  // crossings are reduced and the main train is straightened.  This block
  // only describes the picture to it: every box with its estimated size and
  // its ports in the order UnitNode draws them, the room its docked utility
  // stubs need, and every wire.  A curated `.cho` layout, or the reader's own
  // arrangement, still wins over it (FlowCanvas.tsx).
  const tearSet = view.tearStreams ?? new Set<string>();
  const unitsByName = new Map(view.units.map((u) => [u.name, u]));
  const composite = view.units.some((u) => u.type === "sector");
  // THE PRE-RUN SIGN of each single heat duty -- ONE evaluation
  // (case/dutySign.ts), read by the stub's side, its node, its wire and the
  // unit's anchor, so the four can never disagree.
  const dutyCtx = { producers, unitsByName,
                    streams: view.streams,
                    operationOf: (u: UnitSpec) => memberOperation(u, rawFiles) };
  const opFor = dutyCtx.operationOf;
  // A unit at either end of a heat WIRE: its duty is on that wire (C716).
  const heatWired = new Set<string>();
  for (const cu of view.units)
    for (const ein of cu.energyInputs ?? []) {
      const src = typeof ein.from === "string" ? ein.from.split(".")[0]! : "";
      if (ein.kind !== "heat" || !unitsByName.has(src)) continue;
      heatWired.add(cu.name);
      heatWired.add(src);
    }
  const dutyTierOf = new Map<string, DutyTier>();
  for (const u of view.units)
    if (hasSingleHeatDuty(u.type, opFor(u)) && !(LIGHT_STUB_TYPES.has(u.type) && heatWired.has(u.name)))
      dutyTierOf.set(u.name, preRunDutyTier(u, dutyCtx));
  const unpairedOf = unpairedEnergyPorts(view.units, workCoupled);
  const stubsOf = new Map<string, StubPlan[]>();
  for (const u of view.units)
    stubsOf.set(u.name, stubPlanFor(u, flowsheet, rawFiles, heatLinked, workCoupled,
                                    dutyTierOf.get(u.name), opFor(u),
                                    unpairedOf.get(u.name)));

  const lNodes: LayoutNode[] = [];
  for (const f of feeds)
    lNodes.push({ id: `stream:${f}`, ...terminalSize(f),
                  ins: [], outs: [{ id: f, frac: 0.5 }], terminal: true });
  for (const u of view.units) {
    const ins = Array.isArray(u.in) ? u.in : [u.in];
    const size = unitCardSize(u, composite);
    const plan = stubsOf.get(u.name) ?? [];
    lNodes.push({
      id: `unit:${u.name}`,
      width: size.width,
      height: size.height,
      ins: ins.map((s, i) => ({ id: s, frac: portFracOf(i, ins.length) })),
      outs: u.outputs.map((s, j) => ({
        id: s,
        frac: portFracOf(PHASE_SPLIT_TYPES.has(u.type) ? u.outputs.length - 1 - j : j, u.outputs.length),
      })),
      above: stubClearance(plan, "above", reserveLight),
      below: stubClearance(plan, "below", reserveLight),
    });
  }
  // Product terminals in a stable order: by producing unit, then its output
  // slot (a separator's vapour above its liquid, as UnitNode draws it).
  const phaseRankOf = (p: string): number => {
    const owner = producers.get(p);
    const u = owner ? unitsByName.get(owner) : undefined;
    if (!u) return 0;
    const j = u.outputs.indexOf(p);
    if (j < 0) return 0;
    return PHASE_SPLIT_TYPES.has(u.type) ? u.outputs.length - 1 - j : j;
  };
  const producerRankOf = (p: string): number => {
    const owner = producers.get(p);
    const idx = owner ? view.units.findIndex((u) => u.name === owner) : -1;
    return idx < 0 ? Number.MAX_SAFE_INTEGER : idx;
  };
  const orderedProducts = [...products].sort(
    (a, b) => producerRankOf(a) - producerRankOf(b) || phaseRankOf(a) - phaseRankOf(b),
  );
  for (const p of orderedProducts)
    lNodes.push({ id: `stream:${p}`, ...terminalSize(p),
                  ins: [{ id: p, frac: 0.5 }], outs: [], terminal: true });

  const lEdges: LayoutEdge[] = [];
  for (const u of view.units) {
    const ins = Array.isArray(u.in) ? u.in : [u.in];
    for (const s of ins) {
      const sourceUnit = producers.get(s);
      const source = sourceUnit ? `unit:${sourceUnit}` : `stream:${s}`;
      lEdges.push({ id: `e:${source}->unit:${u.name}:${s}`, source, target: `unit:${u.name}`,
                    sourcePort: s, targetPort: s, kind: tearSet.has(s) ? "tear" : "material" });
    }
    for (const o of u.outputs)
      if (!consumers.has(o))
        lEdges.push({ id: `e:unit:${u.name}->stream:${o}:${o}`, source: `unit:${u.name}`,
                      target: `stream:${o}`, sourcePort: o, targetPort: o, kind: "material" });
    //  An energy wire says nothing about which way the PROCESS flows (a
    //  turbine may drive a compressor upstream of it), so it places a unit
    //  only when that unit has no stream to be placed by -- an electrical
    //  load, a motor -- and is otherwise left to the canvas to draw.
    const streamless = (name: string) => {
      const x = unitsByName.get(name);
      if (!x) return false;
      const xin = Array.isArray(x.in) ? x.in : [x.in];
      return xin.filter((s) => !!s).length === 0 && x.outputs.length === 0;
    };
    for (const ein of u.energyInputs ?? []) {
      const dot = ein.from.indexOf(".");
      const src = dot > 0 ? ein.from.slice(0, dot) : "";
      if (dot > 0 && (streamless(src) || streamless(u.name)))
        lEdges.push({ id: `soft:energy:${ein.from}->${u.name}`, source: `unit:${src}`,
                      target: `unit:${u.name}`, kind: "soft" });
    }
    const dt = (u as { dischargeTo?: unknown }).dischargeTo;
    if (typeof dt === "string" && dt.length > 0)
      lEdges.push({ id: `soft:discharge:${u.name}->${dt}`, source: `unit:${u.name}`,
                    target: `unit:${dt}`, kind: "soft", targetFrac: 0 });
  }
  {
    const recipeRaw = (flowsheet as { recipe?: unknown }).recipe;
    if (Array.isArray(recipeRaw))
      recipeRaw.forEach((evRaw, i) => {
        const ev = evRaw as { action?: unknown; from?: unknown; to?: unknown };
        if (ev.action !== "transfer" || typeof ev.from !== "string" || typeof ev.to !== "string") return;
        lEdges.push({ id: `soft:recipe:${i}`, source: `unit:${ev.from}`, target: `unit:${ev.to}`,
                      kind: "soft", targetFrac: 0 });
      });
  }

  const layout = layoutFlowsheet(lNodes, lEdges, {
    xGap: composite ? X_GAP_COMPOSITE : X_GAP,
    originX: X_ORIGIN,
    originY: Y_ORIGIN,
    fold: foldRank === null ? false : { ...DEFAULT_FOLD_OPTIONS, rank: foldRank },
  });
  const positions = layout.positions;
  const posOf = (id: string) => positions.get(id) ?? { x: X_ORIGIN, y: Y_ORIGIN };
  // Where a docked stub sits: centred on its owner, above or below the box.
  const stubPosition = (u: UnitSpec, plan: StubPlan): { x: number; y: number } => {
    const p = posOf(`unit:${u.name}`);
    const size = unitCardSize(u, composite);
    const all = (stubsOf.get(u.name) ?? []).filter((s) => s.side === plan.side);
    //  A `beside` stub never moves the ones that were there: they are centred
    //  as if it did not exist, and it precedes the first of them on the left.
    const others = all.filter((s) => !s.beside);
    if (plan.beside && others.length > 0) {
      const left = Math.min(...others.map((o) => stubPosition(u, o).x));
      const mine = all.filter((s) => s.beside);
      const shift = mine.slice(0, mine.indexOf(plan) + 1).reduce((a, q) => a + q.width + 16, 0);
      //  Beside a decanter column's parts the row is full, and the neighbour's
      //  own stub ends there: one row further out, under the unit's left edge,
      //  where the wire can pass beside them.
      if (left > p.x && others.some((o) => o.port === "condPart" || o.port === "reboilerPart"))
        return { x: Math.round(p.x - 14 + plan.width / 2 + 16 - shift),
                 y: stubPosition(u, others[0]!).y + (plan.side === "below" ? 1 : -1) * (REBPART_H + 8) };
      return { x: left - shift, y: stubPosition(u, others[0]!).y };
    }
    const list = plan.beside ? all : others;
    const k = list.indexOf(plan);
    const n = list.length;
    //  A side that carries a column PART (condenser / decanter / reboiler) is packed by the
    //  widths of its items, so the utility stub and the part beside it never overlap.
    const packed = list.some((q) => q.port === "condPart" || q.port === "reboilerPart" || q.width === STUB_WITH_PRICE);
    let x = p.x + size.width / 2 - plan.width / 2 + (k - (n - 1) / 2) * (plan.width + 16);
    if (packed) {
      const total = list.reduce((a, q) => a + q.width, 0) + 24 * (n - 1);
      const before = list.slice(0, k).reduce((a, q) => a + q.width + 24, 0);
      x = p.x + size.width / 2 - total / 2 + before;
    }
    return plan.side === "below"
      ? { x: Math.round(x), y: p.y + size.height + STUB_GAP }
      : { x: Math.round(x), y: p.y - STUB_GAP - stubSize(plan.port).height };
  };
  const stubAt = (u: UnitSpec, port: StubPlan["port"]) => {
    const plan = (stubsOf.get(u.name) ?? []).find((s) => s.port === port);
    return plan ? stubPosition(u, plan) : posOf(`unit:${u.name}`);
  };
  // Build React Flow nodes.
  const nodes: Node[] = [];
  for (const f of feeds) {
    nodes.push({
      id: `stream:${f}`,
      type: "streamTerminal",
      // A feed is a plant INPUT: seed its terminal with the authored state, or
      // the ambient default (25 C / 1 atm) when the case carries it in 0/ we do
      // not yet read here -- never a blank 0 K / 0 Pa.
      data: { name: f, role: "feed",
              stream: view.streams[f] ?? { F: 0, T: AMBIENT_T, P: AMBIENT_P, composition: {} } },
      position: posOf(`stream:${f}`),
    });
  }
  // RECIPE-edge participation (batch campaigns): which units source/sink a
  // dashed recipe/discharge edge.  Computed BEFORE the nodes so UnitNode can
  // render the teal `recipe-out` / `recipe-in` docking handles -- React Flow
  // silently DROPS an edge whose named handle does not exist on the node.
  const recipeOut = new Set<string>();
  const recipeIn = new Set<string>();
  {
    const recipeRawPre = (flowsheet as { recipe?: unknown }).recipe;
    if (Array.isArray(recipeRawPre)) {
      for (const evRaw of recipeRawPre) {
        const ev = evRaw as { action?: unknown; from?: unknown; to?: unknown };
        if (ev.action !== "transfer") continue;
        if (typeof ev.from === "string") recipeOut.add(ev.from);
        if (typeof ev.to === "string") recipeIn.add(ev.to);
      }
    }
    for (const u of view.units) {
      const dt = (u as { dischargeTo?: unknown }).dischargeTo;
      if (typeof dt === "string" && dt.length > 0) {
        recipeOut.add(u.name);
        recipeIn.add(dt);
      }
    }
  }

  for (const u of view.units) {
    const linkedPorts = ["reboiler", "condenser"].filter((p) => heatLinked.has(`${u.name}:${p}`));
    // Does this unit get a ⚡ power stub? (a grid-drawing pump/compressor or a
    // generator) -> it needs a docking handle for the stub edge.
    const energyPorts = unpairedOf.get(u.name) ?? [];
    const powerStub = u.type === "electricLoad"
      || (POWER_DRAW_TYPES.has(u.type) && !workCoupled.has(u.name));
    nodes.push({
      id: `unit:${u.name}`,
      type: "unitNode",
      data: { unit: u, heatLinkedPorts: linkedPorts, powerStub,
              energyOut: energyPorts.some((e) => e.dir === "out"),
              namedDuties: namedDuties(u.type, opFor(u)).map((d, i) => ({
                port: namedDutyPort(d), tier: d.tier,
                left: decanterOf(u) ? 1 : Math.max(8, 26 - 9 * i) })),
              ...(dutyTierOf.has(u.name)
                ? { dutyQTier: dutyTierOf.get(u.name), dutyQSide: dutyQSide(dutyTierOf.get(u.name)!) }
                : {}),
              recipeOut: recipeOut.has(u.name), recipeIn: recipeIn.has(u.name) },
      position: posOf(`unit:${u.name}`),
    });
  }
  for (const p of products) {
    nodes.push({
      id: `stream:${p}`,
      type: "streamTerminal",
      data: { name: p, role: "product", stream: view.streams[p] ?? null },
      position: posOf(`stream:${p}`),
    });
  }

  // A distillation column carries two intrinsic heat duties: a reboiler
  // (heating, at the base) and a condenser (cooling, at the top).  Dock a
  // synthetic UTILITY stub to the column's bottom and top so "heat at the
  // base, cold at the top" reads straight off the canvas.  Values are
  // filled post-run from the column KPIs (Q_reboiler_kW / Q_condenser_kW);
  // the utilityAllocation report sizes the real steam / cooling water.
  // They belong to the toggleable `utility` class.
  for (const u of view.units) {
    if (!COLUMN_TYPES.has(u.type)) continue;
    // Explicit per-port utility named in the dict (operation.<port>.utility),
    // if any --- shown on the stub; otherwise the stub just reads its tier
    // (the auto-picked utility lives in the utilityAllocation report).
    const portUtility = (port: string): string | undefined => {
      const op = u.operation as { [k: string]: JsonValue } | undefined;
      const blk = op?.[port] as { utility?: JsonValue } | undefined;
      return typeof blk?.utility === "string" ? blk.utility : undefined;
    };
    // Heat-linked ports show the link edge instead of a utility stub.
    if (!heatLinked.has(`${u.name}:reboiler`))
      nodes.push({
        id: stubNodeId(u.name, "reboiler"),
        type: "streamTerminal",
        data: { name: "reboiler", role: "utility", dutyPort: "reboiler",
                ownerUnit: u.name, tier: "heating", utilityName: portUtility("reboiler") },
        position: stubAt(u, "reboiler"),
      });
    if (!heatLinked.has(`${u.name}:condenser`))
      nodes.push({
        id: stubNodeId(u.name, "condenser"),
        type: "streamTerminal",
        data: { name: "condenser", role: "utility", dutyPort: "condenser",
                ownerUnit: u.name, tier: "cooling", utilityName: portUtility("condenser") },
        position: stubAt(u, "condenser"),
      });
  }

  //  A column's DECANTER (`condenser { type decanter; }`) is drawn with its PARTS in the
  //  physical order (C589 S3): top vapour -> CONDENSER part (the cold utility enters
  //  here) -> condensate -> DECANTER -> reflux back / draw out; the REBOILER part
  //  below the base with its hot utility.  What each part shows is what the engine
  //  published (`columnParts`, ui/ColumnPartNode.tsx); the structure is the dict's.
  for (const u of view.units) {
    const dec = decanterOf(u);
    if (!dec) continue;
    for (const part of ["condPart", "reboilerPart"] as const)
      nodes.push({
        id: stubNodeId(u.name, part),
        type: "columnPartNode",
        data: { ownerUnit: u.name, part: part === "condPart" ? "condenser" : "reboiler" },
        position: stubAt(u, part),
      });
    nodes.push({
      id: decanterNodeId(u.name),
      type: "decanterNode",
      data: { ownerUnit: u.name, reflux: dec.reflux, label: "decanter" },
      position: stubAt(u, "decanter"),
    });
  }

  // A heater / cooler / heat-exchanger carries ONE intrinsic heat duty (kpi
  // "Q").  Dock a single utility stub to it -- below if heating, above if
  // cooling -- mirroring the column's reboiler/condenser.  Value + allocated
  // utility + €/h fill post-run from the result (FlowCanvas reads kpi "Q_kW"
  // and the utilityAllocation row with empty port).
  for (const u of view.units) {
    if (!dutyTierOf.has(u.name)) continue;
    // The pre-run sign: what the declaration says, or "unknown" -- never
    // "heating" by default (case/dutySign.ts).  Post-run the sign of the
    // resolved Q is authoritative (FlowCanvas/StreamTerminal).
    const tier = dutyTierOf.get(u.name) ?? "unknown";
    //  The utility the case DECLARES for this duty: `utility <name>;` at the
    //  unit's own level, beside `type` (DEV.md 4c C52) -- the key the
    //  engine's allocation reads.  This used to read `operation.utility`, a
    //  key no engine reader has ever read.
    const declUtil = u.utility;
    nodes.push({
      id: stubNodeId(u.name, "Q"),
      type: "streamTerminal",
      data: { name: "duty", role: "utility", dutyPort: "Q", ownerUnit: u.name,
              tier, dockSide: dutyQSide(tier), utilityName: typeof declUtil === "string" ? declUtil : undefined },
      position: stubAt(u, "Q"),
    });
  }

  // The NAMED duties beside the generic one (C716): each its own utility stub,
  // valued from its own KPI (FlowCanvas reads `dutyKpi`).
  for (const u of view.units)
    for (const d of namedDuties(u.type, opFor(u))) {
      const port = namedDutyPort(d);
      nodes.push({
        id: stubNodeId(u.name, port),
        type: "streamTerminal",
        data: { name: d.port, role: "utility", dutyPort: d.port, dutyKpi: d.kpi, ownerUnit: u.name,
                tier: d.tier, dockSide: d.tier === "cooling" ? "above" : "below",
                utilityName: d.utility },
        position: stubAt(u, port),
      });
    }

  // Jacket stub: a dynamicCSTR's heat-transfer jacket (operation.UA + T_jacket)
  // is its energy boundary -- heat is a STREAM, never a Q= on the node.  Dock a
  // utility stub keyed dutyPort:"jacket", tier from sign(T_jacket - T_initial)
  // (jacket above the holdup => heating, below => cooling).  Only when UA > 0
  // (no UA => an adiabatic vessel, no jacket).  T_jacket may be driven by a
  // controller at run time; the live scrub overlay (slice 2) updates the tier.
  for (const u of view.units) {
    if (!DYNAMIC_HOLDUP_TYPES.has(u.type)) continue;
    const op = u.operation as { [k: string]: JsonValue } | undefined;
    const ua = scalarToSI(op?.["UA"]);
    if (!(Number.isFinite(ua) && ua > 0)) continue;
    const heating = jacketHeating(u, flowsheet, rawFiles);
    nodes.push({
      id: stubNodeId(u.name, "jacket"),
      type: "streamTerminal",
      data: { name: "jacket", role: "utility", dutyPort: "jacket", ownerUnit: u.name,
              tier: heating ? "heating" : "cooling" },
      position: stubAt(u, "jacket"),
    });
  }

  const generatorOf = (u: UnitSpec): boolean => u.type === "electricLoad"
    && !(u.energyInputs ?? []).some((ei) => {
      const src = view.units.find((x) => x.name === ei.from.split(".")[0]);
      return src !== undefined && POWER_DRAWING_FEEDER_TYPES.has(src.type);
    });
  // ⚡ Power stub: a pump / compressor MOTOR draws grid electricity (its W comes
  // from the grid when not wired), an electricLoad GENERATOR feeds it back.
  // The symmetric twin of the heat duty stub; value + €/h fill post-run from
  // the utilityAllocation power rows (FlowCanvas).
  for (const u of view.units) {
    const isDraw = POWER_DRAW_TYPES.has(u.type);
    //  An electricLoad is a GENERATOR when its wires carry work a unit EXTRACTS
    //  (a turbine) and a RECTIFIER when ANY feeder DRAWS power (the engine's
    //  rule, a feeder publishing `drawsPower`: dutyTypes.ts).  Pre-run guess
    //  only: after a run the stub reads the run's own utilityAllocation row.
    const isLoad = u.type === "electricLoad";
    const isGen  = generatorOf(u);
    if (!isDraw && !isLoad) continue;
    if (isDraw && workCoupled.has(u.name)) continue;   // mechanically driven -> no grid stub
    nodes.push({
      id: stubNodeId(u.name, "power"),
      type: "streamTerminal",
      data: { name: "power", role: "utility", dutyPort: "power", ownerUnit: u.name,
              tier: "power",
              utilityName: isGen ? "electricity (generated)" : "electricity" },
      position: stubAt(u, "power"),
    });
  }

  // Unpaired energy ports (work exported with no consumer, an input with no
  // producer): a docked stub on the unit.  The value is the run's own kpi,
  // filled by the canvas (FlowCanvas) -- never computed here.
  for (const u of view.units) {
    for (const ep of unpairedOf.get(u.name) ?? []) {
      const port = `${ep.dir === "out" ? "eout" : "ein"}:${ep.name}`;
      nodes.push({
        id: stubNodeId(u.name, port),
        type: "streamTerminal",
        data: { name: ep.name, role: "utility", ownerUnit: u.name,
                energyStub: { dir: ep.dir, kind: ep.kind, quantity: ep.quantity } },
        position: stubAt(u, port as StubPlan["port"]),
      });
    }
  }

  // Build edges. One per (stream, consumer) pair so multi-consumer streams render.
  //
  // Each unit-node now exposes ONE handle per input stream (left side)
  // and ONE handle per output stream (right side), with handle id =
  // stream name (see UnitNode.tsx).  We pass targetHandle / sourceHandle
  // so React Flow lands each edge on its dedicated dot, instead of
  // bunching everything onto a single connector.
  const edges: Edge[] = [];
  //  The DRAWN layer of a decanter column is its first output (the distillate):
  //  the wire leaves the decanter's aqueous port, not the column.
  const drawSource = (unitName: string | undefined, stream: string): string | undefined => {
    const du = unitName ? unitsByName.get(unitName) : undefined;
    return du && decanterOf(du) && du.outputs[0] === stream ? decanterNodeId(du.name) : undefined;
  };
  const wrapRouteOf = (eid: string) => {
    if (!layout.wrapEdges.has(eid)) return undefined;
    const legs = layout.routeOutset.get(eid);
    const routeY = layout.routeY.get(eid);
    return { ...(routeY !== undefined ? { routeY } : {}),
             ...(legs ? { sourceOutset: legs.source, targetOutset: legs.target } : {}) };
  };
  for (const u of view.units) {
    const ins = Array.isArray(u.in) ? u.in : [u.in];
    for (const s of ins) {
      const sourceUnit = producers.get(s);
      const source = sourceUnit ? `unit:${sourceUnit}` : `stream:${s}`;
      const isTear = tearSet.has(s);
      const eid = `e:${source}->unit:${u.name}:${s}`;
      //  A cycle nobody declared a tear for (a dynamic case, a loop drawn in
      //  a sector view) is broken by the layout too, and its back edge is
      //  ROUTED like a recycle -- but it carries no `kind: "tear"`, because
      //  the cut mark says the solver guesses this stream, and here no
      //  solver was told to.  `routeY` is where the layout put the run.
      const back = layout.backEdges.has(eid);
      const wraps = layout.wrapEdges.has(eid);
      const routeY = layout.routeY.get(eid);
      const legs = layout.routeOutset.get(eid);
      const route = {
        ...(routeY !== undefined ? { routeY } : {}),
        ...(legs ? { sourceOutset: legs.source, targetOutset: legs.target } : {}),
      };
      edges.push({
        id: eid,
        source: drawSource(sourceUnit, s) ?? source,
        target: `unit:${u.name}`,
        // On the upstream side: if it's a unit, route from that
        // unit's output handle for stream `s`.  If it's a feed
        // terminal, the terminal has no handle ids -- React Flow
        // attaches to its default.
...(sourceUnit ? { sourceHandle: drawSource(sourceUnit, s) ? "aq" : s } : {}),
        targetHandle: s,
        label: s,
        // Tear edges route via the custom TearEdge component, which
        // draws an explicit U-turn below (or above) the train, at the
        // depth the layout chose.  Default smoothstep for same-row
        // back-edges disappears behind intermediate nodes; the custom
        // path keeps the recycle visually distinct.
        //  A stream from the first row of a FOLDED drawing to the second
        //  (flowsheetLayout.ts step 7) is a RETURN WIRE: TearEdge's U in
        //  the lane the layout chose, with no cut mark (FlowCanvas).
        type: isTear || back || wraps ? "tear" : "smoothstep",
        animated: false,
        ...(isTear
          ? { data: { kind: "tear", ...route }, zIndex: 1000 }
          : back
            ? { data: { backEdge: true, ...route }, zIndex: 1000 }
            : wraps
              ? { data: { wrap: true, ...route } }
              : {}),
      });
    }
    for (const o of u.outputs) {
      if (!consumers.has(o)) {
        const eid = `e:unit:${u.name}->stream:${o}:${o}`;
        const wrapRoute = wrapRouteOf(eid);
        edges.push({
          id: eid,
          source: drawSource(u.name, o) ?? `unit:${u.name}`,
          target: `stream:${o}`,
          sourceHandle: drawSource(u.name, o) ? "aq" : o,
          label: o,
          type: wrapRoute ? "tear" : "smoothstep",
          animated: false,
          ...(wrapRoute ? { data: { wrap: true, ...wrapRoute } } : {}),
        });
      }
    }
    // Energy wires.  One edge per consumer's `energyInputs`
    // entry, source = producer's matching `energyOutputs.name`, target =
    // this unit (the consumer's `target` operation key).  Styled dashed
    // + warm accent so the energy graph is visually distinct from the
    // material graph.  Both endpoints are units --- there is no
    // intermediate stream node (energy is bookkeeping, not a stream).
    for (const ep of unpairedOf.get(u.name) ?? []) {
      const isOut = ep.dir === "out";
      const stub = stubNodeId(u.name, `${isOut ? "eout" : "ein"}:${ep.name}`);
      const col = ep.kind === "heat" ? ink("heat") : ink("work");
      edges.push({
        id: `e:energy:${u.name}:${isOut ? "out" : "in"}:${ep.name}`,
        source: isOut ? `unit:${u.name}` : stub,
        target: isOut ? stub : `unit:${u.name}`,
        ...(isOut ? { sourceHandle: "energy-out" } : { targetHandle: "energy-in" }),
        type: "smoothstep",
        animated: false,
        style: { stroke: col, strokeWidth: 1.6, strokeDasharray: DASH("energy") },
        data: { kind: "energy", energyKind: ep.kind, unpaired: true },
      });
    }
    if (u.energyInputs) {
      for (const ein of u.energyInputs) {
        const dot = ein.from.indexOf(".");
        if (dot < 0) continue;
        const srcUnit = ein.from.slice(0, dot);
        if (!unitsByName.has(srcUnit)) continue;   // unpaired: drawn as a stub above
        const srcPort = ein.from.slice(dot + 1);
        const isHeat = ein.kind === "heat";
        // A heat-link FROM a column's condenser/reboiler leaves that port's
        // handle (top / base); otherwise the producer's generic energy-out.
        const fromColumnPort = srcPort === "condenser" || srcPort === "reboiler";
        edges.push({
          id: `e:energy:${srcUnit}->unit:${u.name}:${ein.target}`,
          source: `unit:${srcUnit}`,
          target: `unit:${u.name}`,
          // Attach to the producer's `energy-out` source handle (or the
          // column port handle) and the consumer's `energy-in` target handle.
          // Without these the edge has no dot to land on --- especially for a
          // stream-less consumer like electricLoad.
          sourceHandle: fromColumnPort ? srcPort : "energy-out",
          targetHandle: "energy-in",
          label: ein.kind === "heat" ? `Q -> ${ein.target}` : `W -> ${ein.target}`,
          type: "smoothstep",
          animated: false,
          style: {
            stroke: isHeat ? ink("heat") : ink("work"),   // heat = orange, work = amber
            strokeWidth: 1.6,
            strokeDasharray: DASH("energy"),
          },
          labelStyle: { fill: isHeat ? ink("heat") : ink("work"), fontWeight: 600 },
          data: { kind: "energy", energyKind: ein.kind },
        });
      }
    }
  }

  // RECIPE edges (batch campaigns).  A `transfer` is an EVENT, not a
  // permanent stream -- the topology is honest -- but two disconnected
  // vessels teach the wrong story (Vitor's batch audit, 2026-07-20).  Draw
  // each recipe transfer as a dashed edge labelled with its trigger time,
  // and a batchStill's continuous `dischargeTo` as a dashed edge into its
  // receiver.  Drawing only: the recipe block stays the source of truth.
  const recipeRaw = (flowsheet as { recipe?: unknown }).recipe;
  if (Array.isArray(recipeRaw)) {
    for (const evRaw of recipeRaw) {
      const ev = evRaw as { action?: unknown; from?: unknown; to?: unknown; time?: unknown };
      if (ev.action !== "transfer") continue;
      if (typeof ev.from !== "string" || typeof ev.to !== "string") continue;
      const t = typeof ev.time === "number" ? `${ev.time} s` : String(ev.time ?? "");
      edges.push({
        id: `e:recipe:${ev.from}->${ev.to}:${t}`,
        source: `unit:${ev.from}`,
        target: `unit:${ev.to}`,
        sourceHandle: "recipe-out",
        targetHandle: "recipe-in",
        label: `transfer @ ${t}`,
        type: "smoothstep",
        animated: false,
        style: { stroke: "#20c997", strokeWidth: 1.6, strokeDasharray: DASH("recipe") },
        labelStyle: { fill: "#20c997", fontWeight: 600 },
        data: { kind: "recipe" },
      });
    }
  }
  for (const u of view.units) {
    const dt = (u as { dischargeTo?: unknown }).dischargeTo;
    if (typeof dt !== "string" || dt.length === 0) continue;
    edges.push({
      id: `e:discharge:${u.name}->${dt}`,
      source: `unit:${u.name}`,
      target: `unit:${dt}`,
      sourceHandle: "recipe-out",
      targetHandle: "recipe-in",
      label: "distillate (continuous)",
      type: "smoothstep",
      animated: false,
      style: { stroke: "#20c997", strokeWidth: 1.6, strokeDasharray: DASH("recipe") },
      labelStyle: { fill: "#20c997", fontWeight: 600 },
      data: { kind: "recipe" },
    });
  }

  // Duty stubs -> column: a dashed UTILITY edge from each synthetic duty
  // terminal into the column's reboiler (base) / condenser (top) handle.
  // Coloured by tier (heating warm / cooling cyan); hidden with the
  // `utility` class toggle (handled in FlowCanvas).
  for (const u of view.units) {
    if (!COLUMN_TYPES.has(u.type)) continue;
    for (const port of ["reboiler", "condenser"] as const) {
      const heating = port === "reboiler";
      const onPart = !!decanterOf(u);
      edges.push({
        id: `e:duty:${u.name}:${port}`,
        source: stubNodeId(u.name, port),
        target: onPart ? stubNodeId(u.name, heating ? "reboilerPart" : "condPart") : `unit:${u.name}`,
        targetHandle: onPart ? "duty" : port,
        type: "smoothstep",
        animated: false,
        style: {
          stroke: heating ? ink("heat") : phaseInk("liquid"),   // heat = orange, cooling = cyan
          strokeWidth: 1.6,
          strokeDasharray: DASH("duty"),
        },
        data: { kind: "duty", tier: heating ? "heating" : "cooling" },
      });
    }
  }

  //  The decanter's two inner wires, each in the phase it carries: the overhead
  //  VAPOUR up from the column top, the returned liquid layer back down to it.
  for (const u of view.units) {
    const dec = decanterOf(u);
    if (!dec) continue;
    const id = decanterNodeId(u.name);
    const cond = stubNodeId(u.name, "condPart");
    //  overhead vapour -> condenser -> condensate (two liquids once published) -> decanter
    //  -> the returned layer back to the column.  `partStream` names the engine's internal
    //  stream, so FlowCanvas colours the wire by ITS published phase when there is one.
    edges.push({ id: `e:decanter:${u.name}:vapour`, source: `unit:${u.name}`, sourceHandle: "decVap",
                 target: cond, targetHandle: "vap", label: "overhead vapor", type: "smoothstep",
                 animated: false, data: { kind: "decanter", phase: "vapour", partStream: "overhead", owner: u.name } });
    edges.push({ id: `e:decanter:${u.name}:condensate`, source: cond, sourceHandle: "out",
                 target: id, targetHandle: "vap", label: "condensate (L + L)", type: "smoothstep",
                 animated: false, data: { kind: "decanter", phase: "liquid", partStream: "condensate", owner: u.name } });
    edges.push({ id: `e:decanter:${u.name}:reflux`, source: id, sourceHandle: "org",
                 target: `unit:${u.name}`, targetHandle: "decReflux",
                 label: `${dec.reflux ?? "reflux"} layer (reflux)`, type: "smoothstep",
                 animated: false, data: { kind: "decanter", phase: "liquid", partStream: "reflux", owner: u.name } });
  }

  // Duty stub -> heater/cooler: the same dashed UTILITY edge for the single-Q
  // units, docked on the unit's `Q` anchor; its colour follows the pre-run
  // sign (neutral while the sign is unknown).
  for (const u of view.units) {
    if (!dutyTierOf.has(u.name)) continue;
    const tier = dutyTierOf.get(u.name) ?? "unknown";
    edges.push({
      id: `e:duty:${u.name}:Q`,
      source: stubNodeId(u.name, "Q"),
      target: `unit:${u.name}`,
      targetHandle: "Q",
      type: "smoothstep",
      animated: false,
      style: {
        stroke: DUTY_TIER_COLOUR[tier],
        strokeWidth: 1.6,
        strokeDasharray: DASH("duty"),
      },
      data: { kind: "duty", tier },
    });
  }

  // The named duties' wires (C716), each on its own anchor.
  for (const u of view.units)
    for (const d of namedDuties(u.type, opFor(u))) {
      const port = namedDutyPort(d);
      edges.push({
        id: `e:duty:${u.name}:${port}`,
        source: stubNodeId(u.name, port),
        target: `unit:${u.name}`,
        targetHandle: port,
        type: "smoothstep",
        animated: false,
        style: { stroke: DUTY_TIER_COLOUR[d.tier], strokeWidth: 1.6, strokeDasharray: DASH("duty") },
        data: { kind: "duty", tier: d.tier },
      });
    }

  // Jacket-stub edges: the same dashed UTILITY edge for a dynamicCSTR's jacket.
  // No dedicated target handle (the dynamic unit has stream handles only), so
  // it lands on the nearest border; tier colour follows the pre-run sign of
  // (T_jacket - T_initial).  Mirrors the heater/cooler duty edge.
  for (const u of view.units) {
    if (!DYNAMIC_HOLDUP_TYPES.has(u.type)) continue;
    const stub = nodes.find((n) => n.id === stubNodeId(u.name, "jacket"));
    if (!stub) continue;
    const heating = (stub.data as { tier?: string }).tier !== "cooling";
    edges.push({
      id: `e:duty:${u.name}:jacket`,
      source: stubNodeId(u.name, "jacket"),
      target: `unit:${u.name}`,
      type: "smoothstep",
      animated: false,
      style: {
        stroke: heating ? ink("heat") : phaseInk("liquid"),
        strokeWidth: 1.6,
        strokeDasharray: DASH("duty"),
      },
      data: { kind: "duty", tier: heating ? "heating" : "cooling" },
    });
  }

  // ⚡ Power-stub edges: dashed yellow, dock on the unit's nearest border (no
  // dedicated handle).  One per power stub created above.
  for (const u of view.units) {
    const isDraw = POWER_DRAW_TYPES.has(u.type);
    const isGen  = u.type === "electricLoad";
    if (!isDraw && !isGen) continue;
    if (isDraw && workCoupled.has(u.name)) continue;
    edges.push({
      id: `e:duty:${u.name}:power`,
      source: stubNodeId(u.name, "power"),
      target: `unit:${u.name}`,
      targetHandle: "power",
      type: "smoothstep",
      animated: false,
      style: { stroke: "#9775fa", strokeWidth: 1.6, strokeDasharray: DASH("duty") },
      data: { kind: "duty", tier: "power", generates: generatorOf(u) },
    });
  }

  // Attach the deterministic stream number to every edge, and the number +
  // (renamed) origin to every stream terminal -- a post-pass so each build
  // site above stays untouched.  Display-only; the SHOW toggle in FlowCanvas
  // decides whether the badges actually render.
  const streamNumbers = assignStreamNumbers(view);
  for (const e of edges) {
    const label = typeof e.label === "string" ? e.label : "";
    const num = streamNumbers.get(label);
    if (num !== undefined) e.data = {...(e.data as object ?? {}), num };
  }
  for (const node of nodes) {
    if (node.type !== "streamTerminal") continue;
    const nm = (node.data as { name?: string }).name ?? "";
    const num = streamNumbers.get(nm);
    const origin = view.origins?.[nm];
    if (num !== undefined || origin) {
      node.data = {
        ...(node.data as object),
        ...(num !== undefined ? { streamNumber: num } : {}),
        ...(origin ? { streamOrigin: origin } : {}),
      };
    }
  }

  const sizes = new Map<string, { width: number; height: number }>();
  for (const n of lNodes) sizes.set(n.id, { width: n.width, height: n.height });
  for (const n of nodes)
    if (!sizes.has(n.id)) {
      const port = n.type === "decanterNode" ? "decanter"
        : n.type === "columnPartNode"
          ? ((n.data as { part?: string }).part === "reboiler" ? "reboilerPart" : "condPart")
          : stubPortOf(n.id);
      sizes.set(n.id, port !== undefined ? stubSize(port) : terminalSize(n.id));
    }

  const lightStubs = [...stubsOf.values()].some((l) => l.some((s) => s.light));
  return { nodes, edges, view, streamNumbers, sizes, ...(lightStubs ? { lightStubs: true as const } : {}) };
}

// A COMPOSITE node (a sector): `children` + `connections` instead of a
// `units` list.  Project it to a FlowsheetView so the existing layout/edges
// code draws the sectors as boxes wired by the connections.  Each connection's
// `from` IS the stream name (qualified `child/port` or a bare boundary inlet);
// a child produces every `from` that starts with its name, and consumes the
// `from` of every connection whose `to` points at it.
//
// When a connection routes a child's port to a `boundary.outlets` name, the
// child's output is RENAMED to the boundary-outlet name on the canvas, so the
// student reads `Powder` (the plant's product, declared in `boundary.outlets`)
// instead of `DRYING/Powder` (the child's internal port path).  Every name
// on the diagram is then a name the author typed into the dict's
// `boundary {...}` block -- the diagram speaks the dict's language.
//
// Tear streams (this composite's `tearStreams (...)`): treated as INTERNAL
// recycle, NOT as feed and NOT as product.  The producer (a `child/port` whose
// connection's `to` is the tear name) gets its output renamed to the tear name,
// AND any connection `from <tearname>` references the same tear name on the
// consumer side -- a single name, just like the C++ engine treats it after
// flattening.  The automatic layout then draws a back-edge that visually
// closes the recycle loop.
// Normalise BOTH connection grammars to edges {name, from, to}: the named-edge
// dict `connections { liquor { from A; to B; } }` (the KEY is the stream ID) and
// the legacy anonymous list `connections ( { from; to; } )`.  Shared by every
// consumer that walks the graph, so no reader ever iterates a dict as a list.
export function readEdges(
  flowsheet: JsonDict,
): { name: string; from: string; to: string }[] {
  const raw = flowsheet["connections"];
  const edges: { name: string; from: string; to: string }[] = [];
  if (Array.isArray(raw)) {
    for (const c of raw as JsonDict[])
      edges.push({ name: "", from: String((c as JsonDict)["from"] ?? ""), to: String((c as JsonDict)["to"] ?? "") });
  } else if (raw && typeof raw === "object") {
    for (const [name, v] of Object.entries(raw as JsonDict))
      if (v && typeof v === "object" && !Array.isArray(v))
        edges.push({ name, from: String((v as JsonDict)["from"] ?? ""), to: String((v as JsonDict)["to"] ?? "") });
  }
  return edges;
}

// `units` is EITHER inline dict blocks (a flat case) OR a WORD list of dignified
// folder names (a composite: three unit ops in their own folders).  Return the
// folder names, or [] when `units` is inline / absent.
// Resolve a sector MEMBER's flowsheetDict text from the case rawFiles, mirroring
// the engine's resolveMemberBase: a member `<name>` may live directly at
// `<name>/`, under `sectors/<name>/` (a real sector), or `unitOperations/<name>/`
// (a dignified unit op) -- each with the dict at `system/flowsheetDict` or the lean
// `flowsheetDict`.
function memberFlowsheetText(
  rawFiles: { [relPath: string]: string } | undefined, child: string,
): string | undefined {
  return memberFolder(rawFiles, child)?.text;
}

/** A member's FOLDER (relative to the case root, no trailing "/") and its
 *  flowsheetDict text, for a member declared in the flowsheet at `parentDir`
 *  ("" = the case root; "sectors/BRINE" for a sector's own members).  The
 *  same candidates, in the same order, as the engine's resolveMemberBase
 *  (src/unitOperations/flowsheet/MemberFolder.H): `unitOperations/<m>/`,
 *  `sectors/<m>/`, `<m>/`; in each, the lean `flowsheetDict` before
 *  `system/flowsheetDict`.  Undefined when no folder carries one (an inline
 *  member, or the file is not in `rawFiles`).  A reader that walks a nested
 *  plant needs the DIRECTORY, not only the text: a sector's members are
 *  resolved under the sector's folder, which may be `sectors/<name>/`. */
export function memberFolder(
  rawFiles: { [relPath: string]: string } | undefined, child: string, parentDir = "",
): { dir: string; text: string } | undefined {
  if (!rawFiles) return undefined;
  const at = parentDir ? `${parentDir}/` : "";
  for (const base of [`${at}unitOperations/${child}`, `${at}sectors/${child}`, `${at}${child}`])
    for (const p of [`${base}/flowsheetDict`, `${base}/system/flowsheetDict`])
      if (rawFiles[p] !== undefined) return { dir: base, text: rawFiles[p]! };
  return undefined;
}

export function unitFolderNames(flowsheet: JsonDict): string[] {
  const u = flowsheet["units"];
  return Array.isArray(u) && u.every((x) => typeof x === "string")
    ? (u as string[])
    : [];
}

/** A flowsheet's composite MEMBERS: `sectors` (composites) + dignified `units`
 *  (folder unit ops).  Empty for a flat/leaf case. */
export function compositeMembers(flowsheet: JsonDict): string[] {
  return [
    ...((flowsheet["sectors"] ?? []) as string[]),
    ...unitFolderNames(flowsheet),
  ];
}

// Tear streams are declared in the flowsheetDict (legacy) OR in system/solverDict
// (the clean home) -- read from whichever carries them, so the recycle is still
// drawn as a TEAR even after the designation moved to solverDict.
function readTearStreams(flowsheet: JsonDict, rawFiles?: { [relPath: string]: string }): string[] {
  const inline = (flowsheet["tearStreams"] ?? []) as string[];
  if (Array.isArray(inline) && inline.length > 0) return inline;
  const sd = rawFiles?.["system/solverDict"];
  if (sd) {
    try {
      const j = toJson(parse(sd, { sourceName: "solverDict" })) as JsonDict;
      const t = j["tearStreams"];
      if (Array.isArray(t)) return t as string[];
    } catch { /* unparseable solverDict -- ignore */ }
  }
  return [];
}

/** A unit's `operation` block: its own, or -- for a unit drawn in a
 *  composite view, whose block is empty there -- the one its own folder's
 *  flowsheetDict declares.  Read for the pre-run duty sign only
 *  (case/dutySign.ts); nothing drawn on the node changes. */
function memberOperation(u: UnitSpec, rawFiles?: { [relPath: string]: string }): JsonDict {
  if (Object.keys(u.operation ?? {}).length > 0 || !rawFiles) return u.operation ?? {};
  const text = memberFlowsheetText(rawFiles, u.name);
  if (!text) return u.operation ?? {};
  try {
    const ast = toJson(parse(text, { sourceName: u.name + "/flowsheetDict" })) as JsonDict;
    const op = ast["operation"];
    return op && typeof op === "object" && !Array.isArray(op) ? op as JsonDict : {};
  } catch {
    return {};
  }
}

function readComposite(
  flowsheet: JsonDict,
  rawFiles?: { [relPath: string]: string },
): FlowsheetView {
  // Members are folders under `sectors` (composites) and/or `units` (dignified
  // unit ops) -- both flattened the same way, the keyword is a semantic label.
  const children = [
    ...((flowsheet["sectors"] ?? []) as string[]),
    ...unitFolderNames(flowsheet),
  ];

  // Named-edge grammar: `connections { liquor { from A; to B; } }` -- the KEY is
  // the stream ID; from/to are ports.  Normalise it (and the legacy anonymous
  // list `connections ( { from; to; } )`) to edges {name, from, to}.
  type Edge = { name: string; from: string; to: string };
  const edges: Edge[] = [];
  const rawConns = flowsheet["connections"];
  if (Array.isArray(rawConns)) {
    for (const c of rawConns as JsonDict[])
      edges.push({ name: "", from: String(c["from"] ?? ""), to: String(c["to"] ?? "") });
  } else if (rawConns && typeof rawConns === "object") {
    for (const [name, v] of Object.entries(rawConns as JsonDict))
      if (v && typeof v === "object" && !Array.isArray(v))
        edges.push({ name, from: String((v as JsonDict)["from"] ?? ""), to: String((v as JsonDict)["to"] ?? "") });
  }
  const tears = new Set<string>(readTearStreams(flowsheet, rawFiles));

  // Boundary: an explicit legacy block, OR inferred from edge shape in this
  // domain -- to-only = inlet, from-only = outlet (named-edge world, no boundary{}).
  const boundary = (flowsheet["boundary"] ?? {}) as JsonDict;
  const hasBoundary = Array.isArray(boundary["inlets"]) || Array.isArray(boundary["outlets"]);
  const inlets = hasBoundary
    ? (boundary["inlets"] ?? []) as string[]
    : edges.filter((e) => !e.from && e.to).map((e) => e.name);
  const outlets = new Set<string>(hasBoundary
    ? (boundary["outlets"] ?? []) as string[]
    : edges.filter((e) => e.from && !e.to).map((e) => e.name));

  // A producer port `child/port` -> the edge NAME (the stream) it produces.
  const edgeFromPort = new Map<string, string>();
  for (const e of edges) if (e.name && e.from) edgeFromPort.set(e.from, e.name);

  // For each child name, peek at its own flowsheetDict (when we have
  // rawFiles) to see whether it's a COMPOSITE sub-sector (has
  // `children`) or a LEAF unit op (has `type`).  The canvas badge
  // should then read the unit op's real type (cstr, isothermalFlash,
  // ...) instead of a generic "sector" -- without this the FERMENTATION
  // sub-case drew Mixer / Fermentor / Flash / Splitter all as SECTORs.
  const childType = (child: string): string => {
    if (!rawFiles) return "sector";
    const text = memberFlowsheetText(rawFiles, child);
    if (!text) return "sector";
    try {
      const ast = toJson(parse(text, { sourceName: child + "/flowsheetDict" })) as JsonDict;
      if (Array.isArray(ast["sectors"]) || unitFolderNames(ast).length > 0) return "sector";
      if (typeof ast["type"] === "string") return ast["type"] as string;
    } catch {
      // unparseable: fall back to sector
    }
    return "sector";
  };

  // `from` -> display name.  Rename to:
  //   - the boundary outlet name when `to` lands in boundary.outlets
  //   - the tear name when `to` is a declared tear (so producer + consumer
  //     reference the same canonical stream name, which makes the recycle
  //     a back-edge instead of a phantom feed + phantom product)
  const renameForOutlet = new Map<string, string>();
  // Boundary outlet display-name -> its child-qualified origin, but ONLY when
  // the parent genuinely RENAMES it (the displayed name differs from the
  // child's own outlet leaf).  Surfaced on the terminal so the rename is
  // visible (forum 2026-06-15: announce, don't ban, don't hide).
  const origins: { [displayName: string]: string } = {};
  for (const e of edges) {
    if (e.name) continue;   // a named edge IS its own identity -- no rename
    if (outlets.has(e.to)) {
      renameForOutlet.set(e.from, e.to);
      const leaf = e.from.includes("/") ? e.from.slice(e.from.lastIndexOf("/") + 1) : e.from;
      if (e.to !== leaf) origins[e.to] = e.from;   // e.g. Stack -> DRYING/ExhaustClean
    }
    else if (tears.has(e.to)) renameForOutlet.set(e.from, e.to);
  }
  // Display a producer port as its stream: the edge NAME (named edges), else a
  // legacy boundary/tear rename, else the port itself.
  const display = (name: string): string =>
    edgeFromPort.get(name) ?? renameForOutlet.get(name) ?? name;

  const units: UnitSpec[] = children.map((child) => ({
    name: child,
    type: childType(child),
    // Stream feeding / leaving this child = the edge NAME (named edges), else
    // the producer `from` (legacy anonymous).
    in: edges.filter((e) => e.to.startsWith(child + "/")).map((e) => e.name || e.from),
    outputs: [
      ...new Set(
        edges
          .filter((e) => e.from.startsWith(child + "/"))
          .map((e) => e.name || display(e.from)),
      ),
    ],
    operation: {},
  }));

  // Seed the streams map from the per-stream 0/ state (the only home of
  // authored stream state) -- the feed terminal then shows its real
  // conditions pre-run AND after a reset (the run result clears, the
  // authored input does not).  Tear streams are NOT seeded here: they render
  // invisible (the recycle back-edge carries the meaning), not as feed
  // terminals.
  const streams: { [name: string]: StreamSpec } = {};
  // Read EVERY stream's state from `0/<stream>` (the plant run / drill projection
  // materialised it) -- inlets, internal edges AND outlets, so a drilled sector
  // shows real F/T/P/composition on all its streams, not just the feeds.  An
  // inlet with no 0/ falls back to ambient (honestly empty).
  for (const e of edges) {
    if (!e.name || tears.has(e.name)) continue;
    const spec = streamStateSpec(zeroStateText(rawFiles, e.name));
    if (spec) streams[e.name] = spec;
  }
  for (const inl of inlets)
    if (!streams[inl])
      streams[inl] = { F: 0, T: AMBIENT_T, P: AMBIENT_P, composition: {} };

  return { streams, units, tearStreams: tears, origins };
}

// A LEAF node (a unit): `type` + `operation` + `boundary` instead of
// a `units` list -- one unit op (its own flowsheet of one).  Project it to a
// single-unit view so the canvas draws the unit with its feed/product
// terminals when you open a leaf node on its own.
// Parse ONE 0/ stream-state file (`componentMolarFlows { c <flow>; } T; P;`)
// into a display StreamSpec.  A migrated case carries its stream state HERE, not
// in the flowsheetDict -- so a drilled unit / composite reads its real values
// from 0/<stream> (the plant run materialised them) instead of showing blanks.
/** Resolve a stream's 0/ state TEXT under the engine's ownership layout: a
 *  stream may sit at the root (`0/RawJuice`) OR be sector-owned
 *  (`0/CONCENTRATION/PlantSteam`) -- a feed is owned by its consuming sector, an
 *  internal edge by its producing sector.  Try the root path first (unchanged
 *  behaviour for flat cases); else accept a UNIQUE `0/.../<name>` match.  On an
 *  ambiguous base name (the same local name in two sectors) return undefined --
 *  never guess the wrong sector's file; the caller falls back to authored/ambient. */
export function zeroStatePath(
  rawFiles: { [relPath: string]: string } | undefined, name: string,
): string | undefined {
  if (!rawFiles) return undefined;
  if (rawFiles[`0/${name}`] !== undefined) return `0/${name}`;
  const hits = Object.keys(rawFiles).filter(
    (k) => k.startsWith("0/") && k.endsWith(`/${name}`));
  return hits.length === 1 ? hits[0] : undefined;
}

export function zeroStateText(
  rawFiles: { [relPath: string]: string } | undefined, name: string,
): string | undefined {
  const path = zeroStatePath(rawFiles, name);
  return path === undefined ? undefined : rawFiles![path];
}

/** The flowsheet's FEED stream names, inferred from TOPOLOGY (consumed by a
 *  unit, produced by none; or a to-only named edge; or a declared boundary
 *  inlet) -- the stream-state architecture's role rule.  Works for flat,
 *  composite and leaf dict shapes. */
export function topologyFeedNames(fs: JsonDict | undefined): string[] {
  if (!fs) return [];
  const consumed = new Set<string>();
  const produced = new Set<string>();
  const asList = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string")
    : typeof v === "string" && v.length > 0 ? [v] : [];
  for (const uv of (fs["units"] ?? []) as JsonValue[]) {
    if (!uv || typeof uv !== "object" || Array.isArray(uv)) continue;
    const u = uv as JsonDict;
    for (const n of asList(u["in"] ?? u["inputs"])) consumed.add(n);
    for (const n of asList(u["outputs"])) produced.add(n);
  }
  const feeds = new Set<string>();
  for (const n of consumed) if (!produced.has(n)) feeds.add(n);
  for (const e of readEdges(fs)) if (!e.from && e.to) feeds.add(e.name);
  const boundary = (fs["boundary"] ?? {}) as JsonDict;
  for (const n of asList(boundary["inlets"])) feeds.add(n);
  return [...feeds];
}

export function streamStateSpec(text: string | undefined): StreamSpec | null {
  if (!text) return null;
  let d: JsonDict;
  try { d = toJson(parse(text, { sourceName: "0/state" })) as JsonDict; }
  catch { return null; }
  const flowsBlk = (d["componentMolarFlows"] ?? d["componentFlows"]) as JsonDict | undefined;
  if (!flowsBlk || typeof flowsBlk !== "object" || Array.isArray(flowsBlk)) return null;
  const flows: Record<string, number> = {};
  let F = 0;
  for (const [k, v] of Object.entries(flowsBlk)) {
    const n = scalarToSI(v);
    if (Number.isFinite(n)) { flows[k] = n; F += n; }
  }
  const spec: StreamSpec = { F, T: AMBIENT_T, P: AMBIENT_P, composition: {} };
  if (F > 0) for (const [k, n] of Object.entries(flows)) spec.composition[k] = n / F;
  const t = scalarToSI(d["T"]); if (Number.isFinite(t) && t > 0) spec.T = t;
  const p = scalarToSI(d["P"]); if (Number.isFinite(p) && p > 0) spec.P = p;
  const vf = scalarToSI(d["vaporFraction"] ?? d["vapourFraction"]);
  if (Number.isFinite(vf)) { spec.vf = vf; spec.phaseDeclared = true; }
  //  The `phase` word, read as the engine reads it (src/streams/
  //  StreamStateIO.cpp: gas / vapor / vapour pin vf = 1, liquid pins 0; a
  //  `solid` lives in the solids block, not here).
  const ph = d["phase"];
  if (ph === "gas" || ph === "vapor" || ph === "vapour") { spec.vf = 1; spec.phaseDeclared = true; }
  else if (ph === "liquid") { spec.vf = 0; spec.phaseDeclared = true; }
  return spec;
}

function readLeaf(flowsheet: JsonDict, rawFiles?: { [relPath: string]: string }): FlowsheetView {
  const boundary = (flowsheet["boundary"] ?? {}) as JsonDict;
  const asList = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string")
    : typeof v === "string" && v.length > 0 ? [v] : [];
  // A dignified leaf NAMES its streams directly (sequential-modular: inputs /
  // outputs); a legacy leaf used a `boundary { inlets; outlets }` block.
  const inlets = flowsheet["inputs"] !== undefined || flowsheet["in"] !== undefined
    ? asList(flowsheet["inputs"] ?? flowsheet["in"])
    : asList(boundary["inlets"]);
  const outlets = flowsheet["outputs"] !== undefined
    ? asList(flowsheet["outputs"])
    : asList(boundary["outlets"]);
  const name = String(flowsheet["name"] ?? "unit");
  // Read each stream's state from 0/<stream> (the drilled unit's own snapshot,
  // materialised by the plant run); fall back to ambient for an unfed inlet.
  const streams: { [name: string]: StreamSpec } = {};
  for (const s of [...inlets, ...outlets]) {
    const spec = streamStateSpec(zeroStateText(rawFiles, s));
    if (spec) streams[s] = spec;
    else if (inlets.includes(s)) streams[s] = { F: 0, T: AMBIENT_T, P: AMBIENT_P, composition: {} };
  }
  return {
    streams,
    units: [
      {
        name,
        type: String(flowsheet["type"]),
        in: inlets,
        outputs: outlets,
        operation: (flowsheet["operation"] ?? {}) as JsonDict,
        utility: typeof flowsheet["utility"] === "string"
          ? flowsheet["utility"] : undefined,
      },
    ],
  };
}

// Ambient reference state for a stream we have to seed WITHOUT an authored
// value (a reset, or an inlet whose 0/ state is missing): 25 C and 1 atm --
// a sensible physical default, NEVER 0 K / 0 Pa (which reads as a
// non-physical blank).  Flow stays 0 (an unknown inlet flow is honestly empty).
const AMBIENT_T = 298.15;      // K   (25 C)
const AMBIENT_P = 101325;      // Pa  (1 atm)

// A dynamic unit's initial holdup T [K] from its own record,
// 0/internalStates/<unit> (task #186: one file per vessel, a `holdup {}`
// block).  Sets the jacket tier sign pre-run; undefined when absent or
// unparseable.
function zeroInternalT(
  rawFiles: { [relPath: string]: string } | undefined, uname: string,
): number | undefined {
  const text = rawFiles?.[`0/internalStates/${uname}`];
  if (!text) return undefined;
  try {
    const h = (toJson(parse(text)) as JsonDict)["holdup"];
    if (h && typeof h === "object" && !Array.isArray(h)) {
      const t = scalarToSI((h as JsonDict)["T"]);
      if (Number.isFinite(t) && t > 0) return t;
    }
  } catch { /* unparseable -> undefined */ }
  return undefined;
}

function readFlowsheet(
  flowsheet: JsonDict,
  rawFiles?: { [relPath: string]: string },
): FlowsheetView {
  if (flowsheet["sectors"] !== undefined || unitFolderNames(flowsheet).length > 0)
    return readComposite(flowsheet, rawFiles);
  if (flowsheet["type"] !== undefined) return readLeaf(flowsheet, rawFiles);

  const unitsJson = (flowsheet["units"] ?? []) as JsonValue[];

  // Stream state lives in the per-stream 0/ files (the only authored home);
  // read every referenced stream from there so feed terminals show real
  // F/T/P/composition pre-run.  Names are collected from the unit pass below.
  const streams: { [name: string]: StreamSpec } = {};

  const units: UnitSpec[] = (unitsJson as JsonDict[]).map((u) => {
    // Multi-input units (mixer, evaporator with feed+steam,...) carry
    // `inputs (a b c );`; single-input units carry `in feed;`.  Either
    // form lands on UnitSpec.in --- the rest of the graph code already
    // handles both shapes.
    const inputs = (u["inputs"] ?? u["in"] ?? []) as string | string[];
    // Energy-wire ports.  Optional, both sides; absent on every
    // older case so the parse is a no-op.
    const eOuts = (u["energyOutputs"] ?? []) as JsonDict[];
    const eIns  = (u["energyInputs"]  ?? []) as JsonDict[];
    return {
      name: String(u["name"]),
      type: String(u["type"]),
      in: inputs,
      outputs: (u["outputs"] ?? []) as string[],
      operation: (u["operation"] ?? {}) as JsonDict,
      utility: typeof u["utility"] === "string" ? u["utility"] : undefined,
      reaction: u["reaction"] !== undefined ? String(u["reaction"]) : undefined,
      // batchStill's continuous distillate routing -- the recipe-edge pass
      // reads it; dropping it here made the still->receiver edge vanish.
      dischargeTo: u["dischargeTo"] !== undefined ? String(u["dischargeTo"]) : undefined,
      energyOutputs: eOuts.length === 0
        ? undefined
      : eOuts.map((e) => ({
            name: String(e["name"]),
            kind: ((e["kind"] as string) ?? "work") as "work" | "heat",
            expression: String(e["expression"] ?? ""),
            unit: e["unit"] !== undefined ? String(e["unit"]) : undefined,
          })),
      energyInputs: eIns.length === 0
        ? undefined
      : eIns.map((e) => ({
            from: String(e["from"]),
            kind: ((e["kind"] as string) ?? "work") as "work" | "heat",
            target: String(e["target"]),
          })),
    };
  });

  // Every stream the units reference reads its state from 0/<stream>.
  for (const u of units) {
    const names = [
      ...(Array.isArray(u.in) ? u.in : u.in ? [u.in] : []),
      ...(Array.isArray(u.outputs) ? u.outputs : []),
    ];
    for (const nm of names) {
      if (nm in streams) continue;
      const spec = streamStateSpec(zeroStateText(rawFiles, nm));
      if (spec) streams[nm] = spec;
    }
  }

  const flatTears = new Set<string>(readTearStreams(flowsheet, rawFiles));
  return { streams, units, tearStreams: flatTears };
}

