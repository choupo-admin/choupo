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
  CondensingThroughAirFigures -- the figures of the chapter
  `condensing-through-air` (BACKLOG C1062), plain SVG on the shared marks.
  Curves join recorded rows of condensingThroughAirTable.json; the drawings of
  section 8 are schematic and say so.
\*---------------------------------------------------------------------------*/

import {
  BALANCE, C, CURVE, FILMS, FILM_2, FILM_4, PLATE, PRESSURES, PURE, VENT_T, VESSEL_2, VESSEL_4, WET, brought, cell, cells, dewPoint, f, mm, psat, tC, vent, type FeedId, type FilmId, type PressureId,
} from "./condensingThroughAirFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const log = (d0: number, d1: number, r0: number, r1: number) => { const s = scale(Math.log10(d0), Math.log10(d1), r0, r1); return (v: number): number => s(Math.log10(v)); };
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start", size = 11 }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;
const Dot = ({ p, color, r = 4, hollow = false, id }: { p: Pt; color: string; r?: number; hollow?: boolean; id?: string }): JSX.Element =>
  <circle cx={p[0]} cy={p[1]} r={r} fill={hollow ? PAPER : color} stroke={hollow ? color : PAPER} strokeWidth={hollow ? 2 : 1} data-dot={id} />;
const Ticks = ({ at, x, y }: { at: readonly (readonly [number, string])[]; x?: { of: (v: number) => number; y0: number; y1: number }; y?: { of: (v: number) => number; x0: number; x1: number } }): JSX.Element => (
  <g>{at.map(([v, name]) => (x
    ? <g key={name}><line x1={x.of(v)} x2={x.of(v)} y1={x.y1} y2={x.y0 + 4} stroke={DIM} strokeOpacity={0.3} /><T x={x.of(v)} y={x.y0 + 16}>{name}</T></g>
    : <g key={name}><line x1={y!.x0 - 4} x2={y!.x1} y1={y!.of(v)} y2={y!.of(v)} stroke={DIM} strokeOpacity={0.3} /><T x={y!.x0 - 7} y={y!.of(v) + 4} anchor="end">{name}</T></g>))}</g>
);
const Box2 = ({ x0, x1, y0, y1 }: { x0: number; x1: number; y0: number; y1: number }): JSX.Element =>
  <g><line x1={x0} x2={x1} y1={y0} y2={y0} stroke={INK} /><line x1={x0} x2={x0} y1={y0} y2={y1} stroke={INK} /></g>;

export const FILM_COLOR: Record<FilmId, string> = { "0.3": COLD, "1": FLOW, "3": HEAT, "10": LOSS };

// ---- 1. pure steam: temperature against resistance ------------------------------------------------------------

export function PureFigure(): JSX.Element {
  const p = PURE.vacuum, a = p.R.coolant * 1e4, b = a + p.R.wall * 1e4, c = b + p.R.film * 1e4, x0 = 44, x1 = 410, y0 = 250, y1 = 40, X = scale(0, 3.7, x0, x1), Y = scale(18, 50, y0, y1);
  const layers = [[0, a, "cooling water", COLD], [a, b, "wall", REJECT], [b, c, "condensate", FLOW], [c, 3.7, "steam", HEAT]] as const, Tc = C(p.Tc), Ts = C(p.Tsat);
  const at = (r: number): number => Tc + (p.q * r) / 1e4;
  return (
    <Frame id="pure" caption="Pure steam at 0.1 bar on a tube.  Temperature against the resistance between the cooling water and the point.  A wide band is a large resistance, not a thick layer.">
      <svg viewBox="0 0 430 296" style={wide(640)} role="img" aria-label="Temperature rising in a straight line from the cooling water through the wall and the condensate, then flat in the steam">
        {layers.map(([from, to, name, color]) => <g key={name}><rect x={X(from)} y={y1} width={X(to) - X(from)} height={y0 - y1} fill={color} fillOpacity={0.12} data-layer={name} /><T x={(X(from) + X(to)) / 2} y={y1 - 7} fill={color}>{name}</T></g>)}
        <Axes x0={x0} x1={x1} y0={y0} y1={y1 - 14} X={X} Y={Y} xt={[0, 1, 2, 3]} yt={[20, 30, 40, 50]} xname="resistance passed, 10⁻⁴ m² K/W" yname="°C" />
        <path d={line([[X(0), Y(Tc)], [X(c), Y(Ts)], [x1, Y(Ts)]])} fill="none" stroke={INK} strokeWidth={2.6} />
        {([[0, Tc], [a, at(a)], [b, at(b)], [c, Ts]] as const).map(([r, t]) => <g key={r}><Dot p={[X(r), Y(t)]} color={INK} r={4.4} /><L x={X(r) + 8} y={Y(t) + 15}>{f(t, 1)}</L></g>)}
      </svg>
    </Frame>
  );
}

