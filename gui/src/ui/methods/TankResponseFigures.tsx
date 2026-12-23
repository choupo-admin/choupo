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
  The drawn figures of the chapter "The tank in time" (BACKLOG C1030).

    RampFigure     the gap between the two flows and the moles it piles up
    LagFigure      the tracer response with the tangent that gives the time constant
    OutletsFigure  the same step with a pump and with a valve, tank beside curve

  Every curve is a column of the live runs of the page (tankResponseFacts.ts).
\*---------------------------------------------------------------------------*/

import { niceTicks } from "./axisTicks.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, T, Thin, wide } from "./figureMarks.js";
import { molesSlope, type TankRow, type TracerFacts } from "./tankResponseFacts.js";

const sig = (n: number) => (v: number | null | undefined): string => (typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "\u2014");
const g3 = sig(3), g4 = sig(4), g6 = sig(6);
const FLOW_UNIT = 1e-4;                                              // the ordinate of the flows, kmol/s per unit

/** Flows above, contents below on one axis of time; the tank at the left is filled on the scale of the lower ordinate. */
function OutletPanel({ rows, outlet, tMax, of }: { rows: readonly TankRow[]; outlet: "pump" | "valve"; tMax: number; of: "n" | "level" }): JSX.Element {
  const x0 = 158, x1 = 380, X = (t: number): number => x0 + (t / tMax) * (x1 - x0);
  const fy0 = 122, fy1 = 34, F = (f: number): number => fy0 - ((f / FLOW_UNIT - 5.2) / 1.2) * (fy0 - fy1);
  const cy0 = 296, cy1 = 168, top = 0.5, C = (v: number): number => cy0 - (v / top) * (cy0 - cy1);
  const first = rows[0]!, last = rows[rows.length - 1]!, stepT = Math.max(...rows.filter((r) => r.fIn === first.fIn).map((r) => r.t));
  const after = rows.filter((r) => r.t >= stepT), fin = last.fIn;
  const gap = [`${X(stepT)},${F(fin)}`, `${X(last.t)},${F(fin)}`, ...after.slice().reverse().map((r) => `${X(r.t)},${F(r.fOut)}`)].join(" ");
  const yt = C(last[of]), yi = C(first[of]), tx = 14, tw = 82;
  return (
    <svg viewBox="0 0 400 332" style={wide(520)} role="img" data-outlet={outlet}
      aria-label={`Tank emptied by a ${outlet}: the inlet and outlet flows against time above, the contents against time below, and the tank filled to the same scale`}>
      <Axes x0={x0} x1={x1} y0={fy0} y1={fy1} X={X} Y={(v) => F(v * FLOW_UNIT)} xt={niceTicks(0, tMax, 3)} yt={[5.2, 5.6, 6, 6.4]} yname={"flow, 10\u207B\u2074 kmol/s"} />
      <polygon points={gap} fill={HEAT} fillOpacity={0.35} data-gap="" />
      <polyline points={`${X(0)},${F(first.fIn)} ${X(stepT)},${F(first.fIn)} ${X(stepT)},${F(fin)} ${X(last.t)},${F(fin)}`} fill="none" stroke={COLD} strokeWidth={2.4} data-curve="in" />
      <polyline points={rows.map((r) => `${X(r.t)},${F(r.fOut)}`).join(" ")} fill="none" stroke={LOSS} strokeWidth={2.4} data-curve="out" />
      <T x={X(stepT) + 6} y={F(fin) - 6} anchor="start" size={12} bold fill={COLD}>in</T>
      <T x={x1} y={F(first.fOut) + 15} anchor="end" size={12} bold fill={LOSS}>{outlet === "pump" ? "out, set by the pump" : "out, through the valve"}</T>
      <Axes x0={x0} x1={x1} y0={cy0} y1={cy1} X={X} Y={C} xt={niceTicks(0, tMax, 3)} yt={niceTicks(0, top, 5)} xname="time, s" yname={of === "n" ? "moles held, kmol" : "level, m"} />
      <polyline points={rows.map((r) => `${X(r.t)},${C(r[of])}`).join(" ")} fill="none" stroke={FLOW} strokeWidth={2.6} data-curve={of} />
      <path d={`M${X(stepT)},${F(first.fIn)} V${fy0} M${X(stepT)},${cy1} V${cy0}`} fill="none" stroke={DIM} strokeDasharray="2 3" />
      {/* the tank, on the ordinate of the lower plot */}
      <rect x={tx} y={yi} width={tw} height={cy0 - yi} fill={FLOW} fillOpacity={0.45} /><rect x={tx} y={yt} width={tw} height={yi - yt} fill={HEAT} fillOpacity={0.45} data-added={last[of] - first[of]} />
      <path d={`M${tx},${cy1 - 4} V${cy0} H${tx + tw} V${cy1 - 4}`} fill="none" stroke={INK} strokeWidth={1.8} />
      <Thin from={[tx + 20, cy1 - 34]} to={[tx + 20, cy1 + 10]} color={COLD} width={3} /><T x={tx + 28} y={cy1 - 18} anchor="start" size={12} bold fill={COLD}>in</T>
      <T x={tx + tw / 2} y={(yt + yi) / 2 + 4} size={11}>added</T><T x={tx + tw / 2} y={(yi + cy0) / 2 + 4} size={11}>at the start</T>
      <path d={`M${tx + 20},${cy0} V${cy0 + 17} H${tx + 34}`} fill="none" stroke={LOSS} strokeWidth={3} />
      <Thin from={[tx + 54, cy0 + 17]} to={[tx + 78, cy0 + 17]} color={LOSS} width={3} />
      {outlet === "pump"
        ? <g><circle cx={tx + 44} cy={cy0 + 17} r={10} fill={PAPER} stroke={INK} strokeWidth={1.6} /><path d={`M${tx + 40},${cy0 + 10} V${cy0 + 24} L${tx + 53},${cy0 + 17} Z`} fill={INK} /></g>
        : <path d={`M${tx + 34},${cy0 + 9} V${cy0 + 25} L${tx + 54},${cy0 + 9} V${cy0 + 25} Z`} fill={PAPER} stroke={INK} strokeWidth={1.6} />}
      <T x={tx + 82} y={cy0 + 21} anchor="start" size={12} bold>{outlet}</T>
    </svg>
  );
}

