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
  FeedStageTool (EduTools): "Where to feed" -- the feed stage of a column with
  a fixed number of stages and a fixed specification.

  THE TASK, in one sentence: my column has N stages and must meet two purities;
  on which stage do I put the feed, and what does the wrong stage cost me in
  steam?  The page answers in four cards, in that order.

  WHERE EVERY NUMBER COMES FROM.  The rigorous column is solved by the engine
  (`choupoSolve`, `model simultaneous`), a designSpec per feed stage holding
  both key purities, and the answers are a RECORDED RUN: the table the page
  reads is `gui/src/case/feedStageRecorded.json`, written by
  `bin/curate/c560_feed_stage_table.py`.  A designSpec is about twenty MESH
  solves, so a live sweep would cost minutes per knob turn.  What the page
  computes itself is arithmetic it says so about (percentages above the least
  duty, the position of the minimum, the pinched block of a profile, Kirkbride's
  fraction carried onto the column); `case/feedStage.ts` holds it and contains
  no physics.  The stage slider walks the RECORD; it runs nothing.

  Theory: \label{ch:feed-stage} in docs/theoryGuide.tex.
\*---------------------------------------------------------------------------*/

import { Suspense, lazy, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { OriginMark, type OriginKind } from "./origin.js";
import { LessonDocument, type LessonDoc } from "./lessonDocument.js";
import {
  FEED_STAGE_LIMITS, FEED_STAGE_QUIZ, FEED_STAGE_STEPS,
} from "./feedStageLesson.js";
import {
  PINCH_TOL, SWEEP_IDS, costOfStagesOff, excessPercent, feedCurve, kirkbrideCost,
  kirkbrideFraction, kirkbrideStage, normalisedCurve, optimum, optimumFraction, pointAt,
  readProfile, sweepRecord, type SweepId,
} from "../../case/feedStage.js";
import { systemRecord as designRecord } from "../../case/columnDesign.js";

// ---- the knob ---------------------------------------------------------------------

const FEED_KNOB: PanelKnob = {
  id: "feedStage",
  label: "Feed stage, counted from the top",
  unit: "stage",
  min: 2, max: 29, step: 1,
  why: "Walks the recorded sweep: every stage is a column the engine solved at the "
    + "same specification, so the marker moves along the U and the chips print "
    + "that column's reflux and duty. The slider runs nothing.",
};

/** The knob for a sweep: the same declaration, ended at the last interior stage of its column. */
const feedKnob = (N: number): PanelKnob => ({ ...FEED_KNOB, max: N - 1 });

const PROFILE_SWEEP: SweepId = "A";

// ---- small layout helpers -----------------------------------------------------------

const GRID = "var(--mantine-color-default-border)";

function Panel({ n, title, origin, originNote, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  originNote?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="sm" data-feed-stage-card={n}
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

const f = (v: number, d = 3): string => v.toFixed(d);
const pct = (v: number): string => `${v.toFixed(1)} %`;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

// ---- the charts (plotly is deferred: it touches `self` at module load) --------------

interface ChartSpec { title: string; x: string; y: string; traces: object[]; shapes?: object[];
  annotations?: object[]; xRange?: [number, number]; yRange?: [number, number] }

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
            ...(spec.xRange ? { range: spec.xRange } : {}) },
          yaxis: { ...darkLayout.yaxis, title: { text: spec.y },
            ...(spec.yRange ? { range: spec.yRange } : {}) },
          legend: { ...darkLayout.legend, orientation: "h" as const, x: 0, y: -0.28,
            xanchor: "left" as const },
          shapes: spec.shapes ?? [], annotations: spec.annotations ?? [],
        }}
        config={PLOT_CONFIG}
        style={{ width: "100%", height: "100%" }}
        useResizeHandler
      />
    );
  }
  return { default: ChartInner };
});

const COL = {
  rig: "#26c6da", fug: "#ffb74d", warm: "#ff8a65", good: "#a5d6a7", grey: "#9e9e9e",
  series: ["#26c6da", "#ffb74d", "#ce93d8", "#a5d6a7"],
};

function ChartBox({ spec }: { spec: ChartSpec }): JSX.Element {
  return (
    <Box style={{ height: 380, minWidth: 0 }} data-feed-stage-chart="">
      <Suspense fallback={<Group gap={8} p="md"><Loader size="sm" />
        <Text size="sm" c="dimmed">loading the plot…</Text></Group>}>
        <Chart spec={spec} />
      </Suspense>
    </Box>
  );
}

// ---- builders of each card's chart (no physics: they lay recorded numbers out) --------

