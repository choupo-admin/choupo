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
  The drawn figures of the chapter "Dimensionless groups" (BACKLOG C1030).

    CollapseFigure   the friction factor of three pipes against the velocity, and the
                     same runs against the Reynolds number
    BiotFigure       a hot wall cooled through a film at three Biot numbers: where the
                     difference of temperature is spent

  The runs are the engine's (figureRowsRecorded.json, block `pipe`, written by
  bin/curate/c1030_figure_rows.py from pipe01_water_line).  The profiles of the
  second figure are the definition of the group and nothing else: at steady state one
  flux crosses the solid and the film, so the two drops stand as Bi to 1 (`biotSplit`).
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";

import FIGURE_ROWS from "./figureRowsRecorded.json";
import { COLD, DIM, Frame, HEAT, INK, Key, Panels, REJECT, T, Thin, WORK, wide } from "./figureMarks.js";

// ---- 1. many curves, one curve ----------------------------------------------------------------------

export interface PipeLine { id: string; D: number; T: number; rows: readonly { v: number; Re: number; f: number }[] }
export const PIPE_LINES: readonly PipeLine[] = FIGURE_ROWS.pipe.lines;
export const PIPE_CASE: string = FIGURE_ROWS.pipe.case;
const HUE: Record<string, string> = { case: COLD, hot: HEAT, narrow: WORK };
const NAME = (l: PipeLine): string => `${l.D * 1000} mm, water at ${l.T} K`;

const X0 = 46, X1 = 300, Y0 = 176, Y1 = 26, FLO = 0.015, FHI = 0.035;
export const fY = (f: number): number => Y0 - ((Math.log(f) - Math.log(FLO)) / (Math.log(FHI) - Math.log(FLO))) * (Y0 - Y1);
export const logX = (lo: number, hi: number) => (v: number): number => X0 + ((Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo))) * (X1 - X0);
const Mark = ({ id, x, y }: { id: string; x: number; y: number }): JSX.Element => id === "case" ? <circle cx={x} cy={y} r={4.6} fill={HUE[id]} />
  : id === "hot" ? <rect x={x - 4.2} y={y - 4.2} width={8.4} height={8.4} fill={HUE[id]} /> : <polygon points={`${x},${y - 5.6} ${x + 5.4},${y + 4} ${x - 5.4},${y + 4}`} fill={HUE[id]} />;

function FrictionPlot({ by }: { by: "v" | "Re" }): JSX.Element {
  const [lo, hi] = by === "v" ? [0.15, 6] : [8e3, 1.6e6], X = logX(lo, hi);
  const xt = by === "v" ? [0.2, 0.5, 1, 2, 5].map((v) => ({ v, s: String(v) })) : [{ v: 1e4, s: "10\u2074" }, { v: 1e5, s: "10\u2075" }, { v: 1e6, s: "10\u2076" }];
  return (
    <svg viewBox="0 0 316 220" style={wide(430)} role="img" data-friction-by={by}
      aria-label={by === "v" ? "Friction factor against velocity: three separate curves" : "Friction factor against the Reynolds number: the three sets of runs on one curve"}>
      {[0.015, 0.02, 0.025, 0.03, 0.035].map((f) => <g key={f}><line x1={X0} x2={X1} y1={fY(f)} y2={fY(f)} stroke={DIM} strokeOpacity={0.22} /><T x={X0 - 6} y={fY(f) + 4} anchor="end">{f}</T></g>)}
      {xt.map((t) => <g key={t.s}><line x1={X(t.v)} x2={X(t.v)} y1={Y0} y2={Y0 + 4} stroke={INK} /><T x={X(t.v)} y={Y0 + 17}>{t.s}</T></g>)}
      <line x1={X0} x2={X1} y1={Y0} y2={Y0} stroke={INK} /><line x1={X0} x2={X0} y1={Y0} y2={Y1} stroke={INK} />
      <T x={8} y={13} anchor="start" fill={DIM}>friction factor</T><T x={X1} y={Y0 + 34} anchor="end" fill={DIM}>{by === "v" ? "velocity, m/s" : "Reynolds number"}</T>
      {PIPE_LINES.map((l) => <polyline key={l.id} points={l.rows.map((r) => `${X(r[by])},${fY(r.f)}`).join(" ")} fill="none" stroke={HUE[l.id]} strokeWidth={1.4} strokeOpacity={0.7} />)}
      {PIPE_LINES.map((l) => <g key={l.id} data-line={l.id}>{l.rows.map((r) => <Mark key={r.v} id={l.id} x={X(r[by])} y={fY(r.f)} />)}</g>)}
    </svg>
  );
}

