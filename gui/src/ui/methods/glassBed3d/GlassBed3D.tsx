// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  GlassBed3D (C705 A2): the laboratory glass adsorption column, real mode, on
 *  the glass lab kit.  Mounts the scene of buildBed.ts with GlassLabView, the
 *  standing banner, the real-glass note and a legend of what is drawn for the
 *  eye.  The fallback (no WebGL2) is the same instruments as a table, from the
 *  same model.  The cursor is the page's (A3); the sound is slice A5.
 */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Paper, Text } from "@mantine/core";
import { useViewportSize } from "@mantine/hooks";
import type { GripSet } from "../../glassLab/grips.js";
import type { GlassBedRun } from "../../../case/glassBed.js";
import type { GlassLabHandle } from "../../glassLab/mountGlassLab.js";
import { GlassLabView } from "../../glassLab/GlassLabView.js";
import type { ViewMode } from "../../glassLab/modes.js";
import { TIERS, type TierName } from "../../glassLab/quality.js";
import { BED_LIGHT, bedCamera, bedRoom, makeBuildBed, makeBuildPair } from "./buildBed.js";
import {
  BANNER, DP_NOTE, NARROW_PX, NOT_YET_NOTE, PAIR_LIGHT, REAL_GLASS_NOTE, bedDrawing, instrumentTexts, packingNotes, pairCamera,
  pairHeight, pairStateFromRuns, stateFromRun, type BedState,
} from "./sceneParams.js";

export interface GlassBed3DProps {
  /** the parts the reader operates (C1022) */
  grips?: GripSet;
  run: GlassBedRun;
  /** shown without WebGL2 */
  fallback?: ReactNode;
  height?: number;
  tier?: TierName;
  frozenTime?: number;
  /** the cursor, s; omitted = the last engine instant */
  cursor_s?: number;
}

/** The instruments as text: the fallback, and what a screen reader gets. */
export function InstrumentTable({ run, cursor_s }: { run: GlassBedRun; cursor_s?: number }) {
  const t = instrumentTexts(stateFromRun(run, cursor_s));
  return (
    <div data-testid="instrument-table">
      <Text size="sm">Differential pressure: {t.dP} ({t.dPNote})</Text>
      <Text size="sm">Pressure at the inlet cell: {t.pIn}; at the outlet: {t.pOut}</Text>
      <Text size="sm">Outlet analyser: {t.analyser} at {t.time}</Text>
      <Text size="sm">Feed: {t.rotameter}</Text>
      <Text size="sm">Bed loaded: {t.loaded}</Text>
    </div>
  );
}

export default function GlassBed3D(p: GlassBed3DProps) {
  const [seen, setSeen] = useState<ViewMode>("real");
  const handle = useRef<GlassLabHandle<BedState> | null>(null);
  const build = useMemo(() => makeBuildBed(p.run), [p.run]);
  const room = useMemo(() => bedRoom(), []);
  const camera = useMemo(() => bedCamera("whole"), []);
  const state = useMemo(() => stateFromRun(p.run, p.cursor_s), [p.run, p.cursor_s]);
  const drawing = bedDrawing(p.run.packing, TIERS[p.tier ?? "high"].packingInstances);
  const { width } = useViewportSize();
  const narrow = width > 0 && width < NARROW_PX;
  const dp = instrumentTexts(state).dP;
  const go = (v: "whole" | "bed") => { const c = bedCamera(v); handle.current?.flyTo({ position: c.position, target: c.target }); };
  const legend = (
    <Paper p="xs" withBorder shadow="xs" style={{ maxWidth: narrow ? undefined : 260 }} data-testid="bed-card">
      <Text size="xs" fw={600}>Differential pressure {dp}</Text>
      <Text size="xs" c="dimmed">{DP_NOTE}</Text>
      {packingNotes(p.run.packing, drawing).map((n) => <Text size="xs" key={n}>{n}</Text>)}
      <Text size="xs" c="dimmed">Illustrative, drawn for the eye: the colour and surface of the adsorbent, the arrangement of the particles, the height of the float in the rotameter, the tubing and the room.</Text>
    </Paper>
  );
  const view = (
    <GlassLabView
      build={build} state={state} room={room} camera={camera} light={BED_LIGHT}
      grips={p.grips} fallback={p.fallback ?? <InstrumentTable run={p.run} cursor_s={p.cursor_s} />}
      height={p.height ?? 560} mode="real" tier={p.tier} frozenTime={p.frozenTime}
      legend={narrow ? undefined : legend} handleRef={handle}
      toolbarExtra={<>
        <Button size="compact-xs" variant="default" onClick={() => go("whole")}>Whole apparatus</Button>
        <Button size="compact-xs" variant="default" onClick={() => go("bed")}>The bed</Button>
      </>}
      onMode={setSeen}
      banner={<>
        <Text size="xs" c="dimmed">{BANNER}</Text>
        <Text size="xs" c="dimmed">{REAL_GLASS_NOTE}</Text>
        {seen !== "real" && <Text size="xs" c="dimmed">{NOT_YET_NOTE}</Text>}
        <Text size="xs" c="dimmed">The wheel scrolls the page; Ctrl + wheel zooms the view and a drag turns it (on a phone: two fingers).</Text>
      </>}
    />
  );
  return narrow ? <div>{view}<div style={{ marginTop: 6 }}>{legend}</div></div> : view;
}

export interface PairBed3DProps {
  a: GlassBedRun;
  b: GlassBedRun;
  /** the ONE clock of both columns, s */
  cursor_s: number;
  height?: number;
  tier?: TierName;
  frozenTime?: number;
}

/** Two columns in one scene, one clock: the comparison of two packings (C705 A3). */
export function PairBed3D(p: PairBed3DProps) {
  const build = useMemo(() => makeBuildPair(p.a, p.b), [p.a, p.b]);
  const room = useMemo(() => bedRoom(), []);
  const { width } = useViewportSize();
  const narrow = width > 0 && width < NARROW_PX;
  const h = pairHeight(width - 32, narrow);
  const camera = useMemo(() => pairCamera(narrow, narrow ? (Math.max(1, width - 32)) / h : 1.67), [narrow, width, h]);
  const state = useMemo(() => pairStateFromRuns(p.a, p.b, p.cursor_s), [p.a, p.b, p.cursor_s]);
  return (
    <GlassLabView
      build={build} state={state} room={room} camera={camera} light={PAIR_LIGHT}
      fallback={<div><Text size="sm" fw={600}>Bed A</Text><InstrumentTable run={p.a} cursor_s={p.cursor_s} />
        <Text size="sm" fw={600} mt={6}>Bed B</Text><InstrumentTable run={p.b} cursor_s={p.cursor_s} /></div>}
      height={narrow ? h : p.height ?? 520} mode="real" tier={p.tier} frozenTime={p.frozenTime}
      banner={<>
        <Text size="xs" c="dimmed">{BANNER}</Text>
        <Text size="xs" c="dimmed">Both columns are read at the same instant of the one clock.  {REAL_GLASS_NOTE}</Text>
      </>}
    />
  );
}
