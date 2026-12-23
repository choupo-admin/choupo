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
  The drawn figures of the chapter "Exergy" (BACKLOG C1030).

    TwoReservoirsFigure   the same heat through a reversible engine from two
                          reservoirs, the work and the rest to scale
    HeatAreaFigure        the heat of the knob as an area on temperature against
                          entropy, cut by the environment
    CompressorFigure      one machine twice: its energy, all of it out again, and
                          its exergy, part of it gone

  EVERY NUMBER is a return of a function of WhatIsExergyTool.tsx on the declared
  reservoirs, or the recorded row of the compressor.
\*---------------------------------------------------------------------------*/

import { niceTicks } from "./axisTicks.js";
import { Axes, Band, DIM, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, WORK, wide } from "./figureMarks.js";
import { OriginMark } from "./origin.js";
import { COMPRESSOR_LEDGER, RESERVOIRS, compressorSplit, heatExergy } from "./WhatIsExergyTool.js";

const f1 = (v: number): string => v.toFixed(1);

// ---- 1. one heat, two reservoirs -------------------------------------------------------------------

export const HEAT_SCALE = 0.8;                                      // drawing units per kJ
function Engine({ Tr, x }: { Tr: number; x: number }): JSX.Element {
  const { Q_kJ: Q, T0_K } = RESERVOIRS, B = heatExergy(Q, Tr, T0_K), k = HEAT_SCALE;
  return (
    <g data-reservoir={Tr}>
      <rect x={x} y={14} width={150} height={26} rx={4} fill={HEAT} fillOpacity={0.2} stroke={HEAT} /><T x={x + 75} y={31} size={12} bold>{`reservoir, ${Tr} K`}</T>
      <Band id="heat" pts={[[x + 50, 40], [x + 50, 114]]} w={Q * k} color={HEAT} /><T x={x + 50} y={74} size={12} bold fill={PAPER}>heat</T><T x={x + 50} y={90} size={12} bold fill={PAPER}>{`${Q} kJ`}</T>
      <Band id="work" pts={[[x + 88, 134], [x + 172, 134]]} w={B * k} color={WORK} head={B * k < 24} />{B * k >= 24 && <polygon points={`${x + 171},${134 - B * k * 0.5 - 6} ${x + 187},134 ${x + 171},${134 + B * k * 0.5 + 6}`} fill={WORK} />}
      <Band id="rest" pts={[[x + 50, 154], [x + 50, 226]]} w={(Q - B) * k} color={REJECT} /><T x={x + 58 + ((Q - B) * k) / 2} y={206} anchor="start" size={12} bold>{`rest ${f1(Q - B)} kJ`}</T>
      <rect x={x} y={112} width={100} height={44} rx={20} fill={PAPER} stroke={INK} strokeWidth={1.8} /><T x={x + 50} y={131} size={11.5} bold>reversible</T><T x={x + 50} y={145} size={11.5} bold>engine</T>
      <T x={x + 104} y={134 + (B * k) / 2 + 20} anchor="start" size={12} bold fill={WORK}>{`work ${f1(B)} kJ`}</T>
    </g>
  );
}

export function TwoReservoirsFigure(): JSX.Element {
  const { T0_K, T_hot_K, T_warm_K } = RESERVOIRS;
  return (
    <Frame id="two-reservoirs" caption={"The same heat from the two reservoirs of the example, each through the best machine there is; the widths are to scale.  The heat that enters is equally wide, and the machine is reversible in both, so nothing is wasted.  "
      + "What differs is how much must go down to the environment to carry the entropy away: from the hot reservoir half of the heat, from the warm one most of it.  The band to the right is the exergy of the heat."}>
      <svg viewBox="0 0 400 262" style={wide(640)} role="img" aria-label="Two reversible engines fed with the same heat, one from a hot and one from a warm reservoir, with the work and the heat to the environment to scale">
        <Engine Tr={T_hot_K} x={8} /><Engine Tr={T_warm_K} x={212} />
        <rect x={8} y={226} width={384} height={26} rx={4} fill={REJECT} fillOpacity={0.2} stroke={REJECT} /><T x={200} y={243} size={12} bold>{`environment, ${T0_K} K`}</T>
      </svg>
    </Frame>
  );
}

