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
  PlantTestFigures -- the drawings of the chapter `plant-test` (BACKLOG C1062),
  plain SVG on the shared marks.  Every curve is a recorded run of
  plantTestTable.json; the model lines, the crossings and the rebuilt step
  response come from plantTestFacts.ts.  Every drawing is 300 units wide, so that its
  letters stay at 12 pixels or more on a page of 390 (BACKLOG C1096).
\*---------------------------------------------------------------------------*/

import {
  ANALYZER, BASE, CURVE, FEED, FIT, GUESSES, HOT, LOOPS, ONE_KELVIN, PULSES, REBUILT, RISE, RULES, RULE_NAME, SETPOINT, SIZES, STEP_K, T35, T85, f, guessed, model, normal, spoiled, type FeedSwing, type Guess, type RuleId,
} from "./plantTestFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end" }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end" }): JSX.Element =>
  <text x={x} y={y} fontSize={11} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;
const Curve = ({ p, color, width = 2.2, dash, opacity, id }: { p: readonly Pt[]; color: string; width?: number; dash?: string; opacity?: number; id?: string }): JSX.Element =>
  <path d={line(p)} fill="none" stroke={color} strokeWidth={width} strokeDasharray={dash} strokeOpacity={opacity} strokeLinejoin="round" data-curve={id} data-count={p.length} />;
const range = (a: number, b: number, d: number): number[] => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => Number((a + i * d).toFixed(6)));
/** A record sampled every dt seconds from t0, cut to the times [a, b]. */
const record = (y: readonly number[], dt: number, X: (v: number) => number, Y: (v: number) => number, a: number, b: number, t0 = 0): Pt[] =>
  y.flatMap((v, i): Pt[] => { const t = t0 + i * dt; return t >= a && t <= b ? [[X(t), Y(v)]] : []; });
/** A record of a held variable, drawn as stairs. */
const stairs = (p: readonly Pt[]): Pt[] => p.flatMap((q, i): Pt[] => (i ? [[q[0], p[i - 1]![1]], q] : [q]));
export const RULE_COLOR: Record<RuleId, string> = { zn: HEAT, cc: WORK, imc: FLOW };

// ---- 1. the record to be read with a ruler -------------------------------------------------------------

export function RulerFigure(): JSX.Element {
  const X = scale(-200, 1400, 50, 286), U = scale(318, 326, 104, 30), Y = scale(1.6, 2.3, 400, 156), marks = [0, 400, 800, 1200];
  return (
    <Frame id="ruler" caption="The test.  Upper plot: the jacket, moved once by 5 K at time 0.  Lower plot: B in the reactor.  The fine lines are 20 s and 0.02 mol % apart; every fifth upright one is stronger.">
      <svg viewBox="0 0 300 440" style={wide(470)} role="img" aria-label="Jacket temperature stepped once and the composition of the reactor climbing smoothly to a new value">
        <Axes x0={50} x1={286} y0={104} y1={30} X={X} Y={U} xt={marks} yt={[320, 325]} yname="jacket, K" />
        <Curve p={[[X(-200), U(320)], [X(0), U(320)], [X(0), U(325)], [X(1400), U(325)]]} color={HEAT} id="jacket" />
        {range(-200, 1400, 20).map((t) => <line key={t} x1={X(t)} x2={X(t)} y1={156} y2={400} stroke={DIM} strokeOpacity={t % 100 ? 0.14 : 0.42} strokeWidth={0.8} />)}
        {range(1.6, 2.3, 0.02).map((v) => <line key={v} x1={50} x2={286} y1={Y(v)} y2={Y(v)} stroke={DIM} strokeOpacity={0.14} strokeWidth={0.8} />)}
        <Axes x0={50} x1={286} y0={400} y1={156} X={X} Y={Y} xt={marks} yt={range(1.6, 2.3, 0.1)} xname="time since the step, s" yname="B in the reactor, mol %" />
        <Curve p={[[X(-200), Y(BASE.x)], ...record(CURVE.x, CURVE.dt, X, Y, 0, 1400)]} color={COLD} width={2.6} id="composition" />
      </svg>
    </Frame>
  );
}

// ---- 2. two crossings and the fitted model ------------------------------------------------------------------