const CURVES = [{ color: COLD, name: "flow in" }, { color: LOSS, name: "flow out" }, { color: HEAT, name: "the gap, and what it adds" }];

export function RampFigure({ rows }: { rows: readonly TankRow[] | null }): JSX.Element | null {
  if (!rows) return null;
  const a = rows.find((r) => r.t === 1200), b = rows[rows.length - 1]!;
  return (
    <Frame id="gap-and-ramp" caption={"The outlet set by a pump, engine run.  Above, the two flows: equal until the inlet steps, then apart by a gap that nothing closes, because the pump takes the same flow whatever the tank holds.  "
      + `Below, the moles held: they rise along a straight line, and its slope${a ? `, ${g6(molesSlope(a, b))} kmol/s,` : ""} is the height of the gap.  The shaded area above and the shaded layer in the tank are the same moles.`}>
      <OutletPanel rows={rows} outlet="pump" tMax={3000} of="n" />
      <Key items={CURVES} />
    </Frame>
  );
}

export function OutletsFigure({ pump, valve }: { pump: readonly TankRow[] | null; valve: readonly TankRow[] | null }): JSX.Element | null {
  if (!pump || !valve) return null;
  return (
    <Frame id="pump-or-valve" caption={"The same step in the same tank with two outlets, engine runs on one scale (the pump's run ends at half of the time).  With the pump the gap stays open and the level climbs as long as the run lasts.  "
      + "With the valve the rising level pushes more liquid out, the outflow climbs toward the inflow, the gap closes by itself and the level flattens.  The gap is what the tank integrates; the outlet decides whether the level can close it."}>
      <Panels min={320}>
        <OutletPanel rows={pump} outlet="pump" tMax={6000} of="level" />
        <OutletPanel rows={valve} outlet="valve" tMax={6000} of="level" />
      </Panels>
      <Key items={CURVES} />
    </Frame>
  );
}

