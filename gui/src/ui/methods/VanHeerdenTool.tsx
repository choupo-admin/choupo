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
  VanHeerdenTool -- the chapter "Multiple steady states of an adiabatic
  stirred reactor: the Van Heerden diagram" (C535, handbook form): heat
  GENERATED G(T) against heat REMOVED R(T), both drawn from the non-isothermal
  CSTR's OWN published profile, with five worked examples.

  The construction is the witness's own (flowsheetDict header of
  tutorials/steady/reactors/cstr08_furusawa_bistable): eliminate the extents
  and one equation in the temperature remains, phi(T) = Ḣ_out(T) - Ḣ_in -
  Q̇_ext(T) = 0, the sum of a sigmoid (generation) and a nearly straight line
  (removal).  The engine scans it, bisects every sign change, and reports the
  root nearest T_guess.

  SELF-FEEDING (the Methods-workspace contract): the DEFAULT mode runs the
  ENGINE in the browser (choupoSolve WASM) on the witness
  "steady/reactors/cstr08_furusawa_bistable", with a compact knob panel
  writing DECLARED dict scalars through methodRun's textual ScalarOverride.
  When the app's CURRENT run carries a servable CSTR profile (the G_kW + R_kW
  column pair), a source toggle offers "Current run" beside the chapter case.

  ZERO physics in TypeScript.  Every curve is an engine column (T_K, G_kW,
  R_kW, phi_kW over the engine's scan grid) and every crossing is an engine
  marker; the crossings are NOT re-detected here.  The chapter's own
  arithmetic, each piece marked "page" in its example, is:
    * `classifySteadyStates` -- ORDERING of the engine's markers (the middle
      of exactly three is flagged);
    * `interpolateAt` -- piecewise-linear read of a published column at the
      engine's own root temperature;
    * `cellSlope` -- the slope of a published column over the scan cell that
      contains a root (a finite difference of two engine points);
    * `ignitionSpan` -- hot minus cold root of the engine's markers;
    * `arrheniusB` and `multiplicityBound` -- the dimensionless group and the
      bound of the one-reaction criterion, on the case's declared Ea and the
      engine's scan ceiling.
  Example 4 is a RECORDED engine sweep (vanHeerdenRecorded.json, carrying
  case and engineCommit); the others move with the controls.

  The chart is inline SVG (the EpsilonNtu / Merkel / Levenspiel precedent) --
  the plotting bundle cannot load outside a browser, and the pure helpers
  must stay importable by the node test runner (tests/vanHeerdenTool.test.ts).
\*---------------------------------------------------------------------------*/
import { useCallback, useMemo, useState } from "react";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Stack, Switch, Table,
  Text, Title, Tooltip,
} from "@mantine/core";

import type { ProfileMarker, UnitProfile } from "../../adapters/SolverAdapter.js";
import { useMethodRun, type ScalarOverride } from "../../case/methodRun.js";
import { useStore } from "../../state/store.js";
import { KnobSlider, PanelNote } from "./knobPanel.js";
import {
  VAN_HEERDEN_LIMITS, VAN_HEERDEN_OPENING, VAN_HEERDEN_QUIZ, VAN_HEERDEN_STEPS,
} from "./vanHeerdenLesson.js";
import {
  LessonDocument, type LessonBlock, type LessonDoc, type Piece,
} from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import recorded from "./vanHeerdenRecorded.json";
import { niceTicks } from "./axisTicks.js";

// ---- Detection: which engine surface feeds the tool -------------------------
// The COLUMN PAIR is the contract, never a unit or a case name (the Merkel
// posture).  A non-isothermal CSTR publishes G_kW and R_kW at every point of
// the temperature scan it already walks; an isothermal one publishes no
// profile at all, so it cannot be mistaken for a servable feed.

/** The engine's temperature axis column (the profile's own `xAxis`). */
export const T_COLUMN = "T_K";
/** Heat GENERATED by the reaction, at the feed temperature [kW]. */
export const G_COLUMN = "G_kW";
/** Heat REMOVED — sensible heat leaving with the product, plus exchanger [kW]. */
export const R_COLUMN = "R_kW";
/** The engine's own residual, phi = R − G [kW] — zero at every crossing. */
export const PHI_COLUMN = "phi_kW";

/** Per-unit KPI block as the adapter delivers it (RunResult.kpis[unit]). */
export type KpiRow = { [key: string]: number };
export type KpiMap = { [unitName: string]: KpiRow };

export interface VanHeerdenFeed {
  unit: string;
  profile: UnitProfile;
  /** The unit's KPI row when the run carries one — an absent row keeps the
   *  diagram drawable and the chips honestly dashed. */
  kpis?: KpiRow;
}

/** Profiles carrying the Van Heerden pair: the profile's own xAxis column
 *  plus G_kW and R_kW, all the same length ≥ 2.  Sorted by unit name. */
export function findVanHeerdenFeeds(
  profiles: UnitProfile[] | undefined,
  kpis: KpiMap | undefined,
): VanHeerdenFeed[] {
  if (!profiles) return [];
  const out: VanHeerdenFeed[] = [];
  for (const p of profiles) {
    const T = p.columns[p.xAxis];
    const G = p.columns[G_COLUMN];
    const R = p.columns[R_COLUMN];
    if (!T || !G || !R) continue;
    if (T.length < 2 || G.length !== T.length || R.length !== T.length) continue;
    const row = kpis?.[p.unit];
    out.push(row
      ? { unit: p.unit, profile: p, kpis: row }
      : { unit: p.unit, profile: p });
  }
  return out.sort((a, b) => a.unit.localeCompare(b.unit));
}

// ---- AUTHORIZED view geometry 1: the marker classifier ----------------------
// The engine publishes ONE marker per root it found, labelled "steady state
// <k>" with " (reported)" appended to the one the run returned.  This helper
// PARSES that label (never guesses which is reported), orders the roots by
// temperature, and — with exactly THREE — flags the middle one.  Ordering over
// engine numbers; no stability analysis is performed here, and none is
// claimed for any other root count.

/** The suffix the engine appends to the marker of the root it reported. */
export const REPORTED_SUFFIX = " (reported)";

export interface SteadyState {
  /** The root temperature, verbatim from the engine's marker [K]. */
  T: number;
  /** The engine's marker label, verbatim. */
  label: string;
  /** Parsed from the label's `(reported)` suffix — the branch this run
   *  actually returned (the one nearest T_guess). */
  reported: boolean;
  /** Position in ascending temperature order, 0-based. */
  order: number;
  /** The MIDDLE of exactly three crossings, marked by ORDERING alone: its stability is not evaluated
   *  here (the field name is kept; the label says "stability not
   *  evaluated").  False for every root of any other count: with
   *  one crossing there is nothing to be unstable about, and beyond three
   *  the tool would be asserting more than the ordering supports. */
  unstable: boolean;
}

/** Engine markers → ordered, classified steady states.  Non-finite marker
 *  positions are dropped (an unusable annotation, never a fabricated root). */
