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
  DiffusionFilmsFigures -- the drawings of the chapter `diffusion-and-films`
  (BACKLOG C1062), plain SVG on the shared marks.  Every point is a recorded row
  of diffusionFilmsTable.json; lines between and through them are the page's
  arithmetic of diffusionFilmsFacts.ts.  Every drawing is 300 units wide or less, so
  that its letters stay at 12 pixels or more on a page of 390 (BACKLOG C1096).
\*---------------------------------------------------------------------------*/

import {
  CELL, D_GAS, D_LIQUID, D_PORE, FILMS, GAS, HELD, LIQ, MEASURED, MIX, NAME, PAIRS, PICTURES, RECOMMENDED, SOLUTES, THICKNESSES, YEAR, cloud,
  density, deviation, f, filmLength, gasDp, heldAt, pairName, reach, type IonId, type PairId, type PictureId,
} from "./diffusionFilmsFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, REJECT, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const log = (d0: number, d1: number, r0: number, r1: number) => { const s = scale(Math.log10(d0), Math.log10(d1), r0, r1); return (v: number): number => s(Math.log10(v)); };
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start", size = 11 }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;
const Dot = ({ p, color, r = 3.6, hollow = false, id }: { p: Pt; color: string; r?: number; hollow?: boolean; id?: string }): JSX.Element =>
  <circle cx={p[0]} cy={p[1]} r={r} fill={hollow ? PAPER : color} stroke={hollow ? color : PAPER} strokeWidth={hollow ? 2 : 1} data-dot={id} />;

/** Named ticks of a logarithmic axis: [value, name]. */
const Ticks = ({ at, x, y }: { at: readonly (readonly [number, string])[]; x?: { of: (v: number) => number; y0: number; y1: number }; y?: { of: (v: number) => number; x0: number; x1: number } }): JSX.Element => (
  <g>{at.map(([v, name]) => (x
    ? <g key={name}><line x1={x.of(v)} x2={x.of(v)} y1={x.y1} y2={x.y0 + 4} stroke={DIM} strokeOpacity={0.3} /><T x={x.of(v)} y={x.y0 + 16}>{name}</T></g>
    : <g key={name}><line x1={y!.x0 - 4} x2={y!.x1} y1={y!.of(v)} y2={y!.of(v)} stroke={DIM} strokeOpacity={0.3} /><T x={y!.x0 - 7} y={y!.of(v) + 4} anchor="end">{name}</T></g>))}</g>
);
const Box2 = ({ x0, x1, y0, y1 }: { x0: number; x1: number; y0: number; y1: number }): JSX.Element =>
  <g><line x1={x0} x2={x1} y1={y0} y2={y0} stroke={INK} /><line x1={x0} x2={x0} y1={y0} y2={y1} stroke={INK} /></g>;

// ---- 1. a cloud of walkers -------------------------------------------------------------------------------------

/** Where many walkers with the coin stand after n steps: the whole cloud on one axis, with the root of the mean square on both sides. */
export function CloudFigure({ n }: { n: number }): JSX.Element {
  const x0 = 34, x1 = 290, y0 = 206, y1 = 30, X = scale(-30, 30, x0, x1), Y = scale(0, 50, y0, y1), c = cloud(n), half = Math.max(1.6, X(1) - X(0) - 0.6);
  return (
    <Frame id="cloud" caption={`Where the walkers stand after ${n} ${n === 1 ? "step" : "steps"}, in percent of all walks.  Red lines: the root of the mean square on both sides of the start.  The axes stay the same for every number of steps.`}>
      <svg viewBox="0 0 300 246" style={wide(500)} role="img" aria-label={`Share of the walkers at each distance after ${n} steps, with the start in the middle`} data-steps={n}>
        <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={[-30, -20, -10, 0, 10, 20, 30]} yt={[0, 10, 20, 30, 40, 50]} xname="distance from the start, in steps" yname="walkers, %" />
        {c.at.filter(([, p]) => p > 0.02).map(([x, p]) => <rect key={x} x={X(x) - half} width={2 * half} y={Y(p)} height={y0 - Y(p)} fill={COLD} fillOpacity={0.75} data-at={x} data-share={p} />)}
        {[-c.rms, c.rms].map((v) => <line key={v} x1={X(v)} x2={X(v)} y1={y0} y2={y1 + 6} stroke={LOSS} strokeWidth={2} strokeDasharray="6 4" data-rms={v} />)}
        <line x1={X(0)} x2={X(0)} y1={y0} y2={y1 + 6} stroke={INK} strokeOpacity={0.6} /><L x={X(0)} y={y1 + 2} anchor="middle">start</L>
        <L x={X(c.rms) + 5} y={y1 + 16} fill={LOSS}>{f(c.rms, 0)} {n === 1 ? "step" : "steps"}</L>
      </svg>
    </Frame>
  );
}

