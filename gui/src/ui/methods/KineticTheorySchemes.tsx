/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  KineticTheorySchemes -- the five moving drawings of the chapter
  `kinetic-theory` (BACKLOG C1088).  Each one makes one point visible: a heading
  says what to watch, a button starts it, a large reading changes beside it, and
  a line compares the whole simulation with theory.

  HOW THEY MOVE.  A clock of requestAnimationFrame writes the attributes of SVG
  elements through refs; React renders a scheme when a control changes and never
  for a frame.  Positions are the recorder's (kineticTheoryReplay.ts); what this
  file adds is counting.  Nothing moves before the reader presses Play.  Where
  the system asks for less motion the drawing is a still that the bar moves.
\*---------------------------------------------------------------------------*/

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Box, Button, Group, SegmentedControl, Stack, Text, Title } from "@mantine/core";
import { useReducedMotion } from "@mantine/hooks";

import { playAllowed } from "./glassBedTime.js";
import { FLIGHTS, REC, SIM, T0, check, discPath, f, meanSpeed, measured, pm, share, theory, type PathKey } from "./kineticTheoryFacts.js";
import { LOADERS, crossings, countTo, decode, flights, layers, loadCollision, replay, wallHits, type Loop, type LoopName, type RawCollision } from "./kineticTheoryReplay.js";
import { COLD, DIM, HEAT, INK, PAPER, T, Thin, wide } from "./figureMarks.js";

/** The server draws the page once for the site and the tests; layout effects run only in a browser. */
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
const DISC = "var(--mantine-color-gray-5)", MARK = "var(--mantine-color-orange-6)", LINE = "var(--mantine-color-blue-6)", GOOD = "var(--mantine-color-teal-7)";
const NOT_ENGINE = "This is a recorded simulation of a model gas, not a result of the engine.";
const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);

// ---- the clock --------------------------------------------------------------------------------------------

interface Player { bar: JSX.Element }
/** `draw(t)` paints the instant t.  `rate` is recorded time per second of play.  `key` names the recording: a new one goes back to its still. */
function usePlayer(o: { id: string; key: string; end: number; still: number; rate: number; draw: (t: number) => void; ready: boolean }): Player {
  const still = !playAllowed(useReducedMotion() ?? false), [playing, setPlaying] = useState(false);
  const t = useRef(o.still), fresh = useRef(true), range = useRef<HTMLInputElement>(null), clock = useRef<HTMLSpanElement>(null), draw = useRef(o.draw), last = useRef(o);
  draw.current = o.draw; last.current = o;
  const paint = useCallback((v: number): void => {
    const c = last.current; t.current = v; draw.current(v);
    if (range.current) range.current.value = String(Math.round((1000 * v) / c.end));
    if (clock.current) clock.current.textContent = `${f(v / c.rate, 1)} of ${f(c.end / c.rate, 0)} s`;
  }, []);
  useBeforePaint(() => { fresh.current = true; setPlaying(false); paint(o.still); }, [o.key, o.ready, o.still, paint]);
  useBeforePaint(() => { paint(t.current); });
  useEffect(() => {
    if (!playing) return undefined;
    let id = 0, before = -1;
    const step = (now: number): void => {
      const c = last.current, dt = before < 0 ? 0 : Math.min(0.1, (now - before) / 1000); before = now;
      const next = Math.min(c.end, t.current + dt * c.rate); paint(next);
      if (next >= c.end) { fresh.current = true; setPlaying(false); } else id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [playing, paint]);
  const toggle = (): void => { if (!playing && fresh.current) { fresh.current = false; paint(0); } setPlaying(!playing); };
  return { bar: (
    <Group gap="sm" wrap="nowrap" align="center" data-player={o.id}>
      <Button size="md" w={118} px={8} style={{ flex: "none" }} color="teal" variant={playing ? "light" : "filled"} disabled={still || !o.ready} onClick={toggle} aria-label={playing ? "Pause the drawing" : "Play the drawing"}>
        {playing ? "\u275a\u275a Pause" : "\u25b6 Play"}</Button>
      <Box style={{ flex: 1, minWidth: 60 }}>
        <input ref={range} type="range" min={0} max={1000} defaultValue={0} aria-label="Time of the drawing" style={{ width: "100%", height: 28, accentColor: "var(--mantine-color-teal-6)" }}
          onChange={(ev) => { setPlaying(false); fresh.current = false; paint((Number(ev.currentTarget.value) * o.end) / 1000); }} />
        <Text size="xs" c="dimmed"><span ref={clock} />{still ? ". The system asks for less motion: the bar moves the drawing by hand." : ""}</Text>
      </Box>
    </Group>
  ) };
}

/** Texts that a frame changes: `text(key, value)` writes, `ref(key)` marks where. */
function useTexts(): { ref: (k: string) => (el: Element | null) => void; text: (k: string, v: string) => void } {
  const m = useRef(new Map<string, Element>()), refs = useRef(new Map<string, (el: Element | null) => void>());
  return useMemo(() => ({
    ref: (k) => { let r = refs.current.get(k); if (!r) { r = (el) => { if (el) m.current.set(k, el); else m.current.delete(k); }; refs.current.set(k, r); } return r; },
    text: (k, v) => { const el = m.current.get(k); if (el && el.textContent !== v) el.textContent = v; },
  }), []);
}

function useLoop(name: LoopName): Loop | null {
  const [got, set] = useState<{ name: LoopName; loop: Loop } | null>(null);
  useEffect(() => { let on = true; void LOADERS[name]().then((r) => { if (on) set({ name, loop: decode(r) }); }); return () => { on = false; }; }, [name]);
  return got?.name === name ? got.loop : null;
}

// ---- the frame of a scheme --------------------------------------------------------------------------------------

function Scheme({ id, watch, controls, player, children, readings, checks, caption }: {
  id: string; watch: string; controls: React.ReactNode; player: Player; children: React.ReactNode; readings: React.ReactNode; checks: string; caption: string;
}): JSX.Element {
  return (
    <Box data-figure={id} data-scheme={id} my={8} p="sm" style={{ border: "2px solid var(--mantine-color-teal-6)", borderRadius: 8 }}>
      <Stack gap={10}>
        <Title order={4} data-watch="">{watch}</Title>
        <Group gap="md" align="flex-end" data-controls="">{controls}</Group>
        {player.bar}
        <Box style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 290px), 1fr))", gap: 16, alignItems: "start" }}>{children}</Box>
        <Group align="flex-start" style={{ columnGap: 32, rowGap: 10 }} data-readings="">{readings}</Group>
        <Text size="sm" data-check=""><b>Check of the simulation:</b> {checks}</Text>
        <Text size="sm" c="dimmed" data-caption="">{caption}</Text>
      </Stack>
    </Box>
  );
}

