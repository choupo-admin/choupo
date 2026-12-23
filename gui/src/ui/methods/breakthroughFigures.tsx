/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  breakthroughFigures -- the figure of the chapter `breakthrough` (BACKLOG C1030):
  the bed at three times over its own breakthrough curve, so that the curve is read
  as a front that travels.  The engine publishes the outlet and not the profile
  inside the bed; the limits of the zone are therefore the page's: the two outlet
  crossings carried back at the velocity of the front.  Pixel positions only.
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";

import { niceTicks } from "./axisTicks.js";

const INK = "var(--mantine-color-text)", DIM = "var(--mantine-color-dimmed)", PAPER = "var(--mantine-color-body)", LINE = "var(--mantine-color-default-border)";
const F = 12;

type Pt = readonly [number, number];
const path = (p: readonly Pt[]): string => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

function T({ x, y, children, anchor = "start", fill = INK, bold = false, size = F }: {
  x: number; y: number; children: React.ReactNode; anchor?: "start" | "middle" | "end"; fill?: string; bold?: boolean; size?: number;
}): JSX.Element {
  return <text x={x} y={y} textAnchor={anchor} fontSize={size} fill={fill} fontWeight={bold ? 700 : undefined}>{children}</text>;
}

/** A line through `pts` that ends in a solid head; `width` is the width of the line, the head follows it. */
function Arrow({ pts, color = INK, width = 1.8, flow }: { pts: readonly Pt[]; color?: string; width?: number; flow?: string }): JSX.Element {
  const [x2, y2] = pts[pts.length - 1]!, [x1, y1] = pts[pts.length - 2]!;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L, w = Math.max(4, width * 0.95), h = Math.max(8, width * 0.8);
  const bx = x2 - ux * h, by = y2 - uy * h;
  return (
    <g data-flow={flow} data-width={flow ? width : undefined}>
      <path d={path([...pts.slice(0, -1), [bx, by]])} fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" />
      <polygon points={`${x2},${y2} ${bx - uy * w},${by + ux * w} ${bx + uy * w},${by - ux * w}`} fill={color} />
    </g>
  );
}

function Panel({ w, h, label, children }: { w: number; h: number; label: string; children: React.ReactNode }): JSX.Element {
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ display: "block", flex: `1 1 ${Math.min(w, 320)}px`, maxWidth: w, width: "100%" }} role="img" aria-label={label}>
      <title>{label}</title>
      {children}
    </svg>
  );
}
function Figure({ id, caption, mark, children }: { id: string; caption: string; mark?: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box data-figure={id}>
      {mark}
      <Box style={{ display: "flex", flexWrap: "wrap", gap: "8px 24px", alignItems: "flex-start" }}>{children}</Box>
      <Text size="sm" c="dimmed" mt={6} maw={760} data-figure-caption="">{caption}</Text>
    </Box>
  );
}

const SAT = "var(--mantine-color-orange-6)", CURVE = "var(--mantine-color-blue-6)", LUB = "var(--mantine-color-red-7)";

/** What the figure reads: the run's own times and curve, and the page's u_sh and LUB. */
export interface BedFronts {
  L: number; uSh: number; t5: number; t50: number; t95: number; tSt: number; lub: number; tEnd: number;
  curve: readonly Pt[];
}
/** The zone at time t: its leading limit reaches the outlet at t5 and its trailing limit at t95, both at u_sh; meters from the inlet, cut at the bed. */
export function zoneAt(b: BedFronts, t: number): { trail: number; lead: number } {
  const cut = (z: number): number => Math.min(b.L, Math.max(0, z));
  return { trail: cut(b.L - b.uSh * (b.t95 - t)), lead: cut(b.L - b.uSh * (b.t5 - t)) };
}
/** The curve at t, between the samples of the run and its three crossings. */
function through(b: BedFronts): Pt[] {
  return [...b.curve, [b.t5, 0.05] as Pt, [b.t50, 0.5] as Pt, [b.t95, 0.95] as Pt].sort((p, q) => p[0] - q[0]);
}
function valueAt(pts: readonly Pt[], t: number): number {
  const i = pts.findIndex((p) => p[0] >= t);
  if (i <= 0) return pts[Math.max(i, 0)]?.[1] ?? 0;
  const [a, ya] = pts[i - 1]!, [c, yc] = pts[i]!;
  return c > a ? ya + ((yc - ya) * (t - a)) / (c - a) : yc;
}
const s0 = (v: number): string => v.toFixed(0);

export const BED_X = { left: 44, right: 388 } as const;

