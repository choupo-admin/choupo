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
  excessPropertiesFigures -- the drawings of the chapter `excess-properties`
  (BACKLOG C1050, part 1), plain SVG on the shared marks.  Every curve, bar and
  slope is a quantity of excessPropertiesFacts.ts; the last one is a map.
\*---------------------------------------------------------------------------*/

import {
  AT_50, BY_X, COOL, CP_E, CP_E_MEASURED, CURVE, G_IDEAL, G_MIX, HEATS, STATE, S_E, T_SE, T_ZERO, WARM, f, signed, tangent, tsE, type Row,
} from "./excessPropertiesFacts.js";
import { Axes, COLD, DIM, Frame, HEAT, INK, Key, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start", bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={11} fill={fill} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;
/** A smooth path through points whose slopes are known: each Bezier piece takes the slope at its two ends. */
const smooth = (p: readonly { x: number; y: number; slope: number }[], X: (v: number) => number, Y: (v: number) => number): string => p.map((b, i) => {
  if (i === 0) return `M${X(b.x).toFixed(1)},${Y(b.y).toFixed(1)}`;
  const a = p[i - 1]!, d = (b.x - a.x) / 3;
  return `C${[X(a.x + d), Y(a.y + a.slope * d), X(b.x - d), Y(b.y - b.slope * d), X(b.x), Y(b.y)].map((v) => v.toFixed(1)).join(",")}`;
}).join("");
/** gE at equal moles and any temperature of the recorded curve, by the straight line between rows. */
const onCurve = (t: number): number => {
  const i = Math.max(1, CURVE.findIndex((r) => r.T >= t)), a = CURVE[i - 1]!, b = CURVE[i]!;
  return a.gE + (b.gE - a.gE) * (t - a.T) / (b.T - a.T);
};

// ---- 1. three parts of a Gibbs energy -----------------------------------------------------------------------

export function PartsFigure(): JSX.Element {
  const Y = scale(-2000, 200, 252, 26), bar = (x: number, a: number, b: number, c: string): JSX.Element =>
    <rect x={x} y={Math.min(Y(a), Y(b))} width={70} height={Math.abs(Y(a) - Y(b))} fill={c} />;
  return (
    <Frame id="three-parts" caption="Gibbs energy of one mole of the mixture, counted from the two liquids apart (the zero line).  Mixing at random lowers it; the excess part gives a good third of that back.  The mixture still stands below the zero line, so the two liquids mix.">
      <svg viewBox="0 0 400 290" style={wide(520)} role="img" aria-label="Three bars: ideal mixing goes down from zero, the excess part comes back up, and the mixture is their sum">
        <Axes x0={48} x1={392} y0={252} y1={26} X={(v) => v} Y={Y} xt={[]} yt={[-2000, -1500, -1000, -500, 0]} yname="Gibbs energy of mixing, J/mol" />
        {bar(74, 0, G_IDEAL, COLD)}{bar(184, G_IDEAL, G_MIX, WORK)}{bar(294, 0, G_MIX, REJECT)}
        <line x1={48} x2={392} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.6} />
        <line x1={144} x2={184} y1={Y(G_IDEAL)} y2={Y(G_IDEAL)} stroke={DIM} strokeDasharray="3 3" /><line x1={254} x2={294} y1={Y(G_MIX)} y2={Y(G_MIX)} stroke={DIM} strokeDasharray="3 3" />
        <T x={109} y={Y(G_IDEAL / 2) + 4} fill={PAPER} bold>{f(G_IDEAL)}</T><T x={219} y={Y((G_IDEAL + G_MIX) / 2) + 4} fill={PAPER} bold>{signed(STATE.gE)}</T><T x={329} y={Y(G_MIX / 2) + 4} fill={PAPER} bold>{f(G_MIX)}</T>
        <Thin from={[176, Y(G_IDEAL)]} to={[176, Y(G_MIX)]} color={WORK} width={1.8} />
        <T x={109} y={269}>ideal mixing</T><T x={109} y={283} fill={DIM}>RT Σ x ln x</T><T x={219} y={269} bold>excess, gᴱ</T><T x={219} y={283} fill={DIM}>from the model</T><T x={329} y={269}>the mixture</T><T x={329} y={283} fill={DIM}>sum of the two</T>
      </svg>
    </Frame>
  );
}

