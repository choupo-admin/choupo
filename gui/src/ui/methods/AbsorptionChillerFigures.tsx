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
  AbsorptionChillerFigures -- the drawings of the chapter `absorption-chiller`
  (BACKLOG C1061), plain SVG on the shared marks.  Every length that stands for
  a quantity and every printed number comes from absorptionChillerFacts.ts; the
  vessels of the machine are a sketch, not to scale.
\*---------------------------------------------------------------------------*/

import {
  BASE, EXCHANGER, GENERATOR, LOSSES, P_HIGH, P_LOW, POINTS, RATIO_WITHOUT, REVERSIBLE_COLD, SOLUTION, STOPS, T_ABS, T_EVAP, T_FIRST_VAPOR, T_GEN, W_WEAK, atEff, atGen, boilsAt, carnotBound, exchangerEnds, f, g, heatRatio, stream,
} from "./absorptionChillerFacts.js";
import { Axes, Band, COLD, DIM, FLOW, Frame, HEAT, INK, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11 }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;

// ---- 1. three vapor pressures --------------------------------------------------------------------------

export function VaporPressureFigure(): JSX.Element {
  const X = scale(0, 70, 46, 372), Y = scale(0, 3, 246, 28), cut = (c: readonly { t: number; p: number }[]): Pt[] => c.filter((q) => q.p <= 3.05 && q.t <= 70).map((q): Pt => [X(q.t), Y(q.p)]);
  const pw = POINTS.weakIn.p, s = POINTS.strongOut;
  return (
    <Frame id="vapor-pressure" caption={`Vapor pressure of water and of two lithium bromide solutions.  The dashed line is the pressure of the evaporator, ${f(P_LOW, 3)} kPa.  Water reaches it at 5 °C and the weak solution only at ${f(boilsAt("low", W_WEAK))} °C.  Each solution is drawn from the temperature at which it would crystallize.`}>
      <svg viewBox="0 0 390 290" style={wide(560)} role="img" aria-label="Vapor pressure against temperature for water, the weak solution and the strong solution">
        <Axes x0={46} x1={372} y0={246} y1={28} X={X} Y={Y} xt={[0, 10, 20, 30, 40, 50, 60, 70]} yt={[0, 0.5, 1, 1.5, 2, 2.5, 3]} xname="temperature, °C" yname="vapor pressure, kPa" />
        <line x1={46} x2={372} y1={Y(P_LOW)} y2={Y(P_LOW)} stroke={INK} strokeDasharray="6 4" />
        <path d={line(cut(SOLUTION.water))} fill="none" stroke={COLD} strokeWidth={2.4} /><path d={line(cut(SOLUTION.weak))} fill="none" stroke={FLOW} strokeWidth={2.4} /><path d={line(cut(SOLUTION.strong))} fill="none" stroke={HEAT} strokeWidth={2.4} />
        <Thin from={[X(T_EVAP) + 9, Y(P_LOW) - 9]} to={[X(T_ABS) - 9, Y(P_LOW) - 9]} color={COLD} width={2} /><L x={X(13)} y={Y(P_LOW) - 15} fill={COLD}>vapor</L>
        <circle cx={X(T_EVAP)} cy={Y(P_LOW)} r={5} fill={COLD} stroke={PAPER} /><circle cx={X(T_ABS)} cy={Y(pw)} r={5} fill={FLOW} stroke={PAPER} />
        <L x={X(23.5)} y={Y(2.62)} anchor="end" fill={COLD}>water</L><L x={X(57)} y={Y(2.55)} anchor="end" fill={FLOW}>weak solution, w = {W_WEAK}</L><L x={372} y={Y(0.6)} anchor="end" fill={HEAT}>strong, w = {f(s.w, 3)}</L>
        <L x={X(T_ABS) + 6} y={Y(pw) - 15} anchor="end" fill={FLOW}>absorber, 40 °C</L><L x={X(T_EVAP) - 4} y={Y(P_LOW) + 19} fill={COLD}>evaporator, 5 °C</L>
      </svg>
    </Frame>
  );
}

