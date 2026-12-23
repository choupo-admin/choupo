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
  The drawn figures of the chapter "Every solvent in the catalogue" (BACKLOG C1030).

    DistanceMapFigure   every solvent of the screen placed so that its distance to the
                        origin, on the paper, IS the distance of Hansen
    BlendPlaneFigure    the plane through the solute and the two parents of the best
                        pair: the straight line of their blends crossing the sphere

  The triples, the distances and the blends are the rows of the engine's CSV; the
  placement is geometry on them (`mapPoint`, `blendPlane`), and the test holds each
  drawn distance equal to the engine's Ra.
\*---------------------------------------------------------------------------*/

import { niceTicks } from "./axisTicks.js";
import { DIM, FLOW, Frame, INK, Key, LOSS, REJECT, T, Thin, WORK, wide } from "./figureMarks.js";
import type { Triple } from "./solventMixtureHand.js";
import { solventName, type ScreenRow } from "./solventScreenRead.js";

const f1 = (v: number): string => v.toFixed(1), f2 = (v: number): string => v.toFixed(2);

// ---- 1. the map of the screen -------------------------------------------------------------------------

/** PAGE: abscissa twice the difference of dispersion, ordinate the polar and hydrogen-bond differences together: hypot of the two is Ra. */
export function mapPoint(p: Triple, s: Triple): { x: number; y: number } {
  return { x: 2 * (p.dD - s.dD), y: Math.hypot(p.dP - s.dP, p.dH - s.dH) };
}

export function DistanceMapFigure({ rows, solute, name, R0, mark }: { rows: readonly ScreenRow[]; solute: Triple; name: string; R0: number; mark?: React.ReactNode }): JSX.Element {
  const pts = rows.map((r) => ({ r, ...mapPoint(r, solute) }));
  // the window holds the sphere and every solvent within three radii of the centre; the rest are counted, not squeezed in
  const R = Math.max(1.3 * R0, Math.min(3 * R0, Math.max(...pts.map((p) => Math.max(Math.abs(p.x), p.y))) * 1.05)), k = 176 / R, cx = 200, cy = 206;
  const shown = pts.filter((p) => Math.abs(p.x) <= R && p.y <= R), inside = pts.filter((p) => p.r.RED < 1).length, best = pts.find((p) => p.r.rank === 1);
  const yt = niceTicks(0, R, 4).filter((v) => v > 0), xt = niceTicks(-R, R, 6);
  return (
    <Frame id="distance-map" mark={mark} caption={`The screen as a map with ${name} at the center: the farther from the center, the lower the affinity.  Sideways is twice the difference in dispersion, which is where the factor 4 of the formula goes; upwards is what polarity and hydrogen bonds add together.  `
      + `The length from the center to a point is the distance of Hansen itself, so the sphere is a half circle of radius ${f2(R0)} and ranking is measuring with a ruler.  ${inside} solvents are inside.  Changing the radius moves the circle and no point; changing the solute moves every point.  `
      + `${shown.length === pts.length ? "" : `${pts.length - shown.length} solvents lie beyond the frame.  `}To scale, both axes alike.  Two points near each other here can still differ, one by polarity and the other by hydrogen bonds.`}>
      <svg viewBox="0 0 400 250" style={wide(640)} role="img" aria-label={`Map of ${rows.length} solvents around ${name}, ${inside} inside the sphere of radius ${f2(R0)}`}>
        <path d={`M${cx - R0 * k},${cy} A${R0 * k},${R0 * k} 0 0 1 ${cx + R0 * k},${cy} Z`} fill={FLOW} opacity={0.16} /><path data-sphere={R0 * k} d={`M${cx - R0 * k},${cy} A${R0 * k},${R0 * k} 0 0 1 ${cx + R0 * k},${cy}`} fill="none" stroke={FLOW} strokeWidth={2} />
        {shown.map((p) => <circle key={p.r.solvents[0]} data-solvent={p.r.solvents[0]} cx={cx + p.x * k} cy={cy - p.y * k} r={3} fill={p.r.RED < 1 ? FLOW : REJECT} stroke="none" opacity={0.85} />)}
        {best && <g><line x1={cx} y1={cy} x2={cx + best.x * k} y2={cy - best.y * k} stroke={LOSS} strokeWidth={2} /><circle cx={cx + best.x * k} cy={cy - best.y * k} r={5} fill="none" stroke={LOSS} strokeWidth={2} /></g>}
        <circle cx={cx} cy={cy} r={4.5} fill={INK} />
        <line x1={cx - 178} x2={cx + 178} y1={cy} y2={cy} stroke={INK} /><line x1={cx} x2={cx} y1={cy} y2={cy - 178} stroke={INK} strokeOpacity={0.5} />
        {xt.map((v) => <g key={v}><line x1={cx + v * k} x2={cx + v * k} y1={cy} y2={cy + 4} stroke={INK} /><T x={cx + v * k} y={cy + 17}>{String(v).replace("-", "\u2212")}</T></g>)}
        {yt.map((v) => <line key={v} x1={cx - 178} x2={cx - 174} y1={cy - v * k} y2={cy - v * k} stroke={INK} />)}{yt.map((v) => <T key={v} x={cx - 170} y={cy - v * k + 4} anchor="start">{v}</T>)}
        <line x1={cx - 178} x2={cx - 178} y1={cy} y2={cy - 178} stroke={INK} />
        <T x={22} y={14} anchor="start" fill={DIM}>polar and hydrogen-bond difference</T><T x={cx + 178} y={cy + 34} anchor="end" fill={DIM}>{"twice the dispersion difference, MPa\u00bd"}</T>
        {best && <T x={cx + 178} y={36} anchor="end" bold fill={LOSS}>{`nearest: ${solventName(best.r.solvents[0]!)}, ${f2(best.r.Ra)}`}</T>}
      </svg>
      <Key items={[{ color: FLOW, name: "inside, RED below 1" }, { color: REJECT, name: "outside" }, { color: LOSS, name: "the nearest one and its distance" }]} />
    </Frame>
  );
}