// ---- 2. the tangent and its two ends -------------------------------------------------------------------------

export function TangentFigure({ row }: { row: Row }): JSX.Element {
  const X = scale(0, 1, 78, 338), Y = scale(0, 0.8, 286, 26), t = tangent(row);
  const pts: Pt[] = [[X(0), Y(0)], ...BY_X.map((r): Pt => [X(r.x), Y(r.gE_RT)]), [X(1), Y(0)]];
  return (
    <Frame id="tangent" caption={`The curve is gᴱ/RT at 25 °C; the dashed line touches it at a mole fraction of ethanol of ${f(row.x, 2)}.  The heights of the tangent on the two sides are the logarithms of the two activity coefficients.`}>
      <svg viewBox="0 0 416 328" style={wide(560)} role="img" aria-label="Excess Gibbs energy over RT against composition with a tangent whose heights at the pure components are the logarithms of the activity coefficients">
        <Axes x0={78} x1={338} y0={286} y1={26} X={X} Y={Y} xt={[0, 0.2, 0.4, 0.6, 0.8, 1]} yt={[0, 0.2, 0.4, 0.6, 0.8]} xname="mole fraction of ethanol" yname="gᴱ / RT" />
        <path d={line(pts)} fill="none" stroke={WORK} strokeWidth={2.4} />
        <rect x={X(0) - 3} y={Y(t.atWater)} width={6} height={Y(0) - Y(t.atWater)} fill={COLD} data-intercept="water" data-value={t.atWater} />
        <rect x={X(1) - 3} y={Y(t.atEthanol)} width={6} height={Y(0) - Y(t.atEthanol)} fill={HEAT} data-intercept="ethanol" data-value={t.atEthanol} />
        <line x1={X(0)} y1={Y(t.atWater)} x2={X(1)} y2={Y(t.atEthanol)} stroke={INK} strokeWidth={1.5} strokeDasharray="6 4" />
        <circle cx={X(0)} cy={Y(t.atWater)} r={4} fill={COLD} stroke={PAPER} /><circle cx={X(1)} cy={Y(t.atEthanol)} r={4} fill={HEAT} stroke={PAPER} />
        <line x1={X(row.x)} x2={X(row.x)} y1={Y(row.gE_RT)} y2={286} stroke={DIM} strokeDasharray="2 3" /><circle cx={X(row.x)} cy={Y(row.gE_RT)} r={4.5} fill={WORK} stroke={PAPER} />
        <T x={24} y={Y(t.atWater) - 9} fill={COLD}>water</T><T x={24} y={Y(t.atWater) + 4} fill={COLD}>ln γ =</T><T x={24} y={Y(t.atWater) + 17} fill={COLD} bold>{f(t.atWater, 3)}</T>
        <T x={378} y={Y(t.atEthanol) - 9} fill={HEAT}>ethanol</T><T x={378} y={Y(t.atEthanol) + 4} fill={HEAT}>ln γ =</T><T x={378} y={Y(t.atEthanol) + 17} fill={HEAT} bold>{f(t.atEthanol, 3)}</T>
      </svg>
      <Key items={[{ color: WORK, name: "gᴱ/RT, engine" }, { color: COLD, name: "ln γ of water" }, { color: HEAT, name: "ln γ of ethanol" }]} />
    </Frame>
  );
}

// ---- 3. gE/T against 1/T: the slope is the heat -----------------------------------------------------------------

