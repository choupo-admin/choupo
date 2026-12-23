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
  ColdFromHeatTool -- the chapter "Cold from heat" (tool id `cold-from-heat`;
  BACKLOG C776, slice B1, reduced form), in the handbook form (lessonDocument.tsx).
  LIVE: one engine run of steady/power/heatPump02_water_vacuum_cycle feeds every
  engine row; the steam jet reads the Laval chapter's own ejector function.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Rows marked "engine" are rows of the
  live run; rows marked "reference" are utility records or the quoted records of the
  absorption box; rows marked "page" are the page's arithmetic on those rows (a
  division by a mass flow, a ratio of two powers, the product of two Carnot factors,
  the model's entrainment ratio times two engine ratios), all in coldFromHeatFacts.ts.
  The drawing of the absorption machine carries NO number.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { COLD_LIMITS, COLD_OPENING, COLD_PROBLEMS, COLD_QUIZ, COLD_STEPS } from "./coldFromHeatLesson.js";
import {
  ABSORPTION_RECORDS, BOILER, COLD_WITNESS, COMPRESSOR, CONDENSER, EVAPORATOR, VALVE, boilerPerKg, boundFactors,
  boundTemperatures, boundaryResidual, coldPerKg, compressionPerKg, compressorCop, energy, jetEntrainment, jetHeatRatio,
  jetInput, kpi, liftCostRatio, loopSum, pressureRatio, pumpWork_W, reversibleHeatRatio, state,
} from "./coldFromHeatFacts.js";

export const COLD_THEORY_LABEL = "sec:cold-from-heat";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4), g5 = sig(5);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly never[] = [];

const live = (busy: boolean, key: string): EngineRun => ({ mode: "live", case: COLD_WITNESS, busy, runKey: key });
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} note="the page's arithmetic on engine numbers" />;

type By = "engine" | "page" | "reference" | "assumption";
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

// ---- step 1: the reversible bound -------------------------------------------------------

function BoundCard({ r, busy }: { r: RunResult | null; busy: boolean }): JSX.Element {
  const t = boundTemperatures(r), f = boundFactors(t);
  return (
    <Frame id="bound" title="Example 1. The reversible bound from three temperatures"
      marks={<><OriginMark of="reference" note="supply temperature of the low-pressure steam record and return temperature of the cooling-water record (data/standards/utilities/)" />
        <OriginMark of="engine" run={live(busy, "bound")} note="the evaporating temperature the evaporator prints" />
        {pageMark("the Carnot factor of the source, the Carnot coefficient of cooling, their product")}</>}>
      <Row what="heat source: steam supply temperature" value={g5(t?.Tg)} unit="K" by="reference" />
      <Row what="surroundings: cooling-water return temperature" value={g5(t?.T0)} unit="K" by="reference" />
      <Row what="cold level: evaporating temperature of the run" value={g5(t?.Te)} unit="K" by="engine" />
      <Row what="Carnot factor of the heat source" value={g4(f.engine)} unit="-" by="page" />
      <Row what="Carnot coefficient of performance of cooling between the cold level and the surroundings" value={g4(f.refrigerator)} unit="-" by="page" />
      <Row what="reversible heat ratio, the product" value={g4(reversibleHeatRatio(t))} unit="-" by="page" />
    </Frame>
  );
}

// ---- step 2: the water half, the compressor against the pump ---------------------------------

