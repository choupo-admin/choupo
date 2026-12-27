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
  FilmCoefficientFigures -- the drawings of the chapter `film-coefficient`
  (BACKLOG C1062), plain SVG on the shared marks.  Every point is a recorded run
  of filmCoefficientTable.json; the curves of the room are the recorder's hand
  arithmetic.  Tube-side film orange, wall gray, shell-side film blue.
\*---------------------------------------------------------------------------*/

import {
  BOILING, BUNDLE, CEILING, CONDENSING, FILMS, GAS, GAS_ASKED, GAS_FLOWS, LAST, LAWS, NITROGEN, ROOM, SHELL, TIMES, TUBE, WATERS, WATER_ASKED, WATER_FLOWS, WIRE_PEAK,
  coat, cooler, f, falls, g, layerIn, layerOut, power, shares, sig, slope, whole, type Run,
} from "./filmCoefficientFacts.js";
import { DOUBT, GAS_DOUBT } from "./filmCoefficientLesson.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const logScale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => scale(Math.log(d0), Math.log(d1), r0, r1)(Math.log(v));
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const S = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11 }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;

// ---- 1. where the resistance is --------------------------------------------------------------------------------

const PARTS = [{ color: HEAT, name: "film inside the tube" }, { color: REJECT, name: "tube wall" }, { color: COLD, name: "film outside the tube" }] as const;

const TOP = 0.022, TIMES_LONGER = 50;   // right end of the common scale, m2 K/W, and the enlargement of the short bar