function Choice({ label, value, onChange, data }: { label: string; value: string; onChange: (v: string) => void; data: { value: string; label: string }[] }): JSX.Element {
  return <Box><Text size="sm" fw={600} mb={3}>{label}</Text><SegmentedControl size="sm" value={value} onChange={onChange} data={data} aria-label={label} /></Box>;
}

function Reading({ label, r, value, unit }: { label: string; r?: (el: Element | null) => void; value?: string; unit?: string }): JSX.Element {
  return (
    <Box style={{ minWidth: 120 }}>
      <Text size="xs" c="dimmed">{label}</Text>
      <Text fw={700} style={{ fontSize: 24, lineHeight: 1.2, fontVariantNumeric: "tabular-nums" }}><span ref={r}>{value}</span>{unit !== undefined && <Text span size="sm" fw={400}> {unit}</Text>}</Text>
    </Box>
  );
}

const Loading = (): JSX.Element => <Text size="sm" c="dimmed">The recording is loading.</Text>;

// ---- the discs --------------------------------------------------------------------------------------------------------

/** A view of a box: `s` pixels of the drawing for one diameter, the origin at the lower left corner. */
interface View { x0: number; y0: number; s: number }
const X = (v: View, x: number): number => v.x0 + v.s * x, Y = (v: View, y: number): number => v.y0 - v.s * y;

/** Draws N discs and, behind each, a line as long as its velocity (`tail` in units of recorded time). */
function useDiscs(loop: Loop | null, view: View, tail: number) {
  const nodes = useRef<(SVGCircleElement | null)[]>([]), lines = useRef<SVGPathElement>(null);
  const eye = useMemo(() => (loop ? { at: replay(loop), out: new Float64Array(4 * loop.N) } : null), [loop]);
  const move = (t: number): Float64Array | null => {
    if (!loop || !eye) return null;
    const p = eye.at(t, eye.out); let d = "";
    for (let i = 0; i < loop.N; i++) {
      const x = X(view, p[4 * i]!), y = Y(view, p[4 * i + 1]!), c = nodes.current[i];
      if (c) { c.setAttribute("cx", x.toFixed(2)); c.setAttribute("cy", y.toFixed(2)); }
      if (tail > 0) d += `M${x.toFixed(1)} ${y.toFixed(1)}l${(-p[4 * i + 2]! * tail * view.s).toFixed(1)} ${(p[4 * i + 3]! * tail * view.s).toFixed(1)}`;
    }
    if (lines.current) lines.current.setAttribute("d", d);
    return p;
  };
  const node = (style: (i: number) => { fill: string; stroke: string; w?: number }): JSX.Element | null => (loop ? (
    <g>
      <path ref={lines} fill="none" stroke={DIM} strokeWidth={1.2} strokeOpacity={0.65} />
      {Array.from({ length: loop.N }, (_, i) => { const q = style(i); return <circle key={i} ref={(el) => { nodes.current[i] = el; }} r={view.s / 2} fill={q.fill} stroke={q.stroke} strokeWidth={q.w ?? 0.8} />; })}
    </g>
  ) : null);
  return { move, node };
}
const plain = (): { fill: string; stroke: string } => ({ fill: DISC, stroke: INK });

// ---- scheme 1: impacts on a fixed wall -------------------------------------------------------------------------------------

const WALL: View = { x0: 8, y0: 306, s: 5.8 }, TEMP: Readonly<Record<string, number>> = { "1": 1, "2": 2, "4": 4 };
const DIAL = { cx: 160, cy: 118, r: 92, max: 5 }, TRACE = { x0: 34, x1: 312, y0: 282, y1: 168 };
const turn = (v: number): number => Math.PI * (1 - Math.min(1, Math.max(0, v / DIAL.max)));
const needle = (v: number, r: number): string => `${(DIAL.cx + r * Math.cos(turn(v))).toFixed(1)},${(DIAL.cy - r * Math.sin(turn(v))).toFixed(1)}`;