function WaterCard({ r, busy }: { r: RunResult | null; busy: boolean }): JSX.Element {
  const e = energy(r), lo = state(r, VALVE.outlet), hi = state(r, VALVE.inlet);
  return (
    <Frame id="water" title="Example 2. Water at vacuum: the cold, the compressor and the pump"
      marks={<><OriginMark of="engine" run={live(busy, "water")} note="unit kpis and stream rows of the one run: the loop, the pump line and the boiler line" />
        {pageMark("a power over a mass flow, a ratio of two powers, a ratio of two pressures, the sum of the loop")}</>}>
      <Row what="evaporating temperature" value={g5(kpi(r, EVAPORATOR.unit, "Tsat"))} unit="K" by="engine" />
      <Row what="condensing temperature" value={g5(kpi(r, CONDENSER.unit, "Tsat"))} unit="K" by="engine" />
      <Row what="evaporating pressure" value={g5(lo.P)} unit="Pa" by="engine" />
      <Row what="condensing pressure" value={g5(hi.P)} unit="Pa" by="engine" />
      <Row what="pressure ratio of the lift" value={g4(pressureRatio(r))} unit="-" by="page" />
      <Row what="cold picked up in the evaporator" value={g5(e.Qe)} unit="kW" by="engine" />
      <Row what="compressor shaft work" value={g5(e.W)} unit="kW" by="engine" />
      <Row what="compressor outlet temperature" value={g5(kpi(r, COMPRESSOR.unit, "T_out"))} unit="K" by="engine" />
      <Row what="heat rejected in the condenser" value={g5(e.Qc)} unit="kW" by="engine" />
      <Row what="sum of the three flows of the loop" value={g3(loopSum(e))} unit="kW" by="page" />
      <Row what="first-law residual of the plant boundary" value={g3(boundaryResidual(r))} unit="kW" by="engine" />
      <Row what="cold per kg of refrigerant" value={g5(coldPerKg(r))} unit="kJ/kg" by="page" />
      <Row what="compressor work per kg of refrigerant" value={g5(compressionPerKg(r))} unit="kJ/kg" by="page" />
      <Row what="pump shaft work, the same mass of liquid across the same two pressures" value={g5(pumpWork_W(r))} unit="W" by="engine" />
      <Row what="compressor work over pump work" value={g4(liftCostRatio(r))} unit="-" by="page" />
    </Frame>
  );
}

// ---- step 3: the absorption machine, drawn, with the box that says why it has no number ---------------

export function AbsorptionFigure(): JSX.Element {
  const INK = "currentColor", FAINT = "var(--mantine-color-dimmed)", ACCENT = "var(--mantine-color-blue-6)";
  const t = { fontSize: 11, fill: INK } as const;
  const box = (x: number, y: number, w: number, h: number, name: string, grey = false): JSX.Element => (
    <g opacity={grey ? 0.4 : 1}>
      <rect x={x} y={y} width={w} height={h} rx={6} fill="none" stroke={grey ? FAINT : INK} strokeWidth={1.4} strokeDasharray={grey ? "4 3" : undefined} />
      <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" {...t}>{name}</text>
    </g>
  );
  const line = (d: string, color = INK): JSX.Element => <path d={d} fill="none" stroke={color} strokeWidth={1.5} />;
  return (
    <Box data-figure="absorption" style={SCROLL}>
      <svg viewBox="0 0 640 250" width="100%" role="img" aria-label="An absorption machine: condenser, valve and evaporator as in the compressor machine; absorber, solution pump and steam-heated generator in place of the compressor">
        {box(40, 20, 120, 44, "condenser")}
        {box(40, 170, 120, 44, "evaporator")}
        {box(58, 100, 84, 36, "valve")}
        {box(225, 90, 150, 44, "compressor, not used", true)}
        {box(470, 20, 130, 44, "generator")}
        {box(470, 170, 130, 44, "absorber")}
        {box(410, 99, 100, 36, "solution pump")}
        {line("M 100 64 L 100 100")}
        {line("M 100 136 L 100 170")}
        {line("M 160 192 L 470 192", ACCENT)}
        {line("M 490 170 L 490 135", ACCENT)}
        {line("M 490 99 L 490 64", ACCENT)}
        {line("M 570 64 L 570 170", ACCENT)}
        {line("M 470 42 L 160 42", ACCENT)}
        <text x={300} y={152} textAnchor="middle" {...t} fill={FAINT}>replaced by the three devices at the right</text>
        <text x={535} y={14} textAnchor="middle" {...t}>steam in</text>
        <text x={535} y={236} textAnchor="middle" {...t}>cooling water out</text>
        <text x={576} y={114} {...t}>solution</text>
        <text x={576} y={128} {...t}>returns</text>
      </svg>
    </Box>
  );
}