export function classifySteadyStates(
  markers: readonly ProfileMarker[] | undefined,
): SteadyState[] {
  if (!markers) return [];
  const usable = markers.filter((m) => Number.isFinite(m.x));
  const sorted = [...usable].sort((a, b) => a.x - b.x);
  const three = sorted.length === 3;
  return sorted.map((m, i) => ({
    T: m.x,
    label: m.label,
    reported: m.label.endsWith(REPORTED_SUFFIX),
    order: i,
    unstable: three && i === 1,
  }));
}

/** The state this run REPORTED, as the engine's own label says.  Null when
 *  no marker carries the suffix — an honest absence, never the nearest
 *  guess. */
export function reportedState(states: readonly SteadyState[]): SteadyState | null {
  return states.find((s) => s.reported) ?? null;
}

/** Hot − cold [K]: the difference of the highest and lowest
 *  engine-published root temperatures at the CURRENT conditions — the gap
 *  between the outer steady states, NOT the ignition or extinction jump
 *  (those are at the limit points of a parameter sweep).  Null unless there are at least two roots (one root is one
 *  branch, and a span of zero would read as a measurement). */
export function ignitionSpan(states: readonly SteadyState[]): number | null {
  if (states.length < 2) return null;
  const lo = states[0]!.T;
  const hi = states[states.length - 1]!.T;
  return Number.isFinite(hi - lo) ? hi - lo : null;
}

// ---- AUTHORIZED view geometry 2: axis helpers -------------------------------

export interface Domain { lo: number; hi: number }

/** Padded [lo, hi] over the finite values of one or more series — display
 *  scaling only.  Null when nothing finite is present; a flat series gets a
 *  symmetric unit band so the polyline still has somewhere to sit. */
export function axisDomain(
  series: readonly (readonly number[])[], padFrac = 0.06,
): Domain | null {
  let lo = Number.POSITIVE_INFINITY;
  let hi = Number.NEGATIVE_INFINITY;
  for (const s of series) {
    for (const v of s) {
      if (!Number.isFinite(v)) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  if (hi === lo) return { lo: lo - 0.5, hi: hi + 0.5 };
  const pad = (hi - lo) * padFrac;
  return { lo: lo - pad, hi: hi + pad };
}

/** Piecewise-linear read of a published column at `x`, over the engine's own
 *  ascending x samples.  Used ONLY to place a dot on the drawn curve at a
 *  root the ENGINE found — it never searches for a crossing.  Null outside
 *  the sampled range or on a malformed pair. */
export function interpolateAt(
  xs: readonly number[], ys: readonly number[], x: number,
): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 2 || !Number.isFinite(x)) return null;
  const first = xs[0]!;
  const last = xs[n - 1]!;
  if (x < Math.min(first, last) || x > Math.max(first, last)) return null;
  for (let i = 0; i < n - 1; ++i) {
    const a = xs[i]!;
    const b = xs[i + 1]!;
    const inSpan = (a <= x && x <= b) || (b <= x && x <= a);
    if (!inSpan) continue;
    const ya = ys[i]!;
    const yb = ys[i + 1]!;
    if (!Number.isFinite(ya) || !Number.isFinite(yb)) return null;
    if (a === b) return ya;
    return ya + ((yb - ya) * (x - a)) / (b - a);
  }
  return null;
}

// ---- The classroom witness + its knob→dict map ------------------------------
// The STANDALONE feed: the tool clones this bundled tutorial, writes the knob
// values into its DECLARED dict scalars (methodRun's textual override — units
// and comments survive; a knob that misses its dict THROWS), and runs
// choupoSolve in the browser.  Every (file, key) is verified against the REAL
// bundled raw text by the test suite.
//
// Knobs deliberately ABSENT, each with its reason recorded — and the test
// suite pins WHICH KIND of absence each one is, so a reason cannot rot into
// an accident:
//
//   * `thermalMode adiabatic;` — a WORD, not a scalar.  The override grammar
//     replaces the NUMBER of a declared `key value [unit];` and nothing else,
//     so this key does not resolve at all (pinned: zero matches).  Switching
//     the case to `heatExchange` would also require UA and T_coolant keys the
//     witness does not declare — that is authoring new dict content, not
//     turning a declared knob.
//   * `P` in 0/feed — declared and addressable (pinned: it DOES resolve).
//     Since C73/C77 it reaches the physics (a product that boils enters the
//     energy balance); this witness runs at 1 atm and stays liquid on every
//     branch, so leaving P out is a curator's pedagogical choice, not a
//     placebo argument (DEV.md 4c C77).
//   * the Arrhenius `A` and `Ea` in constant/reactions — both addressable
//     (pinned: they DO resolve), deliberately not exposed.  Two reasons: the
//     Van Heerden construction is an OPERATING one (same equipment, same
//     chemistry, a different start-up), and the witness's kinetics are a
//     MEASURED rate law (Furusawa, Nishimura & Miyauchi 1969, Eq. 11) — a
//     knob that silently changed them would leave the tool teaching a case
//     other than the one it cites.
//
// One DIFFERENCE from the Levenspiel witnesses, recorded because it looks
// like a contradiction: cstr01 declares `operation { V_R 0.005; }` INLINE on
// one line, out of the line-anchored grammar's reach — this witness declares
// the same key on its OWN line inside a multi-line `operation { … }` block,
// so here V_R IS addressable and IS a knob.  The absence over there was never
// about the key; it was about the line.

/** Bundled identifier of the witness ("<category>/<subclass>/<case>" —
 *  steady is a sub-classed category, so the `reactors` segment is part of
 *  it). */
//  C259: the witness was cstr05_multiplicity until 2026-11-09.  Since the
//  acetic-acid correction its esterification is nearly thermoneutral and it
//  has ONE steady state at every knob setting, so a page about three had
//  none to show.  cstr08 runs a measured exothermic rate law and the engine
//  finds three (its golden pins steadyStates 3).
export const VAN_HEERDEN_WITNESS = "steady/reactors/cstr08_furusawa_bistable";

export interface VanHeerdenKnob {
  /** Stable id — the key of the knob-value state bag. */
  id: string;
  /** What is read beside the control. */
  label: string;
  /** Witness file the knob writes into (e.g. "0/feed"). */
  file: string;
  /** The dict key as written there. */
  key: string;
  /** The witness's own authored value — the classroom default. */
  def: number;
  min: number;
  max: number;
  step: number;
  /** The unit the dict declares.  The knob writes the NUMBER only; the unit
   *  word in the dict survives untouched.  "" for keys the dict declares
   *  bare (the unit then lives in the label). */
  unit: string;
  /** One line of why this knob is here — shown under the control. */
  why: string;
}

