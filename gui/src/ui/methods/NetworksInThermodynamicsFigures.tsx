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
  NetworksInThermodynamicsFigures -- the drawings of the chapter
  `networks-in-thermodynamics` (BACKLOG C1075), plain SVG on the shared marks.
  Every length that stands for a quantity and every printed number comes from
  networksInThermodynamicsFacts.ts: recorded runs and literature rows for the
  two mixtures, declared page arithmetic for the miniature network.
\*---------------------------------------------------------------------------*/

import {
  BUTANOL, CURVE, GRAPH, GRAPH_ONE, GRAPH_START, HINGE_COUNTS, HINGE_POINTS, LAST_DRAWN, MEASURED_MEAN, PAIR_NAME, PAIR_ROWS, RULER, RULER_AS, TIE_LINES, TRAIN, TRAIN_BEST, TRAIN_PATH,
  TWO_HINGES, area, boilErrors, butanolPair, directLn1, directLn2, ESTER, f, g, hinge, hingeFit, layerOf, ln1Back, lossOf, mixing, pairLayers, pairScore, pressureError, score, sliderModels, twoHinges, type BoxId, type Direct, type PairId, type Route, type Row,
} from "./networksInThermodynamicsFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, T, Thin, WORK, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const logScale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * Math.log(v / d0) / Math.log(d1 / d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11, bold = false }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;
const grid = (n: number, a = 0, b = 1): number[] => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

// ---- 0. the map of the chain ---------------------------------------------------------------------------------

type MarkKind = "measured" | "fitted" | "predicted";
/** One shape and one color for each origin of a number: a disk, a square, a triangle. */
export function OriginShape({ kind, x, y, r = 5.5 }: { kind: MarkKind; x: number; y: number; r?: number }): JSX.Element {
  if (kind === "measured") return <circle cx={x} cy={y} r={r} fill={INK} data-kind={kind} />;
  if (kind === "fitted") return <rect x={x - r} y={y - r} width={2 * r} height={2 * r} fill={FLOW} data-kind={kind} />;
  return <polygon points={`${x},${y - r - 1} ${x + r + 1},${y + r} ${x - r - 1},${y + r}`} fill={LOSS} data-kind={kind} />;
}

interface MapBox { id: BoxId; x: number; y: number; w: number; h: number; title: string; lines: readonly string[]; color: string; marks: readonly MarkKind[] }
export const MAP_BOXES: readonly MapBox[] = [
  { id: "measured", x: 8, y: 8, w: 172, h: 56, title: "Measurements", lines: ["temperature, pressure, layers"], color: INK, marks: ["measured"] },
  { id: "molecules", x: 250, y: 8, w: 172, h: 56, title: "Two molecules", lines: ["and the temperature"], color: INK, marks: [] },
  { id: "network", x: 250, y: 104, w: 172, h: 56, title: "Network", lines: ["many adjustable numbers"], color: INK, marks: ["fitted"] },
  { id: "routeA", x: 8, y: 204, w: 172, h: 70, title: "Route A", lines: ["numbers for a known", "equation: UNIQUAC, NRTL"], color: COLD, marks: ["fitted", "predicted"] },
  { id: "routeB", x: 250, y: 204, w: 172, h: 70, title: "Route B", lines: ["the excess Gibbs", "energy itself"], color: HEAT, marks: ["predicted"] },
  { id: "gamma", x: 8, y: 318, w: 126, h: 56, title: "Activity", lines: ["coefficients"], color: INK, marks: [] },
  { id: "phases", x: 152, y: 318, w: 126, h: 56, title: "Phases", lines: ["one liquid or two"], color: INK, marks: [] },
  { id: "decanter", x: 296, y: 318, w: 126, h: 56, title: "Decanter", lines: ["what leaves it"], color: INK, marks: [] },
];

function MapArrows(): JSX.Element {
  return (
    <g>
      <Thin from={[336, 64]} to={[336, 104]} /><Thin from={[150, 64]} to={[250, 122]} color={FLOW} /><Thin from={[44, 64]} to={[44, 204]} color={FLOW} />
      <Thin from={[250, 144]} to={[136, 204]} color={COLD} width={1.8} /><Thin from={[336, 160]} to={[336, 204]} color={HEAT} width={1.8} />
      <line x1={250} x2={188} y1={240} y2={240} stroke={LOSS} strokeWidth={1.6} strokeDasharray="5 3" /><Thin from={[190, 240]} to={[180, 240]} color={LOSS} width={1.6} />
      <Thin from={[71, 274]} to={[71, 318]} color={COLD} width={1.8} /><Thin from={[262, 274]} to={[112, 318]} color={HEAT} width={1.8} />
      <Thin from={[134, 346]} to={[152, 346]} /><Thin from={[278, 346]} to={[296, 346]} />
    </g>
  );
}