/** The tube of the gas cooler in cross-section, to scale, with the points where the four temperatures belong. */
function TubeSection({ r }: { r: Run }): JSX.Element {
  const cx = 34, cy = 236, mm = 20.5, ri = 500 * BUNDLE.Di * mm, ro = 500 * BUNDLE.Do * mm, gas = 1000 * layerIn(r) * mm, water = 1000 * layerOut(r) * mm, side = 290;
  const at = (rad: number, deg: number): Pt => [cx + rad * Math.cos((deg * Math.PI) / 180), cy - rad * Math.sin((deg * Math.PI) / 180)];
  const ring = (a: number, b: number): string => { const [p, q, u, v] = [at(b, 0), at(b, 90), at(a, 90), at(a, 0)]; return `M${p}A${b},${b} 0 0 0 ${q}L${u}A${a},${a} 0 0 1 ${v}Z`; };
  const dots: { deg: number; rad: number; name: React.ReactNode; dx: number; dy: number; anchor: "start" | "end" }[] = [
    { deg: 12, rad: 0.62 * ri, name: <>T<tspan dy="3" fontSize={8}>i</tspan></>, dx: 0, dy: -9, anchor: "end" }, { deg: 12, rad: ri, name: <>T<tspan dy="3" fontSize={8}>w,i</tspan></>, dx: -8 - gas, dy: -7, anchor: "end" },
    { deg: 12, rad: ro, name: <>T<tspan dy="3" fontSize={8}>w,o</tspan></>, dx: 7 + water, dy: -7, anchor: "start" }, { deg: 12, rad: ro + 42, name: <>T<tspan dy="3" fontSize={8}>o</tspan></>, dx: 7, dy: 14, anchor: "start" },
  ];
  return (
    <svg viewBox="0 0 360 262" style={wide(440)} role="img" aria-label="A quarter of the tube in cross-section: nitrogen inside, steel wall, water outside, with two radii and four temperatures">
      <rect x={cx} y={16} width={side} height={cy - 16} fill={COLD} fillOpacity={0.1} />
      <path d={ring(ro, ro + water)} fill={COLD} fillOpacity={0.75} data-ring-out={water / mm} /><path d={ring(ri, ro)} fill={REJECT} fillOpacity={0.55} /><path d={ring(0, ri)} fill={PAPER} /><path d={ring(0, ri)} fill={HEAT} fillOpacity={0.12} />
      <path d={ring(ri - gas, ri)} fill={HEAT} fillOpacity={0.85} data-ring-in={gas / mm} />
      <line x1={cx} x2={cx + side} y1={cy} y2={cy} stroke={DIM} strokeDasharray="5 4" /><line x1={cx} x2={cx} y1={16} y2={cy} stroke={DIM} strokeDasharray="5 4" />
      <Thin from={at(0, 0)} to={at(ri, 74)} /><S x={at(0.7 * ri, 74)[0] + 9} y={at(0.7 * ri, 74)[1] + 4}>r<tspan dy="3" fontSize={8}>i</tspan><tspan dy="-3"> = {f(500 * BUNDLE.Di, 1)} mm</tspan></S>
      <Thin from={at(0, 0)} to={at(ro, 46)} /><S x={at(0.55 * ri, 46)[0] + 11} y={at(0.55 * ri, 46)[1] + 4}>r<tspan dy="3" fontSize={8}>o</tspan><tspan dy="-3"> = {f(500 * BUNDLE.Do, 1)} mm</tspan></S>
      <line x1={at(0.62 * ri, 12)[0]} y1={at(0.62 * ri, 12)[1]} x2={at(ro + 42, 12)[0]} y2={at(ro + 42, 12)[1]} stroke={INK} strokeDasharray="2 3" />
      {dots.map((d, i) => { const [x, y] = at(d.rad, d.deg); return <g key={i} data-temperature={i}><circle cx={x} cy={y} r={3.8} fill={INK} stroke={PAPER} /><S x={x + d.dx} y={y + d.dy} anchor={d.anchor}>{d.name}</S></g>; })}
      <S x={cx + side - 6} y={34} anchor="end" fill={COLD}>water, outside</S><S x={cx + 8} y={cy + 17} fill={HEAT}>nitrogen, inside</S><S x={cx + ri + 2} y={cy + 17}>steel</S>
    </svg>
  );
}
export function TubeFigure({ gas, water }: { gas: string; water: string }): JSX.Element {
  const X = scale(0, 1.6, 50, 402), Y = scale(0, 60, 218, 26), r = cooler(gas, water), chosen = gas !== GAS_ASKED || water !== WATER_ASKED;
  const path = (q: Run): Pt[] => { const R = whole(q), d = falls(q); let x = 0, T = d[0] + d[1] + d[2]; return [[X(0), Y(T)] as Pt, ...R.map((v, i): Pt => { x += 1000 * v; T -= d[i]!; return [X(x), Y(T)]; })]; };
  const p = path(r), d = falls(r), names = ["in the gas", "in the wall", "in the water"];
  return (
    <Frame id="tube" caption="The gas cooler at the chosen flows.  First plot: a quarter of one tube, to scale; the strong colors are the equivalent still layers of section 2.  Second plot: mean temperature above that of the water against the resistance passed so far, for all the tubes together.  Dashed: the original case.  The temperatures of a real exchanger change along its length.  These are means over its whole surface: the heat of the run times each resistance.">
      <Panels>
        <TubeSection r={r} />
        <svg viewBox="0 0 430 262" style={wide(480)} role="img" aria-label="Temperature against accumulated resistance: a long fall in the gas and two small ones in the wall and in the water">
          {p.slice(1).map(([x], i) => <rect key={i} x={p[i]![0]} width={x - p[i]![0]} y={26} height={192} fill={PARTS[i]!.color} fillOpacity={0.2} />)}
          <Axes x0={50} x1={402} y0={218} y1={26} X={X} Y={Y} xt={[0, 0.4, 0.8, 1.2, 1.6]} yt={[0, 20, 40, 60]} xname="resistance passed, 10⁻³ K/W" yname="kelvin above the water" />
          {chosen && <path d={line(path(NITROGEN))} fill="none" stroke={DIM} strokeWidth={1.6} strokeDasharray="5 4" data-original="" />}
          {p.slice(1).map((q, i) => <path key={i} d={line([p[i]!, q])} stroke={PARTS[i]!.color} strokeWidth={3.4} strokeLinecap="round" data-fall={d[i]} />)}
          {p.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3.4} fill={INK} stroke={PAPER} />)}
          {names.map((n, i) => <S key={n} x={400} y={44 + 15 * i} anchor="end" fill={PARTS[i]!.color}>{n} {f(d[i]!, 1)} K</S>)}
          <S x={400} y={93} anchor="end">slope: {f(r.Q, 1)} kW</S>
        </svg>
      </Panels>
      <Key items={PARTS} />
    </Frame>
  );
}

