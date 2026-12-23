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
  BreakthroughTool — the chapter "Fixed-bed adsorption: the breakthrough
  curve" of the Methods workspace (the registry's "breakthrough" entry), a
  handbook chapter with a live engine (docs/design/c535-handbook-chapter.md).

  THE ENGINE RUN.  The page clones its bundled chapter case
  (batch/adsorber/batch13_breakthrough_co2 — 15 % CO2 in He on a zeolite-13X
  fixed bed), writes the five control values into the case's own declared
  dict scalars (methodRun's textual override — units and comments survive; a
  control that misses its dict THROWS), and runs choupoBatch in the browser
  (WASM).  When the app's CURRENT run also carries a trajectory, a source
  toggle offers "Current run" beside the chapter case.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Engine-emitted, verbatim:

      the curve        result.trajectory columns  <unit>.c_out_<i> / .y_out_<i>
      the front        KPIs t_breakthrough_5pct_<i> / t_50_<i> /
                       t_breakthrough_95pct_<i> / t_stoichiometric_<i>
      the table        retention_factor_<i>, qbar_<i>_final,
                       c_out_over_cin_final_<i>
      the examples     Pe, D_axial_interstitial, D_numerical,
                       integral_anchor_<i>, mass_closure_<i>,
                       carrier_fabricated_mol, carrier_makeup_rel

  The ideal square wave is pure GEOMETRY over the KPI t_st; the display
  normalisation c/c_in takes its anchor c_in FROM THE RUN ITSELF (the late
  plateau via the engine's c_out_over_cin_final_<i> KPI; absent, the curve is
  drawn unnormalised and the caption says so).  The worked examples add the
  PAGE'S ARITHMETIC, each under a "page" origin mark that writes it out: the
  feed concentration, the equilibrium loading recovered from the engine's
  R_f, the separation factor, the zone's width and length, the constant-
  pattern closed form, the utilisation and the length of unused bed.  That
  arithmetic uses the constants the chapter case declares (CHAPTER_CASE,
  held to the case files by tests/breakthroughLesson.test.ts), so those
  examples are worked for the chapter case only.

  THE PAGE.  The figure and its controls stand first, drawn at once; then one
  section per quantity (breakthroughLesson.ts), each with its worked example;
  problems; limits and sources.  Nothing waits for an answer.

  Activation is a predicate over the run (either source): the trajectory must
  carry outlet columns (c_out_/y_out_) AND some unit's KPIs must carry a
  t_stoichiometric_* key.  A holdup-only adsorber run (batch09: n_/q_/p_
  columns, no outlet history) does NOT activate.
\*---------------------------------------------------------------------------*/

import { useMemo, useState, type ReactNode } from "react";
import {
  Alert, Box, Group, Loader, SegmentedControl, Stack, Switch, Table, Text,
  Title,
} from "@mantine/core";

import type { TrajectoryData } from "../../adapters/SolverAdapter.js";
import { useMethodRun, type ScalarOverride } from "../../case/methodRun.js";
import { useStore } from "../../state/store.js";
import { KnobNumber, PanelNote } from "./knobPanel.js";
import {
  TrajectoryPlot, type EventMarker, type GhostTrace,
} from "../plotting/TrajectoryPlot.js";
import { PLOT_COLORS } from "../plotting/plotly.js";
import {
  BREAKTHROUGH_LIMITS, BREAKTHROUGH_OPENING, BREAKTHROUGH_QUIZ, BREAKTHROUGH_STEPS,
} from "./breakthroughLesson.js";
import { BedFrontsFigure } from "./breakthroughFigures.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { useNarrowViewport } from "./methodsChrome.js";
import { OriginMark, type EngineRun } from "./origin.js";

/** Per-unit KPI block as the adapter delivers it (RunResult.kpis[unit]). */
export type UnitKpis = { [key: string]: number };
export type KpiMap = { [unitName: string]: UnitKpis };

// ---- Activation -------------------------------------------------------------
// A predicate over the two engine surfaces the tool reads, exported for the
// test to exercise against the real column-header shapes (batch13 activates,
// batch09 must not — it tracks bed holdup, not the outlet).

/** Trajectory columns that carry an outlet history: <unit>.c_out_<i> etc. */
const OUTLET_RE = /\.(c_out|y_out)_/;
/** KPI keys that carry the engine's stoichiometric front per component. */
const STOICH_RE = /^t_stoichiometric_(.+)$/;
/** Thermal-overlay columns a wall-cooled run adds (batch22). */
const THERMAL_RE = /\.(T_out|T_max)$/;

export interface BreakthroughActivation {
  active: boolean;
  /** The fixed-bed unit whose KPIs carry the front construction. */
  unit: string | null;
  /** Front components <i>, read off the t_stoichiometric_<i> KPI keys. */
  components: string[];
  /** One outlet column per front component (c_out_ preferred over y_out_). */
  outletColumns: string[];
  /** true when every plotted column is a concentration (c_out_ family) —
   *  the only family the c/c_in normalisation anchor applies to. */
  concentrationBasis: boolean;
  /** The unit's thermal columns (T_out/T_max), empty on an isothermal run. */
  thermalColumns: string[];
}

const INACTIVE: BreakthroughActivation = {
  active: false, unit: null, components: [], outletColumns: [],
  concentrationBasis: false, thermalColumns: [],
};

/**
 * Decide whether the run feeds this tool.  `columns` are the trajectory's
 * column names (Object.keys(trajectory.vars); a stray "t" is harmless — it
 * matches nothing).  Both conditions must hold on the SAME unit: outlet
 * columns in the trajectory AND a t_stoichiometric_* key in that unit's KPIs.
 */
export function detectBreakthrough(
  columns: string[],
  kpis: KpiMap | undefined,
): BreakthroughActivation {
  if (!kpis || !columns.some((c) => OUTLET_RE.test(c))) return INACTIVE;

  for (const [unit, block] of Object.entries(kpis)) {
    const components = Object.keys(block)
      .map((k) => STOICH_RE.exec(k)?.[1])
      .filter((c): c is string => c !== undefined);
    if (components.length === 0) continue;

    // One column per front component, the concentration family first.
    const outletColumns: string[] = [];
    let allConcentration = true;
    for (const comp of components) {
      const cCol = `${unit}.c_out_${comp}`;
      const yCol = `${unit}.y_out_${comp}`;
      if (columns.includes(cCol)) outletColumns.push(cCol);
      else if (columns.includes(yCol)) {
        outletColumns.push(yCol);
        allConcentration = false;
      }
    }
    if (outletColumns.length === 0) continue;

    return {
      active: true, unit, components, outletColumns,
      concentrationBasis: allConcentration,
      thermalColumns: columns.filter(
        (c) => c.startsWith(`${unit}.`) && THERMAL_RE.test(c)),
    };
  }
  return INACTIVE;
}