/** The whole chain; the chosen box is drawn with a thick border. */
export function ChainMap({ chosen, onChoose }: { chosen: BoxId; onChoose: (id: BoxId) => void }): JSX.Element {
  return (
    <svg viewBox="0 0 430 382" style={wide(500)} role="group" data-map={chosen} aria-label="The chain from the molecules to the decanter: a network, then route A, numbers for a known equation, or route B, the excess Gibbs energy itself; then activity coefficients, phases, and what leaves the decanter">
      <MapArrows />
      <L x={50} y={138} fill={DIM}>fitted directly</L><L x={172} y={112} fill={DIM} anchor="middle">training</L><L x={215} y={232} fill={DIM} anchor="middle">rewritten</L>
      {MAP_BOXES.map((b) => {
        const on = b.id === chosen, pick = (): void => onChoose(b.id);
        return (
          <g key={b.id} role="button" tabIndex={0} aria-pressed={on} aria-label={`${b.title}: ${b.lines.join(" ")}`} data-box={b.id} style={{ cursor: "pointer" }}
            onClick={pick} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={6} fill={PAPER} stroke={b.color} strokeWidth={on ? 3.6 : 1.4} />
            <T x={b.x + 10} y={b.y + 22} anchor="start" bold size={13} fill={b.color}>{b.title}</T>
            {b.lines.map((t, i) => <T key={t} x={b.x + 10} y={b.y + 41 + 16 * i} anchor="start">{t}</T>)}
            {b.marks.map((m, i) => <OriginShape key={m} kind={m} x={b.x + b.w - 14 - 18 * (b.marks.length - 1 - i)} y={b.y + 17} />)}
          </g>
        );
      })}
    </svg>
  );
}

/** The map without words, with the boxes of one section filled. */
export function SmallMap({ lit }: { lit: readonly BoxId[] }): JSX.Element {
  return (
    <svg viewBox="0 0 430 382" width={118} height={105} style={{ display: "block", flex: "none" }} role="img" aria-label={`On the map of the chain: ${lit.map((id) => MAP_BOXES.find((b) => b.id === id)!.title.toLowerCase()).join(", ")}`} data-small-map={lit.join(" ")}>
      <g opacity={0.55}><MapArrows /></g>
      {MAP_BOXES.map((b) => <rect key={b.id} x={b.x} y={b.y} width={b.w} height={b.h} rx={8} fill={lit.includes(b.id) ? b.color : PAPER} stroke={b.color} strokeOpacity={lit.includes(b.id) ? 1 : 0.5} strokeWidth={5} />)}
    </svg>
  );
}

/** The mark of a route: one or two squares in the colors of the map. */
export function RouteSquares({ route }: { route: Route }): JSX.Element {
  const c = route === "A" ? [COLD] : route === "B" ? [HEAT] : [COLD, HEAT];
  return <svg width={c.length * 13} height={11} aria-hidden="true" style={{ flex: "none" }}>{c.map((q, i) => <rect key={q} x={i * 13} y={0} width={11} height={11} rx={2} fill={q} />)}</svg>;
}

// ---- 1. the first picture: one predicted pair against the recommended solubilities -------------------------

function LayerPanel({ id, rows, title, lo, hi, ticks, label }: { id: string; rows: readonly Row[]; title: string; lo: number; hi: number; ticks: readonly number[]; label: Pt }): JSX.Element {
  const X = scale(268, 348, 46, 418), Y = logScale(lo, hi, 214, 26), s = score(rows);
  const band = (k: number): string => line([...rows.map((r): Pt => [X(r.T), Y(r.measured * (1 + k))]), ...[...rows].reverse().map((r): Pt => [X(r.T), Y(r.measured * (1 - k))])]) + "Z";
  return (
    <svg viewBox="0 0 430 262" style={wide(560)} role="img" data-layer={id} aria-label={`${title}: mass per cent against temperature, recommended values with their uncertainty, a band of 15 and of 30 per cent around them, and the run with the predicted pair`}>
      <Axes x0={46} x1={418} y0={214} y1={26} X={X} Y={Y} xt={[273, 283, 293, 303, 313, 323, 333, 343]} yt={ticks} xname="temperature, K" yname={`${title}, mass % (logarithmic scale)`} />
      <path d={band(RULER.factor * RULER.percent / 100)} fill={COLD} opacity={0.13} data-band="max" /><path d={band(RULER.percent / 100)} fill={COLD} opacity={0.22} data-band="mean" />
      <path d={line(rows.map((r): Pt => [X(r.T), Y(r.run)]))} fill="none" stroke={LOSS} strokeWidth={2.4} data-run={rows.length} />
      {rows.map((r) => (
        <g key={r.T} data-point={r.measured} data-status={r.status}>
          <line x1={X(r.T)} x2={X(r.T)} y1={Y(r.measured + r.u)} y2={Y(r.measured - r.u)} stroke={INK} strokeWidth={1.4} />
          <circle cx={X(r.T)} cy={Y(r.measured)} r={4} fill={r.status === "recommended" ? INK : PAPER} stroke={INK} strokeWidth={1.4} />
        </g>
      ))}
      <L x={label[0]} y={label[1]} fill={LOSS} bold>predicted pair</L>
      <L x={418} y={40} anchor="end" fill={DIM}>mean error {f(s.mean, 0)} %, largest {f(s.max, 0)} %</L>
    </svg>
  );
}