export function CrossingsFigure(): JSX.Element {
  const X = scale(0, 1200, 46, 286), Y = scale(0, 1, 266, 36), y = normal("x"), at = [[T35, 0.353, "35.3 %"], [T85, 0.853, "85.3 %"]] as const;
  return (
    <Frame id="crossings" caption={`The same record as a part of its final change.  Points: the record, one in four.  Line: the fitted model, which stands still for ${f(FIT.theta, 0)} s and then climbs.  Circles: the two crossings.`}>
      <svg viewBox="0 0 300 308" style={wide(470)} role="img" aria-label="Normalized composition with the fitted model and the crossings of 35.3 and 85.3 percent">
        <Axes x0={46} x1={286} y0={266} y1={36} X={X} Y={Y} xt={range(0, 1200, 300)} yt={range(0, 1, 0.2)} xname="time since the step, s" yname="part of the final change" />
        <Curve p={[[X(0), Y(0)], ...range(Math.round(FIT.theta), 1200, 2).map((t): Pt => [X(t), Y(model(t, FIT.tau, FIT.theta))])]} color={HEAT} id="model" />
        {y.map((v, i) => (i % 4 === 0 && i * CURVE.dt <= 1200 ? <circle key={i} cx={X(i * CURVE.dt)} cy={Y(v)} r={2} fill={COLD} /> : null))}
        {at.map(([t, v, name]) => (
          <g key={name} data-crossing={t.toFixed(1)}>
            <path d={`M46,${Y(v)}H${X(t)}V266`} fill="none" stroke={INK} strokeDasharray="5 4" /><circle cx={X(t)} cy={Y(v)} r={5.5} fill="none" stroke={INK} strokeWidth={2} />
            <L x={X(t) + 10} y={Y(v) + 14}>{name}</L><L x={X(t) + 6} y={258}>{f(t, 2)} s</L>
          </g>
        ))}
      </svg>
      <Key items={[{ color: COLD, name: "record" }, { color: HEAT, name: "fitted model" }]} />
    </Frame>
  );
}

// ---- 3. two lags in a row --------------------------------------------------------------------------------------

export function LagsFigure(): JSX.Element {
  const X = scale(0, 300, 46, 286), Y = scale(0, 1, 246, 36);
  return (
    <Frame id="lags" caption="The first five minutes after the step.  Both answers are drawn as parts of their own final change.">
      <svg viewBox="0 0 300 288" style={wide(470)} role="img" aria-label="Temperature and composition of the reactor after the same step: the first leaves at full slope, the second starts flat">
        <Axes x0={46} x1={286} y0={246} y1={36} X={X} Y={Y} xt={range(0, 300, 60)} yt={range(0, 1, 0.2)} xname="time since the step, s" yname="part of the final change" />
        <Curve p={record(normal("T"), CURVE.dt, X, Y, 0, 300)} color={HEAT} width={2.6} id="T" /><Curve p={record(normal("x"), CURVE.dt, X, Y, 0, 300)} color={COLD} width={2.6} id="x" />
        <L x={X(82)} y={Y(0.84)} fill={HEAT}>temperature of the liquid</L><L x={X(175)} y={Y(0.33)} fill={COLD}>composition</L>
      </svg>
    </Frame>
  );
}

// ---- 4. four dead times for one record ---------------------------------------------------------------------------------