function AbsorptionBox(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="absorption-box">
      <Title order={5}>Why the page shows no number of an absorption machine</Title>
      <OriginMark of="reference" note="the two records of the catalogue that carry the working pairs" />
      <Text size="sm" mt={4}>
        The refrigerant half of the machine is the loop run above.  The solution half would need the vapour pressure, the enthalpy and
        the solubility limit of the working pair over the range of a chiller, and the catalogue holds each pair as follows.
      </Text>
      <Stack gap={2} mt={4} data-records="">
        {ABSORPTION_RECORDS.map((rec) => (
          <Text key={rec.id} size="sm" data-record={rec.id}>
            <Text span ff="monospace" size="xs">{rec.file}:{rec.line}</Text>: {rec.says}.
          </Text>
        ))}
      </Stack>
      <Text size="sm" mt={4}>
        A chiller holds lithium bromide at about half the mass of the solution between about thirty and a hundred degrees Celsius, and a
        generator holds ammonia in water at a large fraction of ammonia at high pressure.  A number from either record at those
        conditions would lie outside the range of its fit.  A number of an absorption machine would need a
        model of lithium bromide and water over the range of a chiller, or one of ammonia and water at generator conditions.
      </Text>
    </Box>
  );
}

// ---- step 4: the heat ratio ----------------------------------------------------------------

function HeatRatioCard({ r, busy }: { r: RunResult | null; busy: boolean }): JSX.Element {
  const t = boundTemperatures(r);
  return (
    <Frame id="heat-ratio" title="Example 3. What the heat buys, against what the work buys"
      marks={<><OriginMark of="engine" run={live(busy, "heatRatio")} note="the duties of the compressor machine of the run" />
        {pageMark("the reversible heat ratio of the first section; the coefficient of performance as heat over work")}</>}>
      <Row what="reversible heat ratio of a heat-driven refrigerator, the bound" value={g4(reversibleHeatRatio(t))} unit="-" by="page" />
      <Row what="coefficient of performance of cooling of the compressor machine of the run (paid in work)" value={g4(compressorCop(r))} unit="-" by="page" />
      <Row what="heat ratio of a real absorption machine" value="not run" unit="" by="reference" />
      <Row what="hot water that drives a single-stage machine on water and lithium bromide, a typical value (US Department of Energy, DOE/EE-1608, Table 2: 190 °F)" value="88" unit="°C" by="reference" />
    </Frame>
  );
}

// ---- step 5: the steam jet -----------------------------------------------------------------

function JetCard({ r, busy }: { r: RunResult | null; busy: boolean }): JSX.Element {
  const e = jetInput(r), w = jetEntrainment(r), m = state(r, BOILER.outlet);
  return (
    <Frame id="jet" title="Example 4. The steam jet through the ejector model of the Laval chapter"
      marks={<><OriginMark of="engine" run={live(busy, "jet")} note="the motive steam, the cold vapour and the pressures of the run, and the boiler line" />
        <OriginMark of="assumption" assumed="the three efficiencies of the Laval chapter's ejector (nozzle, mixing, diffuser); steam as a dry perfect gas" />
        {pageMark("the entrainment ratio returned by ejectorEntrainment of the Laval chapter, and the heat ratio built on it")}</>}>
      <Row what="motive steam pressure (the Laval chapter's motive state)" value={g5(m.P)} unit="Pa" by="engine" />
      <Row what="motive steam temperature" value={g5(m.T)} unit="K" by="engine" />
      <Row what="suction (cold vapour) pressure" value={g5(state(r, EVAPORATOR.outlet).P)} unit="Pa" by="engine" />
      <Row what="suction temperature" value={g5(state(r, EVAPORATOR.outlet).T)} unit="K" by="engine" />
      <Row what="discharge-to-suction pressure ratio the jet must reach" value={g4(pressureRatio(r))} unit="-" by="page" />
      <Row what="heat-capacity ratio of steam of the model, from its recorded heat capacity" value={g4(e?.k)} unit="-" by="page" />
      <Row what="nozzle, mixing and diffuser efficiencies of the model" value={e ? `${e.etaN}, ${e.etaM}, ${e.etaD}` : "—"} unit="-" by="assumption" />
      <Row what="entrainment ratio: kg of cold vapour per kg of motive steam" value={g4(w)} unit="-" by="page" />
      <Row what="motive steam per kg of cold vapour lifted" value={g4(w !== null && w > 0 ? 1 / w : null)} unit="kg/kg" by="page" />
      <Row what="cold per kg of cold vapour" value={g5(coldPerKg(r))} unit="kJ/kg" by="page" />
      <Row what="boiler heat per kg of motive steam" value={g5(boilerPerKg(r))} unit="kJ/kg" by="page" />
      <Row what="heat ratio of the jet, engine rows times the model's entrainment ratio (mixed origin)" value={g3(jetHeatRatio(r))} unit="-" by="page" />
    </Frame>
  );
}