// ---- The KPI-emitted front markers -----------------------------------------
// All four verbatim from the unit's KPI block; a missing key is null (drawn as
// nothing), never re-derived from the curve.

export interface FrontMarkers {
  t5: number | null;
  t50: number | null;
  t95: number | null;
  tStoich: number | null;
}

export function extractFrontMarkers(
  unitKpis: UnitKpis | undefined,
  component: string,
): FrontMarkers {
  const read = (key: string): number | null => {
    const v = unitKpis?.[key];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };
  return {
    t5: read(`t_breakthrough_5pct_${component}`),
    t50: read(`t_50_${component}`),
    t95: read(`t_breakthrough_95pct_${component}`),
    tStoich: read(`t_stoichiometric_${component}`),
  };
}

// ---- The normalisation decision --------------------------------------------
// c/c_in is drawn ONLY when c_in is anchored by the run itself: the outlet's
// late plateau (last sample of c_out_<i>) divided by the engine's
// c_out_over_cin_final_<i> KPI.  Missing KPI, or a plateau the anchor cannot
// divide through (zero / non-finite), means UNNORMALISED — and the caption
// carries which of the two was used.  c_in is never invented.

export interface NormalisationDecision {
  /** Per-component c_in when every front component is anchored; null => raw. */
  cIn: { [component: string]: number } | null;
  /** Stated under the plot: which anchor was used, or why none. */
  caption: string;
}

export function decideNormalisation(
  unitKpis: UnitKpis | undefined,
  components: string[],
  lastOutlet: { [component: string]: number },
): NormalisationDecision {
  const cIn: { [component: string]: number } = {};
  const unanchored: string[] = [];
  for (const comp of components) {
    const ratio = unitKpis?.[`c_out_over_cin_final_${comp}`];
    const plateau = lastOutlet[comp];
    if (
      typeof ratio === "number" && Number.isFinite(ratio) && ratio > 0 &&
      typeof plateau === "number" && Number.isFinite(plateau) && plateau > 0
    ) {
      cIn[comp] = plateau / ratio;
    } else {
      unanchored.push(comp);
    }
  }
  if (components.length > 0 && unanchored.length === 0) {
    return {
      cIn,
      caption: "Normalized to c/c_in — c_in anchored by the run's own late "
        + "plateau via the engine KPI c_out_over_cin_final.",
    };
  }
  return {
    cIn: null,
    caption: `Unnormalized outlet history — no engine anchor for c_in (`
      + `c_out_over_cin_final missing or plateau unusable for: `
      + `${unanchored.join(", ") || "all components"}); c_in is never invented.`,
  };
}

// ---- The ideal square wave --------------------------------------------------
// Pure geometry over the KPI t_st: a step from 0 to the plateau at
// t_stoichiometric.  The area between it and the real curve is the front
// spreading — what the caption attributes to Pe and heat effects.

export function idealSquareWave(
  tStoich: number, t0: number, tEnd: number, plateau: number,
): { t: number[]; y: number[] } {
  return { t: [t0, tStoich, tStoich, tEnd], y: [0, 0, plateau, plateau] };
}

// ---- The chapter case + its knob→dict map ------------------------------
// The STANDALONE feed: the tool clones this bundled tutorial, writes the knob
// values into its DECLARED dict scalars (methodRun's textual override — units
// and comments survive), and runs choupoBatch in the browser.  Each knob names
// the FILE and dict KEY it writes; the defaults ARE the witness's authored
// values, and the test suite verifies every (file, key) resolves uniquely
// against the real bundled raw text — a knob that misses its dict would run
// the engine on the wrong question (applyScalarOverride throws instead).
//
// Two candidate knobs are deliberately ABSENT, and why is worth recording:
//   * feed composition — the witness declares it as a one-line inline block
//     (`feed { molarComposition { CO2 0.15; He 0.85; } }`), which the
//     line-anchored `key value [unit];` override grammar cannot address (and
//     two fractions constrained to sum to 1 are not one scalar knob anyway);
//   * the LDF coefficient k — declared with bracket dimensions
//     (`CO2 [0 0 -1 0 0] 0.05;`), a form the same grammar does not parse.
// Both would need a methodRun grammar extension, not a workaround here.

/** Bundled identifier of the witness case ("<category>/<subclass>/<case>" —
 *  batch is a sub-classed category, so the `adsorber` segment is part of it). */
export const BREAKTHROUGH_WITNESS = "batch/adsorber/batch13_breakthrough_co2";

const FLOWSHEET = "system/flowsheetDict";

export interface BreakthroughKnob {
  /** Stable id — the key of the knob-value state bag. */
  id: string;
  /** What the student reads beside the control. */
  label: string;
  /** Witness file the knob writes into. */
  file: string;
  /** The dict key as written there. */
  key: string;
  /** The witness's own authored value — the classroom default. */
  def: number;
  min: number;
  max: number;
  step: number;
  /** The unit the dict declares.  The knob writes the NUMBER only; the unit
   *  word in the dict survives the override untouched. */
  unit: string;
}

/** The classroom knobs.  All engine-side levers: u and L move the
 *  stoichiometric front (t_st = (L/u)·R_f — the ENGINE derives it), T reaches
 *  the isotherm through the record's van't Hoff dH_ads, P moves c_in = P/RT
 *  and the CO2 partial pressure, and endTime is the horizon — slow the front
 *  down and the student must extend it to SEE the breakthrough. */