// ---- 1b. distance against time ------------------------------------------------------------------------------

export const REACH_LINES = [
  { id: "gas", name: "vapor in air", D: D_GAS, color: HEAT },
  { id: "liquid", name: "solute in water", D: D_LIQUID, color: COLD },
  { id: "pore", name: "in wet pores", D: D_PORE, color: REJECT },
] as const;

export function ReachFigure({ t }: { t: number }): JSX.Element {
  const x0 = 50, x1 = 280, y0 = 270, y1 = 28, X = log(1e-3, YEAR, x0, x1), Y = log(1e-7, 100, y0, y1);
  return (
    <Frame id="reach" caption="Distance covered by diffusion against time, both on logarithmic scales.  The dots stand at the time chosen above.  Dashed level lines: a film of 10 µm, 1 mm, 1 m.">
      <svg viewBox="0 0 300 308" style={wide(520)} role="img" aria-label="Three parallel lines of diffusion distance against time, for a vapor in air, a solute in water and a solute in wet pores">
        <Ticks x={{ of: X, y0, y1 }} at={[[1e-3, "1 ms"], [1, "1 s"], [60, "1 min"], [3600, "1 h"], [86400, "1 day"], [YEAR, "1 year"]]} />
        <Ticks y={{ of: Y, x0, x1 }} at={[[1e-7, "0.1 µm"], [1e-6, "1 µm"], [1e-4, "0.1 mm"], [0.01, "1 cm"], [0.1, "10 cm"], [10, "10 m"], [100, "100 m"]]} />
        {([[1e-5, "10 µm"], [1e-3, "1 mm"], [1, "1 m"]] as const).map(([v, name]) => <g key={name}><line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} stroke={INK} strokeWidth={1.2} strokeDasharray="5 4" /><T x={x0 - 7} y={Y(v) + 4} anchor="end" bold>{name}</T></g>)}
        <Box2 x0={x0} x1={x1} y0={y0} y1={y1} />
        <T x={x0 - 44} y={y1 - 12} anchor="start" fill={DIM}>distance</T><T x={x1} y={y0 + 32} anchor="end" fill={DIM}>time</T>
        {REACH_LINES.map((q) => <path key={q.id} d={line([1e-3, YEAR].map((s): Pt => [X(s), Y(reach(q.D, s))]))} stroke={q.color} strokeWidth={2.4} strokeDasharray={q.id === "pore" ? "7 4" : undefined} data-line={q.id} />)}
        <line x1={X(t)} x2={X(t)} y1={y0} y2={y1} stroke={INK} strokeOpacity={0.55} />
        {REACH_LINES.map((q) => <Dot key={q.id} p={[X(t), Y(reach(q.D, t))]} color={q.color} r={5} id={q.id} />)}
      </svg>
      <Key items={REACH_LINES.map((q) => ({ color: q.color, name: q.id === "pore" ? `${q.name} (dashed)` : q.name }))} />
    </Frame>
  );
}

// ---- 2. twelve gas pairs -------------------------------------------------------------------------------------

