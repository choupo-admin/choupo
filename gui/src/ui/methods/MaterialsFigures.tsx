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
  The drawn figures of the chapter "Materials of construction" (BACKLOG C1030).

    WallFigure      the wall of the chosen vessel in each material, cut into the metal
                    the pressure asks for and the metal left to corrosion
    LifeFigure      the allowance running out, at three rates of corrosion
    WindowFigure    where on the scale of temperature each family of metals is in danger

  THE WALLS ARE THE ENGINE'S (the same answers as the chapter's table); the pressure
  part is the wall less the allowance the engine assumes.  THE TEMPERATURES of the
  third figure are those stated in the chapter's own text (tests/c1030Batch3.test.ts
  finds each one there).
\*---------------------------------------------------------------------------*/

import { niceTicks } from "./axisTicks.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, REJECT, T, WORK, wide } from "./figureMarks.js";

const f1 = (v: number): string => v.toFixed(1);

// ---- 1. the two parts of a wall -------------------------------------------------------------------

export interface WallRow { name: string; S_MPa: number | null; wall_mm: number }

export interface VesselRow { unit: string; material: string; P_bar: number; wall_mm: number }

/** The whole wall of every vessel drawn at one length: what is seen is the share that the allowance takes. */
function Shares({ vessels, allowance_mm }: { vessels: readonly VesselRow[]; allowance_mm: number }): JSX.Element {
  return (
    <svg viewBox={`0 0 400 ${8 + 40 * vessels.length}`} style={wide(620)} role="img" aria-label="Share of the wall taken by the corrosion allowance in the vessels of the plant">
      {vessels.map((v, i) => {
        const y = 6 + 40 * i, w = (allowance_mm / v.wall_mm) * 236;
        return (
          <g key={v.unit} data-share={v.unit}>
            <T x={96} y={y + 12} anchor="end" bold>{v.unit}</T><T x={96} y={y + 24} anchor="end" size={10} fill={DIM}>{`${v.P_bar} bar design`}</T>
            <rect data-part="allowance" x={104} y={y} width={w} height={26} fill={LOSS} /><rect data-part="pressure" x={104 + w} y={y} width={236 - w} height={26} fill={REJECT} opacity={0.55} />
            <T x={334} y={y + 17} anchor="end" bold>{`${f1(allowance_mm)} mm of ${f1(v.wall_mm)} mm`}</T>
          </g>
        );
      })}
    </svg>
  );
}

export function WallFigure({ rows, allowance_mm, vessel, vessels, mark }: { rows: readonly WallRow[]; allowance_mm: number; vessel: string; vessels: readonly VesselRow[]; mark?: React.ReactNode }): JSX.Element {
  const list = [...rows].sort((a, b) => a.wall_mm - b.wall_mm), top = Math.max(...list.map((r) => r.wall_mm));
  const ticks = niceTicks(0, top, 5), X0 = 104, X1 = 340, X = (v: number): number => X0 + (v / top) * (X1 - X0), rowH = 30, H = 18 + rowH * list.length;
  return (
    <Frame id="wall-parts" mark={mark} caption={`The wall of the ${vessel} in each material, thickness to scale, fluid on the left.  The red layer is the corrosion allowance: the same ${f1(allowance_mm)} mm in every row, because it pays for time and not for `
      + "pressure.  The gray part is what the pressure asks for, and only the allowable stress S, written under the name, changes it: half the stress, about twice the metal.  The lower bars are the vessels of the same plant in the material each one has, every wall "
      + "drawn at the same length so that the share shows: at low pressure the allowance is a large part of the wall, and there a stronger material saves little.  The walls are the teaching estimate of the bench and not a mechanical design."}>
      <svg viewBox={`0 0 400 ${H + 40}`} style={wide(620)} role="img" aria-label={`Wall of the ${vessel} in ${list.length} materials, corrosion allowance and pressure part`}>
        {list.map((r, i) => {
          const y = 12 + i * rowH;
          return (
            <g key={r.name} data-wall-row={r.name}>
              <T x={X0 - 8} y={y + 10} anchor="end" bold>{r.name}</T><T x={X0 - 8} y={y + 22} anchor="end" size={10} fill={DIM}>{r.S_MPa === null ? "" : `S = ${r.S_MPa.toFixed(0)} MPa`}</T>
              <rect data-part="allowance" x={X0} y={y} width={X(allowance_mm) - X0} height={22} fill={LOSS} />
              <rect data-part="pressure" x={X(allowance_mm)} y={y} width={X(r.wall_mm) - X(allowance_mm)} height={22} fill={REJECT} opacity={0.55} />
              <T x={X(r.wall_mm) + 6} y={y + 15} anchor="start" size={12} bold>{f1(r.wall_mm)}</T>
            </g>
          );
        })}
        <line x1={X0} x2={X1} y1={H} y2={H} stroke={INK} />
        {ticks.filter((v) => v <= top).map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={H} y2={H + 4} stroke={INK} /><T x={X(v)} y={H + 16}>{v}</T></g>)}
        <T x={X1} y={H + 32} anchor="end" fill={DIM}>thickness of the wall, mm</T>
      </svg>
      {vessels.length > 0 && <Shares vessels={vessels} allowance_mm={allowance_mm} />}
      <Key items={[{ color: LOSS, name: "corrosion allowance" }, { color: REJECT, name: "metal the pressure asks for" }]} />
    </Frame>
  );
}

