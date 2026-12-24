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
  VelocityProfileFigures -- the drawings of the chapter `velocity-profile`
  (BACKLOG C1062), plain SVG on the shared marks.  Every point is a recorded run
  of velocityProfileTable.json; every profile is the recorder's, closed on the
  run.  Glycol blue, polymer violet, clay orange, water teal, in all figures.
\*---------------------------------------------------------------------------*/

import {
  ASKED, BEYOND, CLAY, CURVES, FLUIDS, LAMINAR, MU_WATER, NAME, POWER, PROFILES, R, RING_EDGES, THREE, TUBE, YIELD, at, bar, climb, f, laminarDrop, profileOf, rateAt, row, rowsOf, uAt, wallLayer, type LaminarId, type LiquidId,
} from "./velocityProfileFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, Thin, WORK, wide, type Pt } from "./figureMarks.js";

export const COLOR: Record<LiquidId, string> = { glycol: COLD, polymer: WORK, clay: HEAT, water: FLOW };
const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const logScale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => scale(Math.log(d0), Math.log(d1), r0, r1)(Math.log(v));
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const S = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11 }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;
const span = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => i / n);
const keyOf = (ids: readonly LiquidId[]): { color: string; name: string }[] => ids.map((l) => ({ color: COLOR[l], name: NAME[l] }));

// ---- 1. pressure drop against velocity ---------------------------------------------------------------------

