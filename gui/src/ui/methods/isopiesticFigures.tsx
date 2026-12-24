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
  isopiesticFigures -- the drawings of the chapter `isopiestic-method` (BACKLOG
  C1046), plain SVG on the shared marks.  Each length is a quantity of
  isopiesticFacts.ts; the vessel around the three dishes is a sketch.
\*---------------------------------------------------------------------------*/

import {
  CURVES, DISHES, GD, PER_HUNDREDTH, PSAT, SALTS, SERIES, SIGNAL, STOKES, STOKES_PHI, f, g, lineAt, type Route, type Salt,
} from "./isopiesticFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end" }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end" }): JSX.Element =>
  <text x={x} y={y} fontSize={11} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;
export const COLOR: Record<Salt, string> = { NaCl: HEAT, KCl: WORK, CaCl2: COLD };

// ---- 1. the size of the signal ------------------------------------------------------------------------

export function SignalFigure(): JSX.Element {
  const X = (m: number): number => 56 + (356 - 56) * (Math.log10(m) + 2) / 3, Y = (p: number): number => 238 - (238 - 26) * Math.log10(p) / 3;
  return (
    <Frame id="signal" caption={`Fall of the vapor pressure over NaCl solutions at 25 °C, from ${g(PSAT, 4)} Pa over pure water.  Each division is a factor of ten.  Below the dashed line the effect of the salt is smaller than that of 0.01 K.`}>
      <svg viewBox="0 0 384 280" style={wide(520)} role="img" aria-label="Lowering of the vapor pressure of water against the molality of NaCl on logarithmic axes">
        {[1, 10, 100, 1000].map((v) => <g key={v}><line x1={56} x2={356} y1={Y(v)} y2={Y(v)} stroke={DIM} strokeOpacity={0.3} /><T x={50} y={Y(v) + 4} anchor="end">{v}</T></g>)}
        {[0.01, 0.1, 1, 10].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={238} y2={242} stroke={INK} /><T x={X(v)} y={255}>{v}</T></g>)}
        <line x1={56} x2={356} y1={238} y2={238} stroke={INK} /><line x1={56} x2={56} y1={238} y2={26} stroke={INK} />
        <T x={20} y={14} anchor="start" fill={DIM}>fall of the vapor pressure, Pa</T><T x={356} y={272} anchor="end" fill={DIM}>molality of NaCl, mol/kg</T>
        <line x1={56} x2={356} y1={Y(PER_HUNDREDTH)} y2={Y(PER_HUNDREDTH)} stroke={LOSS} strokeWidth={1.6} strokeDasharray="5 4" /><L x={352} y={Y(PER_HUNDREDTH) - 6} anchor="end" fill={LOSS}>effect of 0.01 K: {f(PER_HUNDREDTH)} Pa</L>
        <path d={line(SIGNAL.map((s): Pt => [X(s.m), Y(s.pascal)]))} fill="none" stroke={HEAT} strokeWidth={2.2} />
        {SIGNAL.map((s) => <circle key={s.m} cx={X(s.m)} cy={Y(s.pascal)} r={3.4} fill={HEAT} stroke={PAPER} />)}
        {[0.1, 1].map((m) => { const s = SIGNAL.find((q) => q.m === m)!; return <L key={m} x={X(m) - 7} y={Y(s.pascal) - 7} anchor="end">{g(s.pascal)} Pa</L>; })}
      </svg>
    </Frame>
  );
}

// ---- 2. three dishes in one vessel ------------------------------------------------------------------------

