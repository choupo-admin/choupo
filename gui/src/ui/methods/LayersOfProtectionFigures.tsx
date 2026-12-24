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
  LayersOfProtectionFigures -- the drawings of the chapter
  `layers-of-protection` (BACKLOG C1062), plain SVG on the shared marks.  Every
  curve of a temperature or of an amount is a recorded run of
  layersOfProtectionTable.json; the ladder and the saw-tooth are the page's
  arithmetic on declared numbers (layersOfProtectionFacts.ts).
\*---------------------------------------------------------------------------*/

import {
  BATCH, DECLARED, DOSED, LATE_TEST, TARGET, TEST_EVERY, TRIP_RATE, BATCH_WINDOW, averagePfd, curveOf, descend, dosed, f, failedBy, g, quenchBoils, quenchEnd, sci, type Ladder,
} from "./layersOfProtectionFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11, bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;
const range = (a: number, b: number, d: number): number[] => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => Number((a + i * d).toFixed(6)));
/** A level line with its name in the right margin. */
const Level = ({ y, x0, x1, color, name, dash, dy = 4 }: { y: number; x0: number; x1: number; color: string; name: string; dash?: string; dy?: number }): JSX.Element =>
  <g><line x1={x0} x2={x1} y1={y} y2={y} stroke={color} strokeWidth={1.4} strokeDasharray={dash} /><L x={x1 + 4} y={y + dy} fill={color}>{name}</L></g>;
/** The part of a curve below a level, and the part from there on, meeting on the level. */
function split(c: readonly [number, number][], level: number): [[number, number][], [number, number][]] {
  const i = c.findIndex(([, y]) => y >= level);
  if (i <= 0) return [[...c], []];
  const [x0, y0] = c[i - 1]!, [x1, y1] = c[i]!, at: [number, number] = [x0 + ((level - y0) / (y1 - y0)) * (x1 - x0), level];
  return [[...c.slice(0, i), at], [at, ...c.slice(i)]];
}

const LOOP = FLOW, ALARM = HEAT, TRIP = WORK, RELIEF = LOSS;

// ---- 1. the reactor and its four protections -----------------------------------------------------------------

const Valve = ({ x, y, color, up = false }: { x: number; y: number; color: string; up?: boolean }): JSX.Element =>
  <path d={up ? `M${x - 6},${y - 9}L${x + 6},${y - 9}L${x - 6},${y + 9}L${x + 6},${y + 9}Z` : `M${x - 9},${y - 6}L${x - 9},${y + 6}L${x + 9},${y - 6}L${x + 9},${y + 6}Z`} fill={color} stroke={PAPER} strokeWidth={0.8} />;
const Wire = ({ pts, color }: { pts: readonly Pt[]; color: string }): JSX.Element =>
  <g><path d={line(pts.slice(0, -1))} fill="none" stroke={color} strokeWidth={1.5} strokeDasharray="4 3" /><Thin from={pts[pts.length - 2]!} to={pts[pts.length - 1]!} color={color} width={1.5} /></g>;
const Thermo = ({ x, y, stuck = false }: { x: number; y: number; stuck?: boolean }): JSX.Element =>
  <g><circle cx={x} cy={y} r={9} fill={PAPER} stroke={stuck ? LOSS : INK} strokeWidth={stuck ? 2.4 : 1.2} /><T x={x} y={y + 4} size={10} bold fill={stuck ? LOSS : INK}>T</T></g>;
const Tag = ({ x, y, w = 72, color, children }: { x: number; y: number; w?: number; color: string; children: React.ReactNode }): JSX.Element =>
  <g><rect x={x} y={y - 12} width={w} height={24} rx={4} fill={PAPER} stroke={color} strokeWidth={1.8} /><T x={x + w / 2} y={y + 4} fill={color} bold>{children}</T></g>;