export const BREAKTHROUGH_KNOBS: readonly BreakthroughKnob[] = [
  { id: "u", label: "superficial velocity u", file: FLOWSHEET, key: "u",
    def: 0.05, min: 0.01, max: 0.2, step: 0.005, unit: "m/s" },
  { id: "L", label: "bed length L", file: FLOWSHEET, key: "L",
    def: 0.5, min: 0.1, max: 2, step: 0.05, unit: "m" },
  { id: "T", label: "bed temperature T", file: FLOWSHEET, key: "T",
    def: 298, min: 273, max: 373, step: 5, unit: "K" },
  { id: "P", label: "pressure P", file: FLOWSHEET, key: "P",
    def: 1, min: 0.5, max: 5, step: 0.25, unit: "bar" },
  // controlDict declares `endTime 4200;` BARE (raw SI seconds; the "s" lives
  // in a comment) — so this knob's dict unit is the empty word, and the label
  // carries the seconds instead.
  { id: "endTime", label: "horizon endTime (s)", file: "system/controlDict",
    key: "endTime", def: 4200, min: 500, max: 20000, step: 100, unit: "" },
];

export type BreakthroughKnobValues = { [id: string]: number };

/** The witness's authored values — the classroom baseline. */
export function defaultKnobValues(): BreakthroughKnobValues {
  const out: BreakthroughKnobValues = {};
  for (const k of BREAKTHROUGH_KNOBS) out[k.id] = k.def;
  return out;
}

/** Knob values → methodRun ScalarOverrides.  Non-finite values are dropped
 *  (that knob keeps the witness's authored number) — never written as NaN. */
/** The chapter case's cell length, m: L 0.5 m over nCells 100 (flowsheetDict). */
export const CASE_CELL_LENGTH = 0.005;

export function knobOverrides(values: BreakthroughKnobValues): ScalarOverride[] {
  const out: ScalarOverride[] = [];
  for (const k of BREAKTHROUGH_KNOBS) {
    const v = values[k.id];
    if (v !== undefined && Number.isFinite(v))
      out.push({ file: k.file, key: k.key, value: v });
  }
  //  The mesh follows the bed: a longer bed at the declared 100 cells has longer
  //  cells, and the first-order front widens for a numerical reason (measured
  //  2026-12-06 on batch13: LUB 0.017504 m at a 5 mm cell for L = 0.25 to 2 m,
  //  0.0303 m at L = 2 m on 100 cells).  The cell length is held at the case's.
  const L = values.L;
  if (L !== undefined && Number.isFinite(L) && L > 0)
    out.push({ file: FLOWSHEET, key: "nCells", value: Math.max(10, Math.round(L / CASE_CELL_LENGTH)) });
  return out;
}

/** What the chapter case DECLARES and no control changes: the constants the
 *  page's arithmetic uses beside the engine's KPIs.  Each is held to the case
 *  files by tests/breakthroughLesson.test.ts. */
export const CHAPTER_CASE = {
  /** interparticle void fraction (flowsheetDict `eps`) */
  eps: 0.4,
  /** packed bulk density, kg/m3 (constant/adsorbents/zeolite13X.dat `rho_bulk`) */
  rhoBulk: 640,
  /** cross-section of the bed, m2 (flowsheetDict `area`) */
  area: 0.01,
  /** axial dispersion coefficient on the bed basis, m2/s (flowsheetDict `Dax`) */
  Dax: 1e-4,
  /** feed mole fraction of CO2 (flowsheetDict `feed.molarComposition`) */
  yFeed: 0.15,
  /** Langmuir saturation loading of CO2 on 13X, mol/kg (the record's `q_max`) */
  qMax: 5,
  /** linear-driving-force coefficient of CO2, 1/s (flowsheetDict `kLDF.k.CO2`) */
  kLdf: 0.05,
} as const;

/** Gas constant, J/(mol K) (CODATA 2018, exact), for the page's c_in = y P/(R T). */
const GAS_CONSTANT = 8.314462618;

// The provenance line, always visible with the chapter case.
const PROVENANCE =
  `Chapter case ${BREAKTHROUGH_WITNESS}: 15 % CO2 in He on a zeolite-13X `
  + "fixed bed, integrated by choupoBatch in the browser with the five values above.";

// ---- Display formatting -----------------------------------------------------

function fmt(v: number | undefined): string {
  return typeof v === "number" && Number.isFinite(v) ? v.toPrecision(6) : "—";
}

// ---- The transport-correlation comparison (DEV.md 4c C450) -------------------
// The bed's own estimates of Dax, k_f and k_LDF, read VERBATIM off the KPIs
// `fixedBedAdsorber` publishes when the case declares
// operation.transportCorrelations (witness: batch30_bed_correlations).  The
// tool computes nothing here: it lays the declared value beside each
// correlation's estimate, with the engine's own window verdict.

export interface CorrelationRow {
  /** What is estimated, e.g. "Dax" or "k_f (CO2)". */
  quantity: string;
  /** The correlation (or the series sum) that produced the estimate. */
  model: string;
  /** The estimate, in the quantity's unit. */
  value: number;
  /** The case's declared value for the same quantity, when it declares one. */
  declared: number | null;
  /** true / false = the engine's window verdict; null = not applicable. */
  inWindow: boolean | null;
  /** Shares of 1/k_LDF (film / macropore / micropore) on the series row. */
  shares: { film: number; macropore: number; micropore: number } | null;
  unit: string;
}

const DAX_RE = /^corr_Dax_([A-Za-z]+)$/;
const KF_RE = /^corr_kf_(.+)_(WakaoFunazkri|WilsonGeankoplis)$/;

export function correlationComparison(k: UnitKpis | undefined): CorrelationRow[] {
  if (!k) return [];
  const num = (key: string): number => {
    const v = k[key];
    return typeof v === "number" ? v : NaN;
  };
  const rows: CorrelationRow[] = [];
  const declaredDax = typeof k["corr_Dax_declared"] === "number"
    ? k["corr_Dax_declared"] : null;
  for (const key of Object.keys(k).sort()) {
    const m = DAX_RE.exec(key);
    const model = m?.[1];
    if (model === undefined || model === "declared" || model === "used"
        || model === "inWindow") continue;
    const w = k[`corr_Dax_inWindow_${model}`];
    rows.push({
      quantity: "Dax (bed basis)", model, value: num(key),
      declared: declaredDax,
      inWindow: typeof w === "number" ? w === 1 : null,
      shares: null, unit: "m²/s",
    });
  }
  for (const key of Object.keys(k).sort()) {
    const m = KF_RE.exec(key);
    const sp = m?.[1];
    const model = m?.[2];
    if (sp === undefined || model === undefined) continue;
    const w = k[`corr_kf_inWindow_${sp}_${model}`];
    rows.push({
      quantity: `k_f (${sp})`, model, value: num(key), declared: null,
      inWindow: typeof w === "number" ? w === 1 : null, shares: null,
      unit: "m/s",
    });
  }
  for (const key of Object.keys(k).sort()) {
    const sp = /^corr_kLDF_series_(.+)$/.exec(key)?.[1];
    if (sp === undefined) continue;
    const d = k[`corr_kLDF_declared_${sp}`];
    rows.push({
      quantity: `k_LDF (${sp})`, model: "Ruthven series", value: num(key),
      declared: typeof d === "number" ? d : null, inWindow: null,
      shares: {
        film: num(`corr_kLDF_share_film_${sp}`),
        macropore: num(`corr_kLDF_share_macropore_${sp}`),
        micropore: num(`corr_kLDF_share_micropore_${sp}`),
      },
      unit: "1/s",
    });
  }
  return rows;
}

