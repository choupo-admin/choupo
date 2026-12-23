/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  LubScaleupTool -- the chapter "Scale-up of a fixed-bed adsorber by the
  length of unused bed" (the registry's "lub-scaleup" entry), a handbook
  chapter with a live engine (docs/design/c535-handbook-chapter.md).

  THE FORM.  The opening paragraph, then the breakthrough curve and its
  controls, drawn by the engine when the page opens; one section per quantity
  or method (lubScaleupLesson.ts is the prose, as data); a worked example in
  each section, with the numbers of the run; problems; limits and sources.

  WHAT RUNS.  The witness of BreakthroughTool (batch13, 15 % CO2 in He on
  zeolite 13X), with the same engine knobs written into the same dict
  scalars, in the in-browser choupoBatch, and the same source toggle to the
  app's current run.  The run is reached through the SAME three functions,
  imported from BreakthroughTool (detectBreakthrough, extractFrontMarkers,
  decideNormalisation): one home, never a copy.  Example 5 starts a SECOND
  run of the same case at half the bed length and half the cells (the same
  cell size), to compare the length of unused bed of two beds.

  WHAT IS COMPUTED HERE.  The arithmetic of lubScaleupMath.ts is the method
  of the chapter (a trapezoid area over the data, a crossing read by
  interpolation, LUB = L(1 - t_b/t_st), the scale-up), the one labelled
  exception to "no physics in the browser".  The engine's own
  t_stoichiometric_<i>, integral_anchor_<i>, crossing times and
  retention_factor_<i> are printed beside it.

  THE LAB COLUMN'S PARAMETERS come from surfaces the case or the run
  publishes: L, u, eps and nCells from the case's flowsheetDict operation {}
  block, rho_b from the adsorbent record the case vendors (`rho_bulk`), c_in
  from the run's own anchor (decideNormalisation).  A parameter on none of
  them is NAMED as unavailable; nothing is defaulted.

  A MEASUREMENT enters through the open case: `constant/experimental/
  breakthrough.csv` (t_s,c_over_c0), drawn as markers beside the engine's
  curve and put through the SAME arithmetic, labelled measured.
\*---------------------------------------------------------------------------*/

