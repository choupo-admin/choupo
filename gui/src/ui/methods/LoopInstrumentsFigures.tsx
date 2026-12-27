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
  LoopInstrumentsFigures -- the drawings of the chapter `loop-instruments`
  (BACKLOG C1062), plain SVG on the shared marks.  Every curve is a recorded run
  of loopInstrumentsTable.json, except the exponentials of figure 1 and the angles of
  figure 3, which are page arithmetic of loopInstrumentsFacts.ts.  Every drawing is 300
  units wide or less, so that its letters stay at 12 pixels or more on a page of 390
  (BACKLOG C1096).
\*---------------------------------------------------------------------------*/

import {
  BASE, FILTERS, FILTER_LAGS, PUSH, LINE, NOISE, REMEDIES, REMEDY_IDS, STEP, WRONG, f, filterOf, halfTurn, limitedAt, pocket, samplingAt, speedOf, tops, turn, type FilterLag, type Lag, type RemedyId, type Speed,
} from "./loopInstrumentsFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end" }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end" }): JSX.Element =>
  <text x={x} y={y} fontSize={11} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;
const Curve = ({ p, color, width = 2.2, dash, opacity, id }: { p: readonly Pt[]; color: string; width?: number; dash?: string; opacity?: number; id?: string }): JSX.Element =>
  <path d={line(p)} fill="none" stroke={color} strokeWidth={width} strokeDasharray={dash} strokeOpacity={opacity} strokeLinejoin="round" data-curve={id} data-count={p.length} />;
const range = (a: number, b: number, d: number): number[] => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => Number((a + i * d).toFixed(6)));
/** A recorded column on its own clock: `at` is the time drawn for its first point. */
const record = (y: readonly number[], dt: number, X: (v: number) => number, Y: (v: number) => number, at = 0): Pt[] => y.map((v, i): Pt => [X(at + i * dt), Y(v)]);
/** A held variable as stairs; a value written at time t was set at the look before it. */
const stairs = (p: readonly Pt[]): Pt[] => p.flatMap((q, i): Pt[] => (i ? [[p[i - 1]![0], q[1]], q] : [q]));
const VESSEL = "a small vessel placed after the reactor";
const REACTOR = HEAT, READING = COLD;

// ---- 1. the loop and what stands in it ----------------------------------------------------------------------

const Box = ({ x, y, w, name, sub }: { x: number; y: number; w: number; name: string; sub: string }): JSX.Element =>
  <g><rect x={x} y={y} width={w} height={46} rx={5} fill="none" stroke={INK} strokeWidth={1.5} /><T x={x + w / 2} y={y + 20} bold>{name}</T><T x={x + w / 2} y={y + 36} fill={DIM}>{sub}</T></g>;
const Mark = ({ x, y, n }: { x: number; y: number; n: number }): JSX.Element =>
  <g data-mark={n}><circle cx={x} cy={y} r={9} fill={WORK} /><T x={x} y={y + 4} fill={PAPER} bold>{n}</T></g>;

