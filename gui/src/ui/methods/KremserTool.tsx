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
  Stagewise absorption and stripping (tool id `kremser`): a handbook chapter
  with a live engine (C535, docs/design/c535-handbook-chapter.md).

  The figure and its controls stand right after the opening paragraph and are
  drawn by the engine at once: the x-y diagram of the column set in the
  controls (the equilibrium line at the gas feed temperature, the stage points
  and the passing-stream points of the engine's profile), the Kremser curves
  of fraction absorbed against N with the engine's result on them, or the
  stage profile.  One section per quantity or method follows, each with a
  worked example built from the same engine run.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The absorber publishes the
  KPIs "stages", "L_in", "V_in", "L_over_V", "F_cleanGas", "F_richLiquid",
  "T_top", "T_bottom", "dT_rise", "nonIsothermal" and, per species of the gas
  feed, "A_"+name (L_in/(K V_in), K at the gas feed temperature), "K_"+name
  and "recovery_"+name, plus a per-stage profile (stage, T_K, y_i, x_i)
  (src/unitOperations/separation/Absorber.cpp).  The page's own arithmetic is
  the Kremser closed form and what follows from it, each marked as such:

      fraction(A, N) = (A^{N+1} - A) / (A^{N+1} - 1)      (A != 1)
                     = N / (N + 1)                         (A  = 1)

  its inverse for N, the minimum liquid-to-gas ratio K * fraction, the
  absorption factor that reproduces the engine's fraction, and the unit
  conversions.  Nothing else is computed in TypeScript.

  The stripper publishes "S_"+name, "V_over_L" and "dT_drop" instead of the
  A_* keys (Stripper.cpp), so this page serves ABSORBER runs only.  If the
  stripper ever mirrors A_*, extend findKremserUnits (the predicate).

  SELF-FEEDING (case/methodRun.ts): by default the page runs the engine
  itself, in the browser, on the bundled case
  `steady/absorption/absorber01_NH3_water` cloned with the control values
  written into its dicts and solved by the WASM choupoSolve.  The controls
  edit DECLARED dict scalars only (stages, the water/NH3/N2 feed flows, the
  two feed temperatures; applyScalarOverride throws on a missing or ambiguous
  key).  When the app's CURRENT run carries an absorber a source toggle
  offers it.

  The plotly bundle cannot load outside a browser ("self is not defined"), so
  the plot panes are React.lazy: the module top level stays importable by the
  node test runner (tests/kremserTool.test.ts, tests/kremserLesson.test.ts).
\*---------------------------------------------------------------------------*/

import { Suspense, lazy, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import {
  Alert, Box, Flex, Group, Loader, LoadingOverlay, SegmentedControl, Stack, Table,
  Text, Title,
} from "@mantine/core";

import type { RunResult, UnitProfile } from "../../adapters/SolverAdapter.js";
import { KnobField, KnobNumber, PanelNote } from "./knobPanel.js";
import { useMethodRun, type ScalarOverride } from "../../case/methodRun.js";
import { useStore } from "../../state/store.js";
import {
  KREMSER_LIMITS, KREMSER_OPENING, KREMSER_QUIZ, KREMSER_STEPS,
} from "./kremserLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { useNarrowViewport } from "./methodsChrome.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { kremserStages } from "./transferUnitMath.js";

// ---- The Kremser closed form (the authorized method geometry) --------------

/** Fraction of the solute absorbed by N equilibrium stages at constant
 *  absorption factor A = L/(K V).  The A = 1 removable singularity takes its
 *  textbook limit N/(N+1).  NaN for a non-positive A or N < 1 -- the engine
 *  publishes A = 0 as a "no K" placeholder and the caller skips it. */
export function kremserRecovery(A: number, N: number): number {
  if (!(A > 0) || !(N >= 1)) return NaN;
  if (Math.abs(A - 1) < 1e-9) return N / (N + 1);
  const Ap = Math.pow(A, N + 1);
  return (Ap - A) / (Ap - 1);
}

/** The recovery-vs-N curve for one A, N = 1..Nmax (integer stages). */
export function kremserCurve(A: number, Nmax = 20): { N: number[]; recovery: number[] } {
  const N: number[] = [];
  const recovery: number[] = [];
  for (let n = 1; n <= Nmax; ++n) {
    N.push(n);
    recovery.push(kremserRecovery(A, n));
  }
  return { N, recovery };
}

// ---- Activation: read the absorber's published KPIs ------------------------

export interface KremserComponent {
  name: string;
  /** absorption factor A = L/(K V), from the "A_"+name KPI (at the feed T). */
  A: number;
  /** reference K from the "K_"+name KPI, when published. */
  K?: number;
  /** the ENGINE's stagewise recovery, from the "recovery_"+name KPI. */
  recovery?: number;
  /** |recovery_KPI - Kremser(A, stages)| -- the lesson chip. */
  deviation?: number;
}

export interface KremserUnit {
  unit: string;
  stages: number;
  nonIsothermal: boolean;
  dTrise?: number;
  /** The unit's other published results, read by the worked examples; each
   *  is absent when the run did not publish it. */
  Lin?: number;          // L_in [kmol/s]
  Vin?: number;          // V_in [kmol/s]
  LoverV?: number;       // L_over_V
  FcleanGas?: number;    // F_cleanGas [kmol/s]
  FrichLiquid?: number;  // F_richLiquid [kmol/s]
  Ttop?: number;         // T_top [K]
  Tbottom?: number;      // T_bottom [K]
  components: KremserComponent[];
}

/** The activation predicate: a unit serves this tool when its KPI bag carries
 *  "stages" AND at least one "A_"+component key (the absorber's contract).
 *  A component whose A is not > 0 is skipped -- the engine publishes A = 0
 *  when it had no K for that solute, and a placeholder is not a datum. */
export function findKremserUnits(
  kpis: RunResult["kpis"] | undefined,
): KremserUnit[] {
  if (!kpis) return [];
  const out: KremserUnit[] = [];
  for (const [unit, bag] of Object.entries(kpis)) {
    const stages = bag["stages"];
    if (typeof stages !== "number" || !(stages >= 1)) continue;
    const components: KremserComponent[] = [];
    for (const key of Object.keys(bag).sort()) {
      if (!key.startsWith("A_")) continue;
      const A = bag[key];
      if (typeof A !== "number" || !(A > 0)) continue;
      const name = key.slice(2);
      const comp: KremserComponent = { name, A };
      const K = bag["K_" + name];
      if (typeof K === "number") comp.K = K;
      const recovery = bag["recovery_" + name];
      if (typeof recovery === "number") {
        comp.recovery = recovery;
        comp.deviation = Math.abs(recovery - kremserRecovery(A, stages));
      }
      components.push(comp);
    }
    if (components.length === 0) continue;
    const u: KremserUnit = {
      unit,
      stages,
      nonIsothermal: bag["nonIsothermal"] === 1,
      components,
    };
    const dT = bag["dT_rise"];
    if (typeof dT === "number") u.dTrise = dT;
    const num = (key: string): number | undefined => {
      const v = bag[key];
      return typeof v === "number" ? v : undefined;
    };
    const opt = { Lin: num("L_in"), Vin: num("V_in"), LoverV: num("L_over_V"),
      FcleanGas: num("F_cleanGas"), FrichLiquid: num("F_richLiquid"),
      Ttop: num("T_top"), Tbottom: num("T_bottom") };
    for (const [k, v] of Object.entries(opt)) if (v !== undefined) (u as unknown as Record<string, number>)[k] = v;
    out.push(u);
  }
  return out;
}

// ---- The page's arithmetic on the engine's results -------------------------

/** The solute the chapter's examples follow: of the species with a published
 *  recovery, the one with the largest absorption factor (the carrier gas has
 *  an A of its own, orders of magnitude smaller). */
export function keySolute(u: KremserUnit | undefined): KremserComponent | undefined {
  if (!u) return undefined;
  const withRecovery = u.components.filter((c) => c.recovery != null);
  const pool = withRecovery.length > 0 ? withRecovery : u.components;
  return pool.reduce<KremserComponent | undefined>(
    (best, c) => (best === undefined || c.A > best.A ? c : best), undefined);
}

/** Number of ideal stages by the Kremser equation for a fraction absorbed
 *  `phi` at absorption factor A, solute-free solvent.  The logarithm has one
 *  home on the GUI side (transferUnitMath.kremserStages).  NaN outside
 *  0 < phi < 1, for a non-positive A, and where phi >= A < 1 (out of reach). */
export function kremserStageCount(A: number, phi: number): number {
  if (!(A > 0) || !(phi > 0) || !(phi < 1)) return NaN;
  const n = kremserStages(phi, A);
  return n === null ? NaN : n;
}

/** The single absorption factor at which the Kremser equation returns the
 *  fraction `phi` on N stages: the closed form inverted by bisection (it
 *  rises monotonically with A).  NaN outside 0 < phi < 1 or N < 1. */
export function equivalentAbsorptionFactor(phi: number, N: number): number {
  if (!(phi > 0) || !(phi < 1) || !(N >= 1)) return NaN;
  let lo = 1e-9;
  let hi = 1e6;
  if (kremserRecovery(hi, N) < phi) return NaN;
  for (let i = 0; i < 200; ++i) {
    const mid = Math.sqrt(lo * hi);
    if (kremserRecovery(mid, N) < phi) lo = mid; else hi = mid;
  }
  return Math.sqrt(lo * hi);
}

/** The x-y diagram of one solute, from the engine's published stage profile.
 *  `x`, `y`: the liquid and the gas leaving each stage (equilibrium points).
 *  `opX`, `opY`: passing streams (x_j, y_{j+1}), the operating line as the
 *  engine's solution has it; the two end points are added only where the
 *  entering compositions are known to the page.  `stairX`, `stairY`: the
 *  staircase through both sets.  null when the profile lacks the columns. */
export interface XYDiagram {
  stage: number[]; x: number[]; y: number[];
  opX: number[]; opY: number[]; stairX: number[]; stairY: number[];
}
export function xyDiagram(
  p: UnitProfile | undefined, name: string,
  ends?: { x0?: number; yFeed?: number },
): XYDiagram | null {
  const x = p?.columns["x_" + name];
  const y = p?.columns["y_" + name];
  if (!p || !x || !y || x.length === 0 || x.length !== y.length) return null;
  const N = x.length;
  const stage = p.columns["stage"] ?? x.map((_, j) => j + 1);
  const opX: number[] = [];
  const opY: number[] = [];
  const stairX: number[] = [];
  const stairY: number[] = [];
  if (ends?.x0 != null) { opX.push(ends.x0); opY.push(y[0]!); }
  for (let j = 0; j < N - 1; ++j) { opX.push(x[j]!); opY.push(y[j + 1]!); }
  if (ends?.yFeed != null) { opX.push(x[N - 1]!); opY.push(ends.yFeed); }
  for (let j = 0; j < N; ++j) {
    const xAbove = j === 0 ? ends?.x0 : x[j - 1];
    if (xAbove != null) { stairX.push(xAbove); stairY.push(y[j]!); }
    stairX.push(x[j]!); stairY.push(y[j]!);
  }
  if (ends?.yFeed != null) { stairX.push(x[N - 1]!); stairY.push(ends.yFeed); }
  return { stage: [...stage], x: [...x], y: [...y], opX, opY, stairX, stairY };
}

/** The stage table of one solute: temperature, the two published mole
 *  fractions and their ratio, stage by stage. */
export interface StageRow { stage: number; T?: number; x: number; y: number; ratio: number }
export function stageRows(p: UnitProfile | undefined, name: string): StageRow[] {
  const d = xyDiagram(p, name);
  if (!d || !p) return [];
  const T = p.columns["T_K"];
  return d.x.map((xj, j) => {
    const row: StageRow = { stage: d.stage[j]!, x: xj, y: d.y[j]!, ratio: xj > 0 ? d.y[j]! / xj : NaN };
    const Tj = T?.[j];
    if (Tj !== undefined) row.T = Tj;
    return row;
  });
}

// ---- Stage profile, mapped to ProfilePlot's conventions --------------------

/** ProfilePlot's axis-split heuristic sends the column named exactly "T" to
 *  the right axis; the absorber publishes "T_K".  Same number, same unit
 *  (kelvin) -- renamed for DISPLAY only, so temperature does not flatten the
 *  mole-fraction traces onto one axis.  Everything else passes through. */
export function stageProfileForDisplay(p: UnitProfile): UnitProfile {
  const columns: { [name: string]: number[] } = {};
  for (const [k, v] of Object.entries(p.columns)) {
    columns[k === "T_K" ? "T" : k] = v;
  }
  return { ...p, columns };
}

// ---- Lazy plot panes -------------------------------------------------------
// plotly.js references `self` at load and dies under node; deferring the
// import to first render keeps this module importable by the test runner.

const N_MAX = 20;
const FAN_A = [0.5, 0.8, 1.0, 1.25, 1.5, 2.0];

const KremserFanPlot = lazy(async () => {
  const { Plot, PLOT_CONFIG, PLOT_COLORS, darkLayout } =
    await import("../plotting/plotly.js");
  type PlotData = ComponentProps<typeof Plot>["data"];

  function FanPlot({ unit }: { unit: KremserUnit }) {
    const narrow = useNarrowViewport();
    // Reference fan: the textbook A values, minus any that would overdraw a
    // component's ACTUAL A_i (the actual curve is the highlighted one).
    const actualA = unit.components.map((c) => c.A);
    const fan = FAN_A.filter((a) => actualA.every((b) => Math.abs(a - b) > 0.05));

    const traces: object[] = fan.map((A) => {
      const c = kremserCurve(A, N_MAX);
      return {
        type: "scatter" as const, mode: "lines" as const,
        name: `A = ${A.toFixed(2)}`,
        x: c.N, y: c.recovery,
        line: { color: PLOT_COLORS.axis, width: 1 },
        hovertemplate: "N=%{x}<br>recovery=%{y:.4f}<extra>A = " + A.toFixed(2) + "</extra>",
      };
    });

    unit.components.forEach((comp, i) => {
      const color = PLOT_COLORS.series[i % PLOT_COLORS.series.length];
      const c = kremserCurve(comp.A, N_MAX);
      traces.push({
        type: "scatter" as const, mode: "lines" as const,
        name: `Kremser · A_${comp.name} = ${comp.A.toFixed(3)}`,
        x: c.N, y: c.recovery,
        line: { color, width: 2.5 },
        hovertemplate: "N=%{x}<br>recovery=%{y:.4f}<extra>" + comp.name + "</extra>",
      });
      if (comp.recovery != null) {
        // The dotted riser at N = stages IS the deviation chip, drawn: from
        // the closed-form prediction down/up to the engine's actual recovery.
        traces.push({
          type: "scatter" as const, mode: "lines" as const,
          x: [unit.stages, unit.stages],
          y: [kremserRecovery(comp.A, unit.stages), comp.recovery],
          line: { color, width: 1.5, dash: "dot" as const },
          showlegend: false, hoverinfo: "skip" as const,
        });
        traces.push({
          type: "scatter" as const, mode: "markers" as const,
          name: `${comp.name} · engine, stage by stage`,
          x: [unit.stages], y: [comp.recovery],
          marker: { color, size: 12, symbol: "star" as const },
          hovertemplate: "N=%{x}<br>recovery=%{y:.4f}<extra>"
            + comp.name + " (engine)</extra>",
        });
      }
    });

    return (
      <Plot
        data={traces as PlotData}
        layout={{
          ...darkLayout,
          title: {
            text: `Kremser equation · ${unit.unit} · N = ${unit.stages} ideal stages`,
            font: { ...darkLayout.font, size: 14 },
          },
          xaxis: {
            ...darkLayout.xaxis,
            title: { text: "N, number of ideal stages" }, dtick: 2,
          },
          yaxis: {
            ...darkLayout.yaxis,
            title: { text: "fraction absorbed" }, range: [0, 1.02],
          },
          //  ON A PHONE THE LEGEND GOES UNDER THE PLOT (DEV.md 4c C112, point
          //  19): measured at 390 px, the in-plot legend's long trace names
          //  reached x = 438, past the screen's edge.
          legend: narrow
            ? { ...darkLayout.legend, orientation: "h" as const, x: 0, y: -0.22,
                xanchor: "left" as const, yanchor: "top" as const }
            : { ...darkLayout.legend, x: 0.98, y: 0.02, xanchor: "right" as const },
          ...(narrow ? { margin: { ...darkLayout.margin, b: 150 } } : {}),
          shapes: [{
            type: "line" as const, yref: "paper" as const,
            x0: unit.stages, x1: unit.stages, y0: 0, y1: 1,
            line: { color: PLOT_COLORS.grid, width: 1, dash: "dash" as const },
          }],
        }}
        config={PLOT_CONFIG}
        style={{ width: "100%", height: "100%" }}
        useResizeHandler
      />
    );
  }
  return { default: FanPlot };
});

const StageProfilePlot = lazy(() =>
  import("../plotting/ProfilePlot.js").then((m) => ({ default: m.ProfilePlot })));

/** The x-y diagram: the equilibrium line at the gas feed temperature (the
 *  engine's published K), the stage points and the passing-stream points of
 *  the engine's profile, and the staircase between them. */
const KremserXYPlot = lazy(async () => {
  const { Plot, PLOT_CONFIG, PLOT_COLORS, darkLayout } =
    await import("../plotting/plotly.js");
  type PlotData = ComponentProps<typeof Plot>["data"];

  function XYPlot({ unit, comp, diagram }: {
    unit: KremserUnit; comp: KremserComponent; diagram: XYDiagram;
  }) {
    const narrow = useNarrowViewport();
    const xMax = 1.12 * Math.max(...diagram.x, ...diagram.opX);
    const traces: object[] = [];
    if (comp.K != null && comp.K > 0) {
      traces.push({
        type: "scatter" as const, mode: "lines" as const,
        name: `equilibrium at the gas feed temperature, y = K x (K = ${comp.K.toPrecision(4)})`,
        x: [0, xMax], y: [0, comp.K * xMax],
        line: { color: PLOT_COLORS.axis, width: 1.5, dash: "dash" as const },
        hoverinfo: "skip" as const,
      });
    }
    if (diagram.stairX.length > 1) {
      traces.push({
        type: "scatter" as const, mode: "lines" as const,
        name: "stages",
        x: diagram.stairX, y: diagram.stairY,
        line: { color: PLOT_COLORS.grid, width: 1 },
        hoverinfo: "skip" as const,
      });
    }
    if (diagram.opX.length > 0) {
      traces.push({
        type: "scatter" as const, mode: "lines+markers" as const,
        name: "operating line: passing streams (x_j, y_j+1), engine",
        x: diagram.opX, y: diagram.opY,
        line: { color: PLOT_COLORS.series[1 % PLOT_COLORS.series.length], width: 2 },
        marker: { size: 6 },
        hovertemplate: "x=%{x:.5f}<br>y=%{y:.5f}<extra>passing streams</extra>",
      });
    }
    traces.push({
      type: "scatter" as const, mode: "lines+markers+text" as const,
      name: "equilibrium on the stages: (x_j, y_j) at T_j, engine",
      x: diagram.x, y: diagram.y,
      text: diagram.stage.map((s) => String(s)),
      textposition: "bottom right" as const,
      line: { color: PLOT_COLORS.series[0], width: 2 },
      marker: { size: 8 },
      hovertemplate: "stage %{text}<br>x=%{x:.5f}<br>y=%{y:.5f}<extra>leaving the stage</extra>",
    });
    return (
      <Plot
        data={traces as PlotData}
        layout={{
          ...darkLayout,
          title: {
            text: `${comp.name} · ${unit.unit} · N = ${unit.stages} ideal stages`,
            font: { ...darkLayout.font, size: 14 },
          },
          xaxis: {
            ...darkLayout.xaxis,
            title: { text: `x, mole fraction of ${comp.name} in the liquid` },
            range: [0, xMax], rangemode: "tozero" as const,
          },
          yaxis: {
            ...darkLayout.yaxis,
            title: { text: `y, mole fraction of ${comp.name} in the gas` },
            rangemode: "tozero" as const,
          },
          legend: narrow
            ? { ...darkLayout.legend, orientation: "h" as const, x: 0, y: -0.22,
                xanchor: "left" as const, yanchor: "top" as const }
            : { ...darkLayout.legend, x: 0.02, y: 0.98, xanchor: "left" as const,
                yanchor: "top" as const },
          ...(narrow ? { margin: { ...darkLayout.margin, b: 170 } } : {}),
        }}
        config={PLOT_CONFIG}
        style={{ width: "100%", height: "100%" }}
        useResizeHandler
      />
    );
  }
  return { default: XYPlot };
});

// ---- The chapter case and its controls ----------------------------------

/** The chapter case this page re-runs in the browser: the bundled-corpus
 *  identifier (`<category>/<subclass>/<shortName>` for the sub-classed steady
 *  category), exactly what tutorialByName resolves.  Ammonia absorbed from
 *  nitrogen by water, with the energy balance: the engine's stage-by-stage
 *  fraction absorbed lies below the closed form at the feed temperature. */
export const KREMSER_WITNESS = "steady/absorption/absorber01_NH3_water";

/** The knob values.  Each writes ONLY the NUMBER of a declared dict scalar;
 *  the unit word (kmol/h, K) stays in the witness file, so the values below
 *  are in the file's own units. */
export interface KremserKnobValues {
  /** theoretical stages -- flowsheetDict `operation { stages ...; }` */
  stages: number;
  /** solvent (water) feed [kmol/h] -- 0/solvent `water` */
  solventFlow: number;
  /** solvent feed temperature [K] -- 0/solvent `T` */
  solventT: number;
  /** gas-feed NH3 flow [kmol/h] -- 0/gasFeed `NH3` */
  nh3Flow: number;
  /** gas-feed N2 (inert carrier) flow [kmol/h] -- 0/gasFeed `N2` */
  n2Flow: number;
  /** gas feed temperature [K] -- 0/gasFeed `T` */
  gasT: number;
}

/** The witness's own authored values (feed gas 10 NH3 / 90 N2 kmol/h,
 *  water 150 kmol/h, both feeds 298.15 K, 6 stages) -- the chapter opens
 *  ON the tutorial, and overriding with these leaves the dicts byte-identical
 *  (pinned by the test). */
export const KREMSER_KNOB_DEFAULTS: KremserKnobValues = {
  stages: 6, solventFlow: 150, solventT: 298.15,
  nh3Flow: 10, n2Flow: 90, gasT: 298.15,
};

/** knob -> dict-scalar map.  Every key was verified UNIQUE in its witness
 *  file (no `occurrence` needed anywhere): `stages` appears once in
 *  flowsheetDict (the header prose mentions "$stages" only mid-comment, which
 *  the line-anchored override regex cannot match), `water`/`T` once in
 *  0/solvent, `NH3`/`N2`/`T` once in 0/gasFeed.  applyScalarOverride THROWS
 *  on a missing or ambiguous key, and the test resolves each entry against
 *  the real bundled raw text so a witness edit that breaks a knob fails CI,
 *  not the page. */
export function kremserOverrides(k: KremserKnobValues): ScalarOverride[] {
  return [
    { file: "system/flowsheetDict", key: "stages",
      value: Math.max(1, Math.round(k.stages)) },
    { file: "0/solvent", key: "water", value: k.solventFlow },
    { file: "0/solvent", key: "T", value: k.solventT },
    { file: "0/gasFeed", key: "NH3", value: k.nh3Flow },
    { file: "0/gasFeed", key: "N2", value: k.n2Flow },
    { file: "0/gasFeed", key: "T", value: k.gasT },
  ];
}

const KNOB_FIELDS: {
  id: keyof KremserKnobValues; label: string;
  min: number; max: number; step: number; decimals: number;
}[] = [
  { id: "stages", label: "Ideal stages N", min: 1, max: 30, step: 1, decimals: 0 },
  { id: "solventFlow", label: "Solvent: water [kmol/h]", min: 1, max: 2000, step: 10, decimals: 1 },
  { id: "nh3Flow", label: "Gas feed: NH3 [kmol/h]", min: 0.1, max: 500, step: 1, decimals: 1 },
  { id: "n2Flow", label: "Gas feed: N2 [kmol/h]", min: 1, max: 2000, step: 10, decimals: 1 },
  { id: "gasT", label: "Gas feed T [K]", min: 274, max: 360, step: 1, decimals: 2 },
  { id: "solventT", label: "Solvent feed T [K]", min: 274, max: 360, step: 1, decimals: 2 },
];

// The knob panel's fold and width are the PANEL's (ui/methods/knobPanel.tsx),
// under the one key the preference registry owns.  This file used to carry its
// own read/write pair around localStorage -- one of four such copies, each with
// its own key.

// ---- The chapter ------------------------------------------------------------

type Source = "classroom" | "current";
type Pane = "xy" | "fan" | "profile";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const fx = (v: number | null | undefined, d: number): string =>
  v == null || !Number.isFinite(v) ? "n/a" : v.toFixed(d);
const fp = (v: number | null | undefined, sig = 4): string =>
  v == null || !Number.isFinite(v) ? "n/a"
    : v !== 0 && (Math.abs(v) < 1e-3 || Math.abs(v) >= 1e6) ? v.toExponential(sig - 1)
      : String(Number(v.toPrecision(sig)));
/** kmol/s (the engine's unit) to kmol/h. */
const perHour = (v: number | undefined): number | undefined => (v == null ? undefined : 3600 * v);

export function KremserTool(): JSX.Element {
  const runResult = useStore((s) => s.runResult);
  const currentUnits = useMemo(
    () => findKremserUnits(runResult?.kpis), [runResult]);

  const [source, setSource] = useState<Source>("classroom");
  const [knobs, setKnobs] = useState<KremserKnobValues>(KREMSER_KNOB_DEFAULTS);
  const [unitName, setUnitName] = useState<string>("");
  const [pane, setPane] = useState<Pane>("xy");

  // The control values ARE the override spec; the stable JSON is the change
  // signal useMethodRun debounces on.  Passing null in "Current run" mode
  // idles the page's own engine run.
  const overridesKey = JSON.stringify(knobs);
  const overrides = useMemo(() => kremserOverrides(knobs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [overridesKey]);
  const classroom = useMethodRun(
    source === "classroom" ? KREMSER_WITNESS : null,
    overrides, overridesKey, "choupoSolve");

  const result = source === "current" ? runResult : classroom.result;
  const units = useMemo(() => findKremserUnits(result?.kpis), [result]);
  const active = units.find((u) => u.unit === unitName) ?? units[0];
  const profile = result?.profiles?.find((p) => p.unit === active?.unit);
  const key = keySolute(active);

  // The toggle appears when the app's current run has an absorber, and stays
  // while the reader is on "Current run", so a cleared run leaves a way back.
  const showSourceToggle = currentUnits.length > 0 || source === "current";
  const busy = source === "classroom" && classroom.busy;

  /** Where the live numbers come from: the page's own run, or the app's. */
  const run: EngineRun | undefined = source === "classroom"
    ? { mode: "live", case: KREMSER_WITNESS, responds: KNOB_FIELDS.map((f) => f.label), busy, runKey: overridesKey }
    : undefined;
  const liveMark = (what: string): JSX.Element => source === "classroom"
    ? <OriginMark of={["engine", "assumption"]} run={run} set={[what]} />
    : <OriginMark of="engine" note="the absorber of the app's current run" />;
  const SIX = "the six values of the column";

  // The entering compositions the page knows: in the chapter case the solvent
  // is water alone and the gas feed is the two flows set in the controls.
  const ends = source === "classroom" && key?.name === "NH3"
    ? { x0: 0, yFeed: knobs.nh3Flow / (knobs.nh3Flow + knobs.n2Flow) }
    : undefined;
  const diagram = useMemo(
    () => (key ? xyDiagram(profile, key.name, ends) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile, key?.name, ends?.yFeed]);
  const rows = useMemo(() => (key ? stageRows(profile, key.name) : []), [profile, key?.name]);

  const fallback = (
    <Group gap={8} p="md">
      <Loader size="sm" />
      <Text size="sm" c="dimmed">loading the plot…</Text>
    </Group>
  );

  /* The controls: the source, the absorber, the plot and the six values of
     the column.  Beside the figure on a wide screen, under it on a narrow one. */
  const controls = (
    <Stack gap={8}>
      <OriginMark of="assumption" set={[`${SIX} below`]} />
      {showSourceToggle && (
        <SegmentedControl size="xs" value={source} fullWidth
          onChange={(v) => setSource(v as Source)}
          data={[
            { label: "Chapter case", value: "classroom" },
            { label: "Current run", value: "current" },
          ]} />
      )}
      {active && units.length > 1 && (
        <KnobField label="absorber">
          <SegmentedControl size="xs" value={active.unit} fullWidth
            onChange={setUnitName}
            data={units.map((u) => ({ label: u.unit, value: u.unit }))} />
        </KnobField>
      )}
      <KnobField label="plot">
        <SegmentedControl size="xs" value={pane} fullWidth
          onChange={(v) => setPane(v as Pane)}
          data={[
            { label: "x–y", value: "xy" },
            { label: "Kremser", value: "fan" },
            { label: "Stages", value: "profile" },
          ]} />
      </KnobField>
      {source === "classroom" && (
        <>
          {KNOB_FIELDS.map((f) => (
            <KnobNumber key={f.id} label={f.label} value={knobs[f.id]}
              min={f.min} max={f.max} step={f.step} decimals={f.decimals}
              onChange={(v) => setKnobs({ ...knobs, [f.id]: v })} />
          ))}
          <PanelNote>
            Case <code>{KREMSER_WITNESS}</code>, solved in this browser by choupoSolve
            with the six values above written into its dictionaries.  Pressure
            101 325 Pa; solvent: water alone; gas feed: ammonia and nitrogen.
          </PanelNote>
        </>
      )}
    </Stack>
  );

  /* The engine's message, verbatim, where it does not solve the column set in
     the controls.  Nothing is rephrased. */
  const engineMessage = source === "classroom" && classroom.err ? (
    <Alert color="red" variant="light" title="choupoSolve (WASM)">
      <Text size="sm" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
        {classroom.err}
      </Text>
    </Alert>
  ) : null;

  const CAPTIONS: Record<Pane, string> = {
    xy: "Abscissa: mole fraction of the solute in the liquid, x.  Ordinate: mole fraction of "
      + "the solute in the gas, y.  Numbered points: the two streams leaving each ideal stage "
      + "(stage 1 at the top).  Dashed: the equilibrium line at the gas feed temperature.",
    fan: "Abscissa: number of ideal stages N.  Ordinate: fraction of the solute absorbed.  "
      + "Curves: the Kremser equation at fixed absorption factor A, the heavy ones at the A the "
      + "engine publishes.  Star: the engine's stage-by-stage result.",
    profile: "Abscissa: stage, 1 at the top.  Left ordinate: mole fractions in the gas (y) and "
      + "in the liquid (x).  Right ordinate: stage temperature, K.",
  };

  const plot = active && pane === "xy" && key && diagram ? (
    <Suspense fallback={fallback}>
      <KremserXYPlot unit={active} comp={key} diagram={diagram} />
    </Suspense>
  ) : active && pane === "fan" ? (
    <Suspense fallback={fallback}>
      <KremserFanPlot unit={active} />
    </Suspense>
  ) : active && pane === "profile" && profile ? (
    <Suspense fallback={fallback}>
      <StageProfilePlot profiles={[stageProfileForDisplay(profile)]} />
    </Suspense>
  ) : active ? (
    <Box p="xl">
      <Text c="dimmed" size="sm">
        This run published no per-stage profile for <strong>{active.unit}</strong>; the
        absorber writes one (stage, T_K, y_i, x_i) on every solve.  The Kremser plot
        needs only the published A and N.
      </Text>
    </Box>
  ) : !classroom.err && !busy && classroom.result ? (
    <Box p="xl">
      <Text c="dimmed" size="sm" maw={560}>
        The run finished without an absorber that publishes <code>stages</code> and{" "}
        <code>A_*</code>; the engine log is in the Run workspace.
      </Text>
    </Box>
  ) : source === "classroom" && !classroom.err ? (
    <Group gap={8} p="xl" wrap="nowrap">
      <Loader size="sm" />
      <Text size="sm" c="dimmed">running absorber01_NH3_water in this browser…</Text>
    </Group>
  ) : null;

  // ---- The figure: the plot with its controls, or (inside "Current run" with
  // no absorber in the app's run) the statement of what is needed. ------------
  const figure = source === "current" && !active ? (
    <Stack gap="md" data-kremser-empty="">
      <Box style={{ maxWidth: 280 }}>{controls}</Box>
      <Text size="sm" c="dimmed" maw={620}>
        No absorber in this run.  The diagrams are drawn from a solved{" "}
        <strong>absorber</strong> unit, whose results carry <code>stages</code> and, per
        species, <code>A_&lt;component&gt;</code> (A = L/(K·V)); the case{" "}
        <code>{KREMSER_WITNESS}</code> is one.  A stripper publishes{" "}
        <code>S_&lt;component&gt;</code> = K·V/L instead and is not read here.  With the
        source <strong>Chapter case</strong> the page runs that case itself, in the browser.
      </Text>
    </Stack>
  ) : (
    <Stack gap="xs" data-kremser-bench="">
      <Flex direction={{ base: "column", sm: "row-reverse" }} gap={14} align="flex-start">
        <Box w="100%" style={{ flex: "1 1 auto", minWidth: 0 }}>
          <Text size="sm" data-chart-caption="">{CAPTIONS[pane]}</Text>
          <Box pos="relative" style={{ minWidth: 0, height: 430 }}>
            <LoadingOverlay visible={busy && !!active} zIndex={5}
              overlayProps={{ blur: 1 }} loaderProps={{ children: fallback }} />
            {plot}
          </Box>
          {source === "classroom"
            ? <OriginMark of={["engine", "assumption"]} run={run} set={[SIX]}
                note="the stage points, K, A and the fraction absorbed are the absorber solved in this browser (choupoSolve)" />
            : <OriginMark of="engine" note="the stage points, K, A and the fraction absorbed are the absorber of the app's current run" />}
          <OriginMark of="page"
            arithmetic="Kremser equation: fraction = (A^(N+1) − A)/(A^(N+1) − 1), or N/(N+1) at A = 1, at the engine's A; equilibrium line y = K·x with the engine's K; gas feed mole fraction = NH3/(NH3 + N2) of the flows set"
            note="the Kremser curves, the dashed equilibrium line and the feed end of the operating line" />
        </Box>
        <Box w={{ base: "100%", sm: 250 }} style={{ flexShrink: 0 }}>{controls}</Box>
      </Flex>
      {engineMessage}
      {active && key && (
        <Text size="xs" c="dimmed" data-kremser-results="">
          {active.unit} · N = {active.stages} · L/V {fp(active.LoverV)}
          {" "}· {key.name}: K {fp(key.K)} at the gas feed temperature, A {fp(key.A)}
          {" "}· fraction absorbed, engine {fx(key.recovery, 4)}
          {" "}· Kremser equation at that A {fx(kremserRecovery(key.A, active.stages), 4)}
          {active.nonIsothermal && active.dTrise != null
            ? ` · energy balance solved, liquid temperature rise ${fx(active.dTrise, 1)} K`
            : " · solved at one temperature"}
        </Text>
      )}
    </Stack>
  );

  const pending = (
    <Text size="sm" c="dimmed" data-example-pending="">
      The numbers of this example appear when the engine has solved the column.
    </Text>
  );
  const ready = active && key ? { u: active, k: key } : null;
  const phi = key?.recovery;
  const N = active?.stages ?? NaN;
  const kremser = key && active ? kremserRecovery(key.A, active.stages) : NaN;

  // ---- Example 1: the fraction absorbed and the four streams ----------------
  const exampleColumn = (
    <Example n={1} title="Fraction absorbed in the column of the controls">
      {liveMark(SIX)}
      <OriginMark of="page" arithmetic="kmol/h = 3600 × the engine's kmol/s; per cent = 100 × fraction" />
      {ready ? (
        <Text size="sm" data-example-column="">
          The absorber {ready.u.unit} has {ready.u.stages} ideal stages.  The gas feed
          is {fx(perHour(ready.u.Vin), 2)} kmol/h and the solvent {fx(perHour(ready.u.Lin), 2)} kmol/h.
          The engine&apos;s stage-by-stage solution gives a clean gas
          of {fx(perHour(ready.u.FcleanGas), 3)} kmol/h and a rich liquid
          of {fx(perHour(ready.u.FrichLiquid), 3)} kmol/h, and a fraction absorbed
          φ = {fx(phi, 4)} for {ready.k.name} ({fx(phi == null ? undefined : 100 * phi, 1)} % of
          the {ready.k.name} of the gas feed leaves in the liquid).
          {ready.u.components.filter((c) => c.name !== ready.k.name && c.recovery != null).map((c) =>
            ` For ${c.name} the engine reports a fraction absorbed of ${fp(c.recovery)}.`).join("")}
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 2: K at the feed temperature and the stage compositions ------
  const exampleEquilibrium = (
    <Example n={2} title="Equilibrium ratio at the feed temperature and on the stages">
      {liveMark(SIX)}
      <OriginMark of="page" arithmetic="y/x = published gas mole fraction ÷ published liquid mole fraction, on each stage" />
      {ready ? (
        <>
          <Text size="sm" data-example-equilibrium="">
            At the temperature of the gas feed{source === "classroom" ? ` (${fx(knobs.gasT, 2)} K)` : ""} the
            engine&apos;s equilibrium ratio of {ready.k.name} is K = {fp(ready.k.K)}.  The table gives
            the two streams leaving each stage.  Their ratio y/x follows the stage temperature, as
            Henry&apos;s constant does.  It is the K of the stage multiplied by a factor slightly
            above one, (L<sub>j</sub>/L)(V/V<sub>j</sub>): the published mole fractions refer to the
            flows of the stage, the engine&apos;s stage variables to the entering flows (see
            Operating line).
          </Text>
          {rows.length > 0 ? (
            <Table withTableBorder={false} verticalSpacing={2} fz="sm" maw={520} data-stage-table="">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>stage</Table.Th><Table.Th>T, K</Table.Th>
                  <Table.Th>x</Table.Th><Table.Th>y</Table.Th><Table.Th>y/x</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map((r) => (
                  <Table.Tr key={r.stage}>
                    <Table.Td>{r.stage}</Table.Td><Table.Td>{fx(r.T, 2)}</Table.Td>
                    <Table.Td>{fx(r.x, 5)}</Table.Td><Table.Td>{fx(r.y, 5)}</Table.Td>
                    <Table.Td>{fx(r.ratio, 3)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          ) : (
            <Text size="sm" c="dimmed">This run published no stage profile for {ready.k.name}.</Text>
          )}
        </>
      ) : pending}
    </Example>
  );

  // ---- Example 3: the solute balance over the column -------------------------
  const first = rows[0];
  const last = rows[rows.length - 1];
  const gasOut = first && active?.FcleanGas != null ? 3600 * active.FcleanGas * first.y : undefined;
  const liqOut = last && active?.FrichLiquid != null ? 3600 * active.FrichLiquid * last.x : undefined;
  const exampleBalance = (
    <Example n={3} title="Solute balance over the column">
      {liveMark(SIX)}
      <OriginMark of="page" arithmetic="solute in the clean gas = F_cleanGas × y of stage 1; solute in the rich liquid = F_richLiquid × x of stage N; kmol/h = 3600 × kmol/s; fraction = solute in the rich liquid ÷ solute fed" />
      {ready && gasOut !== undefined && liqOut !== undefined ? (
        <Text size="sm" data-example-balance="">
          The clean gas carries {fx(gasOut, 4)} kmol/h of {ready.k.name} and the rich
          liquid {fx(liqOut, 4)} kmol/h: {fx(gasOut + liqOut, 4)} kmol/h in all.
          {ends
            ? ` The gas feed set in the controls brings ${fx(knobs.nh3Flow, 4)} kmol/h and the solvent none: the balance closes to ${fp(Math.abs(gasOut + liqOut - knobs.nh3Flow), 2)} kmol/h, and the solute in the rich liquid is ${fx(liqOut / knobs.nh3Flow, 4)} of the solute fed, the engine's fraction absorbed (${fx(phi, 4)}).`
            : ""}
          {" "}The slope of the operating line in the engine&apos;s variables is
          L/V = {fp(ready.u.LoverV)}, the ratio of the two entering streams.
        </Text>
      ) : ready ? (
        <Text size="sm" c="dimmed">This run published no stage profile for {ready.k.name}.</Text>
      ) : pending}
    </Example>
  );

  // ---- Example 4: the minimum liquid-to-gas ratio ----------------------------
  const ratioMin = key?.K != null && phi != null ? key.K * phi : undefined;
  const exampleMinimum = (
    <Example n={4} title="Minimum liquid-to-gas ratio for the fraction absorbed">
      {liveMark(SIX)}
      <OriginMark of="page" arithmetic="(L/V)min = K × φ, for a solute-free solvent and straight lines; multiple = (L/V) ÷ (L/V)min"
        note="K is the engine's value at the gas feed temperature" />
      {ready && ratioMin !== undefined && ready.u.LoverV != null ? (
        <Text size="sm" data-example-minimum="">
          The engine&apos;s column absorbs φ = {fx(phi, 4)} of the {ready.k.name}.  On straight
          lines at the feed temperature, K = {fp(ready.k.K)}, that fraction needs at least
          (L/V)<sub>min</sub> = K φ = {fp(ratioMin)}.  The column operates
          at L/V = {fp(ready.u.LoverV)}, {fp(ready.u.LoverV / ratioMin, 3)} times that minimum.
          {ready.u.nonIsothermal
            ? " The stages of this column are warmer than the feed, so their K is larger and the true minimum for this fraction is higher than the value computed at the feed temperature."
            : ""}
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 5: A and S of every species of the gas feed -------------------
  const exampleFactors = (
    <Example n={5} title="Absorption and stripping factors of the species of the gas feed">
      {liveMark(SIX)}
      <OriginMark of="page" arithmetic="(L/V)/K = L_over_V ÷ K, to compare with the published A; S = 1/A" />
      {ready ? (
        <>
          <Text size="sm" data-example-factors="">
            With L/V = {fp(ready.u.LoverV)} (total entering flows) and K at the gas feed
            temperature, the engine publishes an absorption factor for each species of the gas
            feed.  A species with A far below one stays in the gas at any number of stages.
          </Text>
          <Table withTableBorder={false} verticalSpacing={2} fz="sm" maw={620} data-factor-table="">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>species</Table.Th><Table.Th>K (engine)</Table.Th>
                <Table.Th>A (engine)</Table.Th><Table.Th>(L/V)/K</Table.Th>
                <Table.Th>S = 1/A</Table.Th><Table.Th>fraction absorbed (engine)</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {ready.u.components.map((c) => (
                <Table.Tr key={c.name}>
                  <Table.Td>{c.name}</Table.Td><Table.Td>{fp(c.K)}</Table.Td>
                  <Table.Td>{fp(c.A)}</Table.Td>
                  <Table.Td>{fp(c.K != null && ready.u.LoverV != null ? ready.u.LoverV / c.K : undefined)}</Table.Td>
                  <Table.Td>{fp(1 / c.A)}</Table.Td><Table.Td>{fp(c.recovery)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </>
      ) : pending}
    </Example>
  );

  // ---- Example 6: the Kremser fraction against the stage-by-stage one --------
  const exampleFraction = (
    <Example n={6} title="Fraction absorbed: Kremser equation and stage-by-stage solution">
      {liveMark(SIX)}
      <OriginMark of="page" arithmetic="fraction = (A^(N+1) − A)/(A^(N+1) − 1), or N/(N+1) at A = 1, with the engine's A and N; difference = Kremser fraction − engine's fraction" />
      {ready && phi != null ? (
        <Text size="sm" data-example-fraction="">
          For {ready.k.name}, A = {fp(ready.k.A)} and N = {ready.u.stages}: the Kremser
          equation gives a fraction absorbed of {fx(kremser, 4)}.  The engine&apos;s
          stage-by-stage solution gives {fx(phi, 4)}, a difference of {fx(kremser - phi, 4)}.
          {ready.u.nonIsothermal
            ? ` The engine solved the energy balance: the liquid leaves ${fx(ready.u.dTrise, 2)} K warmer than the solvent entered, and K on the stages is above the feed-temperature value used in A.`
            : " The engine solved this column at one temperature, the mean of the two feed temperatures; A is taken at the gas feed temperature, and the two fractions differ only if the feed temperatures differ."}
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 7: the number of stages by the Kremser equation ---------------
  const stagesK = key && phi != null ? kremserStageCount(key.A, phi) : NaN;
  const exampleStages = (
    <Example n={7} title="Number of ideal stages by the Kremser equation">
      {liveMark(SIX)}
      <OriginMark of="page" arithmetic="N = ln[(1/(1 − φ))(1 − 1/A) + 1/A] / ln A, solute-free solvent; φ the engine's fraction absorbed, A the engine's absorption factor" />
      {ready && phi != null ? (
        Number.isFinite(stagesK) ? (
          <Text size="sm" data-example-stages="">
            The engine&apos;s column absorbs φ = {fx(phi, 4)} of the {ready.k.name} on {ready.u.stages} ideal
            stages.  At A = {fp(ready.k.A)} the Kremser equation reaches the same fraction
            in N = {fx(stagesK, 2)} stages, {Math.max(1, Math.ceil(stagesK - 1e-9))} in a column.
            The two counts are equal only where one absorption factor describes every stage.
          </Text>
        ) : (
          <Text size="sm" data-example-stages="">
            The engine&apos;s column absorbs φ = {fx(phi, 4)} of the {ready.k.name}.  At
            A = {fp(ready.k.A)} the Kremser equation gives no number of stages for that fraction: the
            argument of its logarithm is not positive.
          </Text>
        )
      ) : pending}
    </Example>
  );

  // ---- Example 8: the temperature profile ------------------------------------
  const hottest = rows.reduce<StageRow | undefined>(
    (m, r) => (r.T !== undefined && (m?.T === undefined || r.T > m.T) ? r : m), undefined);
  const exampleProfile = (
    <Example n={8} title="Temperature profile of the column">
      {liveMark(SIX)}
      <OriginMark of="page" arithmetic="highest stage temperature = maximum of the published profile" />
      {ready ? (
        ready.u.nonIsothermal ? (
          <Text size="sm" data-example-profile="">
            The engine solved the solute and energy balances together (nonIsothermal 1).
            {source === "classroom"
              ? ` The solvent enters at ${fx(knobs.solventT, 2)} K and the gas at ${fx(knobs.gasT, 2)} K.`
              : ""}
            {" "}Stage 1, at the top, is at {fx(ready.u.Ttop, 2)} K and
            stage {ready.u.stages}, at the bottom, at {fx(ready.u.Tbottom, 2)} K; the liquid leaves
            {" "}{fx(ready.u.dTrise, 2)} K warmer than it entered.
            {hottest ? ` The highest temperature of the profile is ${fx(hottest.T, 2)} K, on stage ${hottest.stage}.` : ""}
            {" "}The stage temperatures are in the table of Example 2 and in the plot Stages.
          </Text>
        ) : (
          <Text size="sm" data-example-profile="">
            The engine solved this column at one temperature (nonIsothermal 0): stage 1 is
            at {fx(ready.u.Ttop, 2)} K and stage {ready.u.stages} at {fx(ready.u.Tbottom, 2)} K.
          </Text>
        )
      ) : pending}
    </Example>
  );

  // ---- Example 9: the absorption factor equivalent to the engine's column ----
  const Aeq = phi != null && Number.isFinite(N) ? equivalentAbsorptionFactor(phi, N) : NaN;
  const Keq = active?.LoverV != null && Number.isFinite(Aeq) ? active.LoverV / Aeq : undefined;
  const exampleEquivalent = (
    <Example n={9} title="Absorption factor equivalent to the stage-by-stage solution">
      {liveMark(SIX)}
      <OriginMark of="page" arithmetic="A_eq: the A at which (A^(N+1) − A)/(A^(N+1) − 1) equals the engine's φ on the engine's N, by bisection; K_eq = (L/V)/A_eq" />
      {ready && phi != null && Number.isFinite(Aeq) ? (
        <Text size="sm" data-example-equivalent="">
          One absorption factor on all {ready.u.stages} stages reproduces the engine&apos;s
          fraction {fx(phi, 4)} when A<sub>eq</sub> = {fp(Aeq)}, against A = {fp(ready.k.A)} at
          the gas feed temperature.  At L/V = {fp(ready.u.LoverV)} that is an equilibrium ratio
          K<sub>eq</sub> = {fp(Keq)}, {fp(Keq != null && ready.k.K ? Keq / ready.k.K : undefined, 3)} times
          the K at the feed temperature ({fp(ready.k.K)}).  A<sub>eq</sub> is a summary of the
          engine&apos;s solution, not a property of a stage: it is found from the result it reproduces.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it ---------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: KREMSER_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "absorber", title: KREMSER_STEPS[0]!.title,
      pieces: [bench(figure), { kind: "step", n: 1 }, bench(exampleColumn)] },
    section("equilibrium-line", 2, bench(exampleEquilibrium)),
    section("operating-line", 3, bench(exampleBalance)),
    section("minimum-ratio", 4, bench(exampleMinimum)),
    section("absorption-factor", 5, bench(exampleFactors)),
    section("fraction-absorbed", 6, bench(exampleFraction)),
    section("number-of-stages", 7, bench(exampleStages)),
    section("stripping", 8),
    section("stagewise-solution", 9, bench(exampleProfile)),
    section("validity", 10, bench(exampleEquivalent)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Stagewise absorption and stripping",
    question: KREMSER_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {ready && phi != null
            ? <>In the column of the controls ({ready.u.stages} ideal stages), {ready.k.name} has
              A = {fp(ready.k.A)} at the gas feed temperature.  The Kremser equation gives a
              fraction absorbed of {fx(kremser, 4)}; the engine&apos;s stage-by-stage solution
              gives {fx(phi, 4)}.</>
            : <>The absorption factor and the two fractions absorbed of the column of the
              controls appear here when the engine has solved it.</>}
        </Text>
        {liveMark(SIX)}
        <OriginMark of="page" arithmetic="fraction = (A^(N+1) − A)/(A^(N+1) − 1), or N/(N+1) at A = 1, at the engine's A and N" />
      </Group>
    ),
    steps: KREMSER_STEPS, quiz: KREMSER_QUIZ, limits: KREMSER_LIMITS,
    blocks,
  };
  return <LessonDocument tool="kremser" doc={doc} />;
}
