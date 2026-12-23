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
  The drawn figures of the chapter "Design heuristics" (BACKLOG C1030).

    DesignTreeFigure   the designs of Example 1 as the leaves of a tree, and the ones that
                       the screen of Example 2 passes
    ScreenCostFigure   what every route of Example 2 costs, as lengths of one scale

  The inputs are those of the two examples, handed over by the page; the counts and the
  costs are rulesOfThumbBench.ts.  No rule of the guide is quoted here.
\*---------------------------------------------------------------------------*/

import { COLD, DIM, Frame, HEAT, INK, Key, REJECT, T, wide } from "./figureMarks.js";
import { niceTicks } from "./axisTicks.js";
import { designCount, screenCosts } from "./rulesOfThumbBench.js";

const trim = (v: number, d: number): string => String(Number(v.toFixed(d)));

// ---- 1. the tree ------------------------------------------------------------------------------------------

/** The number of partial designs after each decision, the first entry the empty design. */
export const levelCounts = (options: readonly number[]): number[] => [1, ...options.map((_, j) => designCount(options.slice(0, j + 1)))];
/** PAGE: which leaves the drawing marks as passed: `n` of `N`, spread evenly.  A sketch: the example states how many, not which. */
export const passedLeaves = (N: number, n: number): number[] => Array.from({ length: n }, (_, i) => Math.floor(((i + 0.35) * N) / n));

export function DesignTreeFigure({ options, passed, mark }: { options: readonly number[]; passed: number; mark?: React.ReactNode }): JSX.Element {
  const c = levelCounts(options), m = options.length, N = c[m]!, y0 = 40, h = 300, xs = Array.from({ length: m + 1 }, (_, j) => 18 + j * (330 / m));
  const y = (j: number, i: number): number => y0 + ((i + 0.5) / c[j]!) * h, keep = passedLeaves(N, passed);
  const on = (j: number, i: number): boolean => keep.some((k) => Math.floor(k / (N / c[j]!)) === i);
  const links = (want: boolean): JSX.Element[] => options.flatMap((k, j) => Array.from({ length: c[j + 1]! }, (_, i) => i).filter((i) => on(j + 1, i) === want)
    .map((i) => <line key={`${j}-${i}`} x1={xs[j]} y1={y(j, Math.floor(i / k))} x2={xs[j + 1]} y2={y(j + 1, i)} stroke={want ? HEAT : REJECT} strokeWidth={want ? 1.8 : 0.8} strokeOpacity={want ? 1 : 0.6} />));
  return (
    <Frame id="design-tree" mark={mark} caption={`Every path from the left to a point on the right is one complete design.  The decisions offer ${options.reduce((a, b) => a + b, 0)} options in all, few enough to list on a line, and the tree they open has ${N} ends: each decision multiplies all that stands before it.  `
      + `In orange, the ${passed} designs that the screen of the next section passes to simulation.  A heuristic applied at the left of the tree removes whole branches at once; the ${N - passed} gray ends are what it takes on trust, the best design perhaps among them.  The number of ends is to count; which ${passed} are orange is a sketch.`}>
      <svg viewBox={`0 0 400 ${y0 + h + 26}`} style={wide(620)} role="img" aria-label={`Tree of designs: ${c.slice(1).join(", ")} partial designs after each decision, ${passed} of the last ${N} marked`}>
        {options.map((k, j) => <g key={j}><T x={(xs[j]! + xs[j + 1]!) / 2} y={13} fill={DIM}>{`decision ${j + 1}`}</T><T x={(xs[j]! + xs[j + 1]!) / 2} y={27} bold>{`\u00d7 ${k}`}</T></g>)}
        {links(false)}{links(true)}
        {c.map((n, j) => Array.from({ length: n }, (_, i) => <circle key={`${j}-${i}`} cx={xs[j]} cy={y(j, i)} r={j === m ? (on(j, i) ? 3.4 : 1.6) : 3} fill={on(j, i) ? HEAT : REJECT} {...(j === m ? { "data-leaf": on(j, i) ? "passed" : "left" } : {})} />))}
        {c.map((n, j) => <T key={j} x={xs[j]!} y={y0 + h + 18} bold>{n}</T>)}
      </svg>
    </Frame>
  );
}

