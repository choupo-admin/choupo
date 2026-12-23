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
  SteamDistillationTool -- the chapter "Steam distillation" (tool id
  `steam-distillation`; BACKLOG C674), in the handbook form (lessonDocument.tsx).

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Rows marked "engine" are golden
  rows of props/thermo/steamDistillation01_benzene_water; rows marked "reference"
  are the molar masses of the case's component records, the pressure a scan
  declares, or the measured boiling point the pair record quotes; rows marked
  "page" are the page's arithmetic on those rows (a sum, one linear
  interpolation, ratios, the lever rule, differences), all in
  steamDistillationFacts.ts.
\*---------------------------------------------------------------------------*/

import { Box, Group, Stack, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { STEAMDIST_LIMITS, STEAMDIST_OPENING, STEAMDIST_PROBLEMS, STEAMDIST_QUIZ, STEAMDIST_STEPS } from "./steamDistillationLesson.js";
import {
  ABOVE_ROWS, MEASURED, MOLAR_MASS, STEAMDIST_WITNESS, STILLS, aboveRow, bracket, cell, chargeBenzene, firstVapour, flatLine, handRule,
  leverVapour, measuredT_K, pressure, psatTable, pureBoiling, steamPerKg, waterMassPercent, type Still,
} from "./steamDistillationFacts.js";

export const STEAMDIST_THEORY_LABEL = "sec:steam-distillation";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4), g5 = sig(5), g6 = sig(6);
const fix2 = (v: number): string => v.toFixed(2);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const GOLDEN: EngineRun = { mode: "recorded", case: STEAMDIST_WITNESS, commit: "golden rows" };
const engineMark = (note: string): JSX.Element => <OriginMark of="engine" run={GOLDEN} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} note="the page's arithmetic on engine numbers" />;