export const VAN_HEERDEN_KNOBS: readonly VanHeerdenKnob[] = [
  // cstr08 declares `T_guess 340;` BARE (the K is implied by the dimension
  // check), so the dict unit is the empty word and the label carries the K.
  { id: "T_guess", label: "T_guess (K) — which branch is reported",
    file: "system/flowsheetDict", key: "T_guess",
    def: 340, min: 280, max: 360, step: 1, unit: "",
    why: "the engine reports the root nearest this temperature: the same "
      + "equipment and feed give a different branch for a different start" },
  { id: "feedT", label: "feed T", file: "0/feed", key: "T",
    def: 284.3, min: 270, max: 310, step: 0.1, unit: "K",
    why: "the feed enters cold, where the rate is small; a higher feed "
      + "temperature shifts the removal line and the whole balance (condition "
      + "3 of the source is 297.1 K)" },
  { id: "oxide", label: "feed propylene oxide (limiting)", file: "0/feed",
    key: "12PropyleneOxide", def: 0.01, min: 0.002, max: 0.02, step: 0.0005,
    unit: "kmol/h",
    why: "how much chemical energy the feed carries, and how steep the "
      + "removal line is" },
  { id: "water", label: "feed water", file: "0/feed",
    key: "water", def: 0.1794213, min: 0.05, max: 0.4, step: 0.005,
    unit: "kmol/h",
    why: "the co-reactant and the diluent — it carries most of the sensible "
      + "heat" },
  // `V_R 0.00126615;` is declared bare too (m³ lives in the dict's comment).
  { id: "V_R", label: "reactor volume V_R (m³)", file: "system/flowsheetDict",
    key: "V_R", def: 0.00126615, min: 0.0005, max: 0.003, step: 0.00005,
    unit: "",
    why: "residence time: it stretches the generation sigmoid against a "
      + "removal line that does not move (0.00172 m³ is the paper's "
      + "condition 2, 0.00200 m³ its condition 3)" },
];

export type VanHeerdenKnobValues = { [id: string]: number };

/** The witness's authored values — the classroom baseline. */
export function defaultKnobValues(): VanHeerdenKnobValues {
  const out: VanHeerdenKnobValues = {};
  for (const k of VAN_HEERDEN_KNOBS) out[k.id] = k.def;
  return out;
}

/** Knob values → methodRun ScalarOverrides.  Non-finite values are dropped
 *  (that knob keeps the witness's authored number) — never written as NaN. */
export function knobOverrides(values: VanHeerdenKnobValues): ScalarOverride[] {
  const out: ScalarOverride[] = [];
  for (const k of VAN_HEERDEN_KNOBS) {
    const v = values[k.id];
    if (v !== undefined && Number.isFinite(v))
      out.push({ file: k.file, key: k.key, value: v });
  }
  return out;
}

// The provenance line, always visible in classroom mode.
const PROVENANCE =
  `tutorials/${VAN_HEERDEN_WITNESS} is solved with the parameters set, by `
  + "choupoSolve in this browser.  G, R and phi are the reactor's own "
  + "published profile columns over the engine's steady-state scan grid; "
  + "the crossings are the engine's own markers, never re-detected here.";

// ---- AUTHORIZED view geometry 3: keeping two annotations off each other -----
//
// THE DEFECT THIS EXISTS FOR, from the owner's own screen (1368 px, the
// vanheerden tool): the series legend sits at the frame's top-right, anchored
// to FX1, and a crossing's "405.9 K" label is drawn at the crossing's own x in
// the SAME top band.  When a root lands near the right of the temperature
// domain — which is exactly where the IGNITED state lives, the one the reader
// is looking for — the two are painted over each other.  SVG has no layout
// engine to notice: text is placed where it is told and overlaps in silence.
//
// REPRODUCED AND MEASURED, in Chromium, on this frame's own geometry fed with
// the REAL engine output (native choupoSolve on the then witness
// cstr05_multiplicity: T over 275–431.707 K, roots at 300.425 / 345.541 /
// 405.904 K, the third reported -- a run that case no longer produces since
// the acetic-acid correction; the measurement of the LAYOUT stands).  In a 1021x637 mount at the app's own font:
//
//     OLD   "G(T) — heat generated"  x 778.5  w 156.7
//           "405.9 K — reported"     x 806.0  w 132.3   ->  129.2 px of
//                                                           horizontal overlap
//                                                           over 14 px of rows
//     NEW   the same label at x 661.6, y 77 (below the legend block)
//           ->  0 collisions among all five annotations
//
// The browser measured the text; nothing above is an estimate.  The engine run
// was native because the bundled WASM does not complete this witness in this
// container — see the report accompanying the change.
//
// The rule below is a LAYOUT rule and not a nudge for one string: any label
// whose horizontal extent reaches into the legend's column is pushed BELOW the
// legend block, and any label that would run past the frame's right edge is
// anchored on its other side instead.  Both are decided from the text's own
// estimated width, so a longer label (a longer number, the " — middle of three"
// clause) moves too.

/** Advance width of a string at `fontSize`, in viewBox units.
 *
 *  DECLARED AS AN ESTIMATE, because that is what it is: the browser knows the
 *  real advance and nothing outside a layout pass can ask it.  0.52 em per
 *  character is the measured mean for the digits, spaces and Latin letters
 *  these annotations are made of in the UI's sans stack — it errs high on
 *  punctuation, which is the safe direction here (an over-estimated label is
 *  moved out of the way slightly too eagerly; an under-estimated one collides). */
export const CHAR_ADVANCE_EM = 0.52;

export function estimateTextWidth(text: string, fontSize: number): number {
  return text.length * CHAR_ADVANCE_EM * fontSize;
}

export interface AnnotationPlacement {
  x: number;
  y: number;
  anchor: "start" | "end";
}

/** Where a crossing's label goes, given what else is already on the frame.
 *
 *  `xPx` is the crossing's own x in viewBox units, `textPx` its estimated
 *  width, `row` its position in the ladder of alternating rows the tool has
 *  always used (so two adjacent crossings do not stack on one line), and
 *  `legend` the block that must not be written over: its LEFT edge and the y
 *  its last line ends at.
 *
 *  Pure and exported: the whole point of the rule is that it can be checked
 *  without a browser, and the node test runner has no layout engine. */
export function placeCrossingLabel(
  xPx: number, textPx: number, row: number,
  legend: { left: number; bottom: number },
  frame: { right: number; top: number },
): AnnotationPlacement {
  const GAP = 4;
  // Right edge first: a label that would run out of the frame is anchored on
  // the other side of its own line rather than clipped by the viewBox.
  const fitsRight = xPx + GAP + textPx <= frame.right;
  const anchor: "start" | "end" = fitsRight ? "start" : "end";
  const x = fitsRight ? xPx + GAP : xPx - GAP;
  const right = fitsRight ? x + textPx : x;
  const y = frame.top + 14 + (row % 2) * 30;
  // Then the legend's column: an overlap in x means the two would share the
  // band, so this one drops below the legend's last line.
  const clearsLegend = right <= legend.left;
  return { x, y: clearsLegend ? y : Math.max(y, legend.bottom + 13), anchor };
}

// ---- Display formatting -----------------------------------------------------

function fmt(v: number | null | undefined, d = 5): string {
  return typeof v === "number" && Number.isFinite(v) ? v.toPrecision(d) : "—";
}
const fmtTick = (v: number) => String(Number(v.toPrecision(4)));

// ---- Chart frame (viewBox units, the sibling tools' conventions) ------------

