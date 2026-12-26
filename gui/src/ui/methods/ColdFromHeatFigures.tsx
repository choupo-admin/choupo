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
  ColdFromHeatFigures -- the drawings of the chapter "Cold from heat" (BACKLOG
  C1030): plain SVG components, one per physical argument.

    ThreeMachinesFigure   compressor, absorption and steam jet on ONE left half
                          (MachinePanel draws it), so the eye finds what changes
    CarnotPairFigure      the reversible bound: engine drives refrigerator, arrow
                          widths to scale on the page's three temperatures
    LiftFigure            pumping a liquid against compressing a vapor: volumes
                          and works, both to scale
    EjectorFigure         the ejector in section over its pressure and velocity;
                          the two profiles are QUALITATIVE and carry no tick
    BoundPlot             the bound live, three temperatures as controls
    RejectedHeatFigure    the three machines on one scale: one unit of cold, what
                          is paid for it, and the sum, which the cooling water takes

  EVERY NUMBER is a prop or a return of coldFromHeatFacts.ts, printed with that
  module's `sig`, the formatter of the page's tables.  No number is typed here.

  THE CODE, one for all: orange the heat that drives, blue the cold (heat taken at
  the cold level), grey the heat given to the cooling water, violet the work.  Every
  colored thing is also named by a label.  Inks are theme variables.
\*---------------------------------------------------------------------------*/

import { Box, Button, Group, Text } from "@mantine/core";
import { useState } from "react";

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { niceTicks } from "./axisTicks.js";
import { KnobSlider } from "./knobPanel.js";
import { OriginMark } from "./origin.js";
import {
  ABSORPTION_QUOTE, BOILER, KELVIN, VALVE, boundFactors, boundTemperatures, compressionPerKg, compressorCop,
  jetHeatRatio, pumpPerKg, reversibleHeatRatio, sig, specificVolumes, state, unitJetHeatRatio, type BoundTemperatures,
} from "./coldFromHeatFacts.js";

const INK = "var(--mantine-color-text)", DIM = "var(--mantine-color-dimmed)", PAPER = "var(--mantine-color-body)";
const HEAT = "var(--mantine-color-orange-7)", COLD = "var(--mantine-color-blue-6)";
const REJECT = "var(--mantine-color-gray-6)", WORK = "var(--mantine-color-violet-6)";
const SOLUTION = "var(--mantine-color-teal-7)", SHADE = "var(--mantine-color-gray-5)", SHOCK = "var(--mantine-color-red-8)";
const g3 = sig(3), g4 = sig(4), g5 = sig(5);

type Pt = readonly [number, number];

function T({ x, y, children, anchor = "middle", size = 11, fill = INK, bold = false }: {
  x: number; y: number; children: React.ReactNode; anchor?: "start" | "middle" | "end"; size?: number; fill?: string; bold?: boolean;
}): JSX.Element {
  return <text x={x} y={y} textAnchor={anchor} fontSize={size} fill={fill} fontWeight={bold ? 700 : undefined}>{children}</text>;
}

/** A pipe through `pts` with a solid head at its end: every line of a schematic says which way the fluid goes. */
function Pipe({ pts, color = INK, width = 1.8 }: { pts: readonly Pt[]; color?: string; width?: number }): JSX.Element {
  const [x2, y2] = pts[pts.length - 1]!, [x1, y1] = pts[pts.length - 2]!;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L, h = 8, w = 3.8;
  const bx = x2 - ux * h, by = y2 - uy * h;
  const line = [...pts.slice(0, -1), [bx, by] as Pt].map(([x, y]) => `${x},${y}`).join(" ");
  return (
    <g data-flow="">
      <polyline points={line} fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" />
      <polygon points={`${x2},${y2} ${bx - uy * w},${by + ux * w} ${bx + uy * w},${by - ux * w}`} fill={color} />
    </g>
  );
}

/** A block arrow of energy, straight, of width `w`; the head is as wide as 1.35 w when `wing`, else as wide as the body. */
function Energy({ from, to, w, color, kind, wing = true }: {
  from: Pt; to: Pt; w: number; color: string; kind: "heat" | "cold" | "reject" | "work"; wing?: boolean;
}): JSX.Element {
  const [x1, y1] = from, [x2, y2] = to;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const h = Math.min(L * 0.5, wing ? w * 0.95 : 14), a = w / 2, b = wing ? w * 0.95 : a;
  const at = (s: number, n: number): string => `${x1 + ux * s - uy * n},${y1 + uy * s + ux * n}`;
  return (
    <polygon data-energy={kind} data-width={w} fill={color}
      points={[at(0, a), at(L - h, a), at(L - h, b), at(L, 0), at(L - h, -b), at(L - h, -a), at(0, -a)].join(" ")} />
  );
}

function Frame({ id, caption, mark, children }: { id: string; caption: string; mark?: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box data-figure={id}>
      {children}
      <Text size="sm" c="dimmed" mt={6} data-caption="">{caption}</Text>
      {mark}
    </Box>
  );
}

const wide = (max: number): React.CSSProperties => ({ display: "block", width: "100%", maxWidth: max, margin: "0 auto" });

// ---- 1. the three machines on one layout ------------------------------------------------------

export type Machine = "compressor" | "absorption" | "jet";
const MACHINE_TITLE: Readonly<Record<Machine, string>> = {
  compressor: "Compressor machine", absorption: "Absorption machine", jet: "Steam jet machine",
};
/** The positions the three schematics share (viewBox units); the test reads them back from the drawing. */
export const LAYOUT = {
  W: 312, H: 336, divide: 178, condenser: { x: 36, y: 52, w: 96, h: 40 }, evaporator: { x: 36, y: 244, w: 96, h: 40 }, valve: { x: 60, y: 178 },
} as const;