export function CollapseFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  return (
    <Frame id="collapse" mark={mark} caption={"Eighteen runs of one pipe, drawn twice.  Against the velocity they fall on three curves: a narrower pipe rubs more, a hotter and thinner water rubs less, and each new fluid or size would need a curve of its own.  "
      + "Against the Reynolds number the same eighteen points lie on one curve.  Nothing was fitted between the two drawings: each velocity was only multiplied by the diameter over the kinematic viscosity of its own run.  "
      + "The narrow pipe at twice the velocity is the same flow as the wide one, and has the same friction factor.  The engine computes the friction from the Reynolds number and the relative roughness, kept equal in the three pipes, so the figure shows "
      + "what the group does to a set of numbers; it is not a measurement."}>
      <Panels min={270}>
        <Box><Text size="sm" fw={700} ta="center">Against the velocity: three curves</Text><FrictionPlot by="v" /></Box>
        <Box><Text size="sm" fw={700} ta="center">Against the group: one curve</Text><FrictionPlot by="Re" /></Box>
      </Panels>
      <Key items={PIPE_LINES.map((l) => ({ color: HUE[l.id]!, name: NAME(l) }))} />
    </Frame>
  );
}

// ---- 2. where the difference of temperature is spent ------------------------------------------------

export const BIOTS = [0.1, 1, 10] as const;
/** PAGE: one flux through a slab of thickness L and its film: the shares of the whole difference in each. */
export function biotSplit(Bi: number): { solid: number; film: number } { return { solid: Bi / (1 + Bi), film: 1 / (1 + Bi) }; }

function BiotWall({ Bi }: { Bi: number }): JSX.Element {
  const s = biotSplit(Bi), top = 34, bot = 160, Y = (share: number): number => top + share * (bot - top), xw = 124, xf = 156;
  const pct = (v: number): string => `${(100 * v).toFixed(0)} %`;
  return (
    <svg viewBox="0 0 220 202" style={wide(290)} role="img" data-biot={Bi} aria-label={`Biot number ${Bi}: ${pct(s.solid)} of the temperature difference in the solid, ${pct(s.film)} in the film`}>
      <rect x={16} y={20} width={xw - 16} height={152} fill={REJECT} opacity={0.35} /><rect x={xw} y={20} width={xf - xw} height={152} fill={COLD} opacity={0.18} />
      <line x1={16} x2={xw} y1={Y(0)} y2={Y(s.solid)} stroke={HEAT} strokeWidth={3} data-drop="solid" /><line x1={xw} x2={xf} y1={Y(s.solid)} y2={Y(1)} stroke={COLD} strokeWidth={3} data-drop="film" />
      <line x1={xf} x2={212} y1={Y(1)} y2={Y(1)} stroke={COLD} strokeWidth={3} /><line x1={16} x2={212} y1={Y(0)} y2={Y(0)} stroke={DIM} strokeDasharray="3 3" />
      <line x1={xw} x2={212} y1={Y(s.solid)} y2={Y(s.solid)} stroke={DIM} strokeDasharray="3 3" />
      {s.solid > 0.2 && <Thin from={[184, Y(0)]} to={[184, Y(s.solid)]} both color={HEAT} />}{s.film > 0.2 && <Thin from={[184, Y(s.solid)]} to={[184, Y(1)]} both color={COLD} />}
      <T x={190} y={s.solid > 0.2 ? Y(s.solid / 2) + 4 : Y(0) - 5} anchor="start" bold fill={HEAT}>{pct(s.solid)}</T>
      <T x={190} y={s.film > 0.2 ? Y(s.solid + s.film / 2) + 4 : Y(1) + 15} anchor="start" bold fill={COLD}>{pct(s.film)}</T>
      <T x={70} y={194} bold>solid</T><T x={(xw + xf) / 2} y={194} bold>film</T><T x={192} y={194}>fluid</T>
    </svg>
  );
}

const READ: Record<number, string> = { 0.1: "the film controls", 1: "both matter", 10: "the solid controls" };
export function BiotFigure(): JSX.Element {
  return (
    <Frame id="biot-wall" caption={"The same difference of temperature, from the hot face of a wall to the fluid, spent in two places.  One flux crosses the solid and then the film, so the larger drop is where the resistance is, and the drop in the solid over the drop in the film "
      + "is the Biot number.  At a tenth, the solid is almost at one temperature: a better conductor would change little, and a thinner film would change most of it.  At ten, the reverse.  The Nusselt number carries the same letters and is not in this figure: "
      + "it divides by the conductivity of the fluid and says how thin the film is, whatever stands behind it.  Heights to scale; the thickness of the film is schematic; steady state, one flat wall."}>
      <Panels min={190}>
        {BIOTS.map((b) => <Box key={b}><Text size="sm" fw={700} ta="center">{`Bi = ${b}: ${READ[b]}`}</Text><BiotWall Bi={b} /></Box>)}
      </Panels>
    </Frame>
  );
}
