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
  FeedStageTool (EduTools): the chapter "Feed-stage location" -- a handbook
  chapter with a live engine (C535, docs/design/c535-handbook-chapter.md).

  WHAT THE READER DOES, in one sentence: a student who must place the feed of a
  column, or look up why a misplaced feed costs separation, finds the
  McCabe-Thiele diagram of a rigorous column and its controls on the first
  screen and reads the section named by the quantity wanted.

  WHERE EVERY NUMBER COMES FROM.
    * THE LIVE COLUMN (sections 1 to 3).  `choupoSolve` runs in the browser on
      the bundled case `steady/distillation/column02_simultaneous` (benzene /
      toluene, `model simultaneous`), with the stage count, the reflux ratio
      and the feed temperature written from the controls, once per feed stage
      (case/engineSeries.ts).  The stage compositions, the product purities,
      the duty and the boil-up are the engine's.  The operating lines, their
      intersection, the q read from the traffic and the staircase joined
      through the engine's points are the page's arithmetic
      (case/feedStage.ts), and each panel says so.
    * THE RECORDED SWEEPS (sections 4 to 7).  A designSpec per feed stage
      holding both key purities is about twenty column solves, so those
      answers are a RECORDED RUN: `gui/src/case/feedStageRecorded.json`,
      written by `bin/curate/c560_feed_stage_table.py`.  Kirkbride's stage is
      the engine's shortcut column, recorded in the same file.

  Theory: \label{ch:feed-stage} in docs/theoryGuide.tex.
\*---------------------------------------------------------------------------*/

import { Suspense, lazy, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { OriginMark, type EngineRun, type OriginKind } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  FEED_STAGE_LIMITS, FEED_STAGE_OPENING, FEED_STAGE_QUIZ, FEED_STAGE_STEPS,
} from "./feedStageLesson.js";
import {
  FEED_KNOB_DEFAULTS, FEED_RECORDED_CASE, FEED_WITNESS, PINCH_TOL, RECORD, SWEEP_IDS,
  bestOfSweep, costOfStagesOff, excessPercent, feedCurve, intersectionStage, kirkbrideCost,
  kirkbrideFraction, kirkbrideStage, lineResidual, liveFeedStages, liveOverrides,
  normalisedCurve, operatingLines, optimum, optimumFraction, pointAt, readColumnRun,
  readProfile, staircase, sweepRecord, type ColumnRun, type FeedKnobValues, type SweepId,
} from "../../case/feedStage.js";
import { useEngineSeries } from "../../case/engineSeries.js";
import { systemRecord as designRecord } from "../../case/columnDesign.js";

// ---- the knob ---------------------------------------------------------------------

const FEED_KNOB: PanelKnob = {
  id: "feedStage",
  label: "Feed stage, counted from the top",
  unit: "stage",
  min: 2, max: 29, step: 1,
  why: "Selects the column shown among those the engine solved, one per feed stage: at the "
    + "same reflux in the live sweep, at the same purities in the recorded sweeps.",
};

/** The three controls of the live column; each writes one declared scalar of the bundled case. */
const LIVE_KNOBS: readonly PanelKnob[] = [
  { id: "nStages", label: "Equilibrium stages \\(N\\), reboiler included", unit: "stages",
    min: 8, max: 24, step: 1,
    why: "nStages of the column. Every change solves the column again for each feed stage." },
  { id: "refluxRatio", label: "Reflux ratio \\(R = L/D\\)", unit: "",
    min: 1.2, max: 5, step: 0.1,
    why: "refluxRatio of the column; with the distillate rate it fixes the slope of both operating lines." },
  { id: "feedT", label: "Feed temperature \\(T_F\\)", unit: "K",
    min: 320, max: 390, step: 1,
    why: "Temperature of the feed stream at 1 atm. The engine derives the feed quality q from it: "
      + "subcooled liquid below the bubble point, two phases between bubble and dew point, superheated vapour above." },
];

/** The knob for a sweep: the same declaration, ended at the last interior stage of its column. */
const feedKnob = (N: number): PanelKnob => ({ ...FEED_KNOB, max: N - 1 });

const PROFILE_SWEEP: SweepId = "A";

// ---- small layout helpers -----------------------------------------------------------

const GRID = "var(--mantine-color-default-border)";

/** A panel of the chapter: the figure (no number) or a worked example, headed "Example n",
 *  standing in the text where its quantity is defined.  Its origin mark is at its head. */
