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
  ColumnNetworkTool (EduTools): designing a PLANT of columns with a recycle,
  from the products inwards.

  THE TASK, in one sentence: given the product specifications of a plant with
  several columns and a recycle, how do I fix each column's separation,
  reflux, number of stages and feed stage, and close the recycles?

  WHERE EVERY NUMBER COMES FROM.  Two shipped cases (column23, the extractive
  plant with a solvent recycle; column24, the pressure-swing pair) were run by
  the engine on scratch copies, one dict scalar moved at a time: the table the
  page reads is `gui/src/case/columnNetworkRecorded.json`, written by
  `bin/curate/c560_column_network_table.py`.  A whole-plant run takes seconds
  to tens of seconds, so a live sweep would cost minutes per knob turn; the
  sliders of card 5 are VISUALISERS of that record (they pick the nearest
  recorded run) and say so.  What the page computes itself is the lever rule,
  the sums and the percentages, held in `case/columnNetwork.ts`.

  HONEST FRAMING.  In column23 the solvent circulation is the tear SEED: the
  iteration never moves it.  The page treats it as a design specification
  and prints the seed beside the converged rate.

  Theory: \label{ch:column-network} in docs/theoryGuide.tex.
\*---------------------------------------------------------------------------*/

import { Suspense, lazy, useState, type ComponentProps, type ReactNode } from "react";
import {
  Alert, Badge, Box, Group, Loader, Stack, Table, Text, Title,
} from "@mantine/core";

import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { OriginMark, type OriginKind } from "./origin.js";
import { LessonDocument, type LessonDoc } from "./lessonDocument.js";
import {
  COLUMN_NETWORK_LIMITS, COLUMN_NETWORK_QUIZ, COLUMN_NETWORK_STEPS,
} from "./columnNetworkLesson.js";
import {
  RECORD, belowBalanceRow, feedStageRows, leverOfRow, leverRecycle,
  percentChange, pressurePairs, recoveryRows, refluxRows, shippedRecovery,
  shippedRefluxOverRmin, shortcutRows, solventRows, solventStageRows,
  tearFlowConstant, totalReboiler24, didConverge,
  type C24Row, type PressurePair, type TearIteration,
} from "../../case/columnNetwork.js";

// ---- the knobs (each picks the NEAREST recorded run) ------------------------------------

