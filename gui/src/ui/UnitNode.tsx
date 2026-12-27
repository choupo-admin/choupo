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
  Custom React Flow node for a unit operation.
  Visual: rounded panel with a type icon, the unit's instance name, the
  unit-op type, and a compact key-value summary of the operation block.
\*---------------------------------------------------------------------------*/

import { renderFieldValue as convertedFieldValue } from "./fieldDisplay.js";
import { Handle, Position, useUpdateNodeInternals, type NodeProps } from "@xyflow/react";
import { Badge, Group, Stack, Text, Tooltip } from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";
import { useEffect, useRef } from "react";

import type { HandlePos, HandleSide } from "../state/layout.js";
import type { UnitSpec } from "../case/types.js";
import type { JsonValue } from "../dict/index.js";
import { scalarToSI } from "../dict/scalarSI.js";
import { parseScalarString } from "../dict/json.js";
import { UNIT_LABEL, unitIconFor } from "./unitIcons.js";
import { symbolOf } from "../case/unitFamily";
import { symbolSizeFor, nodeMinHeight } from "../case/nodeDetail.js";
import { operationSchemaFor, type OperationSchema } from "../case/operationSchemas.js";
import { COLUMN_TYPES, PHASE_SPLIT_TYPES } from "../case/dutyTypes.js";
import { DUTY_TIER_COLOUR, type DutyTier } from "../case/dutySign.js";
import { useStore } from "../state/store.js";
import { dutyText } from "../case/resultUnits.js";
import { SolvingHalo } from "./SolvingHalo.js";
import { TotalRefluxLoop } from "./TotalRefluxLoop.js";
import { totalRefluxLoop } from "../case/totalRefluxLoop.js";
import { NODE_BG, NODE_FONT, NODE_PADDING, NODE_RADIUS, nodeBorder, nodeShadow } from "./nodeCard.js";
import {
  type DisplayPrefs,
  authoredScalarToPrefs,
} from "../state/displayUnits.js";

interface UnitNodeData {
  unit: UnitSpec;
  /** A single-duty unit: the pre-run sign of its duty and the side its stub
   *  docks on (toGraph, case/dutySign.ts). */
  dutyQTier?: DutyTier;
  dutyQSide?: "above" | "below";
  /** True when this node has its OWN case folder (a sector with a.cho),
   *  so double-clicking it opens that sub-case in a new window.  Computed
   *  in FlowCanvas; rendered here as a small external-link mark. */
  drillable?: boolean;
  /** Per-handle border-position overrides (keyed by handle id), so the
   *  user can slide a connection point along the rectangle.  Plus the
   *  callbacks to update / persist / reset them (wired by FlowCanvas). */
  handleOverrides?: { [handleId: string]: HandlePos };
  onHandleMove?: (unitId: string, handleId: string, pos: HandlePos) => void;
  onHandleCommit?: () => void;
  onHandleReset?: (unitId: string, handleId: string) => void;
  /** Column ports that are heat-linked (feed an energy wire); their handle
   *  becomes a SOURCE instead of a utility-stub target. */
  heatLinkedPorts?: string[];
  /** This unit gets a ⚡ power stub (grid-drawing pump/compressor or a
   *  generator) -> render its bottom-centre docking handle. */
  powerStub?: boolean;
  /** Shaft work leaves this unit with no partner (toGraph
   *  `unpairedEnergyPorts`) -> render the `energy-out` handle even when the
   *  dictionary declares no port. */
  energyOut?: boolean;
  /** The named heat duties and the side each docks on (dutyTypes.ts). */
  namedDuties?: { port: string; tier: "heating" | "cooling"; left: number }[];
  [key: string]: unknown;
}

/** A unit's type and model badges at the one minimum text size (C168 slice
 *  2): Mantine's `xs` badge is 9 px, which the audit measured below every
 *  legible threshold. */
const BADGE_11 = { root: { fontSize: 11, height: 18 } } as const;

const POSITION_OF: Record<HandleSide, Position> = {
  left: Position.Left,
  right: Position.Right,
  top: Position.Top,
  bottom: Position.Bottom,
};

