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
  The drawn figures of the chapter "Reaction equilibrium" (BACKLOG C1030).

    GibbsAlongExtentFigure   G of the vessel against the extent, its slope at three
                             points, and the straight line it would be unmixed
    QuotientFigure           the quotient against the extent, on the same axis, with
                             the constant at three temperatures as horizontal lines

  EVERY NUMBER is a return of reactionEquilibriumFacts.ts.  The curve of G is a
  recorded engine run (H and S of the mixtures); the minimum marked on it is the
  live Gibbs reactor's, another route; the slopes are R T ln(Q/K) of Step 4.
\*---------------------------------------------------------------------------*/

import { niceTicks } from "./axisTicks.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, LOSS, T, Thin, wide } from "./figureMarks.js";
import { OriginMark } from "./origin.js";
import { K_CASE, SHIFT_T, FEED_N0, gibbsCurve, quotientAt, rowAt, slopeAt, type KRow, type ShiftFacts } from "./reactionEquilibriumFacts.js";

const sig = (n: number) => (v: number | null | undefined): string => (typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "\u2014");
const g3 = sig(3), g4 = sig(4);
/** The two points, besides the minimum, at which the slope is drawn: shares of full conversion, one on each side. */
export const SLOPE_AT = [0.16, 0.92] as const;
const XMAX = FEED_N0.CO;
const x0 = 46, x1 = 388;
const X = (xi: number): number => x0 + (xi / XMAX) * (x1 - x0);

export function GibbsAlongExtentFigure({ s, rows }: { s: ShiftFacts | null; rows: readonly KRow[] | null }): JSX.Element {
  const c = gibbsCurve(), end = c[c.length - 1]!, K = rowAt(rows, SHIFT_T)?.K;
  const y0 = 262, y1 = 30, lo = -8, Y = (g: number): number => y1 + ((0 - g) / (0 - lo)) * (y0 - y1);
  const at = (xi: number): number => { const i = c.findIndex((r) => r.xi >= xi), b = c[i]!, a = c[i - 1] ?? b; return a.xi === b.xi ? b.g_kJ : a.g_kJ + ((xi - a.xi) / (b.xi - a.xi)) * (b.g_kJ - a.g_kJ); };
  const xe = s?.xi.CO;
  const tangent = (xi: number, half: number, color: string, id: string): JSX.Element | null => {
    if (K === undefined) return null;
    const m = slopeAt(xi, K), g = at(xi), dir = m < 0 ? 1 : -1;
    return <g data-slope={id} data-value={m}><Thin from={[X(xi - dir * half), Y(g - dir * half * m)]} to={[X(xi + dir * half), Y(g + dir * half * m)]} color={color} width={2} /><circle cx={X(xi)} cy={Y(g)} r={4} fill={color} /></g>;
  };
  const xa = SLOPE_AT[0] * XMAX, xb = SLOPE_AT[1] * XMAX;
  return (
    <Frame id="gibbs-along-extent" mark={<OriginMark of={["engine", "page"]} run={{ mode: "recorded", case: K_CASE, commit: "recorded run" }}
      note="the enthalpy and the entropy of each mixture along the reaction are a recorded run on the property package of the case; the marked minimum is the live Gibbs reactor's"
      arithmetic="G = H - T S of one mole of mixture, less that of the feed; the slopes are R T ln(Q/K), the relation of Step 4; the dashed line joins the two ends" />}
      caption={"The Gibbs energy of the contents of the vessel along the only variable left, the extent.  At the left end nothing has reacted, at the right end everything.  The arrows are the slope, "
      + "the reaction Gibbs energy, pointing the way G falls: forward on the left, backward on the right, and flat at the bottom, where the vessel rests.  The dashed line is the same reaction "
      + "with the products kept apart from the reactants: it falls to the end, and the reaction would run to completion.  The curve sags below it because the products mix with what is left of the reactants, and that is why "
      + "the lowest point lies inside and not at an end."}>
      <svg viewBox="0 0 400 300" style={wide(620)} role="img" aria-label="Gibbs energy against the extent of reaction, a curve with its minimum inside the range, tangents at three points, and the straight line of the unmixed gases">
        <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={niceTicks(0, XMAX, 5)} yt={niceTicks(lo, 0, 4)} xname="extent of reaction, mol" yname="G less that of the feed, kJ per mol of mixture" />
        <line x1={X(0)} y1={Y(0)} x2={X(end.xi)} y2={Y(end.g_kJ)} stroke={DIM} strokeWidth={1.6} strokeDasharray="6 4" data-curve="unmixed" />
        <T x={X(0.2)} y={Y(-1.1)} anchor="start" fill={DIM}>products kept apart: a straight line</T>
        <polyline points={c.map((r) => `${X(r.xi)},${Y(r.g_kJ)}`).join(" ")} fill="none" stroke={COLD} strokeWidth={2.6} data-curve="G" />
        {tangent(xa, 0.045, HEAT, "forward")}{tangent(xb, 0.022, LOSS, "backward")}
        <T x={X(xa) + 12} y={Y(at(xa)) - 2} size={12} bold fill={HEAT} anchor="start">forward</T>
        <T x={X(xb) - 2} y={Y(at(xb)) + 30} size={12} bold fill={LOSS} anchor="start">back</T>
        {xe !== undefined && <g data-minimum={g4(xe)}>
          <line x1={X(xe) - 34} x2={X(xe) + 34} y1={Y(at(xe))} y2={Y(at(xe))} stroke={FLOW} strokeWidth={2} /><circle cx={X(xe)} cy={Y(at(xe))} r={5} fill={FLOW} />
          <line x1={X(xe)} x2={X(xe)} y1={Y(at(xe)) + 6} y2={y0} stroke={FLOW} strokeDasharray="3 3" />
          <T x={X(xe) - 6} y={y0 - 5} anchor="end" size={12} bold fill={FLOW}>{`rests at ${g4(xe)}`}</T></g>}
        <Thin from={[X(0.25), Y(end.g_kJ / 2)]} to={[X(0.25), Y(at(0.25))]} /><T x={X(0.25) + 8} y={Y(-5.3)} anchor="start">what the mixing of products</T><T x={X(0.25) + 8} y={Y(-5.8)} anchor="start">and reactants takes off G</T>
      </svg>
    </Frame>
  );
}