function uSpec(id: SweepId, nf: number | null, kirk: boolean): ChartSpec {
  const pts = feedCurve(id);
  const opt = optimum(id);
  const traces: object[] = [
    { type: "scatter", mode: "lines+markers", name: "rigorous column on specification, one designSpec per feed stage",
      x: pts.map((p) => p.NF), y: pts.map((p) => p.Qreb_kW),
      line: { color: COL.rig, width: 2.5 }, marker: { color: COL.rig, size: 7 },
      customdata: pts.map((p) => [p.R, excessPercent(id, p)]),
      hovertemplate: "N_F = %{x}<br>Q_reb = %{y:.1f} kW<br>R = %{customdata[0]:.4f}<br>+%{customdata[1]:.1f} %<extra></extra>" },
    { type: "scatter", mode: "markers", name: "least duty of the sweep", x: [opt.NF], y: [opt.Qreb_kW],
      marker: { size: 15, symbol: "star", color: COL.good } },
  ];
  const sel = nf === null ? null : pointAt(id, nf);
  if (sel) traces.push({ type: "scatter", mode: "markers", name: "stage chosen on the slider",
    x: [sel.NF], y: [sel.Qreb_kW], marker: { size: 14, color: COL.warm, symbol: "diamond" } });
  const shapes: object[] = [];
  const annotations: object[] = [];
  const ks = kirk ? kirkbrideStage(id) : null;
  const top = Math.min(Math.max(...pts.map((p) => p.Qreb_kW)), 3 * opt.Qreb_kW);
  if (ks !== null) {
    shapes.push({ type: "line", x0: ks, x1: ks, y0: 0, y1: top, line: { color: COL.fug, width: 2, dash: "dash" } });
    annotations.push({ x: ks, y: top, text: "Kirkbride", showarrow: false, yanchor: "bottom", font: { color: COL.fug } });
  }
  return { title: `Reboiler duty against feed stage: ${sweepRecord(id).label}`,
    x: "feed stage N_F (from the top)", y: "reboiler duty [kW]", traces, shapes, annotations,
    xRange: [1, sweepRecord(id).N], yRange: [0, top * 1.05] };
}

function profileSpec(nf: number): ChartSpec {
  const pts = feedCurve(PROFILE_SWEEP);
  const rec = sweepRecord(PROFILE_SWEEP);
  const opt = optimum(PROFILE_SWEEP);
  const sel = pts.find((p) => p.NF === nf)!;
  const st = (p: { xLK_profile?: number[] }): number[] => (p.xLK_profile ?? []).map((_, i) => i + 1);
  const traces: object[] = [
    { type: "scatter", mode: "lines+markers", name: `feed on stage ${opt.NF} (least duty)`,
      x: st(opt), y: opt.xLK_profile, line: { color: COL.good, width: 2 }, marker: { size: 5, color: COL.good } },
    { type: "scatter", mode: "lines+markers", name: `feed on stage ${nf} (slider)`,
      x: st(sel), y: sel.xLK_profile, line: { color: COL.rig, width: 2.5 }, marker: { size: 6, color: COL.rig } },
    { type: "scatter", mode: "markers", name: "the slider's feed stage",
      x: [nf], y: [sel.xLK_profile![nf - 1]], marker: { size: 14, symbol: "diamond", color: COL.warm } },
  ];
  const n = rec.N;
  const shapes: object[] = [
    { type: "line", x0: 1, x1: n, y0: rec.feedLK, y1: rec.feedLK, line: { color: COL.grey, width: 1.5, dash: "dot" } },
  ];
  return { title: `Liquid ${rec.lightKey} on every stage (${rec.label})`,
    x: "stage (1 = top)", y: `liquid ${rec.lightKey} mole fraction`, traces, shapes,
    annotations: [{ x: n, y: rec.feedLK, text: "feed z", showarrow: false, yanchor: "bottom", xanchor: "right" }],
    xRange: [1, n] };
}

function normalisedSpec(): ChartSpec {
  const traces: object[] = SWEEP_IDS.map((id, i) => {
    const c = normalisedCurve(id);
    return { type: "scatter", mode: "lines+markers", name: sweepRecord(id).label,
      x: c.map((p) => p.frac), y: c.map((p) => p.q),
      line: { color: COL.series[i], width: 2 }, marker: { size: 5, color: COL.series[i] } };
  });
  const tops = SWEEP_IDS.flatMap((id) => normalisedCurve(id).map((p) => p.q));
  const stars: object = { type: "scatter", mode: "markers", name: "each sweep's optimum",
    x: SWEEP_IDS.map((id) => optimumFraction(id)), y: SWEEP_IDS.map(() => 1),
    marker: { size: 14, symbol: "star", color: COL.good } };
  return { title: "The four U curves, normalised", x: "feed stage over stage count, N_F / N",
    y: "duty over the least duty of the sweep", traces: [...traces, stars],
    xRange: [0, 1], yRange: [0.95, Math.min(Math.max(...tops), 4)] };
}