// ---- step 6: which one, when ----------------------------------------------------------------

function CompareCard({ r, busy }: { r: RunResult | null; busy: boolean }): JSX.Element {
  const cell = (v: string): JSX.Element => <Table.Td>{v}</Table.Td>;
  return (
    <Box p="xs" style={CARD} data-card="compare">
      <Title order={5}>Example 5. The three machines</Title>
      <OriginMark of="engine" run={live(busy, "compare")} note="the compressor's coefficient of performance and the jet's heat ratio are rows of the run of this page" />
      {pageMark("coefficient of performance and heat ratio as the ratios of the run's rows")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="compare">
          <Table.Thead><Table.Tr>
            <Table.Th>machine</Table.Th><Table.Th>paid in</Table.Th><Table.Th>ratio the engine shows</Table.Th><Table.Th>value</Table.Th><Table.Th>what the engine shows</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr data-machine="compressor">{cell("compressor")}{cell("shaft work")}{cell("coefficient of performance")}{cell(g4(compressorCop(r)))}{cell("the loop, live")}</Table.Tr>
            <Table.Tr data-machine="absorption">{cell("absorption")}{cell("heat, with watts at the pump")}{cell("heat ratio")}{cell("not run")}{cell("the refrigerant half and the pump's watts; the solution half is drawn")}</Table.Tr>
            <Table.Tr data-machine="jet">{cell("steam jet")}{cell("motive steam")}{cell("heat ratio (mixed origin)")}{cell(g3(jetHeatRatio(r)))}{cell("the water half and the boiler line; the ejector on the Laval chapter's model")}</Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the open problems -------------------------------------------------------------------

export function problemSolutions(r: RunResult | null): Record<number, { lines: string[]; error: string }> {
  const t = boundTemperatures(r), f = boundFactors(t), zr = reversibleHeatRatio(t);
  const e = energy(r), w = jetEntrainment(r);
  const mCold = state(r, EVAPORATOR.outlet).m;
  return {
    1: {
      lines: [
        `Carnot factor of the steam: ${g4(f.engine)}; Carnot coefficient of cooling: ${g4(f.refrigerator)}.`,
        `Reversible heat ratio: ${g4(f.engine)} times ${g4(f.refrigerator)} = ${g4(zr)}.`,
        `Heat for one megawatt of cold: 1000 kW divided by ${g4(zr)} = ${g4(zr === null ? null : 1000 / zr)} kW, at the reversible limit; every real machine needs more.`,
      ],
      error: "Using the Carnot coefficient of cooling alone: it describes the refrigerator, and the heat that drives it is worth only the Carnot factor of the source.",
    },
    2: {
      lines: [
        `Compressor ${g5(e.W === null ? null : e.W * 1000)} W against pump ${g5(pumpWork_W(r))} W: the ratio is ${g4(liftCostRatio(r))}.`,
        `The pressure ratio of the two lifts is ${g4(pressureRatio(r))}, the same for both.`,
        "The compressor works on a vapour whose volume is large and shrinks as it is compressed; the pump works on a liquid whose volume is small and fixed, so the work, which is volume times pressure rise, differs by roughly the ratio of the two volumes.",
      ],
      error: "Expecting the work to follow the pressure ratio alone: it follows the pressure rise times the volume lifted.",
    },
    3: {
      lines: [
        `Entrainment ratio of the model: ${g4(w)} kg of cold vapour per kg of motive steam (the Laval chapter's function).`,
        `Motive steam for the cold vapour of the run: ${g4(mCold !== null && w !== null && w > 0 ? mCold / w : null)} kg/s.`,
        `Heat ratio of the jet: ${g3(jetHeatRatio(r))} (mixed origin: two engine ratios and the model's entrainment ratio).  The motive steam flow and the heat ratio rest on the model; the cold per kg and the boiler heat per kg are engine rows.`,
      ],
      error: "Reading the model's heat ratio as a design value: the model treats steam as a dry perfect gas, which overstates the energy of a jet whose steam condenses in the nozzle.",
    },
  };
}

function Problems({ r, busy, err }: { r: RunResult | null; busy: boolean; err: string | null }): JSX.Element {
  const sol = problemSolutions(r);
  return (
    <Stack gap="sm" data-problems="">
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the case</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <OriginMark of="engine" run={live(busy, "problems")} note="every power, temperature and flow of the worked solutions is a row of the run of this page" />
      {pageMark("heat = cold / heat ratio; ratios of two powers; the entrainment ratio of the Laval chapter's function")}
      {COLD_PROBLEMS.map((p) => (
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

export type ColdParts = Record<"bound" | "water" | "absorption" | "heatRatio" | "jet" | "compare" | "problems", React.ReactNode>;

export function coldBlocks(parts: ColdParts): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: COLD_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("bound", 1, bench(parts.bound)), section("water", 2, bench(parts.water)), section("absorption", 3, bench(parts.absorption)),
    section("heat-ratio", 4, bench(parts.heatRatio)), section("jet", 5, bench(parts.jet)), section("compare", 6, bench(parts.compare)),
    { id: "problems", title: "Open problems", pieces: [bench(parts.problems)] },
  ];
}

export function ColdFromHeatTool({ run: given }: { run?: RunResult | null } = {}): JSX.Element {
  const liveRun = useMethodRun(COLD_WITNESS, NO_OVERRIDES, "", "choupoSolve");
  const injected = given !== undefined;
  const r = injected ? given : liveRun.result;
  const busy = !injected && liveRun.busy;
  const err = injected ? null : liveRun.err;
  const t = boundTemperatures(r);
  const doc: LessonDoc = {
    form: "handbook",
    title: "Cold from heat",
    question: COLD_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Between the steam, the cooling water and the chilled level of the run, a reversible heat-driven refrigerator would pick up {g4(reversibleHeatRatio(t))} units of cold per unit of heat.
        </Text>
        <OriginMark of="page" arithmetic="the product of the Carnot factor of the steam and the Carnot coefficient of performance of cooling" />
      </Group>
    ),
    steps: COLD_STEPS,
    quiz: COLD_QUIZ,
    limits: COLD_LIMITS,
    blocks: coldBlocks({
      bound: <BoundCard r={r} busy={busy} />,
      water: <WaterCard r={r} busy={busy} />,
      absorption: <Stack gap="xs"><AbsorptionFigure /><AbsorptionBox /></Stack>,
      heatRatio: <HeatRatioCard r={r} busy={busy} />,
      jet: <JetCard r={r} busy={busy} />,
      compare: <CompareCard r={r} busy={busy} />,
      problems: <Problems r={r} busy={busy} err={err} />,
    }),
  };
  return <LessonDocument tool="cold-from-heat" doc={doc} />;
}

export default ColdFromHeatTool;
