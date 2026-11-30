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
  FittedModelLimitsTool (EduTools, family Mixtures, chapter Limits): "What a
  fitted model knows, and where it stops".

  THE TASK, in one sentence: I have an activity model whose parameters were
  fitted to measurements; for which questions may I trust its answer?

  WHERE EVERY NUMBER COMES FROM.  One record,
  gui/src/case/fittedModelLimitsRecorded.json, with two blocks:
    engine       RECORDED choupoProps runs in scratch copies of shipped cases
                 (bin/curate/c551_fitted_model_limits_table.py): the
                 consistency test of a shipped measured set, two trace
                 activity coefficients, a liquid-liquid scan of the ternary on
                 the catalogue pairs, and the windows the three pair records
                 declare;
    measurement  a ternary fit made OUTSIDE the engine by the architect,
                 transcribed with its sources.  The page says so on the card:
                 it is not a shipped case and nothing here re-runs it.
  What the page computes is arithmetic it marks as its own (percent deviations,
  a ratio, kelvin outside a window): case/fittedModelLimits.ts, no physics.
  The selector on the last card walks the recorded table; it runs nothing.

  Theory: \label{ch:fitted-model-limits} in docs/theoryGuide.tex.
\*---------------------------------------------------------------------------*/

import { useState, type ReactNode } from "react";
import { Alert, Badge, Box, Group, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import { OriginMark, type OriginKind } from "./origin.js";
import { LessonDocument, type LessonDoc } from "./lessonDocument.js";
import {
  FITTED_LIMITS_LIMITS, FITTED_LIMITS_QUIZ, FITTED_LIMITS_STEPS,
} from "./fittedModelLimitsLesson.js";
import {
  ENGINE, MEASUREMENT, PAIR_IDS, alphaRow, alphaRows, deviationPercent, outsideWindowBy,
  pairWindow, partitionFromTrace, spreadPercent, traceGammaNeeded, type PairId,
} from "../../case/fittedModelLimits.js";

const GRID = "var(--mantine-color-default-border)";

const f = (v: number, d: number): string => v.toFixed(d);
const signed = (v: number, d = 0): string => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(d)} %`;
const band = (b: readonly number[]): string => `${signed(b[0]!)} to ${signed(b[1]!)}`;

function Panel({ n, title, origin, originNote, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  originNote?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="sm" data-fitted-limits-card={n}
      style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Title order={5} mb={4}>{title}</Title>
      <Box mb={8}><OriginMark of={origin} note={originNote} /></Box>
      <Stack gap={10}>{children}</Stack>
    </Box>
  );
}

function Chip({ children, color = "cyan" }: { children: ReactNode; color?: string }): JSX.Element {
  return (
    <Badge variant="light" color={color} size="lg"
      styles={{ root: { textTransform: "none", height: "auto", paddingBlock: 4, whiteSpace: "normal" } }}>
      {children}
    </Badge>
  );
}

/** What each pair record was fitted to, read from the record's own header. */
const FITTED_TO: Readonly<Record<PairId, string>> = {
  "ethanol-benzene": "bubble temperatures on one isobar (vapour-liquid)",
  "ethanol-water": "vapour-liquid equilibrium, a literature set",
  "benzene-water": "liquid-liquid tie lines (mutual solubility)",
};

export function FittedModelLimitsTool(): JSX.Element {
  const [alpha, setAlpha] = useState<string>(String(MEASUREMENT.chosenAlphaEB));

  const c = ENGINE.consistency;
  const card1 = (
    <Panel n={1} title="The engine tests a measured set" origin="engine"
      originNote={`recorded run of the ${c.operation} operation of ${c.case} (the measured set it ships: ${c.datasetSource})`}>
      <Table withTableBorder withColumnBorders fz="xs" data-fitted-limits-table="consistency">
        <Table.Tbody>
          <Table.Tr><Table.Td>interior measured points used</Table.Td><Table.Td>{c.nPoints}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>area test, net area D</Table.Td><Table.Td>{f(c.heringtonD, 1)} %</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>allowance for the temperature range, J</Table.Td><Table.Td>{f(c.heringtonJ, 1)} %</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>|D − J| (passes below 10)</Table.Td>
            <Table.Td>{f(Math.abs(c.heringtonD - c.heringtonJ), 1)}: {c.heringtonPass ? "passes" : "fails"}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>slope residual of the point test, mean and largest</Table.Td>
            <Table.Td>{f(c.gdMeanResid, 3)} and {f(c.gdMaxResid, 3)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>activity coefficient at the most dilute measured point: ethanol, water</Table.Td>
            <Table.Td>{f(c.gammaInfEthanol, 2)} and {f(c.gammaInfWater, 2)}</Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed">
        The slope residual is in units of ln gamma per unit mole fraction; it would be zero for exact
        isothermal data. No model enters any row of this table.
      </Text>
    </Panel>
  );

  const T = ENGINE.T_K;
  const card2 = (
    <Panel n={2} title="The three pairs of the worked example, and the window each declares"
      origin={["engine", "page"]}
      originNote="windows read from the catalogue's pair records (data/standards/parameters/NRTL/); the kelvin outside the window are this page's subtraction">
      <Table withTableBorder withColumnBorders fz="xs" data-fitted-limits-table="windows">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>pair</Table.Th><Table.Th>fitted to</Table.Th><Table.Th>declared window</Table.Th>
            <Table.Th>the example, at {f(T, 2)} K</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {PAIR_IDS.map((id) => {
            const w = pairWindow(id);
            const out = outsideWindowBy(T, w.Tmin_K, w.Tmax_K);
            return (
              <Table.Tr key={id} data-pair={id}>
                <Table.Td>{id}</Table.Td>
                <Table.Td>{FITTED_TO[id]}</Table.Td>
                <Table.Td>{f(w.Tmin_K, 2)} to {f(w.Tmax_K, 2)} K</Table.Td>
                <Table.Td>{out === 0 ? "inside" : `${f(out, 1)} K outside`}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed">
        The ternary tie lines of the example ask the ethanol-benzene pair three things it was not fitted to:
        another temperature (rung 2), a third component (rung 3) and a liquid-liquid split (step 4).
      </Text>
    </Panel>
  );

  const g = ENGINE.traceGamma;
  const t = ENGINE.ternaryPairsOnly;
  const dTrace = partitionFromTrace(g.ethanolInWater, g.ethanolInBenzene);
  const fam = t.families;
  const card3 = (
    <Panel n={3} title="The dilute partition is two binaries" origin={["engine", "page", "reference"]}
      originNote="activity coefficients and the ternary scan: recorded engine runs on the catalogue pairs; ratios and percentages: this page; measured partitions: the two cited papers, as the architect's note gives them">
      <Group gap={8} wrap="wrap">
        <Chip>trace ethanol in water (x = {g.x}): γ = {f(g.ethanolInWater, 2)}</Chip>
        <Chip>trace ethanol in benzene (x = {g.x}): γ = {f(g.ethanolInBenzene, 2)}</Chip>
        <Chip color="grape">their ratio: D = {f(dTrace, 2)}</Chip>
      </Group>
      <Table withTableBorder withColumnBorders fz="xs" data-fitted-limits-table="dilute">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>measured set</Table.Th><Table.Th>ethanol in the water-rich liquid</Table.Th>
            <Table.Th>measured D</Table.Th><Table.Th>engine, catalogue pairs, ternary scan</Table.Th>
            <Table.Th>deviation</Table.Th><Table.Th>trace γ in benzene that would give the measured D</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {MEASUREMENT.diluteEnd.map((m) => {
            const e = t.DAt.find((r) => Math.abs(r.xAq - m.xAq) < 1e-9)?.D ?? null;
            return (
              <Table.Tr key={m.source} data-dilute={m.xAq}>
                <Table.Td>{m.source}</Table.Td>
                <Table.Td>{f(m.xAq, 3)}</Table.Td>
                <Table.Td>{f(m.D, 3)}</Table.Td>
                <Table.Td>{e === null ? "no tie line of this family there" : f(e, 3)}</Table.Td>
                <Table.Td>{e === null ? "" : signed(deviationPercent(e, m.D))}</Table.Td>
                <Table.Td>{f(traceGammaNeeded(g.ethanolInWater, m.D), 1)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
      <Text size="xs">
        The engine&apos;s liquid-liquid scan of the ternary at {f(T, 2)} K on the three catalogue pairs draws{" "}
        {fam["aqueous-organic"]} tie lines between a water-rich and a benzene-rich liquid, and they stop at{" "}
        {f(t.diluteFamily.xAqMax, 3)} of ethanol in the water-rich liquid. Beyond that it draws two other
        families, {fam["aqueous-middle"]} and {fam["middle-organic"]} tie lines, each ending on a liquid that
        is neither: a third liquid, where the measured diagram shows one two-liquid region. Along the first family D runs
        from {f(t.diluteFamily.DAtMin, 2)} to {f(t.diluteFamily.DAtMax, 2)}, the ratio of the two trace values
        above.
      </Text>
      <Alert color="yellow" variant="light" title="What this shows">
        <Text size="xs">
          The pairs are good at what they were fitted to and about twice too high on the dilute partition.
          The ethanol-water value is inside its window; the ethanol-benzene value is an extrapolation in
          temperature of a bubble-point fit, read at its dilute end.
        </Text>
      </Alert>
    </Panel>
  );

  const row = alphaRow(Number(alpha)) ?? alphaRows()[0]!;
  const [d1, d2] = MEASUREMENT.diluteEnd;
  const pp = MEASUREMENT.plaitPoint;
  const card4 = (
    <Panel n={4} title="A ternary fit, pairs alone and with ternary terms" origin="reference"
      originNote={`${MEASUREMENT.origin} Fitted tie lines: ${MEASUREMENT.sources.fitted}. Held out: ${MEASUREMENT.sources.notFitted}.`}>
      <Alert color="gray" variant="light" title="Not an engine run">
        <Text size="xs">
          This card is a fit made outside Choupo&apos;s engine by the architect and recorded here with its
          sources. It is not a shipped case and the page cannot re-run it. Held: {MEASUREMENT.held}. Free:{" "}
          {MEASUREMENT.free}. Fitted to: {MEASUREMENT.residuals}.
        </Text>
      </Alert>
      <Group gap={8} wrap="wrap">
        <Chip color="red">pairs alone: ethanol partition off by {band([MEASUREMENT.pairsOnly.DdevMin_pct, MEASUREMENT.pairsOnly.DdevMax_pct])}</Chip>
        <Chip color="teal">with ternary terms, α = {f(row.alphaEB, 2)}: {band(row.fitted)} on the fitted set</Chip>
        <Chip color="gray">the two measured sets differ by {f(spreadPercent(d1!.D, d2!.D), 0)} % at the dilute end</Chip>
      </Group>
      <Group gap={10} align="center" wrap="wrap">
        <Text size="sm" fw={600}>Ethanol-benzene non-randomness factor α tried</Text>
        <SegmentedControl size="xs" value={alpha} onChange={setAlpha} data-fitted-limits-alpha=""
          data={alphaRows().map((r) => ({ label: f(r.alphaEB, 2), value: String(r.alphaEB) }))} />
      </Group>
      <Table withTableBorder withColumnBorders fz="xs" data-fitted-limits-table="alpha">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>α</Table.Th><Table.Th>D deviation, fitted set</Table.Th>
            <Table.Th>D deviation, held-out set</Table.Th>
            <Table.Th>bubble temperature, mean and largest error</Table.Th>
            <Table.Th>third liquid between {MEASUREMENT.thirdLiquidSearched_K[0]} and {MEASUREMENT.thirdLiquidSearched_K[1]} K</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {alphaRows().map((r) => (
            <Table.Tr key={r.alphaEB} data-alpha={r.alphaEB}
              style={r.alphaEB === row.alphaEB ? { fontWeight: 700 } : undefined}>
              <Table.Td>{f(r.alphaEB, 2)}</Table.Td>
              <Table.Td>{band(r.fitted)}</Table.Td>
              <Table.Td>{band(r.notFitted)}</Table.Td>
              <Table.Td>{f(r.bubbleAAD_K, 2)} and {f(r.bubbleMax_K, 2)} K</Table.Td>
              <Table.Td>{r.thirdLiquid ? "predicted (not measured)" : "none"}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Table withTableBorder withColumnBorders fz="xs" data-fitted-limits-table="plait">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>plait point, mole fractions</Table.Th>
            {pp.order.map((s) => <Table.Th key={s}>{s}</Table.Th>)}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr><Table.Td>fit with ternary terms, α = {f(MEASUREMENT.chosenAlphaEB, 2)}</Table.Td>
            {pp.model.map((v, i) => <Table.Td key={i}>{f(v, 3)}</Table.Td>)}</Table.Tr>
          <Table.Tr><Table.Td>measured ({pp.measuredSource})</Table.Td>
            {pp.measured.map((v, i) => <Table.Td key={i}>{f(v, 3)}</Table.Td>)}</Table.Tr>
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed">
        Read down the table: a larger α removes the unmeasured third liquid and costs accuracy on the bubble
        points. The fit kept α = {f(MEASUREMENT.chosenAlphaEB, 2)}. The held-out column is the honest one,
        and it is no better than the spread of the two measured sets.
      </Text>
    </Panel>
  );

  const eB = t.DAt.find((r) => r.D !== null);
  const mB = MEASUREMENT.diluteEnd.find((m) => eB && Math.abs(m.xAq - eB.xAq) < 1e-9);
  const lead = (
    <>
      The question: a model fitted to measurements answers everywhere, so where may its answer be trusted?
      The one idea: trust falls with the distance from the fitted data, in a fixed order: inside the data,
      then another composition, then another temperature, then a third component, and furthest of all
      another kind of equilibrium. The first number: for ethanol between water and benzene the
      catalogue&apos;s pairs, each good at what it was fitted to, give the engine a dilute partition of{" "}
      {eB && eB.D !== null ? f(eB.D, 2) : ""} where {mB ? f(mB.D, 3) : ""} was measured.
    </>
  );

  const doc: LessonDoc = {
    title: "What a fitted model knows, and where it stops",
    lead,
    question: "Five steps: what a fit is, how to test the data before fitting them, the four ways of "
      + "leaving the data in order of risk, why a liquid split is the hardest question, and one "
      + "mixture where each of these has a number.",
    steps: FITTED_LIMITS_STEPS, quiz: FITTED_LIMITS_QUIZ, limits: FITTED_LIMITS_LIMITS,
    sections: {
      question: [{ kind: "step", n: 1 }],
      try: [{ kind: "step", n: 2 }, { kind: "bench", node: card1 }],
      see: [
        { kind: "step", n: 3 }, { kind: "bench", node: card2 },
        { kind: "step", n: 4 }, { kind: "bench", node: card3 },
      ],
      why: [{ kind: "step", n: 5 }, { kind: "bench", node: card4 }],
    },
  };
  return <LessonDocument tool="fitted-model-limits" doc={doc} />;
}