export function GuessFigure({ theta }: { theta: Guess }): JSX.Element {
  const X = scale(0, 150, 46, 286), Y = scale(0, 0.5, 246, 34), Q = scale(0, 40, 46, 286), R = scale(0, 160, 246, 34), at = guessed(theta), y = normal("x");
  return (
    <Frame id="guess" caption={`One record, four readings of the wait.  First plot: the first 150 s; the points are the record, the line is the model with θ = ${theta} s and τ = ${f(at.tau, 0)} s.  The largest distance between them is ${f(100 * at.gap, 1)} % of the change.  Second plot: the gain that Ziegler and Nichols then ask for, ${f(at.Kc, 0)} K per mol %.`}>
      <Panels>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label={`The start of the record and the model with a dead time of ${theta} s`}>
          <Axes x0={46} x1={286} y0={246} y1={34} X={X} Y={Y} xt={range(0, 150, 30)} yt={range(0, 0.5, 0.1)} xname="time since the step, s" yname="part of the final change" />
          <Curve p={[[X(0), Y(0)], ...range(theta, 150, 2).map((t): Pt => [X(t), Y(model(t, at.tau, theta))])]} color={HEAT} id="model" />
          {y.map((v, i) => (i * CURVE.dt <= 150 ? <circle key={i} cx={X(i * CURVE.dt)} cy={Y(v)} r={2.6} fill={COLD} stroke={PAPER} strokeWidth={0.6} /> : null))}
        </svg>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="The gain of Ziegler and Nichols falls steeply as the dead time grows">
          <Axes x0={46} x1={286} y0={246} y1={34} X={Q} Y={R} xt={range(0, 40, 10)} yt={range(0, 160, 40)} xname="dead time read, s" yname="gain Kc, K per mol %" />
          <Curve p={range(14, 40, 1).map((v): Pt => [Q(v), R(guessed(v).Kc)])} color={DIM} width={1.6} id="gain" />
          {GUESSES.map((v) => <circle key={v} cx={Q(v)} cy={R(guessed(v).Kc)} r={v === theta ? 6 : 3.6} fill={v === theta ? HEAT : DIM} stroke={PAPER} data-guess={v} />)}
          <L x={Q(theta) + 9} y={R(at.Kc) - 7} fill={HEAT}>{f(at.Kc, 0)}</L>
        </svg>
      </Panels>
      <Key items={[{ color: COLD, name: "record" }, { color: HEAT, name: "model with the chosen θ" }]} />
    </Frame>
  );
}

// ---- 5. the loop closed with each rule -----------------------------------------------------------------------------

/** Two windows on the same runs, the second with finer scales: the colder feed moves the composition by hundredths. */
const WINDOWS = [
  { id: "setpoint", from: 0, to: 800, dt: 200, y: [1.6, 2.6, 0.2], u: [300, 370, 10], name: "the setpoint moves" },
  { id: "feed", from: 1400, to: 2600, dt: 300, y: [2.18, 2.23, 0.01], u: [324, 327, 1], name: "the feed gets colder" },
] as const;

export function LoopFigure({ rule }: { rule: RuleId }): JSX.Element {
  const order = [...RULES.filter((r) => r !== rule), rule];
  return (
    <Frame id="loop" caption={`The loop closed with each set of settings; drawn strongly: ${RULE_NAME[rule]}.  Above: composition, with the setpoint dashed.  Below: the jacket.  First plots: the setpoint moves at time 0.  Second plots: the feed becomes 5 K colder at ${FEED.at} s; their scales are far finer, 0.05 mol % and 3 K from bottom to top.`}>
      <Panels>
        {WINDOWS.map((w) => {
          const X = scale(w.from, w.to, 46, 286), Y = scale(w.y[0], w.y[1], 206, 34), U = scale(w.u[0], w.u[1], 376, 254);
          return (
            <svg key={w.id} viewBox="0 0 300 416" style={wide(460)} role="img" aria-label={`Composition and jacket of the closed loop when ${w.name}`}>
              <Axes x0={46} x1={286} y0={206} y1={34} X={X} Y={Y} xt={range(w.from, w.to, w.dt)} yt={range(w.y[0], w.y[1], w.y[2])} yname="B in the reactor, mol %" />
              <Axes x0={46} x1={286} y0={376} y1={254} X={X} Y={U} xt={range(w.from, w.to, w.dt)} yt={range(w.u[0], w.u[1], w.u[2])} xname="time, s" yname="jacket, K" />
              {w.id === "feed" ? <><line x1={X(FEED.at)} x2={X(FEED.at)} y1={34} y2={376} stroke={REJECT} strokeDasharray="2 4" /><L x={X(FEED.at) + 5} y={48} fill={REJECT}>feed 5 K colder</L></> : null}
              <path d={`M46,${Y(SETPOINT)}H286`} fill="none" stroke={INK} strokeDasharray="6 4" />
              {order.map((r) => { const o = r === rule, style = { color: RULE_COLOR[r], width: o ? 2.8 : 1.4, opacity: o ? 1 : 0.55 }; return (
                <g key={r} data-rule={r}>
                  <Curve p={record(LOOPS[r].x, 5, X, Y, w.from, w.to)} {...style} />
                  <Curve p={[...(w.from ? [] : [[X(0), U(320)] as Pt]), ...record(LOOPS[r].u, 5, X, U, Math.max(5, w.from), w.to)]} {...style} />
                </g>); })}
            </svg>);
        })}
      </Panels>
      <Key items={RULES.map((r) => ({ color: RULE_COLOR[r], name: RULE_NAME[r] }))} />
    </Frame>
  );
}