export function LoopDrawing(): JSX.Element {
  return (
    <Frame id="drawing" caption="The loop.  The circles carry the number of the section that disturbs each place: 2 lag of the pocket, 3 length of the tube, 4 settings, 5 heat loss, 6 noise, 7 filter, 8 looks of the controller, 9 limit of the jacket.">
      <svg viewBox="0 0 300 236" style={wide(470)} role="img" aria-label="Block drawing of the loop: jacket, reactor, pocket, filter and controller, with the number of the section that disturbs each">
        <Box x={6} y={34} w={76} name="jacket" sub="gives heat" /><Box x={112} y={34} w={82} name="reactor" sub="temperature T" /><Box x={220} y={34} w={76} name="pocket" sub="thermometer" />
        <Box x={218} y={154} w={78} name="filter" sub="if there is one" /><Box x={76} y={154} w={106} name="controller" sub="holds the setpoint" />
        <Thin from={[82, 57]} to={[112, 57]} /><T x={97} y={50}>heat</T>
        <Thin from={[194, 57]} to={[220, 57]} /><T x={207} y={98}>sample</T>
        <Thin from={[261, 80]} to={[261, 154]} />
        <Thin from={[218, 177]} to={[182, 177]} /><T x={200} y={148}>reading</T>
        <path d="M76,177H44V86" fill="none" stroke={INK} strokeWidth={1.3} /><Thin from={[44, 100]} to={[44, 80]} /><T x={52} y={118} anchor="start">order</T>
        <Thin from={[129, 226]} to={[129, 200]} /><T x={137} y={220} anchor="start">setpoint</T>
        <Mark x={207} y={76} n={3} /><Mark x={236} y={22} n={2} /><Mark x={261} y={22} n={5} /><Mark x={286} y={22} n={6} /><Mark x={261} y={214} n={7} /><Mark x={90} y={142} n={4} /><Mark x={116} y={142} n={8} /><Mark x={44} y={22} n={9} />
      </svg>
    </Frame>
  );
}

/** The reactor left alone and the loop, both as parts of their final change. */
export function SpeedFigure({ speed }: { speed: Speed }): JSX.Element {
  const X = scale(0, 120, 46, 286), Y = scale(0, 1.1, 236, 34), { Kc, lambda } = speedOf(speed), part = 1 - Math.exp(-1), run = pocket(0).curve;
  const climb = (tau: number): Pt[] => range(0, 120, 1).map((t): Pt => [X(t), Y(1 - Math.exp(-t / tau))]);
  const drop = (tau: number, color: string): JSX.Element => <><line x1={X(tau)} x2={X(tau)} y1={Y(part)} y2={236} stroke={color} strokeDasharray="5 4" /><circle cx={X(tau)} cy={Y(part)} r={4.5} fill={color} stroke={PAPER} /></>;
  return (
    <Frame id="speed" caption={`Both curves are exponentials; each has done 63 % of its way after its own time.  Gray: the reactor after a step of the jacket with the controller off, ${f(BASE.tau, 1)} s.  Green: the loop after a step of the setpoint with Kc = ${f(Kc, 2)}, ${f(lambda, 1)} s.${speed === 1 ? "  The two are one curve." : ""}${speed === 4 ? "  Points: the engine's run with these settings." : ""}`}>
      <svg viewBox="0 0 300 276" style={wide(440)} role="img" aria-label={`The loop ${speed} times as fast as the reactor left alone`}>
        <Axes x0={46} x1={286} y0={236} y1={34} X={X} Y={Y} xt={range(0, 120, 20)} yt={range(0, 1, 0.2)} xname="time since the step, s" yname="part of the final change" />
        <path d={`M46,${Y(part)}H286`} fill="none" stroke={INK} strokeDasharray="2 4" /><L x={284} y={Y(part) + 14} anchor="end">63 %</L>
        <Curve p={climb(BASE.tau)} color={REJECT} width={2.6} id="alone" />{drop(BASE.tau, REJECT)}
        <Curve p={climb(lambda)} color={FLOW} width={speed === 1 ? 1.4 : 2.6} id="loop" />{drop(lambda, FLOW)}
        {speed === 4 ? run.T.map((v, i) => (i * run.dt <= 60 ? <circle key={i} cx={X(i * run.dt)} cy={Y((v - BASE.T) / STEP)} r={2.6} fill={HEAT} stroke={PAPER} strokeWidth={0.6} data-run={i} /> : null)) : null}
      </svg>
      <Key items={[{ color: REJECT, name: "reactor left alone" }, { color: FLOW, name: "loop" }, ...(speed === 4 ? [{ color: HEAT, name: "engine" }] : [])]} />
    </Frame>
  );
}

// ---- 2. a pocket between the reactor and the controller ---------------------------------------------------------

