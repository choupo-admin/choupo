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
/*---------------------------------------------------------------------------*\
  ReactiveAbsorptionFigures -- the drawings of the chapter `reactive-absorption`
  (BACKLOG C1065), plain SVG on the shared marks.  Every length that stands for
  a quantity and every printed number comes from reactiveAbsorptionFacts.ts.
  The curve inside the film is the profile that the engine prints for the top
  cell (filmProfile.csv); the two slopes and the reaction depth are the page's.
  Every drawing is 300 units wide, so that its letters stay at 12 pixels or more on
  a page of 390 (BACKLOG C1096).
\*---------------------------------------------------------------------------*/

import {
  BASE, C0, CLOUD, FACTORED, GAS_NTU, HEIGHTS, KX, KX_BULK, LADDER, LIQUID_BED, NO_REACTION, PROFILE, T1_BAND, T7, WITHOUT, WITH_NUMBER, FILM_STRENGTHS, deviation, depth, f, filmPart, g, gasFilmCeiling, gasLeft, haOf, liquidRun, paper, recovery, regime, run, short, solved, thickness, threeFilms, upperFace, type Cell,
} from "./reactiveAbsorptionFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const logScale = (d0: number, d1: number, r0: number, r1: number) => { const s = scale(Math.log10(d0), Math.log10(d1), r0, r1); return (v: number): number => s(Math.log10(v)); };
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11, bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;

// ---- 1. the ladder ------------------------------------------------------------------------------------

const pct = (v: number): string => (v > 99 ? f(v, 4) : v < 1 ? f(v, 2) : f(v));
export function LadderFigure(): JSX.Element {
  const X = logScale(0.1, 100, 8, 280), row = 44, color = [COLD, REJECT, FLOW, FLOW, HEAT], y0 = 22 + LADDER.length * row;
  return (
    <Frame id="ladder" caption="Share of the CO₂ caught by one tower, 3 m high, with the same flows.  Each vertical line stands for ten times the one before it.  The second bar is a calculation with the reaction in the bulk liquid and none in the film, which no real liquid can do.  The last bar is a liquid that offers no resistance at all.">
      <svg viewBox={`0 0 300 ${y0 + 34}`} style={wide(500)} role="img" aria-label="Recovery of carbon dioxide for five liquids, logarithmic scale">
        {[0.1, 1, 10, 100].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={8} y2={y0} stroke={DIM} strokeOpacity={0.35} /><T x={X(v)} y={y0 + 15}>{String(v)}</T></g>)}
        <T x={290} y={y0 + 30} anchor="end" fill={DIM}>CO₂ caught, %</T>
        {LADDER.map((r, i) => (
          <g key={r.id} data-rung={r.id} data-rec={r.rec}>
            <L x={10} y={20 + i * row}>{r.name}</L><rect x={8} y={25 + i * row} width={X(r.rec) - 8} height={18} fill={color[i]} opacity={i === 1 ? 0.7 : 0.9} />
            {r.rec > 30 ? <T x={X(r.rec) - 8} y={38 + i * row} anchor="end" fill={PAPER} bold>{pct(r.rec)} %</T> : <L x={X(r.rec) + 7} y={38 + i * row} bold>{pct(r.rec)} %</L>}
          </g>
        ))}
      </svg>
    </Frame>
  );
}

// ---- 1b. three films on the same axes --------------------------------------------------------------------------------