export function UnitNode({ id, data, selected }: NodeProps) {
  const { unit, drillable, handleOverrides, onHandleMove, onHandleCommit, onHandleReset } =
    data as UnitNodeData;
  const prefs = useStore((s) => s.displayPrefs);
  // Resolved per-unit values from the last run.  A `$ref` in the operation
  // block (e.g. an iteratively-resolved duty `Q $Q_meoh`) shows its CONVERGED
  // value here once a run has produced it -- not the raw `$ref` placeholder.
  const kpis = useStore((s) => s.runResult?.kpis?.[unit.name]);
  const nodeRef = useRef<HTMLDivElement>(null);

  // React Flow caches handle bounds; when a connection point moves to a new
  // border position we must tell it to recompute, or the edge endpoint
  // stays at the old spot.  Fires whenever this node's overrides change.
  const updateNodeInternals = useUpdateNodeInternals();
  const overrideKey = JSON.stringify((data as UnitNodeData).handleOverrides ?? {});
  useEffect(() => {
    updateNodeInternals(id);
  }, [id, overrideKey, updateNodeInternals]);
  //  THE SILHOUETTE.  A process engineer reads a flowsheet by SHAPE, and
  //  this node used to draw an 18 px generic glyph -- the SAME sliders icon
  //  for more than half the engine's types (see case/unitFamily.ts).  The
  //  family's outline is drawn large instead; a type the table does not know
  //  keeps the old glyph and the box, which is the honest fallback rather
  //  than a silhouette we would be inventing.
  const symbol = symbolOf(unit.type);
  //  DETAIL LEVEL.  Absent means FULL -- an older tab, or any caller that
  //  does not pass it, draws exactly what it always did.
  const showDetails = (data as { showDetails?: boolean }).showDetails !== false;
  //  THE SYMBOL GROWS BECAUSE THE BOX SHRINKS.  Enlarging it inside a full
  //  node was tried once (34 -> 41 px) and moved the silhouette from a
  //  quarter of the card to barely more; the card is what is big.  With the
  //  badge row and the parameter lines gone the box is a fraction of its
  //  height, so 56 px DOMINATES it and still leaves a SMALLER footprint than
  //  the 41 px full node -- which matters, because the automatic layout
  //  (case/flowsheetLayout.ts) spaces siblings by the FULL card's estimated
  //  height.  Growing the symbol any other way makes that spacing grow.
  const symbolPx = symbolSizeFor(showDetails);
  //  COLOURED BY A PUBLISHED UNIT KPI (DEV.md 4c C114 item 4) -- a display
  //  MODE the reader chose in the Colours menu.  The SYMBOL stays in ink
  //  (shape is the equipment); what carries the colour is the box, as the
  //  wire carries a stream's.  A unit that does not publish the KPI is
  //  drawn neutral with a dashed grey border and says so -- never as a zero.
  const kpiTint = (data as { kpiTint?: { colour: string; text: string } | { none: string } }).kpiTint;
  const tinted = kpiTint && "colour" in kpiTint ? kpiTint : null;
  const untinted = kpiTint && "none" in kpiTint ? kpiTint : null;
  const icon = unitIconFor(unit.type, 18);
  const label = UNIT_LABEL[unit.type] ?? unit.type;
  //  THE NODE DRAWS WHAT THE RUN WILL USE.  A tinkered operation value lives
  //  in the transient scratch overlay and is applied at Run; drawing
  //  `unit.operation` alone made the box say `P = 1.01 bar` while the stream
  //  leaving it said `1.5 bar` -- two homes for one number, with the canvas
  //  showing the one that did NOT produce the result.  The edited value is
  //  merged in and MARKED, because a changed number that looks declared is
  //  worse than no mark at all: the overlay is transient and a reader must
  //  be able to see that this is not what the file says.
  const opScratch = (data as {
    opScratch?: Record<string, { value: number; from: number; unit?: string }>;
  }).opScratch ?? {};
  const effectiveOp = Object.keys(opScratch).length === 0
    ? unit.operation
    : Object.fromEntries(Object.entries(unit.operation).map(([k, v]) => {
        const e = opScratch[k];
        return [k, e === undefined ? v
                 : (e.unit ? `${e.value} ${e.unit}` : e.value)];
      }));
  const loop = totalRefluxLoop(unit, kpis);
  const opSummary = summarise(effectiveOp, operationSchemaFor(unit.type) ?? undefined, prefs, kpis);

  // One handle per stream (in / outputs), spread vertically.  React Flow
  // resolves edges to specific handles via `id`; toGraph.ts sets
  // edge.targetHandle / edge.sourceHandle to the stream name, so each
  // input stream lands on its OWN dot and each output leaves from its
  // OWN dot.  Avoids the "all wires converge to a single point" mess
  // when a unit has multiple inputs or outputs (e.g. the // evaporator: 2 inputs, 3 outputs).
  const inputs = Array.isArray(unit.in) ? unit.in : [unit.in];
  const outputs = unit.outputs;

  // Every connection point can be slid along the rectangle's border: its
  // default placement (inputs left, outputs right, energy bottom) is just a
  // starting point, overridden per-handle by the persisted layout.  Drag a
  // dot to its new border position; double-click resets it.
  const hProps = (handleId: string, defaultSide: HandleSide, defaultFrac: number) => ({
    handleId,
    defaultSide,
    defaultFrac,
    override: handleOverrides?.[handleId],
    nodeRef,
    unitId: id,
    onMove: onHandleMove,
    onCommit: onHandleCommit,
    onReset: onHandleReset,
  });

  return (
    <div
      ref={nodeRef}
      style={{
        //  THE CARD IS SHARED WITH THE WORKFLOW'S STEPS (ui/nodeCard.ts, DEV.md
        //  4c C172 slice 3b): one look for a calculation box in both homes.
        background: tinted
          ? `color-mix(in srgb, ${tinted.colour} 22%, ${NODE_BG})`
          : NODE_BG,
        border: tinted
          ? `3px solid ${tinted.colour}`
          : untinted
          ? "1.5px dashed var(--mantine-color-gray-5)"
          : nodeBorder(!!selected),
        borderRadius: NODE_RADIUS,
        padding: NODE_PADDING,
        minWidth: 190,
        //  A SHORT BOX CROWDS ITS OWN HANDLES.  Connection points are placed
        //  at a FRACTION of the border, so a unit with several inlets packs
        //  them into whatever height the box has -- and the simple view is
        //  short by design.  The floor is the port count times a spacing
        //  that keeps two 11 px dots apart, taken on the BUSIER side, so a
        //  two-port unit stays compact and an evaporator does not fuse its
        //  wires.  Named rather than tuned: no test here measures a pixel,
        //  and the number below is the one a human must check by looking.
        minHeight: nodeMinHeight(showDetails, inputs.length, outputs.length),
        //  A KPI-tinted box has spent its border on the colour, so the
        //  selection ring takes the accent outright -- otherwise a selected
        //  coloured unit looks exactly like an unselected one.
        boxShadow: selected && tinted ? "0 0 0 3px var(--mantine-color-accent-5)" : nodeShadow(!!selected),
        transition: "border-color 150ms ease, box-shadow 150ms ease",
        fontFamily: NODE_FONT,
      }}
    >
      {/* DEV.md 4c C115: the unit being solved pulses on a slow run. */}
      <SolvingHalo nodeName={unit.name} />
      {inputs.map((name, i) => (
        <DraggableHandle
          key={`in-${name}`}
          type="target"
          {...hProps(name, "left", defaultFrac(i, inputs.length))}
        />
      ))}
      {/* Energy-wire handles (default bottom): a unit that CONSUMES shaft
          work / heat (energyInputs) exposes an `energy-in` target; one that
          PRODUCES it (energyOutputs) exposes an `energy-out` source.  These
          are what the dashed W/Q edges attach to.  Amber to read as energy. */}
      {unit.energyInputs && unit.energyInputs.length > 0 && (
        <DraggableHandle
          type="target"
          color="#fab005"
          {...hProps("energy-in", "bottom", 0.35)}
        />
      )}
      {/* Recipe-edge handles (batch campaigns): a vessel that SOURCES a
          dashed recipe/discharge edge exposes `recipe-out`; a destination
          exposes `recipe-in`.  Teal, matching the dashed recipe edges --
          without a named handle React Flow drops the edge silently. */}
      {Boolean((data as { recipeIn?: boolean }).recipeIn) && (
        <DraggableHandle
          type="target"
          color="#20c997"
          {...hProps("recipe-in", "top", 0.5)}
        />
      )}
      {Boolean((data as { recipeOut?: boolean }).recipeOut) && (
        <DraggableHandle
          type="source"
          color="#20c997"
          {...hProps("recipe-out", "bottom", 0.5)}
        />
      )}
      {((unit.energyOutputs?.length ?? 0) > 0 || (data as UnitNodeData).energyOut) && (
        <DraggableHandle
          type="source"
          color="#fab005"
          {...hProps("energy-out", "bottom", 0.65)}
        />
      )}
      {/* A distillation column's intrinsic heat ports: reboiler docks at the
          BASE (heating), condenser at the TOP (cooling).  Fixed anchors for
          the dashed duty stubs (toGraph synthesises the utility terminals);
          not draggable --- the base/top placement IS the pedagogy. */}
      {COLUMN_TYPES.has(unit.type) && (() => {
        const linked = (data as UnitNodeData).heatLinkedPorts ?? [];
        // A heat-linked port feeds an energy wire OUT (source); an unlinked
        // port receives its utility stub (target).
        return (
          <>
            <Handle id="reboiler" type={linked.includes("reboiler") ? "source" : "target"}
              position={Position.Bottom} isConnectable={false}
              style={{ left: "50%", background: "var(--choupo-heat)", width: 8, height: 8, pointerEvents: "none" }} />
            {/* a decanter column: overhead vapour leaves up, the returned layer comes back (toGraph) */}
            <Handle id="decVap" type="source" position={Position.Top} isConnectable={false}
              style={{ left: "30%", background: "var(--choupo-phase-vapour)", width: 8, height: 8, pointerEvents: "none" }} />
            <Handle id="decReflux" type="target" position={Position.Top} isConnectable={false}
              style={{ left: "70%", background: "var(--choupo-phase-liquid)", width: 8, height: 8, pointerEvents: "none" }} />
            <Handle id="condenser" type={linked.includes("condenser") ? "source" : "target"}
              position={Position.Top} isConnectable={false}
              style={{ left: "50%", background: "#22b8cf", width: 8, height: 8, pointerEvents: "none" }} />
          </>
        );
      })()}
      {/* A heater / cooler's single intrinsic heat duty: one anchor for the
          dashed duty stub, so its edge docks HERE (bottom if heating, top if
          cooling) instead of bunching onto the material-stream handle. */}
      {(data as UnitNodeData).dutyQTier !== undefined && (() => {
        //  The side and the sign are toGraph's ONE evaluation
        //  (case/dutySign.ts + toGraph `dutyQSide`), so the anchor sits
        //  exactly where the stub docks.
        const d = data as UnitNodeData;
        const tier = d.dutyQTier ?? "unknown";
        return (
          <Handle id="Q" type="target" isConnectable={false}
            position={d.dutyQSide === "above" ? Position.Top : Position.Bottom}
            style={{ left: "50%", background: DUTY_TIER_COLOUR[tier],
                     width: 8, height: 8, pointerEvents: "none" }} />
        );
      })()}
      {/* The named duties beside the generic one (C716): one anchor each, to
          the left of centre, where their stubs dock. */}
      {((data as UnitNodeData).namedDuties ?? []).map((d) => (
        <Handle key={d.port} id={d.port} type="target" isConnectable={false}
          position={d.tier === "cooling" ? Position.Top : Position.Bottom}
          style={{ left: `${d.left}%`, background: DUTY_TIER_COLOUR[d.tier],
                   width: 8, height: 8, pointerEvents: "none" }} />
      ))}
      {/* The ⚡ power stub's anchor: a pump/compressor MOTOR (or a generator)
          docks its electricity stub HERE (bottom-centre), so the dashed edge
          lands on a dedicated point instead of grabbing the outlet stream. */}
      {(data as UnitNodeData).powerStub && (
        <Handle id="power" type="target" isConnectable={false}
          position={Position.Bottom}
          style={{ left: "50%", background: "#9775fa",
                   width: 8, height: 8, pointerEvents: "none" }} />
      )}
      <Stack gap={4}>
        <Group gap={8} wrap="nowrap" justify="space-between">
          <Group gap={8} wrap="nowrap">
            {/*  THE SILHOUETTE IS DRAWN IN INK, not in the brand accent.
                 Vítor, reading the flowsheet: the blue was strange.  It was
                 `accent-4` (#26c6da, a LIGHT cyan), and three things were
                 wrong with it.  A PFD draws its equipment in ink -- the
                 symbol is a drawing, not a piece of interface chrome.  On
                 this canvas colour already MEANS something (phase, duty
                 tier, utility class), so spending one on "this is a unit"
                 makes the palette say less -- and the cyan it spent is the
                 same cyan that means LIQUID two pixels away.  And a light
                 cyan at a 2.2 px stroke is faint on white, which is the
                 wrong bet when the real audience is a lecture-room
                 projector.  The old glyph fallback keeps the accent: it is
                 interface, and it is honest about being one.  */}
            <span
              style={{
                color: symbol ? "var(--mantine-color-text)"
                              : "var(--mantine-color-accent-4)",
                display: "inline-flex",
              }}
              title={symbol ? symbol.label : undefined}
            >
              {symbol ? (
                //  41 px, not 34.  Vítor, reading the flowsheet: the NAME was
                //  drawn larger than the symbol that explains it, which
                //  inverts the hierarchy a PFD is read by -- the shape is
                //  recognised first and the tag is read second.  At 41 the
                //  silhouette carries the same weight as the name.
                <svg width={symbolPx} height={symbolPx} viewBox="0 0 48 48" aria-hidden
                     style={{ display: "block" }}>
                  <path
                    d={symbol.path}
                    fill="none" stroke="currentColor" strokeWidth={2.2}
                    strokeLinecap="round" strokeLinejoin="round"
                  />
                  {/*  SHAPE IS THE EQUIPMENT, TAG IS THE CALCULATION MODEL.
                       Four shapes are shared by two or three classes that
                       have no distinct hardware -- RStoic/REquil/RGibbs are
                       one vessel, a flash is one drum whether the spec is T
                       or Q=0 -- and the tag is what tells them apart, as it
                       does on any commercial sheet.  Drawing an invented
                       hardware difference instead is what this replaced.  */}
                  {symbol.tag && (
                    <text x={24} y={27} textAnchor="middle"
                          //  sized to fit INSIDE the drawn vessel; the
                          //  legibility floor (C168 slice 2) shows it only
                          //  once it renders >= 11 px, i.e. zoomed in --
                          //  a larger tag overran the outline
                          fontSize={symbol.tag.length > 3 ? 8 : 10}
                          fontWeight={700} fontFamily="Inter, sans-serif"
                          fill="currentColor" stroke="none">
                      {symbol.tag}
                    </text>
                  )}
                </svg>
              ) : icon}
            </span>
            {/*  PRIMARY for the legibility floor: at fit the name is kept at
                 the minimum size while the badge and the lines are hidden
                 (case/legibility.ts) -- the overview still says what is what. */}
            <Text fw={700} size="md" c="var(--mantine-color-text)" data-legible-primary="">
              {unit.name}
            </Text>
          </Group>
          {(tinted || untinted) && (
            <Text size="11px" ff="monospace" fw={600}
              c={tinted ? "var(--mantine-color-text)" : "dimmed"}
              data-testid="unit-kpi-chip"
              style={{ whiteSpace: "nowrap" }}>
              {tinted ? tinted.text : untinted!.none}
            </Text>
          )}
          {drillable && (
            <Tooltip label="Double-click to open this node as a case in a new window" withArrow>
              <span style={{ color: "var(--mantine-color-accent-4)", display: "inline-flex", opacity: 0.75 }}>
                <IconExternalLink size={13} />
              </span>
            </Tooltip>
          )}
        </Group>
        {/*  THE TYPE BADGE AND THE PARAMETER LINES ARE WHAT THE DETAIL CHIP
             HIDES.  The SYMBOL and the NAME always stay: the shape is what a
             flowsheet is read by, and the name is the one string that ties
             the block to the dict a student edits -- dropping either would
             cost more than the space it buys.  What goes is the pair that is
             answered better elsewhere: a single click opens the Properties
             card with the full schema-driven operation block, its prose and
             its display units, which is a SUPERSET of these two or three
             lines.  */}
        {showDetails && (
        <Group gap={4} style={{ alignSelf: "flex-start" }}>
          {/* tt="none": ALL-CAPS is reserved for SECTOR names (the
              UPPER_CASE naming convention, docs/ai/case-layout.md).  A unit
              TYPE must read in its natural case ("Heat Exchanger", not
              "HEAT EXCHANGER") so it is never mistaken for a sector. */}
          <Badge color="accent" variant="light" size="xs" radius="sm" tt="none" styles={BADGE_11}>
            {label}
          </Badge>
          {typeof unit.model === "string" && unit.model && (
            <Badge color="gray" variant="light" size="xs" radius="sm" tt="none" styles={BADGE_11}>
              {unit.model}
            </Badge>
          )}
        </Group>
        )}
        {showDetails && opSummary.length > 0 && (
          <Stack gap={2} mt={4}>
            {opSummary.map(({ k, v }) => (
              //  AMBER is the tinkering colour the Properties panel already
              //  uses for the same fact; one vocabulary, two surfaces.
              <Text key={k} size="xs" ff="monospace"
                    c={opScratch[k] ? "yellow.7" : "dimmed"}
                    fw={opScratch[k] ? 600 : undefined}
                    title={opScratch[k]
                      ? `Tinkered: the case file says ${opScratch[k]!.from}`
                        + `${opScratch[k]!.unit ? " " + opScratch[k]!.unit : ""}`
                        + `, the next run uses ${v}.  The edit is transient and `
                        + `is never written to disk.`
                      : undefined}>
                {k} = {v}{opScratch[k] ? " ◆" : ""}
              </Text>
            ))}
          </Stack>
        )}
        {/*  A COLUMN AT TOTAL REFLUX has no feed and no product, so the canvas
             would show one box with nothing flowing (C404).  Its internal
             loop is drawn here -- not a stream, nothing added to the graph. */}
        {loop && <TotalRefluxLoop loop={loop} prefs={prefs} showDetails={showDetails} />}
      </Stack>
      {outputs.map((name, i) => {
        // Vapour/liquid separators leave vapour at the TOP, liquid at the
        // BOTTOM (PFD flash-drum convention) -- so their output slots are
        // placed in REVERSE order, matching the reversed product terminals
        // in toGraph.ts (shared PHASE_SPLIT_TYPES) so wires never cross.
        const rank = PHASE_SPLIT_TYPES.has(unit.type) ? outputs.length - 1 - i : i;
        return (
          <DraggableHandle
            key={`out-${name}`}
            type="source"
            {...hProps(name, "right", defaultFrac(rank, outputs.length))}
          />
        );
      })}
    </div>
  );
}