export function FirstPictureFigure(): JSX.Element {
  return (
    <Frame id="first-picture" caption={`Ethyl acetate and water, two liquid layers.  Points: the values of the critical evaluation, with its own uncertainty as a bar; a full point is a value it calls recommended, an open point one it calls tentative.  Dark band: ${RULER.percent} % on either side of the points.  Light band: ${RULER.factor * RULER.percent} %.  Red line: the run with the predicted pair, in its converted form.`}>
      <Panels min={300}>
        <LayerPanel id="water" rows={PAIR_ROWS.water} title="ester in the water layer" lo={4} hi={14} ticks={[4, 5, 6, 8, 10, 12, 14]} label={[300, 60]} />
        <LayerPanel id="ester" rows={PAIR_ROWS.ester} title="water in the ester layer" lo={1.5} hi={8} ticks={[1.5, 2, 3, 4, 5, 6, 8]} label={[300, 158]} />
      </Panels>
      <Key items={[{ color: INK, name: "recommended or tentative value" }, { color: COLD, name: `band of ${RULER.percent} % and of ${RULER.factor * RULER.percent} %` }, { color: LOSS, name: "run with the predicted pair" }]} />
    </Frame>
  );
}

// ---- 2. the ceiling of two numbers: 1-butanol + water -----------------------------------------------------

export function CeilingFigure({ pair }: { pair: PairId }): JSX.Element {
  const p = butanolPair(pair), s = pairScore(p), layers = pairLayers(p);
  const X = scale(0, 1, 46, 416), Y = scale(362, 392, 224, 26), rich = BUTANOL.series.map((m, i) => ({ ...m, model: p.tSeries[i]! })).filter((m) => m.x > 0.5);
  const three = [...new Set(BUTANOL.hetero.map((h) => h.T))], xs = BUTANOL.hetero.map((h) => h.x);
  const X2 = scale(285, 370, 46, 416), Y2 = scale(0, 14, 224, 26), k = RULER.percent / 100;
  const band = line([...MEASURED_MEAN.map((m): Pt => [X2(m.T), Y2(m.aq * (1 + k))]), ...[...MEASURED_MEAN].reverse().map((m): Pt => [X2(m.T), Y2(m.aq * (1 - k))])]) + "Z";
  return (
    <Frame id="ceiling" caption={`1-butanol and water with ${PAIR_NAME[pair]} (${p.numbers} adjustable numbers).  Left: boiling temperature at 101.3 kPa against the mole fraction of butanol; points are measured, the line is the pair, and the level lines are the temperature at which two layers boil together (dashed: measured).  Three more measured points lie below a mole fraction of 0.01 and are counted in the score, not drawn.  Right: butanol in the water layer; ${TIE_LINES.length} measured points, the band of ${RULER.percent} % around their mean at each temperature, and the pair as a line.`}>
      <Panels min={300}>
        <svg viewBox="0 0 430 272" style={wide(560)} role="img" data-panel="boiling" aria-label="Boiling temperature against mole fraction of butanol: measured points and the selected pair">
          <Axes x0={46} x1={416} y0={224} y1={26} X={X} Y={Y} xt={[0, 0.2, 0.4, 0.6, 0.8, 1]} yt={[365, 370, 375, 380, 385, 390]} xname="mole fraction of 1-butanol in the liquid" yname="boiling temperature, K" />
          <line x1={X(Math.min(...xs))} x2={X(Math.max(...xs))} y1={Y(three[0]!)} y2={Y(three[0]!)} stroke={INK} strokeDasharray="5 4" strokeWidth={1.6} />
          <line x1={X(p.xAqThree)} x2={X(p.xOrgThree)} y1={Y(p.tThree)} y2={Y(p.tThree)} stroke={LOSS} strokeWidth={2.2} data-three={p.tThree} />
          <path d={line([[X(p.xOrgThree), Y(p.tThree)] as Pt, ...rich.filter((m) => m.x > p.xOrgThree).map((m): Pt => [X(m.x), Y(m.model)])])} fill="none" stroke={LOSS} strokeWidth={2.2} />
          {rich.map((m) => <circle key={m.x} cx={X(m.x)} cy={Y(m.T)} r={3.6} fill={INK} stroke={PAPER} data-boil={m.T} />)}
          <L x={X(0.04)} y={Y(three[0]!) - 12} fill={DIM}>two layers boil together</L>
          <L x={416} y={Y(371)} anchor="end" fill={LOSS} bold>{PAIR_NAME[pair]}</L>
          <L x={60} y={42}>series: mean {f(s.seriesMean, 2)} K, largest {f(s.seriesMax, 2)} K</L>
        </svg>
        <svg viewBox="0 0 430 272" style={wide(560)} role="img" data-panel="layer" aria-label="Butanol in the water layer against temperature: measured points, the band of the tolerance and the selected pair">
          <Axes x0={46} x1={416} y0={224} y1={26} X={X2} Y={Y2} xt={[290, 310, 330, 350, 370]} yt={[0, 2, 4, 6, 8, 10, 12, 14]} xname="temperature, K" yname="butanol in the water layer, mass %" />
          <path d={band} fill={COLD} opacity={0.2} />
          <path d={line(layers.map((l): Pt => [X2(l.T), Y2(l.aq)]))} fill="none" stroke={LOSS} strokeWidth={2.2} data-line={layers.length} />
          {TIE_LINES.map((m, i) => <circle key={i} cx={X2(m.T)} cy={Y2(m.aq)} r={3} fill={INK} stroke={PAPER} data-tie={m.aq} />)}
          <L x={60} y={42}>mean error {f(s.aq.mean, 0)} %, largest {f(s.aq.max, 0)} %</L>
        </svg>
      </Panels>
    </Frame>
  );
}

