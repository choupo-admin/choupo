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
  clausGibbsFigures -- the two figures of the chapter `claus-gibbs` (BACKLOG C1030):
  the sulfur atoms followed from the acid gas through the furnace and the boiler,
  and the share of them that is elemental sulfur at equilibrium against the
  temperature.  Shares are sulfurShares of the run's mole fractions; pixel
  positions only.
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";

import { niceTicks } from "./axisTicks.js";
import { sulfurShares } from "./clausGibbsBench.js";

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

const H2S = "var(--mantine-color-blue-6)", SO2 = "var(--mantine-color-red-6)", SMALL = "var(--mantine-color-yellow-6)", RING = "var(--mantine-color-orange-7)", REST = "var(--mantine-color-gray-6)";

type Gas = Readonly<Record<string, number>>;
export type SulfurParts = Readonly<Record<"H2S" | "SO2" | "small" | "S8" | "rest", number>>;
/** PAGE: the shares of the sulfur atoms in H2S, SO2, the small molecules S and S2, the ring S8, and the other species. */
export function sulfurParts(y: Gas): SulfurParts {
  const s = new Map(sulfurShares(y).map((r) => [r.sp, r.share])), g = (k: string): number => s.get(k) ?? 0;
  const p = { H2S: g("H2S"), SO2: g("SO2"), small: g("S") + g("S2"), S8: g("S8") };
  return { ...p, rest: Math.max(0, 1 - p.H2S - p.SO2 - p.small - p.S8) };
}
/** PAGE: the share of the sulfur atoms that is elemental sulfur, whatever the molecule. */
export const elementalShare = (y: Gas): number => { const p = sulfurParts(y); return p.small + p.S8; };
const pc = (v: number): string => `${(100 * v).toFixed(1)} %`;
const PARTS = [["H2S", "H₂S", H2S], ["SO2", "SO₂", SO2], ["small", "S₂", SMALL], ["S8", "S₈", RING], ["rest", "others", REST]] as const;

export interface GasAt { T: number; y: Gas }

export function SulfurAtomsFigure({ acid, furnace, boiler, mark }: { acid: GasAt; furnace: GasAt; boiler: GasAt; mark?: React.ReactNode }): JSX.Element {
  const left = 12, w = 376, rows = [
    { id: "acid", name: "acid gas", at: acid, y: 22 }, { id: "furnace", name: "out of the furnace", at: furnace, y: 128 }, { id: "boiler", name: "out of the boiler", at: boiler, y: 234 },
  ];
  return (
    <Figure id="sulfur-atoms" mark={mark}
      caption={`One hundred sulfur atoms followed through the thermal stage; every bar has the same length, because the atoms are conserved, and its parts are to scale. The furnace turns ${pc(elementalShare(furnace.y))} of them into elemental sulfur, nearly all as S₂. The boiler adds no oxygen and only cools the gas: the equilibrium at its temperature holds ${pc(elementalShare(boiler.y))} of them as elemental sulfur, ${pc(sulfurParts(boiler.y).S8)} in S₈ and ${pc(sulfurParts(boiler.y).small)} in the small molecules.`}>
      <Panel w={400} h={318} label={`Shares of the sulfur atoms by species in the acid gas, at the furnace outlet and at the boiler outlet: elemental sulfur goes from zero to ${pc(elementalShare(furnace.y))} and ${pc(elementalShare(boiler.y))}`}>
        {rows.map((r, i) => {
          const p = sulfurParts(r.at.y); let x = left;
          return (
            <g key={r.id} data-gas={r.id}>
              <T x={left} y={r.y - 6}><tspan fontWeight={700}>{r.name}</tspan>, {r.at.T.toFixed(0)} K</T>
              {PARTS.map(([k, name, c]) => {
                const x0 = x, d = p[k] * w; x += d;
                if (!(d > 0.05)) return null;
                return <g key={k}><rect data-part={k} x={x0} y={r.y} width={d} height={26} fill={c} fillOpacity={0.55} stroke={PAPER} strokeWidth={0.8} />
                  {d >= 40 && <><T x={x0 + d / 2} y={r.y + 17} anchor="middle" bold>{name}</T><T x={x0 + d / 2} y={r.y + 40} anchor="middle" fill={DIM} size={11}>{pc(p[k])}</T></>}</g>;
              })}
              <T x={left} y={r.y + 54} fill={DIM} size={11}>{PARTS.filter(([k]) => p[k] * w < 40 && p[k] > 0.0005).map(([k, name]) => `${name} ${pc(p[k])}`).join(", ")}</T>
              {i < 2 && <><Arrow pts={[[200, r.y + 60], [200, r.y + 84]]} /><T x={212} y={r.y + 76}>{i === 0 ? "furnace, with air" : "waste-heat boiler, no air"}</T></>}
            </g>
          );
        })}
        <T x={left} y={312} fill={DIM}>all bars: the same number of sulfur atoms</T>
      </Panel>
    </Figure>
  );
}

