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
  with a fixed contaminant load, and the network the engine finds against it.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The fresh flows and the
  balance are golden rows of optim20_water_network_reuse (engine); the
  interval table and the target are waterTarget.json, labelled ARITHMETIC OF
  THE TARGET, NOT AN ENGINE RUN (page).  No knob: every number is a row.
\*---------------------------------------------------------------------------*/

import { Box, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { CompositeFigure, NetworkFigure } from "./waterNetworkFigures.js";
import { WATER_LIMITS, WATER_OPENING, WATER_QUIZ, WATER_STEPS } from "./waterNetworkLesson.js";
import { CASE, TARGET, closes, engineFresh, g4, g6, intervals, networkBalance, pinchInterval } from "./waterNetworkFacts.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const recorded = (c: string): EngineRun => ({ mode: "recorded", case: c, commit: "golden rows" });
const engineMark = (note: string): JSX.Element => <OriginMark of="engine" run={recorded(CASE)} note={note} />;
const targetMark = (): JSX.Element => <OriginMark of="page" arithmetic="exact arithmetic on the case's declared numbers" note="ARITHMETIC OF THE TARGET, not an engine run" />;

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
      <Title order={5}>Example 3. The network the engine finds</Title>
      {engineMark("golden rows of the converged run")}
      <NetworkFigure />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="network">
          <Table.Thead><Table.Tr><Table.Th>stream</Table.Th><Table.Th>role</Table.Th><Table.Th>flow, kmol/h</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map(([n, v, r]) => <Table.Tr key={n} data-row={n}><Table.Td>{n}</Table.Td><Table.Td>{r}</Table.Td><Table.Td>{g6(v ?? NaN)}</Table.Td></Table.Tr>)}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">Fresh water {g6(engineFresh())} kmol/h (page sum of WA and WB) against the target {g6(TARGET.targetFresh)}.  In {g6(b.inflow)}, out {g6(b.outflow)}, residual {closes(b.residual) ? "0 (closes: below 10⁻⁶ kmol/h, round-off)" : `${g4(b.residual)} kmol/h`} (page sum of golden rows).</Text>
    </Box>
  );
}

export function waterNetworkBlocks(parts: Record<"operations" | "intervals" | "network" | "limits", React.ReactNode>): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: WATER_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("operations", 1, bench(parts.operations)),
    section("intervals", 2, bench(parts.intervals)),
    section("network", 3, bench(parts.network)),
    section("limits", 4, bench(parts.limits)),
  ];
}

export function WaterNetworkTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "How little fresh water",
    question: WATER_OPENING,
    openingNumber: (
      <Text size="sm" data-opening-number="">
        The target is {g6(TARGET.targetFresh)} kmol/h of fresh water; the engine's network uses {g6(engineFresh())} kmol/h.
        {" "}{targetMark()}{engineMark("golden fresh flows")}
      </Text>
    ),
    steps: WATER_STEPS,
    quiz: WATER_QUIZ,
    limits: WATER_LIMITS,
    predictions: [],
    blocks: waterNetworkBlocks({
      operations: <OperationsCard />, intervals: <IntervalsCard />, network: <NetworkCard />,
      limits: <Text size="sm">The target is arithmetic on declared numbers; the engine certifies its own run locally.</Text>,
    }),
  };
  return <LessonDocument tool="water-network" doc={doc} />;
}

export default WaterNetworkTool;
