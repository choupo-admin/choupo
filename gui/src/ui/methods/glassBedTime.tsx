// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The clock of the glass adsorption column and the chart of two beds (C705 A3).
 *  The cursor runs over 0 to the end of the run; Play advances it at a DECLARED
 *  rate (PLAY_RATE model seconds per second of the reader's time).  Reduced
 *  motion: no play, a still at the cursor.  The scene state at a cursor is the
 *  engine's interpolation (case/glassBed.ts instantAt), never the page's.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Group, Slider, Text } from "@mantine/core";
import { chartMarks, fmtSeconds, type GlassBedRun } from "../../case/glassBed.js";
import { recorderCurve } from "./glassBed3d/sceneParams.js";

/** Model seconds per second of the reader's time: "1 s = 100 s". */
export const PLAY_RATE = 100;

/** One step of the clock: the cursor after `dt` real seconds, clamped to the end. */
export function advanceCursor(cursor: number, dt_s: number, end: number, rate: number = PLAY_RATE):
  { cursor: number; ended: boolean } {
  const next = Math.min(end, Math.max(0, cursor) + Math.max(0, dt_s) * rate);
  return { cursor: next, ended: next >= end };
}

/** Play is available unless the reader asked for reduced motion. */
export const playAllowed = (reducedMotion: boolean): boolean => !reducedMotion;

export interface Clock {
  cursor: number;
  playing: boolean;
  setCursor(t: number): void;
  toggle(): void;
}

/** The clock: the cursor is the end of the run (the A2 picture) until the reader touches it. */
export function useClock(end: number, reducedMotion: boolean): Clock {
  const [cur, setCur] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const curRef = useRef(0);
  const cursor = cur === null ? end : Math.min(cur, end);
  curRef.current = cursor;
  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now(), shown = last;
    const tick = (now: number) => {
      const r = advanceCursor(curRef.current, (now - last) / 1000, end);
      last = now; curRef.current = r.cursor;
      if (now - shown > 50 || r.ended) { shown = now; setCur(r.cursor); }
      if (r.ended) { setPlaying(false); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, end]);
  useEffect(() => { if (reducedMotion) setPlaying(false); }, [reducedMotion]);
  const toggle = useCallback(() => {
    if (!playAllowed(reducedMotion) || end <= 0) return;
    if (playing) { setPlaying(false); return; }
    if (curRef.current >= end) { curRef.current = 0; setCur(0); }
    setPlaying(true);
  }, [playing, reducedMotion, end]);
  return { cursor, playing, setCursor: (t) => { setPlaying(false); setCur(t); }, toggle };
}

/** Slider, Play / Pause and the declared rate. */
export function TimeBar({ clock, end, reducedMotion }: { clock: Clock; end: number; reducedMotion: boolean }): JSX.Element {
  return (
    <Group gap="sm" wrap="wrap" align="center" data-testid="time-bar">
      <Button size="compact-sm" variant="default" onClick={clock.toggle} disabled={reducedMotion || end <= 0}
        aria-label={clock.playing ? "Pause the cursor" : "Play the cursor"}>{clock.playing ? "Pause" : "Play"}</Button>
      <Slider style={{ flex: "1 1 160px", minWidth: 120 }} min={0} max={Math.max(end, 1)} step={5} value={clock.cursor}
        onChange={clock.setCursor} label={(v) => fmtSeconds(v)} aria-label="Time cursor" disabled={end <= 0} />
      <Text size="xs" style={{ whiteSpace: "nowrap" }} data-testid="cursor-reading">t = {fmtSeconds(clock.cursor)} of {fmtSeconds(end)}</Text>
      <Text size="xs" c="dimmed">1 s = {PLAY_RATE} s{reducedMotion ? "; reduced motion: a still picture, move the slider" : ""}</Text>
    </Group>
  );
}

/** Both breakthrough curves, c/c_in against t, drawn to the cursor, each with its 5 % mark from the one home. */
export function CompareChart({ a, b, labelA, labelB, cursor }: {
  a: GlassBedRun; b: GlassBedRun; labelA: string; labelB: string; cursor: number;
}): JSX.Element {
  const W = 620, H = 270, x0 = 48, x1 = 604, y0 = 232, y1 = 16;
  const end = Math.max(a.instants[a.instants.length - 1]!.t_s, b.instants[b.instants.length - 1]!.t_s);
  const X = (t: number) => x0 + (x1 - x0) * t / end;
  const Y = (c: number) => y0 + (y1 - y0) * Math.min(1, Math.max(0, c));
  const pts = (c: Array<[number, number]>) => c.map(([t, v]) => `${X(t).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
  const full = (r: GlassBedRun) => r.instants.map((i) => [i.t_s, i.cOverCin] as [number, number]);
  const t5 = (r: GlassBedRun) => chartMarks(r)[0]!.t_s;
  const series = [
    { run: a, label: labelA, stroke: "var(--mantine-color-blue-6)", dash: undefined as string | undefined },
    { run: b, label: labelB, stroke: "var(--mantine-color-orange-6)", dash: "6 3" },
  ];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" data-testid="compare-chart"
      aria-label={`Breakthrough curves of ${labelA} and ${labelB}`} data-t5-a={t5(a)} data-t5-b={t5(b)}>
      <rect x={x0} y={y1} width={x1 - x0} height={y0 - y1} fill="none" stroke="var(--mantine-color-gray-5)" />
      <line x1={x0} x2={x1} y1={Y(0.05)} y2={Y(0.05)} stroke="var(--mantine-color-gray-5)" strokeDasharray="2 3" />
      <text x={x0 - 4} y={Y(0.05) + 3} fontSize="10" textAnchor="end" fill="currentColor">5 %</text>
      <text x={x0 - 4} y={Y(1) + 3} fontSize="10" textAnchor="end" fill="currentColor">1</text>
      <text x={x0 - 4} y={Y(0) + 3} fontSize="10" textAnchor="end" fill="currentColor">0</text>
      <text x={x0} y={H - 6} fontSize="11" fill="currentColor">c / c_in against t, s (to {Math.round(end)})</text>
      {series.map((s) => (
        <g key={s.label}>
          <polyline points={pts(full(s.run))} fill="none" stroke={s.stroke} strokeOpacity={0.28} strokeWidth={1.5} strokeDasharray={s.dash} />
          <polyline points={pts(recorderCurve(s.run, cursor))} fill="none" stroke={s.stroke} strokeWidth={2.5} strokeDasharray={s.dash} />
          <line x1={X(t5(s.run))} x2={X(t5(s.run))} y1={Y(0)} y2={Y(1)} stroke={s.stroke} strokeDasharray="1 4" data-mark="t5" />
          <text x={X(t5(s.run)) + (s.run === b ? 3 : -3)} y={Y(1) + 12} fontSize="10" textAnchor={s.run === b ? "start" : "end"} fill={s.stroke}>{fmtSeconds(t5(s.run))}</text>
        </g>
      ))}
      <line x1={X(cursor)} x2={X(cursor)} y1={Y(0)} y2={Y(1)} stroke="currentColor" strokeWidth={1} data-testid="chart-cursor" />
      <g fontSize="11">
        {series.map((s, i) => (
          <g key={s.label} transform={`translate(${x0 + 8 + 200 * i},${y0 + 14})`}>
            <line x1={0} x2={22} y1={-3} y2={-3} stroke={s.stroke} strokeWidth={2.5} strokeDasharray={s.dash} />
            <text x={28} fill="currentColor">{s.label}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}
