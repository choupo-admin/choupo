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
  The drawn flow sheets of the chapter "Several local optima" (BACKLOG C1030), beside the
  two charts of poolingFigures.tsx.

    TwoBlendsFigure    the two answers of the engine as flows: band widths are kmol/h and the
                       color is the toluene fraction
    TwoQualitiesFigure the optimum of the relaxation drawn the same way: one pool that sends
                       two qualities at once

  The flows are the recorded runs and the recorded relaxation (globalOptimisationFacts.ts).
  A run gives the totals of its products; the part that came from the pool and the part that
  came round it follow from the two balances of the product (`splitOf`), page arithmetic.
\*---------------------------------------------------------------------------*/

import { Frame, COLD, DIM, HEAT, INK, Panels, T, wide } from "./figureMarks.js";
import { DECL, g4, nodeBound, poolQuality, rootNode, startRun, type PoolRun } from "./globalOptimisationFacts.js";

export interface Blend { a: number; b: number; c: number; uX: number; uY: number; cX: number; cY: number; q: number; qToX: number; qToY: number; xX: number | null; xY: number | null }

/** PAGE: what a product took from the pool (u) and from the bypass (c): total flow and toluene of the product, less its carrier, are two linear balances. */
export function splitOf(r: PoolRun, product: "X" | "Y"): { u: number; c: number } {
  const q = poolQuality(r), z = DECL.feedQuality.C, k = product === "X" ? DECL.carrier_kmolh.KX : DECL.carrier_kmolh.KY, s = r.streams[product]!, F = s.F_kmolh - k;
  const c = (s.x_toluene * s.F_kmolh - q * F) / (z - q);
  return { u: F - c, c };
}
export function blendOf(r: PoolRun): Blend {
  const x = splitOf(r, "X"), y = splitOf(r, "Y"), f = (n: string): number => r.streams[n]!.F_kmolh, q = poolQuality(r);
  return { a: f("A"), b: f("B"), c: f("C"), uX: x.u, uY: y.u, cX: x.c, cY: y.c, q, qToX: q, qToY: q, xX: f("X") > 1 ? r.streams.X!.x_toluene : null, xY: f("Y") > 1 ? r.streams.Y!.x_toluene : null };
}
/** The optimum of the relaxation over the whole range; PAGE: the quality each product is charged is w over u. */
export function relaxedBlend(): Blend {
  const n = rootNode(), p = n.point as unknown as Record<string, number>, z = DECL.feedQuality.C, g = (k: string): number => p[k]!;
  const out = (w: number, u: number, c: number, k: number): number => (w + z * c) / (u + c + k);
  return { a: g("a"), b: g("b"), c: g("c"), uX: g("uX"), uY: g("uY"), cX: g("cX"), cY: g("cY"), q: n.qAtBound as number, qToX: g("wX") / g("uX"), qToY: g("wY") / g("uY"),
    xX: out(g("wX"), g("uX"), g("cX"), DECL.carrier_kmolh.KX), xY: out(g("wY"), g("uY"), g("cY"), DECL.carrier_kmolh.KY) };
}
/** Pixels per kmol/h of every band. */
export const KMOL_SCALE = 0.3;
const SEEN = 0.5;                      // kmol/h: below this a flow is drawn as a closed line
/** The hue of a toluene fraction, from the cleanest feed (blue) to the dirtiest (orange). */
export function hueOf(x: number): string {
  const { A, B } = DECL.feedQuality, s = Math.max(0, Math.min(1, (x - B) / (A - B)));
  return `color-mix(in srgb, ${HEAT} ${(100 * s).toFixed(0)}%, ${COLD})`;
}
const pct = (x: number): string => `${g4(Number((100 * x).toFixed(3)))} %`, flow = (v: number): string => v < SEEN ? "0" : v.toFixed(1);

function Link({ id, x1, y1, x2, y2, v, x }: { id: string; x1: number; y1: number; x2: number; y2: number; v: number; x: number }): JSX.Element {
  const m = (x1 + x2) / 2, w = v * KMOL_SCALE;
  if (v < SEEN) return <path d={`M${x1},${y1} C${m},${y1} ${m},${y2} ${x2},${y2}`} fill="none" stroke={DIM} strokeDasharray="3 3" strokeOpacity={0.6} data-link={id} data-flow={0} />;
  return <path d={`M${x1},${y1} C${m},${y1} ${m},${y2} ${x2},${y2} L${x2},${y2 + w} C${m},${y2 + w} ${m},${y1 + w} ${x1},${y1 + w} Z`} fill={hueOf(x)} opacity={0.85} data-link={id} data-flow={v} data-width={w} />;
}