/** Free CO2 across the liquid film at the bottom of three towers, and the flux that each slope at the surface carries. */
export function ThreeFilmsFigure({ id }: { id: string }): JSX.Element {
  const q = threeFilms(id), um = 1e6 * q.thickness, X = scale(0, um, 36, 288), Y = scale(0, 0.4, 232, 34), ends = (w: { cI: number; cB: number }): string => line([[X(0), Y(w.cI)], [X(um), Y(w.cB)]]);
  const J = scale(0, Math.max(...FILM_STRENGTHS.map((s) => threeFilms(s.id).film.J)), 0, 226), rows = [{ w: q.water, name: "water, nearly full", color: COLD }, { w: q.bulk, name: "reaction in the bulk only", color: REJECT }, { w: q.film, name: "reaction in the film too", color: FLOW }] as const;
  return (
    <Frame id="three-films" caption="Free CO₂ from the surface (left) to the bulk (right) of the liquid film, at the bottom of three towers where the gas enters with 1 % CO₂.  Solid curve: printed by the simulator inside the film.  Long dashes: a film without reaction, where the way is a straight line; the page draws it between two ends taken from the runs.  Red: the slope at the surface, continued.  Bars: the CO₂ that enters each square meter, in proportion to that slope.">
      <svg viewBox="0 0 300 398" style={wide(500)} role="img" aria-label="Free carbon dioxide across the liquid film for water, for a reaction in the bulk only and for a reaction in the film, with the flux of each" data-strength={id}>
        <Axes x0={36} x1={288} y0={232} y1={34} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5, 6, 7]} yt={[0, 0.1, 0.2, 0.3, 0.4]} xname="distance from the surface, µm" yname="free CO₂, mol/m³" grid={false} />
        <line x1={288} x2={288} y1={34} y2={232} stroke={INK} strokeDasharray="4 3" /><L x={284} y={48} anchor="end" fill={DIM}>bulk</L>
        <path d={ends(q.water)} stroke={COLD} strokeWidth={2.6} strokeDasharray="9 5" fill="none" data-film-line="water" /><path d={ends(q.bulk)} stroke={REJECT} strokeWidth={2.6} strokeDasharray="9 5" fill="none" data-film-line="bulk" />
        <line x1={X(0)} y1={Y(q.film.cI)} x2={X(um / q.E)} y2={Y(0)} stroke={LOSS} strokeWidth={2} strokeDasharray="4 3" data-tangent={q.E} />
        <path d={line(q.film.profile!.map((p): Pt => [X(p.s * um), Y(p.CO2)]))} stroke={FLOW} strokeWidth={3} fill="none" data-film-line="film" data-points={q.film.profile!.length} />
        <L x={X(1.6)} y={Y(q.water.cI) - 8} fill={COLD} bold>water: level, almost no flux</L><L x={X(3.1)} y={Y(0.225)} bold>reaction in the bulk only</L><L x={X(q.E < 6 ? 2.8 : 1.9)} y={Y(q.E < 6 ? 0.088 : 0.045)} fill={FLOW} bold>in the film too</L>
        <T x={8} y={284} anchor="start" bold>CO₂ into the liquid, mmol/(m² s)</T>
        {rows.map((v, i) => { const y = 300 + i * 32, w = J(v.w.J); return (
          <g key={v.w.id} data-flux={v.w.id} data-j={v.w.J}><T x={8} y={y + 2} anchor="start">{v.name}</T><rect x={8} y={y + 7} width={Math.max(1, w)} height={11} fill={v.color} /><T x={8 + Math.max(1, w) + 6} y={y + 17} anchor="start" bold>{v.w.J < 1e-6 ? "below 0.001" : f(1000 * v.w.J, 3)}</T></g>); })}
      </svg>
    </Frame>
  );
}

// ---- 2. the resistance, shared ----------------------------------------------------------------------------

