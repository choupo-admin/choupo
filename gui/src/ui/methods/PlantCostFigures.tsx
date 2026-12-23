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
  The drawn figures of the chapter "Capital cost of a plant" (BACKLOG C1030).

    ChainFigure    from the machines at the maker's gate to the money the project needs,
                   as steps that start where the last one ended
    ModuleFigure   each item's share of the purchased cost beside its share of the
                   bare-module cost: the two rankings of one list

  The sums and the fixed capital are those of the chapter (bareModule, and the
  engine's working-capital fraction); `chain` only orders them.
\*---------------------------------------------------------------------------*/

import { niceTicks } from "./axisTicks.js";
import { COLD, DIM, FLOW, Frame, HEAT, INK, LOSS, PAPER, REJECT, T, WORK, wide } from "./figureMarks.js";

const f2 = (v: number): string => v.toFixed(2), f1 = (v: number): string => v.toFixed(1);

// ---- 1. the chain ------------------------------------------------------------------------------------------

export interface ChainIn { sumCp: number; sumCbm0: number; sumCbm: number; a: number; b: number; wc: number }
export interface ChainStep { id: string; name: string; why: string; from: number; to: number; total: boolean }
/** PAGE: the terms of F = a sum C_BM + b sum C_BM,0 and the working capital, laid end to end (one unit of money throughout). */
export function chain(c: ChainIn): ChainStep[] {
  const fci = c.a * c.sumCbm + c.b * c.sumCbm0, fee = (c.a - 1) * c.sumCbm, tci = fci * (1 + c.wc);
  return [
    { id: "purchased", name: "machines, bought", why: "at the maker's gate", from: 0, to: c.sumCp, total: false },
    { id: "installed", name: "put in place", why: "pipes, steel, labor", from: c.sumCp, to: c.sumCbm0, total: false },
    { id: "service", name: "for this service", why: "material, pressure", from: c.sumCbm0, to: c.sumCbm, total: false },
    { id: "fee", name: "contingency, fee", why: "what is not known yet", from: c.sumCbm, to: c.sumCbm + fee, total: false },
    { id: "site", name: "site", why: "land made ready, services", from: c.sumCbm + fee, to: fci, total: false },
    { id: "fixed", name: "fixed capital", why: "", from: 0, to: fci, total: true },
    { id: "working", name: "working capital", why: "stocks and bills", from: fci, to: tci, total: false },
    { id: "all", name: "total to raise", why: "", from: 0, to: tci, total: true },
  ];
}
const HUE: Record<string, string> = { purchased: COLD, installed: FLOW, service: HEAT, fee: WORK, site: REJECT, fixed: INK, working: LOSS, all: INK };

export function ChainFigure({ c, mark }: { c: ChainIn; mark?: React.ReactNode }): JSX.Element {
  const s = chain(c), top = s[s.length - 1]!.to, x0 = 138, x1 = 348, X = (v: number): number => x0 + (v / top) * (x1 - x0), rowH = 32, H = 10 + rowH * s.length, ticks = niceTicks(0, top, 4), times = s[5]!.to / c.sumCp;
  return (
    <Frame id="cost-chain" mark={mark} caption={`From the price of the machines to the money the project needs, in million EUR, each step starting where the last one ended.  The first bar is all that the makers of the equipment are paid; the fixed capital is ${f1(times)} times that.  `
      + "The green step is what it takes to connect the same machines in carbon steel at low pressure; the orange one is the price of the service, alloy and thick walls, and it is a property of the process and not of the site.  "
      + "The step that is largest is the one worth a better estimate, and here it is not the price of the machines.  To scale; the site factor and the fee move with the controls."}>
      <svg viewBox={`0 0 400 ${H + 40}`} style={wide(640)} role="img" aria-label={`Chain of the capital cost: purchased ${f2(c.sumCp)}, fixed capital ${f2(s[5]!.to)}, total ${f2(top)} million EUR`}>
        {s.map((q, i) => {
          const y = 8 + i * rowH, a = X(q.from), b = X(q.to), d = q.to - q.from;
          return (
            <g key={q.id} data-chain={q.id} data-from={q.from} data-to={q.to}>
              <T x={x0 - 8} y={y + (q.why ? 10 : 15)} anchor="end" bold>{q.name}</T>{q.why && <T x={x0 - 8} y={y + 22} anchor="end" size={10} fill={DIM}>{q.why}</T>}
              <rect x={a} y={y} width={Math.max(1, b - a)} height={21} fill={HUE[q.id]} opacity={q.total ? 0.75 : 0.95} />
              <T x={b + 6} y={y + 15} anchor="start" size={12} bold>{`${q.total ? "" : "+"}${f2(d)}`}</T>
              {i < s.length - 1 && !s[i + 1]!.total && <line x1={b} x2={b} y1={y + 21} y2={y + rowH} stroke={INK} strokeDasharray="3 2" />}
            </g>
          );
        })}
        <line x1={x0} x2={x0} y1={4} y2={H} stroke={INK} /><line x1={x0} x2={x1} y1={H} y2={H} stroke={INK} />
        {ticks.map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={H} y2={H + 4} stroke={INK} /><T x={X(v)} y={H + 16}>{v}</T></g>)}
        <T x={x1} y={H + 32} anchor="end" fill={DIM}>million EUR</T>
      </svg>
    </Frame>
  );
}

