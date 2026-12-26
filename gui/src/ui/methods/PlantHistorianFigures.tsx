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
  PlantHistorianFigures -- the drawings of the chapter `plant-historian`
  (BACKLOG C132), plain SVG on the shared marks.  Lines are stored half-hour
  means or scans of plantHistorianTable.json; the balances are page arithmetic
  of plantHistorianFacts.ts.

  THE BIG FIGURE names no event: a band with a letter appears only for a
  question whose solution is open.  The cursor is a component of its own, so
  that moving it does not draw 672 points again.
\*---------------------------------------------------------------------------*/

import { memo, useRef } from "react";
import {
  AGITATOR, ALARMS, BALANCE, BAND, BASE_DAYS, DAILY_UA, DAYS, EVENTS, EVENT_IDS, MANUAL, PER_DAY, PLANT, RECORD, RIVALS, ROLLED, SCANS, SCAN_DAYS, TAGS, TRUTH, VALVE,
  dayOf, energyOf, f, moveCursor, rolling, told, useDay, useOpen, type BalanceId, type Col, type EventId, type TagId,
} from "./plantHistorianFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const range = (a: number, b: number, d: number): number[] => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => Number((a + i * d).toFixed(6)));
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end" }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end" }): JSX.Element =>
  <text x={x} y={y} fontSize={11} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;
/** A line that breaks where the record has a gap. */
const path = (p: readonly (Pt | null)[]): string => p.map((q, i) => (q ? `${i && p[i - 1] ? "L" : "M"}${q[0].toFixed(1)},${q[1].toFixed(1)}` : "")).join("");
const Curve = memo(function Curve({ d, color, width = 1.6, dash, id }: { d: string; color: string; width?: number; dash?: string; id?: string }): JSX.Element {
  return <path d={d} fill="none" stroke={color} strokeWidth={width} strokeDasharray={dash} strokeLinejoin="round" data-curve={id} />;
});
type Fn = (v: number) => number;
const clip = (lo: number, hi: number) => (v: number): number => Math.min(hi, Math.max(lo, v));
/** Stored half-hour points between two days. */
const points = (c: Col, X: Fn, Y: Fn, a = 0, z = DAYS, at: (i: number) => number = dayOf): (Pt | null)[] =>
  c.map((v, i): Pt | null | undefined => { const t = at(i); return t < a || t > z ? undefined : v === null ? null : [X(t), Y(v)]; }).filter((q): q is Pt | null => q !== undefined);
const endAt = (i: number): number => (i + 1) / PER_DAY;
/** Scans of a short window. */
const scans = (c: Col, from: number, X: Fn, Y: Fn): (Pt | null)[] => c.map((v, i) => (v === null ? null : [X(from + (i + 1) * SCAN_DAYS), Y(v)] as Pt));
const DASH = "5 4";

export const TAG_COLOR: Record<TagId, string> = { TT: HEAT, OP: FLOW, TI102: WORK, TI100: COLD, F100: COLD, F102: REJECT, Q: LOSS, LT: COLD };

// ---- 1. the tank and its instruments ------------------------------------------------------------------------------

const Bubble = ({ x, y, tag, color, from }: { x: number; y: number; tag: string; color: string; from: Pt }): JSX.Element => (
  <g data-instrument={tag}><line x1={from[0]} y1={from[1]} x2={x} y2={y} stroke={DIM} strokeDasharray="2 3" />
    <rect x={x - 28} y={y - 11} width={56} height={22} rx={11} fill={PAPER} stroke={color} strokeWidth={2} /><T x={x} y={y + 4}>{tag}</T></g>);