export const SHARES: readonly { id: string; name: string; gas: number }[] = [
  { id: "bulk", name: "0.5 mol/kg, no reaction in the film", gas: run("bulk-3").gasShare! }, { id: "film", name: "0.5 mol/kg, the shipped tower", gas: C0.share },
  { id: "four", name: "4 mol/kg", gas: solved("m-4").cells[0]!.share }, { id: "lab", name: "laboratory column, 2 mol/L", gas: T7.cells[0]!.share },
];
export function ShareFigure(): JSX.Element {
  const X = scale(0, 1, 8, 292), row = 50;
  return (
    <Frame id="shares" caption="How the resistance to the transfer is divided at the top of four beds.  Each bar is the whole resistance of its own bed, so the lengths compare shares and not sizes.">
      <svg viewBox={`0 0 300 ${row * SHARES.length + 8}`} style={wide(500)} role="img" aria-label="Share of the gas film and of the liquid film in the resistance at the top of four beds">
        {SHARES.map((s, i) => (
          <g key={s.id} data-share={s.id} data-gas={s.gas}>
            <T x={8} y={18 + i * row} anchor="start">{s.name}</T>
            <rect x={X(0)} y={24 + i * row} width={X(s.gas) - X(0)} height={20} fill={HEAT} /><rect x={X(s.gas)} y={24 + i * row} width={X(1) - X(s.gas)} height={20} fill={COLD} opacity={0.8} />
            {s.gas > 0.3 && <T x={X(s.gas / 2)} y={38 + i * row} fill={PAPER} bold>gas film {f(100 * s.gas, 0)} %</T>}
            <T x={X(s.gas > 0.3 ? (1 + s.gas) / 2 : 0.55)} y={38 + i * row} fill={PAPER} bold>liquid film {f(100 * (1 - s.gas), s.gas > 0.3 ? 0 : 1)} %{s.gas > 0.3 ? "" : `, gas film ${f(100 * s.gas)} %`}</T>
          </g>
        ))}
      </svg>
    </Frame>
  );
}

// ---- 3. the film, its ends and its slopes ---------------------------------------------------------------------

export function FilmFigure(): JSX.Element {
  const um = thickness(C0) * 1e6, ell = depth(C0) * 1e6, X = scale(0, um, 66, 288), Y = scale(0, 0.18, 236, 34), reach = um / C0.E;
  return (
    <Frame id="film" caption={`The liquid film of the top cell, to scale: ${f(um)} µm thick.  Solid curve: the free CO₂ that the simulator finds inside the film.  Dashed lines: slopes at the surface, drawn until they reach zero.  The shaded strip is the reaction depth, ${f(ell, 2)} µm.`}>
      <svg viewBox="0 0 300 276" style={wide(500)} role="img" aria-label="Liquid film with the concentration of free carbon dioxide across it, the slopes without and with reaction, and the reaction depth">
        <rect x={36} y={26} width={30} height={210} fill={HEAT} opacity={0.12} /><rect x={66} y={26} width={222} height={210} fill={COLD} opacity={0.08} /><rect x={66} y={26} width={X(ell) - 66} height={210} fill={FLOW} opacity={0.3} />
        <T x={51} y={132} fill={DIM}>gas</T><T x={244} y={44} fill={DIM}>liquid film</T>
        <Axes x0={36} x1={288} y0={236} y1={26} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5, 6, 7]} yt={[0, 0.05, 0.1, 0.15]} xname="distance from the surface, µm" yname="free CO₂, mol/m³" grid={false} />
        <line x1={66} x2={66} y1={26} y2={236} stroke={INK} strokeWidth={1.6} /><line x1={288} x2={288} y1={26} y2={236} stroke={INK} strokeDasharray="4 3" />
        <line x1={X(0)} y1={Y(C0.cI)} x2={X(um)} y2={Y(0)} stroke={REJECT} strokeWidth={2} strokeDasharray="7 4" data-slope="physical" />
        <line x1={X(0)} y1={Y(C0.cI)} x2={X(reach)} y2={Y(0)} stroke={LOSS} strokeWidth={2.4} strokeDasharray="7 4" data-slope="reacting" data-reach={reach} />
        <path data-profile={PROFILE.length} d={line(PROFILE.map((p): Pt => [X(p.s * um), Y(p.CO2)]))} fill="none" stroke={INK} strokeWidth={2.6} />
        <circle cx={X(0)} cy={Y(C0.cI)} r={5} fill={INK} stroke={PAPER} /><circle cx={X(um)} cy={Y(0)} r={5} fill={PAPER} stroke={INK} strokeWidth={1.8} />
        <L x={78} y={Y(C0.cI) - 5}>surface: {f(C0.cI, 3)} mol/m³</L><L x={283} y={214} anchor="end">bulk: 0</L>
        <L x={X(3.7)} y={Y(0.098)} fill={DIM}>slope without reaction</L><L x={X(1)} y={Y(0.063)} fill={LOSS}>slope in this tower,</L><L x={X(1)} y={Y(0.049)} fill={LOSS}>{f(C0.E)} times steeper</L>
        <L x={X(0.72)} y={Y(0.083)} fill={FLOW} bold>reaction depth</L><L x={X(1.55)} y={Y(0.021)}>free CO₂</L>
      </svg>
    </Frame>
  );
}

