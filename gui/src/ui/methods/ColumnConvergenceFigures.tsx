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
  ColumnConvergenceFigures -- the drawings of the chapter `column-convergence`
  (BACKLOG C546), plain SVG on the shared marks.  Every length that stands for
  a quantity and every printed number comes from columnConvergenceFacts.ts.
\*---------------------------------------------------------------------------*/

import {
  ANSWER, ATTEMPTS25, BUDGET, FRONT_T, ITERATES, LAST, LIQUIDS, LONG_RATIO, MODELS, MOVES, SMALL, SMALL_RATIO, STALL, SWEEP, TOLERANCE, e, f, g,
} from "./columnConvergenceFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11 }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;
const power = (n: number): string => (n === 0 ? "1" : n === 1 ? "10" : `10${[...String(n)].map((c) => (c === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)]!)).join("")}`);

/** Axes whose ordinate is a power of ten; `lo` and `hi` are exponents.  A norm under the bottom is drawn on it. */
function LogAxes({ x0, x1, y0, y1, X, xt, lo, hi, every, xname, tolAt }: {
  x0: number; x1: number; y0: number; y1: number; X: (v: number) => number; xt: readonly number[]; lo: number; hi: number; every: number; xname: string; tolAt?: number;
}): JSX.Element {
  const Y = scale(lo, hi, y0, y1), ticks: number[] = [];
  for (let q = hi - (hi % every === 0 ? 0 : ((hi % every) + every) % every); q >= lo; q -= every) ticks.push(q);
  return (
    <g>
      <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={(v) => v} xt={xt} yt={[]} xname={xname} yname="norm of the residual" />
      {ticks.map((q) => <g key={q}><line x1={x0} x2={x1} y1={Y(q)} y2={Y(q)} stroke={DIM} strokeOpacity={0.22} /><line x1={x0 - 4} x2={x0} y1={Y(q)} y2={Y(q)} stroke={INK} /><T x={x0 - 7} y={Y(q) + 4} anchor="end">{power(q)}</T></g>)}
      <line x1={x0} x2={x1} y1={Y(Math.log10(TOLERANCE))} y2={Y(Math.log10(TOLERANCE))} stroke={INK} strokeDasharray="6 4" />
      <L x={tolAt === undefined ? x1 - 3 : X(tolAt)} y={Y(Math.log10(TOLERANCE)) - 5} anchor={tolAt === undefined ? "end" : "middle"}>tolerance</L>
    </g>
  );
}
const logY = (lo: number, hi: number, y0: number, y1: number) => (v: number): number => scale(lo, hi, y0, y1)(Math.max(lo, Math.log10(v)));
const Curve = ({ v, X, Y, color, dots = false, from = 0, dash }: { v: readonly number[]; X: (k: number) => number; Y: (r: number) => number; color: string; dots?: boolean; from?: number; dash?: string }): JSX.Element => (
  <g><path d={line(v.map((r, k): Pt => [X(from + k), Y(r)]))} fill="none" stroke={color} strokeWidth={2.2} strokeDasharray={dash} />
    {dots && v.map((r, k) => <circle key={k} cx={X(from + k)} cy={Y(r)} r={3.4} fill={color} />)}</g>);

// ---- 1. six unknowns, six rows ------------------------------------------------------------------------------

export function SixRowsFigure({ k = 0 }: { k?: number }): JSX.Element {
  const it = ITERATES[k]!, X = scale(-0.6, 1, 176, 416), names = ["stage 1, top", "stage 2, feed", "stage 3, reboiler"];
  return (
    <Frame id="six-rows" caption={`The start of the three-stage column.  Left: the two unknowns of each stage.  Right: its two rows, which must become zero.  Blue: benzene balance over the feed, out minus in.  Orange: sum of the vapor fractions minus one.`}>
      <svg viewBox="0 0 430 252" style={wide(600)} role="img" aria-label="Three stages with their two unknowns and the two residual rows of each as bars">
        {it.x.map((x, j) => {
          const y = 14 + j * 74, rows = [it.rows[2 * j]!, it.rows[2 * j + 1]!];
          return (
            <g key={j}>
              <rect x={8} y={y} width={132} height={60} rx={6} fill={PAPER} stroke={INK} strokeWidth={1.4} />
              <T x={74} y={y + 17} bold>{names[j]}</T><T x={74} y={y + 35}>x = {g(x, 3)}</T><T x={74} y={y + 51}>T = {f(it.T[j]!, 0)} K</T>
              {rows.map((r, i) => (
                <g key={i} data-row={r}>
                  <rect x={Math.min(X(0), X(r))} y={y + 6 + i * 27} width={Math.abs(X(r) - X(0))} height={20} fill={i ? HEAT : COLD} />
                  <T x={r < 0 ? X(r) - 5 : X(r) + 5} y={y + 20 + i * 27} anchor={r < 0 ? "end" : "start"}>{g(r)}</T>
                </g>
              ))}
            </g>
          );
        })}
        <line x1={X(0)} x2={X(0)} y1={8} y2={230} stroke={INK} strokeWidth={1.4} /><T x={X(0)} y={245}>0</T>
      </svg>
    </Frame>
  );
}

