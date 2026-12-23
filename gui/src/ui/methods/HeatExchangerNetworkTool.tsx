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
  HeatExchangerNetworkTool -- the chapter "From targets to a network" (tool id
  `heat-exchanger-network`; BACKLOG C1012, slice S5; status live since 2026-12-21), in the
  handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: read the pinch pass on a network that meets its
  targets and on one with a match across the pinch.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every table cell is a golden row
  of hen01_four_stream_mer or hen02_cross_pinch (henNetworkTable.json); the
  counts, the CP rule and the crossing heat are page arithmetic.  No knob.
\*---------------------------------------------------------------------------*/

import { Box, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import type { Prediction } from "./lessonPredict.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { GridDiagram } from "./henNetworkFigures.js";
import { HEN_LIMITS, HEN_OPENING, HEN_QUIZ, HEN_STEPS, ONE, TWO } from "./henNetworkLesson.js";
import {
  CASE_ONE, CASE_TWO, atPinch, celsius, cpCold, cpHot, cpRuleHolds, crossingHeat, excessCooling, excessHeating, g3, g4, g5,
  minimumUnits, pairOf, processStreams, region, streamCount, unitCount, type NetworkCase,
} from "./henNetworkFacts.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const recorded = (c: string): EngineRun => ({ mode: "recorded", case: c, commit: "recorded table" });
const engineMark = (c: string, note: string): JSX.Element => <OriginMark of="engine" run={recorded(c)} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} note={"worked out on this page from the computed values"} />;

// ---- step 1: the three numbers -----------------------------------------------------------------------------------------

