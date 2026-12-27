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
  FeedColumnCard -- Example 7 of the chapter `equilibrium-or-rate-based`
  (BACKLOG C677): one packed column with a feed and two products beside the same
  column on equilibrium stages, its two figures, the control over the recorded
  reflux ratios, the count of transfer units by hand, and a worked problem.
  Plain SVG on the shared marks; every length that stands for a quantity comes
  from feedColumnFacts.ts.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Button, Group, Stack, Table, Text, Title } from "@mantine/core";

import {
  HIGHEST, ONDA, QUADRATURE, REFLUXES, SHIPPED, SIMPSON, STEP, at, f, hetpByHand, stageDots, type BedRow, type RefluxRun, type SectionName,
} from "./feedColumnFacts.js";
import { hetpOverHog } from "../../case/equilibriumOrRateBased.js";
import { Axes, COLD, DIM, Frame, HEAT, INK, Key, PAPER, Panels, T, wide, type Pt } from "./figureMarks.js";
import { OriginMark } from "./origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;
const CASE = "steady/distillation/ratebased07_feed_products_benzene_toluene";
const scale = (d0: number, d1: number, r0: number, r1: number) => (v: number): number => r0 + ((r1 - r0) * (v - d0)) / (d1 - d0);
const path = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");

// ---- the column: lines from the bed, dots from the stages ------------------------------------------

export function FeedColumnFigure({ r }: { r: RefluxRun }): JSX.Element {
  const total = r.packed.rectifying.height + r.packed.stripping.height, feed = r.packed.rectifying.height;
  const X = scale(0, 1, 34, 262), Y = scale(0, total, 34, 344), dots = stageDots(r), slices = dots.filter((d) => d.section !== "reboiler");
  const lines = (["rectifying", "stripping"] as const).map((s) => r.packed.bed[s]);
  const draw = (k: 1 | 2, color: string): JSX.Element[] => lines.map((b: readonly BedRow[], i) => <path key={`${k}${i}`} data-bed={k === 1 ? "vapor" : "liquid"} d={path(b.map((q): Pt => [X(q[k]), Y(q[0])]))} fill="none" stroke={color} strokeWidth={2.4} />);
  return (
    <Frame id="feed-column" caption={`The column at a reflux ratio of ${r.R}, with its top at the top.  Lines: the packed bed, computed from the transfer between the two streams.  Dots: the same separation on equilibrium stages, each drawn on its share of the packed height.  Filled dots are the vapor that leaves a stage, open dots the liquid.  The strip at the right shows the slices, and the lowest filled dot is the vapor from the reboiler.`}>
      <svg viewBox="0 0 372 384" style={wide(560)} role="img" aria-label={`Benzene in the vapor and in the liquid along a packed column at reflux ratio ${r.R}, from a rate-based bed and from ${r.stages.above + r.stages.below} equilibrium stages with a reboiler`} data-reflux={r.R}>
        {[0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={34} y2={344} stroke={DIM} strokeOpacity={0.22} /><T x={X(v)} y={360}>{String(v)}</T></g>)}
        {[0, 1, 2, 3, 4, 5].map((v) => <g key={v}><line x1={30} x2={34} y1={Y(v)} y2={Y(v)} stroke={INK} /><T x={27} y={Y(v) + 4} anchor="end">{v}</T></g>)}
        <line x1={34} x2={34} y1={34} y2={344} stroke={INK} /><line x1={34} x2={262} y1={344} y2={344} stroke={INK} />
        <T x={10} y={18} anchor="start" fill={DIM}>depth below the top, m</T><T x={262} y={377} anchor="end" fill={DIM}>mole fraction of benzene</T>
        <line x1={34} x2={262} y1={Y(feed)} y2={Y(feed)} stroke={INK} strokeDasharray="5 4" /><T x={40} y={Y(feed) - 6} anchor="start">feed enters here</T>
        {draw(1, HEAT)}{draw(2, COLD)}
        {dots.map((d) => <circle key={`y${d.n}`} data-stage-y={d.y} cx={X(d.y)} cy={Y(d.top)} r={4.2} fill={HEAT} stroke={PAPER} />)}
        {slices.map((d) => <circle key={`x${d.n}`} data-stage-x={d.x} cx={X(d.x)} cy={Y(d.bottom)} r={4} fill={PAPER} stroke={COLD} strokeWidth={2} />)}
        {slices.map((d) => <rect key={d.n} data-slice={d.section} x={276} y={Y(d.top)} width={24} height={Y(d.bottom) - Y(d.top)} fill={DIM} fillOpacity={d.n % 2 ? 0.45 : 0.18} stroke={PAPER} />)}
        <T x={305} y={Y(feed / 2)} anchor="start">{r.stages.above} stages</T><T x={305} y={Y(feed / 2) + 14} anchor="start">of {f(feed / r.stages.above, 2)} m</T>
        <T x={305} y={Y((feed + total) / 2)} anchor="start">{r.stages.below} stages</T><T x={305} y={Y((feed + total) / 2) + 14} anchor="start">of {f((total - feed) / r.stages.below, 2)} m</T>
      </svg>
      <Key items={[{ color: HEAT, name: "vapor" }, { color: COLD, name: "liquid" }]} />
    </Frame>
  );
}

