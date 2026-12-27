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
  The decision of the ultrafiltration plant (C1092): the area for the time
  allowed and the wash water of a batch, both against the concentration C_D at
  which the washing begins, on panels that share C_D.  Every number is
  plantPlan's (ufPlantModel.ts: the gel law integrated by the page); the cost
  panel appears when the reader has filled the cost sheet.
\*---------------------------------------------------------------------------*/

import { useMemo } from "react";
import { Box, Group, Stack, Text } from "@mantine/core";

import { OriginMark } from "../origin.js";
import { useNarrowViewport } from "../methodsChrome.js";
import { PALETTE } from "./UfBench.js";
import { cgOverE, declaredCg, type UfRun } from "./ufBenchModel.js";
import { chooseCD, costSheet, plantPlan, type CostInputs, type PlantInputs } from "./ufPlantModel.js";

const g3 = (v: number): string => (Number.isFinite(v) ? String(Number(v.toPrecision(3))) : "—");
const g2 = (v: number): string => String(Number(v.toPrecision(2)));

export interface Decision {
  Cs: number; Ce: number; atS: { A: number; W: number }; atE: { A: number; W: number };
  /** percent: area saved and wash water added by stopping at C* instead of c_g/e */
  lessArea: number; moreWater: number;
}

/** The two marks and what lies between them. */
export function decisionAt(i: PlantInputs, run: UfRun): Decision {
  const Cs = chooseCD("total", i, 0, run), Ce = Math.max(cgOverE(declaredCg(run)), i.C0_gL);
  const s = plantPlan(i, Cs, run), e = plantPlan(i, Ce, run);
  return { Cs, Ce, atS: { A: s.A_req_m2, W: s.water_L }, atE: { A: e.A_req_m2, W: e.water_L },
    lessArea: (1 - s.A_req_m2 / e.A_req_m2) * 100, moreWater: (s.water_L / e.water_L - 1) * 100 };
}

/** Cost of a kilogram of polymer against C_D, and the C_D where it is lowest; null until the sheet is complete. */
export function costCurve(i: PlantInputs, c: CostInputs, Cs: readonly number[], run: UfRun): { pts: { x: number; y: number }[]; best: { x: number; y: number } } | null {
  const pts = Cs.map((x) => ({ x, y: costSheet(plantPlan(i, x, run), c).perKg ?? NaN }));
  if (!pts.every((p) => Number.isFinite(p.y))) return null;
  return { pts, best: pts.reduce((a, b) => (b.y < a.y ? b : a)) };
}

export const gridOfCD = (i: PlantInputs, run: UfRun): number[] => {
  const lo = Math.max(i.C0_gL * 1.02, Math.min(20, chooseCD("total", i, 0, run) * 0.7)), hi = declaredCg(run) * (2 / 3);
  return Array.from({ length: 91 }, (_, j) => lo + ((hi - lo) * j) / 90);
};

interface Panel { key: string; title: string; color: string; pts: { x: number; y: number }[]; yr: [number, number]; dots: { x: number; y: number; label: string; left?: boolean }[] }

function tickList(lo: number, hi: number, n: number): number[] {
  const raw = (hi - lo) / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toPrecision(10)));
  return out;
}

function Stacked({ panels, marks, xr }: { panels: readonly Panel[]; marks: readonly { x: number; label: string; color: string; left?: boolean }[]; xr: [number, number] }): JSX.Element {
  const narrow = useNarrowViewport();
  const W = narrow ? 360 : 560, L = 44, R = 14, T = 24, PH = narrow ? 128 : 150, gap = 34, B = 40, H = T + panels.length * (PH + gap) - gap + B + 18;
  const X = (x: number): number => L + ((x - xr[0]) / (xr[1] - xr[0])) * (W - L - R);
  const ink = "var(--mantine-color-text)", grid = "var(--mantine-color-default-border)";
  const halo = { stroke: "var(--mantine-color-body)", strokeWidth: 3, style: { paintOrder: "stroke" } } as const;
  const last = T + 18 + panels.length * (PH + gap) - gap;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W * 1.1, display: "block" }} role="img" data-uf-decision-plot={panels.length}
      aria-label={`${panels.map((p) => p.title).join("; ")}, against the concentration at which the washing begins`}>
      {panels.map((p, k) => {
        const y0 = T + 18 + k * (PH + gap), Y = (y: number): number => y0 + PH - ((y - p.yr[0]) / (p.yr[1] - p.yr[0])) * PH;
        return (
          <g key={p.key} data-uf-panel={p.key}>
            <text x={L} y={y0 - 7} fontSize={12} fontWeight={700} fill={ink}>{p.title}</text>
            {tickList(xr[0], xr[1], 5).map((t) => <line key={t} x1={X(t)} x2={X(t)} y1={y0} y2={y0 + PH} stroke={grid} strokeWidth={0.6} />)}
            {tickList(p.yr[0], p.yr[1], 4).map((t) => (
              <g key={`y${t}`}><line x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} stroke={grid} strokeWidth={0.6} />
                <text x={L - 5} y={Y(t) + 4} fontSize={11} textAnchor="end" fill={ink}>{t}</text></g>
            ))}
            <rect x={L} y={y0} width={W - L - R} height={PH} fill="none" stroke={ink} strokeWidth={0.8} />
            {marks.map((m) => <line key={m.label} x1={X(m.x)} x2={X(m.x)} y1={y0} y2={y0 + PH} stroke={m.color} strokeWidth={1.4} strokeDasharray="5 3" />)}
            <polyline fill="none" stroke={p.color} strokeWidth={2} points={p.pts.filter((q) => q.y <= p.yr[1]).map((q) => `${X(q.x).toFixed(1)},${Y(q.y).toFixed(1)}`).join(" ")} />
            {p.dots.map((d) => (
              <g key={d.label}><circle cx={X(d.x)} cy={Y(d.y)} r={4.5} fill={p.color} />
                <text x={X(d.x) + (d.left ? -7 : 7)} y={Y(d.y) + (d.left ? 17 : -8)} textAnchor={d.left ? "end" : "start"} fontSize={12} fontWeight={700} fill={ink} {...halo}>{d.label}</text></g>
            ))}
          </g>
        );
      })}
      {marks.map((m) => <text key={m.label} x={X(m.x) + (m.left ? -3 : 3)} y={13} textAnchor={m.left ? "end" : "start"} fontSize={12} fill={ink}>{m.label}</text>)}
      {marks.map((m) => <line key={`t${m.label}`} x1={X(m.x)} x2={X(m.x)} y1={3} y2={17} stroke={m.color} strokeWidth={1.4} strokeDasharray="5 3" />)}
      {tickList(xr[0], xr[1], 5).map((t) => <text key={t} x={X(t)} y={last + 14} fontSize={11} textAnchor="middle" fill={ink}>{t}</text>)}
      <text x={(L + W - R) / 2} y={last + 32} fontSize={12} textAnchor="middle" fill={ink}>C_D, polymer when the washing begins, g/L</text>
    </svg>
  );
}

