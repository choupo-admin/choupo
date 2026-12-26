// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  GlassLabView: the canvas, the toolbar (Real glass / Augmented / Schematic,
 *  Pause, snapshot), the WebGL2 probe and the fallback, reduced motion
 *  (C672 design 7 and 9).  It knows nothing of columns: the consumer passes
 *  `build`, a numeric `state` and a `fallback` node.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Group, SegmentedControl, Text } from "@mantine/core";
import { useReducedMotion } from "@mantine/hooks";
import { loadGlassLabModules } from "./modules.js";
import { mountGlassLab, type GlassLabHandle, type Kit, type KitScene } from "./mountGlassLab.js";
import { chooseView, FALLBACK_LINE, probeWebGL2 } from "./webglProbe.js";
import { MODE_LABEL, VIEW_MODES, type ViewMode } from "./modes.js";
import type { NumRecord } from "./tween.js";
import type { RoomOptions } from "./room.js";
import type { GripSet } from "./grips.js";
import type { TierName } from "./quality.js";
import { createLabSound, type LabSound, type VoiceName, type VoiceSet } from "./labSound.js";

export interface GlassLabViewProps<S extends NumRecord> {
  build(kit: Kit): KitScene<S>;
  state: S;
  room: RoomOptions;
  camera?: { position: [number, number, number]; target: [number, number, number]; fov: number; far?: number; minAspect?: number };
  light?: { position: [number, number, number]; target: [number, number, number]; extent: number };
  fallback: ReactNode;
  /** a flat drawing of the consumer's own, shown in place of the scene in the schematic view */
  drawing?: ReactNode;
  legend?: ReactNode;
  banner?: ReactNode;
  height?: number;
  mode?: ViewMode;
  tier?: TierName;
  frozenTime?: number;
  onPick?(id: string, at: { x: number; y: number; z: number }): void;
  /** the parts the reader operates; keep `specs` the same array while they are the same parts */
  grips?: GripSet;
  onMode?(mode: ViewMode): void;
  /** the mounted scene's handle, for the consumer's camera buttons */
  handleRef?: { current: GlassLabHandle<S> | null };
  /** extra buttons beside Pause / Snapshot */
  toolbarExtra?: ReactNode;
  /** when given, a Sound toggle appears (off by default); maps the numeric state to voices */
  soundMap?: (state: S) => Partial<Record<VoiceName, VoiceSet>>;
  /** the live sound (null until the reader turns it on), for one-off events such as a weight landing */
  soundRef?: { current: LabSound | null };
}

