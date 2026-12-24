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
  OperatingWindowFigures -- the drawings of the chapter `operating-window`
  (BACKLOG C417, C218), plain SVG on the shared marks.  The first figure is a
  schematic without numbers and says so; every other point is a recorded row
  of operatingWindowTable.json, read through operatingWindowFacts.ts.
\*---------------------------------------------------------------------------*/

import {
  BEDS, EO, GAUZE, HILLS, LOCI, METHANOL, NH3, NOX, PATHWAYS, SO2_AFTER, SO2_CURVE, STAIRS, T_LNK, crossing, f, g, kept, locus, pct, rateOf, reaction, sci, zeroRate, type GasRow, type ReactionId, type Stair,
} from "./operatingWindowFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11 }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;

// ---- 1. the four cuts, a schematic ----------------------------------------------------------------------

export function SketchFigure(): JSX.Element {
  const x0 = 30, x1 = 418, y0 = 262, y1 = 16, cold = 128, low = 222, high = 62;
  return (
    <Frame id="sketch" caption="A schematic without numbers, for a reaction that releases heat and makes fewer molecules.  Four cuts leave a window.  The right side leans because a higher pressure lets the gas be hotter.  Each later section replaces one cut by a curve from the simulator.">
      <svg viewBox="0 0 430 292" style={wide(600)} role="img" aria-label="Plane of temperature and pressure with four shaded regions and an open window between them">
        <rect x={x0} y={y1} width={cold - x0} height={y0 - y1} fill={COLD} opacity={0.2} />
        <path d={`M262,${low}L356,${high}L356,${y1}L${x1},${y1}L${x1},${y0}L238,${y0}Z`} fill={HEAT} opacity={0.22} />
        <rect x={cold} y={y1} width={356 - cold} height={high - y1} fill={REJECT} opacity={0.3} />
        <path d={`M${cold},${low}L262,${low}L238,${y0}L${cold},${y0}Z`} fill={WORK} opacity={0.18} />
        <path d={`M${cold},${low}L262,${low}L356,${high}L${cold},${high}Z`} fill={FLOW} fillOpacity={0.16} stroke={FLOW} strokeWidth={2.2} />
        <T x={(x0 + cold) / 2} y={128} bold>too cold</T><T x={(x0 + cold) / 2} y={144}>no useful</T><T x={(x0 + cold) / 2} y={158}>rate</T>
        <T x={366} y={176} bold>too hot</T><T x={366} y={192}>equilibrium</T><T x={366} y={206}>or a rival</T>
        <T x={(cold + 356) / 2} y={36} bold>pressure too high</T><T x={(cold + 356) / 2} y={51}>compression and steel</T>
        <T x={(cold + 248) / 2} y={240} bold>pressure too low</T><T x={(cold + 248) / 2} y={254}>not far enough</T>
        <T x={208} y={138} size={13} bold fill={FLOW}>operating window</T>
        <Thin from={[x0, y0]} to={[x1, y0]} /><Thin from={[x0, y0]} to={[x0, y1 - 6]} />
        <T x={x1} y={280} anchor="end" fill={DIM}>temperature</T><text transform={`translate(18 ${y1 + 56}) rotate(-90)`} textAnchor="middle" fontSize={11} fill={DIM}>pressure</text>
      </svg>
    </Frame>
  );
}

// ---- 2. ln K of seven reactions ----------------------------------------------------------------------------

const LINES: readonly { id: ReactionId; name: string; color: string; dash?: string; at: number }[] = [
  { id: "ethyleneOxide", name: "ethylene oxide", color: LOSS, at: 34 }, { id: "so3", name: "SO₃", color: WORK, at: 28.8 }, { id: "no2", name: "NO₂", color: COLD, dash: "6 3", at: 24 }, { id: "cumene", name: "cumene", color: REJECT, at: 19 },
  { id: "ammonia", name: "ammonia", color: COLD, at: 13.2 }, { id: "methanol", name: "methanol", color: FLOW, at: 8.4 }, { id: "airNO", name: "NO from air", color: HEAT, at: -24 },
];
export const LNK_LINES: readonly ReactionId[] = LINES.map((l) => l.id);

