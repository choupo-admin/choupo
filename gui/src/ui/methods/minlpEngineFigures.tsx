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
  minlpEngineFigures -- the drawings of the chapter `minlp` that read runs of
  the engine (BACKLOG C1059, sections 7 to 9 of its design): the map of every
  pair and the walk over it, the superstructure as shares, the part of a space
  that was visited, and what each ending of a run covers.  Plain SVG on the
  shared marks.  Every number comes from optimizersMinlpFacts.ts; only the
  lattices of the last figure are invented, and its caption says so.
\*---------------------------------------------------------------------------*/

import { useId, useState } from "react";
import { Box, Group, SegmentedControl, Text } from "@mantine/core";

import { COLD, DIM, Frame, HEAT, INK, PAPER, Panels, T, Thin, wide, type Pt } from "./figureMarks.js";
import {
  MINLP_RECORD_COMMIT, MINLP_TABLE, enumerationAgainstMads, integerMap, integerSearchFacts, mapCounts, mt1Counts, mt1Facts, mt1Placements, mt1ShareColumns, mt1Visited,
  optim06BoxValues, thousands, walkRows, walkStart, type MapCell, type ShareColumn, type WalkRow,
} from "./optimizersMinlpFacts.js";
import { OriginMark, type EngineRun } from "./origin.js";

const HALO = { stroke: PAPER, strokeWidth: 3, paintOrder: "stroke" } as const;
const recorded = (c: string): EngineRun => ({ mode: "recorded", case: "steady/optimisation/" + c, commit: MINLP_RECORD_COMMIT });
const f2 = (v: number): string => v.toFixed(2);
/** Text with a border of the page's color, for a label that stands on a drawn mark. */
const L = ({ x, y, children, anchor = "middle", size = 11, bold = false }: { x: number; y: number; children: React.ReactNode; anchor?: "start" | "middle" | "end"; size?: number; bold?: boolean }): JSX.Element =>
  <text x={x} y={y} fontSize={size} fill={INK} textAnchor={anchor} fontWeight={bold ? 700 : undefined} style={HALO}>{children}</text>;
/** A key whose swatches are the marks themselves. */
function MarkKey({ items }: { items: readonly { name: string; mark: React.ReactNode }[] }): JSX.Element {
  return (
    <Group gap="md" mt={6} justify="center" data-legend="">
      {items.map((k) => <Group key={k.name} gap={5} wrap="nowrap"><svg width={16} height={16} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: "none" }}>{k.mark}</svg><Text size="xs">{k.name}</Text></Group>)}
    </Group>
  );
}

// ---- F7. the map of every pair, and the walk over it ---------------------------------------------------------

/** The cost at which the scale of the map ends; a dearer pair keeps the palest color. */
export const MAP_TOP = 60;
const CELL = 13, MX = 34, MY = 20;
const STRONG = "light-dark(var(--mantine-color-blue-9), var(--mantine-color-blue-4))";
/** The share of the strong color a cost takes: the cheapest pair all of it, the top of the scale and above a trace. */
export function costShade(v: number, best: number): number {
  return 0.06 + 0.94 * Math.max(0, Math.min(1, (MAP_TOP - v) / (MAP_TOP - best)));
}
const shade = (p: number): string => `color-mix(in srgb, ${STRONG} ${(100 * p).toFixed(0)}%, ${PAPER})`;
type View = "1" | "2" | "3" | "all";