export function TankDrawing(): JSX.Element {
  return (
    <Frame id="tank" caption="The tank and its instruments.  TC-101 reads the tank temperature and orders the jacket temperature.  LC-100 holds the level through the outflow.  The letters say what is measured: T temperature, F flow, L level, Q heat.">
      <svg viewBox="0 0 430 262" style={wide(600)} role="img" aria-label="A jacketed tank with feed, outflow, steam and eight tags">
        <rect x={160} y={70} width={110} height={140} rx={8} fill="none" stroke={INK} strokeWidth={1.6} />
        <path d="M150,110V212Q150,220 158,220H272Q280,220 280,212V110" fill="none" stroke={WORK} strokeWidth={6} strokeOpacity={0.5} />
        <path d="M160,96H270" stroke={COLD} strokeWidth={1.5} /><path d="M215,54V176" stroke={INK} strokeWidth={1.4} /><path d="M194,176H236" stroke={INK} strokeWidth={4} strokeLinecap="round" />
        <Thin from={[14, 84]} to={[160, 84]} color={COLD} width={2} /><T x={14} y={76} anchor="start">feed</T>
        <path d="M270,196H330" fill="none" stroke={INK} strokeWidth={2} /><Thin from={[330, 196]} to={[418, 196]} width={2} /><T x={418} y={188} anchor="end">60 °C water</T>
        <Thin from={[14, 150]} to={[147, 150]} color={LOSS} width={2} /><T x={14} y={142} anchor="start">steam</T><Thin from={[215, 223]} to={[215, 256]} color={LOSS} width={2} /><T x={222} y={250} anchor="start">condensate</T>
        <Bubble x={56} y={42} tag="FI-100" color={COLD} from={[56, 84]} /><Bubble x={122} y={42} tag="TI-100" color={COLD} from={[122, 84]} />
        <Bubble x={320} y={42} tag="TT-101" color={HEAT} from={[250, 124]} /><Bubble x={396} y={42} tag="TC-101" color={FLOW} from={[348, 42]} />
        <Bubble x={320} y={96} tag="LT-100" color={COLD} from={[270, 96]} /><Bubble x={396} y={96} tag="LC-100" color={REJECT} from={[348, 96]} />
        <Bubble x={360} y={150} tag="TI-102" color={WORK} from={[283, 150]} /><Bubble x={360} y={228} tag="FI-102" color={REJECT} from={[360, 196]} /><Bubble x={150} y={246} tag="QI-103" color={LOSS} from={[215, 246]} />
        <path d="M396,31V12H86V146" fill="none" stroke={FLOW} strokeWidth={1.4} strokeDasharray={DASH} /><T x={240} y={24} anchor="middle" fill={FLOW}>order, TC-101.OP</T>
      </svg>
    </Frame>
  );
}

// ---- 2. the fourteen days ----------------------------------------------------------------------------------------------

export type PanelId = "TT" | "order" | "feedT" | "flows" | "duty" | "level" | BalanceId;
interface Line { c: Col; color: string; name: string; id: string; end?: boolean }
interface PanelSpec { d: [number, number]; ticks: number[]; unit: string; lines: Line[]; marks?: { at: number; color: string }[]; band?: [number, number] }
const tag = (k: TagId): Line => ({ c: RECORD[k], color: TAG_COLOR[k], name: `${TAGS[k].tag} ${TAGS[k].name}`, id: k });
const balance = (k: BalanceId, color: string): Line => ({ c: ROLLED[k], color, name: `${BALANCE[k].name}, over ${BALANCE[k].hours} h`, id: k, end: true });
const PANEL: Record<PanelId, PanelSpec> = {
  TT: { d: [322, 336], ticks: [324, 328, 332, 336], unit: "K", lines: [tag("TT")], marks: [{ at: PLANT.setpoint - 1, color: LOSS }, { at: PLANT.setpoint + 1, color: LOSS }] },
  order: { d: [330, 435], ticks: [340, 370, 400, 430], unit: "K", lines: [tag("TI102"), tag("OP")] },
  feedT: { d: [282, 298], ticks: [285, 290, 295], unit: "K", lines: [tag("TI100")] },
  flows: { d: [18, 26], ticks: [18, 20, 22, 24, 26], unit: "mol/s", lines: [tag("F102"), tag("F100")] },
  duty: { d: [25, 105], ticks: [40, 60, 80, 100], unit: "kW", lines: [tag("Q")] },
  level: { d: [1.98, 2.02], ticks: [1.98, 2, 2.02], unit: "m", lines: [tag("LT")] },
  ua: { d: [350, 1150], ticks: [400, 600, 800, 1000], unit: "W/K", lines: [balance("ua", WORK)], band: BAND.ua },
  energy: { d: [-2, 5], ticks: [-2, 0, 2, 4], unit: "kW", lines: [balance("energy", LOSS)], band: BAND.energy },
  mass: { d: [-4, 1], ticks: [-4, -2, 0], unit: "%", lines: [balance("mass", COLD)], band: BAND.mass },
};
export const TAG_PANELS: readonly PanelId[] = ["TT", "order", "feedT", "flows", "duty", "level"];
export const VIEWS = { temperatures: ["TT", "order", "feedT"], flows: ["flows", "duty", "level"], balances: ["ua", "energy", "mass"] } as const satisfies Record<string, readonly PanelId[]>;
export type ViewId = keyof typeof VIEWS;
const X0 = 40, X1 = 422, TOP = 34, PITCH = 84, HIGH = 60;
const XD = scale(0, DAYS, X0, X1);

