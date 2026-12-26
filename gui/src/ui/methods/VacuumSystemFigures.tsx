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
  VacuumSystemFigures -- the ten figures of the chapter `vacuum-system`
  (BACKLOG C777), plain SVG on the shared marks.  Every length that stands for a
  quantity and every printed number comes from vacuumSystemFacts.ts; the set of
  section 1 is a sketch, and its arrows are not to scale.
\*---------------------------------------------------------------------------*/

import {
  AIR, ATM, BARE, COST, DEEP, EQUAL, HAND, LEAKS, LEAK_WARM, ONE_STAGE, P_COL, PROPS, SPLIT, STREAM, TRAINS, VENT,
  f, flowShare, k, leak, loadOf, perLoad, psat, split, vent, ventCost, type Train,
} from "./vacuumSystemFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const logScale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * Math.log(v / d0) / Math.log(d1 / d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={11} fill={fill} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;
const LogY = ({ Y, ticks, x0, x1 }: { Y: (v: number) => number; ticks: readonly (readonly [number, string])[]; x0: number; x1: number }): JSX.Element => (
  <g>{ticks.map(([v, n]) => <g key={n}><line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} stroke={DIM} strokeOpacity={0.22} /><T x={x0 - 5} y={Y(v) + 4} anchor="end">{n}</T></g>)}</g>
);
const Dots = ({ p, color, data }: { p: readonly Pt[]; color: string; data?: string }): JSX.Element => <g data-dots={data}>{p.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={3.8} fill={color} stroke={PAPER} />)}</g>;
const Ring = ({ x, y }: { x: number; y: number }): JSX.Element => <circle cx={x} cy={y} r={7} fill="none" stroke={INK} strokeWidth={2} />;
const bar = (p: number, d = 2): string => f(p / 1e5, d);
const STAGE = [HEAT, COLD, WORK] as const, STAGE_KEY = [{ color: HEAT, name: "first stage" }, { color: COLD, name: "second stage" }, { color: WORK, name: "third stage" }];

// ---- 1. the set ----------------------------------------------------------------------------------------------

export const STATIONS: readonly { name: readonly string[]; kg: number; p: number; by: "start" | "condenser" | "ejector" }[] = [
  { name: ["column", "head"], kg: STREAM.overhead.kg, p: STREAM.overhead.p, by: "start" }, { name: ["main", "condenser"], kg: STREAM.mainVent.kg, p: STREAM.mainVent.p, by: "condenser" }, { name: ["vent", "condenser"], kg: STREAM.load.kg, p: STREAM.load.p, by: "condenser" },
  { name: ["ejector", "1"], kg: STREAM.d1.kg, p: STREAM.d1.p, by: "ejector" }, { name: ["inter-", "condenser"], kg: STREAM.vent.kg, p: STREAM.vent.p, by: "condenser" }, { name: ["ejector", "2"], kg: STREAM.d2.kg, p: STREAM.d2.p, by: "ejector" }, { name: ["after-", "condenser"], kg: STREAM.exhaust.kg, p: STREAM.exhaust.p, by: "condenser" },
];

const W = 56;
function Unit({ x, y, name, ejector = false }: { x: number; y: number; name: readonly string[]; ejector?: boolean }): JSX.Element {
  const c = ejector ? HEAT : COLD, d = ejector ? `M${x},${y} L${x + W * 0.45},${y + 9} L${x + W},${y} L${x + W},${y + 40} L${x + W * 0.45},${y + 31} L${x},${y + 40} Z` : `M${x},${y} H${x + W} V${y + 40} H${x} Z`;
  return <g><path d={d} fill={c} fillOpacity={0.14} stroke={c} strokeWidth={1.6} />{name.map((s, i) => <T key={s} x={x + W / 2} y={y + (name.length === 1 ? 24 : 18) + 12 * i} size={10}>{s}</T>)}</g>;
}
const out = (x: number, y: number, a: string): JSX.Element => <g key={`o${x}`}><Thin from={[x, y]} to={[x, y + 18]} color={COLD} width={2} /><T x={x} y={y + 30}>{a}</T></g>;