// ---- 4. E against Ha ------------------------------------------------------------------------------------------------

export function HattaFigure(): JSX.Element {
  const X = logScale(0.5, 200, 36, 286), Y = logScale(0.8, 200, 266, 28), ticks = [1, 2, 5, 10, 20, 50, 100, 200], base = CLOUD.filter((p) => p.id === "base");
  return (
    <Frame id="hatta" caption={`Enhancement factor against the Hatta number for ${CLOUD.length} recorded cells, on scales that grow by factors.  Orange: the shipped tower.  Green: the same tower with other liquids and gases.  Violet: the laboratory columns of section 8.  Dashed: E equal to Ha.  Dotted: E equal to 1, no gain.`}>
      <svg viewBox="0 0 300 304" style={wide(500)} role="img" aria-label="Enhancement factor against Hatta number, logarithmic, with the diagonal">
        <Axes x0={36} x1={286} y0={266} y1={28} X={X} Y={Y} xt={ticks} yt={ticks} xname="Hatta number" yname="enhancement factor" />
        <line x1={X(0.8)} y1={Y(0.8)} x2={X(200)} y2={Y(200)} stroke={INK} strokeDasharray="6 4" /><line x1={X(0.5)} y1={Y(1)} x2={X(200)} y2={Y(1)} stroke={DIM} strokeDasharray="2 4" />
        {CLOUD.filter((p) => p.id !== "base").map((p, i) => <circle key={i} cx={X(p.Ha)} cy={Y(p.E)} r={2.6} fill={p.id.startsWith("T") ? WORK : FLOW} fillOpacity={0.75} />)}
        {base.map((p, i) => <circle key={i} cx={X(p.Ha)} cy={Y(p.E)} r={4} fill={HEAT} />)}
        <L x={X(13.5)} y={Y(12.2) + 4 - 18} anchor="end" fill={HEAT}>shipped tower</L><L x={X(70)} y={Y(120)} anchor="end">E = Ha</L>
        <L x={X(8.5)} y={Y(3.2)} fill={WORK}>hydroxide short</L><L x={X(1.5)} y={Y(1.12)}>slow reaction</L>
      </svg>
    </Frame>
  );
}

// ---- 5. down the laboratory column --------------------------------------------------------------------------------------