function Sheet({ b, title, sub, label }: { b: Blend; title: string; sub: string; label: string }): JSX.Element {
  const s = KMOL_SCALE, z = DECL.feedQuality, lim = DECL.limits, xF = 62, xP = 142, wP = 34, xQ = 270, yA = 62, yB = 104, yC = 176, yX = 62, yY = 150, inP = (b.a + b.b) * s, yP = 104 - inP / 2;
  const feed = (n: string, y: number, v: number, q: number): JSX.Element => (
    <g><T x={8} y={y + (v * s) / 2 - 1} anchor="start" bold>{`${n}, ${pct(q)}`}</T><T x={8} y={y + (v * s) / 2 + 12} anchor="start">{flow(v)}</T></g>);
  const product = (n: "X" | "Y", y: number, v: number, x: number | null): JSX.Element => (
    <g><rect x={xQ} y={y - 2} width={5} height={Math.max(4, v * s + 4)} fill={INK} />
      <T x={xQ + 11} y={y + (v * s) / 2 - 1} anchor="start" bold>{`${n}: ${flow(v)}`}</T>
      <T x={xQ + 11} y={y + (v * s) / 2 + 12} anchor="start">{x === null ? "empty" : `at ${pct(x)}`}</T><T x={xQ + 11} y={y + (v * s) / 2 + 25} anchor="start" fill={DIM}>{`limit ${pct(n === "X" ? lim["X.x_toluene"] : lim["Y.x_toluene"])}`}</T></g>);
  return (
    <svg viewBox="0 0 356 236" style={wide(440)} role="img" aria-label={label}>
      <T x={8} y={15} anchor="start" size={13} bold>{title}</T><T x={8} y={31} anchor="start" fill={DIM}>{sub}</T>
      <Link id="A" x1={xF} y1={yA} x2={xP} y2={yP} v={b.a} x={z.A} /><Link id="B" x1={xF} y1={yB} x2={xP} y2={yP + b.a * s} v={b.b} x={z.B} />
      <Link id="uX" x1={xP + wP} y1={yP} x2={xQ} y2={yX} v={b.uX} x={b.qToX} /><Link id="uY" x1={xP + wP} y1={yP + b.uX * s} x2={xQ} y2={yY} v={b.uY} x={b.qToY} />
      <Link id="cX" x1={xF} y1={yC} x2={xQ} y2={yX + b.uX * s} v={b.cX} x={z.C} /><Link id="cY" x1={xF} y1={yC + b.cX * s} x2={xQ} y2={yY + b.uY * s} v={b.cY} x={z.C} />
      <rect x={xP} y={yP - 3} width={wP} height={inP + 6} fill={hueOf(b.q)} stroke={INK} strokeWidth={1.5} /><T x={xP + wP / 2} y={yP - 21}>pool</T><T x={xP + wP / 2} y={yP - 8} bold>{pct(b.q)}</T>
      {feed("A", yA, b.a, z.A)}{feed("B", yB, b.b, z.B)}{feed("C", yC, b.c, z.C)}
      {product("X", yX, b.uX + b.cX, b.xX)}{product("Y", yY, b.uY + b.cY, b.xY)}
    </svg>
  );
}

export function TwoBlendsFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const one = startRun("start1"), two = startRun("start2"), p = blendOf(one), q = blendOf(two), money = (r: PoolRun): string => `${g4(r.objective)} money per hour`;
  const say = (b: Blend): string => `pool ${pct(b.q)}, X ${flow(b.uX + b.cX)} and Y ${flow(b.uY + b.cY)} kmol/h`;
  return (
    <Frame id="two-blends" mark={mark} caption={`The two answers as flows in kmol/h, band widths to scale; the color runs from the clean feed B (blue) to the dirty feed A (orange), and a dashed line carries nothing.  On the left the pool is clean and all of it goes to Y with the tight limit; on the right the pool is dirty and all of it goes to X.  `
      + `Each product stands exactly at its limit, and a small step away from either sheet earns less, so neither run moves.  Between the two lie pools of middling color, too dirty for Y and cleaner than X needs, and every path from one sheet to the other crosses them at a loss.`}>
      <Panels min={300}><Sheet b={p} title={money(one)} sub="from the first start" label={`First answer: ${say(p)}`} /><Sheet b={q} title={money(two)} sub="from the second start" label={`Second answer: ${say(q)}`} /></Panels>
    </Frame>
  );
}

export function TwoQualitiesFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const b = relaxedBlend();
  return (
    <Frame id="two-qualities" mark={mark} caption={`The optimum of the relaxation drawn as if it were a blend, to the same scale.  Both products are full and both sit at their limits, which is why the bound is high.  The pool holds ${pct(b.q)}, and yet the band to X is charged ${pct(b.qToX)} and the band to Y ${pct(b.qToY)}: the dirty feed is sent to one product and the clean feed to the other, through one vessel that mixes them.  `
      + "That is what the envelope allows and a pool forbids, and it is the whole of the gap.  A narrower interval of the pool quality leaves the two bands less room to differ, which is what the next step does."}>
      <Sheet b={b} title={`${g4(nodeBound(rootNode()))} money per hour, a bound`} sub="the relaxation over the whole range of pool quality" label={`Relaxed optimum: pool ${pct(b.q)}, to X at ${pct(b.qToX)}, to Y at ${pct(b.qToY)}`} />
    </Frame>
  );
}