type By = "engine" | "page" | "reference";
function Row({ what, value, unit, by }: { what: string; value: string; unit: string; by: By }): JSX.Element {
  return (
    <Table.Tr data-number-of={by}>
      <Table.Td>{what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{value}</Table.Td>
      <Table.Td>{unit}</Table.Td><Table.Td>{by}</Table.Td>
    </Table.Tr>
  );
}
const HEAD = (
  <Table.Thead><Table.Tr>
    <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th>
  </Table.Tr></Table.Thead>
);
function Frame({ id, title, marks, children }: { id: string; title: string; marks: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {marks}
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}

// ---- step 1: the two vapour pressures and their sum ----------------------------------------

/** The three curves against temperature and the pressure of the atmospheric still (drawn from the table's own rows). */
export function SumFigure(): JSX.Element {
  const rows = psatTable(), P = pressure(STILLS.atm);
  const W = 640, H = 300, L = 56, R = 16, T = 14, B = 36;
  const t0 = rows[0]!.T, t1 = rows[rows.length - 1]!.T, pMax = rows[rows.length - 1]!.sum;
  const x = (t: number): number => L + (t - t0) / (t1 - t0) * (W - L - R);
  const y = (p: number): number => H - B - p / pMax * (H - T - B);
  const path = (pick: (r: (typeof rows)[number]) => number): string =>
    rows.map((r, i) => `${i === 0 ? "M" : "L"} ${x(r.T).toFixed(1)} ${y(pick(r)).toFixed(1)}`).join(" ");
  const INK = "currentColor", t = { fontSize: 11, fill: INK } as const;
  const hand = handRule(STILLS.atm);
  return (
    <Box data-figure="sum" style={SCROLL}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
        aria-label="Vapour pressure of water, of benzene and their sum against temperature, with the pressure of the still as a horizontal line">
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke={INK} strokeWidth={1} />
        <line x1={L} y1={T} x2={L} y2={H - B} stroke={INK} strokeWidth={1} />
        <line x1={L} y1={y(P)} x2={W - R} y2={y(P)} stroke={INK} strokeWidth={1} strokeDasharray="5 4" />
        <line x1={x(hand.T)} y1={y(P)} x2={x(hand.T)} y2={H - B} stroke={INK} strokeWidth={1} strokeDasharray="2 3" />
        <path d={path((r) => r.water)} fill="none" stroke="var(--mantine-color-blue-6)" strokeWidth={1.8} />
        <path d={path((r) => r.benzene)} fill="none" stroke="var(--mantine-color-orange-6)" strokeWidth={1.8} />
        <path d={path((r) => r.sum)} fill="none" stroke={INK} strokeWidth={2.2} />
        <text x={W - R - 4} y={y(rows[rows.length - 1]!.water) - 6} textAnchor="end" {...t}>water</text>
        <text x={x(rows[rows.length - 3]!.T) - 12} y={y(rows[rows.length - 3]!.benzene) - 6} textAnchor="end" {...t}>benzene</text>
        <text x={x(rows[rows.length - 3]!.T) - 12} y={y(rows[rows.length - 3]!.sum) - 6} textAnchor="end" {...t}>sum</text>
        <text x={L + 6} y={y(P) - 5} {...t}>pressure of the still</text>
        <text x={x(hand.T) + 5} y={H - B - 6} {...t}>hand rule</text>
        <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" {...t}>temperature, from {g4(t0)} K to {g4(t1)} K</text>
        <text x={14} y={(T + H - B) / 2} textAnchor="middle" transform={`rotate(-90 14 ${(T + H - B) / 2})`} {...t}>vapour pressure</text>
      </svg>
    </Box>
  );
}

function SumCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="sum">
      <Title order={5}>Example 1. The two vapour pressures and their sum</Title>
      {engineMark("Psat_water and Psat_benzene of the operation psat (propertyScan1D): the vapour-pressure laws of the two component records")}
      {pageMark("sum = Psat_water + Psat_benzene")}
      <OriginMark of="reference" note="the pressure the scan boil_atm declares in system/propsDict" />
      <SumFigure />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="sum">
          <Table.Thead><Table.Tr>
            <Table.Th>T, K (engine)</Table.Th><Table.Th>water, Pa (engine)</Table.Th><Table.Th>benzene, Pa (engine)</Table.Th><Table.Th>sum, Pa (page)</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {psatTable().map((r) => (
              <Table.Tr key={r.T} data-psat-row={r.T}>
                <Table.Td>{g4(r.T)}</Table.Td><Table.Td>{g5(r.water)}</Table.Td><Table.Td>{g5(r.benzene)}</Table.Td><Table.Td>{g5(r.sum)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt={4}>Pressure of the still: {g6(pressure(STILLS.atm))} Pa.</Text>
    </Box>
  );
}

// ---- steps 2, 3 and 5: the temperature and the vapour of one still ---------------------------------

function TemperatureRows({ s }: { s: Still }): JSX.Element {
  const b = bracket(s), h = handRule(s), pure = pureBoiling(s), flat = flatLine(s);
  return (
    <>
      <Row what="pressure of the still" value={g6(pressure(s))} unit="Pa" by="reference" />
      <Row what="last grid temperature with two liquids and no vapour" value={fix2(b.lo)} unit="K" by="engine" />
      <Row what="first grid temperature with vapour (the benzene-rich liquid gone)" value={fix2(b.hi)} unit="K" by="engine" />
      <Row what="boiling temperature of the two-liquid pot, composition scan (the same at every composition inside the gap)" value={fix2(flat.T)} unit="K" by="engine" />
      <Row what="hand rule: temperature at which the two vapour pressures add up to the pressure" value={fix2(h.T)} unit="K" by="page" />
      <Row what="hand rule below the engine's first vapour by" value={g3(b.hi - h.T)} unit="K" by="page" />
      <Row what="boiling temperature of pure water at this pressure" value={fix2(pure.water)} unit="K" by="engine" />
      <Row what="boiling temperature of pure benzene at this pressure" value={fix2(pure.benzene)} unit="K" by="engine" />
      <Row what="three-phase boiling below the boiling point of benzene by" value={g3(pure.benzene - b.hi)} unit="K" by="page" />
      <Row what="three-phase boiling below the boiling point of water by" value={g3(pure.water - b.hi)} unit="K" by="page" />
    </>
  );
}

function VapourRows({ s }: { s: Still }): JSX.Element {
  const v = firstVapour(s), h = handRule(s);
  return (
    <>
      <Row what="benzene in the vapour, first row with vapour" value={g4(v.yA)} unit="mol/mol" by="engine" />
      <Row what="water in the vapour, same row" value={g4(v.yW)} unit="mol/mol" by="engine" />
      <Row what="benzene in the vapour, composition scan" value={g4(flatLine(s).yA)} unit="mol/mol" by="engine" />
      <Row what="benzene in the vapour by the hand rule" value={g4(h.yA)} unit="mol/mol" by="page" />
      <Row what="molar mass of water" value={String(MOLAR_MASS.water)} unit="kg/kmol" by="reference" />
      <Row what="molar mass of benzene" value={String(MOLAR_MASS.benzene)} unit="kg/kmol" by="reference" />
      <Row what="steam leaving with each kg of benzene, engine vapour" value={g4(steamPerKg(v.yW, v.yA))} unit="kg/kg" by="page" />
      <Row what="steam leaving with each kg of benzene, hand rule" value={g4(steamPerKg(1 - h.yA, h.yA))} unit="kg/kg" by="page" />
      <Row what="water in the condensate, engine vapour" value={g3(waterMassPercent(v.yW, v.yA))} unit="mass %" by="page" />
    </>
  );
}

function TemperatureCard(): JSX.Element {
  return (
    <Frame id="temperature" title="Example 2. The three-phase boiling temperature at atmospheric pressure"
      marks={<>{engineMark("the two neighbouring rows of the operation boil_atm (phaseSplitScan, three-phase flash per grid value) and rows of txy_atm (propertyScan1D, T_bubble along the composition)")}
        {pageMark("linear interpolation of the sum of the two vapour pressures (operation psat_atm) to the pressure; differences of temperatures")}
        <OriginMark of="reference" note={`the pressure of the scan; the measured boiling point quoted at ${MEASURED.file}:${MEASURED.line} (judged against the model, kept out of the fit)`} /></>}>
      <TemperatureRows s={STILLS.atm} />
      <Row what={`measured boiling point of water with benzene the pair record quotes (${fix2(MEASURED.T_C)} °C)`} value={fix2(measuredT_K())} unit="K" by="reference" />
    </Frame>
  );
}

function VapourCard(): JSX.Element {
  return (
    <Frame id="vapour" title="Example 3. The vapour and the steam per kilogram of benzene"
      marks={<>{engineMark("x_V_benzene and x_V_water of the first row of boil_atm that holds a vapour; y_eq_benzene of txy_atm inside the gap")}
        {pageMark("y = Psat / P by the hand rule; mass ratio = mole ratio times the ratio of the molar masses; mass per cent of water")}
        <OriginMark of="reference" note={`MW of the case's component records; the measured composition quoted at ${MEASURED.file}:${MEASURED.line}`} /></>}>
      <VapourRows s={STILLS.atm} />
      <Row what="water in the distillate, measured, as the pair record quotes" value={String(MEASURED.water_wt_percent)} unit="mass %" by="reference" />
    </Frame>
  );
}

// ---- step 4: the plateau and what follows ------------------------------------------------------

function PlateauCard(): JSX.Element {
  const s = STILLS.atm, v = firstVapour(s), z = chargeBenzene();
  return (
    <Box p="xs" style={CARD} data-card="plateau">
      <Title order={5}>Example 4. Across the plateau and above it</Title>
      {engineMark("rows of boil_atm on its fine grid and of boil_atm_above on a one-kelvin grid: amounts of the phases per mole of charge and the vapour's benzene")}
      {pageMark("lever rule: vapour fraction = benzene of the charge over benzene of the vapour")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="plateau">
          <Table.Thead><Table.Tr>
            <Table.Th>T, K</Table.Th><Table.Th>vapour, mol/mol of charge</Table.Th><Table.Th>water-rich liquid</Table.Th><Table.Th>benzene-rich liquid</Table.Th><Table.Th>benzene in the vapour</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr data-plateau-row="below">
              <Table.Td>{fix2(cell(s.boil, s.lastLL, "T"))}</Table.Td><Table.Td>0</Table.Td>
              <Table.Td>{g4(cell(s.boil, s.lastLL, "L1"))}</Table.Td><Table.Td>{g4(cell(s.boil, s.lastLL, "L2"))}</Table.Td><Table.Td>—</Table.Td>
            </Table.Tr>
            <Table.Tr data-plateau-row="above">
              <Table.Td>{fix2(v.T)}</Table.Td><Table.Td>{g4(v.V)}</Table.Td>
              <Table.Td>{g4(cell(s.boil, s.firstV, "L1"))}</Table.Td><Table.Td>0</Table.Td><Table.Td>{g4(v.yA)}</Table.Td>
            </Table.Tr>
            {ABOVE_ROWS.map((i) => { const r = aboveRow(i); return (
              <Table.Tr key={i} data-above-row={i}>
                <Table.Td>{fix2(r.T)}</Table.Td><Table.Td>{g4(r.V)}</Table.Td><Table.Td>{g4(1 - r.V)}</Table.Td><Table.Td>0</Table.Td><Table.Td>{g4(r.yA)}</Table.Td>
              </Table.Tr>); })}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt={4} data-lever="">
        Lever rule with the charge at {g4(z)} of benzene and the vapour at {g4(v.yA)}: vapour fraction {g4(leverVapour(z, v.yA))}; the engine's row gives {g4(v.V)}.
        Benzene dissolved in the water-rich liquid, same row: {g3(cell(s.boil, s.firstV, "x_L1_benzene"))} mol/mol; water dissolved in the benzene-rich liquid, last row that holds it: {g3(cell(s.boil, s.lastLL, "x_L2_water"))} mol/mol.
      </Text>
    </Box>
  );
}

// ---- step 5: the lower pressure -------------------------------------------------------------------

function LowCard(): JSX.Element {
  return (
    <Frame id="low" title="Example 5. The same still at the lower pressure"
      marks={<>{engineMark("the two neighbouring rows of boil_50kPa and rows of txy_50kPa")}
        {pageMark("the hand rule on the operation psat_50kPa; the same ratios as in Examples 2 and 3")}
        <OriginMark of="reference" note="the pressure the scan declares; MW of the component records" /></>}>
      <TemperatureRows s={STILLS.low} />
      <VapourRows s={STILLS.low} />
    </Frame>
  );
}

// ---- the open problems -------------------------------------------------------------------

export function problemSolutions(): Record<number, { lines: string[]; error: string }> {
  const lo = STILLS.low, h = handRule(lo), b = bracket(lo), v = firstVapour(lo);
  const a = firstVapour(STILLS.atm), z = chargeBenzene();
  const ratio = steamPerKg(a.yW, a.yA);
  return {
    1: {
      lines: [
        `The sum of the two vapour pressures equals ${g6(pressure(lo))} Pa at ${fix2(h.T)} K by linear interpolation between two rows of the fine table; the engine's vapour appears between ${fix2(b.lo)} and ${fix2(b.hi)} K.`,
        `Hand rule: benzene in the vapour = ${g5(h.benzene)} Pa over ${g6(pressure(lo))} Pa = ${g4(h.yA)}; the engine's first vapour holds ${g4(v.yA)}.`,
        `Steam per kg of benzene: (${g4(1 - h.yA)} times ${MOLAR_MASS.water}) over (${g4(h.yA)} times ${MOLAR_MASS.benzene}) = ${g4(steamPerKg(1 - h.yA, h.yA))} kg/kg by the hand rule; ${g4(steamPerKg(v.yW, v.yA))} kg/kg with the engine's vapour.`,
      ],
      error: "Looking for the temperature at which the vapour pressure of benzene alone equals the pressure: that is the boiling point of pure benzene, and the pot boils before it.",
    },
    2: {
      lines: [
        `Vapour of the three-phase boiling: ${g4(a.yA)} of benzene and ${g4(a.yW)} of water, in moles.  Steam per kg of benzene: ${g4(ratio)} kg/kg, so one hundred kilograms of benzene take ${g4(100 * ratio)} kg of steam with them.`,
        `Water in the condensate: ${g3(waterMassPercent(a.yW, a.yA))} mass %.`,
        `Lever rule for the equimolar charge: ${g4(z)} over ${g4(a.yA)} = ${g4(leverVapour(z, a.yA))} of the charge is vapour when the benzene-rich liquid has just gone; the engine's row gives ${g4(a.V)}, the difference being the benzene still dissolved in the water-rich liquid.`,
      ],
      error: "Taking the mole fraction of water in the vapour as the mass of steam per mass of benzene: the mole ratio has to be multiplied by the ratio of the molar masses.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      {engineMark("every temperature and mole fraction of the worked solutions is a stored result of the case")}
      {pageMark("the hand rule, the steam ratio, the mass per cent and the lever rule of steamDistillationFacts")}
      {STEAMDIST_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {sol[p.n]!.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Frequent error. {sol[p.n]!.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

// ---- the chapter ---------------------------------------------------------------------------

export type SteamDistParts = Record<"sum" | "temperature" | "vapour" | "plateau" | "low" | "problems", React.ReactNode>;

export function steamDistBlocks(parts: SteamDistParts): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: STEAMDIST_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("sum", 1, bench(parts.sum)), section("temperature", 2, bench(parts.temperature)), section("vapour", 3, bench(parts.vapour)),
    section("plateau", 4, bench(parts.plateau)), section("low", 5, bench(parts.low)), section("choice", 6),
    { id: "problems", title: "Open problems", pieces: [bench(parts.problems)] },
  ];
}

export function SteamDistillationTool(): JSX.Element {
  const b = bracket(STILLS.atm), pure = pureBoiling(STILLS.atm);
  const doc: LessonDoc = {
    form: "handbook",
    title: "Steam distillation",
    question: STEAMDIST_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          At {g6(pressure(STILLS.atm))} Pa water and benzene boil together between {fix2(b.lo)} and {fix2(b.hi)} K, where pure benzene boils at {fix2(pure.benzene)} K and pure water at {fix2(pure.water)} K.
        </Text>
        {engineMark("the bracket of the scan boil_atm and the two ends of txy_atm")}
      </Group>
    ),
    steps: STEAMDIST_STEPS,
    quiz: STEAMDIST_QUIZ,
    limits: STEAMDIST_LIMITS,
    blocks: steamDistBlocks({
      sum: <SumCard />, temperature: <TemperatureCard />, vapour: <VapourCard />, plateau: <PlateauCard />, low: <LowCard />, problems: <Problems />,
    }),
  };
  return <LessonDocument tool="steam-distillation" doc={doc} />;
}

export default SteamDistillationTool;