function TargetsCard(): JSX.Element {
  const p = ONE.pinch;
  return (
    <Box p="xs" style={CARD} data-card="targets">
      <Title order={5}>Example 1. The targets and the count</Title>
      {engineMark(CASE_ONE, "targets from the pinch analysis")}{pageMark("counted streams; N - 1 units per region")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="targets">
          <Table.Thead><Table.Tr><Table.Th>stream</Table.Th><Table.Th>kind</Table.Th><Table.Th>supply, °C</Table.Th><Table.Th>target, °C</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {processStreams(ONE).map((s) => <Table.Tr key={s.id} data-row={s.id}><Table.Td>{s.id}</Table.Td><Table.Td>{s.kind}</Table.Td><Table.Td>{celsius(s.supply)}</Table.Td><Table.Td>{celsius(s.target)}</Table.Td></Table.Tr>)}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt={4} data-row="targets-line">Least heating {g5(p.Q_H_min_kW)} kW; least cooling {g5(p.Q_C_min_kW)} kW; pinch {celsius(p.T_pinch_hot_K)} °C hot side, {celsius(p.T_pinch_cold_K)} °C cold side.  Streams above the pinch (utility included): {streamCount(ONE, "above")}; below: {streamCount(ONE, "below")}; smallest number of units: {minimumUnits(ONE)}.</Text>
    </Box>
  );
}

// ---- step 2 and 3: the matches -----------------------------------------------------------------------------------------

function MatchesCard({ c, id }: { c: NetworkCase; id: string }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{id === "matches" ? "Example 2. The matches of the first case against the pinch" : "Example 5. The matches of the second case"}</Title>
      {engineMark(c.id, "duty, end temperatures and area of each exchanger")}{pageMark("CP = duty / temperature change; region and rule checks")}
      <GridDiagram c={c} id={`grid-${id}`} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
          <Table.Thead><Table.Tr><Table.Th>exchanger</Table.Th><Table.Th>pair</Table.Th><Table.Th>duty, kW</Table.Th><Table.Th>hot side, °C</Table.Th><Table.Th>cold side, °C</Table.Th><Table.Th>area, m²</Table.Th><Table.Th>CP hot, kW/K</Table.Th><Table.Th>CP cold, kW/K</Table.Th><Table.Th>region</Table.Th><Table.Th>at the pinch</Table.Th><Table.Th>CP rule</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {c.exchangers.map((x) => {
              const r = region(x, c.pinch), rule = cpRuleHolds(x, r);
              return (
                <Table.Tr key={x.name} data-row={x.name}>
                  <Table.Td>{x.name}</Table.Td><Table.Td>{pairOf(x)}</Table.Td><Table.Td>{g4(x.Q_kW)}</Table.Td>
                  <Table.Td>{celsius(x.T_hot_in)} to {celsius(x.T_hot_out)}</Table.Td><Table.Td>{celsius(x.T_cold_in)} to {celsius(x.T_cold_out)}</Table.Td>
                  <Table.Td>{g3(x.area)}</Table.Td><Table.Td>{g3(cpHot(x))}</Table.Td><Table.Td>{g3(cpCold(x))}</Table.Td>
                  <Table.Td>{r}</Table.Td><Table.Td>{atPinch(x, c.pinch) ? "yes" : "no"}</Table.Td><Table.Td>{rule === null ? "not bound" : !atPinch(x, c.pinch) ? "not at the pinch" : rule ? "holds" : "violated"}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function UtilitiesCard({ c, id }: { c: NetworkCase; id: string }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{id === "utilities" ? "Example 3. The utility units of the first case" : "Example 6. The utility units of the second case"}</Title>
      {engineMark(c.id, "duty and end temperatures of each utility unit")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
          <Table.Thead><Table.Tr><Table.Th>unit</Table.Th><Table.Th>duty, kW</Table.Th><Table.Th>from, °C</Table.Th><Table.Th>to, °C</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {c.utilities.map((u) => <Table.Tr key={u.name} data-row={u.name}><Table.Td>{u.name}</Table.Td><Table.Td>{g4(u.Q_kW)}</Table.Td><Table.Td>{celsius(u.T_in)}</Table.Td><Table.Td>{celsius(u.T_out)}</Table.Td></Table.Tr>)}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- step 4 and 5: current against target ------------------------------------------------------------------------------

function CurrentCard({ c, id }: { c: NetworkCase; id: string }): JSX.Element {
  const p = c.pinch;
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{id === "current" ? "Example 4. Current against target, first case" : "Example 7. Current against target, second case"}</Title>
      {engineMark(c.id, "targets and current utility duties from the pinch analysis")}{pageMark("excess = current - target; crossing heat = duty of the exchanger across the pinch")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
          <Table.Thead><Table.Tr><Table.Th>utility</Table.Th><Table.Th>current, kW</Table.Th><Table.Th>target, kW</Table.Th><Table.Th>excess, kW</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr data-row="heating"><Table.Td>heating</Table.Td><Table.Td>{g5(p.Q_heat_current_kW)}</Table.Td><Table.Td>{g5(p.Q_H_min_kW)}</Table.Td><Table.Td>{g3(excessHeating(c))}</Table.Td></Table.Tr>
            <Table.Tr data-row="cooling"><Table.Td>cooling</Table.Td><Table.Td>{g5(p.Q_cool_current_kW)}</Table.Td><Table.Td>{g5(p.Q_C_min_kW)}</Table.Td><Table.Td>{g3(excessCooling(c))}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt={4} data-row="crossing-line">Heat across the pinch through process exchangers: {g4(crossingHeat(c))} kW.  Units in the network: {unitCount(c)}; smallest number: {minimumUnits(c)}.</Text>
    </Box>
  );
}

// ---- the problems ------------------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const x = TWO.exchangers.find((e) => region(e, TWO.pinch) === "across")!;
  return (
    <Box p="xs" style={CARD} data-card="problems">
      <Title order={5}>Open problems, with worked solutions</Title>
      {pageMark("sums and differences of computed values")}
      <Box mt="xs" data-problem="p1">
        <Text size="sm">The second case adds one cooler and moves one match.  By how much does each utility exceed its target, and which exchanger accounts for it?</Text>
        <details><summary style={{ cursor: "pointer" }}>Worked solution</summary>
          <Text size="sm" mt={4}>Heating exceeds the target by {g4(excessHeating(TWO))} kW and cooling by {g4(excessCooling(TWO))} kW.  The exchanger {x.name} has its hot side at {celsius(x.T_hot_in)} to {celsius(x.T_hot_out)} °C, above the pinch at {celsius(TWO.pinch.T_pinch_hot_K)} °C, and its cold side at {celsius(x.T_cold_in)} to {celsius(x.T_cold_out)} °C, below the pinch at {celsius(TWO.pinch.T_pinch_cold_K)} °C; its duty of {g4(x.Q_kW)} kW is the heat that crossed.</Text>
        </details>
      </Box>
      <Box mt="xs" data-problem="p2">
        <Text size="sm">Count the units of the first case and compare with the smallest number.</Text>
        <details><summary style={{ cursor: "pointer" }}>Worked solution</summary>
          <Text size="sm" mt={4}>The case holds {ONE.exchangers.length} exchangers and {ONE.utilities.length} utility units, {unitCount(ONE)} in all.  Above the pinch {streamCount(ONE, "above")} streams need at least {streamCount(ONE, "above") - 1} units and below it {streamCount(ONE, "below")} streams need at least {streamCount(ONE, "below") - 1}: {minimumUnits(ONE)} in all, so the network reaches the smallest number.</Text>
        </details>
      </Box>
    </Box>
  );
}

// ---- the prediction and the chapter ----------------------------------------------------------------------------------

export const PREDICTIONS: readonly Prediction[] = [
  { id: "hen-a", q: "One match is moved across the pinch.  How does the excess heating compare with the duty of that exchanger?",
    options: ["It is larger", "It is equal, to the accuracy of the solution", "It is smaller"],
    observed: (() => { const d = excessHeating(TWO) / crossingHeat(TWO); return d > 1.01 ? 0 : d < 0.99 ? 2 : 1; })(),
    why: "Excess heating is the current heating minus the target; it equals the duty of the exchanger." },
];

export function heatExchangerNetworkBlocks(parts: Record<"targets" | "matches" | "utilities" | "current" | "cross" | "crossUtilities" | "crossCurrent" | "problems", React.ReactNode>): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: HEN_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("targets", 1, bench(parts.targets)),
    section("design", 2, bench(parts.matches)),
    section("network", 3, bench(parts.utilities)),
    section("current", 4, bench(parts.current)),
    section("cross", 5, { kind: "predict", id: "hen-a", children: <>{parts.cross}{parts.crossUtilities}{parts.crossCurrent}</> }),
    section("states", 6, bench(parts.problems)),
  ];
}

export function HeatExchangerNetworkTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "From targets to a network",
    question: HEN_OPENING,
    openingNumber: (
      <Text size="sm" data-opening-number="">
        The first network uses {g5(ONE.pinch.Q_heat_current_kW)} kW of heating against a target of {g5(ONE.pinch.Q_H_min_kW)} kW; the second uses {g5(TWO.pinch.Q_heat_current_kW)} kW.
        {" "}{engineMark(`${CASE_ONE}, ${CASE_TWO}`, "current and target heating from pinch analysis")}
      </Text>
    ),
    steps: HEN_STEPS,
    quiz: HEN_QUIZ,
    limits: HEN_LIMITS,
    predictions: PREDICTIONS,
    blocks: heatExchangerNetworkBlocks({
      targets: <TargetsCard />, matches: <MatchesCard c={ONE} id="matches" />, utilities: <UtilitiesCard c={ONE} id="utilities" />,
      current: <CurrentCard c={ONE} id="current" />, cross: <MatchesCard c={TWO} id="crossMatches" />,
      crossUtilities: <UtilitiesCard c={TWO} id="crossUtilities" />, crossCurrent: <CurrentCard c={TWO} id="crossCurrent" />, problems: <Problems />,
    }),
  };
  return <LessonDocument tool="heat-exchanger-network" doc={doc} />;
}

export default HeatExchangerNetworkTool;
