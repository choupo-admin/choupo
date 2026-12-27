// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  GlassBed3D (C705 A2, A4): the laboratory glass adsorption column on the
 *  glass lab kit, in its three modes.  Real glass: the scene of buildBed.ts, the
 *  standing banner, the note that the bed does not change color and the legend
 *  of what is drawn for the eye.  Augmented: the same scene, painted from the
 *  engine's profile.  Schematic: the flat drawing of BedSchematic.tsx in its
 *  place.  The last two carry the reading of the bed (BedReading.tsx) under the
 *  picture.  The fallback (no WebGL2) is the instruments as a table and the
 *  schematic, from the same model.  The cursor is the page's (A3).
 */
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Paper, Text } from "@mantine/core";
import { useViewportSize } from "@mantine/hooks";
import type { GripSet } from "../../glassLab/grips.js";
import { runEnd_s, type GlassBedRun } from "../../../case/glassBed.js";
import type { GlassLabHandle } from "../../glassLab/mountGlassLab.js";
import { GlassLabView } from "../../glassLab/GlassLabView.js";
import type { ViewMode } from "../../glassLab/modes.js";
import { TIERS, type TierName } from "../../glassLab/quality.js";
import { BED_LIGHT, bedCamera, bedRoom, makeBuildBed, makeBuildPair } from "./buildBed.js";
import {
  AUGMENTED_NOTE, BANNER, DP_NOTE, NARROW_PX, NO_PROFILE_NOTE, PAIR_LIGHT, REAL_GLASS_NOTE, SCHEMATIC_NOTE, bedDrawing, instrumentTexts, packingNotes, pairCamera,
  pairHeight, pairStateFromRuns, stateFromRun, zOfY, type BedState,
} from "./sceneParams.js";
import { BedSchematic } from "./BedSchematic.js";
import { BedReading } from "./BedReading.js";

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
  mode?: ViewMode;
}

/** The line under the banner that says what the mode shows. */
export function modeNote(mode: ViewMode, runs: readonly GlassBedRun[]): string {
  if (mode === "real") return REAL_GLASS_NOTE;
  if (runs.every((r) => r.profileStatus === "absent")) return NO_PROFILE_NOTE;
  const n = Math.max(...runs.map((r) => r.profiles.length));
  return `${mode === "augmented" ? AUGMENTED_NOTE : SCHEMATIC_NOTE}  The engine kept the profile along the bed at ${n} instants; between two of them the page draws the straight line.`;
}

/** A click on the bed, on its core or on the glass around it reads the height that was hit. */
const pickHeight = (set: (z: number) => void) => (id: string, at: { y: number }): void => { if (/(^|:)bed$/.test(id)) set(zOfY(at.y)); };

/** The instruments as text: the fallback, and what a screen reader gets. */
export function InstrumentTable({ run, cursor_s }: { run: GlassBedRun; cursor_s?: number }) {
  const t = instrumentTexts(stateFromRun(run, cursor_s));
  return (
    <div data-testid="instrument-table">
      <Text size="sm">Differential pressure: {t.dP} ({t.dPNote})</Text>
      <Text size="sm">Pressure at the inlet cell: {t.pIn}; at the outlet: {t.pOut}</Text>
      <Text size="sm">Outlet analyzer: {t.analyser} at {t.time}</Text>
      <Text size="sm">Feed: {t.rotameter}</Text>
      <Text size="sm">Bed loaded: {t.loaded}</Text>
    </div>
  );
}