// Default fraction along a side for handle i of n.  One handle -> 0.5
// (centred); 2+ spread between 0.25 and 0.75 (inset off the rounded
// corners).  Overridden once the user drags the handle.
function defaultFrac(i: number, n: number): number {
  if (n <= 1) return 0.5;
  return 0.25 + 0.5 * (i / (n - 1));
}

// A connection point that can be dragged along the node's border.  It is a
// normal React Flow Handle (edges attach by id), but `isConnectable={false}`
// (this GUI never creates connections) frees the drag gesture to REPOSITION
// it instead.  `nodrag nopan` stops the drag from moving the node / panning
// the canvas.  The side it snaps to sets the Handle's `position`, so the
// edge re-routes from the correct direction automatically.
function DraggableHandle({
  handleId, type, defaultSide, defaultFrac: dFrac, override, nodeRef, unitId,
  onMove, onCommit, onReset, color,
}: {
  handleId: string;
  type: "source" | "target";
  defaultSide: HandleSide;
  defaultFrac: number;
  override?: HandlePos;
  nodeRef: React.RefObject<HTMLDivElement | null>;
  unitId: string;
  onMove?: (unitId: string, handleId: string, pos: HandlePos) => void;
  onCommit?: () => void;
  onReset?: (unitId: string, handleId: string) => void;
  color?: string;
}) {
  const dragging = useRef(false);
  const side = override?.side ?? defaultSide;
  const frac = override?.frac ?? dFrac;
  const moved = override !== undefined;

  // Place along the chosen side: left/right vary `top`, top/bottom vary `left`.
  const along = `${(frac * 100).toFixed(1)}%`;
  const posStyle: React.CSSProperties =
    side === "left" || side === "right" ? { top: along } : { left: along };

  const nearestBorder = (clientX: number, clientY: number): HandlePos | null => {
    const r = nodeRef.current?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return null;
    const x = clientX - r.left;
    const y = clientY - r.top;
    const fx = Math.max(0.04, Math.min(0.96, x / r.width));
    const fy = Math.max(0.04, Math.min(0.96, y / r.height));
    const cands: Array<{ side: HandleSide; d: number; frac: number }> = [
      { side: "left",   d: Math.abs(x),           frac: fy },
      { side: "right",  d: Math.abs(r.width - x),  frac: fy },
      { side: "top",    d: Math.abs(y),           frac: fx },
      { side: "bottom", d: Math.abs(r.height - y), frac: fx },
    ];
    return cands.reduce((a, b) => (b.d < a.d ? b : a));
  };

  return (
    <Handle
      id={handleId}
      type={type}
      position={POSITION_OF[side]}
      isConnectable={false}
      className="nodrag nopan"
      title="Drag to move this connection point along the border; double-click to reset"
      onPointerDown={(e) => {
        e.stopPropagation();
        (e.target as Element).setPointerCapture(e.pointerId);
        dragging.current = true;
      }}
      onPointerMove={(e) => {
        if (!dragging.current) return;
        const pos = nearestBorder(e.clientX, e.clientY);
        if (pos) onMove?.(unitId, handleId, pos);
      }}
      onPointerUp={(e) => {
        if (!dragging.current) return;
        dragging.current = false;
        (e.target as Element).releasePointerCapture(e.pointerId);
        onCommit?.();
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onReset?.(unitId, handleId);
        onCommit?.();
      }}
      style={{
...posStyle,
        // React Flow's CSS sets `pointer-events: none` on a non-connectable
        // handle (only `.connectionindicator` gets events).  We disabled
        // connections, so force events back on or the drag never fires.
        pointerEvents: "all",
        width: 11,
        height: 11,
        cursor: "grab",
        ...(color ? { background: color } : {}),
        ...(moved ? { boxShadow: "0 0 0 2px rgba(255,255,255,0.25)" } : {}),
      }}
    />
  );
}