function Vessel({ part, x, y, w, h, name }: { part: string; x: number; y: number; w: number; h: number; name: string }): JSX.Element {
  return (
    <g data-part={part}>
      <rect x={x} y={y} width={w} height={h} rx={7} fill={PAPER} stroke={INK} strokeWidth={1.6} />
      <T x={x + w / 2} y={y + h / 2 + 4} size={12} bold>{name}</T>
    </g>
  );
}
/** A throttling valve on a vertical pipe: two triangles, tip to tip. */
const Valve = ({ part, x, y }: { part: string; x: number; y: number }): JSX.Element => (
  <g data-part={part}><path d={`M${x - 8},${y - 10} L${x + 8},${y - 10} L${x - 8},${y + 10} L${x + 8},${y + 10} Z`} fill={PAPER} stroke={INK} strokeWidth={1.6} /></g>
);
/** A pump: a circle with a triangle that points the way the liquid leaves. */
function Pump({ part, x, y, dir }: { part: string; x: number; y: number; dir: "up" | "right" }): JSX.Element {
  const d = dir === "up" ? `M${x - 7},${y + 4} L${x + 7},${y + 4} L${x},${y - 9} Z` : `M${x - 4},${y - 7} L${x - 4},${y + 7} L${x + 9},${y} Z`;
  return <g data-part={part}><circle cx={x} cy={y} r={10} fill={PAPER} stroke={INK} strokeWidth={1.6} /><path d={d} fill={INK} /></g>;
}

function CompressorSide(): JSX.Element {
  const y = LAYOUT.divide;
  return (
    <g>
      <Pipe pts={[[132, 264], [195, 264], [195, y + 21]]} />
      <Pipe pts={[[195, y - 21], [195, 72], [132, 72]]} />
      <g data-part="compressor">
        <circle cx={195} cy={y} r={21} fill={PAPER} stroke={INK} strokeWidth={1.6} />
        <path d={`M183,${y + 17} L189,${y - 20} M207,${y + 17} L201,${y - 20}`} stroke={INK} strokeWidth={1.6} fill="none" />
      </g>
      <Energy kind="work" from={[292, y]} to={[219, y]} w={14} color={WORK} />
      <T x={262} y={y - 16} fill={WORK} bold>shaft work</T>
      <T x={222} y={y + 30} anchor="start" size={12} bold>compressor</T>
      <T x={202} y={238} anchor="start">cold vapor</T><T x={202} y={118} anchor="start">hot vapor</T>
    </g>
  );
}

function AbsorptionSide(): JSX.Element {
  const y = LAYOUT.divide, up = 206, dn = 262;
  return (
    <g>
      <Pipe pts={[[132, 264], [180, 264]]} /><Pipe pts={[[180, 72], [132, 72]]} />
      <T x={156} y={244}>cold</T><T x={156} y={256}>vapor</T><T x={156} y={88}>vapor</T>
      <Vessel part="generator" x={180} y={52} w={112} h={40} name="generator" />
      <Vessel part="absorber" x={180} y={244} w={112} h={40} name="absorber" />
      <Pipe pts={[[up, 244], [up, y + 11]]} color={SOLUTION} /><Pipe pts={[[up, y - 11], [up, 141]]} color={SOLUTION} /><Pipe pts={[[up, 117], [up, 92]]} color={SOLUTION} />
      <Pipe pts={[[dn, 92], [dn, 117]]} color={SOLUTION} /><Pipe pts={[[dn, 141], [dn, y - 10]]} color={SOLUTION} /><Pipe pts={[[dn, y + 10], [dn, 244]]} color={SOLUTION} />
      <g data-part="solution-exchanger">
        <rect x={188} y={117} width={92} height={24} fill={PAPER} stroke={INK} strokeWidth={1.4} />
        <T x={234} y={133}>heat exchanger</T>
      </g>
      <Pump part="solution-pump" x={up} y={y} dir="up" /><Valve part="solution-valve" x={dn} y={y} />
      <Energy kind="work" from={[158, y]} to={[193, y]} w={3} color={WORK} />
      <T x={170} y={y - 9} fill={WORK} bold>little work</T>
      <T x={218} y={y - 6} anchor="start" size={11} bold>pump</T><T x={274} y={y - 6} anchor="start">valve</T>
      <T x={212} y={208} anchor="start" size={10} fill={SOLUTION}>carries</T><T x={212} y={220} anchor="start" size={10} fill={SOLUTION}>vapor</T><T x={212} y={232} anchor="start" size={10} fill={SOLUTION}>up</T>
      <T x={268} y={214} anchor="start" size={10} fill={SOLUTION}>solution</T><T x={268} y={226} anchor="start" size={10} fill={SOLUTION}>returns</T>
      <Energy kind="heat" from={[236, 18]} to={[236, 50]} w={14} color={HEAT} /><T x={236} y={12} fill={HEAT} bold>heat: hot water or steam</T>
      <Energy kind="reject" from={[236, 286]} to={[236, 318]} w={14} color={REJECT} /><T x={236} y={331} fill={DIM}>heat to cooling water</T>
    </g>
  );
}

