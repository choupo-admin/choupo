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
  The drawn figures of the chapter "From ideal stages to hardware" (BACKLOG C1030).

    DiameterFigure   the built column over the two diameters its sections need, and the
                     approach to flooding against the diameter: rating and design read
                     one curve in two directions
    BedSlicesFigure  two beds of one packing on one ruler, each cut into its transfer units

  Every number is a golden row read by stagesToHardwareFacts.ts.  The curve is the
  page's: at one vapor flow the velocity goes with one over the area, so the approach
  to flooding goes with one over the square of the diameter (`approachAt`).
\*---------------------------------------------------------------------------*/

import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Panels, T, Thin, WORK, wide } from "./figureMarks.js";
import { golden, packedPair } from "./stagesToHardwareFacts.js";

const g4 = (v: number): string => String(Number(v.toPrecision(4))), g3 = (v: number): string => String(Number(v.toPrecision(3)));

// ---- 1. one curve, two directions ---------------------------------------------------------------------

export interface Diameters { built: number; stripping: number; rectifying: number; need: number; approach: number }
export function diameters(): Diameters {
  const built = golden("splitter", "diameter"), stripping = golden("splitter", "diameter_stripping"), rectifying = golden("splitter", "diameter_rectifying");
  return { built, stripping, rectifying, need: Math.max(stripping, rectifying), approach: golden("splitter", "floodApproach_max") };
}
/** PAGE: the approach to flooding of the busiest stage at another diameter and the same flows: the velocity goes with 1/D^2. */
export const approachAt = (d: Diameters, D: number): number => d.approach * (d.built / D) ** 2;
/** Pixels per metre of the plan view. */
export const PLAN_SCALE = 150;

