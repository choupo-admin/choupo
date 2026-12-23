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
  ColumnDesignTool (EduTools): the design of a distillation column, as a
  handbook chapter (C535) over a recorded run of the engine.

  THE READER'S TASK, in one sentence: an engineer holds a feed and two product
  purities and looks up, section by section, how the products, the reflux and
  the stages, the pressure, the diameter, the trays, the height and the cost of
  a column are fixed, each with the engine's numbers beside the relation.

  WHERE EVERY NUMBER COMES FROM.  The rigorous column is solved by the engine
  (`choupoSolve`, `model simultaneous`), a designSpec per stage count holding
  both key purities, and the answers are a RECORDED RUN: the table the page
  reads is `gui/src/case/columnDesignRecorded.json`, written by
  `bin/curate/c501_column_design_table.py`.  A designSpec is about twenty MESH
  solves, so a live sweep would cost minutes per control change; the case
  `tutorials/steady/distillation/column21_design_curve_ethanol_water`
  reproduces any single point in seconds.  What the page computes itself is
  arithmetic it says so about (the lever rule, the vapour rate (R + 1) D, the
  tower cross-section and height, the annualised cost, the position of its
  minimum, the ratios): `case/columnDesign.ts` and the exported helpers below
  hold it and contain no physics.

  Theory: \label{ch:column-design} in docs/theoryGuide.tex.
\*---------------------------------------------------------------------------*/

import { Suspense, lazy, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import { KnobSlider, type PanelKnob } from "./knobPanel.js";
import { OriginMark, type EngineRun, type OriginKind } from "./origin.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  COLUMN_DESIGN_LIMITS, COLUMN_DESIGN_OPENING, COLUMN_DESIGN_QUIZ, COLUMN_DESIGN_STEPS,
} from "./columnDesignLesson.js";
import {
  FEED, HOURS_PER_YEAR, RECORD, annualCost, capitalRecovery, costOptimum,
  designCurve, distillateReachable, leverD, limitGap, systemRecord,
  type CostKnobs, type DesignPoint, type SystemId,
} from "../../case/columnDesign.js";

// ---- the recorded run and the declared values the examples use ------------------------

/** The case whose procedure the record is one run of (its bundled identifier). */
export const RECORD_CASE = "steady/distillation/column21_design_curve_ethanol_water";
/** The record carries no engine commit of its own; this is the commit in which
 *  `columnDesignRecorded.json` entered the tree (git log of that file). */
export const RECORD_COMMIT = "3430169629";
const RECORDED: EngineRun = { mode: "recorded", case: RECORD_CASE, commit: RECORD_COMMIT };

/** Tray spacing the case declares (its `hydraulics {}` and `designRules {}`), m.
 *  tests/columnDesign.test.ts holds it to the case's two dictionaries. */
export const TRAY_SPACING_M = 0.50;
/** The engine's announced defaults for the two end spaces of a tower, m
 *  (src/postProcessing/sizing/DesignDefaults.cpp; the case declares neither).
 *  The same test holds both to that file. */
export const DISENGAGEMENT_M = 1.2;
export const SUMP_M = 1.5;

// ---- arithmetic of the sizing and cost examples (no physics) --------------------------

/** Tangent-to-tangent height of a trayed tower, as the engine's column sizer
 *  sums it: (nTrays - 1) gaps of one tray spacing plus the two end spaces. */
export function towerHeight(nTrays: number, spacing: number, disengagement: number, sump: number): number {
  return (nTrays > 1 ? (nTrays - 1) * spacing : 0) + disengagement + sump;
}

/** Tower cross-section from the recorded diameter, m2. */
export function towerArea(p: DesignPoint): number {
  return (Math.PI * p.diameter_m * p.diameter_m) / 4;
}

/** Vapour leaving the top tray of a column with a total condenser, kmol/h:
 *  V = (R + 1) D, a balance around the condenser. */
export function topVapour(p: DesignPoint): number {
  return (p.R + 1) * p.D_kmolh;
}

/** The recorded point of least installed cost (the engine's five items). */
export function capitalMinimum(id: SystemId): DesignPoint {
  return designCurve(id).reduce((a, b) => (b.capex_EUR.total < a.capex_EUR.total ? b : a));
}

export interface MarginalRow {
  from: number;
  to: number;
  /** Capital charge added per stage over the interval, EUR/yr per stage. */
  capitalPerStage: number;
  /** Utilities (heat and cooling water) saved per stage over the interval, EUR/yr per stage. */
  savedPerStage: number;
}

/** Between neighbouring recorded stage counts: what one more stage adds in
 *  capital charge and what it saves in utilities.  The optimum of the grid is
 *  where the saving falls below the addition. */
export function marginalRows(id: SystemId, k: CostKnobs): MarginalRow[] {
  const rows = designCurve(id).map((p) => annualCost(p, k));
  const out: MarginalRow[] = [];
  for (let i = 1; i < rows.length; ++i) {
    const a = rows[i - 1]!, b = rows[i]!;
    const dN = b.N - a.N;
    out.push({
      from: a.N, to: b.N,
      capitalPerStage: (b.capital - a.capital) / dN,
      savedPerStage: ((a.energy + a.cooling) - (b.energy + b.cooling)) / dN,
    });
  }
  return out;
}

// ---- the knobs --------------------------------------------------------------------