function JetSide(): JSX.Element {
  return (
    <g>
      {/* the third pressure: what the feed pump raises and the motive nozzle spends */}
      <path d="M182,60 L255,60 L255,234 L182,234" fill="none" stroke={SHADE} strokeOpacity={0.55} strokeWidth={17} strokeLinejoin="round" data-band="boiler" />
      <Pipe pts={[[132, 61], [157, 61]]} /><Pipe pts={[[178, 61], [207, 61]]} />
      <Pump part="feed-pump" x={168} y={61} dir="right" />
      <Energy kind="work" from={[168, 18]} to={[168, 49]} w={3} color={WORK} /><T x={168} y={12} fill={WORK} bold>little work</T>
      <T x={176} y={44} anchor="start" size={11} bold>feed pump</T>
      <Vessel part="boiler" x={207} y={52} w={86} h={40} name="boiler" />
      <Energy kind="heat" from={[264, 18]} to={[264, 50]} w={14} color={HEAT} /><T x={258} y={12} fill={HEAT} bold>heat: makes steam</T>
      <Pipe pts={[[255, 92], [255, 234], [182, 234], [182, 224]]} />
      <T x={267} y={150} anchor="start">motive</T><T x={267} y={163} anchor="start">steam</T>
      <Pipe pts={[[132, 264], [148, 264], [148, 212], [164, 212]]} /><T x={156} y={262} anchor="start">cold vapor</T>
      <g data-part="ejector">
        <path d="M164,222 L164,203 L175,182 L175,168 L166,124 L198,124 L189,168 L189,182 L200,203 L200,222 Z" fill={PAPER} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
        <path d="M177,224 L180,212 L176,200 M187,224 L184,212 L188,200" stroke={INK} strokeWidth={1.6} fill="none" />
      </g>
      <T x={158} y={156} anchor="end" size={12} bold>ejector</T>
      <Pipe pts={[[182, 124], [182, 82], [132, 82]]} />
      <T x={188} y={112} anchor="start">mixture</T>
    </g>
  );
}

export function MachinePanel({ machine }: { machine: Machine }): JSX.Element {
  const { W, H, divide, condenser: c, evaporator: e, valve: v } = LAYOUT;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={wide(360)} role="img" data-machine-panel={machine}
      aria-label={`${MACHINE_TITLE[machine]}: condenser at the top, evaporator at the bottom, valve at the left; `
        + { compressor: "at the right a compressor driven by shaft work lifts the cold vapor to the condenser",
          absorption: "at the right an absorber, a solution pump, a heat exchanger, a generator heated from outside and a solution valve lift the cold vapor to the condenser",
          jet: "at the right an ejector fed with motive steam from a boiler lifts the cold vapor to the condenser, and a feed pump returns water to the boiler" }[machine]}>
      <rect x={0} y={28} width={W} height={divide - 28} fill={SHADE} fillOpacity={0.24} data-band="high" />
      <rect x={0} y={divide} width={W} height={300 - divide} fill={SHADE} fillOpacity={0.08} data-band="low" />
      <line x1={0} x2={W} y1={divide} y2={divide} stroke={DIM} strokeDasharray="5 4" strokeWidth={1} />
      <text transform="translate(15 108) rotate(-90)" textAnchor="middle" fontSize={11} fill={DIM}>high pressure</text>
      <text transform="translate(15 238) rotate(-90)" textAnchor="middle" fontSize={11} fill={DIM}>low pressure</text>
      {/* the left half, one drawing for the three machines */}
      <Pipe pts={[[v.x, c.y + c.h], [v.x, v.y - 10]]} /><Pipe pts={[[v.x, v.y + 10], [v.x, e.y]]} />
      <Vessel part="condenser" {...c} name="condenser" /><Vessel part="evaporator" {...e} name="evaporator" />
      <Valve part="valve" x={v.x} y={v.y} />
      <T x={v.x + 13} y={v.y - 6} anchor="start">valve</T>
      <T x={v.x + 7} y={132} anchor="start">liquid</T><T x={v.x + 7} y={212} anchor="start">liquid and</T><T x={v.x + 7} y={225} anchor="start">vapor</T>
      <Energy kind="reject" from={[84, 50]} to={[84, 18]} w={14} color={REJECT} /><T x={78} y={12} fill={DIM}>heat to cooling water</T>
      <Energy kind="cold" from={[84, 318]} to={[84, 286]} w={14} color={COLD} /><T x={84} y={331} fill={COLD} bold>cold: heat taken in</T>
      {machine === "compressor" ? <CompressorSide /> : machine === "absorption" ? <AbsorptionSide /> : <JetSide />}
    </svg>
  );
}

function Key({ color, children, line = false, opacity = 1 }: { color: string; children: string; line?: boolean; opacity?: number }): JSX.Element {
  return (
    <Group gap={5} wrap="nowrap">
      <Box style={{ width: 18, height: line ? 3 : 11, background: color, opacity, borderRadius: 2, flex: "none" }} />
      <Text size="xs">{children}</Text>
    </Group>
  );
}
const EnergyLegend = (): JSX.Element => (
  <><Key color={HEAT}>heat that drives the machine</Key><Key color={COLD}>cold: heat taken at the cold level</Key>
    <Key color={REJECT}>heat given to the cooling water</Key><Key color={WORK}>work</Key></>
);