// ---- 2. sweeps against Newton ------------------------------------------------------------------------------------

export function TwoWaysFigure(): JSX.Element {
  const panel = (name: string, sweeps: readonly number[], newton: readonly number[], xmax: number, xt: number[], long: boolean): JSX.Element => {
    const X = scale(0, xmax, 44, 288), Y = logY(-12, 1, 236, 30);
    return (
      <svg viewBox="0 0 300 280" style={wide(420)} role="img" aria-label={`Residual norm against iteration, ${name}`} data-panel={name}>
        <LogAxes x0={44} x1={288} y0={236} y1={30} X={X} xt={xt} lo={-12} hi={1} every={3} xname="passes or iterations" tolAt={long ? 60 : 7} />
        <Curve v={sweeps} X={X} Y={Y} color={HEAT} dots={!long} /><Curve v={newton} X={X} Y={Y} color={COLD} dots />
        <T x={288} y={44} anchor="end" bold>{name}</T>
        {long ? <><L x={X(16)} y={Y(3e-11)} fill={COLD}>Newton</L><L x={X(62)} y={Y(9e-4)} fill={HEAT}>sweeps</L></> : <><L x={X(4.3)} y={Y(3e-11)} fill={COLD}>Newton</L><L x={X(6.4)} y={Y(8e-6)} fill={HEAT}>sweeps</L></>}
      </svg>
    );
  };
  return (
    <Frame id="two-ways" caption={`One mixture, two columns, two methods.  Each division of the ordinate is a factor of a thousand.  A straight line means a fixed factor per pass: ${g(SMALL_RATIO)} on 3 stages and ${g(LONG_RATIO)} on 15.  The two plots have different abscissas.  Points on the lower edge lie below it.`}>
      <Panels>
        {panel("3 stages", SMALL.sweeps, SMALL.newton, 14, [0, 2, 4, 6, 8, 10, 12, 14], false)}
        {panel("15 stages", MODELS.sweeps, MODELS.newton, 140, [0, 20, 40, 60, 80, 100, 120, 140], true)}
      </Panels>
    </Frame>
  );
}

// ---- 3. the energy rows join ---------------------------------------------------------------------------------------

export function EnergyFigure(): JSX.Element {
  const a = MODELS.fullSeed, b = MODELS.fullLast, X = scale(0, 11, 48, 414), Y = logY(-15, 1, 176, 30), n = a.length - 1;
  return (
    <Frame id="energy" caption={`Two solves in a row, 15 stages.  Blue: compositions and temperatures with constant flows.  Orange: the flows and the energy balances join, and the solve starts from the blue answer.`}>
      <svg viewBox="0 0 430 220" style={wide(560)} role="img" aria-label="Residual norm of the constant-flow solve and then of the full solve">
        <LogAxes x0={48} x1={414} y0={176} y1={30} X={X} xt={[0, 1, 2, 3, 4, 5]} lo={-15} hi={1} every={5} xname="iterations of the first solve, then of the second" />
        {b.map((_, k) => <g key={k}><line x1={X(6 + k)} x2={X(6 + k)} y1={176} y2={180} stroke={INK} /><T x={X(6 + k)} y={192}>{k}</T></g>)}
        <Curve v={a} X={X} Y={Y} color={COLD} dots /><Curve v={b} X={X} Y={Y} color={HEAT} dots from={6} />
        <line x1={X(n)} y1={Y(a[n]!)} x2={X(6)} y2={Y(b[0]!)} stroke={DIM} strokeDasharray="4 4" />
        <L x={X(0.4)} y={Y(1e-7)} fill={COLD}>30 rows</L><L x={X(9)} y={Y(3e-3)} fill={HEAT}>60 rows</L>
      </svg>
    </Frame>
  );
}

