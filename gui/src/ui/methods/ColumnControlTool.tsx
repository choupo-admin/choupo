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
  ColumnControlTool — the first EduTool of the SELECTION kind: it does not
  construct an answer from a diagram and it does not show what a substance is.
  It helps a reader CHOOSE a control structure for a distillation column among
  the several defensible ways of doing it, which is the difficulty the owner
  reported and the thing his students cannot do.

  THE QUESTION IS PLACEMENT, NOT DYNAMICS (heuristics-as-a-third-kind 3a).
  Where the level, flow and pressure measurements sit, which streams carry
  control valves, and above all WHICH TRAY the temperature is measured on —
  none of that needs a transient.  It needs a cross-section with the instruments
  on it, which is exactly what a P&ID is, drawn over a steady column.

  THE PAGE IS A LESSON, and it scrolls.  The degrees-of-freedom count, the
  naming convention it produces and the reason the pairing is the whole
  question come BEFORE the interactive; what the tray criteria found and what
  the choice actually depends on come AFTER it.  That prose lives in
  columnControlLesson.ts as DATA, so a test can assert the argument still runs
  end to end — prose is the part of a tool that rots with nothing failing.  It
  states a count and a convention and no rule of thumb; every rule of thumb on
  this screen is a cited record (below).

  THREE SURFACES, ONE SELECTION.

    * THE CROSS-SECTION.  The column drawn in section with its condenser,
      reflux drum, reboiler and sump; every valve and every instrument bubble
      placed, and a dashed signal line from each measurement to the valve it
      drives.  Switching the structure MOVES those lines — that is the lesson,
      and it is why the drawing is the heart of this tool rather than an
      illustration beside it.
    * THE TRAY DIAGNOSTIC.  The two classical criteria for the sensor tray,
      computed on the reader's own column from the engine's own stage
      temperatures: the steepest step in the profile, and the largest response
      to the manipulated variable.  The second costs a SECOND SOLVE, which is
      the whole reason this belongs in a simulator.
    * THE CITED HEURISTICS.  What each authority says about the structure on
      screen, with the disagreements SHOWN and never resolved by a weighting
      nobody published.

  ZERO HEURISTICS IN TYPESCRIPT, the standing "zero physics in TS" rule applied
  to guidance.  Every sentence rendered here is a record under
  data/standards/heuristics/, read by columnControlRecords.ts; the wiring of
  each structure is a record too, so the drawing cannot say something the
  catalogue does not.  What lives in this file is VIEW GEOMETRY (where a bubble
  sits) and ARITHMETIC ON ENGINE OUTPUT (a difference of two published stage
  temperatures, and a difference between two runs) — each labelled where it
  happens.

  WHAT THIS TOOL DOES NOT DO, said here rather than discovered later:

    * IT DOES NOT ANIMATE A LEVEL.  A level that moves is an accumulation term
      and needs a dynamic column; the engine has none — choupoCtrl's dynamic
      tier is DynamicCSTR, DynamicTank (a level loop, ctrl21), QuasiSteadyUnit
      and the Williams-Otto plant, and no column anywhere in
      the corpus is under control.  A fabricated transient would be exactly the
      falsely-sourced failure one layer up: a moving picture teaches a specific
      wrong thing with confidence.
    * IT DOES NOT COMPUTE A RELATIVE GAIN.  The heuristics quoted here argue
      about relative gains and Choupo publishes no gain matrix.  The records say
      so; so does the footnote.
    * IT DOES NOT RECOMMEND A STRUCTURE.  A recommendation engine that scores
      structures is rejected in the ruling 7: a weighting nobody published,
      presented as a verdict, is the worst possible artefact for a reader who
      cannot yet judge it.
\*---------------------------------------------------------------------------*/

import { useCallback, useMemo, useState } from "react";
import { TexText } from "./lessonStep.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  Alert, Badge, Box, Group, Loader, ScrollArea, SegmentedControl, Stack, Text,
  Title, Tooltip,
} from "@mantine/core";

import type { UnitProfile } from "../../adapters/SolverAdapter.js";
import type { JsonDict } from "../../dict/json.js";
import { useMethodRun, type ScalarOverride } from "../../case/methodRun.js";
import { useStore } from "../../state/store.js";
import { KnobSlider, PanelNote } from "./knobPanel.js";
import {
  COLUMN_CONTROL_LIMITS, COLUMN_CONTROL_OPENING, COLUMN_CONTROL_QUIZ, COLUMN_CONTROL_STEPS,
} from "./columnControlLesson.js";
import {
  conflictPairs, heuristicsForStructure, heuristicsForTopic,
  readHeuristicsCatalogue, stanceOn,
  type ControlLoop, type ControlStructure, type Heuristic,
} from "./columnControlRecords.js";
import { OriginMark, type EngineRun } from "./origin.js";

// ---- The engine surface this tool reads -------------------------------------
// The COLUMN PAIR is the contract, never a unit or a case name: a distillation
// column publishes a per-stage profile whose xAxis is `stage` and which carries
// a `T` column.  Nothing else in the corpus publishes that pair, and a unit
// that does is servable whatever it is called.

/** The profile's stage axis (its own `xAxis`). */
export const STAGE_COLUMN = "stage";
/** Stage temperature [K] — the one column both criteria are read from. */
export const T_COLUMN = "T";

export type KpiRow = { [key: string]: number };
export type KpiMap = { [unitName: string]: KpiRow };

export interface ColumnFeed {
  unit: string;
  profile: UnitProfile;
  kpis?: KpiRow;
}

/** Profiles carrying a stage axis and a temperature column, at least four
 *  stages long (a reboiler and a few trays above it is the smallest thing the
 *  tray question can be asked of).  Sorted by unit name. */
export function findColumnFeeds(
  profiles: UnitProfile[] | undefined, kpis: KpiMap | undefined,
): ColumnFeed[] {
  if (!profiles) return [];
  const out: ColumnFeed[] = [];
  for (const p of profiles) {
    if (p.xAxis !== STAGE_COLUMN) continue;
    const T = p.columns[T_COLUMN];
    const stage = p.columns[STAGE_COLUMN];
    if (!T || !stage || T.length !== stage.length || T.length < 4) continue;
    const row = kpis?.[p.unit];
    out.push(row ? { unit: p.unit, profile: p, kpis: row }
      : { unit: p.unit, profile: p });
  }
  return out.sort((a, b) => a.unit.localeCompare(b.unit));
}

// ---- AUTHORIZED arithmetic on engine output: the two criteria ---------------
//
// Neither of these solves anything.  The first is a DIFFERENCE between two
// published stage temperatures; the second is a difference between two ENGINE
// RUNS, divided by the change that separates them.  The physics is the
// engine's, twice.
//
// THE CANDIDATE SET, and it is a modelling statement rather than a convenience.
// Choupo's column numbers its EQUILIBRIUM stages from the top, and the
// condenser TYPE decides what stage 1 is (DistillationColumn.H:36-47): with
// the default TOTAL condenser stage 1 is the TOP TRAY (the condenser is not a
// stage); with `condenser { type partial; }` stage 1 IS the condenser.  Stage
// N is the partial reboiler either way (T_top and T_bottom are the first and
// last entries of the profile).  The candidates are therefore stages 1 .. N-1
// under a total condenser and 2 .. N-1 under a partial one, and the slope,
// which reads a PAIR, is offered only where both members are candidates.
// (Until the C259 audit this said stage 1 was always the condenser, which
// dropped the top tray from the candidates on the classroom witness.)

/** What stage 1 is: the engine's default is a TOTAL condenser. */
export type CondenserType = "total" | "partial";

/** The condenser type a case declares for one column unit, read from its
 *  flowsheetDict (`operation { condenser { type total|partial; } }`).  A
 *  column that declares none gets the engine's default, `total` — the same
 *  default the engine applies and announces.  A unit this reader cannot find
 *  (a sectored case keeps its units elsewhere) is also read as the default. */
export function condenserTypeOf(
  flowsheet: JsonDict | undefined, unit: string,
): CondenserType {
  const units = flowsheet?.["units"];
  if (!Array.isArray(units)) return "total";
  const u = units.find((x) => x !== null && typeof x === "object"
    && !Array.isArray(x) && String((x as JsonDict)["name"]) === unit) as
    JsonDict | undefined;
  const op = u?.["operation"];
  const cond = op && typeof op === "object" && !Array.isArray(op)
    ? (op as JsonDict)["condenser"] : undefined;
  const type = cond && typeof cond === "object" && !Array.isArray(cond)
    ? (cond as JsonDict)["type"] : undefined;
  return type === "partial" ? "partial" : "total";
}

export interface StageMetric {
  /** 1-based stage number, as the engine numbers it. */
  stage: number;
  /** The criterion's value at that stage (K/stage, or K per 1 % of handle). */
  value: number;
}

/** The lowest and highest stage a tray thermocouple could sit on: every
 *  stage but the reboiler, less stage 1 when it is a partial condenser. */
export function trayRange(
  nStages: number, condenser: CondenserType = "total",
): { lo: number; hi: number } {
  const lo = condenser === "partial" ? 2 : 1;
  return { lo, hi: Math.max(lo, nStages - 1) };
}