// ---- 2. the heat of the knob, an area cut by the environment ------------------------------------------

export function HeatAreaFigure({ Tr }: { Tr: number }): JSX.Element {
  const { Q_kJ: Q, T0_K } = RESERVOIRS, B = heatExergy(Q, Tr, T0_K);
  const x0 = 46, x1 = 388, y0 = 246, y1 = 30, sMax = 0.35, tMax = 1200;
  const X = (s: number): number => x0 + (s / sMax) * (x1 - x0), Y = (t: number): number => y0 - (t / tMax) * (y0 - y1), s = Q / Tr;
  const curve = Array.from({ length: 60 }, (_, i) => Q / tMax + (i / 59) * (sMax - Q / tMax)).map((v) => `${X(v)},${Y(Q / v)}`).join(" ");
  const high = Y(T0_K) - Y(Tr) > 38;
  return (
    <Frame id="heat-as-area" caption={`The heat of the control as a rectangle: its height is the temperature, its width the entropy it brings, and its area is always ${Q} kJ, so its corner stays on the dashed curve.  The line of the environment cuts it.  `
      + "What lies below the line has to be given to the environment with the entropy; what stands above it is the exergy.  Lower the reservoir and the rectangle turns short and wide: almost all of it sinks below the line, although not one kilojoule is lost."}>
      <svg viewBox="0 0 400 284" style={wide(620)} role="img" aria-label="Rectangle of constant area on temperature against entropy, cut by the temperature of the environment into exergy above and heat rejected below">
        <rect x={X(0)} y={Y(Tr)} width={X(s) - X(0)} height={Y(T0_K) - Y(Tr)} fill={WORK} fillOpacity={0.75} data-area="exergy" />
        <rect x={X(0)} y={Y(T0_K)} width={X(s) - X(0)} height={y0 - Y(T0_K)} fill={REJECT} fillOpacity={0.6} data-area="rest" />
        <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={niceTicks(0, sMax, 7)} yt={niceTicks(0, tMax, 6)} xname="entropy that comes with the heat, kJ/K" yname="temperature, K" grid={false} />
        <polyline points={curve} fill="none" stroke={DIM} strokeDasharray="5 4" strokeWidth={1.4} data-curve="constant-heat" /><circle cx={X(s)} cy={Y(Tr)} r={4.5} fill={INK} />
        <line x1={x0} x2={x1} y1={Y(T0_K)} y2={Y(T0_K)} stroke={INK} strokeWidth={1.8} /><T x={x1} y={Y(T0_K) + 15} anchor="end" size={12} bold>{`environment, ${T0_K} K`}</T>
        {high ? <g><T x={x0 + 8} y={(Y(Tr) + Y(T0_K)) / 2 - 3} anchor="start" size={12} bold fill={PAPER}>exergy</T><T x={x0 + 8} y={(Y(Tr) + Y(T0_K)) / 2 + 12} anchor="start" size={12} bold fill={PAPER}>{`${f1(B)} kJ`}</T></g>
          : <T x={x0 + 8} y={Y(Tr) - 8} anchor="start" size={12} bold fill={WORK}>{`exergy ${f1(B)} kJ`}</T>}
        <T x={x0 + 8} y={y0 - 20} anchor="start" size={12} bold>{`rest ${f1(Q - B)} kJ`}</T>
        <T x={X(0.17)} y={Y(790)} anchor="start" fill={DIM}>{`corner of every rectangle of ${Q} kJ`}</T>
      </svg>
    </Frame>
  );
}

// ---- 3. the compressor: conserved, and not -----------------------------------------------------------