export function ReactorFigure(): JSX.Element {
  return (
    <Frame id="reactor" caption="The reactor and its four protections.  Solid lines: pipes.  Dashed lines: signals, from a thermometer to the valve that it moves.  1: the loop opens the cooling water.  2: the alarm calls the operator, who closes a valve in the feed by hand.  3: the trip closes another valve in the feed.  4: the relief valve needs no signal; the pressure itself opens it.">
      <svg viewBox="0 0 430 330" style={wide(640)} role="img" aria-label="Jacketed reactor with a cooling loop, an alarm for the operator, a trip on the feed and a relief valve">
        <rect x={128} y={176} width={134} height={104} rx={14} fill={COLD} opacity={0.25} stroke={COLD} />
        <rect x={140} y={142} width={110} height={126} rx={12} fill={PAPER} stroke={INK} strokeWidth={1.8} /><path d="M141,192H249V256Q249,267 238,267H152Q141,267 141,256Z" fill={HEAT} opacity={0.3} />
        <T x={185} y={228}>A + B → P</T><T x={185} y={244} fill={DIM}>and heat</T>
        <path d="M8,250H128" stroke={COLD} strokeWidth={4} /><path d="M128,196H40" stroke={COLD} strokeWidth={4} /><Thin from={[46, 196]} to={[24, 196]} color={COLD} width={4} /><Valve x={66} y={250} color={LOOP} /><T x={8} y={238} anchor="start" fill={COLD}>cooling</T><T x={8} y={270} anchor="start" fill={COLD}>water</T>
        <rect x={334} y={12} width={58} height={36} rx={6} fill={COLD} opacity={0.25} stroke={COLD} /><T x={363} y={34}>tank of B</T><path d="M363,48V112H222V142" fill="none" stroke={INK} strokeWidth={2.4} /><Valve x={363} y={76} color={ALARM} up /><Valve x={288} y={112} color={TRIP} />
        <path d="M166,142V62H100" fill="none" stroke={INK} strokeWidth={2.4} /><Valve x={166} y={96} color={RELIEF} up /><Thin from={[106, 62]} to={[84, 62]} width={2.4} /><rect x={18} y={44} width={64} height={36} rx={6} fill="none" stroke={INK} /><T x={50} y={66}>catch tank</T><L x={178} y={92} fill={RELIEF} bold>4 relief</L><L x={178} y={106} fill={RELIEF} bold>valve</L>
        {[[196, "3 trip", TRIP], [226, "2 alarm", ALARM], [256, "1 loop", LOOP]].map(([y, name, c]) => <g key={name}><line x1={250} x2={334} y1={y as number} y2={y as number} stroke={INK} strokeWidth={1.2} /><Thermo x={292} y={y as number} /><Tag x={334} y={y as number} color={c as string}>{name}</Tag></g>)}
        <Wire pts={[[352, 184], [352, 146], [288, 146], [288, 122]]} color={TRIP} /><Wire pts={[[406, 226], [420, 226], [420, 76], [374, 76]]} color={ALARM} /><Wire pts={[[370, 268], [370, 306], [66, 306], [66, 260]]} color={LOOP} />
        <L x={414} y={134} anchor="end" fill={ALARM}>operator</L>
      </svg>
    </Frame>
  );
}

// ---- 2. unreacted B in normal operation ---------------------------------------------------------------------------

const SAWS = [{ dt: 900, color: COLD }, { dt: 225, color: HEAT }, { dt: 60, color: LOSS }] as const;
export function SawFigure(): JSX.Element {
  const X = scale(0, 1, 46, 330), Y = scale(0, 4, 226, 28);
  return (
    <Frame id="saw" caption="Unreacted B in the vessel while the cooling works, for three times between two portions.  The horizontal axis is the part of the dosing that has passed, so that the three runs fit on one plot.  The temperature is 330 K in all three.">
      <svg viewBox="0 0 430 266" style={wide(640)} role="img" aria-label="Unreacted B during dosing at three rates">
        <Axes x0={46} x1={330} y0={226} y1={28} X={X} Y={Y} xt={range(0, 1, 0.25)} yt={range(0, 4, 1)} xname="part of the 16 portions' time" yname="unreacted B, mol" />
        {SAWS.map(({ dt, color }) => {
          const n = dosed(dt).normalB, total = 16 * dt, p = n.mol.map((v, i): Pt => [X((i * n.every) / total), Y(v)]).filter(([x]) => x <= 330.5), end = p.reduce((a, b) => (b[1] < a[1] ? b : a));
          return <g key={dt}><path d={line(p)} fill="none" stroke={color} strokeWidth={1.8} data-saw={dt} /><L x={336} y={(dt === 900 ? p[p.length - 1]![1] - 14 : end[1]) + 4} fill={color} bold>every {dt} s</L></g>;
        })}
      </svg>
    </Frame>
  );
}

