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
  targets and on one with a match across the pinch; then let the cost choose its
  areas (hen03_area_optimisation, henOptimumTable.json).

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
import { PointChart } from "./recordedCharts.js";
import {
  BASE, CASE_THREE, HOURS, HX, HX_PAIR, OPT, RULE, W, approach, atBound, billPerHour, cooling, cost, heating, movedBy, sizesOf, smallestApproach, totalArea,
} from "./henOptimumFacts.js";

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

// ---- step 6 to 8: the sizes chosen by cost -------------------------------------------------------------------------------

function ChosenCard(): JSX.Element {
  const S = sizesOf(BASE), a = cost(RULE, W.area), b = cost(S, W.area);
  const line = (id: string, what: string, x: string, y: string): JSX.Element =>
    <Table.Tr key={id} data-row={id}><Table.Td>{what}</Table.Td><Table.Td>{x}</Table.Td><Table.Td>{y}</Table.Td></Table.Tr>;
  return (
    <Box p="xs" style={CARD} data-card="chosen">
      <Title order={5}>Example 8. The same network, sized by a rule and by cost</Title>
      {engineMark(`${CASE_ONE}, ${CASE_THREE}`, "areas, duties and end temperatures")}{pageMark("cost = duty or area × its declared price; approach = the smaller end difference")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="chosen">
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>approach of 20 K</Table.Th><Table.Th>least yearly cost</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {HX.map((h) => line(h, `area ${HX_PAIR[h]}, m² (approach, K)`, `${g3(RULE.area[h])} (${g3(approach(RULE.ends[h]))})`, `${g3(S.area[h])} (${g3(approach(S.ends[h]))})`))}
            {line("total-area", "total area, m²", g4(totalArea(RULE)), g4(totalArea(S)))}
            {line("heating", "steam in the two heaters, kW", g4(heating(RULE)), g4(heating(S)))}
            {line("cooling", "cooling water, kW", g4(cooling(RULE)), g4(cooling(S)))}
            {line("cost-heat", "steam, thousand EUR/year", g4(a.heat), g4(b.heat))}
            {line("cost-water", "cooling water, thousand EUR/year", g3(a.water), g3(b.water))}
            {line("cost-area", "area, thousand EUR/year", g4(a.area), g4(b.area))}
            {line("cost-total", "total, thousand EUR/year", g4(a.total), g4(b.total))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt={4} data-row="objective-line">The optimizer prints {BASE.objective.toFixed(2)} for the last cell of the table.  The run's own bill for steam and water is {g4(billPerHour(BASE))} EUR/h, which is {g4(billPerHour(BASE) * HOURS / 1000)} thousand EUR in {HOURS} hours: the two lines of steam and water.  Heating minus cooling is {g4(heating(S) - cooling(S))} kW in the new network and {g4(heating(RULE) - cooling(RULE))} kW in the first: the first law of the four streams did not change.</Text>
    </Box>
  );
}

function PricesCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="prices">
      <Title order={5}>Example 9. Four charges on area</Title>
      {engineMark(CASE_THREE, "four runs, one for each charge")}{pageMark("sums; the last column is the second way described above")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="prices">
          <Table.Thead><Table.Tr><Table.Th>charge, EUR/m² each year</Table.Th><Table.Th>total area, m²</Table.Th><Table.Th>area H1 - C2, m²</Table.Th><Table.Th>steam, kW</Table.Th><Table.Th>cooling water, kW</Table.Th><Table.Th>smallest approach, K</Table.Th><Table.Th>cost, thousand EUR/year</Table.Th><Table.Th>second way</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {OPT.prices.map((r) => {
              const s = sizesOf(r);
              return (
                <Table.Tr key={r.areaPrice} data-row={`p${r.areaPrice}`}>
                  <Table.Td>{g4(1000 * r.areaPrice)}</Table.Td><Table.Td>{g4(totalArea(s))}</Table.Td><Table.Td>{g3(r.area.recH1C2)}{atBound(r).includes("recH1C2") ? " (smallest allowed)" : ""}</Table.Td>
                  <Table.Td>{g4(heating(s))}</Table.Td><Table.Td>{cooling(s) < 1e-6 ? "0" : g4(cooling(s))}</Table.Td><Table.Td>{g3(smallestApproach(s))}</Table.Td><Table.Td>{r.objective.toFixed(2)}</Table.Td><Table.Td>{r.independent.objective.toFixed(2)}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
      <Box mt="xs">
        <PointChart id="area-against-steam" xLabel="steam in the two heaters, kW" yLabel="total area, m²"
          ariaLabel="Total exchanger area against the steam of the network, for the four charges on area and for the network of the 20 K rule"
          series={[
            { id: "chosen", label: "sized by cost", marker: "circle", line: false, points: OPT.prices.map((r) => ({ x: heating(sizesOf(r)), y: totalArea(sizesOf(r)), label: `${g4(1000 * r.areaPrice)} EUR/m²` })) },
            { id: "rule", label: "approach of 20 K", marker: "square", line: false, points: [{ x: heating(RULE), y: totalArea(RULE) }] },
          ]} />
        <Text size="xs" c="dimmed">Each point is one run.  The least steam of these four streams is {g4(heating(sizesOf(OPT.prices[0]!)))} kW, where no cooling water is left to save.</Text>
      </Box>
    </Box>
  );
}

function DegreeCard(): JSX.Element {
  const cp = (kind: "c" | "h"): number => (kind === "c" ? cpCold(ONE.exchangers.find((x) => x.name === "recH1C1")!) : cpHot(ONE.exchangers.find((x) => x.name === "recH1C1")!));
  const cp2 = cpCold(ONE.exchangers.find((x) => x.name === "recH2C2")!);
  const rows = [
    { id: "c1Out", what: "C1, 125 °C, heater on medium-pressure steam", m: BASE.price.c1Out, hand: `${g3(cp("c"))} × ${g3(W.heaterC1)} = ${g3(cp("c") * W.heaterC1)}`, again: g4(movedBy("c1Out").mean) },
    { id: "c2Out", what: "C2, 100 °C, heater on low-pressure steam", m: BASE.price.c2Out, hand: `${g3(cp2)} × ${g4(W.heaterC2)} = ${g4(cp2 * W.heaterC2)}`, again: "not solved again" },
    { id: "h1Out", what: "H1, 60 °C, cooler on water", m: BASE.price.h1Out, hand: `-${g3(cp("h"))} × ${g4(W.coolerH1)} = ${g4(-cp("h") * W.coolerH1)}`, again: "not solved again" },
    { id: "h2Out", what: "H2, 60 °C, exchangers only", m: BASE.price.h2Out, hand: "area against steam: no single product", again: g4(movedBy("h2Out").mean) },
  ];
  return (
    <Box p="xs" style={CARD} data-card="degree">
      <Title order={5}>Example 10. The price of one degree more at each outlet</Title>
      {engineMark(CASE_THREE, "multipliers of the four outlet conditions, and four more runs")}{pageMark("by hand: heat-capacity flow × price of the utility")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="degree">
          <Table.Thead><Table.Tr><Table.Th>outlet</Table.Th><Table.Th>multiplier, thousand EUR/year for 1 K</Table.Th><Table.Th>by hand</Table.Th><Table.Th>solved again, mean of +1 K and -1 K</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => <Table.Tr key={r.id} data-row={r.id}><Table.Td>{r.what}</Table.Td><Table.Td>{g4(r.m)}</Table.Td><Table.Td>{r.hand}</Table.Td><Table.Td>{r.again}</Table.Td></Table.Tr>)}
          </Table.Tbody>
        </Table>
      </Box>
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
      <Box mt="xs" data-problem="p3">
        <Text size="sm">A supplier offers steam at a third less for both heaters.  Without a new run, say whether the exchangers of the third case should grow or shrink, and find the row of Example 9 that comes closest.</Text>
        <details><summary style={{ cursor: "pointer" }}>Worked solution</summary>
          <Text size="sm" mt={4}>Only the ratio of the prices places the optimum, if the small bill of the cooling water is left out.  Steam at two thirds of its price with area at {g4(1000 * W.area)} EUR/m² is the same problem as today&apos;s steam with area at {g4(1000 * W.area)} × 3/2 = {g4(1500 * W.area)} EUR/m².  The row at {g4(1000 * OPT.prices[2]!.areaPrice)} EUR/m² comes closest: {g4(totalArea(sizesOf(OPT.prices[2]!)))} m² instead of {g4(totalArea(sizesOf(BASE)))}, and {g4(heating(sizesOf(OPT.prices[2]!)))} kW of steam instead of {g4(heating(sizesOf(BASE)))}.  The exchangers shrink.</Text>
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

export function heatExchangerNetworkBlocks(parts: Record<"targets" | "matches" | "utilities" | "current" | "cross" | "crossUtilities" | "crossCurrent" | "chosen" | "prices" | "degree" | "problems", React.ReactNode>): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: HEN_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("targets", 1, bench(parts.targets)),
    section("design", 2, bench(parts.matches)),
    section("network", 3, bench(parts.utilities)),
    section("current", 4, bench(parts.current)),
    section("cross", 5, { kind: "predict", id: "hen-a", children: <>{parts.cross}{parts.crossUtilities}{parts.crossCurrent}</> }),
    section("chosen", 6, bench(parts.chosen)),
    section("prices", 7, bench(parts.prices)),
    section("degree", 8, bench(parts.degree)),
    section("states", 9, bench(parts.problems)),
  ];
}

export function HeatExchangerNetworkTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "From targets to a network",
    question: HEN_OPENING,
    openingNumber: (
      <Text size="sm" data-opening-number="">
        The first network uses {g5(ONE.pinch.Q_heat_current_kW)} kW of heating against a target of {g5(ONE.pinch.Q_H_min_kW)} kW; the second uses {g5(TWO.pinch.Q_heat_current_kW)} kW.  Sized by cost, the first network uses {g4(heating(sizesOf(BASE)))} kW.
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
      crossUtilities: <UtilitiesCard c={TWO} id="crossUtilities" />, crossCurrent: <CurrentCard c={TWO} id="crossCurrent" />, chosen: <ChosenCard />, prices: <PricesCard />, degree: <DegreeCard />, problems: <Problems />,
    }),
  };
  return <LessonDocument tool="heat-exchanger-network" doc={doc} />;
}

export default HeatExchangerNetworkTool;
