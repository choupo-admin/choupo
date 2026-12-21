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
  SteamCycleEquipmentTool -- the chapter "Inside the boiler, the condensers and
  the deaerator" (tool id `steam-cycle-equipment`; BACKLOG C1005, slice S2: no 3D
  scene, status live since 2026-12-21), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: read three machines of the steam cycle as the
  flowsheets of units the engine already solves, and see what their duties,
  temperatures, resistances, vent and residual oxygen say.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every number is a row of the
  recorded table (steamCycleEquipmentTable.json, written by
  bin/curate/c1005_steam_equipment_runs.py from native runs of the four shipped
  cases); a sum or a quotient is marked `page` and made by a named function of
  steamCycleEquipmentChapterFacts.ts.  The drawings are schematics.  The knobs
  choose RECORDED runs, not live ones.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, NativeSelect, SegmentedControl, Table, Text, Title, Group } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import type { Prediction } from "./lessonPredict.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { STEAM_EQUIPMENT_LIMITS, STEAM_EQUIPMENT_OPENING, STEAM_EQUIPMENT_STEPS } from "./steamCycleEquipmentLesson.js";
import { STEAM_EQUIPMENT_QUIZ } from "./steamCycleEquipmentQuiz.js";
import {
  FEEDWATER_T_K, OWN_GAS_PER_WATER, boilerRow, condenser02Row, condenser03Row, deaeratorRow, deaeratorRows, fmtPower,
} from "./steamCycleEquipmentFacts.js";
import {
  AIR_VALUES, CASES, COOLANT_VALUES, CROSSED_SENTENCE, GAS_VALUES, RESISTANCES, RESISTANCE_WORDS, SECTIONS, SHIPPED_AIR, SHIPPED_COOLANT_K,
  SHIPPED_STEAM_KMOL_H, STEAM_VALUES, airMoleFraction, controllingOf, crossedRow, dutyFraction, distribution, drainOverHotwell, exhaustingAreaM2,
  gapAtBoiling, isBoiler, largestResistance, latentFraction, problemRows, productSpread, rankineCheck, stoppedCoolants,
  sectionShares, stackMarginK, uaDtKW, waterDutyKW, zoneReduction, ventOverSteam, type Section,
} from "./steamCycleEquipmentChapterFacts.js";
import { BoilerGlass, CondenserAGlass, CondenserBGlass, DeaeratorGlass } from "./SteamEquipGlass.js";
import { residualVentProduct } from "./steamCycleEquipmentFacts.js";
import type { BoilerRow } from "./steamCycleEquipmentFacts.js";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4);
const sci = (v: number | null | undefined): string => (typeof v === "number" && Number.isFinite(v) ? v.toExponential(3) : "—");
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const INK = "currentColor";

const recorded = (c: string): EngineRun => ({ mode: "recorded", case: c, commit: "recorded table" });
const engineMark = (c: string, note: string): JSX.Element => <OriginMark of="engine" run={recorded(c)} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} note="the page's arithmetic on rows of the table" />;

export interface Knobs { gas: number; coolant: number; air: number; steam: number }
export const DEFAULT_KNOBS: Knobs = { gas: OWN_GAS_PER_WATER, coolant: SHIPPED_COOLANT_K, air: SHIPPED_AIR, steam: SHIPPED_STEAM_KMOL_H };

const gasRow = (k: Knobs): BoilerRow => boilerRow(k.gas) ?? boilerRow(OWN_GAS_PER_WATER)!;

// ---- the knobs ----------------------------------------------------------------------------------

function Knob({ label, children }: { label: string; children: React.ReactNode }): JSX.Element {
  return <Box><Text size="xs" c="dimmed">{label}</Text>{children}</Box>;
}
function GasKnob({ k, set }: { k: Knobs; set: (k: Knobs) => void }): JSX.Element {
  return (
    <Group gap="md" data-knobs="gas">
      <Knob label="gas per mole of water (recorded runs, at or above the floor)">
        <NativeSelect size="xs" value={String(k.gas)} data={GAS_VALUES.map((v) => ({ value: String(v), label: String(v) }))}
          onChange={(e) => set({ ...k, gas: Number(e.currentTarget.value) })} />
      </Knob>
    </Group>
  );
}
function CoolantKnob({ k, set }: { k: Knobs; set: (k: Knobs) => void }): JSX.Element {
  return (
    <Group gap="md" data-knobs="coolant">
      <Knob label="cooling-water inlet temperature, K (recorded runs)">
        <SegmentedControl size="xs" value={String(k.coolant)} data={COOLANT_VALUES.map((v) => ({ value: String(v), label: v.toFixed(2) }))}
          onChange={(v) => set({ ...k, coolant: Number(v) })} />
      </Knob>
    </Group>
  );
}
function AirKnob({ k, set }: { k: Knobs; set: (k: Knobs) => void }): JSX.Element {
  return (
    <Group gap="md" data-knobs="air">
      <Knob label="air in the steam, mole fraction (recorded runs)">
        <SegmentedControl size="xs" value={String(k.air)} data={AIR_VALUES.map((v) => ({ value: String(v), label: String(v) }))}
          onChange={(v) => set({ ...k, air: Number(v) })} />
      </Knob>
    </Group>
  );
}
function SteamKnob({ k, set }: { k: Knobs; set: (k: Knobs) => void }): JSX.Element {
  return (
    <Group gap="md" data-knobs="steam">
      <Knob label="steam to the deaerator, kmol/h (recorded runs)">
        <SegmentedControl size="xs" value={String(k.steam)} data={STEAM_VALUES.map((v) => ({ value: String(v), label: String(v) }))}
          onChange={(v) => set({ ...k, steam: Number(v) })} />
      </Knob>
    </Group>
  );
}