const SOLVENT_KNOB: PanelKnob = {
  id: "solventSeed", label: "Circulating solvent (the tear's seed)", unit: "kmol/h",
  min: 1, max: 300, step: 1,
  why: "The design variable only the network has. The slider picks the nearest "
    + "recorded run: it is a visualiser of a record, not a live solve.",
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

function Panel({ n, title, origin, originNote, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  originNote?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="sm" data-column-network-card={n}
      style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Title order={5} mb={4}>{title}</Title>
      <Box mb={8}><OriginMark of={origin} note={originNote} /></Box>
      <Stack gap={10}>{children}</Stack>
    </Box>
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

function ChartBox({ spec }: { spec: ChartSpec }): JSX.Element {
  return (
    <Box style={{ height: 360, minWidth: 0 }} data-column-network-chart="">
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

function FailedNote({ rows, what }: { rows: readonly { tag: string; failed?: string }[];
  what: string }): JSX.Element | null {
  const bad = rows.filter((r) => r.failed !== undefined);
  if (bad.length === 0) return null;
  return (
    <Alert color="yellow" variant="light" title={`${what}: ${bad.length} recorded point(s) did not converge`}>
      <Text size="xs" data-column-network-failed="">
        Listed, not dropped: {bad.map((r) => r.tag).join(", ")}. The engine&apos;s own message
        for the first: <code>{bad[0]!.failed!.split("\n").filter((s) => s.trim()).slice(-1)[0]}</code>
      </Text>
    </Alert>
  );
}

// ---- card 1: the network balance --------------------------------------------------------------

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

function Card1(): JSX.Element {
  const b23 = RECORD.column23.base, b24 = RECORD.column24.base;
  const s23 = b23.streams, s24 = b24.streams;
  const dE = s23.ethanolProduct!.F_kmolh, dR = s23.waterProduct!.F_kmolh;
  const fresh = s23.feed!.F_kmolh, makeup = s23.makeup!.F_kmolh;
  const bHP = s24.acetoneProduct!;
  const lever = leverRecycle(bHP.F_kmolh, bHP.composition.acetone!,
    s24.d1!.composition.acetone!, s24.d2!.composition.acetone!);
  return (
    <Panel n={1} title="Try it: the two network balances, from the recorded base runs"
      origin={["engine", "page"]}
      originNote="stream flows are the engine's base runs; the balance arithmetic is this page's">
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        <Stack gap={6}>
          <Text size="sm" fw={600}>Extractive plant (column23)</Text>
          <StreamTable label="column23-streams" first="ethanol" streams={s23}
            keys={["feed", "makeup", "solventRecycle", "solvent", "ethanolProduct", "waterProduct"]} />
          <Group gap={8} wrap="wrap">
            <Chip color="teal">distillates D_E + D_R = {f(dE + dR, 3)} kmol/h; fresh feed + make-up = {f(fresh + makeup, 3)} kmol/h</Chip>
            <Chip color="orange">so the tear map is the identity: any solvent inventory is a steady state</Chip>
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
    </Panel>
  );
}

// ---- card 2: boundaries --------------------------------------------------------------------------

function Card2(): JSX.Element {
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
    <Panel n={2} title="Try it: each column crosses the other's azeotrope"
      origin={["engine", "reference"]}
      originNote="distillate compositions printed by the engine's runs; they are held near, not at, an azeotrope">
      <ChartBox spec={spec} />
      <Text size="xs" c="dimmed">
        Each point is one run with the shipped recycle kept. The high-pressure distillate sits near that
        pressure&apos;s azeotrope and falls with pressure; the low-pressure distillate stays above it, which
        is why the second column can end in pure acetone.
      </Text>
    </Panel>
  );
}

// ---- card 3: shortcut where it holds ---------------------------------------------------------------

function Card3(): JSX.Element {
  const rows = shortcutRows();
  const sc = RECORD.column23.shortcut;
  const base = rows[0]!;
  const mult = shippedRefluxOverRmin();
  return (
    <Panel n={3} title="Try it: the shortcut on the recovery column, where it holds"
      origin={["engine", "page"]}
      originNote="the engine's shortcut column run on the recovery column's own converged feed; the multiple is this page's division">
      <Group gap={8} wrap="wrap">
        <Chip color="orange">relative volatility of {sc.lightKey} to {sc.heavyKey}: {f(base.alpha_LK_HK, 1)}</Chip>
        <Chip color="orange">N_min {f(base.N_min, 2)}, R_min {f(base.R_min, 3)}</Chip>
        <Chip filled color="red">the shipped recovery column runs at {f(mult, 1)} times R_min</Chip>
      </Group>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="shortcut">
          <Table.Thead><Table.Tr>
            <Table.Th>R / R_min</Table.Th><Table.Th>R</Table.Th><Table.Th>N (Gilliland)</Table.Th>
            <Table.Th>feed stage (Kirkbride)</Table.Th>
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
        shortcut freezes is a fair stand-in. The same arithmetic is not offered for the extractive
        column or the pressure-swing pair, whose volatility falls to one at an azeotrope: their curve
        is the rigorous one on the column-design page. Kirkbride&apos;s stage is the engine&apos;s printed
        value, including where it lies outside the column.
      </Text>
    </Panel>
  );
}

// ---- card 4: feed stages -----------------------------------------------------------------------------

function Card4(): JSX.Element {
  const fs = feedStageRows(), ss = solventStageRows();
  const recFeeds = recoveryRows().filter((r) => r.R2 === 0.5 && r.N2 === 20);
  const all23 = [...RECORD.column23.feedStage, ...RECORD.column23.solventStage, ...recoveryRows()];
  return (
    <Panel n={4} title="Try it: feed stages by sweep"
      origin={["engine"]}
      originNote="whole-plant engine runs, one stage moved at a time">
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
      <FailedNote rows={all23} what="Feed-stage sweeps" />
    </Panel>
  );
}

// ---- card 5: the network's own variables ----------------------------------------------------------------

function SolventPanel(): JSX.Element {
  const rows = solventRows();
  const [v, setV] = useState(() => nearest(rows, (r) => r.solventSeed_kmolh, 120).solventSeed_kmolh);
  const sel = nearest(rows, (r) => r.solventSeed_kmolh, v);
  const spec: ChartSpec = {
    title: "Ethanol purity and the three duties against the solvent circulation",
    x: "converged circulating solvent [kmol/h]", y: "x_D ethanol",
    traces: [
      line("x_D ethanol", rows.map((r) => r.solvent_kmolh!), rows.map((r) => r.xD_ethanol!), COL.rig),
      mark("selected run", [sel.solvent_kmolh!], [sel.xD_ethanol!], COL.good),
    ],
  };
  const dutySpec: ChartSpec = {
    title: "Duties against the solvent circulation", x: "converged circulating solvent [kmol/h]", y: "duty [kW]",
    traces: [
      line("extractive reboiler", rows.map((r) => r.solvent_kmolh!), rows.map((r) => r.Qreb_extractive_kW!), COL.fug),
      line("recovery reboiler", rows.map((r) => r.solvent_kmolh!), rows.map((r) => r.Qreb_recovery_kW!), COL.cap),
      line("solvent cooler (magnitude)", rows.map((r) => r.solvent_kmolh!), rows.map((r) => Math.abs(r.Qcool_solvent_kW!)), COL.warm),
    ],
  };
  return (
    <Stack gap={8}>
      <Text size="sm" fw={600}>(a) Solvent circulation: the tear&apos;s seed is the design variable</Text>
      <KnobSlider knob={SOLVENT_KNOB} value={v} onChange={setV} showWhy />
      <Group gap={8} wrap="wrap">
        <Chip filled color="teal">nearest recorded run: seed {f(sel.solventSeed_kmolh, 1)}, converged {f(sel.solvent_kmolh, 2)} kmol/h</Chip>
        <Chip color="gray">x_D ethanol {f(sel.xD_ethanol, 5)}</Chip>
        <Chip color="gray">Q_reb extractive {f(sel.Qreb_extractive_kW, 0)} kW, recovery {f(sel.Qreb_recovery_kW, 0)} kW</Chip>
        <Chip color="gray">Wegstein iterations {sel.wegstein ?? "n/a"}</Chip>
      </Group>
      <ChartBox spec={spec} />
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
        The converged rate exceeds the seed by one constant every time (the make-up and the seed&apos;s own
        water): the iteration did not move the solvent, so the seed is a specification. Each kmol/h of circulating glycol costs the
        extractive reboiler and the cooler their share of the sensible heat of the glycol.
      </Text>
      <FailedNote rows={RECORD.column23.solvent} what="Solvent sweep" />
    </Stack>
  );
}

function RefluxPanel(): JSX.Element {
  const rows = refluxRows();
  const [v, setV] = useState(() => nearest(rows, (r) => r.R1, 1.5).R1);
  const sel = nearest(rows, (r) => r.R1, v);
  const best = rows.reduce((a, b) => (b.xD_ethanol! > a.xD_ethanol! ? b : a));
  const spec: ChartSpec = {
    title: "Ethanol purity and reboiler duty against the extractive column's reflux", x: "reflux ratio R", y: "x_D ethanol",
    traces: [
      line("x_D ethanol", rows.map((r) => r.R1), rows.map((r) => r.xD_ethanol!), COL.rig),
      mark("selected run", [sel.R1], [sel.xD_ethanol!], COL.good),
    ],
  };
  return (
    <Stack gap={8}>
      <Text size="sm" fw={600}>(b) Reflux of the extractive column: purity has a maximum</Text>
      <KnobSlider knob={REFLUX_KNOB} value={v} onChange={setV} showWhy />
      <Group gap={8} wrap="wrap">
        <Chip filled color="teal">nearest recorded run: R = {f(sel.R1, 1)}, x_D ethanol {f(sel.xD_ethanol, 5)}</Chip>
        <Chip color="gray">Q_reb extractive {f(sel.Qreb_extractive_kW, 0)} kW</Chip>
        <Chip color="gray">glycol in the distillate {e(sel.xD_glycol, 2)}</Chip>
        <Chip color="orange">best recorded purity at R = {f(best.R1, 1)}</Chip>
      </Group>
      <ChartBox spec={spec} />
      <FailedNote rows={RECORD.column23.reflux} what="Reflux sweep" />
    </Stack>
  );
}

function PressurePanel(): JSX.Element {
  const pairs = pressurePairs();
  const [v, setV] = useState(10.1325);
  const sel: PressurePair = nearest(pairs, (p) => p.P_bar, v);
  const bal = pairs.filter((p) => p.balance !== null);
  const spec: ChartSpec = {
    title: "Recycle the balance asks for, against the high-pressure column's pressure",
    x: "pressure of the high-pressure column [bar]", y: "recycle D_HP [kmol/h]",
    traces: [
      line("recycle from the network balance", bal.map((p) => p.P_bar), bal.map((p) => p.balance!.D2_kmolh), COL.rig),
      mark("selected pressure", sel.balance ? [sel.P_bar] : [], sel.balance ? [sel.balance.D2_kmolh] : [], COL.good),
    ],
  };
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
    <Stack gap={8}>
      <Text size="sm" fw={600}>(c) Pressure of the high-pressure column: it acts on the network</Text>
      <KnobSlider knob={PRESSURE_KNOB} value={v} onChange={setV} showWhy />
      <Group gap={8} wrap="wrap">
        <Chip filled color="teal">nearest recorded pressure: {f(sel.P_bar, 4)} bar</Chip>
        {sel.shipped && sel.balance && (
          <Chip color="gray">
            keeping the shipped recycle, the pair makes {f(sel.shipped.x_methanol_product, 3)} / {f(sel.shipped.x_acetone_product, 3)};
            at the balance's recycle {f(sel.balance.x_methanol_product, 4)} / {f(sel.balance.x_acetone_product, 4)}
          </Chip>)}
      </Group>
      <ChartBox spec={spec} />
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
      <FailedNote rows={RECORD.column24.pressure} what="Pressure sweep" />
    </Stack>
  );
}

function Card5(): JSX.Element {
  return (
    <Panel n={5} title="Try it: the variables only the network has"
      origin={["engine", "page"]}
      originNote="recorded whole-plant engine runs; the sliders pick the nearest recorded run">
      <SolventPanel />
      <RefluxPanel />
      <PressurePanel />
    </Panel>
  );
}

// ---- card 6: sequencing ---------------------------------------------------------------------------------

const HEURISTICS: readonly { rule: string; says: string; fails: string }[] = [
  { rule: "Hazardous or corrosive first", says: "Take out the component that makes the rest of the train expensive or unsafe.",
    fails: "It can push a difficult split to the front, where the columns are largest." },
  { rule: "Most plentiful first", says: "Remove the bulk of the feed early so later columns are small.",
    fails: "The plentiful component may be the heavy key of the hardest split." },
  { rule: "Difficult split last", says: "Spend the stages where the flow is least.",
    fails: "An azeotrope makes a split impossible whatever its order; the boundary decides." },
  { rule: "Equimolar splits", says: "Divide the feed into two nearly equal parts.",
    fails: "It ignores relative volatility, which sets the reflux." },
];

function Card6(): JSX.Element {
  return (
    <Panel n={6} title="Reference: which split first"
      origin={["reference"]}
      originNote="rules and a textbook; the page runs no study of alternative sequences, so no engine number is printed">
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="heuristics">
          <Table.Thead><Table.Tr><Table.Th>rule</Table.Th><Table.Th>what it says</Table.Th>
            <Table.Th>where it fails</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {HEURISTICS.map((h) => (
              <Table.Tr key={h.rule}><Table.Td>{h.rule}</Table.Td><Table.Td>{h.says}</Table.Td>
                <Table.Td>{h.fails}</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
    </Panel>
  );
}

// ---- card 7: closing the recycle ----------------------------------------------------------------------------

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

function Card7(): JSX.Element {
  const b23 = RECORD.column23.base, b24 = RECORD.column24.base;
  return (
    <Panel n={7} title="Try it: the two tears, as the engine closed them"
      origin={["engine"]} originNote="the outer-loop history the base runs printed">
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
    </Panel>
  );
}

// ---- card 8: as shipped, and by the procedure ----------------------------------------------------------------------

function Card8(): JSX.Element {
  const base = RECORD.column23.base;
  const rec = shippedRecovery();
  const proc = recoveryRows().find((r) => r.R2 === 0.5 && r.N2 === 20 && r.feedStage2 === 5);
  const wrongFeed = recoveryRows().find((r) => r.R2 === 0.5 && r.N2 === 20 && r.feedStage2 === 15);
  const r1 = refluxRows().find((r) => r.R1 === 1.0);
  const nf = feedStageRows().find((r) => r.feedStage === 34);
  const shipped24 = pressurePairs().find((p) => p.P_bar === 10.1325)?.shipped ?? null;
  const p15 = pressurePairs().find((p) => p.P_bar === 15)?.balance ?? null;
  return (
    <Panel n={8} title="Try it: as shipped, and as the procedure would have fixed it"
      origin={["engine", "page"]}
      originNote="engine runs of one changed scalar each, whole plant re-solved; the percentages are this page's">
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-network-table="asShipped">
          <Table.Thead><Table.Tr><Table.Th>change (everything else as shipped)</Table.Th>
            <Table.Th>result as shipped</Table.Th><Table.Th>result after the change</Table.Th>
            <Table.Th>measured consequence</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {proc && (
              <Table.Tr><Table.Td>Recovery column: R = {f(proc.R2, 2)} (about {f(proc.R2! / shortcutRows()[0]!.R_min!, 2)} R_min), feed stage {proc.feedStage2}</Table.Td>
                <Table.Td>Q_reb {f(rec.Qreb_recovery_kW, 1)} kW; plant x_D {f(rec.xD_ethanol, 5)}</Table.Td>
                <Table.Td>Q_reb {f(proc.Qreb_recovery_kW, 1)} kW; plant x_D {f(proc.xD_ethanol, 5)}</Table.Td>
                <Table.Td>recovery reboiler {signed(percentChange(rec.Qreb_recovery_kW!, proc.Qreb_recovery_kW!))} %</Table.Td></Table.Tr>)}
            {wrongFeed && didConverge(wrongFeed) && (
              <Table.Tr><Table.Td>The same recovery column with its feed on stage {wrongFeed.feedStage2}</Table.Td>
                <Table.Td>plant x_D {f(rec.xD_ethanol, 5)}</Table.Td>
                <Table.Td>plant x_D {f(wrongFeed.xD_ethanol, 5)}; water in the recycle {e(wrongFeed.water_in_recycle, 2)}</Table.Td>
                <Table.Td>the recovery column&apos;s feed stage costs the plant its purity</Table.Td></Table.Tr>)}
            {r1 && (
              <Table.Tr><Table.Td>Extractive column: R = {f(r1.R1, 1)} instead of {f(base.R1, 1)}</Table.Td>
                <Table.Td>x_D {f(base.xD_ethanol, 5)}; Q_reb {f(base.Qreb_extractive_kW, 0)} kW</Table.Td>
                <Table.Td>x_D {f(r1.xD_ethanol, 5)}; Q_reb {f(r1.Qreb_extractive_kW, 0)} kW</Table.Td>
                <Table.Td>reboiler {signed(percentChange(base.Qreb_extractive_kW!, r1.Qreb_extractive_kW!))} %</Table.Td></Table.Tr>)}
            {nf && (
              <Table.Tr><Table.Td>Extractive column: mixture feed on stage {nf.feedStage} instead of {base.feedStage}</Table.Td>
                <Table.Td>x_D {f(base.xD_ethanol, 5)}</Table.Td><Table.Td>x_D {f(nf.xD_ethanol, 5)}</Table.Td>
                <Table.Td>a lower feed stage helps the product</Table.Td></Table.Tr>)}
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
        the pressure-swing design is a published optimum scaled to 100 kmol/h, so the procedure does not
        beat it, and the pressure row is the page&apos;s addition. The changed column is better, not optimal.
      </Text>
    </Panel>
  );
}

// ---- the tool -------------------------------------------------------------------------------------------------------

export function ColumnNetworkTool(): JSX.Element {
  const b24 = RECORD.column24.base;
  const lever = leverOfRow(shippedRowOf());
  const lead = (
    <>
      The question: given the product specifications of a plant with several columns and a recycle,
      how do I fix each column&apos;s separation, reflux, stages and feed stage, and close the recycles?
      The one idea: design from the products inwards. The network balance gives every column its job,
      the shortcut and the rigorous curve give it its size, and a recycle is a variable you choose or
      close. The first number: the lever rule on the pressure-swing pair&apos;s printed compositions
      gives a recycle of {f(lever, 2)} kmol/h, and the case declares {f(b24.D2_kmolh, 2)} kmol/h.
    </>
  );
  const doc: LessonDoc = {
    title: "A network of columns",
    lead,
    question: "From the plant's products inwards: what the network balance fixes, what each column can "
      + "make, how to size it, where to feed it, the variables only the network has, the order of the "
      + "splits, and how the recycle is closed. Two shipped plants carry the numbers.",
    steps: COLUMN_NETWORK_STEPS, quiz: COLUMN_NETWORK_QUIZ, limits: COLUMN_NETWORK_LIMITS,
    sections: {
      question: [{ kind: "step", n: 1 }, { kind: "bench", node: <Card1 /> }],
      try: [{ kind: "step", n: 2 }, { kind: "bench", node: <Card2 /> },
        { kind: "step", n: 3 }, { kind: "bench", node: <Card3 /> },
        { kind: "step", n: 4 }, { kind: "bench", node: <Card4 /> }],
      see: [{ kind: "step", n: 5 }, { kind: "bench", node: <Card5 /> },
        { kind: "step", n: 6 }, { kind: "bench", node: <Card6 /> }],
      why: [{ kind: "step", n: 7 }, { kind: "bench", node: <Card7 /> },
        { kind: "step", n: 8 }, { kind: "bench", node: <Card8 /> }],
    },
  };
  return <LessonDocument tool="column-network" doc={doc} />;
}

function shippedRowOf(): C24Row {
  return RECORD.column24.pressure.find((r) => r.P_bar === 10.1325 && r.mode === "shipped")!;
}