// ---- the two heights against the reflux ----------------------------------------------------------------

export function TwoHeightsFigure({ r }: { r: RefluxRun }): JSX.Element {
  const X = scale(1, 4.2, 46, 292), Y = scale(0.25, 0.5, 236, 30);
  const curve = (s: SectionName, k: "H" | "HETP"): Pt[] => REFLUXES.map((R): Pt => [X(R), Y(at(R).packed[s][k])]);
  const panel = (k: "H" | "HETP", title: string): JSX.Element => {
    const ends = (["rectifying", "stripping"] as const).map((s) => ({ s, color: s === "rectifying" ? HEAT : COLD, p: curve(s, k) }));
    return (
      <svg viewBox="0 0 300 274" style={wide(420)} role="img" aria-label={`${title} against the reflux ratio, above and below the feed`} data-panel={k}>
        <Axes x0={46} x1={292} y0={236} y1={30} X={X} Y={Y} xt={[1, 2, 3, 4]} yt={[0.25, 0.3, 0.35, 0.4, 0.45, 0.5]} xname="reflux ratio" yname={title} />
        <line x1={X(r.R)} x2={X(r.R)} y1={30} y2={236} stroke={INK} strokeDasharray="4 4" />
        {ends.map((e) => <g key={e.s}><path d={path(e.p)} fill="none" stroke={e.color} strokeWidth={2.3} />{e.p.map(([x, y], i) => <circle key={i} data-height={at(REFLUXES[i]!).packed[e.s][k]} cx={x} cy={y} r={REFLUXES[i] === r.R ? 5 : 3.4} fill={e.color} stroke={PAPER} />)}</g>)}
      </svg>
    );
  };
  return (
    <Frame id="two-heights" caption="First plot: the height of a transfer unit.  Second plot: the height of a stage.  The dashed line marks the reflux ratio of the control.  The scales are the same, and they do not start at zero.">
      <Panels>{panel("H", "height of a transfer unit, m")}{panel("HETP", "height of a stage (HETP), m")}</Panels>
      <Key items={[{ color: HEAT, name: "above the feed" }, { color: COLD, name: "below the feed" }]} />
    </Frame>
  );
}

// ---- the card ------------------------------------------------------------------------------------------

function Grid({ id, head, rows, mark }: { id: string; head: readonly string[]; rows: readonly (readonly string[])[]; mark?: string }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={id} style={{ width: "auto" }}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r) => <Table.Tr key={r[0]} data-row={r[0]} style={r[0] === mark ? { fontWeight: 700, background: "var(--mantine-color-default-hover)" } : undefined}>{r.map((c, i) => <Table.Td key={head[i]} style={c.includes(" / ") ? { whiteSpace: "nowrap" } : undefined}>{c}</Table.Td>)}</Table.Tr>)}</Table.Tbody>
      </Table>
    </Box>
  );
}

const both = (a: number, b: number, d = 3): string => `${f(a, d)} / ${f(b, d)}`;