export function ThreeMachinesFigure(): JSX.Element {
  return (
    <Frame id="three-machines" caption={"The same refrigerator three times.  Condenser, valve and evaporator stand in the same place in each drawing: the "
      + "difference is the right-hand side, which has one task, to take the cold vapor from the low pressure to the high one.  What crosses the dashed "
      + "line upwards is a vapor in the compressor machine, a liquid that holds the vapor in the absorption machine, and a vapor dragged by a jet of steam "
      + "in the steam jet machine.  Thick arrows are energy, thin arrows are fluids; the widths are not to scale."}>
      <Box style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: 12 }}>
        {(["compressor", "absorption", "jet"] as const).map((m) => (
          <Box key={m}><Text size="sm" fw={700} ta="center" mb={2}>{MACHINE_TITLE[m]}</Text><MachinePanel machine={m} /></Box>
        ))}
      </Box>
      <Group gap="md" mt={8} justify="center" data-legend="">
        <EnergyLegend /><Key color={INK} line>refrigerant</Key><Key color={SOLUTION} line>solution</Key>
        <Key color={SHADE} opacity={0.24}>high pressure</Key><Key color={SHADE} opacity={0.6}>boiler pressure, the highest</Key>
      </Group>
    </Frame>
  );
}

/** The absorption machine alone, at the paragraph that walks round its solution circuit. */
export function AbsorptionFigure(): JSX.Element {
  return (
    <Frame id="absorption" caption={"The absorption machine of the first figure.  The solution goes round between absorber and generator; the pump raises it as a liquid, and the "
      + "valve lets it down again.  Heat enters twice, at the evaporator and at the generator, and leaves twice, at the condenser and at the absorber."}>
      <MachinePanel machine="absorption" />
    </Frame>
  );
}

// ---- 2. the reversible bound: one Carnot machine drives the other ------------------------------

export function CarnotPairFigure({ r }: { r: RunResult | null | undefined }): JSX.Element {
  const t = boundTemperatures(r), f = boundFactors(t), z = reversibleHeatRatio(t);
  const W = f.engine ?? 0, U = 50;                      // U: units of the drawing per unit of heat from the source
  const Q = z ?? 0, w = W * U;
  const ex = 100, rx = 262, px = 372;                    // engine axis, refrigerator axis, the way of the work
  const bar = (x: number, y: number, len: number, color: string, name: string, v: number | undefined): JSX.Element => (
    <g><rect x={x} y={y} width={len} height={24} rx={3} fill={color} fillOpacity={0.22} stroke={color} />
      <T x={x + len / 2} y={y + 16} size={12} bold>{`${name}, ${g5(v)} K`}</T></g>
  );
  const machine = (x: number, y: number, len: number, a: string): JSX.Element => (
    <g><rect x={x - len / 2} y={y} width={len} height={38} rx={19} fill={PAPER} stroke={INK} strokeWidth={1.8} /><T x={x} y={y + 23} size={12} bold>{a}</T></g>
  );
  const V = { size: 13, bold: true } as const;
  return (
    <Frame id="carnot-pair" mark={<OriginMark of="page" arithmetic="the two factors of the table below, their product, and the two heats rejected by the first law of each machine" />}
      caption={"The reversible limit as two machines.  The engine at the left turns part of the heat of the source into work, and the refrigerator at "
      + "the right spends that work to raise heat from the cold level to the surroundings.  Arrow widths are to scale, for one unit of heat from the source.  "
      + "The work is the thinnest arrow and the cold the second widest: a little work moves much heat when the lift is short.  Hotter sources widen the work; a shorter lift "
      + "widens the cold that the same work moves.  The three levels stand in order of temperature, not to scale."}>
      <svg viewBox="0 0 400 350" style={wide(560)} role="img" aria-label="A Carnot engine between the heat source and the surroundings drives a Carnot refrigerator between the cold level and the surroundings, with arrows of heat and work to scale">
        {bar(8, 4, 184, HEAT, "heat source", t?.Tg)}
        {bar(8, 164, 344, REJECT, "surroundings", t?.T0)}
        {bar(172, 322, 180, COLD, "cold level", t?.Te)}
        <Energy kind="heat" from={[ex, 28]} to={[ex, 82]} w={U} color={HEAT} wing={false} />
        <Energy kind="reject" from={[ex, 120]} to={[ex, 164]} w={(1 - W) * U} color={REJECT} wing={false} />
        <polyline points={`${ex + 60},101 ${px},101 ${px},257 ${rx + 78},257`} fill="none" stroke={WORK} strokeWidth={w} strokeLinejoin="miter" data-energy="work" data-width={w} />
        <polygon points={`${rx + 64},257 ${rx + 80},${257 - w} ${rx + 80},${257 + w}`} fill={WORK} />
        <Energy kind="cold" from={[rx, 322]} to={[rx, 276]} w={Q * U} color={COLD} wing={false} />
        <Energy kind="reject" from={[rx, 238]} to={[rx, 188]} w={(Q + W) * U} color={REJECT} wing={false} />
        {machine(ex, 82, 120, "Carnot engine")}{machine(rx, 238, 128, "refrigerator")}
        <T x={134} y={52} anchor="start" {...V} fill={HEAT}>1 of heat</T>
        <T x={126} y={148} anchor="start" {...V} fill={DIM}>{`${g3(W ? 1 - W : null)} rejected`}</T>
        <T x={262} y={90} {...V} fill={WORK}>{`${g4(f.engine)} of work`}</T>
        <T x={194} y={218} anchor="end" {...V} fill={DIM}>{`${g3(z === null ? null : Q + W)} rejected`}</T>
        <T x={200} y={304} anchor="end" {...V} fill={COLD}>{`${g4(z)} of cold`}</T>
      </svg>
    </Frame>
  );
}

// ---- 3. a liquid is cheap to lift --------------------------------------------------------------

