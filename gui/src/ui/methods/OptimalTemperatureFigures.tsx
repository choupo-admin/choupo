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
  OptimalTemperatureFigures -- the figures of the chapter `optimal-temperature`
  (BACKLOG C523), plain SVG on the shared marks.  Every line, step and printed
  number comes from optimalTemperatureFacts.ts; the train of three pieces is a
  sketch, not to scale.
\*---------------------------------------------------------------------------*/

import {
  CHAINS, COUNTS, DETAIL, EQUAL_TEN, EXIT_RATIO, LIMIT, PIECES, REVERSE, SHIFT, SHIFT_PIECES, SINGLE, STUCK, STUCK_PIECES, answer, best, breakEven, f, family, kept, pct, type Answer, type Method,
} from "./optimalTemperatureFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11 }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;
/** The staircase of a program of equal pieces along the tube, from 0 to `total` on the axis X. */
const stairs = (temps: readonly number[], total: number, X: (v: number) => number, Y: (v: number) => number): string =>
  line(temps.flatMap((t, i): Pt[] => [[X(i * total / temps.length), Y(t)], [X((i + 1) * total / temps.length), Y(t)]]));

// ---- 1. one temperature ---------------------------------------------------------------------------------

export function SingleFigure(): JSX.Element {
  const X = scale(300, 400, 46, 414), Y = scale(0, 100, 250, 28), b = best(1), curve = (k: "A" | "B" | "C"): string => line(SINGLE.map((r): Pt => [X(r.T), Y(100 * r[k])]));
  return (
    <Frame id="single" caption={`What leaves the tube when all of it is at one temperature.  The dot is the highest yield of B, ${pct(b.J)} at ${f(b.T[0]!)} K.`}>
      <svg viewBox="0 0 430 290" style={wide(620)} role="img" aria-label="A, B and C at the exit of the tube against its temperature">
        <Axes x0={46} x1={414} y0={250} y1={28} X={X} Y={Y} xt={[300, 320, 340, 360, 380, 400]} yt={[0, 20, 40, 60, 80, 100]} xname="temperature of the tube, K" yname="at the exit, mol per 100 mol of A fed" />
        <line x1={X(b.T[0]!)} x2={X(b.T[0]!)} y1={Y(100 * b.J)} y2={250} stroke={FLOW} strokeDasharray="4 4" />
        <path d={curve("A")} fill="none" stroke={REJECT} strokeWidth={2.4} /><path d={curve("C")} fill="none" stroke={LOSS} strokeWidth={2.4} /><path d={curve("B")} fill="none" stroke={FLOW} strokeWidth={3} />
        <circle cx={X(b.T[0]!)} cy={Y(100 * b.J)} r={5.5} fill={FLOW} stroke={PAPER} strokeWidth={1.5} />
        <L x={X(311)} y={Y(88)} fill={DIM}>A, not used</L><L x={X(b.T[0]!)} y={Y(100 * b.J) - 12} anchor="middle" fill={FLOW}>B, the product</L><L x={X(373)} y={Y(82)} fill={LOSS}>C, the waste</L>
      </svg>
    </Frame>
  );
}

// ---- 2. the part kept as B ---------------------------------------------------------------------------------

export const MIXTURES: readonly { id: string; name: string; ratio: number; color: string }[] = [
  { id: "entrance", name: "entrance, no B yet", ratio: 0, color: HEAT }, { id: "middle", name: "half as much B as A", ratio: 0.5, color: WORK }, { id: "exit", name: "exit", ratio: EXIT_RATIO, color: COLD }];

