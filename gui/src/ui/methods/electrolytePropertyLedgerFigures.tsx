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
  electrolytePropertyLedgerFigures -- the drawings of the chapter
  `electrolyte-property-ledger` (BACKLOG C1050, part 2), plain SVG on the shared
  marks.  Every curve, bar and slope is a quantity of
  electrolytePropertyLedgerFacts.ts; the first and the last are maps.
\*---------------------------------------------------------------------------*/

import {
  BY_M, BY_T, DUTY, HEAT_100, HEAT_50, K_SP, L_50, L_STATE, MEASURED, MEASURED_HEAT, PI, STATE, TO_3, TS_E, T_ZERO, f, idealAw, signed, waterFraction, type BrineRow,
} from "./electrolytePropertyLedgerFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, PAPER, Panels, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

/** The color of the 100 °C curve. */
const LINE_100 = "var(--mantine-color-red-7)";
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

// ---- 1. the chain ------------------------------------------------------------------------------------------

const CHAIN: readonly { how: readonly [string, string]; gives: string; what: string; section: number; silent?: boolean }[] = [
  { how: ["slope with the", "amounts"], gives: "γ±, φ, a_w", what: "activities", section: 2 },
  { how: ["slope of Gᴱ/T", "with 1/T"], gives: "L", what: "heat", section: 4 },
  { how: ["slope of L", "with T"], gives: "Cₚᴱ", what: "heat capacity", section: 4 },
  { how: ["what is left:", "(L − Gᴱ)/T"], gives: "Sᴱ", what: "entropy", section: 5 },
  { how: ["slope with", "pressure"], gives: "Vᴱ = 0", what: "the model is silent", section: 6, silent: true },
];
export function ChainFigure(): JSX.Element {
  const h = 52, top = 6;
  return (
    <Frame id="chain" caption="Read from left to right.  One function enters, and each arrow is one operation on it.  The third arrow starts from the second result, not from the function: a heat capacity is a slope of a slope.  The last arrow is dashed because the function holds no pressure.">
      <svg viewBox="0 0 400 272" style={wide(560)} role="img" aria-label="One box, the excess Gibbs function, with arrows to the activities, the heat, the heat capacity, the entropy and the volume">
        <rect x={4} y={top} width={104} height={5 * h - 8} rx={6} fill={WORK} />
        <T x={56} y={112} fill={PAPER} bold size={16}>Gᴱ</T><T x={56} y={132} fill={PAPER}>of the brine,</T><T x={56} y={147} fill={PAPER}>in T, water</T><T x={56} y={162} fill={PAPER}>and ions</T>
        {CHAIN.map((c, i) => {
          const y = top + i * h, color = c.silent ? REJECT : WORK, nested = c.gives === "Cₚᴱ";
          return (
            <g key={c.gives} data-exit={c.gives}>
              <T x={nested ? 160 : 164} y={y + (nested ? 19 : 12)} fill={DIM}>{c.how[0]}</T><T x={nested ? 160 : 164} y={y + (nested ? 33 : 38)} fill={DIM}>{c.how[1]}</T>
              {nested
                ? <path d={`M224,${y - 16}H204V${y + 22}H215`} fill="none" stroke={color} strokeWidth={2} />
                : <line x1={110} x2={c.silent ? 212 : 216} y1={y + 22} y2={y + 22} stroke={color} strokeWidth={2} strokeDasharray={c.silent ? "5 4" : undefined} />}
              <polygon points={`222,${y + 22} 213,${y + 18} 213,${y + 26}`} fill={color} />
              <rect x={224} y={y} width={172} height={44} rx={5} fill="none" stroke={color} strokeWidth={1.6} strokeDasharray={c.silent ? "5 4" : undefined} />
              <T x={234} y={y + 19} anchor="start" bold size={13}>{c.gives}</T><T x={234} y={y + 35} anchor="start">{c.what}</T><T x={388} y={y + 35} anchor="end" fill={DIM}>Example {c.section}</T>
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}

// ---- 2. the same rows as a water activity and as an osmotic coefficient ----------------------------------------

export function RulersFigure(): JSX.Element {
  const X = scale(0, 6.2, 46, 330), A = scale(0.74, 1, 214, 26), P = scale(0.85, 1.3, 214, 26), rows = BY_M, dots = MEASURED.filter((r) => r.m > 0.05), ideal = [0, 1, 2, 3, 4, 5, 6];
  return (
    <Frame id="rulers" caption="The same rows drawn twice.  First panel, the water activity: at 1 mol/kg the brine and the ideal dilute solution look like one line.  Second panel, the osmotic coefficient of the same brine: the ideal is now the flat line at 1, and the difference stands out.  Below it the ions attract each other; above it size and scarce water win.">
      <Panels>
        <svg viewBox="0 0 340 284" style={wide(430)} role="img" aria-label="Water activity against molality at 25 degrees Celsius, with the ideal dilute solution and tabulated points">
          <Axes x0={46} x1={330} y0={214} y1={26} X={X} Y={A} xt={[0, 1, 2, 3, 4, 5, 6]} yt={[0.75, 0.8, 0.85, 0.9, 0.95, 1]} yname="water activity" xname="" />
          <T x={330} y={245} anchor="end" fill={DIM}>mol of NaCl per kg of water</T>
          <line x1={46} x2={330} y1={256} y2={256} stroke={INK} />
          {[0, 2, 4, 6].map((m) => <g key={m}><line x1={X(m)} x2={X(m)} y1={252} y2={256} stroke={INK} /><T x={X(m)} y={268} anchor={m === 0 ? "start" : "middle"}>{f(waterFraction(m), 3)}</T></g>)}
          <T x={330} y={281} anchor="end" fill={DIM}>mole fraction of water, same brines</T>
          <path d={line(ideal.map((m): Pt => [X(m), A(idealAw(m))]))} fill="none" stroke={REJECT} strokeWidth={1.8} strokeDasharray="6 4" />
          <path d={line([[X(0), A(1)], ...rows.map((r): Pt => [X(r.m), A(r.aw)])])} fill="none" stroke={WORK} strokeWidth={2.4} />
          {dots.map((r) => <circle key={r.m} cx={X(r.m)} cy={A(r.aw)} r={3.6} fill={HEAT} stroke={PAPER} />)}
          <circle cx={X(STATE.m)} cy={A(STATE.aw)} r={5} fill="none" stroke={INK} strokeWidth={1.6} /><L x={X(STATE.m) + 9} y={A(STATE.aw) - 5} bold>{f(STATE.aw, 4)}</L>
        </svg>
        <svg viewBox="0 0 340 284" style={wide(430)} role="img" aria-label="Osmotic coefficient against molality at 25 degrees Celsius, below one up to 2 mol per kilogram and above one beyond">
          <Axes x0={46} x1={330} y0={214} y1={26} X={X} Y={P} xt={[0, 1, 2, 3, 4, 5, 6]} yt={[0.9, 1, 1.1, 1.2, 1.3]} yname="osmotic coefficient φ" xname="" />
          <T x={330} y={245} anchor="end" fill={DIM}>mol of NaCl per kg of water</T>
          <line x1={46} x2={330} y1={P(1)} y2={P(1)} stroke={REJECT} strokeWidth={1.8} strokeDasharray="6 4" />
          <path d={line([[X(0), P(1)], ...rows.map((r): Pt => [X(r.m), P(r.phi)])])} fill="none" stroke={WORK} strokeWidth={2.4} />
          {dots.map((r) => <circle key={r.m} cx={X(r.m)} cy={P(r.phi)} r={3.6} fill={HEAT} stroke={PAPER} />)}
          <circle cx={X(STATE.m)} cy={P(STATE.phi)} r={5} fill="none" stroke={INK} strokeWidth={1.6} /><L x={X(STATE.m) + 6} y={P(STATE.phi) + 17} bold>{f(STATE.phi, 4)}</L>
        </svg>
      </Panels>
      <Key items={[{ color: WORK, name: "the model" }, { color: REJECT, name: "ideal dilute solution, φ = 1" }, { color: HEAT, name: "tables" }]} />
    </Frame>
  );
}

// ---- 3. charges, and size with neighbors ------------------------------------------------------------------------

export function RangesFigure({ row }: { row: BrineRow }): JSX.Element {
  const X = scale(0, 2.5, 46, 330), Y = scale(-0.7, 0.7, 236, 26), g = Math.log(row.gamma), sq = Math.sqrt(row.m);
  const curve = (v: (r: BrineRow) => number): string => line([[X(0), Y(0)], ...BY_M.map((r): Pt => [X(Math.sqrt(r.m)), Y(v(r))])]);
  const bar = (x: number, a: number, b: number, c: string): JSX.Element => <rect x={x} y={Math.min(Y(a), Y(b))} width={62} height={Math.max(1, Math.abs(Y(a) - Y(b)))} fill={c} />;
  const under = (v: number): number => Math.max(Y(v), Y(0)) + 14;
  return (
    <Frame id="ranges" caption={`First panel: the two parts and their sum against the square root of the molality.  At the dilute end the violet curve lies on the blue one: only the charges count.  Farther right the orange part climbs and lifts the sum.  Second panel, the same three at ${f(row.m, 1)} mol/kg: the charges pull down, the rest starts from there and pushes up, and the violet bar is what remains.`}>
      <Panels>
        <svg viewBox="0 0 340 276" style={wide(430)} role="img" aria-label="Logarithm of the mean activity coefficient against the square root of the molality, with the charge part and the part of size and neighbors">
          <Axes x0={46} x1={330} y0={236} y1={26} X={X} Y={Y} xt={[0, 0.5, 1, 1.5, 2, 2.5]} yt={[-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]} xname="square root of the molality" yname="ln γ± and its two parts" />
          <line x1={46} x2={330} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.2} /><line x1={X(sq)} x2={X(sq)} y1={26} y2={236} stroke={DIM} strokeDasharray="3 3" />
          <path d={curve((r) => r.charges)} fill="none" stroke={COLD} strokeWidth={2.4} /><path d={curve((r) => r.rest)} fill="none" stroke={HEAT} strokeWidth={2.4} /><path d={curve((r) => Math.log(r.gamma))} fill="none" stroke={WORK} strokeWidth={2.4} />
          {MEASURED.map((r) => <circle key={r.m} cx={X(Math.sqrt(r.m))} cy={Y(Math.log(r.gamma))} r={3} fill={PAPER} stroke={INK} />)}
          {([[row.charges, COLD], [row.rest, HEAT], [g, WORK]] as const).map(([v, c]) => <circle key={c} cx={X(sq)} cy={Y(v)} r={4.5} fill={c} stroke={PAPER} />)}
        </svg>
        <svg viewBox="0 0 340 276" style={wide(430)} role="img" aria-label="Three bars: the charges below zero, the rest upward from there, and their sum">
          <Axes x0={46} x1={330} y0={236} y1={26} X={(v) => v} Y={Y} xt={[]} yt={[-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]} yname={`ln γ± at ${f(row.m, 1)} mol/kg`} />
          {bar(66, 0, row.charges, COLD)}{bar(158, row.charges, g, HEAT)}{bar(250, 0, g, WORK)}
          <line x1={46} x2={330} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.2} />
          <line x1={128} x2={158} y1={Y(row.charges)} y2={Y(row.charges)} stroke={DIM} strokeDasharray="3 3" /><line x1={220} x2={250} y1={Y(g)} y2={Y(g)} stroke={DIM} strokeDasharray="3 3" />
          <L x={97} y={under(row.charges)} anchor="middle" fill={COLD} bold>{signed(row.charges, 3)}</L><L x={189} y={under(Math.min(row.charges, g))} anchor="middle" fill={HEAT} bold>{signed(row.rest, 3)}</L><L x={281} y={under(g)} anchor="middle" fill={WORK} bold>{signed(g, 3)}</L>
          <T x={97} y={Y(0) - 8}>charges</T><T x={189} y={Y(0) - 21}>size and</T><T x={189} y={Y(0) - 8}>neighbors</T><T x={281} y={Y(0) - 8}>ln γ±</T>
          <T x={281} y={252} fill={DIM}>γ± = {f(row.gamma, 3)}</T>
        </svg>
      </Panels>
      <Key items={[{ color: COLD, name: "charges" }, { color: HEAT, name: "size and neighbors" }, { color: WORK, name: "sum, ln γ±" }, { color: INK, name: "circles: tables" }]} />
    </Frame>
  );
}

// ---- 4. the slope that is a heat, and the gap that is a heat capacity ----------------------------------------------

export function HeatFigure(): JSX.Element {
  const X = scale(2.55, 3.72, 46, 330), Y = scale(-7.6, -6.3, 236, 30), x0 = 1000 / STATE.T, y0 = STATE.gE / STATE.T, tan = (x: number): number => y0 + L_STATE / 1000 * (x - x0), top = 1000 / T_ZERO;
  const M = scale(0, 6.2, 46, 330), H = scale(-2500, 6000, 236, 30), l50 = L_50 / STATE.m;
  const curve = (rows: readonly { m: number; Lphi: number }[]): string => line([[M(0), H(0)], ...rows.map((r): Pt => [M(r.m), H(r.Lphi)])]);
  return (
    <Frame id="heat" caption="First panel: one brine at 1 mol/kg, from 383 K on the left to 273 K on the right.  The slope of the curve is L.  It is slightly negative at 25 °C and passes through zero a few degrees higher, at the top of the hill.  Second panel: the same slope at every molality, for three temperatures.  The vertical arrow at 1 mol/kg is the gain from 25 to 50 °C; divided by 25 K it is the excess heat capacity.">
      <Panels>
        <svg viewBox="0 0 340 276" style={wide(430)} role="img" aria-label="Excess Gibbs energy over temperature against the reciprocal temperature for the brine of 1 mol per kilogram, with the tangent at 25 degrees Celsius">
          <Axes x0={46} x1={330} y0={236} y1={30} X={X} Y={Y} xt={[2.6, 2.8, 3, 3.2, 3.4, 3.6]} yt={[-7.4, -7.2, -7, -6.8, -6.6, -6.4]} xname="1000 K / T" yname="Gᴱ/T, J/K per kg of water" />
          <path d={smooth(BY_T.map((r) => ({ x: 1000 / r.T, y: r.gE / r.T, slope: r.m * r.Lphi / 1000 })), X, Y)} fill="none" stroke={WORK} strokeWidth={2.4} />
          <line x1={X(top)} x2={X(top)} y1={Y(-6.43)} y2={236} stroke={DIM} strokeDasharray="4 3" /><L x={X(top) - 5} y={222} anchor="end">L = 0 near {f(T_ZERO - 273.15, 0)} °C</L>
          <line x1={X(3.1)} y1={Y(tan(3.1))} x2={X(3.62)} y2={Y(tan(3.62))} stroke={INK} strokeWidth={1.4} strokeDasharray="6 4" />
          <circle cx={X(x0)} cy={Y(y0)} r={4.5} fill={WORK} stroke={PAPER} />
          <L x={328} y={Y(-6.95)} anchor="end" bold>slope at 25 °C:</L><L x={328} y={Y(-6.95) + 14} anchor="end" bold>L = {f(L_STATE, 0)} J</L>
          <L x={X(2.79)} y={Y(-7.08)}>climbs: L above zero,</L><L x={X(2.79)} y={Y(-7.08) + 14}>dilution gives heat</L>
        </svg>
        <svg viewBox="0 0 340 276" style={wide(430)} role="img" aria-label="Relative enthalpy per mole of salt against molality at 25, 50 and 100 degrees Celsius, with measured points at 25 degrees">
          <Axes x0={46} x1={330} y0={236} y1={30} X={M} Y={H} xt={[0, 1, 2, 3, 4, 5, 6]} yt={[-2000, 0, 2000, 4000, 6000]} xname="mol of NaCl per kg of water" yname="L per mole of salt, J/mol" />
          <line x1={46} x2={330} y1={H(0)} y2={H(0)} stroke={INK} strokeWidth={1.2} />
          <path d={curve(HEAT_100)} fill="none" stroke={LINE_100} strokeWidth={2.4} /><path d={curve(HEAT_50)} fill="none" stroke={FLOW} strokeWidth={2.4} /><path d={curve(BY_M)} fill="none" stroke={WORK} strokeWidth={2.4} />
          {MEASURED_HEAT.filter((r) => r.m >= 0.1 && r.m <= 6).map((r) => <circle key={r.m} cx={M(r.m)} cy={H(r.Lphi)} r={2.8} fill={HEAT} stroke={PAPER} strokeWidth={0.8} />)}
          <Thin from={[M(1), H(STATE.Lphi)]} to={[M(1), H(l50)]} width={2} />
          <L x={M(1) + 8} y={H(l50) - 8} bold>{f(l50 - STATE.Lphi, 0)} J/mol in 25 K</L>
          <L x={M(5.9)} y={H(4550)} anchor="end" fill={LINE_100} bold>100 °C</L><L x={M(5.9)} y={H(900)} anchor="end" fill={FLOW} bold>50 °C</L><L x={M(5.9)} y={H(-1500)} anchor="end" fill={WORK} bold>25 °C</L>
        </svg>
      </Panels>
      <Key items={[{ color: WORK, name: "the model, 25 °C" }, { color: FLOW, name: "50 °C" }, { color: LINE_100, name: "100 °C" }, { color: HEAT, name: "calorimeter, 25 °C" }]} />
    </Frame>
  );
}

// ---- 5. heat and entropy ----------------------------------------------------------------------------------------------

export function EntropyFigure(): JSX.Element {
  const Y = scale(-2100, 150, 236, 26), bar = (x: number, a: number, b: number, c: string): JSX.Element => <rect x={x} y={Math.min(Y(a), Y(b))} width={70} height={Math.abs(Y(a) - Y(b))} fill={c} />;
  return (
    <Frame id="entropy" caption="The excess Gibbs energy of the brine at 25 °C, built from its two contributions.  The heat covers the first short step.  The entropy term does the rest of the way down.">
      <svg viewBox="0 0 400 276" style={wide(520)} role="img" aria-label="Three bars: a short one for the heat, a long one for the entropy term below it, and their sum, the excess Gibbs energy">
        <Axes x0={48} x1={392} y0={236} y1={26} X={(v) => v} Y={Y} xt={[]} yt={[-2000, -1500, -1000, -500, 0]} yname="J per kg of water" />
        {bar(74, 0, L_STATE, HEAT)}{bar(184, L_STATE, STATE.gE, COLD)}{bar(294, 0, STATE.gE, WORK)}
        <line x1={48} x2={392} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.6} />
        <line x1={144} x2={184} y1={Y(L_STATE)} y2={Y(L_STATE)} stroke={DIM} strokeDasharray="3 3" /><line x1={254} x2={294} y1={Y(STATE.gE)} y2={Y(STATE.gE)} stroke={DIM} strokeDasharray="3 3" />
        <L x={109} y={Y(L_STATE) + 15} anchor="middle" fill={HEAT} bold>{f(L_STATE, 0)}</L><T x={219} y={Y(-1050)} fill={PAPER} bold>{f(-TS_E, 0)}</T><T x={329} y={Y(-1050)} fill={PAPER} bold>{f(STATE.gE, 0)}</T>
        <T x={109} y={254} bold>heat, L</T><T x={219} y={254} bold>entropy term</T><T x={219} y={268} fill={DIM}>−T Sᴱ</T><T x={329} y={254} bold>Gᴱ</T><T x={329} y={268} fill={DIM}>sum of the two</T>
      </svg>
    </Frame>
  );
}

// ---- 6. the duty of a heater, whole and enlarged --------------------------------------------------------------------------

export function DutyFigure(): JSX.Element {
  const Y = scale(0, 110, 252, 30), Z = scale(101.5, 105, 252, 30), d = DUTY, low = d.water + d.ions, bar = (x: number, a: number, b: number, c: string): JSX.Element =>
    <rect x={x} y={Math.min(Z(a), Z(b))} width={52} height={Math.abs(Z(a) - Z(b))} fill={c} />;
  return (
    <Frame id="duty" caption="Heat to bring the brine from 25 to 50 °C, per kg of water.  First panel, the whole duty: the water takes nearly all, and the two rows of the salt are lost at the top.  Second panel: that top enlarged.  The ions lower the duty and the model gives about half of it back.  Note that the second scale does not start at zero.">
      <svg viewBox="0 0 400 296" style={wide(560)} role="img" aria-label="The duty of a heater as one bar from zero, and its top enlarged into three steps: water, ions, change of the relative enthalpy">
        <Axes x0={34} x1={92} y0={252} y1={30} X={(v) => v} Y={Y} xt={[]} yt={[0, 20, 40, 60, 80, 100]} yname="" /><T x={6} y={14} anchor="start" fill={DIM}>kJ per kg of water</T>
        <rect x={44} y={Y(d.sum)} width={40} height={Y(0) - Y(d.sum)} fill={REJECT} />
        <rect x={41} y={Y(105)} width={46} height={Y(101.5) - Y(105)} fill="none" stroke={INK} strokeWidth={1.4} />
        <line x1={87} y1={Y(105)} x2={124} y2={30} stroke={DIM} strokeDasharray="3 3" /><line x1={87} y1={Y(101.5)} x2={124} y2={252} stroke={DIM} strokeDasharray="3 3" />
        <T x={64} y={269}>the duty</T>
        <Axes x0={160} x1={396} y0={252} y1={30} X={(v) => v} Y={Z} xt={[]} yt={[102, 103, 104, 105]} yname="" />
        {bar(166, 101.5, d.water, REJECT)}{bar(224, d.water, low, COLD)}{bar(282, low, d.sum, WORK)}{bar(340, 101.5, d.sum, INK)}
        <line x1={218} x2={224} y1={Z(d.water)} y2={Z(d.water)} stroke={DIM} /><line x1={276} x2={282} y1={Z(low)} y2={Z(low)} stroke={DIM} /><line x1={334} x2={340} y1={Z(d.sum)} y2={Z(d.sum)} stroke={DIM} />
        <L x={192} y={Z(d.water) - 6} anchor="middle" bold>{f(d.water, 2)}</L><T x={250} y={Z((d.water + low) / 2) + 4} fill={PAPER} bold>{f(d.ions, 2)}</T><T x={308} y={Z((d.sum + low) / 2) + 4} fill={PAPER} bold>{signed(d.model, 2)}</T><L x={366} y={Z(d.sum) - 6} anchor="middle" bold>{f(d.sum, 2)}</L>
        <T x={192} y={269}>water</T><T x={246} y={269}>ions, cₚ°</T><T x={308} y={269} bold>change of L</T><T x={366} y={269}>duty</T>
        <T x={219} y={286} fill={DIM}>from the records</T><T x={308} y={286} fill={DIM}>the model</T>
      </svg>
    </Frame>
  );
}

// ---- 7. four equipments ----------------------------------------------------------------------------------------------------

const ICONS: Record<string, JSX.Element> = {
  heater: <g><rect x={-20} y={-13} width={40} height={26} rx={12} fill="none" stroke={INK} strokeWidth={1.6} /><path d="M-13,0L-8,-7L-2,7L4,-7L9,7L13,0" fill="none" stroke={HEAT} strokeWidth={1.8} /></g>,
  evaporator: <g><path d="M-13,22V-10Q-13,-20 0,-20Q13,-20 13,-10V22Z" fill="none" stroke={INK} strokeWidth={1.6} /><line x1={-13} x2={13} y1={4} y2={4} stroke={COLD} strokeWidth={1.6} />{[-6, 2, 8].map((x, i) => <circle key={x} cx={x} cy={[11, 16, 10][i]} r={2} fill="none" stroke={COLD} />)}<path d="M0,-20V-28" stroke={INK} strokeWidth={1.6} /></g>,
  membrane: <g><rect x={-21} y={-13} width={42} height={26} fill="none" stroke={INK} strokeWidth={1.6} /><line x1={-21} x2={21} y1={13} y2={-13} stroke={COLD} strokeWidth={1.8} strokeDasharray="4 2" /></g>,
  crystallizer: <g><path d="M-15,-20H15V6L0,24L-15,6Z" fill="none" stroke={INK} strokeWidth={1.6} />{([[-6, 0], [4, -5], [0, 9]] as const).map(([x, y]) => <rect key={x} x={x - 3} y={y - 3} width={6} height={6} fill="none" stroke={INK} />)}</g>,
};
const MAP: readonly { icon: string; name: string; model: string; other: string; eq: string; gives: string }[] = [
  { icon: "heater", name: "heater", model: "L", other: "h, cₚ°", eq: "Q = H(T₂) − H(T₁)", gives: `25 to 50 °C: ${f(DUTY.sum, 1)} kJ per kg of water` },
  { icon: "evaporator", name: "evaporator", model: "a_w, L", other: "Pˢᵃᵗ, h, cₚ°", eq: "a_w Pˢᵃᵗ(T) = P", gives: `3 mol/kg at 1 atm: boils at ${f(TO_3.T_boil - 273.15, 1)} °C` },
  { icon: "membrane", name: "membrane", model: "a_w", other: "v of water", eq: "Π = −(R T / v) ln a_w", gives: `1 mol/kg at 25 °C: Π = ${f(PI, 1)} bar` },
  { icon: "crystallizer", name: "crystallizer", model: "γ±", other: "Kₛₚ", eq: "(m γ±)² = Kₛₚ", gives: `25 °C: solid when it reaches ${f(K_SP, 1)}` },
];
export function EquipmentFigure(): JSX.Element {
  const row = 74;
  return (
    <Frame id="equipment" caption="Follow the arrows into each box: one row of the model and at least one from the records.  Take either arrow away and the equation can no longer be solved.">
      <svg viewBox="0 0 400 300" style={wide(560)} role="img" aria-label="A heater, an evaporator, a membrane and a crystallizer, each fed by one row of the model and one row of the records">
        {MAP.map((m, i) => {
          const y = 4 + i * row;
          return (
            <g key={m.name} data-equipment={m.name}>
              <rect x={4} y={y + 5} width={78} height={24} rx={4} fill={WORK} /><T x={43} y={y + 21} fill={PAPER} bold>{m.model}</T>
              <rect x={4} y={y + 37} width={78} height={24} rx={4} fill={REJECT} /><T x={43} y={y + 53} fill={PAPER} bold>{m.other}</T>
              <Thin from={[84, y + 17]} to={[112, y + 28]} color={WORK} width={1.8} /><Thin from={[84, y + 49]} to={[112, y + 38]} color={REJECT} width={1.8} />
              <rect x={114} y={y} width={282} height={66} rx={5} fill="none" stroke={DIM} />
              <g transform={`translate(143 ${y + 34})`}>{ICONS[m.icon]}</g>
              <T x={174} y={y + 18} anchor="start" bold>{m.name}</T><T x={174} y={y + 37} anchor="start" size={12.5}>{m.eq}</T><T x={174} y={y + 55} anchor="start" fill={DIM} size={10.5}>{m.gives}</T>
            </g>
          );
        })}
      </svg>
      <Key items={[{ color: WORK, name: "from the model" }, { color: REJECT, name: "from the records" }]} />
    </Frame>
  );
}

export const FIGURE_IDS = ["chain", "rulers", "ranges", "heat", "entropy", "duty", "equipment"] as const;