/** The temperatures whose constant is drawn: the two ends of the table and the reactor's. */
export const K_LINES = [600, 800, 1000] as const;
export function QuotientFigure({ s, rows }: { s: ShiftFacts | null; rows: readonly KRow[] | null }): JSX.Element {
  const y0 = 252, y1 = 30, lo = 0.01, hi = 100, Y = (q: number): number => y0 - (Math.log10(q / lo) / Math.log10(hi / lo)) * (y0 - y1);
  const N = 160, pts = Array.from({ length: N - 1 }, (_, i) => ((i + 1) / N) * XMAX).map((xi) => ({ xi, q: quotientAt(xi) })).filter((p) => p.q >= lo && p.q <= hi);
  const xe = s?.xi.CO, Ke = rowAt(rows, SHIFT_T)?.K;
  return (
    <Frame id="quotient-and-constant" mark={<OriginMark of="page" arithmetic="the quotient of the amounts at each extent, from the feed; K of the table at three of its temperatures; the marked extent is the Gibbs reactor's" />}
      caption={"The same question on the same axis: the quotient of the mixture rises with the extent, from nothing in the feed to no limit at the end, and the constant is a level.  Below the level the mixture moves "
      + "forward, above it back, and it rests where the two cross, at the extent of the lowest G of Step 2.  Heating leaves the curve of the quotient where it is and lowers the level, because this reaction gives out heat: "
      + "the crossing slides to the left, to a smaller extent.  That slide is Le Chatelier's principle for a change of temperature."}>
      <svg viewBox="0 0 400 290" style={wide(620)} role="img" aria-label="Reaction quotient on a logarithmic axis against the extent, crossing the equilibrium constant at three temperatures">
        <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={niceTicks(0, XMAX, 5)} yt={[0.01, 0.1, 1, 10, 100]} xname="extent of reaction, mol" yname="quotient Q and constant K, logarithmic" />
        {K_LINES.map((t) => { const K = rowAt(rows, t)?.K; const on = t === SHIFT_T; return K === undefined ? null : (
          <g key={t} data-k-line={t}><line x1={x0} x2={x1} y1={Y(K)} y2={Y(K)} stroke={on ? FLOW : DIM} strokeWidth={on ? 2.2 : 1.3} strokeDasharray={on ? undefined : "6 4"} />
            <T x={x0 + 8} y={Y(K) - 5} anchor="start" bold={on} fill={on ? FLOW : DIM}>{`K at ${t} K: ${g3(K)}`}</T></g>); })}
        <polyline points={pts.map((p) => `${X(p.xi)},${Y(p.q)}`).join(" ")} fill="none" stroke={COLD} strokeWidth={2.6} data-curve="Q" />
        <T x={X(0.43)} y={Y(52)} anchor="end" size={12} bold fill={COLD}>Q of the mixture</T>
        {xe !== undefined && Ke !== undefined && <g><line x1={X(xe)} x2={X(xe)} y1={Y(Ke) + 6} y2={y0} stroke={FLOW} strokeDasharray="3 3" /><circle cx={X(xe)} cy={Y(Ke)} r={5} fill={FLOW} />
          <T x={X(xe) - 6} y={y0 - 6} anchor="end" size={12} bold fill={FLOW}>{`rests at ${g4(xe)}`}</T>
          <Thin from={[X(xe) - 48, y0 - 27]} to={[X(xe) - 10, y0 - 27]} color={HEAT} width={2} /><T x={X(xe) - 53} y={y0 - 23} anchor="end" size={12} bold fill={HEAT}>Q below K: forward</T>
          <Thin from={[X(xe) + 48, y0 - 27]} to={[X(xe) + 10, y0 - 27]} color={LOSS} width={2} /><T x={X(xe) + 10} y={y0 - 37} anchor="start" size={12} bold fill={LOSS}>Q above K: back</T></g>}
        <line x1={x0} x2={x1} y1={y0} y2={y0} stroke={INK} />
      </svg>
    </Frame>
  );
}
