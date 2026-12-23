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
  ColumnNetworkTool (EduTools): sequences of distillation columns and plants
  of columns with a recycle, as a handbook chapter with recorded engine runs.

  WHAT THE READER DOES, in one sentence: opens the chapter to find how many
  ways a train of columns can be ordered, by what rule and what measure one is
  chosen, and how a plant of columns with a recycle is fixed from its
  products inwards, with two recorded plants carrying the numbers.

  FORM.  `form: "handbook"` (docs/design/c535-handbook-chapter.md): the
  opening paragraph is the summary; the figure and its two controls follow
  it; one section per quantity or method; the examples stand in the sections
  where their quantity is defined; the problems are optional and last.

  WHERE EVERY NUMBER COMES FROM.  Two shipped cases (column23, the extractive
  plant with a solvent recycle; column24, the pressure-swing pair) were run by
  the engine on scratch copies, one dict scalar moved at a time: the table the
  page reads is `gui/src/case/columnNetworkRecorded.json`, written by
  `bin/curate/c560_column_network_table.py`.  A whole-plant run takes seconds
  to tens of seconds, so a live sweep would cost minutes per knob turn; the
  sliders are VISUALISERS of that record (they pick the nearest recorded run)
  and say so.  What the page computes itself is the count of sequences, the
  lever rule, the top vapour (R + 1) D, the sums and the percentages, held in
  `case/columnNetwork.ts`.

  THE EXTRACTIVE PLANT'S SOLVENT RATE.  In column23 the solvent circulation is
  the tear SEED: the iteration leaves it where it was typed.  The page treats
  it as a design specification and prints the seed beside the converged rate.

  Theory: \label{ch:column-network} in docs/theoryGuide.tex.
\*---------------------------------------------------------------------------*/

import { Suspense, lazy, useState, type ComponentProps, type ReactNode } from "react";
import {
  Alert, Badge, Box, Group, Loader, Stack, Table, Text, Title,
} from "@mantine/core";

import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { OriginMark, type EngineRun, type OriginKind } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc } from "./lessonDocument.js";
import {
  COLUMN_NETWORK_LIMITS, COLUMN_NETWORK_QUIZ, COLUMN_NETWORK_STEPS,
} from "./columnNetworkLesson.js";
import {
  RECORD, belowBalanceRow, feedStageRows, leverOfRow, leverRecycle,
  percentChange, pressurePairs, recoveryRows, refluxRows, shippedRecovery,
  shippedRefluxOverRmin, shortcutRows, solventRows, solventStageRows,
  tearFlowConstant, totalReboiler24, didConverge,
  dutyPerVapour, sequenceCount, sequenceName, sequencesOf, topVapour,
  type C24Row, type PressurePair, type TearIteration,
} from "../../case/columnNetwork.js";

// ---- the knobs (each picks the NEAREST recorded run) ------------------------------------

const SOLVENT_KNOB: PanelKnob = {
  id: "solventSeed", label: "Circulating solvent (the tear's seed)", unit: "kmol/h",
  min: 1, max: 300, step: 1,
  why: "A design variable of the network, fixed by no column. The slider picks the nearest "
    + "recorded run: it reads a record and starts no solve.",
};

const REFLUX_KNOB: PanelKnob = {
  id: "reflux1", label: "Reflux ratio of the extractive column", unit: "",
  min: 0.5, max: 8, step: 0.1,
  why: "Past an optimum more reflux dilutes the solvent and the product gets worse. "
    + "The slider picks the nearest recorded run.",
};

const PRESSURE_KNOB: PanelKnob = {
  id: "pressureHP", label: "Pressure of the high-pressure column", unit: "bar",
  min: 3, max: 15, step: 0.1,
  why: "The pressure acts on the network: it moves the azeotrope, and the recycle "
    + "and both duties follow. The slider picks the nearest recorded pressure.",
};

const nearest = <T,>(rows: readonly T[], key: (r: T) => number, v: number): T =>
  rows.reduce((a, b) => (Math.abs(key(b) - v) < Math.abs(key(a) - v) ? b : a));

// ---- small layout helpers -----------------------------------------------------------------

const GRID = "var(--mantine-color-default-border)";

/** The recorded runs, named by their bundled case and the engine commit that made them. */
const RUN23: EngineRun = { mode: "recorded",
  case: "steady/distillation/column23_extractive_ethanol_water_glycol", commit: RECORD.column23.base.commit };
const RUN24: EngineRun = { mode: "recorded",
  case: "steady/distillation/column24_pressure_swing_acetone_methanol", commit: RECORD.column24.base.commit };

const CARD = { border: `1px solid ${GRID}`, borderRadius: 6 } as const;

/** A worked example: its number, what it computes, the origin of its numbers. */
function Example({ n, title, origin, originNote, run, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  originNote?: string; run?: EngineRun; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="sm" data-example={n} data-column-network-card={n} style={CARD}>
      <Title order={5} mb={4}>Example {n}. {title}</Title>
      <Box mb={8}><OriginMark of={origin} note={originNote} run={run} /></Box>
      <Stack gap={10}>{children}</Stack>
    </Box>
  );
}

/** The engine commit of a recorded plant, said once under an example. */
function RecordedLine({ run }: { run: EngineRun }): JSX.Element {
  return (
    <Text size="xs" c="dimmed" data-column-network-recorded="">
      Recorded engine runs of a scratch copy of {run.case}, engine commit {run.mode === "recorded" ? run.commit : ""}.
    </Text>
  );
}

function Chip({ children, color = "cyan", filled = false }: {
  children: ReactNode; color?: string; filled?: boolean;
}): JSX.Element {
  return (
    <Badge variant={filled ? "filled" : "light"} color={color} size="lg"
      styles={{ root: { textTransform: "none", height: "auto", paddingBlock: 4,
        whiteSpace: "normal" } }}>
      {children}
    </Badge>
  );
}

function Wide({ children }: { children: ReactNode }): JSX.Element {
  return <Box style={{ overflowX: "auto", maxWidth: "100%" }}>{children}</Box>;
}

const f = (v: number | undefined | null, d = 3): string =>
  v === undefined || v === null || !Number.isFinite(v) ? "n/a" : v.toFixed(d);
const e = (v: number | undefined | null, d = 2): string =>
  v === undefined || v === null || !Number.isFinite(v) ? "n/a" : v.toExponential(d);
const signed = (v: number, d = 1): string => `${v > 0 ? "+" : ""}${v.toFixed(d)}`;

// ---- the charts (plotly is deferred: it touches `self` at module load) ---------------------

interface ChartSpec { title: string; x: string; y: string; traces: object[];
  shapes?: object[]; xType?: "log" | "linear"; yRange?: [number, number] }

