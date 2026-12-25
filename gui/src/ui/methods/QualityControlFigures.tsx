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
/*---------------------------------------------------------------------------*\
  QualityControlFigures -- the drawings of the chapter `quality-control`
  (BACKLOG C416), plain SVG on the shared marks.  Every point is a recorded lot
  of qualityControlTable.json and every line a statistic of
  qualityControlFacts.ts.
\*---------------------------------------------------------------------------*/

import {
  AS_RUN, CURVE_T, DRIFT, DRIFT_SPEC, FAILED, LIMIT, SCATTER, SETS, TAMPER, averagesAndRanges, coAt, driftActivity, f, histogram, inputOf, mean, sRange, samples, sd, singles, upperTail, type InputId, type SetId,
} from "./qualityControlFacts.js";
import { Axes, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, wide, type Pt } from "./figureMarks.js";

const line = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
const dots = (p: readonly Pt[]): string => p.map(([x, y]) => `M${x.toFixed(1)},${y.toFixed(1)}h0`).join("");
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + (r1 - r0) * (v - d0) / (d1 - d0);
const HALO = { stroke: PAPER, strokeWidth: 4, paintOrder: "stroke" } as const;
const L = ({ x, y, children, fill = INK, anchor = "start" as "start" | "middle" | "end", size = 11 }: { x: number; y: number; children: React.ReactNode; fill?: string; anchor?: "start" | "middle" | "end"; size?: number }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={fill} textAnchor={anchor} style={HALO}>{children}</text>;
/** Many round dots as one path. */
const Dots = ({ p, r, color, opacity = 1, id }: { p: readonly Pt[]; r: number; color: string; opacity?: number; id?: string }): JSX.Element =>
  <path d={dots(p)} stroke={color} strokeWidth={2 * r} strokeLinecap="round" strokeOpacity={opacity} fill="none" data-dots={id} data-count={p.length} />;
const range = (a: number, b: number, d: number): number[] => Array.from({ length: Math.round((b - a) / d) + 1 }, (_, i) => Number((a + i * d).toFixed(6)));
/** A level line with its name in the right margin. */
const Level = ({ y, x0, x1, color, name, dash, dy = 4 }: { y: number; x0: number; x1: number; color: string; name: string; dash?: string; dy?: number }): JSX.Element =>
  <g><line x1={x0} x2={x1} y1={y} y2={y} stroke={color} strokeWidth={1.6} strokeDasharray={dash} /><L x={x1 + 4} y={y + dy} fill={color}>{name}</L></g>;

// ---- 1. the first hundred lots ---------------------------------------------------------------------------

export function LotsFigure(): JSX.Element {
  const y = AS_RUN.slice(0, 100), X = scale(0, 101, 46, 346), Y = scale(5.4, 6.8, 206, 28), p = y.map((v, i): Pt => [X(i + 1), Y(v)]);
  return (
    <Frame id="lots" caption="CO in the dry gas of the first hundred lots, in the order in which they were made.">
      <svg viewBox="0 0 430 246" style={wide(640)} role="img" aria-label="CO of one hundred lots in order, with the mean and the limit of the customer">
        <Axes x0={46} x1={346} y0={206} y1={28} X={X} Y={Y} xt={[1, 25, 50, 75, 100]} yt={range(5.4, 6.8, 0.2)} xname="lot number" yname="CO in the dry gas, %" />
        <path d={line(p)} fill="none" stroke={COLD} strokeOpacity={0.35} /><Dots p={p} r={2.6} color={COLD} id="lots" />
        <Level y={Y(LIMIT)} x0={46} x1={346} color={LOSS} name="customer" /><Level y={Y(mean(AS_RUN))} x0={46} x1={346} color={INK} name="mean" dash="6 4" />
      </svg>
    </Frame>
  );
}

// ---- 2. what a sample says ----------------------------------------------------------------------------------

export function SamplesFigure({ n }: { n: number }): JSX.Element {
  const all = sd(AS_RUN), s = samples(AS_RUN, n).slice(0, 40).map(sd), [lo, hi] = sRange(n), X = scale(0, 41, 46, 346), Y = scale(0, 0.5, 206, 28);
  return (
    <Frame id="samples" caption={`Standard deviation of forty samples of ${n} consecutive lots each.  Line: the standard deviation of all ${AS_RUN.length} lots.  Shaded: where 95 % of the points would lie for Gaussian lots.`}>
      <svg viewBox="0 0 430 246" style={wide(640)} role="img" aria-label={`Standard deviations of forty samples of ${n} lots around the value of all lots`}>
        <rect x={46} width={300} y={Y(all * hi)} height={Y(all * lo) - Y(all * hi)} fill={FLOW} opacity={0.18} />
        <Axes x0={46} x1={346} y0={206} y1={28} X={X} Y={Y} xt={[1, 10, 20, 30, 40]} yt={range(0, 0.5, 0.1)} xname="sample number" yname="standard deviation, % CO" />
        <Level y={Y(all)} x0={46} x1={346} color={INK} name="all lots" dash="6 4" /><L x={350} y={Y(all * hi) + (n > 50 ? -4 : 9)} fill={FLOW}>95 % band</L>
        <Dots p={s.map((v, i): Pt => [X(i + 1), Y(Math.min(v, 0.5))])} r={3.4} color={COLD} id="samples" />
      </svg>
    </Frame>
  );
}

// ---- 3. two kinds of limits ------------------------------------------------------------------------------------

export function TwoLimitsFigure({ from, limits }: { from: number; limits: { low: number; high: number } }): JSX.Element {
  const y = AS_RUN.slice(from - 1, from + 99), X = scale(from - 1, from + 100, 46, 330), Y = scale(5.4, 7.2, 246, 28), at = (q: (v: number) => boolean): Pt[] => y.flatMap((v, i): Pt[] => (q(v) ? [[X(from + i), Y(v)]] : []));
  return (
    <Frame id="two-limits" caption={`Lots ${from} to ${from + 99}.  Solid red: the limit of the customer.  Dashed: the control limits, mean plus and minus three standard deviations.  Orange: lots that fail the customer inside the control limits.  Red: lots beyond both.`}>
      <svg viewBox="0 0 430 286" style={wide(640)} role="img" aria-label="One hundred lots with the limit of the customer and the two control limits">
        <Axes x0={46} x1={330} y0={246} y1={28} X={X} Y={Y} xt={range(from - 1, from + 99, 25).slice(1)} yt={range(5.4, 7.2, 0.2)} xname="lot number" yname="CO in the dry gas, %" />
        <Dots p={at((v) => v <= LIMIT)} r={2.6} color={COLD} /><Dots p={at((v) => v > LIMIT && v <= limits.high)} r={4.4} color={HEAT} id="fails-inside" /><Dots p={at((v) => v > limits.high)} r={4.4} color={LOSS} id="outside" />
        <Level y={Y(limits.high)} x0={46} x1={330} color={INK} name={`upper control ${f(limits.high, 2)}`} dash="6 4" dy={-2} /><Level y={Y(LIMIT)} x0={46} x1={330} color={LOSS} name={`customer ${f(LIMIT, 2)}`} dy={10} />
        <Level y={Y(limits.low)} x0={46} x1={330} color={INK} name={`lower control ${f(limits.low, 2)}`} dash="6 4" /><Level y={Y(mean(AS_RUN))} x0={46} x1={330} color={REJECT} name="mean" />
      </svg>
    </Frame>
  );
}

// ---- 4. the histogram and its tail -------------------------------------------------------------------------------

export function TailFigure(): JSX.Element {
  const w = 0.05, bins = histogram(AS_RUN, 5.4, 7.1, w), m = mean(AS_RUN), s = sd(AS_RUN), n = AS_RUN.length, X = scale(5.4, 7.1, 46, 418), Y = scale(0, 500, 186, 28);
  const bell = range(5.4, 7.1, 0.02).map((v): Pt => [X(v), Y((n * w * Math.exp(-((v - m) ** 2) / (2 * s * s))) / (s * Math.sqrt(2 * Math.PI)))]);
  const LY = scale(-4.3, 0, 430, 262), sorted = [...AS_RUN].sort((a, b) => b - a), steps: Pt[] = sorted.map((v, i): Pt => [X(v), LY(Math.log10((i + 1) / n))]).filter((_, i) => i < 60 || i % 20 === 0).reverse();
  const gauss = range(5.42, 7.1, 0.02).map((v): [number, number] => [v, Math.log10(upperTail((v - m) / s))]).filter(([, q]) => q > -4.3).map(([v, q]): Pt => [X(v), LY(q)]);
  return (
    <Frame id="tail" caption={`All ${n} lots.  Upper plot: lots in steps of 0.05 % CO, and the Gaussian curve with the same mean and standard deviation.  Lower plot: the share of lots above each value of CO.  Each step down of the scale is ten times fewer.`}>
      <svg viewBox="0 0 430 472" style={wide(620)} role="img" aria-label="Histogram of the lots with a Gaussian curve, and the share of lots above each value on a logarithmic scale">
        <Axes x0={46} x1={418} y0={186} y1={28} X={X} Y={Y} xt={range(5.4, 7, 0.2)} yt={[0, 100, 200, 300, 400, 500]} xname="CO in the dry gas, %" yname="lots" />
        {bins.map((b) => <rect key={b.x} x={X(b.x) + 0.5} width={X(b.x + w) - X(b.x) - 1} y={Y(b.n)} height={186 - Y(b.n)} fill={b.x >= LIMIT - 1e-9 ? LOSS : COLD} opacity={0.75} data-bin={b.n} />)}
        <path d={line(bell)} fill="none" stroke={INK} strokeWidth={1.8} /><line x1={X(LIMIT)} x2={X(LIMIT)} y1={60} y2={186} stroke={LOSS} strokeWidth={1.6} /><L x={X(LIMIT) + 5} y={70} fill={LOSS}>customer, 6.5 %</L><L x={X(5.76)} y={Y(330)} anchor="end">Gaussian</L>
        <Axes x0={46} x1={418} y0={430} y1={262} X={X} Y={(v) => LY(Math.log10(v / 100))} xt={range(5.4, 7, 0.2)} yt={[100, 10, 1, 0.1, 0.01]} xname="CO in the dry gas, %" yname="lots above this CO, %" />
        <line x1={X(LIMIT)} x2={X(LIMIT)} y1={262} y2={430} stroke={LOSS} strokeWidth={1.6} /><path d={line(gauss)} fill="none" stroke={INK} strokeWidth={1.8} /><path d={line(steps)} fill="none" stroke={COLD} strokeWidth={2.4} data-tail="" />
        <L x={X(6.65)} y={LY(-3.3)}>Gaussian</L><L x={X(6.7)} y={LY(-2.1)} fill={COLD}>the lots</L>
      </svg>
      <Key items={[{ color: COLD, name: "lots" }, { color: LOSS, name: "lots above the customer's limit" }]} />
    </Frame>
  );
}

// ---- 5. the valley with its bells and its lots ------------------------------------------------------------------------

export type Moving = "T" | "all";
const VALLEY = [
  { t: 537, color: COLD, only: "onlyT" as SetId, all: "asRun" as SetId, x0: 264 },
  { t: 550, color: HEAT, only: "onlyT550" as SetId, all: "at550" as SetId, x0: 354 },
] as const;
export const valleySet = (t: number, moving: Moving): SetId => { const v = VALLEY.find((q) => q.t === t)!; return moving === "T" ? v.only : v.all; };

export function ValleyFigure({ moving }: { moving: Moving }): JSX.Element {
  const top = 40, bottom = 300, right = 250, X = scale(512, 572, 46, right), Y = scale(5.4, 7.2, bottom, top), base = 398, h = 70, w = 0.05, sT = SCATTER.T, floor = VALLEY[0].t;
  const curve = CURVE_T.T.map((t, i): Pt => [X(t), Y(CURVE_T.co[i]!)]), long = CURVE_T.T.map((t, i): Pt => [X(t), Y(CURVE_T.long[i]!)]);
  const under = (from: number, to: number): Pt[] => range(from, to, 1).map((t): Pt => [X(t), Y(coAt(t))]);
  const hist = VALLEY.map((v) => { const lots = SETS[valleySet(v.t, moving)]; return { ...v, bins: histogram(lots, 5.4, 7.2, w).filter((q) => q.n).map((q) => ({ ...q, part: q.n / lots.length })) }; }), full = Math.max(...hist.flatMap((v) => v.bins.map((q) => q.part)));
  return (
    <Frame id="valley" caption={`Read from the bottom: two bells of temperatures, both with a standard deviation of ${sT} K; the curve of CO against temperature; and at the right the lots at each set point, counted by their CO (${moving === "T" ? "only the temperature moves" : "all four inputs move"}), red above the customer's limit.  The shaded paths follow the temperatures within one standard deviation.  Dashed: a reactor a hundred times longer.`}>
      <svg viewBox="0 0 430 440" style={wide(680)} role="img" aria-label="Bells of temperature at 537 and 550 K below the valley of CO against temperature, and the histograms of CO that result at the right">
        <clipPath id="qc-valley"><rect x={46} y={top} width={right - 46} height={bottom - top} /></clipPath>
        {VALLEY.map((v) => {
          const up = under(v.t - sT, v.t + sT), across = under(Math.max(floor, v.t - sT), v.t + sT);
          return (
            <g key={v.t} fill={v.color} opacity={0.18} data-path={v.t}>
              <path d={`${line([[X(v.t - sT), base], ...up, [X(v.t + sT), base]])}Z`} /><path d={`${line([...across, [v.x0, across[across.length - 1]![1]], [v.x0, across[0]![1]]])}Z`} />
            </g>
          );
        })}
        <Axes x0={46} x1={right} y0={bottom} y1={top} X={X} Y={Y} xt={[]} yt={range(5.4, 7.2, 0.2)} yname="CO in the dry gas, %" grid={false} />
        <line x1={46} x2={426} y1={Y(LIMIT)} y2={Y(LIMIT)} stroke={LOSS} strokeWidth={1.6} /><L x={X(537.5)} y={Y(LIMIT) - 6} anchor="middle" fill={LOSS}>customer, 6.5 %</L>
        <g clipPath="url(#qc-valley)"><path d={line(long)} fill="none" stroke={DIM} strokeWidth={1.6} strokeDasharray="5 4" /><path d={line(curve)} fill="none" stroke={INK} strokeWidth={2.6} data-curve="" /></g>
        <L x={X(520)} y={Y(7.02)}>cold: slow</L><L x={X(562)} y={Y(6.86)} anchor="end">hot: equilibrium</L>
        {hist.map((v) => (
          <g key={v.t}>
            {v.bins.map((b) => <rect key={b.x} x={v.x0} width={(72 * b.part) / full} y={Y(b.x + w) + 0.5} height={Y(b.x) - Y(b.x + w) - 1} fill={b.x >= LIMIT - 1e-9 ? LOSS : v.color} data-lots={v.t} data-n={b.n} />)}
            <line x1={v.x0} x2={v.x0} y1={top} y2={bottom} stroke={INK} /><L x={v.x0} y={top - 9} fill={v.color}><tspan fontWeight={700}>lots, {v.t} K</tspan></L>
            <path d={line(range(v.t - 3.4 * sT, v.t + 3.4 * sT, 0.4).filter((t) => t <= 572).map((t): Pt => [X(t), base - h * Math.exp(-(((t - v.t) / sT) ** 2) / 2)]))} fill="none" stroke={v.color} strokeWidth={2.4} />
            <circle cx={X(v.t)} cy={Y(coAt(v.t))} r={4.6} fill={v.color} stroke={PAPER} strokeWidth={1.4} />
          </g>
        ))}
        <T x={X(523)} y={base - h + 12} fill={COLD} bold>537 K</T><T x={X(564)} y={base - h + 12} fill={HEAT} bold>550 K</T>
        {[520, 530, 540, 550, 560, 570].map((t) => <g key={t}><line x1={X(t)} x2={X(t)} y1={base} y2={base + 4} stroke={INK} /><T x={X(t)} y={base + 16}>{t}</T></g>)}
        <line x1={46} x2={right} y1={base} y2={base} stroke={INK} /><T x={right} y={base + 32} anchor="end" fill={DIM}>temperature of a lot, K</T>
        <T x={345} y={bottom + 18} fill={DIM}>number of lots, one scale</T>
      </svg>
    </Frame>
  );
}

// ---- 6. line and cup -----------------------------------------------------------------------------------------------------

const Cloud = ({ k, xs, xt, name, title }: { k: InputId; xs: [number, number]; xt: number[]; name: string; title: string }): JSX.Element => {
  const X = scale(xs[0], xs[1], 46, 288), Y = scale(5.4, 7.2, 246, 34), at = (i: number): Pt => [X(inputOf(k, i) * (k === "T" ? 1 : 1000)), Y(AS_RUN[i]!)], bad = new Set(FAILED);
  return (
    <svg viewBox="0 0 300 288" style={wide(440)} role="img" aria-label={title}>
      <Axes x0={46} x1={288} y0={246} y1={34} X={X} Y={Y} xt={xt} yt={range(5.4, 7.2, 0.3)} xname={name} yname="CO in the dry gas, %" />
      <Dots p={AS_RUN.flatMap((_, i): Pt[] => (bad.has(i) ? [] : [at(i)]))} r={1} color={COLD} opacity={0.45} id={`${k}-good`} /><Dots p={FAILED.map(at)} r={2.4} color={LOSS} id={`${k}-bad`} />
      <line x1={46} x2={288} y1={Y(LIMIT)} y2={Y(LIMIT)} stroke={LOSS} />
    </svg>
  );
};
export function CloudsFigure(): JSX.Element {
  return (
    <Frame id="clouds" caption={`The same ${AS_RUN.length} lots against two of their inputs.  Red: the ${FAILED.length} lots above the customer's limit.  First plot: a slanted cloud.  Second plot: a cup, with the bad lots at its two ends.`}>
      <Panels>
        <Cloud k="steam" xs={[488, 511]} xt={[490, 495, 500, 505, 510]} name="steam flow, mol/h" title="CO of the lots against the steam flow: a slanted cloud" />
        <Cloud k="T" xs={[514, 560]} xt={[515, 525, 535, 545, 555]} name="temperature, K" title="CO of the lots against the temperature: a cup" />
      </Panels>
    </Frame>
  );
}

// ---- 7. the proposals -------------------------------------------------------------------------------------------------------

export const PROPOSALS: readonly { id: SetId; name: string }[] = [
  { id: "asRun", name: "as run" }, { id: "moreSteam", name: "1 % more steam" }, { id: "tightT", name: "steadier temperature" }, { id: "tightSteam", name: "steadier steam" },
];
export function ProposalsFigure({ set, limit }: { set: SetId; limit: number }): JSX.Element {
  const w = 0.05, X = scale(5.2, 7.2, 46, 418), Y = scale(0, 600, 186, 28), bins = histogram(SETS[set], 5.2, 7.2, w), was = histogram(AS_RUN, 5.2, 7.2, w), TX = scale(6.2, 7.2, 146, 418);
  const outline = was.flatMap((b): Pt[] => [[X(b.x), Y(b.n)], [X(b.x + w), Y(b.n)]]);
  return (
    <Frame id="proposals" caption={`Upper plot: lots of the chosen proposal (${PROPOSALS.find((p) => p.id === set)!.name}); the thin line is the process as run.  Lower plot: the end of the tail for all of them, one mark for each lot above 6.2 % CO, red above the limit of ${f(limit, 2)} %.`}>
      <svg viewBox="0 0 430 402" style={wide(640)} role="img" aria-label="Histogram of the lots of one proposal, and the lots in the tail of all four">
        <Axes x0={46} x1={418} y0={186} y1={28} X={X} Y={Y} xt={range(5.2, 7.2, 0.4)} yt={[0, 200, 400, 600]} xname="CO in the dry gas, %" yname="lots" />
        {bins.map((b) => <rect key={b.x} x={X(b.x) + 0.5} width={X(b.x + w) - X(b.x) - 1} y={Y(b.n)} height={186 - Y(b.n)} fill={b.x >= limit - 1e-9 ? LOSS : COLD} opacity={0.75} />)}
        <path d={line(outline)} fill="none" stroke={INK} strokeWidth={1.1} /><line x1={X(limit)} x2={X(limit)} y1={44} y2={186} stroke={LOSS} strokeWidth={1.8} /><L x={X(limit) + 5} y={54} fill={LOSS}>limit {f(limit, 2)} %</L>
        {PROPOSALS.map((p, i) => {
          const y = 250 + 32 * i, tail = SETS[p.id].filter((v) => v > 6.2), here = p.id === set;
          return (
            <g key={p.id} data-row={p.id} data-failed={tail.filter((v) => v > limit).length}>
              {here && <rect x={4} y={y - 14} width={422} height={28} rx={4} fill={REJECT} opacity={0.16} />}
              <T x={8} y={y + 4} anchor="start" bold={here}>{p.name}</T><line x1={146} x2={418} y1={y + 10} y2={y + 10} stroke={DIM} strokeOpacity={0.5} />
              {tail.map((v, j) => <line key={j} x1={TX(v)} x2={TX(v)} y1={y - 9} y2={y + 9} stroke={v > limit ? LOSS : COLD} strokeWidth={1.1} strokeOpacity={v > limit ? 1 : 0.4} />)}
            </g>
          );
        })}
        <line x1={TX(limit)} x2={TX(limit)} y1={230} y2={362} stroke={LOSS} strokeWidth={1.8} />
        {[6.2, 6.4, 6.6, 6.8, 7, 7.2].map((v) => <g key={v}><line x1={TX(v)} x2={TX(v)} y1={362} y2={366} stroke={INK} /><T x={TX(v)} y={378}>{v}</T></g>)}<line x1={146} x2={418} y1={362} y2={362} stroke={INK} />
        <T x={418} y={394} anchor="end" fill={DIM}>CO in the dry gas, %</T>
      </svg>
    </Frame>
  );
}

// ---- 8. averages and ranges --------------------------------------------------------------------------------------------------------

export function ChartsFigure({ groups = 60 }: { groups?: number }): JSX.Element {
  const c = averagesAndRanges(AS_RUN, 5), X = scale(0, groups + 1, 46, 346), Y = scale(5.6, 6.4, 176, 28), R = scale(0, 1.2, 356, 238), pa = c.averages.slice(0, groups).map((v, i): Pt => [X(i + 1), Y(v)]), pr = c.ranges.slice(0, groups).map((v, i): Pt => [X(i + 1), R(v)]);
  const out = (v: number, q: { low: number; high: number }): boolean => v > q.high || v < q.low;
  return (
    <Frame id="charts" caption={`The first ${groups} groups of five lots.  Upper chart: averages.  Lower chart: ranges.  Dashed: control limits from all ${c.averages.length} groups.  Red: groups outside.`}>
      <svg viewBox="0 0 430 396" style={wide(640)} role="img" aria-label="Control charts of the averages and of the ranges of groups of five lots">
        <Axes x0={46} x1={346} y0={176} y1={28} X={X} Y={Y} xt={[1, 20, 40, 60]} yt={range(5.6, 6.4, 0.2)} yname="average of five lots, % CO" grid={false} />
        <Level y={Y(c.average.high)} x0={46} x1={346} color={INK} name={`upper ${f(c.average.high, 2)}`} dash="6 4" /><Level y={Y(c.average.center)} x0={46} x1={346} color={REJECT} name={`mean ${f(c.average.center, 2)}`} /><Level y={Y(c.average.low)} x0={46} x1={346} color={INK} name={`lower ${f(c.average.low, 2)}`} dash="6 4" />
        <path d={line(pa)} fill="none" stroke={COLD} strokeOpacity={0.4} />{pa.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2.8} fill={out(c.averages[i]!, c.average) ? LOSS : COLD} />)}
        <Axes x0={46} x1={346} y0={356} y1={238} X={X} Y={R} xt={[1, 20, 40, 60]} yt={range(0, 1.2, 0.3)} xname="group number" yname="range of five lots, % CO" grid={false} />
        <Level y={R(c.range.high)} x0={46} x1={346} color={INK} name={`upper ${f(c.range.high, 2)}`} dash="6 4" /><Level y={R(c.range.center)} x0={46} x1={346} color={REJECT} name={`mean ${f(c.range.center, 2)}`} />
        <path d={line(pr)} fill="none" stroke={COLD} strokeOpacity={0.4} />{pr.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2.8} fill={out(c.ranges[i]!, c.range) ? LOSS : COLD} />)}
      </svg>
    </Frame>
  );
}