export function SharesFigure({ gas, water }: { gas: string; water: string }): JSX.Element {
  const x0 = 12, X = scale(0, TOP, x0, 418), r = cooler(gas, water), short = X(WATERS.Ri + WATERS.Rw + WATERS.Ro), long = x0 + TIMES_LONGER * (short - x0);
  const bar = (q: Run, y: number, h: number, times: number): JSX.Element => {
    let x = x0;
    return <g>{[q.Ri, q.Rw, q.Ro].map((v, i) => { const w = times * (X(v) - x0), s = shares(q)[i]!, from = x; x += w; return <g key={i}><rect x={from} y={y} width={w} height={h} fill={PARTS[i]!.color} data-share={s} data-times={times} />{w > 34 && <text x={from + w / 2} y={y + h / 2 + 4} fontSize={12} fontWeight={700} textAnchor="middle" fill={PAPER}>{f(100 * s, 0)} %</text>}</g>; })}</g>;
  };
  const s = shares(r), end = X(r.Ri + r.Rw + r.Ro);
  return (
    <Frame id="shares" caption={`Resistance for one square meter of the outer surface, both exchangers on one scale, 10⁻⁴ m² K/W.  The control moves the first bar.  The third bar is the second one drawn ${TIMES_LONGER} times longer.  Percentages: shares of the sum.`}>
      <svg viewBox="0 0 430 196" style={wide(640)} role="img" aria-label="Resistances of the two exchangers on one scale, and the short one enlarged">
        {[0, 50, 100, 150, 200].map((v) => <g key={v}><line x1={X(v / 1e4)} x2={X(v / 1e4)} y1={20} y2={108} stroke={DIM} strokeOpacity={0.3} /><S x={X(v / 1e4)} y={122} anchor={v ? "middle" : "start"} size={10} fill={DIM}>{v}</S></g>)}
        <S x={x0} y={14}>nitrogen at {gas}, water outside at {water} kmol/h</S><S x={418} y={14} anchor="end" fill={DIM}>U = {g(r.U, 3)}</S>
        {bar(r, 21, 24, 1)}<S x={end < 260 ? end + 8 : 418} y={end < 260 ? 37 : 60} anchor={end < 260 ? "start" : "end"}>wall {f(100 * s[1], 1)} %, water {f(100 * s[2], 1)} %</S>
        <S x={x0} y={78}>water in the tubes, water outside</S><S x={418} y={78} anchor="end" fill={DIM}>U = {g(WATERS.U, 3)}</S>
        {bar(WATERS, 84, 24, 1)}
        <path d={`M${x0},128L${x0},146M${short},128L${long},146`} stroke={DIM} strokeDasharray="3 3" fill="none" />
        {bar(WATERS, 146, 24, TIMES_LONGER)}<S x={long + 8} y={162}>wall {f(100 * shares(WATERS)[1], 0)} %; {TIMES_LONGER} times longer</S>
        <S x={x0} y={188} fill={DIM}>the same bar of the water exchanger</S>
      </svg>
      <Key items={PARTS} />
    </Frame>
  );
}

// ---- 2. the two walls to scale, with the temperature across them ----------------------------------------------------