export function DecisionSection({ hand, valid, cost, run }: { hand: PlantInputs; valid: boolean; cost: CostInputs; run: UfRun }): JSX.Element {
  const key = JSON.stringify([hand, cost, valid]);
  const m = useMemo(() => {
    if (!valid) return null;
    const grid = gridOfCD(hand, run), d = decisionAt(hand, run), plans = grid.map((x) => plantPlan(hand, x, run));
    return { grid, d, area: plans.map((p) => ({ x: p.CD, y: p.A_req_m2 })), water: plans.map((p) => ({ x: p.CD, y: p.water_L })), money: costCurve(hand, cost, grid, run) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the three inputs written out
  }, [key, run]);
  if (!m) return <Text size="sm" c="dimmed" data-uf-decision="">The figure needs inputs with more than one diavolume.</Text>;
  const { d, grid, money } = m;
  const cap = (pts: readonly { y: number }[], at: number): number => Math.min(Math.max(...pts.map((p) => p.y)) * 1.05, at * 2.2);
  const panels: Panel[] = [
    { key: "area", title: `membrane area for ${g3(hand.budget_h)} h, m²`, color: PALETTE[0]!, pts: m.area, yr: [0, cap(m.area, d.atE.A)],
      dots: [{ x: d.Cs, y: d.atS.A, label: g3(d.atS.A), left: true }, { x: d.Ce, y: d.atE.A, label: g3(d.atE.A) }] },
    { key: "water", title: "wash water per batch, L", color: PALETTE[1]!, pts: m.water, yr: [0, cap(m.water, d.atS.W)],
      dots: [{ x: d.Cs, y: d.atS.W, label: g3(d.atS.W), left: true }, { x: d.Ce, y: d.atE.W, label: g3(d.atE.W) }] },
  ];
  if (money) {
    const hi = Math.max(...money.pts.filter((p) => p.x >= Math.min(40, d.Cs)).map((p) => p.y)), lo = money.best.y, pad = Math.max(hi - lo, lo * 1e-3) * 0.35;
    panels.push({ key: "cost", title: "cost, EUR/kg (axis not from zero)", color: PALETTE[3]!, pts: money.pts, yr: [lo - pad, hi + pad * 0.3],
      dots: [{ x: money.best.x, y: money.best.y, label: "lowest" }] });
  }
  return (
    <Stack gap="sm" data-uf-decision="">
      <Text size="sm" data-uf-decision-text="">
        Stopping at C* = {g3(d.Cs)} g/L instead of c_g/e = {g3(d.Ce)} g/L saves {g2(d.lessArea)} % of the membrane area
        ({g3(d.atS.A)} m² against {g3(d.atE.A)}) and takes {g2(d.moreWater)} % more wash water ({g3(d.atS.W)} L per batch against {g3(d.atE.W)}).
        The area is flat near its lowest point.  The water is not: it falls all the way.  A plant that pays for its water, or for treating it,
        therefore stops later than C*, and pays almost nothing in area for it.
      </Text>
      <Box><Stacked panels={panels} marks={[{ x: d.Cs, label: `C* ${g3(d.Cs)}`, color: PALETTE[4]!, left: true }, { x: d.Ce, label: `c_g/e ${g3(d.Ce)}`, color: PALETTE[5]! }]} xr={[grid[0]!, grid[90]!]} /></Box>
      <Group gap={8} align="center">
        <Text size="sm" data-uf-decision-cost={money ? "shown" : "wanted"}>
          {money ? `With the factors typed in the cost sheet, a kilogram of polymer costs least at C_D = ${g3(money.best.x)} g/L.`
            : "How far to go is a question of prices.  The cost sheet below decides it: once it is filled, a third panel appears here with the cost per kilogram."}
        </Text>
        <OriginMark of={["page", "assumption"]}
          arithmetic="area = (m/(k t)) [∫ dC/(C² ln(c_g/C)) + N/(C_D ln(c_g/C_D))], without the margin; wash water = N m/C_D; the inputs are those of the plant section"
          note="the area counts the salt rejection set above; the run of the plant section is sized with R_s = 0, so its area is a little smaller and its time a little longer"
          assumed="k and c_g do not change with the concentration reached or with the area" />
      </Group>
    </Stack>
  );
}