export function KeptFigure(): JSX.Element {
  const X = scale(300, 400, 46, 414), Y = scale(-1, 1.1, 250, 28), Ts = Array.from({ length: 101 }, (_, i) => 300 + i), out = best(10).T[9]!, zero = breakEven(EXIT_RATIO);
  return (
    <Frame id="kept" caption={`Part of the reacting A that is kept as B, for three mixtures.  In the shaded half the slice destroys more B than it makes.  At the exit there are ${f(EXIT_RATIO, 1)} mol of B for each mole of A, and the curve crosses zero at ${f(zero, 0)} K.  The dot is the last piece of the best program with ten pieces.`}>
      <svg viewBox="0 0 430 290" style={wide(620)} role="img" aria-label="Part of the reacting A kept as B against temperature at the entrance, in the middle and at the exit">
        <clipPath id="ot-kept"><rect x={46} y={28} width={368} height={222} /></clipPath>
        <rect x={46} y={Y(0)} width={368} height={250 - Y(0)} fill={LOSS} opacity={0.1} />
        <Axes x0={46} x1={414} y0={250} y1={28} X={X} Y={Y} xt={[300, 320, 340, 360, 380, 400]} yt={[-1, -0.5, 0, 0.5, 1]} xname="temperature of the slice, K" yname="part kept as B, φ" />
        <line x1={46} x2={414} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.2} />
        <g clipPath="url(#ot-kept)">{MIXTURES.map((m) => <path key={m.id} data-mixture={m.id} d={line(Ts.map((t): Pt => [X(t), Y(Math.max(kept(t, m.ratio), -1.4))]))} fill="none" stroke={m.color} strokeWidth={2.6} />)}</g>
        <circle cx={X(out)} cy={Y(kept(out, EXIT_RATIO))} r={5} fill={COLD} stroke={PAPER} strokeWidth={1.5} /><circle cx={X(zero)} cy={Y(0)} r={4} fill={PAPER} stroke={COLD} strokeWidth={2} />
        <L x={X(396)} y={Y(1) + 16} anchor="end" fill={HEAT}>entrance, no B yet</L><L x={X(377)} y={Y(0.25)} fill={WORK}>B/A = 0.5</L><L x={X(334)} y={Y(0.4)} anchor="end" fill={COLD}>exit, B/A = {f(EXIT_RATIO, 1)}</L><L x={X(303)} y={Y(-0.75)} fill={LOSS}>B is destroyed</L>
      </svg>
    </Frame>
  );
}

// ---- 3. the train and its programs -----------------------------------------------------------------------------

export function TrainFigure(): JSX.Element {
  const d = DETAIL["3"], y = 74, x0 = 40, step = 122;
  return (
    <Frame id="train" caption={`Three pieces with their best temperatures, not to scale.  Circles are exchangers: the first heats, the other two cool.  Below each piece stands the time the liquid spends in it.`}>
      <svg viewBox="0 24 430 118" style={wide(620)} role="img" aria-label="Three exchangers and three pieces of tube in series, with their temperatures and residence times">
        <Thin from={[4, y]} to={[x0 - 1, y]} width={2} /><L x={4} y={y - 12}>A</L>
        {d.T.map((t, i) => {
          const x = x0 + i * step, q = d.Q[i]!;
          return (
            <g key={i} data-piece={i + 1}>
              <circle cx={x + 13} cy={y} r={13} fill={PAPER} stroke={q > 0 ? HEAT : COLD} strokeWidth={2.4} /><path d={`M${x + 4},${y + 5}L${x + 10},${y - 5}L${x + 16},${y + 5}L${x + 22},${y - 5}`} fill="none" stroke={q > 0 ? HEAT : COLD} strokeWidth={1.8} />
              <T x={x + 13} y={y + 32} fill={q > 0 ? HEAT : COLD}>{f(q, Math.abs(q) < 1 ? 2 : 1)} kW</T>
              <line x1={x + 26} x2={x + 36} y1={y} y2={y} stroke={INK} strokeWidth={2} /><rect x={x + 36} y={y - 17} width={74} height={34} rx={8} fill={[HEAT, WORK, COLD][i]} opacity={0.85} /><T x={x + 73} y={y + 5} fill={PAPER} bold size={13}>{f(t)} K</T>
              <T x={x + 73} y={y - 26}>piece {i + 1}</T><T x={x + 73} y={y + 32}>{f(d.tau[i]!)} s</T>
              {i < 2 && <line x1={x + 110} x2={x + step} y1={y} y2={y} stroke={INK} strokeWidth={2} />}
            </g>
          );
        })}
        <Thin from={[x0 + 2 * step + 110, y]} to={[426, y]} width={2} />
        <T x={424} y={y + 58} anchor="end">out, per 100 mol of A fed: B {pct(d.J)}, A {pct(d.A)}, C {pct(d.C)}</T>
      </svg>
    </Frame>
  );
}