// ---- step 1: the round trip ---------------------------------------------------------------------

export function RoundTripFigure(): JSX.Element {
  const names = ["deaerator", "boiler", "turbine", "surface condenser"];
  const W = 640, H = 120, bw = 120, gap = (W - 4 * bw - 20) / 3, t = { fontSize: 11, fill: INK } as const;
  return (
    <Box data-figure="roundtrip" style={SCROLL}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ minWidth: 520 }} role="img" aria-label="Schematic of the water's round trip through four machines">
        <defs><marker id="se-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill={INK} /></marker></defs>
        {names.map((n, i) => {
          const x = 10 + i * (bw + gap);
          return (<g key={n}>
            <rect x={x} y={30} width={bw} height={46} fill="none" stroke={INK} strokeWidth={1.6} rx={4} />
            <text x={x + bw / 2} y={57} textAnchor="middle" {...t}>{n}</text>
            {i < 3 && <line x1={x + bw + 2} y1={53} x2={x + bw + gap - 4} y2={53} stroke={INK} strokeWidth={1.4} markerEnd="url(#se-arrow)" />}
          </g>);
        })}
        <path d={`M ${10 + 3 * (bw + gap) + bw / 2},78 L ${10 + 3 * (bw + gap) + bw / 2},104 L ${10 + bw / 2},104 L ${10 + bw / 2},80`} fill="none" stroke={INK} strokeWidth={1.4} markerEnd="url(#se-arrow)" />
        <text x={W / 2} y={118} textAnchor="middle" {...t}>schematic: the numbers below are the engine's; the machines are not drawn to scale</text>
      </svg>
    </Box>
  );
}