export function SetFigure(): JSX.Element {
  const S = STREAM, y1 = 34, y2 = 166, X = [44, 144, 244, 344] as const, mid = (y: number): number => y + 20;
  const Xs = scale(0, 6, 56, 404), Y = logScale(5, 6000, 128, 20), Yp = logScale(8000, 120000, 236, 176);
  return (
    <Frame id="set" caption="A column head and its vacuum system.  Drawing: gas in kg/h along the line, liquid down, steam from above; the arrows are not to scale.  Plot: gas that leaves each piece of equipment, on a logarithmic axis, and its pressure below.  The bars fall at the condensers, in blue.  The pressure climbs at the ejectors, in orange.">
      <Panels min={330}>
        <svg viewBox="0 0 430 256" style={wide(560)} role="img" aria-label="Column head, main condenser, vent condenser, two ejectors with a condenser after each, with the flows in kilograms per hour">
          <rect x={1} y={24} width={41} height={86} rx={9} fill={REJECT} fillOpacity={0.14} stroke={INK} /><T x={21.5} y={64} size={10}>column</T>
          <Thin from={[42, mid(y1)]} to={[118, mid(y1)]} width={3} color={REJECT} /><T x={79} y={mid(y1) - 8}>{k(S.overhead.kg, 4)}</T>
          <Unit x={119} y={y1} name={["main", "condenser"]} />{out(147, y1 + 40, `${k(S.distillate.kg, 4)}`)}
          <Thin from={[175, mid(y1)]} to={[243, mid(y1)]} width={2} color={REJECT} /><T x={208} y={mid(y1) - 8}>{f(S.mainVent.kg, 1)}</T>
          <Unit x={244} y={y1} name={["vent", "condenser"]} />{out(272, y1 + 40, f(S.ventLiquid.kg, 1))}
          <path d={`M300,${mid(y1)} H418 V126 H14 V${mid(y2)}`} fill="none" stroke={REJECT} strokeWidth={1.6} /><Thin from={[14, mid(y2)]} to={[43, mid(y2)]} color={REJECT} width={1.6} /><L x={308} y={mid(y1) - 8}>suction load</L><L x={342} y={mid(y1) + 16} bold>{f(S.load.kg, 1)} kg/h</L>
          {([["ejector", "1"], ["inter-", "condenser"], ["ejector", "2"], ["after-", "condenser"]] as const).map((n, i) => <Unit key={i} x={X[i]!} y={y2} name={n} ejector={i % 2 === 0} />)}
          {([[S.d1.kg, 100], [S.vent.kg, 200], [S.d2.kg, 300]] as const).map(([v, x]) => <g key={x}><Thin from={[x, mid(y2)]} to={[x + 43, mid(y2)]} color={REJECT} width={1.6} /><T x={x + 20} y={mid(y2) - 7}>{f(v, 1)}</T></g>)}
          <Thin from={[400, mid(y2)]} to={[426, mid(y2)]} color={REJECT} width={1.6} /><T x={428} y={mid(y2) - 9} anchor="end" size={10}>{f(S.exhaust.kg, 1)}</T><T x={428} y={mid(y2) + 16} anchor="end" size={10}>out</T>
          {([[S.motive1.kg, 70], [S.motive2.kg, 270]] as const).map(([v, x]) => <g key={x}><Thin from={[x, 146]} to={[x, 172]} color={HEAT} width={2} /><L x={x + 6} y={144} fill={HEAT}>steam {f(v, 1)}</L></g>)}
          {out(172, y2 + 40, f(S.condensate1.kg, 1))}{out(372, y2 + 40, f(S.condensate2.kg, 1))}<T x={8} y={252} anchor="start" fill={DIM}>all in kg/h</T>
        </svg>
        <svg viewBox="0 0 430 284" style={wide(560)} role="img" aria-label="Gas flow and pressure after each piece of equipment">
          <LogY Y={Y} x0={40} x1={420} ticks={[[10, "10"], [100, "100"], [1000, "1000"]]} /><T x={8} y={11} anchor="start" fill={DIM}>gas that leaves, kg/h</T><line x1={40} x2={420} y1={128} y2={128} stroke={INK} />
          {STATIONS.map((s, i) => <g key={s.name.join()} data-gas={s.kg}><rect x={Xs(i) - 15} y={Y(s.kg)} width={30} height={128 - Y(s.kg)} fill={s.by === "ejector" ? HEAT : s.by === "condenser" ? COLD : REJECT} /><T x={Xs(i)} y={Y(s.kg) - 4}>{s.kg > 100 ? k(s.kg, 4) : f(s.kg, 1)}</T></g>)}
          <LogY Y={Yp} x0={40} x1={420} ticks={[[1e4, "0.1"], [1e5, "1"]]} /><T x={8} y={158} anchor="start" fill={DIM}>pressure, bar</T>
          <path d={line(STATIONS.map((s, i): Pt => [Xs(i), Yp(s.p)]))} fill="none" stroke={FLOW} strokeWidth={2.4} /><Dots p={STATIONS.map((s, i): Pt => [Xs(i), Yp(s.p)])} color={FLOW} data="pressure" />
          {[2, 4, 6].map((i) => <L key={i} x={Xs(i)} y={Yp(STATIONS[i]!.p) - 9} anchor="middle">{bar(STATIONS[i]!.p)}</L>)}
          {STATIONS.map((s, i) => <g key={i}>{s.name.map((n, j) => <T key={n} x={Xs(i)} y={256 + 12 * j} size={10}>{n}</T>)}</g>)}
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 2. the hole --------------------------------------------------------------------------------------------------

export function HoleFigure(): JSX.Element {
  const X1 = scale(0, 20, 40, 286), Y1 = scale(0, 20, 226, 28), X2 = scale(0, 1.05, 40, 286), Y2 = scale(0, 12, 226, 28), A = HAND.holeMm2, crit = HAND.criticalPa / 1e5;
  const curve = Array.from({ length: 121 }, (_, i): Pt => { const p = ATM * i / 120; return [X2(p / 1e5), Y2(AIR.kg * flowShare(p))]; });
  return (
    <Frame id="hole" caption={`Air through an ideal hole, by the formula of this section.  First plot: the flow against the area, for any column below ${bar(HAND.criticalPa)} bar; the ring is the declared leak.  Second plot: that same hole of ${f(A, 1)} mm² with another pressure inside.  In the shaded range the flow does not change.`}>
      <Panels>
        <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label="Air flow against hole area, a straight line">
          <Axes x0={40} x1={286} y0={226} y1={28} X={X1} Y={Y1} xt={[0, 5, 10, 15, 20]} yt={[0, 5, 10, 15, 20]} xname="area of the hole, mm²" yname="air that enters, kg/h" />
          <line x1={X1(0)} y1={Y1(0)} x2={X1(20)} y2={Y1(20 * HAND.kghPerMm2)} stroke={HEAT} strokeWidth={2.4} /><Ring x={X1(A)} y={Y1(AIR.kg)} />
          <L x={X1(A) + 8} y={Y1(AIR.kg) + 20}>{f(A, 1)} mm², {f(AIR.kg, 1)} kg/h</L>
        </svg>
        <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label="Air flow against the pressure inside, flat below half an atmosphere">
          <rect x={40} y={28} width={X2(crit) - 40} height={198} fill={COLD} opacity={0.12} />
          <Axes x0={40} x1={286} y0={226} y1={28} X={X2} Y={Y2} xt={[0, 0.2, 0.4, 0.6, 0.8, 1]} yt={[0, 2, 4, 6, 8, 10, 12]} xname="pressure in the column, bar" yname="air that enters, kg/h" />
          <path d={line(curve)} fill="none" stroke={HEAT} strokeWidth={2.4} data-curve="hole" /><Ring x={X2(P_COL / 1e5)} y={Y2(AIR.kg)} />
          <L x={X2(crit) - 6} y={Y2(5)} anchor="end" fill={COLD}>speed of sound</L><L x={X2(crit) - 6} y={Y2(5) + 14} anchor="end" fill={COLD}>in the hole</L><L x={X2(crit) + 6} y={Y2(1)}>{bar(HAND.criticalPa)} bar</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 3. the load against temperature --------------------------------------------------------------------------------

/** Vapor pressure between the engine's points: a straight piece of ln p against 1/T. */
const PS: readonly Pt[] = [...VENT.map((r): Pt => [r.t, r.water * P_COL]), [318, PROPS.psat[318]]];
export const psatAt = (t: number): number => { const i = Math.max(1, PS.findIndex((q) => q[0] >= t)), a = PS[i - 1]!, b = PS[i]!; const w = (1 / t - 1 / a[0]) / (1 / b[0] - 1 / a[0]); return a[1] * (b[1] / a[1]) ** w; };
const DEW = leak(1).boils;

export function LoadFigure({ t }: { t: number }): JSX.Element {
  const X = scale(292, 320, 46, 414), Y = scale(0, 60, 246, 28), at = vent(t), ts = Array.from({ length: 2500 }, (_, i) => 293 + i * 0.01).filter((v) => loadOf(AIR.kg, psatAt(v) / P_COL).kg <= 60);
  const top = ts.map((v): Pt => [X(v), Y(loadOf(AIR.kg, psatAt(v) / P_COL).kg)]);
  return (
    <Frame id="load" caption={`Suction load at ${bar(P_COL)} bar against the temperature at which the gas leaves the last condenser.  Gray: the air, always ${f(AIR.kg, 1)} kg/h.  Blue: the water it carries.  Dots: runs.  The line between them is the saturation formula.  The dashed line is ${f(DEW, 0)} K, where the vapor pressure of water equals the pressure of the column.  The ring marks the temperature chosen in Example 4.`}>
      <svg viewBox="0 0 430 290" style={wide(620)} role="img" aria-label="Suction load against temperature, air and water">
        <path d={`${line([[X(293), Y(AIR.kg)], ...top])} L${top[top.length - 1]![0].toFixed(1)},${Y(AIR.kg)} Z`} fill={COLD} opacity={0.3} /><rect x={X(293)} y={Y(AIR.kg)} width={X(DEW) - X(293)} height={Y(0) - Y(AIR.kg)} fill={REJECT} opacity={0.35} />
        <Axes x0={46} x1={414} y0={246} y1={28} X={X} Y={Y} xt={[295, 300, 305, 310, 315, 320]} yt={[0, 10, 20, 30, 40, 50, 60]} xname="temperature of the gas, K" yname="suction load, kg/h" />
        <path d={line(top)} fill="none" stroke={COLD} strokeWidth={2.4} /><line x1={X(DEW)} x2={X(DEW)} y1={246} y2={28} stroke={LOSS} strokeWidth={1.8} strokeDasharray="6 4" /><Dots p={VENT.map((r): Pt => [X(r.t), Y(r.load)])} color={COLD} data="load" /><Ring x={X(at.t)} y={Y(at.load)} />
        <L x={X(300)} y={Y(4)} bold>air</L><L x={X(310)} y={Y(13)} fill={COLD} bold>water</L><L x={X(303) - 6} y={Y(vent(303).load) - 12} anchor="middle">{f(vent(303).load, 1)}</L><L x={X(316) - 11} y={Y(vent(316).load) + 4} anchor="end">{f(vent(316).load, 1)}</L><L x={X(DEW) - 7} y={40} anchor="end" fill={LOSS}>no room for air</L>
      </svg>
    </Frame>
  );
}

// ---- 4. steam against the vent temperature ---------------------------------------------------------------------------

export function VentFigure({ t }: { t: number }): JSX.Element {
  const X = scale(-0.6, 5.6, 40, 420), Y = scale(0, 150, 226, 34);
  return (
    <Frame id="vent" caption="Steam of the two ejectors for six temperatures of the gas at the suction, with the cost of energy in EUR/h above each bar: steam, and the cooling of the vent condenser, of the intercondenser and of the aftercondenser.  At 316 K the vent condenser is absent.  The outlined bar is the temperature chosen above.">
      <svg viewBox="0 0 430 272" style={wide(620)} role="img" aria-label="Motive steam by stage for six vent temperatures, with the cost of energy">
        <Axes x0={40} x1={420} y0={226} y1={34} X={X} Y={Y} xt={[]} yt={[0, 20, 40, 60, 80, 100, 120, 140]} yname="steam, kg/h; EUR/h above the bars" />
        {VENT.map((r, i) => <g key={r.t} data-steam={r.steam1 + r.steam2}><rect x={X(i) - 19} y={Y(r.steam1)} width={38} height={Y(0) - Y(r.steam1)} fill={HEAT} /><rect x={X(i) - 19} y={Y(r.steam1 + r.steam2)} width={38} height={Y(0) - Y(r.steam2)} fill={COLD} />
          {r.t === t && <rect x={X(i) - 22} y={Y(r.steam1 + r.steam2) - 3} width={44} height={Y(0) - Y(r.steam1 + r.steam2) + 3} fill="none" stroke={INK} strokeWidth={2} />}
          <L x={X(i)} y={Y(r.steam1 + r.steam2) - 8} anchor="middle" bold>{f(ventCost(r), 2)}</L><T x={X(i)} y={242}>{r.t}</T></g>)}
        <T x={420} y={262} anchor="end" fill={DIM}>temperature of the gas at the suction, K</T>
      </svg>
      <Key items={STAGE_KEY.slice(0, 2)} />
    </Frame>
  );
}

// ---- 5. one stage -------------------------------------------------------------------------------------------------------

export function StageFigure(): JSX.Element {
  const X = scale(0, 1.75, 40, 414), Y = scale(0, 40, 246, 28), z = TRAINS.one.pZero[0]! / 1e5, p = ONE_STAGE.map((r): Pt => [X(r.p / 1e5), Y(perLoad(r.steam))]), last = TRAINS.one;
  return (
    <Frame id="stage" caption={`Steam of a single ejector stage for each kilogram of load, from ${bar(P_COL)} bar to the pressure on the axis.  Dots: runs.  The dashed line is the pressure that this stage reaches with no load.  It belongs to 8 bar steam and to the three assumed efficiencies.`}>
      <svg viewBox="0 0 430 290" style={wide(620)} role="img" aria-label="Steam per kilogram of load against discharge pressure of one stage, rising toward a limit">
        <defs><clipPath id="vac-stage"><rect x={40} y={28} width={374} height={218} /></clipPath></defs>
        <Axes x0={40} x1={414} y0={246} y1={28} X={X} Y={Y} xt={[0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75]} yt={[0, 10, 20, 30, 40]} xname="pressure at the outlet, bar" yname="kg of steam per kg of load" />
        <g clipPath="url(#vac-stage)"><path d={line(p)} fill="none" stroke={HEAT} strokeWidth={2.4} /><Dots p={p.filter((q) => q[1] >= 28)} color={HEAT} data="stage" /></g>
        <line x1={X(z)} x2={X(z)} y1={246} y2={28} stroke={LOSS} strokeWidth={1.8} strokeDasharray="6 4" /><L x={X(z) - 6} y={Y(3)} anchor="end" fill={LOSS}>{f(z, 2)} bar: no load</L>
        <Ring x={X(ATM / 1e5)} y={Y(perLoad(last.total))} /><L x={X(1) - 10} y={Y(perLoad(last.total)) - 10} anchor="end">the atmosphere: {f(perLoad(last.total), 1)}</L>
      </svg>
    </Frame>
  );
}

// ---- 6. five arrangements ----------------------------------------------------------------------------------------------------

export const ARRANGEMENTS: readonly { key: keyof typeof TRAINS; name: string }[] = [{ key: "one", name: "one stage" }, { key: "twoBare", name: "two stages, nothing between" }, { key: "two", name: "two stages, condenser between" }, { key: "threeBare", name: "three stages, nothing between" }, { key: "three", name: "three stages, two condensers" }];

export function TrainsFigure(): JSX.Element {
  const X = scale(0, 250, 10, 420), h = 44;
  return (
    <Frame id="trains" caption={`Steam of five arrangements that take the same load from ${bar(P_COL)} bar to the atmosphere, split by stage.  Compare the second bar with the first, and then with the third.  All five are one balance with the same three assumed efficiencies in every stage.`}>
      <svg viewBox={`0 0 430 ${5 * h + 6}`} style={wide(640)} role="img" aria-label="Motive steam of five arrangements of ejector stages, split by stage">
        {ARRANGEMENTS.map(({ key, name }, i) => { const r: Train = TRAINS[key]; let x = 0; return (
          <g key={key} data-train={r.total}><T x={10} y={i * h + 14} anchor="start">{name}</T>
            {r.steam.map((s, j) => { const a = x; x += s; return <rect key={j} x={X(a)} y={i * h + 19} width={X(s) - 10} height={17} fill={STAGE[j]} />; })}
            <T x={X(r.total) + 6} y={i * h + 32} anchor="start" bold>{f(r.total, r.total < 100 ? 1 : 0)} kg/h</T></g>); })}
      </svg>
      <Key items={STAGE_KEY} />
    </Frame>
  );
}

// ---- 7. the pressure between two stages -------------------------------------------------------------------------------------------

export function SplitFigure({ p, cooled }: { p: number; cooled: boolean }): JSX.Element {
  const X = scale(0.05, 0.62, 40, 414), Y = scale(0, 180, 246, 28), rows = cooled ? SPLIT : BARE, at = split(p, cooled), of = (key: "steam1" | "steam2" | "total", r = rows): Pt[] => r.map((q): Pt => [X(q.p / 1e5), Y(q[key])]);
  return (
    <Frame id="split" caption={`Steam of two stages against the pressure between them, ${cooled ? "with the condenser at 313 K between the stages" : "with nothing between the stages"}.  Thin lines: each stage.  Thick line: the sum.  Gray: pressures at which even pure steam does not condense at 313 K.  Dotted: equal pressure ratios.  Dots: runs.  Rings: the pressure chosen above.`}>
      <svg viewBox="0 0 430 290" style={wide(620)} role="img" aria-label="Steam of the first stage, of the second and in total against the pressure between the stages">
        <rect x={40} y={28} width={X(psat(313) / 1e5) - 40} height={218} fill={REJECT} opacity={0.35} />
        <Axes x0={40} x1={414} y0={246} y1={28} X={X} Y={Y} xt={[0.1, 0.2, 0.3, 0.4, 0.5, 0.6]} yt={[0, 30, 60, 90, 120, 150, 180]} xname="pressure between the stages, bar" yname="steam, kg/h" />
        <line x1={X(EQUAL / 1e5)} x2={X(EQUAL / 1e5)} y1={246} y2={28} stroke={INK} strokeDasharray="2 4" /><L x={X(EQUAL / 1e5) + 6} y={40}>equal ratios, {bar(EQUAL)}</L>
        <path d={line(of("steam1"))} fill="none" stroke={HEAT} strokeWidth={1.5} /><path d={line(of("steam2"))} fill="none" stroke={COLD} strokeWidth={1.5} /><path d={line(of("total"))} fill="none" stroke={INK} strokeWidth={2.8} />
        <Dots p={of("steam1")} color={HEAT} data="steam1" /><Dots p={of("steam2")} color={COLD} data="steam2" /><Dots p={of("total")} color={INK} data="total" /><Ring x={X(p / 1e5)} y={Y(at.total)} /><Ring x={X(p / 1e5)} y={Y(at.steam1)} /><Ring x={X(p / 1e5)} y={Y(at.steam2)} />
      </svg>
      <Key items={[{ color: INK, name: "both stages" }, ...STAGE_KEY.slice(0, 2)]} />
    </Frame>
  );
}

// ---- 8. ladders from 20 mbar --------------------------------------------------------------------------------------------------------

export function LadderFigure(): JSX.Element {
  const X = scale(-0.6, 7.6, 40, 422), Y = logScale(1500, 130000, 256, 48);
  return (
    <Frame id="ladder" caption={`Eight sets that take dry air from 20 mbar to the atmosphere, each drawn as a ladder of pressures; steam in kg/h on top.  Filled dot: the condenser there takes liquid out.  Open dot: it only cools the gas.  Dashed line: vapor pressure of water at 313 K, the temperature of every condenser.  The first set has two stages.`}>
      <svg viewBox="0 0 430 296" style={wide(640)} role="img" aria-label="Pressure ladders of eight ejector sets from 20 millibar, with their steam">
        <T x={6} y={12} anchor="start" fill={DIM}>steam, kg/h</T>
        <LogY Y={Y} x0={40} x1={422} ticks={[[2000, "0.02"], [5000, "0.05"], [10000, "0.1"], [20000, "0.2"], [50000, "0.5"], [100000, "1"]]} /><T x={6} y={284} anchor="start" fill={DIM}>pressure, bar</T>
        <line x1={40} x2={422} y1={Y(psat(313))} y2={Y(psat(313))} stroke={LOSS} strokeWidth={1.8} strokeDasharray="6 4" />
        {DEEP.map((r, i) => { const ps = [2000, ...r.pressures, ATM]; return (
          <g key={i} data-deep={r.total}>{ps.slice(1).map((q, j) => <line key={q} x1={X(i)} x2={X(i)} y1={Y(ps[j]!) - 1.5} y2={Y(q) + 1.5} stroke={STAGE[j]} strokeWidth={9} />)}
            {r.pressures.map((q, j) => <circle key={q} cx={X(i)} cy={Y(q)} r={7} fill={r.condensed[j]! > 0 ? COLD : PAPER} stroke={INK} strokeWidth={1.6} data-condenses={r.condensed[j]! > 0 ? 1 : 0} />)}
            <L x={X(i)} y={30} anchor="middle" bold>{f(r.total, 1)}</L></g>); })}
      </svg>
      <Key items={STAGE_KEY} />
    </Frame>
  );
}

// ---- 9. another leak ---------------------------------------------------------------------------------------------------------------------

export function LeakFigure({ air }: { air: number }): JSX.Element {
  const X = scale(0.3, 3.2, 44, 286), Y1 = scale(0, 0.5, 226, 28), Y2 = scale(300, 355, 226, 28), at = leak(air), a = LEAKS.map((r): Pt => [X(r.air), Y1(r.p / 1e5)]), b = LEAKS.map((r): Pt => [X(r.air), Y2(r.boils)]);
  return (
    <Frame id="leak" caption={`The set of the case with its steam held, for five leaks.  First plot: the pressure of the column at which the set still reaches the atmosphere.  Second plot: the temperature at which water boils at that pressure.  Square: the declared leak with the vent gas at 308 K.  This is a balance with constant efficiencies, not the curve of an ejector.  Ring: the leak chosen above.`}>
      <Panels>
        <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label="Column pressure against the leak">
          <Axes x0={44} x1={286} y0={226} y1={28} X={X} Y={Y1} xt={[0.5, 1, 1.5, 2, 2.5, 3]} yt={[0, 0.1, 0.2, 0.3, 0.4, 0.5]} xname="leak, times the declared one" yname="pressure of the column, bar" />
          <path d={line(a)} fill="none" stroke={FLOW} strokeWidth={2.4} /><Dots p={a} color={FLOW} data="pressure" /><rect x={X(1) - 4} y={Y1(LEAK_WARM.p / 1e5) - 4} width={8} height={8} fill={LOSS} /><Ring x={X(air)} y={Y1(at.p / 1e5)} /><L x={X(air) + (air > 2 ? -12 : 10)} y={Y1(at.p / 1e5) + (air > 2 ? 4 : 18)} anchor={air > 2 ? "end" : "start"}>{f(at.p / 1e5, 3)} bar</L>
        </svg>
        <svg viewBox="0 0 300 270" style={wide(430)} role="img" aria-label="Boiling temperature of water against the leak">
          <Axes x0={44} x1={286} y0={226} y1={28} X={X} Y={Y2} xt={[0.5, 1, 1.5, 2, 2.5, 3]} yt={[300, 310, 320, 330, 340, 350]} xname="leak, times the declared one" yname="water boils at, K" />
          <path d={line(b)} fill="none" stroke={HEAT} strokeWidth={2.4} /><Dots p={b} color={HEAT} data="boils" /><rect x={X(1) - 4} y={Y2(LEAK_WARM.boils) - 4} width={8} height={8} fill={LOSS} /><Ring x={X(air)} y={Y2(at.boils)} /><L x={X(air) + (air > 2 ? -12 : 10)} y={Y2(at.boils) + (air > 2 ? 4 : 18)} anchor={air > 2 ? "end" : "start"}>{f(at.boils, 0)} K</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 10. a year of energy --------------------------------------------------------------------------------------------------------------------

export const MACHINES: readonly { key: string; name: string; form: string; color: string }[] = [
  { key: "one", name: "one ejector stage", form: "steam", color: HEAT }, { key: "two", name: "two stages, condenser between", form: "steam", color: HEAT }, { key: "three", name: "three stages, two condensers", form: "steam", color: HEAT },
  { key: "ring", name: "liquid ring pump, 40 % declared", form: "electricity", color: WORK }, { key: "dry", name: "dry pump, 0.70 declared", form: "electricity", color: WORK },
];

export function MoneyFigure(): JSX.Element {
  const X = scale(0, 42000, 10, 420), h = 44;
  return (
    <Frame id="money" caption={`Energy cost of a year of ${COST.hours} hours for the load of the case, with the cooling water of the condensers of each set in blue.  Orange: steam.  Violet: electricity.  No machine is paid for here, and the vent condenser, which stands before all five, is left out.`}>
      <svg viewBox={`0 0 430 ${5 * h + 6}`} style={wide(640)} role="img" aria-label="Yearly energy cost of three ejector sets and two pumps">
        {MACHINES.map((m, i) => { const r = COST.rows.find((q) => q.key === m.key)!, e = r.energyEurh * COST.hours, c = r.coolEurh * COST.hours; return (
          <g key={m.key} data-eury={r.eury}><T x={10} y={i * h + 14} anchor="start">{m.name}</T><rect x={10} y={i * h + 19} width={X(e) - 10} height={17} fill={m.color} />{c > 0 && <rect x={X(e)} y={i * h + 19} width={X(c) - 10} height={17} fill={COLD} />}
            <T x={X(e + c) + 6} y={i * h + 32} anchor="start" bold>{k(r.eury, 3)} EUR</T></g>); })}
      </svg>
      <Key items={[{ color: HEAT, name: "steam" }, { color: COLD, name: "cooling water" }, { color: WORK, name: "electricity" }]} />
    </Frame>
  );
}

export const FIGURE_IDS = ["set", "hole", "load", "vent", "stage", "trains", "split", "ladder", "leak", "money"] as const;
