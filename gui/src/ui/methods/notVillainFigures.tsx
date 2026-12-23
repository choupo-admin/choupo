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
  notVillainFigures -- the two figures of the chapter `column-exergy-heat-pump`
  (BACKLOG C1030): the heat-pump loop around the reboiler with its heats and its
  work drawn as arrows of one scale, and the exergy bought, lost and needed as bars
  of one scale.  Every number is a return of notVillainFacts; pixel positions only.
\*---------------------------------------------------------------------------*/

import { Box, Text } from "@mantine/core";

import { NV_TABLE, coilKW, etaIIPct, exergyBoughtKW, gold, steamExergyKW, subcoolerKW, trimKW, workKW } from "./notVillainFacts.js";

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

const HEAT = "var(--mantine-color-orange-7)", COOL = "var(--mantine-color-gray-6)", WORK = "var(--mantine-color-violet-6)", LOST = "var(--mantine-color-red-6)", USE = "var(--mantine-color-teal-6)";
const kW = (v: number): string => `${v.toFixed(0)} kW`;
/** Pixels per kilowatt of the arrows of the loop. */
export const LOOP_SCALE = 3.2e-3;

export function HeatPumpLoopFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const t = (u: string, k: string): string => `${gold("after", "kpi", u, k).toFixed(1)} K`, w = (v: number): number => v * LOOP_SCALE;
  return (
    <Figure id="heat-pump-loop" mark={mark}
      caption={`The width of the three heat arrows and of the work arrow is to one scale; the layout is schematic. The overhead vapor is too cold to boil the bottoms, by the ${(gold("before", "kpi", "splitter", "T_bottom") - gold("before", "kpi", "splitter", "T_top")).toFixed(1)} K between the ends of the column. The compressor raises it until it condenses above the temperature of the reboiler, and the heat it gives there is, for the most part, latent heat that went to the condenser before. The work pays only for the rise in temperature, and the steam covers what is left.`}>
      <Panel w={410} h={372} label={`Column with a heat pump: ${kW(workKW())} of work lets the overhead vapor deliver ${kW(coilKW())} to the reboiler, steam adds ${kW(trimKW())}, and the subcooler gives ${kW(subcoolerKW())} to cooling`}>
        <rect x={42} y={58} width={56} height={196} rx={18} fill={PAPER} stroke={INK} strokeWidth={1.6} />
        {[92, 120, 148, 176, 204].map((y) => <line key={y} x1={42} x2={98} y1={y} y2={y} stroke={DIM} strokeWidth={0.9} />)}
        <Arrow pts={[[4, 162], [40, 162]]} /><T x={4} y={154}>feed</T>
        <Arrow pts={[[70, 58], [70, 28], [336, 28], [336, 88]]} /><T x={104} y={20}>overhead vapor, {t("splitter", "T_top")}</T>
        <circle cx={336} cy={106} r={18} fill={PAPER} stroke={INK} strokeWidth={1.6} /><path d="M326,120 L330,90 M346,120 L342,90" stroke={INK} strokeWidth={1.6} fill="none" /><T x={310} y={96} anchor="end" bold>compressor</T>
        <Arrow flow="work" pts={[[402, 106], [357, 106]]} color={WORK} width={w(workKW())} /><T x={406} y={76} anchor="end" fill={WORK}>work</T><T x={406} y={91} anchor="end" fill={WORK}>{kW(workKW())}</T>
        <Arrow pts={[[336, 124], [336, 291], [304, 291]]} /><T x={344} y={200}>{t("mvrCompressor", "T_out")}</T>
        <rect x={206} y={272} width={96} height={38} rx={6} fill={PAPER} stroke={INK} strokeWidth={1.6} /><T x={254} y={288} anchor="middle" bold>coil</T><T x={254} y={303} anchor="middle">{t("reboilerCoil", "T_out")}</T>
        <Arrow pts={[[254, 272], [254, 236]]} /><path d="M246,216 L262,216 L246,236 L262,236 z" fill={PAPER} stroke={INK} strokeWidth={1.6} /><T x={268} y={231}>valve</T>
        <Arrow pts={[[254, 216], [254, 190]]} /><rect x={214} y={160} width={80} height={28} rx={6} fill={PAPER} stroke={INK} strokeWidth={1.6} /><T x={254} y={178} anchor="middle" bold>subcooler</T>
        <Arrow flow="subcooler" pts={[[214, 174], [152, 174]]} color={COOL} width={w(subcoolerKW())} /><T x={204} y={196} anchor="end" fill={DIM}>to cooling</T><T x={204} y={211} anchor="end" fill={DIM}>{kW(subcoolerKW())}</T>
        <Arrow pts={[[254, 160], [254, 124], [150, 124], [150, 76], [100, 76]]} /><T x={156} y={58}>reflux and distillate,</T><T x={156} y={73}>{t("refluxSubcooler", "T_out")}</T>
        <rect x={22} y={272} width={96} height={38} rx={6} fill={PAPER} stroke={INK} strokeWidth={1.6} /><path d="M56,254 L56,271" stroke={INK} strokeWidth={1.6} /><Arrow pts={[[84, 271], [84, 255]]} /><T x={70} y={288} anchor="middle" bold>reboiler</T><T x={70} y={303} anchor="middle">{t("splitter", "T_bottom")}</T>
        <Arrow flow="coil" pts={[[205, 291], [120, 291]]} color={HEAT} width={w(coilKW())} /><T x={162} y={262} anchor="middle" fill={HEAT} bold>{kW(coilKW())}</T>
        <Arrow flow="steam" pts={[[70, 352], [70, 312]]} color={HEAT} width={w(trimKW())} /><T x={84} y={344} fill={HEAT}>steam, {kW(trimKW())}</T>
      </Panel>
    </Figure>
  );
}