/** THE SLOPE CRITERION, in the source's own form: the temperature difference
 *  between ADJACENT trays, T(n+1) − T(n), attributed to the LOWER stage n of
 *  the pair.  Never a central or smoothed difference: a smoothing convention
 *  would be a second definition of somebody else's criterion, and the tool
 *  would then be reporting its own rule under his name.
 *
 *  Returned only for pairs whose BOTH members are trays, and only on a
 *  profile long enough to ask the question of (four stages, as
 *  `findColumnFeeds` requires). */
export function slopeMetric(
  T: readonly number[], condenser: CondenserType = "total",
): StageMetric[] {
  const n = T.length;
  if (n < 4) return [];
  const { lo, hi } = trayRange(n, condenser);
  const out: StageMetric[] = [];
  for (let s = lo; s <= hi - 1; ++s) {
    const a = T[s - 1], b = T[s];
    if (a === undefined || b === undefined) continue;
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    out.push({ stage: s, value: Math.abs(b - a) });
  }
  return out;
}

/** THE SENSITIVITY CRITERION: the stage temperature's change between the base
 *  run and a run with the manipulated variable moved, divided by the RELATIVE
 *  size of that move and expressed per 1 %.
 *
 *  Signed on purpose.  The magnitude is what the criterion ranks, but the SIGN
 *  is where the trap lives: when the handle moves the internal flows (L and V
 *  together) the response changes sign between the two ends, and a sensor
 *  placed at the crossing has almost no gain however steep the profile looks
 *  there.  A handle that shifts the whole profile need not change sign at all
 *  (`signChanges` reports what the run shows). */
export function sensitivityMetric(
  base: readonly number[], perturbed: readonly number[], relStep: number,
  condenser: CondenserType = "total",
): StageMetric[] {
  const n = Math.min(base.length, perturbed.length);
  if (n < 4 || !Number.isFinite(relStep) || relStep === 0) return [];
  const { lo, hi } = trayRange(n, condenser);
  const out: StageMetric[] = [];
  for (let s = lo; s <= hi; ++s) {
    const a = base[s - 1], b = perturbed[s - 1];
    if (a === undefined || b === undefined) continue;
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    out.push({ stage: s, value: (b - a) / (relStep * 100) });
  }
  return out;
}

/** WHICH STREAM LEAVING THE REFLUX DRUM IS THE LARGER ONE, from the column's
 *  own KPIs (`L_rect` and `D`, or `R` and `D` under `model simultaneous`, in the engine's units — only their RATIO is
 *  used, so the units cancel).
 *
 *  This is the one heuristic in the catalogue that has a number on this screen:
 *  the guide says to hold a level with the larger stream leaving that drum, and
 *  the engine already publishes both streams.  It answers WHICH IS LARGER and
 *  stops there — the rule ships no threshold (NOT-SHIPPED.md 1), so the tool
 *  must not manufacture one by declaring a ratio "large".
 *
 *  Null when either KPI is missing or non-positive: a comparison of two numbers
 *  one of which is absent is not a comparison. */
export function drumStreams(
  kpis: KpiRow | undefined,
): { L: number; D: number; ratio: number; larger: "reflux" | "distillate" } | null {
  //  `L_rect` is published by the WangHenke branch only
  //  (ColumnWangHenke.cpp:724); `model simultaneous` — the witness —
  //  publishes `R` = L/D and `D` (in DistillationColumn.cpp), and L = R*D is the definition
  //  of the reflux ratio, so the same comparison is read from those.
  const D = kpis?.["D"];
  const Lk = kpis?.["L_rect"], Rk = kpis?.["R"];
  const L = typeof Lk === "number" ? Lk
    : (typeof Rk === "number" && typeof D === "number" ? Rk * D : undefined);
  if (typeof L !== "number" || typeof D !== "number") return null;
  if (!Number.isFinite(L) || !Number.isFinite(D) || L <= 0 || D <= 0)
    return null;
  return { L, D, ratio: L / D, larger: L > D ? "reflux" : "distillate" };
}

/** The stage a criterion selects: the largest |value|.  Null on an empty set —
 *  an honest absence, never stage 1 by default. */
export function pickStage(metrics: readonly StageMetric[]): StageMetric | null {
  let best: StageMetric | null = null;
  for (const m of metrics) {
    if (!Number.isFinite(m.value)) continue;
    if (best === null || Math.abs(m.value) > Math.abs(best.value)) best = m;
  }
  return best;
}

/** Where the signed sensitivity crosses zero: the pair of stages it changes
 *  sign between.  A sensor there is nearly deaf to the handle, which is the one
 *  thing the slope criterion cannot warn about.  Empty when the response keeps
 *  one sign across the column. */
export function signChanges(
  metrics: readonly StageMetric[],
): { below: number; above: number }[] {
  const out: { below: number; above: number }[] = [];
  for (let i = 0; i + 1 < metrics.length; ++i) {
    const a = metrics[i]!, b = metrics[i + 1]!;
    if (!Number.isFinite(a.value) || !Number.isFinite(b.value)) continue;
    if ((a.value < 0 && b.value > 0) || (a.value > 0 && b.value < 0))
      out.push({ below: a.stage, above: b.stage });
  }
  return out;
}

// ---- The classroom witness and its handles ----------------------------------
// The DEFAULT source is STANDALONE: the tool runs the engine itself, in the
// browser, on a bundled tutorial, exactly as the eleven sibling tools do.  The
// witness is the RIGOROUS MESH column (`model simultaneous`) rather than the
// bubble-point one, because the tray question is asked of the temperature
// profile and the rigorous method is the one documented to resolve it; it is
// also fifteen stages and solves in milliseconds, so two solves per knob turn
// stay interactive.

/** Bundled identifier of the witness. */
export const COLUMN_CONTROL_WITNESS = "steady/distillation/column02_simultaneous";

/** The witness's own authored values — every one of them verified against the
 *  bundled raw text by the test suite, because a knob that misses its dict runs
 *  the engine on the wrong question. */
export const WITNESS_REFLUX_RATIO = 2.0;
export const WITNESS_DISTILLATE_RATE = 50.0;
export const WITNESS_FEED_STAGE = 8;

export interface ColumnKnob {
  id: string;
  label: string;
  file: string;
  key: string;
  def: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  why: string;
}

export const COLUMN_CONTROL_KNOBS: readonly ColumnKnob[] = [
  { id: "refluxRatio", label: "reflux ratio R = L/D",
    file: "system/flowsheetDict", key: "refluxRatio",
    //  min 0.5, not 1.1 (C259 audit F11): R = L/D >= 1.1 made the reflux the
    //  larger drum stream at every setting, so the chip below could never
    //  show the other case of the rule it serves.  The witness converges at
    //  R = 0.5 with D anywhere on its slider (checked 2026-11-09; the purity
    //  falls, which is the physics, not a failure).
    def: WITNESS_REFLUX_RATIO, min: 0.5, max: 6, step: 0.1, unit: "",
    why: "the reflux ratio decides which stream leaving the reflux drum is the "
      + "larger one (the reflux above R = 1, the distillate below it), which is "
      + "the heuristic that decides LV against DV — and it moves the "
      + "temperature profile the tray criteria are read from" },
  { id: "distillateRate", label: "distillate rate D",
    file: "system/flowsheetDict", key: "distillateRate",
    def: WITNESS_DISTILLATE_RATE, min: 20, max: 80, step: 1, unit: "kmol/h",
    why: "the material-balance handle: it sets the split before any loop is "
      + "closed, and it is the second of the two handles the sensitivity "
      + "criterion can be asked about" },
  { id: "feedStage", label: "feed stage", file: "system/flowsheetDict",
    key: "feedStage", def: WITNESS_FEED_STAGE, min: 3, max: 13, step: 1,
    unit: "",
    why: "the feed is where the profile bends; moving it moves the steep "
      + "region and therefore the tray the slope criterion picks" },
];

export type ColumnKnobValues = { [id: string]: number };

export function defaultKnobValues(): ColumnKnobValues {
  const out: ColumnKnobValues = {};
  for (const k of COLUMN_CONTROL_KNOBS) out[k.id] = k.def;
  return out;
}

export function baseOverrides(values: ColumnKnobValues): ScalarOverride[] {
  const out: ScalarOverride[] = [];
  for (const k of COLUMN_CONTROL_KNOBS) {
    const v = values[k.id];
    if (v !== undefined && Number.isFinite(v))
      out.push({ file: k.file, key: k.key, value: v });
  }
  return out;
}

/** The two handles the witness's declared specification actually exposes.
 *
 *  A Choupo column is specified by (R, D), so those two moves span the plane.
 *  NEITHER moves one stream alone — under a total condenser V = L + D, and
 *  B = F − D — and the text says what each moves (C259 audit F2: it used to
 *  say "the only stream that moves").  `reflux` raises R with D held: L and V
 *  rise together, D and B stay put — the internal-flow move that sharpens the
 *  separation.  `distillate` raises D and lowers R so that L = R·D is
 *  unchanged: V rises with D and B falls — the material-balance move that
 *  shifts the whole profile.  Neither is the textbook open-loop move of an LV
 *  or DV loop (L or D stepped at constant V); on the witness that move gives
 *  a tray pick that wanders with the step size (6, 10, 11 for L at 0.25, 1
 *  and 5 %, recomputed 2026-11-09), while these two hold their pick (11 and
 *  5) at every step size; so the tool keeps them and names them for what
 *  they are. */