const TrendLines = memo(function TrendLines({ panels }: { panels: readonly PanelId[] }): JSX.Element {
  return (
    <g>
      {panels.map((p, k) => { const s = PANEL[p], y1 = TOP + k * PITCH, y0 = y1 + HIGH, Y = scale(s.d[0], s.d[1], y0, y1), last = k === panels.length - 1; return (
        <g key={p} data-panel={p}>
          {s.band ? <rect x={X0} width={X1 - X0} y={Y(s.band[1])} height={Math.max(2, Y(s.band[0]) - Y(s.band[1]))} fill={REJECT} fillOpacity={0.3} data-band={p} /> : null}
          <Axes x0={X0} x1={X1} y0={y0} y1={y1} X={XD} Y={Y} xt={range(0, DAYS, 1)} yt={s.ticks} yname="" />
          {range(0, DAYS, 1).map((d) => <line key={d} x1={XD(d)} x2={XD(d)} y1={y0} y2={y1} stroke={DIM} strokeOpacity={0.14} />)}
          <text x={X0} y={y1 - 8} fontSize={11}>{s.lines.map((l, i) => <tspan key={l.id} fill={l.color} fontWeight={600}>{i ? "  ·  " : ""}{l.name}</tspan>)}<tspan fill={DIM}>, {s.unit}</tspan></text>
          {s.marks?.map((m) => <line key={m.at} x1={X0} x2={X1} y1={Y(m.at)} y2={Y(m.at)} stroke={m.color} strokeDasharray="2 3" />)}
          {s.lines.map((l) => <Curve key={l.id} id={l.id} d={path(points(l.c, XD, Y, 0, DAYS, l.end ? endAt : dayOf))} color={l.color} width={l.id === "TI102" ? 3 : 1.5} />)}
          {last ? <g>{range(0, DAYS, 2).map((d) => <T key={d} x={XD(d)} y={y0 + 16}>{d}</T>)}<T x={X1} y={y0 + 30} anchor="end" fill={DIM}>day</T></g> : null}
        </g>); })}
    </g>
  );
});

/** The cursor stands in each panel and not in the names between them. */
const Cursor = ({ n }: { n: number }): JSX.Element => { const x = XD(useDay()); return (
  <g data-cursor="">{Array.from({ length: n }, (_, k) => <line key={k} x1={x} x2={x} y1={TOP + k * PITCH} y2={TOP + k * PITCH + HIGH} stroke={INK} strokeWidth={1.6} />)}<circle cx={x} cy={TOP + (n - 1) * PITCH + HIGH} r={4} fill={INK} /></g>); };
const Shade = ({ id, y0, y1 }: { id: EventId; y0: number; y1: number }): JSX.Element | null => {
  const open = useOpen(id), e = EVENTS[id];
  return open ? <g data-shade={id}><rect x={XD(e.from)} width={XD(e.to) - XD(e.from)} y={y1} height={y0 - y1} fill={WORK} fillOpacity={0.12} /><T x={XD((e.from + e.to) / 2)} y={y1 - 3} bold>{id}</T></g> : null;
};