function WallPanel({ r, title, inside, hotInside }: { r: Run; title: string; inside: string; hotInside: boolean }): JSX.Element {
  const mm = 1000, a = mm * layerIn(r), w = (mm * (BUNDLE.Do - BUNDLE.Di)) / 2, b = mm * layerOut(r), side = 0.42;
  const X = scale(-side, w + side, 46, 402), Y = scale(0, 100, 212, 36), s = shares(r), up = (v: number): number => (hotInside ? 100 - 100 * v : 100 * v);
  const pts: Pt[] = [[X(-side), Y(up(0))], [X(-a), Y(up(0))], [X(0), Y(up(s[0]))], [X(w), Y(up(s[0] + s[1]))], [X(w + b), Y(up(1))], [X(w + side), Y(up(1))]];
  return (
    <svg viewBox="0 0 430 262" style={wide(480)} role="img" aria-label={`Temperature across the layers of the exchanger with ${inside} in the tubes`}>
      <rect x={X(-a)} width={X(0) - X(-a)} y={36} height={176} fill={HEAT} fillOpacity={0.35} data-layer-in={a} />
      <rect x={X(0)} width={X(w) - X(0)} y={36} height={176} fill={REJECT} fillOpacity={0.45} />
      <rect x={X(w)} width={X(w + b) - X(w)} y={36} height={176} fill={COLD} fillOpacity={0.35} data-layer-out={b} />
      {[0, 50, 100].map((t) => <g key={t}><line x1={42} x2={46} y1={Y(t)} y2={Y(t)} stroke={INK} /><S x={39} y={Y(t) + 4} anchor="end">{t}</S></g>)}
      <line x1={46} x2={46} y1={36} y2={212} stroke={INK} /><line x1={46} x2={402} y1={212} y2={212} stroke={INK} />
      <path d={line(pts)} fill="none" stroke={INK} strokeWidth={2.8} strokeLinejoin="round" />
      <S x={12} y={14} fill={DIM}>temperature: hotter fluid 100, colder 0</S><S x={X(w / 2)} y={30} anchor="middle">{title}</S>
      <S x={X(w / 2)} y={80} anchor="middle">steel, {f(w, 1)} mm</S>
      <S x={X(-a / 2)} y={228} anchor="middle" fill={HEAT}>{f(1000 * a, 0)} µm</S><S x={X(w + b / 2)} y={228} anchor="middle" fill={COLD}>{f(1000 * b, 0)} µm</S>
      <S x={46} y={246} fill={DIM}>{inside}</S><S x={402} y={246} anchor="end" fill={DIM}>water</S>
    </svg>
  );
}
export function LayersFigure(): JSX.Element {
  return (
    <Frame id="layers" caption={`Both exchangers near one tube wall, drawn to scale.  Colored: the equivalent still layers.  The bore of the tube, ${f(1000 * BUNDLE.Di, 0)} mm, is about seven times as wide as one plot.`}>
      <Panels><WallPanel r={WATERS} title="water with water" inside="water, in the tube" hotInside={false} /><WallPanel r={NITROGEN} title="nitrogen with water" inside="nitrogen, in the tube" hotInside /></Panels>
    </Frame>
  );
}

// ---- 3. conductivity, thickness, coefficient -----------------------------------------------------------------------------

