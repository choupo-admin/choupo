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
  The drawn figure of the chapter "Sources of property data" (BACKLOG C1030).

    HeldOutFigure  the bubble temperature of the fitted pair less the measured one, point by
                   point, over the stated uncertainty of each measurement and inside the
                   allowance that was declared before the fit

  The differences are the engine's (figureRowsRecorded.json, block `heldout`, written by
  bin/curate/c1030_figure_rows.py, which holds their mean and largest to the golden rows);
  the uncertainties and the two endpoint errors are the case's files (dataSourcesCase.ts).
\*---------------------------------------------------------------------------*/

import FIGURE_ROWS from "./figureRowsRecorded.json";
import type { CaseReading } from "./dataSourcesCase.js";
import { Axes, COLD, DIM, Frame, HEAT, INK, Key, REJECT, T, wide } from "./figureMarks.js";

export interface HeldPoint { x: number; d: number; held: boolean; U: number }
export const HELD_CASE: string = FIGURE_ROWS.heldout.case;
/** The recorded differences beside the uncertainty that the dataset states for the same row. */
export function heldPoints(c: CaseReading): HeldPoint[] {
  return FIGURE_ROWS.heldout.rows.map((r) => {
    const row = c.rows.find((q) => Math.abs(q.x1 - r.x) < 1e-9);
    if (!row) throw new Error(`no measured point at x = ${r.x}`);
    return { x: r.x, d: r.d, held: r.held, U: row.U };
  });
}
/** PAGE: the allowance of the declared rule, the largest held-out uncertainty and the two endpoint errors, K. */
export const allowanceK = (c: CaseReading): number => c.maxU + c.endpoints.water + c.endpoints.ethanol;
const mean = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
const P = { x0: 48, x1: 388, y0: 246, y1: 30, top: 0.5 } as const;
export const heldX = (x: number): number => P.x0 + x * (P.x1 - P.x0);
export const heldY = (d: number): number => (P.y0 + P.y1) / 2 - (d / P.top) * ((P.y0 - P.y1) / 2);

export function HeldOutFigure({ reading, mark }: { reading: CaseReading; mark?: React.ReactNode }): JSX.Element {
  const p = heldPoints(reading), held = p.filter((q) => q.held), X = heldX, Y = heldY, D = allowanceK(reading), aad = mean(held.map((q) => Math.abs(q.d))), U = mean(held.map((q) => q.U));
  const far = held.filter((q) => Math.abs(q.d) > q.U), over = held.filter((q) => Math.abs(q.d) > D), worst = held.reduce((a, b) => (Math.abs(b.d) > Math.abs(a.d) ? b : a));
  const WORD = ["None", "One", "Two", "Three", "Four"];
  return (
    <Frame id="held-out-points" mark={mark} caption={`What the fitted pair gives less what was measured, at each point.  The bars are the uncertainty stated for each measurement and the shaded strip is the allowance declared before the fit, ${D.toFixed(3)} K to either side.  The ten points of the fit hug the line, which shows only that the fit was done; the four orange ones are the test.  `
      + `The verdict is taken on their mean distance, ${aad.toFixed(4)} K, below the mean uncertainty of ${U.toFixed(4)} K.  The mean hides a spread: ${WORD[far.length]!.toLowerCase()} of the four lie outside their own bar, and the point at x = ${worst.x}, ${Math.abs(worst.d).toFixed(2)} K away, lies outside the ${over.length === 1 ? "strip too" : "strip"}.  A pair can be accepted by the rule and still be watched where that point stands.`}>
      <svg viewBox="0 0 400 284" style={wide(640)} role="img" aria-label={`Model less measured bubble temperature against the ethanol fraction: held-out points ${held.map((q) => `${q.d.toFixed(2)} K at ${q.x}`).join(", ")}; allowance ${D.toFixed(3)} K`}>
        <rect x={P.x0} y={Y(D)} width={P.x1 - P.x0} height={Y(-D) - Y(D)} fill={COLD} opacity={0.16} data-allowance={D} />
        <Axes x0={P.x0} x1={P.x1} y0={P.y0} y1={P.y1} X={X} Y={Y} xt={[0, 0.2, 0.4, 0.6, 0.8, 1]} yt={[-0.4, -0.2, 0, 0.2, 0.4]} yname="model less measured, K" xname="mole fraction of ethanol in the liquid" />
        <line x1={P.x0} x2={P.x1} y1={Y(0)} y2={Y(0)} stroke={INK} strokeWidth={1.2} />
        {p.map((q) => { const c = q.held ? HEAT : REJECT; return (
          <g key={q.x} data-point={q.held ? "held" : "fit"} data-x={q.x} data-d={q.d}>
            <line x1={X(q.x)} x2={X(q.x)} y1={Y(q.U)} y2={Y(-q.U)} stroke={c} strokeWidth={q.held ? 5 : 3} strokeOpacity={0.38} data-bar={Y(-q.U) - Y(q.U)} />
            <circle cx={X(q.x)} cy={Y(q.d)} r={q.held ? 4.8 : 3.2} fill={c} />
          </g>); })}
        {held.map((q) => <T key={q.x} x={X(q.x) + 8} y={Y(q.d) + (q.d < 0 ? 12 : q.d < 0.1 ? 17 : -6)} anchor="start" bold>{q.d.toFixed(2).replace("-", "\u2212")}</T>)}
        <T x={P.x1 - 3} y={Y(-D) + 14} anchor="end" fill={DIM}>{`allowance, ${D.toFixed(3)} K`}</T>
      </svg>
      <Key items={[{ color: HEAT, name: "held out, the fit never saw it" }, { color: REJECT, name: "used in the fit" }]} />
    </Frame>
  );
}