export function TrendFigure({ panels, id, caption }: { panels: readonly PanelId[]; id: string; caption: string }): JSX.Element {
  const box = useRef<SVGSVGElement>(null), bottom = TOP + (panels.length - 1) * PITCH + HIGH;
  const go = (e: React.PointerEvent): void => {
    const r = box.current?.getBoundingClientRect();
    if (r && (e.type === "pointerdown" || e.buttons === 1)) moveCursor(((((e.clientX - r.left) / r.width) * 430 - X0) / (X1 - X0)) * DAYS);
  };
  return (
    <Frame id={id} caption={caption}>
      <svg ref={box} viewBox={`0 0 430 ${bottom + 36}`} style={{ ...wide(660), cursor: "crosshair", touchAction: "pan-y" }} role="img" aria-label={`Record of fourteen days: ${panels.flatMap((p) => PANEL[p].lines.map((l) => l.name)).join(", ")}`} onPointerDown={go} onPointerMove={go}>
        {EVENT_IDS.map((e) => <Shade key={e} id={e} y0={bottom} y1={13} />)}
        <TrendLines panels={panels} />
        <Cursor n={panels.length} />
      </svg>
    </Frame>
  );
}

// ---- 3. the loop that hides ------------------------------------------------------------------------------------------------

/** Two or three plots over the same days, one above the other. */
interface Row { name: React.ReactNode; d: [number, number]; ticks: number[]; high?: number; draw: (X: Fn, Y: Fn) => React.ReactNode }
function Stack({ days, xt, rows, w = 430, max = 640, label }: { days: [number, number]; xt: number[]; rows: readonly Row[]; w?: number; max?: number; label: string }): JSX.Element {
  let top = 24; const X = scale(days[0], days[1], 42, w - 18);
  const body = rows.map((r, i) => {
    const y1 = top, y0 = y1 + (r.high ?? 110), Y = scale(r.d[0], r.d[1], y0, y1), last = i === rows.length - 1; top = y0 + 34;
    return <g key={i}><Axes x0={42} x1={w - 18} y0={y0} y1={y1} X={X} Y={Y} xt={xt} yt={r.ticks} yname="" xname={last ? "day" : undefined} /><text x={42} y={y1 - 8} fontSize={11}>{r.name}</text>{r.draw(X, Y)}</g>;
  });
  return <svg viewBox={`0 0 ${w} ${top + 4}`} style={wide(max)} role="img" aria-label={label}>{body}</svg>;
}
const N = ({ c, children }: { c: string; children: React.ReactNode }): JSX.Element => <tspan fill={c} fontWeight={600}>{children}</tspan>;
const level = (X: Fn, Y: Fn, v: number, a: number, z: number, color: string = INK): JSX.Element => <line x1={X(a)} x2={X(z)} y1={Y(v)} y2={Y(v)} stroke={color} strokeDasharray={DASH} />;

export function LoadFigure(): JSX.Element {
  return (
    <Frame id="load" caption="The flow is raised on day 1.25.  Both plots span 26 K.  The upper one is what everybody watches.">
      <Stack label="Tank temperature and order of the controller around the change of flow, on equal scales" days={[0.5, 2.5]} xt={range(0.5, 2.5, 0.5)} rows={[
        { name: <N c={HEAT}>TT-101 tank temperature, K</N>, d: [320, 346], ticks: range(320, 345, 5), draw: (X, Y) => <Curve id="TT" d={path(points(RECORD.TT, X, Y, 0.5, 2.5))} color={HEAT} width={2.4} /> },
        { name: <N c={FLOW}>TC-101.OP order of the controller, K</N>, d: [387, 413], ticks: range(390, 410, 5), draw: (X, Y) => <Curve id="OP" d={path(points(RECORD.OP, X, Y, 0.5, 2.5))} color={FLOW} width={2.4} /> }]} />
    </Frame>
  );
}