/** The gauge reads multiples of the force that 100 discs give at the first temperature. */
export function WallScheme(): JSX.Element {
  const [n, setN] = useState("100"), [temp, setTemp] = useState("1"), name: LoopName = n === "100" ? "impactsN100" : "impactsN50", loop = useLoop(name);
  const tau = TEMP[temp]!, unit = SIM.impacts["100"].force[0]!, settled = (tau * SIM.impacts[n as "50" | "100"].force[0]!) / unit;
  const hits = useMemo(() => (loop ? wallHits(loop) : []), [loop]), sums = useMemo(() => { let s = 0; return hits.map((h) => (s += h.J)); }, [hits]);
  const discs = useDiscs(loop, WALL, 1.1), flash = useRef<(SVGPathElement | null)[]>([]), hand = useRef<SVGLineElement>(null), trace = useRef<SVGPathElement>(null), { ref, text } = useTexts();
  const end = loop?.end ?? 250, ty = (v: number): number => TRACE.y0 - ((TRACE.y0 - TRACE.y1) * v) / DIAL.max, tx = (t: number): number => TRACE.x0 + ((TRACE.x1 - TRACE.x0) * t) / end;
  const mean = (t: number): number => { const k = countTo(hits, t); return k > 0 ? (tau * sums[k - 1]!) / Math.max(t, 4) / unit : 0; };
  const draw = (t: number): void => {
    if (!discs.move(t)) return;
    const k = countTo(hits, t), m = mean(t);
    for (let j = 0; j < 6; j++) {
      const h = hits[k - 1 - j], el = flash.current[j]; if (!el) continue;
      const age = h ? (t - h.t) / 3 : 2;
      if (!h || age > 1) { el.setAttribute("opacity", "0"); continue; }
      const L = 7 + 5 * h.J, x = X(WALL, loop!.Lx) + 3, y = Y(WALL, h.y);
      el.setAttribute("d", `M${x} ${y.toFixed(1)}h${L.toFixed(1)}M${x} ${y.toFixed(1)}l${(0.75 * L).toFixed(1)} ${(-0.6 * L).toFixed(1)}M${x} ${y.toFixed(1)}l${(0.75 * L).toFixed(1)} ${(0.6 * L).toFixed(1)}`);
      el.setAttribute("opacity", String(1 - age));
    }
    if (hand.current) { const [x, y] = needle(m, DIAL.r - 14).split(","); hand.current.setAttribute("x2", x!); hand.current.setAttribute("y2", y!); }
    let d = ""; for (let i = 1, steps = Math.floor((t / end) * 240); i <= steps; i++) d += `${d ? "L" : "M"}${tx((i * end) / 240).toFixed(1)} ${Math.max(TRACE.y1 - 4, ty(mean((i * end) / 240))).toFixed(1)}`;
    trace.current?.setAttribute("d", d);
    text("mean", f(m, 2)); text("hits", String(k)); text("dial", f(m, 2));
  };
  const player = usePlayer({ id: "wall", key: name, end, still: loop?.raw.still.t ?? 180, rate: 10 * Math.sqrt(tau), draw, ready: loop !== null });
  const rate = SIM.impacts[n as "50" | "100"].hitsPerTime[0]! / SIM.impacts["100"].hitsPerTime[0]!;
  return (
    <Scheme id="scheme-wall" watch="Watch the needle: it jumps with the first impacts, then settles." player={player}
      controls={<><Choice label="Molecules in the box" value={n} onChange={setN} data={[{ value: "50", label: "50" }, { value: "100", label: "100" }]} />
        <Choice label="Absolute temperature" value={temp} onChange={setTemp} data={[{ value: "1", label: "\u00d7 1" }, { value: "2", label: "\u00d7 2" }, { value: "4", label: "\u00d7 4" }]} /></>}
      readings={<><Reading label="impacts so far" r={ref("hits")} /><Reading label="pressure on the gauge now" r={ref("mean")} /><Reading label="settles at" value={f(settled, 2)} />
        <Reading label="impacts per second" value={`\u00d7 ${f(rate * Math.sqrt(tau), 2)}`} /><Reading label="impulse of each impact" value={`\u00d7 ${f(Math.sqrt(tau), 2)}`} /></>}
      checks={`the force on the wall is ${measured("wallForce100")} times what molecules without size would give, and theory with their size gives ${theory("wallForce100", 4)}.  For half the molecules the factor is ${measured("wallForce50")} (theory ${theory("wallForce50", 4)}).  The number after \u00b1 says how much the result changes in another run of the same length.`}
      caption={`${cap(SIM.models["1"])}.  The right wall is fixed and carries a gauge.  Each burst is one impact, longer for a harder one, and the line behind a disc is its velocity.  The gauge reads 1 for 100 discs at the first temperature.  ${NOT_ENGINE}`}>
      {loop ? <svg viewBox="0 0 340 314" style={wide(460)} role="img" aria-label="Discs in a box striking the right wall">
        <rect x={WALL.x0} y={Y(WALL, loop.Ly)} width={WALL.s * loop.Lx} height={WALL.s * loop.Ly} fill="none" stroke={INK} strokeWidth={1.2} />
        {discs.node(plain)}
        <rect x={X(WALL, loop.Lx)} y={Y(WALL, loop.Ly)} width={5} height={WALL.s * loop.Ly} fill={LINE} />
        {[0, 1, 2, 3, 4, 5].map((j) => <path key={j} ref={(el) => { flash.current[j] = el; }} fill="none" stroke={HEAT} strokeWidth={2.4} strokeLinecap="round" opacity={0} />)}
      </svg> : <Loading />}
      <svg viewBox="0 0 340 314" style={wide(460)} role="img" aria-label="A gauge with a needle and, below it, the mean pressure against time">
        <path d={`M${DIAL.cx - DIAL.r} ${DIAL.cy}A${DIAL.r} ${DIAL.r} 0 0 1 ${DIAL.cx + DIAL.r} ${DIAL.cy}`} fill="none" stroke={INK} strokeWidth={2} />
        {[0, 1, 2, 3, 4, 5].map((v) => { const [x, y] = needle(v, DIAL.r + 12).split(",").map(Number), [a, b] = needle(v, DIAL.r).split(","), [c, d] = needle(v, DIAL.r - 8).split(","); return <g key={v}><line x1={a} y1={b} x2={c} y2={d} stroke={INK} /><T x={x!} y={y! + 4} size={13}>{v}</T></g>; })}
        <polygon points={`${needle(settled, DIAL.r - 1)} ${needle(settled + 0.09, DIAL.r - 15)} ${needle(settled - 0.09, DIAL.r - 15)}`} fill={GOOD} data-settled={settled} />
        <line ref={hand} x1={DIAL.cx} y1={DIAL.cy} x2={DIAL.cx} y2={DIAL.cy - 70} stroke={HEAT} strokeWidth={4} strokeLinecap="round" /><circle cx={DIAL.cx} cy={DIAL.cy} r={7} fill={INK} />
        <T x={DIAL.cx} y={DIAL.cy + 22} size={12} fill={DIM}>pressure (mean since the start)</T>
        {[0, 1, 2, 3, 4, 5].map((v) => <g key={v}><line x1={TRACE.x0} x2={TRACE.x1} y1={ty(v)} y2={ty(v)} stroke={DIM} strokeOpacity={v ? 0.22 : 1} /><T x={TRACE.x0 - 8} y={ty(v) + 4} anchor="end">{v}</T></g>)}
        <line x1={TRACE.x0} x2={TRACE.x1} y1={ty(settled)} y2={ty(settled)} stroke={GOOD} strokeWidth={2} strokeDasharray="7 4" /><T x={TRACE.x1} y={ty(settled) - 7} anchor="end" size={12} fill={GOOD} bold>settles here</T>
        <path ref={trace} fill="none" stroke={HEAT} strokeWidth={2.4} strokeLinejoin="round" />
        <T x={TRACE.x1} y={TRACE.y0 + 18} anchor="end" size={12} fill={DIM}>time</T>
      </svg>
    </Scheme>
  );
}

// ---- scheme 2: the speeds ------------------------------------------------------------------------------------------------------

/** The unit of speed of the recording, read as a gas at 300 K. */
const speedUnit = (M: number): number => meanSpeed(T0, M) / Math.sqrt(8 / Math.PI);
type SpeedGroup = Omit<(typeof SIM.speeds.twoMasses.groups)[number], "frameKineticEnergy"> & { frameKineticEnergy?: number[] };
interface SpeedSet { name: string; M: number; group: SpeedGroup; color: string }
const EQUAL: readonly SpeedSet[] = [{ name: "nitrogen", M: REC.N2.M, group: SIM.speeds.equal.groups[0]!, color: LINE }];
const PAIR: readonly SpeedSet[] = [{ name: "light: helium", M: REC.He.M, group: SIM.speeds.twoMasses.groups[0]!, color: MARK }, { name: "heavy: ten times the mass, like argon", M: REC.He.M, group: SIM.speeds.twoMasses.groups[1]!, color: LINE }];