export function DepletionFigure(): JSX.Element {
  const c = T7.cells as Required<Cell>[], X = logScale(1, 100000, 26, 276), Y = scale(0, 4.4, 34, 270), curve = (v: (q: Required<Cell>) => number): Pt[] => c.map((q): Pt => [X(v(q)), Y(q.z)]);
  const rows: { id: string; v: (q: Required<Cell>) => number; color: string; name: string }[] = [
    { id: "E", v: (q) => q.E, color: LOSS, name: "E" }, { id: "Ha", v: (q) => q.Ha, color: HEAT, name: "Ha" }, { id: "cOH", v: (q) => q.cOH, color: FLOW, name: "hydroxide, mol/m³" }, { id: "Ei", v: (q) => q.Ei, color: COLD, name: "Eᵢ, limit of the supply (dashed)" },
  ];
  return (
    <Frame id="depletion" caption="Laboratory column T7 from top to bottom, on a scale that grows by factors of ten.  E, Ha and Eᵢ are pure numbers; the hydroxide of the bulk liquid is in mol/m³.  Eᵢ is the largest enhancement that the supply of hydroxide allows, an estimate from film theory.">
      <svg viewBox="0 0 300 308" style={wide(500)} role="img" aria-label="Enhancement factor, Hatta number, hydroxide and the instantaneous limit against the depth in the bed">
        {["1", "10", "100", "1000", "10⁴", "10⁵"].map((name, i) => { const v = 10 ** i; return <g key={v}><line x1={X(v)} x2={X(v)} y1={34} y2={270} stroke={DIM} strokeOpacity={0.25} /><T x={X(v)} y={286}>{name}</T></g>; })}
        {[0, 1, 2, 3, 4].map((v) => <g key={v}><line x1={22} x2={26} y1={Y(v)} y2={Y(v)} stroke={INK} /><T x={18} y={Y(v) + 4} anchor="end">{v}</T></g>)}
        <line x1={26} x2={26} y1={34} y2={270} stroke={INK} /><line x1={26} x2={276} y1={270} y2={270} stroke={INK} />
        <T x={6} y={20} anchor="start" fill={DIM}>depth below the top, m</T><T x={276} y={302} anchor="end" fill={DIM}>value of each line</T>
        {rows.map((r) => <g key={r.id} data-line={r.id}><path d={line(curve(r.v))} fill="none" stroke={r.color} strokeWidth={2.4} strokeDasharray={r.id === "Ei" ? "6 4" : undefined} /></g>)}
      </svg>
      <Key items={rows.map((r) => ({ color: r.color, name: r.name }))} />
    </Frame>
  );
}

// ---- 6. a column, top at the top -------------------------------------------------------------------------------------------