export function FilmsFigure(): JSX.Element {
  const step = 35, K = logScale(0.01, 1, 14, 14 + 2 * step), D = logScale(10, 10000, 106, 106 + 3 * step), H = logScale(1, 100000, 240, 240 + 5 * step), top = 44, pitch = 37, bottom = top + FILMS.length * pitch - 12;
  const cols: { X: (v: number) => number; ticks: readonly number[]; name: string; label: (v: number) => string }[] = [
    { X: K, ticks: [0.01, 0.1, 1], name: "k, W/(m K)", label: String }, { X: D, ticks: [10, 100, 1000, 10000], name: "still layer, µm", label: (v) => (v === 10000 ? "10⁴" : String(v)) },
    { X: H, ticks: [1, 10, 100, 1000, 10000, 100000], name: "h, W/(m² K)", label: (v) => (v === 10000 ? "10⁴" : v === 100000 ? "10⁵" : String(v)) },
  ];
  return (
    <Frame id="films" caption="Six films.  First column: conductivity of the fluid.  Second: thickness of the equivalent still layer.  Third: film coefficient, the first over the second.  A bar covers the runs from the weakest to the strongest flow or temperature difference.  One factor of ten has the same width in all columns.">
      <svg viewBox="0 0 430 296" style={wide(680)} role="img" aria-label="Conductivity, equivalent still layer and film coefficient of six films on logarithmic scales">
        {cols.map((c) => (
          <g key={c.name}>
            {c.ticks.map((t) => <g key={t}><line x1={c.X(t)} x2={c.X(t)} y1={22} y2={bottom} stroke={DIM} strokeOpacity={0.3} /><S x={c.X(t)} y={bottom + 14} anchor="middle" size={10}>{c.label(t)}</S></g>)}
            <S x={(c.X(c.ticks[0]!) + c.X(LAST(c.ticks))) / 2} y={13} anchor="middle">{c.name}</S>
          </g>
        ))}
        {FILMS.map((q, i) => {
          const y = top + i * pitch, color = q.k < 0.1 ? HEAT : COLD, bar = (X: (v: number) => number, [a, b]: readonly [number, number]): JSX.Element => {
            const x0 = Math.min(X(a), X(b)), x1 = Math.max(X(a), X(b)), w = Math.max(7, x1 - x0);
            return <rect x={(x0 + x1) / 2 - w / 2} width={w} y={y} height={9} rx={3} fill={q.hand ? PAPER : color} stroke={color} strokeWidth={1.6} />;
          };
          return <g key={q.id} data-film={q.id} data-h={q.h.join()}><S x={14} y={y - 5}>{q.name}</S>{bar(K, [q.k, q.k])}{bar(D, [1e6 * q.layer[0], 1e6 * q.layer[1]])}{bar(H, q.h)}</g>;
        })}
      </svg>
      <Key items={[{ color: HEAT, name: "gas" }, { color: COLD, name: "liquid water" }]} />
    </Frame>
  );
}

// ---- 4. coefficient, pressure drop and power against the flow ---------------------------------------------------------------

const PRICE = [{ color: HEAT, name: "film coefficient", of: (r: Run): number => r.hi }, { color: WORK, name: "pressure drop", of: (r: Run): number => r.dP }, { color: LOSS, name: "power against friction", of: power }] as const;

function PricePanel({ title, runs, mark }: { title: string; runs: readonly { m: number; r: Run }[]; mark: number }): JSX.Element {
  const X = logScale(0.23, 2.2, 50, 372), Y = logScale(0.015, 12, 222, 34), base = runs.find((q) => q.m === 1)!.r, a = runs[0]!, b = LAST(runs);
  return (
    <svg viewBox="0 0 430 262" style={wide(480)} role="img" aria-label={`Film coefficient, pressure drop and friction power against the flow: ${title}`}>
      <Axes x0={50} x1={372} y0={222} y1={34} X={X} Y={Y} xt={[0.25, 0.5, 1, 2]} yt={[0.02, 0.1, 0.5, 1, 2, 10]} xname="flow in the tubes over that of the original case" yname="value over that of the original case" />
      <line x1={X(mark)} x2={X(mark)} y1={34} y2={222} stroke={INK} strokeDasharray="4 4" strokeOpacity={0.6} />
      {PRICE.map((q) => {
        const p = runs.map(({ m, r }): Pt => [X(m), Y(q.of(r) / q.of(base))]), n = slope(a.m, b.m, q.of(a.r), q.of(b.r));
        return <g key={q.name} data-price={q.name} data-slope={n}><path d={line(p)} fill="none" stroke={q.color} strokeWidth={2.2} />{p.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={runs[i]!.m === mark ? 5.4 : 3.4} fill={q.color} stroke={PAPER} />)}<S x={LAST(p)[0] + 9} y={LAST(p)[1] + 4} fill={q.color}>{f(n, 2)}</S></g>;
      })}
      <S x={58} y={50}>{title}</S><S x={424} y={26} anchor="end" fill={DIM}>slope</S>
    </svg>
  );
}
export function PriceFigure({ gas }: { gas: string }): JSX.Element {
  return (
    <Frame id="price" caption="What more flow in the tubes brings and what it costs, each quantity over its value in the original case.  The numbers at the right are the slopes.  Dashed: the gas flow of the control in the first plot, the original flow in the second.">
      <Panels>
        <PricePanel title="nitrogen in the tubes" runs={GAS_FLOWS.map((k) => ({ m: Number(k) / 100, r: cooler(k) }))} mark={Number(gas) / 100} />
        <PricePanel title="water in the tubes" runs={TIMES.map((k) => ({ m: Number(k), r: TUBE[k]! }))} mark={1} />
      </Panels>
      <Key items={PRICE} />
    </Frame>
  );
}