export default function GlassBed3D(p: GlassBed3DProps) {
  const [seen, setSeen] = useState<ViewMode>(p.mode ?? "real");
  const [zPick, setZPick] = useState<number | null>(null);
  const onPick = useMemo(() => pickHeight(setZPick), []);
  const handle = useRef<GlassLabHandle<BedState> | null>(null);
  const build = useMemo(() => makeBuildBed(p.run), [p.run]);
  const room = useMemo(() => bedRoom(), []);
  const camera = useMemo(() => bedCamera("whole"), []);
  const cursor = p.cursor_s ?? runEnd_s(p.run);
  const state = useMemo(() => stateFromRun(p.run, cursor, zPick), [p.run, cursor, zPick]);
  const drawing = bedDrawing(p.run.packing, TIERS[p.tier ?? "high"].packingInstances);
  const { width } = useViewportSize();
  const narrow = width > 0 && width < NARROW_PX;
  const dp = instrumentTexts(state).dP;
  const go = (v: "whole" | "bed") => { const c = bedCamera(v); handle.current?.flyTo({ position: c.position, target: c.target }); };
  const legend = (
    <Paper p="xs" withBorder shadow="xs" style={{ maxWidth: narrow || seen !== "real" ? undefined : 260 }} data-testid="bed-card">
      <Text size="xs" fw={600}>Differential pressure {dp}</Text>
      <Text size="xs" c="dimmed">{DP_NOTE}</Text>
      {packingNotes(p.run.packing, drawing).map((n) => <Text size="xs" key={n}>{n}</Text>)}
      <Text size="xs" c="dimmed">Illustrative, drawn for the eye: the {seen === "real" ? "color and surface" : "surface"} of the adsorbent, the arrangement of the particles, the height of the float in the rotameter, the tubing and the room.</Text>
    </Paper>
  );
  const drawing2d = <BedSchematic run={p.run} cursor_s={cursor} zPick={zPick} onPick={setZPick} />;
  const reading = <BedReading beds={[{ run: p.run }]} cursor_s={cursor} zPick={zPick} onPick={setZPick} />;
  const view = (
    <GlassLabView
      build={build} state={state} room={room} camera={camera} light={BED_LIGHT}
      grips={p.grips} drawing={drawing2d} onPick={onPick}
      fallback={p.fallback ?? <><InstrumentTable run={p.run} cursor_s={cursor} />{drawing2d}{reading}</>}
      height={p.height ?? 560} mode={p.mode ?? "real"} tier={p.tier} frozenTime={p.frozenTime}
      legend={narrow || seen !== "real" ? undefined : legend} handleRef={handle}
      toolbarExtra={seen !== "schematic" && <>
        <Button size="compact-xs" variant="default" onClick={() => go("whole")}>Whole apparatus</Button>
        <Button size="compact-xs" variant="default" onClick={() => go("bed")}>The bed</Button>
      </>}
      onMode={setSeen}
      banner={<>
        <Text size="xs" c="dimmed">{BANNER}</Text>
        <Text size="xs" c="dimmed" data-testid="mode-note">{modeNote(seen, [p.run])}</Text>
        {seen !== "schematic" && <Text size="xs" c="dimmed">The wheel scrolls the page; Ctrl + wheel zooms the view and a drag turns it (on a phone: two fingers).</Text>}
      </>}
    />
  );
  return (
    <div>
      {view}
      {seen !== "real" && p.run.profileStatus === "engine" && reading}
      {(seen === "augmented" || (narrow && seen === "real")) && <div style={{ marginTop: 6 }}>{legend}</div>}
    </div>
  );
}

export interface PairBed3DProps {
  a: GlassBedRun;
  b: GlassBedRun;
  /** the ONE clock of both columns, s */
  cursor_s: number;
  height?: number;
  tier?: TierName;
  frozenTime?: number;
  mode?: ViewMode;
}

/** Two columns in one scene, one clock: the comparison of two packings (C705 A3). */
export function PairBed3D(p: PairBed3DProps) {
  const build = useMemo(() => makeBuildPair(p.a, p.b), [p.a, p.b]);
  const [seen, setSeen] = useState<ViewMode>(p.mode ?? "real");
  const [zPick, setZPick] = useState<number | null>(null);
  const onPick = useMemo(() => pickHeight(setZPick), []);
  const room = useMemo(() => bedRoom(), []);
  const { width } = useViewportSize();
  const narrow = width > 0 && width < NARROW_PX;
  const h = pairHeight(width - 32, narrow);
  const camera = useMemo(() => pairCamera(narrow, narrow ? (Math.max(1, width - 32)) / h : 1.67), [narrow, width, h]);
  const state = useMemo(() => pairStateFromRuns(p.a, p.b, p.cursor_s, zPick), [p.a, p.b, p.cursor_s, zPick]);
  const beds = [{ label: `A: ${p.a.packing.label}`, run: p.a }, { label: `B: ${p.b.packing.label}`, run: p.b }];
  const drawing = (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 330px), 1fr))", gap: 12 }} data-testid="pair-schematic">
      {beds.map((b) => <BedSchematic key={b.label} title={b.label} run={b.run} cursor_s={Math.min(p.cursor_s, runEnd_s(b.run))} zPick={zPick} onPick={setZPick} />)}
    </div>
  );
  const reading = <BedReading beds={beds} cursor_s={p.cursor_s} zPick={zPick} onPick={setZPick} />;
  return (
    <div>
    <GlassLabView
      build={build} state={state} room={room} camera={camera} light={PAIR_LIGHT}
      fallback={<div><Text size="sm" fw={600}>Bed A</Text><InstrumentTable run={p.a} cursor_s={p.cursor_s} />
        <Text size="sm" fw={600} mt={6}>Bed B</Text><InstrumentTable run={p.b} cursor_s={p.cursor_s} />{drawing}{reading}</div>}
      drawing={drawing} onPick={onPick} onMode={setSeen}
      height={narrow ? h : p.height ?? 520} mode={p.mode ?? "real"} tier={p.tier} frozenTime={p.frozenTime}
      banner={<>
        <Text size="xs" c="dimmed">{BANNER}</Text>
        <Text size="xs" c="dimmed">Both columns are read at the same instant of the one clock.</Text>
        <Text size="xs" c="dimmed" data-testid="mode-note">{modeNote(seen, [p.a, p.b])}</Text>
      </>}
    />
    {seen !== "real" && (p.a.profileStatus === "engine" || p.b.profileStatus === "engine") && reading}
    </div>
  );
}