export function DishesFigure({ start }: { start: number }): JSX.Element {
  const d = DISHES.find((x) => x.start === start)!, H = (w: number): number => 62 * w, base = 178, w = 84;
  return (
    <Frame id="dishes" caption={`Three dishes with the same mass of water and ${f(start, 1)} mol of salt per kilogram of it, drawn with the depth of water to scale.  Dashed: the level at the start.  Filled: the level when the vapor pressures have become equal.`}>
      <svg viewBox="0 0 396 292" style={wide(540)} role="img" aria-label={`Dishes of NaCl, KCl and calcium chloride that start at ${start} mol/kg: the water levels before and after isopiestic equilibrium`}>
        <rect x={6} y={6} width={384} height={206} rx={14} fill="none" stroke={INK} strokeWidth={2} />
        <T x={198} y={24} fill={DIM}>water vapor, no air</T>
        <path d={`M20,${base - 36}V204H376V${base - 36}${[272, 156, 40].map((x) => `H${x + w + 6}V${base + 4}H${x - 6}V${base - 36}`).join("")}H20Z`} fill={REJECT} opacity={0.45} />
        {SALTS.map((s, i) => {
          const x = 40 + i * 116, h = H(d.water[s.id]), c = COLOR[s.id], up = d.water[s.id] > 1;
          return (
            <g key={s.id} data-dish={s.id}>
              <rect x={x} y={base - h} width={w} height={h} fill={c} opacity={0.75} />
              <path d={`M${x},${base - 108}V${base}H${x + w}V${base - 108}`} fill="none" stroke={INK} strokeWidth={1.6} />
              <line x1={x} x2={x + w} y1={base - H(1)} y2={base - H(1)} stroke={INK} strokeDasharray="4 3" />
              {up ? <Thin from={[x + w / 2, 34]} to={[x + w / 2, base - h - 4]} color={c} width={1.8} /> : <Thin from={[x + w / 2, base - H(1) - 6]} to={[x + w / 2, 40]} color={c} width={1.8} />}
              <T x={x + w / 2} y={230} bold fill={c}>{s.name}</T>
              <T x={x + w / 2} y={246}>{f(start, 1)} → {f(d.m[s.id], 2)}</T>
              <T x={x + w / 2} y={266}>{f(d.awStart[s.id], 3)} → {f(d.aw, 3)}</T>
            </g>
          );
        })}
        <T x={198} y={285} fill={DIM}>upper row: molality, mol/kg; lower row: water activity</T>
      </svg>
    </Frame>
  );
}

// ---- 3. one level of water activity ----------------------------------------------------------------------------

export function LineFigure({ mRef }: { mRef: number }): JSX.Element {
  const X = scale(0, 6, 50, 366), Y = scale(0.74, 1, 236, 26), r = lineAt(mRef);
  return (
    <Frame id="isopiestic-line" caption={`Water activity against molality for three salts at 25 °C.  The horizontal line joins solutions that stay in balance when they share one vessel.  It is drawn at the water activity of NaCl at ${mRef} mol/kg.`}>
      <svg viewBox="0 0 384 280" style={wide(520)} role="img" aria-label="Water activity of NaCl, KCl and calcium chloride solutions against molality with one isopiestic line">
        <Axes x0={50} x1={366} y0={236} y1={26} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5, 6]} yt={[0.75, 0.8, 0.85, 0.9, 0.95, 1]} xname="molality, mol/kg" yname="water activity" />
        <line x1={50} x2={366} y1={Y(r.aw)} y2={Y(r.aw)} stroke={INK} strokeWidth={1.4} strokeDasharray="6 4" />
        {SALTS.map((s) => {
          const c = COLOR[s.id], m = r[s.id].m;
          return (
            <g key={s.id} data-salt={s.id}>
              <path d={line([[X(0), Y(1)], ...CURVES[s.id].filter((p) => p.aw >= 0.745).map((p): Pt => [X(p.m), Y(p.aw)])])} fill="none" stroke={c} strokeWidth={2.4} />
              <line x1={X(m)} x2={X(m)} y1={Y(r.aw)} y2={236} stroke={c} strokeDasharray="3 3" /><circle cx={X(m)} cy={Y(r.aw)} r={4.4} fill={c} stroke={PAPER} />
            </g>
          );
        })}
        <L x={X(2.62)} y={Y(0.812)} fill={COLD}>CaCl₂ {f(r.CaCl2.m, 2)}</L><L x={X(4.95)} y={Y(0.775)} fill={HEAT} anchor="end">NaCl {f(r.NaCl.m, 2)}</L><L x={X(4.45)} y={Y(0.878)} fill={WORK}>KCl {f(r.KCl.m, 2)}</L>
        <L x={364} y={Y(r.aw) - 7} anchor="end">{f(r.aw, 3)}</L>
      </svg>
    </Frame>
  );
}

// ---- 4. weighings turned into an osmotic coefficient ---------------------------------------------------------------

