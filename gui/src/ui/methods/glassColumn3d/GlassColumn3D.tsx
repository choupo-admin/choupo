// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  GlassColumn3D (C672 G4): the laboratory glass column on the glass lab kit.
 *  Mounts the scene of buildColumn.ts with GlassLabView, a legend, a pick card
 *  (T, x, y, L, V of the clicked stage, straight from the model) and the
 *  standing banner.  Mounted by GlassColumnTool (GlassColumnView).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Paper, Text } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import type { GripSet } from "../../glassLab/grips.js";
import type { ColumnScene3d } from "../../../case/glassColumn.js";
import { rampRgb } from "../../glassLab/colourRamp.js";
import type { GlassLabHandle } from "../../glassLab/mountGlassLab.js";
import { GlassLabView } from "../../glassLab/GlassLabView.js";
import type { ViewMode } from "../../glassLab/modes.js";
import type { TierName } from "../../glassLab/quality.js";
import { Q_REF_KW, soundMix, type SoundRef } from "../../glassLab/soundMap.js";
import { probeWebGL2 } from "../../glassLab/webglProbe.js";
import { COLUMN_LIGHT, columnCamera, columnRoom, makeBuildColumn } from "./buildColumn.js";
import { columnLayout, DRAW, floodedStages, layoutKey, pickCard, stateFromScene, type ColumnState } from "./sceneParams.js";

export const BANNER = "Animation of a steady state computed by the engine: the motion shows its flows; it is not a start-up or a response.";

/** The flood note (design 3.2): the trigger is the engine's rating, the picture of a flooded plate is drawn. */
export function floodNote(stages: readonly number[]): string {
  return `Flood approach at or above 1 on plate${stages.length > 1 ? "s" : ""} ${stages.join(", ")} (the engine's rating, made after the solution). `
    + "The picture of a flooded plate is illustrative, and the x, y and T shown are still those of an ideal stage.";
}

/** The engine's weep count (KPI weepingStages), said once under the picture; no drops are drawn. */
export function weepNote(n: number): string {
  return `${n} tray${n > 1 ? "s" : ""} weep${n > 1 ? "" : "s"} (the engine's weep check, made after the solution): the liquid drains through the holes; no drops are drawn.`;
}

export interface GlassColumn3DProps {
  /** the parts the reader operates (C1022) */
  grips?: GripSet;
  scene: ColumnScene3d;
  /** the drawing shown without WebGL (the SVG figure) */
  fallback: ReactNode;
  height?: number;
  mode?: ViewMode;
  tier?: TierName;
  frozenTime?: number;
  view?: "whole" | "upper" | "plate" | "head" | "flask";
  plate?: number;
  /** the case's sound references (a full boil, a full trickle); the kit's fixed ones where omitted */
  soundRef?: SoundRef;
  /** initially picked stage */
  picked?: number | null;
}

/** What the scene draws for the eye, with no engine number behind its look (design C672 3D, section 3.2). */
export const ILLUSTRATIVE_LINE = "Illustrative (gray, drawn for the eye): the froth and its height (a drawing law on the flood approach: "
  + "the froth touches the plate above at 1, and above 1 drops are carried through that plate), bubble size and motion, "
  + "the film and the ripples of the liquid, the look and the scale of the condensate film on the coil, "
  + "the thickness of the reflux and distillate streams, the liquid level in the flask, "
  + "the condenser coil, the glassware, the stand and the room.";
export const ENGINE_LINE = "Engine: the color of each plate (x), the downcomer level (backup), how high each plate froths "
  + "(flood approach), how much condensate runs on the coil (condenser duty), the heater display, the labels of the schematic. "
  + "Bubble count and arrow widths follow the stage flows.";

/** The drawing scale, said where the case's bore is not the drawn one: one scale for the shell, the spacing, the weir and the level. */
export function scaleLine(scene: ColumnScene3d): string | null {
  const d = scene.geometry.diameter_m, drawn = 2 * DRAW.ri;
  if (d === null || Math.abs(d - drawn) < 1e-9) return null;
  const S = scene.geometry.traySpacing_m;
  return `Drawing scale 1 to ${Number((d / drawn).toPrecision(3))}: the bore of ${d.toFixed(2)} m${S !== null ? `, the plate spacing of ${S.toFixed(2)} m` : ""}, the weir and the downcomer level `
    + "have their true proportions.  The head, the flask and the lines are laboratory glassware, drawn for the eye.";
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
      <Text size="xs" c="dimmed" data-legend="short">Gray: illustrative (list under the picture).</Text>
    </div>
  );
}