export function PressureFigure(): JSX.Element {
  const X = logScale(0.008, 2.4, 50, 342), Y = logScale(0.0005, 60, 262, 28), end: Record<LiquidId, number> = { glycol: 5, polymer: -4, clay: 13, water: 14 };
  return (
    <Frame id="pressure" caption={`Pressure drop of four liquids in the tube of ${1000 * TUBE.D} mm and ${TUBE.L} m.  Each point is one run.  Open points: flow that is no longer laminar.  Dashed: the velocity of the question.`}>
      <svg viewBox="0 0 430 302" style={wide(640)} role="img" aria-label="Pressure drop against mean velocity on logarithmic scales for glycol, polymer solution, clay slurry and water">
        <Axes x0={50} x1={342} y0={262} y1={28} X={X} Y={Y} xt={[0.01, 0.1, 1]} yt={[0.001, 0.01, 0.1, 1, 10]} xname="mean velocity, m/s" yname="pressure drop, bar" />
        <line x1={X(0.5)} x2={X(0.5)} y1={28} y2={262} stroke={DIM} strokeDasharray="4 4" />
        {(["water", "glycol", "clay", "polymer"] as const).map((l) => {
          const r = rowsOf(l), p = r.map((q): Pt => [X(q.v), Y(bar(q.dP))]), last = p[p.length - 1]!;
          return (
            <g key={l} data-line={l} data-count={r.length}>
              <path d={line(p)} fill="none" stroke={COLOR[l]} strokeWidth={2} />
              {p.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3.4} fill={r[i]!.regime === 0 ? COLOR[l] : PAPER} stroke={COLOR[l]} strokeWidth={1.6} />)}
              <S x={last[0] + 9} y={last[1] + (end[l] === 5 ? 6 : end[l])} fill={COLOR[l]}>{l === "polymer" ? "polymer" : l === "clay" ? "clay" : l}</S>
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}

// ---- 2. the rod of liquid, and the stress line ---------------------------------------------------------------

export function StressFigure(): JSX.Element {
  const X = scale(0, 1, 50, 386), Y = scale(0, 1, 222, 34), phi = row("clay").yieldRatio!;
  return (
    <Frame id="stress" caption={`The drawing: a rod of liquid in the tube, the pressure on its two ends and the drag on its side.  The plot: shear stress over that at the wall, against the distance from the axis.  The mark is the yield stress of the clay at ${ASKED} m/s.`}>
      <Panels>
        <svg viewBox="0 0 430 226" style={wide(480)} role="img" aria-label="A rod of liquid inside a tube, pushed by the pressure on its ends and held by the shear on its side">
          <rect x={40} y={40} width={350} height={8} fill={REJECT} /><rect x={40} y={168} width={350} height={8} fill={REJECT} />
          <line x1={24} x2={406} y1={108} y2={108} stroke={DIM} strokeDasharray="10 4 2 4" />
          <rect x={120} y={74} width={190} height={68} fill={COLD} fillOpacity={0.22} stroke={COLD} strokeWidth={1.6} />
          {[86, 108, 130].map((y) => <g key={y}><Thin from={[72, y]} to={[117, y]} color={LOSS} width={2} /><Thin from={[346, y]} to={[313, y]} color={LOSS} width={2} /></g>)}
          {[150, 200, 250].map((x) => <g key={x}><Thin from={[x + 34, 66]} to={[x, 66]} color={INK} width={2} /><Thin from={[x + 34, 150]} to={[x, 150]} color={INK} width={2} /></g>)}
          <Thin from={[215, 108]} to={[215, 76]} both /><S x={222} y={97}>r</S>
          <Thin from={[375, 108]} to={[375, 50]} both /><S x={381} y={84}>R</S>
          <S x={50} y={64} fill={LOSS}>pressure</S><S x={316} y={64} fill={LOSS}>less</S><S x={294} y={70}>τ</S><S x={294} y={158}>τ</S>
          <S x={215} y={34} anchor="middle" fill={DIM}>wall</S><Thin from={[120, 200]} to={[310, 200]} both /><S x={215} y={216} anchor="middle">length L, flow to the right</S>
        </svg>
        <svg viewBox="0 0 430 264" style={wide(480)} role="img" aria-label="Shear stress over wall stress against distance from the axis: one straight line for all liquids">
          <Axes x0={50} x1={386} y0={222} y1={34} X={X} Y={Y} xt={[0, 0.2, 0.4, 0.6, 0.8, 1]} yt={[0, 0.2, 0.4, 0.6, 0.8, 1]} xname="distance from the axis, r/R" yname="stress over stress at the wall" />
          <line x1={X(0)} y1={Y(0)} x2={X(1)} y2={Y(1)} stroke={INK} strokeWidth={3} data-line="stress" />
          <path d={`M${X(0)},${Y(phi)}H${X(phi)}V${Y(0)}`} fill="none" stroke={HEAT} strokeWidth={1.6} strokeDasharray="5 4" />
          <circle cx={X(phi)} cy={Y(phi)} r={5} fill={HEAT} stroke={PAPER} data-yield={phi} />
          <S x={X(phi) - 10} y={Y(phi) - 10} anchor="end" fill={HEAT}>clay yields here</S>
          <S x={X(0.03)} y={Y(0.09) - 4} fill={HEAT}>solid core</S><S x={X(0.66)} y={Y(0.09) - 4} fill={HEAT}>sheared</S><S x={X(0.82)} y={Y(0.72)}>any liquid</S>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 3. the flow curves -----------------------------------------------------------------------------------------

/** Stress on the flow curve of a liquid at a shear rate, Pa. */
const stressOf = (l: LaminarId, rate: number): number => (l === "glycol" ? FLUIDS.glycol.mu! * rate : l === "polymer" ? POWER.m * rate ** POWER.n : YIELD + CLAY.m * rate ** CLAY.n);

export function CurvesFigure({ v }: { v: string }): JSX.Element {
  const X = logScale(0.1, 2000, 50, 342), Y = logScale(0.01, 200, 262, 28), from = 0.1, to = 2000;
  const run = (a: number, b: number, l: LaminarId): string => line(span(60).map((q): Pt => { const g = a * (b / a) ** q; return [X(g), Y(stressOf(l, g))]; }));
  return (
    <Frame id="curves" caption={`Flow curves of the three liquids.  Small dots: the rows of the two records.  The thick part runs from the axis of the tube to the wall at ${v} m/s, and the circle is the wall.${PROFILES.glycol[v] ? "" : "  The glycol is no longer laminar at this velocity and has no mark."}`}>
      <svg viewBox="0 0 430 302" style={wide(640)} role="img" aria-label={`Shear stress against shear rate for three liquids with their state at the wall at ${v} metres per second`}>
        <Axes x0={50} x1={342} y0={262} y1={28} X={X} Y={Y} xt={[0.1, 1, 10, 100, 1000]} yt={[0.01, 0.1, 1, 10, 100]} xname="shear rate, 1/s" yname="shear stress, Pa" />
        {THREE.map((l) => {
          const p = profileOf(l, v), lo = l === "glycol" ? 0.01 / FLUIDS.glycol.mu! : from;
          return (
            <g key={l} data-curve={l}>
              <path d={run(lo, to, l)} fill="none" stroke={COLOR[l]} strokeWidth={1.4} />
              {p && <path d={run(lo, Math.max(lo * 1.01, p.rateW), l)} fill="none" stroke={COLOR[l]} strokeWidth={5} strokeOpacity={0.45} />}
              {l !== "glycol" && CURVES[l].rows.filter(([g]) => g! >= from && g! <= to).map(([g, t]) => <circle key={g} cx={X(g!)} cy={Y(t!)} r={2.4} fill={COLOR[l]} />)}
              {p && <circle cx={X(p.rateW)} cy={Y(p.tauW)} r={5.4} fill={COLOR[l]} stroke={PAPER} strokeWidth={1.6} data-wall={l} data-rate={p.rateW} />}
              <S x={348} y={Y(stressOf(l, to)) + (l === "clay" ? 9 : l === "polymer" ? -1 : 4)} fill={COLOR[l]}>{l}</S>
            </g>
          );
        })}
        <S x={X(0.12)} y={Y(YIELD) - 7} fill={HEAT}>floor at {YIELD} Pa</S>
      </svg>
    </Frame>
  );
}

// ---- 4. three rings, and the profiles ---------------------------------------------------------------------------------

function RingPanel({ l }: { l: "glycol" | "polymer" }): JSX.Element {
  const X = scale(0, 0.02, 46, 402), Y = scale(0, 130, 214, 34);
  return (
    <svg viewBox="0 0 430 254" style={wide(480)} role="img" aria-label={`Shear rate of the ${NAME[l]} against the distance from the axis with three rings`}>
      <Axes x0={46} x1={402} y0={214} y1={34} X={X} Y={Y} xt={[]} yt={[0, 25, 50, 75, 100, 125]} yname="shear rate, 1/s" />
      {RING_EDGES.slice(1).map((to, i) => { const a = RING_EDGES[i]!, rate = rateAt(l, (a + to) / 2 / R); return <rect key={to} x={X(to)} width={X(a) - X(to)} y={Y(rate)} height={214 - Y(rate)} fill={COLOR[l]} fillOpacity={0.22} stroke={COLOR[l]} data-ring={l} />; })}
      <path d={line(span(50).map((q): Pt => [X(q * R), Y(rateAt(l, q))]))} fill="none" stroke={COLOR[l]} strokeWidth={2.6} />
      {[0, 5, 10, 15, 20].map((r) => <g key={r}><line x1={X(r / 1000)} x2={X(r / 1000)} y1={214} y2={218} stroke={INK} /><S x={X(r / 1000)} y={230} anchor="middle">{r}</S></g>)}
      <S x={402} y={246} anchor="end" fill={DIM}>distance from the axis, mm</S><S x={58} y={54} fill={COLOR[l]}>{NAME[l]}</S>
    </svg>
  );
}
export function RingsFigure(): JSX.Element {
  return (
    <Frame id="rings" caption="Shear rate across the tube at 0.5 m/s, with the wall at the right.  The area of a block is its height, the shear rate in the middle of the ring, times the width of the ring.  This is the velocity gained across the ring.">
      <Panels><RingPanel l="glycol" /><RingPanel l="polymer" /></Panels>
    </Frame>
  );
}

export function ProfilesFigure({ v }: { v: string }): JSX.Element {
  const X = scale(0, 2.1, 46, 410), Y = scale(-1, 1, 250, 40), shown = THREE.filter((l) => PROFILES[l][v]);
  return (
    <Frame id="profiles" caption={`Velocity across the tube at a mean velocity of ${v} m/s, over that mean.  The gray bars are the walls and the dashed line is the axis.${shown.includes("glycol") ? "" : "  The glycol is no longer laminar at this velocity and is left out."}`}>
      <svg viewBox="0 0 430 300" style={wide(640)} role="img" aria-label={`Velocity profiles of ${shown.map((l) => NAME[l]).join(", ")} across the tube`}>
        <rect x={46} y={32} width={364} height={8} fill={REJECT} /><rect x={46} y={250} width={364} height={8} fill={REJECT} />
        {[0, 0.5, 1, 1.5, 2].map((t) => <g key={t}><line x1={X(t)} x2={X(t)} y1={40} y2={250} stroke={DIM} strokeOpacity={0.22} /><S x={X(t)} y={274} anchor="middle">{t}</S></g>)}
        <line x1={30} x2={410} y1={145} y2={145} stroke={DIM} strokeDasharray="10 4 2 4" /><line x1={X(1)} x2={X(1)} y1={40} y2={250} stroke={INK} strokeOpacity={0.5} /><S x={X(1) - 5} y={242} anchor="end" fill={DIM}>mean</S>
        {shown.map((l) => { const p = PROFILES[l][v]!, half = span(100).map((x): [number, number] => [uAt(p, x) / p.mean, x]); return <path key={l} d={line([...[...half].reverse().map(([u, x]): Pt => [X(u), Y(x)]), ...half.map(([u, x]): Pt => [X(u), Y(-x)])])} fill="none" stroke={COLOR[l]} strokeWidth={2.6} data-profile={l} data-top={half[0]![0]} />; })}
        <S x={410} y={292} anchor="end" fill={DIM}>velocity over mean velocity</S><S x={46} y={24} fill={DIM}>wall</S>
      </svg>
      <Key items={keyOf(shown)} />
    </Frame>
  );
}

// ---- 5. how soon the middle's velocity is reached ---------------------------------------------------------------------------

export function ClimbFigure(): JSX.Element {
  const X = scale(0, 1, 46, 402), Y = scale(0, 100, 246, 34);
  return (
    <Frame id="climb" caption={`Share of the middle's velocity that is reached at a distance from the wall, at ${ASKED} m/s.  The axis of the tube is at the right end.  Dashed: one fifth of the radius.`}>
      <svg viewBox="0 0 430 286" style={wide(620)} role="img" aria-label="Share of the velocity of the middle against the distance from the wall for three liquids">
        <Axes x0={46} x1={402} y0={246} y1={34} X={X} Y={Y} xt={[0, 0.2, 0.4, 0.6, 0.8, 1]} yt={[0, 20, 40, 60, 80, 100]} xname="distance from the wall over the radius" yname="velocity over that of the middle, %" />
        <line x1={X(0.2)} x2={X(0.2)} y1={34} y2={246} stroke={INK} strokeDasharray="5 4" />
        {THREE.map((l) => (
          <g key={l}>
            <path d={line(span(100).map((q): Pt => [X(q), Y(100 * climb(at(l), 1 - q))]))} fill="none" stroke={COLOR[l]} strokeWidth={2.6} />
            <circle cx={X(0.2)} cy={Y(100 * climb(at(l), 0.8))} r={4.6} fill={COLOR[l]} stroke={PAPER} strokeWidth={1.4} data-fifth={l} />
            <S x={X(0.2) + 9} y={Y(100 * climb(at(l), 0.8)) + 14} fill={COLOR[l]}>{f(100 * climb(at(l), 0.8), 0)} %</S>
          </g>
        ))}
      </svg>
      <Key items={keyOf(THREE)} />
    </Frame>
  );
}

// ---- 6. the plug ---------------------------------------------------------------------------------------------------------------

export function PlugFigure({ v }: { v: string }): JSX.Element {
  const p = PROFILES.clay[v]!, r = row("clay", v), phi = r.yieldRatio!, top = Y0(1), U = scale(0, 1.4, 60, 400);
  function Y0(x: number): number { return scale(-1, 1, 220, 40)(x); }
  const half = span(100).map((x): [number, number] => [uAt(p, x) / p.mean, x]), W = logScale(0.008, 2.4, 50, 402), Q = scale(0, 1, 216, 34), all = rowsOf("clay");
  return (
    <Frame id="plug" caption={`The drawing: the clay in the tube at ${v} m/s, velocity over the mean velocity; the shaded core moves as a solid.  The plot: the radius of the plug over that of the tube, one point per run, and the large point is the velocity shown.`}>
      <Panels>
        <svg viewBox="0 0 430 272" style={wide(480)} role="img" aria-label={`Velocity profile of the clay with its plug at ${v} metres per second`}>
          <rect x={60} y={top - 8} width={340} height={8} fill={REJECT} /><rect x={60} y={220} width={340} height={8} fill={REJECT} />
          <rect x={60} width={U(half[0]![0]) - 60} y={Y0(phi)} height={Y0(-phi) - Y0(phi)} fill={REJECT} fillOpacity={0.35} data-plug={phi} />
          <path d={line([...[...half].reverse().map(([u, x]): Pt => [U(u), Y0(x)]), ...half.map(([u, x]): Pt => [U(u), Y0(-x)])])} fill="none" stroke={HEAT} strokeWidth={2.8} />
          {[-0.8, -0.4, 0, 0.4, 0.8].map((x) => <Thin key={x} from={[60, Y0(x)]} to={[U(uAt(p, Math.abs(x)) / p.mean) - 1, Y0(x)]} color={HEAT} />)}
          <line x1={60} x2={60} y1={40} y2={220} stroke={INK} />{[0, 0.5, 1].map((t) => <S key={t} x={U(t)} y={244} anchor="middle">{t}</S>)}
          <S x={400} y={262} anchor="end" fill={DIM}>velocity over mean velocity</S><S x={70} y={Y0(0) - 8}>plug</S><S x={60} y={24} fill={DIM}>wall</S>
        </svg>
        <svg viewBox="0 0 430 256" style={wide(480)} role="img" aria-label="Radius of the plug over the radius of the tube against mean velocity">
          <Axes x0={50} x1={402} y0={216} y1={34} X={W} Y={Q} xt={[0.01, 0.1, 1]} yt={[0, 0.2, 0.4, 0.6, 0.8, 1]} xname="mean velocity, m/s" yname="radius of the plug over that of the tube" />
          <path d={line(all.map((q): Pt => [W(q.v), Q(q.yieldRatio!)]))} fill="none" stroke={HEAT} strokeWidth={2} />
          {all.map((q) => <circle key={q.v} cx={W(q.v)} cy={Q(q.yieldRatio!)} r={String(q.v) === v ? 6.4 : 3.2} fill={HEAT} stroke={PAPER} strokeWidth={1.2} />)}
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 7. one laminar line ------------------------------------------------------------------------------------------------------

export function FrictionFigure(): JSX.Element {
  const X = logScale(0.04, 200000, 50, 402), Y = logScale(0.01, 2000, 262, 28), Dot = ({ l, x, y, open }: { l: LiquidId; x: number; y: number; open: boolean }): JSX.Element => <circle cx={x} cy={y} r={3.8} fill={open ? PAPER : COLOR[l]} stroke={open ? COLOR[l] : PAPER} strokeWidth={open ? 1.8 : 1} data-run={open ? "beyond" : "laminar"} />;
  return (
    <Frame id="friction" caption={`Friction factor against the Reynolds number with the effective viscosity: ${LAMINAR.length} laminar runs, filled, and ${BEYOND.length} runs beyond the laminar limit, open.  The line is 64/Re, dashed beyond 2300.`}>
      <svg viewBox="0 0 430 302" style={wide(640)} role="img" aria-label="Friction factor against Reynolds number for four liquids on logarithmic scales">
        <Axes x0={50} x1={402} y0={262} y1={28} X={X} Y={Y} xt={[0.1, 1, 10, 100, 1000, 10000, 100000]} yt={[0.01, 0.1, 1, 10, 100, 1000]} xname="Reynolds number" yname="friction factor" />
        <line x1={X(0.05)} y1={Y(1280)} x2={X(2300)} y2={Y(64 / 2300)} stroke={INK} strokeWidth={1.6} /><line x1={X(2300)} y1={Y(64 / 2300)} x2={X(6400)} y2={Y(0.01)} stroke={INK} strokeWidth={1.4} strokeDasharray="5 4" />
        {LAMINAR.map(({ l, r }) => <Dot key={`${l}${r.v}`} l={l} x={X(r.Re)} y={Y(r.f)} open={false} />)}{BEYOND.map(({ l, r }) => <Dot key={`${l}${r.v}`} l={l} x={X(r.Re)} y={Y(r.f)} open />)}
        <S x={X(3)} y={Y(64)}>f = 64/Re</S>
      </svg>
      <Key items={keyOf(["glycol", "polymer", "clay", "water"])} />
    </Frame>
  );
}

// ---- 8. water at the wall --------------------------------------------------------------------------------------------------------

export function WallFigure(): JSX.Element {
  const X = logScale(0.008, 2.4, 50, 402), Y = logScale(0.0005, 10, 216, 34), Z = scale(0, 700, 216, 34), w = rowsOf("water"), turb = w.filter((r) => r.regime === 2), micro = 1e6 * TUBE.roughness;
  return (
    <Frame id="wall" caption={`Water in the tube.  First plot: pressure drop of the runs, and dashed the laminar law.  Second plot: thickness of the viscous sublayer estimated for the turbulent runs, and the height of the bumps on the steel wall, ${f(micro, 0)} micrometers.`}>
      <Panels>
        <svg viewBox="0 0 430 256" style={wide(480)} role="img" aria-label="Pressure drop of water against mean velocity beside the laminar law">
          <Axes x0={50} x1={402} y0={216} y1={34} X={X} Y={Y} xt={[0.01, 0.1, 1]} yt={[0.001, 0.01, 0.1, 1, 10]} xname="mean velocity, m/s" yname="pressure drop, bar" />
          <path d={line([0.01, 2].map((v): Pt => [X(v), Y(bar(laminarDrop(MU_WATER, v)))]))} fill="none" stroke={INK} strokeWidth={1.6} strokeDasharray="5 4" />
          <path d={line(w.map((r): Pt => [X(r.v), Y(bar(r.dP))]))} fill="none" stroke={FLOW} strokeWidth={2} />
          {w.map((r) => <circle key={r.v} cx={X(r.v)} cy={Y(bar(r.dP))} r={3.4} fill={r.regime === 0 ? FLOW : PAPER} stroke={FLOW} strokeWidth={1.6} />)}
          <S x={X(0.32)} y={Y(0.5)} anchor="end" fill={FLOW}>water</S><S x={X(0.42)} y={Y(0.012)}>laminar law</S>
        </svg>
        <svg viewBox="0 0 430 256" style={wide(480)} role="img" aria-label="Thickness of the viscous sublayer against mean velocity beside the height of the wall's bumps">
          <Axes x0={50} x1={402} y0={216} y1={34} X={X} Y={Z} xt={[0.01, 0.1, 1]} yt={[0, 100, 200, 300, 400, 500, 600, 700]} xname="mean velocity, m/s" yname="thickness, micrometers" />
          <line x1={50} x2={402} y1={Z(micro)} y2={Z(micro)} stroke={LOSS} strokeWidth={1.8} /><S x={58} y={Z(micro) - 6} fill={LOSS}>bumps of the wall</S>
          <path d={line(turb.map((r): Pt => [X(r.v), Z(1e6 * wallLayer(r).thickness)]))} fill="none" stroke={FLOW} strokeWidth={2} />
          {turb.map((r) => <circle key={r.v} cx={X(r.v)} cy={Z(1e6 * wallLayer(r).thickness)} r={3.8} fill={FLOW} data-layer={1e6 * wallLayer(r).thickness} />)}
          <S x={X(0.17)} y={Z(480)} fill={FLOW}>viscous sublayer</S>
        </svg>
      </Panels>
    </Frame>
  );
}
