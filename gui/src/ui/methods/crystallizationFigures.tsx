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
  crystallizationFigures -- the drawings of the chapter `crystallization`: the
  stirred crystallizer, the three ways to supersaturate, the straight line of
  ln n, the four weighted distributions and the moments of a batch in time.
  Every number drawn comes through crystallizationFacts.ts.
\*---------------------------------------------------------------------------*/

import { Box } from "@mantine/core";

import { niceTicks } from "./axisTicks.js";
import { useMeasuredWidth } from "./recordedCharts.js";
import {
  ANTISOLVENT_ROWS, NACL_CURVE, SUCROSE_CURVE, UM, batchRows, celsius, classes, feedLoad, g, golden, goldenSource, lineOf, loadOfRow, meanSizes, momentsOf, num, type VolumeRow, VOLUME_ROWS,
} from "./crystallizationFacts.js";

const GRID = "var(--mantine-color-default-border)", INK = "var(--mantine-color-dimmed)", TEXT = "var(--mantine-color-text)";
const BLUE = "var(--mantine-color-blue-6)", ORANGE = "var(--mantine-color-orange-7)", GREEN = "var(--mantine-color-teal-7)", GRAPE = "var(--mantine-color-grape-6)";
const ORDER_COLORS = [GRAPE, BLUE, GREEN, ORANGE] as const;
const path = (p: readonly (readonly [number, number])[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");

function Arrow({ from, to, color, id, dash }: { from: [number, number]; to: [number, number]; color: string; id: string; dash?: string }): JSX.Element {
  const a = Math.atan2(to[1] - from[1], to[0] - from[0]), tip = (d: number): string => `${to[0] - 9 * Math.cos(a + d)},${to[1] - 9 * Math.sin(a + d)}`;
  return (
    <g data-arrow={id}>
      <line x1={from[0]} y1={from[1]} x2={to[0] - 6 * Math.cos(a)} y2={to[1] - 6 * Math.sin(a)} stroke={color} strokeWidth={2} strokeDasharray={dash} />
      <polygon points={`${to[0]},${to[1]} ${tip(0.4)} ${tip(-0.4)}`} fill={color} />
    </g>
  );
}

/** A frame with ticks at 1, 2 or 5 steps; children draw with the two scales. */
interface Scales { x: (v: number) => number; y: (v: number) => number; W: number; H: number }
function Frame({ W, H, xd, yd, xLabel, yLabel, title, aria, nx = 5, ny = 5, left = 46, children }: {
  W: number; H: number; xd: [number, number]; yd: [number, number]; xLabel: string; yLabel: string; title?: string; aria: string; nx?: number; ny?: number; left?: number;
  children: (s: Scales) => React.ReactNode;
}): JSX.Element {
  const T = title ? 24 : 10, B = 40, R = 16;
  const x = (v: number): number => left + (W - left - R) * (v - xd[0]) / (xd[1] - xd[0]);
  const y = (v: number): number => H - B - (H - B - T) * (v - yd[0]) / (yd[1] - yd[0]);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={aria} style={{ display: "block", maxWidth: "100%" }}>
      {title && <text x={left} y={14} fontSize={12} fontWeight={600} fill={TEXT}>{title}</text>}
      {niceTicks(xd[0], xd[1], nx).map((v) => <g key={`x${v}`}><line x1={x(v)} x2={x(v)} y1={T} y2={H - B} stroke={GRID} strokeWidth={0.6} />
        <text x={x(v)} y={H - B + 14} fontSize={11} textAnchor="middle" fill={INK}>{g(v)}</text></g>)}
      {niceTicks(yd[0], yd[1], ny).map((v) => <g key={`y${v}`}><line x1={left} x2={W - R} y1={y(v)} y2={y(v)} stroke={GRID} strokeWidth={0.6} />
        <text x={left - 5} y={y(v) + 4} fontSize={11} textAnchor="end" fill={INK}>{g(v)}</text></g>)}
      <rect x={left} y={T} width={W - left - R} height={H - B - T} fill="none" stroke={GRID} />
      <text x={(left + W - R) / 2} y={H - 7} fontSize={11.5} textAnchor="middle" fill={INK}>{xLabel}</text>
      <text transform={`translate(11 ${(T + H - B) / 2}) rotate(-90)`} fontSize={11.5} textAnchor="middle" fill={INK}>{yLabel}</text>
      {children({ x, y, W, H })}
    </svg>
  );
}

// ---- (a) the vessel ----------------------------------------------------------------------------

export function VesselFigure(): JSX.Element {
  const dots: [number, number, number][] = [[246, 160, 3], [270, 190, 5], [300, 150, 2.5], [290, 214, 6], [336, 146, 4], [372, 158, 2.5], [386, 196, 5.5], [352, 218, 3], [262, 222, 2.5], [390, 224, 4], [312, 226, 3.5], [350, 178, 2.5], [276, 132, 2.5], [380, 128, 3]];
  const v = (k: string): number => golden("msmpr", k);
  return (
    <Box style={{ overflowX: "auto" }} data-figure="vessel">
      <svg viewBox="0 0 640 300" width="100%" style={{ display: "block", minWidth: 560, maxWidth: 640 }} role="img"
        aria-label="Stirred continuous crystallizer: a hot clear feed enters, a jacket removes heat, and the magma of crystals and mother liquor is withdrawn with the composition of the vessel">
        <path d="M212,66 V228 Q212,262 246,262 H394 Q428,262 428,228 V66" fill="none" stroke={BLUE} strokeWidth={1.5} />
        <path d="M226,56 V222 Q226,248 252,248 H388 Q414,248 414,222 V56" fill="none" stroke={TEXT} strokeWidth={2} />
        <path d="M227,108 V222 Q227,247 252,247 H388 Q413,247 413,222 V108 Z" fill="var(--mantine-color-blue-6)" opacity={0.12} />
        <line x1={227} x2={413} y1={108} y2={108} stroke={BLUE} strokeWidth={1} />
        {dots.map(([x, y, r]) => <rect key={`${x}${y}`} x={x - r} y={y - r} width={2 * r} height={2 * r} fill={ORANGE} transform={`rotate(20 ${x} ${y})`} />)}
        <rect x={310} y={18} width={20} height={18} fill="none" stroke={TEXT} strokeWidth={1.5} />
        <line x1={320} x2={320} y1={36} y2={200} stroke={TEXT} strokeWidth={2.5} />
        <path d="M292,194 L320,200 L348,194 M292,206 L320,200 L348,206" stroke={TEXT} strokeWidth={2.5} fill="none" />
        <text x={338} y={31} fontSize={12} fill={INK}>stirrer</text>
        <Arrow id="feed" from={[96, 84]} to={[262, 84]} color={TEXT} />
        <text x={8} y={60} fontSize={12} fontWeight={600} fill={TEXT}>feed, clear solution</text>
        <text x={8} y={76} fontSize={12} fill={INK}>{g(feedLoad("sugar").load)} kg/kg</text>
        <Arrow id="magma" from={[414, 236]} to={[492, 236]} color={TEXT} />
        <text x={498} y={226} fontSize={12} fontWeight={600} fill={TEXT}>magma</text>
        <text x={498} y={242} fontSize={12} fill={INK}>crystals and</text>
        <text x={498} y={257} fontSize={12} fill={INK}>mother liquor</text>
        <Arrow id="coolant-in" from={[150, 246]} to={[216, 246]} color={BLUE} />
        <text x={62} y={250} fontSize={12} fill={BLUE}>coolant in</text>
        <Arrow id="coolant-out" from={[428, 92]} to={[492, 92]} color={BLUE} />
        <text x={498} y={96} fontSize={12} fill={BLUE}>coolant out</text>
        <text x={498} y={132} fontSize={12} fontWeight={600} fill={TEXT}>in the vessel</text>
        <text x={498} y={149} fontSize={12} fill={INK}>{g(celsius(v("T_op")))} °C, S = {g(v("supersaturation"))}</text>
        <text x={498} y={165} fontSize={12} fill={INK}>V = {g(v("V_magma"))} m³</text>
        <text x={498} y={181} fontSize={12} fill={INK}>τ = {g(v("residenceTime") / 60)} min</text>
        <text x={498} y={197} fontSize={12} fill={INK}>M<tspan fontSize={9} dy={3}>T</tspan><tspan dy={-3}> = {g(v("magmaDensity"))} kg/m³</tspan></text>
        <text x={320} y={284} fontSize={12} fill={INK} textAnchor="middle">suspension of volume V, the same in every point</text>
      </svg>
    </Box>
  );
}

// ---- (b) solubility and the three paths -----------------------------------------------------------

export function SolubilityFigure(): JSX.Element {
  const [ref, W] = useMeasuredWidth(900);
  const cols = W >= 720 ? 3 : 1, w = cols === 3 ? Math.floor((W - 20) / 3) : Math.min(W, 420), H = 270;
  const sug = feedLoad("sugar"), T0 = 80, T1 = celsius(golden("sugar", "T_op")), cs = golden("sugar", "c_sat");
  const salt = feedLoad("nacl"), Ts = celsius(golden("nacl", "T_op")), cn = golden("nacl", "c_sat");
  const first = ANTISOLVENT_ROWS[0]!, last = ANTISOLVENT_ROWS.find((r) => r.ethanol_kmolh === 60)!;
  const pts = (s: Scales, c: readonly { t: number; c: number }[]): string => path(c.map((r) => [s.x(r.t), s.y(r.c)] as const));
  return (
    <Box ref={ref} data-figure="solubility" style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
      <Frame W={w} H={H} xd={[0, 90]} yd={[0, 5]} nx={4} xLabel="temperature, °C" yLabel="solute, kg/kg solvent" title="Cooling: sucrose in water"
        aria="Solubility of sucrose against temperature with the path of cooling: along constant concentration into the supersaturated region, then down to the curve">
        {(s) => <>
          <path d={pts(s, SUCROSE_CURVE)} fill="none" stroke={BLUE} strokeWidth={2.2} />
          <text x={s.x(56)} y={s.y(2.1)} fontSize={11} fill={BLUE}>solubility</text>
          <circle cx={s.x(T0)} cy={s.y(sug.load)} r={4} fill={TEXT} /><text x={s.x(T0)} y={s.y(sug.load) + 18} fontSize={11} textAnchor="middle" fill={TEXT}>feed</text>
          <Arrow id="cool" from={[s.x(T0) - 5, s.y(sug.load)]} to={[s.x(T1), s.y(sug.load)]} color={ORANGE} />
          <text x={s.x(48)} y={s.y(sug.load) - 8} fontSize={11} textAnchor="middle" fill={ORANGE}>cooling</text>
          <Arrow id="crystals" from={[s.x(T1), s.y(sug.load)]} to={[s.x(T1), s.y(cs)]} color={GREEN} />
          <text x={s.x(T1) - 5} y={s.y((sug.load + cs) / 2) + 4} fontSize={11} textAnchor="end" fill={GREEN}>crystals</text>
        </>}
      </Frame>
      <Frame W={w} H={H} xd={[0, 90]} yd={[0, 0.5]} nx={4} xLabel="temperature, °C" yLabel="solute, kg/kg solvent" title="Evaporation: salt in water"
        aria="Solubility of sodium chloride against temperature, nearly flat, with the path of evaporation: up at constant temperature, then down to the curve">
        {(s) => <>
          <path d={pts(s, NACL_CURVE)} fill="none" stroke={BLUE} strokeWidth={2.2} />
          <text x={s.x(56)} y={s.y(0.32)} fontSize={11} fill={BLUE}>solubility</text>
          <circle cx={s.x(Ts)} cy={s.y(cn)} r={4} fill={TEXT} /><text x={s.x(Ts)} y={s.y(cn) + 18} fontSize={11} textAnchor="middle" fill={TEXT}>saturated brine</text>
          <Arrow id="evaporate" from={[s.x(Ts), s.y(cn) - 5]} to={[s.x(Ts), s.y(salt.load)]} color={ORANGE} />
          <text x={s.x(Ts)} y={s.y(salt.load) - 7} fontSize={11} textAnchor="middle" fill={ORANGE}>water removed</text>
          <Arrow id="crystals" from={[s.x(Ts) + 12, s.y(salt.load)]} to={[s.x(Ts) + 12, s.y(cn)]} color={GREEN} />
          <text x={s.x(Ts) + 19} y={s.y((cn + salt.load) / 2) + 4} fontSize={11} fill={GREEN}>crystals</text>
        </>}
      </Frame>
      <Frame W={w} H={H} xd={[0, 0.6]} yd={[0, 0.5]} nx={6} xLabel="mole fraction of ethanol in the solvent" yLabel="solute, kg/kg solvent" title={`Antisolvent: salt, ${g(celsius(golden("antisolvent", "T_op")))} °C`}
        aria="Solubility of sodium chloride against the mole fraction of ethanol in the solvent, falling steeply, with the path of an antisolvent addition: dilution along a falling line, then down to the curve">
        {(s) => <>
          <path d={path(ANTISOLVENT_ROWS.map((r) => [s.x(r.antisolvent_xfrac), s.y(r.c_sat)] as const))} fill="none" stroke={BLUE} strokeWidth={2.2} />
          <text x={s.x(0.1)} y={s.y(0.13)} fontSize={11} fill={BLUE} textAnchor="middle">solubility</text>
          <circle cx={s.x(0)} cy={s.y(loadOfRow(first))} r={4} fill={TEXT} /><text x={s.x(0) + 8} y={s.y(loadOfRow(first)) - 8} fontSize={11} fill={TEXT}>saturated brine</text>
          <path d={path(ANTISOLVENT_ROWS.filter((r) => r.ethanol_kmolh <= 60).map((r) => [s.x(r.antisolvent_xfrac), s.y(loadOfRow(r))] as const))} fill="none" stroke={ORANGE} strokeWidth={2} />
          <text x={s.x(0.22)} y={s.y(0.285)} fontSize={11} fill={ORANGE}>ethanol added</text>
          <Arrow id="crystals" from={[s.x(last.antisolvent_xfrac), s.y(loadOfRow(last))]} to={[s.x(last.antisolvent_xfrac), s.y(last.c_sat)]} color={GREEN} />
          <text x={s.x(last.antisolvent_xfrac) + 6} y={s.y((loadOfRow(last) + last.c_sat) / 2) + 4} fontSize={11} fill={GREEN}>crystals</text>
        </>}
      </Frame>
    </Box>
  );
}

// ---- (c) ln n against L ---------------------------------------------------------------------------

/** The two published classes the slope is read between. */
export const LINE_POINTS: readonly [number, number] = [5, 17];

export function LineFigure(): JSX.Element {
  const [ref, W] = useMeasuredWidth(640);
  const d = classes("msmpr"), [i, k] = LINE_POINTS, a = d[i]!, b = d[k]!, line = lineOf(d, i, k);
  const lo = Math.floor(Math.log(d[d.length - 1]!.n)) - 1, hi = Math.ceil(Math.log(line.n0)) + 1;
  return (
    <Box ref={ref} data-figure="line">
      <Frame W={W} H={330} xd={[0, 600]} yd={[lo, hi]} nx={6} xLabel="crystal size L, µm" yLabel="ln n, with n in 1/m⁴"
        aria="Natural logarithm of the population density against crystal size: the published classes lie on a straight line whose intercept is ln n0 and whose slope is minus one over G tau">
        {(s) => {
          const X = (L: number): number => s.x(L * UM), Y = (n: number): number => s.y(Math.log(n));
          return <>
            <line x1={s.x(0)} y1={Y(line.n0)} x2={X(d[d.length - 1]!.L)} y2={Y(d[d.length - 1]!.n)} stroke={BLUE} strokeWidth={1.6} />
            {d.map((c) => <circle key={c.L} cx={X(c.L)} cy={Y(c.n)} r={3} fill={BLUE} />)}
            <path d={path([[X(a.L), Y(a.n)], [X(b.L), Y(a.n)], [X(b.L), Y(b.n)]])} fill="none" stroke={ORANGE} strokeWidth={1.5} />
            <text x={(X(a.L) + X(b.L)) / 2} y={Y(a.n) - 7} fontSize={12} fill={ORANGE} textAnchor="middle">ΔL = {g((b.L - a.L) * UM)} µm</text>
            <text x={X(b.L) + 8} y={(Y(a.n) + Y(b.n)) / 2 - 12} fontSize={12} fill={ORANGE}>Δ ln n = −{g(Math.log(a.n / b.n))}</text>
            <text x={X(b.L) + 8} y={(Y(a.n) + Y(b.n)) / 2 + 5} fontSize={12} fill={ORANGE}>slope −1/(Gτ)</text>
            <text x={X(b.L) + 8} y={(Y(a.n) + Y(b.n)) / 2 + 22} fontSize={12} fill={ORANGE}>Gτ = {g(line.scale * UM)} µm</text>
            <circle cx={s.x(0)} cy={Y(line.n0)} r={5} fill="none" stroke={GREEN} strokeWidth={2} />
            <text x={s.x(0) + 14} y={Y(line.n0) - 4} fontSize={12} fill={GREEN}>intercept ln n₀ = {g(Math.log(line.n0))}</text>
          </>;
        }}
      </Frame>
    </Box>
  );
}

// ---- (d) the four weighted distributions ------------------------------------------------------------

const STRIP = [
  { what: "number", y: "n", unit: "crystals per m³" }, { what: "length", y: "L n", unit: "m per m³" },
  { what: "surface", y: "L² n", unit: "m² per m³, × kₐ" }, { what: "volume, mass", y: "L³ n", unit: "m³ per m³, × kᵥ" },
] as const;

export function MomentsFigure(): JSX.Element {
  const [ref, W] = useMeasuredWidth(720);
  const d = classes("msmpr"), m = momentsOf(goldenSource("msmpr")), size = meanSizes(m), xMax = 600;
  const left = 74, right = W >= 560 ? 172 : 12, h = 74, gap = right > 100 ? 14 : 34, top = right > 100 ? 26 : 56, H = top + 4 * (h + gap) + 34;
  const x = (L: number): number => left + (W - left - right) * L * UM / xMax;
  const n0 = golden("msmpr", "n0");
  return (
    <Box ref={ref} data-figure="moments">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" style={{ display: "block", maxWidth: "100%" }}
        aria-label="Four curves on one size axis: the population density and the same multiplied by the size, its square and its cube; the area under each is a moment, and the weight moves to larger crystals from the first to the last">
        {niceTicks(0, xMax, 6).map((v) => <g key={v}><line x1={x(v / UM)} x2={x(v / UM)} y1={top} y2={H - 38} stroke={GRID} strokeWidth={0.6} />
          <text x={x(v / UM)} y={H - 22} fontSize={11} fill={INK} textAnchor="middle">{v}</text></g>)}
        <text x={(left + W - right) / 2} y={H - 5} fontSize={11.5} fill={INK} textAnchor="middle">crystal size L, µm</text>
        {STRIP.map((st, j) => {
          const y0 = top + j * (h + gap) + h;
          const pts: { L: number; n: number }[] = [{ L: 0, n: j === 0 ? n0 : 0 }, ...d];
          const f = pts.map((p) => (j === 0 ? p.n : p.L ** j * p.n)), max = Math.max(...f);
          const curve = pts.map((p, i) => [x(p.L), y0 - h * f[i]! / max] as const);
          const color = ORDER_COLORS[j]!, lx = W - right + 10, end = curve[curve.length - 1]![0];
          return (
            <g key={st.what} data-strip={j}>
              <path d={`${path(curve)}L${end},${y0}L${x(0)},${y0}Z`} fill={color} opacity={0.22} />
              <path d={path(curve)} fill="none" stroke={color} strokeWidth={2} />
              <line x1={left} x2={W - right} y1={y0} y2={y0} stroke={INK} strokeWidth={0.8} />
              <text x={left - 8} y={y0 - h / 2 + 4} fontSize={13} fill={color} textAnchor="end" fontWeight={600}>{st.y}</text>
              {right > 100 ? <>
                <text x={lx} y={y0 - h / 2 - 8} fontSize={12} fill={color} fontWeight={600}>area m{"₀₁₂₃"[j]}: {st.what}</text>
                <text x={lx} y={y0 - h / 2 + 8} fontSize={12} fill={TEXT}>{num(m[j]!)}</text>
                <text x={lx} y={y0 - h / 2 + 23} fontSize={11} fill={INK}>{st.unit}</text>
              </> : <text x={left} y={y0 - h - 6} fontSize={11} fill={color}>area m{"₀₁₂₃"[j]}, {st.what}: {num(m[j]!)}</text>}
            </g>
          );
        })}
        {([["L₁,₀", size.L10, "number mean"], ["L₄,₃", size.L43, "mass mean"]] as const).map(([s, v, w], i) => (
          <g key={s} data-mean={s}>{(right > 100 ? [[top - 6, H - 38]] : [0, 1, 2, 3].map((j) => [top + j * (h + gap), top + j * (h + gap) + h])).map(([a, b]) => <line key={a} x1={x(v)} x2={x(v)} y1={a} y2={b} stroke={TEXT} strokeDasharray="5 4" strokeWidth={1.2} />)}
            <text x={x(v)} y={top - 11 - (right > 100 ? 0 : 14 * (2 - i))} fontSize={11.5} fill={TEXT} textAnchor="middle">{s}, {w}</text></g>))}
      </svg>
    </Box>
  );
}

// ---- the moments of a batch in time --------------------------------------------------------------------

export function BatchFigure(): JSX.Element {
  const [ref, W] = useMeasuredWidth(640);
  const rows = batchRows();
  const names = ["m₀ number", "m₁ length", "m₂ surface", "m₃ volume"];
  return (
    <Box ref={ref} data-figure="batch">
      <Frame W={W} H={300} xd={[0, 3]} yd={[0, 1.05]} nx={6} xLabel="time, h" yLabel="moment, as a share of its last value"
        aria="The four moments of a batch crystallizer against time, each divided by its last value: the number rises first, then the length, the surface and last the volume">
        {(s) => <>
          {[0, 1, 2, 3].map((j) => <path key={j} d={path(rows.map((r) => [s.x(r.hours), s.y(r.share[j]!)] as const))} fill="none" stroke={ORDER_COLORS[j]} strokeWidth={2.2} />)}
          <g data-legend="">{names.map((n, j) => <g key={n}><line x1={s.W - 128} x2={s.W - 104} y1={s.H - 116 + 18 * j} y2={s.H - 116 + 18 * j} stroke={ORDER_COLORS[j]} strokeWidth={2.4} />
            <text x={s.W - 98} y={s.H - 112 + 18 * j} fontSize={12} fill={TEXT}>{n}</text></g>)}</g>
        </>}
      </Frame>
    </Box>
  );
}

// ---- two growth laws ---------------------------------------------------------------------------------------

export function GrowthLawFigure(): JSX.Element {
  const [ref, W] = useMeasuredWidth(640);
  const a = classes("fvm"), b = classes("sizeDependent");
  const l10 = (v: number): number => Math.log10(v);
  return (
    <Box ref={ref} data-figure="growth-law">
      <Frame W={W} H={300} xd={[0, 1000]} yd={[8, 16]} nx={5} ny={4} xLabel="crystal size L, µm" yLabel="log₁₀ n, with n in 1/m⁴"
        aria="Logarithm of the population density against size for a constant growth rate, a straight line, and for a growth rate that increases with size, a curve that bends above it">
        {(s) => <>
          {([[a, BLUE], [b, ORANGE]] as const).map(([d, c]) => <path key={c} d={path(d.map((p) => [s.x(p.L * UM), s.y(l10(p.n))] as const))} fill="none" stroke={c} strokeWidth={2.2} />)}
          <text x={s.x(560)} y={s.y(13.6)} fontSize={12} fill={ORANGE}>{W < 480 ? "G rises with L" : "G rises with L: the curve bends up"}</text>
          <text x={s.x(590)} y={s.y(9.6)} fontSize={12} fill={BLUE} textAnchor="end">{W < 480 ? "same G" : "same G for every size: straight line"}</text>
        </>}
      </Frame>
    </Box>
  );
}

// ---- residence time ------------------------------------------------------------------------------------------

/** Mass mean size and yield against the residence time: the recorded volumes, and the live run of the control. */
export function LeverFigure({ now }: { now: { hours: number; L43: number; yield: number } | null }): JSX.Element {
  const [ref, W] = useMeasuredWidth(900);
  const w = W >= 620 ? Math.floor((W - 10) / 2) : W, eq = 100 * golden("sugar", "yield");
  const panel = (id: string, color: string, yd: [number, number], yLabel: string, f: (r: VolumeRow) => number, live: number | null, aria: string): JSX.Element => (
    <Box data-chart={id}>
      <Frame W={w} H={270} xd={[0, 4.5]} yd={yd} nx={4} xLabel="residence time τ, h" yLabel={yLabel} aria={aria}>
        {(s) => <>
          {id === "yield" && <><line x1={s.x(0)} x2={s.x(4.5)} y1={s.y(eq)} y2={s.y(eq)} stroke={INK} strokeDasharray="5 4" />
            <text x={s.x(0.1)} y={s.y(eq) - 6} fontSize={11.5} fill={INK}>equilibrium</text></>}
          <path d={path(VOLUME_ROWS.map((r) => [s.x(r.residenceTime / 3600), s.y(f(r))] as const))} fill="none" stroke={color} strokeWidth={2} />
          {VOLUME_ROWS.map((r) => <circle key={r.V_magma} cx={s.x(r.residenceTime / 3600)} cy={s.y(f(r))} r={3.2} fill={color} />)}
          {now && live !== null && <g data-now=""><circle cx={s.x(now.hours)} cy={s.y(live)} r={6} fill="none" stroke={TEXT} strokeWidth={2} />
            <text x={s.x(now.hours) + 6} y={s.y(live) + 20} fontSize={11.5} fill={TEXT}>this vessel</text></g>}
        </>}
      </Frame>
    </Box>
  );
  return (
    <Box ref={ref} data-figure="lever" style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
      {panel("size", ORANGE, [0, 450], "mass mean size L₄,₃, µm", (r) => r.L_meanMass * UM, now ? now.L43 * UM : null, "Mass mean size against residence time: it rises steeply at short times and slowly after")}
      {panel("yield", GREEN, [0, 45], "yield, %", (r) => 100 * r.yield, now ? 100 * now.yield : null, "Yield against residence time, approaching the yield of equilibrium")}
    </Box>
  );
}