// Build the compact node summary, converting numeric values to the
// student's chosen display units.  The operation block stores canonical
// SI (the dict parser converts on load); the schema tells us each field's
// dimension (K / Pa / kmol/s), so we mirror the Property panel's
// renderFieldValue here instead of dumping raw SI.
function summarise(op: { [k: string]: JsonValue },
  schema: OperationSchema | undefined,
  prefs: DisplayPrefs,
  kpis?: { [key: string]: number },
): { k: string; v: string }[] {
  const unitOf = (key: string): string | undefined =>
    schema?.fields.find((f) => f.key === key)?.unit;
  // A field the schema describes goes through the Property panel's own
  // converter (fieldDisplay.ts) FIRST, so the card and the panel cannot
  // disagree -- they did, on a temperature DIFFERENCE read as an absolute
  // temperature (C49).  fmtScalar stays the route for what that converter
  // does not handle (duties in W, words, unknown fields).
  const viaSchema = (key: string, v: JsonValue): string | null => {
    const f = schema?.fields.find((x) => x.key === key);
    const r = f ? convertedFieldValue(f, v, prefs) : null;
    return r ? `${r.displayValue}${r.displayUnit ? ` ${r.displayUnit}` : ""}` : null;
  };
  const out: { k: string; v: string }[] = [];
  for (const [k, v] of Object.entries(op)) {
    const conv = typeof v === "string" && v.startsWith("$") ? null : viaSchema(k, v);
    if (conv !== null) { out.push({ k, v: conv }); continue; }
    if (typeof v === "number") out.push({ k, v: fmtScalar(v, unitOf(k), prefs) });
    else if (typeof v === "string") {
      // A `$ref` (e.g. an iteratively-resolved duty) shows its converged value
      // once a run produced it -- the engine reports it under the same key in
      // this unit's kpis.  Before any run it stays the `$ref` placeholder.
      const resolved = v.startsWith("$") && kpis && typeof kpis[k] === "number"
        ? kpis[k] : undefined;
      if (resolved !== undefined) {
        out.push({ k, v: fmtScalar(resolved, unitOf(k), prefs) });
      } else {
        // A unit-carrying authored scalar ("1.01325 bar", "380 K", "100 kmol/h")
        // is stored as a STRING (dict/scalarSI.ts).  Turn it back into canonical
        // SI with the blessed helper, then format it through the SAME path as
        // numeric params so node params FOLLOW the units menu + sig figs, instead
        // of being dumped raw at full authored precision.
        const si = scalarToSI(v);
        //  A KEY THE SCHEMA DOES NOT DESCRIBE keeps the unit the dict DECLARED
        //  (C481: `T_jacket 320 K` on a dynamicCSTR read "320"): shown through
        //  the display prefs when the unit is a dimension they know, as authored
        //  otherwise -- never a unit the dict did not state.
        const declared = unitOf(k) === undefined ? parseScalarString(v) : null;
        if (declared?.unit !== undefined) {
          const viaPrefs = authoredScalarToPrefs(declared.value, declared.unit, prefs);
          out.push({ k, v: viaPrefs ?? `${fmtNumber(declared.value)} ${declared.unit}` });
        } else {
          out.push({ k, v: Number.isFinite(si) ? fmtScalar(si, unitOf(k), prefs) : v });
        }
      }
    }
    if (out.length >= 3) break;
  }
  return out;
}