// ---- 3. the clock of the batch ------------------------------------------------------------------------------------------

export function ClockFigure(): JSX.Element {
  const X = scale(0, 320, 46, 340), Y = scale(325, 400, 246, 40), c = curveOf(BATCH.curve).filter(([t, T]) => t <= 320 && T <= 399.9), [below, above] = split(c, BATCH.boilingPoint);
  const at = [{ t: BATCH.alarm, T: DECLARED.alarm, color: ALARM }, { t: BATCH.trip, T: DECLARED.trip, color: TRIP }, { t: BATCH.boils, T: BATCH.boilingPoint, color: LOSS }];
  return (
    <Frame id="clock" caption="Batch reactor, cooling lost at time zero.  The three dots are the alarm, the trip setting and the boiling point of the mass.  The arrow is the time between the alarm and the boiling point.  Dashed: a liquid that cannot boil, a hypothetical continuation.">
      <svg viewBox="0 0 430 286" style={wide(640)} role="img" aria-label="Temperature of the batch after the loss of cooling with the instants of alarm, trip setting and boiling point">
        <Axes x0={46} x1={340} y0={246} y1={40} X={X} Y={Y} xt={range(0, 300, 50)} yt={range(330, 400, 10)} xname="time after the loss of cooling, s" yname="temperature, K" />
        <Level y={Y(DECLARED.alarm)} x0={46} x1={340} color={ALARM} name="alarm" dash="5 4" dy={7} /><Level y={Y(DECLARED.trip)} x0={46} x1={340} color={TRIP} name="trip setting" dash="5 4" dy={0} /><Level y={Y(BATCH.boilingPoint)} x0={46} x1={340} color={LOSS} name="boiling point" />
        <path d={line(below.map(([t, v]): Pt => [X(t), Y(v)]))} fill="none" stroke={INK} strokeWidth={2.6} data-curve="clock" /><path d={line(above.map(([t, v]): Pt => [X(t), Y(v)]))} fill="none" stroke={DIM} strokeWidth={2} strokeDasharray="4 4" />
        {at.map((q) => <g key={q.t}><line x1={X(q.t)} x2={X(q.t)} y1={Y(q.T)} y2={246} stroke={q.color} strokeDasharray="2 3" /><circle cx={X(q.t)} cy={Y(q.T)} r={4.6} fill={q.color} stroke={PAPER} strokeWidth={1.2} /></g>)}
        <L x={X(BATCH.alarm) - 6} y={Y(335) - 10} anchor="end" fill={ALARM} bold>{f(BATCH.alarm, 0)} s</L><L x={X(BATCH.trip) - 6} y={Y(340) - 9} anchor="end" fill={TRIP} bold>{f(BATCH.trip, 0)} s</L><L x={X(BATCH.boils) - 7} y={Y(BATCH.boilingPoint) - 9} anchor="end" fill={LOSS} bold>{f(BATCH.boils, 0)} s</L>
        <line x1={X(BATCH.alarm)} x2={X(BATCH.alarm)} y1={Y(335)} y2={Y(354) - 5} stroke={ALARM} strokeDasharray="2 3" /><line x1={X(BATCH.boils)} x2={X(BATCH.boils)} y1={Y(354) - 5} y2={Y(354) + 5} stroke={LOSS} />
        <Thin from={[X(BATCH.alarm), Y(354)]} to={[X(BATCH.boils), Y(354)]} both color={INK} /><L x={X(110)} y={Y(354) - 7}>{f(BATCH_WINDOW, 0)} s to act</L>
      </svg>
    </Frame>
  );
}

// ---- 4. three ends of one story, and the window --------------------------------------------------------------------------------