export function FeedColumnCard(): JSX.Element {
  const [R, setR] = useState(2), r = at(R), a = r.packed.rectifying, b = r.packed.stripping, s = SHIPPED.packed.rectifying, u = SHIPPED.packed.stripping, h = HIGHEST.packed;
  const q = QUADRATURE, odd = q.filter((_, i) => i % 2 === 1), even = q.filter((_, i) => i % 2 === 0 && i > 0 && i < q.length - 1);
  return (
    <Box p="xs" data-example={7} style={CARD}>
      <Title order={5}>Example 7. One separation, by stages and by transfer units</Title>
      <Stack gap={8} mt={4}>
        <Group gap={6} wrap="wrap">
          <OriginMark of="engine" note={`recorded runs, and the control chooses one: ${CASE} at five reflux ratios, and the same feed on equilibrium stages with energy balances`} />
          <OriginMark of="page" arithmetic="place of each stage on the packed height; count of transfer units by Simpson's rule; HETP = H_OG ln λ/(λ − 1)" />
        </Group>
        <Text size="sm">
          20 kmol/h of equal parts of benzene and toluene, liquid at its boiling point, enter a column of 0.6 m at 1 atm, halfway down 5 m of 25 mm metal rings. Half of the feed leaves at the top. The packed height is declared and the purities are results.
        </Text>
        <Box role="group" aria-label="reflux ratio">
          <Text size="xs" c="dimmed" mb={4}>reflux ratio</Text>
          <Group gap={5}>{REFLUXES.map((v) => <Button key={v} size="compact-xs" variant={v === R ? "filled" : "default"} aria-pressed={v === R} onClick={() => setR(v)}>{v}</Button>)}</Group>
        </Box>
        <FeedColumnFigure r={r} />
        <Text size="sm" data-feed-column="">
          Reflux ratio {R}: the packed bed gives {f(100 * r.packed.xD, 2)} % of benzene in the distillate, and {r.stages.above + r.stages.below} stages with a reboiler give {f(100 * r.stages.xD, 2)} %. The reboiler takes {f(r.packed.reboiler, 0)} kW. Above the feed λ averages {f(a.lambda, 2)}, and a stage takes {f(a.HETP)} m where a transfer unit takes {f(a.H)} m. Below it λ averages {f(b.lambda, 2)}, with {f(b.HETP)} m for a stage and {f(b.H)} m for a transfer unit.
        </Text>
        <TwoHeightsFigure r={r} />
        <Grid id="reflux" mark={String(R)} head={["reflux ratio", "distillate of the bed, % benzene", "distillate of the stages, %", "λ", "transfer units", "one transfer unit, m", "one stage (HETP), m"]}
          rows={REFLUXES.map((v) => { const p = at(v).packed, c = p.rectifying, d = p.stripping; return [String(v), f(100 * p.xD, 2), f(100 * at(v).stages.xD, 2), both(c.lambda, d.lambda, 2), both(c.N, d.N, 2), both(c.H, d.H), both(c.HETP, d.HETP)]; })} />
        <Text size="sm">
          In the last four columns the first number belongs to the section above the feed and the second to the one below. Read the last two columns down. With more reflux the two heights of a transfer unit change places. At a reflux ratio of {HIGHEST.R} they are {f(h.rectifying.H)} and {f(h.stripping.H)} m. The two heights of a stage never meet: {f(h.rectifying.HETP)} m above and {f(h.stripping.HETP)} m below. There the slope alone makes the difference.
        </Text>
        <Text size="sm">
          The transfer units above the feed, counted by hand at a reflux ratio of 2. Seven rows with equal steps in the vapor are read from the bed. The relative volatility α is that of the run at the interface, and y* = αx/[1 + (α − 1)x] is the vapor in equilibrium with the liquid.
        </Text>
        <Grid id="quadrature" head={["y, vapor", "x, liquid", "α", "y*", "1/(y* − y)"]} rows={q.map((w) => [f(w.y, 4), f(w.x, 4), f(w.alpha, 3), f(w.yStar, 4), f(w.inverse, 2)])} />
        <Text size="sm" data-example-arithmetic="">
          The step is ({f(q[q.length - 1]!.y, 4)} − {f(q[0]!.y, 4)})/6 = {f(STEP, 5)}. Simpson&rsquo;s rule gives N<sub>OG</sub> = ({f(STEP, 5)}/3) × [{f(q[0]!.inverse, 2)} + 4 × ({odd.map((w) => f(w.inverse, 2)).join(" + ")}) + 2 × ({even.map((w) => f(w.inverse, 2)).join(" + ")}) + {f(q[q.length - 1]!.inverse, 2)}] = {f(SIMPSON, 2)}. The run sums its 50 segments and prints {f(s.N, 2)}. The last row is by far the largest: near the pure product the driving force is small, and the bed works slowly there.
        </Text>
        <Text size="sm">
          The height of a transfer unit is then {f(s.height, 1)}/{f(s.N, 2)} = {f(s.H)} m. With λ = {f(s.lambda)} the height of a stage is {f(s.H)} × ln {f(s.lambda)}/({f(s.lambda)} − 1) = {f(s.H)} × {f(hetpOverHog(s.lambda))} = {f(hetpByHand(s))} m. The run steps the stages on the curved line and finds {f(s.HETP)} m. Below the feed the same product is {f(u.H)} × {f(hetpOverHog(u.lambda))} = {f(hetpByHand(u))} m, and the run finds {f(u.HETP)} m.
        </Text>
        <Text size="sm">
          What is not known. With the law of Onda for the same rings, in place of that of Billet and Schultes, the bed gives {f(100 * ONDA.xD, 2)} % and a stage takes {f(ONDA.rectifying.HETP)} m above the feed and {f(ONDA.stripping.HETP)} m below. No measured packed column with these products stands beside the two laws here, so the page does not say which is nearer.
        </Text>
      </Stack>
    </Box>
  );
}

