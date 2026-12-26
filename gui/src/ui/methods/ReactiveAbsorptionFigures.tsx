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
\*---------------------------------------------------------------------------*/

import {
  BASE, C0, CLOUD, FACTORED, GAS_NTU, HEIGHTS, KX, KX_BULK, LADDER, LIQUID_BED, NO_REACTION, PROFILE, T1_BAND, T7, WITHOUT, WITH_NUMBER, deviation, depth, f, filmPart, g, gasFilmCeiling, haOf, liquidRun, paper, recovery, regime, run, short, solved, thickness, type Cell,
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
  const X = logScale(0.1, 100, 12, 372), row = 44, color = [COLD, REJECT, FLOW, FLOW, HEAT], y0 = 22 + LADDER.length * row;
  return (
    <Frame id="ladder" caption="Share of the CO₂ caught by one tower, 3 m high, with the same flows.  Each vertical line stands for ten times the one before it.  The second bar is a calculation with the reaction in the bulk liquid and none in the film.  The last bar is a liquid that offers no resistance at all.">
      <svg viewBox={`0 0 430 ${y0 + 34}`} style={wide(620)} role="img" aria-label="Recovery of carbon dioxide for five liquids, logarithmic scale">
        {[0.1, 1, 10, 100].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={8} y2={y0} stroke={DIM} strokeOpacity={0.35} /><T x={X(v)} y={y0 + 15}>{String(v)}</T></g>)}
        <T x={372} y={y0 + 30} anchor="end" fill={DIM}>CO₂ caught, %</T>
        {LADDER.map((r, i) => (
          <g key={r.id} data-rung={r.id} data-rec={r.rec}>
            <L x={14} y={20 + i * row}>{r.name}</L><rect x={12} y={25 + i * row} width={X(r.rec) - 12} height={18} fill={color[i]} opacity={i === 1 ? 0.7 : 0.9} />
            {r.rec > 30 ? <T x={X(r.rec) - 8} y={38 + i * row} anchor="end" fill={PAPER} bold>{pct(r.rec)} %</T> : <L x={X(r.rec) + 7} y={38 + i * row} bold>{pct(r.rec)} %</L>}
          </g>
        ))}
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
  const X = scale(0, 1, 12, 418), row = 50;
  return (
    <Frame id="shares" caption="How the resistance to the transfer is divided at the top of four beds.  Each bar is the whole resistance of its own bed, so the lengths compare shares and not sizes.">
      <svg viewBox={`0 0 430 ${row * SHARES.length + 24}`} style={wide(620)} role="img" aria-label="Share of the gas film and of the liquid film in the resistance at the top of four beds">
        {SHARES.map((s, i) => (
          <g key={s.id} data-share={s.id} data-gas={s.gas}>
            <T x={12} y={18 + i * row} anchor="start">{s.name}</T>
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
  const um = thickness(C0) * 1e6, ell = depth(C0) * 1e6, X = scale(0, um, 92, 400), Y = scale(0, 0.18, 236, 34), reach = um / C0.E;
  return (
    <Frame id="film" caption={`The liquid film of the top cell, to scale: ${f(um)} µm thick.  Solid curve: the free CO₂ that the simulator finds inside the film.  Dashed lines: slopes at the surface, drawn until they reach zero.  The shaded strip is the reaction depth, ${f(ell, 2)} µm.`}>
      <svg viewBox="0 0 430 286" style={wide(620)} role="img" aria-label="Liquid film with the concentration of free carbon dioxide across it, the slopes without and with reaction, and the reaction depth">
        <rect x={46} y={26} width={46} height={210} fill={HEAT} opacity={0.12} /><rect x={92} y={26} width={308} height={210} fill={COLD} opacity={0.08} /><rect x={92} y={26} width={X(ell) - 92} height={210} fill={FLOW} opacity={0.3} />
        <T x={69} y={132} fill={DIM}>gas</T><T x={300} y={44} fill={DIM}>liquid film</T>
        <Axes x0={46} x1={400} y0={236} y1={26} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5, 6, 7]} yt={[0, 0.05, 0.1, 0.15]} xname="distance from the surface, µm" yname="free CO₂, mol/m³" grid={false} />
        <line x1={92} x2={92} y1={26} y2={236} stroke={INK} strokeWidth={1.6} /><line x1={400} x2={400} y1={26} y2={236} stroke={INK} strokeDasharray="4 3" />
        <line x1={X(0)} y1={Y(C0.cI)} x2={X(um)} y2={Y(0)} stroke={REJECT} strokeWidth={2} strokeDasharray="7 4" data-slope="physical" />
        <line x1={X(0)} y1={Y(C0.cI)} x2={X(reach)} y2={Y(0)} stroke={LOSS} strokeWidth={2.4} strokeDasharray="7 4" data-slope="reacting" data-reach={reach} />
        <path data-profile={PROFILE.length} d={line(PROFILE.map((p): Pt => [X(p.s * um), Y(p.CO2)]))} fill="none" stroke={INK} strokeWidth={2.6} />
        <circle cx={X(0)} cy={Y(C0.cI)} r={5} fill={INK} stroke={PAPER} /><circle cx={X(um)} cy={Y(0)} r={5} fill={PAPER} stroke={INK} strokeWidth={1.8} />
        <L x={124} y={Y(C0.cI) - 3}>surface: {f(C0.cI, 3)} mol/m³</L><L x={394} y={200} anchor="end">bulk: 0</L>
        <L x={X(4)} y={Y(0.085) - 8} fill={DIM}>slope without reaction</L><L x={X(1)} y={Y(0.068)} fill={LOSS}>slope in this tower,</L><L x={X(1)} y={Y(0.053)} fill={LOSS}>{f(C0.E)} times steeper</L>
        <L x={X(0.72)} y={Y(0.095)} fill={FLOW} bold>reaction depth</L><L x={X(1.55)} y={Y(0.021)}>free CO₂</L>
      </svg>
    </Frame>
  );
}

// ---- 4. E against Ha ------------------------------------------------------------------------------------------------

export function HattaFigure(): JSX.Element {
  const X = logScale(0.5, 200, 46, 414), Y = logScale(0.8, 200, 296, 28), ticks = [1, 2, 5, 10, 20, 50, 100, 200], base = CLOUD.filter((p) => p.id === "base");
  return (
    <Frame id="hatta" caption={`Enhancement factor against the Hatta number for ${CLOUD.length} recorded cells, on scales that grow by factors.  Orange: the shipped tower.  Green: the same tower with other liquids and gases.  Violet: the laboratory columns of section 8.  Dashed: E equal to Ha.  Dotted: E equal to 1, no gain.`}>
      <svg viewBox="0 0 430 340" style={wide(600)} role="img" aria-label="Enhancement factor against Hatta number, logarithmic, with the diagonal">
        <Axes x0={46} x1={414} y0={296} y1={28} X={X} Y={Y} xt={ticks} yt={ticks} xname="Hatta number" yname="enhancement factor" />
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
  const c = T7.cells as Required<Cell>[], X = logScale(1, 100000, 52, 408), Y = scale(0, 4.4, 34, 300), curve = (v: (q: Required<Cell>) => number): Pt[] => c.map((q): Pt => [X(v(q)), Y(q.z)]);
  const rows: { id: string; v: (q: Required<Cell>) => number; color: string; name: string; at: Pt }[] = [
    { id: "E", v: (q) => q.E, color: LOSS, name: "E", at: [X(90), Y(1.35)] }, { id: "Ha", v: (q) => q.Ha, color: HEAT, name: "Ha", at: [X(118), Y(0.55)] },
    { id: "cOH", v: (q) => q.cOH, color: FLOW, name: "hydroxide", at: [X(1450), Y(1.35)] }, { id: "Ei", v: (q) => q.Ei, color: COLD, name: "limit of the supply", at: [X(1900), Y(3.15)] },
  ];
  return (
    <Frame id="depletion" caption="Laboratory column T7 from top to bottom, on a scale that grows by factors of ten.  Red: enhancement factor.  Orange: Hatta number.  Green: hydroxide in the bulk liquid, mol/m³.  Blue: Eᵢ, the largest enhancement that the supply of hydroxide allows, an estimate from film theory.">
      <svg viewBox="0 0 430 346" style={wide(620)} role="img" aria-label="Enhancement factor, Hatta number, hydroxide and the instantaneous limit against the depth in the bed">
        {[1, 10, 100, 1000, 10000, 100000].map((v, i) => <g key={v}><line x1={X(v)} x2={X(v)} y1={34} y2={300} stroke={DIM} strokeOpacity={0.25} /><T x={X(v)} y={316}>{i < 4 ? String(v) : <>10<tspan dy={-4} fontSize={9}>{i}</tspan></>}</T></g>)}
        {[0, 1, 2, 3, 4].map((v) => <g key={v}><line x1={48} x2={52} y1={Y(v)} y2={Y(v)} stroke={INK} /><T x={44} y={Y(v) + 4} anchor="end">{v}</T></g>)}
        <line x1={52} x2={52} y1={34} y2={300} stroke={INK} /><line x1={52} x2={408} y1={300} y2={300} stroke={INK} />
        <T x={12} y={20} anchor="start" fill={DIM}>depth below the top, m</T><T x={408} y={334} anchor="end" fill={DIM}>value of each line</T>
        {rows.map((r) => <g key={r.id} data-line={r.id}><path d={line(curve(r.v))} fill="none" stroke={r.color} strokeWidth={2.4} strokeDasharray={r.id === "Ei" ? "6 4" : undefined} /></g>)}
        {rows.map((r) => <L key={r.id} x={r.at[0]} y={r.at[1]} fill={r.color} bold anchor={r.id === "E" || r.id === "cOH" ? "end" : "start"}>{r.name}</L>)}
      </svg>
    </Frame>
  );
}

// ---- 6. a column, top at the top -------------------------------------------------------------------------------------------

export function ColumnFigure({ id, name, height }: { id: string; name: string; height: number }): JSX.Element {
  const r = solved(id), c = r.cells as Required<Cell>[], Y = scale(0, height, 34, 236), X = scale(0, 1, 46, 286), top = Math.max(...c.map((q) => q.E)), step = [1, 2, 5, 10, 20, 50].find((s) => top / s <= 5)!, max = Math.ceil(top / step) * step;
  const XE = scale(0, max, 46, 286), left = c[c.length - 1]!, ticks = Array.from({ length: Math.floor(height + 1e-6) + 1 }, (_, i) => i);
  const gas: Pt[] = [...c.map((q): Pt => [X(q.y / r.yIn), Y(q.z)]), [X(1), Y(height)]], oh = c.map((q): Pt => [X(q.cOH / c[0]!.cOH), Y(q.z)]);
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
    <Frame id="column" caption={`${name}.  First plot: CO₂ in the gas (orange) and hydroxide in the liquid (green), each as a part of what entered, with the values that leave.  Second plot: enhancement factor.  The gas rises and the liquid falls.`}>
      <Panels>
        <svg viewBox="0 0 300 276" style={wide(420)} role="img" aria-label={`Remaining carbon dioxide and hydroxide along the bed, ${name}`} data-run={id}>
          {frame([0, 0.2, 0.4, 0.6, 0.8, 1], X, "part of what entered")}
          <path d={line(gas)} fill="none" stroke={HEAT} strokeWidth={2.4} /><path d={line(oh)} fill="none" stroke={FLOW} strokeWidth={2.4} />
          <L x={gas[0]![0] + (gas[0]![0] > 200 ? -8 : 12)} y={45} anchor={gas[0]![0] > 200 ? "end" : "start"} fill={HEAT}>gas out: {f(c[0]!.y / r.yIn, c[0]!.y / r.yIn < 0.01 ? 4 : 2)}</L>
          <L x={low ? oh[oh.length - 1]![0] + 24 : Math.min(oh[oh.length - 1]![0] - 8, X(0.82))} y={low ? 233 : 226} anchor={low ? "start" : "end"} fill={FLOW}>left: {f(left.cOH / c[0]!.cOH, left.cOH / c[0]!.cOH < 0.01 ? 4 : 2)}</L>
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
  const X = scale(0, 24, 46, 414), Y = scale(0, 100, 266, 28), color: Record<string, string> = { two: LOSS, film: FLOW, bulk: REJECT, water: COLD };
  const gas: Pt[] = Array.from({ length: 61 }, (_, i): Pt => [X(i / 20), Y(gasFilmCeiling(i / 20))]);
  return (
    <Frame id="height" caption="Recovery against the height of the bed.  Dots are recorded runs, and the lines only join them.  Dashed: the gas film alone.  The level line marks 90 %.">
      <svg viewBox="0 0 430 310" style={wide(620)} role="img" aria-label="Recovery against bed height for water, caustic without reaction in the film and caustic of two strengths">
        <Axes x0={46} x1={414} y0={266} y1={28} X={X} Y={Y} xt={[0, 3, 6, 9, 12, 15, 18, 21, 24]} yt={[0, 20, 40, 60, 80, 100]} xname="height of the bed, m" yname="CO₂ caught, %" />
        <line x1={46} x2={414} y1={Y(90)} y2={Y(90)} stroke={INK} strokeDasharray="3 3" />
        <path d={`${line(gas)}L${X(24)},${Y(100)}`} fill="none" stroke={HEAT} strokeWidth={2} strokeDasharray="6 4" />
        {HEIGHTS.map((h) => { const p: Pt[] = h.at.map(([z, id]) => [X(z), Y(recovery(id))]); return <g key={h.id} data-curve={h.id}><path d={line([[X(0), Y(0)], ...p])} fill="none" stroke={color[h.id]} strokeWidth={2.2} />{p.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3.8} fill={color[h.id]} stroke={PAPER} />)}</g>; })}
        <L x={X(12.6)} y={Y(83)} fill={FLOW}>caustic, 0.5 mol/kg</L><L x={X(6.2)} y={Y(83)} fill={LOSS}>2 mol/kg</L>
        <L x={X(12.6)} y={Y(21)} fill={DIM}>no reaction in the film</L><L x={X(12.6)} y={Y(3)} fill={COLD}>water</L><L x={X(1.1)} y={46} fill={HEAT}>gas film alone</L>
      </svg>
    </Frame>
  );
}

// ---- 8. calculated against measured ----------------------------------------------------------------------------------------------

const PLACE: Record<string, readonly [number, number, "start" | "middle" | "end"]> = { T01: [-9, 4, "end"], T04: [-9, 8, "end"], T07: [2, 17, "start"], T08: [0, -9, "middle"], T09: [0, -9, "middle"], T10: [-9, 4, "end"], T11: [22, 21, "end"], T12: [22, 21, "end"] };
export function ParityFigure(): JSX.Element {
  const X = scale(60, 100, 52, 404), Y = scale(60, 100, 330, 28), x1 = X(paper("T01").measured);
  return (
    <Frame id="parity" caption={`Calculated against measured recovery.  Gray bar: run T1 with its rate constant moved by the largest scatter of the measurements behind it.  Open circles: four of the runs with the flux of the whole bed multiplied by 0.6.  Crosses on the lower axis: the four runs that gave no number, at their measured recovery.`}>
      <svg viewBox="0 0 430 374" style={wide(600)} role="img" aria-label="Calculated against measured recovery for the laboratory runs">
        <Axes x0={52} x1={404} y0={330} y1={28} X={X} Y={Y} xt={[60, 70, 80, 90, 100]} yt={[60, 70, 80, 90, 100]} xname="measured recovery, %" yname="calculated recovery, %" />
        <line x1={X(60)} y1={Y(60)} x2={X(100)} y2={Y(100)} stroke={INK} strokeDasharray="6 4" /><L x={X(71.5)} y={Y(69)}>agreement</L>
        <line x1={x1} x2={x1} y1={Y(T1_BAND[0])} y2={Y(T1_BAND[1])} stroke={REJECT} strokeWidth={8} strokeOpacity={0.55} data-band={`${T1_BAND[0]} ${T1_BAND[1]}`} />
        {FACTORED.map((t) => <circle key={t} cx={X(paper(t).measured)} cy={Y(recovery(`${t}-height-0.6`))} r={4.6} fill="none" stroke={WORK} strokeWidth={1.8} data-factored={t} />)}
        {WITH_NUMBER.map((t) => <circle key={t} cx={X(paper(t).measured)} cy={Y(recovery(t))} r={5} fill={WORK} stroke={PAPER} data-dot={t} data-dev={deviation(t)} />)}
        {WITH_NUMBER.filter((t) => t !== "T12").map((t) => { const [dx, dy, a] = PLACE[t]!; return <L key={t} x={X(paper(t).measured) + dx} y={Y(recovery(t)) + dy} anchor={a}>{t === "T11" ? "T11, T12" : short(t)}</L>; })}
        {WITHOUT.map((t) => { const x = X(paper(t).measured); return <g key={t} data-cross={t}><path d={`M${x - 5},${325}l10,10m0,-10l-10,10`} stroke={LOSS} strokeWidth={2.2} /><L x={t === "T03" ? x + 9 : x} y={t === "T03" ? 323 : 317} anchor={t === "T03" ? "start" : "middle"} fill={LOSS}>{short(t)}</L></g>; })}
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

export const FIGURE_IDS = ["ladder", "shares", "film", "hatta", "depletion", "column", "height", "parity", "where"] as const;
export const SHIPPED_HOG = BASE.Hog, GAS_UNITS = GAS_NTU;