// ---- 3. hinges ----------------------------------------------------------------------------------------------

export function HingesFigure(): JSX.Element {
  const X = scale(0, 1, 44, 414), Y = scale(-0.8, 1, 232, 22), xs = grid(100), [c1, c2] = TWO_HINGES.c, [w1, w2] = TWO_HINGES.w;
  return (
    <Frame id="hinges" caption={`Two hinges and their sum.  Blue: ${w1.toFixed(1)} times the first hinge, which starts at ${c1}.  Violet: ${f(w2, 1)} times the second, which starts at ${c2}.  Black: ${TWO_HINGES.bias} plus the two.  The six points are the values of Example 5.`}>
      <svg viewBox="0 0 430 276" style={wide(560)} role="img" aria-label="Two hinge functions with their weights and the broken line that their sum makes">
        <Axes x0={44} x1={414} y0={232} y1={22} X={X} Y={Y} xt={[0, 0.2, 0.4, 0.6, 0.8, 1]} yt={[-0.6, -0.3, 0, 0.3, 0.6, 0.9]} xname="x" yname="value" />
        <path d={line(xs.map((x): Pt => [X(x), Y(w1 * hinge(x, c1))]))} fill="none" stroke={COLD} strokeWidth={2} />
        <path d={line(xs.map((x): Pt => [X(x), Y(w2 * hinge(x, c2))]))} fill="none" stroke={WORK} strokeWidth={2} />
        <path d={line(xs.map((x): Pt => [X(x), Y(twoHinges(x))]))} fill="none" stroke={INK} strokeWidth={2.6} />
        {HINGE_POINTS.map((p) => <g key={p.x} data-hinge-point={p.y.toFixed(1)}><circle cx={X(p.x)} cy={Y(p.y)} r={4.2} fill={INK} stroke={PAPER} /><L x={X(p.x) + (p.x === 0 ? 14 : p.x === 1 ? -6 : 0)} y={p.x === 1 ? Y(p.y) + 18 : Y(p.y) - 9} anchor="middle" bold>{p.y.toFixed(1)}</L></g>)}
        <L x={X(0.62)} y={Y(w1 * hinge(0.62, c1)) + 20} fill={COLD}>first hinge, times {w1.toFixed(1)}</L><L x={X(0.84)} y={Y(-0.52)} anchor="end" fill={WORK}>second hinge, times {f(w2, 1)}</L>
        <L x={X(0.03)} y={Y(0.5) + 18}>sum</L>
      </svg>
    </Frame>
  );
}