export function LiftFigure({ r }: { r: RunResult | null | undefined }): JSX.Element {
  const v = specificVolumes(r), wc = compressionPerKg(r), wp = pumpPerKg(r);
  const lo = state(r, VALVE.outlet).P, hi = state(r, VALVE.inlet).P;
  const A = 128, a = v ? A * Math.cbrt(v.liquid / v.vapor) : 0;      // edges of two cubes, one scale of length
  const mag = wc && wp ? Math.pow(10, Math.floor(Math.log10(wc / wp))) : 1;
  const ticks = niceTicks(0, wc ?? 1, 4), top = Math.max(wc ?? 1, ticks[ticks.length - 1]!), x0 = 12, len = 330;
  const X = (kJ: number): number => x0 + (kJ / top) * len;
  const cube = (x: number, y: number, s: number, color: string, id: string): JSX.Element => {
    const d = s * 0.3;                                                 // (x, y): the lower left corner of the front face
    return (
      <g data-cube={id} data-edge={s} stroke={color} strokeWidth={s > 10 ? 1.6 : 0} fill={color} strokeLinejoin="round">
        <rect x={x} y={y - s} width={s} height={s} fillOpacity={s > 10 ? 0.2 : 1} />
        <path d={`M${x},${y - s} l${d},${-d} h${s} l${-d},${d} Z`} fillOpacity={s > 10 ? 0.12 : 1} />
        <path d={`M${x + s},${y - s} l${d},${-d} v${s} l${-d},${d} Z`} fillOpacity={s > 10 ? 0.3 : 1} />
      </g>
    );
  };
  return (
    <Frame id="lift" mark={<OriginMark of="page" arithmetic="one over each density of the run, and each shaft power of the run over the mass flow" />}
      caption={"One kilogram of the same water crosses the same two pressures as a vapor and as a liquid.  The two volumes are cubes on one scale of "
      + "length, and the two works are bars on one scale of energy.  The work of a lift is the volume moved across the pressure rise, and the pressure rise is the same, so "
      + "the large cube costs the long bar.  The vapor shrinks on its way up, so the works differ by less than the two volumes do, and still by a factor that leaves the "
      + "pump's bar too thin to draw; the last bar is the pump's work magnified."}>
      <Box style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: 16, alignItems: "center" }}>
        <svg viewBox="0 0 360 236" style={wide(460)} role="img" aria-label="The volumes of one kilogram of cold vapor and of one kilogram of liquid water, drawn as cubes to one scale">
          {cube(20, 192, A, COLD, "vapor")}
          <T x={20} y={212} anchor="start" size={12} bold>1 kg of vapor</T><T x={20} y={228} anchor="start" size={12}>{`${g4(v?.vapor)} m³`}</T>
          {cube(262, 192, a, INK, "liquid")}
          <line x1={264} y1={184} x2={264} y2={160} stroke={DIM} /><T x={264} y={152} size={11} fill={DIM}>on the same scale</T>
          <T x={220} y={212} anchor="start" size={12} bold>1 kg of liquid</T><T x={220} y={228} anchor="start" size={12}>{`${g4(v?.liquid)} m³`}</T>
          <line x1={10} x2={350} y1={193} y2={193} stroke={DIM} strokeWidth={1} />
          <T x={264} y={52} size={12} bold>the same lift for both</T>
          <T x={264} y={70} size={12}>{`from ${g5(lo)} Pa`}</T><T x={264} y={86} size={12}>{`to ${g5(hi)} Pa`}</T>
        </svg>
        <svg viewBox="0 0 360 236" style={wide(460)} role="img" aria-label="The work of the compressor and of the pump per kilogram, as bars on one scale, and the pump's bar magnified">
          <T x={x0 + 6} y={26} anchor="start" size={12} bold>{`compressor: ${g5(wc)} kJ/kg`}</T>
          <rect x={x0} y={34} width={X(wc ?? 0) - x0} height={26} fill={WORK} data-bar="compressor" />
          <T x={x0 + 6} y={90} anchor="start" size={12} bold>{`pump: ${g5(wp === null ? null : wp * 1000)} J/kg`}</T>
          <rect x={x0} y={98} width={X(wp ?? 0) - x0} height={26} fill={WORK} data-bar="pump" />
          <T x={x0 + 6} y={115} anchor="start" size={11} fill={DIM}>← a bar thinner than the line of the axis</T>
          <line x1={x0} x2={x0} y1={30} y2={130} stroke={INK} strokeWidth={1} />
          <line x1={x0} x2={x0 + len} y1={130} y2={130} stroke={INK} strokeWidth={1} />
          {ticks.map((k) => <g key={k}><line x1={X(k)} x2={X(k)} y1={130} y2={135} stroke={INK} /><T x={X(k)} y={147} size={11}>{k}</T></g>)}
          <T x={x0 + len} y={162} anchor="end" size={11} fill={DIM}>work, kJ/kg</T>
          <T x={x0 + 6} y={186} anchor="start" size={12} bold>{`the pump's bar, ${mag.toLocaleString("en-US").replace(/,/g, " ")} times wider`}</T>
          <rect x={x0} y={194} width={X((wp ?? 0) * mag) - x0} height={26} fill={WORK} fillOpacity={0.55} stroke={WORK} strokeDasharray="4 3" data-bar="pump-magnified" />
        </svg>
      </Box>
    </Frame>
  );
}

// ---- 4. the ejector in section, over its two profiles --------------------------------------------