/** Pixels per kilowatt of exergy. */
export const EXERGY_SCALE = 0.142;

export function ExergyBarsFigure({ mark }: { mark?: React.ReactNode }): JSX.Element {
  const [b, a] = steamExergyKW(), buy = exergyBoughtKW(), eta = etaIIPct(), k = EXERGY_SCALE, x0 = 12, H = 24;
  const col = NV_TABLE.readme.destroyed_kW.column, need = NV_TABLE.readme.Wsepmin_kW;
  const part = (id: string, x: number, y: number, v: number, c: string, name: string): JSX.Element => (
    <g key={id}><rect data-exergy={id} x={x0 + x * k} y={y} width={v * k} height={H} fill={c} fillOpacity={0.45} stroke={PAPER} strokeWidth={0.8} />{v * k > 50 && <T x={x0 + (x + v / 2) * k} y={y + 16} anchor="middle" bold>{name}</T>}</g>
  );
  return (
    <Figure id="exergy-bars" mark={mark}
      caption="All bars to one scale of exergy. The two upper bars are what is bought, split into the part that the steam loses in falling to the temperature of the reboiler, the part of the steam that reaches the reboiler, and the work. The two lower bars stand for comparison and are no parts of the upper ones: the ledger of the column counts its streams and its cooling besides the heat of the reboiler, and takes each heat at the stream temperature that favors the column, so its bar is a lower bound. The heat pump shortens the red part, which lies outside the column; the column and the least work are the same before and after.">
      <Panel w={400} h={272} label={`Exergy bought before the heat pump, ${kW(buy[0])}, and after it, ${kW(buy[1])}, beside the ${kW(col)} the column destroys and the ${kW(need)} the separation needs at least`}>
        <T x={x0} y={18}><tspan fontWeight={700}>steam alone</tspan>: {kW(buy[0])} bought</T>
        {part("before-drop", 0, 26, b!.drop, LOST, kW(b!.drop))}{part("before-reaches", b!.drop, 26, b!.reaches, HEAT, kW(b!.reaches))}
        <T x={x0} y={64} fill={LOST}>lost in the drop</T><T x={x0 + (b!.drop + b!.reaches) * k} y={64} anchor="end" fill={HEAT}>reaches the reboiler</T>
        <T x={x0} y={94}><tspan fontWeight={700}>with the heat pump</tspan>: {kW(buy[1])} bought</T>
        {part("after-drop", 0, 102, a!.drop, LOST, kW(a!.drop))}{part("after-reaches", a!.drop, 102, a!.reaches, HEAT, kW(a!.reaches))}{part("after-work", a!.drop + a!.reaches, 102, workKW(), WORK, `${kW(workKW())} work`)}
        <T x={x0} y={140} fill={LOST}>{kW(a!.drop)} lost,</T><T x={x0 + 78} y={140} fill={HEAT}>{kW(a!.reaches)} reaches the reboiler</T>
        <line x1={x0} x2={388} y1={152} y2={152} stroke={LINE} />
        <T x={x0} y={174}>destroyed in the column, before and after</T>{part("column", 0, 182, col, COOL, kW(col))}
        <T x={x0} y={230}>least work of the separation</T>{part("least", 0, 238, need, USE, "")}<T x={x0 + need * k + 8} y={254}>{kW(need)}: {eta[0].toFixed(1)} % of the first bar, {eta[1].toFixed(1)} % of the second</T>
      </Panel>
    </Figure>
  );
}