const FW = 640, FH = 420;
const FX0 = 70, FX1 = 606, FY0 = 16, FY1 = 372;

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const G_COLOR = "#ffb74d";          // warm — heat GENERATED (the sigmoid)
const R_COLOR = "#26c6da";          // cool — heat REMOVED (the line)
const PHI_COLOR = "#ff8a65";        // the engine's residual, phi = R − G
const REPORTED_COLOR = "#66bb6a";   // the branch this run reports
const UNSTABLE_COLOR = "#ef5350";   // the middle crossing of three
const GUESS_COLOR = "var(--mantine-color-dimmed)";

interface ChartInput {
  T: readonly number[];
  G: readonly number[];
  R: readonly number[];
  phi: readonly number[] | null;
  states: readonly SteadyState[];
  /** The engine's own T_guess KPI — the tick that explains WHICH root the
   *  run reported.  Null when the run published none. */
  T_guess: number | null;
  showPhi: boolean;
  /** A newer classroom run is in flight: keep the last chart visible and
   *  overlay a loader — never a blank. */
  busyOverlay: boolean;
}

/** The legend's own wording, in ONE place: it is both drawn and MEASURED (the
 *  block a crossing label must keep clear is as wide as its widest line), and
 *  two copies of a string would let the drawing and the measurement disagree. */
const LEGEND_TEXT = {
  G: "G(T) — heat generated",
  R: "R(T) — heat removed",
  phi: "phi = R − G (engine residual)",
} as const;

/** A band of the page's own background behind a text the curves may cross. */
const HALO = {
  paintOrder: "stroke", stroke: "var(--mantine-color-body)", strokeWidth: 4,
} as const;

/** The legend's three baselines, top-right of the frame. */
const LEGEND_ROWS = [FY0 + 16, FY0 + 31, FY0 + 46] as const;