export function BedFrontsFigure({ b, mark }: { b: BedFronts; mark?: React.ReactNode }): JSX.Element {
  const { left, right } = BED_X, H = 26, top = 246, base = 366;
  const z = (m: number): number => left + (m / b.L) * (right - left);
  const x = (t: number): number => left + (t / b.tEnd) * (right - left), y = (v: number): number => base - v * (base - top);
  const pts = through(b);
  const rows = [
    { n: 1, t: b.t5 / 2, says: "half of the breakthrough time" },
    { n: 2, t: b.t5, says: "breakthrough" },
    { n: 3, t: b.tSt, says: "stoichiometric time" },
  ];
  return (
    <Figure id="bed-fronts" mark={mark}
      caption={`Above, the bed at three times, the gas flowing from left to right: behind the zone the adsorbent holds the loading in equilibrium with the feed, ahead of it the adsorbent is clean. The length of the bed and the zone are to scale; the shade inside the zone is a sketch. Its two limits are the outlet crossings of 0.05 and 0.95 carried back into the bed at the velocity of the front, which assumes a zone of constant shape. Below, the outlet of the same run, with the three times marked. At breakthrough the length marked in red, ${(100 * b.lub).toFixed(2)} cm, is what the clean and the partly loaded adsorbent amount to together.`}>
      <Panel w={400} h={410} label={`A fixed bed at ${s0(rows[0]!.t)}, ${s0(rows[1]!.t)} and ${s0(rows[2]!.t)} seconds, with the mass-transfer zone inside the bed, at the outlet and leaving it, above the breakthrough curve of the same run`}>
        <defs><linearGradient id="btf-zone" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor={SAT} stopOpacity={0.75} /><stop offset="1" stopColor={SAT} stopOpacity={0.05} /></linearGradient></defs>
        {rows.map((r, i) => {
          const y0 = 24 + i * 66, q = zoneAt(b, r.t);
          return (
            <g key={r.n} data-bed={r.n}>
              <T x={left} y={y0 - 8} bold>{r.n}</T><T x={left + 14} y={y0 - 8}>{s0(r.t)} s, {r.says}</T>
              <Arrow pts={[[6, y0 + H / 2], [left - 3, y0 + H / 2]]} color={DIM} />
              <rect data-part="saturated" x={left} y={y0} width={z(q.trail) - left} height={H} fill={SAT} fillOpacity={0.75} />
              <rect data-part="zone" x={z(q.trail)} y={y0} width={z(q.lead) - z(q.trail)} height={H} fill="url(#btf-zone)" />
              <rect x={left} y={y0} width={right - left} height={H} fill="none" stroke={INK} strokeWidth={1.4} />
              {i === 0 && <><T x={(left + z(q.trail)) / 2} y={y0 + 17} anchor="middle">loaded</T><T x={(z(q.lead) + right) / 2} y={y0 + 17} anchor="middle" fill={DIM}>clean</T>
                <T x={(z(q.trail) + z(q.lead)) / 2} y={y0 + H + 14} anchor="middle" fill={DIM}>zone</T></>}
              {i === 1 && <g><path data-part="lub" d={`M${z(b.L - b.lub)},${y0 + H + 3} L${z(b.L - b.lub)},${y0 + H + 9} L${right},${y0 + H + 9} L${right},${y0 + H + 3}`} fill="none" stroke={LUB} strokeWidth={2} />
                <T x={z(b.L - b.lub) - 6} y={y0 + H + 14} anchor="end" fill={LUB}>length of unused bed</T></g>}
            </g>
          );
        })}
        {[0, 0.5, 1].map((v) => <g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke={LINE} strokeDasharray="2 4" /><T x={left - 6} y={y(v) + 4} anchor="end" fill={DIM}>{v}</T></g>)}
        <path d={`M${left},${top} L${left},${base} L${right},${base}`} fill="none" stroke={DIM} />
        {niceTicks(0, b.tEnd, 4).map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1={base} y2={base + 5} stroke={DIM} /><T x={x(t)} y={base + 18} anchor="middle" fill={DIM}>{t}</T></g>)}
        <T x={(left + right) / 2} y={base + 35} anchor="middle" fill={DIM}>time, s</T><T x={4} y={top - 14} fill={DIM}>outlet concentration over feed concentration</T>
        <path d={path(pts.map(([t, v]) => [x(t), y(v)] as Pt))} fill="none" stroke={CURVE} strokeWidth={2.2} />
        {rows.map((r) => {
          const v = valueAt(pts, r.t), px = x(r.t), py = y(v);
          return <g key={r.n} data-mark={r.n}><circle cx={px} cy={py} r={4} fill={PAPER} stroke={INK} strokeWidth={1.8} /><T x={px + (r.n === 3 ? 10 : -9)} y={py + (r.n === 3 ? 4 : -8)} anchor={r.n === 3 ? "start" : "end"} bold>{r.n}</T></g>;
        })}
      </Panel>
    </Figure>
  );
}