// ---- 2. the machine with its ten states ----------------------------------------------------------------------

/** The ten states in the order of the text: number, stream of the case, name, place of the numbered mark. */
export const STATES: readonly { n: number; id: string; name: string; at: Pt }[] = [
  { n: 1, id: "weakLP", name: "weak solution, absorber exit", at: [262, 336] }, { n: 2, id: "weakHP", name: "weak solution, pump exit", at: [262, 236] },
  { n: 3, id: "weakWarm", name: "weak solution, exchanger exit", at: [262, 138] }, { n: 4, id: "strongHot", name: "strong solution, generator exit", at: [352, 138] },
  { n: 5, id: "strongCool", name: "strong solution, exchanger exit", at: [352, 236] }, { n: 6, id: "strongLP", name: "strong solution, valve exit", at: [352, 336] },
  { n: 7, id: "vapourHP", name: "vapor from the generator", at: [194, 86] }, { n: 8, id: "liquidHP", name: "water, condenser exit", at: [88, 170] },
  { n: 9, id: "twoPhaseLP", name: "water and vapor, valve exit", at: [88, 318] }, { n: 10, id: "vapourLP", name: "vapor from the evaporator", at: [194, 390] },
];
const Vessel = ({ x, y, w, h, name }: { x: number; y: number; w: number; h: number; name: string }): JSX.Element =>
  <g><rect x={x} y={y} width={w} height={h} rx={7} fill={PAPER} stroke={INK} strokeWidth={1.6} /><T x={x + w / 2} y={y + h / 2 + 4} size={12} bold>{name}</T></g>;
const Valve = ({ x, y }: { x: number; y: number }): JSX.Element => <path d={`M${x - 8},${y - 10}L${x + 8},${y - 10}L${x - 8},${y + 10}L${x + 8},${y + 10}Z`} fill={PAPER} stroke={INK} strokeWidth={1.6} />;

