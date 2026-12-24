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
  ElectrolyteSolubilityFigures -- measured solubilities as points and the two
  models as lines (BACKLOG C1060): gypsum in NaCl at 35 °C, and gypsum and
  halite against temperature.  Numbers from electrolyteSolubilityFacts.ts.
\*---------------------------------------------------------------------------*/

import { Axes, COLD, DIM, HEAT, INK, PAPER, Panels, T, wide } from "./figureMarks.js";
import { BRINE, SOLIDS, celsius, type Solid } from "./electrolyteSolubilityFacts.js";

type XY = readonly [number, number];
const path = (pts: readonly XY[]): string => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

function Line({ id, pts, color, dash }: { id: string; pts: readonly XY[]; color: string; dash?: string }): JSX.Element {
  return <path data-line={id} d={path(pts)} fill="none" stroke={color} strokeWidth={2.2} strokeDasharray={dash} strokeLinejoin="round" />;
}
const Dot = ({ at }: { at: XY }): JSX.Element => <circle data-measured="" cx={at[0]} cy={at[1]} r={3.4} fill={INK} stroke={PAPER} strokeWidth={0.8} />;

export function BrineFigure(): JSX.Element {
  const W = 430, x0 = 46, x1 = 418, y0 = 280, y1 = 30;
  const X = (v: number): number => x0 + (x1 - x0) * v / 6.5, Y = (v: number): number => y0 - (y0 - y1) * v / 0.1;
  const line = (k: "pitzer" | "set" | "davies"): XY[] => BRINE.curve.map((r) => [X(r.nacl), Y(r[k])] as const);
  return (
    <svg viewBox={`0 0 ${W} 320`} style={wide(620)} role="img" aria-label="measured solubility of gypsum in sodium chloride solutions at 35 °C beside three models" data-svg="brine">
      <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={[0, 1, 2, 3, 4, 5, 6]} yt={[0, 0.02, 0.04, 0.06, 0.08, 0.1]} xname="NaCl, mol/kg" yname="gypsum dissolved, mol/kg" />
      <Line id="set" pts={line("set")} color={HEAT} />
      <Line id="pitzer" pts={line("pitzer")} color={COLD} />
      <Line id="davies" pts={line("davies")} color={DIM} dash="6 4" />
      {BRINE.zen.map((r, i) => <Dot key={i} at={[X(r.nacl), Y(r.measured)]} />)}
      <T x={X(4.6)} y={Y(0.0905)} fill={HEAT} bold>Leal2025</T>
      <T x={X(4.3)} y={Y(0.046)} fill={COLD} bold>Pitzer, set C</T>
      <T x={X(4.6)} y={Y(0.0195)} fill={DIM} bold>Davies</T>
      <T x={X(3.4)} y={Y(0.0655)} fill={INK} bold>measured</T>
    </svg>
  );
}

const PLOT: Readonly<Record<Solid, { lo: number; hi: number; yt: readonly number[]; top: number; name: string; pitzer: XY; set: XY }>> = {
  gypsum: { lo: 0, hi: 0.018, yt: [0, 0.005, 0.01, 0.015], top: 100, name: "gypsum, mol/kg", pitzer: [74, 0.0098], set: [80, 0.0157] },
  halite: { lo: 6, hi: 7.4, yt: [6, 6.2, 6.4, 6.6, 6.8, 7, 7.2], top: 100, name: "halite, mol/kg", pitzer: [66, 6.93], set: [84, 6.27] },
};

function SolidPlot({ solid }: { solid: Solid }): JSX.Element {
  const p = PLOT[solid], x0 = 48, x1 = 336, y0 = 250, y1 = 28;
  const X = (v: number): number => x0 + (x1 - x0) * v / p.top, Y = (v: number): number => y0 - (y0 - y1) * (v - p.lo) / (p.hi - p.lo);
  const line = (k: "pitzer" | "set"): XY[] => SOLIDS[solid].curve.map((r) => [X(celsius(r.T)), Y(r[k].s)] as const);
  return (
    <svg viewBox="0 0 350 290" style={wide(460)} role="img" aria-label={`measured solubility of ${solid} in water against temperature beside two models`} data-svg={solid}>
      <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={[0, 20, 40, 60, 80, 100]} yt={p.yt} xname="temperature, °C" yname={p.name} />
      <Line id="set" pts={line("set")} color={HEAT} /><Line id="pitzer" pts={line("pitzer")} color={COLD} />
      {SOLIDS[solid].rows.map((r) => <Dot key={r.T} at={[X(celsius(r.T)), Y(r.measured)]} />)}
      <T x={X(p.pitzer[0])} y={Y(p.pitzer[1])} fill={COLD} bold>Pitzer</T><T x={X(p.set[0])} y={Y(p.set[1])} fill={HEAT} bold>Leal2025</T>
    </svg>
  );
}

export function TemperatureFigure(): JSX.Element {
  return <Panels><SolidPlot solid="gypsum" /><SolidPlot solid="halite" /></Panels>;
}