function RoundTripCard({ k }: { k: Knobs }): JSX.Element {
  const dea = deaeratorRow(k.steam) ?? deaeratorRow(SHIPPED_STEAM_KMOL_H)!;
  const b = gasRow(k), c = condenser02Row(SHIPPED_COOLANT_K)!, a = condenser03Row(SHIPPED_AIR)!;
  const rows: { machine: string; what: string; caseName: string; value: string; unit: string }[] = [
    { machine: "deaerator", what: "temperature of the deaerated water", caseName: CASES.deaerator, value: g4(dea.T_K), unit: "K" },
    { machine: "boiler", what: "feedwater temperature entering the economiser", caseName: CASES.boiler, value: g4(b.feedwater_T_K), unit: "K" },
    { machine: "boiler", what: "steam temperature leaving the superheater", caseName: CASES.boiler, value: g4(b.sections.superheater.T_out), unit: "K" },
    { machine: "surface condenser", what: "saturation temperature of the exhaust", caseName: CASES.condenser, value: g4(c.Tsat), unit: "K" },
    { machine: "surface condenser", what: "temperature of the hotwell", caseName: CASES.air, value: g4(a.streams.hotwell.T), unit: "K" },
  ];
  return (
    <Box p="xs" style={CARD} data-card="roundtrip">
      <Title order={5}>Example 1. The four machines and the temperature each case hands on</Title>
      {engineMark("four shipped cases", "one temperature row per line; each line names the case it comes from")}
      <RoundTripFigure />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="roundtrip">
          <Table.Thead><Table.Tr><Table.Th>machine</Table.Th><Table.Th>quantity (engine)</Table.Th><Table.Th>case</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map((r) => (
            <Table.Tr key={r.what}><Table.Td>{r.machine}</Table.Td><Table.Td>{r.what}</Table.Td><Table.Td>{r.caseName}</Table.Td><Table.Td>{r.value}</Table.Td><Table.Td>{r.unit}</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-roundtrip-note="">The deaerated water leaves at {g4(dea.T_K)} K and the boiler case takes its feedwater at {g4(FEEDWATER_T_K)} K: two rows of two runs, equal only if the knobs of the cases are set equal, and the page does not set them.</Text>
    </Box>
  );
}

// ---- steps 2 and 3: the boiler -------------------------------------------------------------------

function SectionsCard({ k, set }: { k: Knobs; set: (k: Knobs) => void }): JSX.Element {
  const r = gasRow(k), sh = sectionShares(r);
  return (
    <Box p="xs" style={CARD} data-card="sections">
      <Title order={5}>Example 2. The three sections: duties, water and gas temperatures</Title>
      {engineMark(CASES.boiler, "duty, latent and sensible parts and the temperatures: unit rows of the recorded run")}
      {pageMark("share = Q_k / sum of the three water duties; the sum is the page's")}
      <GasKnob k={k} set={set} />
      <BoilerGlass k={k} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="sections">
          <Table.Thead><Table.Tr>
            <Table.Th>section</Table.Th><Table.Th>duty (engine)</Table.Th><Table.Th>latent part (engine)</Table.Th><Table.Th>sensible part (engine)</Table.Th>
            <Table.Th>water in, K</Table.Th><Table.Th>water out, K</Table.Th><Table.Th>gas in, K</Table.Th><Table.Th>gas out, K</Table.Th><Table.Th>share (page)</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {SECTIONS.map((s: Section) => (
              <Table.Tr key={s} data-row={s}>
                <Table.Td>{s}</Table.Td><Table.Td>{fmtPower(r.sections[s].Q_kW)}</Table.Td><Table.Td>{fmtPower(r.sections[s].Q_latent_kW)}</Table.Td><Table.Td>{fmtPower(r.sections[s].Q_sensible_kW)}</Table.Td>
                <Table.Td>{g4(r.sections[s].T_in)}</Table.Td><Table.Td>{g4(r.sections[s].T_out)}</Table.Td><Table.Td>{g4(r.gas[s].T_in)}</Table.Td><Table.Td>{g4(r.gas[s].T_out)}</Table.Td><Table.Td>{g3(sh[s])}</Table.Td>
              </Table.Tr>))}
            <Table.Tr data-row="total"><Table.Td>total (page: sum of the rows)</Table.Td><Table.Td>{fmtPower(waterDutyKW(r))}</Table.Td><Table.Td /><Table.Td /><Table.Td /><Table.Td /><Table.Td /><Table.Td /><Table.Td>1</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-latent="">Latent part of the evaporator section's duty (page: its latent row over its duty row): {g4(latentFraction(r))}; the rest is the sensible heating that the economiser's approach leaves to it.</Text>
    </Box>
  );
}

/** The diagram of temperature against cumulative duty, from the recorded points of the water line and the gas line. */
export function TQFigure({ row }: { row: BoilerRow }): JSX.Element {
  const W = 560, H = 290, L = 56, R = 16, T = 14, B = 40;
  const pts = [...row.tq.water, ...row.tq.gas];
  const qMax = Math.max(...pts.map((p) => p.Q_kW)), tMin = Math.min(...pts.map((p) => p.T)), tMax = Math.max(...pts.map((p) => p.T));
  const x = (q: number): number => L + (q / qMax) * (W - L - R);
  const y = (t: number): number => H - B - ((t - tMin) / (tMax - tMin)) * (H - T - B);
  const line = (p: { Q_kW: number; T: number }[]): string => p.map((a) => `${x(a.Q_kW).toFixed(1)},${y(a.T).toFixed(1)}`).join(" ");
  const t = { fontSize: 11, fill: INK } as const;
  return (
    <Box data-figure="tq" style={SCROLL}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Temperature of the water and of the gas against the cumulative duty of the boiler">
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke={INK} /><line x1={L} y1={T} x2={L} y2={H - B} stroke={INK} />
        <polyline points={line(row.tq.gas)} fill="none" stroke="var(--mantine-color-red-6)" strokeWidth={2} />
        <polyline points={line(row.tq.water)} fill="none" stroke="var(--mantine-color-blue-6)" strokeWidth={2} />
        <text x={x(row.tq.gas[row.tq.gas.length - 1]!.Q_kW) - 4} y={y(row.tq.gas[row.tq.gas.length - 1]!.T) + 14} textAnchor="end" {...t}>gas</text>
        <text x={x(row.tq.water[row.tq.water.length - 1]!.Q_kW) - 4} y={y(row.tq.water[row.tq.water.length - 1]!.T) - 6} textAnchor="end" {...t}>water</text>
        <text x={L} y={H - B + 14} {...t}>0</text><text x={W - R} y={H - B + 14} textAnchor="end" {...t}>{g4(qMax / 1000)}</text>
        <text x={L - 4} y={H - B} textAnchor="end" {...t}>{g4(tMin)}</text><text x={L - 4} y={T + 8} textAnchor="end" {...t}>{g4(tMax)}</text>
        <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" {...t}>cumulative duty from the cold end, MW</text>
        <text x={12} y={(T + H - B) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(T + H - B) / 2})`} {...t}>temperature, K</text>
      </svg>
    </Box>
  );
}

function TQCard({ k }: { k: Knobs }): JSX.Element {
  const r = gasRow(k);
  return (
    <Box p="xs" style={CARD} data-card="tq">
      <Title order={5}>Example 3. Temperature against duty, the gap at the start of boiling and the stack</Title>
      {engineMark(CASES.boiler, "the points of both lines are cumulative unit duties and the stream temperatures of the recorded run")}
      {pageMark("gap = gas out of the evaporator section minus the drum's saturation temperature; margin = stack minus feedwater")}
      <Text size="xs" c="dimmed" data-knob-scope="">The diagram follows the gas flow of the knob above ({r.gas_per_water} mol of gas per mol of water).</Text>
      <TQFigure row={r} />
      <Text size="sm" data-gap="">Gap at the start of boiling (page): {g4(gapAtBoiling(r))} K, between {g4(r.gas.evaporator.T_out)} K (gas leaving the evaporator section) and {g4(r.sections.evaporator.Tsat)} K (drum).  Stack temperature (engine): {g4(r.stack_T_K)} K, {g4(stackMarginK(r))} K above the feedwater.</Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="by-gas">
          <Table.Thead><Table.Tr><Table.Th>gas per water</Table.Th><Table.Th>stack, K (engine)</Table.Th><Table.Th>gap at boiling, K (page)</Table.Th><Table.Th>water duty (page: sum)</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{GAS_VALUES.map((g) => { const x = boilerRow(g)!; return (
            <Table.Tr key={g} data-row={g}><Table.Td>{g}</Table.Td><Table.Td>{g4(x.stack_T_K)}</Table.Td><Table.Td>{g4(gapAtBoiling(x))}</Table.Td><Table.Td>{fmtPower(waterDutyKW(x))}</Table.Td></Table.Tr>); })}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- step 4: the crossed exhibit -----------------------------------------------------------------

function CrossedCard({ k }: { k: Knobs }): JSX.Element {
  const x = crossedRow(), r = gasRow(k), rk = rankineCheck();
  return (
    <Box p="xs" style={CARD} data-card="crossed">
      <Title order={5}>Example 4. The crossed row, and the chain against a single boiler</Title>
      {engineMark(CASES.boiler, "the one recorded gas flow below the floor: stack, feedwater and the verdict of every law")}
      {pageMark("the sentence compares two engine temperatures; the sum of the water duties against the golden boiler duty scaled by the water flow")}
      <Text size="sm" fw={600} data-exhibit="">Exhibit, labelled by the page: the engine exits clean on this row.</Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="crossed">
          <Table.Thead><Table.Tr><Table.Th>row</Table.Th><Table.Th>gas per water</Table.Th><Table.Th>stack, K</Table.Th><Table.Th>feedwater, K</Table.Th><Table.Th>margin, K (page)</Table.Th><Table.Th>laws (engine)</Table.Th><Table.Th>page's verdict</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {[{ id: "knob", row: r }, { id: "crossed", row: x }].map(({ id, row }) => (
              <Table.Tr key={id} data-row={id}>
                <Table.Td>{id === "knob" ? "the knob's row" : "crossed exhibit"}</Table.Td><Table.Td>{row.gas_per_water}</Table.Td><Table.Td>{g4(row.stack_T_K)}</Table.Td><Table.Td>{g4(row.feedwater_T_K)}</Table.Td><Table.Td>{g4(stackMarginK(row))}</Table.Td>
                <Table.Td>{Object.values(row.laws).every((v) => v === "HOLDS") ? "every law HOLDS" : "a law VIOLATES"}</Table.Td>
                <Table.Td data-verdict={id}>{isBoiler(row) ? "a boiler" : CROSSED_SENTENCE}</Table.Td>
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Box>
      <TQFigure row={x} />
      <Text size="sm" data-rankine="">The chain at the feedwater temperature of the steam-cycle case ({g4(rk.feedwaterK)} K): the three water duties add up to {fmtPower(rk.chainKW)} (page: sum of rows); that case's own boiler duty, scaled by the water flow, is {fmtPower(rk.goldenScaledKW)} (page: golden row times the flow); relative difference {sci(rk.relative)}.</Text>
    </Box>
  );
}

// ---- steps 5 and 6: the surface condenser --------------------------------------------------------

export function ResistanceBars({ shares }: { shares: Record<"R_film" | "R_wall" | "R_coolant", number> }): JSX.Element {
  const W = 560, H = 70, L = 10, t = { fontSize: 11, fill: INK } as const;
  const colour: Record<string, string> = { R_film: "var(--mantine-color-blue-6)", R_wall: "var(--mantine-color-gray-6)", R_coolant: "var(--mantine-color-teal-6)" };
  let x = L;
  return (
    <Box data-figure="resistances" style={SCROLL}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Share of each resistance in the sum of the three">
        {RESISTANCES.map((n) => {
          const w = shares[n] * (W - 2 * L), x0 = x; x += w;
          return (<g key={n}><rect x={x0} y={10} width={w} height={26} fill={colour[n]} opacity={0.75} />
            <text x={x0 + w / 2} y={52} textAnchor="middle" {...t}>{RESISTANCE_WORDS[n]} {g3(shares[n])}</text></g>);
        })}
      </svg>
    </Box>
  );
}

function ResistanceCard({ k, set }: { k: Knobs; set: (k: Knobs) => void }): JSX.Element {
  const c = condenser02Row(k.coolant) ?? condenser02Row(SHIPPED_COOLANT_K)!;
  const rows: [string, string][] = [
    ["duty (engine)", fmtPower(-c.Q_kW)], ["capacity of the feed (engine)", fmtPower(c.Q_capacity_kW)], ["share condensed (page)", g4(dutyFraction(c))],
    ["vapour fraction left (engine)", sci(c.vf_out)], ["saturation temperature, K (engine)", g4(c.Tsat)], ["wall temperature, K (engine)", g4(c.T_wall)],
    ["film temperature difference, K (engine)", g4(c.dT_film)], ["condensing-film coefficient, W/(m2 K) (engine)", g4(c.h_condensation)],
    ["overall coefficient U, W/(m2 K) (engine)", g4(c.U_overall)], ["area, m2 (engine)", g4(c.area)],
    ["U A (Tsat - T coolant) (page)", fmtPower(uaDtKW(c))], ["the engine's own cross-check Q_UAdT_kW", fmtPower(c.Q_UAdT_kW)],
  ];
  return (
    <Box p="xs" style={CARD} data-card="resistance">
      <Title order={5}>Example 5. The three resistances of the surface condenser</Title>
      {engineMark(CASES.condenser, "R_film, R_wall, R_coolant, U, the wall temperature and the controlling code: unit rows of the recorded run")}
      {pageMark("shares of the resistances; U A (Tsat - T coolant); duty over capacity")}
      <CoolantKnob k={k} set={set} />
      <CondenserAGlass k={k} />
      <ResistanceBars shares={c.resistance_shares} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="resistances">
          <Table.Thead><Table.Tr><Table.Th>resistance</Table.Th><Table.Th>value, m2 K/W (engine)</Table.Th><Table.Th>share (page)</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{RESISTANCES.map((n) => (
            <Table.Tr key={n} data-row={n}><Table.Td>{RESISTANCE_WORDS[n]}</Table.Td><Table.Td>{sci(c[n])}</Table.Td><Table.Td>{g3(c.resistance_shares[n])}</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
        <Table withTableBorder withColumnBorders fz="xs" data-table="condenser-rows">
          <Table.Tbody>{rows.map(([a, b]) => (<Table.Tr key={a}><Table.Td>{a}</Table.Td><Table.Td>{b}</Table.Td></Table.Tr>))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-controlling="">Controlling resistance (the engine's code): {RESISTANCE_WORDS[controllingOf(c)]}; the largest of the three rows (page): {RESISTANCE_WORDS[largestResistance(c)]}.</Text>
    </Box>
  );
}

function CoolantSweepCard(): JSX.Element {
  const stopped = stoppedCoolants();
  return (
    <Box p="xs" style={CARD} data-card="coolant">
      <Title order={5}>Example 6. The coolant sweep and the engine's own stops</Title>
      {engineMark(CASES.condenser, "one recorded run per coolant temperature; a stopped run is printed with the engine's sentence")}
      {pageMark("share condensed = duty over capacity; the exhausting area is read from the engine's sentence")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="coolant-sweep">
          <Table.Thead><Table.Tr><Table.Th>coolant, K</Table.Th><Table.Th>duty (engine)</Table.Th><Table.Th>share condensed (page)</Table.Th><Table.Th>vapour fraction left (engine)</Table.Th><Table.Th>U, W/(m2 K)</Table.Th><Table.Th>controls</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{COOLANT_VALUES.map((t) => { const c = condenser02Row(t)!; return (
            <Table.Tr key={t} data-row={t}><Table.Td>{t.toFixed(2)}</Table.Td><Table.Td>{fmtPower(-c.Q_kW)}</Table.Td><Table.Td>{g4(dutyFraction(c))}</Table.Td><Table.Td>{g4(c.vf_out)}</Table.Td><Table.Td>{g4(c.U_overall)}</Table.Td><Table.Td>{RESISTANCE_WORDS[controllingOf(c)]}</Table.Td></Table.Tr>); })}
          </Table.Tbody>
        </Table>
      </Box>
      {stopped.map((r) => (
        <Text key={r.coolant_T_K} size="xs" data-stop={r.coolant_T_K}>At {r.coolant_T_K.toFixed(2)} K the engine stops: "{r.message.replace(/^ERROR:\s*/, "").split(" -- ")[0]}"; the area that already exhausts the steam is {g4(exhaustingAreaM2(r.message))} m2 (read from the engine's sentence), against the bundle's {g4(condenser02Row(SHIPPED_COOLANT_K)!.area)} m2.</Text>
      ))}
    </Box>
  );
}

// ---- steps 7 and 8: air in the steam -----------------------------------------------------------------

function AirCard({ k, set }: { k: Knobs; set: (k: Knobs) => void }): JSX.Element {
  const a = condenser03Row(k.air) ?? condenser03Row(SHIPPED_AIR)!;
  const names = ["exhaust", "hotwell", "airVent", "ventCold", "drain", "ventOut"] as const;
  return (
    <Box p="xs" style={CARD} data-card="air">
      <Title order={5}>Example 7. Air in the steam: the main zone, the air-cooling zone and the vent</Title>
      {engineMark(CASES.air, "temperature, flow and composition of each named stream; the duties of the two zones")}
      {pageMark("steam per mole of air = water over air in the vent; the factor between the two zones is a quotient of two such rows")}
      <AirKnob k={k} set={set} />
      <CondenserBGlass k={k} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="air-streams">
          <Table.Thead><Table.Tr><Table.Th>stream</Table.Th><Table.Th>T, K</Table.Th><Table.Th>vapour fraction</Table.Th><Table.Th>flow, kmol/s</Table.Th><Table.Th>air mole fraction (page: O2 + N2)</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{names.map((n) => (
            <Table.Tr key={n} data-row={n}><Table.Td>{n}</Table.Td><Table.Td>{g4(a.streams[n].T)}</Table.Td><Table.Td>{g4(a.streams[n].vf)}</Table.Td><Table.Td>{g4(a.streams[n].F_kmol_s)}</Table.Td><Table.Td>{sci(airMoleFraction(a, n))}</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-steam-per-air="">Steam lost per mole of air (page): {g4(a.steam_per_mole_air.airVent)} after the main zone, at {g4(a.streams.airVent.T)} K; {g4(a.steam_per_mole_air.ventOut)} after the air-cooling zone, at {g4(a.streams.ventOut.T)} K; a factor of {g4(zoneReduction(a))} (page: quotient of the two).  Duties: main zone {fmtPower(-a.Q_kW.condenser)}, air-cooling zone {fmtPower(-a.Q_kW.airCooler)} (engine).</Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="air-sweep">
          <Table.Thead><Table.Tr><Table.Th>air in the steam</Table.Th><Table.Th>vent out of the cold zone, kmol/s (engine)</Table.Th><Table.Th>steam per air, main zone (page)</Table.Th><Table.Th>steam per air, cold zone (page)</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{AIR_VALUES.map((f) => { const r = condenser03Row(f)!; return (
            <Table.Tr key={f} data-row={f}><Table.Td>{f}</Table.Td><Table.Td>{g4(r.streams.ventOut.F_kmol_s)}</Table.Td><Table.Td>{g4(r.steam_per_mole_air.airVent)}</Table.Td><Table.Td>{g4(r.steam_per_mole_air.ventOut)}</Table.Td></Table.Tr>); })}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function OxygenCard({ k }: { k: Knobs }): JSX.Element {
  const a = condenser03Row(k.air) ?? condenser03Row(SHIPPED_AIR)!;
  return (
    <Box p="xs" style={CARD} data-card="oxygen">
      <Title order={5}>Example 8. The oxygen the condensate carries</Title>
      {engineMark(CASES.air, "dissolved oxygen of the hotwell and of the drain: composition rows divided by the records' molar masses in the generator")}
      {pageMark("drain over hotwell = a quotient of two rows")}
      <Text size="xs" c="dimmed" data-knob-scope="">The first line follows the air fraction of the knob above ({a.air_fraction}).</Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="oxygen">
          <Table.Thead><Table.Tr><Table.Th>stream</Table.Th><Table.Th>T, K</Table.Th><Table.Th>dissolved O2, ug/kg (engine)</Table.Th><Table.Th>flow of O2, kmol/s (engine)</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr data-row="hotwell"><Table.Td>hotwell</Table.Td><Table.Td>{g4(a.streams.hotwell.T)}</Table.Td><Table.Td>{g4(a.O2_ug_per_kg.hotwell)}</Table.Td><Table.Td>{sci(a.O2_kmol_s.hotwell)}</Table.Td></Table.Tr>
            <Table.Tr data-row="drain"><Table.Td>drain of the air zone</Table.Td><Table.Td>{g4(a.streams.drain.T)}</Table.Td><Table.Td>{g4(a.O2_ug_per_kg.drain)}</Table.Td><Table.Td>{sci(a.O2_kmol_s.drain)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-drain-over="">Drain over hotwell, per kilogram (page): {g4(drainOverHotwell(a))}.  Across all recorded air fractions the hotwell's oxygen per kilogram runs from {g4(Math.min(...AIR_VALUES.map((f) => condenser03Row(f)!.O2_ug_per_kg.hotwell)))} to {g4(Math.max(...AIR_VALUES.map((f) => condenser03Row(f)!.O2_ug_per_kg.hotwell)))} ug/kg.</Text>
    </Box>
  );
}

// ---- steps 9 and 10: the deaerator -----------------------------------------------------------------

function HenryCard({ k, set }: { k: Knobs; set: (k: Knobs) => void }): JSX.Element {
  const d = deaeratorRow(k.steam) ?? deaeratorRow(SHIPPED_STEAM_KMOL_H)!;
  return (
    <Box p="xs" style={CARD} data-card="henry">
      <Title order={5}>Example 9. The gases in the vent and in the deaerated water</Title>
      {engineMark(CASES.deaerator, "mole fractions of the vent and of the deaerated water; residual in ug/kg by the generator's division")}
      {pageMark("distribution ratio = fraction in the vent over fraction in the water")}
      <SteamKnob k={k} set={set} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="henry">
          <Table.Thead><Table.Tr><Table.Th>gas</Table.Th><Table.Th>in the vent, mole fraction (engine)</Table.Th><Table.Th>in the deaerated water (engine)</Table.Th><Table.Th>y over x (page)</Table.Th><Table.Th>residual, ug/kg (engine)</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{(["O2", "N2", "CO2"] as const).map((g) => (
            <Table.Tr key={g} data-row={g}><Table.Td>{g}</Table.Td><Table.Td>{sci(d.vent_composition[g])}</Table.Td><Table.Td>{sci(d.deaerated_composition[g])}</Table.Td><Table.Td>{g4(distribution(d, g))}</Table.Td><Table.Td>{g4(d.residual_ug_per_kg[g])}</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Box>
      <DeaeratorGlass k={k} />
      <Text size="sm" data-deaerator-state="">The mixture settles at {g4(d.T_K)} K with a vapour fraction of {g4(d.V_over_F)}; the vent is {g4(d.vent_kmol_h)} kmol/h, {g3(ventOverSteam(d))} of the steam fed (page: vent over steam).</Text>
    </Box>
  );
}

/** Residual oxygen against the steam flow, on a logarithmic axis, from the recorded rows. */
export function ResidualFigure(): JSX.Element {
  const rows = deaeratorRows(), W = 560, H = 260, L = 56, R = 16, T = 14, B = 40;
  const ys = rows.map((r) => r.residual_ug_per_kg.O2), xs = rows.map((r) => r.steam_kmol_h);
  const lyMin = Math.log10(Math.min(...ys)), lyMax = Math.log10(Math.max(...ys)), xMin = Math.min(...xs), xMax = Math.max(...xs);
  const x = (v: number): number => L + ((v - xMin) / (xMax - xMin)) * (W - L - R);
  const y = (v: number): number => H - B - ((Math.log10(v) - lyMin) / (lyMax - lyMin)) * (H - T - B);
  const t = { fontSize: 11, fill: INK } as const;
  return (
    <Box data-figure="residual" style={SCROLL}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Residual oxygen of the deaerated water against the steam flow, logarithmic axis">
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke={INK} /><line x1={L} y1={T} x2={L} y2={H - B} stroke={INK} />
        <polyline points={rows.map((r) => `${x(r.steam_kmol_h).toFixed(1)},${y(r.residual_ug_per_kg.O2).toFixed(1)}`).join(" ")} fill="none" stroke={INK} strokeWidth={1.8} />
        {rows.map((r) => <circle key={r.steam_kmol_h} cx={x(r.steam_kmol_h)} cy={y(r.residual_ug_per_kg.O2)} r={3} fill={INK} />)}
        <text x={L} y={H - B + 14} {...t}>{xMin}</text><text x={W - R} y={H - B + 14} textAnchor="end" {...t}>{xMax}</text>
        <text x={L - 4} y={H - B} textAnchor="end" {...t}>{g3(Math.min(...ys))}</text><text x={L - 4} y={T + 8} textAnchor="end" {...t}>{g3(Math.max(...ys))}</text>
        <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" {...t}>steam flow, kmol/h</text>
        <text x={12} y={(T + H - B) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(T + H - B) / 2})`} {...t}>residual O2, ug/kg (log)</text>
      </svg>
    </Box>
  );
}

function VentCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="vent">
      <Title order={5}>Example 10. What the vent buys</Title>
      {engineMark(CASES.deaerator, "temperature, vent flow and residual per recorded steam flow")}
      {pageMark("residual x vent = a product of two rows of one run")}
      <ResidualFigure />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="vent-sweep">
          <Table.Thead><Table.Tr><Table.Th>steam, kmol/h</Table.Th><Table.Th>T, K (engine)</Table.Th><Table.Th>vent, kmol/h (engine)</Table.Th><Table.Th>residual O2, ug/kg (engine)</Table.Th><Table.Th>residual x vent (page)</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{deaeratorRows().map((r) => (
            <Table.Tr key={r.steam_kmol_h} data-row={r.steam_kmol_h}><Table.Td>{r.steam_kmol_h}</Table.Td><Table.Td>{g4(r.T_K)}</Table.Td><Table.Td>{g4(r.vent_kmol_h)}</Table.Td><Table.Td>{g4(r.residual_ug_per_kg.O2)}</Table.Td><Table.Td>{g4(residualVentProduct(r))}</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-spread="">Spread of the product over the recorded rows (page: (largest minus smallest) over the mean): {g3(productSpread())}.</Text>
    </Box>
  );
}

// ---- step 11: the closures ----------------------------------------------------------------------------

function ClosuresCard(): JSX.Element {
  const cases: { name: string; laws: Record<string, string> }[] = [
    { name: CASES.boiler, laws: boilerRow(OWN_GAS_PER_WATER)!.laws }, { name: `${CASES.boiler}, crossed row`, laws: crossedRow().laws },
    { name: CASES.condenser, laws: condenser02Row(SHIPPED_COOLANT_K)!.laws }, { name: CASES.air, laws: condenser03Row(SHIPPED_AIR)!.laws },
    { name: CASES.deaerator, laws: deaeratorRow(SHIPPED_STEAM_KMOL_H)!.laws },
  ];
  const keys = ["mass", "elements", "energy", "secondLaw", "exergy"];
  return (
    <Box p="xs" style={CARD} data-card="closures">
      <Title order={5}>Example 11. The verdict of each law on each case</Title>
      {engineMark("four shipped cases", "the closure verdicts of the recorded runs")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="closures">
          <Table.Thead><Table.Tr><Table.Th>case</Table.Th>{keys.map((x) => <Table.Th key={x}>{x}</Table.Th>)}</Table.Tr></Table.Thead>
          <Table.Tbody>{cases.map((c) => (
            <Table.Tr key={c.name} data-row={c.name}><Table.Td>{c.name}</Table.Td>{keys.map((x) => <Table.Td key={x}>{c.laws[x] ?? "—"}</Table.Td>)}</Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the problems -------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const r = problemRows(), b = r.boiler, c = r.condenser, d = r.deaerator;
  const P: { id: string; statement: string; solution: JSX.Element }[] = [
    { id: "p1",
      statement: "At the shipped gas flow, read the stack temperature, the gap at the start of boiling and the shares of the three sections.  Then say how far the gas flow can be lowered on the recorded grid before the stack touches the feedwater temperature, and what the page does below that.",
      solution: <>The three water duties add up to {g4(b.waterMW)} MW (page: sum of rows), and the shares of economiser, evaporator section and superheater are {b.sharesPct.map((s) => g3(s)).join(", ")} per cent (page: quotients of rows).  The gas leaves the evaporator section {g4(b.gapK)} K above the drum's saturation temperature (page: two rows) and leaves the economiser at {g4(b.stackK)} K (engine).  The water side is fixed, so lowering the gas flow leaves the three duties and the shares where they are and lowers the stack: at {b.floorGas} mol of gas per mol of water, the lowest recorded row at or above the floor, the stack is at {g4(b.floorStackK)} K against a feedwater of {g4(b.feedwaterK)} K.  Below it the stack falls under the feedwater, the engine still exits clean, and the page's own comparison of the two temperatures says the diagram is not a boiler.</> },
    { id: "p2",
      statement: "For the surface condenser at the shipped coolant, compute U A (Tsat - T coolant) from the rows and compare it with the duty.  Then warm the coolant to the warmest recorded temperature and say what happens to the share of the feed that is condensed.",
      solution: <>The product of the overall coefficient {g4(c.U)} W/(m2 K), the area {g4(c.area)} m2 and the difference {g4(c.dTK)} K is {g4(c.uaDtMW)} MW (page), and the engine's duty is {g4(c.engineMW)} MW: the same number, because the duty is the product.  With the coolant at {g4(c.warmCoolantK)} K the duty falls to {g4(c.warmMW)} MW and a vapour fraction of {g4(c.warmVf)} leaves the bundle; the share of the feed's latent capacity that is condensed falls from {g4(c.coldFraction)} to {g4(c.warmFraction)} (page: duty over capacity).  A plant would answer with a higher condenser pressure; the case holds the pressure fixed.</> },
    { id: "p3",
      statement: "In the deaerator, read the vent and the residual oxygen at two recorded steam flows and decide whether the residual falls as fast as the vent grows.",
      solution: <>At {d.steamA} kmol/h of steam the vent is {g4(d.ventA)} kmol/h and the residual oxygen {g4(d.residualA)} ug/kg; at {d.steamB} kmol/h they are {g4(d.ventB)} kmol/h and {g4(d.residualB)} ug/kg (engine).  The vent grows by a factor of {g4(d.ventRatio)} and the residual falls by a factor of {g4(d.residualRatio)} (page: quotients of rows).  The products of residual and vent are {g4(d.productA)} and {g4(d.productB)} (page), and they differ over the whole sweep by {g3(d.spreadPct)} per cent: the residual falls as fast as the vent grows, because the gas leaves in proportion to the vent and the distribution ratio hardly moves.</> },
  ];
  return (
    <Box p="xs" style={CARD} data-card="problems">
      <Title order={5}>Open problems, with worked solutions</Title>
      {pageMark("quotients, sums and differences of rows of the recorded table; the working of each problem is in the solution")}
      {P.map((p) => (
        <Box key={p.id} mt="xs" data-problem={p.id}>
          <Text size="sm">{p.statement}</Text>
          <details><summary style={{ cursor: "pointer" }}>Worked solution</summary><Text size="sm" mt={4}>{p.solution}</Text></details>
        </Box>
      ))}
    </Box>
  );
}

// ---- the predictions and the chapter ---------------------------------------------------------------------

/** `page`: three-way ordering of two rows, 0 first above second, 1 equal, 2 below. */
const order = (a: number, b: number, tol = 1e-9): number => (a > b + tol ? 0 : a < b - tol ? 2 : 1);

export const PREDICTIONS: readonly Prediction[] = [
  { id: "se-a", q: "The gas flow is raised from its lowest recorded value to its highest.  What does the stack temperature do?",
    options: ["it rises", "it stays the same", "it falls"],
    observed: order(boilerRow(GAS_VALUES[GAS_VALUES.length - 1]!)!.stack_T_K, boilerRow(GAS_VALUES[0]!)!.stack_T_K), why: "Two stack rows of the recorded table." },
  { id: "se-b", q: "At the shipped coolant, which resistance of the surface condenser is the largest?",
    options: RESISTANCES.map((x) => RESISTANCE_WORDS[x]),
    observed: RESISTANCES.indexOf(controllingOf(condenser02Row(SHIPPED_COOLANT_K)!)), why: "The engine's controlling code, agreeing with the largest of the three rows." },
  { id: "se-c", q: "With air in the steam, the vent is cooled below the steam temperature in an air zone.  Does the steam lost per mole of air fall or rise?",
    options: ["it falls", "it stays the same", "it rises"],
    observed: order(condenser03Row(SHIPPED_AIR)!.steam_per_mole_air.airVent!, condenser03Row(SHIPPED_AIR)!.steam_per_mole_air.ventOut!), why: "Two quotients of rows of one run." },
  { id: "se-d", q: "Along the recorded steam flows of the deaerator, does the product of the residual oxygen and the vent flow stay nearly constant?",
    options: ["it stays nearly constant", "it rises with the steam", "it falls with the steam"],
    observed: productSpread() < 0.01 ? 0 : 1, why: "The page's spread of the product over the rows." },
];

export function steamEquipmentBlocks(parts: Record<"roundtrip" | "sections" | "tq" | "crossed" | "resistance" | "coolant" | "air" | "oxygen" | "henry" | "vent" | "closures" | "problems", React.ReactNode>): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: STEAM_EQUIPMENT_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("roundtrip", 1, bench(parts.roundtrip)),
    section("sections", 2, bench(parts.sections)),
    section("tq", 3, { kind: "predict", id: "se-a", children: parts.tq }),
    section("crossed", 4, bench(parts.crossed)),
    section("resistance", 5, { kind: "predict", id: "se-b", children: parts.resistance }),
    section("coolant", 6, bench(parts.coolant)),
    section("air", 7, { kind: "predict", id: "se-c", children: parts.air }),
    section("oxygen", 8, bench(parts.oxygen)),
    section("henry", 9, bench(parts.henry)),
    section("vent", 10, { kind: "predict", id: "se-d", children: parts.vent }),
    section("closures", 11, bench(parts.closures), bench(parts.problems)),
  ];
}

export function SteamCycleEquipmentTool({ initial }: { initial?: Partial<Knobs> } = {}): JSX.Element {
  const [k, set] = useState<Knobs>({ ...DEFAULT_KNOBS, ...initial });
  const own = boilerRow(OWN_GAS_PER_WATER)!, dea = deaeratorRow(SHIPPED_STEAM_KMOL_H)!;
  const doc: LessonDoc = {
    form: "handbook",
    title: "Inside the boiler, the condensers and the deaerator",
    question: STEAM_EQUIPMENT_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          The boiler takes {fmtPower(waterDutyKW(own))} in three sections and its stack leaves at {g4(own.stack_T_K)} K; the deaerator leaves {g4(dea.residual_ug_per_kg.O2)} ug/kg of oxygen in the water.
        </Text>
        {engineMark(`${CASES.boiler}, ${CASES.deaerator}`, "the shipped runs: total water duty, stack temperature and residual oxygen")}
      </Group>
    ),
    steps: STEAM_EQUIPMENT_STEPS,
    quiz: STEAM_EQUIPMENT_QUIZ,
    limits: STEAM_EQUIPMENT_LIMITS,
    predictions: PREDICTIONS,
    blocks: steamEquipmentBlocks({
      roundtrip: <RoundTripCard k={k} />, sections: <SectionsCard k={k} set={set} />, tq: <TQCard k={k} />, crossed: <CrossedCard k={k} />,
      resistance: <ResistanceCard k={k} set={set} />, coolant: <CoolantSweepCard />, air: <AirCard k={k} set={set} />, oxygen: <OxygenCard k={k} />,
      henry: <HenryCard k={k} set={set} />, vent: <VentCard />, closures: <ClosuresCard />, problems: <Problems />,
    }),
  };
  return <LessonDocument tool="steam-cycle-equipment" doc={doc} />;
}

export default SteamCycleEquipmentTool;