const XD_KNOB: PanelKnob = {
  id: "xD",
  label: "Specified distillate purity, light-key mole fraction",
  min: 0.5, max: 0.99, step: 0.005,
  why: "The distillate purity of the material balance. Beyond the azeotrope of "
    + "ethanol/water the figure marks it out of reach of a single column; the "
    + "ideal pair is free of that bound.",
};

const PRICE_KNOB: PanelKnob = {
  id: "energyPrice",
  label: "Price of the reboiler's heat",
  unit: "EUR/kWh",
  min: 0.01, max: 0.2, step: 0.005,
  why: "Initial value: the price of the engine's low-pressure steam record. A "
    + "higher heat price moves the cost optimum to more stages and less reflux.",
};

const CHARGE_KNOB: PanelKnob = {
  id: "capitalCharge",
  label: "Capital charge",
  unit: "1/yr",
  min: 0.05, max: 0.4, step: 0.01,
  why: "The fraction of the installed cost charged each year (a capital-recovery "
    + "factor). Started at a ten percent rate over fifteen years.",
};

/** The engine's own price of the reboiler's steam, EUR per kWh of duty, read
 *  from the first recorded point (every point records the same utility). */
function enginePrice(id: SystemId): number {
  return designCurve(id)[0]!.reboilerUtility.EUR_per_kWh;
}

/** The reader's words for the two utility records the recorded points name. */
function utilityName(key: string): string {
  return ({ coolingWater: "cooling water", steamLP: "low-pressure steam" } as Record<string, string>)[key] ?? key;
}

const DEFAULT_CHARGE = Number(capitalRecovery(0.10, 15).toFixed(2));

// ---- small layout helpers -----------------------------------------------------------

const GRID = "var(--mantine-color-default-border)";

function Panel({ n, title, origin, originNote, run, arithmetic, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  originNote?: string; run?: EngineRun; arithmetic?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="sm" data-column-design-card={n}
      style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Title order={5} mb={4}>{title}</Title>
      <Box mb={8}><OriginMark of={origin} note={originNote} run={run} arithmetic={arithmetic} /></Box>
      <Stack gap={10}>{children}</Stack>
    </Box>
  );
}

/** A worked example, in the section where its quantity is defined. */
function Example({ n, title, origin, originNote, run, arithmetic, assumed, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[];
  originNote?: string; run?: EngineRun; arithmetic?: string; assumed?: string; children: ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py="xs" data-example={n} style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box mt={4} mb={6}>
        <OriginMark of={origin} note={originNote} run={run} arithmetic={arithmetic} assumed={assumed} />
      </Box>
      <Stack gap={8}>{children}</Stack>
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

// ---- the charts (plotly is deferred: it touches `self` at module load) --------------

interface ChartSpec { title: string; x: string; y: string; traces: object[]; shapes?: object[];
  annotations?: object[]; xRange?: [number, number]; yRange?: [number, number]; yType?: "log" | "linear" }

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
            ...(spec.yRange ? { range: spec.yRange } : {}),
            ...(spec.yType ? { type: spec.yType } : {}) },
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
  rig: "#26c6da", fug: "#ffb74d", warm: "#ff8a65", warm2: "#ff8a65", good: "#a5d6a7", cap: "#ce93d8",
};

function ChartBox({ spec }: { spec: ChartSpec }): JSX.Element {
  return (
    <Box style={{ height: 400, minWidth: 0 }} data-column-design-chart="">
      <Suspense fallback={<Group gap={8} p="md"><Loader size="sm" />
        <Text size="sm" c="dimmed">loading the plot…</Text></Group>}>
        <Chart spec={spec} />
      </Suspense>
    </Box>
  );
}

// ---- builders of each card's chart (no physics: they lay recorded numbers out) --------

function txySpec(id: SystemId, xD: number): ChartSpec {
  const t = systemRecord(id).txy;
  const feed = FEED[id];
  const traces: object[] = [];
  if (t) {
    traces.push({ type: "scatter", mode: "lines", name: "boiling (bubble) curve, T against x",
      x: t.xBubble, y: t.Tbubble, line: { color: COL.rig, width: 2.5 } });
    traces.push({ type: "scatter", mode: "lines", name: "condensing (dew) curve, T against y",
      x: t.yDew, y: t.Tdew, line: { color: COL.fug, width: 2.5 } });
  }
  const all = t ? [...t.Tbubble, ...t.Tdew] : [350, 380];
  const lo = Math.min(...all) - 1, hi = Math.max(...all) + 1;
  const shapes: object[] = [
    { type: "line", x0: feed.z, x1: feed.z, y0: lo, y1: hi, line: { color: "#9e9e9e", width: 1.5, dash: "dot" } },
    { type: "line", x0: xD, x1: xD, y0: lo, y1: hi,
      line: { color: distillateReachable(id, xD) ? COL.good : COL.warm, width: 2.5, dash: "dash" } },
  ];
  const annotations: object[] = [
    { x: feed.z, y: hi, text: "feed", showarrow: false, yanchor: "bottom" },
    { x: xD, y: lo, text: "asked", showarrow: false, yanchor: "top" },
  ];
  const az = t?.azeotropeX ?? null;
  if (az !== null) {
    shapes.push({ type: "line", x0: az, x1: az, y0: lo, y1: hi, line: { color: COL.warm2, width: 1.5 } });
    annotations.push({ x: az, y: hi, text: "azeotrope", showarrow: false, yanchor: "bottom",
      xanchor: "left" });
  }
  return { title: `${feed.label}: T-x-y at 1 atm`,
    x: `light-key (${feed.lk}) mole fraction`, y: "temperature [K], 1 atm",
    traces, shapes, annotations, xRange: [0, 1], yRange: [lo, hi] };
}