export function PocketFigure({ tau }: { tau: Lag }): JSX.Element {
  const p = pocket(tau), none = pocket(0), X = scale(0, 600, 46, 286), Y = scale(310, 345, 256, 34), top = tops(tau), U = scale(300, 355, 404, 300), c = p.curve;
  return (
    <Frame id="pocket" caption={tau ? `The setpoint moves at time 0.  The pocket, ${VESSEL}, has a residence time of ${tau} s.  The reactor is highest after ${top.reactor} s, ${f(p.stats.peak, 1)} K above the setpoint (dashed).  The reading is highest after ${top.reading} s, ${f(p.stats.peakSeen, 1)} K above it, where the two curves cross.  Gray: the reactor when the controller reads it directly.${p.stats.settles! > 600 ? `  This loop settles only after ${f(p.stats.settles!, 0)} s, beyond the drawing.` : ""}` : "The setpoint moves at time 0 and the controller reads the reactor directly.  Reading and reactor are the same curve."}>
      <svg viewBox="0 0 300 446" style={wide(470)} role="img" aria-label="Temperature of the reactor, reading of the pocket and temperature of the jacket after a setpoint change">
        <Axes x0={46} x1={286} y0={256} y1={34} X={X} Y={Y} xt={range(0, 600, 100)} yt={range(310, 345, 5)} yname="temperature, K" />
        <path d={`M46,${Y(BASE.setpoint)}H286`} fill="none" stroke={INK} strokeDasharray="6 4" />
        {tau ? <Curve p={record(none.curve.T, 2, X, Y)} color={REJECT} width={1.6} id="direct" /> : null}
        <Curve p={record(c.T, c.dt, X, Y)} color={REACTOR} width={2.6} id="T" />{tau ? <Curve p={record(c.pv, c.dt, X, Y)} color={READING} width={2.6} id="pv" /> : null}
        {tau ? ([[top.reactor, BASE.setpoint + p.stats.peak, REACTOR, "reactor"], [top.reading, BASE.setpoint + p.stats.peakSeen, READING, "reading"]] as const).map(([t, v, color, name]) => (
          <g key={name} data-top={name}><line x1={X(t)} x2={X(t)} y1={Y(v)} y2={256} stroke={color} strokeWidth={1.2} strokeDasharray="3 3" /><circle cx={X(t)} cy={Y(v)} r={4.5} fill={color} stroke={PAPER} /></g>)) : null}
        {tau ? <><L x={X(top.reactor) + 12} y={Y(BASE.setpoint + p.stats.peak) + 2} fill={REACTOR}>{`reactor highest: ${top.reactor} s`}</L><L x={X(top.reading) + 6} y={Y(310) - 5} fill={READING}>{`reading highest: ${top.reading} s`}</L></> : null}
        <Axes x0={46} x1={286} y0={404} y1={300} X={X} Y={U} xt={range(0, 600, 100)} yt={range(300, 350, 10)} xname="time, s" yname="jacket, K" />
        <Curve p={[[X(0), U(BASE.feedFrom)], [X(0), U(BASE.feedFrom + PUSH)], ...record(c.u.slice(1), c.dt, X, U, c.dt)]} color={FLOW} id="u" />
      </svg>
      <Key items={tau ? [{ color: REACTOR, name: "reactor" }, { color: READING, name: "reading on the panel" }, { color: REJECT, name: "reactor, no pocket" }, { color: FLOW, name: "jacket" }] : [{ color: REACTOR, name: "reactor and reading" }, { color: FLOW, name: "jacket" }]} />
    </Frame>
  );
}

// ---- 3. one vessel or five ------------------------------------------------------------------------------------------