export function ColumnFigure({ id, name, height }: { id: string; name: string; height: number }): JSX.Element {
  const r = solved(id), c = r.cells as Required<Cell>[], Y = scale(0, height, 34, 236), X = scale(0, 1, 46, 286), top = Math.max(...c.map((q) => q.E)), step = [1, 2, 5, 10, 20, 50].find((s) => top / s <= 5)!, max = Math.ceil(top / step) * step;
  const XE = scale(0, max, 46, 286), left = c[c.length - 1]!, ticks = Array.from({ length: Math.floor(height + 1e-6) + 1 }, (_, i) => i);
  const out = gasLeft(c[0]!.y, r.yIn), gas: Pt[] = [...c.map((q): Pt => [X(gasLeft(q.y, r.yIn)), Y(upperFace(c, q))]), [X(1), Y(height)]], oh = c.map((q): Pt => [X(q.cOH / c[0]!.cOH), Y(q.z)]);
  const frame = (xs: readonly number[], S: (v: number) => number, xname: string): JSX.Element => (
    <g>
      {xs.map((v) => <g key={v}><line x1={S(v)} x2={S(v)} y1={34} y2={240} stroke={DIM} strokeOpacity={0.25} /><T x={S(v)} y={254}>{String(v)}</T></g>)}
      {ticks.map((v) => <g key={v}><line x1={42} x2={46} y1={Y(v)} y2={Y(v)} stroke={INK} /><T x={38} y={Y(v) + 4} anchor="end">{v}</T></g>)}
      <line x1={46} x2={46} y1={34} y2={236} stroke={INK} /><line x1={46} x2={286} y1={236} y2={236} stroke={INK} />
      <T x={10} y={18} anchor="start" fill={DIM}>depth below the top, m</T><T x={286} y={270} anchor="end" fill={DIM}>{xname}</T>
    </g>
  );
  const low = oh[oh.length - 1]![0] - 46 < 64;
  return (
    <Frame id="column" caption={`${name}.  First plot, orange: moles of CO₂ still in the gas over the moles that entered; at the top this is what is not caught.  Green: hydroxide in the liquid over that of the first cell.  Second plot: enhancement factor.  The gas rises and the liquid falls.`}>
      <Panels>
        <svg viewBox="0 0 300 276" style={wide(420)} role="img" aria-label={`Remaining carbon dioxide and hydroxide along the bed, ${name}`} data-run={id}>
          {frame([0, 0.2, 0.4, 0.6, 0.8, 1], X, "part that is left")}
          <path d={line(gas)} fill="none" stroke={HEAT} strokeWidth={2.4} /><path d={line(oh)} fill="none" stroke={FLOW} strokeWidth={2.4} />
          <L x={gas[0]![0] + (gas[0]![0] > 200 ? -8 : 12)} y={45} anchor={gas[0]![0] > 200 ? "end" : "start"} fill={HEAT}>not caught: {f(out, out < 0.01 ? 4 : 3)}</L>
          <L x={low ? oh[oh.length - 1]![0] + 24 : Math.min(oh[oh.length - 1]![0] - 8, X(0.82))} y={low ? 233 : 226} anchor={low ? "start" : "end"} fill={FLOW}>{f(left.cOH / c[0]!.cOH, left.cOH / c[0]!.cOH < 0.01 ? 4 : 2)}</L>
        </svg>
        <svg viewBox="0 0 300 276" style={wide(420)} role="img" aria-label={`Enhancement factor along the bed, ${name}`}>
          {frame(Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step), XE, "enhancement factor")}
          <path d={line(c.map((q): Pt => [XE(q.E), Y(q.z)]))} fill="none" stroke={LOSS} strokeWidth={2.4} />
          <L x={XE(c[0]!.E) - 10} y={45} anchor="end" fill={LOSS}>{g(c[0]!.E)}</L><L x={XE(left.E) + (XE(left.E) < 88 ? 24 : -9)} y={XE(left.E) < 88 ? 233 : 226} anchor={XE(left.E) < 88 ? "start" : "end"} fill={LOSS}>{g(left.E)}</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 7. recovery against height -----------------------------------------------------------------------------------------------

export function HeightFigure(): JSX.Element {
  const X = scale(0, 24, 36, 290), Y = scale(0, 100, 266, 28), color: Record<string, string> = { two: LOSS, film: FLOW, bulk: REJECT, water: COLD };
  const gas: Pt[] = Array.from({ length: 61 }, (_, i): Pt => [X(i / 20), Y(gasFilmCeiling(i / 20))]);
  return (
    <Frame id="height" caption="Recovery against the height of the bed.  Dots are recorded runs, and the lines only join them.  Dashed: the gas film alone.  The level line marks 90 %.">
      <svg viewBox="0 0 300 304" style={wide(500)} role="img" aria-label="Recovery against bed height for water, caustic without reaction in the film and caustic of two strengths">
        <Axes x0={36} x1={290} y0={266} y1={28} X={X} Y={Y} xt={[0, 3, 6, 9, 12, 15, 18, 21, 24]} yt={[0, 20, 40, 60, 80, 100]} xname="height of the bed, m" yname="CO₂ caught, %" />
        <line x1={36} x2={290} y1={Y(90)} y2={Y(90)} stroke={INK} strokeDasharray="3 3" />
        <path d={`${line(gas)}L${X(24)},${Y(100)}`} fill="none" stroke={HEAT} strokeWidth={2} strokeDasharray="6 4" />
        {HEIGHTS.map((h) => { const p: Pt[] = h.at.map(([z, id]) => [X(z), Y(recovery(id))]); return <g key={h.id} data-curve={h.id}><path d={line([[X(0), Y(0)], ...p])} fill="none" stroke={color[h.id]} strokeWidth={2.2} />{p.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3.8} fill={color[h.id]} stroke={PAPER} />)}</g>; })}
        <L x={X(12.6)} y={Y(83)} fill={FLOW}>caustic, 0.5 mol/kg</L><L x={X(6.2)} y={Y(83)} fill={LOSS}>2 mol/kg</L>
        <L x={X(12.6)} y={Y(21)} fill={DIM}>no reaction in the film</L><L x={X(12.6)} y={Y(3)} fill={COLD}>water</L><L x={X(1.1)} y={46} fill={HEAT}>gas film alone</L>
      </svg>
    </Frame>
  );
}

// ---- 8. calculated against measured ----------------------------------------------------------------------------------------------