// ---- 6. through the analyzer -------------------------------------------------------------------------------------------

export function AnalyzerTestFigure(): JSX.Element {
  const X = scale(0, 600, 46, 286), Y = scale(0, 1, 226, 36), seen = ANALYZER.curve.x.map((v) => (v - BASE.x) / RISE);
  return (
    <Frame id="analyzer-test" caption="The same step read twice: at the reactor and at the end of the sample line.  Dashed: the model fitted to the second reading.">
      <svg viewBox="0 0 300 268" style={wide(470)} role="img" aria-label="The reaction curve at the reactor and the same curve about sixty seconds later at the analyzer">
        <Axes x0={46} x1={286} y0={226} y1={36} X={X} Y={Y} xt={range(0, 600, 100)} yt={range(0, 1, 0.2)} xname="time since the step, s" yname="part of the final change" />
        <Curve p={record(normal("x"), CURVE.dt, X, Y, 0, 600)} color={COLD} id="reactor" /><Curve p={record(seen, ANALYZER.curve.dt, X, Y, 0, 600)} color={HEAT} id="analyzer" />
        <Curve p={range(Math.round(ANALYZER.fit.theta), 600, 4).map((t): Pt => [X(t), Y(model(t, ANALYZER.fit.tau, ANALYZER.fit.theta))])} color={INK} width={1.3} dash="5 4" />
        <L x={X(220)} y={Y(0.68)} fill={COLD} anchor="end">at the reactor</L><L x={X(330)} y={Y(0.5)} fill={HEAT}>at the analyzer</L>
      </svg>
    </Frame>
  );
}

export function AnalyzerLoopFigure(): JSX.Element {
  const o = ANALYZER.old, X = scale(0, 900, 46, 286), Y = scale(-0.4, 0.9, 246, 34), X2 = scale(0, 1500, 46, 286), Y2 = scale(1.6, 2.8, 246, 34);
  return (
    <Frame id="analyzer-loop" caption={`The loop closed through the analyzer.  First plot: the old settings after a setpoint change of ${o.step} mol %; the red numbers are heights above the setpoint, and the curve ends where the reactor falls below 300 K.  Second plot: the settings from the new test, after the full change of the setpoint.  Both show the reactor, not the analyzer.`}>
      <Panels>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="With the old settings each swing of the composition is larger than the one before">
          <Axes x0={46} x1={286} y0={246} y1={34} X={X} Y={Y} xt={range(0, 900, 150)} yt={range(-0.4, 0.8, 0.2)} xname="time, s" yname="change of B, mol %, old settings" />
          <line x1={46} x2={286} y1={Y(o.step)} y2={Y(o.step)} stroke={INK} strokeDasharray="6 4" /><Curve p={record(o.dx, o.dt, X, Y, 0, 900)} color={LOSS} width={2.4} id="old" />
          {o.peaks.map(([t, v], i) => <L key={t} x={X(t!) - 6} y={Y(v!) + (i === 2 ? 4 : -7)} anchor={i === 2 ? "end" : "middle"} fill={LOSS}>{f(v! - o.step, 2)}</L>)}
          <circle cx={X(o.dt * (o.dx.length - 1))} cy={Y(o.dx[o.dx.length - 1]!)} r={4} fill={LOSS} />
        </svg>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="With the new settings the composition settles at the setpoint for all three rules">
          <Axes x0={46} x1={286} y0={246} y1={34} X={X2} Y={Y2} xt={range(0, 1500, 300)} yt={range(1.6, 2.8, 0.2)} xname="time, s" yname="B in the reactor, mol %, new settings" />
          <line x1={46} x2={286} y1={Y2(SETPOINT)} y2={Y2(SETPOINT)} stroke={INK} strokeDasharray="6 4" />
          {RULES.map((r) => <Curve key={r} p={record(ANALYZER.loops[r].x, 5, X2, Y2, 0, 1500)} color={RULE_COLOR[r]} id={r} />)}
        </svg>
      </Panels>
      <Key items={RULES.map((r) => ({ color: RULE_COLOR[r], name: `${RULE_NAME[r]}, new test` }))} />
    </Frame>
  );
}