export function StaircaseFigure({ n }: { n: number }): JSX.Element {
  const X = scale(0, 5, 46, 414), Y = scale(330, 364, 262, 28), r = best(n), one = best(1).T[0]!;
  return (
    <Frame id="staircase" caption={`Best temperatures along the tube with ${n === 1 ? "one piece" : `${n} pieces`} (thick)${n === 1 ? "" : n === 20 ? " and with one piece (dashed)" : ", with one piece (dashed)"}${n === 20 ? "" : " and with twenty (thin)"}.  Yield: ${pct(r.J)} mol of B per 100 mol of A.`}>
      <svg viewBox="0 0 430 304" style={wide(620)} role="img" aria-label={`Best temperature program with ${n} pieces against the volume of the tube`}>
        <Axes x0={46} x1={414} y0={262} y1={28} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5]} yt={[330, 335, 340, 345, 350, 355, 360]} xname="volume from the entrance, L" yname="temperature, K" />
        <line x1={46} x2={414} y1={Y(one)} y2={Y(one)} stroke={INK} strokeWidth={1.4} strokeDasharray="6 4" /><path d={stairs(best(20).T, 5, X, Y)} fill="none" stroke={REJECT} strokeWidth={1.4} />
        <path d={stairs(r.T, 5, X, Y)} fill="none" stroke={HEAT} strokeWidth={3} data-steps={r.T.length} />
        <L x={410} y={Y(one) - 7} anchor="end">one temperature, {f(one)} K</L>{n > 1 && <><L x={X(5 / n) + 6} y={Y(r.T[0]!) + 4} fill={HEAT}>{f(r.T[0]!)} K</L><L x={410} y={Y(r.T[n - 1]!) + 25} anchor="end" fill={HEAT}>{f(r.T[n - 1]!)} K</L></>}
      </svg>
    </Frame>
  );
}

export function MarchFigure(): JSX.Element {
  const X = scale(0, 5, 46, 414), Y = scale(0, 100, 250, 28), p = DETAIL["10"], s = DETAIL["1"], path = (d: typeof p, k: "a" | "b"): string => line(d.march.map((q): Pt => [X(q.v), Y(100 * q[k])]));
  return (
    <Frame id="march" caption="A and B along the tube, for the best single temperature (dashed) and the best program of ten pieces (solid).">
      <svg viewBox="0 0 430 290" style={wide(620)} role="img" aria-label="A and B along the tube for one temperature and for ten">
        <Axes x0={46} x1={414} y0={250} y1={28} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5]} yt={[0, 20, 40, 60, 80, 100]} xname="volume from the entrance, L" yname="mol per 100 mol of A fed" />
        {([["a", REJECT], ["b", FLOW]] as const).map(([k, c]) => <g key={k}><path d={path(s, k)} fill="none" stroke={c} strokeWidth={1.8} strokeDasharray="6 4" /><path d={path(p, k)} fill="none" stroke={c} strokeWidth={2.8} /></g>)}
        <L x={X(0.75)} y={Y(76)} fill={DIM}>A</L><L x={X(4.4)} y={Y(60)} fill={FLOW}>B</L>
      </svg>
    </Frame>
  );
}

// ---- 4. the yield against the number of pieces ---------------------------------------------------------------------