// ---- 9. a catalyst that dies ---------------------------------------------------------------------------------------------------------

export function DriftFigure({ last = 60 }: { last?: number }): JSX.Element {
  const q = singles(DRIFT.slice(0, DRIFT_SPEC.steady)), X = scale(0, last + 1, 46, 346), Y = scale(5.4, 8.6, 246, 28), A = scale(0.4, 1, 376, 316), y = DRIFT.slice(0, last), start = X(DRIFT_SPEC.steady + 0.5);
  return (
    <Frame id="drift" caption={`Upper chart: single lots, with control limits from the first ${DRIFT_SPEC.steady}.  Red: lots above the upper limit.  Small gray points: the same lots, with the same random numbers, if the catalyst had kept its activity.  Lower plot: the activity.`}>
      <svg viewBox="0 0 430 416" style={wide(640)} role="img" aria-label="Control chart of single lots while the catalyst loses activity, and the activity below">
        <rect x={start} width={346 - start} y={28} height={348} fill={HEAT} opacity={0.08} />
        <Axes x0={46} x1={346} y0={246} y1={28} X={X} Y={Y} xt={[1, 10, 20, 30, 40, 50, 60]} yt={range(5.5, 8.5, 0.5)} yname="CO in the dry gas, %" grid={false} />
        <Level y={Y(q.high)} x0={46} x1={346} color={INK} name={`upper ${f(q.high, 2)}`} dash="6 4" /><Level y={Y(q.center)} x0={46} x1={346} color={REJECT} name={`mean ${f(q.center, 2)}`} /><Level y={Y(q.low)} x0={46} x1={346} color={INK} name={`lower ${f(q.low, 2)}`} dash="6 4" />
        <Dots p={AS_RUN.slice(DRIFT_SPEC.steady, last).map((v, i): Pt => [X(DRIFT_SPEC.steady + i + 1), Y(v)])} r={1.9} color={REJECT} id="twin" />
        <path d={line(y.map((v, i): Pt => [X(i + 1), Y(v)]))} fill="none" stroke={COLD} strokeOpacity={0.35} />
        {y.map((v, i) => <circle key={i} cx={X(i + 1)} cy={Y(v)} r={3} fill={v > q.high ? LOSS : COLD} data-lot={i + 1} />)}
        {y.map((v, i) => (v > q.high ? [i + 1, v] as const : undefined)).filter((v) => v !== undefined).slice(0, 2).map(([n, v]) => <L key={n} x={X(n)} y={Y(v) - 8} anchor="middle" fill={LOSS}>{n}</L>)}
        <L x={start + 5} y={42} fill={HEAT}>the catalyst dies slowly</L>
        <Axes x0={46} x1={346} y0={376} y1={316} X={X} Y={A} xt={[1, 10, 20, 30, 40, 50, 60]} yt={[0.4, 0.6, 0.8, 1]} xname="lot number" yname="activity of the catalyst" />
        <path d={line(y.map((_, i): Pt => [X(i + 1), A(driftActivity(i))]))} fill="none" stroke={HEAT} strokeWidth={2.4} />
      </svg>
    </Frame>
  );
}

