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
  The drawn figures of the chapter "The glass adsorption column" (BACKLOG C1030).

    BedLifeFigure     three materials in beads of one size: the time the bed could last and
                      the part of it that is used before the gas breaks through
    BedLengthFigure   four sizes of one material: the used and the unused length of the bed,
                      and the pressure that each size costs

  The rows are the engine's (figureRowsRecorded.json, block `glass`, written by
  bin/curate/c1030_figure_rows.py from the case the page runs, one run per packing).  The
  used fraction and the unused length are the page's divisions, as glassBed.ts makes them.
\*---------------------------------------------------------------------------*/

import { fmtPa, fmtPercent as pc, GLASS_BED_LENGTH_M, packingById, type PackingId } from "../../case/glassBed.js";
import { niceTicks } from "./axisTicks.js";
import FIGURE_ROWS from "./figureRowsRecorded.json";
import { COLD, DIM, Frame, HEAT, INK, Key, LOSS, T, wide } from "./figureMarks.js";

export interface GlassRow { id: PackingId; t5: number; tst: number; dP: number }
export const GLASS_ROWS: readonly GlassRow[] = FIGURE_ROWS.glass.rows as readonly GlassRow[];
export const GLASS_ROWS_CASE: string = FIGURE_ROWS.glass.case;
const row = (id: PackingId): GlassRow => { const r = GLASS_ROWS.find((q) => q.id === id); if (!r) throw new Error(`no recorded run of ${id}`); return r; };
/** PAGE: the fraction of the capacity used at breakthrough, and the length that is left, mm. */
export const used = (r: GlassRow): number => r.t5 / r.tst;
export const unusedMm = (r: GlassRow): number => 1000 * GLASS_BED_LENGTH_M * (1 - used(r));
export const MATERIALS_2MM: readonly PackingId[] = ["beads13X_2mm", "beads5A_2mm", "granulesCarbon_2mm"];
export const SIZES_13X: readonly PackingId[] = ["beads13X_4mm", "beads13X_2mm", "beads13X_1mm", "powder13X"];
const NAME: Partial<Record<PackingId, string>> = { beads13X_2mm: "13X", beads5A_2mm: "5A", granulesCarbon_2mm: "activated carbon" };

// ---- 1. the same fraction, another life ---------------------------------------------------------------

export const LIFE_X = { left: 12, right: 376 } as const;
export function BedLifeFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const rows = MATERIALS_2MM.map(row), top = Math.max(...rows.map((r) => r.tst)), X = (t: number): number => LIFE_X.left + (t / 3200) * (LIFE_X.right - LIFE_X.left), H = 158;
  const long = rows[0]!, short = rows[rows.length - 1]!;
  return (
    <Frame id="bed-life" mark={mark} caption={`Three beds of 2 mm particles under the same gas, times to scale.  A whole bar is the stoichiometric time: what the bed would last if its front were vertical.  The gas breaks through earlier, and the orange end of the bar is the part of the capacity still empty then; as a share of the bar it is also the share of the length, ${rows.map((r) => `${unusedMm(r).toFixed(0)} mm`).join(", ")} of the 500 mm.  `
      + `The fraction used is alike in the three, ${pc(Math.min(...rows.map(used)))} to ${pc(Math.max(...rows.map(used)))}, and yet the bed of ${NAME[long.id]} lasts ${(long.t5 / short.t5).toFixed(1)} times as long as that of carbon.  The fraction speaks of the sharpness of the front, the length of the bar of what the material holds.`}>
      <svg viewBox={`0 0 400 ${H + 36}`} style={wide(620)} role="img" aria-label={rows.map((r) => `${NAME[r.id]}: breakthrough at ${r.t5.toFixed(0)} s of ${r.tst.toFixed(0)} s`).join("; ")} data-top={top}>
        {niceTicks(0, 3200, 4).map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={6} y2={H} stroke={DIM} strokeOpacity={0.22} /><line x1={X(v)} x2={X(v)} y1={H} y2={H + 4} stroke={INK} /><T x={X(v)} y={H + 16}>{v}</T></g>)}
        {rows.map((r, i) => { const y = 26 + i * 46; return (
          <g key={r.id} data-life={r.id}>
            <T x={LIFE_X.left} y={y - 6} anchor="start"><tspan fontWeight={700}>{NAME[r.id]}</tspan>{`: through at ${r.t5.toFixed(0)} s of ${r.tst.toFixed(0)} s, ${pc(used(r))} used`}</T>
            <rect x={X(0)} y={y} width={X(r.t5) - X(0)} height={20} fill={COLD} data-seconds={r.t5} /><rect x={X(r.t5)} y={y} width={X(r.tst) - X(r.t5)} height={20} fill={HEAT} data-seconds={r.tst - r.t5} />
          </g>); })}
        <line x1={LIFE_X.left} x2={LIFE_X.right} y1={H} y2={H} stroke={INK} /><T x={LIFE_X.right} y={H + 31} anchor="end" fill={DIM}>time under the feed, s</T>
      </svg>
      <Key items={[{ color: COLD, name: "until the outlet reaches 5 % of the feed" }, { color: HEAT, name: "capacity still empty at that moment" }]} />
    </Frame>
  );
}