// ---- 2. the plane of a blend -----------------------------------------------------------------------------

export interface BlendPlane { a: { x: number; y: number }; b: { x: number; y: number }; m: { x: number; y: number }; foot: number }
/** PAGE: the solute at the origin and the two parents in their own plane, the segment horizontal; `phi2` places the blend on it. */
export function blendPlane(p1: Triple, p2: Triple, s: Triple, phi2: number): BlendPlane {
  const v = (p: Triple): [number, number, number] => [2 * (p.dD - s.dD), p.dP - s.dP, p.dH - s.dH];
  const A = v(p1), B = v(p2), d = B.map((q, i) => q - A[i]!), L = Math.hypot(...d), t = d.reduce((q, di, i) => q - di * A[i]!, 0) / L, h = Math.sqrt(Math.max(0, A.reduce((q, ai) => q + ai * ai, 0) - t * t));
  return { a: { x: -t, y: h }, b: { x: L - t, y: h }, m: { x: phi2 * L - t, y: h }, foot: h };
}

export function BlendPlaneFigure({ pair, parents, solute, name, R0 }: { pair: ScreenRow; parents: readonly [ScreenRow, ScreenRow]; solute: Triple; name: string; R0: number }): JSX.Element {
  const g = blendPlane(parents[0], parents[1], solute, pair.phi[1]!), x0 = Math.min(g.a.x, -R0), x1 = Math.max(g.b.x, R0), yTop = Math.max(g.foot, R0);
  const k = Math.min(330 / (x1 - x0), 220 / (yTop + R0)), ox = 200 - ((x0 + x1) / 2) * k, oy = 40 + yTop * k, H = oy + R0 * k + 14;
  const X = (v: number): number => ox + v * k, Y = (v: number): number => oy - v * k;
  const lab = (x: number, right: boolean): { x: number; anchor: "start" | "end" } => right ? { x: Math.min(x + 34, 396), anchor: "end" } : { x: Math.max(x - 34, 4), anchor: "start" };
  const la = lab(X(g.a.x), false), lb = lab(X(g.b.x), true), out = parents.filter((p) => p.RED >= 1).length;
  return (
    <Frame id="blend-plane" caption={`The best pair of the list, cut along the plane that holds ${name} and its two parents.  Blending moves along the straight line between the parents, in proportion to the volumes, and that line passes near the center although ${out === 2 ? "both of its ends are outside" : out === 1 ? "one of its ends is outside" : "neither end is close to it"}.  `
      + "The distance of the blend is not the average of the two distances: it is the length from the center to the point of the line where the blend stands, which can be much shorter than either.  Two parents on the same side of the center give a line that keeps away from it.  To scale."}>
      <svg viewBox={`0 0 400 ${H.toFixed(0)}`} style={wide(600)} role="img" aria-label={`Plane through ${name}, ${solventName(parents[0].solvents[0]!)} and ${solventName(parents[1].solvents[0]!)}: the blend stands at a distance of ${f2(pair.Ra)} against a radius of ${f2(R0)}`}>
        <circle cx={X(0)} cy={Y(0)} r={R0 * k} fill={FLOW} fillOpacity={0.16} stroke={FLOW} strokeWidth={2} data-sphere={R0 * k} />
        <line x1={X(g.a.x)} y1={Y(g.a.y)} x2={X(0)} y2={Y(0)} stroke={DIM} strokeDasharray="4 3" /><line x1={X(g.b.x)} y1={Y(g.b.y)} x2={X(0)} y2={Y(0)} stroke={DIM} strokeDasharray="4 3" />
        <line x1={X(g.a.x)} y1={Y(g.a.y)} x2={X(g.b.x)} y2={Y(g.b.y)} stroke={WORK} strokeWidth={2.4} />
        <circle cx={X(g.a.x)} cy={Y(g.a.y)} r={6} fill={parents[0].RED < 1 ? FLOW : REJECT} /><circle cx={X(g.b.x)} cy={Y(g.b.y)} r={6} fill={parents[1].RED < 1 ? FLOW : REJECT} />
        {pair.Ra * k > 16 && <Thin from={[X(0), Y(0)]} to={[X(g.m.x), Y(g.m.y)]} color={LOSS} width={2} />}
        <circle cx={X(0)} cy={Y(0)} r={5} fill={INK} /><circle cx={X(g.m.x)} cy={Y(g.m.y)} r={6} fill={WORK} data-blend="" />
        <T x={la.x} y={Y(g.a.y) - 37} anchor={la.anchor} size={12} bold>{solventName(parents[0].solvents[0]!)}</T><T x={la.x} y={Y(g.a.y) - 24} anchor={la.anchor}>{`at ${f1(parents[0].Ra)}`}</T><T x={la.x} y={Y(g.a.y) - 11} anchor={la.anchor}>{`RED ${f2(parents[0].RED)}`}</T>
        <T x={lb.x} y={Y(g.b.y) - 37} anchor={lb.anchor} size={12} bold>{solventName(parents[1].solvents[0]!)}</T><T x={lb.x} y={Y(g.b.y) - 24} anchor={lb.anchor}>{`at ${f1(parents[1].Ra)}`}</T><T x={lb.x} y={Y(g.b.y) - 11} anchor={lb.anchor}>{`RED ${f2(parents[1].RED)}`}</T>
        <T x={X(0)} y={Y(0) + 20} size={12} bold>{name}</T>
        <T x={X(0)} y={Y(0) + R0 * k * 0.62} bold fill={WORK}>{`blend at ${f2(pair.Ra)}, RED ${f2(pair.RED)}`}</T>
        <T x={X(0)} y={Y(0) + R0 * k * 0.62 + 15} fill={DIM}>{`radius ${f2(R0)} MPa\u00bd`}</T>
      </svg>
    </Frame>
  );
}