export function LineFigure(): JSX.Element {
  const X = scale(0, 0.15, 50, 286), A = scale(-450, -90, 246, 34), n = LINE.taus.length, w = halfTurn(30, n)!, W = range(0, 0.15, 0.0025), X2 = scale(0, 600, 46, 286), Y = scale(280, 390, 246, 34), one = pocket(30).curve;
  const angle = (m: number): Pt[] => W.map((v): Pt => [X(v), A(-90 - turn(v, 30, m))]);
  return (
    <Frame id="line" caption={`Thirty seconds of liquid in one vessel and in a row of five, all placed after the reactor.  First plot, by hand: the angle of a wave after one trip round the loop; dotted, a true delay of 30 s.  Second plot: the reactor in the two runs, after the same setpoint change.`}>
      <Panels>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="Angle of the loop against frequency for one vessel, five vessels and a delay">
          <Axes x0={50} x1={286} y0={246} y1={34} X={X} Y={A} xt={range(0, 0.15, 0.03)} yt={range(-450, -90, 90)} xname="frequency, rad/s" yname="angle, degrees" />
          <path d={`M50,${A(-180)}H286`} fill="none" stroke={LOSS} strokeDasharray="6 4" /><L x={54} y={A(-180) + 14} fill={LOSS}>half a turn</L>
          <Curve p={angle(0)} color={INK} width={1.5} dash="2 4" id="delay" /><Curve p={angle(1)} color={COLD} width={2.6} id="one" /><Curve p={angle(n)} color={HEAT} width={2.6} id="five" />
          <circle cx={X(w)} cy={A(-180)} r={5} fill="none" stroke={INK} strokeWidth={2} />
          <L x={X(0.1)} y={A(-140)} fill={COLD}>one vessel</L><L x={X(0.105)} y={A(-222)} fill={HEAT}>five vessels</L><L x={X(0.113)} y={A(-318)} anchor="end">true delay</L>
        </svg>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="The reactor settles with one vessel and swings wider and wider with five">
          <Axes x0={46} x1={286} y0={246} y1={34} X={X2} Y={Y} xt={range(0, 600, 100)} yt={range(280, 380, 20)} xname="time, s" yname="temperature of the reactor, K" />
          <path d={`M46,${Y(BASE.setpoint)}H286`} fill="none" stroke={INK} strokeDasharray="6 4" />
          <Curve p={record(LINE.curve.T, LINE.curve.dt, X2, Y)} color={HEAT} id="line" /><Curve p={record(one.T, one.dt, X2, Y)} color={COLD} width={2.6} id="pocket" />
        </svg>
      </Panels>
      <Key items={[{ color: COLD, name: "one vessel of 30 s" }, { color: HEAT, name: "five vessels of 6 s" }]} />
    </Frame>
  );
}

// ---- 4. two remedies ---------------------------------------------------------------------------------------------------

export const REMEDY_NAME: Record<RemedyId, string> = { tight: "strong, as in section 2", gentle: "a quarter of the gain", derivative: "strong, with derivative action" };
export const REMEDY_COLOR: Record<RemedyId, string> = { tight: HEAT, gentle: FLOW, derivative: WORK };

export function RemedyFigure(): JSX.Element {
  const X = scale(0, 400, 46, 286), Y = scale(320, 334, 246, 34), X2 = scale(-40, 360, 46, 286), Y2 = scale(324.6, 325.9, 246, 34);
  return (
    <Frame id="remedies" caption={`Three controllers behind the same pocket of 30 s, ${VESSEL}.  Both plots show the reactor.  First plot: the setpoint moves at time 0.  Second plot: the feed becomes 10 K colder at time 0; the scale is ten times finer.`}>
      <Panels>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="Setpoint change with three controllers behind a pocket of thirty seconds">
          <Axes x0={46} x1={286} y0={246} y1={34} X={X} Y={Y} xt={range(0, 400, 100)} yt={range(320, 334, 2)} xname="time, s" yname="temperature of the reactor, K" />
          <path d={`M46,${Y(BASE.setpoint)}H286`} fill="none" stroke={INK} strokeDasharray="6 4" />
          {REMEDY_IDS.map((k) => <Curve key={k} p={record(REMEDIES[k].curve.T, 2, X, Y)} color={REMEDY_COLOR[k]} id={k} />)}
        </svg>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="The dip after a colder feed with the same three controllers">
          <Axes x0={46} x1={286} y0={246} y1={34} X={X2} Y={Y2} xt={range(0, 300, 100)} yt={range(324.6, 325.8, 0.2)} xname="time since the feed changed, s" yname="temperature of the reactor, K" />
          <path d={`M46,${Y2(BASE.setpoint)}H286`} fill="none" stroke={INK} strokeDasharray="6 4" />
          {REMEDY_IDS.map((k) => <Curve key={k} p={record(REMEDIES[k].feed.T, 2, X2, Y2, -40)} color={REMEDY_COLOR[k]} id={`${k}-feed`} />)}
        </svg>
      </Panels>
      <Key items={REMEDY_IDS.map((k) => ({ color: REMEDY_COLOR[k], name: REMEDY_NAME[k] }))} />
    </Frame>
  );
}