function SpeedChart({ set, reg, span, tall }: { set: SpeedSet; reg: (i: number, el: SVGRectElement | null) => void; span: number; tall: number }): JSX.Element {
  const { group: q } = set, top = 26, base = tall - 34, x0 = 40, x1 = 352, u = speedUnit(set.M), sx = (v: number): number => x0 + ((x1 - x0) * v) / span, w = q.binWidth * u, y = (sh: number): number => base - ((base - top) * sh) / 0.3;
  const curve = q.maxwell.slice(0, 15).map((m, i) => `${i ? "L" : "M"}${sx((i + 0.5) * w).toFixed(1)} ${y(m).toFixed(1)}`).join(""), mean = q.meanSpeed[0]! * u, step = span > 2000 ? 1000 : 200;
  return (
    <svg viewBox={`0 0 376 ${tall}`} style={wide(580)} role="img" aria-label={`Number of molecules in each range of speed, ${set.name}`}>
      {[0, 0.1, 0.2, 0.3].map((v) => <g key={v}><line x1={x0} x2={x1} y1={y(v)} y2={y(v)} stroke={DIM} strokeOpacity={v ? 0.22 : 1} /><T x={x0 - 5} y={y(v) + 4} anchor="end" size={12}>{f(100 * v, 0)} %</T></g>)}
      {q.long.map((_, i) => <rect key={i} ref={(el) => reg(i, el)} x={sx(i * w) + 0.7} width={sx(w) - x0 - 1.4} y={base} height={0} fill={set.color} fillOpacity={0.75} data-base={base} data-top={top} />)}
      <path d={curve} fill="none" stroke={INK} strokeWidth={2.4} strokeDasharray="6 4" />
      <line x1={sx(mean)} x2={sx(mean)} y1={top - 4} y2={base} stroke={GOOD} strokeWidth={2} /><T x={sx(mean) + 6} y={top + 6} anchor="start" size={12.5} fill={GOOD} bold>mean {f(mean, 0)} m/s</T>
      {Array.from({ length: Math.floor(span / step) + 1 }, (_, i) => i * step).map((v) => <g key={v}><line x1={sx(v)} x2={sx(v)} y1={base} y2={base + 5} stroke={INK} /><T x={sx(v)} y={base + 18} size={12}>{v}</T></g>)}
      <T x={x1} y={base + 31} anchor="end" size={12} fill={DIM}>speed, m/s</T><T x={x0} y={14} anchor="start" size={13} bold>{set.name}</T>
    </svg>
  );
}

export function SpeedScheme(): JSX.Element {
  const [mode, setMode] = useState("equal"), sets = mode === "equal" ? EQUAL : PAIR, S = mode === "equal" ? SIM.speeds.equal : SIM.speeds.twoMasses, step = S.stepInCollisionsPerMolecule, frames = sets[0]!.group.frames.length - 1;
  const bars = useRef<(SVGRectElement | null)[][]>([[], []]), { ref, text } = useTexts(), reg = useMemo(() => [0, 1].map((k) => (i: number, el: SVGRectElement | null): void => { bars.current[k]![i] = el; }), []);
  const draw = (t: number): void => {
    const k = Math.min(frames - 1, Math.floor(t / step)), w = Math.min(1, t / step - k); let tallest = 0;
    sets.forEach((s, j) => s.group.long.forEach((_, i) => {
      const a = s.group.frames[k]![i]!, b = s.group.frames[k + 1]![i]!, sh = (a + (b - a) * w) / s.group.n, el = bars.current[j]![i]; tallest = Math.max(tallest, sh);
      if (!el) return; const base = Number(el.dataset.base), top = Number(el.dataset.top), h = Math.min(1, sh / 0.3) * (base - top);
      el.setAttribute("height", h.toFixed(1)); el.setAttribute("y", (base - h).toFixed(1));
    }));
    text("hits", f(t, 1)); text("tallest", f(100 * tallest, 0));
    const [light, heavy] = sets.map((s) => { const E = s.group.frameKineticEnergy; return E ? E[k]! + (E[k + 1]! - E[k]!) * w : 0; }); if (light && heavy) text("share", f(heavy / light, 2));
  };
  const player = usePlayer({ id: "speeds", key: mode, end: frames * step, still: 0.6 * frames * step, rate: (frames * step) / 12, draw, ready: true });
  const q = sets.map((s) => ({ s, u: speedUnit(s.M) }));
  return (
    <Scheme id="scheme-speeds" watch={mode === "equal" ? "Watch the single bar: all molecules start at one speed, and collisions spread it into a curve." : "Watch two gases in one box: the light one ends fast and the heavy one slow."} player={player}
      controls={<Choice label="The gas in the box" value={mode} onChange={setMode} data={[{ value: "equal", label: "one gas" }, { value: "pair", label: "light and heavy" }]} />}
      readings={<><Reading label="collisions of each molecule so far" r={ref("hits")} /><Reading label="molecules in the tallest bar" r={ref("tallest")} unit="%" />
        {q.map(({ s, u }) => <Reading key={s.name} label={`mean speed in the run, ${s.name.split(":")[0]!}`} value={f(s.group.meanSpeed[0]! * u, 0)} unit="m/s" />)}
        {mode === "pair" && <Reading label="kinetic energy now, heavy over light" r={ref("share")} />}</>}
      checks={mode === "equal" ? `the mean speed over the whole run, read as nitrogen, is ${pm(check("meanSpeed").value * speedUnit(REC.N2.M), check("meanSpeed").se! * speedUnit(REC.N2.M))} m/s, and theory gives ${f(check("meanSpeed").theory! * speedUnit(REC.N2.M), 1)}.  No bar of the long average is further than ${f(100 * check("speedBins").value, 1)} % of the molecules from the curve.`
        : `the mean kinetic energy of the heavy molecules over that of the light ones is ${measured("energyShare")}, and theory gives 1.  No bar of the long average is further than ${f(100 * Math.max(check("lightBins").value, check("heavyBins").value), 1)} % from the curve.`}
      caption={`${cap(SIM.models["2"])}: 200 spheres${mode === "equal" ? "" : ", half of them ten times heavier"}.  A bar is the part of the molecules in one range of speed; a bar taller than the figure is cut at its top, and the last bar holds all the faster molecules.  The dashed curve is Maxwell's.  The speeds are read as ${mode === "equal" ? "nitrogen" : "helium, and a gas ten times heavier,"} at ${T0} K.  Between two counts the bars are drawn as gliding.  ${NOT_ENGINE}`}>
      <Stack gap={4}>{sets.map((s, j) => <SpeedChart key={mode + s.name} set={s} reg={reg[j]!} span={mode === "equal" ? 1200 : 3160} tall={mode === "equal" ? 280 : 200} />)}</Stack>
    </Scheme>
  );
}