// ---- the tool -------------------------------------------------------------------------

export function FeedStageTool(): JSX.Element {
  const [sweep, setSweep] = useState<SweepId>("A");
  const [nfAsked, setNfAsked] = useState(() => optimum("A").NF + 5);

  const rec = sweepRecord(sweep);
  const pts = useMemo(() => feedCurve(sweep), [sweep]);
  const opt = optimum(sweep);
  const nf = clamp(Math.round(nfAsked), pts[0]!.NF, pts[pts.length - 1]!.NF);
  const sel = pointAt(sweep, nf) ?? opt;

  const recA = sweepRecord(PROFILE_SWEEP);
  const nfA = clamp(nf, 2, recA.N - 1);
  const profSel = pointAt(PROFILE_SWEEP, nfA)!;
  const read = readProfile(profSel.xLK_profile!, nfA, recA.feedLK);
  const optA = optimum(PROFILE_SWEEP);
  const readOpt = readProfile(optA.xLK_profile!, optA.NF, recA.feedLK);

  const kStage = kirkbrideStage(sweep);
  const kCost = kirkbrideCost(sweep);
  const designFraction = designRecord("ew").feedFraction;
  const designStage = Math.round(designFraction * sweepRecord("D").N);
  const designCost = (() => {
    const p = pointAt("D", designStage);
    return p ? excessPercent("D", p) : null;
  })();

  const setSweepTo = (v: SweepId): void => {
    setSweep(v);
    setNfAsked(optimum(v).NF + 5);
  };

  const card1 = (
    <Panel n={1} title="Try it: the reboiler duty against the feed stage"
      origin={["engine", "page"]}
      originNote="a RECORDED run of the engine's rigorous simultaneous column, one designSpec per feed stage; the percentages are this page's arithmetic">
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        <Stack gap={8}><KnobSlider knob={feedKnob(rec.N)} value={nf} onChange={setNfAsked} showWhy /></Stack>
        <Stack gap={8}>
          <Group gap={8} wrap="wrap">
            <Chip filled color="teal">
              specification, held at every point: x_D = {f(rec.spec.xD, 2)} ({rec.lightKey}), the heavy
              key at {f(rec.spec.xB, 2)} in the bottoms
            </Chip>
            <Chip>feed on stage {nf}: R = {f(sel.R, 4)}, Q_reb = {f(sel.Qreb_kW, 1)} kW</Chip>
            <Chip color={excessPercent(sweep, sel) < 2 ? "teal" : "orange"}>
              {pct(excessPercent(sweep, sel))} above the least duty
            </Chip>
            <Chip color="gray">least duty on stage {opt.NF} (R = {f(opt.R, 4)}, {f(opt.Qreb_kW, 1)} kW)</Chip>
          </Group>
        </Stack>
      </Box>
      <ChartBox spec={uSpec(sweep, nf, false)} />
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-feed-stage-table="curve">
          <Table.Thead><Table.Tr>
            <Table.Th>feed stage</Table.Th><Table.Th>R</Table.Th><Table.Th>D [kmol/h]</Table.Th>
            <Table.Th>x_D reached</Table.Th><Table.Th>x_B reached</Table.Th>
            <Table.Th>Q_reb [kW]</Table.Th><Table.Th>above the least duty</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {pts.map((p) => (
              <Table.Tr key={p.NF} fw={p.NF === opt.NF ? 700 : undefined}>
                <Table.Td>{p.NF}</Table.Td><Table.Td>{f(p.R, 4)}</Table.Td>
                <Table.Td>{f(p.D_kmolh, 2)}</Table.Td><Table.Td>{f(p.xD, 4)}</Table.Td>
                <Table.Td>{f(p.xB, 4)}</Table.Td><Table.Td>{f(p.Qreb_kW, 1)}</Table.Td>
                <Table.Td>{pct(excessPercent(sweep, p))}</Table.Td>
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        Recorded run: <code>bin/curate/c560_feed_stage_table.py</code> edits <code>nStages</code>,{" "}
        <code>feedStage</code> and the two targets in copies of{" "}
        <code>tutorials/steady/distillation/column21_design_curve_ethanol_water</code> and runs{" "}
        <code>choupoSolve</code> on each; that case reproduces any row. Only the stages the engine
        converged on are listed.
      </Text>
    </Panel>
  );

  const card2 = (
    <Panel n={2} title="Try it: the liquid the feed meets, stage by stage"
      origin={["engine", "page"]}
      originNote="the engine's own stage profile of each recorded column; the gap and the pinched block are this page's reading of it">
      <Group gap={8} wrap="wrap">
        <Chip color="gray">profiles recorded for: {recA.label}</Chip>
        <Chip filled color="teal">
          feed stage {nfA}: the liquid there holds {f(read.xFeedStage, 3)} {recA.lightKey}, the feed {f(recA.feedLK, 3)}
        </Chip>
        <Chip color={read.pinchedStages > 2 ? "orange" : "teal"}>
          {read.pinchedStages > 1
            ? `a pinched block of ${read.pinchedStages} stages ${read.side} the feed stage, changing by ${f(read.span, 3)} in all`
            : "no pinched block touches the feed stage"}
        </Chip>
        <Chip color="gray">
          at the least duty (stage {optA.NF}): the liquid holds {f(readOpt.xFeedStage, 3)}, block of {readOpt.pinchedStages}
        </Chip>
      </Group>
      {sweep !== PROFILE_SWEEP && (
        <Text size="xs" c="dimmed">
          The stage profiles were recorded for the first sweep only, so this card shows that sweep, at the
          slider&apos;s stage where it exists.
        </Text>
      )}
      <ChartBox spec={profileSpec(nfA)} />
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-feed-stage-table="profile">
          <Table.Thead><Table.Tr>
            <Table.Th>feed stage</Table.Th><Table.Th>liquid {recA.lightKey} on the feed stage</Table.Th>
            <Table.Th>gap to the feed</Table.Th><Table.Th>pinched stages</Table.Th>
            <Table.Th>side</Table.Th><Table.Th>change across the block</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {feedCurve(PROFILE_SWEEP).map((p) => {
              const r = readProfile(p.xLK_profile!, p.NF, recA.feedLK);
              return (
                <Table.Tr key={p.NF} fw={p.NF === optA.NF ? 700 : undefined}>
                  <Table.Td>{p.NF}</Table.Td><Table.Td>{f(r.xFeedStage, 3)}</Table.Td>
                  <Table.Td>{f(r.gap, 3)}</Table.Td><Table.Td>{r.pinchedStages}</Table.Td>
                  <Table.Td>{r.side}</Table.Td><Table.Td>{f(r.span, 3)}</Table.Td>
                </Table.Tr>);
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        A pinched block is the page&apos;s definition: the run of stages next to the feed stage over which
        the liquid composition changes by less than {f(PINCH_TOL, 3)} from one stage to the next. It is a
        reading of the profile, not a quantity the engine publishes.
      </Text>
    </Panel>
  );

  const card3 = (
    <Panel n={3} title="Try it: Kirkbride's estimate against the rigorous optimum"
      origin={["engine", "page", "reference"]}
      originNote="the engine's shortcut column run at the rigorous optimum's reflux, and the engine's rigorous sweep; Kirkbride's equation is from the literature, the carrying of its fraction onto N stages is this page's">
      <Group gap={8} wrap="wrap">
        <Chip filled color="teal">
          {rec.label}: optimum on stage {opt.NF}; Kirkbride puts the feed on stage {kStage ?? "n/a"}
        </Chip>
        {kCost !== null && (
          <Chip color={kCost < 2 ? "teal" : "red"}>
            feeding on Kirkbride&apos;s stage costs {pct(kCost)} more duty than the optimum
          </Chip>)}
      </Group>
      <ChartBox spec={uSpec(sweep, null, true)} />
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-feed-stage-table="kirkbride">
          <Table.Thead><Table.Tr>
            <Table.Th>sweep</Table.Th><Table.Th>N</Table.Th><Table.Th>rigorous optimum, stage</Table.Th>
            <Table.Th>Gilliland N at that reflux</Table.Th><Table.Th>Kirkbride feed / N</Table.Th>
            <Table.Th>Kirkbride stage on the N-stage column</Table.Th>
            <Table.Th>duty of feeding there, above the optimum</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {SWEEP_IDS.map((id) => {
              const r = sweepRecord(id);
              const fr = kirkbrideFraction(id);
              const c = kirkbrideCost(id);
              return (
                <Table.Tr key={id}>
                  <Table.Td>{r.label}</Table.Td><Table.Td>{r.N}</Table.Td>
                  <Table.Td>{optimum(id).NF}</Table.Td>
                  <Table.Td>{f(r.kirkbride.N_gilliland, 2)}</Table.Td>
                  <Table.Td>{r.kirkbride.feed_stage === null ? "n/a"
                    : `${f(r.kirkbride.feed_stage, 2)} / ${f(r.kirkbride.N_gilliland, 2)} = ${f(fr!, 3)}`}</Table.Td>
                  <Table.Td fw={700}>{kirkbrideStage(id) ?? "n/a"}</Table.Td>
                  <Table.Td fw={700}>{c === null ? "n/a" : pct(c)}</Table.Td>
                </Table.Tr>);
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        The shortcut column is the engine&apos;s <code>shortcutColumn</code> (Fenske, Underwood,
        Gilliland, Kirkbride) on the same feed and products, at the reflux of the rigorous optimum of each
        sweep. Its Kirkbride stage is counted from the top of a column of the Gilliland stage count; the
        page keeps the fraction and applies it to the column of N stages.
      </Text>
    </Panel>
  );

  const card4 = (
    <Panel n={4} title="Try it: the optimum moves"
      origin={["engine", "page"]}
      originNote="four recorded sweeps of the engine's rigorous column, normalised by this page">
      <ChartBox spec={normalisedSpec()} />
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-feed-stage-table="moves">
          <Table.Thead><Table.Tr>
            <Table.Th>sweep</Table.Th><Table.Th>optimum, N_F / N</Table.Th>
            {[-5, -2, -1, 1, 2, 5].map((k) => (
              <Table.Th key={k}>{k > 0 ? `${k} below` : `${-k} above`} the optimum</Table.Th>))}
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {SWEEP_IDS.map((id) => (
              <Table.Tr key={id}>
                <Table.Td>{sweepRecord(id).label}</Table.Td>
                <Table.Td>{optimum(id).NF} / {sweepRecord(id).N} = {f(optimumFraction(id), 3)}</Table.Td>
                {[-5, -2, -1, 1, 2, 5].map((k) => {
                  const c = costOfStagesOff(id, k);
                  return <Table.Td key={k}>{c === null ? "n/a" : pct(c)}</Table.Td>;
                })}
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Group gap={8} wrap="wrap">
        {designCost !== null && (
          <Chip color="gray">
            the column design page places the feed at {f(designFraction, 2)} of the column: on the
            ethanol / water sweep that is stage {designStage}, {pct(designCost)} above the optimum
          </Chip>)}
      </Group>
      <Alert color="yellow" variant="light" title="What to do in practice">
        <Text size="xs">
          Choose the stage count first, then sweep the feed stage on the rigorous column: a few runs around
          Kirkbride&apos;s stage on a nearly ideal mixture, a full sweep on a non-ideal one. The sweeps above
          are the same procedure, recorded.
        </Text>
      </Alert>
    </Panel>
  );

  const a = sweepRecord("A");
  const lead = (
    <>
      The question: my column has a fixed number of stages and must meet two purities, so on which
      stage does the feed go, and what does the wrong stage cost in steam? The one idea: feed where
      the column&apos;s liquid already has the feed&apos;s composition, and let the engine confirm it
      with a sweep. The first number: on the {a.label} column the least duty is with the feed on stage{" "}
      {optimum("A").NF}; five stages too high costs {pct(costOfStagesOff("A", -5)!)} more steam and five
      too low {pct(costOfStagesOff("A", 5)!)}.
    </>
  );

  const mixture = (
    <Group gap={10} align="center" wrap="wrap">
      <Text size="sm" fw={600}>Recorded sweep</Text>
      <SegmentedControl size="xs" value={sweep} onChange={(v) => setSweepTo(v as SweepId)}
        data={SWEEP_IDS.map((id) => ({ label: sweepRecord(id).label, value: id }))} />
    </Group>
  );

  const doc: LessonDoc = {
    title: "Where to feed",
    lead,
    question: "Four questions in the order a design meets them: what the feed stage does to the "
      + "reflux, why a misplaced feed costs steam, how far Kirkbride's estimate can be trusted, and "
      + "how the best stage moves with the specification and the mixture.",
    steps: FEED_STAGE_STEPS, quiz: FEED_STAGE_QUIZ, limits: FEED_STAGE_LIMITS,
    sections: {
      question: [{ kind: "step", n: 1 }],
      try: [{ kind: "bench", node: card1 }],
      see: [
        { kind: "step", n: 2 }, { kind: "bench", node: card2 },
        { kind: "step", n: 3 }, { kind: "bench", node: card3 },
      ],
      why: [{ kind: "step", n: 4 }, { kind: "bench", node: card4 }],
    },
  };
  return <LessonDocument tool="feed-stage" doc={doc} alerts={mixture} />;
}