export default function GlassColumn3D(p: GlassColumn3DProps) {
  const key = layoutKey(p.scene);
  const narrow = useMediaQuery("(max-width: 700px)", undefined, { getInitialValueInEffect: false }) === true;
  const [picked, setPicked] = useState<number | null>(p.picked ?? null);
  const layout = useMemo(() => columnLayout(p.scene), [key]);
  //  the duty drawn as a full condensate film: the case's reference boil (illustrative scale, as the sound's)
  const filmRef = p.soundRef?.QR_kW ?? Q_REF_KW;
  const build = useMemo(() => makeBuildColumn(p.scene, undefined, filmRef), [key, filmRef]);
  const room = useMemo(() => columnRoom(layout), [layout]);
  const light = useMemo(() => COLUMN_LIGHT(layout), [layout]);
  const handle = useRef<GlassLabHandle<ColumnState> | null>(null);
  const startMode = useRef(p.mode ?? "augmented").current;
  const [mode, setMode] = useState<ViewMode>(startMode);
  // default: the upper half at a readable size (the schematic starts on the whole column)
  const camera = useMemo(() => columnCamera(layout, p.view ?? (startMode === "schematic" ? "whole" : "upper"), p.plate, { narrow, labels: startMode === "schematic" }), [layout, p.view, p.plate, startMode, narrow]);
  //  the plate the close view goes to: the picked one, else the feed's
  const closeTo = picked !== null && picked <= layout.nPlates ? picked : Math.max(1, p.scene.plates.findIndex((q) => q.isFeed) + 1);
  const go = (v: "whole" | "upper" | "plate" | "flask", plate?: number, labels = mode === "schematic") => { const c = columnCamera(layout, v, plate, { narrow, labels }); handle.current?.flyTo({ position: c.position, target: c.target }); };
  const state = useMemo(() => stateFromScene(p.scene), [p.scene]);
  const plateIds = useMemo(() => p.scene.plates.map((q) => q.stage), [p.scene]);
  const soundMap = useMemo(() => (st: ColumnState) => { const m = soundMix(st, plateIds, p.soundRef); return { bed: m.bed, blip: m.blip, boil: m.boil, drop: m.drop, trickle: m.drop }; }, [plateIds, p.soundRef]);
  //  the schematic writes its readings beside the plates and the flask: the parts keep their labels for the hand
  const specs = p.grips?.specs;
  const shown = useMemo(() => (mode === "schematic" ? specs?.map((s) => ({ ...s, quiet: true })) : specs), [mode, specs]);
  const card = picked !== null ? pickCard(p.scene, picked) : null;
  const flooded = floodedStages(p.scene);
  //  the list under the picture describes the 3D scene: without WebGL2 the SVG figure stands there with its own caption
  const [webgl2] = useState(() => probeWebGL2(() => document.createElement("canvas")));
  const scale = scaleLine(p.scene);
  //  The overlay on the canvas stays small (the ramp): a taller one hid the schematic's labels on its side
  //  (review G7, seen on a headless render).  The card and the engine-or-illustrative list stand under the picture.
  //  On a narrow page it would cover the head of the column: it stands above the picture there.
  const ramp = <RampLegend lightKey={p.scene.lightKey} />;
  const legend = narrow ? undefined : <Paper p="xs" withBorder shadow="xs" style={{ maxWidth: 180 }}>{ramp}</Paper>;
  const below = (
    <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start", marginTop: 4 }}>
      {card && (
        <Paper p="xs" withBorder style={{ minWidth: 220, maxWidth: 320 }} data-testid="pick-card">
          <Text size="sm" fw={600}>{card.title}</Text>
          {card.rows.map((r) => <Text size="xs" key={r.label}>{r.label}: {r.value} <Text span size="xs" c="dimmed">({r.origin})</Text></Text>)}
          {card.note && <Text size="xs" c="dimmed">{card.note}</Text>}
        </Paper>
      )}
      {webgl2 && <div style={{ flex: "1 1 320px", maxWidth: 560 }} data-legend="list">
        <Text size="xs" data-legend="engine">{ENGINE_LINE}</Text>
        <Text size="xs" c="dimmed" data-legend="illustrative">{ILLUSTRATIVE_LINE}</Text>
        <Text size="xs" c="dimmed" data-legend="sound">Sound: rate and loudness follow the engine&apos;s flows and duty; the timbre is synthesized, illustrative.</Text>
      </div>}
    </div>
  );
  return (
    <div>
    <GlassLabView
      build={build} state={state} room={room} camera={camera} light={light}
      grips={p.grips && shown && { ...p.grips, specs: shown }} fallback={p.fallback} height={p.height ?? 640} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime}
      legend={legend}
      soundMap={soundMap}
      handleRef={handle}
      toolbarExtra={<>
        <Button size="compact-xs" variant="default" onClick={() => go("whole")}>Whole column</Button>
        <Button size="compact-xs" variant="default" onClick={() => go("upper")}>Head and top plates</Button>
        {p.scene.totalReflux && <Button size="compact-xs" variant="default" onClick={() => go("flask")}>Flask and heater</Button>}
        <Button size="compact-xs" variant="default" onClick={() => go("plate", closeTo)}>Close view, plate {closeTo}</Button>
      </>}
      onMode={(m) => { setMode(m); go(m === "schematic" || p.view === "whole" ? "whole" : "upper", undefined, m === "schematic"); }}
      banner={<><Text size="xs" c="dimmed">{BANNER}</Text>
        {scale && <Text size="xs" c="dimmed" data-legend="scale">{scale}</Text>}
        {flooded.length > 0 && <Text size="xs" c="red" data-flood-note="">{floodNote(flooded)}</Text>}
        {p.scene.weepingStages !== null && p.scene.weepingStages > 0 && <Text size="xs" data-weep-note="">{weepNote(p.scene.weepingStages)}</Text>}<Text size="xs" c="dimmed">The wheel scrolls the page; Ctrl + wheel zooms the view and a drag turns it (on a phone: two fingers).  Whole column shows every plate, numbered from the top; Close view goes to one plate, the one last clicked or the feed plate.  Click a plate to read it.</Text>
        {p.grips && <Text size="xs" c="dimmed">{p.scene.totalReflux
          ? "The distillate valve is shut: nothing enters and nothing leaves.  Turn the orange wheel of the heater to change the boil-up; the orange handle by the flask changes its benzene (Flask and heater brings both near)."
          : "Turn the orange wheel to change the reflux; the orange handle of the feed slides from plate to plate (Whole column shows both)."}  Each release runs the engine.</Text>}{narrow && ramp}</>}
      onPick={(id) => { const m = /^stage:(\d+)$/.exec(id); if (m) setPicked(Number(m[1])); }}
    />
    {below}
    </div>
  );
}