export function LnKFigure(): JSX.Element {
  const X = scale(1 / 1100, 1 / 298.15, 36, 336), Y = scale(-32, 36, 262, 24);
  return (
    <Frame id="lnk" caption="Logarithm of the equilibrium constant against temperature, ideal gas.  The scale of temperature is that of 1/T, which makes the lines almost straight; hot is on the left.  Circles: the constant is one.  The equations and the heats stand in the table below.">
      <svg viewBox="0 0 430 296" style={wide(640)} role="img" aria-label="Seven lines of ln K against temperature, six rising toward the cold side and one falling">
        <clipPath id="ow-lnk"><rect x={36} y={24} width={300} height={238} /></clipPath>
        {[-30, -20, -10, 0, 10, 20, 30].map((v) => <g key={v}><line x1={36} x2={336} y1={Y(v)} y2={Y(v)} stroke={v ? DIM : INK} strokeOpacity={v ? 0.22 : 1} strokeDasharray={v ? undefined : "6 4"} /><T x={30} y={Y(v) + 4} anchor="end">{String(v).replace("-", "−")}</T></g>)}
        {[1000, 800, 600, 500, 400, 300].map((t) => <g key={t}><line x1={X(1 / t)} x2={X(1 / t)} y1={262} y2={266} stroke={INK} /><T x={X(1 / t)} y={278}>{t}</T></g>)}
        <line x1={36} x2={336} y1={262} y2={262} stroke={INK} /><line x1={36} x2={36} y1={262} y2={24} stroke={INK} />
        <T x={8} y={14} anchor="start" fill={DIM}>ln K</T><T x={336} y={293} anchor="end" fill={DIM}>temperature, K</T>
        <g clipPath="url(#ow-lnk)">{LINES.map((l) => <path key={l.id} data-line={l.id} d={line(T_LNK.map((t, i): Pt => [X(1 / t), Y(reaction(l.id).lnK[i]!)]))} fill="none" stroke={l.color} strokeWidth={2.2} strokeDasharray={l.dash} />)}</g>
        {LINES.map((l) => { const z = crossing(l.id); return z && <circle key={l.id} data-crossing={z.T} cx={X(1 / z.T)} cy={Y(0)} r={4} fill={PAPER} stroke={l.color} strokeWidth={2} />; })}
        {LINES.map((l) => l.id === "airNO" ? <L key={l.id} x={X(1 / 700) + 10} y={Y(-24)} fill={l.color}>{l.name}</L> : <L key={l.id} x={342} y={Y(l.at) + 4} fill={l.color}>{l.name}</L>)}
      </svg>
    </Frame>
  );
}

// ---- 3. pressure --------------------------------------------------------------------------------------------------

const PRESSURES: readonly { bar: number; color: string }[] = [{ bar: 300, color: LOSS }, { bar: 200, color: HEAT }, { bar: 150, color: WORK }, { bar: 100, color: COLD }];
const LOOP_BARS: readonly { bar: number; color: string }[] = [{ bar: 100, color: LOSS }, { bar: 80, color: HEAT }, { bar: 50, color: COLD }];