// ---- 2. condensation curves --------------------------------------------------------------------------------------

export const FEEDS: readonly { id: FeedId; y: number; name: string; color: string }[] = [
  { id: "0.001", y: 0.001, name: "0.1 %", color: REJECT }, { id: "0.01", y: 0.01, name: "1 %", color: COLD }, { id: "0.05", y: 0.05, name: "5 %", color: WORK }, { id: "0.2", y: 0.2, name: "20 %", color: HEAT },
];
export function CurveFigure({ p }: { p: PressureId }): JSX.Element {
  const vac = p === "vacuum", x0 = 46, x1 = 408, y0 = 270, y1 = 34, X = vac ? scale(18, 48, x0, x1) : scale(55, 104, x0, x1), Y = scale(0, 1, y0, y1), c = CURVE[p], Ts = C(PURE[p].Tsat);
  const at: Record<string, [number, number]> = vac ? { "0.01": [313, 0.9833], "0.05": [312, 0.8804], "0.2": [310, 0.5867] } : { "0.01": [360, 0.984], "0.05": [360, 0.916], "0.2": [360, 0.6027] };
  return (
    <Frame id="curve" caption={`Share of the steam that is liquid against temperature, at ${vac ? "0.1" : "1"} bar, for four fractions of air in the feed.  Dashed: pure steam.  Dots are runs of the simulator, hollow at the dew point.`}>
      <svg viewBox="0 0 430 312" style={wide(660)} role="img" aria-label="Condensation curves of steam with air: the more air, the more the curve leans to lower temperatures">
        <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={vac ? [20, 25, 30, 35, 40, 45] : [60, 70, 80, 90, 100]} yt={[0, 0.2, 0.4, 0.6, 0.8, 1]} xname="temperature, °C" yname="share condensed" />
        <line x1={X(Ts)} x2={X(Ts)} y1={y0} y2={y1} stroke={INK} strokeWidth={2} strokeDasharray="5 4" data-line="pure" />
        {FEEDS.map((q) => {
          const pts: Pt[] = [[C(dewPoint(c.P, q.y)), 0], ...c.T.map((t, i): Pt => [C(t), c.feeds[q.id].condensed[i]!]).filter(([t, s]) => s > 0 && t > 18 && (vac || t > 55))];
          return <g key={q.id}><path d={line(pts.map(([t, s]): Pt => [X(t), Y(s)]))} fill="none" stroke={q.color} strokeWidth={2.2} data-feed={q.id} />{pts.map(([t, s], i) => <Dot key={t} p={[X(t), Y(s)]} color={q.color} r={2.8} hollow={i === 0} />)}</g>;
        })}
        {FEEDS.slice(2).map((q) => { const [t, s] = at[q.id]!; return <L key={q.id} x={X(C(t)) - 9} y={Y(s) + 15} anchor="end" fill={q.color}>{q.name} air</L>; })}
        <L x={X(vac ? 36.6 : 72)} y={Y(1) - 6} anchor="end" fill={REJECT}>0.1 % air</L>
        <line x1={X(vac ? 41 : 92.2)} x2={X(vac ? 43.4 : 95.3)} y1={Y(0.56)} y2={Y(vac ? 0.905 : 0.93)} stroke={COLD} strokeWidth={1} /><L x={X(vac ? 40.4 : 91.6)} y={Y(0.56) + 13} anchor="middle" fill={COLD}>1 % air</L>
        <L x={X(Ts) + 5} y={Y(0.13)} size={10.5}>pure</L>
      </svg>
    </Frame>
  );
}