// ---- 2. the cost ---------------------------------------------------------------------------------------------

export interface CostRow { id: string; name: string; why: string; screen: number; simulate: number }
/** PAGE: the three routes of the screening example: all simulated; screened at the stated cost; screened at the cost where the two totals are equal. */
export function costRows(N: number, n: number, c: number, s: number): CostRow[] {
  const k = screenCosts(N, n, c, s), even = k.breakEven * c;
  return [
    { id: "all", name: "simulate all", why: `${N} runs`, screen: 0, simulate: k.full },
    { id: "screened", name: "screen first", why: `${N} readings at ${trim(s, 2)}, ${n} runs`, screen: N * s, simulate: n * c },
    { id: "even", name: "screen first, dearer", why: `${N} readings at ${trim(even, 2)}, ${n} runs`, screen: N * even, simulate: n * c },
  ];
}
export const COST_X = { left: 12, right: 372 } as const;
export function ScreenCostFigure({ N, n, c, s, mark }: { N: number; n: number; c: number; s: number; mark?: React.ReactNode }): JSX.Element {
  const rows = costRows(N, n, c, s), top = rows[0]!.simulate, X = (v: number): number => COST_X.left + (v / top) * (COST_X.right - COST_X.left), H = 156, even = rows[2]!, ticks = niceTicks(0, top, 5);
  return (
    <Frame id="screen-cost" mark={mark} caption={`The same ${N} designs by three routes, lengths to scale in cost units.  Of the ${trim(rows[1]!.screen + rows[1]!.simulate, 1)} units that the screened route costs, ${trim(rows[1]!.simulate, 1)} are its ${n} simulations: the reading itself is the small part.  `
      + `For the two routes to cost the same, reading one design would have to cost ${trim(even.screen / N, 2)} units against the ${trim(c, 2)} of a simulation, ${trim(even.screen / N / s, 0)} times the cost of the example.  The length between the first two bars is what the screen saves; what it risks, the best design among the ones set aside, stays outside this drawing.`}>
      <svg viewBox={`0 0 400 ${H + 36}`} style={wide(620)} role="img" aria-label={rows.map((r) => `${r.name}: ${trim(r.screen, 1)} for reading and ${trim(r.simulate, 1)} for simulation`).join("; ")}>
        {ticks.map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={6} y2={H} stroke={DIM} strokeOpacity={0.22} /><line x1={X(v)} x2={X(v)} y1={H} y2={H + 4} stroke={INK} /><T x={X(v)} y={H + 16}>{v}</T></g>)}
        {rows.map((r, i) => { const y = 24 + i * 46; return (
          <g key={r.id} data-cost={r.id}>
            <T x={COST_X.left + 3} y={y - 5} anchor="start"><tspan fontWeight={700}>{r.name}</tspan>{`: ${r.why}`}</T>
            {r.screen > 0 && <rect x={X(0)} y={y} width={X(r.screen) - X(0)} height={19} fill={HEAT} data-part="screen" data-units={r.screen} />}
            <rect x={X(r.screen)} y={y} width={X(r.screen + r.simulate) - X(r.screen)} height={19} fill={COLD} data-part="simulate" data-units={r.simulate} />
            {r.id === "screened" ? <T x={X(r.screen + r.simulate) + 6} y={y + 14} anchor="start" bold>{trim(r.screen + r.simulate, 1)}</T>
              : <T x={X(r.screen + r.simulate) - 6} y={y + 14} anchor="end" bold fill="var(--mantine-color-white)">{trim(r.screen + r.simulate, 1)}</T>}
          </g>); })}
        <line x1={COST_X.left} x2={COST_X.right} y1={H} y2={H} stroke={INK} /><T x={COST_X.right} y={H + 31} anchor="end" fill={DIM}>cost units</T>
      </svg>
      <Key items={[{ color: HEAT, name: "applying the rule to every design" }, { color: COLD, name: "simulating" }]} />
    </Frame>
  );
}