import { useMemo, useState, type ReactNode } from "react";
import {
  Alert, Box, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import type { TrajectoryData } from "../../adapters/SolverAdapter.js";
import type { CaseFiles } from "../../case/types.js";
import { methodCase, useMethodRun, type ScalarOverride } from "../../case/methodRun.js";
import { useStore } from "../../state/store.js";
import { KnobNumber, PanelNote } from "./knobPanel.js";
import {
  LessonDocument, type LessonBlock, type LessonDoc, type Piece,
} from "./lessonDocument.js";
import { Plot, PLOT_COLORS, darkLayout } from "../plotting/plotly.js";
import {
  BREAKTHROUGH_KNOBS, BREAKTHROUGH_WITNESS, type BreakthroughKnobValues,
  type FrontMarkers, type KpiMap, decideNormalisation, defaultKnobValues,
  detectBreakthrough, extractFrontMarkers, knobOverrides,
} from "./BreakthroughTool.js";
import {
  LUB_SCALEUP_LIMITS, LUB_SCALEUP_OPENING, LUB_SCALEUP_QUIZ, LUB_SCALEUP_STEPS,
} from "./lubScaleupLesson.js";
import {
  type Curve, type LabColumn, type LubResult, type ScaleUpResult,
  type StoichiometricResult, MEASURED_CURVE_HEADER, MEASURED_CURVE_PATH,
  crossingTime, curveSegment, loadingFromCurve, loadingFromRetention,
  lubFromTimes, readBreakthroughCsv, readDeclaredCells, readLabColumn, scaleUp,
  stoichiometricTime, usedFractionByArea,
} from "./lubScaleupMath.js";
import { OriginMark, type EngineRun } from "./origin.js";

// ---- The sampling of the curve ------------------------------------------------
// The page reads t_b and t_st off the WRITTEN samples.  At the case's own 100 s
// the front is three samples wide and the page's LUB was 0.0211 m beside the
// engine's 0.0175 m; the engine writes 420 samples here (10 s at the default
// horizon) and the two agree within half a per cent.  The interval does not
// touch the integration: the engine's KPIs are the same to every digit.
const SAMPLES = 420;
export function sampledOverrides(values: BreakthroughKnobValues): ScalarOverride[] {
  const all = knobOverrides(values), end = all.find((o) => o.key === "endTime");
  return end === undefined ? all
    : [...all, { file: end.file, key: "writeInterval", value: end.value / SAMPLES }];
}

// ---- The design specifications ----------------------------------------------
// These three never touch the engine: the criterion is a specification, the
// service time and the design flow are the plant's requirements.  Their
// starting values are a design basis to begin from, not data about any column.

export interface DesignKnobs {
  /** c_out/c_in at which the bed is switched. */
  criterion: number;
  /** Required service time [s]. */
  tReq: number;
  /** Design feed volumetric flow [m3/s]. */
  Q: number;
}

export const DESIGN_KNOB_DEFAULTS: DesignKnobs = {
  criterion: 0.05, tReq: 10000, Q: 0.01,
};

// ---- One curve's full analysis ---------------------------------------------

export interface CurveAnalysis {
  label: "engine" | "measured";
  curve: Curve;
  tB: number | null;
  stoich: StoichiometricResult;
  lub: LubResult | null;
  /** The used fraction by the area above the curve up to t_b. */
  fUsedArea: number | null;
  scale: ScaleUpResult | null;
  /** q* implied by the curve's own balance; null when L, u, eps, rho_b or
   *  c_in is unavailable. */
  qCurve: number | null;
}

/**
 * Run the hand method on one curve.  Everything that needs a lab parameter
 * the case did not publish comes back null; the reasons live on `lab`.
 */
export function analyseCurve(
  label: "engine" | "measured", curve: Curve, knobs: DesignKnobs,
  lab: LabColumn, cIn: number | null,
): CurveAnalysis {
  const tB = crossingTime(curve, knobs.criterion);
  const stoich = stoichiometricTime(curve);
  const lub = tB !== null && lab.L !== null && stoich.tSt > 0
    ? lubFromTimes(tB, stoich.tSt, lab.L) : null;
  const fUsedArea = tB !== null && stoich.tSt > 0
    ? usedFractionByArea(curve, tB, stoich.tSt) : null;
  const scale = lub !== null && lab.L !== null && lab.u !== null
    ? scaleUp({ lLab: lab.L, tSt: stoich.tSt, lub: lub.lub, u: lab.u,
      tReq: knobs.tReq, Q: knobs.Q, rhoB: lab.rhoB })
    : null;
  const qCurve = cIn !== null && lab.L !== null && lab.u !== null
    && lab.eps !== null && lab.rhoB !== null && stoich.tSt > 0
    ? loadingFromCurve(cIn, lab.u, stoich.tSt, lab.eps, lab.L, lab.rhoB)
    : null;
  return { label, curve, tB, stoich, lub, fUsedArea, scale, qCurve };
}

// ---- One run, read ------------------------------------------------------------

/** A run whose outlet cannot be normalised: the reason, as the run gives it. */
export interface BlockedRun { blocked: true; unit: string; caption: string }

/** Everything the chapter reads from one fixed-bed run and its case. */
export interface RunView {
  blocked: false;
  unit: string;
  comp: string;
  caption: string;
  cIn: number;
  lab: LabColumn;
  nCells: number | null;
  markers: FrontMarkers;
  rF: number | null;
  qIso: number | null;
  qBar: number | null;
  integralAnchor: number | null;
  /** LUB from the engine's own KPIs, L (1 - t_5% / t_st); at f_b = 0.05 only. */
  lubKpi: number | null;
  engine: CurveAnalysis;
  measured: CurveAnalysis | null;
  measuredErr: string | null;
}

/**
 * Read one run: detect the breakthrough surfaces, anchor c_in, read the
 * declared column, and put the engine's curve (and the case's measured curve,
 * when it ships one) through the hand method.  null when the run publishes no
 * breakthrough surfaces.
 */
export function readRun(
  trajectory: TrajectoryData | undefined, kpis: KpiMap | undefined,
  files: CaseFiles | null, design: DesignKnobs,
): RunView | BlockedRun | null {
  if (!trajectory) return null;
  const detection = detectBreakthrough(Object.keys(trajectory.vars), kpis);
  if (!detection.active || detection.unit === null) return null;
  const unit = detection.unit;
  const unitKpis = kpis?.[unit];
  // One front: the first component (the witness has one).  A second adsorbate
  // would need a sizing decision this page does not make (limits).
  const comp = detection.components[0];
  const col = detection.outletColumns[0];
  if (comp === undefined || col === undefined) return null;
  const ys = trajectory.vars[col];
  if (ys === undefined || ys.length === 0) return null;

  // c_in from the run's own anchor -- the ONE normalisation decision.
  const last = ys[ys.length - 1];
  const norm = detection.concentrationBasis
    ? decideNormalisation(unitKpis, [comp], { [comp]: last ?? NaN })
    : { cIn: null, caption: "y_out mole-fraction basis: c_in cannot be "
        + "anchored (the anchor KPI is a concentration ratio), so the "
        + "curve cannot be normalised and the method cannot be run." };
  const cIn = norm.cIn?.[comp] ?? null;
  if (cIn === null) return { blocked: true, unit, caption: norm.caption };

  const num = (key: string): number | null => {
    const v = unitKpis?.[key];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };
  const engineCurve: Curve = { t: trajectory.t, f: ys.map((v) => v / cIn) };
  const lab = readLabColumn(files, unit);
  const markers = extractFrontMarkers(unitKpis, comp);
  const rF = num(`retention_factor_${comp}`);
  const qIso = rF !== null && lab.eps !== null && lab.rhoB !== null
    ? loadingFromRetention(rF, lab.eps, cIn, lab.rhoB) : null;
  const lubKpi = lab.L !== null && markers.t5 !== null && markers.tStoich !== null
    && markers.tStoich > 0
    ? lubFromTimes(markers.t5, markers.tStoich, lab.L).lub : null;

  const engine = analyseCurve("engine", engineCurve, design, lab, cIn);

  // The measured curve, when the case ships one.
  const csv = files?.extraFiles?.[MEASURED_CURVE_PATH];
  let measured: CurveAnalysis | null = null;
  let measuredErr: string | null = null;
  if (csv !== undefined) {
    try { measured = analyseCurve("measured", readBreakthroughCsv(csv), design, lab, cIn); }
    catch (e) { measuredErr = e instanceof Error ? e.message : String(e); }
  }

  return {
    blocked: false, unit, comp, caption: norm.caption, cIn, lab,
    nCells: readDeclaredCells(files, unit), markers, rF, qIso,
    qBar: num(`qbar_${comp}_final`), integralAnchor: num(`integral_anchor_${comp}`),
    lubKpi, engine, measured, measuredErr,
  };
}

/**
 * The overrides of the SECOND bed of Example 5: the knobs of the first, with
 * the bed length halved and the declared cells halved, so that the two beds
 * are integrated at the same cell size.  null when the first bed's cell count
 * is unknown or odd (no half-length bed has the same cell size then).
 */
export function halfBedOverrides(
  knobs: BreakthroughKnobValues, nCells: number | null,
): ScalarOverride[] | null {
  if (nCells === null) return null;
  const all = sampledOverrides(knobs);
  //  knobOverrides already sets the mesh from the bed length (one cell length for
  //  every bed); the half bed keeps that cell length, so it takes half the cells.
  const cells = all.find((o) => o.key === "nCells")?.value ?? nCells;
  if (cells % 2 !== 0) return null;
  const base = all.filter((o) => o.key !== "nCells");
  const length = base.find((o) => o.key === "L");
  if (length === undefined) return null;
  return [
    ...base.map((o) => (o === length ? { ...o, value: o.value / 2 } : o)),
    { file: length.file, key: "nCells", value: cells / 2 },
  ];
}

// ---- Display formatting -----------------------------------------------------

function fmt(v: number | null | undefined, digits = 5): string {
  return typeof v === "number" && Number.isFinite(v) ? v.toPrecision(digits) : "—";
}

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

const PROVENANCE =
  `Case ${BREAKTHROUGH_WITNESS}: 15 % CO2 in He on a zeolite-13X fixed bed, `
  + "integrated by choupoBatch in the browser at the values of the controls. "
  + "The sizing arithmetic is the page's, with the engine's own t_st and R_f "
  + "beside it.";

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

// ---- The tool ---------------------------------------------------------------

export function LubScaleupTool(): JSX.Element {
  const appResult = useStore((s) => s.runResult);
  const appFiles = useStore((s) => s.caseFiles);

  // ---- Source: the chapter's case vs the app's current run ------------------
  const hasAppTrajectory = appResult?.trajectory !== undefined;
  const [source, setSource] = useState<"classroom" | "current">("classroom");
  const src: "classroom" | "current" =
    hasAppTrajectory && source === "current" ? "current" : "classroom";

  // ---- Engine knobs (re-run) and design specifications (re-draw) ------------
  const [knobs, setKnobs] = useState<BreakthroughKnobValues>(defaultKnobValues);
  const [design, setDesign] = useState<DesignKnobs>(DESIGN_KNOB_DEFAULTS);
  const knobsKey = JSON.stringify(knobs);
  //  The engine runs when the page opens: nothing waits for a button.
  const { result: classroom, err, busy } = useMethodRun(
    src === "classroom" ? BREAKTHROUGH_WITNESS : null,
    sampledOverrides(knobs), knobsKey, "choupoBatch");

  const result = src === "current" ? appResult : classroom;
  const trajectory: TrajectoryData | undefined = result?.trajectory;
  const kpis: KpiMap | undefined = result?.kpis;

  // The case the run came from: the witness clone with the knobs written in
  // (the same clone the engine ran), or the app's open case.
  const files: CaseFiles | null = useMemo(() => {
    if (src === "current") return appFiles ?? null;
    try { return methodCase(BREAKTHROUGH_WITNESS, sampledOverrides(knobs)); }
    catch { return null; }
    // knobsKey is the change signal for `knobs`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, appFiles, knobsKey]);

  const read = useMemo(() => readRun(trajectory, kpis, files, design),
    [trajectory, kpis, files, design]);
  const view: RunView | null = read !== null && !read.blocked ? read : null;

  // ---- The second bed of Example 5: half the length, the same cell size ----
  //  It starts when the first run has been read (its unit names the mesh), so
  //  the two integrations follow one another.
  const nCellsDeclared = src === "classroom" && view !== null ? view.nCells : null;
  const halfOv = useMemo(
    () => (src === "classroom" ? halfBedOverrides(knobs, nCellsDeclared) : null),
    // knobsKey is the change signal for `knobs`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [src, knobsKey, nCellsDeclared]);
  const halfKey = `${knobsKey}|half|${nCellsDeclared ?? ""}`;
  const half = useMethodRun(
    halfOv !== null ? BREAKTHROUGH_WITNESS : null, halfOv ?? [], halfKey, "choupoBatch");
  const halfFiles: CaseFiles | null = useMemo(() => {
    if (halfOv === null) return null;
    try { return methodCase(BREAKTHROUGH_WITNESS, halfOv); }
    catch { return null; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [halfKey]);
  const halfRead = useMemo(
    () => readRun(half.result?.trajectory, half.result?.kpis, halfFiles, design),
    [half.result, halfFiles, design]);
  const halfView: RunView | null = halfRead !== null && !halfRead.blocked ? halfRead : null;

  // ---- Origin marks -----------------------------------------------------------
  const run: EngineRun | undefined = src === "classroom"
    ? { mode: "live", case: BREAKTHROUGH_WITNESS, busy, runKey: knobsKey } : undefined;
  const halfRun: EngineRun = { mode: "live", case: BREAKTHROUGH_WITNESS, busy: half.busy, runKey: halfKey };
  const engineMark = (note: string, r: EngineRun | undefined = run) => (
    <OriginMark of="engine" note={note} {...(r ? { run: r } : {})} />
  );
  const pageMark = (arithmetic: string, note?: string) => (
    <OriginMark of="page" {...(note ? { note } : {})} arithmetic={arithmetic} />
  );
  const SPEC = ["breakthrough criterion", "required service time", "design feed flow"] as const;

  // ---- The controls: source, design specifications, laboratory column -------
  const controls = (
    <>
      <OriginMark of="assumption" note="the laboratory column and the design specifications"
        set={["laboratory column", ...SPEC]} />
      {hasAppTrajectory && (
        <SegmentedControl size="xs" value={src} fullWidth
          onChange={(v) => setSource(v === "current" ? "current" : "classroom")}
          data={[
            { label: "Chapter case", value: "classroom" },
            { label: "Current run", value: "current" },
          ]} />
      )}
      <Text size="xs" fw={600} c="dimmed" tt="uppercase">design specifications (no engine run)</Text>
      <KnobNumber label="breakthrough criterion c_out/c_in"
        value={design.criterion} min={0.02} max={0.20} step={0.01} decimals={2}
        onChange={(v) => setDesign((d) => ({ ...d, criterion: v }))} />
      <KnobNumber label="required service time t_req [s]"
        value={design.tReq} min={100} max={200000} step={500}
        onChange={(v) => setDesign((d) => ({ ...d, tReq: v }))} />
      <KnobNumber label="design feed flow Q [m³/s]"
        value={design.Q} min={0.0001} max={10} step={0.005} decimals={4}
        onChange={(v) => setDesign((d) => ({ ...d, Q: v }))} />
      {src === "classroom" && (
        <>
          <Text size="xs" fw={600} c="dimmed" tt="uppercase" mt={6}>
            laboratory column (the engine re-runs)
          </Text>
          {busy && (
            <Group gap={6} wrap="nowrap" align="center">
              <Loader size="xs" />
              <Text size="xs" c="dimmed">integrating; a run takes seconds</Text>
            </Group>
          )}
          {BREAKTHROUGH_KNOBS.map((k) => (
            <KnobNumber key={k.id}
              label={k.unit ? `${k.label} [${k.unit}]` : k.label}
              value={knobs[k.id] ?? k.def} min={k.min} max={k.max} step={k.step}
              onChange={(v) => setKnobs((st) => ({ ...st, [k.id]: v }))} />
          ))}
          <PanelNote>{PROVENANCE}</PanelNote>
        </>
      )}
    </>
  );

  const engineAlert = src === "classroom" && err !== null ? (
    <Alert color="red" variant="light" title="Engine message, verbatim">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
        {err}
      </Text>
    </Alert>
  ) : null;

  /** What stands in an example while its run has no numbers. */
  const pending = (
    <Text size="sm" c="dimmed" data-example-pending="">
      {read !== null && read.blocked ? read.caption
        : src === "classroom" && err !== null ? "The engine's run failed; its message is at the head of the chapter."
        : src === "classroom" && (busy || classroom === null)
          ? "The numbers of this example are read from the engine's run and appear when it has finished."
        : src === "classroom"
          ? "The run finished without the breakthrough surfaces (c_out_ or y_out_ columns and the t_stoichiometric_* KPIs)."
        : "The current run is not a fixed-bed choupoBatch run with outlet tracking (c_out_ or y_out_ columns and the t_stoichiometric_* KPIs)."}
    </Text>
  );

  // ---- The figure ------------------------------------------------------------
  let plot: ReactNode = (
    <Box style={{ display: "flex", alignItems: "center", justifyContent: "center",
      padding: 12, minHeight: 200 }}>
      {src === "classroom" && err === null && (busy || classroom === null)
        ? (
          <Group gap="sm" wrap="nowrap" align="center">
            <Loader size="sm" />
            <Text size="sm" c="dimmed">the engine is integrating the laboratory column</Text>
          </Group>
        )
        : pending}
    </Box>
  );
  const cols: CurveAnalysis[] = view === null ? []
    : view.measured !== null ? [view.engine, view.measured] : [view.engine];
  if (view !== null) {
    const { engine, measured } = view;
    const tPlotEnd = engine.curve.t[engine.curve.t.length - 1] ?? 0;
    const traces: object[] = [];
    const shade = (a: CurveAnalysis, color: string, tag: string) => {
      if (a.tB === null) return;
      const used = curveSegment(a.curve, a.curve.t[0]!, a.tB);
      traces.push(
        { type: "scatter", mode: "lines", x: used.t, y: used.f, line: { width: 0 },
          hoverinfo: "skip", showlegend: false },
        { type: "scatter", mode: "lines", x: used.t, y: used.t.map(() => 1),
          line: { width: 0 }, fill: "tonexty", fillcolor: color.replace("A)", "0.22)"),
          name: `capacity used at t_b${tag}`, hoverinfo: "skip" },
      );
      if (a.stoich.tSt > a.tB) {
        const unused = curveSegment(a.curve, a.tB, Math.min(a.stoich.tSt, tPlotEnd));
        traces.push(
          { type: "scatter", mode: "lines", x: unused.t, y: unused.f, line: { width: 0 },
            hoverinfo: "skip", showlegend: false },
          { type: "scatter", mode: "lines", x: unused.t, y: unused.t.map(() => 1),
            line: { width: 0 }, fill: "tonexty", fillcolor: color.replace("A)", "0.45)"),
            name: `t_b to t_st${tag}`, hoverinfo: "skip" },
        );
      }
    };
    //  The curve comes first in the list and is drawn above the areas: the
    //  first of the traces that share a line style keeps the solid line, and
    //  the edges of the areas (width 0) are traces of the same style.
    traces.push({
      type: "scatter", mode: "lines", name: `engine c_out/c_in (${view.comp})`, zorder: 1,
      x: engine.curve.t, y: engine.curve.f, line: { color: PLOT_COLORS.accent, width: 2 },
    });
    shade(engine, "rgba(38,198,218,A)", "");
    if (measured !== null) {
      shade(measured, "rgba(255,183,77,A)", ", measured");
      traces.push({
        type: "scatter", mode: "markers", name: "measured c_out/c_in",
        x: measured.curve.t, y: measured.curve.f,
        marker: { color: PLOT_COLORS.warm, size: 6, symbol: "circle-open" },
      });
    }
    const vline = (x: number, color: string, dash: "solid" | "dash" | "dot") => ({
      type: "line" as const, yref: "paper" as const, x0: x, x1: x, y0: 0, y1: 1,
      line: { color, width: 1, dash },
    });
    const shapes: object[] = [];
    const annotations: object[] = [];
    const mark = (x: number | null, label: string, color: string,
      dash: "solid" | "dash" | "dot", yPaper: number, side: "left" | "right" = "right") => {
      if (x === null) return;
      shapes.push(vline(x, color, dash));
      annotations.push({ x, y: yPaper, yref: "paper", text: label, showarrow: false,
        xanchor: side === "right" ? "left" : "right", xshift: side === "right" ? 4 : -4,
        font: { size: 11, color } });
    };
    mark(engine.tB, "t_b (curve)", PLOT_COLORS.accent, "solid", 0.10, "left");
    mark(engine.stoich.tSt, "t_st (trapezoid)", PLOT_COLORS.accent, "dash", 0.20);
    mark(view.markers.tStoich, "t_st (engine KPI)", PLOT_COLORS.warm2, "dot", 0.30);
    if (measured !== null) {
      mark(measured.tB, "t_b (measured)", PLOT_COLORS.warm, "solid", 0.50);
      mark(measured.stoich.tSt, "t_st (measured)", PLOT_COLORS.warm, "dash", 0.60);
    }
    // The criterion, as a horizontal guide: t_b is where the curve meets it.
    shapes.push({ type: "line", xref: "paper", x0: 0, x1: 1, y0: design.criterion,
      y1: design.criterion, line: { color: PLOT_COLORS.grid, width: 1, dash: "dot" } });
    plot = (
      <Box style={{ minWidth: 0, height: 400 }}>
        <Plot
          data={traces}
          layout={{
            ...darkLayout,
            title: { text: `Breakthrough curve of ${view.unit}`,
              font: { ...darkLayout.font, size: 14 } },
            xaxis: { ...darkLayout.xaxis, title: { text: "t [s]" } },
            yaxis: { ...darkLayout.yaxis, title: { text: "c_out / c_in [-]" },
              range: [-0.02, 1.08] },
            legend: { ...darkLayout.legend, x: 0.02, y: 0.98, xanchor: "left" },
            shapes, annotations,
          }}
          useResizeHandler
          style={{ width: "100%", height: "100%" }}
        />
      </Box>
    );
  }

  // The measured-curve state.
  const measuredState = view === null ? null
    : view.measuredErr !== null
      ? `${MEASURED_CURVE_PATH} is present but could not be read: ${view.measuredErr}`
      : view.measured === null
        ? `Measured curve: none; the case ships no ${MEASURED_CURVE_PATH} `
          + `(header ${MEASURED_CURVE_HEADER}, # comments allowed, one row per `
          + "sample). When present it is drawn as markers and sized beside the "
          + "engine's curve, labelled measured."
        : `Measured curve read from ${MEASURED_CURVE_PATH}: `
          + `${view.measured.curve.t.length} samples, labelled measured.`;
  const incomplete = cols.filter((a) => !a.stoich.complete);

  const figure = (
    <Box data-demo="breakthrough-curve" p="xs" style={CARD}>
      {engineMark("the laboratory column integrated by choupoBatch; a measured curve, when the case ships one, is drawn as markers and labelled measured")}
      <Box mt={6} style={{ display: "grid", gap: 14,
        gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
        <Stack gap={8}>{controls}</Stack>
        {plot}
      </Box>
      <Stack gap={2} mt={4}>
        <Text size="xs" c="dimmed">
          Outlet concentration over feed concentration against time, at the declared
          constant u, P and T of the column. Light area: capacity used up to t_b; dark
          area: capacity between t_b and t_st, left unused at breakthrough. Solid vertical line: t_b; dashed line:
          t_st by the trapezoidal rule over the samples; dotted line: the engine&apos;s
          t_st = (L/u) R_f; horizontal line: the criterion.
        </Text>
        {view !== null && <Text size="xs" c="dimmed">{view.caption}</Text>}
        {measuredState !== null && <Text size="xs" c="dimmed">{measuredState}</Text>}
        {incomplete.length > 0 && (
          <Text size="xs" c="orange" data-incomplete-curve="">
            Incomplete data: {incomplete.map((a) => `the ${a.label} curve ends at `
              + `c_out/c_in = ${fmt(a.stoich.fEnd, 4)} (t = ${fmt(a.stoich.tEnd)} s)`)
              .join("; ")}, below 0.95. Its t_st is a lower bound: LUB is low, and
            L_es, which divides by t_st, is too long. The horizon (or the experiment)
            must be extended until the outlet reaches the feed value.
          </Text>
        )}
      </Stack>
    </Box>
  );

  // ---- The example tables --------------------------------------------------------
  const row = (label: string, cell: (a: CurveAnalysis) => string) => (
    <Table.Tr key={label}>
      <Table.Td>{label}</Table.Td>
      {cols.map((a) => <Table.Td key={a.label}>{cell(a)}</Table.Td>)}
    </Table.Tr>
  );
  const table = (rows: ReactNode) => (
    <Box style={{ overflowX: "auto" }}>
      <Table withTableBorder withColumnBorders style={{ fontSize: 12 }} verticalSpacing={2}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>quantity</Table.Th>
            {cols.map((a) => <Table.Th key={a.label}>{a.label} curve</Table.Th>)}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>{rows}</Table.Tbody>
      </Table>
    </Box>
  );
  const engineOnly = (v: number | null | undefined, digits = 5) =>
    (a: CurveAnalysis) => (a.label === "engine" ? fmt(v, digits) : "—");
  const sampling = view !== null && view.engine.curve.t.length > 1
    ? view.engine.curve.t[1]! - view.engine.curve.t[0]! : null;

  // ---- Example 1: the breakthrough time ---------------------------------------
  const exampleBreakthrough = (
    <Example n={1} title="Breakthrough time at the criterion">
      {engineMark("the outlet trajectory and the KPIs t_breakthrough_5pct, t_50, t_breakthrough_95pct")}
      {pageMark("t_b = t_k + (f_b − f_k)(t_{k+1} − t_k)/(f_{k+1} − f_k), on the two written samples that bracket f_b",
        "linear interpolation on the written samples")}
      {view === null ? pending : (
        <>
          {table(<>
            {row(`t_b at c_out/c_in = ${design.criterion}, from the written samples [s]`,
              (a) => (a.tB === null ? "not reached" : fmt(a.tB)))}
            {row("interval between written samples [s]",
              (a) => fmt(a.curve.t.length > 1 ? a.curve.t[1]! - a.curve.t[0]! : null, 4))}
            {row("engine KPI, crossing of 0.05 on the integration steps [s]", engineOnly(view.markers.t5, 6))}
            {row("engine KPI, crossing of 0.50 [s]", engineOnly(view.markers.t50, 6))}
            {row("engine KPI, crossing of 0.95 [s]", engineOnly(view.markers.t95, 6))}
          </>)}
          <Text size="sm">
            At the criterion 0.05 the first row and the engine&apos;s KPI are the same quantity;
            their difference is the interpolation across samples {fmt(sampling, 4)} s apart
            on a front that takes{" "}
            {view.markers.t5 !== null && view.markers.t95 !== null
              ? `${fmt(view.markers.t95 - view.markers.t5, 4)} s` : "—"} from 5 % to 95 %.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 2: the stoichiometric time ----------------------------------------
  const tStFromRf = view !== null && view.lab.L !== null && view.lab.u !== null && view.rF !== null
    ? (view.lab.L / view.lab.u) * view.rF : null;
  const exampleStoichiometric = (
    <Example n={2} title="Stoichiometric time by three evaluations">
      {engineMark("the KPIs t_stoichiometric, integral_anchor and retention_factor")}
      {pageMark("t_st = Σ ½ (t_{k+1} − t_k)[(1 − f_k) + (1 − f_{k+1})] over the written samples;  (L/u) R_f with L and u of the case",
        "the trapezoidal rule on the written samples")}
      {view === null ? pending : (
        <>
          {table(<>
            {row("t_st, trapezoid over the written samples [s]", (a) => fmt(a.stoich.tSt, 6))}
            {row("integrated from / to [s]; c_out/c_in at the last sample",
              (a) => `${fmt(a.stoich.t0, 4)} / ${fmt(a.stoich.tEnd)}; ${fmt(a.stoich.fEnd, 6)}`)}
            {row("engine KPI integral_anchor, trapezoid over the integration steps [s]",
              engineOnly(view.integralAnchor, 6))}
            {row("engine KPI t_stoichiometric = (L/u) R_f, before the run [s]",
              engineOnly(view.markers.tStoich, 6))}
            {row("(L/u) R_f from the case's L and u and the KPI R_f [s]", engineOnly(tStFromRf, 6))}
            {row("R_f, engine KPI retention_factor", engineOnly(view.rF, 6))}
            {row("share of the void term, ε/R_f",
              engineOnly(view.rF !== null && view.lab.eps !== null ? view.lab.eps / view.rF : null, 3))}
          </>)}
          <Text size="sm">
            The three evaluations of the engine&apos;s curve agree to the error of the quadrature
            and of the truncation at the last sample. Omitting the void term changes
            t_st by the share in the last row.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 3: the equilibrium loading --------------------------------------
  const exampleLoading = (
    <Example n={3} title="Equilibrium loading from the curve and from the isotherm">
      {engineMark("the KPIs retention_factor and qbar_final; c_in anchored by the run")}
      {pageMark("q*_curve = c_in (u t_st − ε L)/(ρ_b L);  q*_isotherm = (R_f − ε) c_in/ρ_b",
        "the solute balance up to t_st")}
      {view === null ? pending : (
        <>
          {table(<>
            {row("q*_curve from the balance [mol/kg]", (a) => fmt(a.qCurve))}
            {row("q*_isotherm from the engine's R_f [mol/kg]", () => fmt(view.qIso))}
            {row("qbar_final, bed-average loading at the end of the run [mol/kg]", () => fmt(view.qBar))}
            {row("c_in anchored by the run [mol/m³]", () => fmt(view.cIn))}
          </>)}
          <LabColumnNote lab={view.lab} />
        </>
      )}
    </Example>
  );

  // ---- Example 4: the length of unused bed ----------------------------------------
  const zoneKpi = view !== null && view.lab.L !== null && view.markers.t5 !== null
    && view.markers.t95 !== null && view.markers.tStoich !== null && view.markers.tStoich > 0
    ? view.lab.L * (view.markers.t95 - view.markers.t5) / view.markers.tStoich : null;
  const exampleLub = (
    <Example n={4} title="Length of unused bed of the laboratory column">
      {engineMark("the outlet trajectory; the KPIs t_breakthrough_5pct, t_breakthrough_95pct and t_stoichiometric")}
      <OriginMark of={["page", "assumption"]} note="L_lab is declared in the case"
        arithmetic="LUB = L_lab (1 − t_b/t_st);  f_used,A = ∫₀^{t_b} (1 − f) dt / t_st;  zone length = L_lab (t_95 − t_5)/t_st"
        set={["breakthrough criterion", "bed length L"]} />
      {view === null ? pending : (
        <>
          {table(<>
            {row("f_used = t_b / t_st", (a) => fmt(a.lub?.fUsed))}
            {row("f_used,A, by the area up to t_b", (a) => fmt(a.fUsedArea))}
            {row(`LUB = L_lab (1 − t_b/t_st) at c_out/c_in = ${design.criterion}, written samples [m]`,
              (a) => fmt(a.lub?.lub, 4))}
            {row("LUB from the engine's KPIs, at 0.05 [m]", engineOnly(view.lubKpi, 4))}
            {row("L_MTZ ≈ 2 LUB, symmetric front [m]", (a) => fmt(a.lub?.lMtz, 4))}
            {row("zone length between 5 % and 95 %, L_lab (t_95 − t_5)/t_st, engine KPIs [m]",
              engineOnly(zoneKpi, 4))}
            {row("L_lab, declared [m]", () => fmt(view.lab.L, 4))}
          </>)}
          <Text size="sm">
            The LUB from the written samples and the LUB from the KPIs differ by the sampling
            of Example 1. Twice the LUB from the KPIs against the zone length of the last
            KPI row measures the asymmetry of the front.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 5: two bed lengths ------------------------------------------------
  const cell = (v: RunView) => (v.lab.L !== null && v.nCells !== null ? v.lab.L / v.nCells : null);
  const pair = (label: string, f: (v: RunView) => string) => (
    <Table.Tr key={label}>
      <Table.Td>{label}</Table.Td>
      <Table.Td>{view !== null ? f(view) : "—"}</Table.Td>
      <Table.Td>{halfView !== null ? f(halfView) : "—"}</Table.Td>
    </Table.Tr>
  );
  const exampleTwoBeds = (
    <Example n={5} title="Length of unused bed at half the bed length">
      {src !== "classroom" ? (
        <Text size="sm" c="dimmed">
          This example runs the chapter case twice; it is not computed for the current run.
        </Text>
      ) : halfOv === null ? (
        <Text size="sm" c="dimmed">
          The second bed needs the declared cell count of the first (operation.nCells), even,
          so that half the length has the same cell size.
        </Text>
      ) : (
        <>
          {engineMark("a second run of the case: L halved, nCells halved, the other controls unchanged", halfRun)}
          {pageMark("LUB = L (1 − t_5% / t_st), on the engine's KPIs of each run")}
          {half.err !== null && (
            <Text size="xs" ff="monospace" c="red" style={{ whiteSpace: "pre-wrap" }}>{half.err}</Text>
          )}
          {view === null ? pending : (
            <>
              <Box style={{ overflowX: "auto" }}>
                <Table withTableBorder withColumnBorders style={{ fontSize: 12 }} verticalSpacing={2}>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>quantity</Table.Th>
                      <Table.Th>bed of the figure</Table.Th>
                      <Table.Th>{half.busy ? "half-length bed (integrating)" : "half-length bed"}</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {pair("L, declared [m]", (v) => fmt(v.lab.L, 4))}
                    {pair("nCells, declared", (v) => (v.nCells === null ? "—" : String(v.nCells)))}
                    {pair("cell size L/nCells [m]", (v) => fmt(cell(v), 4))}
                    {pair("t_st, engine KPI [s]", (v) => fmt(v.markers.tStoich, 6))}
                    {pair("t_b at 0.05, engine KPI [s]", (v) => fmt(v.markers.t5, 6))}
                    {pair("5 % to 95 %, engine KPIs [s]", (v) => fmt(
                      v.markers.t5 !== null && v.markers.t95 !== null ? v.markers.t95 - v.markers.t5 : null, 5))}
                    {pair("LUB from the engine's KPIs [m]", (v) => fmt(v.lubKpi, 5))}
                    {pair(`LUB at c_out/c_in = ${design.criterion}, written samples [m]`,
                      (v) => fmt(v.engine.lub?.lub, 4))}
                  </Table.Tbody>
                </Table>
              </Box>
              <Text size="sm">
                Equal LUB from the KPIs in the two columns is the constant pattern: the front
                had formed within the shorter bed. A larger LUB in the longer bed at equal
                cell size indicates a front still spreading; a smaller one, a half-length
                bed too short for the pattern to form before the outlet. The last row carries
                the sampling error of each run and is not a test of the pattern.
              </Text>
            </>
          )}
        </>
      )}
    </Example>
  );

  // ---- Example 6: the plant bed ---------------------------------------------------
  const exampleScaleUp = (
    <Example n={6} title="Plant bed for the service time and the design flow">
      {engineMark("the outlet trajectory the two times are read from")}
      <OriginMark of={["page", "assumption"]} note="the design specifications are set on this page"
        arithmetic="L_es = L_lab t_req/t_st;  L_full = L_es + LUB;  D = √(4Q/(π u));  m_ads = ρ_b (π D²/4) L_full"
        set={SPEC} />
      {view === null ? pending : (
        <>
          {table(<>
            {row(`L_es = L_lab · t_req / t_st, t_req = ${design.tReq} s [m]`, (a) => fmt(a.scale?.lEs))}
            {row("L_full = L_es + LUB [m]", (a) => fmt(a.scale?.lFull))}
            {row("η_bed = L_es / L_full", (a) => fmt(a.scale?.utilisation))}
            {row(`D = √(4Q/(πu)), Q = ${design.Q} m³/s, u = ${fmt(view.lab.u, 4)} m/s [m]`,
              (a) => fmt(a.scale?.D))}
            {row("m_ads = ρ_b (πD²/4) L_full [kg]", (a) => fmt(a.scale?.mAds))}
          </>)}
          <Text size="xs" c="dimmed">
            A dash marks an input the case does not publish; the note of Example 3 names it.
            The lengths hold for a constant pattern and for a plant bed with the adsorbent,
            particle size, feed composition, temperature, pressure, velocity and initial
            loading of the laboratory column. The pressure drop of the bed is not computed.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- The chapter: one section per quantity or method, titled by it ------------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: LUB_SCALEUP_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "breakthrough", title: LUB_SCALEUP_STEPS[0]!.title,
      pieces: [bench(figure), { kind: "step", n: 1 }, bench(exampleBreakthrough)] },
    section("stoichiometric-time", 2, bench(exampleStoichiometric)),
    section("loading", 3, bench(exampleLoading)),
    section("unused-bed", 4, bench(exampleLub)),
    section("constant-pattern", 5, bench(exampleTwoBeds)),
    section("scale-up", 6, bench(exampleScaleUp)),
    section("cycle", 7),
    section("failure", 8),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Scale-up of a fixed-bed adsorber by the length of unused bed",
    question: LUB_SCALEUP_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {view === null || view.engine.lub === null || view.engine.scale === null
            ? "The numbers of the laboratory column appear when the engine's run has finished."
            : `At the values of the controls: t_b = ${fmt(view.engine.tB, 4)} s at c_out/c_in = `
              + `${design.criterion}, t_st = ${fmt(view.engine.stoich.tSt, 4)} s, LUB = `
              + `${fmt(view.engine.lub.lub, 3)} m of ${fmt(view.lab.L, 3)} m; for `
              + `t_req = ${design.tReq} s, L_full = ${fmt(view.engine.scale.lFull, 4)} m.`}
        </Text>
        {engineMark("the outlet trajectory of the laboratory column")}
        <OriginMark of="page" arithmetic="LUB = L_lab (1 − t_b/t_st);  L_full = L_lab t_req/t_st + LUB" set={SPEC} />
      </Group>
    ),
    steps: LUB_SCALEUP_STEPS, quiz: LUB_SCALEUP_QUIZ, limits: LUB_SCALEUP_LIMITS,
    blocks,
  };
  return <LessonDocument tool="lub-scaleup" doc={doc} alerts={engineAlert} />;
}

/** Where each lab-column number came from, and which are unavailable. */
function LabColumnNote({ lab }: { lab: LabColumn }): JSX.Element {
  return (
    <Text size="xs" c="dimmed" mt={4}>
      Laboratory column, read from the case:{" "}
      L = {fmt(lab.L, 4)} m, u = {fmt(lab.u, 4)} m/s, ε = {fmt(lab.eps, 4)}
      {" "}(system/flowsheetDict, operation {"{}"} of the unit);{" "}
      ρ_b = {fmt(lab.rhoB, 4)} kg/m³
      {lab.rhoBSource ? ` (rho_bulk in ${lab.rhoBSource}` : ""}
      {lab.adsorbent && lab.rhoBSource ? `, adsorbent ${lab.adsorbent})` : lab.rhoBSource ? ")" : ""}.
      {lab.missing.length > 0 && (
        <>
          {" "}Unavailable, not defaulted:{" "}
          {lab.missing.map((m) => m).join("; ")}.
        </>
      )}
    </Text>
  );
}