// ---- 2. the life an allowance buys ------------------------------------------------------------------

/** Rates of the figure, mm per year: the one of the chapter's note, half of it and twice it. */
export const RATES = [0.05, 0.1, 0.2] as const;
/** PAGE: years until the allowance is gone, c_a / r. */
export const lifeYears = (allowance_mm: number, rate: number): number => allowance_mm / rate;

export function LifeFigure({ allowance_mm }: { allowance_mm: number }): JSX.Element {
  const t1 = lifeYears(allowance_mm, RATES[0]), xt = niceTicks(0, t1, 6), yt = niceTicks(0, allowance_mm, 3);
  const X = (v: number): number => 52 + (v / t1) * 322, Y = (v: number): number => 34 + ((allowance_mm - v) / allowance_mm) * 118;
  const color = [FLOW, HEAT, LOSS];
  return (
    <Frame id="allowance-life" caption={`The same ${f1(allowance_mm)} mm bought as years.  An even corrosion takes the same thickness every year, so the allowance falls along a straight line and the slope is the rate; the years are the allowance over the rate.  `
      + "Twice the rate, half the life.  Below the axis is the metal the pressure needs: a wall that gets there has to be repaired or replaced, although it still looks thick.  A pit crosses the whole wall while the mean thickness hardly changes, "
      + "and no line of this figure describes it.  The three rates are assumptions."}>
      <svg viewBox="0 0 400 222" style={wide(620)} role="img" aria-label="Corrosion allowance left against time at three corrosion rates">
        <rect x={52} y={152} width={322} height={24} fill={REJECT} opacity={0.4} /><T x={213} y={168} bold>metal the pressure needs</T>
        <Axes x0={52} x1={374} y0={152} y1={34} X={X} Y={Y} xt={[]} yt={yt} yname="allowance left, mm" />
        {RATES.map((r, i) => {
          const L = lifeYears(allowance_mm, r);
          return <g key={r}><line data-rate={r} data-life={L} x1={X(0)} y1={Y(allowance_mm)} x2={X(L)} y2={Y(0)} stroke={color[i]} strokeWidth={2.6} /><circle cx={X(L)} cy={Y(0)} r={4.5} fill={color[i]} />
            <T x={i === 0 ? X(L * 0.5) + 8 : X(L) + 5} y={i === 0 ? Y(allowance_mm * 0.5) - 5 : Y(0) - 7} anchor="start" size={12} bold fill={color[i]}>{`${r}${i === 0 ? " mm a year" : ""}`}</T></g>;
        })}
        {xt.map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={176} y2={180} stroke={INK} /><T x={X(v)} y={193}>{v}</T></g>)}
        <line x1={52} x2={374} y1={176} y2={176} stroke={INK} /><T x={374} y={212} anchor="end" fill={DIM}>years in service</T>
      </svg>
    </Frame>
  );
}