// ---- 4. where the front stands ----------------------------------------------------------------------------------------

const STAGES = [1, 5, 10, 15, 20], KELVIN = [300, 350, 400, 450, 500, 550];
const profile = (t: readonly number[], X: (j: number) => number, Y: (v: number) => number): string => line(t.map((v, j): Pt => [X(j + 1), Y(v)]));

export function FrontFigure({ index }: { index: number }): JSX.Element {
  const r = SWEEP[index]!, X = scale(1, 20, 46, 416), Y = scale(370, 575, 246, 30), after = r.D > 50;
  return (
    <Frame id="fronts" caption={`Temperature of each stage in the twelve recorded answers.  Bold: ${g(r.D)} kmol/h of distillate.  The dotted line is ${FRONT_T} K, where the place of the front is read.`}>
      <svg viewBox="0 0 430 290" style={wide(600)} role="img" aria-label={`Temperature against stage number for twelve distillate rates; ${g(r.D)} kmol/h in bold`}>
        <Axes x0={46} x1={416} y0={246} y1={30} X={X} Y={Y} xt={STAGES} yt={[400, 450, 500, 550]} xname="stage, counted from the top" yname="temperature, K" />
        <line x1={46} x2={416} y1={Y(FRONT_T)} y2={Y(FRONT_T)} stroke={INK} strokeDasharray="2 4" />
        {SWEEP.map((s) => <path key={s.D} d={profile(s.T, X, Y)} fill="none" stroke={s.D > 50 ? HEAT : s.D < 50 ? COLD : FLOW} strokeOpacity={0.45} strokeWidth={1.3} />)}
        <path d={profile(r.T, X, Y)} fill="none" stroke={after ? HEAT : r.D < 50 ? COLD : FLOW} strokeWidth={3.2} data-front-of={r.D} />{r.T.map((t, j) => <circle key={j} cx={X(j + 1)} cy={Y(t)} r={3} fill={after ? HEAT : r.D < 50 ? COLD : FLOW} />)}
        <L x={X(3.3)} y={Y(520)} fill={HEAT}>above 50 kmol/h</L><L x={X(10.9)} y={Y(424)} fill={FLOW}>50</L><L x={X(17.2)} y={Y(424)} anchor="end" fill={COLD}>below 50 kmol/h</L>
      </svg>
    </Frame>
  );
}

// ---- 5. the stalled solve, iterate by iterate --------------------------------------------------------------------------

const SHOWN = [0, 5, 20, 40, 80];