export function MoreHingesFigure(): JSX.Element {
  const xs = grid(120);
  return (
    <Frame id="more-hinges" caption={`The same curve followed by ${HINGE_COUNTS.join(", ")} hinges.  Gray: the curve, the excess Gibbs energy of Example 6.  Red: the broken line.  Under each drawing stands the largest gap between the two.`}>
      <svg viewBox="0 0 430 190" style={wide(600)} role="img" aria-label="A smooth curve approached by broken lines of two, four and eight hinges">
        {HINGE_COUNTS.map((n, k) => {
          const x0 = 14 + k * 140, X = scale(0, 1, x0, x0 + 124), Y = scale(0, 0.45, 142, 30), fit = hingeFit(CURVE, n);
          return (
            <g key={n} data-hinges={n} data-gap={fit.gap.toFixed(4)}>
              <line x1={x0} x2={x0 + 124} y1={142} y2={142} stroke={INK} />
              <path d={line(xs.map((x): Pt => [X(x), Y(CURVE(x))]))} fill="none" stroke={DIM} strokeWidth={5} opacity={0.5} />
              <path d={line(fit.knots.map((q): Pt => [X(q.x), Y(q.y)]))} fill="none" stroke={LOSS} strokeWidth={1.8} />
              {fit.knots.slice(0, -1).map((q) => <circle key={q.x} cx={X(q.x)} cy={Y(q.y)} r={2.6} fill={LOSS} />)}
              <T x={x0 + 62} y={18} bold>{n} hinges</T><T x={x0 + 62} y={160}>largest gap {f(fit.gap, 3)}</T>
              <T x={x0} y={176} anchor="start" fill={DIM}>0</T><T x={x0 + 124} y={176} anchor="end" fill={DIM}>x = 1</T>
            </g>
          );
        })}
      </svg>
    </Frame>
  );
}

// ---- 4. inside the laws, or guessing the activity coefficients directly ---------------------------------------

function ModelPanel({ id, title, d, back }: { id: string; title: string; d: Direct; back: boolean }): JSX.Element {
  const X = scale(0, 1, 42, 414), Y = scale(0, 2.8, 150, 24), Yr = scale(-3, 1.6, 318, 180), xs = grid(100), a = area(d);
  const ratio = (x: number): number => directLn1(x, d) - directLn2(x, d);
  const root = (() => { for (let i = 1; i <= 100; i++) if (ratio(xs[i]!) <= 0) { const u = xs[i - 1]!, v = xs[i]!; return u + (v - u) * ratio(u) / (ratio(u) - ratio(v)); } return 1; })();
  const fill = (from: number, to: number): string => line([[X(from), Yr(0)] as Pt, ...grid(60, from, to).map((x): Pt => [X(x), Yr(ratio(x))]), [X(to), Yr(0)] as Pt]) + "Z";
  const plus = grid(400, 0, root).reduce((s, x, i, v) => s + (i ? (ratio(x) + ratio(v[i - 1]!)) / 2 * (x - v[i - 1]!) : 0), 0);
  const off = Math.abs(a) > 5e-4;
  return (
    <svg viewBox="0 0 430 372" style={wide(560)} role="img" data-model={id} data-area={f(a, 4).replace("−", "-")} aria-label={`${title}: the two activity coefficients against composition, and the area test below`}>
      <T x={228} y={14} bold size={12}>{title}</T>
      <Axes x0={42} x1={414} y0={150} y1={24} X={X} Y={Y} xt={[0, 0.5, 1]} yt={[0, 1, 2]} yname="" /><T x={46} y={34} anchor="start" fill={DIM}>ln γ</T>
      <path d={line(xs.map((x): Pt => [X(x), Y(directLn1(x, d))]))} fill="none" stroke={COLD} strokeWidth={2.4} />
      <path d={line(xs.map((x): Pt => [X(x), Y(directLn2(x, d))]))} fill="none" stroke={HEAT} strokeWidth={2.4} />
      {back && off && <path d={line(xs.filter((x) => x > 0.004 && x < 0.996).map((x): Pt => [X(x), Y(ln1Back(x, d))]))} fill="none" stroke={COLD} strokeWidth={1.8} strokeDasharray="5 4" data-back="" />}
      <L x={X(0.04)} y={Y(directLn1(0.04, d)) + 16} fill={COLD} bold>ln γ₁</L><L x={X(0.96)} y={Y(directLn2(0.96, d)) + 16} anchor="end" fill={HEAT} bold>ln γ₂</L>
      {back && off && <g><line x1={X(0.2)} x2={X(0.28)} y1={Y(1.78)} y2={Y(1.78)} stroke={COLD} strokeWidth={1.8} strokeDasharray="5 4" /><L x={X(0.3)} y={Y(1.78) + 4} fill={COLD}>ln γ₁ from its own gᴱ</L></g>}
      <Axes x0={42} x1={414} y0={318} y1={180} X={X} Y={Yr} xt={[0, 0.5, 1]} yt={[-2, -1, 0, 1]} xname="mole fraction x₁" yname="ln(γ₁/γ₂)" />
      <path d={fill(0, root)} fill={COLD} opacity={0.3} /><path d={fill(root, 1)} fill={HEAT} opacity={0.3} />
      <line x1={42} x2={414} y1={Yr(0)} y2={Yr(0)} stroke={INK} /><path d={line(xs.map((x): Pt => [X(x), Yr(ratio(x))]))} fill="none" stroke={INK} strokeWidth={2} />
      <L x={X(root / 2)} y={Yr(0) - 8} anchor="middle" fill={COLD}>+{f(plus, 3)}</L><L x={X(0.91)} y={Yr(0) + 15} anchor="middle" fill={HEAT}>{f(a - plus, 3)}</L>
      <L x={414} y={196} anchor="end" bold fill={off ? LOSS : INK}>sum of the two areas: {f(a, 3)}</L>
    </svg>
  );
}