// ---- 2. what a finer particle buys, and what it costs ---------------------------------------------------

/** Pixels per millimetre of bed, and pixels per pascal. */
export const MM_SCALE = 0.36, PA_SCALE = 120 / 9000;
export function BedLengthFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const rows = SIZES_13X.map(row), L = 1000 * GLASS_BED_LENGTH_M, xb = 52, xp = 262, H = 206, a = rows[0]!, z = rows[rows.length - 1]!, one = rows[2]!;
  const mm = (r: GlassRow): string => `${packingById(r.id).dParticle_mm} mm`;
  return (
    <Frame id="bed-length" mark={mark} caption={`Four sizes of the same 13X.  Left, the bed on its side, to scale: the orange length is the part left unused at breakthrough.  Right, the pressure drop on a linear scale.  From ${mm(a)} to ${mm(one)} the bed gains ${(unusedMm(a) - unusedMm(one)).toFixed(0)} mm for ${(one.dP - a.dP).toFixed(0)} Pa; from ${mm(one)} to ${mm(z)} it gains ${(unusedMm(one) - unusedMm(z)).toFixed(0)} mm more for ${((z.dP - one.dP) / 1000).toFixed(1)} kPa.  `
      + `The orange length shrinks toward a floor, because the uptake inside the crystal is the same in every size; the coarse cells of the run add a few millimeters of their own to each.  The pressure grows almost with the inverse square of the particle diameter.  The bed is ${L} mm long in every row; its thickness here is a sketch.`}>
      <svg viewBox={`0 0 400 ${H + 36}`} style={wide(640)} role="img" aria-label={rows.map((r) => `${mm(r)}: ${unusedMm(r).toFixed(0)} mm unused, ${r.dP.toFixed(0)} Pa`).join("; ")}>
        <T x={xb} y={13} anchor="start" bold>length of the bed</T><T x={xp} y={13} anchor="start" bold>pressure drop</T>
        {rows.map((r, i) => { const y = 34 + i * 44, u = unusedMm(r); return (
          <g key={r.id} data-size={r.id}>
            <T x={xb - 8} y={y + 15} anchor="end" bold>{mm(r)}</T>
            <rect x={xb} y={y} width={(L - u) * MM_SCALE} height={22} fill={COLD} data-mm={L - u} /><rect x={xb + (L - u) * MM_SCALE} y={y} width={u * MM_SCALE} height={22} fill={HEAT} data-mm={u} />
            <T x={xb + L * MM_SCALE} y={y - 4} anchor="end">{`${u.toFixed(0)} mm unused`}</T>
            <rect x={xp} y={y} width={r.dP * PA_SCALE} height={22} fill={LOSS} opacity={0.85} data-pa={r.dP} />
            <T x={xp + 5} y={y - 4} anchor="start">{r.dP < 1000 ? fmtPa(r.dP) : `${(r.dP / 1000).toFixed(2)} kPa`}</T>
          </g>); })}
        <line x1={xb} x2={xb + L * MM_SCALE} y1={H} y2={H} stroke={INK} />{[0, 250, 500].map((v) => <g key={v}><line x1={xb + v * MM_SCALE} x2={xb + v * MM_SCALE} y1={H} y2={H + 4} stroke={INK} /><T x={xb + v * MM_SCALE} y={H + 16}>{v}</T></g>)}<T x={xb + L * MM_SCALE} y={H + 31} anchor="end" fill={DIM}>mm, inlet at the left</T>
        <line x1={xp} x2={xp + 120} y1={H} y2={H} stroke={INK} /><line x1={xp} x2={xp} y1={24} y2={H} stroke={INK} />{[0, 3, 6, 9].map((v) => <g key={v}><line x1={xp + 1000 * v * PA_SCALE} x2={xp + 1000 * v * PA_SCALE} y1={H} y2={H + 4} stroke={INK} /><T x={xp + 1000 * v * PA_SCALE} y={H + 16}>{v}</T></g>)}<T x={xp + 120} y={H + 31} anchor="end" fill={DIM}>kPa</T>
      </svg>
    </Frame>
  );
}