// ---- The tool ---------------------------------------------------------------

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

const fx = (v: number | null | undefined, d: number): string =>
  v == null || !Number.isFinite(v) ? "n/a" : v.toFixed(d);
const fp = (v: number | null | undefined, sig = 4): string =>
  v == null || !Number.isFinite(v) ? "n/a"
    : v !== 0 && (Math.abs(v) < 1e-3 || Math.abs(v) >= 1e6) ? v.toExponential(sig - 1)
      : String(Number(v.toPrecision(sig)));

export function BreakthroughTool(): JSX.Element {
  const appResult = useStore((s) => s.runResult);
  const narrow = useNarrowViewport();

  // ---- Source: the chapter case against the app's current run.  The toggle
  // appears whenever the current run carries a trajectory at all; the
  // activation predicate then decides under "Current run", so a holdup-only
  // run (batch09) still reaches the empty state that explains itself.
  const hasAppTrajectory = appResult?.trajectory !== undefined;
  const [source, setSource] = useState<"classroom" | "current">("classroom");
  const src: "classroom" | "current" =
    hasAppTrajectory && source === "current" ? "current" : "classroom";

  // ---- Controls → case overrides → in-browser choupoBatch -------------------
  const [knobs, setKnobs] = useState<BreakthroughKnobValues>(defaultKnobValues);
  const knobsKey = JSON.stringify(knobs);
  const { result: classroom, err, busy } = useMethodRun(
    src === "classroom" ? BREAKTHROUGH_WITNESS : null,
    knobOverrides(knobs), knobsKey, "choupoBatch");

  const result = src === "current" ? appResult : classroom;
  const trajectory: TrajectoryData | undefined = result?.trajectory;
  const kpis: KpiMap | undefined = result?.kpis;
  const [thermal, setThermal] = useState(false);

  const detection = useMemo(
    () => detectBreakthrough(trajectory ? Object.keys(trajectory.vars) : [], kpis),
    [trajectory, kpis]);

  // Everything the plot needs, computed once per run.  All numbers here are
  // engine-emitted; the only arithmetic is the anchored display division.
  const view = useMemo(() => {
    if (!trajectory || !detection.active || detection.unit === null) return null;
    const unitKpis = kpis?.[detection.unit];

    // The late plateau per component: the LAST sample of its outlet column.
    const lastOutlet: { [component: string]: number } = {};
    detection.components.forEach((comp, i) => {
      const col = detection.outletColumns[i];
      const ys = col !== undefined ? trajectory.vars[col] : undefined;
      const last = ys?.[ys.length - 1];
      if (typeof last === "number") lastOutlet[comp] = last;
    });

    // Normalisation only applies on the concentration family — the anchor KPI
    // is a c-ratio; a y_out-only run stays raw with its basis stated.
    const norm: NormalisationDecision = detection.concentrationBasis
      ? decideNormalisation(unitKpis, detection.components, lastOutlet)
      : { cIn: null, caption: "y_out mole-fraction basis — plotted unnormalized "
          + "(the c_in anchor KPI is a concentration ratio)." };

    // The displayed trajectory: outlet columns (divided by the anchored c_in
    // and renamed when normalised, verbatim otherwise) + the thermal columns
    // carried over untouched.  TrajectoryPlot then selects via filterVars.
    const vars: { [name: string]: number[] } = {};
    const labels: { [name: string]: string } = {};   // what the legend says of each column
    const plotted: string[] = [];
    detection.components.forEach((comp, i) => {
      const col = detection.outletColumns[i];
      const ys = col !== undefined ? trajectory.vars[col] : undefined;
      if (col === undefined || ys === undefined) return;
      const cInComp = norm.cIn?.[comp];
      if (cInComp !== undefined) {
        const name = `${col}/c_in`;
        vars[name] = ys.map((v) => v / cInComp);
        plotted.push(name);
        labels[name] = `${comp} at the outlet, c/c_in`;
      } else {
        vars[col] = ys;
        plotted.push(col);
        labels[col] = `${comp} at the outlet, ${detection.concentrationBasis ? "c" : "y"}`;
      }
    });
    for (const tc of detection.thermalColumns) {
      const ys = trajectory.vars[tc];
      if (ys !== undefined) vars[tc] = ys;
      labels[tc] = /T_max/.test(tc) ? "largest temperature in the bed" : /T_out/.test(tc) ? "temperature at the outlet" : tc;
    }

    // The four KPI-emitted front times per component: three vertical markers +
    // the stoichiometric front as the ideal square wave.
    const t0 = trajectory.t[0] ?? 0;
    const tEnd = (typeof unitKpis?.["t_end"] === "number"
      ? unitKpis["t_end"] : undefined) ?? trajectory.t[trajectory.t.length - 1] ?? 0;
    const many = detection.components.length > 1;
    const markers: EventMarker[] = [];
    const ghost: GhostTrace[] = [];
    detection.components.forEach((comp) => {
      const m = extractFrontMarkers(unitKpis, comp);
      const tag = many ? ` (${comp})` : "";
      //  One label, at the last line: the three lines stand closer together
      //  than their names are wide.
      const fronts = [["t_5%", m.t5], ["t_50%", m.t50], ["t_95%", m.t95]]
        .filter((f): f is [string, number] => f[1] !== null);
      fronts.forEach(([, x], i) => markers.push(i < fronts.length - 1
        ? { x } : { x, label: `${fronts.map(([n]) => n).join(", ")}${tag}` }));
      if (m.tStoich !== null) {
        const plateau = norm.cIn !== null ? 1 : lastOutlet[comp] ?? 0;
        const wave = idealSquareWave(m.tStoich, t0, tEnd, plateau);
        ghost.push({
          name: `ideal front at t_st${tag}`, t: wave.t, y: wave.y,
          side: "left", color: PLOT_COLORS.warm2, opacity: 0.85,
        });
      }
    });

    const pe = unitKpis?.["Pe"];
    return {
      unit: detection.unit, unitKpis, norm, markers, ghost,
      data: { t: trajectory.t, vars } satisfies TrajectoryData,
      plotted, labels,
      leftTitle: detection.concentrationBasis
        ? (norm.cIn !== null ? "c/c_in [-]" : "c_out") : "y_out [-]",
      pe: typeof pe === "number" && Number.isFinite(pe) ? pe : null,
    };
  }, [trajectory, kpis, detection]);

  /** Where the live numbers come from: the page's own run, or the app's. */
  const run: EngineRun | undefined = src === "classroom"
    ? { mode: "live", case: BREAKTHROUGH_WITNESS,
        responds: BREAKTHROUGH_KNOBS.map((k) => k.label), busy, runKey: knobsKey }
    : undefined;
  const FIVE = "the five values of the bed";
  const liveMark = (): JSX.Element => src === "classroom"
    ? <OriginMark of={["engine", "assumption"]} run={run} set={[FIVE]} />
    : <OriginMark of="engine" note="the fixed bed of the app's current run" />;

  // ---- The controls: source, overlay, the five values, provenance ----------
  const hasThermalColumns = detection.thermalColumns.length > 0;
  const controls = (
    <>
      <OriginMark of="assumption" set={[`${FIVE} below`]} />
      {hasAppTrajectory && (
        <SegmentedControl size="xs" value={src} fullWidth
          onChange={(v) => setSource(v === "current" ? "current" : "classroom")}
          data={[
            { label: "Chapter case", value: "classroom" },
            { label: "Current run", value: "current" },
          ]} />
      )}
      <Switch size="xs" label="thermal overlay (T_out / T_max)"
        checked={thermal && hasThermalColumns} disabled={!hasThermalColumns}
        onChange={(e) => setThermal(e.currentTarget.checked)} />
      {!hasThermalColumns && (
        <Text size="xs" c="dimmed">isothermal run: no temperature columns</Text>
      )}
      {src === "classroom" && (
        <>
          {busy && (
            <Group gap={6} wrap="nowrap" align="center">
              <Loader size="xs" />
              <Text size="xs" c="dimmed">integrating the bed</Text>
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

  /*  The engine's refusal or failure, VERBATIM.  It is never paraphrased, and
   *  it rides ABOVE whatever curve is still on screen from the previous
   *  setting of the controls. */
  const alerts = src === "classroom" && err !== null ? (
    <Alert color="red" variant="light"
      title="The engine refused or failed — its message, verbatim">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
        {err}
      </Text>
    </Alert>
  ) : null;

  const filterVars = view === null ? [] : [
    ...view.plotted,
    ...(thermal && hasThermalColumns ? detection.thermalColumns : []),
  ];

  // ---- The figure: the engine's curve, its controls, the KPI table ----------
  //  Drawn at once, before the text of its own section; nothing waits.
  const plotArea = view !== null ? (
    <Box style={{ minWidth: 0, height: narrow ? 320 : 400 }}>
      <TrajectoryPlot
        data={view.data}
        filterVars={filterVars}
        renameVars={view.labels}
        mvVars={detection.thermalColumns}
        eventMarkers={view.markers}
        ghost={view.ghost}
        leftTitle={view.leftTitle}
        rightTitle="T [K]"
        title={`Breakthrough curve: ${view.unit}`}
      />
    </Box>
  ) : (
    <Box style={{ display: "flex", alignItems: "center", justifyContent: "center",
      padding: 12, minHeight: 160 }}>
      {src === "current" ? (
        <Text size="sm" c="dimmed" ta="center" maw={460}>
          A breakthrough curve needs a fixed-bed choupoBatch run with outlet
          tracking: a trajectory carrying c_out_/y_out_ columns and the
          engine&apos;s front KPIs (t_stoichiometric_*). A run that tracks only
          the hold-up of an adsorber publishes no outlet history.
        </Text>
      ) : err !== null ? (
        <Text size="sm" c="dimmed" ta="center" maw={460}>
          No curve: the engine&apos;s message is shown above.
        </Text>
      ) : busy || classroom === null ? (
        <Group gap="sm" wrap="nowrap" align="center">
          <Loader size="sm" />
          <Text size="sm" c="dimmed">the engine is integrating the bed</Text>
        </Group>
      ) : (
        <Text size="sm" c="dimmed" ta="center" maw={460}>
          The run of the chapter case finished without the breakthrough
          outputs (c_out_/y_out_ columns and t_stoichiometric_* KPIs), so no
          curve is drawn.
        </Text>
      )}
    </Box>
  );

  const figure = (
    <Stack gap="xs" data-breakthrough-figure="">
      <OriginMark of="engine" note="the bed integrated in this browser (choupoBatch); the vertical markers are the engine's 0.05, 0.50 and 0.95 crossings and the step is drawn at the engine's own t_st" />
      <Box style={{ display: "grid", gap: 14,
        gridTemplateColumns: narrow ? "1fr" : "1fr minmax(200px, 240px)" }}>
        {plotArea}
        <Stack gap={8}>{controls}</Stack>
      </Box>
      {view !== null && (
        <>
          <Stack gap={2}>
            <Text size="xs" c="dimmed">
              Outlet concentration of the solute over its feed concentration,
              against time in seconds, for the bed of the controls
              ({view.pe !== null ? `Pe = ${fmt(view.pe)}` : "Pe not published"}).
              The step is the front of zero width at the stoichiometric time;
              the area between the curve and the step before that time equals
              the area between them after it.
            </Text>
            <Text size="xs" c="dimmed">{view.norm.caption}</Text>
          </Stack>
          {/* The KPI table: one row per front component, each number verbatim
              from the engine with its one-line meaning. */}
          <Box style={{ overflowX: "auto" }}>
            <OriginMark of="engine" note="verbatim KPIs of the run" />
            <Table withTableBorder withColumnBorders
              style={{ fontSize: 12 }} verticalSpacing={2}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>component</Table.Th>
                  <Table.Th>retention_factor</Table.Th>
                  <Table.Th>qbar_final</Table.Th>
                  <Table.Th>c_out/c_in final</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {detection.components.map((comp) => (
                  <Table.Tr key={comp}>
                    <Table.Td>{comp}</Table.Td>
                    <Table.Td>{fmt(view.unitKpis?.[`retention_factor_${comp}`])}</Table.Td>
                    <Table.Td>{fmt(view.unitKpis?.[`qbar_${comp}_final`])}</Table.Td>
                    <Table.Td>{fmt(view.unitKpis?.[`c_out_over_cin_final_${comp}`])}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
            <Text size="xs" c="dimmed" mt={4}>
              retention_factor R_f: the front arrives R_f times later than the superficial
              transit time L/u, that is R_f/ε carrier hold-up times (ε L/u).{" "}
              qbar_final: bed-average adsorbed loading at the end time, in mol/kg.{" "}
              c_out/c_in final: the late plateau; 1 means the bed is exhausted.
            </Text>
          </Box>
        </>
      )}
    </Stack>
  );

  // ---- The numbers of the examples ------------------------------------------
  //  Engine: the KPIs of the first front component.  Page: the arithmetic
  //  written in each example's mark, on those KPIs, on the five values of the
  //  controls and on the constants the chapter case declares (CHAPTER_CASE).
  const comp = detection.components[0];
  const uk = view?.unitKpis;
  const num = (key: string): number | undefined => {
    const v = uk?.[key];
    return typeof v === "number" && Number.isFinite(v) ? v : undefined;
  };
  const front = comp !== undefined ? extractFrontMarkers(uk, comp) : null;
  const t5 = front?.t5 ?? undefined;
  const t50 = front?.t50 ?? undefined;
  const t95 = front?.t95 ?? undefined;
  const tSt = front?.tStoich ?? undefined;
  const Rf = comp !== undefined ? num(`retention_factor_${comp}`) : undefined;
  const qbar = comp !== undefined ? num(`qbar_${comp}_final`) : undefined;
  const anchor = comp !== undefined ? num(`integral_anchor_${comp}`) : undefined;
  const closure = comp !== undefined ? num(`mass_closure_${comp}`) : undefined;
  const plateau = comp !== undefined ? num(`c_out_over_cin_final_${comp}`) : undefined;
  const chapter = src === "classroom";
  const kU = knobs["u"] ?? NaN, kL = knobs["L"] ?? NaN;
  const kT = knobs["T"] ?? NaN, kP = knobs["P"] ?? NaN;
  const C = CHAPTER_CASE;
  //  Page arithmetic, chapter case only (the constants are that case's).
  const cIn = chapter ? C.yFeed * kP * 1e5 / (GAS_CONSTANT * kT) : undefined;
  const qStar = cIn !== undefined && Rf !== undefined ? (Rf - C.eps) * cIn / C.rhoBulk : undefined;
  const sepFactor = qStar !== undefined ? 1 - qStar / C.qMax : undefined;
  const uSh = chapter && Rf !== undefined ? kU / Rf : undefined;
  const width = t5 !== undefined && t95 !== undefined ? t95 - t5 : undefined;
  const widthCp = sepFactor !== undefined && sepFactor > 0 && sepFactor < 1
    ? (1 + sepFactor) * Math.log(19) / (C.kLdf * (1 - sepFactor)) : undefined;
  const eta = t5 !== undefined && tSt !== undefined && tSt > 0 ? t5 / tSt : undefined;
  const lub = chapter && eta !== undefined ? kL * (1 - eta) : undefined;

  const pending = (
    <Text size="sm" c="dimmed">
      The numbers of this example appear when the engine has integrated the bed.
    </Text>
  );
  const chapterOnly = (
    <Text size="sm" c="dimmed">
      This example uses values the chapter case declares (void fraction, bulk
      density, feed composition, isotherm record, rate coefficient); it is
      worked for the chapter case, not for the app&apos;s current run.
    </Text>
  );
  const ready = view !== null && comp !== undefined;

  // ---- The bed over its curve: the times of the run, the front velocity of
  //  Example 4 and the LUB of Example 7, handed to the figure.
  const outlet = view?.plotted[0];
  const curve = outlet !== undefined && outlet.endsWith("/c_in") ? view!.data.vars[outlet]!.map((v, i) => [view!.data.t[i]!, v] as const) : undefined;
  const bedFronts = chapter && curve && t5 !== undefined && t50 !== undefined && t95 !== undefined && tSt !== undefined && uSh !== undefined && lub !== undefined ? (
    <BedFrontsFigure b={{ L: kL, uSh, t5, t50, t95, tSt, lub, tEnd: curve[curve.length - 1]![0], curve }}
      mark={<>{liveMark()}<OriginMark of="page" arithmetic="limit of the zone at time t = L − u_sh (t_c − t), with t_c the outlet crossing of 0.05 or of 0.95, u_sh of Example 4 and LUB of Example 7" /></>} />
  ) : null;

  // ---- Example 1: the three times of the curve ------------------------------
  const exampleTimes = (
    <Example n={1} title="Breakthrough, median and exhaustion times">
      {liveMark()}
      <OriginMark of="page" arithmetic="interval = t(0.95) − t(0.05); deviation = (t(0.50) − t_st)/t_st" />
      {ready && t5 !== undefined && t95 !== undefined ? (
        <Text size="sm" data-example-times="">
          For {comp} in the unit {view.unit} the engine&apos;s crossings are
          t_b = {fx(t5, 1)} s at the 0.05 level, t_50 = {fx(t50, 1)} s
          and t_e = {fx(t95, 1)} s at the 0.95 level; the stoichiometric time
          is t_st = {fx(tSt, 1)} s.  The interval between breakthrough and
          exhaustion is {fx(width, 1)} s.
          {t50 !== undefined && tSt !== undefined && tSt > 0
            ? ` The median time differs from the stoichiometric time by ${fx(100 * (t50 - tSt) / tSt, 2)} %: the curve is not symmetric about its middle.`
            : ""}
        </Text>
      ) : ready ? (
        <Text size="sm">
          The outlet has not crossed both the 0.05 and the 0.95 level before the end
          time of the run ({fx(num("t_end"), 0)} s; final c_out/c_in = {fp(plateau)}),
          so the engine publishes no such crossing.  A longer end time brings the
          front inside the run.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 2: Péclet number and dispersion coefficients -----------------
  const exampleDispersion = (
    <Example n={2} title="Péclet number and axial dispersion coefficients">
      {liveMark()}
      <OriginMark of="page" arithmetic="Pe = u L / D_ax with the u and L of the controls and the declared D_ax; D_L = D_ax/ε" />
      {ready ? (
        <Text size="sm" data-example-dispersion="">
          The engine publishes Pe = {fp(view.pe)}, an interstitial dispersion
          coefficient D_L = {fp(num("D_axial_interstitial"))} m²/s and a
          numerical dispersion of its convection scheme
          of {fp(num("D_numerical"))} m²/s (zero for the second-order scheme).
          {chapter
            ? ` With the declared D_ax = ${fp(C.Dax)} m²/s and ε = ${C.eps}, the page's arithmetic gives Pe = ${fp(kU * kL / C.Dax)} and D_L = ${fp(C.Dax / C.eps)} m²/s.`
            : ""}
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 3: equilibrium loading at the feed, separation factor --------
  const exampleIsotherm = (
    <Example n={3} title="Equilibrium loading at the feed and separation factor">
      {liveMark()}
      <OriginMark of="page" arithmetic="c_in = y_in P/(R T); q*(c_in) = (R_f − ε) c_in/ρ_b, from the engine's R_f; r = 1 − q*(c_in)/q_sat" />
      {!chapter ? chapterOnly : ready && Rf !== undefined && cIn !== undefined ? (
        <Text size="sm" data-example-isotherm="">
          At {fx(kP, 2)} bar and {fx(kT, 0)} K a feed mole fraction of {C.yFeed} is a
          concentration c_in = {fp(cIn)} mol/m³.  The engine&apos;s retention factor
          is R_f = {fp(Rf, 6)}; with ε = {C.eps} and ρ_b = {C.rhoBulk} kg/m³ the
          equilibrium loading at the feed is q* = {fp(qStar)} mol/kg, and
          with q_max = {C.qMax} mol/kg the separation factor is r = {fp(sepFactor, 3)}.
          The engine&apos;s bed-average loading at the end of the run
          is {fp(qbar)} mol/kg{plateau !== undefined && plateau > 0.99
            ? ": the bed is exhausted and holds the equilibrium loading throughout."
            : "; the bed is not yet exhausted, so it is below the equilibrium loading."}
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 4: stoichiometric time and front velocity --------------------
  const exampleFront = (
    <Example n={4} title="Stoichiometric time and velocity of the front">
      {liveMark()}
      <OriginMark of="page" arithmetic="L/u from the controls; (L/u) × R_f with the engine's R_f, to compare with the engine's t_st; u_sh = u/R_f" />
      {!chapter ? chapterOnly : ready && Rf !== undefined ? (
        <Text size="sm" data-example-front="">
          The gas crosses the empty cross-section of the bed in
          L/u = {fp(kL / kU)} s.  With R_f = {fp(Rf, 6)} the front needs
          (L/u) R_f = {fx(kL / kU * Rf, 1)} s; the engine&apos;s stoichiometric
          time is {fx(tSt, 1)} s.  The front travels at
          u_sh = {fp(uSh)} m/s, {fp(Rf, 3)} times slower than the superficial
          velocity.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 5: the integral of the curve ---------------------------------
  const exampleIntegral = (
    <Example n={5} title="Area above the breakthrough curve">
      {liveMark()}
      <OriginMark of="page" arithmetic="relative difference = (integral − t_st)/t_st" />
      {ready && anchor !== undefined && tSt !== undefined && tSt > 0 ? (
        <Text size="sm" data-example-integral="">
          The engine&apos;s integral of 1 − c_out/c_in up to the end of the run
          is {fx(anchor, 2)} s and its stoichiometric time is {fx(tSt, 2)} s: a
          relative difference of {fp((anchor - tSt) / tSt, 2)}.
          {plateau !== undefined && plateau < 0.99
            ? " The run ends before exhaustion, so the integral is still short of the stoichiometric time."
            : " The bed is exhausted within the run, and the difference is that of the truncated quadrature."}
          {closure !== undefined
            ? ` The engine's balance of ${comp} over the run closes to ${fp(closure, 2)} (relative).`
            : ""}
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 6: width and length of the zone ------------------------------
  const exampleZone = (
    <Example n={6} title="Width and length of the mass-transfer zone">
      {liveMark()}
      <OriginMark of="page" arithmetic="Δt_MTZ = t(0.95) − t(0.05); L_MTZ = u_sh × Δt_MTZ; constant pattern without dispersion: Δt = (1 + r) ln 19 / [k (1 − r)], with r of Example 3 and the declared k" />
      {!chapter ? chapterOnly : ready && width !== undefined && uSh !== undefined ? (
        <Text size="sm" data-example-zone="">
          The engine&apos;s zone passes the outlet in {fx(width, 1)} s; at the front
          velocity of Example 4 it is {fp(100 * uSh * width, 3)} cm
          long, {fp(100 * uSh * width / kL, 3)} % of the bed.  The closed form
          for a constant pattern without dispersion, with r = {fp(sepFactor, 3)} and
          the declared k = {C.kLdf} 1/s, gives {fx(widthCp, 1)} s.  The engine&apos;s
          zone also carries the axial dispersion of the bed (Pe = {fp(view.pe)}) and
          the contribution of the mesh stated under Limits, and at a short bed it may
          not have reached its constant pattern.
        </Text>
      ) : ready && chapter ? (
        <Text size="sm">
          The zone has not left the bed before the end time of the run; a longer end
          time brings both crossings inside it.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 7: length of unused bed and utilisation ----------------------
  const exampleLub = (
    <Example n={7} title="Length of unused bed and bed utilization">
      {liveMark()}
      <OriginMark of="page" arithmetic="η = t_b/t_st; LUB = L (1 − t_b/t_st), with the engine's t_b (0.05 level) and t_st and the L of the controls" />
      {!chapter ? chapterOnly : ready && eta !== undefined && lub !== undefined ? (
        <Text size="sm" data-example-lub="">
          With t_b = {fx(t5, 1)} s and t_st = {fx(tSt, 1)} s the utilization at
          breakthrough is η = {fx(eta, 4)}, and the length of unused bed is
          LUB = {fx(kL, 2)} m × (1 − {fx(eta, 4)}) = {fp(100 * lub, 3)} cm,
          {" "}{fp(100 * (1 - eta), 3)} % of the bed.  A longer bed at the same
          velocity leaves the LUB nearly unchanged and raises η; the control L
          shows it.
        </Text>
      ) : ready && chapter ? (
        <Text size="sm">
          The outlet has not reached the 0.05 level before the end time of the run,
          so no breakthrough time is published; a longer end time brings it inside
          the run.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 8: the carrier balance of the constant-velocity closure ------
  const exampleCarrier = (
    <Example n={8} title="Carrier created by the constant-velocity closure">
      {liveMark()}
      <OriginMark of="page" arithmetic="ρ_b A L q_av(end), with the engine's bed-average loading, the declared ρ_b and A and the L of the controls; the bed starts clean" />
      {!chapter ? chapterOnly : ready && num("carrier_fabricated_mol") !== undefined ? (
        <Text size="sm" data-example-carrier="">
          The engine reports {fp(num("carrier_fabricated_mol"))} mol of carrier
          created by the closure up to the end of the run,
          {" "}{fp(100 * (num("carrier_makeup_rel") ?? NaN), 3)} % of the gas fed.
          The net uptake of the solid by the page&apos;s arithmetic,
          {" "}{C.rhoBulk} kg/m³ × {C.area} m² × {fx(kL, 2)} m × {fp(qbar)} mol/kg,
          is {fp(C.rhoBulk * C.area * kL * (qbar ?? NaN))} mol.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- The transport-correlation table (current run, when it publishes one) -
  const correlations = (() => {
    const rows = correlationComparison(view?.unitKpis);
    if (rows.length === 0) {
      return (
        <Text size="xs" c="dimmed">
          The run shown publishes no correlation estimates.  With the case
          batch/adsorber/batch30_bed_correlations as the app&apos;s current run and
          the source set to Current run, the table of estimates appears here.
        </Text>
      );
    }
    const pct = (x: number): string => `${(100 * x).toFixed(1)} %`;
    return (
      <Box style={{ overflowX: "auto" }}>
        <OriginMark of="engine" note="the estimates the bed published (KPIs corr_*); nothing is computed here" />
        <Title order={5}>Declared values and correlation estimates</Title>
        <Table withTableBorder withColumnBorders
          style={{ fontSize: 12 }} verticalSpacing={2} mt={4}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>quantity</Table.Th>
              <Table.Th>correlation</Table.Th>
              <Table.Th>estimate</Table.Th>
              <Table.Th>declared</Table.Th>
              <Table.Th>estimate / declared</Table.Th>
              <Table.Th>window</Table.Th>
              <Table.Th>film / macropore / micropore</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={`${r.quantity}|${r.model}`}>
                <Table.Td>{r.quantity}</Table.Td>
                <Table.Td>{r.model}</Table.Td>
                <Table.Td>{fmt(r.value)} {r.unit}</Table.Td>
                <Table.Td>{r.declared === null ? "—" : `${fmt(r.declared)} ${r.unit}`}</Table.Td>
                <Table.Td>{r.declared === null ? "—" : fmt(r.value / r.declared)}</Table.Td>
                <Table.Td>{r.inWindow === null ? "—"
                  : r.inWindow ? "inside" : "outside"}</Table.Td>
                <Table.Td>{r.shares === null ? "—"
                  : `${pct(r.shares.film)} / ${pct(r.shares.macropore)} / ${pct(r.shares.micropore)}`}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
        <Text size="xs" c="dimmed" mt={4}>
          A declared value takes precedence: the curve above is that of the
          declared coefficients.  A correlation marked outside was evaluated
          beyond the range of its data (a liquid correlation on a gas, or a
          Reynolds number beyond its window) and its estimate is still
          published.  Dax is on the bed basis, ε times the interstitial D_L of
          the papers.  The shares are the parts of 1/k_LDF (film, macropore,
          micropore); the largest is the controlling resistance.
        </Text>
      </Box>
    );
  })();

  // ---- the chapter: one section per quantity, titled by it ------------------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: BREAKTHROUGH_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "breakthrough-curve", title: BREAKTHROUGH_STEPS[0]!.title,
      pieces: [bench(figure), { kind: "step", n: 1 }, ...(bedFronts ? [bench(bedFronts)] : []), bench(exampleTimes)] },
    section("bed-balance", 2, bench(exampleDispersion)),
    section("isotherm", 3, bench(exampleIsotherm)),
    section("stoichiometric-front", 4, bench(exampleFront), bench(exampleIntegral)),
    section("isotherm-shape", 5),
    section("mass-transfer-zone", 6, bench(exampleZone)),
    section("bed-utilisation", 7, bench(exampleLub)),
    section("temperature-pressure", 8),
    section("constant-velocity", 9, bench(exampleCarrier)),
    section("transport-coefficients", 10, bench(correlations)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Fixed-bed adsorption: the breakthrough curve",
    question: BREAKTHROUGH_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {ready && tSt !== undefined && t5 !== undefined && eta !== undefined
            ? <>In the bed of the controls the engine gives a stoichiometric time
              of {fx(tSt, 0)} s and a breakthrough time of {fx(t5, 0)} s at the 0.05
              level: a utilization of {fx(eta, 3)} at breakthrough
              {lub !== undefined ? <>, and a length of unused bed of {fp(100 * lub, 3)} cm</> : null}.</>
            : <>The stoichiometric time, the breakthrough time and the utilization
              of the bed of the controls appear here when the engine has integrated
              it.</>}
        </Text>
        {liveMark()}
        <OriginMark of="page" arithmetic="utilization = t_b/t_st; LUB = L (1 − t_b/t_st)" />
      </Group>
    ),
    steps: BREAKTHROUGH_STEPS, quiz: BREAKTHROUGH_QUIZ,
    limits: BREAKTHROUGH_LIMITS,
    blocks,
  };
  return <LessonDocument tool="breakthrough" doc={doc} alerts={alerts} />;
}