export function StallFigure({ k }: { k: number }): JSX.Element {
  const X = scale(1, 20, 42, 288), Y = scale(290, 570, 246, 30), N = scale(0, 80, 48, 288), R = logY(-10, 1, 246, 30), t = STALL.T[k]!, at = STALL.front[k];
  return (
    <Frame id="stall" caption={`The first attempt at 50 kmol/h.  Left: stage temperatures at iteration ${k} (bold), at iterations ${SHOWN.slice(0, -1).join(", ")} and ${LAST} (thin), and in the answer (dashed).  Right: the norm of this attempt, and that of the attempt that started from the thermodynamic profile.`}>
      <Panels>
        <svg viewBox="0 0 300 290" style={wide(460)} role="img" aria-label={`Temperature against stage at iteration ${k} of the stalled solve, with the answer dashed`} data-iterate={k}>
          <Axes x0={42} x1={288} y0={246} y1={30} X={X} Y={Y} xt={STAGES} yt={KELVIN} xname="stage, counted from the top" yname="temperature, K" />
          {SHOWN.map((q) => <path key={q} d={profile(STALL.T[q]!, X, Y)} fill="none" stroke={HEAT} strokeOpacity={0.5} strokeWidth={1.2} />)}
          <path d={profile(ANSWER.T, X, Y)} fill="none" stroke={FLOW} strokeWidth={2.2} strokeDasharray="6 4" />
          <path d={profile(t, X, Y)} fill="none" stroke={HEAT} strokeWidth={3.2} strokeLinejoin="round" />
          <L x={X(10.6)} y={Y(510)} anchor="end" fill={FLOW}>answer</L><L x={X(1.4)} y={Y(312)} fill={HEAT}>start</L><L x={X(1.4)} y={Y(354)} fill={HEAT}>iteration 5</L><L x={X(17.4)} y={Y(424)} anchor="end" fill={HEAT}>iteration {LAST}</L>
          {at !== null && at !== undefined && <><circle cx={X(at)} cy={Y(FRONT_T)} r={4.5} fill={HEAT} stroke={PAPER} /><Thin from={[X(at) - 6, Y(FRONT_T)]} to={[X(ANSWER.front!) + 8, Y(FRONT_T)]} color={DIM} /><L x={X(15)} y={Y(FRONT_T) - 7} anchor="middle" fill={DIM}>still to go</L></>}
        </svg>
        <svg viewBox="0 0 300 290" style={wide(460)} role="img" aria-label="Residual norm against iteration for the stalled attempt and for the attempt that converges">
          <LogAxes x0={48} x1={288} y0={246} y1={30} X={N} xt={[0, 20, 40, 60, 80]} lo={-10} hi={1} every={2} xname="iteration" />
          <Curve v={STALL.norm} X={N} Y={R} color={HEAT} /><Curve v={STALL.cure.norm} X={N} Y={R} color={FLOW} dots />
          <circle cx={N(k)} cy={R(STALL.norm[k]!)} r={6} fill={HEAT} stroke={INK} strokeWidth={1.5} />
          <L x={N(80)} y={R(0.6)} anchor="end" fill={HEAT}>default start</L><L x={N(10)} y={R(6e-6)} fill={FLOW}>thermodynamic profile</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 6. the ladder ---------------------------------------------------------------------------------------------------------

export const RUNG: Record<string, { color: string; name: string }> = {
  default: { color: COLD, name: "default start" }, thermodynamic: { color: FLOW, name: "thermodynamic profile" }, march: { color: WORK, name: "march" }, "march-tight": { color: HEAT, name: "march, tight hand-off" },
};

export function LadderFigure(): JSX.Element {
  const Y = scale(0, 260, 226, 30), w = 22, x = (i: number): number => 54 + i * 31;
  return (
    <Frame id="ladder" caption={`Newton iterations of the whole run for each distillate rate, one color per attempt.  An attempt that reaches ${BUDGET} iterations is given up.  The top block is the attempt that gave the answer.`}>
      <svg viewBox="0 0 430 268" style={wide(600)} role="img" aria-label="Stacked bars of Newton iterations for twelve distillate rates">
        <Axes x0={44} x1={424} y0={226} y1={30} X={(v) => v} Y={Y} xt={[]} yt={[0, 80, 160, 240]} xname="distillate rate, kmol/h (not to scale)" yname="Newton iterations" />
        {SWEEP.map((r, i) => {
          let sum = 0;
          return (
            <g key={r.D} data-rate={r.D}>
              {r.attempts.map((a) => { const y0 = Y(sum); sum += a.iterations; return <rect key={a.start} x={x(i)} y={Y(sum)} width={w} height={Math.max(1.6, y0 - Y(sum))} fill={RUNG[a.start]!.color} stroke={PAPER} strokeWidth={0.8} data-iterations={a.iterations} />; })}
              <L x={x(i) + w / 2} y={Y(sum) - 5} anchor="middle">{sum}</L><T x={x(i) + w / 2} y={242}>{g(r.D)}</T>
            </g>
          );
        })}
      </svg>
      <Key items={Object.values(RUNG)} />
    </Frame>
  );
}

// ---- 7. how far the front has to go -------------------------------------------------------------------------------------------

export function TravelFigure(): JSX.Element {
  const X = (v: number): number => scale(-2, 1.1, 46, 416)(Math.log10(v)), Y = scale(0, 88, 236, 30);
  return (
    <Frame id="travel" caption={`${MOVES.length} first attempts at twelve distillate rates.  Abscissa: stages between the front of the start and the front of the answer, on a logarithmic scale.  Crosses: attempts given up after ${BUDGET} iterations.`}>
      <svg viewBox="0 0 430 280" style={wide(600)} role="img" aria-label="Iterations against the distance the front has to travel">
        <Axes x0={46} x1={416} y0={236} y1={30} X={X} Y={Y} xt={[0.01, 0.1, 1, 10]} yt={[0, 20, 40, 60, 80]} xname="stages the front has to move" yname="Newton iterations" />
        <line x1={X(0.5)} x2={X(0.5)} y1={30} y2={236} stroke={INK} strokeDasharray="6 4" /><L x={X(0.5) + 7} y={Y(12)}>half a stage</L>
        {[...MOVES].sort((a, b) => Number(b.converged) - Number(a.converged)).map((s) => {
          const c = s.start === "thermodynamic" ? FLOW : COLD, x = X(s.move), y = Y(s.iterations);
          return s.converged ? <circle key={`${s.D}-${s.start}`} cx={x} cy={y} r={4.4} fill={c} stroke={PAPER} strokeWidth={0.8} data-move={s.move} />
            : <path key={`${s.D}-${s.start}`} d={`M${x - 4.5},${y - 4.5}l9,9m0,-9l-9,9`} stroke={c} strokeWidth={2.2} data-move={s.move} data-stalled="" />;
        })}
      </svg>
      <Key items={[{ color: FLOW, name: "thermodynamic profile" }, { color: COLD, name: "answer of another distillate rate" }]} />
    </Frame>
  );
}

// ---- 8. four attempts that end above the tolerance ---------------------------------------------------------------------------------

export function FloorFigure(): JSX.Element {
  const X = scale(0, 80, 48, 416), Y = logY(-10, 1, 246, 30), rungs = Object.values(RUNG);
  return (
    <Frame id="floor" caption="The four attempts of the 12-stage column at 50 kmol/h, one over the other.  All four end above the tolerance.">
      <svg viewBox="0 0 430 290" style={wide(600)} role="img" aria-label="Residual norm of four attempts against iteration">
        <LogAxes x0={48} x1={416} y0={246} y1={30} X={X} xt={[0, 20, 40, 60, 80]} lo={-10} hi={1} every={2} xname="iteration" />
        {ATTEMPTS25.map((v, i) => <Curve key={i} v={v} X={X} Y={Y} color={rungs[i]!.color} />)}
        <L x={X(24)} y={Y(1.3)} fill={COLD}>default start</L><L x={X(30)} y={Y(2.4e-3)} fill={FLOW}>thermodynamic profile</L><L x={X(80)} y={Y(0.12)} anchor="end" fill={WORK}>march</L>
        <L x={X(80)} y={Y(4e-8)} anchor="end" fill={HEAT}>march, tight hand-off: {e(ATTEMPTS25[3]![80]!, 3)}</L>
      </svg>
    </Frame>
  );
}

// ---- 9. a clean finish and a rejected column --------------------------------------------------------------------------------------------

export function LiquidsFigure(): JSX.Element {
  const X = scale(0, 6, 48, 288), Y = logY(-15, 1, 176, 30), S = (j: number): number => 52 + j * 19.6, B = scale(0, -0.028, 30, 176);
  return (
    <Frame id="liquids" caption="Water and 1-butanol, 12 stages.  Left: the solve ends far below the tolerance.  Right: the tangent-plane distance of the liquid of each stage.  A bar below zero is a liquid that would split in two.">
      <Panels>
        <svg viewBox="0 0 300 220" style={wide(420)} role="img" aria-label="Residual norm of the one-liquid column against iteration">
          <LogAxes x0={48} x1={288} y0={176} y1={30} X={X} xt={[0, 1, 2, 3, 4, 5, 6]} lo={-15} hi={1} every={5} xname="iteration" tolAt={1.5} /><Curve v={LIQUIDS.norm} X={X} Y={Y} color={COLD} dots />
        </svg>
        <svg viewBox="0 0 300 220" style={wide(420)} role="img" aria-label="Tangent-plane distance per stage">
          {[0, -0.01, -0.02].map((v) => <g key={v}><line x1={48} x2={292} y1={B(v)} y2={B(v)} stroke={v ? DIM : INK} strokeOpacity={v ? 0.22 : 1} /><T x={43} y={B(v) + 4} anchor="end">{g(v)}</T></g>)}
          {LIQUIDS.tms.map((v, j) => <g key={j}><rect x={S(j)} y={B(0)} width={14} height={B(v) - B(0)} fill={LOSS} opacity={0.75} data-tm={v} /><T x={S(j) + 7} y={192}>{j + 1}</T></g>)}
          <T x={14} y={18} anchor="start" fill={DIM}>tangent-plane distance</T><T x={292} y={207} anchor="end" fill={DIM}>stage</T>
        </svg>
      </Panels>
    </Frame>
  );
}

export const FIGURE_IDS = ["six-rows", "two-ways", "energy", "fronts", "stall", "ladder", "travel", "floor", "liquids"] as const;