// ---- 3. the window of temperature ---------------------------------------------------------------------

/** The temperatures of the chapter's text, in degrees C.  `from`/`to` null: open on that side. */
export const WINDOWS: readonly { family: string; bars: readonly { from: number | null; to: number | null; what: string; kind: "brittle" | "crack" | "weld" | "creep" }[] }[] = [
  { family: "carbon steel", bars: [{ from: null, to: 0, what: "may turn brittle", kind: "brittle" }, { from: 451, to: null, what: "creeps", kind: "creep" }] },
  { family: "304 and 316", bars: [{ from: 60, to: null, what: "cracks if chlorides are present", kind: "crack" }, { from: 450, to: 850, what: "loses passivity after welding", kind: "weld" }] },
  { family: "aluminium", bars: [{ from: 100, to: null, what: "creeps", kind: "creep" }] },
];
const TMIN = -200, TMAX = 900;
export const windowX = (t: number): number => 16 + ((t - TMIN) / (TMAX - TMIN)) * 368;
const HUE = { brittle: COLD, crack: WORK, weld: HEAT, creep: LOSS } as const;

export function WindowFigure(): JSX.Element {
  let y = 8;
  return (
    <Frame id="temperature-window" caption={"One scale of temperature for three families of metals; a bar is a range in which something other than even corrosion decides.  Carbon steel is closed on both sides: cold makes it brittle, heat makes it creep.  The austenitic steel and the "
      + "aluminium have no brittle bar, since both are face-centered cubic, and that is why they serve in the cold.  The bar of the chlorides starts at about 60 degrees C, far below any limit of strength, and it applies only with "
      + "chlorides and tensile stress together.  Positions are those of the text: the onset of creep is four tenths of the melting temperature, a rule of thumb, and the bar of the cold is drawn from 0 degrees C, the line the green-ammonia case uses; "
      + "the transition of a given steel is read from its own test."}>
      <svg viewBox="0 0 400 244" style={wide(620)} role="img" aria-label="Temperature ranges in which carbon steel, austenitic stainless steel and aluminium meet brittleness, cracking, sensitisation or creep">
        {WINDOWS.map((w) => {
          const top = y; y += 20 + 22 * w.bars.length + 6;
          return (
            <g key={w.family}>
              <T x={16} y={top + 12} anchor="start" size={12} bold>{w.family}</T>
              {w.bars.map((b, i) => {
                const a = windowX(b.from ?? TMIN), c = windowX(b.to ?? TMAX), yb = top + 18 + 22 * i, inside = c - a > 170;
                return (
                  <g key={b.what} data-window={`${w.family}/${b.kind}`} data-x0={a} data-x1={c}>
                    <rect x={a} y={yb} width={c - a} height={17} fill={HUE[b.kind]} opacity={0.85} />
                    {inside ? <T x={a + 8} y={yb + 12.5} anchor="start" bold fill={PAPER}>{b.what}</T>
                      : b.from === null ? <T x={c + 6} y={yb + 12.5} anchor="start" bold fill={HUE[b.kind]}>{b.what}</T>
                        : <T x={a - 6} y={yb + 12.5} anchor="end" bold fill={HUE[b.kind]}>{b.what}</T>}
                  </g>
                );
              })}
            </g>
          );
        })}
        <line x1={16} x2={384} y1={204} y2={204} stroke={INK} />
        {[-200, 0, 200, 400, 600, 800].map((v) => <g key={v}><line x1={windowX(v)} x2={windowX(v)} y1={204} y2={208} stroke={INK} /><T x={windowX(v)} y={221}>{String(v).replace("-", "\u2212")}</T></g>)}
        <T x={384} y={238} anchor="end" fill={DIM}>temperature of the metal, degrees C</T>
      </svg>
    </Frame>
  );
}
