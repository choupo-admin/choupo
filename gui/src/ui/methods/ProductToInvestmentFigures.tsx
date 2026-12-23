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
  The drawn figures of the chapter "From product to investment" (BACKLOG C1030).

    MassMoneyFigure   one boundary drawn twice: what crosses it in kilograms and what
                      crosses it in euros
    LevelsFigure      the year's money at each level of the hierarchy, on one scale, and
                      the end of that scale enlarged

  EVERY NUMBER is a return of productToInvestmentFacts.ts, printed with the
  formatters of the page's tables.
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";

import { niceTicks } from "./axisTicks.js";
import { Band, COLD, DIM, FLOW, Frame, HEAT, INK, Key, LOSS, PAPER, Panels, REJECT, T, Thin, WORK, wide } from "./figureMarks.js";
import { levels, potentialFromParts, pricedYield, thresholdYield, type Plant } from "./productToInvestmentFacts.js";

const sig = (n: number) => (v: number): string => (Number.isFinite(v) ? String(Number(v.toPrecision(n))).replace("-", "\u2212") : "\u2014");
const g3 = sig(3), M = 1e-6;

// ---- 1. mass and money across one boundary ------------------------------------------------------------------

export const BAND = 70;                                            // drawing units of the feed, and of the larger of the two bills
function Plantbox({ y, h }: { y: number; h: number }): JSX.Element {
  return <g><rect x={126} y={y} width={76} height={h} rx={6} fill={PAPER} stroke={INK} strokeWidth={1.6} /><T x={164} y={y + h / 2 + 4} size={12} bold>plant</T></g>;
}

export function MassMoneyFigure({ p }: { p: Plant }): JSX.Element {
  const k = BAND / p.feedKgS, a = p.productKgS * k, b = p.otherKgS * k, top = 46, m = BAND / Math.max(p.revenue, p.rawMaterials), r = p.revenue * m, c = p.rawMaterials * m, gap = potentialFromParts(p);
  return (
    <Frame id="mass-money" caption={`The same boundary in two currencies.  In kilograms nothing is lost: the feed is as wide as the two streams that leave.  In euros it is another drawing, because only the thin stream has a price: of each kilogram bought, ${g3(pricedYield(p))} kg is sold, `
      + `and at these two prices ${g3(thresholdYield(p))} kg would have to be sold to pay for it.  The difference of the two money bands is the economic potential, ${gap < 0 ? "and here it is a loss that no better reactor or exchanger can repair, since those only add to what is paid" : "and everything decided later is paid out of it"}.  `
      + "What could move it are the first decisions: a price for the second stream, or sending it back to the reactor.  Widths to scale, kilograms and euros each on its own."}>
      <Panels min={270}>
        <Box><Text size="sm" fw={700} ta="center">In kilograms per second</Text>
          <svg viewBox="0 0 330 160" style={wide(440)} role="img" data-currency="kg" aria-label={`Feed ${g3(p.feedKgS)} kg/s, priced product ${g3(p.productKgS)} kg/s, stream without price ${g3(p.otherKgS)} kg/s`}>
            <Band id="feed" pts={[[6, top + BAND / 2], [130, top + BAND / 2]]} w={BAND} color={COLD} />
            <Band id="product" pts={[[198, top + a / 2], [290, top + a / 2]]} w={a} color={FLOW} head /><Band id="other" pts={[[198, top + a + b / 2], [290, top + a + b / 2]]} w={b} color={REJECT} opacity={0.7} />
            <Plantbox y={top - 12} h={BAND + 24} />
            <T x={62} y={top + BAND / 2 + 4} size={12} bold fill={PAPER}>{`feed ${g3(p.feedKgS)}`}</T><T x={212} y={top - 9} anchor="start" size={12} bold fill={FLOW}>{`sold ${g3(p.productKgS)}`}</T>
            <T x={244} y={top + a + b / 2 + 4} size={12} bold>{`no price ${g3(p.otherKgS)}`}</T>
          </svg></Box>
        <Box><Text size="sm" fw={700} ta="center">In million EUR per year</Text>
          <svg viewBox="0 0 330 160" style={wide(440)} role="img" data-currency="eur" aria-label={`Paid for raw materials ${g3(p.rawMaterials * M)}, received ${g3(p.revenue * M)} million EUR per year`}>
            <Band id="revenue" pts={[[290, top + r / 2], [198, top + r / 2]]} w={r} color={FLOW} head /><Band id="raw" pts={[[130, top + c / 2], [6, top + c / 2]]} w={c} color={LOSS} />
            <Plantbox y={top - 12} h={BAND + 24} />
            <T x={62} y={top + c / 2 - 5} size={12} bold fill={PAPER}>paid for feed</T><T x={62} y={top + c / 2 + 11} size={12} bold fill={PAPER}>{g3(p.rawMaterials * M)}</T><Thin from={[40, top + c / 2 + 22]} to={[16, top + c / 2 + 22]} color={PAPER} width={1.8} />
            <T x={212} y={top - 9} anchor="start" size={12} bold fill={FLOW}>{`received ${g3(p.revenue * M)}`}</T>
            <Thin from={[222, top + r + 2]} to={[222, top + c]} both color={gap < 0 ? LOSS : FLOW} /><T x={230} y={top + (r + c) / 2 + 1} anchor="start" size={12} bold fill={gap < 0 ? LOSS : FLOW}>potential</T><T x={230} y={top + (r + c) / 2 + 16} anchor="start" size={12} bold fill={gap < 0 ? LOSS : FLOW}>{g3(p.potential * M)}</T>
          </svg></Box>
      </Panels>
    </Frame>
  );
}