export function StoriesFigure({ interval }: { interval: number }): JSX.Element {
  const d = dosed(interval), min = (s: number): number => s / 60, last = ((d.curve.free.T.length - 1) * d.curve.free.every) / 60, tick = [0.5, 1, 2, 5, 10, 20, 50].find((k) => last / k <= 7)!;
  const same = d.stopOnTrip.portions === d.lastUsefulPortions;
  const X = scale(0, last, 46, 336), Y = scale(328, 392, 256, 40), px = (c: readonly [number, number][]): Pt[] => c.filter(([, v]) => v <= 391.5).map(([t, v]) => [X(min(t)), Y(v)]), [below, above] = split(curveOf(d.curve.free), d.boilingPoint);
  return (
    <Frame id="stories" caption={`One portion every ${interval} s, cooling lost at time zero.  Red: nobody stops the feed, dashed once the mass should boil.  Blue: the feed stops at the last useful moment.  Violet: the trip stops the feed when the reactor crosses 340 K.  The shaded strip is the operator's window, from the alarm to the last useful moment.  The small teeth are portions at 330 K that fall into a hotter mass.${same ? "  Blue and violet coincide, because no portion is due between the two stops." : ""}`}>
      <svg viewBox="0 0 430 296" style={wide(660)} role="img" aria-label={`Temperature after the loss of cooling with one portion every ${interval} seconds, for three ends`}>
        <rect x={X(min(d.alarm))} width={X(min(d.deadline)) - X(min(d.alarm))} y={40} height={216} fill={HEAT} opacity={0.13} data-window={d.window} />
        <Axes x0={46} x1={336} y0={256} y1={40} X={X} Y={Y} xt={range(0, Math.floor(last / tick) * tick, tick)} yt={range(330, 390, 10)} xname="time after the loss of cooling, min" yname="temperature, K" />
        <Level y={Y(DECLARED.alarm)} x0={46} x1={336} color={ALARM} name="alarm" dash="5 4" dy={8} /><Level y={Y(DECLARED.trip)} x0={46} x1={336} color={TRIP} name="trip setting" dash="5 4" dy={0} /><Level y={Y(d.boilingPoint)} x0={46} x1={336} color={LOSS} name="boiling point" dy={-2} />
        <path d={line(px(curveOf(d.curve.last)))} fill="none" stroke={COLD} strokeWidth={2.2} data-curve="last" /><path d={line(px(curveOf(d.curve.trip)))} fill="none" stroke={TRIP} strokeWidth={2.2} strokeDasharray={same ? "7 7" : undefined} data-curve="trip" />
        <path d={line(px(below))} fill="none" stroke={LOSS} strokeWidth={2.2} data-curve="free" /><path d={line(px(above))} fill="none" stroke={LOSS} strokeWidth={1.8} strokeDasharray="4 4" />
        <L x={(X(min(d.alarm)) + X(min(d.deadline))) / 2} y={55} anchor="middle" fill={ALARM} bold>{f(d.window / 60, d.window < 1000 ? 1 : 0)} min</L>
      </svg>
      <Key items={[{ color: LOSS, name: "feed never stopped" }, { color: COLD, name: "stopped at the last useful moment" }, { color: TRIP, name: "stopped by the trip" }]} />
    </Frame>
  );
}

export function WindowFigure({ interval }: { interval: number }): JSX.Element {
  const X = scale(0, 5, 78, 372), lg = scale(0, Math.log10(200), 236, 34), Y = (v: number): number => lg(Math.log10(v)), rows = [...DOSED].reverse(), pts = [{ name: "batch", w: BATCH_WINDOW, id: 0 }, ...rows.map((d) => ({ name: `${d.interval} s`, w: d.window, id: d.interval }))];
  return (
    <Frame id="window" caption="The operator's window against the way the reactor is run.  The vertical axis is logarithmic.  For the dosed runs it is the time from the alarm to the last useful stop of the feed.  For the batch it is the time from the alarm to the boiling point, and stopping a feed would not help there.  The large dot is the run chosen above.">
      <svg viewBox="0 0 430 280" style={wide(640)} role="img" aria-label="Operator's window in minutes for the batch and five dosing intervals with lines at 10 and 40 minutes">
        <rect x={46} width={358} y={Y(10)} height={236 - Y(10)} fill={LOSS} opacity={0.08} />
        <Axes x0={46} x1={404} y0={236} y1={34} X={X} Y={Y} xt={[]} yt={[1, 2, 5, 10, 20, 50, 100, 200]} yname="window, min" />
        <line x1={46} x2={404} y1={Y(10)} y2={Y(10)} stroke={LOSS} strokeWidth={1.8} /><line x1={46} x2={404} y1={Y(40)} y2={Y(40)} stroke={FLOW} strokeWidth={1.8} /><L x={52} y={Y(10) - 5} fill={LOSS}>10 min: fails 1 in 10</L><L x={52} y={Y(40) - 5} fill={FLOW}>40 min: fails 1 in 100</L>
        {pts.map((p, i) => <g key={p.id}><circle cx={X(i)} cy={Y(p.w / 60)} r={p.id === interval ? 7.5 : 4.6} fill={p.id ? COLD : REJECT} data-window-of={p.id} /><L x={X(i)} y={Y(p.w / 60) + (p.id === 450 ? (p.id === interval ? -12 : -9) : p.id === interval ? 21 : 18)} anchor="middle" bold>{f(p.w / 60, p.w < 1000 ? 1 : 0)}</L><T x={X(i)} y={252}>{p.name}</T></g>)}
        <T x={404} y={269} anchor="end" fill={DIM}>time between two portions</T>
      </svg>
    </Frame>
  );
}