function Panel({ n, title, origin, originNote, run, arithmetic, set, children }: {
  n?: number; title: string; origin: OriginKind | readonly OriginKind[];
  originNote?: string; run?: EngineRun; arithmetic?: string; set?: readonly string[];
  children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="sm" {...(n === undefined ? { "data-feed-stage-figure": "" } : { "data-feed-stage-card": n, "data-example": n })}
      style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Title order={5} mb={4}>{n === undefined ? title : `Example ${n}. ${title}`}</Title>
      <Box mb={8}>
        <OriginMark of={origin} note={originNote} run={run} arithmetic={arithmetic} set={set} />
      </Box>
      <Stack gap={10}>{children}</Stack>
    </Box>
  );
}

/** The recorded sweeps as an engine run: the case they were made from and the tree that ran it. */
const RECORDED_RUN: EngineRun = {
  mode: "recorded", case: FEED_RECORDED_CASE, commit: RECORD.engine.treeCommit ?? "unrecorded",
};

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

function ChartBox({ spec, height = 380 }: { spec: ChartSpec; height?: number }): JSX.Element {
  return (
    <Box style={{ height, minWidth: 0 }} data-feed-stage-chart="">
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

// ---- the live column's two charts (they lay the engine's numbers and the page's lines out) ----

/** The McCabe-Thiele diagram of one engine run: its stage compositions, the staircase through
 *  them, and the page's two operating lines and q-line. */
function xySpec(c: ColumnRun): ChartSpec {
  const { rect, strip, cross } = operatingLines(c);
  const st = staircase(c);
  const at = (l: { m: number; b: number }, x: number): number => l.m * x + l.b;
  const traces: object[] = [
    { type: "scatter", mode: "lines", name: "y = x", x: [0, 1], y: [0, 1],
      line: { color: COL.grey, width: 1 }, hoverinfo: "skip" },
    { type: "scatter", mode: "lines+markers", name: "engine: liquid and vapour leaving each stage (equilibrium)",
      x: c.x, y: c.y, line: { color: COL.rig, width: 1.5, shape: "spline" }, marker: { color: COL.rig, size: 7 },
      customdata: c.x.map((_, j) => j + 1),
      hovertemplate: "stage %{customdata}<br>x = %{x:.4f}<br>y = %{y:.4f}<extra></extra>" },
    { type: "scatter", mode: "lines", name: "staircase through the engine's stages", x: st.x, y: st.y,
      line: { color: COL.series[2], width: 1.5 }, hoverinfo: "skip" },
    { type: "scatter", mode: "lines", name: "rectifying line (page, on the engine's R and x_D)",
      x: [c.xB, c.xD], y: [at(rect, c.xB), c.xD], line: { color: COL.fug, width: 1.5, dash: "dash" } },
    { type: "scatter", mode: "lines", name: "stripping line (page, on the engine's flows and x_B)",
      x: [c.xB, c.xD], y: [c.xB, at(strip, c.xD)], line: { color: COL.good, width: 1.5, dash: "dash" } },
    { type: "scatter", mode: "lines+markers", name: "q-line, from (z, z) to the intersection",
      x: [c.z, cross.x], y: [c.z, cross.y], line: { color: COL.warm, width: 2 },
      marker: { color: COL.warm, size: 8, symbol: "x" } },
    { type: "scatter", mode: "markers", name: `feed stage ${c.NF}`,
      x: [c.x[c.NF - 1]], y: [c.y[c.NF - 1]], marker: { size: 14, symbol: "diamond", color: COL.warm } },
  ];
  return { title: `Stages of the column with the feed on stage ${c.NF}, light key ${c.lightKey}, 1 atm`,
    x: `liquid mole fraction of ${c.lightKey}, x`, y: `vapour mole fraction of ${c.lightKey}, y`,
    traces, xRange: [0, 1], yRange: [0, 1] };
}

/** Product purities of the live sweep against the feed stage, at the reflux of the controls. */
function sweepSpec(runs: readonly ColumnRun[], nf: number, ruleStage: number | null): ChartSpec {
  const best = bestOfSweep(runs);
  const sel = runs.find((r) => r.NF === nf);
  const traces: object[] = [
    { type: "scatter", mode: "lines+markers", name: "distillate, light key x_D",
      x: runs.map((r) => r.NF), y: runs.map((r) => r.xD), line: { color: COL.rig, width: 2.5 },
      marker: { color: COL.rig, size: 7 } },
    { type: "scatter", mode: "lines+markers", name: "bottoms, heavy key",
      x: runs.map((r) => r.NF), y: runs.map((r) => r.xB_HK), line: { color: COL.series[2], width: 1.5, dash: "dot" },
      marker: { color: COL.series[2], size: 5 } },
  ];
  if (best) traces.push({ type: "scatter", mode: "markers", name: "purest distillate of the sweep",
    x: [best.NF], y: [best.xD], marker: { size: 15, symbol: "star", color: COL.good } });
  if (sel) traces.push({ type: "scatter", mode: "markers", name: "feed stage of the slider",
    x: [sel.NF], y: [sel.xD], marker: { size: 14, symbol: "diamond", color: COL.warm } });
  const lo = runs.length > 0 ? Math.min(...runs.map((r) => Math.min(r.xD, r.xB_HK))) : 0;
  const shapes: object[] = [];
  const annotations: object[] = [];
  if (ruleStage !== null) {
    shapes.push({ type: "line", x0: ruleStage, x1: ruleStage, y0: lo, y1: 1, line: { color: COL.fug, width: 2, dash: "dash" } });
    annotations.push({ x: ruleStage, y: 1, text: "intersection rule", showarrow: false, yanchor: "bottom", font: { color: COL.fug } });
  }
  return { title: "Product purity against feed stage, at fixed reflux and distillate rate",
    x: "feed stage N_F (from the top)", y: "mole fraction in the product", traces, shapes, annotations };
}

const bench = (node: ReactNode): Piece => ({ kind: "bench", node });

// ---- the tool -------------------------------------------------------------------------

export function FeedStageTool(): JSX.Element {
  const [sweep, setSweep] = useState<SweepId>("A");
  const [nfAsked, setNfAsked] = useState(() => optimum("A").NF + 5);

  // ---- the live column: one engine run per feed stage, for the three controls ----
  const [knobs, setKnobs] = useState<FeedKnobValues>(FEED_KNOB_DEFAULTS);
  const [nfLiveAsked, setNfLiveAsked] = useState(8);
  const liveStages = useMemo(() => liveFeedStages(knobs.nStages), [knobs.nStages]);
  const liveKey = JSON.stringify(knobs);
  const livePoints = useMemo(
    () => liveStages.map((s) => ({ label: `N_F = ${s}`, overrides: liveOverrides(knobs, s) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [liveKey]);
  const series = useEngineSeries(FEED_WITNESS, livePoints, liveKey, "choupoSolve");
  const liveRuns = useMemo(
    () => series.results.map((r) => readColumnRun(r)).filter((r): r is ColumnRun => r !== null),
    [series.results]);
  const nfLive = clamp(Math.round(nfLiveAsked), 2, knobs.nStages - 1);
  const live = liveRuns.find((r) => r.NF === nfLive) ?? null;
  const liveBest = series.busy ? null : bestOfSweep(liveRuns);
  const liveLines = live ? operatingLines(live) : null;
  // The intersection rule is read on the column whose feed is where the rule puts it: the
  // run of the sweep whose own feed stage is the stage its own profile and lines name.
  const ruleRun = liveRuns.find((r) => intersectionStage(r.x, operatingLines(r).cross.x) === r.NF) ?? null;
  const ruleStage = ruleRun?.NF ?? null;
  const liveRun: EngineRun = {
    mode: "live", case: FEED_WITNESS, busy: series.busy, runKey: `${liveKey}:${series.done}`,
    responds: ["stages", "reflux ratio", "feed temperature", "feed stage"],
  };
  const LIVE_SET = [`N = ${knobs.nStages}`, `R = ${knobs.refluxRatio}`, `T_F = ${knobs.feedT} K`, `N_F = ${nfLive}`];
  const waiting = (
    <Text size="sm" c="dimmed" data-feed-stage-waiting="">
      {series.failures.length > 0 && !series.busy
        ? `The engine did not solve this column: ${series.failures[0]!.message}`
        : "The values appear here when the engine has solved the column."}
    </Text>
  );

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

  const mixture = (
    <Group gap={10} align="center" wrap="wrap">
      <Text size="sm" fw={600}>Recorded sweep</Text>
      <SegmentedControl size="xs" value={sweep} onChange={(v) => setSweepTo(v as SweepId)}
        data={SWEEP_IDS.map((id) => ({ label: sweepRecord(id).label, value: id }))} />
    </Group>
  );

  const card1 = (
    <Panel n={4} title="Reboiler duty against feed stage at fixed purities"
      origin={["engine", "page"]} run={RECORDED_RUN}
      arithmetic="per cent above the least duty = 100 × (Q_reb ÷ least Q_reb of the sweep − 1)"
      originNote="a recorded run of the engine's rigorous simultaneous column, one designSpec per feed stage; the percentages are the page's arithmetic">
      {mixture}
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
    <Panel n={5} title="Liquid composition on the feed stage"
      origin={["engine", "page"]} run={RECORDED_RUN}
      arithmetic="gap = |x on the feed stage − z|; pinched block = the run of stages next to the feed stage whose liquid changes by less than the tolerance from one stage to the next"
      originNote="the engine's stage profile of each recorded column; the gap and the pinched block are the page's reading of it">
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
          Stage profiles are recorded for the first sweep, so this example shows that sweep, at the
          stage of the slider where it exists.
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
        the liquid composition changes by less than {f(PINCH_TOL, 3)} from one stage to the next. It is the
        page&apos;s reading of the profile the engine publishes.
      </Text>
    </Panel>
  );

  const card3 = (
    <Panel n={6} title="Kirkbride's stage against the rigorous optimum"
      origin={["engine", "page", "reference"]} run={RECORDED_RUN}
      arithmetic="Kirkbride stage on the N-stage column = round(N × feed stage of the shortcut ÷ its Gilliland stage count)"
      originNote="the engine's shortcut column run at the reflux of the rigorous optimum, and the engine's rigorous sweep; Kirkbride's equation is from the literature, the carrying of its fraction onto N stages is the page's">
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
    <Panel n={7} title="Position of the optimum in four sweeps"
      origin={["engine", "page"]} run={RECORDED_RUN}
      arithmetic="abscissa = N_F ÷ N; ordinate = Q_reb ÷ least Q_reb of the sweep"
      originNote="four recorded sweeps of the engine's rigorous column, normalised by the page">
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
      <Alert color="gray" variant="light" title="Design procedure">
        <Text size="xs">
          The stage count is chosen first; the feed stage is then swept on the rigorous column, a few runs
          around Kirkbride&apos;s stage for a nearly ideal mixture and the full range for a non-ideal one.
          The four sweeps of this example are that procedure, recorded.
        </Text>
      </Alert>
    </Panel>
  );

  // ---- the figure: the live column on the McCabe-Thiele diagram, and its sweep ----
  const setKnob = (id: string, v: number): void => setKnobs((k) => ({ ...k, [id]: v }));
  const figure = (
    <Panel title="Rigorous column on the McCabe-Thiele diagram, and the sweep of its feed stage"
      origin={["engine", "page", "assumption"]} run={liveRun} set={LIVE_SET}
      arithmetic="rectifying line y = R/(R+1) x + x_D/(R+1); stripping line y = (L'/V') x − (B/V') x_B with L' = R D + q F, V' = L' − B; q = (V' + B − R D)/F; F = D + B; z = (D x_D + B x_B)/F"
      originNote="stage compositions, purities and flows: the engine's simultaneous column, solved once per feed stage; operating lines, q-line and staircase: the page's, on the engine's values">
      <Box style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        {live ? <ChartBox spec={xySpec(live)} height={360} />
          : <Box style={{ height: 360 }} data-feed-stage-chart="">{waiting}</Box>}
        {liveRuns.length > 0 ? <ChartBox spec={sweepSpec(liveRuns, nfLive, ruleStage)} height={360} />
          : <Box style={{ height: 360 }} data-feed-stage-chart="" />}
      </Box>
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))" }}>
        <KnobSlider knob={feedKnob(knobs.nStages)} value={nfLive} onChange={setNfLiveAsked} />
        {LIVE_KNOBS.map((k) => (
          <KnobSlider key={k.id} knob={k} value={knobs[k.id as keyof FeedKnobValues]}
            onChange={(v) => setKnob(k.id, v)} showWhy />))}
      </Box>
      <Group gap={8} wrap="wrap" data-feed-stage-live="">
        <Chip color="gray">
          benzene / toluene, 1 atm, D = {live ? f(live.D, 1) : "…"} kmol/h of F = {live ? f(live.F, 1) : "…"} kmol/h
        </Chip>
        {live && (
          <Chip filled color="teal">
            feed on stage {live.NF}: x_D = {f(live.xD, 4)}, heavy key in the bottoms {f(live.xB_HK, 4)},
            Q_reb = {f(live.Qreb_kW, 1)} kW
          </Chip>)}
        {live && <Chip>q = {f(live.q, 3)}</Chip>}
        {liveBest && (
          <Chip color="gray">purest distillate of the sweep: stage {liveBest.NF}, x_D = {f(liveBest.xD, 4)}</Chip>)}
        {series.busy && <Chip color="yellow">solving: {series.done} of {liveStages.length} feed stages</Chip>}
        {series.failures.length > 0 && !series.busy && (
          <Chip color="orange">{series.failures.length} feed stage(s) without a solution: {series.failures[0]!.label}</Chip>)}
      </Group>
      <Text size="xs" c="dimmed">
        Case <code>{FEED_WITNESS}</code>, solved by <code>choupoSolve</code> with <code>nStages</code>,{" "}
        <code>refluxRatio</code>, <code>feedStage</code> and the feed temperature written from the controls.
        The first values are those the case declares. Pressure 1 atm; stage 1 is the top stage and
        the reboiler the last; the equilibrium curve is drawn through the stages the engine solved.
      </Text>
    </Panel>
  );

  const exLines = (
    <Panel n={1} title="Operating lines and their intersection"
      origin={["engine", "page", "assumption"]} run={liveRun} set={LIVE_SET}
      arithmetic="L' = R D + q F; V' = L' − B; slopes R/(R+1) and L'/V'; x_I where the two lines are equal; distance = |y of stage j+1 − line at x of stage j|">
      {live && liveLines ? (
        <Text size="sm" data-example-lines="">
          The engine&apos;s column with the feed on stage {live.NF} has R = {f(live.R, 2)}, D = {f(live.D, 2)} kmol/h,
          B = {f(live.B, 2)} kmol/h, x_D = {f(live.xD, 4)} and x_B = {f(live.xB, 4)} ({live.lightKey}), and a
          boil-up V&apos; = {f(live.Vboil, 2)} kmol/h. The liquid below the feed is L&apos; = {f(liveLines.Lp, 2)} kmol/h.
          The rectifying line has slope {f(liveLines.rect.m, 4)} and intercept {f(liveLines.rect.b, 4)}; the
          stripping line has slope {f(liveLines.strip.m, 4)}. They meet at x_I = {f(liveLines.cross.x, 4)},
          y = {f(liveLines.cross.y, 4)}. The engine&apos;s passing streams lie on these lines to
          within {lineResidual(live).toExponential(1)} in mole fraction: stages above the feed on the rectifying
          line, the feed stage and those below it on the stripping line.
          {ruleStage !== null
            ? ` In the sweep, the column whose feed stage is the first stage with liquid at or below its own x_I is the one fed on stage ${ruleStage}`
            : " In this sweep the intersection rule selects none of the feed stages solved"}
          {liveBest ? `; the purest distillate of the sweep is with the feed on stage ${liveBest.NF}.` : "."}
        </Text>) : waiting}
    </Panel>
  );

  const liveQ = live && live.qPublished !== null ? live.qPublished : null;
  const exQ = (
    <Panel n={2} title="Feed quality and q-line of the feed of the controls"
      origin={["engine", "page", "assumption"]} run={liveRun} set={LIVE_SET}
      arithmetic="q = (V' + B − R D)/F with the engine's boil-up V'; slope of the q-line = q/(q − 1)">
      {live && liveLines ? (
        <Text size="sm" data-example-q="">
          The feed is set at {f(knobs.feedT, 0)} K. From the column&apos;s traffic,
          q = ({f(live.Vboil, 2)} + {f(live.B, 2)} − {f(live.R, 2)} × {f(live.D, 2)}) / {f(live.F, 2)} = {f(live.q, 4)}.
          {liveQ !== null
            ? ` The engine publishes its enthalpic value for this single-phase feed, q = ${f(liveQ, 4)}.`
            : " For this feed the engine publishes no enthalpic q: the feed arrives in two phases and q is its molar liquid fraction."}
          {Math.abs(live.q - 1) > 1e-6
            ? ` The q-line through (z, z) = (${f(live.z, 3)}, ${f(live.z, 3)}) has slope ${f(live.q / (live.q - 1), 2)}`
            : ` The q-line through (z, z) = (${f(live.z, 3)}, ${f(live.z, 3)}) is vertical`}
          {" "}and meets the rectifying line at x_I = {f(liveLines.cross.x, 4)}.
          A colder feed raises q and moves the intersection towards higher x, so the optimum feed stage moves up;
          a more vaporised feed lowers q and moves it down.
        </Text>) : waiting}
    </Panel>
  );

  const exSweep = (
    <Panel n={3} title="Product purity against feed stage at fixed reflux"
      origin={["engine", "page", "assumption"]} run={liveRun} set={LIVE_SET}
      arithmetic="loss of x_D = highest x_D of the sweep − x_D at that feed stage">
      {liveRuns.length > 0 ? (
        <>
          {live && liveBest && (
            <Text size="sm" data-example-sweep="">
              At R = {f(live.R, 2)} and N = {live.N}, the purest distillate of the sweep is x_D = {f(liveBest.xD, 4)},
              with the feed on stage {liveBest.NF}. With the feed on stage {live.NF} the column
              gives x_D = {f(live.xD, 4)}, a loss of {f(liveBest.xD - live.xD, 4)} in mole fraction, at a reboiler
              duty of {f(live.Qreb_kW, 1)} kW against {f(liveBest.Qreb_kW, 1)} kW.
            </Text>)}
          <Wide>
            <Table withTableBorder withColumnBorders fz="xs" data-feed-stage-table="live">
              <Table.Thead><Table.Tr>
                <Table.Th>feed stage</Table.Th><Table.Th>x_D (light key)</Table.Th>
                <Table.Th>bottoms (heavy key)</Table.Th><Table.Th>q</Table.Th>
                <Table.Th>Q_reb [kW]</Table.Th><Table.Th>loss of x_D</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {liveRuns.map((r) => (
                  <Table.Tr key={r.NF} fw={liveBest && r.NF === liveBest.NF ? 700 : undefined}>
                    <Table.Td>{r.NF}</Table.Td><Table.Td>{f(r.xD, 4)}</Table.Td>
                    <Table.Td>{f(r.xB_HK, 4)}</Table.Td><Table.Td>{f(r.q, 3)}</Table.Td>
                    <Table.Td>{f(r.Qreb_kW, 1)}</Table.Td>
                    <Table.Td>{liveBest ? f(liveBest.xD - r.xD, 4) : "…"}</Table.Td>
                  </Table.Tr>))}
              </Table.Tbody>
            </Table>
          </Wide>
        </>) : waiting}
    </Panel>
  );

  const section = (id: string, n: number, ...after: Piece[]): LessonBlock => ({
    id, title: FEED_STAGE_STEPS.find((st) => st.n === n)!.title,
    pieces: [{ kind: "step", n }, ...after],
  });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "optimum", title: FEED_STAGE_STEPS[0]!.title,
      pieces: [bench(figure), { kind: "step", n: 1 }, bench(exLines)] },
    section("q-line", 2, bench(exQ)),
    section("fixed-reflux", 3, bench(exSweep)),
    section("fixed-purities", 4, bench(card1)),
    section("composition-matching", 5, bench(card2)),
    section("kirkbride", 6, bench(card3)),
    section("variation", 7, bench(card4)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Feed-stage location",
    question: FEED_STAGE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {live && liveBest
            ? <>In the column of the controls ({live.N} stages, R = {f(live.R, 2)}, feed at {f(knobs.feedT, 0)} K,
              q = {f(live.q, 3)}) the purest distillate is obtained with the feed on stage {liveBest.NF},
              x_D = {f(liveBest.xD, 4)}; with the feed on stage {live.NF} the same column gives
              x_D = {f(live.xD, 4)}.</>
            : <>The optimum feed stage of the column of the controls and its distillate purity appear here
              when the engine has solved the sweep.</>}
        </Text>
        <OriginMark of={["engine", "assumption"]} run={liveRun} set={LIVE_SET} />
      </Group>
    ),
    steps: FEED_STAGE_STEPS, quiz: FEED_STAGE_QUIZ, limits: FEED_STAGE_LIMITS,
    blocks,
  };
  return <LessonDocument tool="feed-stage" doc={doc} />;
}