// ---- 2. the money of each level ---------------------------------------------------------------------------------

export function LevelsFigure({ p }: { p: Plant }): JSX.Element {
  const l = levels(p), big = l[0]!, small = l.slice(1), x0 = 92, x1 = 356, X = (v: number): number => x0 + (v / big.perYear) * (x1 - x0), zTop = Math.max(...small.map((q) => q.perYear)) * 1.15, Z = (v: number): number => x0 + (v / zTop) * (x1 - x0), zoom = big.perYear / zTop;
  const hue: Record<string, string> = { raw: LOSS, utilities: HEAT, capital: WORK }, short: Record<string, string> = { raw: "raw materials", utilities: "utilities", capital: "fixed capital" };
  const t1 = niceTicks(0, big.perYear * M, 5), t2 = niceTicks(0, zTop * M, 4);
  return (
    <Frame id="money-levels" caption={"One year of the plant's money at each level of the hierarchy, on one scale.  The first decision fixes the whole of the first bar; the utilities, and the fixed capital divided by the years of the project, are there too and are thinner than the line that marks the origin.  "
      + `The lower scale enlarges that line ${g3(zoom)} times.  Both of the lower bars together are ${g3((100 * small.reduce((s, q) => s + q.perYear, 0)) / big.perYear)} % of the raw-material bill, so a careful estimate of the exchangers cannot repair a careless choice of the feed.  In a plant with cheap materials and dear machines the order can change; the drawing is made to be repeated for each plant.`}>
      <svg viewBox="0 0 400 232" style={wide(640)} role="img" aria-label={`Annual money: ${l.map((q) => `${q.label} ${g3(q.perYear * M)}`).join(", ")} million EUR`}>
        {l.map((q, i) => <g key={q.id} data-level={q.id}><T x={x0 - 8} y={24 + i * 22} anchor="end" bold>{short[q.id] ?? q.label}</T><rect x={x0} y={11 + i * 22} width={Math.max(0.4, X(q.perYear) - x0)} height={18} fill={hue[q.id]} />
          {i === 0 && <T x={(x0 + x1) / 2} y={24} size={12} bold fill={PAPER}>{g3(q.perYear * M)}</T>}</g>)}
        <line x1={x0} x2={x0} y1={6} y2={80} stroke={INK} /><line x1={x0} x2={x1} y1={80} y2={80} stroke={INK} />
        {t1.map((v) => <g key={v}><line x1={X(v / M)} x2={X(v / M)} y1={80} y2={84} stroke={INK} /><T x={X(v / M)} y={96}>{v}</T></g>)}
        <path d={`M${x0},100 L${x0},124 M${x0 + 1.4},100 L${x1},124`} stroke={DIM} strokeDasharray="3 3" fill="none" /><T x={x0 + 6} y={121} anchor="start" fill={DIM}>{`enlarged ${g3(zoom)} times`}</T>
        {small.map((q, i) => <g key={q.id} data-zoom={q.id}><T x={x0 - 8} y={144 + i * 24} anchor="end" bold>{short[q.id] ?? q.label}</T><rect x={x0} y={130 + i * 24} width={Z(q.perYear) - x0} height={20} fill={hue[q.id]} />
          <T x={Z(q.perYear) + 6} y={144 + i * 24} anchor="start" size={12} bold>{g3(q.perYear * M)}</T></g>)}
        <line x1={x0} x2={x0} y1={126} y2={182} stroke={INK} /><line x1={x0} x2={x1} y1={182} y2={182} stroke={INK} />
        {t2.map((v) => <g key={v}><line x1={Z(v / M)} x2={Z(v / M)} y1={182} y2={186} stroke={INK} /><T x={Z(v / M)} y={198}>{v}</T></g>)}
        <T x={x1} y={216} anchor="end" fill={DIM}>million EUR per year</T>
      </svg>
      <Key items={[{ color: LOSS, name: "raw materials" }, { color: HEAT, name: "utilities" }, { color: WORK, name: "fixed capital over the life of the project" }]} />
    </Frame>
  );
}