const Chart = lazy(async () => {
  const { Plot, PLOT_CONFIG, darkLayout } = await import("../plotting/plotly.js");
  type PlotData = ComponentProps<typeof Plot>["data"];
  function ChartInner({ spec }: { spec: ChartSpec }) {
    return (
      <Plot
        data={spec.traces as PlotData}
        layout={{
          ...darkLayout,
          margin: { ...darkLayout.margin, t: 44, l: 64 },
          title: { text: spec.title, font: { ...darkLayout.font, size: 13 } },
          xaxis: { ...darkLayout.xaxis, title: { text: spec.x },
            ...(spec.xType ? { type: spec.xType } : {}) },
          yaxis: { ...darkLayout.yaxis, title: { text: spec.y },
            ...(spec.yRange ? { range: spec.yRange } : {}) },
          legend: { ...darkLayout.legend, orientation: "h" as const, x: 0, y: -0.28,
            xanchor: "left" as const },
          shapes: spec.shapes ?? [],
        }}
        config={PLOT_CONFIG}
        style={{ width: "100%", height: "100%" }}
        useResizeHandler
      />
    );
  }
  return { default: ChartInner };
});

const COL = { rig: "#26c6da", fug: "#ffb74d", warm: "#ff8a65", good: "#a5d6a7", cap: "#ce93d8" };

function ChartBox({ spec, height = 360 }: { spec: ChartSpec; height?: number }): JSX.Element {
  return (
    <Box style={{ height, minWidth: 0 }} data-column-network-chart="">
      <Suspense fallback={<Group gap={8} p="md"><Loader size="sm" />
        <Text size="sm" c="dimmed">loading the plot…</Text></Group>}>
        <Chart spec={spec} />
      </Suspense>
    </Box>
  );
}

const line = (name: string, x: number[], y: number[], color: string): object => ({
  type: "scatter", mode: "lines+markers", name, x, y,
  line: { color, width: 2.5 }, marker: { color, size: 6 } });
const mark = (name: string, x: number[], y: number[], color: string): object => ({
  type: "scatter", mode: "markers", name, x, y, marker: { size: 15, symbol: "star", color } });

// ---- the failed-points note ---------------------------------------------------------------

/** The engine's message as recorded: its last line, from its first whole sentence
 *  when the record kept only the end of a longer line. */
function failedMessage(raw: string): string {
  const last = raw.split("\n").filter((s) => s.trim()).slice(-1)[0]!.trim();
  if (/^(ERROR|column |unit |Flowsheet)/.test(last)) return last;
  const cut = last.search(/\. +[A-Z]/);
  return cut < 0 ? last : last.slice(cut + 1).trim();
}

/** The points of a sweep that gave no solution, each named by its setting. */
function FailedNote<R extends { tag: string; failed?: string }>({ rows, what, nameOf }: {
  rows: readonly R[]; what: string; nameOf: (r: R) => string }): JSX.Element | null {
  const bad = rows.filter((r) => r.failed !== undefined);
  if (bad.length === 0) return null;
  return (
    <Alert color="yellow" variant="light"
      title={`${what}: ${bad.length} recorded ${bad.length === 1 ? "point" : "points"} without a solution`}>
      <Stack gap={2} data-column-network-failed="">
        {bad.map((r) => (
          <Text key={r.tag} size="xs">
            {nameOf(r)}. The engine&apos;s message: <code>{failedMessage(r.failed!)}</code>
          </Text>
        ))}
      </Stack>
    </Alert>
  );
}


// ---- the opening figure: purity and recycle against the two network variables ----------------

function nearestSolvent(v: number) { return nearest(solventRows(), (r) => r.solventSeed_kmolh, v); }
function nearestPressure(v: number): PressurePair { return nearest(pressurePairs(), (p) => p.P_bar, v); }

function OpeningFigure({ solvent, setSolvent, pressure, setPressure }: {
  solvent: number; setSolvent: (v: number) => void; pressure: number; setPressure: (v: number) => void;
}): JSX.Element {
  const rows = solventRows();
  const sel = nearestSolvent(solvent);
  const bal = pressurePairs().filter((p) => p.balance !== null);
  const selP = nearestPressure(pressure);
  const purity: ChartSpec = {
    title: "Extractive plant: ethanol in the distillate (both columns at 1 atm)",
    x: "converged circulating solvent [kmol/h]", y: "x_D ethanol [mole fraction]",
    traces: [
      line("x_D ethanol", rows.map((r) => r.solvent_kmolh!), rows.map((r) => r.xD_ethanol!), COL.rig),
      mark("selected run", [sel.solvent_kmolh!], [sel.xD_ethanol!], COL.good),
    ],
  };
  const recycle: ChartSpec = {
    title: "Pressure-swing pair: recycle of the network balance",
    x: "pressure of the high-pressure column [bar]", y: "recycle D_HP [kmol/h]",
    traces: [
      line("recycle from the network balance", bal.map((p) => p.P_bar), bal.map((p) => p.balance!.D2_kmolh), COL.rig),
      mark("selected pressure", selP.balance ? [selP.P_bar] : [], selP.balance ? [selP.balance.D2_kmolh] : [], COL.good),
    ],
  };
  return (
    <Box px="sm" py="sm" data-column-network-figure="" style={CARD}>
      <Box mb={8}>
        <OriginMark of={["engine", "page"]}
          note="every point is a recorded whole-plant engine run; the recycle of the right-hand plot is the lever rule applied to the compositions each run printed"
          run={RUN23} set={["solventSeed", "pressureHP"]} />
      </Box>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        <Stack gap={6}>
          <KnobSlider knob={SOLVENT_KNOB} value={solvent} onChange={setSolvent} />
          <ChartBox spec={purity} height={300} />
          <Group gap={8} wrap="wrap">
            <Chip filled color="teal">seed {f(sel.solventSeed_kmolh, 1)} kmol/h: x_D ethanol {f(sel.xD_ethanol, 5)}</Chip>
            <Chip color="gray">reboilers {f(sel.Qreb_extractive_kW, 0)} + {f(sel.Qreb_recovery_kW, 0)} kW</Chip>
          </Group>
        </Stack>
        <Stack gap={6}>
          <KnobSlider knob={PRESSURE_KNOB} value={pressure} onChange={setPressure} />
          <ChartBox spec={recycle} height={300} />
          <Group gap={8} wrap="wrap">
            <Chip filled color="teal">
              {f(selP.P_bar, 4)} bar: recycle {selP.balance ? `${f(selP.balance.D2_kmolh, 2)} kmol/h` : "n/a (the balance run did not converge)"}
            </Chip>
            {selP.balance && (
              <Chip color="gray">reboilers {f(selP.balance.Qreb_lp_kW, 0)} + {f(selP.balance.Qreb_hp_kW, 0)} kW</Chip>)}
          </Group>
        </Stack>
      </Box>
      <Text size="xs" c="dimmed" mt={6}>
        Left: {RUN23.case}. Right: {RUN24.case}. Engine commit {RECORD.column23.base.commit}. Each
        slider picks the nearest recorded run. Fresh feed: {f(RECORD.column23.base.streams.feed!.F_kmolh, 0)} kmol/h
        to the extractive plant, {f(RECORD.column24.base.streams.feed!.F_kmolh, 0)} kmol/h to the pair. The sections below
        give the duties and the tables behind each curve.
      </Text>
    </Box>
  );
}