const PLACE: Record<string, readonly [number, number, "start" | "middle" | "end"]> = { T01: [-9, 4, "end"], T04: [-9, 8, "end"], T07: [2, 17, "start"], T08: [0, -9, "middle"], T09: [0, -9, "middle"], T10: [-9, 4, "end"], T11: [12, 21, "end"], T12: [12, 21, "end"] };
export function ParityFigure(): JSX.Element {
  const X = scale(60, 100, 36, 284), Y = scale(60, 100, 290, 28), x1 = X(paper("T01").measured);
  return (
    <Frame id="parity" caption={`Calculated against measured recovery.  Gray bar: run T1 with its rate constant moved by the largest scatter of the measurements behind it.  Open circles: four of the runs with the flux of the whole bed multiplied by 0.6.  Crosses on the lower axis: the four runs that gave no number, at their measured recovery.`}>
      <svg viewBox="0 0 300 330" style={wide(500)} role="img" aria-label="Calculated against measured recovery for the laboratory runs">
        <Axes x0={36} x1={284} y0={290} y1={28} X={X} Y={Y} xt={[60, 70, 80, 90, 100]} yt={[60, 70, 80, 90, 100]} xname="measured recovery, %" yname="calculated recovery, %" />
        <line x1={X(60)} y1={Y(60)} x2={X(100)} y2={Y(100)} stroke={INK} strokeDasharray="6 4" /><L x={X(71.5)} y={Y(69)}>agreement</L>
        <line x1={x1} x2={x1} y1={Y(T1_BAND[0])} y2={Y(T1_BAND[1])} stroke={REJECT} strokeWidth={8} strokeOpacity={0.55} data-band={`${T1_BAND[0]} ${T1_BAND[1]}`} />
        {FACTORED.map((t) => <circle key={t} cx={X(paper(t).measured)} cy={Y(recovery(`${t}-height-0.6`))} r={4.6} fill="none" stroke={WORK} strokeWidth={1.8} data-factored={t} />)}
        {WITH_NUMBER.map((t) => <circle key={t} cx={X(paper(t).measured)} cy={Y(recovery(t))} r={5} fill={WORK} stroke={PAPER} data-dot={t} data-dev={deviation(t)} />)}
        {WITH_NUMBER.filter((t) => t !== "T12").map((t) => { const [dx, dy, a] = PLACE[t]!; return <L key={t} x={X(paper(t).measured) + dx} y={Y(recovery(t)) + dy} anchor={a}>{t === "T11" ? "T11, T12" : short(t)}</L>; })}
        {WITHOUT.map((t) => { const x = X(paper(t).measured); return <g key={t} data-cross={t}><path d={`M${x - 5},${285}l10,10m0,-10l-10,10`} stroke={LOSS} strokeWidth={2.2} /><L x={t === "T03" ? x + 9 : x} y={t === "T03" ? 283 : 277} anchor={t === "T03" ? "start" : "middle"} fill={LOSS}>{short(t)}</L></g>; })}
      </svg>
    </Frame>
  );
}

// ---- 9. between the film and the bulk ------------------------------------------------------------------------------------------------