export function EjectorFigure(): JSX.Element {
  const guides = [66, 92, 186, 236, 352];
  const zones: readonly (readonly [number, string])[] = [[42, "nozzle"], [139, "mixing"], [211, "throat"], [294, "diffuser"]];
  const yp = { motive: 176, cond: 208, evap: 262 };
  const line = (d: string, color: string, dash?: string): JSX.Element => <path d={d} fill="none" stroke={color} strokeWidth={2.2} strokeDasharray={dash} />;
  return (
    <Frame id="ejector" caption={"The ejector in section, and under it the pressure and the velocity along its axis.  The nozzle spends the pressure of the motive steam on velocity: past its "
      + "throat the steam is faster than sound and its pressure is a little below that of the evaporator, so the cold vapor flows in.  The jet and the vapor share their momentum in the mixing "
      + "section.  A shock near the end of the throat and the diffuser turn the velocity back into pressure, up to the condenser.  The profiles are qualitative: they show rises, falls and their "
      + "order, and the axes carry no scale."}>
      <svg viewBox="0 0 360 412" style={wide(580)} role="img" aria-label="Section of a steam ejector above qualitative profiles of pressure and velocity along its axis">
        <defs><linearGradient id="cold-ejector-mix" x1="0" x2="1"><stop offset="0" stopColor={HEAT} stopOpacity={0.42} /><stop offset="1" stopColor={SHADE} stopOpacity={0.42} /></linearGradient></defs>
        {guides.map((x) => <line key={x} x1={x} x2={x} y1={128} y2={390} stroke={DIM} strokeOpacity={0.55} strokeDasharray="2 4" />)}
        {/* the fluids */}
        <path d="M36,44 L52,44 L52,22 L84,22 L84,44 L112,44 L186,64 L186,96 L112,116 L36,116 Z" fill={COLD} fillOpacity={0.2} />
        <path d="M4,66 L46,66 L66,75 L92,69 L186,64 L236,64 L352,42 L352,118 L236,96 L186,96 L92,91 L66,85 L46,94 L4,94 Z" fill="url(#cold-ejector-mix)" />
        {/* the walls */}
        <g fill="none" stroke={INK} strokeWidth={2} strokeLinejoin="round">
          <path d="M36,66 L36,44 L52,44 L52,22 M84,22 L84,44 L112,44 L186,64 L236,64 L352,42" />
          <path d="M36,94 L36,116 L112,116 L186,96 L236,96 L352,118" />
          <path d="M4,66 L46,66 L66,75 L92,69 M4,94 L46,94 L66,85 L92,91" />
        </g>
        <Pipe pts={[[8, 80], [42, 80]]} color={HEAT} width={2.6} /><Pipe pts={[[98, 80], [164, 80]]} color={HEAT} width={2.6} />
        <Pipe pts={[[68, 8], [68, 58]]} color={COLD} width={2.6} /><Pipe pts={[[100, 56], [134, 64]]} color={COLD} width={2} /><Pipe pts={[[100, 104], [134, 96]]} color={COLD} width={2} />
        <Pipe pts={[[300, 80], [348, 80]]} width={2.6} />
        <line x1={222} x2={222} y1={64} y2={96} stroke={SHOCK} strokeWidth={3} data-shock="" />
        <line x1={222} x2={222} y1={148} y2={390} stroke={SHOCK} strokeOpacity={0.7} strokeDasharray="5 3" />
        <T x={222} y={56} size={11} fill={SHOCK} bold>shock</T>
        <T x={76} y={14} anchor="start" size={11} fill={COLD} bold>cold vapor from the evaporator</T>
        <T x={2} y={34} anchor="start" size={10.5} fill={HEAT} bold>motive</T><T x={2} y={46} anchor="start" size={10.5} fill={HEAT} bold>steam</T>
        <T x={356} y={32} anchor="end" size={11} bold>to the condenser</T>
        {zones.map(([x, n]) => <T key={n} x={x} y={141} size={11} bold>{n}</T>)}
        {/* pressure */}
        <T x={10} y={160} anchor="start" size={12} bold>pressure</T>
        <line x1={6} x2={6} y1={164} y2={274} stroke={INK} /><line x1={6} x2={354} y1={274} y2={274} stroke={INK} />
        <line x1={236} x2={354} y1={yp.cond} y2={yp.cond} stroke={DIM} strokeDasharray="5 4" /><T x={350} y={yp.cond - 6} anchor="end" size={11} fill={DIM}>condenser</T>
        <line x1={6} x2={354} y1={yp.evap} y2={yp.evap} stroke={DIM} strokeDasharray="5 4" /><T x={350} y={yp.evap - 5} anchor="end" size={11} fill={DIM}>evaporator</T>
        {line(`M6,${yp.motive} L40,${yp.motive} C56,${yp.motive} 60,200 66,218 C72,240 80,267 94,267`, HEAT)}
        {line(`M66,${yp.evap} C78,${yp.evap} 84,267 94,267`, COLD)}
        {line(`M94,267 L218,267 L225,232 L236,227 C270,214 310,${yp.cond} 352,${yp.cond}`, INK)}
        <T x={97} y={196} anchor="start" size={11} fill={HEAT} bold>motive steam</T>
        {/* velocity */}
        <T x={10} y={294} anchor="start" size={12} bold>velocity</T>
        <line x1={6} x2={6} y1={298} y2={390} stroke={INK} /><line x1={6} x2={354} y1={390} y2={390} stroke={INK} />
        {line("M6,384 L40,384 C54,383 62,364 66,350 C72,326 80,308 94,308 C126,308 150,328 186,330", HEAT)}
        {line("M66,386 C90,384 98,372 112,364 C140,347 160,332 186,330", COLD)}
        {line("M186,330 L218,331 L225,366 L236,368 C270,378 310,383 352,384", INK)}
        <circle cx={66} cy={350} r={3.6} fill={HEAT} /><T x={60} y={346} anchor="end" size={10.5} fill={HEAT} bold>speed</T><T x={60} y={358} anchor="end" size={10.5} fill={HEAT} bold>of sound</T>
        <T x={104} y={303} anchor="start" size={11} fill={HEAT} bold>motive steam</T><T x={181} y={372} anchor="end" size={11} fill={COLD} bold>cold vapor</T>
        <T x={246} y={362} anchor="start" size={11} bold>mixture slows</T>
        <T x={354} y={406} anchor="end" size={11} fill={DIM}>distance along the axis</T>
      </svg>
    </Frame>
  );
}