// ---- 5. which flow is worth changing ---------------------------------------------------------------------------------------------

export function LeverFigure({ gas, water }: { gas: string; water: string }): JSX.Element {
  const X = logScale(0.22, 4.4, 50, 402), Y = scale(0, 1.8, 236, 34);
  const curves: { id: string; name: string; color: string; dash?: string; p: readonly (readonly [number, number])[]; mark?: number }[] = [
    { id: "gas", name: "gas cooler, more nitrogen", color: HEAT, p: GAS_FLOWS.map((k) => [Number(k) / 100, cooler(k).U / NITROGEN.U]), mark: Number(gas) / Number(GAS_ASKED) },
    { id: "gas-water", name: "gas cooler, more water", color: COLD, p: WATER_FLOWS.map((k) => [Number(k) / 1500, GAS[GAS_ASKED]![k]!.U / NITROGEN.U]), mark: Number(water) / Number(WATER_ASKED) },
    { id: "tube", name: "water exchanger, more in the tubes", color: FLOW, dash: "7 4", p: TIMES.map((k) => [Number(k), TUBE[k]!.U / WATERS.U]) },
    { id: "shell", name: "water exchanger, more outside", color: WORK, dash: "2 4", p: TIMES.map((k) => [Number(k), SHELL[k]!.U / WATERS.U]) },
  ];
  return (
    <Frame id="lever" caption="Overall coefficient over that of the original case, when one flow alone is changed.  Points: runs.  The large points follow the control, each flow on its own curve.">
      <svg viewBox="0 0 430 276" style={wide(640)} role="img" aria-label="Relative overall coefficient of two exchangers against the flow of each side">
        <Axes x0={50} x1={402} y0={236} y1={34} X={X} Y={Y} xt={[0.25, 0.5, 1, 2, 4]} yt={[0, 0.5, 1, 1.5]} xname="flow over that of the original case" yname="overall coefficient over the original one" />
        {curves.map((c) => <g key={c.id} data-lever={c.id}><path d={line(c.p.map(([m, u]): Pt => [X(m), Y(u)]))} fill="none" stroke={c.color} strokeWidth={2.4} strokeDasharray={c.dash} />{c.p.map(([m, u]) => <circle key={m} cx={X(m)} cy={Y(u)} r={m === c.mark ? 6.4 : 3.2} fill={c.color} stroke={PAPER} strokeWidth={1.2} />)}</g>)}
      </svg>
      <Key items={curves} />
    </Frame>
  );
}

// ---- 6. condensing and boiling -----------------------------------------------------------------------------------------------------