export function NestingFigure(): JSX.Element {
  const X = scale(0, 21, 52, 414), Y = scale(54.4, 56.1, 262, 28), at = (n: number): Pt => [X(n), Y(100 * best(n).J)], chain = [HEAT, COLD], inside = (n: number): number => CHAINS.findIndex((c) => c.includes(n));
  return (
    <Frame id="nesting" caption={`Best yield against the number of pieces.  Each line joins numbers that divide one another.  The dashed line is the extrapolated yield of very many pieces, ${pct(LIMIT)}.`}>
      <svg viewBox="0 0 430 304" style={wide(620)} role="img" aria-label="Yield of B against the number of pieces, with two chains of divisors">
        <Axes x0={52} x1={414} y0={262} y1={28} X={X} Y={Y} xt={[1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20]} yt={[54.5, 55, 55.5, 56]} xname="number of pieces" yname="yield, mol of B per 100 mol of A" />
        <line x1={52} x2={414} y1={Y(100 * LIMIT)} y2={Y(100 * LIMIT)} stroke={INK} strokeDasharray="6 4" /><L x={60} y={Y(100 * LIMIT) - 7}>very many pieces: {pct(LIMIT)}, extrapolated</L>
        {CHAINS.map((c, i) => <path key={i} d={line(c.map(at))} fill="none" stroke={chain[i]} strokeWidth={2.2} />)}
        {COUNTS.map((n) => { const [x, y] = at(n), i = inside(n); return <circle key={n} data-n={n} cx={x} cy={y} r={4.6} fill={n === 1 ? INK : i < 0 ? PAPER : chain[i]} stroke={i < 0 ? REJECT : PAPER} strokeWidth={i < 0 ? 2 : 1.4} />; })}
        <L x={X(1) + 9} y={at(1)[1] + 4}>{pct(best(1).J)}</L><L x={X(3) - 8} y={at(3)[1] - 3} anchor="end">{pct(best(3).J)}</L><L x={X(10)} y={at(10)[1] + 20} anchor="middle">{pct(best(10).J)}</L><L x={X(20)} y={at(20)[1] + 20} anchor="middle">{pct(best(20).J)}</L>
      </svg>
      <Key items={[{ color: HEAT, name: "1, 2, 4, 8, 16" }, { color: COLD, name: "1, 5, 10, 20" }]} />
    </Frame>
  );
}

// ---- 5. the runs ----------------------------------------------------------------------------------------------------

export const METHODS: readonly { id: Method; name: string; color: string }[] = [
  { id: "nelderMead", name: "Nelder-Mead", color: HEAT }, { id: "sqp", name: "SQP", color: WORK }, { id: "interiorPoint", name: "interior point", color: COLD }];

export function RunsFigure(): JSX.Element {
  const X = scale(0, 21, 52, 414), lg = scale(1, 3.6, 262, 28), Y = (v: number): number => lg(Math.log10(v));
  return (
    <Frame id="runs" caption="Runs of the train that each method asked for, on a scale of powers of ten.  Open marks: the method found the best program and did not certify it.">
      <svg viewBox="0 0 430 304" style={wide(620)} role="img" aria-label="Number of simulator runs against the number of pieces for three optimizers">
        <Axes x0={52} x1={414} y0={262} y1={28} X={X} Y={Y} xt={[1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20]} yt={[10, 30, 100, 300, 1000, 3000]} xname="number of pieces" yname="runs of the simulator" />
        {METHODS.map((m) => <g key={m.id} data-method={m.id}><path d={line(PIECES[m.id].map((r): Pt => [X(r.n), Y(r.runs)]))} fill="none" stroke={m.color} strokeWidth={1.8} opacity={0.75} />
          {PIECES[m.id].map((r) => <circle key={r.n} cx={X(r.n)} cy={Y(r.runs)} r={4.6} fill={r.certified ? m.color : PAPER} stroke={r.certified ? PAPER : m.color} strokeWidth={r.certified ? 1.2 : 2.2} />)}</g>)}
      </svg>
      <Key items={METHODS} />
    </Frame>
  );
}

// ---- 6. the answer on trial ---------------------------------------------------------------------------------------------