// ---- 5. the bound, live -------------------------------------------------------------------------

/** The three temperatures the reader sets; `def` is the example of the page (the test holds it to boundTemperatures). */
export const TG_KNOB = { id: "Tg", label: "heat source \\(T_\\mathrm{g}\\)", unit: "°C", min: 60, max: 200, step: 1, def: 127.15,
  why: "the temperature at which the heat is taken; the example is the low-pressure steam record" } as const;
export const T0_KNOB = { id: "T0", label: "surroundings \\(T_0\\)", unit: "°C", min: 25, max: 40, step: 0.5, def: 35,
  why: "the temperature at which heat is rejected; the example is the cooling-water return" } as const;
export const TE_KNOB = { id: "Te", label: "cold level \\(T_\\mathrm{e}\\)", unit: "°C", min: -10, max: 10, step: 0.5, def: 5,
  why: "the temperature at which the cold is taken in; the example is the evaporator of the run" } as const;
const C = (K: number): number => Number((K - KELVIN).toFixed(2));

export function BoundPlot({ r }: { r: RunResult | null | undefined }): JSX.Element {
  const example = boundTemperatures(r);
  const [set, setSet] = useState<Partial<BoundTemperatures>>({});
  const t: BoundTemperatures | null = example && { ...example, ...set };
  const z = reversibleHeatRatio(t), zx = reversibleHeatRatio(example), f = boundFactors(t);
  const moved = Object.keys(set).length > 0;
  //  the frame holds the largest bound of the controls, so the curve moves and the axis stands still
  const most = reversibleHeatRatio({ Tg: TG_KNOB.max + KELVIN, T0: T0_KNOB.min + KELVIN, Te: TE_KNOB.max + KELVIN })!;
  const x0 = 34, x1 = 350, y0 = 214, y1 = 14, ymax = Math.ceil(most);
  const X = (Tg: number): number => x0 + ((Tg - KELVIN - TG_KNOB.min) / (TG_KNOB.max - TG_KNOB.min)) * (x1 - x0);
  const Y = (v: number): number => y0 - (v / ymax) * (y0 - y1);
  const curve = (b: BoundTemperatures): string => {
    const pts: string[] = [];
    for (let c = TG_KNOB.min; c <= TG_KNOB.max; c += 2) {
      const v = reversibleHeatRatio({ ...b, Tg: c + KELVIN });
      if (v !== null) pts.push(`${X(c + KELVIN).toFixed(1)},${Y(v).toFixed(1)}`);
    }
    return pts.join(" ");
  };
  const knob = (k: typeof TG_KNOB | typeof T0_KNOB | typeof TE_KNOB): JSX.Element => (
    <KnobSlider knob={k} value={t ? C(t[k.id]) : k.def} onChange={(v) => setSet((s) => ({ ...s, [k.id]: Math.min(k.max, Math.max(k.min, v)) + KELVIN }))} />
  );
  return (
    <Frame id="bound-plot" mark={<OriginMark of="page" arithmetic="the equation of the bound, the same function as the table" />}
      caption={"The reversible bound against the temperature of the source, for the surroundings and the cold level of the controls.  The curve starts at zero where the "
      + "source is no warmer than the surroundings and rises with it, each degree adding less than the one before.  In the example, water a little below its normal boiling point still has a "
      + "bound above one.  A warmer cold level or cooler surroundings lift the whole curve, and the closer the two are, the more they lift it.  The hollow mark and the dashed curve are the example of the page."}>
      <Box style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))", gap: 16, alignItems: "center" }}>
        <Box style={{ minWidth: 0 }}>
          {knob(TG_KNOB)}<Box mt={8}>{knob(T0_KNOB)}</Box><Box mt={8}>{knob(TE_KNOB)}</Box>
          <Text size="sm" mt={10} data-bound-readout="">
            Carnot factor of the source {g4(f.engine)}, times Carnot coefficient of cooling {g4(f.refrigerator)}, gives <Text span fw={700}>{g4(z)}</Text> units of cold per unit of heat.
          </Text>
          <Button size="compact-xs" variant="default" mt={6} disabled={!moved} onClick={() => setSet({})}>Back to the example of the page</Button>
        </Box>
        <svg viewBox="0 0 360 256" style={wide(520)} role="img" aria-label="The reversible heat ratio against the temperature of the heat source, with the set point and the example of the page">
          {niceTicks(0, ymax, 4).map((v) => <g key={v}><line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} stroke={DIM} strokeOpacity={0.25} /><T x={x0 - 6} y={Y(v) + 4} anchor="end">{v}</T></g>)}
          {niceTicks(TG_KNOB.min, TG_KNOB.max, 7).map((c) => <g key={c}><line x1={X(c + KELVIN)} x2={X(c + KELVIN)} y1={y0} y2={y0 + 4} stroke={INK} /><T x={X(c + KELVIN)} y={y0 + 17}>{c}</T></g>)}
          <line x1={x0} x2={x1} y1={y0} y2={y0} stroke={INK} /><line x1={x0} x2={x0} y1={y0} y2={y1} stroke={INK} />
          <T x={x1} y={y0 + 34} anchor="end" fill={DIM}>temperature of the heat source, °C</T>
          <T x={x0 + 8} y={y1 + 8} anchor="start" fill={DIM}>cold per unit of heat, reversible</T>
          {example && <polyline points={curve(example)} fill="none" stroke={DIM} strokeWidth={1.6} strokeDasharray="5 4" data-curve="example" />}
          {t && <polyline points={curve(t)} fill="none" stroke={COLD} strokeWidth={2.4} data-curve="set" />}
          {t && z !== null && <g><line x1={X(t.Tg)} x2={X(t.Tg)} y1={y0} y2={Y(z)} stroke={COLD} strokeDasharray="2 3" /><circle cx={X(t.Tg)} cy={Y(z)} r={5} fill={COLD} /></g>}
          {example && zx !== null && <g data-example={g4(zx)}><circle cx={X(example.Tg)} cy={Y(zx)} r={8} fill="none" stroke={INK} strokeWidth={1.6} />
            <T x={X(example.Tg) + 12} y={Y(zx) + 20} anchor="start">{`example: ${g4(zx)}`}</T></g>}
        </svg>
      </Box>
    </Frame>
  );
}