export function PressureFigure(): JSX.Element {
  const panel = (rows: readonly GasRow[], bars: readonly { bar: number; color: string }[], X: (v: number) => number, Y: (v: number) => number, xt: number[], yt: number[], yname: string, aria: string, at: (bar: number) => [number, number]): JSX.Element => (
    <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label={aria}>
      <Axes x0={46} x1={286} y0={226} y1={28} X={X} Y={Y} xt={xt} yt={yt} xname="temperature, °C" yname={yname} />
      {bars.map((b) => {
        const mine = rows.filter((r) => r.bar === b.bar), real = mine.filter((r) => r.real !== null), [tx, dy] = at(b.bar), row = mine.find((r) => r.t === tx)!;
        return (
          <g key={b.bar} data-bar={b.bar}>
            <path d={line(mine.map((r): Pt => [X(r.t), Y(r.ideal)]))} fill="none" stroke={b.color} strokeWidth={1.6} strokeDasharray="5 4" /><path d={line(real.map((r): Pt => [X(r.t), Y(r.real!)]))} fill="none" stroke={b.color} strokeWidth={2.4} />
            {real.length < mine.length && <circle cx={X(real[0]!.t)} cy={Y(real[0]!.real!)} r={4} fill={b.color} data-stops="" />}
            <L x={X(tx) + (tx === 350 ? -6 : b.bar === 50 ? -2 : b.bar === 80 ? 2 : 5)} y={Y(row.real ?? row.ideal) + dy} anchor={tx < 262 || tx === 350 ? "end" : "start"} fill={b.color}>{b.bar} bar</L>
          </g>
        );
      })}
    </svg>
  );
  return (
    <Frame id="pressure" caption="First plot: mole fraction of ammonia at equilibrium from one mole of nitrogen and three of hydrogen.  Second plot: conversion of CO to methanol from one mole of CO and two of hydrogen.  Solid: real gas (Soave-Redlich-Kwong).  Dashed: ideal gas.  A dot ends a solid line where the product begins to condense on further cooling.">
      <Panels>
        {panel(NH3.filter((r) => r.bar >= 100), PRESSURES, scale(290, 550, 46, 286), scale(0, 0.7, 226, 28), [350, 400, 450, 500, 550], [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7], "mole fraction of NH₃", "Equilibrium ammonia against temperature at four pressures", () => [350, 4])}
        {panel(METHANOL, LOOP_BARS, scale(205, 300, 46, 286), scale(0, 1, 226, 28), [220, 240, 260, 280, 300], [0, 0.2, 0.4, 0.6, 0.8, 1], "conversion of CO", "Equilibrium conversion of CO against temperature at three pressures", (bar) => bar === 50 ? [250, 32] : bar === 80 ? [237.5, -9] : [262.5, -9])}
      </Panels>
    </Frame>
  );
}

// ---- 4. the hill ------------------------------------------------------------------------------------------------------

