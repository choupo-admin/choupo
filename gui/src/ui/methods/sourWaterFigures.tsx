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
  sourWaterFigures -- the figure of the chapter `sour-water` (BACKLOG C1030): where
  each dissolved gas leaves the stripper, beside the charge that every stage liquid
  carries, stage by stage at one height.  The flows are F x_i of the run's three
  streams and the charges are z m of its profile; pixel positions only.
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";

import { niceTicks } from "./axisTicks.js";
import type { Profile } from "./sourWaterBench.js";

const INK = "var(--mantine-color-text)", DIM = "var(--mantine-color-dimmed)", PAPER = "var(--mantine-color-body)";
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

const AMMONIA = "var(--mantine-color-blue-6)", CARBON = "var(--mantine-color-teal-6)", SULFIDE = "var(--mantine-color-orange-7)";
const GASES = [["NH3", "NH₃", AMMONIA], ["CO2", "CO₂", CARBON], ["H2S", "H₂S", SULFIDE]] as const;

export interface ApparentStream { F: number; composition: Readonly<Record<string, number>> }
/** PAGE: the flow of an apparent component, kmol/h, from a molar flow in kmol/s and a mole fraction. */
export const gasFlow = (s: ApparentStream, id: string): number => s.F * 3600 * Math.max(0, s.composition[id] ?? 0);

/** PAGE: the charge each ion family of a stage carries, mol of charge per kilogram of water. */
export function stageCharges(p: Profile, j: number): { ammonium: number; carbonate: number; bisulfide: number } {
  const c = (n: string): number => { const v = p[n]?.[j]; return v !== undefined && Number.isFinite(v) ? v : 0; };
  return { ammonium: c("m_NH4"), carbonate: c("m_HCO3") + 2 * c("m_CO3"), bisulfide: c("m_HS") };
}
const g3 = (v: number): string => String(Number(v.toPrecision(3)));
const ROW = { y0: 62, dy: 30 } as const;

function Flows({ x, y, s, unit, per }: { x: number; y: number; s: ApparentStream; unit: string; per: number }): JSX.Element {
  return <g data-stream={unit}>{GASES.map(([id, name, c], i) => {
    const v = gasFlow(s, id);
    return <g key={id}><T x={x} y={y + i * 17 + 10}>{name}</T>
      <rect data-gas={id} x={x + 32} y={y + i * 17} width={v * per} height={11} fill={c} /><T x={x + 36 + v * per} y={y + i * 17 + 10} fill={DIM}>{v < 0.001 ? "0" : v.toFixed(2)}</T></g>;
  })}</g>;
}

export function StripperChargesFigure({ prof, feed, distillate, bottoms, mark }: {
  prof: Profile; feed: ApparentStream; distillate: ApparentStream; bottoms: ApparentStream; mark?: React.ReactNode;
}): JSX.Element {
  const N = prof.pH!.length, Y = (j: number): number => ROW.y0 + ROW.dy * j, foot = Y(N);
  const rows = Array.from({ length: N }, (_, j) => stageCharges(prof, j)), last = rows[N - 1]!;
  const most = Math.max(...rows.flatMap((r) => [r.ammonium, r.carbonate + r.bisulfide]));
  const mid = 186, k = 142 / most, per = 46 / Math.max(...[feed, distillate, bottoms].flatMap((s) => GASES.map(([id]) => gasFlow(s, id))));
  const ticks = niceTicks(0, most, 2).filter((v) => v > 0);
  return (
    <Figure id="stripper-charges" mark={mark}
      caption={`First, the flow of each dissolved gas in the feed, the distillate and the bottoms, kmol/h, bars to one scale. Then the charge the ions of each stage liquid carry, to one scale, at the height of its stage; the two sides are equal on every stage. By electroneutrality an ammonium ion leaves the liquid only together with a negative charge. With bicarbonate it can: ammonium and bicarbonate become ammonia, carbon dioxide and water, and the carbonate is gone within a few stages. The sulfide stays in the liquid, since the case declares no vapor for it, and holds its share of the ammonium: on the reboiler stage ${g3(last.ammonium)} mol/kg of ammonium faces ${g3(last.bisulfide)} mol/kg of bisulfide.`}>
      <Panel w={330} h={foot + 48} label="Stripper of eight stages with the feed on the second stage: the flows of ammonia, carbon dioxide and hydrogen sulfide in the feed, the distillate and the bottoms as bars">
        <T x={4} y={14} bold>Where each gas leaves, kmol/h</T>
        <rect x={132} y={Y(0) - 14} width={56} height={foot - Y(0) + 14} rx={16} fill={PAPER} stroke={INK} strokeWidth={1.6} />
        {rows.map((_, j) => <g key={j}>{j > 0 && <line x1={132} x2={188} y1={Y(j)} y2={Y(j)} stroke={INK} strokeWidth={0.9} />}<T x={160} y={Y(j) + 19} anchor="middle" fill={DIM}>{j + 1}</T></g>)}
        <Arrow pts={[[70, Y(1) + 15], [130, Y(1) + 15]]} /><T x={4} y={Y(1) + 19}>feed</T>
        <Flows x={4} y={Y(1) + 32} s={feed} unit="feed" per={per} />
        <Arrow pts={[[160, Y(0) - 14], [160, 28], [208, 28]]} /><T x={214} y={32}>distillate</T>
        <Flows x={214} y={42} s={distillate} unit="distillate" per={per} />
        <Arrow pts={[[160, foot], [160, foot + 14], [208, foot + 14]]} /><T x={214} y={foot + 18}>bottoms</T>
        <Flows x={214} y={foot - 54} s={bottoms} unit="bottoms" per={per} />
      </Panel>
      <Panel w={350} h={foot + 48} label="Charge of the ions of each stage liquid: ammonium on one side, bicarbonate with carbonate and bisulfide on the other, equal on every stage">
        <T x={mid - 8} y={14} anchor="end" bold>positive</T><T x={mid + 8} y={14} bold>negative</T>
        <T x={mid - 8} y={32} anchor="end" fill={AMMONIA}>ammonium</T><T x={mid + 8} y={32} fill={CARBON}>carbonate,</T><T x={mid + 72} y={32} fill={SULFIDE}>bisulfide</T>
        {rows.map((r, j) => (
          <g key={j} data-stage={j + 1}><T x={4} y={Y(j) + 19} fill={DIM}>{j + 1}</T>
            <rect data-ion="ammonium" x={mid - r.ammonium * k} y={Y(j) + 5} width={r.ammonium * k} height={20} fill={AMMONIA} />
            <rect data-ion="carbonate" x={mid} y={Y(j) + 5} width={r.carbonate * k} height={20} fill={CARBON} />
            <rect data-ion="bisulfide" x={mid + r.carbonate * k} y={Y(j) + 5} width={r.bisulfide * k} height={20} fill={SULFIDE} /></g>
        ))}
        <line x1={mid} x2={mid} y1={Y(0)} y2={foot + 4} stroke={INK} strokeWidth={1.4} />
        <line x1={mid - most * k} x2={mid + most * k} y1={foot + 4} y2={foot + 4} stroke={DIM} />
        {[...ticks.map((v) => -v), 0, ...ticks].map((v) => <g key={v}><line x1={mid + v * k} x2={mid + v * k} y1={foot + 4} y2={foot + 9} stroke={DIM} /><T x={mid + v * k} y={foot + 22} anchor="middle" fill={DIM}>{Math.abs(v)}</T></g>)}
        <T x={mid} y={foot + 40} anchor="middle" fill={DIM}>charge of the ions, mol per kg of water</T>
      </Panel>
    </Figure>
  );
}