export function HeatSlopeFigure(): JSX.Element {
  const X = scale(2.5, 3.5, 50, 382), Y = scale(2.32, 2.5, 262, 44), x0 = 1000 / STATE.T, y0 = STATE.gE / STATE.T, k = STATE.hE / 1000, a = 3.14;
  const tan = (x: number): number => y0 + k * (x - x0), peak = 1000 / T_ZERO;
  return (
    <Frame id="heat-slope" caption="Equal moles of ethanol and water, 390 K on the left to 290 K on the right.  The slope of the curve is the excess enthalpy at that temperature.  Each short orange bar is drawn with the slope of a measured heat: the curve runs along them.  At the top of the hill the slope is zero, and mixing gives no heat.">
      <svg viewBox="0 0 400 304" style={wide(560)} role="img" aria-label="Excess Gibbs energy over temperature against the reciprocal temperature: a hill whose slope at 25 degrees Celsius is the negative heat of mixing">
        <Axes x0={50} x1={382} y0={262} y1={44} X={X} Y={Y} xt={[2.6, 2.8, 3, 3.2, 3.4]} yt={[2.35, 2.4, 2.45, 2.5]} xname="1000 K / T" yname="" />
        <T x={10} y={14} anchor="start">gᴱ/T, J/(mol K)</T>
        {HEATS.map((h) => <g key={h.T}><line x1={X(1000 / h.T)} x2={X(1000 / h.T)} y1={44} y2={39} stroke={INK} /><T x={X(1000 / h.T) + (h.t === 60 ? -5 : h.t === 50 ? 5 : 0)} y={35} fill={DIM} size={10}>{f(h.t, 0)} °C</T></g>)}
        <line x1={50} x2={382} y1={44} y2={44} stroke={INK} strokeOpacity={0.5} />
        <line x1={X(peak)} x2={X(peak)} y1={Y(onCurve(T_ZERO) / T_ZERO)} y2={262} stroke={DIM} strokeDasharray="4 3" />
        {HEATS.map((h) => {
          const x = 1000 / h.T, y = onCurve(h.T) / h.T, d = 0.062, s = h.measured / 1000;
          return <line key={h.T} data-measured={h.T} x1={X(x - d)} y1={Y(y - s * d)} x2={X(x + d)} y2={Y(y + s * d)} stroke={HEAT} strokeWidth={8} strokeOpacity={0.55} strokeLinecap="round" />;
        })}
        <path d={smooth(CURVE.map((r) => ({ x: 1000 / r.T, y: r.gE / r.T, slope: r.hE / 1000 })), X, Y)} fill="none" stroke={WORK} strokeWidth={2.4} />
        <line x1={X(a)} y1={Y(tan(a))} x2={X(3.46)} y2={Y(tan(3.46))} stroke={INK} strokeWidth={1.4} strokeDasharray="6 4" />
        <path d={`M${X(a)},${Y(tan(a))}V${Y(y0)}H${X(x0)}`} fill="none" stroke={INK} strokeWidth={1.1} />
        <circle cx={X(x0)} cy={Y(y0)} r={4.5} fill={WORK} stroke={PAPER} />
        <L x={X(3.335)} y={Y(y0) + 17} anchor="end" bold>slope = hᴱ</L><L x={X(3.335)} y={Y(y0) + 31} anchor="end" bold>{f(STATE.hE)} J/mol</L>
        <L x={X(2.73)} y={218}>climbs: heat is</L><L x={X(2.73)} y={232}>taken in,</L><L x={X(2.73)} y={246}>the tank cools</L>
        <L x={X(3.07)} y={218}>falls: heat leaves,</L><L x={X(3.07)} y={232}>the tank warms</L>
      </svg>
      <Key items={[{ color: WORK, name: "engine, NRTL" }, { color: HEAT, name: "slope measured by a calorimeter" }]} />
    </Frame>
  );
}

// ---- 4. gE against T: the slope is minus the entropy --------------------------------------------------------------