// ---- 5. a steady error ------------------------------------------------------------------------------------------------------

export function WrongFigure(): JSX.Element {
  const X = scale(325, 330, 104, 284), y = (i: number): number => 52 + 40 * i, base = 206;
  return (
    <Frame id="wrong" caption={`Four pockets, each ${VESSEL}, long after the setpoint change.  Blue: the reading, which the controller holds on the setpoint.  Orange: the reactor.`}>
      <svg viewBox="0 0 300 250" style={wide(470)} role="img" aria-label="The reading stands on the setpoint for every heat loss while the reactor stands above it">
        {range(325, 330, 1).map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={34} y2={base} stroke={DIM} strokeOpacity={0.22} /><T x={X(v)} y={base + 16}>{v}</T></g>)}
        <line x1={104} x2={284} y1={base} y2={base} stroke={INK} /><T x={284} y={base + 32} anchor="end" fill={DIM}>temperature, K</T>
        <T x={12} y={24} anchor="start" fill={DIM}>heat loss of the pocket, W/K</T>
        {WRONG.rows.map((r, i) => (
          <g key={r.loss} data-loss={r.loss}>
            <T x={94} y={y(i) + 4} anchor="end">{r.loss ? String(r.loss) : "none"}</T>
            <line x1={X(r.reading)} x2={X(r.T)} y1={y(i)} y2={y(i)} stroke={REACTOR} strokeWidth={2.4} />
            <circle cx={X(r.T)} cy={y(i)} r={7} fill={REACTOR} /><circle cx={X(r.reading)} cy={y(i)} r={r.loss ? 7 : 4} fill={READING} />
            {r.loss ? <L x={X((r.T + r.reading) / 2)} y={y(i) - 11} anchor="middle">{f(r.T - r.reading, 1)} K</L> : null}
          </g>
        ))}
      </svg>
      <Key items={[{ color: READING, name: "reading on the panel" }, { color: REACTOR, name: "reactor" }]} />
    </Frame>
  );
}

// ---- 6. noise ------------------------------------------------------------------------------------------------------------------

const NOISY = [["tight", "strong"], ["gentle", "a quarter of the gain"], ["derivative", "strong, with derivative"]] as const;

export function NoiseFigure(): JSX.Element {
  const X = scale(0, 240, 40, 252), rows = [{ k: "pv", name: "reading, K", d: [324, 327], t: [324, 325, 326, 327], c: READING, y: 36 }, { k: "u", name: "jacket, K", d: [318, 335], t: [320, 325, 330, 335], c: FLOW, y: 146 }, { k: "T", name: "reactor, K", d: [325, 328], t: [325, 326, 327, 328], c: REACTOR, y: 256 }] as const;
  return (
    <Frame id="noise" caption={`The same four minutes with three controllers.  Only the room around the pocket changes; the pocket is ${VESSEL}.  Each row has one scale for all three.  The reactor stands about 1.3 K above the reading, the steady error of section 5.`}>
      <Panels min={210}>
        {NOISY.map(([k, name]) => (
          <svg key={k} viewBox="0 0 264 378" style={wide(330)} role="img" aria-label={`Reading, jacket and reactor with noise, controller ${name}`} data-controller={k}>
            <T x={146} y={12} bold>{name}</T>
            {rows.map((r) => { const Y = scale(r.d[0], r.d[1], r.y + 78, r.y); return (
              <g key={r.k}>
                <Axes x0={40} x1={252} y0={r.y + 78} y1={r.y} X={X} Y={Y} xt={range(0, 240, 60)} yt={r.t} xname={r.k === "T" ? "time, s" : undefined} yname={r.name} />
                <Curve p={record(NOISE.rows[k].curve[r.k], 1, X, Y)} color={r.c} width={1.5} id={`${k}-${r.k}`} />
              </g>); })}
          </svg>
        ))}
      </Panels>
    </Frame>
  );
}