export function IntegerMapFigure(): JSX.Element {
  const [view, setView] = useState<View>("1"), hatch = useId().replace(/:/g, "");
  const m = integerMap(), n = mapCounts(), q = integerSearchFacts(), best = q.all.best, F = m.feeds[m.feeds.length - 1]!, N0 = m.stages[0]!;
  const X = (stages: number): number => MX + (stages - N0) * CELL, Y = (feed: number): number => MY + (F - feed) * CELL;         // the corner of a cell
  const cx = (stages: number): number => X(stages) + CELL / 2, cy = (feed: number): number => Y(feed) + CELL / 2;
  const x1 = X(m.stages[m.stages.length - 1]!) + CELL, y0 = Y(m.feeds[0]!) + CELL;
  const starts = [1, 2, 3].map((s) => walkStart(s)), shown = view === "all" ? starts : [starts[Number(view) - 1]!];
  const rows = view === "all" ? walkRows() : walkRows(Number(view)), marked = shown.flatMap((s) => s.marked);
  const at = new Map(m.cells.map((c) => [`${c.stages},${c.feed}`, c]));
  const say = (c: MapCell): string => `${c.stages} stages, feed on stage ${c.feed}: ${c.status === "solved" ? `objective ${f2(c.objective!)}` : c.status === "infeasible" ? "below the purity asked for" : c.outside ? "no column" : "no state"}`;
  const last = Math.min(F, m.stages[m.stages.length - 1]!), corners: Pt[] = [[X(N0), Y(F)], [X(last) + CELL, Y(F)]];     // the staircase of the pairs that are no column
  for (let N = last; N >= N0; N -= 1) corners.push([X(N) + CELL, Y(N) + CELL], [X(N), Y(N) + CELL]);
  const ramp = [best.objective, 45, 50, 55, MAP_TOP], gx = 118, gw = 170, G = (v: number): number => gx + gw * (v - best.objective) / (MAP_TOP - best.objective), gy = y0 + 48;
  /** What a start found on its own pair: the full run tries a pair with no state again, from the answer of a solved neighbor. */
  const opened = (r: WalkRow): string => { const c = at.get(`${r.stages},${r.feed}`)!; return r.status !== "failed" ? "" : c.outside ? " (no column there)" : c.status === "solved" ? " (no state on the walk; the full run solved it from a neighbor's answer)" : " (no state there)"; };
  const line = view === "all"
    ? `Three starts: ${q.near.subproblems} of ${n.pairs} pairs tried (${(100 * q.near.subproblems / n.pairs).toFixed(1)} %).`
    : `Start ${view}: ${shown[0]!.pairs} pairs in ${shown[0]!.blocks} blocks, from ${shown[0]!.from.stages} stages with the feed on stage ${shown[0]!.from.feed}${opened(shown[0]!.from)}.  Cheapest new pair: ${shown[0]!.best.stages} stages, feed on stage ${shown[0]!.best.feed}, at ${f2(shown[0]!.best.objective!)}.`;
  return (
    <Frame id="integer-map" mark={<OriginMark of={["engine", "page"]} run={recorded(MINLP_TABLE.cases.optim17)} note="two recorded native runs of one case: every pair, and the walk as shipped; the page colors, counts and marks their rows" />}
      caption={`Objective of the column at each of the ${n.pairs} pairs; the darker the blue, the cheaper (in a dark page, the brighter).  The dotted line is the floor of the valley: the longer the column, the higher the stage number its feed wants.  `
        + `${n.solved} pairs give a column that meets the purity, ${n.infeasible} fall short of it, and ${n.noState} end without a state.  In ${n.noColumn} of these last the feed is on the last stage or past it, outside the column; the other ${n.columnNoState} are columns the solver left unsettled, all far from the valley.  `
        + `The walk tried ${q.near.subproblems} pairs.  Its last sentence speaks for the block of nine around ${best.stages} stages and feed stage ${best.feed}; only the whole map shows that the rest of the valley is dearer.`}>
      <Group justify="center" mb={4}>
        <SegmentedControl size="xs" value={view} onChange={(v) => setView(v as View)} aria-label="Start of the walk shown on the map"
          data={[{ value: "1", label: "Start 1" }, { value: "2", label: "Start 2" }, { value: "3", label: "Start 3" }, { value: "all", label: "All" }]} />
      </Group>
      <Text size="sm" ta="center" mb={4} data-walk-line="">{line}</Text>
      <svg viewBox={`0 0 ${x1 + 6} ${gy + 20}`} style={wide(600)} role="img" aria-label="Map of number of stages against feed stage: a valley of low cost, the pairs with no column, and the pairs the walk tried around 18 stages and feed stage 9">
        <defs><pattern id={hatch} width={4} height={4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1={0} y1={0} x2={0} y2={4} stroke={DIM} strokeWidth={1.3} /></pattern></defs>
        {m.cells.map((c) => (
          <g key={`${c.stages},${c.feed}`} data-cell={`${c.stages},${c.feed}`} data-status={c.status}>
            <rect x={X(c.stages) + 0.4} y={Y(c.feed) + 0.4} width={CELL - 0.8} height={CELL - 0.8}
              fill={c.status === "solved" ? shade(costShade(c.objective!, n.bestObjective)) : c.status === "infeasible" ? `url(#${hatch})` : PAPER}><title>{say(c)}</title></rect>
            {c.status === "failed" && !c.outside && <circle cx={cx(c.stages)} cy={cy(c.feed)} r={1.3} fill={INK} pointerEvents="none" />}
          </g>))}
        <polygon points={corners.map((p) => p.join(",")).join(" ")} fill="none" stroke={DIM} strokeWidth={1.2} data-triangle={n.noColumn} />
        <T x={X(16)} y={Y(23) + 4} fill={DIM}>the feed at or past the</T><T x={X(15)} y={Y(20) + 3} fill={DIM}>last stage: no column</T>
        <polyline points={q.all.leastByStages.map((r) => `${cx(r.stages)},${cy(r.feed)}`).join(" ")} fill="none" stroke={INK} strokeWidth={1.4} strokeDasharray="1.5 2.6" strokeLinecap="round" data-valley={q.all.leastByStages.length} />
        {marked.slice(1).map((r, i) => <Thin key={`${r.stages},${r.feed}`} from={[cx(marked[i]!.stages), cy(marked[i]!.feed)]} to={[cx(r.stages), cy(r.feed)]} color={HEAT} width={2} />)}
        {rows.map((r) => {
          const on = r.bestSoFar, c = at.get(`${r.stages},${r.feed}`)!, p = c.status === "solved" ? costShade(c.objective!, n.bestObjective) : 0, ink = p > 0.68 ? PAPER : INK;
          return (
            <g key={`${r.stages},${r.feed}`} data-walk={`${r.stages},${r.feed}`} data-block={r.block} pointerEvents="none">
              <circle cx={cx(r.stages)} cy={cy(r.feed)} r={5.5} fill={p > 0 ? shade(p) : view === "all" ? "none" : PAPER} stroke={on ? HEAT : ink} strokeWidth={on ? 2.2 : 1.2} />
              {view !== "all" && <text x={cx(r.stages)} y={cy(r.feed) + 3} fontSize={r.block > 9 ? 7.6 : 9} textAnchor="middle" fill={ink} fontWeight={700}>{r.block}</text>}
            </g>);
        })}
        <rect x={X(best.stages - 1)} y={Y(best.feed + 1)} width={3 * CELL} height={3 * CELL} fill="none" stroke={PAPER} strokeWidth={4.4} />
        <rect x={X(best.stages - 1)} y={Y(best.feed + 1)} width={3 * CELL} height={3 * CELL} fill="none" stroke={INK} strokeWidth={2} data-block-of-nine={`${best.stages},${best.feed}`} />
        {[10, 15, 20, 25, 30].map((v) => <g key={v}><line x1={cx(v)} x2={cx(v)} y1={y0} y2={y0 + 4} stroke={INK} /><T x={cx(v)} y={y0 + 15}>{v}</T></g>)}
        {[5, 10, 15, 20].map((v) => <g key={v}><line x1={MX - 4} x2={MX} y1={cy(v)} y2={cy(v)} stroke={INK} /><T x={MX - 7} y={cy(v) + 4} anchor="end">{v}</T></g>)}
        <T x={4} y={12} anchor="start" fill={DIM}>feed stage, counted from the top</T><T x={x1} y={y0 + 28} anchor="end" fill={DIM}>number of stages</T>
        {Array.from({ length: 34 }, (_, i) => { const v = best.objective + (MAP_TOP - best.objective) * (i + 0.5) / 34; return <rect key={i} x={gx + i * gw / 34} y={gy - 9} width={gw / 34 + 0.3} height={9} fill={shade(costShade(v, best.objective))} />; })}
        <T x={gx - 7} y={gy} anchor="end">objective</T>
        {ramp.map((v, i) => <g key={v}><line x1={G(v)} x2={G(v)} y1={gy} y2={gy + 3} stroke={INK} /><T x={G(v) + (i === 0 ? -6 : i === 1 ? 6 : 0)} y={gy + 14} size={10}>{i === 0 ? v.toFixed(1) : i === ramp.length - 1 ? `${v} or more` : v}</T></g>)}
      </svg>
      <MarkKey items={[
        { name: "below the purity", mark: <rect width={16} height={16} fill={`url(#${hatch})`} /> },
        { name: "no state", mark: <><rect x={0.5} y={0.5} width={15} height={15} fill="none" stroke={DIM} strokeOpacity={0.5} /><circle cx={8} cy={8} r={1.8} fill={INK} /></> },
        { name: "cheapest feed stage at each number of stages", mark: <line x1={0} x2={16} y1={8} y2={8} stroke={INK} strokeWidth={2} strokeDasharray="1.5 3" strokeLinecap="round" /> },
        { name: view === "all" ? "tried by the walk" : "tried by the walk, with its block in the log (0: the start)", mark: <circle cx={8} cy={8} r={6} fill="none" stroke={INK} strokeWidth={1.4} /> },
        ...(marked.length ? [{ name: "marked best so far in the log", mark: <circle cx={8} cy={8} r={6} fill="none" stroke={HEAT} strokeWidth={2.4} /> }] : []),
        { name: "the nine pairs the last sentence covers", mark: <rect x={1.5} y={1.5} width={13} height={13} fill="none" stroke={INK} strokeWidth={2.4} /> },
      ]} />
    </Frame>
  );
}

// ---- F8a. one column, many candidate stages -------------------------------------------------------------------

const TRAY = 7, CT = 46, CW = 60, CX = 100;
const trayY = (stage: number): number => CT + (stage - 0.5) * TRAY;
/** A share smaller than this is not drawn as a line: it would be thinner than a tenth of a pixel. */
export const SHARE_SEEN = 0.01;
/** Pixels of line width for a share of one. */
export const SHARE_WIDTH = 6;

/** The count of active stages as the figure prints it: one decimal, and none for a whole column. */
const count = (c: ShareColumn): string => c.id === "ordinary" ? c.nActive.toFixed(0) : c.nActive.toFixed(1);

function ShareSheet({ c, title, sub }: { c: ShareColumn; title: string; sub: string }): JSX.Element {
  const Ns = c.wet.length, bottom = CT + Ns * TRAY, big = (s: Map<number, number>): [number, number][] => [...s].filter(([, v]) => v >= 0.05);
  const width = (v: number): number => Math.max(0.5, v * SHARE_WIDTH);
  const mean = (s: Map<number, number>): number => [...s].reduce((a, [k, v]) => a + k * v, 0);
  //  The feeds enter from the left edge at the height of their mean stage, kept apart so that their names never touch.
  const ys = c.feeds.map((f) => trayY(mean(f.shares))), gap = 58, mid = (ys[0]! + ys[1]!) / 2, order = ys[0]! < ys[1]! ? [-1, 1] : [1, -1];
  const from = ys.map((y, i) => Math.abs(ys[0]! - ys[1]!) >= gap ? y : mid + order[i]! * gap / 2), top = CT - 16;
  const share = (stage: number, v: number): string => v > 0.995 ? `stage ${stage}` : `${v.toFixed(2)} on ${stage}`;
  /** Labels one under the other where their stages are closer than a line of text. */
  const stack = (at: [number, number][]): { y: number; text: string }[] => {
    let y = -Infinity; const lines = [...at].sort((a, b) => a[0] - b[0]).map(([k, v]) => { y = Math.max(y + 12, trayY(k) + 4); return { y, text: share(k, v) }; });
    return lines;
  };
  const right = c.id === "start" ? [] : stack(big(c.reflux));
  return (
    <svg viewBox={`0 0 262 ${bottom + 24}`} style={wide(330)} role="img" aria-label={`${title}: ${c.nActive.toFixed(2)} active stages of ${Ns}`} data-column={c.id}>
      <T x={6} y={13} anchor="start" size={12} bold>{title}</T><T x={6} y={27} anchor="start" fill={DIM}>{sub}</T>
      {c.wet.map((w, i) => <rect key={i} x={CX} y={CT + i * TRAY + 0.7} width={CW * w} height={TRAY - 1.4} fill={COLD} fillOpacity={0.45} data-wet={w} />)}
      {c.wet.map((_, i) => <line key={i} x1={CX} x2={CX + CW} y1={CT + (i + 1) * TRAY} y2={CT + (i + 1) * TRAY} stroke={DIM} strokeOpacity={0.35} strokeWidth={0.7} />)}
      <rect x={CX} y={CT} width={CW} height={Ns * TRAY} fill="none" stroke={INK} strokeWidth={1.3} />
      {[...c.reflux].filter(([, v]) => v >= SHARE_SEEN).map(([k, v]) => <line key={k} x1={CX + CW + 26} y1={top} x2={CX + CW} y2={trayY(k)} stroke={COLD} strokeWidth={width(v)} data-share="reflux" data-value={v} />)}
      <circle cx={CX + CW + 26} cy={top} r={3} fill={COLD} /><T x={CX + CW + 33} y={top + 4} anchor="start" bold>reflux</T>
      {right.map((l) => <L key={l.text} x={CX + CW + 14} y={l.y} anchor="start">{l.text}</L>)}
      {c.feeds.map((f, i) => (
        <g key={f.name}>
          {[...f.shares].filter(([, v]) => v >= SHARE_SEEN).map(([k, v]) => <line key={k} x1={CX - 42} y1={from[i]!} x2={CX} y2={trayY(k)} stroke={HEAT} strokeWidth={width(v)} data-share={f.name} data-value={v} />)}
          <circle cx={CX - 42} cy={from[i]!} r={3} fill={HEAT} /><T x={CX - 48} y={from[i]! + 4 - (c.id === "start" ? 0 : 6)} anchor="end" bold>{f.name.replace("feed", "feed ")}</T>
          {c.id !== "start" && big(f.shares).map(([k, v], j) => <T key={k} x={CX - 48} y={from[i]! + 10 + 12 * j} anchor="end" size={10}>{share(k, v)}</T>)}
        </g>))}
      <T x={CX - 5} y={CT + 3} anchor="end" size={10} fill={DIM}>stage 1</T><T x={CX + CW + 6} y={trayY(Ns) + 4} anchor="start" size={10} fill={DIM}>{`${Ns}, the reboiler`}</T>
      <T x={CX + CW / 2} y={bottom + 16} bold>{`${count(c)} active stages`}</T>
    </svg>
  );
}

export function SuperstructureFigure(): JSX.Element {
  const [start, relaxed, ordinary] = mt1ShareColumns(), m = mt1Facts(), c = mt1Counts();
  const split = [...relaxed!.reflux].filter(([, v]) => v >= SHARE_SEEN).map(([k]) => k);
  return (
    <Frame id="superstructure" mark={<OriginMark of={["engine", "page"]} run={recorded(MINLP_TABLE.mt1Head.case)} note="the shares of the middle column and the design of the right one are the run's; the blue widths add the reflux shares from the top down, by the page" />}
      caption={`One superstructure of ${c.nSuperstructure} stages, three times.  Lines are shares of a stream, as thick as the share.  The blue bar on each stage is the part of the reflux that entered on it or above it, so the blue area is the count of active stages; the stages above it stay dry and do no work.  `
        + `On the left the count is ${count(start!)} because every candidate stage has an equal share.  Moving a little reflux from one stage to the next changes the area a little: that is how a count becomes continuous.  `
        + `In the middle, the relaxed answer splits the reflux between stages ${split.join(" and ")}, and each feed has settled on one stage.  On the right each stream has one stage, the blue has a square top, and the column is an ordinary one of ${m.nStages} stages.`}>
      <Panels min={205}>
        <ShareSheet c={start!} title="Start: equal shares" sub={`${c.refluxCandidates} + ${c.feedCandidates.join(" + ")} shares`} />
        <ShareSheet c={relaxed!} title="Relaxed answer" sub={`objective ${f2(m.relaxed.objective)}`} />
        <ShareSheet c={ordinary!} title="Best ordinary column" sub={`objective ${f2(m.objectiveEngine)}`} />
      </Panels>
    </Frame>
  );
}

// ---- F8b. how much of the space was visited ---------------------------------------------------------------------

export function VisitedSpaceFigure(): JSX.Element {
  const v = mt1Visited(), m = mt1Facts(), p = mt1Placements(), hatch = useId().replace(/:/g, ""), lo = p[0]!.stages, hi = p[p.length - 1]!.stages, top = p[p.length - 1]!.columns;
  const x0 = 44, w = 8.4, Xa = (n: number): number => x0 + (n - lo + 0.5) * w, ya = 158, H = 118, Ya = (n: number): number => ya - H * n / top;
  const zl = v.lowest - 1, zh = m.paperDesign.stages + 1, za = 236, zb = 318, zx0 = 30, zx1 = 352, Xb = (n: number): number => zx0 + (zx1 - zx0) * (n - zl + 0.5) / (zh - zl + 1);
  const each = v.rows[0]!.columns + v.rows[0]!.skipped, side = Math.sqrt(each), s = 11;
  const verdict = (r: (typeof v.rows)[number]): "met" | "short" | "aside" => r.skipped ? "aside" : r.feasible ? "met" : "short";
  const words = { met: "met", short: "short", aside: "not run" };
  const fill = { met: COLD, short: `url(#${hatch})`, aside: PAPER };
  return (
    <Frame id="visited-space" mark={<OriginMark of={["engine", "page", "reference"]} run={recorded(MINLP_TABLE.mt1Head.case)} note="the rows of the recorded run; the bars are the page's count of the feed placements of the posed problem; the design with 30 stages is the paper's (Viswanathan and Grossmann 1993)" />}
      caption={`Above, every ordinary column of the problem, counted at each number of stages; the ${v.ran} that ran are ${v.percentOfSpace.toFixed(2)} % of them, the blue foot of three bars.  Below, the stage counts under the bracket are enlarged: each square is one placement of the two feeds.  `
        + `All ${each} placements of ${v.infeasibleCounts.join(" and ")} stages fall short of the purities, so the run sets ${v.skippedCounts.join(" and ")} stages aside.  The best column, with ${m.nStages}, stands inside the block that was visited; the paper's design, with ${m.paperDesign.stages}, stands ${v.countsAboveToPaper} stages beyond its edge.`}>
      <svg viewBox="0 0 360 366" style={wide(560)} role="img" aria-label="Bars of the number of possible columns at each stage count, with the few that ran, and an enlarged view of the counts from 24 to 30">
        <defs><pattern id={hatch} width={4} height={4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1={0} y1={0} x2={0} y2={4} stroke={INK} strokeWidth={1.2} /></pattern></defs>
        <T x={6} y={14} anchor="start" fill={DIM}>possible columns at each stage count</T>
        <T x={62} y={50} anchor="start" bold>{`${thousands(mt1Counts().columns)} columns in all`}</T><T x={62} y={65} anchor="start">{`${v.ran} of them run`}</T>
        {[0, 500, 1000].map((t) => <g key={t}><line x1={x0} x2={Xa(hi) + w / 2} y1={Ya(t)} y2={Ya(t)} stroke={DIM} strokeOpacity={t ? 0.22 : 1} /><T x={x0 - 6} y={Ya(t) + 4} anchor="end">{thousands(t)}</T></g>)}
        {p.map((q) => <rect key={q.stages} x={Xa(q.stages) - w / 2 + 0.7} y={Ya(q.columns)} width={w - 1.4} height={ya - Ya(q.columns)} fill={DIM} fillOpacity={0.4} data-placements={q.columns} />)}
        {v.rows.filter((r) => r.columns).map((r) => <rect key={r.stages} x={Xa(r.stages) - w / 2 + 0.7} y={Ya(r.columns)} width={w - 1.4} height={ya - Ya(r.columns)} fill={COLD} data-ran={r.columns} />)}
        {[5, 10, 15, 20, 25, 30, 35].map((n) => <T key={n} x={Xa(n)} y={ya + 14}>{n}</T>)}
        <Thin from={[100, 71]} to={[Xa(v.rows.find((r) => r.columns)!.stages) - w / 2, ya - 4]} />
        <path d={`M${Xa(zl) - w / 2},${ya + 18}V${ya + 22}H${Xa(zh) + w / 2}V${ya + 18}`} fill="none" stroke={INK} />
        {[[Xa(zl) - w / 2, zx0], [Xa(zh) + w / 2, zx1]].map(([a, b]) => <line key={a} x1={a} y1={ya + 22} x2={b} y2={za - 14} stroke={DIM} strokeDasharray="3 3" />)}
        <rect x={zx0} y={za - 14} width={zx1 - zx0} height={zb - za + 14} fill="none" stroke={DIM} strokeOpacity={0.6} />
        {v.rows.map((r) => (
          <g key={r.stages} data-count={r.stages} data-verdict={verdict(r)}>
            {Array.from({ length: each }, (_, i) => <rect key={i} x={Xb(r.stages) + (i % side - side / 2) * (s + 1)} y={zb - 22 - (Math.floor(i / side) + 1) * (s + 1)} width={s} height={s}
              fill={fill[verdict(r)]} stroke={verdict(r) === "aside" ? DIM : INK} strokeWidth={0.8} strokeDasharray={verdict(r) === "aside" ? "2 2" : undefined} />)}
            <T x={Xb(r.stages)} y={zb - 7} size={10}>{words[verdict(r)]}</T>
          </g>))}
        {Array.from({ length: zh - zl + 1 }, (_, i) => zl + i).map((n) => <g key={n}><line x1={Xb(n)} x2={Xb(n)} y1={zb} y2={zb + 4} stroke={INK} /><T x={Xb(n)} y={zb + 16} bold={n === m.nStages}>{n}</T></g>)}
        <T x={Xb(m.nStages)} y={zb - 64} bold>best</T>
        <circle cx={Xb(m.relaxed.nActive)} cy={zb} r={4.5} fill={PAPER} stroke={HEAT} strokeWidth={2.4} data-relaxed={m.relaxed.nActive} />
        <rect x={Xb(m.paperDesign.stages) - 6} y={zb - 58} width={12} height={12} transform={`rotate(45 ${Xb(m.paperDesign.stages)} ${zb - 52})`} fill={PAPER} stroke={INK} strokeWidth={1.6} />
        <T x={Xb(m.paperDesign.stages)} y={zb - 25} size={10}>the paper's</T><T x={Xb(m.paperDesign.stages)} y={zb - 13} size={10}>design</T>
        <T x={zx1} y={zb + 31} anchor="end" fill={DIM}>number of stages</T>
      </svg>
      <MarkKey items={[
        { name: "met the purities", mark: <rect x={1} y={1} width={14} height={14} fill={COLD} stroke={INK} strokeWidth={0.8} /> },
        { name: "fell short of them", mark: <rect x={1} y={1} width={14} height={14} fill={`url(#${hatch})`} stroke={INK} strokeWidth={0.8} /> },
        { name: "set aside, not run", mark: <rect x={1} y={1} width={14} height={14} fill="none" stroke={DIM} strokeDasharray="2 2" /> },
        { name: `relaxed answer, ${m.relaxed.nActive.toFixed(2)} stages`, mark: <circle cx={8} cy={8} r={5} fill="none" stroke={HEAT} strokeWidth={2.4} /> },
      ]} />
    </Frame>
  );
}

// ---- F9. what each ending covers ----------------------------------------------------------------------------------

/** The lattice of the figure, invented: 9 values of one integer by 7 of the other, and the point the run ends on. */
export const LATTICE = { across: 9, up: 7, answer: [5, 4] as Pt } as const;
const near = ([a, b]: Pt): boolean => Math.abs(a - LATTICE.answer[0]) <= 1 && Math.abs(b - LATTICE.answer[1]) <= 1;
const WALKED: readonly string[] = ["1,1", "3,1", "1,3", "3,3", "3,5", "5,2", "7,4", "5,6"];
export const COVERS: Record<"box" | "neighbors" | "visited", (p: Pt) => boolean> = {
  box: () => true,
  neighbors: (p) => near(p) || WALKED.includes(p.join(",")),
  visited: ([a, b]) => a >= 2 && a <= 5 && b >= 3 && b <= 5,
};

function Lattice({ id, title, children }: { id: keyof typeof COVERS; title: string; children: React.ReactNode }): JSX.Element {
  const d = 22, x = (a: number): number => 14 + (a - 0.5) * d, y = (b: number): number => 30 + (LATTICE.up - b + 0.5) * d, [a0, b0] = LATTICE.answer;
  const box = id === "box" ? [1, LATTICE.across, 1, LATTICE.up] : id === "neighbors" ? [a0 - 1, a0 + 1, b0 - 1, b0 + 1] : [2, 5, 3, 5];
  const points = Array.from({ length: LATTICE.across * LATTICE.up }, (_, i): Pt => [1 + i % LATTICE.across, 1 + Math.floor(i / LATTICE.across)]);
  return (
    <Box data-ending={id}>
      <svg viewBox="0 0 226 192" style={wide(350)} role="img" aria-label={`${title}: a lattice of whole points with the tried ones filled and the part the sentence covers outlined`}>
        <T x={14} y={16} anchor="start" size={12} bold>{title}</T>
        <rect x={x(box[0]!) - d / 2} y={y(box[3]!) - d / 2} width={(box[1]! - box[0]! + 1) * d} height={(box[3]! - box[2]! + 1) * d} fill={COLD} fillOpacity={0.12} stroke={COLD} strokeWidth={2} />
        {points.map((p) => COVERS[id](p)
          ? <circle key={p.join()} cx={x(p[0])} cy={y(p[1])} r={4.4} fill={INK} data-tried="" />
          : <circle key={p.join()} cx={x(p[0])} cy={y(p[1])} r={3.2} fill={PAPER} stroke={DIM} strokeWidth={1.1} />)}
        <circle cx={x(a0)} cy={y(b0)} r={6.5} fill={HEAT} stroke={PAPER} strokeWidth={1.5} />
        {id === "visited" && <><Thin from={[x(a0) + 9, y(b0)]} to={[x(a0) + 2.3 * d, y(b0)]} color={HEAT} width={2} /><T x={x(a0) + 0.75 * d} y={y(b0) - d / 2 + 4} anchor="start">not tried</T></>}
      </svg>
      <Box maw={350} mx="auto">{children}</Box>
    </Box>
  );
}

function BracketSheet(): JSX.Element {
  const m = mt1Facts(), lo = m.relaxed.objective, hi = m.objectiveEngine, X = (v: number): number => 113 + 420 * (v - (lo + hi) / 2) / 2 , y = 118;
  return (
    <Box data-ending="bracket">
      <svg viewBox="0 0 226 192" style={wide(350)} role="img" aria-label="The relaxed objective as a dashed wall on the left and the best column found as a solid wall on the right">
        <T x={14} y={16} anchor="start" size={12} bold>A bound with a condition</T>
        <rect x={X(lo)} y={y - 38} width={X(hi) - X(lo)} height={38} fill={COLD} fillOpacity={0.12} />
        <line x1={X(lo)} x2={X(lo)} y1={y - 48} y2={y + 6} stroke={INK} strokeWidth={2.2} strokeDasharray="5 4" /><line x1={X(hi)} x2={X(hi)} y1={y - 48} y2={y + 6} stroke={INK} strokeWidth={2.2} />
        <line x1={14} x2={212} y1={y} y2={y} stroke={INK} /><Thin from={[X(lo) - 4, y - 19]} to={[X(lo) - 38, y - 19]} color={HEAT} width={2} />
        <T x={X(lo)} y={y + 20} bold>{lo.toFixed(2)}</T><T x={X(hi)} y={y + 20} bold>{hi.toFixed(2)}</T>
        <T x={X(lo)} y={y + 34}>relaxed</T><T x={X(hi)} y={y + 34}>best found</T><T x={212} y={y + 54} anchor="end" fill={DIM}>objective</T>
        <T x={14} y={42} anchor="start">a sure wall only if the relaxed</T><T x={14} y={56} anchor="start">minimum is global</T>
      </svg>
      <Box maw={350} mx="auto"><Text size="sm">The relaxed column was solved by a local method.  The engine says so: “{MINLP_TABLE.sentences.relaxedLocal.text}”</Text></Box>
    </Box>
  );
}

export function EndingsFigure(): JSX.Element {
  const q = integerSearchFacts(), v = mt1Visited(), c = mt1Counts(), e = enumerationAgainstMads(), firstOf = (s: string): string => s.split(/\.\s/)[0]!.replace(/\.$/, "") + ".";
  return (
    <Frame id="endings" mark={<OriginMark of={["engine", "page"]} run={recorded(MINLP_TABLE.cases.optim17)} note="the sentences and the counts are those of recorded runs; the three lattices are drawings" />}
      caption={`Three endings on one invented lattice; the orange point is the same in all.  Filled points were tried, and the blue frame is the part the last sentence speaks for.  In the second, points outside the frame were tried too, and still the sentence is about the frame alone.  In the third the answer stands on the edge of what was tried: the next point is unknown.  `
        + "In all three, each point is solved by a local method, and a point that gives no state is counted as unknown, never as worse."}>
      <Panels min={300}>
        <Lattice id="box" title="The whole box">
          <Text size="sm">“{firstOf(q.all.claim)}”</Text>
          <Text size="sm" c="dimmed">{`Two integers of a column: ${q.all.subproblems} of ${q.combinations} pairs, ${thousands(q.all.simulations)} simulations.  One integer, the stage count: all ${optim06BoxValues()} values.`}</Text>
        </Lattice>
        <Lattice id="neighbors" title="The answer's neighbors">
          <Text size="sm">“{firstOf(q.near.claim)}”</Text>
          <Text size="sm" c="dimmed">{`The walk over the same column: ${q.near.subproblems} of ${q.combinations} pairs, ${q.near.simulations} simulations.`}</Text>
        </Lattice>
        <Lattice id="visited" title="The points visited">
          <Text size="sm">The best of the points visited.</Text>
          <Text size="sm" c="dimmed">{`A relaxed column and its neighbors: ${v.ran} of ${thousands(c.columns)} columns.  A direct search on the lattice ends the same way: on one integer it stopped ${e.percentAbove.toFixed(3)} % above the full list.`}</Text>
        </Lattice>
        <BracketSheet />
      </Panels>
    </Frame>
  );
}