// ---- 5. the quench ---------------------------------------------------------------------------------------------------------------

export function QuenchFigure(): JSX.Element {
  const X = scale(0, 600, 42, 292), Y = scale(310, 410, 236, 34), M = scale(0, 30, 42, 292), YM = scale(330, 410, 236, 34), colors = [COLD, WORK, HEAT];
  const free = curveOf(BATCH.curve).map(([t, v]): Pt => [X(t), Y(v)]), mol = range(0, 30, 0.5);
  return (
    <Frame id="quench" caption={`Left: ${DECLARED.quench} mol of solvent at 293 K poured in 60, 120 and 240 s after the loss of cooling, and no quench (dashed).  Right: the final temperature by the first law against the solvent added, with the recorded runs as dots.  The 30 mol run had not finished: some B was left after 50 minutes.`}>
      <Panels>
        <svg viewBox="0 0 306 280" style={wide(440)} role="img" aria-label="Temperature against time for a quench at three instants">
          <Axes x0={42} x1={292} y0={236} y1={34} X={X} Y={Y} xt={range(0, 600, 100)} yt={range(310, 410, 20)} xname="time after the loss of cooling, s" yname="temperature, K" />
          <path d={line(free)} fill="none" stroke={DIM} strokeWidth={1.8} strokeDasharray="4 4" /><L x={X(330)} y={Y(404) + 14}>no quench</L>
          {BATCH.quenchByTime.filter((q) => q.at < BATCH.boils).map((q, i) => <g key={q.at}><path d={line(curveOf(q.curve).map(([t, v]): Pt => [X(t), Y(v)]))} fill="none" stroke={colors[i]} strokeWidth={2.2} data-quench={q.at} /><L x={X(q.at) + [3, 5, 5][i]!} y={Y(q.mixed) + [15, -6, 14][i]!} fill={colors[i]} bold>{q.at} s</L></g>)}
          <L x={292} y={Y(BATCH.quenchOnTrip.end) - 8} anchor="end">later all reach {f(BATCH.quenchOnTrip.end, 0)} K</L>
        </svg>
        <svg viewBox="0 0 306 280" style={wide(440)} role="img" aria-label="Final temperature and boiling point against the solvent added">
          <Axes x0={42} x1={292} y0={236} y1={34} X={M} Y={YM} xt={range(0, 30, 5)} yt={range(330, 410, 10)} xname="cold solvent added, mol" yname="temperature, K" />
          <path d={line(mol.map((m): Pt => [M(m), YM(quenchEnd(m))]))} fill="none" stroke={INK} strokeWidth={2.2} /><path d={line(mol.map((m): Pt => [M(m), YM(quenchBoils(m))]))} fill="none" stroke={LOSS} strokeWidth={2.2} />
          {BATCH.quenchByAmount.map((q) => <circle key={q.mol} cx={M(q.mol)} cy={YM(q.end)} r={4.2} fill={INK} stroke={PAPER} data-amount={q.mol} />)}
          <L x={M(29.5)} y={YM(quenchBoils(29)) - 8} anchor="end" fill={LOSS} bold>boiling point</L><L x={M(17.6)} y={YM(quenchEnd(17)) - 3}>final temperature</L><L x={M(2.4)} y={YM(quenchEnd(2.4)) - 6}>too small</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 6. one thermometer or three ----------------------------------------------------------------------------------------------------

const Wiring = ({ shared }: { shared: boolean }): JSX.Element => {
  const boxes = [["loop", LOOP], ["alarm", ALARM], ["trip", TRIP]] as const, at = (i: number): number => 52 + 98 * i;
  return (
    <svg viewBox="0 0 306 226" style={wide(420)} role="img" aria-label={shared ? "One stuck thermometer feeds the loop, the alarm and the trip" : "Three thermometers; the one of the loop is stuck"}>
      <T x={150} y={18} bold>{shared ? "one thermometer" : "three thermometers"}</T><rect x={14} y={30} width={272} height={34} rx={8} fill={HEAT} opacity={0.3} /><T x={270} y={51} anchor="end">reactor, getting hot</T>
      {shared ? <g><line x1={150} x2={150} y1={56} y2={104} stroke={LOSS} strokeWidth={1.8} /><path d="M52,128V104H248V128M150,104V128" fill="none" stroke={LOSS} strokeWidth={1.8} /><Thermo x={150} y={80} stuck /><L x={164} y={84} fill={LOSS} bold>stuck at 330 K</L></g>
        : <g>{boxes.map((_, i) => <g key={i}><line x1={at(i)} x2={at(i)} y1={56} y2={128} stroke={i ? INK : LOSS} strokeWidth={i ? 1.4 : 1.8} /><Thermo x={at(i)} y={92} stuck={!i} /></g>)}<L x={at(0) + 13} y={84} fill={LOSS} bold>stuck</L></g>}
      {boxes.map(([name, c], i) => { const dead = shared || !i; return <g key={name} data-credit={dead ? 0 : 1}><Tag x={at(i) - 38} y={140} w={76} color={dead ? REJECT : c}>{name}</Tag><T x={at(i)} y={172} fill={dead ? LOSS : INK}>{i ? (dead ? "silent" : "acts") : "water not opened"}</T><T x={at(i)} y={188} fill={DIM}>{i ? (dead ? "no credit" : "credit") : "the cause"}</T></g>; })}
      <T x={150} y={216} bold fill={shared ? LOSS : FLOW}>{shared ? "no layer left before the relief" : "two layers left before the relief"}</T>
    </svg>
  );
};
export function WiringFigure(): JSX.Element {
  return (
    <Frame id="wiring" caption="The same failure in two reactors: the thermometer of the control loop sticks at 330 K while the reactor gets hot.  Left: the alarm and the trip read that thermometer.  Right: each has its own.  Whether the operator then has time is the question of section 4.">
      <Panels><Wiring shared /><Wiring shared={false} /></Panels>
    </Frame>
  );
}

// ---- 7. the ladder -----------------------------------------------------------------------------------------------------------------------

export function LadderFigure({ of: l }: { of: Ladder }): JSX.Element {
  const fr = descend(l), ly = scale(-7, 0, 266, 38), Y = (v: number): number => ly(Math.log10(v)), w = 82, X = (i: number): number => 62 + w * i, colors = [REJECT, ALARM, TRIP, RELIEF], names = [l.cause, ...l.rungs.map((r) => r.name)];
  return (
    <Frame id="ladder" caption={`${l.label[0]!.toUpperCase()}${l.label.slice(1)}.  Frequency after each layer, on a logarithmic axis: one line of the grid is a factor of ten.  A layer that does not count is a step without a drop.  All frequencies and probabilities are illustrative, declared for this exercise.`}>
      <svg viewBox="0 0 430 312" style={wide(640)} role="img" aria-label={`Ladder of frequencies for ${l.label}`}>
        <text x={400} y={20} textAnchor="end" fontSize={12} fontStyle="italic" fill={LOSS} data-illustrative="">illustrative numbers</text>
        {range(-7, 0, 1).map((e) => <g key={e}><line x1={62} x2={400} y1={ly(e)} y2={ly(e)} stroke={DIM} strokeOpacity={0.22} /><T x={55} y={ly(e) + 4} anchor="end">{e ? sci(10 ** e, 0) : "1"}</T></g>)}
        <T x={18} y={24} anchor="start" fill={DIM}>frequency, 1/year</T><line x1={62} x2={62} y1={38} y2={266} stroke={INK} /><line x1={62} x2={400} y1={266} y2={266} stroke={INK} />
        {fr.map((v, i) => (
          <g key={i} data-rung={v}>
            {i > 0 && fr[i - 1] !== v && <Thin from={[X(i) + 8, Y(fr[i - 1]!)]} to={[X(i) + 8, Y(v)]} color={colors[i]} width={2.4} />}
            <line x1={X(i) + (i ? 8 : 0)} x2={X(i + 1) + (i < 3 ? 8 : 0)} y1={Y(v)} y2={Y(v)} stroke={i && fr[i - 1] === v ? REJECT : colors[i]} strokeWidth={5} strokeDasharray={i && fr[i - 1] === v ? "6 4" : undefined} />
            <L x={X(i) + w / 2 + 8} y={Y(v) - 8} anchor="middle" bold={i === 3}>{i === 0 ? sci(v) : i === 3 ? sci(v) : l.rungs[i - 1]!.pfd < 1 ? `× ${g(l.rungs[i - 1]!.pfd)}` : "× 1"}</L>
            {i === 3 && <L x={X(3) + w / 2 + 8} y={Y(v) + 18} anchor="middle" fill={l.rungs[2]!.pfd < 1 ? RELIEF : REJECT}>{`(× ${g(l.rungs[2]!.pfd)})`}</L>}
            <T x={X(i) + w / 2 + (i ? 4 : 0)} y={284} fill={colors[i]} bold>{names[i]!.split(" ")[0]}</T><T x={X(i) + w / 2 + (i ? 4 : 0)} y={298} fill={colors[i]} bold>{names[i]!.split(" ").slice(1).join(" ")}</T>
          </g>
        ))}
        <line x1={62} x2={400} y1={Y(TARGET)} y2={Y(TARGET)} stroke={INK} strokeWidth={1.8} strokeDasharray="3 3" /><L x={68} y={Y(TARGET) - 5}>target</L>
      </svg>
    </Frame>
  );
}

// ---- 8. the saw of a sleeping device -----------------------------------------------------------------------------------------------------------

export function SleepFigure(): JSX.Element {
  const X = scale(0, 10, 46, 330), Y = scale(0, 0.2, 226, 28), saw = (every: number): Pt[] => Array.from({ length: Math.round(10 / every) }, (_, k) => range(0, every, every / 10).map((t): Pt => [X(k * every + t), Y(failedBy(TRIP_RATE, t))])).flat();
  const rows = [{ T: 10, name: "never tested", color: LOSS }, { T: LATE_TEST, name: `every ${LATE_TEST} years`, color: HEAT }, { T: TEST_EVERY, name: "every year", color: COLD }];
  return (
    <Frame id="sleep" caption={`Chance that the trip is already dead, for ${g(TRIP_RATE)} unseen failures per year and three habits of testing.  Dashed: the average over the interval.  Declared numbers.`}>
      <svg viewBox="0 0 430 266" style={wide(640)} role="img" aria-label="Probability that a sleeping trip has failed against time for three test intervals">
        <Axes x0={46} x1={330} y0={226} y1={28} X={X} Y={Y} xt={range(0, 10, 2)} yt={range(0, 0.2, 0.05)} xname="time, years" yname="chance of being dead" />
        {rows.map((r) => { const top = failedBy(TRIP_RATE, r.T), avg = averagePfd(TRIP_RATE, r.T); return <g key={r.T}><path d={line(saw(r.T))} fill="none" stroke={r.color} strokeWidth={2.2} data-saw={r.T} />{r.T < 10 && <line x1={46} x2={330} y1={Y(avg)} y2={Y(avg)} stroke={r.color} strokeWidth={1.4} strokeDasharray="5 4" />}<L x={335} y={Y(r.T === 1 ? avg : top) + 4} fill={r.color} bold>{r.name}</L></g>; })}
        <L x={335} y={Y(averagePfd(TRIP_RATE, LATE_TEST)) + 4} fill={HEAT}>average {g(averagePfd(TRIP_RATE, LATE_TEST))}</L><L x={335} y={Y(averagePfd(TRIP_RATE, 1)) + 18} fill={COLD}>average {g(averagePfd(TRIP_RATE, 1))}</L>
      </svg>
    </Frame>
  );
}