// ---- scheme 3: one molecule and its flights ----------------------------------------------------------------------------------------

const PATHS: Readonly<Record<string, { loop: LoopName; key: PathKey; check: "pathLow" | "pathMid" | "pathHigh" }>> = {
  "1": { loop: "pathLow", key: "0.02", check: "pathLow" }, "2": { loop: "pathMid", key: "0.04", check: "pathMid" }, "4": { loop: "pathHigh", key: "0.08", check: "pathHigh" },
};
const TRAIL: View = { x0: 8, y0: 312, s: 6.25 }, HIST = { x0: 44, x1: 330, y0: 268, y1: 40, bins: 20, w: 2, top: 0.56 };

export function PathScheme(): JSX.Element {
  const [p, setP] = useState("1"), set = PATHS[p]!, loop = useLoop(set.loop), long = FLIGHTS[set.key].mean[0]!, marked = loop?.raw.marked ?? 0;
  const all = useMemo(() => (loop ? flights(loop) : []), [loop]), discs = useDiscs(loop, TRAIL, 0), trail = useRef<SVGPathElement>(null), dots = useRef<SVGPathElement>(null), ring = useRef<SVGCircleElement>(null), bars = useRef<(SVGRectElement | null)[]>([]), { ref, text } = useTexts();
  const hx = (s: number): number => HIST.x0 + ((HIST.x1 - HIST.x0) * s) / (HIST.bins * HIST.w), hy = (v: number): number => HIST.y0 - ((HIST.y0 - HIST.y1) * v) / HIST.top;
  const draw = (t: number): void => {
    const q = discs.move(t); if (!q || !loop) return;
    let d = "", c = "", met = 0; const L = loop, a = L.from[marked]!, b = L.from[marked + 1]!;
    for (let k = a; k < b && L.t[k]! <= t; k++) { const x = X(TRAIL, L.x[k]!), y = Y(TRAIL, L.y[k]!); d += `${d ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; if (L.ev[k] === "c") { met++; c += `M${(x - 3.5).toFixed(1)} ${(y - 3.5).toFixed(1)}l7 7m0 -7l-7 7`; } }
    const x = X(TRAIL, q[4 * marked]!), y = Y(TRAIL, q[4 * marked + 1]!); d += `L${x.toFixed(1)} ${y.toFixed(1)}`;
    trail.current?.setAttribute("d", d); dots.current?.setAttribute("d", c); ring.current?.setAttribute("cx", String(x)); ring.current?.setAttribute("cy", String(y));
    const n = countTo(all, t), h = new Array<number>(HIST.bins).fill(0); let s = 0;
    for (let k = 0; k < n; k++) { const v = all[k]!.s; s += v; const j = Math.floor(v / HIST.w); if (j < HIST.bins) h[j]!++; }
    h.forEach((v, j) => { const el = bars.current[j]; if (!el) return; const top = hy(n ? Math.min(HIST.top, v / n) : 0); el.setAttribute("y", top.toFixed(1)); el.setAttribute("height", (HIST.y0 - top).toFixed(1)); });
    text("met", String(met)); text("n", String(n)); text("mean", n ? f(s / n, 1) : "\u2013");
  };
  const player = usePlayer({ id: "path", key: set.loop, end: loop?.end ?? 200, still: loop?.raw.still.t ?? 160, rate: 6, draw, ready: loop !== null });
  return (
    <Scheme id="scheme-path" watch="Watch the marked molecule: it flies straight, hits another, turns, and flies again." player={player}
      controls={<Choice label="Pressure" value={p} onChange={setP} data={[{ value: "1", label: "\u00d7 1" }, { value: "2", label: "\u00d7 2" }, { value: "4", label: "\u00d7 4" }]} />}
      readings={<><Reading label="collisions of the marked molecule" r={ref("met")} /><Reading label="flights of all molecules" r={ref("n")} /><Reading label="mean flight so far" r={ref("mean")} unit="diameters" /><Reading label="mean of the long run" value={f(long, 1)} unit="diameters" /></>}
      checks={`the mean flight is ${measured(set.check)} diameters, and theory for this gas gives ${theory(set.check, 2)}.  From \u00d7 1 to \u00d7 2 the mean flight falls by a factor of ${measured("pathDouble")} (theory ${theory("pathDouble", 2)}).  In a very thin gas the factor is exactly 2.  Here the discs already fill a little of the box; the formula of a thin gas would give ${f(discPath(Number(set.key)), 1)} diameters here.`}
      caption={`${cap(SIM.models["3"])}.  A cross is a collision of the marked disc.  A flight ends at another molecule; a wall turns it and does not end it.  The bars count the finished flights of all the discs, and the dashed line is the exponential law with the mean of the long run.  A few flights longer than ${HIST.bins * HIST.w} diameters are off the figure.  ${NOT_ENGINE}`}>
      {loop ? <svg viewBox="0 0 320 320" style={wide(460)} role="img" aria-label="Discs in a box and the zigzag path of one marked disc">
        <rect x={TRAIL.x0} y={Y(TRAIL, loop.Ly)} width={TRAIL.s * loop.Lx} height={TRAIL.s * loop.Ly} fill="none" stroke={INK} strokeWidth={1.2} />
        <path ref={trail} fill="none" stroke={MARK} strokeWidth={2} strokeLinejoin="round" />
        {discs.node((i) => (i === marked ? { fill: MARK, stroke: INK, w: 1.4 } : { fill: DISC, stroke: INK }))}
        <path ref={dots} fill="none" stroke={INK} strokeWidth={1.8} /><circle ref={ring} r={8.5} fill="none" stroke={MARK} strokeWidth={2.4} />
      </svg> : <Loading />}
      <svg viewBox="0 0 340 320" style={wide(460)} role="img" aria-label="Histogram of the lengths of the flights">
        <T x={HIST.x0} y={18} anchor="start" size={13} bold>length of the finished flights</T>
        {[0, 0.1, 0.2, 0.3, 0.4, 0.5].map((v) => <g key={v}><line x1={HIST.x0} x2={HIST.x1} y1={hy(v)} y2={hy(v)} stroke={DIM} strokeOpacity={v ? 0.22 : 1} /><T x={HIST.x0 - 5} y={hy(v) + 4} anchor="end" size={12}>{f(100 * v, 0)} %</T></g>)}
        {Array.from({ length: HIST.bins }, (_, i) => <rect key={i} ref={(el) => { bars.current[i] = el; }} x={hx(i * HIST.w) + 0.7} width={hx(HIST.w) - HIST.x0 - 1.4} y={HIST.y0} height={0} fill={MARK} fillOpacity={0.7} />)}
        <path d={Array.from({ length: HIST.bins }, (_, i) => `${i ? "L" : "M"}${hx((i + 0.5) * HIST.w).toFixed(1)} ${hy(share(i * HIST.w, (i + 1) * HIST.w, long)).toFixed(1)}`).join("")} fill="none" stroke={INK} strokeWidth={2.4} strokeDasharray="6 4" />
        <line x1={hx(long)} x2={hx(long)} y1={HIST.y1} y2={HIST.y0} stroke={GOOD} strokeWidth={2} /><T x={hx(long) + 6} y={HIST.y1 + 10} anchor="start" size={12.5} fill={GOOD} bold>mean {f(long, 1)}</T>
        {[0, 10, 20, 30, 40].map((v) => <g key={v}><line x1={hx(v)} x2={hx(v)} y1={HIST.y0} y2={HIST.y0 + 5} stroke={INK} /><T x={hx(v)} y={HIST.y0 + 18} size={12}>{v}</T></g>)}
        <T x={HIST.x1} y={HIST.y0 + 35} anchor="end" size={12} fill={DIM}>length, in diameters</T>
      </svg>
    </Scheme>
  );
}

// ---- scheme 4: carriers across a line -----------------------------------------------------------------------------------------------------

type What = "identity" | "momentum" | "heat";
const SLAB: View = { x0: 8, y0: 254, s: 6.5 }, PROF = { x0: 24, x1: 318 };
interface Carry { watch: string; down: string; up: string; unit: string; scale: number; lo: number; hi: number; axis: string; left: string; right: string }
const CARRY: Readonly<Record<What, Carry>> = {
  identity: { watch: "Watch the dashed line: filled molecules cross down, hollow ones cross up, and the two halves mix.", down: "filled among those going down", up: "filled among those going up", unit: "%", scale: 100, lo: 0, hi: 1, axis: "part of the molecules that are filled", left: "all hollow", right: "all filled" },
  momentum: { watch: "Watch the dashed line: molecules from the fast side bring more speed down than the others bring up.", down: "speed along the plates brought down", up: "speed along the plates brought up", unit: "", scale: 1, lo: -0.5, hi: 0.5, axis: "mean speed of the gas along the plates", left: "to the left", right: "to the right" },
  heat: { watch: "Watch the dashed line: molecules from the hot side bring more energy down than the others bring up.", down: "energy brought down by each", up: "energy brought up by each", unit: "", scale: 1, lo: 0.7, hi: 1.3, axis: "temperature of the gas", left: "cold", right: "hot" },
};

export function CarryScheme(): JSX.Element {
  const [what, setWhat] = useState<What>("identity"), [dens, setDens] = useState("full"), half = what === "momentum" && dens === "half";
  const name: LoopName = what === "identity" ? "slabIdentity" : what === "heat" ? "slabHeat" : half ? "slabMomentumHalf" : "slabMomentum", loop = useLoop(name), c = CARRY[what], BINS = what === "identity" ? 6 : 10, kind = loop?.raw.kind;
  const cross = useMemo(() => (loop ? crossings(loop) : []), [loop]), sums = useMemo(() => { let nd = 0, nu = 0, d = 0, u = 0; return cross.map((q) => { if (q.up > 0) { nu++; u += q.c; } else { nd++; d += q.c; } return { nd, nu, d, u }; }); }, [cross]);
  const discs = useDiscs(loop, SLAB, what === "identity" ? 0 : 0.9), arrows = useRef<(SVGPathElement | null)[]>([]), prof = useRef<SVGPathElement>(null), dots = useRef<(SVGCircleElement | null)[]>([]), { ref, text } = useTexts();
  const Ly = loop?.Ly ?? 38.0784, px = (v: number): number => PROF.x0 + ((PROF.x1 - PROF.x0) * (v - c.lo)) / (c.hi - c.lo), py = (i: number): number => Y(SLAB, ((i + 0.5) * Ly) / BINS);
  const rows: readonly (readonly number[])[] | null = what === "momentum" ? SIM.profiles[half ? "slabMomentumHalf" : "slabMomentum"].velocity : what === "heat" ? SIM.profiles.slabHeat.temperature : null, times = SIM.profiles.slabHeat.time, whole = rows ? rows[rows.length - 1]! : null;
  const draw = (t: number): void => {
    const q = discs.move(t); if (!q || !loop) return;
    const k = countTo(cross, t);
    for (let j = 0; j < 16; j++) {
      const h = cross[k - 1 - j], el = arrows.current[j]; if (!el) continue;
      const age = h ? (t - h.t) / 4 : 2;
      if (!h || age > 1) { el.setAttribute("opacity", "0"); continue; }
      const x = X(SLAB, h.x), y = Y(SLAB, Ly / 2), s = h.up > 0 ? -1 : 1;
      el.setAttribute("d", `M${x.toFixed(1)} ${y - 13 * s}v${26 * s}m-4.5 ${-7 * s}l4.5 ${7 * s}l4.5 ${-7 * s}`); el.setAttribute("stroke", what === "identity" ? (h.c > 0 ? LINE : INK) : h.up > 0 ? COLD : HEAT); el.setAttribute("opacity", String(1 - 0.8 * age));
    }
    let v: number[];
    if (rows) {
      //  the recorded running mean, read between two recorded instants
      let j = 0; while (j < times.length - 2 && times[j + 1]! < t) j++;
      const w = Math.min(1, Math.max(0, (t - times[j]!) / (times[j + 1]! - times[j]!)));
      v = rows[j]!.map((a, i) => a + w * (rows[j + 1]![i]! - a));
    } else v = layers(loop, q, BINS).map((b) => (b.all ? b.one / b.all : 0.5));
    let d = ""; v.forEach((a, i) => { const x = px(Math.min(c.hi, Math.max(c.lo, a))), y = py(i); d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; dots.current[i]?.setAttribute("cx", x.toFixed(1)); });
    prof.current?.setAttribute("d", d);
    const s = k ? sums[k - 1]! : { nd: 0, nu: 0, d: 0, u: 0 }, dec = what === "identity" ? 0 : 2;
    text("n", String(k)); text("down", s.nd ? f((c.scale * s.d) / s.nd, dec) : "\u2013"); text("up", s.nu ? f((c.scale * s.u) / s.nu, dec) : "\u2013");
  };
  const player = usePlayer({ id: "carry", key: name, end: loop?.end ?? 135, still: loop?.raw.still.t ?? 40.5, rate: 6.5, draw, ready: loop !== null });
  const top = Y(SLAB, Ly), mid = Y(SLAB, Ly / 2), w = SLAB.s * (loop?.Lx ?? 49.5), plates = what !== "identity";
  const checks = what === "identity" ? `the self-diffusivity over this run is ${measured("diffusivity")} in the units of the simulation, and theory gives ${theory("diffusivity", 2)}.  With half the molecules it is ${measured("diffusivityHalf")}, a factor of ${measured("diffusivityTwoDensities")}.`
    : what === "heat" ? `the conductivity is ${measured("conductivity")} in the units of the simulation, and theory gives ${theory("conductivity", 2)}.  Its error is the largest of these checks, because the number asks for a small difference of temperatures.`
      : `the viscosity is ${measured("viscosity")} with 120 molecules and ${measured("viscosityHalf")} with 60, in the units of the simulation.  Theory gives ${theory("viscosity", 3)} and ${theory("viscosityHalf", 3)}.  The two agree within their uncertainty: half the carriers, twice the reach, the same viscosity.`;
  return (
    <Scheme id="scheme-carry" watch={c.watch} player={player}
      controls={<><Choice label="What the molecules carry" value={what} onChange={(v) => setWhat(v as What)} data={[{ value: "identity", label: "identity" }, { value: "momentum", label: "momentum" }, { value: "heat", label: "heat" }]} />
        {what === "momentum" && <Choice label="Molecules in the box" value={dens} onChange={setDens} data={[{ value: "full", label: "120" }, { value: "half", label: "60" }]} />}</>}
      readings={<><Reading label="crossings of the line so far" r={ref("n")} /><Reading label={c.down} r={ref("down")} unit={c.unit} /><Reading label={c.up} r={ref("up")} unit={c.unit} />
        {what === "momentum" && <><Reading label="crossings per second" value={`\u00d7 ${f(half ? SIM.plates["momentum@0.025"].cross[0]! / SIM.plates["momentum@0.05"].cross[0]! : 1, 2)}`} /><Reading label="viscosity" value={half ? pm(check("viscosityHalf").value, check("viscosityHalf").se!) : pm(check("viscosity").value, check("viscosity").se!)} /></>}</>}
      checks={checks}
      caption={`${cap(SIM.models["4"])}.  A disc that leaves at one side returns at the other.  An arrow marks a molecule that has just crossed${what === "identity" ? ", blue for a filled one" : ""}.  ${what === "identity" ? "Filled and hollow molecules are the same in all but their mark, and the dots count the filled ones in six layers." : `The plates ${what === "momentum" ? "slide in opposite directions" : "are kept at two temperatures"}.  The dots are the running mean of the recording, and the dashed line is the mean of the whole run, a hundred times longer than this film.  Near a plate the gas does not quite reach the plate's value.`}  ${what === "heat" ? "The unit of energy is the mean kinetic energy at the start." : what === "momentum" ? "The unit of speed is the root mean square speed in one direction at the start." : ""}  ${NOT_ENGINE}`}>
      {loop ? <svg viewBox="0 0 340 292" style={wide(480)} role="img" aria-label={`Discs between two walls crossing a dashed line, carrying ${what}`}>
        <rect x={SLAB.x0} y={top} width={w} height={SLAB.s * Ly} fill="none" stroke={plates ? "none" : INK} strokeWidth={1.2} />
        {plates && <><rect x={SLAB.x0} y={top - 8} width={w} height={8} fill={HEAT} fillOpacity={0.8} /><rect x={SLAB.x0} y={SLAB.y0} width={w} height={8} fill={COLD} fillOpacity={0.8} /></>}
        {what === "momentum" && <><Thin from={[230, top - 4]} to={[318, top - 4]} color={PAPER} width={2.4} /><Thin from={[106, SLAB.y0 + 4]} to={[18, SLAB.y0 + 4]} color={PAPER} width={2.4} /></>}
        <line x1={SLAB.x0} x2={SLAB.x0 + w} y1={mid} y2={mid} stroke={INK} strokeWidth={1.4} strokeDasharray="8 5" />
        {discs.node(kind ? (i) => (kind[i] ? { fill: LINE, stroke: INK } : { fill: PAPER, stroke: INK, w: 1.5 }) : plain)}
        {Array.from({ length: 16 }, (_, j) => <path key={j} ref={(el) => { arrows.current[j] = el; }} fill="none" strokeWidth={2.6} strokeLinecap="round" opacity={0} />)}
        {what === "heat" && <><T x={SLAB.x0 + 4} y={SLAB.y0 + 21} anchor="start" size={12} fill={COLD} bold>cold plate</T><T x={SLAB.x0 + w - 4} y={SLAB.y0 + 21} anchor="end" size={12} fill={HEAT} bold>hot plate above</T></>}
      </svg> : <Loading />}
      <svg viewBox="0 0 340 292" style={wide(480)} role="img" aria-label={`${c.axis}, against height`}>
        <rect x={PROF.x0} y={top} width={PROF.x1 - PROF.x0} height={SLAB.s * Ly} fill="none" stroke={DIM} strokeOpacity={0.5} /><line x1={PROF.x0} x2={PROF.x1} y1={mid} y2={mid} stroke={INK} strokeWidth={1.4} strokeDasharray="8 5" strokeOpacity={0.6} />
        <line x1={px((c.lo + c.hi) / 2)} x2={px((c.lo + c.hi) / 2)} y1={top} y2={SLAB.y0} stroke={DIM} strokeOpacity={0.4} />
        {what === "identity" ? <path d={`M${px(0)} ${SLAB.y0}V${mid}H${px(1)}V${top}`} fill="none" stroke={DIM} strokeWidth={2} strokeDasharray="3 3" /> : whole && <path d={whole.map((v, i) => `${i ? "L" : "M"}${px(v).toFixed(1)} ${py(i).toFixed(1)}`).join("")} fill="none" stroke={GOOD} strokeWidth={2.4} strokeDasharray="7 4" />}
        <path ref={prof} fill="none" stroke={what === "identity" ? LINE : MARK} strokeWidth={2.4} />
        {Array.from({ length: BINS }, (_, i) => <circle key={i} ref={(el) => { dots.current[i] = el; }} cy={py(i)} r={4.4} fill={what === "identity" ? LINE : MARK} stroke={INK} strokeWidth={0.8} />)}
        <T x={PROF.x0} y={SLAB.y0 + 17} anchor="start" size={12} fill={DIM}>{c.left}</T><T x={PROF.x1} y={SLAB.y0 + 17} anchor="end" size={12} fill={DIM}>{c.right}</T>
        <T x={(PROF.x0 + PROF.x1) / 2} y={288} size={12.5}>{c.axis}</T>
        <g transform={`translate(12 ${mid}) rotate(-90)`}><T x={0} y={0} size={12} fill={DIM}>height in the gas</T></g>
        {what === "identity" ? <T x={px(0) + 6} y={mid - 8} anchor="start" size={12} fill={DIM}>dotted: at the start</T> : <T x={px(c.lo) + 6} y={top + 16} anchor="start" size={12} fill={GOOD} bold>dashed: the whole run</T>}
      </svg>
    </Scheme>
  );
}

// ---- scheme 5: two molecules ----------------------------------------------------------------------------------------------------------------

function CollisionPanel({ set, rings, reg }: { set: RawCollision["sets"][number]; rings: RawCollision["wellRings"]; reg: (k: string, el: SVGElement | null) => void }): JSX.Element {
  const s = 42, x = (v: number): number => 152 + s * v, y = (v: number): number => 150 - s * v, id = String(set.reducedTemperature);
  return (
    <Box data-panel={id}>
      <Text size="sm" fw={700} ta="center">thermal energy = {set.reducedTemperature} × depth of the well</Text>
      <svg viewBox="0 0 304 262" style={wide(380)} role="img" aria-label={`Five paths past one molecule at reduced temperature ${id}`}>
        <defs><clipPath id={`kt-clip-${id}`}><rect x={4} y={2} width={296} height={258} /></clipPath></defs>
        <rect x={4} y={2} width={296} height={258} fill="none" stroke={DIM} strokeOpacity={0.5} />
        <circle cx={x(0)} cy={y(0)} r={s * rings.tenthOfDepth} fill={LINE} fillOpacity={0.12} stroke={LINE} strokeDasharray="4 4" strokeOpacity={0.6} />
        <circle cx={x(0)} cy={y(0)} r={s * rings.zero} fill={DISC} stroke={INK} strokeWidth={1.4} fillOpacity={0.55} />
        <g clipPath={`url(#kt-clip-${id})`}>
          {set.tracks.map((q, i) => <path key={i} ref={(el) => reg(`${id}/p${i}`, el)} fill="none" stroke={q.deflectionDegrees >= 0 ? HEAT : LINE} strokeWidth={2.4} strokeDasharray={q.deflectionDegrees >= 0 ? undefined : "7 4"} />)}
          {set.tracks.map((q, i) => <circle key={i} ref={(el) => reg(`${id}/c${i}`, el)} r={6} fill={q.deflectionDegrees >= 0 ? HEAT : LINE} stroke={INK} />)}
        </g>
        {set.tracks.map((q, i) => <T key={i} x={9} y={y(q.b) - 5} anchor="start" size={12} bold>{i + 1}</T>)}
      </svg>
      <Text size="xs" ta="center" data-angles="">turned by {set.tracks.map((q, i) => `${i + 1}: ${f(Math.abs(q.deflectionDegrees), 0)}\u00b0`).join("  \u00b7  ")}</Text>
    </Box>
  );
}

export function CollisionScheme(): JSX.Element {
  const [raw, setRaw] = useState<RawCollision | null>(null), els = useRef(new Map<string, SVGElement>()), reg = useCallback((k: string, el: SVGElement | null): void => { if (el) els.current.set(k, el); else els.current.delete(k); }, []);
  useEffect(() => { let on = true; void loadCollision().then((r) => { if (on) setRaw(r); }); return () => { on = false; }; }, []);
  const draw = (t: number): void => {
    raw?.sets.forEach((q) => q.tracks.forEach((r, i) => {
      const n = r.xy.length / 2, k = Math.min(n - 1, Math.floor(t)), w = k < n - 1 ? t - k : 0, sx = (v: number): number => 152 + 0.042 * v, sy = (v: number): number => 150 - 0.042 * v;
      let d = ""; for (let j = 0; j <= k; j++) d += `${j ? "L" : "M"}${sx(r.xy[2 * j]!).toFixed(1)} ${sy(r.xy[2 * j + 1]!).toFixed(1)}`;
      const m = Math.min(n - 1, k + 1), x = sx(r.xy[2 * k]! + w * (r.xy[2 * m]! - r.xy[2 * k]!)), y = sy(r.xy[2 * k + 1]! + w * (r.xy[2 * m + 1]! - r.xy[2 * k + 1]!));
      const id = `${q.reducedTemperature}`, p = els.current.get(`${id}/p${i}`), c = els.current.get(`${id}/c${i}`); p?.setAttribute("d", `${d}L${x.toFixed(1)} ${y.toFixed(1)}`); c?.setAttribute("cx", x.toFixed(1)); c?.setAttribute("cy", y.toFixed(1));
    }));
  };
  const player = usePlayer({ id: "collision", key: "collision", end: raw?.frames ?? 160, still: raw?.frames ?? 160, rate: 24, draw, ready: raw !== null });
  const at = (T: number, i: number): number => Math.abs(raw?.sets.find((q) => q.reducedTemperature === T)?.tracks[i]?.deflectionDegrees ?? 0);
  return (
    <Scheme id="scheme-collision" watch="Watch paths 4 and 5: a slow molecule is pulled in and turns, a fast one passes almost straight." player={player} controls={null}
      readings={<><Reading label="path 4 turns, cold gas" value={f(at(1, 3), 0)} unit="degrees" /><Reading label="path 4 turns, hot gas" value={f(at(30, 3), 1)} unit="degrees" /><Reading label="path 3 turns, cold gas" value={f(at(1, 2), 0)} unit="degrees" /><Reading label="path 3 turns, hot gas" value={f(at(30, 2), 0)} unit="degrees" /></>}
      checks={`a head-on molecule turns back by ${f(check("headOn").value, 0)} degrees, as symmetry asks.  Summed over all the paths and speeds, the turns give a collision integral of ${f(check("omega1").value, 3)}, ${f(check("omega3").value, 3)} and ${f(check("omega30").value, 3)} at the three temperatures.  The fit that the engine uses gives ${theory("omega1", 3)}, ${theory("omega3", 3)} and ${theory("omega30", 3)}.`}
      caption={`${cap(SIM.models["5"])}.  The drawing is seen from the molecule in the middle; the solid circle is its diameter \u03c3 and the dashed one marks where its pull has faded to a tenth.  Solid orange paths are pushed away, dashed blue ones are pulled in.  Each panel has its own clock, so that the slow and the fast can be compared.  ${NOT_ENGINE}`}>
      {raw ? raw.sets.map((q) => <CollisionPanel key={q.reducedTemperature} set={q} rings={raw.wellRings} reg={reg} />) : <Loading />}
    </Scheme>
  );
}