export function PhaseFigure(): JSX.Element {
  const X = logScale(0.3, 40, 50, 402), Y = logScale(2000, 100000, 222, 34), c = CONDENSING.map((r): Pt => [X(r.dT), Y(r.h)]), Z = logScale(3, 40, 50, 402), b = BOILING.map((r): Pt => [Z(r.dT), Y(r.h)]), yt = [2000, 5000, 10000, 20000, 50000, 100000];
  const Ticks = (): JSX.Element => <g>{yt.map((v) => <g key={v}><line x1={50} x2={402} y1={Y(v)} y2={Y(v)} stroke={DIM} strokeOpacity={0.22} /><S x={44} y={Y(v) + 4} anchor="end">{v / 1000}</S></g>)}</g>;
  return (
    <Frame id="phase" caption="Film coefficient against the temperature difference across the film.  First plot: steam condensing at 1 bar on a horizontal tube.  Second plot: water boiling at 1 bar on a copper tube, flux over wall superheat.  Points: runs.  Dashed: the law of the runs carried on to the critical heat flux.">
      <Panels>
        <svg viewBox="0 0 430 262" style={wide(480)} role="img" aria-label="Film coefficient of condensing steam falling with the temperature difference">
          <Ticks /><Axes x0={50} x1={402} y0={222} y1={34} X={X} Y={Y} xt={[0.5, 1, 2, 5, 10, 20]} yt={[]} xname="steam minus wall, K" yname="film coefficient, kW/(m² K)" />
          <path d={line(c)} fill="none" stroke={COLD} strokeWidth={2.4} />{c.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4.2} fill={COLD} stroke={PAPER} data-cond={CONDENSING[i]!.h} />)}
          <S x={X(1.5)} y={Y(25000)} fill={COLD}>condensing: slope −1/4</S>
        </svg>
        <svg viewBox="0 0 430 262" style={wide(480)} role="img" aria-label="Film coefficient of boiling water rising with the wall superheat up to the critical heat flux">
          <Ticks /><Axes x0={50} x1={402} y0={222} y1={34} X={Z} Y={Y} xt={[5, 10, 20, 30]} yt={[]} xname="wall superheat, K" yname="film coefficient, kW/(m² K)" />
          <path d={line([LAST(b), [Z(CEILING.dT), Y(CEILING.h)]])} fill="none" stroke={HEAT} strokeWidth={2} strokeDasharray="5 4" />
          <path d={line(b)} fill="none" stroke={HEAT} strokeWidth={2.4} />{b.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={4.2} fill={HEAT} stroke={PAPER} data-boil={BOILING[i]!.h} />)}
          <circle cx={Z(CEILING.dT)} cy={Y(CEILING.h)} r={5} fill={PAPER} stroke={LOSS} strokeWidth={2.4} />
          <S x={Z(CEILING.dT) - 10} y={Y(CEILING.h) - 4} anchor="end" fill={LOSS}>critical heat flux</S><S x={Z(6.2)} y={Y(4200)} fill={HEAT}>boiling: slope 2</S>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 7. a doubt on its way through the exchanger ---------------------------------------------------------------------------------------

export function DoubtFigure(): JSX.Element {
  const a = LAWS.Gnielinski, b = LAWS.DittusBoelter, X = scale(0, 16, 14, 366), rows = [
    { name: "film coefficient in the tubes", v: 100 * (1 - DOUBT), color: HEAT }, { name: "overall coefficient", v: 100 * (1 - b.U / a.U), color: FLOW }, { name: "heat transferred", v: 100 * (1 - b.Q / a.Q), color: FLOW },
    { name: "the same doubt in the gas cooler: overall coefficient", v: 100 * (1 - GAS_DOUBT / NITROGEN.U), color: WORK },
  ];
  return (
    <Frame id="doubt" caption="How far the law of Dittus and Boelter falls below that of Gnielinski.  The first three bars are two runs of one water exchanger.  The last bar puts the same relative difference into the gas film of the gas cooler.">
      <svg viewBox="0 0 430 182" style={wide(640)} role="img" aria-label="Difference between two correlations in the film coefficient, the overall coefficient and the heat">
        {rows.map((r, i) => <g key={r.name} data-doubt={r.v}><S x={14} y={20 + 43 * i}>{r.name}</S><rect x={14} y={26 + 43 * i} width={X(r.v) - 14} height={16} fill={r.color} /><S x={X(r.v) + 7} y={39 + 43 * i}>{f(r.v, 1)} %</S></g>)}
      </svg>
    </Frame>
  );
}