// ---- 7. the pulses --------------------------------------------------------------------------------------------------------

export function PulsesFigure(): JSX.Element {
  const end = 3810, X = scale(0, end, 46, 286), U = scale(316, 324, 104, 42), Y = scale(1.5, 1.9, 246, 146), S = scale(0, 900, 46, 286), V = scale(0, 0.11, 246, 34), rise = CURVE.x.map((v) => (v - BASE.x) / STEP_K);
  return (
    <Frame id="pulses" caption="First plot: the first round of the list, 127 moves of 30 s, and the composition that answers; the average reads the second round, when the quiet start is forgotten.  Second plot: the answer to a step of 1 K.  Points: rebuilt from the pulses.  Lines: measured with one step of 1 K and one of 5 K, each divided by its size.">
      <Panels>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="Jacket pulses of plus and minus 2.5 K and the small movements of the composition">
          <Axes x0={46} x1={286} y0={104} y1={42} X={X} Y={U} xt={range(0, 3600, 600)} yt={[317.5, 322.5]} yname="jacket, K" grid={false} />
          <Curve p={stairs(record(PULSES.u, PULSES.bit, X, U, 0, end))} color={HEAT} width={1.2} id="jacket" />
          <Axes x0={46} x1={286} y0={246} y1={146} X={X} Y={Y} xt={range(0, 3600, 600)} yt={range(1.5, 1.9, 0.1)} xname="time, s" yname="B in the reactor, mol %" />
          <line x1={46} x2={286} y1={Y(BASE.x)} y2={Y(BASE.x)} stroke={INK} strokeDasharray="6 4" /><Curve p={record(PULSES.x, PULSES.bit, X, Y, 0, end)} color={COLD} width={1.8} id="composition" />
        </svg>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="The step response rebuilt from the pulses lies on the response to a small step">
          <Axes x0={46} x1={286} y0={246} y1={34} X={S} Y={V} xt={range(0, 900, 150)} yt={range(0, 0.1, 0.02)} xname="time since the step, s" yname="rise of B, mol % per K" />
          <Curve p={record(rise, CURVE.dt, S, V, 0, 900)} color={HEAT} id="five" /><Curve p={record(ONE_KELVIN.rise, ONE_KELVIN.dt, S, V, 0, 900)} color={INK} width={1.6} id="one" />
          {REBUILT.filter(([t]) => t <= 900).map(([t, v]) => <circle key={t} cx={S(t)} cy={V(v)} r={3.2} fill={COLD} stroke={PAPER} data-rebuilt={v.toFixed(5)} />)}
          <L x={S(420)} y={V(0.092)} fill={HEAT} anchor="end">step of 5 K</L><L x={S(480)} y={V(0.064)}>step of 1 K,</L><L x={S(480)} y={V(0.064) + 14} fill={COLD}>and the pulses</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 8. a restless feed ------------------------------------------------------------------------------------------------------

export function SpoiledFigure({ feed }: { feed: FeedSwing }): JSX.Element {
  const s = spoiled(feed), X = scale(-300, 1500, 46, 286), Y = scale(1.6, 2.4, 246, 34), Q = scale(0, 80, 46, 286), R = scale(160, 360, 246, 34);
  return (
    <Frame id="spoiled" caption={`${feed ? `Feed temperature jumping by ${feed} K up and down.` : "Quiet feed."}  First plot: one test, its record and the fitted model.  Second plot: ${feed ? "dead time and time constant read on 31 days; the cross is the test with a quiet feed." : "the numbers read with a quiet feed, the same on every day."}`}>
      <Panels>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="Record of one step test with the fitted model">
          <Axes x0={46} x1={286} y0={246} y1={34} X={X} Y={Y} xt={range(-300, 1500, 300)} yt={range(1.6, 2.4, 0.2)} xname="time since the step, s" yname="B in the reactor, mol %" />
          <Curve p={record(s.x, s.dt, X, Y, -300, 1500, -500)} color={COLD} width={2.4} id="record" />
          <Curve p={[[X(-300), Y(s.start)], [X(s.fit.theta), Y(s.start)], ...range(0, 1480, 10).map((t): Pt => [X(s.fit.theta + t), Y(s.start + s.fit.K * STEP_K * model(t, s.fit.tau, 0))]).filter(([x]) => x <= 286)]} color={HEAT} width={1.7} dash="6 3" id="model" />
        </svg>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="Dead times and time constants read from thirty-one tests">
          <Axes x0={46} x1={286} y0={246} y1={34} X={Q} Y={R} xt={range(0, 80, 20)} yt={range(160, 360, 40)} xname="apparent dead time, s" yname="time constant, s" />
          {s.days?.theta.map((v, i) => <circle key={i} cx={Q(v)} cy={R(s.days!.tau[i]!)} r={4} fill={COLD} fillOpacity={0.65} stroke={PAPER} data-day={i + 1} />)}
          <path d={`M${Q(FIT.theta) - 7},${R(FIT.tau)}h14M${Q(FIT.theta)},${R(FIT.tau) - 7}v14`} stroke={LOSS} strokeWidth={2.6} fill="none" />
        </svg>
      </Panels>
      <Key items={[{ color: COLD, name: "record; one day" }, { color: HEAT, name: "fitted model" }, { color: LOSS, name: "quiet feed" }]} />
    </Frame>
  );
}

// ---- 9. other states ------------------------------------------------------------------------------------------------------------

export function StatesFigure(): JSX.Element {
  const X = scale(318, 343, 46, 286), Y = scale(1.5, 5.5, 246, 34), pts: [number, number][] = [[320, BASE.x], ...SIZES.map((s): [number, number] => [320 + s.du, s.xEnd]), [341, HOT.x + HOT.fit.K]];
  const X2 = scale(0, 600, 46, 286), Y2 = scale(0, 0.35, 246, 34), zn = HOT.loops.zn;
  const chord = (to: number, color: string): JSX.Element => { const s = SIZES.find((q) => q.du === to)!; return <line x1={X(320)} y1={Y(BASE.x)} x2={X(320 + to)} y2={Y(s.xEnd)} stroke={color} strokeWidth={2} data-chord={to} />; };
  return (
    <Frame id="states" caption={`First plot: the composition at rest for seven jacket temperatures; the straight lines are the gains read with steps of 5 K and 20 K.  Second plot: a setpoint change of ${HOT.step} mol % at two states, with the same Ziegler and Nichols settings.`}>
      <Panels>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="Steady composition against jacket temperature, a curve that bends upward, with two chords">
          <Axes x0={46} x1={286} y0={246} y1={34} X={X} Y={Y} xt={range(320, 340, 5)} yt={range(2, 5, 1)} xname="jacket, K" yname="B in the reactor at rest, mol %" />
          {chord(20, HEAT)}{chord(5, FLOW)}
          {pts.map(([u, v]) => <circle key={u} cx={X(u)} cy={Y(v)} r={4} fill={COLD} stroke={PAPER} />)}
          <L x={X(330)} y={Y(3.75)} anchor="end" fill={HEAT}>step of 20 K</L><L x={X(326)} y={Y(2.05)} fill={FLOW}>step of 5 K</L>
        </svg>
        <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label="The same settings overshoot more at the hotter state">
          <Axes x0={46} x1={286} y0={246} y1={34} X={X2} Y={Y2} xt={range(0, 600, 100)} yt={range(0, 0.3, 0.1)} xname="time, s" yname="change of B, mol %" />
          <line x1={46} x2={286} y1={Y2(HOT.step)} y2={Y2(HOT.step)} stroke={INK} strokeDasharray="6 4" />
          <Curve p={record(zn.base.x.map((v) => v - BASE.x), 5, X2, Y2, 0, 600)} color={COLD} id="base" /><Curve p={record(zn.hot.x.map((v) => v - HOT.x), 5, X2, Y2, 0, 600)} color={HEAT} id="hot" />
          <L x={X2(125)} y={Y2(0.315)} fill={HEAT}>jacket at 340 K</L><L x={X2(170)} y={Y2(0.262)} fill={COLD}>jacket at 320 K</L>
        </svg>
      </Panels>
    </Frame>
  );
}