// ---- 6. the three machines on one scale ----------------------------------------------------------

export interface PaidRow { id: Machine | "reversible"; name: string; drive: string; paid: number | null; color: string }
/** What each machine pays per unit of cold: the reciprocal of the ratio the page's tables show. */
export function paidRows(r: RunResult | null | undefined): PaidRow[] {
  const inv = (v: number | null): number | null => (v !== null && v > 0 ? 1 / v : null);
  const steam = state(r, BOILER.outlet).T, t = boundTemperatures(r);
  return [
    { id: "compressor", name: "compressor", drive: "driven by shaft work", paid: inv(compressorCop(r)), color: WORK },
    { id: "absorption", name: "absorption, single stage", drive: `driven by water at ${g3(ABSORPTION_QUOTE.hotWater_C)} °C`, paid: inv(ABSORPTION_QUOTE.heatRatio), color: HEAT },
    { id: "jet", name: "steam jet", drive: `driven by steam at ${g3(steam === null ? null : steam - KELVIN)} °C`, paid: inv(jetHeatRatio(r)), color: HEAT },
    { id: "reversible", name: "reversible limit, paid in heat", drive: `steam at ${g3(t ? t.Tg - KELVIN : null)} °C`, paid: inv(reversibleHeatRatio(t)), color: HEAT },
  ];
}

export function RejectedHeatFigure({ r }: { r: RunResult | null | undefined }): JSX.Element {
  const rows = paidRows(r), most = Math.max(...rows.map((x) => 1 + (x.paid ?? 0)));
  const ticks = niceTicks(0, Math.ceil(most), 6), x0 = 10, len = 304, top = Math.ceil(most);
  const X = (v: number): number => x0 + (v / top) * len;
  const y = (i: number): number => 22 + i * 58, foot = y(rows.length) - 14;
  return (
    <Frame id="rejected-heat" mark={<OriginMark of="page" arithmetic="one, plus one over the ratio of each machine in the tables of the chapter" />}
      caption={"What one unit of cold costs, and what the cooling water receives for it.  Each bar starts with the same unit of cold; the second part is what the machine is "
      + "paid; by the first law the whole bar is the heat that goes to the cooling water.  The part paid in work and the parts paid in heat are not of equal worth, but the lengths of the "
      + `bars compare directly, and they size the cooling tower.  The absorption bar is a typical machine of the literature (${ABSORPTION_QUOTE.reference}, ${ABSORPTION_QUOTE.table}), at the conditions of `
      + `that source; the steam jet rests on the hand model of the ejector, and with the engine's ejector unit its bar would end at ${g3(1 + 1 / (unitJetHeatRatio(r) ?? NaN))}, still the longest; the work of the small pumps is left out.`}>
      <svg viewBox={`0 0 360 ${foot + 40}`} style={wide(640)} role="img" aria-label="Bars of the heat rejected per unit of cold by the compressor machine, the absorption machine, the steam jet machine and the reversible limit">
        {ticks.map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={foot} y2={foot + 4} stroke={INK} /><T x={X(v)} y={foot + 17}>{v}</T></g>)}
        <line x1={x0} x2={x0 + len} y1={foot} y2={foot} stroke={INK} />
        <T x={x0 + len} y={foot + 34} anchor="end" fill={DIM}>heat to the cooling water per unit of cold</T>
        {rows.map((m, i) => (
          <g key={m.id} data-paid={m.id} opacity={m.id === "reversible" ? 0.65 : 1}>
            <T x={x0} y={y(i)} anchor="start" size={11.5}><tspan fontWeight={700}>{m.name}</tspan>{`, ${m.drive}`}</T>
            <rect x={X(0)} y={y(i) + 6} width={X(1) - X(0)} height={22} fill={COLD} />
            <rect x={X(1)} y={y(i) + 6} width={X(m.paid ?? 0) - X(0)} height={22} fill={m.color} />
            <T x={X(1 + (m.paid ?? 0)) + 5} y={y(i) + 21} anchor="start" bold>{g3(m.paid === null ? null : 1 + m.paid)}</T>
          </g>
        ))}
      </svg>
      <Group gap="md" mt={4} justify="center"><Key color={COLD}>cold, one unit</Key><Key color={HEAT}>paid in heat</Key><Key color={WORK}>paid in work</Key></Group>
    </Frame>
  );
}