// ---- 3. the air in the film ------------------------------------------------------------------------------------------

export function ProfileFigure(): JSX.Element {
  const q = BALANCE.vacuum.profile, x0 = 52, x1 = 316, X = scale(0, 1, x0, x1), ya0 = 160, ya1 = 34, yt0 = 312, yt1 = 206, A = scale(0, 7, ya0, ya1), B = scale(44.2, 46, yt0, yt1), Ts = C(PURE.vacuum.Tsat);
  return (
    <Frame id="profile" caption="A gas film of 1 mm at 0.1 bar with 1 % of air in the bulk.  Above: fraction of air.  Below: dew point of the gas at each place, on a stretched scale.  Drawn from the exponential; no profile was measured.">
      <svg viewBox="0 0 430 350" style={wide(620)} role="img" aria-label="The fraction of air grows exponentially toward the tube while the dew point falls">
        {[[ya0, ya1 - 14], [yt0, yt1 - 14]].map(([a, b]) => <g key={a}><rect x={x1} y={b} width={18} height={a! - b!} fill={FLOW} fillOpacity={0.35} /><rect x={x1 + 18} y={b} width={26} height={a! - b!} fill={REJECT} fillOpacity={0.45} /></g>)}
        <T x={x1 + 50} y={72} anchor="start" fill={FLOW}>condensate</T><T x={x1 + 50} y={88} anchor="start" fill={REJECT}>and tube</T>
        <Axes x0={x0} x1={x1} y0={ya0} y1={ya1} X={X} Y={A} xt={[0, 0.5, 1]} yt={[0, 2, 4, 6]} yname="air, % by moles" />
        <path d={line(q.z.map((z, i): Pt => [X(z), A(100 * q.y[i]!)]))} fill="none" stroke={COLD} strokeWidth={2.6} data-line="air" />
        <Dot p={[X(0), A(1)]} color={COLD} /><Dot p={[X(1), A(100 * q.y[10]!)]} color={COLD} /><L x={X(0) + 8} y={A(1) - 9} fill={COLD}>{f(100 * q.y[0]!, 1)} %</L><L x={X(1) - 9} y={A(100 * q.y[10]!) - 4} anchor="end" fill={COLD}>{f(100 * q.y[10]!, 1)} %</L>
        <Axes x0={x0} x1={x1} y0={yt0} y1={yt1} X={X} Y={B} xt={[0, 0.5, 1]} yt={[44.5, 45, 45.5, 46]} xname="distance from the edge of the film, mm" yname="dew point, °C" />
        <line x1={x0} x2={x1} y1={B(Ts)} y2={B(Ts)} stroke={INK} strokeDasharray="5 4" /><L x={X(0.99)} y={B(Ts) - 5} anchor="end" size={10.5}>pure steam {f(Ts, 1)}</L>
        <path d={line(q.z.map((z, i): Pt => [X(z), B(C(q.Tdew[i]!))]))} fill="none" stroke={HEAT} strokeWidth={2.6} data-line="dew" />
        <Dot p={[X(0), B(C(q.Tdew[0]!))]} color={HEAT} /><Dot p={[X(1), B(C(q.Tdew[10]!))]} color={HEAT} /><L x={X(0) + 8} y={B(C(q.Tdew[0]!)) + 16} fill={HEAT}>{tC(q.Tdew[0]!)}</L><L x={X(1) - 6} y={B(C(q.Tdew[10]!)) + 17} anchor="end" fill={HEAT}>{tC(q.Tdew[10]!)}</L>
        <Thin from={[X(0.22), 82]} to={[X(0.5), 82]} color={INK} /><L x={X(0.36)} y={75} anchor="middle">steam</L>
      </svg>
    </Frame>
  );
}

// ---- 4. the crossing ------------------------------------------------------------------------------------------------------