// ---- 4. the first event: the conductance does not care ----------------------------------------------------------------------------

export function CalibrationFigure(): JSX.Element {
  return (
    <Frame id="calibration" caption="The jacket moves with every change of load.  The conductance computed from it stays inside its band.  Its scale runs from 20 % below to 20 % above 1000 W/K.">
      <Stack label="Jacket temperature and conductance of the wall over the first four and a half days" days={[0, 4.5]} xt={range(0, 4.5, 0.5)} rows={[
        { name: <N c={WORK}>TI-102 jacket temperature, K</N>, d: [380, 425], ticks: range(380, 420, 10), draw: (X, Y) => <Curve id="TI102" d={path(points(RECORD.TI102, X, Y, 0, 4.5))} color={WORK} width={2} /> },
        { name: <N c={FLOW}>conductance over 6 h, W/K</N>, d: [800, 1200], ticks: range(800, 1200, 100), draw: (X, Y) => <Curve id="ua" d={path(points(ROLLED.ua, X, Y, 0, 4.5, endAt))} color={FLOW} width={2} /> }]} />
    </Frame>
  );
}

// ---- 5. scans, half hours, days ----------------------------------------------------------------------------------------------------

const HALVES = Array.from({ length: Math.round((SCANS.to - SCANS.from) * PER_DAY) }, (_, i) => energyOf(SCANS.from + i / PER_DAY, SCANS.from + (i + 1) / PER_DAY));

export function ResidualFigure(): JSX.Element {
  const X = scale(SCANS.from, SCANS.to, 42, 340), Y = scale(-20, 20, 246, 34), X2 = scale(1, BASE_DAYS, 42, 340), Y2 = scale(-1, 1, 246, 34);
  return (
    <Frame id="residual" caption="The energy residual of the first days.  First plot: single scans of one day (dots) and means of half an hour (line).  Second plot: windows of 24 h, on a scale twenty times finer; the gray band is the baseline.">
      <Panels>
        <svg viewBox="0 0 352 288" style={wide(440)} role="img" aria-label="Energy residual of single scans and of half hours over one day">
          <Axes x0={42} x1={340} y0={246} y1={34} X={X} Y={Y} xt={range(0.25, 1.25, 0.25)} yt={range(-20, 20, 10)} xname="day" yname="energy residual, kW" />
          {SCANS.residual.map((v, i) => <circle key={i} cx={X(SCANS.from + (i + 0.5) * SCAN_DAYS)} cy={Y(v)} r={2} fill={REJECT} fillOpacity={0.75} data-scan="" />)}
          <Curve id="halves" d={path(HALVES.map((v, i): Pt => [X(SCANS.from + (i + 0.5) / PER_DAY), Y(v)]))} color={LOSS} width={2.4} />
        </svg>
        <svg viewBox="0 0 352 288" style={wide(440)} role="img" aria-label="Energy residual over windows of twenty-four hours with its baseline band">
          <rect x={42} width={298} y={Y2(BAND.energy[1])} height={Y2(BAND.energy[0]) - Y2(BAND.energy[1])} fill={REJECT} fillOpacity={0.3} />
          <Axes x0={42} x1={340} y0={246} y1={34} X={X2} Y={Y2} xt={range(1, 4, 1)} yt={range(-1, 1, 0.5)} xname="day at the end of the window" yname="energy residual over 24 h, kW" />
          <Curve id="day" d={path(points(ROLLED.energy, X2, Y2, 1, BASE_DAYS, endAt))} color={LOSS} width={2.4} />
        </svg>
      </Panels>
      <Key items={[{ color: REJECT, name: "one scan of 300 s" }, { color: LOSS, name: "means" }]} />
    </Frame>
  );
}

// ---- 6. the slow one, and its other story -------------------------------------------------------------------------------------------------

