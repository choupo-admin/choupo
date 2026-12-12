// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  GlassColumn3D (C672 G4): the laboratory glass column on the glass lab kit.
 *  Mounts the scene of buildColumn.ts with GlassLabView, a legend, a pick card
 *  (T, x, y, L, V of the clicked stage, straight from the model) and the
 *  standing banner.  Not wired into the tool (slice G6).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Paper, Text } from "@mantine/core";
import type { ColumnScene3d } from "../../../case/glassColumn.js";
import { rampRgb } from "../../glassLab/colourRamp.js";
import { GlassLabView } from "../../glassLab/GlassLabView.js";
import type { ViewMode } from "../../glassLab/modes.js";
import type { TierName } from "../../glassLab/quality.js";
import { COLUMN_LIGHT, columnCamera, columnRoom, makeBuildColumn } from "./buildColumn.js";
import { columnLayout, layoutKey, pickCard, stateFromScene } from "./sceneParams.js";

export const BANNER = "Animation of a steady state computed by the engine: the motion shows its flows; it is not a start-up or a response.";

export interface GlassColumn3DProps {
  scene: ColumnScene3d;
  /** the drawing shown without WebGL (the SVG figure) */
  fallback: ReactNode;
  height?: number;
  mode?: ViewMode;
  tier?: TierName;
  frozenTime?: number;
  view?: "whole" | "plate" | "head" | "flask";
  plate?: number;
  /** initially picked stage */
  picked?: number | null;
}

function RampLegend({ lightKey }: { lightKey: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cv = ref.current, g = cv?.getContext("2d");
    if (!cv || !g) return;
    const im = g.createImageData(cv.width, 1);
    for (let i = 0; i < cv.width; i++) {
      const [r, gg, b] = rampRgb(i / (cv.width - 1));
      im.data.set([Math.round(r * 255), Math.round(gg * 255), Math.round(b * 255), 255], 4 * i);
    }
    for (let y = 0; y < cv.height; y++) g.putImageData(im, 0, y);
  }, []);
  return (
    <div>
      <canvas ref={ref} width={160} height={10} style={{ width: 160, height: 10, display: "block", borderRadius: 2 }} />
      <div style={{ display: "flex", justifyContent: "space-between", width: 160 }}>
        <Text size="xs">0</Text><Text size="xs">x {lightKey}</Text><Text size="xs">1</Text>
      </div>
      <Text size="xs" c="dimmed">Grey in the picture: froth, bubble size and motion are illustrative.</Text>
    </div>
  );
}

export default function GlassColumn3D(p: GlassColumn3DProps) {
  const key = layoutKey(p.scene);
  const [picked, setPicked] = useState<number | null>(p.picked ?? null);
  const layout = useMemo(() => columnLayout(p.scene), [key]);
  const build = useMemo(() => makeBuildColumn(p.scene), [key]);
  const room = useMemo(() => columnRoom(layout), [layout]);
  const light = useMemo(() => COLUMN_LIGHT(layout), [layout]);
  const camera = useMemo(() => columnCamera(layout, p.view ?? "whole", p.plate), [layout, p.view, p.plate]);
  const state = useMemo(() => stateFromScene(p.scene), [p.scene]);
  const card = picked !== null ? pickCard(p.scene, picked) : null;
  const legend = (
    <Paper p="xs" withBorder shadow="xs" style={{ maxWidth: 260 }}>
      <RampLegend lightKey={p.scene.lightKey} />
      {card && (
        <div style={{ marginTop: 6 }} data-testid="pick-card">
          <Text size="sm" fw={600}>{card.title}</Text>
          {card.rows.map((r) => <Text size="xs" key={r.label}>{r.label}: {r.value}</Text>)}
          {card.note && <Text size="xs" c="dimmed">{card.note}</Text>}
        </div>
      )}
    </Paper>
  );
  return (
    <GlassLabView
      build={build} state={state} room={room} camera={camera} light={light}
      fallback={p.fallback} height={p.height ?? 640} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime}
      legend={legend}
      banner={<Text size="xs" c="dimmed">{BANNER}</Text>}
      onPick={(id) => { const m = /^stage:(\d+)$/.exec(id); if (m) setPicked(Number(m[1])); }}
    />
  );
}