// ---- 7. the filter -----------------------------------------------------------------------------------------------------------------

export function FilterFigure({ tau }: { tau: FilterLag }): JSX.Element {
  const c = filterOf(tau).tight.curve, X = scale(0, 240, 46, 286), Y = scale(324, 329, 246, 34), Q = scale(0, 32, 46, 286), S = scale(0, 0.9, 246, 34);
  const spread = (who: "tight" | "gentle", what: "pv" | "T"): Pt[] => FILTERS.map((r): Pt => [Q(r.tau), S(r[who][what].sd)]);
  return (
    <Frame id="filter" caption={`First plot: four minutes with the strong controller and ${tau ? `a filter of ${tau} s, a second small vessel placed after the pocket` : "no filter"}.  Second plot: scatter (standard deviation) of reading and reactor for the four filters.  Full lines: strong controller.  Dashed: a quarter of the gain.`}>
      <Panels>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="Reading and reactor temperature with noise and the chosen filter">
          <Axes x0={46} x1={286} y0={246} y1={34} X={X} Y={Y} xt={range(0, 240, 60)} yt={range(324, 329, 1)} xname="time, s" yname="temperature, K" />
          <Curve p={record(c.T, c.dt, X, Y)} color={REACTOR} id="T" /><Curve p={record(c.pv, c.dt, X, Y)} color={READING} id="pv" />
        </svg>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="Scatter of the reading and of the reactor against the residence time of the filter">
          <Axes x0={46} x1={286} y0={246} y1={34} X={Q} Y={S} xt={[...FILTER_LAGS]} yt={range(0, 0.8, 0.2)} xname="residence time of the filter, s" yname="scatter, K" />
          <line x1={Q(tau)} x2={Q(tau)} y1={246} y2={34} stroke={REJECT} strokeDasharray="2 4" />
          {(["tight", "gentle"] as const).flatMap((who) => (["pv", "T"] as const).map((what) => { const p = spread(who, what), color = what === "T" ? REACTOR : READING; return (
            <g key={who + what}><Curve p={p} color={color} dash={who === "gentle" ? "6 4" : undefined} id={`${who}-${what}`} />{p.map(([x, y]) => <circle key={x} cx={x} cy={y} r={3.4} fill={color} />)}</g>); }))}
        </svg>
      </Panels>
      <Key items={[{ color: REACTOR, name: "reactor" }, { color: READING, name: "reading on the panel" }]} />
    </Frame>
  );
}

// ---- 8. the sample time ------------------------------------------------------------------------------------------------------------------

const LOOKS = [[1, FLOW], [10, COLD], [30, HEAT]] as const;