export interface WallLine { slope: number; at: number; from: number; need: number; day: number }
const Two = ({ a, b, days, d, ticks, name, color, k }: { a: Col; b: Col; days: [number, number]; d: [number, number]; ticks: number[]; name: string; color: string; k: string }): JSX.Element => (
  <Stack w={290} max={440} label={`${name}: the record and the other story`} days={days} xt={range(Math.ceil(days[0]), Math.floor(days[1]), 1)} rows={[{ name: <N c={color}>{name}</N>, d, ticks, high: 145,
    draw: (X, Y) => <><Curve id={k} d={path(points(a, X, (v) => Y(clip(...d)(v)), ...days))} color={color} width={2.2} /><Curve id={`${k}-other`} d={path(points(b, X, (v) => Y(clip(...d)(v)), ...days))} color={INK} width={1.6} dash={DASH} /></> }]} />);

export function WallFigure({ line }: { line: WallLine }): JSX.Element {
  const other = told("wall");
  return (
    <Frame id="wall" caption={`The record (color) and the same days run again with a thermometer that drifts low (black, broken line).  First plot: the jackets can hardly be told apart.  Second plot: the duties can, at once.  Third plot: the conductance day by day, the straight line through days 6 to 8, and the ${f(line.need, 0)} W/K needed when the jacket is at its limit.`}>
      <Panels min={250}>
        <Two k="TI102" a={RECORD.TI102} b={other.TI102} days={[4, 8.5]} d={[395, 425]} ticks={range(395, 425, 5)} name="TI-102 jacket temperature, K" color={WORK} />
        <Two k="Q" a={RECORD.Q} b={other.Q} days={[4, 8.5]} d={[50, 95]} ticks={range(50, 90, 10)} name="QI-103 steam duty, kW" color={LOSS} />
        <Stack w={290} max={440} label="Conductance day by day with the line to the limit" days={[0, 11]} xt={range(0, 10, 2)} rows={[{ name: <N c={FLOW}>conductance of each day, W/K</N>, d: [500, 1100], ticks: range(500, 1100, 100), high: 145,
          draw: (X, Y) => <>{level(X, Y, line.need, 0, 11, LOSS)}<L x={X(0.2)} y={Y(line.need) - 6} fill={LOSS}>jacket at its limit</L>
            <line x1={X(line.from - 1)} y1={Y(line.at - line.slope)} x2={X(line.day)} y2={Y(line.need)} stroke={INK} strokeDasharray={DASH} /><circle cx={X(line.day)} cy={Y(line.need)} r={5} fill="none" stroke={INK} strokeWidth={2} />
            {DAILY_UA.slice(0, 8).map((v, i) => <circle key={i} cx={X(i + 0.5)} cy={Y(v)} r={4} fill={FLOW} data-day={i + 1} />)}</> }]} />
      </Panels>
    </Frame>
  );
}

// ---- 7. the silent one, and its other story ----------------------------------------------------------------------------------------------------

export function ThermometerFigure(): JSX.Element {
  const other = told("thermometer"), to = (r: (number | null)[]): (number | null)[] => r.map((v, i) => (endAt(i) > RIVALS.thermometer.to ? null : v)), days: [number, number] = [9, 12];
  const both = (id: BalanceId, d: [number, number], ticks: number[], color: string): JSX.Element => (
    <Stack w={290} max={440} label={`${BALANCE[id].name}: the record and the other story`} days={days} xt={range(9, 12, 1)} rows={[{ name: <N c={color}>{`${BALANCE[id].name} over 24 h, ${BALANCE[id].unit}`}</N>, d, ticks, high: 145,
      draw: (X, Y) => <><rect x={X(9)} width={X(12) - X(9)} y={Y(BAND[id][1])} height={Y(BAND[id][0]) - Y(BAND[id][1])} fill={REJECT} fillOpacity={0.3} />
        <Curve id={id} d={path(points(ROLLED[id], X, Y, ...days, endAt))} color={color} width={2.2} /><Curve id={`${id}-other`} d={path(points(to(rolling(id, other)), X, Y, ...days, endAt))} color={INK} width={1.6} dash={DASH} /></> }]} />);
  return (
    <Frame id="thermometer" caption="First plot: what the panel showed and where the tank was.  Second and third plots: the two balances of the record (color) and of the same days run again with water lost after the feed meter (black, broken line).  The gray band is the baseline.">
      <Panels min={250}>
        <Stack w={290} max={440} label="Reading and true temperature of the tank" days={days} xt={range(9, 12, 1)} rows={[{ name: <><N c={HEAT}>TT-101</N><tspan> and </tspan><N c={COLD}>the water itself</N><tspan>, K</tspan></>, d: [329, 335], ticks: range(329, 335, 1), high: 145,
          draw: (X, Y) => <><Curve id="true" d={path(points(TRUTH.T, X, Y, ...days))} color={COLD} width={2.4} /><Curve id="TT" d={path(points(RECORD.TT, X, Y, ...days))} color={HEAT} width={2} /></> }]} />
        {both("energy", [-1, 5], range(-1, 5, 1), LOSS)}{both("mass", [-2, 6], range(-2, 6, 2), COLD)}
      </Panels>
    </Frame>
  );
}