export function ConsistencyFigure({ s }: { s: number }): JSX.Element {
  const m = sliderModels(s);
  return (
    <Frame id="consistency" caption="Above: the logarithm of each activity coefficient against composition.  Below: their difference, with the area above the axis in blue and the area below in orange.  The Gibbs-Duhem relation asks for a sum of zero.  Left, the two coefficients come from one function.  Right, each has a formula of its own, and the dashed line is what the model's own excess Gibbs energy gives back for the first.">
      <Panels min={300}>
        <ModelPanel id="inside" title={`From one gᴱ: b = ${f(s / 2, 1)}`} d={m.inside} back={false} />
        <ModelPanel id="direct" title={`Two separate formulas: s = ${f(s, 1)}`} d={m.direct} back />
      </Panels>
    </Frame>
  );
}

// ---- 5. one step of training ---------------------------------------------------------------------------------

export function TrainingFigure(): JSX.Element {
  const X = scale(0.9, 1.5, 48, 414), Y = scale(0, 0.02, 222, 26), xs = grid(120, 0.9, 1.5), [p0, p1] = TRAIN_PATH;
  const tangent = (a: number, da: number): Pt => [X(a + da), Y(p0!.loss + p0!.gradient * da)];
  return (
    <Frame id="training" caption={`The squared error of Example 7 against the adjustable number a.  The curve is a bowl with its bottom at ${f(TRAIN_BEST, 4)}.  The straight piece is the slope at the start.  The arrow is one step of size ${TRAIN.step} against that slope, from ${p0!.a.toFixed(1)} to ${f(p1!.a, 4)}.`}>
      <svg viewBox="0 0 430 268" style={wide(560)} role="img" aria-label="Squared error against the adjustable number, with the starting point, its slope, and the point after one step">
        <Axes x0={48} x1={414} y0={222} y1={26} X={X} Y={Y} xt={[0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5]} yt={[0, 0.005, 0.01, 0.015, 0.02]} xname="adjustable number a" yname="squared error" />
        <path d={line(xs.filter((a) => lossOf(a) <= 0.0205).map((a): Pt => [X(a), Y(lossOf(a))]))} fill="none" stroke={INK} strokeWidth={2.4} />
        <line x1={tangent(p0!.a, -0.045)[0]} y1={tangent(p0!.a, -0.045)[1]} x2={tangent(p0!.a, 0.09)[0]} y2={tangent(p0!.a, 0.09)[1]} stroke={LOSS} strokeWidth={2} />
        <Thin from={[X(p0!.a) + 9, Y(p0!.loss)]} to={[X(p1!.a), Y(p0!.loss)]} color={COLD} width={2} />
        <line x1={X(p1!.a)} x2={X(p1!.a)} y1={Y(p0!.loss)} y2={Y(p1!.loss) - 7} stroke={COLD} strokeDasharray="4 3" />
        <circle cx={X(p0!.a)} cy={Y(p0!.loss)} r={5} fill={LOSS} stroke={PAPER} data-start={p0!.loss.toFixed(4)} /><circle cx={X(p1!.a)} cy={Y(p1!.loss)} r={5} fill={COLD} stroke={PAPER} data-after={p1!.loss.toFixed(6)} />
        <L x={X(p0!.a) + 10} y={Y(0.0158)} fill={LOSS}>start: loss {f(p0!.loss, 4)}</L>
        <L x={X(1.11)} y={Y(p0!.loss) + 16} anchor="middle" fill={COLD}>one step</L>
        <L x={X(p1!.a) + 8} y={Y(0.0086)} fill={COLD}>after: loss {f(p1!.loss, 6)}</L>
        <L x={X(1.05)} y={Y(0.0036)} anchor="end" fill={LOSS}>slope {f(p0!.gradient, 4)}</L>
      </svg>
    </Frame>
  );
}