const GROUPS: readonly { name: string; of: readonly PairId[]; color: string }[] = [
  { name: "H₂ with water", of: ["water-H2"], color: HEAT }, { name: "H₂ with N₂, air, CH₄", of: ["H2-N2", "H2-air", "H2-CH4"], color: HEAT },
  { name: "water in air", of: ["water-air"], color: COLD }, { name: "CH₄-air, O₂-N₂, CO-N₂", of: ["CH4-air", "O2-N2", "CO-N2"], color: FLOW },
  { name: "CO₂ in N₂, in air", of: ["CO2-N2", "CO2-air"], color: WORK }, { name: "acetone in air", of: ["acetone-air"], color: REJECT }, { name: "toluene in air", of: ["toluene-air"], color: INK },
];
export function GasFigure(): JSX.Element {
  const x0 = 34, x1 = 164, y0 = 330, y1 = 28, X = scale(0, 200, x0, x1), Y = log(5e-6, 3e-4, y0, y1);
  return (
    <Frame id="gas" caption={`Diffusivity of ${PAIRS.length} gas pairs at 1 atm against temperature, on a logarithmic scale.  One color for pairs that lie close together.`}>
      <svg viewBox="0 0 300 368" style={wide(520)} role="img" aria-label="Twelve parallel curves of gas diffusivity against temperature between 0 and 200 degrees Celsius">
        <Ticks x={{ of: X, y0, y1 }} at={[0, 100, 200].map((v) => [v, String(v)] as const)} />
        <Ticks y={{ of: Y, x0, x1 }} at={[5, 10, 20, 50, 100, 200].map((v) => [v * 1e-6, f(v / 10, v < 10 ? 1 : 0)] as const)} />
        <Box2 x0={x0} x1={x1} y0={y0} y1={y1} /><T x={6} y={y1 - 12} anchor="start" fill={DIM}>D, 10⁻⁵ m²/s</T><T x={x1} y={y0 + 32} anchor="end" fill={DIM}>temperature, °C</T>
        {GROUPS.map((q) => (
          <g key={q.name}>
            {q.of.map((p) => <path key={p} d={line(GAS.T.map((t, i): Pt => [X(t - 273.15), Y(GAS.pairs[p].D[i]!)]))} fill="none" stroke={q.color} strokeWidth={2} data-pair={p} />)}
            <L x={x1 + 5} y={Y(Math.exp(q.of.reduce((s, p) => s + Math.log(GAS.pairs[p].D[GAS.T.length - 1]!), 0) / q.of.length)) + 4} fill={q.color}>{q.name}</L>
          </g>
        ))}
      </svg>
    </Frame>
  );
}

// ---- 3. pressure ----------------------------------------------------------------------------------------------

export function PressureFigure(): JSX.Element {
  const x0 = 38, x1 = 290, y0 = 250, y1 = 28, bars = [1e4, 1e5, 1e6, 1e7], X = log(7e3, 1.4e7, x0, x1), Y = log(6e-3, 160, y0, y1), one = 1e5, D1 = gasDp("water-air", one), c1 = density(one);
  const rows = [
    { id: "c", name: "moles per m³, c", color: COLD, v: (P: number) => density(P) / c1 }, { id: "D", name: "diffusivity, D", color: HEAT, v: (P: number) => gasDp("water-air", P) / D1 }, { id: "cD", name: "product, c D", color: INK, v: (P: number) => (density(P) * gasDp("water-air", P)) / (c1 * D1) },
  ];
  return (
    <Frame id="pressure" caption="Water vapor in air at 25 °C.  Each quantity is divided by its value at 1 bar.  Hollow: the ideal gas and the correlation continued to 100 bar, where neither was made to hold.">
      <svg viewBox="0 0 300 288" style={wide(500)} role="img" aria-label="Concentration rising, diffusivity falling and their product constant between 0.1 and 100 bar">
        <Ticks x={{ of: X, y0, y1 }} at={bars.map((P) => [P, `${P / 1e5} bar`] as const)} /><Ticks y={{ of: Y, x0, x1 }} at={[[0.01, "0.01"], [0.1, "0.1"], [1, "1"], [10, "10"], [100, "100"]]} />
        <Box2 x0={x0} x1={x1} y0={y0} y1={y1} /><T x={6} y={y1 - 12} anchor="start" fill={DIM}>value at 1 bar = 1</T><T x={x1} y={y0 + 32} anchor="end" fill={DIM}>pressure</T>
        {rows.map((q) => (
          <g key={q.id}>
            <path d={line(bars.map((P): Pt => [X(P), Y(q.v(P))]))} fill="none" stroke={q.color} strokeWidth={2.4} data-line={q.id} />
            {bars.map((P) => <Dot key={P} p={[X(P), Y(q.v(P))]} color={q.color} r={4.4} hollow={P > 1e6} id={q.id} />)}
          </g>
        ))}
      </svg>
      <Key items={rows.map((q) => ({ color: q.color, name: q.name }))} />
    </Frame>
  );
}