export function VerdictFigure({ row, name, truth = false }: { row: Answer; name: string; truth?: boolean }): JSX.Element {
  const X = scale(0, 5, 46, 414), Y = scale(295, 365, 262, 28), one = best(1).T[0]!, bad = truth ? [] : STUCK_PIECES;
  return (
    <Frame id={truth ? "starts" : "verdict"} caption={truth ? `Ten pieces, search started from ${name}.  Solid: the answer.${row === STUCK ? "" : "  Dotted: the answer of the start at 395 K."}` : `The program that came back with the word converged after ${row.runs} runs.  Dashed: the best single temperature.  Pieces ${bad.join(" and ")} stand on the lowest temperature allowed.`}>
      <svg viewBox="0 0 430 304" style={wide(620)} role="img" aria-label={`Temperature program with ten pieces found from ${name}`}>
        {bad.map((i) => <rect key={i} x={X((i - 1) / 2)} y={28} width={X(0.5) - X(0)} height={234} fill={LOSS} opacity={0.13} />)}
        <Axes x0={46} x1={414} y0={262} y1={28} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5]} yt={[300, 310, 320, 330, 340, 350, 360]} xname="volume from the entrance, L" yname="temperature, K" />
        {truth ? <path d={stairs(STUCK.T, 5, X, Y)} fill="none" stroke={LOSS} strokeWidth={1.6} strokeDasharray="2 3" /> : <><line x1={46} x2={414} y1={Y(one)} y2={Y(one)} stroke={INK} strokeWidth={1.4} strokeDasharray="6 4" /><L x={410} y={Y(one) - 8} anchor="end">one temperature, {f(one)} K</L></>}
        <path d={stairs(row.T, 5, X, Y)} fill="none" stroke={row === STUCK ? LOSS : HEAT} strokeWidth={3} />
        {bad.map((i) => <L key={i} x={X(i / 2) + 6} y={Y(300) - 5} fill={LOSS}>{f(row.T[i - 1]!, 0)} K</L>)}
      </svg>
    </Frame>
  );
}

// ---- 7. other activation energies -------------------------------------------------------------------------------------------

export function RatioFigure({ id }: { id: string }): JSX.Element {
  const X = scale(0, 5, 46, 414), Y = scale(295, 390, 262, 28), q = family(id), r = answer(q.rows, 10), twin = id === "1";
  return (
    <Frame id="ratio" caption={`Best program of ten pieces with E₁ = ${q.e1} and E₂ = ${q.e2} kJ/mol (thick).  ${twin ? `The dashed program came from another start and gives the same yield, ${pct(EQUAL_TEN.J)}.` : `Yield ${pct(r.J)}.`}${id === "2" ? "" : "  Thin gray line: the program for 50 and 100 kJ/mol."}`}>
      <svg viewBox="0 0 430 304" style={wide(620)} role="img" aria-label={`Best temperature program for activation energies of ${q.e1} and ${q.e2} kJ/mol`}>
        <Axes x0={46} x1={414} y0={262} y1={28} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5]} yt={[300, 320, 340, 360, 380]} xname="volume from the entrance, L" yname="temperature, K" />
        {id !== "2" && <path d={stairs(best(10).T, 5, X, Y)} fill="none" stroke={REJECT} strokeWidth={1.6} />}
        {twin && <path d={stairs(EQUAL_TEN.T, 5, X, Y)} fill="none" stroke={WORK} strokeWidth={2.4} strokeDasharray="7 4" />}
        <path d={stairs(r.T, 5, X, Y)} fill="none" stroke={q.e1 > q.e2 ? COLD : HEAT} strokeWidth={3} data-ratio={id} />
      </svg>
    </Frame>
  );
}