export function MachineFigure(): JSX.Element {
  const ws = 262, ss = 352, rw = 88, split = 284;
  const pipe = (pts: readonly Pt[], color: string): JSX.Element => <Band pts={pts} w={2.4} color={color} head />;
  return (
    <Frame id="machine" caption={`The machine, not to scale.  Above the dashed line the pressure is ${f(P_HIGH, 2)} kPa, below it ${f(P_LOW, 2)} kPa.  Green: solution.  Blue: water.  Beside each number stand the temperature and, for solution, the mass fraction of salt.`}>
      <svg viewBox="0 0 430 462" style={wide(600)} role="img" aria-label="Absorption chiller: condenser and generator above, evaporator and absorber below, solution pump, exchanger and valves between them, with ten numbered states">
        <rect x={4} y={30} width={422} height={split - 30} fill={REJECT} opacity={0.12} /><line x1={4} x2={426} y1={split} y2={split} stroke={DIM} strokeDasharray="6 4" />
        <L x={10} y={split - 7} fill={DIM}>{f(P_HIGH, 2)} kPa</L><L x={10} y={split + 15} fill={DIM}>{f(P_LOW, 2)} kPa</L>
        {pipe([[232, 74], [142, 74]], COLD)}{pipe([[rw, 96], [rw, split - 10]], COLD)}{pipe([[rw, split + 10], [rw, 378]], COLD)}{pipe([[142, 402], [232, 402]], COLD)}
        {pipe([[ws, 378], [ws, split + 11]], FLOW)}{pipe([[ws, split - 11], [ws, 204]], FLOW)}{pipe([[ws, 172], [ws, 96]], FLOW)}
        {pipe([[ss, 96], [ss, 172]], FLOW)}{pipe([[ss, 204], [ss, split - 10]], FLOW)}{pipe([[ss, split + 10], [ss, 378]], FLOW)}
        <Vessel x={34} y={52} w={108} h={44} name="condenser" /><Vessel x={232} y={52} w={150} h={44} name="generator" /><Vessel x={34} y={378} w={108} h={44} name="evaporator" /><Vessel x={232} y={378} w={150} h={44} name="absorber" />
        <Vessel x={236} y={172} w={142} h={32} name="exchanger" /><Valve x={rw} y={split} /><Valve x={ss} y={split} />
        <circle cx={ws} cy={split} r={11} fill={PAPER} stroke={INK} strokeWidth={1.6} /><path d={`M${ws - 7},${split + 4}L${ws + 7},${split + 4}L${ws},${split - 9}Z`} fill={INK} />
        <Band pts={[[307, 12], [307, 50]]} w={11} color={HEAT} head /><L x={322} y={25} fill={HEAT}>{f(BASE.Qg)} kW</L><Band pts={[[88, 50], [88, 12]]} w={8} color={REJECT} head /><L x={102} y={25} fill={DIM}>{f(BASE.Qc)} kW</L>
        <Band pts={[[88, 458], [88, 424]]} w={8} color={COLD} head /><L x={102} y={450} fill={COLD}>{f(BASE.Qe)} kW of cold</L><Band pts={[[307, 424], [307, 460]]} w={10} color={REJECT} head /><L x={322} y={450} fill={DIM}>{f(BASE.Qa)} kW</L>
        {STATES.map((s) => {
          const q = stream(s.id), [x, y] = s.at, salt = q.w > 0, horizontal = s.n === 7 || s.n === 10, tx = horizontal ? x : x + 13;
          return (
            <g key={s.n} data-state={s.n}>
              <circle cx={x} cy={y} r={9} fill={salt ? FLOW : COLD} stroke={PAPER} strokeWidth={1.4} /><T x={x} y={y + 4} fill={PAPER} bold>{s.n}</T>
              <L x={tx} y={horizontal ? y + 27 : salt ? y - 1 : y + 4} anchor={horizontal ? "middle" : "start"}>{f(q.t, q.t % 1 > 0.05 && q.t % 1 < 0.95 ? 1 : 0)} °C</L>{salt && <L x={tx} y={y + 12} fill={DIM}>w {f(q.w, 3)}</L>}
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}

// ---- 3. the salt balance --------------------------------------------------------------------------------------

export function SaltFigure(): JSX.Element {
  const X = scale(0, 1, 12, 418), strong = stream("strongHot").flow, rows = [
    { id: "weak", name: "weak solution into the generator", salt: W_WEAK, water: 1 - W_WEAK, y: 34 }, { id: "strong", name: "strong solution out", salt: W_WEAK, water: strong - W_WEAK, y: 96 }, { id: "vapor", name: "vapor out", salt: 0, water: BASE.vapor, y: 158 }];
  return (
    <Frame id="salt" caption="Where 1 kg of weak solution goes in the generator, with lengths to scale.  The salt is the same in the first two bars.  The vapor is the water by which they differ.">
      <svg viewBox="0 0 430 206" style={wide(600)} role="img" aria-label="Bars of salt and water in one kilogram of weak solution, in the strong solution and in the vapor">
        {rows.map((r) => (
          <g key={r.id} data-bar={r.id}>
            <T x={12} y={r.y - 7} anchor="start">{r.name}: {f(r.salt + r.water, 3)} kg</T>
            {r.salt > 0 && <><rect x={X(0)} y={r.y} width={X(r.salt) - X(0)} height={30} fill={FLOW} opacity={0.85} data-salt={r.salt} /><T x={X(r.salt / 2)} y={r.y + 19} fill={PAPER} bold>salt {f(r.salt, 3)} kg</T></>}
            <rect x={r.salt > 0 ? X(r.salt) : X(strong)} y={r.y} width={X(r.water) - X(0)} height={30} fill={COLD} opacity={0.75} data-water={r.water} />
            {r.salt > 0 ? <T x={X(r.salt + r.water / 2)} y={r.y + 19} fill={PAPER} bold>water {f(r.water, 3)} kg</T> : <T x={X(strong) - 8} y={r.y + 19} anchor="end">water {f(r.water, 3)} kg</T>}
          </g>
        ))}
        <line x1={X(strong)} x2={X(strong)} y1={64} y2={194} stroke={INK} strokeDasharray="4 3" /><line x1={X(1)} x2={X(1)} y1={64} y2={194} stroke={INK} strokeDasharray="4 3" />
      </svg>
    </Frame>
  );
}

// ---- 4. the four heats -----------------------------------------------------------------------------------------

export function HeatsFigure(): JSX.Element {
  const total = BASE.Qg + BASE.Qe, X = scale(0, total, 12, 418), bar = (y: number, a: { v: number; c: string; n: string }, b: { v: number; c: string; n: string }): JSX.Element => (
    <g>{[a, b].map((q, i) => { const x0 = i ? X(a.v) : X(0); return (
      <g key={q.n} data-heat={q.n} data-kw={q.v}><rect x={x0} y={y} width={X(q.v) - X(0)} height={36} fill={q.c} stroke={PAPER} /><T x={x0 + (X(q.v) - X(0)) / 2} y={y + 16} fill={PAPER} bold>{q.n}</T><T x={x0 + (X(q.v) - X(0)) / 2} y={y + 30} fill={PAPER}>{f(q.v)} kW</T></g>); })}</g>);
  return (
    <Frame id="heats" caption={`The four heats of the machine on one scale.  What enters equals what leaves.  The pump adds ${f(BASE.W)} W, less than the thickness of a line here.`}>
      <svg viewBox="0 0 430 140" style={wide(600)} role="img" aria-label="Two bars of equal length: heat taken in at generator and evaporator, heat given away at absorber and condenser">
        <T x={12} y={16} anchor="start">heat taken in</T>{bar(22, { v: BASE.Qg, c: HEAT, n: "generator" }, { v: BASE.Qe, c: COLD, n: "evaporator: the cold" })}
        <T x={12} y={86} anchor="start">heat given to the cooling water</T>{bar(92, { v: BASE.Qa, c: REJECT, n: "absorber" }, { v: BASE.Qc, c: REJECT, n: "condenser" })}
      </svg>
    </Frame>
  );
}

// ---- 5. the exchanger ------------------------------------------------------------------------------------------------

export function ExchangerFigure({ eff }: { eff: number }): JSX.Element {
  const r = atEff(eff), X = scale(0, 1, 46, 286), Y = scale(0.5, 0.85, 226, 28), all: Pt[] = [[X(0), Y(RATIO_WITHOUT)], ...EXCHANGER.map((q): Pt => [X(q.eff), Y(heatRatio(q))])];
  const QX = scale(0, 90, 46, 286), TY = scale(30, 95, 226, 28), e = exchangerEnds(r, T_GEN), mid = QX(r.Qx / 2);
  return (
    <Frame id="exchanger" caption={`Generator at 90 °C.  First plot: heat ratio of the recorded machines; the open point is the machine without exchanger and follows from the first law.  Second plot: temperatures of the two solutions for an effectiveness of ${f(eff, 1)}, against the heat that has passed.  The strong solution enters at the right and the weak one at the left.`}>
      <Panels>
        <svg viewBox="0 0 300 270" style={wide(420)} role="img" aria-label="Heat ratio against the effectiveness of the solution exchanger">
          <Axes x0={46} x1={286} y0={226} y1={28} X={X} Y={Y} xt={[0, 0.2, 0.4, 0.6, 0.8, 1]} yt={[0.5, 0.6, 0.7, 0.8]} xname="effectiveness" yname="heat ratio" />
          <path d={line(all)} fill="none" stroke={HEAT} strokeWidth={2.2} />{all.map(([x, y], i) => <circle key={x} cx={x} cy={y} r={3.6} fill={i ? HEAT : PAPER} stroke={HEAT} strokeWidth={1.6} />)}
          <circle cx={X(r.eff)} cy={Y(heatRatio(r))} r={6.5} fill={HEAT} stroke={INK} strokeWidth={1.6} /><L x={X(r.eff) + (eff < 0.15 ? 8 : -10)} y={Y(heatRatio(r)) + (eff < 0.15 ? 18 : -9)} anchor={eff < 0.15 ? "start" : "end"}>{f(heatRatio(r), 3)}</L>
        </svg>
        <svg viewBox="0 0 300 270" style={wide(420)} role="img" aria-label={`Temperatures of the strong and the weak solution along the exchanger, ${f(r.Qx)} kW`}>
          <Axes x0={46} x1={286} y0={226} y1={28} X={QX} Y={TY} xt={[0, 20, 40, 60, 80]} yt={[30, 40, 50, 60, 70, 80, 90]} xname="heat passed, kW" yname="temperature, °C" />
          <path d={`M${QX(0)},${TY(T_ABS)}L${QX(r.Qx)},${TY(r.tWarm)}L${QX(r.Qx)},${TY(T_GEN)}L${QX(0)},${TY(r.tCool)}Z`} fill={HEAT} opacity={0.12} />
          <line x1={QX(r.Qx)} y1={TY(T_GEN)} x2={QX(0)} y2={TY(r.tCool)} stroke={HEAT} strokeWidth={2.4} /><line x1={QX(0)} y1={TY(T_ABS)} x2={QX(r.Qx)} y2={TY(r.tWarm)} stroke={FLOW} strokeWidth={2.4} />
          {[[0, r.tCool, HEAT], [r.Qx, T_GEN, HEAT], [0, T_ABS, FLOW], [r.Qx, r.tWarm, FLOW]].map(([q, t, c]) => <circle key={`${q}-${t}`} cx={QX(q as number)} cy={TY(t as number)} r={3.6} fill={c as string} />)}
          {r.Qx > 55 ? <><L x={mid + 6} y={TY((T_GEN + r.tCool) / 2) - 12} anchor="end" fill={HEAT}>strong</L><L x={mid + 10} y={TY((T_ABS + r.tWarm) / 2) + 18} fill={FLOW}>weak</L></>
            : <><L x={QX(r.Qx) + 9} y={TY(T_GEN) + 4} fill={HEAT}>strong</L><L x={QX(r.Qx) + 9} y={TY(r.tWarm) + 4} fill={FLOW}>weak</L></>}
          <L x={QX(0) + 8} y={e.cold < 12 ? TY(T_ABS) + 18 : TY((r.tCool + T_ABS) / 2) - 3}>{f(e.cold)} K</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 6. the loop on the map of the solution ------------------------------------------------------------------------------

export function LoopFigure({ tGen }: { tGen: number }): JSX.Element {
  const r = atGen(tGen), X = scale(0.56, 0.68, 46, 414), Y = scale(0, 100, 296, 28), P = (w: number, t: number): Pt => [X(w), Y(t)], inside = <Q extends { w: number }>(p: readonly Q[]): Q[] => p.filter((q) => q.w >= 0.56 && q.w <= 0.68);
  const line0 = SOLUTION.crystal, cr = line0.filter((q) => q.w >= 0.555 && q.w <= 0.684).map((q) => P(q.w, q.t)), hot = STOPS.hot;
  const up = SOLUTION.boil.high.filter((q) => q.w > W_WEAK && q.w < r.wStrong).map((q) => P(q.w, q.t));
  const loop: Pt[] = [P(W_WEAK, T_ABS), P(W_WEAK, T_FIRST_VAPOR), ...up, P(r.wStrong, tGen), P(r.wStrong, r.tCool), P(r.wValve, r.tValve)];
  return (
    <Frame id="loop" caption={`The solution on a map of temperature against mass fraction, generator at ${tGen} °C.  Gray lines: boiling at the two pressures.  Shaded: crystals form.  Small dots: the strong solution behind the exchanger in each recorded machine.  Cross: the machine at 99 °C, where the run stops.`}>
      <svg viewBox="0 0 430 340" style={wide(620)} role="img" aria-label="Loop of the solution between the boiling lines at two pressures and the crystallization line">
        <clipPath id="ac-loop"><rect x={46} y={28} width={368} height={268} /></clipPath>
        <g clipPath="url(#ac-loop)">
          <path d={`${line(cr)}L${X(0.684)},${Y(-5)}L${X(0.555)},${Y(-5)}Z`} fill={LOSS} opacity={0.16} /><path d={line(cr)} fill="none" stroke={LOSS} strokeWidth={2} />
          {(["low", "high"] as const).map((k) => <path key={k} d={line([P(0.55, boilsAt(k, 0.55)), ...SOLUTION.boil[k].filter((q) => q.w > 0.55).map((q) => P(q.w, q.t))])} fill="none" stroke={REJECT} strokeWidth={1.8} />)}
        </g>
        <Axes x0={46} x1={414} y0={296} y1={28} X={X} Y={Y} xt={[0.56, 0.58, 0.6, 0.62, 0.64, 0.66, 0.68]} yt={[0, 20, 40, 60, 80, 100]} xname="mass fraction of lithium bromide" yname="temperature, °C" grid={false} />
        <L x={X(0.562)} y={Y(97)} fill={DIM}>boiling at {f(P_HIGH, 2)} kPa</L>
        <L x={X(0.583)} y={Y(33)} fill={DIM}>boiling at {f(P_LOW, 2)} kPa</L><L x={X(0.652)} y={Y(17)} anchor="middle" fill={LOSS}>crystals</L>
        <path d={`${line(loop)}Z`} fill={FLOW} fillOpacity={0.1} stroke={FLOW} strokeWidth={2.4} strokeLinejoin="round" data-loop="" />
        {inside(GENERATOR.map((q) => ({ w: q.wStrong, t: q.tCool }))).map((q) => <circle key={q.w} cx={X(q.w)} cy={Y(q.t)} r={2} fill={INK} />)}
        <path d={`M${X(hot.w!) - 5},${Y(hot.t!) - 5}l10,10m0,-10l-10,10`} stroke={LOSS} strokeWidth={2.4} />
        {[[W_WEAK, T_ABS], [r.wStrong, tGen], [r.wStrong, r.tCool], [r.wValve, r.tValve]].map(([w, t], i) => <circle key={i} cx={X(w!)} cy={Y(t!)} r={4.2} fill={FLOW} stroke={PAPER} strokeWidth={1.2} />)}
        <L x={X(W_WEAK) - 4} y={Y(T_ABS) + 26} anchor="end">absorber</L><L x={Math.max(X(r.wStrong) + 5, 138)} y={Y(tGen) - 9} anchor="end">generator, {tGen} °C</L>
        <L x={X(r.wStrong) + (r.wStrong > 0.63 ? -9 : 9)} y={Y(r.tCool) - (r.wStrong > 0.63 ? 14 : 8)} anchor={r.wStrong > 0.63 ? "end" : "start"}>exchanger exit</L>
      </svg>
    </Frame>
  );
}

// ---- 7. cold and heat ratio against the generator temperature ------------------------------------------------------------------

export function WallsFigure({ tGen }: { tGen: number }): JSX.Element {
  const r = atGen(tGen), X = scale(78, 101, 46, 286), hot = STOPS.hot.tGen, last = GENERATOR[GENERATOR.length - 1]!.tGen;
  const panel = (id: string, name: string, Y: (v: number) => number, yt: number[], v: (q: (typeof GENERATOR)[number]) => number, color: string, label: string, bound?: boolean): JSX.Element => (
    <svg viewBox="0 0 300 270" style={wide(420)} role="img" aria-label={`${name} against the generator temperature`} data-panel={id}>
      <rect x={X(78)} y={28} width={X(T_FIRST_VAPOR) - X(78)} height={198} fill={REJECT} opacity={0.35} /><rect x={X(hot)} y={28} width={X(101) - X(hot)} height={198} fill={LOSS} opacity={0.22} />
      <Axes x0={46} x1={286} y0={226} y1={28} X={X} Y={Y} xt={[80, 85, 90, 95, 100]} yt={yt} xname="generator temperature, °C" yname={name} />
      {bound && <><path d={line(GENERATOR.map((q): Pt => [X(q.tGen), Y(carnotBound(q.tGen))]))} fill="none" stroke={INK} strokeWidth={1.6} strokeDasharray="6 4" /><L x={X(83)} y={Y(1.2)}>reversible machine</L></>}
      <path d={line([[X(T_FIRST_VAPOR), Y(0)], ...GENERATOR.map((q): Pt => [X(q.tGen), Y(v(q))])])} fill="none" stroke={color} strokeWidth={2.4} />
      <circle cx={X(tGen)} cy={Y(v(r))} r={6} fill={color} stroke={INK} strokeWidth={1.6} /><L x={X(tGen) + (tGen > 94 ? -10 : 10)} y={Y(v(r)) + (tGen > 94 ? -9 : 15)} anchor={tGen > 94 ? "end" : "start"}>{label}</L>
      <text transform={`translate(${X(79.4) + 4} 127) rotate(-90)`} textAnchor="middle" fontSize={11} fill={INK}>no vapor</text><text transform={`translate(${X(100) + 4} 127) rotate(-90)`} textAnchor="middle" fontSize={11} fill={LOSS}>crystals</text>
    </svg>
  );
  return (
    <Frame id="walls" caption={`Cold and heat ratio with an effectiveness of 0.6 and 1 kg/s of weak solution.  The solution starts to boil at ${f(T_FIRST_VAPOR)} °C.  The machine runs at ${last} °C, and at ${hot} °C the run stops.`}>
      <Panels>
        {panel("cold", "cold, kW", scale(0, 320, 226, 28), [0, 50, 100, 150, 200, 250, 300], (q) => q.Qe, COLD, `${g(r.Qe)} kW`)}
        {panel("ratio", "heat ratio", scale(0, 1.3, 226, 28), [0, 0.2, 0.4, 0.6, 0.8, 1, 1.2], heatRatio, HEAT, f(heatRatio(r), 3), true)}
      </Panels>
    </Frame>
  );
}

// ---- 8. the losses ------------------------------------------------------------------------------------------------------------

export function LossesFigure(): JSX.Element {
  const X = scale(0, 36, 126, 352), row = 24, kw = scale(0, REVERSIBLE_COLD, 12, 418), y0 = 58 + LOSSES.length * row;
  const parts = [{ id: "delivered", v: BASE.Qe, c: COLD }, ...LOSSES.slice(0, 3).map((l, i) => ({ id: l.id, v: l.coldLost, c: [LOSS, HEAT, WORK][i]! })), { id: "rest", v: LOSSES.slice(3).reduce((s, l) => s + l.coldLost, 0), c: REJECT }];
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((s, p) => s + p.v, 0));
  return (
    <Frame id="losses" caption={`Upper bar: the cold of the reversible machine for the same generator heat, ${g(REVERSIBLE_COLD, 4)} kW, divided into the cold delivered and the cold lost in each device.  Lower bars: the same losses one by one, with the entropy made beside them.`}>
      <svg viewBox={`0 0 430 ${y0 + 8}`} style={wide(620)} role="img" aria-label="Cold lost and entropy made in each device of the machine">
        {parts.map((p, i) => <g key={p.id} data-part={p.id} data-kw={p.v}><rect x={kw(starts[i]!)} y={10} width={kw(p.v) - kw(0)} height={28} fill={p.c} stroke={PAPER} /></g>)}
        <T x={kw(BASE.Qe / 2)} y={28} fill={PAPER} bold>cold delivered {f(BASE.Qe)} kW</T>
        {LOSSES.map((l, i) => (
          <g key={l.id} data-loss={l.id}>
            <T x={120} y={64 + i * row + 4} anchor="end">{l.name}</T><rect x={X(0)} y={64 + i * row - 8} width={Math.max(0.8, X(l.coldLost) - X(0))} height={16} fill={i < 3 ? parts[i + 1]!.c : REJECT} />
            <T x={X(l.coldLost) + 6} y={64 + i * row + 4} anchor="start">{l.coldLost < 0.95 ? f(l.coldLost, 2) : f(l.coldLost)} kW{i < 5 ? `, ${l.made < 0.95 ? f(l.made, 2) : f(l.made)} W/K` : ""}</T>
          </g>
        ))}
      </svg>
    </Frame>
  );
}

export const FIGURE_IDS = ["vapor-pressure", "machine", "salt", "heats", "exchanger", "loop", "walls", "losses"] as const;