// ---- 4. liquids against T / mu -----------------------------------------------------------------------------------

export function LiquidFigure(): JSX.Element {
  const x0 = 30, x1 = 240, y0 = 280, y1 = 28, X = scale(0, 1050, x0, x1), Y = scale(0, 6, y0, y1), q = LIQ.T.map((t, i) => t / (1e3 * LIQ.mu[i]!)), top = q.length - 1;
  const colors = [COLD, FLOW, HEAT, WORK, INK];
  const temps = [278.15, 298.15, 323.15, 353.15];
  return (
    <Frame id="liquid" caption="Diffusivity of five solutes in water against temperature over viscosity, from 5 to 80 °C.  The thin lines run through the origin.">
      <svg viewBox="0 0 300 318" style={wide(520)} role="img" aria-label="Five straight lines through the origin: diffusivity in water against temperature divided by viscosity">
        <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={[0, 200, 400, 600, 800, 1000]} yt={[0, 1, 2, 3, 4, 5]} xname="T/µ, K/(mPa s)" yname="D⁰, 10⁻⁹ m²/s" />
        {temps.map((t) => { const x = X(q[LIQ.T.indexOf(t)]!); return <g key={t}><line x1={x} x2={x} y1={y0} y2={y1 + 14} stroke={DIM} strokeDasharray="3 4" /><T x={x} y={y1 + 8} fill={DIM}>{f(t - 273.15, 0)} °C</T></g>; })}
        {SOLUTES.map((s, k) => {
          const D = LIQ.inWater[s];
          return (
            <g key={s}>
              <line x1={X(0)} y1={Y(0)} x2={X(q[top]!)} y2={Y(1e9 * D[top]!)} stroke={colors[k]} strokeWidth={1.2} strokeOpacity={0.7} />
              {D.map((v, i) => <Dot key={i} p={[X(q[i]!), Y(1e9 * v)]} color={colors[k]!} r={3.2} id={s} />)}
              <L x={X(q[top]!) + 8} y={Y(1e9 * D[top]!) + 4} fill={colors[k]}>{s}</L>
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}

// ---- 5. estimate against measurement ----------------------------------------------------------------------------------

export function HeldFigure(): JSX.Element {
  const x0 = 142, x1 = 290, top = 52, h = 23, X = scale(-15, 25, x0, x1), liquids = MEASURED, y = (i: number): number => top + i * h + (i >= HELD.length ? 26 : 0), bottom = y(HELD.length + liquids.length - 1) + 16;
  return (
    <Frame id="held" caption="Deviation of each estimate: 100 × (estimate/measured − 1).  Gray bars: the uncertainty that Marrero and Mason give to their value near room temperature.  Gases by the correlation of Fuller, liquids by that of Wilke and Chang.">
      <svg viewBox={`0 0 300 ${bottom + 36}`} style={wide(520)} role="img" aria-label="Deviation of nine gas and three liquid diffusivity estimates from measured values">
        {[-15, -10, -5, 0, 5, 10, 15, 20, 25].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={top - 14} y2={bottom} stroke={v === 0 ? INK : DIM} strokeOpacity={v === 0 ? 1 : 0.3} strokeWidth={v === 0 ? 1.4 : 1} />{v % 10 === 0 && <T x={X(v)} y={bottom + 14}>{v > 0 ? `+${v}` : f(v, 0)}</T>}</g>)}
        <T x={4} y={top - 20} anchor="start" bold>gases at 1 atm</T><T x={4} y={y(HELD.length) - 19} anchor="start" bold>liquids</T><T x={x1} y={bottom + 30} anchor="end" fill={DIM}>deviation, %</T>
        {HELD.map((p, i) => {
          const b = RECOMMENDED["298.15"][p].band;
          return (
            <g key={p}>
              <T x={4} y={y(i) + 4} anchor="start">{pairName(p)}</T><rect x={X(-b)} width={X(b) - X(-b)} y={y(i) - 5} height={10} fill={REJECT} opacity={0.35} data-band={b} />
              <Dot p={[X(heldAt(p, 448.15)), y(i)]} color={HEAT} hollow r={4} id="hot" /><Dot p={[X(heldAt(p, 298.15)), y(i)]} color={COLD} r={4.4} id="room" />
            </g>
          );
        })}
        {liquids.map((m, k) => {
          const i = HELD.length + k, d = deviation(m.estimate, m.measured), out = d > 25;
          return (
            <g key={k}>
              <T x={4} y={y(i) + 4} anchor="start">{NAME[m.solute]} in {NAME[m.solvent]}, {f(m.T - 273.15, 0)} °C</T>
              {out ? <g data-outside=""><Thin from={[X(13), y(i)]} to={[X(25) + 7, y(i)]} color={LOSS} width={2} /><L x={X(12)} y={y(i) + 4} anchor="end" fill={LOSS}>+{f(d, 0)} %, outside</L></g> : <Dot p={[X(d), y(i)]} color={COLD} r={4.4} id="liquid" />}
            </g>
          );
        })}
      </svg>
      <Key items={[{ color: COLD, name: "25 °C, or the temperature named" }, { color: HEAT, name: "175 °C (hollow)" }, { color: REJECT, name: "uncertainty of the measured value" }]} />
    </Frame>
  );
}

// ---- 6. the mixture ---------------------------------------------------------------------------------------------------

export function MixtureFigure(): JSX.Element {
  const x0 = 30, x1 = 288, y0 = 250, y1 = 28, X = scale(0, 1, x0, x1), Y = scale(3, 9, y0, y1), [a, b] = [MIX.ends[0]! * 1e9, MIX.ends[1]! * 1e9];
  const rules = [{ id: "CaldwellBabb", name: "Caldwell and Babb", color: HEAT }, { id: "AndersonBabb", name: "Anderson and Babb", color: FLOW }, { id: "Vignes", name: "Vignes; Leffler and Cullinan", color: COLD }] as const;
  return (
    <Frame id="mixture" caption={`Diffusivity in a mixture of methanol and water at ${f(MIX.T - 273.15, 0)} °C by four rules between the same two ends.  Hollow: the ends, traces of one liquid in the other.`}>
      <svg viewBox="0 0 300 288" style={wide(500)} role="img" aria-label="Three curves of the diffusivity of methanol and water against composition between two common ends">
        <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={[0, 0.2, 0.4, 0.6, 0.8, 1]} yt={[3, 4, 5, 6, 7, 8, 9]} xname="mole fraction of methanol" yname="D, 10⁻⁹ m²/s" />
        {rules.map((r) => <path key={r.id} d={line([[X(0), Y(a)], ...MIX.x.map((x, i): Pt => [X(x), Y(1e9 * MIX.rules[r.id][i]!)]), [X(1), Y(b)]])} fill="none" stroke={r.color} strokeWidth={2.2} data-rule={r.id} />)}
        <Dot p={[X(0), Y(a)]} color={INK} hollow r={4.4} /><Dot p={[X(1), Y(b)]} color={INK} hollow r={4.4} /><L x={X(0.05)} y={Y(3.25)}>methanol in water</L><L x={X(0.94)} y={Y(8.78)} anchor="end">water in methanol</L>
      </svg>
      <Key items={rules.map((r) => ({ color: r.color, name: r.name }))} />
    </Frame>
  );
}

// ---- 7. the scale of the films ------------------------------------------------------------------------------------------

export function ScaleFigure(): JSX.Element {
  const x0 = 10, x1 = 282, row = 32, axis = 16 + THICKNESSES.length * row, X = log(1e-6, 1.4e-3, x0, x1);
  return (
    <Frame id="scale" caption="Film thicknesses D/k on one logarithmic scale.  Packings: 20 m/h of water and nitrogen at 1 m/s, for a solute of 2 × 10⁻⁹ m²/s in the liquid and 2 × 10⁻⁵ m²/s in the gas.  Stirred cell: three solutes at one stirring speed.">
      <svg viewBox={`0 0 300 ${axis + 42}`} style={wide(520)} role="img" aria-label="Seven film thicknesses between seven micrometers and eight tenths of a millimeter on a logarithmic scale">
        {([[1e-6, "1 µm"], [1e-5, "10 µm"], [1e-4, "0.1 mm"], [1e-3, "1 mm"]] as const).map(([v, n]) => <g key={n}><line x1={X(v)} x2={X(v)} y1={8} y2={axis + 5} stroke={DIM} strokeOpacity={0.35} /><T x={v === 1e-6 ? X(v) + 6 : X(v)} y={axis + 19}>{n}</T></g>)}
        <line x1={x0} x2={x1} y1={axis} y2={axis} stroke={INK} /><T x={x1} y={axis + 36} anchor="end" fill={DIM}>film thickness</T>
        {THICKNESSES.map((q, i) => { const y = 18 + i * row, color = q.phase === "gas" ? HEAT : COLD; return (
          <g key={q.id}>
            <L x={x0 + 4} y={y}>{q.name}: {filmLength(q.d)}</L>
            <line x1={x0} x2={X(q.d)} y1={y + 9} y2={y + 9} stroke={color} strokeWidth={8} strokeOpacity={0.8} data-film={q.id} data-micro={(q.d * 1e6).toFixed(2)} />
          </g>); })}
      </svg>
      <Key items={[{ color: COLD, name: "in a liquid" }, { color: HEAT, name: "in a gas" }]} />
    </Frame>
  );
}

// ---- 8. three pictures ------------------------------------------------------------------------------------------------------

export function PicturesFigure({ picture }: { picture: PictureId }): JSX.Element {
  const x0 = 26, x1 = 192, y0 = 226, y1 = 28, X = log(0.9, 7, x0, x1), Y = log(0.9, 7, y0, y1), M = FILMS.Mellapak, ions: readonly IonId[] = ["dye", "Na", "Cl"], first = CELL.ions.dye;
  const series = [
    { id: "kL", name: "packing, liquid side", color: COLD, p: M.DL.map((d, i): [number, number] => [d / M.DL[0]!, M.kL[i]! / M.kL[0]!]) },
    { id: "kG", name: "packing, gas side", color: HEAT, p: M.DG.map((d, i): [number, number] => [d / M.DG[0]!, M.kG[i]! / M.kG[0]!]) },
    { id: "cell", name: "stirred cell", color: FLOW, p: ions.map((k): [number, number] => [CELL.ions[k].D / first.D, CELL.ions[k].k / first.k]) },
  ];
  return (
    <Frame id="pictures" caption="How the coefficient grows with the diffusivity in three laws, each divided by its first point, on logarithmic scales.  Lines: the three pictures; the chosen one is thick.">
      <svg viewBox="0 0 300 264" style={wide(520)} role="img" aria-label="Coefficient against diffusivity, both relative to a first point, with lines of slope 1, 2/3 and 1/2">
        <Ticks x={{ of: X, y0, y1 }} at={[1, 2, 3, 4, 5, 6].map((v) => [v, String(v)] as const)} /><Ticks y={{ of: Y, x0, x1 }} at={[1, 2, 3, 4, 5, 6].map((v) => [v, String(v)] as const)} />
        <Box2 x0={x0} x1={x1} y0={y0} y1={y1} /><T x={6} y={y1 - 12} anchor="start" fill={DIM}>k over its first value</T><T x={x1} y={y0 + 32} anchor="end" fill={DIM}>D over its first value</T>
        {PICTURES.map((q) => { const on = q.id === picture, end = 6.2; return (
          <g key={q.id}>
            <line x1={X(1)} y1={Y(1)} x2={X(end)} y2={Y(end ** q.n)} stroke={on ? INK : DIM} strokeWidth={on ? 3 : 1.2} strokeDasharray={on ? undefined : "5 4"} data-slope={q.id} data-on={on ? "" : undefined} />
            <L x={x1 + 4} y={Y(end ** q.n) + 4} fill={on ? INK : DIM}>{q.name}, {q.power}</L>
          </g>); })}
        {series.map((s) => s.p.map((v, i) => <Dot key={`${s.id}${i}`} p={[X(v[0]), Y(v[1])]} color={s.color} r={i === 0 ? 4 : 5} id={s.id} />))}
      </svg>
      <Key items={series.map((s) => ({ color: s.color, name: s.name }))} />
    </Frame>
  );
}