// ---- a problem --------------------------------------------------------------------------------------------

export function FeedColumnProblem(): JSX.Element {
  const p = HIGHEST.packed, a = p.rectifying, b = p.stripping, Ha = a.height / a.N, Hb = b.height / b.N, ha = Ha * hetpOverHog(a.lambda), hb = Hb * hetpOverHog(b.lambda);
  return (
    <Box p="xs" style={CARD} data-problem="feed-column">
      <Title order={5}>A problem with its solution</Title>
      <OriginMark of="engine" note={`the recorded column at a reflux ratio of ${HIGHEST.R}`} /><OriginMark of="page" arithmetic="heights from the counts, stages from the heights" />
      <Text size="sm" mt={6}>
        At a reflux ratio of {HIGHEST.R} the packed column of Example 7 has {f(a.N, 2)} transfer units above the feed, with λ = {f(a.lambda, 2)}, and {f(b.N, 2)} below it, with λ = {f(b.lambda, 2)}. Each section is {f(a.height, 1)} m high. Find the height of a transfer unit and the height of a stage in each section. How many stages is the bed worth? What error would come from taking the height of a transfer unit for that of a stage?
      </Text>
      <details><summary style={{ cursor: "pointer" }}><Text span size="sm">Worked solution</Text></summary>
        <Text size="sm" mt={4}>
          Above: H_OG = {f(a.height, 1)}/{f(a.N, 2)} = {f(Ha)} m, and ln {f(a.lambda, 2)}/({f(a.lambda, 2)} − 1) = {f(hetpOverHog(a.lambda))}, so HETP = {f(ha)} m and the section holds {f(a.height, 1)}/{f(ha)} = {f(a.height / ha, 1)} stages. Below: H_OG = {f(b.height, 1)}/{f(b.N, 2)} = {f(Hb)} m, the factor is {f(hetpOverHog(b.lambda))}, HETP = {f(hb)} m, and the section holds {f(b.height / hb, 1)} stages. Together {f(a.height / ha + b.height / hb, 1)} stages. The run, which follows the curved equilibrium line, finds {f(a.stages, 1)} and {f(b.stages, 1)}.
        </Text>
        <Text size="sm" mt={4}>
          Without the factor there would be {f(a.N, 1)} stages above and {f(b.N, 1)} below. The section above the feed would seem {f(100 * (a.N / (a.height / ha) - 1), 0)} % better than it is, and the one below {f(100 * (1 - b.N / (b.height / hb)), 0)} % worse. The two errors nearly cancel in the sum, and the feed would still be put at the wrong height.
        </Text>
      </details>
    </Box>
  );
}