export type Handle = "reflux" | "distillate";

/** The perturbed run's overrides: the base knobs with ONE handle moved by
 *  `relStep` (a fraction, e.g. 0.01 for 1 %).
 *
 *  This is case AUTHORING, not physics: it writes two declared dict scalars so
 *  that the engine is asked a second, precisely-stated question.  The identity
 *  L = R·D that the `distillate` branch preserves is the definition of the
 *  reflux ratio, not a model. */
export function perturbedOverrides(
  values: ColumnKnobValues, handle: Handle, relStep: number,
): ScalarOverride[] {
  const R = values["refluxRatio"] ?? WITNESS_REFLUX_RATIO;
  const D = values["distillateRate"] ?? WITNESS_DISTILLATE_RATE;
  const out = baseOverrides(values);
  const put = (key: string, value: number) => {
    const at = out.findIndex((o) => o.key === key);
    if (at >= 0) out[at] = { ...out[at]!, value };
    else out.push({ file: "system/flowsheetDict", key, value });
  };
  if (handle === "reflux") {
    put("refluxRatio", R * (1 + relStep));
  } else {
    put("distillateRate", D * (1 + relStep));
    put("refluxRatio", R / (1 + relStep));
  }
  return out;
}

/** What each handle IS, in one line, for the panel and the footnote. */
export const HANDLE_TEXT: { [k in Handle]: { label: string; means: string } } = {
  reflux: {
    label: "reflux L",
    means: "R is raised with D held: L rises and the vapour to the condenser rises with it "
      + "(\\(V_{top} = L + D\\), total condenser; the boilup equals it only "
      + "under constant molar overflow with a saturated-liquid feed), "
      + "while D and B stay put — the internal-flow move that sharpens the "
      + "separation.  It is not LV's open-loop move, L at constant V, which "
      + "would lower D by as much as L rose.",
  },
  distillate: {
    label: "distillate D",
    means: "D is raised and R lowered together so that \\(L = R\\,D\\) is unchanged: "
      + "the vapour to the condenser rises with D (\\(V_{top} = L + D\\)) and B falls (\\(B = F - D\\)) — the "
      + "material-balance move that shifts the whole profile.  It is not "
      + "DV's open-loop move, D at constant V, which would lower L instead.",
  },
};

/** The quality loop a structure would drive with this handle, or null when the
 *  structure does not free that stream for composition.  Null is a RESULT: it
 *  means the reader has chosen a handle this structure spends on an inventory,
 *  and the tool says so rather than drawing a loop that does not exist. */
export function qualityLoopFor(
  structure: ControlStructure | null, handle: Handle,
): ControlLoop | null {
  if (!structure) return null;
  return structure.loops.find(
    (l) => l.kind === "quality" && l.manipulates === handle) ?? null;
}

// ---- The provenance line ----------------------------------------------------

const PROVENANCE =
  `The chapter case ${COLUMN_CONTROL_WITNESS} is solved twice by choupoSolve `
  + "in the browser: once as declared and once with the manipulated variable "
  + "moved.  Every temperature is the column's own published stage profile; "
  + "the differences between stages and between the two runs are taken in this "
  + "chapter's arithmetic.";

// ---- View geometry: where an instrument sits on the section -----------------
//
// A LAYOUT TABLE, not a claim.  The catalogue declares WHICH measurement drives
// WHICH valve; these numbers say where on the drawing each of those names is,
// and nothing else.  A name the catalogue introduces and this table does not
// place is reported rather than skipped — a silently undrawn loop is a
// structure the reader would believe they had seen.

const FW = 620, FH = 470;
const SHELL_X0 = 132, SHELL_X1 = 214, SHELL_TOP = 96, SHELL_BOT = 392;

interface Pt { x: number; y: number }

const VALVE_AT: { [name: string]: Pt } = {
  condenserDuty: { x: 388, y: 44 },
  distillate: { x: 500, y: 158 },
  reflux: { x: 268, y: 122 },
  boilup: { x: 388, y: 448 },
  bottoms: { x: 500, y: 424 },
  //  The feed valve rides the FEED STAGE, so it is placed per run rather than
  //  here (see `placeValve`).  No structure in the catalogue drives it today —
  //  a throughput loop would — and a valve nailed to one y would have been
  //  quietly wrong the first time one did.
};

const POINT_AT: { [name: string]: Pt } = {
  overhead: { x: 292, y: 62 },
  refluxDrum: { x: 420, y: 122 },
  sump: { x: 173, y: 420 },
  refluxLine: { x: 300, y: 100 },
  feedLine: { x: 60, y: 214 },
  // the two tray points are POSITIONED PER RUN (they depend on the stage the
  // criteria select), so they are filled in by `trayPoint` below.
};

/** The y of a stage on the shell.  The trays are the stages of `trayRange`:
 *  1 .. N-1 under the default total condenser (stage 1 is the top tray), 2 ..
 *  N-1 under a partial one (stage 1 is the condenser).  The reboiler, stage
 *  N, is not on the shell, and neither is a partial condenser. */
export function stageY(
  stage: number, nStages: number, condenser: CondenserType = "total",
): number {
  const { lo, hi } = trayRange(nStages, condenser);
  const trays = Math.max(1, hi - lo + 1);
  const i = Math.min(Math.max(stage - lo, 0), trays - 1);
  return SHELL_TOP + ((i + 0.5) * (SHELL_BOT - SHELL_TOP)) / trays;
}

const trayPoint = (
  stage: number, nStages: number, condenser: CondenserType,
): Pt => ({ x: SHELL_X1 + 10, y: stageY(stage, nStages, condenser) });

/** Where a valve sits.  Everything but the feed is fixed furniture; the feed
 *  valve follows the feed stage, because the feed pipe does. */
export function placeValve(
  name: string, feedStage: number, nStages: number,
  condenser: CondenserType = "total",
): Pt | null {
  if (name === "feed")
    return { x: 86, y: stageY(feedStage, nStages, condenser) };
  return VALVE_AT[name] ?? null;
}

/** The two-letter ISA tag for a controlled variable.  A tag this table does not
 *  know is drawn with its own first two letters rather than omitted. */
export function isaTag(controlled: string): string {
  const map: { [k: string]: string } = {
    pressure: "PC",
    condenserLevel: "LC",
    reboilerLevel: "LC",
    topComposition: "TC",
    bottomComposition: "TC",
    refluxFlow: "FC",
    feedFlow: "FC",
  };
  return map[controlled] ?? controlled.slice(0, 2).toUpperCase();
}

// ---- Display helpers --------------------------------------------------------

const fmt = (v: number | null | undefined, d = 4): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toPrecision(d) : "—";

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const STEEL = "#8d9aa8";
const SIGNAL = "#9575cd";
const HOT = "#ffb74d";
const COLD = "#26c6da";
const PICKED = "#66bb6a";
const WARN = "#ef5350";

// ---- The cross-section ------------------------------------------------------

/** The name of a structure as its catalogue label writes it, before the dash. */
const shortName = (s: { label: string }): string => s.label.split(" --")[0]!.trim();

interface SectionInput {
  structure: ControlStructure;
  nStages: number;
  feedStage: number;
  /** The tray the selected criterion picked, when one was computed. */
  sensorStage: number | null;
  /** WHICH criterion picked it.  Named on the drawing, because "the criterion"
   *  is exactly the word this tool exists to stop anybody using: the two do not
   *  agree, and a tray number quoted without its criterion is incomplete. */
  sensorCriterion: "sensitivity" | "slope" | null;
  /** Which quality loop the sensor tray belongs to (null when the chosen
   *  handle is not free for composition in this structure). */
  sensorLoop: ControlLoop | null;
  /** What stage 1 is (see `trayRange`). */
  condenser: CondenserType;
  busyOverlay: boolean;
}

/** The section a stage belongs to, by the feed stage: the rectifying trays
 *  sit above the feed, the stripping section runs from the feed stage down.
 *  Used only to SAY when a criterion put a loop's sensor in the other
 *  section, never to move the pick. */
export function sectionOf(
  stage: number, feedStage: number,
): "rectifyingTray" | "strippingTray" {
  return stage < feedStage ? "rectifyingTray" : "strippingTray";
}