function curveSpec(id: SystemId): ChartSpec {
  const pts = designCurve(id);
  const s = systemRecord(id);
  const last = pts[pts.length - 1]!;
  const traces: object[] = [
    { type: "scatter", mode: "lines+markers", name: "rigorous column on specification, one designSpec per N",
      x: pts.map((p) => p.N), y: pts.map((p) => p.R),
      line: { color: COL.rig, width: 2.5 }, marker: { color: COL.rig, size: 7 },
      hovertemplate: "N = %{x}<br>R = %{y:.4f}<extra></extra>" },
  ];
  const shapes: object[] = [
    { type: "line", x0: pts[0]!.N, x1: last.N + 2, y0: last.R, y1: last.R,
      line: { color: COL.warm, width: 1.5, dash: "dash" } },
  ];
  if (s.nMin !== null) shapes.push({ type: "line", x0: s.nMin, x1: s.nMin, y0: 0, y1: pts[0]!.R * 1.1,
    line: { color: COL.warm2, width: 1.5, dash: "dash" } });
  return { title: "Reflux against stages, fixed specification",
    x: "N (equilibrium stages)", y: "R (reflux ratio)", traces, shapes,
    yRange: [0, pts[0]!.R * 1.1] };
}

function costSpec(id: SystemId, price: number, charge: number): ChartSpec {
  const pts = designCurve(id);
  const rows = pts.map((p) => annualCost(p, { energyPrice: price, capitalCharge: charge }));
  const opt = costOptimum(id, { energyPrice: price, capitalCharge: charge })!;
  const k = 1 / 1000;
  const traces: object[] = [
    { type: "scatter", mode: "lines+markers", name: "capital charge", x: rows.map((r) => r.N),
      y: rows.map((r) => r.capital * k), line: { color: COL.cap, width: 2 }, marker: { size: 5, color: COL.cap } },
    { type: "scatter", mode: "lines+markers", name: "heat and cooling water", x: rows.map((r) => r.N),
      y: rows.map((r) => (r.energy + r.cooling) * k), line: { color: COL.fug, width: 2 },
      marker: { size: 5, color: COL.fug } },
    { type: "scatter", mode: "lines+markers", name: "annual cost", x: rows.map((r) => r.N),
      y: rows.map((r) => r.total * k), line: { color: COL.rig, width: 3 }, marker: { size: 6, color: COL.rig } },
    { type: "scatter", mode: "markers", name: "least annual cost on the grid", x: [opt.N], y: [opt.total * k],
      marker: { size: 15, symbol: "star", color: COL.good } },
  ];
  const ys = rows.flatMap((r) => [r.capital, r.energy + r.cooling, r.total]).map((v) => v * k);
  return { title: "Annual cost along the design curve", x: "N (equilibrium stages)",
    y: "thousand EUR per year", traces,
    yRange: [0, Math.min(Math.max(...ys), 3 * opt.total * k) * 1.05] };
}

function shortcutSpec(id: SystemId): ChartSpec {
  const pts = designCurve(id);
  const sc = systemRecord(id).shortcut;
  const rmax = Math.max(...pts.map((p) => p.R), ...sc.curve.map((c) => c.R));
  const nmax = Math.max(...pts.map((p) => p.N), ...sc.curve.map((c) => c.N));
  const traces: object[] = [
    { type: "scatter", mode: "lines+markers", name: "rigorous column on specification",
      x: pts.map((p) => p.R), y: pts.map((p) => p.N), line: { color: COL.rig, width: 2.5 },
      marker: { color: COL.rig, size: 7 } },
    { type: "scatter", mode: "lines+markers", name: "shortcut: Gilliland N(R), same products",
      x: sc.curve.map((c) => c.R), y: sc.curve.map((c) => c.N), line: { color: COL.fug, width: 2.5 },
      marker: { color: COL.fug, size: 6 } },
  ];
  const shapes: object[] = [
    { type: "line", x0: sc.Rmin, x1: sc.Rmin, y0: 0, y1: nmax, line: { color: COL.fug, width: 1.5, dash: "dash" } },
    { type: "line", x0: 0, x1: rmax, y0: sc.Nmin, y1: sc.Nmin, line: { color: COL.fug, width: 1.5, dash: "dot" } },
  ];
  const cap = Math.min(rmax, sc.Rmin * 6);
  return { title: "Stages against reflux: rigorous and shortcut",
    x: "R (reflux ratio)", y: "N (equilibrium stages)", traces, shapes,
    xRange: [0, cap], yRange: [0, Math.min(nmax, 60) * 1.05] };
}

// ---- the tool -------------------------------------------------------------------------