export function DiameterFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const d = diameters(), cx = 150, cy = 112, r = (D: number): number => (D / 2) * PLAN_SCALE;
  const x0 = 42, x1 = 300, y0 = 190, y1 = 34, lo = 1, hi = 1.4, X = (v: number): number => x0 + ((v - lo) / (hi - lo)) * (x1 - x0), Y = (v: number): number => y0 - ((v - 0.4) / 0.7) * (y0 - y1);
  const design = approachAt(d, d.need), pts = Array.from({ length: 41 }, (_, i) => { const D = lo + ((hi - lo) * i) / 40; return `${X(D)},${Y(approachAt(d, D))}`; }).join(" ");
  const spare = (v: number): string => `${(100 * v).toFixed(0)} %`;
  return (
    <Frame id="diameter-two-ways" mark={mark} caption={`Left, the splitter from above, to scale: the shell as built, and the circles that its two sections need.  The margin is ${spare(1 - d.need / d.built)} of the diameter and ${spare(1 - (d.need / d.built) ** 2)} of the area, and the vapor velocity follows the area.  `
      + `Right, the busiest stage at the same flows in shells of other diameters.  Rating starts at the diameter and reads up to the approach to flooding (${g4(d.approach)}); design starts at a fraction and reads down to a diameter: the ${g4(d.need)} m that the stripping section needs stands where the curve crosses ${design.toFixed(2)}.  One curve, read in two directions.`}>
      <Panels>
        <svg viewBox="0 0 316 226" style={wide(400)} role="img" aria-label={`Plan of the column: built ${g4(d.built)} m, stripping section needs ${g4(d.stripping)} m, rectifying section ${g4(d.rectifying)} m`}>
          <circle cx={cx} cy={cy} r={r(d.built)} fill={COLD} fillOpacity={0.12} stroke={INK} strokeWidth={2} data-diameter={d.built} />
          <circle cx={cx} cy={cy} r={r(d.stripping)} fill={HEAT} fillOpacity={0.2} stroke={HEAT} strokeWidth={1.4} data-diameter={d.stripping} />
          <circle cx={cx} cy={cy} r={r(d.rectifying)} fill={HEAT} fillOpacity={0.22} stroke={HEAT} strokeWidth={1.4} strokeDasharray="4 3" data-diameter={d.rectifying} />
          <Thin from={[cx - r(d.built), cy]} to={[cx + r(d.built), cy]} both />
          <T x={cx} y={cy - 7} bold>{`built ${g4(d.built)} m`}</T>
          <line x1={cx + r(d.stripping) * 0.72} y1={cy - r(d.stripping) * 0.694} x2={236} y2={34} stroke={HEAT} /><T x={312} y={24} anchor="end">stripping section</T><T x={312} y={38} anchor="end">{`needs ${g4(d.stripping)} m`}</T>
          <line x1={cx + r(d.rectifying) * 0.72} y1={cy + r(d.rectifying) * 0.694} x2={234} y2={184} stroke={HEAT} strokeDasharray="4 3" /><T x={312} y={198} anchor="end">rectifying section</T><T x={312} y={212} anchor="end">{`needs ${g4(d.rectifying)} m`}</T>
        </svg>
        <svg viewBox="0 0 316 226" style={wide(400)} role="img" aria-label={`Approach to flooding against diameter: ${g4(d.approach)} at ${g4(d.built)} m and ${design.toFixed(2)} at ${g4(d.need)} m`}>
          <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={[1, 1.1, 1.2, 1.3, 1.4]} yt={[0.4, 0.6, 0.8, 1]} yname="approach to flooding, busiest stage" xname="diameter, m" />
          <polyline points={pts} fill="none" stroke={INK} strokeWidth={2} />
          <Thin from={[X(d.built), y0]} to={[X(d.built), Y(d.approach) + 4]} color={COLD} /><Thin from={[X(d.built) - 4, Y(d.approach)]} to={[x0 + 1, Y(d.approach)]} color={COLD} />
          <Thin from={[x0, Y(design)]} to={[X(d.need) - 4, Y(design)]} color={HEAT} /><Thin from={[X(d.need), Y(design) + 4]} to={[X(d.need), y0 - 1]} color={HEAT} />
          <circle cx={X(d.built)} cy={Y(d.approach)} r={4.5} fill={COLD} /><circle cx={X(d.need)} cy={Y(design)} r={4.5} fill={HEAT} />
          <T x={X(d.built) + 8} y={Y(d.approach) - 6} anchor="start" bold fill={COLD}>{`rating: ${g4(d.approach)}`}</T><T x={X(d.need) + 8} y={Y(design) - 8} anchor="start" bold fill={HEAT}>{`design: ${g4(d.need)} m`}</T>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 2. two beds on one ruler ---------------------------------------------------------------------------

/** Pixels per metre of the two beds. */
export const BED_SCALE = 32;
/** PAGE: the heights at which a bed of `height` has done one more transfer unit, from the top, the last slice what is left. */
export function slices(height: number, hog: number): { from: number; to: number; whole: boolean }[] {
  const n = Math.ceil(height / hog - 1e-9);
  return Array.from({ length: n }, (_, i) => ({ from: i * hog, to: Math.min(height, (i + 1) * hog), whole: (i + 1) * hog <= height * (1 + 1e-9) }));
}
export function BedSlicesFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const rows = packedPair(), y0 = 296, w = 62, at = [92, 262], hue = [COLD, FLOW], top = Math.max(...rows.map((r) => r.height)), Y = (m: number): number => y0 - m * BED_SCALE;
  const [a, b] = [rows[0]!, rows[1]!];
  return (
    <Frame id="bed-slices" mark={mark} caption={`Two beds of the same packing on one ruler, to scale, each cut into slices of one transfer unit; the pale slice is the part of a unit that is left.  The bed of ${g3(a.height)} m holds ${g4(a.nog)} units and the one of ${g3(b.height)} m holds ${g4(b.nog)}: the shorter bed does more.  `
      + `A slice for carbon dioxide is ${g4(a.hog / b.hog)} times as tall as one for ammonia, with the same metal inside, at liquid-to-gas ratios of ${g3(a.lOverV)} and ${g3(b.lOverV)}.  A height read in a catalogue was measured on one such bed, with one solute at the flows of the test, and it belongs to that test.  The widths are a sketch.`}>
      <svg viewBox="0 0 400 344" style={wide(560)} role="img" aria-label={rows.map((r) => `${r.label}: ${g3(r.height)} m of bed in ${g3(r.nog)} transfer units of ${g3(r.hog)} m`).join("; ")}>
        <line x1={44} x2={44} y1={y0} y2={Y(top)} stroke={INK} /><T x={14} y={Y(top) - 14} anchor="start" fill={DIM}>height, m</T>
        {[0, 2, 4, 6, 8].filter((v) => v <= top).map((v) => <g key={v}><line x1={40} x2={44} y1={Y(v)} y2={Y(v)} stroke={INK} /><T x={36} y={Y(v) + 4} anchor="end">{v}</T></g>)}
        <line x1={44} x2={392} y1={y0} y2={y0} stroke={INK} />
        {rows.map((r, i) => {
          const x = at[i]!, s = slices(r.height, r.hog), mid = s[Math.floor(s.length / 2)]!;
          return (
            <g key={r.solute} data-bed={r.solute} data-height={r.height * BED_SCALE}>
              {s.map((q, j) => <rect key={j} x={x} y={Y(r.height - q.from)} width={w} height={(q.to - q.from) * BED_SCALE} fill={hue[i]} opacity={q.whole ? (j % 2 ? 0.55 : 0.85) : 0.22} data-slice={(q.to - q.from) * BED_SCALE} />)}
              <rect x={x} y={Y(r.height)} width={w} height={r.height * BED_SCALE} fill="none" stroke={INK} strokeWidth={1.6} />
              <line x1={x + w + 4} x2={x + w + 10} y1={Y(r.height - mid.from)} y2={Y(r.height - mid.from)} stroke={WORK} /><line x1={x + w + 4} x2={x + w + 10} y1={Y(r.height - mid.to)} y2={Y(r.height - mid.to)} stroke={WORK} /><line x1={x + w + 7} x2={x + w + 7} y1={Y(r.height - mid.from)} y2={Y(r.height - mid.to)} stroke={WORK} strokeWidth={2} />
              <T x={x + w + 14} y={(Y(r.height - mid.from) + Y(r.height - mid.to)) / 2 - 2} anchor="start" bold>{`${g4(r.hog)} m`}</T><T x={x + w + 14} y={(Y(r.height - mid.from) + Y(r.height - mid.to)) / 2 + 11} anchor="start">one unit</T>
              <T x={x + w / 2} y={Y(r.height) - 8} bold>{`${g4(r.nog)} units`}</T>
              <T x={x + w / 2} y={y0 + 17}>{r.label.split(" in ")[0]}</T><T x={x + w / 2} y={y0 + 31}>{`in ${r.label.split(" in ")[1]}`}</T>
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}