// ---- 10. chasing the noise --------------------------------------------------------------------------------------------------------------

export function TamperFigure({ shown = 120 }: { shown?: number }): JSX.Element {
  const rows = [{ name: "left alone", all: AS_RUN.slice(0, TAMPER.co.length), y0: 176, y1: 28, color: COLD }, { name: "corrected after every lot", all: TAMPER.co, y0: 376, y1: 228, color: HEAT }], X = scale(0, shown + 1, 46, 418);
  return (
    <Frame id="tamper" caption={`The first ${shown} of ${TAMPER.co.length} lots, twice, with the same random numbers.  Shaded: the mean plus and minus one standard deviation of the ${TAMPER.co.length} lots.`}>
      <svg viewBox="0 0 430 416" style={wide(640)} role="img" aria-label="The same lots left alone and with the steam corrected after every lot; the second band is wider">
        {rows.map((r) => {
          const Y = scale(5.2, 7.2, r.y0, r.y1), m = mean(r.all), s = sd(r.all);
          return (
            <g key={r.name} data-band-s={s}>
              <rect x={46} width={372} y={Y(m + s)} height={Y(m - s) - Y(m + s)} fill={r.color} opacity={0.2} />
              <Axes x0={46} x1={418} y0={r.y0} y1={r.y1} X={X} Y={Y} xt={[1, 30, 60, 90, 120]} yt={range(5.2, 7.2, 0.4)} xname={r.y0 > 300 ? "lot number" : undefined} yname={`CO, %, ${r.name}`} grid={false} />
              <line x1={46} x2={418} y1={Y(LIMIT)} y2={Y(LIMIT)} stroke={LOSS} /><Dots p={r.all.slice(0, shown).map((v, i): Pt => [X(i + 1), Y(v)])} r={2.3} color={r.color} />
            </g>
          );
        })}
      </svg>
      <Key items={[{ color: LOSS, name: "customer's limit, 6.5 %" }]} />
    </Frame>
  );
}