// ---- 8. the two short ones, scan by scan --------------------------------------------------------------------------------------------------------------

export function ValveFigure(): JSX.Element {
  const at = VALVE.from, days: [number, number] = [VALVE.from, VALVE.to];
  return (
    <Frame id="valve" caption="Every scan of a day and a half.  The jacket (violet) stands still while the order (green) walks away from it.  When the valve is freed, the jacket jumps to an order that is far too low.">
      <Stack label="Order, jacket, tank and feed temperature around the stuck valve" days={days} xt={range(11.75, 13.25, 0.25)} max={680} rows={[
        { name: <><N c={FLOW}>TC-101.OP order</N><tspan> and </tspan><N c={WORK}>TI-102 jacket</N><tspan>, K</tspan></>, d: [325, 410], ticks: range(330, 410, 20), high: 120, draw: (X, Y) => <><Curve id="TI102" d={path(scans(VALVE.TI102, at, X, Y))} color={WORK} width={3} /><Curve id="OP" d={path(scans(VALVE.OP, at, X, Y))} color={FLOW} width={2} /></> },
        { name: <N c={HEAT}>TT-101 tank temperature, K</N>, d: [328, 336], ticks: range(328, 336, 2), high: 90, draw: (X, Y) => <>{level(X, Y, PLANT.setpoint, ...days)}<Curve id="TT" d={path(scans(VALVE.TT, at, X, Y))} color={HEAT} /></> },
        { name: <N c={COLD}>TI-100 feed temperature, K</N>, d: [289, 297], ticks: range(289, 297, 2), high: 70, draw: (X, Y) => <Curve id="TI100" d={path(scans(VALVE.TI100, at, X, Y))} color={COLD} /> }]} />
    </Frame>
  );
}

export function AgitatorFigure(): JSX.Element {
  const at = AGITATOR.from, days: [number, number] = [AGITATOR.from, AGITATOR.to], ua = AGITATOR.Q.map((q, i) => (q === null ? null : (1000 * q) / (AGITATOR.TI102[i]! - AGITATOR.TT[i]!)));
  return (
    <Frame id="agitator" caption="Every scan of the last day.  The conductance falls from one scan to the next and comes back as quickly.  The order needs about an hour to reach its limit (broken line).">
      <Stack label="Order, jacket, tank temperature and conductance on the last day" days={days} xt={range(13, 14, 0.25)} max={680} rows={[
        { name: <><N c={FLOW}>TC-101.OP order</N><tspan> and </tspan><N c={WORK}>TI-102 jacket</N><tspan>, K</tspan></>, d: [390, 437], ticks: range(390, 430, 10), high: 110, draw: (X, Y) => <>{level(X, Y, PLANT.jacket[1]!, ...days, LOSS)}<Curve id="TI102" d={path(scans(AGITATOR.TI102, at, X, Y))} color={WORK} width={3} /><Curve id="OP" d={path(scans(AGITATOR.OP, at, X, Y))} color={FLOW} width={2} /></> },
        { name: <N c={HEAT}>TT-101 tank temperature, K</N>, d: [322, 336], ticks: range(324, 336, 4), high: 90, draw: (X, Y) => <>{level(X, Y, PLANT.setpoint, ...days)}<Curve id="TT" d={path(scans(AGITATOR.TT, at, X, Y))} color={HEAT} /></> },
        { name: <N c={FLOW}>conductance of each scan, W/K</N>, d: [300, 1200], ticks: range(400, 1200, 200), high: 90, draw: (X, Y) => <Curve id="ua" d={path(scans(ua, at, X, Y))} color={FLOW} /> }]} />
    </Frame>
  );
}

