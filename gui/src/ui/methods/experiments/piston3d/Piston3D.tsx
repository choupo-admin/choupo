// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Piston3D (C679 P1): the adiabatic piston in laboratory glass, on the glass
 *  lab kit.  It plays the engine's resting states one after the other (the
 *  weights dropped at once, or lot by lot), shows a readout card of the state
 *  at rest and the standing banner.  The drawing between two rests is eased
 *  and ILLUSTRATIVE: the engine publishes no dynamics, so nothing bounces.
 *  Without WebGL2 the consumer's fallback (the SVG bench) is shown instead.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Paper, Text } from "@mantine/core";
import { rampRgb } from "../../../glassLab/colourRamp.js";
import { GlassLabView } from "../../../glassLab/GlassLabView.js";
import type { LabSound } from "../../../glassLab/labSound.js";

/** No continuous voice: the piston's only sound is a weight landing (a one-off thud). */
const SILENT = (): Record<string, never> => ({});
import type { GripSet } from "../../../glassLab/grips.js";
import type { ViewMode } from "../../../glassLab/modes.js";
import type { TierName } from "../../../glassLab/quality.js";
import type { PistonResult } from "../pistonModel.js";
import type { GlassLabHandle } from "../../../glassLab/mountGlassLab.js";
import { makeBuildPiston, pistonRoom, PISTON_CAMERA, PISTON_LIGHT, SCHEM_CAMERA } from "./buildPiston.js";
import { makePlan, pickNote, readout, T_RANGE, type PickId, type PistonSceneState } from "./sceneParams.js";

export const BANNER = "Animation of equilibrium states computed by the engine: each resting position is the engine's; the motion between two rests is drawn (eased, no bounce) and is ILLUSTRATIVE.";

export interface Piston3DProps {
  result: PistonResult;
  /** the reversible way (sand) instead of the sudden path */
  reversible?: boolean;
  /** the drawing shown without WebGL2 */
  fallback: ReactNode;
  /** the parts the reader operates */
  grips?: GripSet;
  height?: number;
  mode?: ViewMode;
  tier?: TierName;
  frozenTime?: number;
  /** show this resting state first and stay there (headless pictures) */
  initialFrame?: number;
  /** a lot has landed on the platform (the view also plays the thud when sound is on) */
  onWeightLanded?: (lot: number) => void;
}

const FIRST_MS = 1200, STEP_MS = 2000;

function TempLegend() {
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
        <Text size="xs">{T_RANGE.lo} K</Text><Text size="xs">gas T</Text><Text size="xs">{T_RANGE.hi} K</Text>
      </div>
    </div>
  );
}

export default function Piston3D(p: Piston3DProps) {
  const reversible = !!p.reversible && p.result.reversible !== null;
  const plan = useMemo(() => makePlan(p.result, reversible), [p.result, reversible]);
  const hook = useRef(p.onWeightLanded); hook.current = p.onWeightLanded;
  const soundRef = useRef<LabSound | null>(null);
  //  A lot landing: a thud (loudness and timbre ILLUSTRATIVE; it marks the instant only).
  const build = useMemo(() => makeBuildPiston(plan, { onWeightLanded: (k) => {
    soundRef.current?.thud(0.8);
    hook.current?.(k);
  } }), [plan]);
  const room = useMemo(() => pistonRoom(), []);
  const still = p.frozenTime !== undefined || p.initialFrame !== undefined;
  const last = plan.frames.length - 1;
  const [idx, setIdx] = useState(Math.min(last, p.initialFrame ?? 0));
  const [run, setRun] = useState(0);
  const [picked, setPicked] = useState<PickId | null>(null);
  useEffect(() => {
    if (still) return;
    setIdx(0);
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let k = 1; k <= last; k++) timers.push(setTimeout(() => setIdx(k), FIRST_MS + (k - 1) * STEP_MS));
    return () => timers.forEach(clearTimeout);
  }, [plan, run, still, last]);
  const frame = plan.frames[Math.min(idx, last)]!;
  const state = frame.state;
  const handle = useRef<GlassLabHandle<PistonSceneState> | null>(null);
  const startMode = useRef(p.mode ?? "augmented").current;
  const card = (
    <Paper p="xs" withBorder shadow="xs" style={{ maxWidth: 230 }} data-testid="piston-readout">
      <TempLegend />
      <Text size="sm" fw={600} mt={6}>{frame.caption}</Text>
      {readout(state).map((r) => <Text size="xs" key={r.label}>{r.label}: {r.value}</Text>)}
      {picked && <Text size="xs" c="dimmed" mt={4}>{pickNote(picked)}</Text>}
    </Paper>
  );
  return (
    <GlassLabView
      build={build} state={state} room={room} soundRef={soundRef} soundMap={SILENT} camera={startMode === "schematic" ? SCHEM_CAMERA : PISTON_CAMERA} handleRef={handle}
      onMode={(m) => handle.current?.flyTo(m === "schematic" ? SCHEM_CAMERA : PISTON_CAMERA)} light={PISTON_LIGHT}
      fallback={p.fallback} grips={p.grips} height={p.height ?? 560} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime}
      legend={card}
      toolbarExtra={<Button size="compact-xs" variant="default" onClick={() => { setRun((x) => x + 1); }}>Replay</Button>}
      banner={<Text size="xs" c="dimmed">{BANNER}</Text>}
      onPick={(id) => setPicked(id as PickId)}
    />
  );
}