export function StokesFigure(): JSX.Element {
  const X = scale(0, 6.5, 50, 366), Y = scale(0.8, 1.8, 236, 26);
  return (
    <Frame id="stokes" caption="Osmotic coefficient at 25 °C.  Filled points: CaCl₂ from the weighings of Stokes.  Open points: the reference NaCl in the same vessel.  Each pair of points had one vapor pressure.  Lines: the engine.">
      <svg viewBox="0 0 384 280" style={wide(520)} role="img" aria-label="Osmotic coefficient of calcium chloride from isopiestic measurements against NaCl, with the engine's curves">
        <Axes x0={50} x1={366} y0={236} y1={26} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5, 6]} yt={[0.8, 1, 1.2, 1.4, 1.6, 1.8]} xname="molality, mol/kg" yname="osmotic coefficient" />
        <line x1={50} x2={366} y1={Y(1)} y2={Y(1)} stroke={INK} strokeWidth={1} />
        <path d={line(STOKES.map((r): Pt => [X(r.engineM), Y(r.enginePhi)]))} fill="none" stroke={COLD} strokeWidth={1.8} /><path d={line(STOKES.map((r): Pt => [X(r.mRef), Y(r.enginePhiRef)]))} fill="none" stroke={HEAT} strokeWidth={1.8} />
        {STOKES.filter((r) => r.mRef === 3.937).map((r) => <line key={r.mRef} x1={X(r.m)} x2={X(r.mRef)} y1={Y(r.phi)} y2={Y(r.phiRef)} stroke={DIM} strokeDasharray="4 3" />)}
        {STOKES.map((r) => <circle key={r.mRef} cx={X(r.mRef)} cy={Y(r.phiRef)} r={3.1} fill={PAPER} stroke={HEAT} strokeWidth={1.4} />)}
        {STOKES_PHI.map((r) => <circle key={r.m} cx={X(r.m)} cy={Y(r.phi)} r={3.1} fill={COLD} stroke={PAPER} strokeWidth={0.8} />)}
        <L x={X(1.55)} y={Y(1.5)} anchor="end" fill={COLD}>CaCl₂</L><L x={X(5.1)} y={Y(1.09)} fill={HEAT}>NaCl</L><L x={X(3.05)} y={Y(1.33)}>one vessel</L>
      </svg>
    </Frame>
  );
}

// ---- 5. the integral as an area ---------------------------------------------------------------------------------------

export function AreaFigure(): JSX.Element {
  const X = scale(0, 2.5, 50, 366), Y = scale(-0.85, 0.3, 236, 26), c = GD.curve, low = c.filter((p) => p.m <= 0.1), rest = c.filter((p) => p.m <= 1.001 && p.m >= low[low.length - 1]!.m), edge = Math.sqrt(0.1);
  const area = (p: readonly { x: number; g: number }[]): string => `${line([[X(p[0]!.x), Y(0)], ...p.map((q): Pt => [X(q.x), Y(q.g)])])}L${X(p[p.length - 1]!.x)},${Y(0)}Z`;
  return (
    <Frame id="integrand" caption="The integrand of ln γ± for NaCl against the square root of the molality.  The shaded area, counted as negative below zero, is the integral up to 1 mol/kg.  The darker part lies under 0.1 mol/kg, below the first isopiestic measurement.">
      <svg viewBox="0 0 384 280" style={wide(520)} role="img" aria-label="Integrand of the Gibbs-Duhem integral against the square root of the molality, area shaded up to one mole per kilogram">
        <path d={area(rest)} fill={FLOW} opacity={0.3} /><path d={area(low)} fill={LOSS} opacity={0.45} />
        <Axes x0={50} x1={366} y0={236} y1={26} X={X} Y={Y} xt={[0, 0.5, 1, 1.5, 2, 2.5]} yt={[-0.8, -0.6, -0.4, -0.2, 0, 0.2]} xname="square root of the molality" yname="2 (φ − 1) / x" grid={false} />
        <line x1={50} x2={366} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.2} />
        <path d={line(c.map((p): Pt => [X(p.x), Y(p.g)]))} fill="none" stroke={INK} strokeWidth={2} />
        <circle cx={X(0)} cy={Y(GD.limit)} r={4} fill={PAPER} stroke={LOSS} strokeWidth={1.8} /><L x={X(0) + 12} y={Y(GD.limit) + 6} fill={LOSS}>limiting law, {f(GD.limit, 2)}</L>
        <Thin from={[X(0.62), Y(0.17)]} to={[X(edge / 2), Y(-0.09)]} color={LOSS} /><L x={X(0.66)} y={Y(0.17) + 2} fill={LOSS}>below 0.1 mol/kg</L>
        <L x={X(1.05)} y={Y(-0.32)} fill={FLOW}>0.1 to 1 mol/kg</L>
      </svg>
    </Frame>
  );
}