export function ElementalSulfurFigure({ sweep, furnace, set, mark }: { sweep: readonly GasAt[]; furnace: GasAt; set: number; mark?: React.ReactNode }): JSX.Element {
  const pts = sweep.map((p) => [p.T, elementalShare(p.y)] as Pt), e = elementalShare(furnace.y);
  const all = [...pts.map((p) => p[1]), e], lo = Math.max(0, Math.floor((Math.min(...all) - 0.03) * 10) / 10), hi = 1;
  const f = { left: 46, right: 388, top: 30, bottom: 226 }, T0 = 400, T1 = Math.max(1700, furnace.T + 60);
  const x = (t: number): number => f.left + ((t - T0) / (T1 - T0)) * (f.right - f.left), y = (v: number): number => f.bottom - ((v - lo) / (hi - lo)) * (f.bottom - f.top);
  const here = pts.find((p) => p[0] === set), low = pts.reduce((m, p) => (p[1] < m[1] ? p : m));
  return (
    <Figure id="elemental-sulfur" mark={mark}
      caption="Equilibrium share of the sulfur atoms that is elemental sulfur, in the gas phase alone: the nine boiler runs of the sweep and the furnace of the main run, at the air rate set. The band between the two is left open, as no run stands there. The curve has two branches with a minimum between them. On the hot branch the sulfur is S₂ and heat favors it: the furnace works there. On the cold branch the sulfur is S₈ and cooling favors it: a gas that is to give more sulfur after the furnace has to pass the minimum and react at a low temperature. How far it follows the equilibrium as it cools is a matter of rate, which this model leaves out.">
      <Panel w={400} h={270} label={`Share of the sulfur atoms that is elemental at equilibrium against temperature: it falls from ${pc(pts[0]![1])} at ${pts[0]![0]} K to a minimum of ${pc(low[1])} at ${low[0]} K; the furnace at ${furnace.T.toFixed(0)} K has ${pc(e)}`}>
        {niceTicks(lo, hi, 5).map((v) => <g key={v}><line x1={f.left} x2={f.right} y1={y(v)} y2={y(v)} stroke={LINE} strokeDasharray="2 4" /><T x={f.left - 6} y={y(v) + 4} anchor="end" fill={DIM}>{(100 * v).toFixed(0)}</T></g>)}
        <path d={`M${f.left},${f.top} L${f.left},${f.bottom} L${f.right},${f.bottom}`} fill="none" stroke={DIM} />
        {niceTicks(T0, T1, 6).map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1={f.bottom} y2={f.bottom + 5} stroke={DIM} /><T x={x(t)} y={f.bottom + 18} anchor="middle" fill={DIM}>{t}</T></g>)}
        <T x={(f.left + f.right) / 2} y={f.bottom + 36} anchor="middle" fill={DIM}>temperature of the gas, K</T><T x={4} y={14} fill={DIM}>sulfur atoms present as elemental sulfur, %</T>
        <path d={path(pts.map(([t, v]) => [x(t), y(v)] as Pt))} fill="none" stroke={RING} strokeWidth={2.2} />
        {pts.map(([t, v]) => <circle key={t} data-point={t} cx={x(t)} cy={y(v)} r={3.2} fill={RING} />)}
        {here && <><circle cx={x(here[0])} cy={y(here[1])} r={6.5} fill="none" stroke={INK} strokeWidth={1.8} /><T x={x(here[0]) + 11} y={y(here[1]) - 6}>boiler, {pc(here[1])}</T></>}
        <circle data-point="furnace" cx={x(furnace.T)} cy={y(e)} r={5} fill={SMALL} stroke={INK} strokeWidth={1.8} /><T x={x(furnace.T)} y={y(e) - 12} anchor="middle">furnace, {pc(e)}</T>
      </Panel>
    </Figure>
  );
}