export function CrossingFigure({ film }: { film: FilmId }): JSX.Element {
  const x0 = 46, x1 = 402, y0 = 270, y1 = 34, X = scale(20, 47, x0, x1), Y = scale(0, 125, y0, y1), top = 125, yb = 0.01, P = PURE.vacuum.P;
  const curve = (k: FilmId): Pt[] => {
    const hot = cell("vacuum", k, yb).Tdew, all = Array.from({ length: 401 }, (_, i): Pt => { const T = hot - (hot - PURE.vacuum.Tc) * (1 - i / 400) ** 3; return [C(T), brought("vacuum", k, yb, 1 - psat(T) / P) / 1000]; });
    return all.filter((q) => q[1] <= top);
  };
  return (
    <Frame id="crossing" caption="Heat flux against the temperature of the surface, at 0.1 bar with 1 % of air.  Straight: what the tube takes.  Curves: what diffusion brings.  The strong curve is the film chosen above.">
      <svg viewBox="0 0 430 312" style={wide(660)} role="img" aria-label="The straight line of the tube and four falling curves of diffusion cross at four interface temperatures">
        <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={[20, 25, 30, 35, 40, 45]} yt={[0, 25, 50, 75, 100]} xname="temperature of the surface, °C" yname="kW/m²" />
        <path d={line([[X(20), Y(0)], [X(C(PURE.vacuum.Tsat)), Y(PURE.vacuum.q / 1000)]])} stroke={INK} strokeWidth={2.6} data-line="tube" />
        {FILMS.map((k) => <path key={k} d={line(curve(k).map(([t, q]): Pt => [X(t), Y(q)]))} fill="none" stroke={FILM_COLOR[k]} strokeWidth={k === film ? 3.2 : 1.8} strokeOpacity={k === film ? 1 : 0.45} data-film={k} data-on={k === film ? "" : undefined} />)}
        {FILMS.map((k) => { const q = cell("vacuum", k, 0.01), on = k === film; return <Dot key={k} p={[X(C(q.Ti)), Y(q.q / 1000)]} color={FILM_COLOR[k]} r={on ? 6 : 3.6} id={k} />; })}
        <Dot p={[X(C(PURE.vacuum.Tsat)), Y(PURE.vacuum.q / 1000)]} color={INK} r={4} hollow />
        <L x={X(29.6)} y={Y(47)} anchor="end">tube</L><L x={X(21)} y={Y(29)} fill={LOSS}>10 mm</L><L x={X(24.2)} y={Y(89)} fill={HEAT}>3 mm</L><L x={X(40.4)} y={Y(117)} anchor="end" fill={FLOW}>1 mm</L><L x={X(45.45)} y={Y(117)} fill={COLD}>0.3 mm</L>
      </svg>
    </Frame>
  );
}

// ---- 5. what the air costs ---------------------------------------------------------------------------------------------------

export function CostFigure(): JSX.Element {
  const x0 = 40, x1 = 262, y0 = 236, y1 = 34, X = log(1e-3, 0.5, x0, x1), Y = scale(0, 1, y0, y1);
  return (
    <Frame id="cost" caption="Heat flux as a share of the flux with pure steam, against the air in the bulk (logarithmic), for four thicknesses of the gas film.  From the balance of section 4, not from runs of a condenser." mark={<Key items={FILMS.map((k) => ({ color: FILM_COLOR[k], name: `${k} mm` }))} />}>
      <Panels min={270}>
        {PRESSURES.map((p) => (
          <svg key={p.id} viewBox="0 0 284 280" style={wide(420)} role="img" aria-label={`Flux ratio against air fraction at ${p.name}: four falling curves, the thickest film lowest`}>
            <Ticks x={{ of: X, y0, y1 }} at={[[0.001, "0.1 %"], [0.01, "1 %"], [0.1, "10 %"], [0.5, "50 %"]]} /><Ticks y={{ of: Y, x0, x1 }} at={[0, 0.25, 0.5, 0.75, 1].map((v) => [v, String(v)] as const)} />
            <Box2 x0={x0} x1={x1} y0={y0} y1={y1} /><T x={x0} y={y1 - 14} anchor="start" bold>{p.name}</T><T x={x1} y={y0 + 32} anchor="end" fill={DIM}>air in the bulk</T>
            <line x1={X(0.01)} x2={X(0.01)} y1={y0} y2={y1} stroke={INK} strokeOpacity={0.5} strokeDasharray="4 3" />
            {FILMS.map((k) => <g key={k}><path d={line(cells(p.id, k).map((c): Pt => [X(c.y), Y(c.ratio)]))} fill="none" stroke={FILM_COLOR[k]} strokeWidth={2.4} data-cost={`${p.id}-${k}`} /><Dot p={[X(0.01), Y(cell(p.id, k, 0.01).ratio)]} color={FILM_COLOR[k]} /></g>)}
          </svg>
        ))}
      </Panels>
    </Frame>
  );
}