export function HillFigure({ atm }: { atm: number }): JSX.Element {
  const X = scale(600, 900, 46, 286), Y = scale(0, 400, 226, 28), hill = (h: readonly { T: number; r: number }[]): Pt[] => [...h.filter((q) => q.r > 0).map((q): Pt => [X(q.T), Y(q.r)]), [X(zeroRate(h)), Y(0)]];
  const X2 = scale(0.05, 0.45, 46, 286), Y2 = scale(640, 940, 226, 28), a = locus(200, 0.15), b = locus(200, 0.3);
  return (
    <Frame id="hill" caption={`First plot: net rate at 200 atm for two conversions of nitrogen.  Filled circles: the greatest rate.  Open circles: equilibrium, where the net rate is zero.  Second plot: the temperature of the greatest rate against conversion at three pressures; thick line and circles: ${atm} atm.`}>
      <Panels>
        <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label="Net rate of ammonia synthesis against temperature for two conversions">
          <Axes x0={46} x1={286} y0={226} y1={28} X={X} Y={Y} xt={[600, 700, 800, 900]} yt={[0, 100, 200, 300, 400]} xname="temperature, K" yname="net rate, kmol/(m³ h)" />
          <path d={line(hill(HILLS.low))} fill="none" stroke={HEAT} strokeWidth={2.4} /><path d={line(hill(HILLS.high))} fill="none" stroke={COLD} strokeWidth={2.4} />
          <circle cx={X(a.T)} cy={Y(a.r)} r={4.5} fill={HEAT} /><circle cx={X(b.T)} cy={Y(b.r)} r={4.5} fill={COLD} />
          <circle cx={X(zeroRate(HILLS.low))} cy={Y(0)} r={4.5} fill={PAPER} stroke={HEAT} strokeWidth={2} /><circle cx={X(zeroRate(HILLS.high))} cy={Y(0)} r={4.5} fill={PAPER} stroke={COLD} strokeWidth={2} />
          <L x={X(772)} y={Y(330)} anchor="end" fill={HEAT}>conversion 0.15</L><L x={X(742)} y={Y(62)} fill={COLD}>conversion 0.30</L>
        </svg>
        <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label={`Temperature of the greatest rate against conversion, ${atm} atm marked`}>
          <Axes x0={46} x1={286} y0={226} y1={28} X={X2} Y={Y2} xt={[0.1, 0.2, 0.3, 0.4]} yt={[650, 700, 750, 800, 850, 900]} xname="conversion of nitrogen" yname="best temperature, K" />
          {LOCI.map((l) => { const on = l.atm === atm; return (
            <g key={l.atm} data-locus={l.atm}>
              <path d={line(l.locus.map((q): Pt => [X2(q.X), Y2(q.T)]))} fill="none" stroke={on ? HEAT : REJECT} strokeWidth={on ? 2.8 : 1.5} />
              {on && l.locus.map((q) => <circle key={q.X} cx={X2(q.X)} cy={Y2(q.T)} r={3.8} fill={HEAT} />)}
            </g>
          ); })}
          <L x={X2(0.125)} y={Y2(905)}>300 atm</L><L x={X2(0.09)} y={Y2(792)} anchor="end" size={10.5}>150</L><L x={X2(0.09)} y={Y2(866)} anchor="end" size={10.5}>200</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 5. three pairs of bars ---------------------------------------------------------------------------------------------------

export function RivalFigure(): JSX.Element {
  const X = scale(0, 1, 12, 330), eo = EO(600), pairs = [
    { id: "eo", name: "ethylene oxide, from ethylene at 600 K", a: eo.alone, b: eo.all, rival: "the oxygen burns ethylene" }, { id: "no", name: `NO, from ammonia at ${f(GAUZE.T, 0)} K`, a: GAUZE.noDeclared / GAUZE.nh3Declared, b: GAUZE.noAll / GAUZE.nh3All, rival: "to nitrogen" },
    { id: "methanol", name: `methanol, from CO at ${f(PATHWAYS.T, 0)} K and ${f(PATHWAYS.bar, 0)} bar`, a: PATHWAYS.declared, b: PATHWAYS.all, rival: "to methane" }];
  const words = (v: number): string => v > 0.01 ? pct(v, v > 0.99 && v < 0.9995 ? 1 : 0) : v > 1e-5 ? pct(v, 2) : `${sci(100 * v)} %`;
  return (
    <Frame id="rival" caption="Share of the reactant that ends in the wanted product at equilibrium.  Upper bar of each pair: only the wanted reaction may run (for methanol, also the exchange between CO and CO₂).  Lower bar: every reaction may run.">
      <svg viewBox="0 0 430 236" style={wide(620)} role="img" aria-label="Three pairs of bars: the wanted product with and without its rival">
        {pairs.map((p, i) => { const y = 24 + i * 74; return (
          <g key={p.id} data-pair={p.id} data-alone={p.a} data-all={p.b}>
            <T x={12} y={y - 8} anchor="start" bold>{p.name}</T>
            <rect x={X(0)} y={y} width={X(1) - X(0)} height={18} fill={REJECT} opacity={0.14} /><rect x={X(0)} y={y} width={X(p.a) - X(0)} height={18} fill={FLOW} />
            <rect x={X(0)} y={y + 22} width={X(1) - X(0)} height={18} fill={LOSS} opacity={0.16} /><rect x={X(0)} y={y + 22} width={Math.max(1, X(p.b) - X(0))} height={18} fill={FLOW} />
            <T x={X(1) + 8} y={y + 13} anchor="start">{words(p.a)}</T><T x={X(1) + 8} y={y + 35} anchor="start">{words(p.b)}</T><T x={X(0.5)} y={y + 35}>{p.rival}</T>
          </g>
        ); })}
      </svg>
      <Key items={[{ color: FLOW, name: "wanted product" }, { color: LOSS, name: "not the wanted product (pale)" }]} />
    </Frame>
  );
}

// ---- 6. the beds ------------------------------------------------------------------------------------------------------------------

export function BedsFigure(): JSX.Element {
  const beds = BEDS.series.slice(0, 4), fifth = BEDS.series[4]!, start = (i: number): number => i ? beds[i - 1]!.X : 0;
  const plane = (id: string, X: (v: number) => number, Y: (v: number) => number, xt: number[], yt: number[], aria: string, zoom: boolean): JSX.Element => (
    <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label={aria}>
      <clipPath id={id}><rect x={46} y={28} width={240} height={198} /></clipPath>
      <Axes x0={46} x1={286} y0={226} y1={28} X={X} Y={Y} xt={xt} yt={yt} xname="temperature, °C" yname="conversion of SO₂" />
      <g clipPath={`url(#${id})`}>
        <path d={line(SO2_CURVE.map((q): Pt => [X(q.t), Y(q.X)]))} fill="none" stroke={INK} strokeWidth={2} />{zoom && <path d={line(SO2_AFTER.map((q): Pt => [X(q.t), Y(q.X)]))} fill="none" stroke={FLOW} strokeWidth={2} strokeDasharray="6 3" />}
        {beds.map((b, i) => <g key={b.bed} data-bed={b.bed}><line x1={X(b.tIn)} y1={Y(start(i))} x2={X(b.tOut)} y2={Y(b.X)} stroke={HEAT} strokeWidth={2.6} />{i < 3 && <line x1={X(b.tOut)} y1={Y(b.X)} x2={X(beds[i + 1]!.tIn)} y2={Y(b.X)} stroke={COLD} strokeWidth={2} strokeDasharray="4 3" />}<circle cx={X(b.tOut)} cy={Y(b.X)} r={3.6} fill={HEAT} /></g>)}
        {zoom && <g data-bed="after"><line x1={X(fifth.tIn)} y1={Y(beds[2]!.X)} x2={X(fifth.tOut)} y2={Y(fifth.X)} stroke={FLOW} strokeWidth={2.6} /><circle cx={X(fifth.tOut)} cy={Y(fifth.X)} r={3.6} fill={FLOW} /></g>}
      </g>
      {zoom ? <><L x={X(504)} y={Y(0.9222)} anchor="end" fill={HEAT}>bed 2</L><L x={X(442)} y={Y(0.955)} anchor="end" fill={HEAT}>bed 3</L><L x={X(478)} y={Y(1.0035)} fill={FLOW}>SO₃ removed</L><L x={X(415)} y={Y(0.984)} fill={HEAT} anchor="end">4</L></>
        : <><L x={X(546)} y={Y(0.36)} fill={HEAT}>bed 1</L><L x={X(530)} y={Y(0.62)} anchor="end" fill={COLD}>cooling</L><L x={X(572)} y={Y(0.91)}>equilibrium</L></>}
    </svg>
  );
  return (
    <Frame id="beds" caption={`Sulfur dioxide over four beds without cooling, ${BEDS.bar} bar.  Orange: a bed, from its inlet to equilibrium.  Blue, broken: cooling between beds.  Black: equilibrium.  The second plot enlarges the top corner.  There the green line is the last bed when the SO₃ made so far has been removed, and the broken green curve is its equilibrium.`}>
      <Panels>
        {plane("ow-beds", scale(400, 650, 46, 286), scale(0, 1, 226, 28), [400, 450, 500, 550, 600, 650], [0, 0.2, 0.4, 0.6, 0.8, 1], "Staircase of four adiabatic beds under the equilibrium curve of SO2", false)}
        {plane("ow-zoom", scale(400, 520, 46, 286), scale(0.92, 1.008, 226, 28), [400, 440, 480, 520], [0.92, 0.94, 0.96, 0.98, 1], "The last beds enlarged, with the bed after absorption", true)}
      </Panels>
    </Frame>
  );
}

// ---- 7. the race ----------------------------------------------------------------------------------------------------------------------

const CLOCKS: readonly { T: number; color: string }[] = [{ T: 2500, color: LOSS }, { T: 2125, color: HEAT }, { T: 1900, color: WORK }, { T: 1700, color: COLD }, { T: 1500, color: FLOW }];
export function RaceFigure({ stair }: { stair: Stair }): JSX.Element {
  const X = (t: number): number => scale(-5, 5, 46, 286)(Math.log10(t)), Y = scale(0, 2.2, 226, 28), RX = scale(2500, 1300, 46, 250), RY = scale(0, 1.05, 226, 28);
  const power = (e: number): React.ReactNode => e === 0 ? "1" : <>10<tspan dy={-4} fontSize={8}>{String(e).replace("-", "−")}</tspan></>;
  return (
    <Frame id="race" caption={`First plot: NO in burnt gas held at constant temperature, from 2 % at the start; time on a logarithmic scale.  Second plot: share of the NO kept while the gas cools from 2500 to 1300 K, for five cooling rates in K/s; thick: 10${"²³⁴⁵⁶"[Math.round(Math.log10(rateOf(stair))) - 2]} K/s.`}>
      <Panels>
        <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label="NO against the logarithm of time at five temperatures">
          <Axes x0={46} x1={286} y0={226} y1={28} X={(e) => X(10 ** e)} Y={Y} xt={[]} yt={[0, 0.5, 1, 1.5, 2]} xname="time, s" yname="NO, % of the gas" />
          {[-4, -2, 0, 2, 4].map((e) => <g key={e}><line x1={X(10 ** e)} x2={X(10 ** e)} y1={226} y2={230} stroke={INK} /><T x={X(10 ** e)} y={242}>{power(e)}</T></g>)}
          {CLOCKS.map((k) => { const p = NOX.decay.find((d) => d.T === k.T)!.points.filter((q) => q.t >= 1e-5); return <path key={k.T} data-clock={k.T} d={line([[X(Math.max(1e-5, p[0]!.t)), Y(p[0]!.ppm / 1e4)], ...p.map((q): Pt => [X(q.t), Y(q.ppm / 1e4)])])} fill="none" stroke={k.color} strokeWidth={2.2} />; })}
          <L x={X(2.5e-3)} y={Y(1.56)} anchor="end" fill={LOSS}>2500 K</L>
          <L x={X(0.55)} y={Y(0.62)} anchor="end" fill={HEAT}>2125 K</L><L x={X(9)} y={Y(0.3)} anchor="end" fill={WORK}>1900 K</L><L x={X(350)} y={Y(0.08)} anchor="end" fill={COLD}>1700 K</L><L x={X(4000)} y={Y(1.75)} anchor="start" fill={FLOW}>1500 K</L>
        </svg>
        <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label={`Share of NO kept against temperature while the gas cools, ${g(rateOf(stair), 1)} K/s marked`}>
          <Axes x0={46} x1={250} y0={226} y1={28} X={RX} Y={RY} xt={[2500, 2200, 1900, 1600, 1300]} yt={[0, 0.2, 0.4, 0.6, 0.8, 1]} xname="temperature, K (time runs to the right)" yname="share of the NO kept" />
          {[...STAIRS].sort((a, b) => Number(a === stair) - Number(b === stair)).map((s) => { const on = s === stair; return (
            <g key={s.dwell} data-stair={s.dwell}>
              <path d={line([[RX(NOX.hotT), RY(1)], ...s.steps.map((q): Pt => [RX(q.T), RY(q.kept)])])} fill="none" stroke={on ? HEAT : REJECT} strokeWidth={on ? 2.8 : 1.5} />{on && s.steps.map((q) => <circle key={q.T} cx={RX(q.T)} cy={RY(q.kept)} r={3} fill={HEAT} />)}
            </g>
          ); })}
          {STAIRS.map((s) => <L key={s.dwell} x={255} y={RY(kept(s)) + (rateOf(s) > 9e5 ? -1 : rateOf(s) > 9e4 ? 10 : 4)} fill={s === stair ? HEAT : INK}>{power(Math.round(Math.log10(rateOf(s))))}</L>)}
        </svg>
      </Panels>
    </Frame>
  );
}

export const FIGURE_IDS = ["sketch", "lnk", "pressure", "hill", "rival", "beds", "race"] as const;
