/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
/**
 * ColumnPartNode -- a column's CONDENSER or REBOILER as its own piece of
 * equipment beside the column (C589 S3; docs/gui-internals.md "Column parts").
 *
 * The condenser sits between the top vapour and the decanter: the cold utility
 * enters HERE, the condensate leaves it.  After a run it names only what the
 * engine published in `columnParts`: the condenser zones as consecutive
 * exchangers when there are several, the phase of the overhead and condensate
 * (two liquids drawn as one liquid colour, named, never a colour the solver did
 * not give).  The reboiler names the phases of its sump liquid and boil-up where
 * the run publishes them, else its utility only: nothing is invented.
 */
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { useComputedColorScheme } from "@mantine/core";
import { useStore } from "../state/store.js";
import { ColumnPartLink } from "./ColumnPartLink.js";
import { columnTopView } from "../case/columnPartsView.js";
import { PHASE_LABEL, phaseColor as phaseColorFor } from "./plotting/palette.js";

interface Data { ownerUnit: string; part: "condenser" | "reboiler" }

export function ColumnPartNode({ data, selected }: NodeProps) {
  const { ownerUnit, part } = data as unknown as Data;
  const prefs = useStore((s) => s.displayPrefs);
  const cp = useStore((s) => s.runResult?.columnParts?.[ownerUnit]);
  const ui = useComputedColorScheme("light");
  const view = columnTopView(cp);
  const colour = part === "condenser"
    ? phaseColorFor(view?.phases["condensate"] ?? "liquid", prefs.colorScheme, ui)
    : phaseColorFor("vapour", prefs.colorScheme, ui);
  const h = { background: colour, width: 8, height: 8, pointerEvents: "none" as const };
  const label = (k: string | undefined) => (k ? PHASE_LABEL[k as keyof typeof PHASE_LABEL] ?? k : undefined);
  const zones = part === "condenser" ? (view?.condensers ?? []) : [];
  return (
    <div data-testid={`columnpart-${part}-${ownerUnit}`} style={{
      width: part === "condenser" ? 150 : 130, border: `${selected ? 2.5 : 1.5}px solid ${colour}`,
      borderRadius: 4, overflow: "hidden", fontSize: 10, lineHeight: 1.25,
      background: "var(--mantine-color-body)",
    }}>
      <div style={{ padding: "2px 6px", fontWeight: 700 }}>
        <ColumnPartLink unit={ownerUnit} part={part}>
          {part}{part === "condenser" && zones[0]?.variant ? ` · ${zones[0].variant}` : ""}
        </ColumnPartLink>
      </div>
      {part === "condenser" && zones.length > 1 && zones.map((z, i) => (
        <div key={z.tag + i} data-testid={`zone-${i}`}
          style={{ padding: "1px 6px", borderTop: `1px dashed ${colour}` }}>zone {i + 1} · {z.tag}</div>
      ))}
      {part === "condenser" && view && (
        <div style={{ padding: "1px 6px", borderTop: `1px solid ${colour}` }}>
          {label(view.phases["overhead"]) ?? "overhead"} in → {view.twoLiquid ? "two liquids" : (label(view.phases["condensate"]) ?? "condensate")} out
        </div>
      )}
      {part === "reboiler" && (
        <div style={{ padding: "1px 6px", borderTop: `1px solid ${colour}` }}>
          {view?.phases["sumpLiquid"] && view.phases["boilup"]
            ? `${label(view.phases["sumpLiquid"])} in → ${label(view.phases["boilup"])} out` : "utility only"}
        </div>
      )}
      <Handle id="duty" type="target" position={Position.Left} isConnectable={false} style={h} />
      {part === "condenser" && <>
        <Handle id="vap" type="target" position={Position.Bottom} isConnectable={false} style={h} />
        <Handle id="out" type="source" position={Position.Right} isConnectable={false} style={h} />
      </>}
    </div>
  );
}