export function EntropySlopeFigure(): JSX.Element {
  const X = scale(285, 395, 50, 382), Y = scale(650, 950, 232, 28), b = STATE.T + 30, tan = (t: number): number => STATE.gE - S_E * (t - STATE.T);
  return (
    <Frame id="entropy-slope" caption="The same rows, with gᴱ itself against T.  The slope is now minus the excess entropy.  It is positive at 25 °C, where the heat is negative: the two slopes are different quantities.">
      <svg viewBox="0 0 400 274" style={wide(560)} role="img" aria-label="Excess Gibbs energy against temperature with the tangent at 25 degrees Celsius, whose slope is minus the excess entropy">
        <Axes x0={50} x1={382} y0={232} y1={28} X={X} Y={Y} xt={[300, 320, 340, 360, 380]} yt={[700, 800, 900]} xname="temperature, K" yname="gᴱ, J/mol" />
        <path d={smooth(CURVE.map((r) => ({ x: r.T, y: r.gE, slope: (r.gE - r.hE) / r.T })), X, Y)} fill="none" stroke={WORK} strokeWidth={2.4} />
        <line x1={X(290)} y1={Y(tan(290))} x2={X(345)} y2={Y(tan(345))} stroke={INK} strokeWidth={1.4} strokeDasharray="6 4" />
        <path d={`M${X(STATE.T)},${Y(STATE.gE)}H${X(b)}V${Y(tan(b))}`} fill="none" stroke={INK} strokeWidth={1.1} />
        <circle cx={X(STATE.T)} cy={Y(STATE.gE)} r={4.5} fill={WORK} stroke={PAPER} />
        <T x={(X(STATE.T) + X(b)) / 2} y={Y(STATE.gE) + 14}>30 K</T><L x={X(b) + 5} y={Y((STATE.gE + tan(b)) / 2) + 16}>{f(-S_E * 30, 0)} J/mol</L>
        <L x={X(350)} y={Y(745)} bold>slope = −sᴱ</L><L x={X(350)} y={Y(745) + 15} bold>{signed(-S_E, 2)} J/(mol K)</L>
      </svg>
    </Frame>
  );
}

// ---- 5. heat and entropy share gE ----------------------------------------------------------------------------------------

export function SharesFigure(): JSX.Element {
  const X = scale(0, 1, 48, 322), Y = scale(-700, 1400, 248, 26), rows = [{ x: 0, gE: 0, hE: 0 }, ...BY_X, { x: 1, gE: 0, hE: 0 }];
  const curve = (v: (r: { gE: number; hE: number }) => number): string => line(rows.map((r): Pt => [X(r.x), Y(v(r))]));
  const step = 55, left = 60;
  return (
    <Frame id="shares" caption="Left, the three terms at 25 °C across the composition: the entropy term rises above gᴱ and the heat pulls it back.  Right, near equal moles at five temperatures, with the measured heats.  The two bars add up to the violet line, gᴱ; the percentage is the part of gᴱ that the entropy term carries.">
      <Panels>
        <svg viewBox="0 0 340 290" style={wide(430)} role="img" aria-label="Excess Gibbs energy, excess enthalpy and minus T times the excess entropy against composition at 25 degrees Celsius">
          <Axes x0={48} x1={322} y0={248} y1={26} X={X} Y={Y} xt={[0, 0.2, 0.4, 0.6, 0.8, 1]} yt={[-500, 0, 500, 1000]} xname="mole fraction of ethanol" yname="J/mol, 25 °C" />
          <line x1={48} x2={322} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.2} /><line x1={X(0.5)} x2={X(0.5)} y1={26} y2={248} stroke={DIM} strokeDasharray="3 3" />
          <path d={curve((r) => -tsE(r))} fill="none" stroke={COLD} strokeWidth={2.4} /><path d={curve((r) => r.gE)} fill="none" stroke={WORK} strokeWidth={2.4} /><path d={curve((r) => r.hE)} fill="none" stroke={HEAT} strokeWidth={2.4} />
          {([[-T_SE, COLD, -9], [STATE.gE, WORK, -9], [STATE.hE, HEAT, 17]] as const).map(([v, c, dy]) => <g key={c}><circle cx={X(0.5)} cy={Y(v)} r={4} fill={c} stroke={PAPER} /><L x={X(0.5) + 7} y={Y(v) + dy} fill={c} bold>{signed(v, 0)}</L></g>)}
          <L x={X(0.84)} y={Y(870)} fill={COLD}>−T sᴱ</L><L x={X(0.17)} y={Y(250)} fill={WORK}>gᴱ</L><L x={X(0.07)} y={Y(-560)} fill={HEAT} anchor="middle">hᴱ</L>
        </svg>
        <svg viewBox="0 0 340 290" style={wide(430)} role="img" aria-label="Measured heat and entropy term at five temperatures from 25 to 110 degrees Celsius, adding up to the excess Gibbs energy">
          <Axes x0={48} x1={330} y0={248} y1={26} X={(v) => v} Y={Y} xt={[]} yt={[-500, 0, 500, 1000]} yname="J/mol, near equal moles" />
          {HEATS.map((h, i) => {
            const x = left + i * step, b = (v: number): { y: number; height: number } => ({ y: Math.min(Y(v), Y(0)), height: Math.max(1, Math.abs(Y(v) - Y(0))) });
            return (
              <g key={h.T} data-share={h.share}>
                <rect x={x} width={19} {...b(h.measured)} fill={HEAT} /><rect x={x + 20} width={19} {...b(h.rest)} fill={COLD} />
                <line x1={x - 4} x2={x + 43} y1={Y(h.gE)} y2={Y(h.gE)} stroke={WORK} strokeWidth={3} />
                <L x={x + 29} y={Math.min(Y(h.rest), Y(h.gE)) - 6} anchor="middle" fill={COLD} bold>{f(100 * h.share, 0)} %</L>
                <T x={x + 20} y={264}>{f(h.t, 0)} °C</T>
              </g>
            );
          })}
          <line x1={48} x2={330} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.2} />
        </svg>
      </Panels>
      <Key items={[{ color: WORK, name: "gᴱ" }, { color: HEAT, name: "heat, hᴱ" }, { color: COLD, name: "entropy term, −T sᴱ" }]} />
    </Frame>
  );
}

