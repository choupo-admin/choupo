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
  dryingBalanceFigures -- the two figures of the chapter `drying-balance` (BACKLOG
  C1030): the flows of the direct dryer as bands of one scale, and the heat that a
  kilogram of evaporated water costs by the two routes.  Every number is a return of
  dryingBalanceFacts; pixel positions only.
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";

import { contactRoute, heaterDuty, type ConvectiveFacts } from "./dryingBalanceFacts.js";

const INK = "var(--mantine-color-text)", DIM = "var(--mantine-color-dimmed)";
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

const WATER = "var(--mantine-color-blue-6)", AIR = "var(--mantine-color-gray-5)", SOLID = "var(--mantine-color-yellow-7)", HEAT = "var(--mantine-color-orange-6)";
const g3 = (v: number): string => String(Number(v.toPrecision(3))), g4 = (v: number): string => String(Number(v.toPrecision(4)));
/** Pixels per kg/s of the bands. */
export const BAND = 13;

export interface DryerFlows { solid: number; waterIn: number; waterOut: number; air: number; vaporIn: number; vaporOut: number; perWater: number }
/** PAGE: the six flows of the bands, kg/s, and the dry air per kg of water evaporated, from the facts of the run. */
export function dryerFlows(f: ConvectiveFacts): DryerFlows | null {
  const { m_s, X_in, X_out, waterRemoved: w } = f, G = f.gasIn.G, Yi = f.gasIn.Y, Yo = f.gasOut.Y;
  if (m_s === null || X_in === null || X_out === null || w === null || !(w > 0) || G === null || Yi === null || Yo === null) return null;
  return { solid: m_s, waterIn: m_s * X_in, waterOut: m_s * X_out, air: G, vaporIn: G * Yi, vaporOut: G * Yo, perWater: G / w };
}

export function DryerFlowsFigure({ f, mark }: { f: ConvectiveFacts; mark?: React.ReactNode }): JSX.Element | null {
  const q = dryerFlows(f);
  if (!q) return null;
  const yA = 58, hA = q.air * BAND, yS = yA + hA + 66, hS = q.solid * BAND, a = 118, b = 282, r = 388, H = yS + hS + 32;
  const band = (id: string, x1: number, x2: number, y: number, v: number, c: string): JSX.Element => <rect key={id} data-band={id} x={x1} width={x2 - x1} y={y} height={v * BAND} fill={c} />;
  const vIn = q.vaporIn * BAND, vOut = q.vaporOut * BAND, wIn = q.waterIn * BAND, wOut = q.waterOut * BAND;
  return (
    <Figure id="dryer-flows" mark={mark}
      caption={`The mass flows of the direct dryer, the height of every band to one scale. The water changes band: it enters with the solid and leaves with the air, and the dry solid and the dry air pass through unchanged, which is why the balance is written on them. The dryer moves ${g3(q.perWater)} kg of dry air for each kilogram of water: the air brings the heat and carries the vapor. The two feeds are drawn on the same side for the comparison only.`}>
      <Panel w={400} h={H} label={`Mass flows through a direct dryer to scale: ${g4(q.air)} kilograms per second of dry air and ${g4(q.solid)} of dry solid pass through, and ${g3(q.waterIn - q.waterOut)} of water move from the solid to the air`}>
        <T x={6} y={18} bold>in</T><T x={r} y={18} anchor="end" bold>out</T>
        <T x={6} y={38} fill={WATER}>vapor {g3(q.vaporIn)} kg/s</T><T x={r} y={38} anchor="end" fill={WATER}>vapor {g3(q.vaporOut)} kg/s</T>
        {band("air", 6, r, yA, q.air, AIR)}
        {band("vapor-in", 6, 200, yA - vIn, q.vaporIn, WATER)}{band("vapor-out", 200, r, yA - vOut, q.vaporOut, WATER)}
        <T x={200} y={yA + hA / 2 + 4} anchor="middle" bold>dry air, {g4(q.air)} kg/s</T>
        {band("solid", 6, r, yS, q.solid, SOLID)}{band("water-in", 6, 200, yS - wIn, q.waterIn, WATER)}{band("water-out", 200, r, yS - wOut, q.waterOut, WATER)}
        <Arrow flow="evaporated" pts={[[200, yS - wIn], [200, yA + hA + 3]]} color={WATER} width={(q.waterIn - q.waterOut) * BAND} /><T x={209} y={yA + hA + 26} fill={WATER} bold>evaporated</T><T x={209} y={yA + hA + 42} fill={WATER}>{g3(q.waterIn - q.waterOut)} kg/s</T>
        <T x={6} y={yS - wIn - 7} fill={WATER}>water {g3(q.waterIn)} kg/s</T><T x={r} y={yS - 7} anchor="end" fill={WATER}>{g3(q.waterOut)} kg/s</T>
        <T x={6} y={yS + hS + 17}>dry solid, {g4(q.solid)} kg/s</T>
        <rect x={a} y={yA - 12} width={b - a} height={yS + hS + 12 - yA + 6} rx={6} fill="none" stroke={INK} strokeWidth={1.8} /><T x={200} y={yS + hS + 24} anchor="middle" bold>dryer</T>
      </Panel>
    </Figure>
  );
}

export function HeatPerWaterFigure({ f, mark }: { f: ConvectiveFacts; mark?: React.ReactNode }): JSX.Element | null {
  const h = heaterDuty(f), c = contactRoute(f);
  if (!h || !c) return null;
  const x0 = 12, k = 376 / Math.max(h.perKg, c.perKg), latent = c.latent / c.m_w, sensible = c.sensible / c.m_w;
  return (
    <Figure id="heat-per-water" mark={mark}
      caption={`Heat supplied per kilogram of water evaporated, to one scale. In the contact dryer nearly all of it is the latent heat of the water, and that heat is met again in the condenser. The air heater of the direct dryer supplies ${g3(h.perKg / c.perKg)} times as much for the same water: the part beyond the length of the lower bar leaves, for the most part, in the warm exhaust. The upper bar is the balance of the page on the air of the engine run, the lower one a balance of the page on declared constants.`}>
      <Panel w={400} h={172} label={`Heat per kilogram of water: ${g4(h.perKg)} kilojoules at the heater of the direct dryer against ${g4(c.perKg)} at the wall of the contact dryer`}>
        <T x={x0} y={18}><tspan fontWeight={700}>direct dryer</tspan>, at the air heater</T>
        <rect data-heat="heater" x={x0} y={26} width={h.perKg * k} height={28} fill={HEAT} fillOpacity={0.55} /><T x={x0 + 8} y={44} bold>{g4(h.perKg)} kJ/kg</T>
        <line x1={x0 + c.perKg * k} x2={x0 + c.perKg * k} y1={26} y2={62} stroke={INK} strokeWidth={1.4} strokeDasharray="4 3" />
        <T x={x0} y={86}><tspan fontWeight={700}>contact dryer</tspan>, at the wall: {g4(c.perKg)} kJ/kg</T>
        <rect data-heat="sensible" x={x0} y={94} width={sensible * k} height={28} fill={HEAT} fillOpacity={0.9} /><rect data-heat="latent" x={x0 + sensible * k} y={94} width={latent * k} height={28} fill={HEAT} fillOpacity={0.55} />
        <T x={x0 + (sensible + latent / 2) * k} y={112} anchor="middle" bold>latent, {g4(latent)}</T><T x={x0} y={140}>heating the wet feed, {g3(sensible)}</T>
        <T x={x0} y={164} fill={DIM}>both bars from zero, one scale</T>
      </Panel>
    </Figure>
  );
}