// ---- example 1: the number of sequences ----------------------------------------------------------

const PRODUCT_COUNTS = [2, 3, 4, 5, 6, 7, 8] as const;

function ExampleCount(): JSX.Element {
  const three = sequencesOf(["A", "B", "C"]);
  const four = sequencesOf(["A", "B", "C", "D"]);
  return (
    <Example n={1} title="Sequences for two to eight products"
      origin={["page"]}
      originNote="the recursion of this section, evaluated by the page; the sequences are generated by the same recursion">
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="sequenceCount">
          <Table.Thead><Table.Tr><Table.Th>products N</Table.Th>
            {PRODUCT_COUNTS.map((n) => <Table.Th key={n}>{n}</Table.Th>)}</Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>simple columns N - 1</Table.Td>
              {PRODUCT_COUNTS.map((n) => <Table.Td key={n}>{n - 1}</Table.Td>)}</Table.Tr>
            <Table.Tr><Table.Td>sequences S_N</Table.Td>
              {PRODUCT_COUNTS.map((n) => <Table.Td key={n}>{sequenceCount(n)}</Table.Td>)}</Table.Tr>
          </Table.Tbody>
        </Table>
      </Wide>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="sequences">
          <Table.Thead><Table.Tr><Table.Th>products</Table.Th><Table.Th>sequence (first column first; overhead / bottoms)</Table.Th>
            <Table.Th>name</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {[...three.map((q) => ({ p: "A B C", q })), ...four.map((q) => ({ p: "A B C D", q }))].map((r) => (
              <Table.Tr key={r.p + r.q.join()}><Table.Td>{r.p}</Table.Td><Table.Td>{r.q.join(", then ")}</Table.Td>
                <Table.Td>{sequenceName(r.q)}</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        Products are lettered in order of falling volatility. A/BC is a column with A overhead and BC as
        bottoms. The count grows faster than the number of columns, which is why the sequences are ranked
        by rules before any is computed.
      </Text>
    </Example>
  );
}

// ---- the heuristics (a reference table) ------------------------------------------------------------

const HEURISTICS: readonly { rule: string; says: string; fails: string }[] = [
  { rule: "Hazardous or corrosive first", says: "Take out the component that makes the rest of the train expensive or unsafe.",
    fails: "It can push a difficult split to the front, where the columns are largest." },
  { rule: "Largest flow first", says: "Remove the most plentiful component early so that later columns are small.",
    fails: "The plentiful component may be the heavy key of the hardest split." },
  { rule: "Difficult split last", says: "Spend the stages and the reflux where the flow is least.",
    fails: "An azeotrope makes a split impossible whatever its order; the boundary decides." },
  { rule: "Equimolar splits", says: "Divide the feed into two nearly equal parts.",
    fails: "It ignores relative volatility, which sets the reflux." },
  { rule: "Direct sequence otherwise", says: "Take the products overhead one by one, in order of volatility.",
    fails: "A feed that is mostly its heaviest product is boiled again in every column." },
];

function HeuristicsTable(): JSX.Element {
  return (
    <Box px="sm" py="sm" data-column-network-heuristics="" style={CARD}>
      <Title order={5} mb={4}>Table 1. Heuristics for the order of the splits</Title>
      <Box mb={8}><OriginMark of={["reference"]}
        note="rules and a textbook; no study of alternative sequences was run, so the table carries no engine number" /></Box>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="heuristics">
          <Table.Thead><Table.Tr><Table.Th>rule</Table.Th><Table.Th>statement</Table.Th>
            <Table.Th>where it yields</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {HEURISTICS.map((h) => (
              <Table.Tr key={h.rule}><Table.Td>{h.rule}</Table.Td><Table.Td>{h.says}</Table.Td>
                <Table.Td>{h.fails}</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
    </Box>
  );
}

// ---- example 2: vapour load and reboiler duty ------------------------------------------------------

function ExampleVapour(): JSX.Element {
  const b = RECORD.column23.base, s = b.streams, rec = shippedRecovery();
  const dE = s.ethanolProduct!.F_kmolh, dR = s.waterProduct!.F_kmolh;
  const vE = topVapour(b.R1, dE), vR = topVapour(rec.R2!, dR);
  const rmin = shortcutRows()[0]!.R_min!;
  const b24 = RECORD.column24.base;
  return (
    <Example n={2} title="Vapour load and reboiler duty of the extractive plant"
      origin={["engine", "page"]}
      originNote="distillate rates and duties are the engine's base run; the reflux ratios are the case's declared values; V = (R + 1) D and the ratios are this page's"
      run={RUN23}>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="vapourLoad">
          <Table.Thead><Table.Tr><Table.Th>column</Table.Th><Table.Th>D [kmol/h]</Table.Th><Table.Th>R</Table.Th>
            <Table.Th>V = (R + 1) D [kmol/h]</Table.Th><Table.Th>Q_reb, overall first law [kW]</Table.Th>
            <Table.Th>Q_reb, reboiler&apos;s own envelope [kW]</Table.Th><Table.Th>Q_reb / V [kJ/mol]</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>extractive</Table.Td><Table.Td>{f(dE, 2)}</Table.Td><Table.Td>{f(b.R1, 2)}</Table.Td>
              <Table.Td>{f(vE, 2)}</Table.Td><Table.Td>{f(b.Qreb_extractive_kW, 1)}</Table.Td>
              <Table.Td>{f(b.Qreb_extractive_envelope_kW, 1)}</Table.Td>
              <Table.Td>{f(dutyPerVapour(b.Qreb_extractive_kW!, vE), 1)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>recovery</Table.Td><Table.Td>{f(dR, 2)}</Table.Td><Table.Td>{f(rec.R2, 2)}</Table.Td>
              <Table.Td>{f(vR, 2)}</Table.Td><Table.Td>{f(rec.Qreb_recovery_kW, 1)}</Table.Td>
              <Table.Td>outside the record</Table.Td>
              <Table.Td>{f(dutyPerVapour(rec.Qreb_recovery_kW!, vR), 1)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Wide>
      <Group gap={8} wrap="wrap">
        <Chip filled color="teal">sequence: vapour {f(vE + vR, 2)} kmol/h, reboilers {f(b.Qreb_extractive_kW! + rec.Qreb_recovery_kW!, 1)} kW</Chip>
        <Chip color="orange">recovery column at the shortcut&apos;s R_min {f(rmin, 3)}: V_min = {f(topVapour(rmin, dR), 2)} kmol/h</Chip>
        <Chip color="gray">pressure-swing pair, base run: reboilers {f(b24.Qreb_lp_kW, 0)} + {f(b24.Qreb_hp_kW, 0)} = {f(totalReboiler24(b24), 0)} kW</Chip>
      </Group>
      <Text size="xs" c="dimmed">
        The record of the extractive plant was made with the full MESH model: the reboiler&apos;s own
        envelope on the stage traffic equals the duty of the overall first law, which is the check that the
        stage energy balances close. The top vapour (R + 1) D is the balance around the total condenser. The
        duty per unit of vapour is each column&apos;s own: it carries the latent heat of the mixture boiling
        at the base and the sensible heat of the bottoms. A minimum vapour for the extractive column is
        left blank on purpose: Underwood&apos;s constant volatility is invalid across its azeotrope.
      </Text>
      <RecordedLine run={RUN23} />
    </Example>
  );
}

// ---- example 3: the network balance ----------------------------------------------------------------

function StreamTable({ streams, keys, first, label }: {
  streams: Record<string, { F_kmolh: number; T_K: number; composition: Record<string, number> }>;
  keys: string[]; first: string; label: string;
}): JSX.Element {
  return (
    <Wide>
      <Table withTableBorder withColumnBorders fz="xs" data-column-network-table={label}>
        <Table.Thead><Table.Tr>
          <Table.Th>stream</Table.Th><Table.Th>F [kmol/h]</Table.Th><Table.Th>T [K]</Table.Th>
          <Table.Th>{first} mole fraction</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {keys.map((k) => (
            <Table.Tr key={k}>
              <Table.Td>{k}</Table.Td><Table.Td>{f(streams[k]!.F_kmolh, 3)}</Table.Td>
              <Table.Td>{f(streams[k]!.T_K, 1)}</Table.Td>
              <Table.Td>{f(streams[k]!.composition[first] ?? 0, 5)}</Table.Td>
            </Table.Tr>))}
        </Table.Tbody>
      </Table>
    </Wide>
  );
}

function ExampleBalance(): JSX.Element {
  const b23 = RECORD.column23.base, b24 = RECORD.column24.base;
  const s23 = b23.streams, s24 = b24.streams;
  const dE = s23.ethanolProduct!.F_kmolh, dR = s23.waterProduct!.F_kmolh;
  const fresh = s23.feed!.F_kmolh, makeup = s23.makeup!.F_kmolh;
  const bHP = s24.acetoneProduct!;
  const lever = leverRecycle(bHP.F_kmolh, bHP.composition.acetone!,
    s24.d1!.composition.acetone!, s24.d2!.composition.acetone!);
  return (
    <Example n={3} title="Material balance of the two recorded plants"
      origin={["engine", "page"]}
      originNote="stream flows are the engine's base runs; the balance arithmetic is this page's"
      run={RUN23}>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        <Stack gap={6}>
          <Text size="sm" fw={600}>Extractive plant (column23)</Text>
          <StreamTable label="column23-streams" first="ethanol" streams={s23}
            keys={["feed", "makeup", "solventRecycle", "solvent", "ethanolProduct", "waterProduct"]} />
          <Group gap={8} wrap="wrap">
            <Chip color="teal">distillates D_E + D_R = {f(dE + dR, 3)} kmol/h; fresh feed + make-up = {f(fresh + makeup, 3)} kmol/h</Chip>
            <Chip color="orange">the tear map is the identity: any solvent inventory is a steady state</Chip>
          </Group>
        </Stack>
        <Stack gap={6}>
          <Text size="sm" fw={600}>Pressure-swing pair (column24)</Text>
          <StreamTable label="column24-streams" first="acetone" streams={s24}
            keys={["feed", "d1", "d2", "recycle", "methanolProduct", "acetoneProduct"]} />
          <Group gap={8} wrap="wrap">
            <Chip filled color="teal">
              lever rule on the printed compositions: D_HP = {f(lever, 2)} kmol/h; the case declares {f(b24.D2_kmolh, 2)} kmol/h
            </Chip>
          </Group>
        </Stack>
      </Box>
      <RecordedLine run={RUN23} />
      <RecordedLine run={RUN24} />
    </Example>
  );
}

// ---- example 4: boundaries ---------------------------------------------------------------------------

function ExampleBoundaries(): JSX.Element {
  const pairs = pressurePairs().filter((p) => p.shipped !== null);
  const rows = pairs.map((p) => p.shipped!);
  const spec: ChartSpec = {
    title: "Acetone in the two distillates against the high-pressure column's pressure (shipped recycle)",
    x: "pressure of the high-pressure column [bar]", y: "acetone mole fraction",
    traces: [
      line("high-pressure distillate (the recycle), x_HP", rows.map((r) => r.P_bar), rows.map((r) => r.x2!), COL.rig),
      line("low-pressure distillate, x_LP", rows.map((r) => r.P_bar), rows.map((r) => r.x1!), COL.fug),
    ],
  };
  return (
    <Example n={4} title="Distillate compositions of the pressure-swing pair"
      origin={["engine", "reference"]}
      originNote="distillate compositions printed by the engine's runs; they are held near, not at, an azeotrope (the published design)"
      run={RUN24}>
      <ChartBox spec={spec} />
      <Text size="xs" c="dimmed">
        Each point is one run with the shipped recycle kept. The high-pressure distillate sits near that
        pressure&apos;s azeotrope and falls with pressure; the low-pressure distillate stays above it, which
        is why the second column can end in pure acetone.
      </Text>
      <RecordedLine run={RUN24} />
    </Example>
  );
}

// ---- example 5: the shortcut on the recovery column -----------------------------------------------------

function ExampleShortcut(): JSX.Element {
  const rows = shortcutRows();
  const sc = RECORD.column23.shortcut;
  const base = rows[0]!;
  const mult = shippedRefluxOverRmin();
  return (
    <Example n={5} title="Shortcut column on the recovery column's feed"
      origin={["engine", "page"]}
      originNote="the engine's shortcut column run on the recovery column's own converged feed; the multiple is this page's division"
      run={RUN23}>
      <Group gap={8} wrap="wrap">
        <Chip color="orange">relative volatility of {sc.lightKey} to {sc.heavyKey} at the feed&apos;s bubble point: {f(base.alpha_LK_HK, 1)}</Chip>
        <Chip color="orange">N_min {f(base.N_min, 2)}, R_min {f(base.R_min, 3)}</Chip>
        <Chip filled color="red">the shipped recovery column runs at {f(mult, 1)} times R_min</Chip>
      </Group>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="shortcut">
          <Table.Thead><Table.Tr>
            <Table.Th>f = R / R_min</Table.Th><Table.Th>R</Table.Th><Table.Th>N (Gilliland, Molokanov&apos;s form)</Table.Th>
            <Table.Th>feed stage (Kirkbride, from the top)</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.refluxFactor}>
                <Table.Td>{f(r.refluxFactor, 2)}</Table.Td><Table.Td>{f(r.R, 3)}</Table.Td>
                <Table.Td>{f(r.N_theoretical, 1)}</Table.Td>
                <Table.Td>{f(r.feed_stage, 2)}{r.feed_stage !== undefined && r.feed_stage < 1
                  ? " (below stage 1: outside the column)" : ""}</Table.Td>
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        The split is easy (water against a glycol that boils far above it), so the volatility the
        shortcut freezes is a fair stand-in. The same arithmetic is withheld from the extractive
        column and the pressure-swing pair, whose volatility falls to one at an azeotrope: their curve
        is the rigorous one of reflux against stages. Kirkbride&apos;s stage is the engine&apos;s printed
        value, including where it lies outside the column.
      </Text>
      <RecordedLine run={RUN23} />
    </Example>
  );
}

// ---- example 6: feed stages -------------------------------------------------------------------------------

function ExampleFeedStages(): JSX.Element {
  const fs = feedStageRows(), ss = solventStageRows();
  const recFeeds = recoveryRows().filter((r) => r.R2 === 0.5 && r.N2 === 20);
  const all23 = [...RECORD.column23.feedStage, ...RECORD.column23.solventStage, ...recoveryRows()];
  return (
    <Example n={6} title="Feed-stage sweeps of the extractive plant"
      origin={["engine"]}
      originNote="whole-plant engine runs, one stage moved at a time"
      run={RUN23}>
      <Text size="sm" fw={600}>Extractive column: the mixture&apos;s feed stage (solvent on its shipped stage)</Text>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="feedStage">
          <Table.Thead><Table.Tr><Table.Th>mixture feed stage</Table.Th><Table.Th>x_D ethanol</Table.Th>
            <Table.Th>Q_reb extractive [kW]</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {fs.map((r) => (
              <Table.Tr key={r.tag}><Table.Td>{r.feedStage}</Table.Td><Table.Td>{f(r.xD_ethanol, 5)}</Table.Td>
                <Table.Td>{f(r.Qreb_extractive_kW, 1)}</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm" fw={600}>Extractive column: the solvent&apos;s feed stage</Text>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="solventStage">
          <Table.Thead><Table.Tr><Table.Th>solvent feed stage</Table.Th><Table.Th>x_D ethanol</Table.Th>
            <Table.Th>glycol in the distillate</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {ss.map((r) => (
              <Table.Tr key={r.tag}><Table.Td>{r.solventStage}</Table.Td><Table.Td>{f(r.xD_ethanol, 5)}</Table.Td>
                <Table.Td>{e(r.xD_glycol, 2)}</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm" fw={600}>Recovery column: its feed stage, whole plant re-solved</Text>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="recoveryFeed">
          <Table.Thead><Table.Tr><Table.Th>feed stage</Table.Th><Table.Th>Q_reb recovery [kW]</Table.Th>
            <Table.Th>water in the recycled glycol</Table.Th><Table.Th>x_D ethanol of the plant</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {recFeeds.map((r) => didConverge(r) ? (
              <Table.Tr key={r.tag}><Table.Td>{r.feedStage2}</Table.Td><Table.Td>{f(r.Qreb_recovery_kW, 1)}</Table.Td>
                <Table.Td>{e(r.water_in_recycle, 2)}</Table.Td><Table.Td>{f(r.xD_ethanol, 5)}</Table.Td></Table.Tr>) : (
              <Table.Tr key={r.tag}><Table.Td>{r.feedStage2}</Table.Td>
                <Table.Td colSpan={3}>did not converge</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <FailedNote rows={all23} what="Feed-stage sweeps"
        nameOf={(r) => (r.feedStage2 !== undefined
          ? `Recovery column of ${r.N2} stages, feed on stage ${r.feedStage2}, reflux ratio ${r.R2}`
          : `Feed on stage ${r.feedStage}, solvent on stage ${r.solventStage}`)} />
      <RecordedLine run={RUN23} />
    </Example>
  );
}

// ---- examples 7 and 8: solvent circulation and reflux of the extractive column ---------------------------

function ExampleSolvent({ value, onChange }: { value: number; onChange: (v: number) => void }): JSX.Element {
  const rows = solventRows();
  const sel = nearestSolvent(value);
  const dutySpec: ChartSpec = {
    title: "Duties against the solvent circulation", x: "converged circulating solvent [kmol/h]", y: "duty [kW]",
    traces: [
      line("extractive reboiler", rows.map((r) => r.solvent_kmolh!), rows.map((r) => r.Qreb_extractive_kW!), COL.fug),
      line("recovery reboiler", rows.map((r) => r.solvent_kmolh!), rows.map((r) => r.Qreb_recovery_kW!), COL.cap),
      line("solvent cooler (magnitude)", rows.map((r) => r.solvent_kmolh!), rows.map((r) => Math.abs(r.Qcool_solvent_kW!)), COL.warm),
    ],
  };
  return (
    <Example n={7} title="Solvent circulation sweep"
      origin={["engine", "page"]}
      originNote="recorded whole-plant engine runs; the slider picks the nearest recorded run; the difference column is this page's"
      run={RUN23}>
      <KnobSlider knob={SOLVENT_KNOB} value={value} onChange={onChange} showWhy />
      <Group gap={8} wrap="wrap">
        <Chip filled color="teal">nearest recorded run: seed {f(sel.solventSeed_kmolh, 1)}, converged {f(sel.solvent_kmolh, 2)} kmol/h</Chip>
        <Chip color="gray">x_D ethanol {f(sel.xD_ethanol, 5)}</Chip>
        <Chip color="gray">Q_reb extractive {f(sel.Qreb_extractive_kW, 0)} kW, recovery {f(sel.Qreb_recovery_kW, 0)} kW</Chip>
        <Chip color="gray">Wegstein iterations {sel.wegstein ?? "n/a"}</Chip>
      </Group>
      <ChartBox spec={dutySpec} />
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="seedVsConverged">
          <Table.Thead><Table.Tr><Table.Th>seed [kmol/h]</Table.Th><Table.Th>converged solvent [kmol/h]</Table.Th>
            <Table.Th>converged minus seed</Table.Th><Table.Th>x_D ethanol</Table.Th><Table.Th>glycol in the distillate</Table.Th>
            <Table.Th>Wegstein iterations</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.tag}><Table.Td>{f(r.solventSeed_kmolh, 1)}</Table.Td>
                <Table.Td>{f(r.solvent_kmolh, 2)}</Table.Td><Table.Td>{f(r.solvent_kmolh! - r.solventSeed_kmolh, 2)}</Table.Td>
                <Table.Td>{f(r.xD_ethanol, 5)}</Table.Td><Table.Td>{e(r.xD_glycol, 2)}</Table.Td>
                <Table.Td>{r.wegstein ?? "n/a"}</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        The purity curve of these runs is the left-hand plot of the opening figure. The converged rate
        exceeds the seed by one constant in every run (the make-up and the seed&apos;s own water). Each kmol/h of
        circulating glycol costs the extractive reboiler and the cooler their share of the sensible heat of the glycol.
      </Text>
      <FailedNote rows={RECORD.column23.solvent} what="Solvent sweep"
        nameOf={(r) => `Solvent seed of ${r.solventSeed_kmolh} kmol/h`} />
      <RecordedLine run={RUN23} />
    </Example>
  );
}

function ExampleReflux(): JSX.Element {
  const rows = refluxRows();
  const [v, setV] = useState(() => nearest(rows, (r) => r.R1, 1.5).R1);
  const sel = nearest(rows, (r) => r.R1, v);
  const best = rows.reduce((a, b) => (b.xD_ethanol! > a.xD_ethanol! ? b : a));
  const spec: ChartSpec = {
    title: "Ethanol purity against the extractive column's reflux", x: "reflux ratio R", y: "x_D ethanol",
    traces: [
      line("x_D ethanol", rows.map((r) => r.R1), rows.map((r) => r.xD_ethanol!), COL.rig),
      mark("selected run", [sel.R1], [sel.xD_ethanol!], COL.good),
    ],
  };
  return (
    <Example n={8} title="Reflux sweep of the extractive column"
      origin={["engine"]}
      originNote="recorded whole-plant engine runs; the slider picks the nearest recorded run"
      run={RUN23}>
      <KnobSlider knob={REFLUX_KNOB} value={v} onChange={setV} showWhy />
      <Group gap={8} wrap="wrap">
        <Chip filled color="teal">nearest recorded run: R = {f(sel.R1, 1)}, x_D ethanol {f(sel.xD_ethanol, 5)}</Chip>
        <Chip color="gray">Q_reb extractive {f(sel.Qreb_extractive_kW, 0)} kW</Chip>
        <Chip color="gray">glycol in the distillate {e(sel.xD_glycol, 2)}</Chip>
        <Chip color="orange">best recorded purity at R = {f(best.R1, 1)}</Chip>
      </Group>
      <ChartBox spec={spec} />
      <FailedNote rows={RECORD.column23.reflux} what="Reflux sweep"
        nameOf={(r) => `Reflux ratio ${r.R1}`} />
      <RecordedLine run={RUN23} />
    </Example>
  );
}

// ---- example 9: the pressure of the high-pressure column ---------------------------------------------------

function ExamplePressure({ value, onChange }: { value: number; onChange: (v: number) => void }): JSX.Element {
  const pairs = pressurePairs();
  const sel = nearestPressure(value);
  const bal = pairs.filter((p) => p.balance !== null);
  const dutySpec: ChartSpec = {
    title: "Total reboiler duty of the pair at the balance's recycle", x: "pressure of the high-pressure column [bar]",
    y: "Q_reb low-pressure + high-pressure [kW]",
    traces: [line("both reboilers", bal.map((p) => p.P_bar), bal.map((p) => totalReboiler24(p.balance!)), COL.fug)],
  };
  const rowLine = (label: string, r: C24Row | null): ReactNode => r ? (
    <Table.Tr key={label}>
      <Table.Td>{label}</Table.Td><Table.Td>{f(r.D2_kmolh, 2)}</Table.Td>
      <Table.Td>{f(r.x2, 3)}</Table.Td><Table.Td>{f(r.x_methanol_product, 4)} / {f(r.x_acetone_product, 4)}</Table.Td>
      <Table.Td>{f(r.Qreb_lp_kW, 0)} + {f(r.Qreb_hp_kW, 0)} = {f(totalReboiler24(r), 0)}</Table.Td>
      <Table.Td>{f(r.T_bottom_hp_K, 1)}</Table.Td></Table.Tr>) : (
    <Table.Tr key={label}><Table.Td>{label}</Table.Td><Table.Td colSpan={5}>did not converge (recorded as failed)</Table.Td></Table.Tr>);
  const below = belowBalanceRow();
  return (
    <Example n={9} title="Pressure sweep of the high-pressure column"
      origin={["engine", "page"]}
      originNote="recorded whole-plant engine runs; the balance rows use the recycle of the lever rule, this page's arithmetic on the previous run's printed composition; the sums are this page's"
      run={RUN24}>
      <KnobSlider knob={PRESSURE_KNOB} value={value} onChange={onChange} showWhy />
      <Group gap={8} wrap="wrap">
        <Chip filled color="teal">nearest recorded pressure: {f(sel.P_bar, 4)} bar</Chip>
        {sel.shipped && sel.balance && (
          <Chip color="gray">
            keeping the shipped recycle, the pair makes {f(sel.shipped.x_methanol_product, 3)} / {f(sel.shipped.x_acetone_product, 3)};
            at the balance&apos;s recycle {f(sel.balance.x_methanol_product, 4)} / {f(sel.balance.x_acetone_product, 4)}
          </Chip>)}
      </Group>
      <ChartBox spec={dutySpec} />
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="pressure">
          <Table.Thead><Table.Tr><Table.Th>pressure [bar] / recycle kept</Table.Th><Table.Th>D_HP [kmol/h]</Table.Th>
            <Table.Th>x_HP (acetone)</Table.Th><Table.Th>methanol / acetone product</Table.Th>
            <Table.Th>Q_reb LP + HP [kW]</Table.Th><Table.Th>T bottom HP [K]</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {pairs.flatMap((p) => [
              rowLine(`${f(p.P_bar, 4)}: shipped recycle`, p.shipped),
              ...(p.shipped && (p.balance || p.balanceFailed) ? [rowLine(`${f(p.P_bar, 4)}: network balance`, p.balance)] : []),
            ])}
            {below && rowLine(`${f(below.P_bar, 4)}: below the balance`, below)}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        The recycle of the balance rows is the right-hand plot of the opening figure.
      </Text>
      <FailedNote rows={RECORD.column24.pressure} what="Pressure sweep"
        nameOf={(r) => `High-pressure column at ${r.P_bar} bar`} />
      <RecordedLine run={RUN24} />
    </Example>
  );
}

// ---- example 10: the tear histories ------------------------------------------------------------------------

function TearTable({ h, label }: { h: readonly TearIteration[]; label: string }): JSX.Element {
  return (
    <Wide>
      <Table withTableBorder withColumnBorders fz="xs" data-column-network-table={label}>
        <Table.Thead><Table.Tr><Table.Th>iteration</Table.Th><Table.Th>|Δtear|₂</Table.Th>
          <Table.Th>tear flow [kmol/h]</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {h.map((x) => (
            <Table.Tr key={x.it}><Table.Td>{x.it}</Table.Td><Table.Td>{e(x.dTear, 3)}</Table.Td>
              <Table.Td>{f(x.F_kmolh, 4)}</Table.Td></Table.Tr>))}
        </Table.Tbody>
      </Table>
    </Wide>
  );
}

function ExampleTears(): JSX.Element {
  const b23 = RECORD.column23.base, b24 = RECORD.column24.base;
  return (
    <Example n={10} title="Tear histories of the two plants"
      origin={["engine"]} originNote="the outer-loop history the base runs printed" run={RUN23}>
      <Group gap={8} wrap="wrap">
        <Chip color="teal">extractive plant: {b23.wegstein} Wegstein iterations</Chip>
        <Chip color="teal">pressure-swing pair: {b24.wegstein} Wegstein iterations</Chip>
        {tearFlowConstant(b23.tearHistory) && <Chip color="orange">extractive plant: the tear flow is the same in every iteration</Chip>}
        {tearFlowConstant(b24.tearHistory) && <Chip color="orange">pressure-swing pair: the tear flow is the same in every iteration (its distillate rate is declared)</Chip>}
      </Group>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        <Stack gap={4}><Text size="sm" fw={600}>Extractive plant</Text>
          <TearTable h={b23.tearHistory} label="tear23" /></Stack>
        <Stack gap={4}><Text size="sm" fw={600}>Pressure-swing pair</Text>
          <TearTable h={b24.tearHistory} label="tear24" /></Stack>
      </Box>
      <RecordedLine run={RUN23} />
      <RecordedLine run={RUN24} />
    </Example>
  );
}

// ---- example 11: as shipped, and by the procedure ------------------------------------------------------------

function ExampleShipped(): JSX.Element {
  const base = RECORD.column23.base;
  const rec = shippedRecovery();
  const proc = recoveryRows().find((r) => r.R2 === 0.5 && r.N2 === 20 && r.feedStage2 === 5);
  const rmin = shortcutRows()[0]!.R_min!;
  //  the neighbour of the procedure's point (same reflux and stages, feed on the shipped stage)
  //  and the intermediate reflux on the shipped column
  const near = recoveryRows().find((r) => r.R2 === 0.5 && r.N2 === 20 && r.feedStage2 === rec.feedStage2);
  const mid = recoveryRows().find((r) => r.R2 === 1.0 && r.N2 === 20 && r.feedStage2 === rec.feedStage2);
  const wrongFeed = recoveryRows().find((r) => r.R2 === 0.5 && r.N2 === 20 && r.feedStage2 === 15);
  const r1 = refluxRows().find((r) => r.R1 === 1.0);
  const nf = feedStageRows().find((r) => r.feedStage === 34);
  const shipped24 = pressurePairs().find((p) => p.P_bar === 10.1325)?.shipped ?? null;
  const p15 = pressurePairs().find((p) => p.P_bar === 15)?.balance ?? null;
  return (
    <Example n={11} title="Shipped design and changed design"
      origin={["engine", "page"]}
      originNote="engine runs of one changed scalar each, whole plant re-solved; the percentages are this page's"
      run={RUN23}>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="asShipped">
          <Table.Thead><Table.Tr><Table.Th>change (everything else as shipped)</Table.Th>
            <Table.Th>result as shipped</Table.Th><Table.Th>result after the change</Table.Th>
            <Table.Th>measured consequence</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {proc && didConverge(proc) && (
              <Table.Tr data-column-network-row="procedurePoint"><Table.Td>Recovery column by the procedure: R = {f(proc.R2, 2)} (about {f(proc.R2! / rmin, 2)} R_min), feed stage {proc.feedStage2}</Table.Td>
                <Table.Td>Q_reb {f(rec.Qreb_recovery_kW, 1)} kW; plant x_D {f(rec.xD_ethanol, 6)}; water in the recycle {e(rec.water_in_recycle, 2)}</Table.Td>
                <Table.Td>Q_reb {f(proc.Qreb_recovery_kW, 1)} kW; plant x_D {f(proc.xD_ethanol, 6)}; water in the recycle {e(proc.water_in_recycle, 2)}</Table.Td>
                <Table.Td>recovery reboiler {signed(percentChange(rec.Qreb_recovery_kW!, proc.Qreb_recovery_kW!))} %; the shortcut&apos;s point is a starting point, the rigorous run is the judge</Table.Td></Table.Tr>)}
            {near && didConverge(near) && (
              <Table.Tr data-column-network-row="procedureNeighbour"><Table.Td>The same reflux, R = {f(near.R2, 2)}, with the feed on the shipped stage {near.feedStage2}</Table.Td>
                <Table.Td>Q_reb {f(rec.Qreb_recovery_kW, 1)} kW; plant x_D {f(rec.xD_ethanol, 6)}; water in the recycle {e(rec.water_in_recycle, 2)}</Table.Td>
                <Table.Td>Q_reb {f(near.Qreb_recovery_kW, 1)} kW; plant x_D {f(near.xD_ethanol, 6)}; water in the recycle {e(near.water_in_recycle, 2)}</Table.Td>
                <Table.Td>recovery reboiler {signed(percentChange(rec.Qreb_recovery_kW!, near.Qreb_recovery_kW!))} %; the recycle carries the water to the extractive column</Table.Td></Table.Tr>)}
            {mid && didConverge(mid) && (
              <Table.Tr data-column-network-row="intermediateReflux"><Table.Td>Recovery column: R = {f(mid.R2, 2)} (about {f(mid.R2! / rmin, 2)} R_min), feed stage {mid.feedStage2}</Table.Td>
                <Table.Td>Q_reb {f(rec.Qreb_recovery_kW, 1)} kW; plant x_D {f(rec.xD_ethanol, 6)}; water in the recycle {e(rec.water_in_recycle, 2)}</Table.Td>
                <Table.Td>Q_reb {f(mid.Qreb_recovery_kW, 1)} kW; plant x_D {f(mid.xD_ethanol, 6)}; water in the recycle {e(mid.water_in_recycle, 2)}</Table.Td>
                <Table.Td>recovery reboiler {signed(percentChange(rec.Qreb_recovery_kW!, mid.Qreb_recovery_kW!))} %</Table.Td></Table.Tr>)}
            {wrongFeed && didConverge(wrongFeed) && (
              <Table.Tr><Table.Td>Recovery column at R = {f(wrongFeed.R2, 2)} with its feed on stage {wrongFeed.feedStage2}</Table.Td>
                <Table.Td>plant x_D {f(rec.xD_ethanol, 6)}</Table.Td>
                <Table.Td>plant x_D {f(wrongFeed.xD_ethanol, 6)}; water in the recycle {e(wrongFeed.water_in_recycle, 2)}</Table.Td>
                <Table.Td>the recovery column&apos;s feed stage costs the plant its purity</Table.Td></Table.Tr>)}
            {r1 && (
              <Table.Tr><Table.Td>Extractive column: R = {f(r1.R1, 1)} instead of {f(base.R1, 1)}</Table.Td>
                <Table.Td>x_D {f(base.xD_ethanol, 5)}; Q_reb {f(base.Qreb_extractive_kW, 0)} kW</Table.Td>
                <Table.Td>x_D {f(r1.xD_ethanol, 5)}; Q_reb {f(r1.Qreb_extractive_kW, 0)} kW</Table.Td>
                <Table.Td>reboiler {signed(percentChange(base.Qreb_extractive_kW!, r1.Qreb_extractive_kW!))} %</Table.Td></Table.Tr>)}
            {nf && (
              <Table.Tr><Table.Td>Extractive column: mixture feed on stage {nf.feedStage} instead of {base.feedStage}</Table.Td>
                <Table.Td>x_D {f(base.xD_ethanol, 5)}</Table.Td><Table.Td>x_D {f(nf.xD_ethanol, 5)}</Table.Td>
                <Table.Td>a lower feed stage raises the product purity</Table.Td></Table.Tr>)}
            {shipped24 && p15 && (
              <Table.Tr><Table.Td>Pressure-swing pair: high-pressure column at {f(p15.P_bar, 0)} bar with the balance&apos;s recycle</Table.Td>
                <Table.Td>both reboilers {f(totalReboiler24(shipped24), 0)} kW</Table.Td>
                <Table.Td>both reboilers {f(totalReboiler24(p15), 0)} kW</Table.Td>
                <Table.Td>{signed(percentChange(totalReboiler24(shipped24), totalReboiler24(p15)))} %; the high-pressure reboiler runs at {f(p15.T_bottom_hp_K, 0)} K</Table.Td></Table.Tr>)}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        The extractive plant was fixed by scaling a textbook example and sweeping the solvent for purity;
        the pressure-swing design is a published optimum scaled to 100 kmol/h, which the procedure leaves
        as it is, and the pressure row is the page&apos;s addition. On the recovery column the reflux near the
        shortcut&apos;s minimum is judged by the rigorous plant: its own point and its
        neighbours save reboiler duty and leave water in the recycled glycol. The row at the intermediate reflux is better than the shipped column, short of optimal.
      </Text>
      <RecordedLine run={RUN23} />
      <RecordedLine run={RUN24} />
    </Example>
  );
}

// ---- the chapter ---------------------------------------------------------------------------------------------------

const stepTitle = (n: number): string => COLUMN_NETWORK_STEPS.find((s) => s.n === n)!.title;

export function ColumnNetworkTool(): JSX.Element {
  const b24 = RECORD.column24.base;
  const lever = leverOfRow(shippedRowOf());
  const [solvent, setSolvent] = useState(() => nearestSolvent(120).solventSeed_kmolh);
  const [pressure, setPressure] = useState(10.1325);
  const section = (n: number, id: string, ...nodes: ReactNode[]): LessonBlock => ({
    id, title: stepTitle(n),
    pieces: [{ kind: "step", n }, ...nodes.map((node) => ({ kind: "bench" as const, node }))],
  });
  const blocks: LessonBlock[] = [
    { id: "figure", title: "Product purity and recycle against the network variables",
      pieces: [{ kind: "bench", node: <OpeningFigure solvent={solvent} setSolvent={setSolvent}
        pressure={pressure} setPressure={setPressure} /> }] },
    section(1, "count", <ExampleCount />),
    section(2, "heuristics", <HeuristicsTable />),
    section(3, "vapour", <ExampleVapour />),
    section(4, "balance", <ExampleBalance />),
    section(5, "boundaries", <ExampleBoundaries />),
    section(6, "shortcut", <ExampleShortcut />),
    section(7, "feed-stage", <ExampleFeedStages />),
    section(8, "solvent", <ExampleSolvent value={solvent} onChange={setSolvent} />, <ExampleReflux />),
    section(9, "pressure", <ExamplePressure value={pressure} onChange={setPressure} />),
    section(10, "recycle", <ExampleTears />),
    section(11, "shipped", <ExampleShipped />),
  ];
  const doc: LessonDoc = {
    title: "A network of columns",
    form: "handbook",
    question: "A feed of \\(N\\) products ordered by volatility is separated by \\(N - 1\\) simple "
      + "columns (one feed, a distillate and a bottoms each), and the splits can be ordered in "
      + "\\(S_N\\) ways: two for three products, the direct sequence (lightest product overhead "
      + "first) and the indirect sequence (heaviest product as bottoms first), and five for four. "
      + "Sequences are ranked by heuristics and compared by the vapour each column generates, "
      + "\\(V = (R + 1)\\,D\\) in kmol/h, or by the reboiler duties in kW, which is the measure the "
      + "engine publishes. An azeotrope removes the choice of order: the split takes a second "
      + "column and a recycle, and the recycle is an unknown of the network material balance. "
      + "The chapter gives the count, the heuristics and the two measures, and then fixes two "
      + "recorded plants from the products inwards: an extractive plant (ethanol and water with "
      + "ethylene glycol, a solvent recycle) and a pressure-swing pair (acetone and methanol at "
      + "two pressures). Every plant number is a recorded engine run of a scratch copy of the "
      + "shipped case, one dictionary scalar changed per run.",
    openingNumber: (
      <Group gap={8} wrap="wrap" data-column-network-opening="">
        <OriginMark of={["engine", "page"]}
          note="the lever rule (this page's) on the compositions the engine's base run printed"
          run={RUN24} />
        <Text size="sm">
          Pressure-swing pair, shipped design: the network balance gives a recycle of {f(lever, 2)} kmol/h;
          the case declares {f(b24.D2_kmolh, 2)} kmol/h.
        </Text>
      </Group>
    ),
    steps: COLUMN_NETWORK_STEPS, quiz: COLUMN_NETWORK_QUIZ, limits: COLUMN_NETWORK_LIMITS,
    blocks,
  };
  return <LessonDocument tool="column-network" doc={doc} />;
}

function shippedRowOf(): C24Row {
  return RECORD.column24.pressure.find((r) => r.P_bar === 10.1325 && r.mode === "shipped")!;
}
