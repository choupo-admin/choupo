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
  packingCorrelationsFigures -- the figure of the chapter `packing-correlations`
  (BACKLOG C1030): the measured pressure drop of one packing, dry and irrigated,
  beside what happens to its liquid at three of the measured points.  Every point
  is the laboratory's, read from the file of packingHydraulics01; pixel positions
  only.
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";

import { FIGURE_LOAD, FLOOD_CRITERION, hydraulicSeries, hydraulicStates, type HydraulicPoint } from "./packingCorrelationsFacts.js";

const INK = "var(--mantine-color-text)", DIM = "var(--mantine-color-dimmed)", LINE = "var(--mantine-color-default-border)";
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

const WATER = "var(--mantine-color-blue-6)", DRY = "var(--mantine-color-gray-6)", FLOOD = "var(--mantine-color-red-6)";
/** The width of the drawn channel between two sheets, pixels: the film on its walls takes `holdup` of it. */
export const CHANNEL = 88;

export function LoadingAndFloodFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const f = { left: 50, right: 388, top: 34, bottom: 262 }, dry = hydraulicSeries(0), wet = hydraulicSeries(FIGURE_LOAD), st = hydraulicStates();
  const lg = (v: number, a: number, b: number): number => (Math.log10(v) - Math.log10(a)) / (Math.log10(b) - Math.log10(a));
  const x = (F: number): number => f.left + lg(F, 0.38, 5.4) * (f.right - f.left), y = (p: number): number => f.bottom - lg(p, 5, 3000) * (f.bottom - f.top);
  const line = (s: readonly HydraulicPoint[]): string => path(s.map((p) => [x(p.F), y(p.dPdz)] as Pt));
  const three = [{ n: "a", at: st.below, says: "below loading" }, { n: "b", at: st.loading, says: "loading" }, { n: "c", at: st.flood, says: "flood" }];
  const top = 62, foot = 214;
  return (
    <Figure id="loading-and-flood" mark={mark}
      caption={`First, the pressure drop per meter of Mellapak 250Y measured with air and water, dry and at a liquid load of ${FIGURE_LOAD.toFixed(1)} m³/(m² h), on logarithmic axes. Up to the loading point the irrigated line runs beside the dry one: the liquid only narrows the passage. Above it the gas holds the liquid back, the holdup rises and the pressure drop leaves the line. The dashed line is the pressure drop the laboratory takes as flood. Then a channel between two sheets at the points a, b and c; the thickness of the liquid is to scale with the measured holdup, as a part of the width of the channel, and the length of the gas arrow is to scale with the gas load; the shape of the film is a sketch.`}>
      <Panel w={400} h={304} label={`Measured pressure drop of a structured packing against gas load, dry and irrigated: the irrigated curve bends upward from a gas load of ${st.loading.F} and passes the flood criterion of ${FLOOD_CRITERION} pascal per meter at ${st.flood.F}`}>
        {[10, 100, 1000].map((v) => <g key={v}><line x1={f.left} x2={f.right} y1={y(v)} y2={y(v)} stroke={LINE} strokeDasharray="2 4" /><T x={f.left - 6} y={y(v) + 4} anchor="end" fill={DIM}>{v}</T></g>)}
        <path d={`M${f.left},${f.top} L${f.left},${f.bottom} L${f.right},${f.bottom}`} fill="none" stroke={DIM} />
        {[0.5, 1, 2, 3, 4, 5].map((v) => <g key={v}><line x1={x(v)} x2={x(v)} y1={f.bottom} y2={f.bottom + 5} stroke={DIM} /><T x={x(v)} y={f.bottom + 18} anchor="middle" fill={DIM}>{v}</T></g>)}
        <T x={(f.left + f.right) / 2} y={f.bottom + 36} anchor="middle" fill={DIM}>gas load F, Pa<tspan dy={-5} fontSize={9}>0.5</tspan><tspan dy={5}> (logarithmic)</tspan></T><T x={4} y={16} fill={DIM}>pressure drop, Pa/m (logarithmic)</T>
        <line data-part="flood" x1={f.left} x2={f.right} y1={y(FLOOD_CRITERION)} y2={y(FLOOD_CRITERION)} stroke={FLOOD} strokeWidth={1.6} strokeDasharray="6 4" />
        <T x={f.left + 8} y={y(FLOOD_CRITERION) + 16} fill={FLOOD}>flood, {FLOOD_CRITERION} Pa/m</T>
        <path data-line="dry" d={line(dry)} fill="none" stroke={DRY} strokeWidth={2} /><path data-line="wet" d={line(wet)} fill="none" stroke={WATER} strokeWidth={2.2} />
        {dry.map((p) => <circle key={p.F} cx={x(p.F)} cy={y(p.dPdz)} r={2.6} fill={DRY} />)}{wet.map((p) => <circle key={p.F} cx={x(p.F)} cy={y(p.dPdz)} r={2.6} fill={WATER} />)}
        <T x={x(dry[4]!.F) + 6} y={y(dry[4]!.dPdz) + 16} fill={DIM}>dry</T><T x={x(wet[2]!.F) - 8} y={y(wet[2]!.dPdz) - 8} anchor="end" fill={WATER}>irrigated</T>
        {three.map((p) => <g key={p.n} data-state={p.n}><circle cx={x(p.at.F)} cy={y(p.at.dPdz)} r={6} fill="none" stroke={INK} strokeWidth={1.8} /><T x={x(p.at.F) - 11} y={y(p.at.dPdz) - 5} anchor="end" bold>{p.n}</T></g>)}
      </Panel>
      <Panel w={360} h={304} label="Three channels between packing sheets with the liquid film at the measured holdup: a thin film below loading, a thicker one at loading, and the thickest at flood">
        {three.map((p, i) => {
          const x0 = 14 + i * 120, half = (p.at.holdup * CHANNEL) / 2, wave = i * 1.1, len = 36 * p.at.F, xg = x0 + CHANNEL / 2;
          const film = (side: 1 | -1): string => { const wall = side === 1 ? x0 : x0 + CHANNEL, out: Pt[] = [[wall, top]]; for (let q = 0; q <= 38; q++) out.push([wall + side * (half + wave * Math.sin(q * 0.9)), top + q * 4]); out.push([wall, foot]); return `${path(out)} z`; };
          return (
            <g key={p.n} data-channel={p.n} data-film={half}>
              <T x={xg} y={18} anchor="middle"><tspan fontWeight={700}>{p.n}</tspan></T><T x={xg} y={34} anchor="middle">{p.says}</T>
              <path d={film(1)} fill={WATER} /><path d={film(-1)} fill={WATER} />
              <path d={`M${x0 - 1.5},${top} L${x0 - 1.5},${foot} M${x0 + CHANNEL + 1.5},${top} L${x0 + CHANNEL + 1.5},${foot}`} stroke={INK} strokeWidth={3} />
              <Arrow pts={[[xg, foot + 4], [xg, foot + 4 - len]]} color={DIM} width={3} />
              <T x={xg} y={foot + 24} anchor="middle" fill={DIM}>F = {p.at.F}</T><T x={xg} y={foot + 42} anchor="middle" fill={WATER}>holdup {p.at.holdup}</T><T x={xg} y={foot + 60} anchor="middle">{p.at.dPdz.toFixed(0)} Pa/m</T>
            </g>
          );
        })}
      </Panel>
    </Figure>
  );
}