function VanHeerdenSvg(
  { T, G, R, phi, states, T_guess, showPhi, busyOverlay }: ChartInput,
): JSX.Element {
  /* The block the crossing labels must not be written over.  It is anchored to
   * the frame's right edge, so its LEFT edge is that minus its widest line; its
   * bottom is the last baseline actually drawn, which is the phi row only when
   * phi is on — turning the residual off gives the labels a row back. */
  const legendLines = showPhi && phi
    ? [LEGEND_TEXT.G, LEGEND_TEXT.R, LEGEND_TEXT.phi]
    : [LEGEND_TEXT.G, LEGEND_TEXT.R];
  const legendBlock = {
    left: FX1 - 6 - Math.max(...legendLines.map((t) => estimateTextWidth(t, 10))),
    bottom: LEGEND_ROWS[legendLines.length - 1]!,
  };

  const xDom = axisDomain([T], 0.02) ?? { lo: 0, hi: 1 };
  const yDom = axisDomain(
    showPhi && phi ? [G, R, phi] : [G, R], 0.08) ?? { lo: 0, hi: 1 };

  const toX = (x: number) =>
    FX0 + ((FX1 - FX0) * (x - xDom.lo)) / (xDom.hi - xDom.lo || 1);
  const toY = (y: number) =>
    FY1 - ((FY1 - FY0) * (y - yDom.lo)) / (yDom.hi - yDom.lo || 1);

  const ticks = (d: Domain) =>
    niceTicks(d.lo, d.hi);
  const xTicks = ticks(xDom);
  const yTicks = ticks(yDom);

  const line = (ys: readonly number[]) => {
    const pts: string[] = [];
    for (let i = 0; i < Math.min(T.length, ys.length); ++i) {
      const x = T[i]!, y = ys[i]!;
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      pts.push(`${toX(x).toFixed(2)},${toY(y).toFixed(2)}`);
    }
    return pts.join(" ");
  };

  /* The T_guess label is written on the side of its tick away from the nearest
   * steady state, whose vertical line would cross it. */
  const guessLabel = (() => {
    if (T_guess === null) return null;
    const near = [...states].sort((a, b) =>
      Math.abs(a.T - T_guess) - Math.abs(b.T - T_guess))[0];
    const x = toX(T_guess);
    const width = estimateTextWidth(`T_guess ${fmtTick(T_guess)} K`, 10);
    return near && near.T > T_guess && x - 4 - width > FX0
      ? { x: x - 4, anchor: "end" as const }
      : { x: x + 4, anchor: "start" as const };
  })();

  const zeroInView = yDom.lo <= 0 && 0 <= yDom.hi;

  /* A fixed height, because the page SCROLLS: inside a scrolling column there
   * is no flex parent to stretch against, and an `svg` at height 100 % of an
   * auto-height box collapses to nothing. */
  return (
    <Box style={{ position: "relative", width: "100%", height: 460 }}>
      {busyOverlay && (
        <Box style={{ position: "absolute", inset: 0, display: "flex",
          alignItems: "center", justifyContent: "center", zIndex: 1,
          background: "light-dark(rgba(255,255,255,0.5), rgba(0,0,0,0.35))" }}>
          <Loader size="sm" />
        </Box>
      )}
      <svg viewBox={`0 0 ${FW} ${FH}`} width="100%" height="100%"
        preserveAspectRatio="xMidYMid meet" role="img"
        aria-label="Van Heerden diagram: heat generated and heat removed
          versus reactor temperature, with the engine's steady-state
          crossings marked">
        {/* grid + axes */}
        {xTicks.map((t) => (
          <g key={`gx${t}`}>
            <line x1={toX(t)} y1={FY0} x2={toX(t)} y2={FY1}
              stroke={GRID} strokeWidth={0.6} />
            <text x={toX(t)} y={FY1 + 16} textAnchor="middle"
              fontSize={11} fill={INK}>{fmtTick(t)}</text>
          </g>
        ))}
        {yTicks.map((t) => (
          <g key={`gy${t}`}>
            <line x1={FX0} y1={toY(t)} x2={FX1} y2={toY(t)}
              stroke={GRID} strokeWidth={0.6} />
            <text x={FX0 - 6} y={toY(t) + 4} textAnchor="end"
              fontSize={11} fill={INK}>{fmtTick(t)}</text>
          </g>
        ))}
        <text x={(FX0 + FX1) / 2} y={FH - 6} textAnchor="middle"
          fontSize={12} fill={INK}>reactor temperature T (K)</text>
        <text x={14} y={(FY0 + FY1) / 2} textAnchor="middle" fontSize={12}
          fill={INK} transform={`rotate(-90 14 ${(FY0 + FY1) / 2})`}>
          heat rate (kW)
        </text>

        {/* the zero line — where phi crosses it, the reactor can sit */}
        {zeroInView && (
          <line x1={FX0} y1={toY(0)} x2={FX1} y2={toY(0)}
            stroke={INK} strokeWidth={1} strokeDasharray="2 4" />
        )}

        {/* the engine's residual, phi = R − G (secondary trace) */}
        {showPhi && phi && (
          <>
            <polyline points={line(phi)} fill="none" stroke={PHI_COLOR}
              strokeWidth={1.4} strokeDasharray="5 3" />
            <text x={FX1 - 6} y={LEGEND_ROWS[2]} textAnchor="end" fontSize={10}
              style={HALO} fill={PHI_COLOR}>{LEGEND_TEXT.phi}</text>
          </>
        )}

        {/* the two curves the construction IS */}
        <polyline points={line(R)} fill="none" stroke={R_COLOR}
          strokeWidth={2} />
        <polyline points={line(G)} fill="none" stroke={G_COLOR}
          strokeWidth={2} />
        <text x={FX1 - 6} y={LEGEND_ROWS[0]} textAnchor="end" fontSize={10}
          style={HALO} fill={G_COLOR}>{LEGEND_TEXT.G}</text>
        <text x={FX1 - 6} y={LEGEND_ROWS[1]} textAnchor="end" fontSize={10}
          style={HALO} fill={R_COLOR}>{LEGEND_TEXT.R}</text>

        {/* T_guess: the engine's own KPI, and the whole reason ONE of the
            crossings below is the reported one */}
        {T_guess !== null && guessLabel && T_guess >= xDom.lo && T_guess <= xDom.hi && (
          <g>
            <line x1={toX(T_guess)} y1={FY1 - 26} x2={toX(T_guess)} y2={FY1}
              stroke={GUESS_COLOR} strokeWidth={1.2} strokeDasharray="2 2" />
            <text x={guessLabel.x} y={FY1 - 14} textAnchor={guessLabel.anchor}
              fontSize={10} fill={INK}>
              T_guess {fmtTick(T_guess)} K
            </text>
          </g>
        )}

        {/* the crossings — the ENGINE's markers, verbatim.  Their labels are
            PLACED (placeCrossingLabel): out of the legend's column and inside
            the frame, both decided from the label's own estimated width. */}
        {states.map((s, i) => {
          const color = s.reported
            ? REPORTED_COLOR : s.unstable ? UNSTABLE_COLOR : INK;
          const gy = interpolateAt(T, G, s.T);
          const text = `${fmtTick(s.T)} K`
            + (s.reported ? " — reported" : "")
            + (s.unstable ? " — middle of three" : "");
          const spot = placeCrossingLabel(
            toX(s.T), estimateTextWidth(text, 10), i, legendBlock,
            { right: FX1, top: FY0 });
          return (
            <g key={`ss${i}`}>
              <line x1={toX(s.T)} y1={FY0} x2={toX(s.T)} y2={FY1}
                stroke={color} strokeWidth={s.reported ? 2 : 1.2}
                strokeDasharray={s.reported ? undefined : "4 3"} />
              {gy !== null && (
                <circle cx={toX(s.T)} cy={toY(gy)} r={s.reported ? 5 : 3.5}
                  fill={s.reported ? color : "none"} stroke={color}
                  strokeWidth={1.6} />
              )}
              <text x={spot.x} y={spot.y} textAnchor={spot.anchor}
                fontSize={10} fill={color}>
                {text}
              </text>
              {s.unstable && (
                <text x={spot.x} y={spot.y + 12} textAnchor={spot.anchor}
                  fontSize={9} fill={color}>
                  slope test: Example 3
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </Box>
  );
}

// ---- Chapter arithmetic on engine columns -----------------------------------
// Each helper below is the chapter's own arithmetic on published numbers and
// is marked "page" in the example that uses it.

/** Slope of a published column over the scan cell that contains `x`
 *  [unit of y per unit of x]: the finite difference of the two engine points
 *  that bracket the root.  Null outside the sampled range. */
export function cellSlope(
  xs: readonly number[], ys: readonly number[], x: number,
): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 2 || !Number.isFinite(x)) return null;
  for (let i = 0; i < n - 1; ++i) {
    const a = xs[i]!, b = xs[i + 1]!;
    if (!(a <= x && x <= b) || a === b) continue;
    const ya = ys[i]!, yb = ys[i + 1]!;
    if (!Number.isFinite(ya) || !Number.isFinite(yb)) return null;
    return (yb - ya) / (b - a);
  }
  return null;
}

/** The gas constant of the engine's unit system [J/(mol K)]. */
export const GAS_CONSTANT = 8.314462618;

/** Activation energy of the chapter case's rate law, Furusawa, Nishimura and
 *  Miyauchi (1969) Eq. 11, 18.0 kcal/mol, as `Ea 75312;` in its
 *  constant/reactions [J/mol].  Pinned against the file by the tests. */
export const WITNESS_EA = 75312;

/** B = Ea dT_ad / (Rg T_in^2): the adiabatic rise in units of the Arrhenius
 *  steepness.  Null on a non-positive or non-finite input. */
export function arrheniusB(Ea: number, dTad: number, Tin: number): number | null {
  const b = (Ea * dTad) / (GAS_CONSTANT * Tin * Tin);
  return Number.isFinite(b) && Tin > 0 ? b : null;
}

/** The bound 4 gamma / (gamma - 4), gamma = Ea / (Rg T_in), above which one
 *  first-order adiabatic reaction can have three steady states.  Null for
 *  gamma <= 4, where the bound does not exist. */
export function multiplicityBound(Ea: number, Tin: number): number | null {
  const g = Ea / (GAS_CONSTANT * Tin);
  return Number.isFinite(g) && g > 4 ? (4 * g) / (g - 4) : null;
}

/** The scan ceiling above the adiabatic temperature at complete conversion
 *  [K]: the engine's upper bound is that temperature plus 25 K (CSTR.cpp). */
export const SCAN_MARGIN_K = 25;

// ---- The recorded sweep (Example 4) -----------------------------------------

export interface RecordedLimit { V_R_m3: number; roots_K: number[] }
export const RECORDED_SWEEP = recorded;

// ---- The chapter ------------------------------------------------------------

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const WAIT = (
  <Text size="sm" c="dimmed">
    The example is evaluated once the engine's run of the reactor is in hand.
  </Text>
);

function Rows({ head, rows, tag }: { head: readonly string[]; rows: readonly (readonly string[])[]; tag: string }): JSX.Element {
  return (
    <Table.ScrollContainer minWidth={460}>
      <Table withTableBorder withColumnBorders fz="xs" data-example-table={tag}>
        <Table.Thead><Table.Tr>
          {head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((r, i) => (
            <Table.Tr key={i}>{r.map((c, j) => <Table.Td key={j}>{c}</Table.Td>)}</Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

const sci = (v: number | null | undefined): string =>
  (typeof v === "number" && Number.isFinite(v) ? v.toExponential(2) : "…");

export function VanHeerdenTool(): JSX.Element {
  const appResult = useStore((s) => s.runResult);

  // Source: the self-fed chapter case (DEFAULT) vs the app's current run.  The
  // toggle appears only once the current run carries a servable CSTR profile,
  // and stays while the reader is on it.
  const appFeed = useMemo(
    () => findVanHeerdenFeeds(appResult?.profiles, appResult?.kpis)[0] ?? null,
    [appResult]);
  const [source, setSource] = useState<"classroom" | "current">("classroom");
  const src: "classroom" | "current" =
    appFeed !== null && source === "current" ? "current" : "classroom";
  const showToggle = appFeed !== null || source === "current";

  const [knobs, setKnobs] = useState<VanHeerdenKnobValues>(defaultKnobValues);
  const setKnob = useCallback((id: string, v: number) => {
    setKnobs((s) => ({ ...s, [id]: v }));
  }, []);
  const knobsKey = useMemo(() => JSON.stringify(knobs), [knobs]);
  const overrides = useMemo(() => knobOverrides(knobs), [knobs]);
  const [showPhi, setShowPhi] = useState(false);

  const run = useMethodRun(
    src === "classroom" ? VAN_HEERDEN_WITNESS : null,
    overrides, knobsKey, "choupoSolve");
  const busy = run.busy;
  const live: EngineRun | undefined = src === "classroom"
    ? { mode: "live", case: VAN_HEERDEN_WITNESS, busy, runKey: knobsKey } : undefined;
  const rec: EngineRun = {
    mode: "recorded", case: recorded.case, commit: recorded.engineCommit,
  };

  const feed = useMemo(
    () => (src === "current"
      ? appFeed
      : findVanHeerdenFeeds(run.result?.profiles, run.result?.kpis)[0] ?? null),
    [src, appFeed, run.result]);

  const view = useMemo(() => {
    if (!feed) return null;
    const T = feed.profile.columns[feed.profile.xAxis];
    const G = feed.profile.columns[G_COLUMN];
    const R = feed.profile.columns[R_COLUMN];
    if (!T || !G || !R) return null;
    const phi = feed.profile.columns[PHI_COLUMN] ?? null;
    const states = classifySteadyStates(feed.profile.markers);
    return {
      unit: feed.unit, kpis: feed.kpis, T, G, R,
      phi: phi && phi.length === T.length ? phi : null,
      states,
      reported: reportedState(states),
      span: ignitionSpan(states),
    };
  }, [feed]);

  // The engine's own count, beside the markers it drew.  When they disagree
  // the chapter says so and reconciles nothing.
  const kpiCount = view?.kpis?.["steadyStates"];
  const countsDisagree =
    typeof kpiCount === "number" && Number.isFinite(kpiCount)
    && view !== null && view.states.length > 0
    && Math.round(kpiCount) !== view.states.length;

  const sourceToggle = showToggle ? (
    <SegmentedControl size="xs" value={src} fullWidth
      onChange={(v) => setSource(v === "current" ? "current" : "classroom")}
      data={[
        { label: "Chapter case", value: "classroom" },
        { label: "Current run", value: "current" },
      ]} />
  ) : null;

  const controls = (
    <>
      <OriginMark of="assumption" note="the reactor values and the starting guess set in the controls" />
      {sourceToggle}
      <Switch size="xs" checked={showPhi} label="phi = R − G"
        onChange={(e) => setShowPhi(e.currentTarget.checked)} />
      {src === "classroom" && (
        <>
          {busy && (
            <Group gap={6} wrap="nowrap" align="center">
              <Loader size="xs" />
              <Text size="xs" c="dimmed">solving the reactor</Text>
            </Group>
          )}
          {VAN_HEERDEN_KNOBS.map((k) => (
            <KnobSlider key={k.id} knob={k} value={knobs[k.id] ?? k.def}
              onChange={(v) => setKnob(k.id, v)} />
          ))}
          <PanelNote>{PROVENANCE}</PanelNote>
        </>
      )}
    </>
  );

  // The engine's message, verbatim — never rephrased, never swallowed.
  const alerts = src === "classroom" && run.err !== null ? (
    <Alert color="red" variant="light"
      title="The run refused or failed — the engine's message, verbatim">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
        {run.err}
      </Text>
    </Alert>
  ) : null;

  const T_out = view?.kpis?.["T_out"];
  const dT_rise = view?.kpis?.["dT_rise"];
  const T_guess = view?.kpis?.["T_guess"];

  const chips = view ? (
    <Group gap="sm" wrap="wrap" align="center" style={{ flexShrink: 0 }}>
      <Tooltip withArrow multiline w={430}
        label={"The engine's own KPI `steadyStates`: how many roots its scan of "
          + "phi(T) = 0 bisected, over the bracket it announces in the log.  The "
          + "vertical lines of the diagram are the matching `markers` of the same "
          + "solve.  Three means that the removal curve intersects the generation "
          + "sigmoid three times; one means it intersects it once."}>
        <Badge variant="light" color="grape" tt="none"
          styles={{ root: { cursor: "help" } }}>
          {typeof kpiCount === "number"
            ? `${Math.round(kpiCount)} steady state`
              + `${Math.round(kpiCount) === 1 ? "" : "s"} (engine KPI)`
            : `${view.states.length} crossing`
              + `${view.states.length === 1 ? "" : "s"} marked (no KPI)`}
        </Badge>
      </Tooltip>

      <Tooltip withArrow multiline w={430}
        label={"The branch of this run, from the KPIs T_out and dT_rise: the root "
          + "nearest T_guess"
          + (typeof T_guess === "number" ? ` = ${fmt(T_guess, 5)} K` : "")
          + ".  dT_rise is the engine's own T_out − T_feed.  A different T_guess "
          + "moves this value onto another branch of the same equipment and feed."}>
        <Badge variant="light" color="teal" tt="none"
          styles={{ root: { cursor: "help" } }}>
          reported T_out = {fmt(T_out)} K
          {typeof dT_rise === "number" && Number.isFinite(dT_rise)
            ? ` (dT_rise = ${dT_rise >= 0 ? "+" : ""}${fmt(dT_rise)} K)`
            : ""}
        </Badge>
      </Tooltip>

      {view.states.length === 3 && view.span !== null && (
        <Tooltip withArrow multiline w={450}
          label={"Hot minus cold: the difference of the highest and lowest root "
            + "temperatures the engine published as markers at these conditions.  "
            + "It is the gap between the two outer steady states, and differs from "
            + "the ignition jump and the extinction drop, which occur at the limit "
            + "points of a sweep of one parameter (Example 4)."}>
          <Badge variant="light" color="orange" tt="none"
            styles={{ root: { cursor: "help" } }}>
            hot − cold = {fmt(view.span)} K
            {" "}({fmt(view.states[2]!.T)} K vs {fmt(view.states[0]!.T)} K)
          </Badge>
        </Tooltip>
      )}

      {countsDisagree && (
        <Text size="xs" c="red">
          The KPI gives {Math.round(kpiCount as number)} steady states while
          the profile carries {view.states.length} markers; both are reported
          as they stand.
        </Text>
      )}
    </Group>
  ) : null;

  const provenance = view ? (
    <Box style={{ flexShrink: 0 }}>
      <Text size="xs" c="dimmed">
        G(T), R(T) and phi(T) are the reactor&apos;s published profile columns{" "}
        {G_COLUMN} / {R_COLUMN} / {PHI_COLUMN} on the engine&apos;s scan grid,
        and phi = R − G is an identity there.  The crossings are the engine&apos;s{" "}
        {view.states.length} markers; the chapter orders them by temperature,
        reads the &quot;(reported)&quot; suffix of the label the engine wrote
        and, for exactly three, marks the middle one.
      </Text>
      {view.states.length !== 3 && view.states.length > 0 && (
        <Text size="xs" c="dimmed">
          {view.states.length === 1
            ? "One crossing: a single steady state and no ignition at these settings."
            : `${view.states.length} crossings: the middle-of-three marking applies to three only.`}
        </Text>
      )}
    </Box>
  ) : null;

  const waiting = src === "classroom" && run.err === null
    && (busy || run.result === null);

  // ---- The figure and its controls: first in the chapter ---------------------
  const figureBench = (
    <Stack gap="xs" data-card="vanheerden-figure">
      <Text size="xs" c="dimmed">
        Heat rate (kW) against reactor temperature T (K): heat generated G(T), heat removed R(T) and a vertical
        line at each steady state the engine found.
      </Text>
      <Box style={{ display: "grid", gap: 14,
        gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
        <Stack gap={8}>{controls}</Stack>
        <Stack gap={8} style={{ minWidth: 0 }}>
          {view ? (
            <>
              <OriginMark of={["engine", "page"]} run={live}
                note="both curves and the reported state are the engine's scan of the reactor, run in this browser (choupoSolve); the label placement and the marking of the middle crossing are the chapter's" />
              {chips}
              <VanHeerdenSvg
                T={view.T} G={view.G} R={view.R} phi={view.phi}
                states={view.states} showPhi={showPhi}
                T_guess={typeof T_guess === "number" && Number.isFinite(T_guess)
                  ? T_guess : null}
                busyOverlay={src === "classroom" && busy} />
              {provenance}
            </>
          ) : (
            <Box style={{ minWidth: 0, display: "flex", alignItems: "center",
              justifyContent: "center", padding: 12 }}>
              {waiting ? (
                <Group gap="sm" wrap="nowrap" align="center">
                  <Loader size="sm" />
                  <Text size="sm" c="dimmed">
                    The engine is scanning the energy balance of the reactor.
                  </Text>
                </Group>
              ) : (
                <Text size="sm" c="dimmed" ta="center" maw={520}>
                  {src === "classroom"
                    ? "The run of the chapter case finished without a Van Heerden surface."
                    : "This run publishes no Van Heerden surface."}
                  {" "}The diagram requires a solved unit that publishes a profile with
                  the columns <b>{G_COLUMN}</b> and <b>{R_COLUMN}</b>, as a
                  non-isothermal <code>cstr</code> does over its steady-state scan.
                  An isothermal CSTR publishes none.  The chapter case is{" "}
                  <code>tutorials/{VAN_HEERDEN_WITNESS}</code>.
                </Text>
              )}
            </Box>
          )}
        </Stack>
      </Box>
    </Stack>
  );

  // ---- Example 1: the identity of the two curves -----------------------------
  const identity = useMemo(() => {
    if (!view || !view.reported) return null;
    const Tr = view.reported.T;
    const G = interpolateAt(view.T, view.G, Tr);
    const R = interpolateAt(view.T, view.R, Tr);
    if (G === null || R === null) return null;
    let maxDev: number | null = null;
    if (view.phi) {
      maxDev = 0;
      for (let i = 0; i < view.T.length; ++i) {
        const d = Math.abs(view.phi[i]! - (view.R[i]! - view.G[i]!));
        if (Number.isFinite(d) && d > maxDev) maxDev = d;
      }
    }
    return { Tr, G, R, maxDev };
  }, [view]);

  const example1 = (
    <Example n={1} title="Heat generated and heat removed at the steady state of the run">
      <OriginMark of="engine" run={live}
        note="the columns G_kW, R_kW and phi_kW over the engine's scan grid and the reported root" />
      <OriginMark of="page"
        arithmetic="G and R read from the columns at the engine's root by linear interpolation; the largest |phi − (R − G)| over the scan points" />
      {identity ? (
        <Rows tag="identity" head={["quantity", "value", "source"]} rows={[
          ["reported steady state T, K", fmt(identity.Tr), "engine"],
          ["G(T), kW", fmt(identity.G), "engine, interpolated"],
          ["R(T), kW", fmt(identity.R), "engine, interpolated"],
          ["R − G at the root, kW", sci(identity.R - identity.G), "chapter"],
          ["largest |phi − (R − G)| over the scan, kW", sci(identity.maxDev), "chapter"],
        ]} />
      ) : WAIT}
      <Text size="sm">
        At the root the two curves have the same ordinate; the difference that remains is the interpolation of the
        root between scan points.  Over the whole scan the published residual is the difference of the two published
        curves, the identity of the section.
      </Text>
    </Example>
  );

  // ---- Example 2: the shape of the two curves ---------------------------------
  const shape = useMemo(() => {
    if (!view) return null;
    const n = view.T.length;
    const dT0 = view.T[1]! - view.T[0]!;
    const dT1 = view.T[n - 1]! - view.T[n - 2]!;
    const sCold = (view.R[1]! - view.R[0]!) / dT0;
    const sHot = (view.R[n - 1]! - view.R[n - 2]!) / dT1;
    return {
      Tlo: view.T[0]!, Thi: view.T[n - 1]!, sCold, sHot,
      departure: sCold !== 0 ? sHot / sCold - 1 : null,
      Glo: view.G[0]!, Ghi: view.G[n - 1]!,
    };
  }, [view]);

  const example2 = (
    <Example n={2} title="Curvature of the removal curve and plateau of the generation curve">
      <OriginMark of="engine" run={live} note="the G_kW and R_kW columns at the two ends of the scan" />
      <OriginMark of="page"
        arithmetic="slope of R over the first and the last scan cell; their ratio less one; G at the two ends" />
      {shape ? (
        <Rows tag="shape" head={["quantity", "value", "source"]} rows={[
          ["scan range, K", `${fmt(shape.Tlo, 5)} to ${fmt(shape.Thi, 5)}`, "engine"],
          ["dR/dT over the first cell, kW/K", fmt(shape.sCold), "chapter"],
          ["dR/dT over the last cell, kW/K", fmt(shape.sHot), "chapter"],
          ["slope at the hot end divided by slope at the cold end, less 1", fmt(shape.departure, 3), "chapter"],
          ["G at the lowest scan temperature, kW", fmt(shape.Glo), "engine"],
          ["G at the highest scan temperature, kW", fmt(shape.Ghi), "engine"],
        ]} />
      ) : WAIT}
      <Text size="sm">
        A removal curve with a constant heat capacity would have the same slope in every cell, so that the
        entry on the fourth line would be zero; its value is the departure of the engine's enthalpy difference from
        the straight line over the range scanned.  G at the highest temperature is the generation that remains once
        the limiting reactant is exhausted.
      </Text>
    </Example>
  );

  // ---- Example 3: the slope condition at every root ---------------------------
  const slopes = useMemo(() => {
    if (!view) return null;
    return view.states.map((s) => {
      const dG = cellSlope(view.T, view.G, s.T);
      const dR = cellSlope(view.T, view.R, s.T);
      return {
        s, dG, dR, margin: dG !== null && dR !== null ? dR - dG : null,
      };
    });
  }, [view]);

  const example3 = (
    <Example n={3} title="Slope condition at each steady state">
      <OriginMark of="engine" run={live} note="the engine's roots and the G_kW and R_kW columns" />
      <OriginMark of="page"
        arithmetic="dG/dT and dR/dT as the finite difference of the two scan points that bracket each root; the sign of dR/dT − dG/dT" />
      {slopes && slopes.length > 0 ? (
        <Rows tag="slopes"
          head={["T, K", "dG/dT, kW/K", "dR/dT, kW/K", "dR/dT − dG/dT, kW/K", "slope condition", "marking"]}
          rows={slopes.map((r) => [
            fmt(r.s.T),
            fmt(r.dG), fmt(r.dR), fmt(r.margin),
            r.margin === null ? "…" : r.margin > 0 ? "satisfied" : "violated",
            (r.s.reported ? "reported" : "") + (r.s.unstable ? (r.s.reported ? ", " : "") + "middle of three" : ""),
          ])} />
      ) : WAIT}
      <Text size="sm">
        The states on which a reactor can sit satisfy dR/dT − dG/dT &gt; 0.  For three roots the middle one carries
        the negative margin.  The slopes are finite differences over one scan cell of about 1 K and carry that
        resolution.
      </Text>
    </Example>
  );

  // ---- Example 4: hysteresis, a recorded sweep --------------------------------
  const ext = recorded.limits.extinction as RecordedLimit;
  const ign = recorded.limits.ignition as RecordedLimit;
  const tauOf = (V: number) => V * recorded.tau_s_per_m3;
  const example4 = (
    <Example n={4} title="Ignition and extinction in the reactor volume">
      <OriginMark of="engine" run={rec}
        note="the roots the engine printed at each reactor volume, the feed and the kinetics as authored" />
      <OriginMark of="page"
        arithmetic="residence time V_R × (tau_s / V_R of the case); ratio and width of the limit volumes" />
      <Rows tag="sweep" head={["V_R, m³", "residence time, s", "steady states", "roots, K"]}
        rows={[
          ...recorded.sweep.map((r) => [
            String(r.V_R_m3), fmt(tauOf(r.V_R_m3), 4), String(r.steadyStates),
            r.roots_K.join(", ")]),
        ]} />
      <Rows tag="limits" head={["limit", "V_R, m³", "residence time, s", "merging pair, K", "surviving state, K"]}
        rows={[
          ["extinction (hot pair vanishes on decreasing V_R)", fmt(ext.V_R_m3, 5), fmt(tauOf(ext.V_R_m3), 4),
            `${ext.roots_K[1]} and ${ext.roots_K[2]}`, String(recorded.limits.coldStateAtExtinction_K)],
          ["ignition (cold pair vanishes on increasing V_R)", fmt(ign.V_R_m3, 5), fmt(tauOf(ign.V_R_m3), 4),
            `${ign.roots_K[0]} and ${ign.roots_K[1]}`, String(recorded.limits.hotStateAtIgnition_K)],
        ]} />
      <Text size="sm">
        Three steady states exist for V_R from {fmt(ext.V_R_m3, 4)} to {fmt(ign.V_R_m3, 4)} m³, a window whose
        upper limit is {fmt(ign.V_R_m3 / ext.V_R_m3, 3)} times its lower.  A reactor ignited at a volume of the window
        extinguishes only below the lower limit, and a cold one ignites only above the upper limit.  The volume
        authored in the case lies inside the window.  The limits are volumes at which the engine's count changes;
        the limit titled Scan resolution states what that implies.
      </Text>
    </Example>
  );

  // ---- Example 5: the multiplicity criterion ----------------------------------
  const crit = useMemo(() => {
    if (src !== "classroom" || !view) return null;
    const Tin = knobs["feedT"];
    if (Tin === undefined) return null;
    const ceiling = view.T[view.T.length - 1]! - SCAN_MARGIN_K;
    const dTad = ceiling - Tin;
    return {
      Tin, ceiling, dTad,
      B: arrheniusB(WITNESS_EA, dTad, Tin),
      bound: multiplicityBound(WITNESS_EA, Tin),
    };
  }, [src, view, knobs]);

  const example5 = (
    <Example n={5} title="Multiplicity criterion for one first-order reaction">
      <OriginMark of="engine" run={live} note="the scan range of the run; its upper end is the adiabatic temperature at complete conversion plus 25 K" />
      <OriginMark of="assumption"
        note="Ea = 75.3 kJ/mol declared in the chapter case's reaction file; the first-order criterion applies to a single first-order reaction" />
      <OriginMark of="page" arithmetic="ΔT_ad = (highest scan temperature − 25 K) − T_in; B; γ; the bound 4γ/(γ − 4)" />
      {crit && crit.B !== null && crit.bound !== null ? (
        <Rows tag="criterion" head={["quantity", "value", "source"]} rows={[
          ["feed temperature T_in, K", fmt(crit.Tin), "control"],
          ["adiabatic temperature at complete conversion, K", fmt(crit.ceiling), "engine"],
          ["ΔT_ad, K", fmt(crit.dTad), "chapter"],
          ["B = Ea ΔT_ad/(Rg T_in²)", fmt(crit.B, 4), "chapter"],
          ["bound 4γ/(γ − 4)", fmt(crit.bound, 4), "chapter"],
          ["B above the bound", crit.B > crit.bound ? "yes" : "no", "chapter"],
        ]} />
      ) : (src === "classroom" ? WAIT : (
        <Text size="sm" c="dimmed">
          The criterion is evaluated for the chapter case, whose activation energy is declared in its reaction file.
        </Text>
      ))}
      <Text size="sm">
        B above the bound is necessary for three steady states of one first-order adiabatic reaction and does not
        guarantee them: the residence time must also place the removal line within the window of Example 4.  A
        reaction with B below the bound has one steady state at every residence time.
      </Text>
    </Example>
  );

  // ---- The chapter: one section per quantity or method ------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "energy-balance", title: VAN_HEERDEN_STEPS[0]!.title,
      pieces: [bench(figureBench), { kind: "step", n: 1 }, bench(example1)] },
    { id: "generation-removal", title: VAN_HEERDEN_STEPS[1]!.title,
      pieces: [{ kind: "step", n: 2 }, bench(example2)] },
    { id: "slope-condition", title: VAN_HEERDEN_STEPS[2]!.title,
      pieces: [{ kind: "step", n: 3 }, bench(example3)] },
    { id: "hysteresis", title: VAN_HEERDEN_STEPS[3]!.title,
      pieces: [{ kind: "step", n: 4 }, bench(example4)] },
    { id: "removal-line", title: VAN_HEERDEN_STEPS[4]!.title,
      pieces: [{ kind: "step", n: 5 }, bench(example5)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Multiple steady states of an adiabatic stirred reactor: the Van Heerden diagram",
    question: VAN_HEERDEN_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Steady states found by the engine: {typeof kpiCount === "number" ? Math.round(kpiCount) : (view ? view.states.length : "…")};
          {" "}reported T_out = {fmt(T_out, 5)} K.
        </Text>
        <OriginMark of="engine" run={live} />
      </Group>
    ),
    steps: VAN_HEERDEN_STEPS, quiz: VAN_HEERDEN_QUIZ, limits: VAN_HEERDEN_LIMITS,
    blocks,
  };
  return <LessonDocument tool="vanheerden" doc={doc} alerts={alerts} />;
}

export default VanHeerdenTool;