// ---- 6. the heat against temperature ---------------------------------------------------------------------------------------------

export function HeatCapacityFigure(): JSX.Element {
  const X = scale(285, 395, 50, 382), Y = scale(-650, 700, 262, 28);
  return (
    <Frame id="heat-capacity" caption="The excess enthalpy against temperature.  Its slope is the excess heat capacity.  The triangle joins the engine's values at 25 and 50 °C; the orange dashes join the two heats measured at the same temperatures.">
      <svg viewBox="0 0 400 304" style={wide(560)} role="img" aria-label="Excess enthalpy against temperature with five measured heats and the slope between 25 and 50 degrees Celsius">
        <Axes x0={50} x1={382} y0={262} y1={28} X={X} Y={Y} xt={[300, 320, 340, 360, 380]} yt={[-600, -300, 0, 300, 600]} xname="temperature, K" yname="hᴱ, J/mol" />
        <line x1={50} x2={382} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.2} />
        <path d={line(CURVE.map((r): Pt => [X(r.T), Y(r.hE)]))} fill="none" stroke={WORK} strokeWidth={2.4} />
        <path d={`M${X(STATE.T)},${Y(STATE.hE)}H${X(AT_50.T)}V${Y(AT_50.hE)}Z`} fill={WORK} fillOpacity={0.18} stroke={WORK} strokeWidth={1.2} />
        <line x1={X(COOL.T)} y1={Y(COOL.measured)} x2={X(WARM.T)} y2={Y(WARM.measured)} stroke={HEAT} strokeWidth={1.8} strokeDasharray="5 3" />
        {HEATS.map((h) => <circle key={h.T} cx={X(h.T)} cy={Y(h.measured)} r={4.2} fill={HEAT} stroke={PAPER} />)}
        <L x={X(AT_50.T) + 6} y={Y(-270)}>{f(AT_50.hE - STATE.hE, 0)} J/mol</L><T x={(X(STATE.T) + X(AT_50.T)) / 2} y={Y(STATE.hE) + 14}>25 K</T>
        <L x={X(343)} y={Y(-400)} fill={WORK} bold>slope, engine: {f(CP_E)} J/(mol K)</L><L x={X(343)} y={Y(-400) + 16} fill={HEAT} bold>measured: {f(CP_E_MEASURED)} J/(mol K)</L>
      </svg>
      <Key items={[{ color: WORK, name: "engine, NRTL, equal moles" }, { color: HEAT, name: "calorimeter" }]} />
    </Frame>
  );
}

// ---- 7. which equipment reads which row ----------------------------------------------------------------------------------------------

