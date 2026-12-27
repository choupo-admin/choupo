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
  WaterNetworkTool -- the chapter "How little fresh water" (tool id
  `water-network`; BACKLOG C1012, slice S6; status live since 2026-12-21), handbook form.

  THE TASK, in one sentence: see the least fresh water of three operations
  with a fixed contaminant load, the network the engine finds against it, and
  what a declared cleaning step changes.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The fresh flows and the
  balance are golden rows of optim20_water_network_reuse; the runs with a
  cleaning step are waterRegeneration.json (copies of
  optim21_water_network_regeneration); the interval table and the target are
  waterTarget.json, labelled ARITHMETIC OF THE TARGET, NOT AN ENGINE RUN.
  No knob: every number is a row.
\*---------------------------------------------------------------------------*/

import { Box, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { CompositeFigure, NetworkFigure, RegenerationFigure, RemovalFigure } from "./waterNetworkFigures.js";
import { WATER_LIMITS, WATER_OPENING, WATER_QUIZ, WATER_STEPS } from "./waterNetworkLesson.js";
import {
  CASE, COSTS, HAND, REGEN, REGEN_CASE, STARTS, TARGET, breakEven, closes, engineFresh, g4, g6, gs, intervals, networkBalance, pinchInterval,
} from "./waterNetworkFacts.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const recorded = (c: string): EngineRun => ({ mode: "recorded", case: c, commit: "stored results" });
const engineMark = (note: string): JSX.Element => <OriginMark of="engine" run={recorded(CASE)} note={note} />;
const regenMark = (note: string): JSX.Element => <OriginMark of="engine" run={recorded(REGEN_CASE)} note={note} />;
const targetMark = (): JSX.Element => <OriginMark of="page" arithmetic={"worked out on this page from the data of the case"} note={"a calculation from the data, not a simulation"} />;

function OperationsCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="operations">
      <Title order={5}>Example 1. The three operations, as the case declares them</Title>
      {targetMark()}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="operations">
          <Table.Thead><Table.Tr><Table.Th>operation</Table.Th><Table.Th>inlet limit, ppm</Table.Th><Table.Th>outlet limit, ppm</Table.Th><Table.Th>load, kmol/h</Table.Th><Table.Th>limiting flow, kmol/h</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {TARGET.operations.map((o) => (
              <Table.Tr key={o.name} data-row={o.name}><Table.Td>{o.name}</Table.Td><Table.Td>{o.cinPpm}</Table.Td><Table.Td>{o.coutPpm}</Table.Td><Table.Td>{o.load}</Table.Td><Table.Td>{g4(o.limitingFlow)}</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">Without reuse every operation takes its own limiting flow: {g4(TARGET.noReuseFresh)} kmol/h of fresh water.</Text>
    </Box>
  );
}

function IntervalsCard(): JSX.Element {
  const pin = pinchInterval();
  return (
    <Box p="xs" style={CARD} data-card="intervals">
      <Title order={5}>Example 2. Concentration intervals and the fresh water each boundary needs</Title>
      {targetMark()}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="intervals">
          <Table.Thead><Table.Tr><Table.Th>from, ppm</Table.Th><Table.Th>to, ppm</Table.Th><Table.Th>load in the interval, kmol/h</Table.Th><Table.Th>running load, kmol/h</Table.Th><Table.Th>fresh water needed, kmol/h</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {intervals().map((r) => (
              <Table.Tr key={r.hiPpm} data-row={r.hiPpm} data-pinch={r.hiPpm === pin.hiPpm ? "yes" : "no"}><Table.Td>{r.loPpm}</Table.Td><Table.Td>{r.hiPpm}</Table.Td><Table.Td>{r.load}</Table.Td><Table.Td>{r.cumulative}</Table.Td><Table.Td>{g6(r.freshNeeded)}</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">The pinch is the boundary at {pin.hiPpm} ppm; the target is {g6(TARGET.targetFresh)} kmol/h.</Text>
      <CompositeFigure />
    </Box>
  );
}

function NetworkCard(): JSX.Element {
  const f = TARGET.goldenFlows, b = networkBalance();
  const rows: [string, number | null, string][] = [
    ["WA", f.WA, "fresh water to A"], ["WB", f.WB, "fresh water to B"], ["LA", f.LA, "load of A (named stream)"], ["LB", f.LB, "load of B (named stream)"],
    ["LC", f.LC, "load of C (named stream)"], ["oB", f.oB, "discharge of B"], ["oC", f.oC, "discharge of C"],
  ];
  return (
    <Box p="xs" style={CARD} data-card="network">
      <Title order={5}>Example 3. The network Choupo finds</Title>
      {engineMark("results of the optimized network")}
      <NetworkFigure />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="network">
          <Table.Thead><Table.Tr><Table.Th>stream</Table.Th><Table.Th>role</Table.Th><Table.Th>flow, kmol/h</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map(([n, v, r]) => <Table.Tr key={n} data-row={n}><Table.Td>{n}</Table.Td><Table.Td>{r}</Table.Td><Table.Td>{g6(v ?? NaN)}</Table.Td></Table.Tr>)}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">Fresh water {g6(engineFresh())} kmol/h (WA plus WB) against the target {g6(TARGET.targetFresh)}.  In {g6(b.inflow)}, out {g6(b.outflow)}, residual {closes(b.residual) ? "0 (closes: below 10⁻⁶ kmol/h, round-off)" : `${g4(b.residual)} kmol/h`} (added up).</Text>
    </Box>
  );
}

function RegenerationCard(): JSX.Element {
  const f = REGEN.flows;
  const rows: [string, string, number, number][] = [
    ["WA", "fresh water to A", HAND.WA, f.WA!], ["WB", "fresh water to B", HAND.WB, f.WB!], ["WC", "fresh water to C", HAND.WC, f.WC!],
    ["total", "fresh water in all", HAND.fresh, REGEN.fresh], ["removed", "phenol taken out", HAND.removedLoad, f.removed!],
  ];
  return (
    <Box p="xs" style={CARD} data-card="regeneration">
      <Title order={5}>Example 4. The network with a cleaning step, by hand and by Choupo</Title>
      {regenMark("results of the optimized network")}
      <RegenerationFigure />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="regeneration">
          <Table.Thead><Table.Tr><Table.Th>flow, kmol/h</Table.Th><Table.Th>by hand</Table.Th><Table.Th>Choupo</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map(([n, r, h, e]) => <Table.Tr key={n} data-row={n}><Table.Td>{r}</Table.Td><Table.Td>{g6(h)}</Table.Td><Table.Td>{g6(e)}</Table.Td></Table.Tr>)}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        C takes water at {gs(HAND.limitPpm.iC)} ppm: two parts of the outlet of B at {gs(HAND.limitPpm.oB)} ppm and one part of fresh water.
        Choupo's flows are a little lower because it counts the phenol in the stream.
      </Text>
    </Box>
  );
}

function PaysCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="pays">
      <Title order={5}>Example 5. The cost of cleaning, and how much it removes</Title>
      {regenMark("one optimization for each row and each point")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="costs">
          <Table.Thead><Table.Tr><Table.Th>cost of cleaning one kmol, kmol of fresh water</Table.Th><Table.Th>water cleaned, kmol/h</Table.Th><Table.Th>fresh water, kmol/h</Table.Th><Table.Th>bill, kmol/h of fresh water</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{COSTS.map((r) => <Table.Tr key={r.cost} data-row={r.cost}><Table.Td>{r.cost}</Table.Td><Table.Td>{g6(r.flows.aR!)}</Table.Td><Table.Td>{g6(r.fresh)}</Table.Td><Table.Td>{g6(r.bill)}</Table.Td></Table.Tr>)}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">By hand the switch is at a cost of {gs(breakEven(HAND.removal))}.</Text>
      <RemovalFigure />
    </Box>
  );
}

function StartsCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="starts">
      <Title order={5}>Example 6. Five starts of the same problem</Title>
      {regenMark("one optimization for each row")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="starts">
          <Table.Thead><Table.Tr><Table.Th>start</Table.Th><Table.Th>fresh water given at the start to A, B, C, kmol/h</Table.Th><Table.Th>share of the water of B that goes to C, start and end</Table.Th><Table.Th>fresh water found, kmol/h</Table.Th><Table.Th>bill</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {STARTS.map((r, i) => (
              <Table.Tr key={i} data-row={i + 1}><Table.Td>{i + 1}</Table.Td><Table.Td>{r.start.WA}, {r.start.WB}, {r.start.WC}</Table.Td>
                <Table.Td>{r.start.sBC} → {r.flows ? gs(r.flows.bC! / r.flows.oB!) : "no answer"}</Table.Td>
                <Table.Td>{r.fresh === undefined ? "no answer" : g6(r.fresh)}</Table.Td><Table.Td>{r.bill === undefined ? "no answer" : g6(r.bill)}</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">Every row ends with the optimality conditions satisfied.  Only the lower bill is worth keeping.</Text>
    </Box>
  );
}

export function waterNetworkBlocks(parts: Record<"operations" | "intervals" | "network" | "regeneration" | "pays" | "starts" | "limits", React.ReactNode>): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: WATER_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("operations", 1, bench(parts.operations)),
    section("intervals", 2, bench(parts.intervals)),
    section("network", 3, bench(parts.network)),
    section("regeneration", 4, bench(parts.regeneration)),
    section("pays", 5, bench(parts.pays)),
    section("starts", 6, bench(parts.starts)),
    section("limits", 7, bench(parts.limits)),
  ];
}

export function WaterNetworkTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "How little fresh water",
    question: WATER_OPENING,
    openingNumber: (
      <Text size="sm" data-opening-number="">
        The target is {g6(TARGET.targetFresh)} kmol/h of fresh water; Choupo's network uses {g6(engineFresh())} kmol/h.
        With a step that cleans used water, {g6(REGEN.fresh)} kmol/h are enough.
        {" "}{targetMark()}{engineMark("fresh water flows")}
      </Text>
    ),
    steps: WATER_STEPS,
    quiz: WATER_QUIZ,
    limits: WATER_LIMITS,
    predictions: [],
    blocks: waterNetworkBlocks({
      operations: <OperationsCard />, intervals: <IntervalsCard />, network: <NetworkCard />,
      regeneration: <RegenerationCard />, pays: <PaysCard />, starts: <StartsCard />,
      limits: <Text size="sm">The target comes from the data alone; each answer of Choupo is certified at one point only.</Text>,
    }),
  };
  return <LessonDocument tool="water-network" doc={doc} />;
}

export default WaterNetworkTool;