export function SamplingFigure(): JSX.Element {
  const X = scale(0, 180, 46, 286), Y = scale(316, 334, 216, 34), U = scale(305, 342, 380, 260);
  return (
    <Frame id="sampling" caption="The same controller, looking every 1, 10 and 30 s, reads the reactor itself.  Upper plot: the reactor, with the points at which the slowest controller looks.  Lower plot: the jacket, held between two looks.">
      <svg viewBox="0 0 300 422" style={wide(470)} role="img" aria-label="Reactor temperature and jacket staircase for three sample times">
        <Axes x0={46} x1={286} y0={216} y1={34} X={X} Y={Y} xt={range(0, 180, 30)} yt={range(316, 334, 3)} yname="temperature of the reactor, K" />
        <path d={`M46,${Y(BASE.setpoint)}H286`} fill="none" stroke={INK} strokeDasharray="6 4" />
        <Axes x0={46} x1={286} y0={380} y1={260} X={X} Y={U} xt={range(0, 180, 30)} yt={range(310, 340, 10)} xname="time, s" yname="jacket, K" />
        {LOOKS.map(([h, color]) => { const c = samplingAt(h).curve!; return (
          <g key={h} data-every={h}><Curve p={record(c.T, 1, X, Y)} color={color} id={`T-${h}`} /><Curve p={stairs(record(c.u, 1, X, U))} color={color} id={`u-${h}`} />
            {h === 30 ? range(0, 180, 30).map((t) => <circle key={t} cx={X(t)} cy={Y(c.T[t]!)} r={4} fill={color} stroke={PAPER} />) : null}</g>); })}
      </svg>
      <Key items={LOOKS.map(([h, color]) => ({ color, name: `every ${h} s` }))} />
    </Frame>
  );
}

// ---- 9. the jacket at its limit --------------------------------------------------------------------------------------------------------------

const CAPS = [[420, FLOW, "no limit in reach"], [330, COLD, "at most 330 K"], [326, HEAT, "at most 326 K"]] as const;

export function LimitFigure(): JSX.Element {
  const X = scale(0, 120, 46, 286), X2 = scale(-40, 240, 52, 286), parts = [
    { id: "start", X, x0: 46, xt: range(0, 120, 30), at: 0, dt: 1, y: [320, 326] as const, yt: range(320, 326, 1), u: [320, 342] as const, ut: range(320, 340, 5), xname: "time, s", name: "after the setpoint change" },
    { id: "feed", X: X2, x0: 52, xt: range(0, 240, 60), at: -40, dt: 2, y: [325.2, 325.5] as const, yt: range(325.2, 325.5, 0.1), u: [324.8, 326.6] as const, ut: range(325, 326.5, 0.5), xname: "time since the feed changed, s", name: "after the feed gets colder" }] as const;
  return (
    <Frame id="limit" caption="Three limits for the jacket.  First pair of plots: the setpoint moves at time 0.  Second pair, with much finer scales: the feed becomes 10 K colder.  There the first two runs are one curve, and with a limit of 326 K the reactor does not come back to the setpoint (dashed).">
      <Panels>
        {parts.map((w) => { const Y = scale(w.y[0], w.y[1], 196, 34), U = scale(w.u[0], w.u[1], 366, 244); return (
          <svg key={w.id} viewBox="0 0 300 406" style={wide(460)} role="img" aria-label={`Reactor and jacket ${w.name} for three limits of the jacket`}>
            <Axes x0={w.x0} x1={286} y0={196} y1={34} X={w.X} Y={Y} xt={w.xt} yt={w.yt} yname="temperature of the reactor, K" />
            <path d={`M${w.x0},${Y(BASE.setpoint)}H286`} fill="none" stroke={INK} strokeDasharray="6 4" />
            <Axes x0={w.x0} x1={286} y0={366} y1={244} X={w.X} Y={U} xt={w.xt} yt={w.ut} xname={w.xname} yname="jacket, K" />
            {CAPS.map(([high, color]) => { const c = limitedAt(high)[w.id]!; return <g key={high} data-cap={high}><Curve p={record(c.T, w.dt, w.X, Y, w.at)} color={color} /><Curve p={stairs(record(c.u, w.dt, w.X, U, w.at))} color={color} /></g>; })}
          </svg>); })}
      </Panels>
      <Key items={CAPS.map(([, color, name]) => ({ color, name }))} />
    </Frame>
  );
}