// ---- 8. the pipe and the wire -----------------------------------------------------------------------------------------------------------

export function RoomFigure(): JSX.Element {
  const X = scale(0, 100, 50, 402), Y = scale(0, 300, 216, 34), Z = scale(0, 40, 50, 402), W = scale(0, 30, 216, 34), pipe = ROOM.pipe, wire = ROOM.wire, c = coat("pipe", 25);
  return (
    <Frame id="room" caption={`Heat lost by one meter at ${f(ROOM.input.Tsurface - 273.15, 0)} °C in a room at ${f(ROOM.input.Troom - 273.15, 0)} °C, by hand calculation.  First plot: a pipe of ${f(1000 * ROOM.input.pipeD, 0)} mm under insulation.  Second plot: a wire of ${f(1000 * ROOM.input.wireD, 0)} mm under rubber.  Open point: bare.`}>
      <Panels>
        <svg viewBox="0 0 430 256" style={wide(480)} role="img" aria-label="Heat loss of a pipe falling with the thickness of its insulation">
          <Axes x0={50} x1={402} y0={216} y1={34} X={X} Y={Y} xt={[0, 25, 50, 75, 100]} yt={[0, 100, 200, 300]} xname="thickness of the insulation, mm" yname="heat loss, W/m" />
          <path d={line(pipe.map((r): Pt => [X(r.mm), Y(r.loss)]))} fill="none" stroke={HEAT} strokeWidth={2.6} />
          <circle cx={X(0)} cy={Y(pipe[0]!.loss)} r={5} fill={PAPER} stroke={HEAT} strokeWidth={2} /><circle cx={X(25)} cy={Y(c.loss)} r={5} fill={HEAT} stroke={PAPER} />
          <S x={X(0) + 11} y={Y(pipe[0]!.loss) + 9} fill={HEAT}>{f(pipe[0]!.loss, 0)}</S><S x={X(25) + 2} y={Y(c.loss) - 11} fill={HEAT}>{f(c.loss, 0)}</S>
          <S x={X(52)} y={Y(200)}>pipe</S>
        </svg>
        <svg viewBox="0 0 430 256" style={wide(480)} role="img" aria-label="Heat loss of a wire rising and then falling with the thickness of its coat">
          <Axes x0={50} x1={402} y0={216} y1={34} X={Z} Y={W} xt={[0, 10, 20, 30, 40]} yt={[0, 10, 20, 30]} xname="thickness of the coat, mm" yname="heat loss, W/m" />
          <path d={line(wire.map((r): Pt => [Z(r.mm), W(r.loss)]))} fill="none" stroke={COLD} strokeWidth={2.6} />
          <circle cx={Z(0)} cy={W(wire[0]!.loss)} r={5} fill={PAPER} stroke={COLD} strokeWidth={2} /><circle cx={Z(WIRE_PEAK.mm)} cy={W(WIRE_PEAK.loss)} r={5} fill={COLD} stroke={PAPER} />
          <S x={Z(0) + 11} y={W(wire[0]!.loss) + 9} fill={COLD}>{sig(wire[0]!.loss, 3)}</S><S x={Z(WIRE_PEAK.mm)} y={W(WIRE_PEAK.loss) + 19} anchor="middle" fill={COLD}>{sig(WIRE_PEAK.loss, 3)}</S>
          <S x={Z(27)} y={W(18)}>wire</S>
        </svg>
      </Panels>
    </Frame>
  );
}