export const POWER_SCALE = 6;                                       // drawing units per kW
export function CompressorFigure(): JSX.Element {
  const W = COMPRESSOR_LEDGER.W_kW, s = compressorSplit(), k = POWER_SCALE, y = 74, top = y - (W * k) / 2;
  const Machine = <g><path d={`M112,${y - 46} L186,${y - 30} V${y + 30} L112,${y + 46} Z`} fill={PAPER} stroke={INK} strokeWidth={1.8} /><T x={149} y={y + 4} size={11} bold>compressor</T></g>;
  const yp = top + (s.isentropic * k) / 2, yh = top + s.isentropic * k + (s.heatKept * k) / 2, yd = top + s.kept * k + (s.destroyed * k) / 2;
  const intake = <g><Band id="work" pts={[[8, y], [116, y]]} w={W * k} color={WORK} /><T x={58} y={y - 3} size={12} bold fill={PAPER}>shaft work</T><T x={58} y={y + 13} size={12} bold fill={PAPER}>{`${W} kW`}</T></g>;
  return (
    <Frame id="energy-and-exergy" mark={<OriginMark of={["engine", "page"]} run={{ mode: "recorded", case: COMPRESSOR_LEDGER.case, commit: COMPRESSOR_LEDGER.engineCommit }}
      arithmetic="destroyed: T0 dS_gen times the feed; pressure: the shaft power times the isentropic efficiency, the exergy of the isentropic outlet because the feed is at the dead state; heat kept: the rest" />}
      caption={"One compressor, two accounts, widths to scale.  In the account of energy the work comes out whole: the machine is adiabatic and all of it leaves in a hotter, compressed stream.  In the account of exergy the feed brings nothing, since it is at the state of the environment, "
      + "and the same work comes out in three parts.  The first is what a perfect machine needs for this pressure; a second stays in the stream as temperature above the environment, and a later turbine or exchanger can still use it; the third, in red, is lost for good."}>
      <Panels min={300}>
        <svg viewBox="0 0 380 150" style={wide(470)} role="img" aria-label="Energy account of the compressor: the shaft work leaves whole with the stream">
          <T x={190} y={14} size={12.5} bold>Energy: all of it comes out</T>
          {intake}<Band id="enthalpy" pts={[[184, y], [276, y]]} w={W * k} color={HEAT} />{Machine}
          <T x={230} y={y - 3} size={12} bold fill={PAPER}>enthalpy</T><T x={230} y={y + 13} size={12} bold fill={PAPER}>{`${W} kW`}</T>
          <T x={284} y={y - 4} anchor="start" size={12}>in the hotter,</T><T x={284} y={y + 11} anchor="start" size={12}>denser stream</T>
        </svg>
        <svg viewBox="0 0 380 150" style={wide(470)} role="img" aria-label="Exergy account of the compressor: part of the work leaves as pressure, part as heat above the environment, part is destroyed">
          <T x={190} y={14} size={12.5} bold>Exergy: part of it is gone</T>
          {intake}<Band id="pressure" pts={[[184, yp], [276, yp]]} w={s.isentropic * k} color={WORK} /><Band id="heatKept" pts={[[184, yh], [276, yh]]} w={s.heatKept * k} color={HEAT} />
          <Band id="destroyed" pts={[[184, yd], [230, yd]]} w={s.destroyed * k} color={LOSS} />{Machine}
          <T x={284} y={yp + 4} anchor="start" size={12} bold fill={WORK}>{`pressure ${s.isentropic.toFixed(2)}`}</T>
          <T x={284} y={yh + 4} anchor="start" size={12} bold fill={HEAT}>{`hotter gas ${s.heatKept.toFixed(2)}`}</T>
          <T x={236} y={yd + 12} anchor="start" size={12} bold fill={LOSS}>{`destroyed ${s.destroyed.toFixed(2)} kW`}</T>
        </svg>
      </Panels>
      <Key items={[{ color: WORK, name: "work, and exergy as pressure" }, { color: HEAT, name: "energy or exergy held as temperature" }, { color: LOSS, name: "exergy destroyed" }]} />
    </Frame>
  );
}