// ---- 9. what the alarm saw -------------------------------------------------------------------------------------------------------------------------------

/** Moves of the operators and of the maintenance team, days. */
export const MOVES = [1.25, 6, 10.25, 8.5, 11.5] as const;

export function AlarmFigure({ names }: { names: Record<EventId, string> }): JSX.Element {
  const XA = scale(0, DAYS, 48, X1), y = (i: number): number => 76 + 26 * i, bottom = y(5) + 8;
  return (
    <Frame id="alarms" caption="Fourteen days on one line each.  Red: the alarm of the tank temperature rings.  Gray: a move of the operators or of the maintenance team.  Violet: the five events.">
      <svg viewBox={`0 0 430 ${bottom + 36}`} style={wide(720)} role="img" aria-label="Episodes of the alarm above the five events">
        {range(0, DAYS, 2).map((d) => <g key={d}><line x1={XA(d)} x2={XA(d)} y1={20} y2={bottom} stroke={DIM} strokeOpacity={0.25} /><T x={XA(d)} y={bottom + 16}>{d}</T></g>)}<T x={X1} y={bottom + 30} anchor="end" fill={DIM}>day</T>
        {ALARMS.map(([a, z]) => <rect key={a} x={XA(a!) - 1.5} width={Math.max(3.5, XA(z!) - XA(a!))} y={20} height={16} fill={LOSS} data-ring={a} />)}<L x={42} y={32} anchor="end" fill={LOSS}>alarm</L>
        {MOVES.map((d) => <rect key={d} x={XA(d) - 1.5} width={3.5} y={44} height={16} fill={REJECT} data-move={d} />)}<L x={42} y={56} anchor="end" fill={DIM}>moves</L>
        {EVENT_IDS.map((id, i) => { const e = EVENTS[id], right = e.from < 7; return (
          <g key={id} data-event={id}><rect x={XA(e.from)} width={Math.max(4, XA(e.to) - XA(e.from))} y={y(i) - 8} height={16} fill={WORK} />
            <L x={right ? XA(e.to) + 6 : XA(e.from) - 6} y={y(i) + 4} anchor={right ? "start" : "end"}>{id}, {names[id]}</L></g>); })}
      </svg>
    </Frame>
  );
}

export function ManualFigure(): JSX.Element {
  const at = EVENTS.D.to, days: [number, number] = [at, VALVE.to];
  const left = VALVE.TT.slice(Math.round((at - VALVE.from) / SCAN_DAYS));
  return (
    <Frame id="manual" caption="The tank after the valve is freed.  Orange: as it happened, with the noise of the thermometer.  Green: the run in which the controller had stood on manual.  Broken line: the setpoint.">
      <Stack label="Tank temperature after the release, with and without the wound-up controller" days={days} xt={range(12.75, 13.25, 0.25)} max={560} rows={[{ name: "tank temperature, K", d: [329, 334], ticks: range(329, 334, 1), high: 130,
        draw: (X, Y) => <>{level(X, Y, PLANT.setpoint, ...days)}<Curve id="as-it-was" d={path(scans(left, at, X, Y))} color={HEAT} width={2} /><Curve id="manual" d={path(scans(MANUAL.back.T, at, X, Y))} color={FLOW} width={2.4} /></> }]} />
    </Frame>
  );
}