// ---- 2. the two rankings --------------------------------------------------------------------------------------

export interface ModuleItem { unit: string; cp: number; cbm: number }
export interface ShareRow { unit: string; cp: number; f: number; a0: number; a1: number; b0: number; b1: number }
/** PAGE: every item as its share of the purchased cost (a0 to a1) and of the bare-module cost (b0 to b1), dearest in place first. */
export function shareRows(items: readonly ModuleItem[]): ShareRow[] {
  const list = [...items].sort((p, q) => q.cbm - p.cbm), A = list.reduce((s, q) => s + q.cp, 0), B = list.reduce((s, q) => s + q.cbm, 0); let a = 0, b = 0;
  return list.map((q) => { const r = { unit: q.unit, cp: q.cp, f: q.cbm / q.cp, a0: a, a1: a + q.cp / A, b0: b, b1: b + q.cbm / B }; a = r.a1; b = r.b1; return r; });
}
export function ModuleFigure({ items }: { items: readonly ModuleItem[] }): JSX.Element {
  const rows = shareRows(items), hue = [HEAT, COLD, WORK, FLOW, REJECT, LOSS], y0 = 34, h = 236, Y = (s: number): number => y0 + s * h, xa = 112, xb = 246, w = 42;
  const total = items.reduce((s, q) => s + q.cbm, 0), bought = items.reduce((s, q) => s + q.cp, 0), pc = (v: number): string => `${(100 * v).toFixed(0)} %`;
  const first = rows[0]!, dear = [...rows].sort((p, q) => q.cp - p.cp)[0]!;
  const tag = (q: ShareRow, a: number, b: number, x: number, anchor: "start" | "end"): JSX.Element | null => (b - a) * h < 13 ? null : <T x={x} y={Y((a + b) / 2) + 4} anchor={anchor} bold>{`${q.unit} ${pc(b - a)}`}</T>;
  return (
    <Frame id="module-shares" caption={`The same list ranked twice: left, each item's share of what the makers are paid; right, its share of what the list costs in place.  ${first.unit === dear.unit ? `${dear.unit} leads both` : `${dear.unit} takes ${pc(dear.a1 - dear.a0)} of the purchases, and ${first.unit}, ${pc(first.a1 - first.a0)} of them, comes first on the right`}.  `
      + "A band that widens belongs to an item whose factor is above the mean of the list, which here is the work of the design pressure and of the alloy; one that narrows has a factor below it.  One multiplier for the whole list would draw every band level, and would send the effort of a better quotation to the wrong item.  Heights to scale."}>
      <svg viewBox={`0 0 400 ${y0 + h + 26 + 15 * Math.ceil(rows.length / 2)}`} style={wide(620)} role="img" aria-label={`Shares of ${rows.length} items in the purchased and in the bare-module cost: ${rows.map((q) => `${q.unit} ${pc(q.a1 - q.a0)} and ${pc(q.b1 - q.b0)}`).join(", ")}`}>
        <T x={xa + w / 2} y={13} bold>bought</T><T x={xa + w / 2} y={27} fill={DIM}>{`${f2(bought)} million EUR`}</T><T x={xb + w / 2} y={13} bold>in place</T><T x={xb + w / 2} y={27} fill={DIM}>{`${f2(total)} million EUR`}</T>
        {rows.map((q, i) => { const c = hue[i % hue.length]!; return (
          <g key={q.unit} data-item={q.unit} data-bought={q.a1 - q.a0} data-placed={q.b1 - q.b0}>
            <path d={`M${xa + w},${Y(q.a0)} L${xb},${Y(q.b0)} L${xb},${Y(q.b1)} L${xa + w},${Y(q.a1)} Z`} fill={c} opacity={0.3} />
            <rect x={xa} y={Y(q.a0)} width={w} height={(q.a1 - q.a0) * h} fill={c} stroke={PAPER} strokeWidth={0.5} /><rect x={xb} y={Y(q.b0)} width={w} height={(q.b1 - q.b0) * h} fill={c} stroke={PAPER} strokeWidth={0.5} />
            {tag(q, q.a0, q.a1, xa - 6, "end")}{tag(q, q.b0, q.b1, xb + w + 6, "start")}
          </g>); })}
        {rows.map((q, i) => <T key={q.unit} x={i % 2 === 0 ? 10 : 206} y={y0 + h + 24 + 15 * Math.floor(i / 2)} anchor="start"><tspan fontWeight={700}>{q.unit}</tspan>{`: ${q.cp < 0.01 ? q.cp.toFixed(4) : f2(q.cp)} \u00d7 ${f1(q.f)}`}</T>)}
      </svg>
    </Frame>
  );
}
