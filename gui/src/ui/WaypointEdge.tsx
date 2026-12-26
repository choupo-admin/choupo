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
  WaypointEdge -- a smoothstep stream edge whose BEND is draggable.

  The connections (source/target) are fixed --- this never edits topology.
  It only lets the student slide the orthogonal bend sideways/vertically so
  two streams that the auto-router stacked on top of each other can be
  pulled apart.  Implemented with React Flow's native getSmoothStepPath
  `centerX`/`centerY`, so the look stays identical to a normal smoothstep
  until you nudge it.

  - drag the small handle at the bend  -> moves the centre (stored per
    case in localStorage by FlowCanvas)
  - double-click the handle            -> back to the auto-routed centre
  - handle is invisible until hovered (or until the edge has been moved),
    so a clean flowsheet stays clean.
\*---------------------------------------------------------------------------*/

import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  useReactFlow,
  type EdgeProps,
} from "@xyflow/react";
import { useRef, useState } from "react";

import type { XY } from "../state/layout.js";
import { ModelBoundaryBadge, type BoundaryBadgeData } from "./ModelBoundaryBadge.js";
import { WirePhaseMark } from "./WirePhaseMark.js";

interface WaypointData {
  center?: XY;
  onCenterChange?: (id: string, xy: XY) => void;
  onCommit?: () => void;
  onReset?: (id: string) => void;
  /** Set by FlowCanvas when this stream is a model-boundary audit entry. */
  boundary?: BoundaryBadgeData;
  /** A workflow arrow (DEV.md 4c C172 slice 3b): the word on its mark says
   *  what it CARRIES rather than a phase, and its bend is the layout's (the
   *  diagram is derived, so there is no arrangement to keep). */
  carries?: string;
  carriesMeaning?: string;
  carriesPrimary?: boolean;
  /** the arrow's orthogonal route, computed by the diagram's layout (it runs
   *  in the gaps between boxes, case/workflowDiagram.ts); its first and last
   *  points are moved onto the handles the canvas measured */
  route?: { x: number; y: number }[];
  labelAt?: { x: number; y: number };
  [k: string]: unknown;
}

/** An orthogonal polyline with rounded corners, its ends pinned to the
 *  measured handles (the first and last segments are horizontal, so moving
 *  an end moves its neighbour's y with it). */
function orthoPath(route: { x: number; y: number }[], sx: number, sy: number, tx: number, ty: number): string {
  const p = route.map((q) => ({ ...q }));
  const n = p.length;
  p[0] = { x: sx, y: sy };
  if (n > 2) p[1] = { x: p[1]!.x, y: sy };
  p[n - 1] = { x: tx, y: ty };
  if (n > 2) p[n - 2] = { x: p[n - 2]!.x, y: ty };
  const r = 8;
  let d = `M ${p[0]!.x} ${p[0]!.y}`;
  for (let i = 1; i < n - 1; i++) {
    const a = p[i - 1]!, b = p[i]!, c = p[i + 1]!;
    const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const k = Math.min(r, l1 / 2, l2 / 2);
    if (k < 0.5) { d += ` L ${b.x} ${b.y}`; continue; }
    const p1 = { x: b.x - ((b.x - a.x) / l1) * k, y: b.y - ((b.y - a.y) / l1) * k };
    const p2 = { x: b.x + ((c.x - b.x) / l2) * k, y: b.y + ((c.y - b.y) / l2) * k };
    d += ` L ${p1.x} ${p1.y} Q ${b.x} ${b.y} ${p2.x} ${p2.y}`;
  }
  d += ` L ${p[n - 1]!.x} ${p[n - 1]!.y}`;
  return d;
}