export function GlassLabView<S extends NumRecord>(p: GlassLabViewProps<S>) {
  const host = useRef<HTMLDivElement | null>(null);
  const api = useRef<GlassLabHandle<S> | null>(null);
  const reduceMotion = useReducedMotion();
  const [webgl2] = useState(() => probeWebGL2(() => document.createElement("canvas")));
  const [startError, setStartError] = useState(false);
  const [tooSlow, setTooSlow] = useState(false);
  const [mode, setMode] = useState<ViewMode>(p.mode ?? "augmented");
  const [paused, setPaused] = useState(false);
  const sound = useRef<LabSound | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const applySound = (st: S) => {
    const m = p.soundMap?.(st);
    if (!m || !sound.current) return;
    for (const k of Object.keys(m) as VoiceName[]) sound.current.voice(k).set(m[k]!);
  };
  const toggleSound = async () => {
    if (soundOn) { sound.current?.setMuted(true); setSoundOn(false); return; }
    sound.current ??= createLabSound();
    sound.current.setMuted(false);
    if (await sound.current.enable()) { setSoundOn(true); applySound(p.state); }
  };
  if (p.soundRef) p.soundRef.current = soundOn ? sound.current : null;
  useEffect(() => () => { sound.current?.dispose(); sound.current = null; if (p.soundRef) p.soundRef.current = null; }, []);
  const drawn = p.drawing !== undefined && mode === "schematic";
  const modeRef = useRef(mode); modeRef.current = mode;
  const reduceRef = useRef(reduceMotion); reduceRef.current = reduceMotion;
  const gripsRef = useRef(p.grips); gripsRef.current = p.grips;
  const givenGrips = (): GripSet | undefined => gripsRef.current && { ...gripsRef.current, onCommit: (id, v) => gripsRef.current?.onCommit(id, v) };
  const choice = chooseView({ webgl2, startError, tooSlowAccepted: tooSlow });

  useEffect(() => {
    if (choice !== "3d" || !host.current) return;
    let gone = false;
    loadGlassLabModules().then((modules) => {
      if (gone || !host.current) return;
      try {
        api.current = mountGlassLab<S>({
          modules, host: host.current, build: p.build, state: p.state, room: p.room, camera: p.camera, light: p.light,
          tier: p.tier, mode: modeRef.current, reducedMotion: reduceRef.current, frozenTime: p.frozenTime,
          grips: givenGrips(),
          onPick: p.onPick, onOfferFallback: () => setTooSlow(false),
        });
        if (p.handleRef) p.handleRef.current = api.current;
      } catch {
        setStartError(true);
      }
    }).catch(() => setStartError(true));
    return () => { gone = true; api.current?.dispose(); api.current = null; if (p.handleRef) p.handleRef.current = null; };
    // the scene is rebuilt only when its recipe changes; state and mode go through the handle
  }, [choice, p.build, p.room, p.camera, p.light, p.tier, p.frozenTime]);

  useEffect(() => { api.current?.setState(p.state); if (soundOn) applySound(p.state); }, [p.state, soundOn]);
  useEffect(() => { const g = givenGrips(); if (g) api.current?.setGrips(g); }, [p.grips?.values, p.grips?.specs]);
  useEffect(() => { api.current?.setMode(mode); }, [mode]);
  useEffect(() => { api.current?.setReducedMotion(!!reduceMotion); }, [reduceMotion]);
  useEffect(() => { api.current?.setPaused(paused || drawn); }, [paused, drawn]);

  if (choice === "fallback")
    return (
      <div>
        <Text size="sm" c="dimmed" mb={4}>{FALLBACK_LINE}</Text>
        {p.fallback}
      </div>
    );

  const snapshot = () => {
    const url = api.current?.snapshot();
    if (!url) return;
    const a = document.createElement("a");
    a.href = url; a.download = "glass-lab.png"; a.click();
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <Group gap="xs" wrap="wrap">
        <SegmentedControl size="xs" value={mode} data={VIEW_MODES.map((m) => ({ value: m, label: MODE_LABEL[m] }))}
          onChange={(v) => { const m = v as ViewMode; setMode(m); p.onMode?.(m); }} />
        <Button size="compact-xs" variant="default" onClick={() => setPaused((x) => !x)}>{paused ? "Play" : "Pause"}</Button>
        <Button size="compact-xs" variant="default" onClick={snapshot} title="Save the picture as a PNG for slides">Snapshot</Button>
        {p.soundMap && <Button size="compact-xs" variant={soundOn ? "filled" : "default"} onClick={() => void toggleSound()} title="Synthesized sound: rate and loudness follow the engine's flows; timbre is illustrative">{soundOn ? "Sound on" : "Sound off"}</Button>}
        {p.toolbarExtra}
      </Group>
      {p.banner}
      <div style={{ position: "relative" }}>
        <div ref={host} style={{ width: "100%", height: p.height ?? 520, background: "var(--mantine-color-body)", position: drawn ? "absolute" : "relative", visibility: drawn ? "hidden" : undefined }} />
        {drawn && <div data-scene-drawing="" style={{ position: "relative", overflowX: "auto", background: "var(--mantine-color-body)" }}>{p.drawing}</div>}
        {p.legend && <div style={{ position: "absolute", right: 8, top: 8 }}>{p.legend}</div>}
      </div>
    </div>
  );
}