// ---- 6. a molecule as numbers --------------------------------------------------------------------------------

/** Where each atom of the graph is drawn. */
const ATOM_AT: readonly Pt[] = [[60, 0], [124, 0], [188, 0], [252, 0], [252, -52], [316, 0]];

function GraphRow({ y, values, label, round }: { y: number; values: readonly number[]; label: string; round: number }): JSX.Element {
  return (
    <g data-graph-round={round}>
      <T x={12} y={y - 84} anchor="start" bold>{label}</T>
      {GRAPH.bonds.map(([a, b]) => {
        const [x1, y1] = ATOM_AT[a]!, [x2, y2] = ATOM_AT[b]!, double = a === 3 && b === 4;
        return <g key={`${a}-${b}`}><line x1={x1} y1={y + y1} x2={x2} y2={y + y2} stroke={INK} strokeWidth={1.6} />{double && <line x1={x1 + 5} y1={y + y1} x2={x2 + 5} y2={y + y2} stroke={INK} strokeWidth={1.6} />}</g>;
      })}
      {GRAPH.atoms.map((a, i) => {
        const [x, dy] = ATOM_AT[i]!, oxygen = a.el === "O";
        return (
          <g key={a.id} data-atom={values[i]}>
            <circle cx={x} cy={y + dy} r={15} fill={oxygen ? LOSS : INK} stroke={PAPER} strokeWidth={2} />
            <T x={x} y={y + dy + 4} fill={PAPER} bold size={12}>{g(values[i]!, 3)}</T>
            <T x={i === 4 ? x + 22 : x} y={i === 4 ? y + dy + 4 : y + dy + 30} anchor={i === 4 ? "start" : "middle"} fill={DIM}>{a.el}{["", "H", "H₂", "H₃"][a.h]}</T>
          </g>
        );
      })}
    </g>
  );
}

export function MoleculeFigure(): JSX.Element {
  const groups = [{ name: "CH₃", x: 40, w: 70 }, { name: "CH₂", x: 116, w: 70 }, { name: "CH₃COO", x: 192, w: 132 }];
  return (
    <Frame id="molecule" caption={`Ethyl acetate twice.  Top: cut into the three groups of the group-contribution table.  Below: as a graph, with the count of hydrogens in each atom, before and after the round of Example 8; the two CH₃ groups start equal and end different.`}>
      <svg viewBox="0 0 430 384" style={wide(560)} role="img" aria-label="Ethyl acetate as three groups, and as a graph of six atoms with one number each before and after one round">
        <T x={12} y={16} anchor="start" bold>1. Groups</T>
        {groups.map((q) => <g key={q.name} data-group={q.name}><rect x={q.x} y={28} width={q.w} height={34} rx={6} fill={PAPER} stroke={INK} strokeWidth={1.6} /><T x={q.x + q.w / 2} y={50} bold size={13}>{q.name}</T></g>)}
        <T x={340} y={50} anchor="start" fill={DIM}>3 groups</T>
        <GraphRow y={186} values={GRAPH_START} label="2. Graph: hydrogens on each atom" round={0} />
        <GraphRow y={342} values={GRAPH_ONE} label="After one round: each atom has added the mean of its neighbors" round={1} />
        <T x={372} y={190} anchor="start" fill={DIM}>sum {g(GRAPH_START.reduce((s, v) => s + v, 0))}</T><T x={372} y={346} anchor="start" fill={DIM}>sum {g(GRAPH_ONE.reduce((s, v) => s + v, 0))}</T>
      </svg>
    </Frame>
  );
}

// ---- 7. the first picture judged ------------------------------------------------------------------------------