function ColumnSection(
  { structure, nStages, feedStage, sensorStage, sensorCriterion, sensorLoop,
    condenser, busyOverlay }: SectionInput,
): JSX.Element {
  const { lo, hi } = trayRange(nStages, condenser);
  const trays: number[] = [];
  for (let s = lo; s <= hi; ++s) trays.push(s);

  const unplaced = structure.loops
    .filter((l) => placeValve(l.manipulates, feedStage, nStages, condenser) === null
      || (l.measuredAt !== "rectifyingTray" && l.measuredAt !== "strippingTray"
        && !POINT_AT[l.measuredAt]))
    .map((l) => l.controlled);

  const pointOf = (loop: ControlLoop): Pt | null => {
    if (loop.measuredAt === "rectifyingTray"
      || loop.measuredAt === "strippingTray") {
      if (sensorLoop && loop.controlled === sensorLoop.controlled
        && sensorStage !== null)
        return trayPoint(sensorStage, nStages, condenser);
      //  The OTHER quality loop: this tool computes one tray at a time, so its
      //  sensor is drawn at the middle of its own section and labelled as not
      //  selected.  Drawing it at a computed-looking position would claim a
      //  result nobody asked for.
      const top = loop.measuredAt === "rectifyingTray";
      let mid = top ? Math.max(lo, Math.round(nStages * 0.3))
        : Math.min(hi, Math.round(nStages * 0.72));
      //  Two bubbles on one tray would read as one sensor with two valves.
      if (sensorStage !== null && sensorLoop && Math.abs(mid - sensorStage) < 2) {
        const away = top ? sensorStage - 2 : sensorStage + 2;
        mid = away >= lo && away <= hi ? away : 2 * sensorStage - away;
      }
      return trayPoint(mid, nStages, condenser);
    }
    return POINT_AT[loop.measuredAt] ?? null;
  };
  //  C259 audit F4: the criteria rank EVERY tray, so the pick for a top loop
  //  can land below the feed.  Said on the drawing rather than hidden.
  const crossedSection = sensorStage !== null && sensorLoop !== null
    && (sensorLoop.measuredAt === "rectifyingTray"
      || sensorLoop.measuredAt === "strippingTray")
    && sectionOf(sensorStage, feedStage) !== sensorLoop.measuredAt;

  return (
    <Box style={{ flex: 1, minHeight: 0, position: "relative" }}>
      {busyOverlay && (
        <Box style={{ position: "absolute", inset: 0, display: "flex",
          alignItems: "center", justifyContent: "center", zIndex: 1,
          background: "light-dark(rgba(255,255,255,0.5), rgba(0,0,0,0.35))" }}>
          <Loader size="sm" />
        </Box>
      )}
      <svg viewBox={`0 0 ${FW} ${FH}`} width="100%" height="100%"
        preserveAspectRatio="xMidYMid meet" role="img"
        aria-label={`Cross-section of a two-product distillation column under `
          + `the ${shortName(structure)} control structure, with the instrument `
          + `bubbles, the control valves and the signal line from each `
          + `measurement to the valve it drives`}>

        {/* ---- the vessel ---- */}
        <rect x={SHELL_X0} y={SHELL_TOP} width={SHELL_X1 - SHELL_X0}
          height={SHELL_BOT - SHELL_TOP} fill="none" stroke={STEEL}
          strokeWidth={2} rx={6} />
        {trays.map((s) => (
          <line key={`t${s}`} x1={SHELL_X0 + 6} y1={stageY(s, nStages, condenser)}
            x2={SHELL_X1 - 6} y2={stageY(s, nStages, condenser)} stroke={GRID}
            strokeWidth={1} />
        ))}
        {/* condenser, drum, reboiler */}
        <rect x={330} y={44} width={104} height={34} fill="none"
          stroke={STEEL} strokeWidth={1.6} rx={4} />
        <text x={382} y={65} textAnchor="middle" fontSize={10} fill={INK}>
          condenser
        </text>
        <rect x={330} y={104} width={104} height={38} fill="none"
          stroke={STEEL} strokeWidth={1.6} rx={4} />
        <text x={370} y={127} textAnchor="middle" fontSize={10} fill={INK}>
          reflux drum
        </text>
        <rect x={330} y={396} width={104} height={36} fill="none"
          stroke={STEEL} strokeWidth={1.6} rx={4} />
        <text x={382} y={418} textAnchor="middle" fontSize={10} fill={INK}>
          reboiler
        </text>

        {/* ---- the piping ---- */}
        {/* overhead vapour: top of the shell to the condenser */}
        <polyline points={`${(SHELL_X0 + SHELL_X1) / 2},${SHELL_TOP} `
          + `${(SHELL_X0 + SHELL_X1) / 2},62 330,62`} fill="none"
          stroke={HOT} strokeWidth={2} />
        <text x={(SHELL_X0 + SHELL_X1) / 2 - 6} y={SHELL_TOP - 10}
          textAnchor="end" fontSize={11} fill={INK}
          stroke="var(--mantine-color-body)" strokeWidth={3} paintOrder="stroke">
          {condenser === "partial" && (
            <tspan x={(SHELL_X0 + SHELL_X1) / 2 - 6} dy={-13}>{nStages} stages: partial condenser +</tspan>)}
          <tspan x={(SHELL_X0 + SHELL_X1) / 2 - 6} dy={condenser === "partial" ? 13 : 0}>
            {condenser === "partial" ? "" : `${nStages} stages: `}{trays.length} trays + reboiler</tspan>
        </text>
        {/* condenser to drum */}
        <line x1={382} y1={78} x2={382} y2={104} stroke={COLD} strokeWidth={2} />
        {/* coolant into the condenser */}
        <line x1={388} y1={20} x2={388} y2={44} stroke={COLD} strokeWidth={2} />
        <text x={396} y={26} fontSize={10} fill={INK}>coolant</text>
        {/* drum to reflux, back into the top of the shell */}
        <polyline points={`330,122 ${SHELL_X1},122`} fill="none" stroke={COLD}
          strokeWidth={2} />
        <text x={276} y={114} fontSize={10} fill={INK}>reflux L</text>
        {/* drum to distillate */}
        <polyline points="434,122 470,122 470,158 520,158" fill="none"
          stroke={COLD} strokeWidth={2} />
        <text x={526} y={162} fontSize={11} fill={INK}>D</text>
        {/* sump to reboiler and back */}
        <polyline points={`${SHELL_X1},414 300,414 300,414 330,414`}
          fill="none" stroke={STEEL} strokeWidth={2} />
        <polyline points={`330,400 300,400 300,${SHELL_BOT} `
          + `${SHELL_X1},${SHELL_BOT}`} fill="none" stroke={HOT}
          strokeWidth={2} />
        <text x={230} y={386} fontSize={10} fill={INK}>boilup V</text>
        {/* steam into the reboiler */}
        <line x1={388} y1={432} x2={388} y2={458} stroke={HOT} strokeWidth={2} />
        <text x={400} y={456} fontSize={10} fill={INK}>steam</text>
        {/* bottoms */}
        <polyline points="434,424 520,424" fill="none" stroke={STEEL}
          strokeWidth={2} />
        <text x={526} y={428} fontSize={11} fill={INK}>B</text>
        {/* the sump itself */}
        <line x1={SHELL_X0} y1={SHELL_BOT} x2={SHELL_X0} y2={424}
          stroke={STEEL} strokeWidth={2} />
        <line x1={SHELL_X1} y1={SHELL_BOT} x2={SHELL_X1} y2={424}
          stroke={STEEL} strokeWidth={2} />
        <line x1={SHELL_X0} y1={424} x2={SHELL_X1} y2={424} stroke={STEEL}
          strokeWidth={2} />
        {/* feed */}
        <polyline points={`40,${stageY(feedStage, nStages, condenser)} `
          + `${SHELL_X0},${stageY(feedStage, nStages, condenser)}`} fill="none"
          stroke={STEEL} strokeWidth={2} />
        <text x={40} y={stageY(feedStage, nStages, condenser) - 8} fontSize={10} fill={INK}>
          feed (stage {feedStage})
        </text>

        {/* ---- the valves ---- */}
        {structure.loops.map((l) => {
          const v = placeValve(l.manipulates, feedStage, nStages, condenser);
          if (!v) return null;
          return (
            <g key={`v${l.controlled}`}>
              <path d={`M ${v.x - 8} ${v.y - 7} L ${v.x + 8} ${v.y + 7} `
                + `L ${v.x + 8} ${v.y - 7} L ${v.x - 8} ${v.y + 7} Z`}
                fill="none" stroke={STEEL} strokeWidth={1.6} />
            </g>
          );
        })}

        {/* ---- the loops: a bubble, a signal line, a valve ---- */}
        {structure.loops.map((l) => {
          const p = pointOf(l);
          const v = placeValve(l.manipulates, feedStage, nStages, condenser);
          if (!p || !v) return null;
          const isSensor = sensorLoop !== null
            && l.controlled === sensorLoop.controlled;
          const isUnpicked = l.kind === "quality" && !isSensor;
          const colour = isSensor ? PICKED
            : l.kind === "quality" ? INK : SIGNAL;
          return (
            <g key={`l${l.controlled}`}>
              <polyline points={`${p.x},${p.y} ${(p.x + v.x) / 2},${p.y} `
                + `${(p.x + v.x) / 2},${v.y} ${v.x},${v.y}`}
                fill="none" stroke={colour} strokeWidth={1.2}
                strokeDasharray="4 3" opacity={isUnpicked ? 0.45 : 1} />
              <circle cx={p.x} cy={p.y} r={11} fill="var(--mantine-color-body)"
                stroke={colour} strokeWidth={isSensor ? 2 : 1.4}
                opacity={isUnpicked ? 0.55 : 1} />
              <text x={p.x} y={p.y + 3.5} textAnchor="middle" fontSize={9}
                fill={colour} opacity={isUnpicked ? 0.7 : 1}>
                {isaTag(l.controlled)}
              </text>
              {l.ratioWith && (
                <text x={p.x} y={p.y - 15} textAnchor="middle" fontSize={8}
                  fill={colour}>
                  ratio ÷ {l.ratioWith}
                </text>
              )}
            </g>
          );
        })}

        {/* the computed tray, named on the drawing */}
        {sensorStage !== null && sensorLoop !== null && (
          <text x={trayPoint(sensorStage, nStages, condenser).x + 16}
            y={trayPoint(sensorStage, nStages, condenser).y + 3.5} fontSize={10}
            fill={PICKED} stroke="var(--mantine-color-body)" strokeWidth={3} paintOrder="stroke">
            stage {sensorStage} — picked by the{" "}
            {sensorCriterion === "sensitivity"
              ? "sensitivity criterion" : "slope criterion"}
          </text>
        )}
        {sensorStage !== null && crossedSection && (
          <text x={trayPoint(sensorStage, nStages, condenser).x + 16}
            y={trayPoint(sensorStage, nStages, condenser).y + 17} fontSize={9}
            fill={WARN} stroke="var(--mantine-color-body)" strokeWidth={3} paintOrder="stroke">
            a {sectionOf(sensorStage, feedStage) === "strippingTray"
              ? "stripping tray, below the feed" : "rectifying tray, above the feed"}
            {" "}— see the notes under the figure
          </text>
        )}
        {sensorLoop === null && (
          <text x={244} y={FH - 8} fontSize={10} fill={WARN}>
            the chosen handle is not free for composition in this structure —
            see the notes under the figure
          </text>
        )}
        {/* A loop this table cannot place IS reported, not skipped.  The
            catalogue may introduce a measurement point or a valve the layout
            has no coordinates for; drawing four loops of five in silence would
            be a structure the reader believes they have seen. */}
        {unplaced.length > 0 && (
          <text x={20} y={FH - 8} fontSize={10} fill={WARN}>
            not drawn (no place on this layout): {unplaced.join(", ")}
          </text>
        )}
      </svg>
    </Box>
  );
}