export function LagFigure({ f, series }: { f: TracerFacts | null; series: readonly { t: number; covered: number }[] | null }): JSX.Element | null {
  if (!f || !series) return null;
  const tau = f.tau, tMax = Math.max(...series.map((p) => p.t));
  const x0 = 46, x1 = 388, y0 = 246, y1 = 30, X = (t: number): number => x0 + (t / tMax) * (x1 - x0), Y = (v: number): number => y0 - (v / 1.22) * (y0 - y1);
  const tangent = (t: number, c: number, id: string): JSX.Element => (
    <g data-tangent={id}><line x1={X(t)} y1={Y(c)} x2={X(t + tau)} y2={Y(1)} stroke={HEAT} strokeWidth={2} /><circle cx={X(t + tau)} cy={Y(1)} r={3.5} fill={HEAT} />
      <Thin from={[X(t), Y(1) - 9]} to={[X(t + tau), Y(1) - 9]} color={HEAT} both /><T x={X(t + tau / 2)} y={Y(1) - 15} size={12} bold fill={HEAT}>{"\u03C4"}</T></g>
  );
  return (
    <Frame id="time-constant" caption={"The tracer in the tank after its feed steps, engine run; the level and both flows stay as they were.  The feed jumps at once to the new value, the upper line, and the tank follows.  The rate at any moment is the distance "
      + `still to go divided by the time constant, so a tangent drawn from any point reaches the final value one time constant later: from the start at ${g3(tau)} s, and from the point reached at ${g3(tau)} s at twice that time.  `
      + `The tank itself has by then covered ${g4(f.coveredTau)} of the step, since the distance shrinks as it goes.  A time constant is read off a measured curve in this way.`}>
      <svg viewBox="0 0 404 290" style={wide(620)} role="img" aria-label="Fraction of the tracer step covered against time, with the tangent at the start reaching the final value after one time constant">
        <Axes x0={x0} x1={x1} y0={y0} y1={y1} X={X} Y={Y} xt={niceTicks(0, tMax, 6)} yt={niceTicks(0, 1, 5)} xname="time since the step, s" yname="fraction of the step covered" />
        <line x1={x0} x2={x1} y1={Y(1)} y2={Y(1)} stroke={COLD} strokeWidth={2} /><line x1={x0} x2={x0} y1={Y(0)} y2={Y(1)} stroke={COLD} strokeWidth={2.6} />
        <T x={x1} y={Y(1) - 7} anchor="end" size={12} bold fill={COLD}>the feed</T>
        <polyline points={series.map((p) => `${X(p.t)},${Y(p.covered)}`).join(" ")} fill="none" stroke={FLOW} strokeWidth={2.8} data-curve="covered" />
        <T x={X(3.1 * tau)} y={Y(0.86)} anchor="start" size={12} bold fill={FLOW}>the tank</T>
        {tangent(0, 0, "start")}{tangent(tau, f.coveredTau, "tau")}
        <path d={`M${X(tau)},${y0} V${Y(f.coveredTau)} H${x0}`} fill="none" stroke={INK} strokeDasharray="3 3" /><circle cx={X(tau)} cy={Y(f.coveredTau)} r={4.5} fill={FLOW} data-covered={f.coveredTau} />
        <T x={X(tau) + 8} y={Y(f.coveredTau) + 24} anchor="start" size={12} bold>{`${g4(f.coveredTau)} after ${g3(tau)} s`}</T>
      </svg>
    </Frame>
  );
}