// One numeric operation value, converted + unit-suffixed when the schema
// declares a dimension the GUI knows; otherwise the schema's unit as-is.
export function fmtScalar(v: number, unit: string | undefined, prefs: DisplayPrefs): string {
  // Convert an AUTHORED param (bar / degC / kmol/h, as well as canonical
  // Pa / K / kmol/s) into the user's display prefs, so node params FOLLOW the
  // units menu exactly like the Streams table -- no more "P = 1 bar" on a node
  // whose streams read "100000 Pa".  (formatX inside uses DEFAULT_SIG sig figs,
  // matching the table.)
  const conv = authoredScalarToPrefs(v, unit, prefs);
  if (conv !== null) return conv;
  // Energy rates (duties Q, shaft work W) are stored in W (SI); show them in kW
  // like the column duty stubs, so every duty on the canvas reads the same way.
  if (unit === "W") return dutyText(v / 1000, 1, prefs);
  //  "-" is the schema's word for dimensionless: no unit to print (C481).
  return unit && unit !== "-" ? `${fmtNumber(v)} ${unit}` : fmtNumber(v);
}

function fmtNumber(n: number): string {
  if (Math.abs(n) >= 10000 || (n !== 0 && Math.abs(n) < 0.01)) {
    return n.toExponential(2);
  }
  return String(n);
}

// (duty is shown as an energy STREAM on the flowsheet — a docked utility stub +
//  dashed wire synthesised in toGraph.ts — not as a line on the node.)