// ---- The tray-selection chart -----------------------------------------------

interface TrayChartInput {
  T: readonly number[];
  slope: readonly StageMetric[];
  sens: readonly StageMetric[];
  slopePick: StageMetric | null;
  sensPick: StageMetric | null;
  handle: Handle;
  condenser: CondenserType;
  busyOverlay: boolean;
}

const CX0 = 62, CX1 = 292, CY0 = 20, CY1 = 396;   // the profile panel
const DX0 = 356, DX1 = 596;                        // the criteria panel

function TrayChart(
  { T, slope, sens, slopePick, sensPick, handle, condenser, busyOverlay }:
    TrayChartInput,
): JSX.Element {
  const n = T.length;
  const finite = T.filter((v) => Number.isFinite(v));
  //  A profile with nothing finite in it is drawable as an empty frame rather
  //  than as NaN coordinates, which SVG renders as an invisible nothing with no
  //  hint that anything went wrong.
  const tLo = finite.length ? Math.min(...finite) : 0;
  const tHi = finite.length ? Math.max(...finite) : 1;
  const y = (stage: number) =>
    CY0 + ((CY1 - CY0) * (stage - 1)) / Math.max(1, n - 1);
  const xT = (t: number) =>
    CX0 + ((CX1 - CX0) * (t - tLo)) / Math.max(1e-9, tHi - tLo);

  const maxSlope = Math.max(1e-9, ...slope.map((m) => Math.abs(m.value)));
  const maxSens = Math.max(1e-9, ...sens.map((m) => Math.abs(m.value)));
  const halfWidth = (DX1 - DX0) / 2;
  const mid = (DX0 + DX1) / 2;

  return (
    <Box style={{ flex: 1, minHeight: 0, position: "relative" }}>
      {busyOverlay && (
        <Box style={{ position: "absolute", inset: 0, display: "flex",
          alignItems: "center", justifyContent: "center", zIndex: 1,
          background: "light-dark(rgba(255,255,255,0.5), rgba(0,0,0,0.35))" }}>
          <Loader size="sm" />
        </Box>
      )}
      <svg viewBox={`0 0 ${FW} ${FH}`} width="100%" height="100%"
        preserveAspectRatio="xMidYMid meet" role="img"
        aria-label="Stage temperature profile beside the two tray-selection
          criteria, with the stage each one selects marked">

        {/* ---- the profile ---- */}
        <text x={(CX0 + CX1) / 2} y={12} textAnchor="middle" fontSize={11}
          fill={INK}>stage temperature (K)</text>
        <polyline
          points={T.map((t, i) => Number.isFinite(t)
            ? `${xT(t).toFixed(2)},${y(i + 1).toFixed(2)}` : "")
            .filter(Boolean).join(" ")}
          fill="none" stroke={HOT} strokeWidth={2} />
        {T.map((t, i) => Number.isFinite(t) ? (
          <circle key={`p${i}`} cx={xT(t)} cy={y(i + 1)} r={2} fill={HOT} />
        ) : null)}
        <text x={CX0} y={CY1 + 18} fontSize={10} fill={INK}>
          {fmt(tLo, 5)}
        </text>
        <text x={CX1} y={CY1 + 18} textAnchor="end" fontSize={10} fill={INK}>
          {fmt(tHi, 5)}
        </text>
        <text x={16} y={(CY0 + CY1) / 2} fontSize={10} fill={INK}
          transform={`rotate(-90 16 ${(CY0 + CY1) / 2})`}>
          stage (1 = {condenser === "partial" ? "partial condenser" : "top tray"},
          {" "}{n} = reboiler)
        </text>

        {/* ---- the two criteria, back to back ---- */}
        <line x1={mid} y1={CY0} x2={mid} y2={CY1} stroke={GRID}
          strokeWidth={1} />
        <text x={DX0} y={12} fontSize={10} fill={COLD}>
          slope |T(n+1)−T(n)|
        </text>
        <text x={DX1} y={12} textAnchor="end" fontSize={10} fill={SIGNAL}>
          sensitivity to {HANDLE_TEXT[handle].label}
        </text>
        {slope.map((m) => (
          <rect key={`s${m.stage}`}
            x={mid - (halfWidth * Math.abs(m.value)) / maxSlope}
            y={y(m.stage) - 5}
            width={(halfWidth * Math.abs(m.value)) / maxSlope} height={10}
            fill={COLD} opacity={slopePick?.stage === m.stage ? 1 : 0.45} />
        ))}
        {sens.map((m) => (
          <rect key={`v${m.stage}`} x={mid}
            y={y(m.stage) - 5}
            width={(halfWidth * Math.abs(m.value)) / maxSens} height={10}
            fill={m.value < 0 ? WARN : SIGNAL}
            opacity={sensPick?.stage === m.stage ? 1 : 0.45} />
        ))}
        {slopePick && (
          <text x={DX0 - 4} y={y(slopePick.stage) + 3.5} textAnchor="end"
            fontSize={10} fill={COLD}>
            {slopePick.stage}
          </text>
        )}
        {sensPick && (
          <text x={DX1 + 4} y={y(sensPick.stage) + 3.5} fontSize={10}
            fill={SIGNAL}>
            {sensPick.stage}
          </text>
        )}
        <text x={mid} y={CY1 + 18} textAnchor="middle" fontSize={9} fill={INK}>
          bars are scaled to each criterion&apos;s own maximum — the two are
          not comparable in size, only in which stage they pick
        </text>
        <text x={DX1} y={CY1 + 32} textAnchor="end" fontSize={9} fill={WARN}>
          a red bar is a negative gain: the temperature falls when the handle
          rises
        </text>
      </svg>
    </Box>
  );
}

// ---- The heuristic card -----------------------------------------------------

function HeuristicCard(
  { h, structure }: { h: Heuristic; structure: string },
): JSX.Element {
  const st = stanceOn(h, structure);
  const cited = h.authority === "primaryLiterature";
  return (
    <Box style={{ borderLeft: `3px solid ${
      st === "favours" ? PICKED : st === "warnsAgainst" ? WARN : SIGNAL}`,
    paddingLeft: 10, marginBottom: 12 }}>
      <Group gap={6} wrap="wrap" align="center" mb={2}>
        {st && (
          <Badge size="xs" variant="light" tt="none"
            color={st === "favours" ? "green"
              : st === "warnsAgainst" ? "red" : "grape"}>
            {st === "favours" ? "favours this structure"
              : st === "warnsAgainst" ? "warns against this structure"
                : st === "conditional" ? "conditional on this structure"
                  : "neutral"}
          </Badge>
        )}
        <Badge size="xs" variant="outline" tt="none"
          color={cited ? "blue" : "orange"}>
          {cited ? "cited" : "Choupo Design Guide (signed)"}
        </Badge>
        <Tooltip withArrow multiline w={430} label={h.source.verificationNote}>
          <Badge size="xs" variant="light" tt="none"
            color={h.source.verification === "checkedCopy" ? "teal"
              : h.source.verification === "searchIndexQuotation" ? "yellow"
                : "red"}
            styles={{ root: { cursor: "help" } }}>
            {h.source.verification === "checkedCopy" ? "checked copy"
              : h.source.verification === "searchIndexQuotation"
                ? "citation not opened"
                : "unverified (general knowledge)"}
          </Badge>
        </Tooltip>
      </Group>
      <Text size="sm" style={{ lineHeight: 1.35 }}>{h.claim}</Text>
      <Text size="xs" c="dimmed" mt={3}>
        {h.source.author}{h.source.year ? ` (${h.source.year})` : ""},{" "}
        <i>{h.source.title}</i>. {h.source.publication}
        {h.source.locus ? ` — ${h.source.locus}` : ""}
      </Text>
      {h.validity && (
        <Text size="xs" c="dimmed" mt={3}>
          <b>Asserted for:</b> {h.validity}
        </Text>
      )}
      {h.notCovered && (
        <Text size="xs" c="dimmed" mt={2}>
          <b>Does not cover:</b> {h.notCovered}
        </Text>
      )}
    </Box>
  );
}

