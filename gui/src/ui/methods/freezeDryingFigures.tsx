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
  freezeDryingFigures -- the drawings of the chapter `freeze-drying`: the
  section of the machine, the volumes drawn to scale, the flow against the
  pressure of the condenser, the drying area against the duct, the layer of gas
  at the ice and the pressure rise test.  Every number drawn comes through
  freezeDryingFacts.ts; the last two show shapes and say so.  The parts and
  colors of the machine are those of the small drawing in dryerDrawings.tsx.
\*---------------------------------------------------------------------------*/

import { Box } from "@mantine/core";

import { niceTicks } from "./axisTicks.js";
import { COLD_COLOR, FEED_COLOR, GAS_COLOR, PRODUCT_COLOR, VAPOUR_COLOR } from "./dryerDrawings.js";
import {
  CHAMBER, COIL, CRITICAL, DUCT_KNOB, ICE_VOLUME, PRODUCT, SOURCE, areaServed, big, deg, flowAt, g, layer, maxFlow, pumpLoad, specificVolume,
} from "./freezeDryingFacts.js";
import { useMeasuredWidth } from "./recordedCharts.js";

const GRID = "var(--mantine-color-default-border)", INK = "var(--mantine-color-dimmed)", TEXT = "var(--mantine-color-text)";
const BLUE = "var(--mantine-color-blue-6)", ORANGE = "var(--mantine-color-orange-7)", GREEN = "var(--mantine-color-teal-7)", GRAPE = "var(--mantine-color-grape-6)";
/** A chart label keeps clear of the grid: a margin of the page color around the letters. */
const HALO = { stroke: "var(--mantine-color-body)", strokeWidth: 4, paintOrder: "stroke" } as const;
const path = (p: readonly (readonly [number, number])[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");

function Head({ x, y, a, s, color }: { x: number; y: number; a: number; s: number; color: string }): JSX.Element {
  const p = (d: number): string => `${(x - s * Math.cos(a + d)).toFixed(1)},${(y - s * Math.sin(a + d)).toFixed(1)}`;
  return <polygon points={`${x},${y} ${p(0.45)} ${p(-0.45)}`} fill={color} />;
}

interface Scales { x: (v: number) => number; y: (v: number) => number; W: number; H: number }
/** A frame with ticks at 1, 2 or 5 steps; an axis with n = 0 is left without a scale. */
function Frame({ W, H, xd, yd, xLabel, yLabel, title, aria, nx = 5, ny = 5, children }: {
  W: number; H: number; xd: [number, number]; yd: [number, number]; xLabel: string; yLabel: string; title?: string; aria: string; nx?: number; ny?: number;
  children: (s: Scales) => React.ReactNode;
}): JSX.Element {
  const T = title ? 24 : 10, B = nx ? 40 : 26, R = 16, left = 50;
  const x = (v: number): number => left + (W - left - R) * (v - xd[0]) / (xd[1] - xd[0]);
  const y = (v: number): number => H - B - (H - B - T) * (v - yd[0]) / (yd[1] - yd[0]);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={aria} style={{ display: "block", maxWidth: "100%" }}>
      {title && <text x={left} y={14} fontSize={12} fontWeight={600} fill={TEXT}>{title}</text>}
      {nx > 0 && niceTicks(xd[0], xd[1], nx).map((v) => <g key={`x${v}`}><line x1={x(v)} x2={x(v)} y1={T} y2={H - B} stroke={GRID} strokeWidth={0.6} />
        <text x={x(v)} y={H - B + 14} fontSize={11} textAnchor="middle" fill={INK}>{g(v)}</text></g>)}
      {ny > 0 && niceTicks(yd[0], yd[1], ny).map((v) => <g key={`y${v}`}><line x1={left} x2={W - R} y1={y(v)} y2={y(v)} stroke={GRID} strokeWidth={0.6} />
        <text x={left - 5} y={y(v) + 4} fontSize={11} textAnchor="end" fill={INK}>{g(v)}</text></g>)}
      <rect x={left} y={T} width={W - left - R} height={H - B - T} fill="none" stroke={GRID} />
      <text x={(left + W - R) / 2} y={H - 7} fontSize={11.5} textAnchor="middle" fill={INK}>{xLabel}</text>
      <text transform={`translate(12 ${(T + H - B) / 2}) rotate(-90)`} fontSize={11.5} textAnchor="middle" fill={INK}>{yLabel}</text>
      {children({ x, y, W, H })}
    </svg>
  );
}

// ---- (a) the machine ----------------------------------------------------------------------------

export function MachineFigure(): JSX.Element {
  const shelves = [128, 178, 228], vials = [66, 92, 118, 144, 170, 196, 222];
  const label = (x: number, lines: readonly string[], strong = 0): JSX.Element => (
    <g>{lines.map((l, i) => <text key={l} x={x} y={300 + 16 * i} fontSize={12} textAnchor="middle" fontWeight={i === strong ? 600 : 400} fill={i === strong ? TEXT : INK}>{l}</text>)}</g>);
  return (
    <Box style={{ overflowX: "auto" }} data-figure="machine">
      <svg viewBox="0 0 780 372" width="100%" style={{ display: "block", minWidth: 660, maxWidth: 780 }} role="img"
        aria-label="Section of a freeze dryer: a chamber with heated shelves and vials, a duct with a valve, a condenser with cold coils covered with ice, and a vacuum pump; the water vapor stops at the coils and the nitrogen and air go on to the pump">
        <text x={160} y={20} fontSize={13} fontWeight={600} textAnchor="middle" fill={TEXT}>chamber</text>
        <text x={518} y={20} fontSize={13} fontWeight={600} textAnchor="middle" fill={TEXT}>condenser</text>
        <rect x={34} y={60} width={256} height={206} rx={6} fill="none" stroke={TEXT} strokeWidth={2} />
        <rect x={420} y={60} width={196} height={206} rx={6} fill="none" stroke={TEXT} strokeWidth={2} />
        <path d="M290,138 H420 M290,188 H420" stroke={TEXT} strokeWidth={2} />
        <line x1={290} x2={290} y1={139.5} y2={186.5} stroke="var(--mantine-color-body)" strokeWidth={4} />
        <line x1={420} x2={420} y1={139.5} y2={186.5} stroke="var(--mantine-color-body)" strokeWidth={4} />
        {shelves.map((y) => <g key={y}>
          <line x1={50} y1={y} x2={240} y2={y} stroke={GAS_COLOR} strokeWidth={5} />
          {vials.map((x) => <g key={x}>
            <rect x={x - 7} y={y - 19} width={14} height={6} fill={PRODUCT_COLOR} opacity={0.55} />
            <rect x={x - 7} y={y - 13} width={14} height={10} fill={FEED_COLOR} opacity={0.55} />
            <path d={`M${x - 7},${y - 26} V${y - 3} H${x + 7} V${y - 26}`} fill="none" stroke={TEXT} strokeWidth={1.1} />
          </g>)}
          <path d={`M66,${y - 33} H238 Q262,${y - 33} 268,${(y - 33 + 160) / 2} Q274,160 292,160`} fill="none" stroke={VAPOUR_COLOR} strokeWidth={4} strokeLinecap="round" opacity={0.75} />
        </g>)}
        {/* the vapor: one thick stream through the duct, stopping at the coils */}
        <path d="M290,160 H410" stroke={VAPOUR_COLOR} strokeWidth={13} opacity={0.75} />
        {[96, 160, 224].map((y) => <g key={y}><path d={`M408,160 Q428,160 432,${(160 + y) / 2} Q436,${y} 446,${y}`} fill="none" stroke={VAPOUR_COLOR} strokeWidth={5} opacity={0.75} /><Head x={460} y={y} a={0} s={15} color={VAPOUR_COLOR} /></g>)}
        {/* the coils: a cold tube under a coat of ice */}
        {[14, 4].map((w) => <path key={w} d="M476,82 V240 Q476,250 486,250 Q496,250 496,240 V92 Q496,82 506,82 Q516,82 516,92 V240 Q516,250 526,250 Q536,250 536,240 V92 Q536,82 546,82 Q556,82 556,92 V244"
          fill="none" stroke={w === 14 ? FEED_COLOR : COLD_COLOR} opacity={w === 14 ? 0.3 : 1} strokeWidth={w} strokeLinecap="round" />)}
        {/* the valve */}
        <path d="M336,130 L374,196 L374,130 L336,196 Z" fill="none" stroke={TEXT} strokeWidth={2} />
        <line x1={355} x2={355} y1={112} y2={163} stroke={TEXT} strokeWidth={2} /><line x1={341} x2={369} y1={112} y2={112} stroke={TEXT} strokeWidth={2.5} />
        <text x={355} y={90} fontSize={12} textAnchor="middle" fill={TEXT}>isolation</text><text x={355} y={104} fontSize={12} textAnchor="middle" fill={TEXT}>valve</text>
        <text x={355} y={216} fontSize={12} textAnchor="middle" fill={INK}>duct</text>
        {/* nitrogen and air: thin, all the way to the pump */}
        <path d="M74,30 V74 H262 Q280,74 280,100 V166 Q280,176 292,176 H414 Q430,176 430,196 V246 Q430,260 444,260 H580 Q596,260 596,240 V176 Q596,160 612,160 H660" fill="none" stroke={GRAPE} strokeWidth={1.8} strokeDasharray="7 4" />
        <Head x={74} y={58} a={Math.PI / 2} s={10} color={GRAPE} /><Head x={400} y={176} a={0} s={10} color={GRAPE} /><Head x={666} y={160} a={0} s={11} color={GRAPE} />
        <path d="M66,36 L82,48 L82,36 L66,48 Z" fill="var(--mantine-color-body)" stroke={GRAPE} strokeWidth={1.4} />
        <text x={66} y={22} fontSize={12} textAnchor="middle" fill={GRAPE}>nitrogen</text>
        <path d="M616,152 H668 M616,168 H668" stroke={TEXT} strokeWidth={1.4} />
        <circle cx={690} cy={160} r={22} fill="none" stroke={TEXT} strokeWidth={2} /><path d="M680,146 L712,160 L680,174" fill="none" stroke={TEXT} strokeWidth={1.4} />
        <text x={690} y={126} fontSize={12} textAnchor="middle" fill={TEXT}>vacuum pump</text>
        <path d="M712,160 H742" stroke={GRAPE} strokeWidth={1.8} strokeDasharray="7 4" /><Head x={752} y={160} a={0} s={11} color={GRAPE} />
        {label(96, ["ice in the vials", `${g(PRODUCT.P)} Pa`, `at ${deg(PRODUCT.T)} °C`], 1)}
        {label(236, ["chamber", `${CHAMBER} Pa`], 1)}
        {label(430, ["condenser", `${SOURCE.condenser} Pa`], 1)}
        {label(546, ["ice on the coils", `${g(COIL.P)} Pa`, `at ${deg(COIL.T)} °C`], 1)}
        <line x1={50} x2={84} y1={360} y2={360} stroke={VAPOUR_COLOR} strokeWidth={6} opacity={0.75} /><text x={92} y={364} fontSize={12} fill={TEXT}>water vapor</text>
        <line x1={190} x2={224} y1={360} y2={360} stroke={GRAPE} strokeWidth={1.8} strokeDasharray="7 4" /><text x={232} y={364} fontSize={12} fill={TEXT}>nitrogen and air</text>
        <line x1={350} x2={384} y1={360} y2={360} stroke={GAS_COLOR} strokeWidth={5} /><text x={392} y={364} fontSize={12} fill={TEXT}>heated shelf</text>
        <line x1={490} x2={524} y1={360} y2={360} stroke={COLD_COLOR} strokeWidth={4} /><text x={532} y={364} fontSize={12} fill={TEXT}>cold coil, with its ice</text>
      </svg>
    </Box>
  );
}

// ---- (b) the volumes, to scale ---------------------------------------------------------------------

export function VolumeFigure(): JSX.Element {
  const [ref, W] = useMeasuredWidth(620);
  const v = specificVolume(PRODUCT.T, CHAMBER), gas = pumpLoad().volume, a = Math.cbrt(v), b = Math.cbrt(gas), c = Math.cbrt(ICE_VOLUME);
  const wide = W >= 560, s = wide ? 9 : 5, base = 16 + a * s, H = base + 62;
  const x1 = 10, x2 = x1 + a * s + (wide ? 60 : 26), x3 = x2 + (wide ? 150 : 104), man = x1 + a * s + (wide ? 22 : 8);
  const cap = (x: number, lines: readonly string[], color: string): JSX.Element => (
    <g>{lines.map((l, i) => <text key={l} x={x} y={base + 18 + 15 * i} fontSize={wide ? 12 : 11} fontWeight={i === 1 ? 600 : 400} fill={i === 1 ? color : TEXT}>{l}</text>)}</g>);
  return (
    <Box ref={ref} data-figure="volumes">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" style={{ display: "block", maxWidth: "100%" }}
        aria-label="Three cubes at one scale: one kilogram of water as vapor in the chamber, the size of a building; the gas and vapor the pump takes in for that kilogram; and the same kilogram as ice, a cube of ten centimeters">
        <line x1={0} x2={W} y1={base} y2={base} stroke={INK} strokeWidth={1} />
        <rect x={x1} y={base - a * s} width={a * s} height={a * s} fill={VAPOUR_COLOR} opacity={0.25} stroke={VAPOUR_COLOR} strokeWidth={1.5} data-side={a} />
        <text x={x1 + a * s / 2} y={base - a * s / 2} fontSize={wide ? 13 : 11} textAnchor="middle" fill={TEXT}>side {g(a)} m</text>
        <g data-person=""><circle cx={man} cy={base - 1.55 * s} r={0.17 * s} fill={TEXT} /><line x1={man} x2={man} y1={base} y2={base - 1.4 * s} stroke={TEXT} strokeWidth={0.3 * s} /></g>
        <rect x={x2} y={base - b * s} width={b * s} height={b * s} fill={GRAPE} opacity={0.3} stroke={GRAPE} strokeWidth={1.5} data-side={b} />
        <text x={x2} y={base - b * s - 7} fontSize={wide ? 12 : 11} fill={TEXT}>side {g(b)} m</text>
        <rect x={x3} y={base - Math.max(c * s, 2.5)} width={Math.max(c * s, 2.5)} height={Math.max(c * s, 2.5)} fill={FEED_COLOR} data-side={c} />
        <text x={x3} y={base - 10} fontSize={wide ? 12 : 11} fill={TEXT}>side {g(c * 100)} cm</text>
        {cap(x1, wide ? ["1 kg of water as vapor", `${big(v)} m³`, "what a pump alone would swallow"] : ["1 kg as vapor", `${big(v)} m³`, "for a pump alone"], TEXT)}
        {cap(x2, ["gas to the pump", `${g(gas)} m³`, "per kg of water"], GRAPE)}
        {cap(x3, ["1 kg as ice", `${g(ICE_VOLUME * 1000)} L`, "on the coils"], FEED_COLOR)}
      </svg>
    </Box>
  );
}

// ---- (c) flow against the pressure of the condenser --------------------------------------------------

const PRESSURES = [CHAMBER, 2 * CHAMBER] as const;

export function FlowFigure(): JSX.Element {
  const [ref, W] = useMeasuredWidth(640), D = DUCT_KNOB.def;
  return (
    <Box ref={ref} data-figure="flow">
      <Frame W={W} H={310} xd={[0, 22]} yd={[0, 70]} nx={5} ny={4} xLabel="pressure of the condenser, Pa" yLabel="flow of vapor, kg/h"
        aria="Flow of vapor through the duct against the pressure of the condenser for two chamber pressures: from right to left it rises from zero at the chamber pressure and becomes constant when the vapor reaches the speed of sound">
        {(s) => PRESSURES.map((P, i) => {
          const c = [ORANGE, BLUE][i]!, pc = CRITICAL * P, top = maxFlow(P, D) * 3600;
          const pts = Array.from({ length: 81 }, (_, j) => { const p = P - (P - pc) * (1 - j / 80) ** 2; return [s.x(p), s.y(flowAt(p, P, D) * 3600)] as const; });
          return <g key={P} data-chamber={P}>
            <line x1={s.x(0)} x2={s.x(pc)} y1={s.y(top)} y2={s.y(top)} stroke={c} strokeWidth={3} />
            <path d={path(pts)} fill="none" stroke={c} strokeWidth={2} />
            <circle cx={s.x(pc)} cy={s.y(top)} r={4.5} fill={c} />
            <text {...HALO} x={s.x(0) + 8} y={s.y(top) - 9} fontSize={12} fill={c}>{W < 480 ? `chamber ${P} Pa` : `chamber at ${P} Pa: speed of sound below ${g(pc)} Pa`}</text>
          </g>;
        })}
      </Frame>
    </Box>
  );
}

// ---- the drying area against the duct -----------------------------------------------------------------

export const AREA_PRESSURES = [CHAMBER / 2, CHAMBER, 2 * CHAMBER] as const;

export function AreaFigure({ D }: { D: number }): JSX.Element {
  const [ref, W] = useMeasuredWidth(640), colors = [GREEN, ORANGE, BLUE], Dmax = DUCT_KNOB.max;
  return (
    <Box ref={ref} data-figure="area">
      <Frame W={W} H={320} xd={[0, 1.4]} yd={[0, 180]} nx={7} ny={9} xLabel="diameter of the duct, m" yLabel="drying area served, m²"
        aria="Largest drying area served by a choked duct against its diameter for three chamber pressures: three parabolas, with the chosen diameter marked and the area of a published industrial dryer as a dashed line">
        {(s) => <>
          <line x1={s.x(0)} x2={s.x(1.4)} y1={s.y(SOURCE.area)} y2={s.y(SOURCE.area)} stroke={INK} strokeDasharray="6 4" />
          <text {...HALO} x={s.x(0) + 8} y={s.y(SOURCE.area) - 6} fontSize={12} fill={INK}>{W < 480 ? `${SOURCE.area} m²` : `industrial dryer of ${SOURCE.area} m²`}</text>
          <line x1={s.x(D)} x2={s.x(D)} y1={s.y(0)} y2={s.y(180)} stroke={TEXT} strokeWidth={1} strokeDasharray="3 3" />
          {AREA_PRESSURES.map((P, i) => <g key={P} data-pressure={P}>
            <path d={path(Array.from({ length: 61 }, (_, j) => { const d = Dmax * j / 60; return [s.x(d), s.y(areaServed(maxFlow(P, d)))] as const; }))} fill="none" stroke={colors[i]} strokeWidth={2.2} />
            <circle cx={s.x(D)} cy={s.y(areaServed(maxFlow(P, D)))} r={5} fill={colors[i]} data-now={areaServed(maxFlow(P, D))} />
            <text {...HALO} x={s.x(Dmax) + 6} y={s.y(areaServed(maxFlow(P, Dmax))) + 4} fontSize={12} fill={colors[i]}>{P} Pa</text>
          </g>)}
        </>}
      </Frame>
    </Box>
  );
}

// ---- (d) the layer of gas at the ice --------------------------------------------------------------------

/** Mole share of gas outside the layer in the drawing and in its example. */
export const LAYER_SHARE = 0.2;

export function LayerFigure(): JSX.Element {
  const [ref, W] = useMeasuredWidth(760), two = W >= 600, w = two ? Math.floor((W - 12) / 2) : W, l = layer(LAYER_SHARE), P = SOURCE.condenser;
  // x runs from the ice (0) through the layer (to 1) into the stream (1.6); the exponential is the profile of the stagnant layer.
  const gas = Array.from({ length: 41 }, (_, i) => { const x = i / 40; return [x, l.atIce * Math.exp(-l.log * x)] as const; });
  const ice = (s: Scales): JSX.Element => <g><rect x={s.x(-0.24)} y={s.y(5)} width={s.x(0) - s.x(-0.24)} height={s.y(0) - s.y(5)} fill={FEED_COLOR} opacity={0.3} /><text {...HALO} x={s.x(-0.12)} y={s.y(2.6)} fontSize={12} textAnchor="middle" fill={TEXT}>ice</text></g>;
  return (
    <Box ref={ref} data-figure="layer" style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
      <Frame W={w} H={260} xd={[-0.24, 1.6]} yd={[0, 5]} nx={0} xLabel="distance from the ice on a coil" yLabel="pressure, Pa" title="Vapor alone"
        aria="Vapor alone: its pressure is the total pressure up to the ice">
        {(s) => <>{ice(s)}
          <line x1={s.x(0)} x2={s.x(1.6)} y1={s.y(P)} y2={s.y(P)} stroke={VAPOUR_COLOR} strokeWidth={3.5} />
          <text {...HALO} x={s.x(0.8)} y={s.y(P) - 9} fontSize={12} textAnchor="middle" fill={TEXT}>vapor, the whole pressure</text>
          <circle cx={s.x(0)} cy={s.y(COIL.P)} r={4.5} fill={COLD_COLOR} /><text {...HALO} x={s.x(0) + 10} y={s.y(COIL.P) + 4} fontSize={12} fill={COLD_COLOR}>vapor pressure of this ice</text>
        </>}
      </Frame>
      <Frame W={w} H={260} xd={[-0.24, 1.6]} yd={[0, 5]} nx={0} xLabel="distance from the ice on a coil" yLabel="pressure, Pa" title={`With ${100 * LAYER_SHARE} % of gas in the stream`}
        aria="With gas: the total pressure is uniform, the partial pressure of the gas rises toward the ice and that of the vapor falls to the vapor pressure of the ice">
        {(s) => <>{ice(s)}
          <line x1={s.x(0)} x2={s.x(1.6)} y1={s.y(P)} y2={s.y(P)} stroke={TEXT} strokeWidth={1.4} strokeDasharray="6 4" />
          <text {...HALO} x={s.x(0.8)} y={s.y(P) - 9} fontSize={12} textAnchor="middle" fill={TEXT}>total</text>
          <line x1={s.x(1)} x2={s.x(1)} y1={s.y(0)} y2={s.y(P)} stroke={GRID} strokeWidth={1.4} strokeDasharray="3 3" />
          <path d={path([...gas.map(([x, p]) => [s.x(x), s.y(P - p)] as const), [s.x(1.6), s.y(P - l.bulk)] as const])} fill="none" stroke={VAPOUR_COLOR} strokeWidth={3.5} />
          <path d={path([...gas.map(([x, p]) => [s.x(x), s.y(p)] as const), [s.x(1.6), s.y(l.bulk)] as const])} fill="none" stroke={GRAPE} strokeWidth={2.4} />
          <circle cx={s.x(0)} cy={s.y(COIL.P)} r={4.5} fill={COLD_COLOR} />
          <text {...HALO} x={s.x(1.3)} y={s.y(P - l.bulk) + 20} fontSize={12} textAnchor="middle" fill={TEXT}>vapor</text>
          <text {...HALO} x={s.x(1.3)} y={s.y(l.bulk) - 9} fontSize={12} textAnchor="middle" fill={GRAPE}>gas</text>
          <text {...HALO} x={s.x(0.5)} y={s.y(0) - 7} fontSize={12} textAnchor="middle" fill={INK}>layer</text>
        </>}
      </Frame>
    </Box>
  );
}

// ---- (e) the pressure rise test ----------------------------------------------------------------------------

export function RiseFigure(): JSX.Element {
  const [ref, W] = useMeasuredWidth(640), P0 = CHAMBER, Pi = PRODUCT.P;
  const t = Array.from({ length: 61 }, (_, i) => i / 60);
  return (
    <Box ref={ref} data-figure="rise">
      <Frame W={W} H={290} xd={[-0.25, 1.05]} yd={[0, 30]} nx={0} ny={6} xLabel="time" yLabel="pressure of the chamber, Pa"
        aria="Pressure of the chamber against time after the valve is shut: with ice left it rises fast and levels off at the vapor pressure of the ice; with the ice gone a leak makes it rise slowly along a straight line">
        {(s) => <>
          <line x1={s.x(-0.25)} x2={s.x(1.05)} y1={s.y(Pi)} y2={s.y(Pi)} stroke={COLD_COLOR} strokeWidth={1.4} strokeDasharray="6 4" />
          <text {...HALO} x={s.x(0) + 8} y={s.y(Pi) - 7} fontSize={12} fill={COLD_COLOR}>{W < 480 ? "ice of the product" : `vapor pressure of the ice in the product, ${g(Pi)} Pa`}</text>
          <line x1={s.x(0)} x2={s.x(0)} y1={s.y(0)} y2={s.y(30)} stroke={INK} strokeWidth={1} strokeDasharray="3 3" />
          <text {...HALO} x={s.x(0) + 8} y={s.y(0) - 9} fontSize={12} fill={INK}>valve shut</text>
          <line x1={s.x(-0.25)} x2={s.x(0)} y1={s.y(P0)} y2={s.y(P0)} stroke={TEXT} strokeWidth={2.4} />
          <path d={path(t.map((x) => [s.x(x), s.y(Pi - (Pi - P0) * Math.exp(-5 * x))] as const))} fill="none" stroke={ORANGE} strokeWidth={2.4} />
          <line x1={s.x(0)} x2={s.x(1)} y1={s.y(P0)} y2={s.y(P0 + 1.5)} stroke={GRAPE} strokeWidth={2.4} />
          <text {...HALO} x={s.x(0.4)} y={s.y(18.4)} fontSize={12} fill={ORANGE}>ice left in the product</text>
          <text {...HALO} x={s.x(0.4)} y={s.y(7.2)} fontSize={12} fill={GRAPE}>ice gone, a leak alone</text>
        </>}
      </Frame>
    </Box>
  );
}