export function ColumnDesignTool(): JSX.Element {
  const [id, setId] = useState<SystemId>("ew");
  const [xD, setXD] = useState(0.85);
  const [price, setPrice] = useState(() => Number(enginePrice("ew").toFixed(3)));
  const [charge, setCharge] = useState(DEFAULT_CHARGE);

  const rec = systemRecord(id);
  const feed = FEED[id];
  const pts = useMemo(() => designCurve(id), [id]);
  const knobs = { energyPrice: price, capitalCharge: charge };
  const opt = useMemo(() => costOptimum(id, knobs), [id, price, charge]);   // eslint-disable-line react-hooks/exhaustive-deps
  const gap = limitGap(id);
  const xBlk = rec.spec.xB;      // the HEAVY key's purity in the bottoms, as specified
  const xBLight = 1 - rec.spec.xB;   // two components: the light key's share of the bottoms
  const reachable = distillateReachable(id, xD);
  const dF = leverD(feed.z, xD, xBLight);
  const az = rec.txy?.azeotropeX ?? null;
  const nBig = pts[pts.length - 1]!;
  const optHere = opt!;
  const optAtEngine = costOptimum(id, { energyPrice: enginePrice(id), capitalCharge: DEFAULT_CHARGE })!;
  const optPt = pts.find((p) => p.N === optHere.N)!;

  const setMixture = (v: SystemId): void => {
    setId(v);
    setPrice(Number(enginePrice(v).toFixed(3)));
    setXD(v === "ew" ? 0.85 : 0.95);
  };


  const kEUR = (v: number): string => f(v / 1000, 0);
  const capMin = capitalMinimum(id);
  const first = pts[0]!;
  const totals = pts.map((p) => annualCost(p, knobs));
  const optRow = totals.find((r) => r.N === optHere.N)!;
  const marg = marginalRows(id, knobs);
  const H = (p: DesignPoint): number => towerHeight(p.nTrays, TRAY_SPACING_M, DISENGAGEMENT_M, SUMP_M);
  //  The scan point nearest the specified distillate, and the scan's point richest in the heavy key.
  const scan = rec.txy;
  const iTop = scan
    ? scan.xBubble.reduce((best, x, i) => (Math.abs(x - rec.spec.xD) < Math.abs(scan.xBubble[best]! - rec.spec.xD) ? i : best), 0)
    : -1;
  //  Four points that span the curve: fewest stages, least installed cost, least annual cost, most stages.
  const shown: { what: string; p: DesignPoint }[] = [
    { what: "fewest recorded stages", p: first },
    { what: "least installed cost", p: capMin },
    { what: "least annual cost", p: optPt },
    { what: "most recorded stages", p: nBig },
  ];

  const card1 = (
    <Panel n={1} title="Boiling and condensing temperatures at 1 atm"
      origin={["engine", "page"]} run={RECORDED}
      arithmetic="D/F = (z − x_B)/(x_D − x_B), light-key mole fractions"
      originNote="the engine's bubble and dew temperatures (a recorded scan at 101 325 Pa); the vertical lines are the feed, the distillate purity of the control and the azeotrope read on the scan">
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        <Stack gap={8}><KnobSlider knob={XD_KNOB} value={xD} onChange={setXD} showWhy /></Stack>
        <Stack gap={8}>
          <Group gap={8} wrap="wrap">
            <Chip color={reachable ? "teal" : "red"} filled>
              {reachable ? "reachable by a single column" : "beyond the azeotrope: out of reach of a single column at this pressure"}
            </Chip>
            {az !== null
              ? <Chip color="orange">azeotrope at x = {f(az, 3)} (read on the engine&apos;s scan)</Chip>
              : <Chip color="gray">zeotropic on the engine&apos;s scan</Chip>}
          </Group>
        </Stack>
      </Box>
      <ChartBox spec={txySpec(id, xD)} />
    </Panel>
  );

  const example1 = (
    <Example n={1} title="Distillate rate from the lever rule" origin={["page", "assumption"]}
      arithmetic="D/F = (z − x_B)/(x_D − x_B); D = (D/F) F"
      assumed="the feed composition and rate, the bottoms purity of the record, and the distillate purity set by the control">
      <Text size="sm">
        Feed: {feed.F_kmolh} kmol/h of {feed.lk}/{feed.hk} with z = {f(feed.z, 2)}. Bottoms: light key at
        x_B = {f(xBLight, 2)}. Distillate purity of the control: x_D = {f(xD, 3)}.
      </Text>
      {Number.isFinite(dF) && dF > 0 && dF < 1 ? (
        <Group gap={8} wrap="wrap">
          <Chip>lever rule: D/F = {f(dF, 3)}</Chip>
          <Chip color="gray">D = {f(dF * feed.F_kmolh, 2)} kmol/h, B = {f((1 - dF) * feed.F_kmolh, 2)} kmol/h</Chip>
          {!reachable && <Chip color="red">the balance closes; the product lies beyond the azeotrope</Chip>}
        </Group>
      ) : (
        <Text size="sm">At this purity the balance gives a distillate fraction outside the interval from zero to one.</Text>
      )}
      <Text size="xs" c="dimmed">
        At the specification of the record (x_D = {f(rec.spec.xD, 2)}) the engine&apos;s column draws
        D = {f(first.D_kmolh, 2)} kmol/h at every recorded stage count, the value of the balance.
      </Text>
    </Example>
  );

  const card2 = (
    <Panel n={2} title="Reflux ratio against number of stages at fixed purities"
      origin={["engine", "reference"]} run={RECORDED}
      originNote="a recorded run of the engine's rigorous simultaneous column, one designSpec per stage count">
      <Group gap={8} wrap="wrap">
        <Chip filled color="teal">
          specification, held at every point: x_D = {f(rec.spec.xD, 2)} (light key), the heavy
          key at {f(xBlk, 2)} in the bottoms
        </Chip>
        <Chip color="orange">N_min: {rec.nMin ?? "n/a"} stages (smallest N with a reflux up to {RECORD.R_MAX})</Chip>
        <Chip color="orange">R at N = {nBig.N}: {f(nBig.R, 3)} (an upper bound of R_min)</Chip>
      </Group>
      <ChartBox spec={curveSpec(id)} />
    </Panel>
  );

  const example2 = (
    <Example n={2} title="Reflux found by the engine at each stage count" origin="engine" run={RECORDED}
      originNote="every row is one converged designSpec of the rigorous column">
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-design-table="curve">
          <Table.Thead><Table.Tr>
            <Table.Th>N</Table.Th><Table.Th>feed stage</Table.Th><Table.Th>R</Table.Th>
            <Table.Th>D [kmol/h]</Table.Th><Table.Th>x_D (light key) reached</Table.Th>
            <Table.Th>heavy key in the bottoms reached</Table.Th><Table.Th>Q_reb [kW]</Table.Th>
            <Table.Th>Q_cond [kW]</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {pts.map((p) => (
              <Table.Tr key={p.N}>
                <Table.Td>{p.N}</Table.Td><Table.Td>{p.feedStage}</Table.Td>
                <Table.Td>{f(p.R, 4)}</Table.Td><Table.Td>{f(p.D_kmolh, 2)}</Table.Td>
                <Table.Td>{f(p.xD, 4)}</Table.Td><Table.Td>{f(p.xB, 4)}</Table.Td>
                <Table.Td>{f(p.Qreb_kW, 0)}</Table.Td><Table.Td>{f(p.Qcond_kW, 0)}</Table.Td>
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="xs" c="dimmed">
        Recorded run: each row is <code>choupoSolve</code> on a copy of{" "}
        <code>tutorials/steady/distillation/column21_design_curve_ethanol_water</code> with{" "}
        <code>nStages</code> and the targets set; the case reproduces any row with{" "}
        <code>nStages</code> and <code>feedStage</code> set to that row&apos;s values. The feed enters at {f(rec.feedFraction, 2)} of the column.
      </Text>
    </Example>
  );

  const card4 = (
    <Panel n={3} title="Stages against reflux: rigorous column and shortcut"
      origin={["engine", "page"]} run={RECORDED}
      arithmetic="ratio = rigorous value / shortcut value"
      originNote="Fenske, Underwood and Gilliland evaluated by the engine's shortcut column on the same mixture and the same products">
      <ChartBox spec={shortcutSpec(id)} />
    </Panel>
  );

  const example3 = (
    <Example n={3} title="Shortcut limits against the rigorous curve" origin={["engine", "page"]} run={RECORDED}
      arithmetic="ratio = rigorous value / shortcut value"
      originNote="the limits are the engine's (shortcut column and recorded curve); the two ratios are the page's">
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-design-table="control">
          <Table.Thead><Table.Tr>
            <Table.Th>mixture</Table.Th><Table.Th>R_min shortcut</Table.Th>
            <Table.Th>rigorous R at N = {RECORD.N_BIG}</Table.Th><Table.Th>ratio</Table.Th>
            <Table.Th>N_min Fenske</Table.Th><Table.Th>N_min rigorous</Table.Th><Table.Th>ratio</Table.Th>
            <Table.Th>alpha at the feed bubble point</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {(["bt", "ew"] as SystemId[]).map((s) => {
              const g = limitGap(s);
              return g ? (
                <Table.Tr key={s}>
                  <Table.Td>{FEED[s].label}</Table.Td>
                  <Table.Td>{f(g.fugRmin, 3)}</Table.Td><Table.Td>{f(g.rigorousRmin, 3)}</Table.Td>
                  <Table.Td fw={700}>{f(g.rRatio, 2)}</Table.Td>
                  <Table.Td>{f(g.fugNmin, 2)}</Table.Td><Table.Td>{g.rigorousNmin}</Table.Td>
                  <Table.Td fw={700}>{f(g.nRatio, 2)}</Table.Td>
                  <Table.Td>{f(systemRecord(s).shortcut.alpha, 2)}</Table.Td>
                </Table.Tr>) : null;
            })}
          </Table.Tbody>
        </Table>
      </Wide>
      {gap && (
        <Group gap={8} wrap="wrap">
          <Chip filled color={gap.rRatio < 1.5 ? "teal" : "red"}>
            {FEED[id].label}: the rigorous column needs {f(gap.rRatio, 2)} times the shortcut&apos;s
            minimum reflux and {f(gap.nRatio, 2)} times its minimum stages
          </Chip>
        </Group>
      )}
      <Text size="sm" fw={600}>Ethanol/water as the distillate specification approaches the azeotrope (heavy key held at 0.99 in the bottoms)</Text>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-design-table="specs">
          <Table.Thead><Table.Tr>
            <Table.Th>x_D specified</Table.Th><Table.Th>R_min shortcut</Table.Th>
            <Table.Th>rigorous R at the largest N reached</Table.Th><Table.Th>that N</Table.Th><Table.Th>ratio</Table.Th>
            <Table.Th>N_min Fenske</Table.Th><Table.Th>N_min rigorous</Table.Th>
            <Table.Th>alpha at the feed bubble point</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {RECORD.specs.rows.filter((r) => r.rigorousR_atNbig !== null).map((r) => (
              <Table.Tr key={r.xD}>
                <Table.Td>{f(r.xD, 2)}</Table.Td>
                <Table.Td>{r.fugRmin === null ? "n/a" : f(r.fugRmin, 3)}</Table.Td>
                <Table.Td>{r.rigorousR_atNbig === null ? "n/a" : f(r.rigorousR_atNbig, 3)}</Table.Td>
                <Table.Td>{r.Nbig ?? "n/a"}</Table.Td>
                <Table.Td fw={700}>{r.fugRmin && r.rigorousR_atNbig ? f(r.rigorousR_atNbig / r.fugRmin, 2) : "n/a"}</Table.Td>
                <Table.Td>{r.fugNmin === null ? "n/a" : f(r.fugNmin, 2)}</Table.Td>
                <Table.Td>{r.rigorousNmin ?? "n/a"}</Table.Td>
                <Table.Td>{r.fugAlpha === null ? "n/a" : f(r.fugAlpha, 2)}</Table.Td>
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Alert color="yellow" variant="light" title="Constant relative volatility">
        <Text size="xs">
          The shortcut holds one relative volatility, that of the feed&apos;s bubble point, over the
          whole column. At an azeotrope the volatility is one, a state outside what a constant
          value can represent, and the ratios above measure the error this causes on ethanol/water.
          On the ideal pair the same relations reproduce the rigorous limits.
        </Text>
      </Alert>
    </Example>
  );

  const example4 = scan && iTop >= 0 ? (
    <Example n={4} title="Top and bottom temperatures against the utilities" origin="engine" run={RECORDED}
      originNote="bubble temperatures from the recorded scan at 101 325 Pa; the utilities are those the engine priced for each duty">
      <Group gap={8} wrap="wrap">
        <Chip>
          distillate side: liquid at x = {f(scan.xBubble[iTop]!, 3)} boils at {f(scan.Tbubble[iTop]!, 1)} K
          (scan point nearest x_D = {f(rec.spec.xD, 2)})
        </Chip>
        <Chip>
          bottoms side: liquid at x = {f(scan.xBubble[0]!, 3)} boils at {f(scan.Tbubble[0]!, 1)} K
          (scan point richest in {feed.hk})
        </Chip>
        <Chip color="gray">condenser utility: {utilityName(optPt.condenserUtility.utility)}; reboiler utility: {utilityName(optPt.reboilerUtility.utility)}</Chip>
      </Group>
      <Text size="sm">
        At 1 atm the overhead condenses well above the temperature of cooling water, and the base
        boils below the condensing temperature of low-pressure steam, so atmospheric pressure
        serves both ends with the two cheapest utilities. The mean temperature differences that
        size the two exchangers are declared in the case&apos;s <code>postDict</code>; they
        are to be checked against the two temperatures above.
      </Text>
    </Example>
  ) : null;

  const example5 = (
    <Example n={5} title="Diameter along the design curve" origin={["engine", "page"]} run={RECORDED}
      arithmetic="V = (R + 1) D;  A_t = π D_c² / 4;  the last column is A_t / V"
      originNote="the diameter is the engine's (widest tray at the declared fraction of flooding); the vapour rate, the cross-section and their ratio are the page's">
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-design-table="diameter">
          <Table.Thead><Table.Tr>
            <Table.Th>N</Table.Th><Table.Th>R</Table.Th><Table.Th>top vapour V [kmol/h]</Table.Th>
            <Table.Th>diameter D_c [m]</Table.Th><Table.Th>cross-section A_t [m2]</Table.Th>
            <Table.Th>A_t / V [m2 per 100 kmol/h]</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {pts.map((p) => (
              <Table.Tr key={p.N}>
                <Table.Td>{p.N}</Table.Td><Table.Td>{f(p.R, 3)}</Table.Td>
                <Table.Td>{f(topVapour(p), 1)}</Table.Td><Table.Td>{f(p.diameter_m, 3)}</Table.Td>
                <Table.Td>{f(towerArea(p), 3)}</Table.Td>
                <Table.Td>{f((100 * towerArea(p)) / topVapour(p), 3)}</Table.Td>
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm">
        From N = {first.N} to N = {nBig.N} the top vapour falls by a factor of{" "}
        {f(topVapour(first) / topVapour(nBig), 2)} and the cross-section by a factor of{" "}
        {f(towerArea(first) / towerArea(nBig), 2)}: the cross-section follows the vapour rate,
        and the last column moves only as far as the flooding velocity of the widest tray does.
      </Text>
    </Example>
  );

  const allIdeal = pts.every((p) => p.nTrays === p.N - 1);
  const example6 = (
    <Example n={6} title="Trays of the recorded tower" origin="engine" run={RECORDED}
      originNote="the tray count is the column's published nTrays KPI; the case declares no efficiency">
      <Group gap={8} wrap="wrap">
        <Chip>at N = {optPt.N} equilibrium stages the tower has {optPt.nTrays} trays</Chip>
        <Chip color={allIdeal ? "gray" : "red"}>
          {allIdeal
            ? `trays = N − 1 at each of the ${pts.length} recorded points (the reboiler is the remaining stage)`
            : "the recorded tray counts differ from N − 1 at some point"}
        </Chip>
      </Group>
      <Text size="sm">
        The trays of the record are equilibrium trays. With an overall efficiency E_o below one, the
        same separation needs about (N − 1)/E_o trays, and the shell and the tray stack of every
        point of the curve grow in that proportion while the exchangers stay as they are.
      </Text>
    </Example>
  );

  const example7 = (
    <Example n={7} title="Height of the recorded tower" origin={["page", "assumption", "engine"]} run={RECORDED}
      arithmetic={`H = (N_t − 1) s + h_d + h_s, with s = ${f(TRAY_SPACING_M, 2)} m, h_d = ${f(DISENGAGEMENT_M, 1)} m, h_s = ${f(SUMP_M, 1)} m`}
      assumed="the tray spacing the case declares and the engine's two announced end spaces (the case declares neither)"
      originNote="the tray count and the diameter are the engine's; the sum is the page's, written as the engine's sizer writes it">
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-design-table="height">
          <Table.Thead><Table.Tr>
            <Table.Th>point</Table.Th><Table.Th>N</Table.Th><Table.Th>trays N_t</Table.Th>
            <Table.Th>height H [m]</Table.Th><Table.Th>diameter D_c [m]</Table.Th><Table.Th>H / D_c</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {shown.map(({ what, p }) => (
              <Table.Tr key={what}>
                <Table.Td>{what}</Table.Td><Table.Td>{p.N}</Table.Td><Table.Td>{p.nTrays}</Table.Td>
                <Table.Td>{f(H(p), 1)}</Table.Td><Table.Td>{f(p.diameter_m, 2)}</Table.Td>
                <Table.Td>{f(H(p) / p.diameter_m, 1)}</Table.Td>
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm">
        The ratio of height to diameter is a check the cost arithmetic leaves aside: a very slender
        tower needs a thicker wall or guying against wind; the tallest
        points of the curve are subject to that check.
      </Text>
    </Example>
  );

  const example8 = (
    <Example n={8} title="Installed cost of the five items" origin="engine" run={RECORDED}
      originNote="Turton total module cost of each item as the engine's costing pass printed it, thousand EUR">
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-design-table="items">
          <Table.Thead><Table.Tr>
            <Table.Th>point</Table.Th><Table.Th>N</Table.Th><Table.Th>R</Table.Th>
            <Table.Th>shell</Table.Th><Table.Th>trays</Table.Th><Table.Th>condenser</Table.Th>
            <Table.Th>reboiler</Table.Th><Table.Th>reflux drum</Table.Th><Table.Th>total</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {shown.map(({ what, p }) => (
              <Table.Tr key={what}>
                <Table.Td>{what}</Table.Td><Table.Td>{p.N}</Table.Td><Table.Td>{f(p.R, 3)}</Table.Td>
                <Table.Td>{kEUR(p.capex_EUR.shell)}</Table.Td><Table.Td>{kEUR(p.capex_EUR.trays)}</Table.Td>
                <Table.Td>{kEUR(p.capex_EUR.condenser)}</Table.Td><Table.Td>{kEUR(p.capex_EUR.reboiler)}</Table.Td>
                <Table.Td>{kEUR(p.capex_EUR.refluxDrum)}</Table.Td>
                <Table.Td fw={700}>{kEUR(p.capex_EUR.total)}</Table.Td>
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm">
        The two exchangers are {f(100 * (capMin.capex_EUR.condenser + capMin.capex_EUR.reboiler) / capMin.capex_EUR.total, 0)} %
        of the installed cost at its minimum (N = {capMin.N}). Towards fewer stages they and the
        diameter grow with the reflux; towards more stages the shell and the trays grow with N.
        The installed cost alone is least at R = {f(capMin.R / nBig.R, 2)} times the lowest
        recorded reflux.
      </Text>
    </Example>
  );

  const card3 = (
    <Panel n={4} title="Annual cost along the design curve"
      origin={["engine", "page", "assumption"]} run={RECORDED}
      arithmetic="C_A = f_c C_inst + h p_E Q_reb + C_cool"
      originNote="installed cost, duties and the cooling-water bill are the engine's (recorded); the sum, the capital charge, the heat price and the hours are the page's">
      <Box style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        <Stack gap={8}>
          <KnobSlider knob={PRICE_KNOB} value={price} onChange={setPrice} showWhy />
          <KnobSlider knob={CHARGE_KNOB} value={charge} onChange={setCharge} showWhy />
        </Stack>
        <Stack gap={8}>
          <Group gap={8} wrap="wrap">
            <Chip filled color="teal">
              least annual cost at N = {optHere.N} (R = {f(optHere.R, 3)}, {f(optHere.total / 1000, 0)} thousand EUR/yr)
            </Chip>
            <Chip color="gray">
              at the engine&apos;s steam price and the default charge: N = {optAtEngine.N}
            </Chip>
            <Chip color="gray">
              R at that N is {f(optHere.R / nBig.R, 2)} times the lowest recorded reflux (R at N = {nBig.N}),
              itself above R_min
            </Chip>
            <Chip color="gray">operating hours fixed at {HOURS_PER_YEAR} h/yr</Chip>
          </Group>
        </Stack>
      </Box>
      <ChartBox spec={costSpec(id, price, charge)} />
    </Panel>
  );

  const example9 = (
    <Example n={9} title="What sets the cost optimum" origin={["engine", "page", "assumption"]} run={RECORDED}
      arithmetic="per interval of the grid: capital charge added per stage = f_c ΔC_inst/ΔN; utilities saved per stage = −Δ(h p_E Q_reb + C_cool)/ΔN"
      assumed={`the capital charge and the heat price of the two controls, ${HOURS_PER_YEAR} h/yr`}
      originNote="installed costs and duties are the engine's; the differences between neighbouring recorded points are the page's">
      <Group gap={8} wrap="wrap">
        <Chip>
          at the optimum (N = {optRow.N}) the utilities are {f(100 * (optRow.energy + optRow.cooling) / optRow.total, 0)} %
          of the annual cost and the capital charge {f(100 * optRow.capital / optRow.total, 0)} %
        </Chip>
        <Chip color="gray">
          1 kW of reboiler duty costs {f(HOURS_PER_YEAR * price, 0)} EUR/yr at the heat price of the control
        </Chip>
        <Chip color="gray">
          least installed cost at N = {capMin.N}, R = {f(capMin.R / nBig.R, 2)} times the lowest recorded reflux
        </Chip>
      </Group>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-design-table="marginal">
          <Table.Thead><Table.Tr>
            <Table.Th>from N</Table.Th><Table.Th>to N</Table.Th>
            <Table.Th>capital charge added per stage [EUR/yr]</Table.Th>
            <Table.Th>utilities saved per stage [EUR/yr]</Table.Th>
            <Table.Th>one more stage</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {marg.map((m) => (
              <Table.Tr key={m.from}>
                <Table.Td>{m.from}</Table.Td><Table.Td>{m.to}</Table.Td>
                <Table.Td>{f(m.capitalPerStage, 0)}</Table.Td><Table.Td>{f(m.savedPerStage, 0)}</Table.Td>
                <Table.Td>{m.savedPerStage > m.capitalPerStage ? "saving exceeds charge" : "charge exceeds saving"}</Table.Td>
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
      <Text size="sm">
        A negative entry in the capital column means the installed cost itself falls over that
        interval: the exchangers and the diameter shrink by more than the shell and the trays grow.
        Beyond the point of least installed cost a stage adds a nearly constant charge, while the
        saving per stage decays as R(N) nears its limit; the optimum is the interval where the two
        cross. The trays counted here are equilibrium trays in a carbon-steel tower at atmospheric
        pressure, and the charge is a capital-recovery factor alone, which is why the crossing
        lies so close to the lowest recorded reflux.
      </Text>
      <Wide>
        <Table withTableBorder withColumnBorders fz="xs" data-column-design-table="annual">
          <Table.Thead><Table.Tr>
            <Table.Th>N</Table.Th><Table.Th>R / lowest recorded R</Table.Th>
            <Table.Th>capital charge [k EUR/yr]</Table.Th><Table.Th>heat [k EUR/yr]</Table.Th>
            <Table.Th>cooling water [k EUR/yr]</Table.Th><Table.Th>annual cost [k EUR/yr]</Table.Th>
            <Table.Th>over the minimum</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {totals.map((r) => (
              <Table.Tr key={r.N}>
                <Table.Td>{r.N}</Table.Td><Table.Td>{f(r.R / nBig.R, 2)}</Table.Td>
                <Table.Td>{kEUR(r.capital)}</Table.Td><Table.Td>{kEUR(r.energy)}</Table.Td>
                <Table.Td>{kEUR(r.cooling)}</Table.Td><Table.Td fw={700}>{kEUR(r.total)}</Table.Td>
                <Table.Td>{f(100 * (r.total / optRow.total - 1), 1)} %</Table.Td>
              </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Wide>
    </Example>
  );

  const mixture = (
    <Group gap={10} align="center" wrap="wrap">
      <Text size="sm" fw={600}>Mixture</Text>
      <SegmentedControl size="xs" value={id} onChange={(v) => setMixture(v as SystemId)}
        data={[{ label: "ethanol / water (non-ideal)", value: "ew" },
          { label: "benzene / toluene (ideal control)", value: "bt" }]} />
    </Group>
  );

  const ewGap = limitGap("ew")!;
  const openingNumber = (
    <Group gap={8} wrap="wrap" align="center" data-opening-number="">
      <Text size="sm">
        A feed of 30 % ethanol, with 85 % ethanol specified in the distillate and 1 % left in the
        bottoms, sends D/F = {f(leverD(FEED.ew.z, 0.85, 1 - systemRecord("ew").spec.xB), 3)} of
        the feed overhead. The shortcut gives a minimum reflux of {f(ewGap.fugRmin, 2)}; the
        engine&apos;s rigorous column needs {f(ewGap.rigorousRmin, 2)} at {RECORD.N_BIG} stages,
        a factor of {f(ewGap.rRatio, 2)}.
      </Text>
      <OriginMark of="engine" run={RECORDED} />
      <OriginMark of="page" arithmetic="D/F = (z − x_B)/(x_D − x_B); factor = rigorous R / shortcut R_min" />
    </Group>
  );

  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const section = (sid: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id: sid, title: COLUMN_DESIGN_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "feasible-products", title: COLUMN_DESIGN_STEPS[0]!.title,
      pieces: [bench(card1), { kind: "step", n: 1 }, bench(example1)] },
    section("reflux-and-stages", 2, bench(card2), bench(example2)),
    section("shortcut-limits", 3, bench(card4), bench(example3)),
    section("column-pressure", 4, bench(example4)),
    section("trays-or-packing", 5),
    section("column-diameter", 6, bench(example5)),
    section("tray-efficiency", 7, bench(example6)),
    section("column-height", 8, bench(example7)),
    section("installed-cost", 9, bench(example8)),
    section("annual-cost", 10, bench(card3), bench(example9)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Design of a distillation column",
    question: COLUMN_DESIGN_OPENING,
    openingNumber,
    steps: COLUMN_DESIGN_STEPS, quiz: COLUMN_DESIGN_QUIZ, limits: COLUMN_DESIGN_LIMITS,
    blocks,
  };
  return <LessonDocument tool="column-design" doc={doc} alerts={mixture} />;
}