// ---- Worked examples ---------------------------------------------------------

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;
const MONO = { size: "xs", ff: "monospace" } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** Fixed decimals, or a dash while the run is not there. */
const fx = (v: number | null | undefined, d: number): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";

/** The valve a structure puts a named loop on, or the empty string. */
function valveOf(structure: ControlStructure | null, controlled: string): string {
  return structure?.loops.find((l) => l.controlled === controlled)?.manipulates ?? "";
}

/** The letter a valve name is written as in the naming convention. */
const VALVE_LETTER: { [valve: string]: string } = {
  reflux: "L", boilup: "V", distillate: "D", bottoms: "B", condenserDuty: "condenser duty",
};
const letterOf = (valve: string): string => VALVE_LETTER[valve] ?? (valve || "—");

// ---- The tool ---------------------------------------------------------------

export function ColumnControlTool(): JSX.Element {
  const catalogue = useMemo(() => readHeuristicsCatalogue(), []);
  const appResult = useStore((s) => s.runResult);
  const appFiles = useStore((s) => s.caseFiles);

  const [structureName, setStructureName] = useState<string>("LV");
  const structure = catalogue.structures.find((s) => s.name === structureName)
    ?? catalogue.structures[0] ?? null;
  const [handle, setHandle] = useState<Handle>("reflux");
  const [view, setView] = useState<"section" | "tray" | "rules">("section");
  const [stepPct, setStepPct] = useState(1);

  const [knobs, setKnobs] = useState<ColumnKnobValues>(defaultKnobValues);
  const setKnob = useCallback((id: string, v: number) => {
    setKnobs((s) => ({ ...s, [id]: v }));
  }, []);

  // Source: the chapter case solved here (DEFAULT) vs the app's current run.
  const appFeed = useMemo(
    () => findColumnFeeds(appResult?.profiles, appResult?.kpis)[0] ?? null,
    [appResult]);
  const [source, setSource] = useState<"classroom" | "current">("classroom");
  const src: "classroom" | "current" =
    appFeed !== null && source === "current" ? "current" : "classroom";
  const showToggle = appFeed !== null || source === "current";

  const relStep = stepPct / 100;
  const baseKey = useMemo(() => JSON.stringify(knobs), [knobs]);
  const pertKey = useMemo(
    () => JSON.stringify([knobs, handle, relStep]), [knobs, handle, relStep]);
  const baseOv = useMemo(() => baseOverrides(knobs), [knobs]);
  const pertOv = useMemo(
    () => perturbedOverrides(knobs, handle, relStep), [knobs, handle, relStep]);

  const witness = src === "classroom" ? COLUMN_CONTROL_WITNESS : null;
  const baseRun = useMethodRun(witness, baseOv, baseKey, "choupoSolve");
  const pertRun = useMethodRun(witness, pertOv, pertKey, "choupoSolve");
  const busy = baseRun.busy || pertRun.busy;

  const feed = useMemo(
    () => (src === "current" ? appFeed
      : findColumnFeeds(baseRun.result?.profiles, baseRun.result?.kpis)[0]
        ?? null),
    [src, appFeed, baseRun.result]);
  const pertFeed = useMemo(
    () => (src === "current" ? null
      : findColumnFeeds(pertRun.result?.profiles, pertRun.result?.kpis)[0]
        ?? null),
    [src, pertRun.result]);

  //  What stage 1 is.  The chapter case declares no condenser block, so it
  //  runs the engine's default TOTAL condenser (stage 1 = the top tray); the
  //  current run is read from the case's own flowsheetDict.
  const condenser: CondenserType = src === "current" && feed
    ? condenserTypeOf(appFiles?.flowsheet, feed.unit) : "total";

  const view0 = useMemo(() => {
    if (!feed) return null;
    const T = feed.profile.columns[T_COLUMN];
    if (!T) return null;
    const slope = slopeMetric(T, condenser);
    const Tp = pertFeed?.profile.columns[T_COLUMN];
    const sens = Tp ? sensitivityMetric(T, Tp, relStep, condenser) : [];
    return {
      unit: feed.unit, T, Tp: Tp ?? null, nStages: T.length, slope, sens,
      slopePick: pickStage(slope), sensPick: pickStage(sens),
      crossings: signChanges(sens),
      drum: drumStreams(feed.kpis),
    };
  }, [feed, pertFeed, relStep, condenser]);

  const sensorLoop = qualityLoopFor(structure, handle);
  const sensorCriterion: "sensitivity" | "slope" | null =
    view0?.sensPick ? "sensitivity" : view0?.slopePick ? "slope" : null;
  const sensorStage = view0?.sensPick?.stage ?? view0?.slopePick?.stage ?? null;
  const feedStage = Math.round(knobs["feedStage"] ?? WITNESS_FEED_STAGE);

  const controls = (
    <>
      <OriginMark of="assumption" note="the structure, the handle and the column values set on this chart" />
      {showToggle && (
        <SegmentedControl size="xs" value={src} fullWidth
          onChange={(v) => setSource(v === "current" ? "current" : "classroom")}
          data={[{ label: "Chapter case", value: "classroom" },
            { label: "Current run", value: "current" }]} />
      )}
      <Box>
        <Text size="xs" c="dimmed" mb={2}>view</Text>
        <SegmentedControl size="xs" value={view} fullWidth orientation="vertical"
          onChange={(v) => setView(v as "section" | "tray" | "rules")}
          data={[
            { label: "Cross-section (P&ID)", value: "section" },
            { label: "Tray selection", value: "tray" },
            { label: "Cited heuristics", value: "rules" },
          ]} />
      </Box>
      <Box>
        <Text size="xs" c="dimmed" mb={2}>control structure</Text>
        <SegmentedControl size="xs" value={structureName} fullWidth
          orientation="vertical" onChange={setStructureName}
          data={catalogue.structures.map((s) => ({
            label: shortName(s), value: s.name }))} />
      </Box>
      <Box>
        <Text size="xs" c="dimmed" mb={2}>
          manipulated variable of the temperature loop
        </Text>
        <SegmentedControl size="xs" value={handle} fullWidth
          onChange={(v) => setHandle(v as Handle)}
          data={[{ label: "reflux L", value: "reflux" },
            { label: "distillate D", value: "distillate" }]} />
        <Text size="xs" c="dimmed" mt={3} style={{ lineHeight: 1.25 }}>
          <TexText text={HANDLE_TEXT[handle].means} />
        </Text>
      </Box>
      {src === "classroom" && (
        <>
          {busy && (
            <Group gap={6} wrap="nowrap" align="center">
              <Loader size="xs" />
              <Text size="xs" c="dimmed">
                two solves: the base column and the perturbed one
              </Text>
            </Group>
          )}
          {COLUMN_CONTROL_KNOBS.map((k) => (
            <KnobSlider key={k.id} knob={k} value={knobs[k.id] ?? k.def}
              onChange={(v) => setKnob(k.id, v)} />
          ))}
          <KnobSlider
            knob={{ id: "step", label: "perturbation for the sensitivity",
              min: 0.25, max: 5, step: 0.25, unit: "% of the handle",
              why: "the sensitivity criterion is a finite difference with a "
                + "step size; a selected stage that changes with the step "
                + "marks a pick that depends on the step" }}
            value={stepPct} onChange={setStepPct} showWhy />
          <PanelNote>{PROVENANCE}</PanelNote>
        </>
      )}
      {src === "current" && (
        <PanelNote>
          The app&apos;s current run is read.  Only the slope criterion is
          available on it: the sensitivity criterion needs a second solve with
          the manipulated variable moved, and a finished run is one operating
          point.
        </PanelNote>
      )}
    </>
  );

  const engineErr = baseRun.err ?? pertRun.err;
  const alerts = (
    <>
      {src === "classroom" && engineErr !== null && (
        <Alert color="red" variant="light" m={12}
          title="The run refused or failed — the engine's message, verbatim">
          <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
            {engineErr}
          </Text>
        </Alert>
      )}
      {catalogue.refusals.length > 0 && (
        <Alert color="orange" variant="light" m={12}
          title={`${catalogue.refusals.length} heuristic record(s) could not `
            + "be read; each is named below"}>
          {catalogue.refusals.map((r) => (
            <Text key={r} size="xs" ff="monospace">{r}</Text>
          ))}
        </Alert>
      )}
    </>
  );

  const rules = structure ? heuristicsForStructure(catalogue, structure.name) : [];
  const trayRules = heuristicsForTopic(catalogue, "traySelection");
  const conflicts = structure ? conflictPairs(catalogue, structure.name) : [];

  const chips = (
    <Group gap="sm" wrap="wrap" align="center">
      {structure && (
        <Tooltip withArrow multiline w={430} label={structure.summary}>
          <Badge variant="light" color="grape" tt="none"
            styles={{ root: { cursor: "help" } }}>
            {structure.label}
          </Badge>
        </Tooltip>
      )}
      <Tooltip withArrow multiline w={440}
        label={"The largest |T(n+1) − T(n)| over the stages that are trays "
          + (condenser === "partial"
            ? "(stage 1 is the partial condenser and the last stage the "
              + "reboiler, so neither can carry a tray thermocouple).  "
            : "(with the default total condenser stage 1 is the top tray, "
              + "the condenser is not a stage, and the last stage is the "
              + "reboiler, which carries no tray thermocouple).  ")
          + "Read off one solved profile."}>
        <Badge variant="light" color="cyan" tt="none"
          styles={{ root: { cursor: "help" } }}>
          slope picks {view0?.slopePick
            ? `stage ${view0.slopePick.stage} (${fmt(view0.slopePick.value, 4)} K`
              + ` between it and stage ${view0.slopePick.stage + 1})`
            : "—"}
        </Badge>
      </Tooltip>
      <Tooltip withArrow multiline w={440}
        label={"The largest |ΔT| per 1 % move of the manipulated variable, "
          + "from a second solve of the same column.  A published table cannot "
          + "give this number: it belongs to this column at these settings "
          + "with this handle."}>
        <Badge variant="light" color="violet" tt="none"
          styles={{ root: { cursor: "help" } }}>
          sensitivity picks {view0?.sensPick
            ? `stage ${view0.sensPick.stage} `
              + `(${view0.sensPick.value >= 0 ? "+" : ""}`
              + `${fmt(view0.sensPick.value, 3)} K per 1 % of `
              + `${HANDLE_TEXT[handle].label})`
            : src === "current" ? "— (needs a second solve)" : "—"}
        </Badge>
      </Tooltip>
      {view0?.drum && (
        <Tooltip withArrow multiline w={450}
          label={"Choupo's Design Guide holds a level with the larger "
            + "stream leaving that drum, and both streams are on this run's "
            + "KPI row (L_rect and D, or R and D): "
            + `L/D = ${fmt(view0.drum.ratio, 4)}.  The rule ships no `
            + "threshold: the published forms differ on where 'larger' starts "
            + "to matter, none could be pinned to a checked page, and the chip "
            + "states which stream is larger and nothing more."}>
          <Badge variant="light" color="orange" tt="none"
            styles={{ root: { cursor: "help" } }}>
            leaving the drum: L/D = {fmt(view0.drum.ratio, 4)}, the{" "}
            {view0.drum.larger === "reflux" ? "reflux" : "distillate"} is the
            {" "}larger stream
          </Badge>
        </Tooltip>
      )}
      {view0?.slopePick && view0.sensPick && (
        <Badge variant="light" tt="none"
          color={view0.slopePick.stage === view0.sensPick.stage
            ? "green" : "orange"}>
          {view0.slopePick.stage === view0.sensPick.stage
            ? "the two criteria agree"
            : `the two criteria differ: stage ${view0.slopePick.stage} and `
              + `stage ${view0.sensPick.stage}`}
        </Badge>
      )}
    </Group>
  );

  const figure = !structure && view === "section" ? (
    <Box style={{ flex: 1, display: "flex", alignItems: "center",
      justifyContent: "center", padding: 12 }}>
      <Text size="sm" c="dimmed" ta="center" maw={520}>
        No control structure could be read from data/standards/heuristics/.
        The drawing is declared there, and the alert above names every record
        that could not be used.  The sections below are unaffected, because
        the count and the convention are not heuristics.
      </Text>
    </Box>
  ) : view === "section" && structure ? (
    <ColumnSection structure={structure}
      nStages={view0?.nStages ?? 15} feedStage={feedStage}
      sensorStage={sensorStage} sensorCriterion={sensorCriterion}
      sensorLoop={sensorLoop} condenser={condenser}
      busyOverlay={src === "classroom" && busy} />
  ) : view === "tray" ? (
    view0 ? (
      <TrayChart T={view0.T} slope={view0.slope} sens={view0.sens}
        slopePick={view0.slopePick} sensPick={view0.sensPick}
        handle={handle} condenser={condenser}
        busyOverlay={src === "classroom" && busy} />
    ) : (
      <Box style={{ flex: 1, display: "flex", alignItems: "center",
        justifyContent: "center", padding: 12 }}>
        {busy ? <Loader size="sm" /> : (
          <Text size="sm" c="dimmed" ta="center" maw={520}>
            The diagnostic needs a solved unit that publishes a per-stage
            profile whose axis is <b>{STAGE_COLUMN}</b> and which carries a{" "}
            <b>{T_COLUMN}</b> column, as a <code>distillationColumn</code>{" "}
            does.
          </Text>
        )}
      </Box>
    )
  ) : (
    <ScrollArea style={{ flex: 1, minHeight: 0 }} type="auto">
      <Box p={12}>
        <Text size="xs" c="dimmed" mb={8}>
          What the authorities assert about <b>{structure?.label ?? "the structure"}</b>.
          Where two disagree, both are shown with the conditions each
          assumed; nothing here is scored, weighted or reconciled.
        </Text>
        {rules.length === 0 && (
          <Text size="sm" c="dimmed" mb={12}>
            No record of the catalogue takes a stance on this structure; the
            absence of a stance is not a verdict.
          </Text>
        )}
        {structure && rules.map((h) => (
          <HeuristicCard key={h.file} h={h} structure={structure.name} />
        ))}
        {structure && conflicts.map(([a, b]) => (
          <Alert key={`${a.name}|${b.name}`} color="orange"
            variant="light" mb={12}
            title="Two authorities disagree here; the chapter does not resolve it">
            <Text size="xs">
              <b>{a.source.author} ({a.source.year})</b> {a.claim}
            </Text>
            <Text size="xs" mt={4}>
              <b>{b.source.author} ({b.source.year})</b> {b.claim}
            </Text>
            <Text size="xs" mt={6} c="dimmed">
              The conditions asserted by the two (the <i>Asserted for</i> lines
              above) differ.  Applying either claim to a column requires
              comparing that column with those conditions; the chapter assigns
              no weight to either.
            </Text>
          </Alert>
        ))}
        <Text size="xs" c="dimmed" mt={16} mb={6} style={{ fontWeight: 600 }}>
          On the choice of the tray
        </Text>
        {structure && trayRules.map((h) => (
          <HeuristicCard key={`t${h.file}`} h={h} structure={structure.name} />
        ))}
      </Box>
    </ScrollArea>
  );

  // ---- The run behind every example --------------------------------------------
  const run: EngineRun = {
    mode: "live", case: src === "classroom" ? COLUMN_CONTROL_WITNESS : "the run open in the workbench",
    busy: src === "classroom" && busy,
    responds: ["the column values of the chart", "the manipulated variable", "the perturbation"],
    runKey: src === "classroom" ? `${baseKey}|${pertKey}` : `run:${view0?.unit ?? ""}`,
  };
  const marks = (arithmetic: string) => (
    <>
      <OriginMark of={["engine", "assumption"]} run={run}
        set={["the column values of the chart", "the manipulated variable", "the perturbation"]} />
      <OriginMark of="page" arithmetic={arithmetic} />
    </>
  );
  const pending = (
    <Text size="sm" c="dimmed" data-example-pending="">
      The numbers of this example are read from the engine&apos;s run and appear when it has finished.
    </Text>
  );

  const nTray = view0 ? trayRange(view0.nStages, condenser) : null;
  const slopeAt = view0?.slopePick ? view0.slopePick.stage : null;
  const sensAt = view0?.sensPick ? view0.sensPick.stage : null;
  const handleLabel = HANDLE_TEXT[handle].label;

  // ---- Example 1: the valves left by the inventories ---------------------------
  const nInventory = structure?.loops.filter((l) => l.kind === "inventory").length ?? 0;
  const exampleCount = (
    <Example n={1} title="Valves left for composition in the structure of the chart">
      {structure ? (
        <>
          <OriginMark of={["page", "reference"]}
            arithmetic="5 valves − the inventory loops of the structure's record"
            note="the wiring is the catalogue record of the structure; the subtraction is this chapter's" />
          <Text {...MONO}>
            inventory loops of {shortName(structure)}: {nInventory} (pressure on {letterOf(valveOf(structure, "pressure"))},
            drum level on {letterOf(valveOf(structure, "condenserLevel"))}, sump level on {letterOf(valveOf(structure, "reboilerLevel"))})
          </Text>
          <Text {...MONO}>
            valves left: 5 − {nInventory} = {5 - nInventory}
            {" "}({structure.freeForComposition.map(letterOf).join(", ")} free for composition)
          </Text>
          {structure.loops.some((l) => l.kind === "fixedFlow") && (
            <Text size="xs" c="dimmed">
              One of the remaining valves is held on a fixed flow
              ({structure.loops.filter((l) => l.kind === "fixedFlow")
                .map((l) => letterOf(l.manipulates)).join(", ")}),
              so a single composition loop is closed.
            </Text>
          )}
        </>
      ) : (
        <Text size="sm" c="dimmed">The structure records could not be read.</Text>
      )}
    </Example>
  );

  // ---- Example 2: the row of the naming table ----------------------------------
  const exampleName = (
    <Example n={2} title="Naming of the structure of the chart">
      {structure ? (
        <>
          <OriginMark of={["page", "reference"]}
            arithmetic="the row of the naming table, read from the structure's record"
            note="the catalogue record of the structure" />
          <Text {...MONO}>
            {shortName(structure)}: free {structure.freeForComposition.map(letterOf).join(", ")};
            drum level on {letterOf(valveOf(structure, "condenserLevel"))};
            sump level on {letterOf(valveOf(structure, "reboilerLevel"))}
          </Text>
          <Text size="xs" c="dimmed">{structure.summary}</Text>
        </>
      ) : (
        <Text size="sm" c="dimmed">The structure records could not be read.</Text>
      )}
    </Example>
  );

  // ---- Example 3: the loop the chosen handle drives ----------------------------
  const exampleLoops = (
    <Example n={3} title="Temperature loops of the structure and the chosen handle">
      {structure ? (
        <>
          <OriginMark of={["page", "reference"]}
            arithmetic="the quality loops of the structure's record against the handle of the chart"
            note="the catalogue record of the structure" />
          {structure.loops.filter((l) => l.kind === "quality").map((l) => (
            <Text key={l.controlled} {...MONO}>
              {l.measuredAt === "rectifyingTray" ? "T_top" : "T_bot"} ← {letterOf(l.manipulates)}
              {l.ratioWith ? ` as the ratio ${letterOf(l.manipulates)}/${letterOf(l.ratioWith)}` : ""}
            </Text>
          ))}
          <Text size="xs">
            {sensorLoop
              ? <>The handle of the chart, {handleLabel}, drives the {sensorLoop.measuredAt === "rectifyingTray" ? "top" : "bottom"} temperature loop of {shortName(structure)}.</>
              : <>The handle of the chart, {handleLabel}, is held on {structure.loops.find((l) => l.manipulates === handle)?.controlled ?? "an inventory"} in {shortName(structure)}, and no temperature loop of this structure uses it.</>}
          </Text>
        </>
      ) : (
        <Text size="sm" c="dimmed">The structure records could not be read.</Text>
      )}
    </Example>
  );

  // ---- Example 4: the slope criterion ------------------------------------------
  const exampleSlope = (
    <Example n={4} title="Tray selected by the slope criterion">
      {marks("|T(n+1) − T(n)| for the adjacent trays, largest value")}
      {view0 && nTray && slopeAt !== null ? (
        <>
          <Text {...MONO}>
            {view0.nStages} stages; trays {nTray.lo} to {nTray.hi} ({condenser} condenser); pairs {nTray.lo} to {nTray.hi - 1}
          </Text>
          <Text {...MONO}>
            n* = {slopeAt}: T({slopeAt}) = {fx(view0.T[slopeAt - 1], 2)} K, T({slopeAt + 1}) = {fx(view0.T[slopeAt], 2)} K
          </Text>
          <Text {...MONO}>
            |T({slopeAt + 1}) − T({slopeAt})| = {fx(view0.slopePick?.value, 3)} K
          </Text>
        </>
      ) : pending}
    </Example>
  );

  // ---- Example 5: the sensitivity criterion ------------------------------------
  const exampleSens = (
    <Example n={5} title="Tray selected by the sensitivity criterion">
      {marks("(T_perturbed − T_base)/(relative step × 100), per 1 % of the handle")}
      {view0 && sensAt !== null && view0.Tp ? (
        <>
          <Text {...MONO}>
            handle {handleLabel}, step {fx(stepPct, 2)} % of the handle
          </Text>
          <Text {...MONO}>
            n* = {sensAt}: T_base = {fx(view0.T[sensAt - 1], 3)} K, T_perturbed = {fx(view0.Tp[sensAt - 1], 3)} K
          </Text>
          <Text {...MONO}>
            ΔT/Δu = {fx(view0.sensPick?.value, 4)} K per 1 % of the handle
          </Text>
          <Text size="xs">
            {view0.crossings.length > 0
              ? <>The response changes sign between stage {view0.crossings[0]!.below} and stage {view0.crossings[0]!.above}; a sensor there responds little to the handle.</>
              : <>The response keeps one sign over the trays of this run.</>}
            {" "}The slope criterion selects stage {slopeAt ?? "—"} and the sensitivity criterion stage {sensAt}
            {slopeAt === sensAt ? ": the two agree." : ": the two differ."}
          </Text>
        </>
      ) : src === "current" ? (
        <Text size="sm" c="dimmed">
          The current run is one operating point; the sensitivity criterion needs the second solve of the chapter case.
        </Text>
      ) : pending}
    </Example>
  );

  // ---- Example 6: the streams leaving the drum ---------------------------------
  const exampleDrum = (
    <Example n={6} title="Streams leaving the reflux drum">
      {marks("L = R·D where only R is published; the ratio L/D")}
      {view0?.drum ? (
        <>
          <Text {...MONO}>
            L = {fx(view0.drum.L, 3)} kmol/s, D = {fx(view0.drum.D, 3)} kmol/s; only the ratio is used
          </Text>
          <Text {...MONO}>
            L/D = {fx(view0.drum.ratio, 4)}: the {view0.drum.larger} is the larger stream
          </Text>
          <Text size="xs" c="dimmed">
            The Design Guide record holds the level with the larger stream leaving the drum and ships no
            threshold for &quot;larger&quot;.
          </Text>
        </>
      ) : pending}
    </Example>
  );

  // ---- The notes under the figure ----------------------------------------------
  const crossedSection = view0 && sensorLoop !== null && sensorStage !== null
    && (sensorLoop.measuredAt === "rectifyingTray" || sensorLoop.measuredAt === "strippingTray")
    && sectionOf(sensorStage, feedStage) !== sensorLoop.measuredAt;
  const figureNotes = (
    <Stack gap={4}>
      <Text size="xs" c="dimmed">
        <b>Cross-section</b> draws the selected structure as a P&amp;ID over a steady column: every valve, every
        instrument bubble and a dashed signal line from each measurement to the valve it drives.
        <b> Tray selection</b> plots the engine&apos;s stage-temperature profile beside the two criteria and
        marks the tray each one selects.  <b>Cited heuristics</b> lists what published authorities assert about
        the structure, including where two of them disagree.  Nothing in the three views is scored or ranked.
      </Text>
      {structure && sensorLoop === null && (
        <Text size="xs" c="red">
          In {shortName(structure)}, {handleLabel} is spent on{" "}
          {structure.loops.find((l) => l.manipulates === handle)?.controlled ?? "an inventory"}.
          The sensitivity above is a valid perturbation of this column, and no loop of this structure drives it.
        </Text>
      )}
      {view0 && crossedSection && sensorLoop !== null && sensorStage !== null && (
        <Text size="xs" c="dimmed">
          Stage {sensorStage} is a{" "}
          {sectionOf(sensorStage, feedStage) === "strippingTray"
            ? "stripping tray, at or below the feed"
            : "rectifying tray, above the feed"}{" "}
          (feed stage {feedStage}), and it carries the sensor of the{" "}
          {sensorLoop.measuredAt === "rectifyingTray" ? "top" : "bottom"} loop.  The criterion ranks every tray
          of either section, and the largest response of this handle lies there; whether a loop should measure in
          the other section is the question of the cited same-end heuristic (Cited heuristics view).
        </Text>
      )}
      <Text size="xs" c="dimmed">
        Every temperature is the column&apos;s own published stage profile; the chapter takes a difference between
        adjacent stages and a difference between two engine runs.  It computes no relative gain, because the
        engine publishes no gain matrix, and it shows no transient: a level that moves is an accumulation term and
        the engine has no dynamic column.
      </Text>
    </Stack>
  );

  const benchCard = (
    <Stack gap="sm">
      <OriginMark of={["engine", "page", "reference"]}
        note="the stage temperatures are two runs of the chapter case in this browser (choupoSolve); the slopes and the run-to-run differences are this chapter's arithmetic; the heuristics are their cited authors'" />
      {chips}
      <Box style={{ display: "grid", gap: 14,
        gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
        <Stack gap={8}>{controls}</Stack>
        <Box style={{ minWidth: 0, height: 500, display: "flex",
          flexDirection: "column" }}>
          {figure}
        </Box>
      </Box>
      {figureNotes}
    </Stack>
  );

  // ---- The chapter: one section per quantity or method, titled by it ------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number): string => COLUMN_CONTROL_STEPS.find((s) => s.n === n)!.title;
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: titleOf(n), pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "structure-chart", title: titleOf(1),
      pieces: [bench(benchCard), { kind: "step", n: 1 }, bench(exampleCount)] },
    section("structures", 2, bench(exampleName)),
    section("interaction", 3, bench(exampleLoops)),
    section("tray", 4, bench(exampleSlope), bench(exampleSens)),
    section("choice", 5, bench(exampleDrum)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Distillation column control: structure and instrumentation",
    question: COLUMN_CONTROL_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {view0 && slopeAt !== null
            ? <>The column of the chart has {view0.nStages} stages; the slope criterion selects stage {slopeAt}
              {sensAt !== null ? <> and the sensitivity criterion stage {sensAt}</> : null}.</>
            : <>The stage temperatures of the column of the chart are read from the engine&apos;s run and appear
              when it has finished.</>}
        </Text>
        <OriginMark of="engine" run={run} />
      </Group>
    ),
    steps: COLUMN_CONTROL_STEPS, quiz: COLUMN_CONTROL_QUIZ, limits: COLUMN_CONTROL_LIMITS,
    blocks,
  };
  return <LessonDocument tool="column-control" doc={doc} alerts={alerts} />;
}