// ---- 6. held to a measurement ----------------------------------------------------------------------------------------------------

export function MeasuredFigure(): JSX.Element {
  const x0 = 44, x1 = 266, y0 = 236, y1 = 34, X = scale(0, 80, x0, x1), Y = scale(0, 1400, y0, y1), sets = [{ rows: VESSEL_2, color: COLD, name: "2 bar" }, { rows: VESSEL_4, color: HEAT, name: "4 bar" }];
  const B = scale(0, 7, 86, 256);
  const bars = [...VESSEL_4.map((r) => ({ d: r.delta, n: `4 bar, ${f(100 * r.y, 0)} %`, c: HEAT })), ...VESSEL_2.map((r) => ({ d: r.delta, n: `2 bar, ${f(100 * r.y, 0)} %`, c: COLD })), ...PLATE.map((r) => ({ d: r.delta, n: `plate, ${f(r.u, 0)} m/s`, c: REJECT }))];
  return (
    <Frame id="measured" caption={`Left: heat-transfer coefficient of a cold tube in a closed vessel.  Squares: measured.  Rings on lines: the balance with one film of ${mm(FILM_2)} mm at 2 bar and ${mm(FILM_4)} mm at 4 bar.  Right: the film that each measured point asks for, with its pressure and air fraction by moles.`}>
      <Panels min={270}>
        <svg viewBox="0 0 284 280" style={wide(420)} role="img" aria-label="Measured coefficients fall with the air fraction, and one film thickness for each pressure follows them">
          <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={[0, 20, 40, 60, 80]} yt={[0, 400, 800, 1200]} xname="air, % by moles" yname="W/(m² K)" />
          {sets.map((s) => <g key={s.name}><path d={line(s.rows.map((r): Pt => [X(100 * r.y), Y(r.predicted)]))} fill="none" stroke={s.color} strokeWidth={1.8} />
            {s.rows.map((r) => <g key={r.y}><Dot p={[X(100 * r.y), Y(r.predicted)]} color={s.color} r={5} hollow /><rect x={X(100 * r.y) - 4} y={Y(r.h) - 4} width={8} height={8} fill={s.color} data-measured="" /></g>)}</g>)}
          <L x={X(33)} y={Y(970)} fill={HEAT}>4 bar</L><L x={X(24)} y={Y(560)} fill={COLD} anchor="end">2 bar</L>
        </svg>
        <svg viewBox="0 0 284 280" style={wide(420)} role="img" aria-label="Eight film thicknesses between 1.6 and 6 millimeters">
          {[0, 2, 4, 6].map((v) => <g key={v}><line x1={B(v)} x2={B(v)} y1={34} y2={240} stroke={DIM} strokeOpacity={0.3} /><T x={B(v)} y={252}>{v}</T></g>)}
          {bars.map((q, i) => <g key={q.n}><rect x={B(0)} y={38 + i * 25} width={B(q.d * 1e3) - B(0)} height={16} fill={q.c} fillOpacity={0.75} data-bar="" /><T x={B(0) - 6} y={50 + i * 25} anchor="end" size={10.5}>{q.n}</T><L x={B(q.d * 1e3) + 5} y={50 + i * 25}>{mm(q.d)}</L></g>)}
          <line x1={B(0)} x2={B(0)} y1={34} y2={240} stroke={INK} /><T x={B(7)} y={268} anchor="end" fill={DIM}>film thickness, mm</T>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 7. along the bundle ------------------------------------------------------------------------------------------------------------

export function BundleFigure(): JSX.Element {
  const b = BALANCE.vacuum.bundle, x0 = 46, x1 = 400, y0 = 270, y1 = 34, X = scale(0, 100, x0, x1), Y = scale(0, 1, y0, y1), ends: Record<FilmId, number> = { "0.3": 0.985, "1": 0.93, "3": 0.63, "10": 0.225 };
  return (
    <Frame id="bundle" caption="Local heat flux as a share of the pure-steam flux, against the share of the steam that has condensed, at 0.1 bar with 1 % of air at the inlet.  Each curve keeps one film all the way.  The upper scale gives the air in the vapor.">
      <svg viewBox="0 0 430 316" style={wide(660)} role="img" aria-label="Four curves of the local flux that fall steeply where the last steam condenses">
        <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={[0, 20, 40, 60, 80, 100]} yt={[0, 0.25, 0.5, 0.75, 1]} xname="steam condensed so far, %" yname="" />
        {([[0, "1 %"], [80, "5 %"], [90, "9 %"], [98, "34 %"]] as const).map(([s, n], i) => <g key={s}><line x1={X(s)} x2={X(s)} y1={y1} y2={y1 - 5} stroke={INK} /><T x={X(s) + (i === 2 ? 3 : i === 3 ? 10 : 0)} y={y1 - 9} size={10.5}>{n}</T></g>)}<T x={X(40)} y={y1 - 9} fill={DIM} size={10.5}>air in the vapor</T>
        {FILMS.map((k) => <g key={k}><path d={line(b.share.map((s, i): Pt => [X(100 * s), Y(b.ratio[k][i]!)]))} fill="none" stroke={FILM_COLOR[k]} strokeWidth={2.4} data-bundle={k} />{b.share.map((s, i) => <Dot key={s} p={[X(100 * s), Y(b.ratio[k][i]!)]} color={FILM_COLOR[k]} r={2.4} />)}<L x={X(8)} y={Y(ends[k]) + (k === "0.3" ? -5 : k === "1" ? 16 : -6)} fill={FILM_COLOR[k]}>{k} mm</L></g>)}
      </svg>
    </Frame>
  );
}

// ---- 8. two films --------------------------------------------------------------------------------------------------------------------

function Film({ kind }: { kind: "condenser" | "wet" }): JSX.Element {
  const cond = kind === "condenser", x0 = 20, xf = 104, xs = 200, xw = 222, top = 40, base = 214, bend = (a: number, b: number): string => `M${x0},${a} L${xf},${a} Q${(xf + xs) / 2 + 16},${a} ${xs},${b}`;
  return (
    <svg viewBox="0 0 284 262" style={wide(420)} role="img" aria-label={cond ? "Condenser: steam crosses the gas film toward the tube, the heat goes on through the tube" : "Wet bulb: vapor leaves through the gas film while heat comes in through the same film"}>
      <T x={x0} y={18} anchor="start" bold>{cond ? "condenser" : "wet bulb"}</T>
      <rect x={xf} y={top} width={xs - xf} height={base - top} fill={DIM} fillOpacity={0.12} /><rect x={xs} y={top} width={xw - xs} height={base - top} fill={FLOW} fillOpacity={0.4} /><rect x={xw} y={top} width={36} height={base - top} fill={REJECT} fillOpacity={cond ? 0.45 : 0.15} />
      <T x={(x0 + xf) / 2} y={base + 16} fill={DIM}>bulk</T><T x={(xf + xs) / 2} y={base + 16} fill={DIM}>gas film</T><T x={(xs + xw) / 2} y={base + 16} fill={FLOW}>water</T><T x={xw + 19} y={base + 32} fill={DIM}>{cond ? "tube" : "bulb"}</T>
      <path d={cond ? bend(70, 116) : bend(66, 116)} fill="none" stroke={HEAT} strokeWidth={2.4} /><L x={x0} y={cond ? 62 : 58} fill={HEAT}>{cond ? "dew point" : "temperature"}</L>
      <path d={cond ? bend(192, 146) : bend(196, 150)} fill="none" stroke={cond ? COLD : WORK} strokeWidth={2.4} /><L x={x0} y={cond ? 184 : 188} fill={cond ? COLD : WORK}>{cond ? "air" : "vapor"}</L>
      {cond ? <g><Thin from={[60, 100]} to={[180, 100]} width={2.2} color={WORK} /><L x={62} y={94} fill={WORK}>steam</L><Thin from={[206, 172]} to={[276, 172]} width={2.2} color={HEAT} /><L x={240} y={165} anchor="middle" fill={HEAT}>heat</L></g>
        : <g><Thin from={[190, 132]} to={[60, 132]} width={2.2} color={WORK} /><L x={62} y={148} fill={WORK}>vapor</L><Thin from={[60, 104]} to={[180, 104]} width={2.2} color={HEAT} /><L x={62} y={98} fill={HEAT}>heat</L></g>}
    </svg>
  );
}
export function TwoFilmsFigure(): JSX.Element {
  return <Frame id="two-films" caption={`Schematic, not to scale.  Left: only the steam crosses the gas film; the heat leaves through the tube.  Right: vapor and heat cross the same film in opposite directions, here with a wet bulb at ${f(WET.wetBulb, 1)} °C in air at ${f(WET.T, 0)} °C.`}><Panels min={270}><Film kind="condenser" /><Film kind="wet" /></Panels></Frame>;
}

// ---- 9. the vent ------------------------------------------------------------------------------------------------------------------------

export function VentFigure(): JSX.Element {
  const x0 = 50, x1 = 408, X = scale(18, 46, x0, x1), rows = VENT_T.map((t) => ({ t: C(t), ...vent(t) }));
  const panel = (y0: number, y1: number, of: (r: (typeof rows)[number]) => number, d: readonly [number, number], ticks: readonly number[], color: string, name: string, last: boolean): JSX.Element => {
    const Y = log(d[0], d[1], y0, y1), hot = rows[0]!, cold = rows.find((r) => Math.abs(r.t - C(300)) < 1e-6)!;
    return (
      <g data-panel={name}>
        <Ticks x={{ of: X, y0, y1 }} at={[20, 25, 30, 35, 40, 45].map((v) => [v, String(v)] as const)} /><Ticks y={{ of: Y, x0, x1 }} at={ticks.map((v) => [v, String(v)] as const)} /><Box2 x0={x0} x1={x1} y0={y0} y1={y1} />
        <T x={x0 - 28} y={y1 - 9} anchor="start" fill={DIM}>{name}</T>{last && <T x={x1} y={y0 + 31} anchor="end" fill={DIM}>temperature of the vent, °C</T>}
        <path d={line(rows.map((r): Pt => [X(r.t), Y(of(r))]))} fill="none" stroke={color} strokeWidth={2.4} />{rows.map((r) => <Dot key={r.t} p={[X(r.t), Y(of(r))]} color={color} r={3} />)}
        <Dot p={[X(hot.t), Y(of(hot))]} color={color} r={5} /><Dot p={[X(cold.t), Y(of(cold))]} color={color} r={5} /><L x={X(hot.t) - 9} y={Y(of(hot)) + 4} anchor="end" fill={color}>{f(of(hot), of(hot) > 99 ? 0 : 1)}</L><L x={X(cold.t)} y={Y(of(cold)) - 10} anchor="middle" fill={color}>{f(of(cold), of(cold) > 9 ? 0 : 2)}</L>
      </g>
    );
  };
  return (
    <Frame id="vent" caption="What leaves with the air of 1 % at 0.1 bar, against the temperature of the vent, on logarithmic scales.  The feed is 100 kg/s, and the leak is far larger than that of a tight condenser.">
      <svg viewBox="0 0 430 362" style={wide(640)} role="img" aria-label="Volume of the vent and steam lost, both falling steeply as the vent is cooled">
        {panel(160, 34, (r) => r.volume, [10, 500], [10, 30, 100, 300], WORK, "volume, m³/s", false)}{panel(324, 212, (r) => r.steam, [0.2, 40], [0.3, 1, 3, 10, 30], COLD, "steam lost, kg/s", true)}
      </svg>
    </Frame>
  );
}
