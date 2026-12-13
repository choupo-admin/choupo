// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  GlassBed3D (C705 A2): the laboratory glass adsorption column, real mode, on
 *  the glass lab kit.  Mounts the scene of buildBed.ts with GlassLabView, the
 *  standing banner, the real-glass note and a legend of what is drawn for the
 *  eye.  The fallback (no WebGL2) is the same instruments as a table, from the
 *  same model.  The time cursor and the sound are slices A3 and A5.
 */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Paper, Text } from "@mantine/core";
import { useViewportSize } from "@mantine/hooks";
import type { GlassBedRun } from "../../../case/glassBed.js";
import type { GlassLabHandle } from "../../glassLab/mountGlassLab.js";
import { GlassLabView } from "../../glassLab/GlassLabView.js";
import type { ViewMode } from "../../glassLab/modes.js";
import { TIERS, type TierName } from "../../glassLab/quality.js";
import { BED_LIGHT, bedCamera, bedRoom, makeBuildBed } from "./buildBed.js";
import {
  BANNER, DP_NOTE, NARROW_PX, NOT_YET_NOTE, REAL_GLASS_NOTE, bedDrawing, instrumentTexts, packingNotes, stateFromRun, type BedState,
} from "./sceneParams.js";

export interface GlassBed3DProps {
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
    </div>
  );
}

export default function GlassBed3D(p: GlassBed3DProps) {
  const [seen, setSeen] = useState<ViewMode>("real");
  const handle = useRef<GlassLabHandle<BedState> | null>(null);
  const build = useMemo(() => makeBuildBed(p.run, p.cursor_s), [p.run, p.cursor_s]);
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
      <Text size="xs" c="dimmed">Grey in the picture: the colour of the adsorbent, the arrangement of the particles, the float of the rotameter.</Text>
    </Paper>
  );
  const view = (
    <GlassLabView
      build={build} state={state} room={room} camera={camera} light={BED_LIGHT}
      fallback={p.fallback ?? <InstrumentTable run={p.run} cursor_s={p.cursor_s} />}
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