export function WhereFigure({ kx }: { kx: number }): JSX.Element {
  const r = liquidRun(kx), Z = LIQUID_BED.Z, top = 1000 * Math.max(...r.cells.map((c) => c.film + c.bulk)), step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => top / s <= 5)!, max = Math.ceil(top / step) * step;
  const Y = scale(0, Z, 34, 236), X = scale(0, max, 46, 286), at = (v: number): number => X(1000 * v), edge = (v: (c: { film: number; bulk: number }) => number): Pt[] => r.cells.flatMap((c, i): Pt[] => { const h = Z / r.cells.length; return [[at(v(c)), Y(i * h)], [at(v(c)), Y((i + 1) * h)]]; });
  const film = edge((c) => c.film), all = edge((c) => c.film + c.bulk), back = (p: readonly Pt[]): string => [...p].reverse().map(([x, y]) => `L${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const H = logScale(0.008, 40, 46, 286), P = scale(0, 100, 236, 34), part = KX.map((k): Pt => [H(liquidRun(k).Ha), P(filmPart(liquidRun(k)))]), rec = KX.map((k): Pt => [H(liquidRun(k).Ha), P(liquidRun(k).recovery)]), only = KX_BULK.map((k): Pt => [H(haOf(k)), P(regime(`bulk-${k}`).recovery)]);
  return (
    <Frame id="where" caption={`First plot: what reacts in each meter of bed when Ha is ${g(r.Ha, 2)}; the gas enters at the bottom.  Second plot: for each recorded tower, the gas caught and the share of the film in what reacts; the level line is the tower without reaction.  The upright line marks the tower of the first plot.  The rate constant is illustrative.`}>
      <Panels>
        <svg viewBox="0 0 300 276" style={wide(420)} role="img" aria-label={`Reaction in the film and in the bulk along the bed at a Hatta number of ${g(r.Ha, 2)}`} data-kx={kx}>
          <path data-part="film" d={`M${X(0)},${Y(0)}${line(film).replace("M", "L")}L${X(0)},${Y(Z)}Z`} fill={HEAT} fillOpacity={0.85} />
          <path data-part="bulk" d={`${line(film)}${back(all)}Z`} fill={COLD} fillOpacity={0.6} />
          {Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step).map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={34} y2={240} stroke={DIM} strokeOpacity={0.25} /><T x={X(v)} y={254}>{v}</T></g>)}
          {[0, 1, 2, 3, 4].map((v) => <g key={v}><line x1={42} x2={46} y1={Y(v)} y2={Y(v)} stroke={INK} /><T x={38} y={Y(v) + 4} anchor="end">{v}</T></g>)}
          <line x1={46} x2={46} y1={34} y2={236} stroke={INK} /><line x1={46} x2={286} y1={236} y2={236} stroke={INK} />
          <T x={10} y={18} anchor="start" fill={DIM}>depth below the top, m</T><T x={286} y={270} anchor="end" fill={DIM}>reacts, mmol/s in each meter</T>
        </svg>
        <svg viewBox="0 0 300 276" style={wide(420)} role="img" aria-label="Recovery and share of the film against the Hatta number, and recovery with the reaction in the bulk only">
          <Axes x0={46} x1={286} y0={236} y1={34} X={H} Y={P} xt={[0.01, 0.1, 1, 10]} yt={[0, 20, 40, 60, 80, 100]} xname="Hatta number" yname="per cent" />
          <line x1={46} x2={286} y1={P(NO_REACTION)} y2={P(NO_REACTION)} stroke={DIM} strokeDasharray="3 3" />
          <line x1={H(r.Ha)} x2={H(r.Ha)} y1={34} y2={236} stroke={INK} strokeDasharray="4 4" />
          <path data-line="bulk-only" d={line(only)} fill="none" stroke={COLD} strokeWidth={2.2} strokeDasharray="6 4" /><path data-line="recovery" d={line(rec)} fill="none" stroke={FLOW} strokeWidth={2.6} /><path data-line="film" d={line(part)} fill="none" stroke={HEAT} strokeWidth={2.6} />
          {KX.map((k, i) => <g key={k}><circle data-recovery={liquidRun(k).recovery} cx={rec[i]![0]} cy={rec[i]![1]} r={k === kx ? 5 : 3} fill={FLOW} stroke={PAPER} /><circle data-film={filmPart(liquidRun(k))} cx={part[i]![0]} cy={part[i]![1]} r={k === kx ? 5 : 3} fill={HEAT} stroke={PAPER} /></g>)}
        </svg>
      </Panels>
      <Key items={[{ color: HEAT, name: "film: what reacts there, and its share" }, { color: COLD, name: "bulk: what reacts there; dashed, gas caught if only the bulk reacts" }, { color: FLOW, name: "gas caught" }]} />
    </Frame>
  );
}

export const FIGURE_IDS = ["ladder", "three-films", "shares", "film", "hatta", "depletion", "column", "height", "parity", "where"] as const;
export const SHIPPED_HOG = BASE.Hog, GAS_UNITS = GAS_NTU;
