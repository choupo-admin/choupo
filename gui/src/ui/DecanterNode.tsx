/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
/**
 * DecanterNode -- a column's decanter, drawn as its own box above the column
 * top (case/decanterView.ts says what it holds).  A two-layer drum: the
 * organic layer (dashed band, lighter) over the aqueous layer (solid band),
 * both in the LIQUID phase colour -- the layers differ by pattern and by
 * name, never by a colour the solver did not give.  After a run it shows
 * only numbers the column published.
 */
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { useComputedColorScheme } from "@mantine/core";
import { useStore } from "../state/store.js";
import { decanterRun, dominant } from "../case/decanterView.js";
import { formatSig, formatTemperature, temperatureLabel } from "../state/displayUnits.js";
import { phaseColor as phaseColorFor } from "./plotting/palette.js";

interface DecanterData { ownerUnit: string; reflux?: string; label: string }

export function DecanterNode({ data, selected }: NodeProps) {
  const { ownerUnit, reflux } = data as unknown as DecanterData;
  const prefs = useStore((s) => s.displayPrefs);
  const kpis = useStore((s) => s.runResult?.kpis?.[ownerUnit]);
  const ui = useComputedColorScheme("light");
  const liquid = phaseColorFor("liquid", prefs.colorScheme, ui);
  const run = decanterRun(kpis);
  const orgTop = run ? dominant(run.organic) : undefined;
  const aqTop = run ? dominant(run.aqueous) : undefined;
  const pct = (v: number | undefined) => (v === undefined ? "" : ` ${formatSig(100 * v, 3)} %`);
  const h = { background: liquid, width: 8, height: 8, pointerEvents: "none" as const };
  return (
    <div data-testid={`decanter-${ownerUnit}`} style={{
      width: 150, border: `${selected ? 2.5 : 1.5}px solid ${liquid}`, borderRadius: 10,
      overflow: "hidden", fontSize: 10, lineHeight: 1.25, background: "var(--mantine-color-body)",
    }}>
      <div style={{ padding: "2px 6px", fontWeight: 700 }}>
        decanter{run?.T_K !== undefined && ` · ${formatTemperature(run.T_K, prefs.temperature)} ${temperatureLabel(prefs.temperature)}`}
      </div>
      <div style={{ padding: "1px 6px", background: `${liquid}33`, borderTop: `1.5px dashed ${liquid}` }}
        title="L1: organic layer">
        organic{reflux === "organic" ? " (reflux)" : ""}{orgTop ? ` · ${orgTop}${pct(run!.organic[orgTop])}` : ""}
      </div>
      <div style={{ padding: "1px 6px", background: `${liquid}88`, borderTop: `1.5px solid ${liquid}` }}
        title="L2: aqueous layer">
        aqueous{reflux === "aqueous" ? " (reflux)" : " (draw)"}{aqTop ? ` · ${aqTop}${pct(run!.aqueous[aqTop])}` : ""}
      </div>
      <Handle id="vap" type="target" position={Position.Bottom} isConnectable={false} style={{ ...h, left: "30%" }} />
      <Handle id="org" type="source" position={Position.Bottom} isConnectable={false} style={{ ...h, left: "70%" }} />
      <Handle id="aq" type="source" position={Position.Right} isConnectable={false} style={h} />
      <Handle id="duty" type="target" position={Position.Top} isConnectable={false}
        style={{ ...h, background: "var(--choupo-phase-liquid)" }} />
    </div>
  );
}