export function VerdictFigure(): JSX.Element {
  const w = score(PAIR_ROWS.water), e = score(PAIR_ROWS.ester), b = boilErrors(ESTER.boil.tThree), p = Math.abs(pressureError(ESTER.boil.pOrg));
  const rows = [
    { id: "boil-T", name: "boiling temperature of the two layers", value: `${f(Math.abs(b[1]), 2)} K of ${RULER.kelvin} K`, share: Math.abs(b[1]) / RULER.kelvin },
    { id: "boil-P", name: "boiling pressure at 343.55 K", value: `${f(100 * p, 2)} % of ${f(100 * RULER_AS.pressure, 1)} %`, share: p / RULER_AS.pressure },
    { id: "ester-mean", name: "water in the ester layer, mean", value: `${f(e.mean, 0)} % of ${RULER.percent} %`, share: e.mean / RULER.percent },
    { id: "ester-max", name: "water in the ester layer, largest", value: `${f(e.max, 0)} % of ${RULER.factor * RULER.percent} %`, share: e.max / (RULER.factor * RULER.percent) },
    { id: "water-mean", name: "ester in the water layer, mean", value: `${f(w.mean, 0)} % of ${RULER.percent} %`, share: w.mean / RULER.percent },
    { id: "water-max", name: "ester in the water layer, largest", value: `${f(w.max, 0)} % of ${RULER.factor * RULER.percent} %`, share: w.max / (RULER.factor * RULER.percent) },
  ];
  const X = scale(0, 3.6, 14, 414);
  return (
    <Frame id="verdict" caption="The predicted pair against the declared tolerance.  Each bar is an error divided by what the tolerance allows for it, and the quotient is printed above the bar; the dashed mark at 1 is the tolerance.  Four bars end before the mark.  The two bars of the water layer pass it.">
      <svg viewBox="0 0 430 300" style={wide(560)} role="img" aria-label="Six errors of the run with the predicted pair, each as a share of the declared tolerance">
        <T x={X(1)} y={294}>tolerance = 1</T>
        {rows.map((r, i) => {
          const y = 30 + i * 43, over = r.share > 1;
          return (
            <g key={r.id} data-bar={r.id} data-share={r.share.toFixed(3)}>
              <L x={14} y={y - 5}>{r.name}: {r.value} = <tspan fontWeight={700} fill={over ? LOSS : INK}>{f(r.share, 2)}</tspan></L>
              <rect x={X(0)} y={y} width={Math.max(2, X(r.share) - X(0))} height={16} fill={over ? LOSS : FLOW} opacity={0.85} />
              <line x1={X(1)} x2={X(1)} y1={y + 1} y2={y + 20} stroke={INK} strokeDasharray="4 3" strokeWidth={1.6} />
            </g>
          );
        })}
        <line x1={X(0)} x2={X(3.6)} y1={278} y2={278} stroke={INK} />{[0, 2, 3].map((v) => <T key={v} x={X(v)} y={294} anchor={v === 0 ? "start" : "middle"} fill={DIM}>{v}</T>)}<line x1={X(1)} x2={X(1)} y1={272} y2={282} stroke={INK} strokeWidth={1.6} />
      </svg>
    </Frame>
  );
}

// ---- 8. the last problem: when does a constant N split the liquid? ----------------------------------------------

export function MixingFigure(): JSX.Element {
  const X = scale(0, 1, 46, 416), Y = scale(-0.36, 0.02, 214, 26), xs = grid(120), colors = [COLD, INK, LOSS], x = layerOf(LAST_DRAWN[2])!;
  return (
    <Frame id="mixing" caption={`Gibbs energy of mixing over RT for three constant values of N.  At N = ${LAST_DRAWN[0]} the curve is a bowl everywhere: one liquid.  At N = ${LAST_DRAWN[1]} it is level in the middle, neither up nor down: the limit.  At N = ${LAST_DRAWN[2]} it has a hump: a liquid of the middle lowers its Gibbs energy by parting into the two layers at the open points, ${f(x, 2)} and ${f(1 - x, 2)}.`}>
      <svg viewBox="0 0 430 258" style={wide(520)} role="img" aria-label="Gibbs energy of mixing against composition for N below, at and above two">
        <Axes x0={46} x1={416} y0={214} y1={26} X={X} Y={Y} xt={[0, 0.25, 0.5, 0.75, 1]} yt={[-0.3, -0.2, -0.1, 0]} xname="mole fraction x₁" yname="Gibbs energy of mixing over RT" />
        {LAST_DRAWN.map((N, i) => <g key={N} data-mixing={N}><path d={line(xs.map((v): Pt => [X(v), Y(mixing(v, N))]))} fill="none" stroke={colors[i]} strokeWidth={2.4} /><L x={X(0.5)} y={Y(mixing(0.5, N)) + (i === 2 ? -9 : 17)} anchor="middle" fill={colors[i]} bold>N = {N}</L></g>)}
        <line x1={X(x)} x2={X(1 - x)} y1={Y(mixing(x, LAST_DRAWN[2]))} y2={Y(mixing(x, LAST_DRAWN[2]))} stroke={LOSS} strokeDasharray="5 4" strokeWidth={1.6} />
        {[x, 1 - x].map((v) => <circle key={v} cx={X(v)} cy={Y(mixing(v, LAST_DRAWN[2]))} r={4.5} fill={PAPER} stroke={LOSS} strokeWidth={2} data-layer-at={v.toFixed(3)} />)}
      </svg>
    </Frame>
  );
}