export function LengthFigure(): JSX.Element {
  const X = scale(300, 400, 46, 414), Y = scale(0, 100, 250, 28), path = (r: readonly { T: number; B: number }[]): string => line(r.map((q): Pt => [X(q.T), Y(100 * q.B)])), long = answer(family("0.5").rows, 1), end = REVERSE.short[REVERSE.short.length - 1]!;
  return (
    <Frame id="length" caption="Yield at one temperature when the first activation energy is the larger one, for the tube of the chapter and for a flow forty times larger.">
      <svg viewBox="0 0 430 290" style={wide(620)} role="img" aria-label="Yield of B against one temperature for a long and a short residence time">
        <Axes x0={46} x1={414} y0={250} y1={28} X={X} Y={Y} xt={[300, 320, 340, 360, 380, 400]} yt={[0, 20, 40, 60, 80, 100]} xname="temperature of the tube, K" yname="yield, mol of B per 100 mol of A" />
        <path d={path(REVERSE.long)} fill="none" stroke={HEAT} strokeWidth={2.6} /><path d={path(REVERSE.short)} fill="none" stroke={COLD} strokeWidth={2.6} />
        <circle cx={X(long.T[0]!)} cy={Y(100 * long.J)} r={5} fill={HEAT} stroke={PAPER} strokeWidth={1.5} /><circle cx={X(end.T)} cy={Y(100 * end.B)} r={5} fill={COLD} stroke={PAPER} strokeWidth={1.5} />
        <L x={X(338)} y={Y(53)} anchor="end" fill={HEAT}>1 kmol/h, {pct(long.J)}</L><L x={X(385)} y={Y(84)} anchor="end" fill={COLD}>40 kmol/h, {pct(end.B)}</L>
      </svg>
    </Frame>
  );
}

// ---- 8. the reversible reaction -----------------------------------------------------------------------------------------------

export function ShiftFigure(): JSX.Element {
  const X = scale(500, 900, 46, 286), Y = scale(0, 100, 226, 28), VX = scale(0, 0.1, 46, 286), TY = scale(640, 840, 226, 28), one = SHIFT_PIECES[0]!, ten = SHIFT_PIECES[SHIFT_PIECES.length - 1]!, path = (r: readonly { T: number; X: number }[]): string => line(r.map((q): Pt => [X(q.T), Y(100 * q.X)]));
  return (
    <Frame id="shift" caption={`Carbon monoxide with steam, ${SHIFT.volume} L of tube.  First plot: conversion at one temperature (solid) and in a very long tube (dashed); the dot is the best single temperature, ${f(one.T[0]!, 0)} K.  Second plot: the best ten pieces, with that temperature dashed.`}>
      <Panels>
        <svg viewBox="0 0 300 270" style={wide(420)} role="img" aria-label="Conversion of carbon monoxide against one temperature, with the equilibrium conversion">
          <Axes x0={46} x1={286} y0={226} y1={28} X={X} Y={Y} xt={[500, 600, 700, 800, 900]} yt={[0, 20, 40, 60, 80, 100]} xname="temperature of the tube, K" yname="CO converted, %" />
          <path d={path(SHIFT.long)} fill="none" stroke={INK} strokeWidth={1.8} strokeDasharray="6 4" /><path d={path(SHIFT.single)} fill="none" stroke={FLOW} strokeWidth={2.8} />
          <circle cx={X(one.T[0]!)} cy={Y(100 * one.X)} r={5} fill={FLOW} stroke={PAPER} strokeWidth={1.5} /><L x={X(690)} y={Y(92)}>equilibrium</L><L x={X(705)} y={Y(48)} fill={FLOW}>0.1 L of tube</L>
        </svg>
        <svg viewBox="0 0 300 270" style={wide(420)} role="img" aria-label="Best temperature program with ten pieces for the reversible reaction">
          <Axes x0={46} x1={286} y0={226} y1={28} X={VX} Y={TY} xt={[0, 0.02, 0.04, 0.06, 0.08, 0.1]} yt={[650, 700, 750, 800]} xname="volume from the entrance, L" yname="temperature, K" />
          <line x1={46} x2={286} y1={TY(one.T[0]!)} y2={TY(one.T[0]!)} stroke={INK} strokeWidth={1.4} strokeDasharray="6 4" /><path d={stairs(ten.T, 0.1, VX, TY)} fill="none" stroke={HEAT} strokeWidth={3} />
          <L x={VX(0.01) + 6} y={TY(ten.T[0]!) + 4} fill={HEAT}>{f(ten.T[0]!, 0)} K</L><L x={282} y={TY(ten.T[9]!) - 10} anchor="end" fill={HEAT}>{f(ten.T[9]!, 0)} K</L>
        </svg>
      </Panels>
    </Frame>
  );
}

export const FIGURE_IDS = ["single", "kept", "train", "staircase", "march", "nesting", "runs", "verdict", "starts", "ratio", "length", "shift"] as const;