// ---- 6. the coefficient that comes out ------------------------------------------------------------------------------------

export function GammaFigure(): JSX.Element {
  const X = scale(0, 6.2, 50, 366), Y = scale(0.6, 1, 236, 26);
  return (
    <Frame id="gamma" caption="Mean ionic activity coefficient of NaCl at 25 °C.  Line: the engine.  Open circles: from the integral over the osmotic coefficient.  Points: evaluated from measurements by Hamer and Wu.">
      <svg viewBox="0 0 384 280" style={wide(520)} role="img" aria-label="Mean ionic activity coefficient of NaCl against molality: engine, integral and evaluated measurements">
        <Axes x0={50} x1={366} y0={236} y1={26} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5, 6]} yt={[0.6, 0.7, 0.8, 0.9, 1]} xname="molality, mol/kg" yname="mean activity coefficient" />
        <path d={line([[X(0), Y(1)], ...GD.curve.map((p): Pt => [X(p.m), Y(p.gamma)])])} fill="none" stroke={HEAT} strokeWidth={2.2} />
        {GD.rows.map((r) => <g key={r.m}><circle cx={X(r.m)} cy={Y(r.gammaGD)} r={6.4} fill="none" stroke={FLOW} strokeWidth={1.8} /><circle cx={X(r.m)} cy={Y(r.gammaMeasured)} r={2.8} fill={INK} /></g>)}
      </svg>
      <Key items={[{ color: HEAT, name: "engine" }, { color: FLOW, name: "integral of φ" }, { color: INK, name: "Hamer and Wu" }]} />
    </Frame>
  );
}

// ---- 7. who measured where ------------------------------------------------------------------------------------------------------

export const ROUTE: Record<Route, { color: string; name: string }> = { cell: { color: FLOW, name: "voltage of a cell" }, vapor: { color: REJECT, name: "vapor pressure" }, isopiestic: { color: COLD, name: "isopiestic comparison" } };
export function RangesFigure(): JSX.Element {
  const X = (m: number): number => 116 + (374 - 116) * (Math.log10(m) + 3) / 4, row = 22, y1 = 14 + SERIES.length * row;
  return (
    <Frame id="ranges" caption="Molality range of ten series of measurements on NaCl at 25 °C, chosen from the list of Hamer and Wu.  All the isopiestic series of that list start at 0.1 mol/kg (dashed).">
      <svg viewBox="0 0 390 278" style={wide(540)} role="img" aria-label="Bars of the molality range covered by cells, vapor pressure and isopiestic measurements on NaCl">
        {SERIES.map((s, i) => <g key={s.who} data-series={s.who}><T x={110} y={24 + i * row} anchor="end">{s.who}</T><rect x={X(s.lo)} y={13 + i * row} width={X(s.hi) - X(s.lo)} height={14} fill={ROUTE[s.route].color} /></g>)}
        <line x1={X(0.1)} x2={X(0.1)} y1={6} y2={y1} stroke={INK} strokeDasharray="4 3" />
        <line x1={116} x2={374} y1={y1} y2={y1} stroke={INK} />{[0.001, 0.01, 0.1, 1, 10].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={y1} y2={y1 + 4} stroke={INK} /><T x={X(v)} y={y1 + 17}>{v}</T></g>)}
        <T x={374} y={y1 + 34} anchor="end" fill={DIM}>molality of NaCl, mol/kg</T>
      </svg>
      <Key items={Object.values(ROUTE)} />
    </Frame>
  );
}

export const FIGURE_IDS = ["signal", "dishes", "isopiestic-line", "stokes", "integrand", "gamma", "ranges"] as const;