export function WaypointEdge(props: EdgeProps) {
  const {
    id, sourceX, sourceY, sourcePosition,
    targetX, targetY, targetPosition, style, markerEnd, markerStart,
  } = props;
  const data = (props.data ?? {}) as WaypointData;
  const { screenToFlowPosition } = useReactFlow();
  const dragging = useRef(false);
  const [hover, setHover] = useState(false);

  const [stepPath, stepLX, stepLY] = getSmoothStepPath({
    sourceX, sourceY, sourcePosition,
    targetX, targetY, targetPosition,
    borderRadius: 8,
    centerX: data.center?.x,
    centerY: data.center?.y,
  });
  const routed = data.route && data.route.length >= 2
    ? orthoPath(data.route, sourceX, sourceY, targetX, targetY) : null;
  const path = routed ?? stepPath;
  const labelX = routed && data.labelAt ? data.labelAt.x : stepLX;
  const labelY = routed && data.labelAt ? data.labelAt.y : stepLY;

  const moved = data.center !== undefined;
  //  never the accent cyan as a fallback: it reads as LIQUID (C168 slice 2)
  const color =
    (style as { stroke?: string } | undefined)?.stroke ??
    "var(--mantine-color-gray-6)";

  const onPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();   // don't start a canvas pan
    (e.target as Element).setPointerCapture(e.pointerId);
    dragging.current = true;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    const p = screenToFlowPosition({ x: e.clientX, y: e.clientY });
    data.onCenterChange?.(id, { x: p.x, y: p.y });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (!dragging.current) return;
    dragging.current = false;
    (e.target as Element).releasePointerCapture(e.pointerId);
    data.onCommit?.();        // persist once, on release (not every move)
  };
  const onDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    data.onReset?.(id);
    data.onCommit?.();
  };
  // Grabbing the move-point must NOT select the stream (no selection card /
  // banner) --- swallow the click so it never reaches the edge-click path.
  const onClick = (e: React.MouseEvent) => e.stopPropagation();

  return (
    <>
      <BaseEdge id={id} path={path} style={style} markerEnd={markerEnd} markerStart={markerStart} />
      {/* Model-boundary audit chip, docked just below the bend handle so the
          two never overlap.  Signals via a badge only -- the stroke keeps
          its semantic phase colour. */}
      {data.boundary && (
        <ModelBoundaryBadge x={labelX} y={labelY + 16} refused={data.boundary.refused} />
      )}
      <EdgeLabelRenderer>
        {data.carries !== undefined ? (
          <div className="nodrag nopan" data-wire-label={data.carries}
            style={{ position: "absolute", transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: "none" }}>
            <WirePhaseMark color={color} glyph={data.carries} label={data.carriesMeaning ?? data.carries}
              moved={false} hover={false} what="carries" primary={!!data.carriesPrimary} />
          </div>
        ) : (
        /* Transparent hit area (catches hover even when the dot is
            hidden) with a small visible handle in the middle. */
        <div
          // `nodrag nopan`: React Flow's pane listens for pointer-drag to
          // PAN the canvas; without these classes grabbing the handle pans
          // the whole sheet instead of moving the bend.  This is the
          // canonical opt-out (stopPropagation alone does NOT stop RF's own
          // native listeners).
          className="nodrag nopan"
          onPointerEnter={() => setHover(true)}
          onPointerLeave={() => setHover(false)}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onClick={onClick}
          onDoubleClick={onDoubleClick}
          title="Drag to move this stream's bend; double-click to reset"
          style={{
            position: "absolute",
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: "all",
            width: 20,
            height: 20,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "grab",
          }}
        >
          {/* A move-point at the centre of EVERY stream: always visible (so
              there's an obvious thing to grab), brighter on hover / once
              moved.  Filled when moved, hollow otherwise. */}
          <WirePhaseMark color={color} glyph={data.phaseGlyph as string | undefined}
            label={data.phaseLabel as string | undefined} moved={moved} hover={hover} />
        </div>
        )}
        {/* PFD stream number, just above the bend point (display-only, toggled
            by the SHOW "№ streams" chip). */}
        {data.showNumbers === true && typeof data.num === "number" && (
          <div
            className="nodrag nopan"
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY - 15}px)`,
              pointerEvents: "none",
              fontSize: 11, fontWeight: 700, fontFamily: "monospace", lineHeight: 1,
              padding: "1px 5px", borderRadius: 8,
              color: "light-dark(#fff, #111)",
              background: "light-dark(var(--mantine-color-gray-7), var(--mantine-color-gray-4))",
              border: "1px solid light-dark(rgba(255,255,255,0.5), rgba(0,0,0,0.45))",
            }}
          >
            {data.num as number}
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
}