const ICONS: Record<string, JSX.Element> = {
  column: <g><rect x={-9} y={-24} width={18} height={48} rx={8} fill="none" stroke={INK} strokeWidth={1.6} />{[-12, -4, 4, 12].map((y) => <line key={y} x1={-9} x2={9} y1={y} y2={y} stroke={INK} />)}</g>,
  tank: <g><path d="M-17,-14V20H17V-14" fill="none" stroke={INK} strokeWidth={1.6} /><line x1={-17} x2={17} y1={-4} y2={-4} stroke={COLD} strokeWidth={1.6} /><line x1={0} x2={0} y1={-24} y2={10} stroke={INK} strokeWidth={1.4} /><line x1={-8} x2={8} y1={10} y2={10} stroke={INK} strokeWidth={2.4} /></g>,
  pump: <g><circle r={14} fill="none" stroke={INK} strokeWidth={1.6} /><path d="M-7,-9L11,0L-7,9Z" fill="none" stroke={INK} strokeWidth={1.4} /><line x1={-24} x2={-14} y1={0} y2={0} stroke={INK} strokeWidth={1.6} /><line x1={14} x2={24} y1={0} y2={0} stroke={INK} strokeWidth={1.6} /></g>,
  audit: <g><rect x={-14} y={-20} width={28} height={40} rx={2} fill="none" stroke={INK} strokeWidth={1.6} />{[-10, -2, 6].map((y) => <line key={y} x1={-8} x2={8} y1={y} y2={y} stroke={INK} />)}<line x1={-8} x2={2} y1={14} y2={14} stroke={INK} strokeWidth={2.4} /></g>,
};
const MAP: readonly { icon: string; own: string; pure: string; name: string; eq: string; asks: string }[] = [
  { icon: "column", own: "γᵢ", pure: "Pᵢˢᵃᵗ", name: "flash, column", eq: "yᵢ P = xᵢ γᵢ Pᵢˢᵃᵗ", asks: "what goes to the vapor?" },
  { icon: "tank", own: "hᴱ, cₚᴱ", pure: "hᵢ, cₚᵢ", name: "mixer, heater, exchanger", eq: "h = Σ xᵢ hᵢ + hᴱ", asks: "how much heat, how warm?" },
  { icon: "pump", own: "vᴱ", pure: "vᵢ", name: "pump, flow meter", eq: "v = Σ xᵢ vᵢ + vᴱ", asks: "how many liters?" },
  { icon: "audit", own: "sᴱ", pure: "sᵢ, xᵢ", name: "exergy audit", eq: "s = Σ xᵢ sᵢ − R Σ xᵢ ln xᵢ + sᴱ", asks: "how much work is lost?" },
];
export function EquipmentFigure(): JSX.Element {
  const row = 74;
  return (
    <Frame id="equipment" caption="Two rows meet in every equation: one from the activity model, one from the records of the pure components.">
      <svg viewBox="0 0 400 300" style={wide(560)} role="img" aria-label="Four kinds of equipment, each fed by one row of the activity model and one of the component records">
        {MAP.map((m, i) => {
          const y = 4 + i * row;
          return (
            <g key={m.name} data-equipment={m.name}>
              <rect x={4} y={y + 5} width={74} height={24} rx={4} fill={WORK} /><T x={41} y={y + 21} fill={PAPER} bold>{m.own}</T>
              <rect x={4} y={y + 37} width={74} height={24} rx={4} fill={REJECT} /><T x={41} y={y + 53} fill={PAPER} bold>{m.pure}</T>
              <Thin from={[80, y + 17]} to={[112, y + 28]} color={WORK} width={1.8} /><Thin from={[80, y + 49]} to={[112, y + 38]} color={REJECT} width={1.8} />
              <rect x={114} y={y} width={282} height={66} rx={5} fill="none" stroke={DIM} />
              <g transform={`translate(145 ${y + 33})`}>{ICONS[m.icon]}</g>
              <T x={180} y={y + 18} anchor="start" bold>{m.name}</T><T x={180} y={y + 37} anchor="start" size={12.5}>{m.eq}</T><T x={180} y={y + 55} anchor="start" fill={DIM}>{m.asks}</T>
            </g>
          );
        })}
      </svg>
      <Key items={[{ color: WORK, name: "from the slopes of gᴱ" }, { color: REJECT, name: "from the records of the components" }]} />
    </Frame>
  );
}

export const FIGURE_IDS = ["three-parts", "tangent", "heat-slope", "entropy-slope", "shares", "heat-capacity", "equipment"] as const;
