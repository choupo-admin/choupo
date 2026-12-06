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
  DryingCurveTool -- the two classical drying diagrams for the Methods
  workspace, side by side on ONE engine run:

      X(t)   moisture content against time: a straight constant-rate stretch
             that bends into the falling-rate tail.
      R(X)   the rate against the moisture -- the plot a student is asked to
             read the CRITICAL MOISTURE off, because X_c is exactly the corner
             where a flat line starts to slope.

  SELF-FEEDING (the classroom default, the BreakthroughTool contract): the
  tool clones its bundled WITNESS case

      tutorials/batch/drying/dryer01_sucrose_tray

  (2.0 kg dry sucrose wet to X_0 = 0.30 kg/kg, exposed over 0.5 m2 to a
  DECLARED, CONSTANT air environment at 60 C and Y = 0.010 kg/kg dry),
  writes the classroom knobs into the witness's own declared dict scalars
  (methodRun's textual override -- units and comments survive; a knob that
  misses its dict THROWS), and runs choupoBatch in the browser (WASM).  When
  the app's CURRENT run also carries a trajectory a source toggle appears, and
  the activation predicate then decides under "Current run".

  ZERO physics in TypeScript -- the standing Methods rule.  Every curve is an
  ENGINE COLUMN and every number is an ENGINE KPI:

      X(t)          trajectory column  <unit>.X_kg_kg
      R(X)          trajectory columns <unit>.R_kg_m2_s against <unit>.X_kg_kg
      the corner    KPI X_critical           (a DECLARED input, echoed back)
      the asymptote KPI X_equilibrium        (a RESULT: GAB at the air's a_w)
      the break     KPI t_critical           (OBSERVED, and OMITTED when the
                                              run never saw the crossing)
      the chips     T_wb, R_constant, latentDuty_kW, latentEnergy_kJ

  Nothing is re-derived here.  The ONE authorized view operation is ORDERING
  over engine numbers: `classifyPeriods` labels each emitted sample
  constant-rate or falling-rate by comparing the engine's own X against the
  engine's own X_c, with the SAME strict inequality the engine's flux uses
  (`if (X > X_c) return R_c;` -- BatchDryer::flux_), so a sample sitting
  exactly ON X_c lands on the FALLING side in the tool exactly as it does in
  the engine.  That is a comparison of two published numbers, not a model.

  THE ABSENT t_critical IS INFORMATION, NOT A HOLE.  The engine publishes
  t_critical only when the crossing was actually observed and omits the key
  entirely otherwise -- a deliberate design choice ("an absent number is not
  faked").  This tool therefore never renders it as 0 and never blanks it: it
  reports WHICH absence it is, from the engine's other numbers alone
  (X_initial at or below X_c => there was no constant-rate period to end;
  X_final still above X_c => the run ended INSIDE the constant-rate period;
  neither => stated as unexplained rather than guessed).  The endTime knob is
  wired so a student can produce that second state on purpose.

  The chart is inline SVG (the VanHeerden / EpsilonNtu / Merkel / Levenspiel
  precedent): the plotting bundle cannot load outside a browser, and the pure
  helpers (detector, column resolver, period classifier, knob map) must stay
  importable by the node test runner (tests/dryingCurveTool.test.ts).

  THE PAGE IS A SCROLLING LESSON, not an instrument panel: the two regimes are
  DEFINED before the diagrams and their design consequences stated after, with
  the knobs beside the plot rather than in a rail.  The prose is DATA
  (./dryingLesson.ts, DRYING_STEPS + DRYING_LIMITS) so the test runner can
  reach it, and it is rendered from ONE hoisted renderer used by BOTH returns
  -- a page whose explanation lives only in the branch that HAS a diagram
  loses the explanation exactly when there is nothing to explain.
\*---------------------------------------------------------------------------*/

import { useCallback, useMemo, useState } from "react";
import { TexText } from "./lessonStep.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { usePredictionCommit } from "./lessonPredict.js";
import { buildCurveDecision, loadCurveDecision, observedPace, type CurveDecisionRecord } from "./curveDecision.js";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Stack, Text, Title,
  Tooltip,
} from "@mantine/core";

import type { TrajectoryData } from "../../adapters/SolverAdapter.js";
import { useMethodRun, type ScalarOverride } from "../../case/methodRun.js";
import { useStore } from "../../state/store.js";
import {
  KnobField, KnobSlider, PanelNote,
} from "./knobPanel.js";
import { DRYING_LIMITS, DRYING_PREDICTIONS, DRYING_QUIZ, DRYING_STEPS } from "./dryingLesson.js";
// The padded display domain is a pure view helper with ONE home already (the
// Levenspiel-imports-Rayleigh precedent for sharing a helper between two
// method tools) -- re-declaring it here would be a second copy of the same
// arithmetic.
import { axisDomain, type Domain } from "./VanHeerdenTool.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  HotProductCard, LastPercentCard, LoadingCollapseCard, SprayChamberCard, TrayDayCard,
} from "./DryingCards.js";

/** Per-unit KPI block as the adapter delivers it (RunResult.kpis[unit]). */
export type UnitKpis = { [key: string]: number };
export type KpiMap = { [unitName: string]: UnitKpis };

// ---- The engine's emitted column names --------------------------------------
// BatchDryer::trajectoryExtras() publishes three extras and choupoBatch's
// writer prefixes each with the unit's own name:
//
//     csv << "," << unit->name() << "." << k;
//
// so the witness's trajectory.csv header reads, verbatim:
//
//     t,dryer.n_water,dryer.n_sucrose,dryer.n_N2,dryer.T,
//     dryer.X_kg_kg,dryer.R_kg_m2_s,dryer.evaporated_kg
//
// The SUFFIXES below are the contract; the prefix is whatever the case named
// its unit, which is why every lookup here goes through the resolver rather
// than a hardcoded "dryer.".

/** Moisture content on the dry-solid basis [kg water / kg dry solid]. */
export const X_COLUMN_SUFFIX = "X_kg_kg";
/** Drying flux over the exposed area [kg/(m2 s)]. */
export const R_COLUMN_SUFFIX = "R_kg_m2_s";
/** Cumulative evaporated moisture [kg] -- carried, not plotted. */
export const EVAPORATED_COLUMN_SUFFIX = "evaporated_kg";

/** The KPI keys a drying unit must publish for the two diagrams to mean
 *  anything: the corner, the asymptote, and the constant-rate flux. */
export const REQUIRED_DRYING_KPIS =
  ["X_critical", "X_equilibrium", "R_constant"] as const;

export interface DryingColumns {
  /** `<unit>.X_kg_kg` when the run carries it, else null. */
  X: string | null;
  /** `<unit>.R_kg_m2_s` when the run carries it, else null. */
  R: string | null;
  /** `<unit>.evaporated_kg` when the run carries it, else null. */
  evaporated: string | null;
}

/**
 * The column-name resolver, unit-prefix aware.  `columns` are the trajectory's
 * own names (Object.keys(trajectory.vars); a stray "t" matches nothing).  A
 * suffix that another unit happens to publish is NOT picked up -- the prefix
 * must be this unit's, exactly.
 */
export function resolveDryingColumns(
  columns: readonly string[], unit: string,
): DryingColumns {
  const pick = (suffix: string): string | null => {
    const name = `${unit}.${suffix}`;
    return columns.includes(name) ? name : null;
  };
  return {
    X: pick(X_COLUMN_SUFFIX),
    R: pick(R_COLUMN_SUFFIX),
    evaporated: pick(EVAPORATED_COLUMN_SUFFIX),
  };
}

/** Every unit name that publishes an X column, in the order the trajectory
 *  header declares them (the driver writes unit by unit, so that order is the
 *  flowsheet's own). */
export function dryingUnitsIn(columns: readonly string[]): string[] {
  const tail = `.${X_COLUMN_SUFFIX}`;
  const out: string[] = [];
  for (const c of columns) {
    if (!c.endsWith(tail)) continue;
    const unit = c.slice(0, c.length - tail.length);
    if (unit.length > 0 && !out.includes(unit)) out.push(unit);
  }
  return out;
}

// ---- Activation -------------------------------------------------------------

export interface DryingActivation {
  active: boolean;
  /** The drying unit whose columns and KPIs feed both diagrams. */
  unit: string | null;
  columns: DryingColumns;
}

const INACTIVE: DryingActivation = {
  active: false, unit: null,
  columns: { X: null, R: null, evaporated: null },
};

/**
 * Decide whether the run feeds this tool.  BOTH conditions must hold on the
 * SAME unit: the trajectory carries that unit's X and R columns, AND that
 * unit's KPI block carries the three drying KPIs the diagrams are built on.
 * A breakthrough run (c_out_/y_out_ columns, front KPIs) publishes no X
 * column and does not activate -- drawing its inventory under this tool's
 * name would be a different plot wearing this one's title.
 */
export function detectDryingCurve(
  columns: readonly string[], kpis: KpiMap | undefined,
): DryingActivation {
  if (!kpis) return INACTIVE;
  for (const unit of dryingUnitsIn(columns)) {
    const block = kpis[unit];
    if (!block) continue;
    const complete = REQUIRED_DRYING_KPIS.every((k) => {
      const v = block[k];
      return typeof v === "number" && Number.isFinite(v);
    });
    if (!complete) continue;
    const resolved = resolveDryingColumns(columns, unit);
    if (resolved.X === null || resolved.R === null) continue;
    return { active: true, unit, columns: resolved };
  }
  return INACTIVE;
}

// ---- The KPI block, verbatim ------------------------------------------------
// Every field is read straight off the engine's KPI map; a key the run did not
// publish is null and stays null.  t_critical is DELIBERATELY absent on a run
// that ended inside the constant-rate period, and `criticalTimeState` below is
// where that absence is turned into a sentence.

export interface DryingKpis {
  X_initial: number | null;
  X_final: number | null;
  X_critical: number | null;
  X_equilibrium: number | null;
  T_wb: number | null;
  R_constant: number | null;
  latentDuty_kW: number | null;
  latentEnergy_kJ: number | null;
  t_critical: number | null;
}

export function extractDryingKpis(block: UnitKpis | undefined): DryingKpis {
  const read = (key: string): number | null => {
    const v = block?.[key];
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  };
  return {
    X_initial: read("X_initial"),
    X_final: read("X_final"),
    X_critical: read("X_critical"),
    X_equilibrium: read("X_equilibrium"),
    T_wb: read("T_wb"),
    R_constant: read("R_constant"),
    latentDuty_kW: read("latentDuty_kW"),
    latentEnergy_kJ: read("latentEnergy_kJ"),
    t_critical: read("t_critical"),
  };
}

// ---- AUTHORIZED view operation: the period classifier -----------------------
// ORDERING over two engine numbers, and the ordering is the ENGINE's own.
// BatchDryer::flux_ reads:
//
//     scalar BatchDryer::flux_(scalar X) const
//     {
//         if (X > X_c_) return R_c_;
//         return R_c_ * (X - X_eq_) / (X_c_ - X_eq_);
//     }
//
// so the constant-rate branch is X STRICTLY ABOVE X_c and a sample sitting
// EXACTLY on X_c is already on the falling-rate branch.  This helper copies
// that comparison and nothing else: it computes no rate, and it never decides
// where the corner is -- the engine's X_c does.

export type DryingPeriod = "constant" | "falling";

/**
 * One label per emitted sample.  Null where the comparison cannot be made
 * (a non-finite X, or a non-finite X_c) -- an unlabelled point, never a
 * guessed one.
 */
export function classifyPeriods(
  X: readonly number[], Xc: number,
): (DryingPeriod | null)[] {
  const usableXc = Number.isFinite(Xc);
  return X.map((x) => {
    if (!usableXc || !Number.isFinite(x)) return null;
    return x > Xc ? "constant" : "falling";
  });
}

export interface PeriodSegment {
  period: DryingPeriod;
  /** First sample index of the run, inclusive. */
  start: number;
  /** One past the last sample index of the run. */
  end: number;
}

/** Contiguous runs of same-period samples, unlabelled points breaking a run.
 *  Pure index arithmetic over the classifier's output -- it is what lets the
 *  two periods be drawn in two colours without re-deciding anything. */
export function periodSegments(
  periods: readonly (DryingPeriod | null)[],
): PeriodSegment[] {
  const out: PeriodSegment[] = [];
  let current: PeriodSegment | null = null;
  for (let i = 0; i < periods.length; ++i) {
    const p = periods[i] ?? null;
    if (p === null) { current = null; continue; }
    if (current !== null && current.period === p) { current.end = i + 1; continue; }
    current = { period: p, start: i, end: i + 1 };
    out.push(current);
  }
  return out;
}

// ---- The absent t_critical, as a sentence -----------------------------------

export type CriticalTimeAbsence =
  /** X_initial is at or below X_c: the tray was already in the falling-rate
   *  period when the run started, so there was no constant-rate period to
   *  end.  The engine only records a crossing it watched happen. */
  | "startedAtOrBelowXc"
  /** X_final is still above X_c: the run ENDED inside the constant-rate
   *  period.  Extend endTime and the break time appears. */
  | "endedInConstantRate"
  /** Neither of the above can be read from the published KPIs -- said so,
   *  rather than picking whichever story fits. */
  | "unstated";

export type CriticalTimeState =
  | { present: true; t: number; note: string }
  | { present: false; t: null; absence: CriticalTimeAbsence; note: string };

/**
 * Turn the presence OR the absence of the engine's `t_critical` KPI into
 * something a student can read.  The value, when published, is the engine's
 * OBSERVED crossing (interpolated between the two accepted states that
 * bracket it), never the analytic estimate.  When it is absent this returns
 * an explanatory state -- never 0, never a blank -- and the reason is decided
 * by ordering the engine's OWN X_initial / X_final against its OWN X_c.
 */
export function criticalTimeState(k: DryingKpis): CriticalTimeState {
  if (k.t_critical !== null) {
    return {
      present: true, t: k.t_critical,
      note: "the engine observed the crossing of X_c between two accepted "
        + "states and interpolated it; dX/dt is exactly constant on that leg, "
        + "so the interpolation smooths nothing.",
    };
  }
  const Xc = k.X_critical;
  if (Xc !== null && k.X_initial !== null && k.X_initial <= Xc) {
    return {
      present: false, t: null, absence: "startedAtOrBelowXc",
      note: `no break time: the tray started at X_0 = ${fmt(k.X_initial)} `
        + `kg/kg, at or below X_c = ${fmt(Xc)} kg/kg, so there was no `
        + "constant-rate period for the run to leave.",
    };
  }
  if (Xc !== null && k.X_final !== null && k.X_final > Xc) {
    return {
      present: false, t: null, absence: "endedInConstantRate",
      note: `the run ended inside the constant-rate period -- it stopped at `
        + `X_final = ${fmt(k.X_final)} kg/kg, still above X_c = ${fmt(Xc)} `
        + "kg/kg, so the crossing never happened and the engine omits the "
        + "t_critical KPI entirely rather than faking a sentinel.  Raise "
        + "endTime and the break time appears.",
    };
  }
  return {
    present: false, t: null, absence: "unstated",
    note: "this run published no t_critical KPI, and its X_initial / X_final "
      + "/ X_critical do not say which absence it is -- reported as unknown "
      + "rather than guessed.",
  };
}

// ---- The engine's own sentence about the falling-rate law -------------------
// BatchDryer announces the law on EVERY run, and calls it what it is:
//
//   [batchDryer 'dryer'] MODELLING CHOICE, not physics: below X_c = 0.1200
//   kg/kg the flux falls LINEARLY in the free moisture, R = R_c (X - X_eq)/
//   (X_c - X_eq) -- the simplest defensible falling-rate law, and it is a
//   CHOICE this case makes
//
// and a DECLARED characteristic curve -- the witness declares f = Phi^n with
// n = 1 since 2026-09-29, so the n knob has a number to write -- is announced
// as
//
//   [batchDryer 'dryer'] CHARACTERISTIC DRYING CURVE (van Meel 1958),
//   declared: below X_c = 0.1200 kg/kg, R = R_c f(Phi), ... f = Phi^1.000;
//   source: ...
//
// The honesty chip quotes WHICHEVER of the two the run printed, verbatim,
// rather than a paraphrase of it.

const FALLING_RATE_MARKS = ["MODELLING CHOICE", "CHARACTERISTIC DRYING CURVE"];
const DRYER_TAG = /\[batchDryer '([^']*)'\]/;

/**
 * The engine's own falling-rate sentence, lifted out of the run log with its
 * `[batchDryer '<unit>']` prefix stripped and nothing else changed.  Null when
 * the log carries none -- the caller then says the sentence could not be read,
 * and never invents one.  When `unit` is given, a sentence tagged for ANOTHER
 * unit is never attributed to it.
 */
export function extractFallingRateNotice(
  log: string | undefined, unit?: string | null,
): string | null {
  if (!log) return null;
  const lines = log.split("\n")
    .filter((l) => FALLING_RATE_MARKS.some((m) => l.includes(m)));
  if (lines.length === 0) return null;
  const strip = (line: string): string => {
    const close = line.indexOf("] ");
    return (close >= 0 ? line.slice(close + 2) : line).trim();
  };
  if (unit === undefined || unit === null) return strip(lines[0]!);
  const mine = lines.find((l) => l.includes(`[batchDryer '${unit}']`));
  if (mine !== undefined) return strip(mine);
  // An untagged single announcement (a log shape without the unit prefix) is
  // still this run's; two candidates, or a tag naming someone else, are not.
  const tagged = lines.filter((l) => DRYER_TAG.test(l));
  if (tagged.length === 0 && lines.length === 1) return strip(lines[0]!);
  return null;
}

// ---- The classroom witness + its knob->dict map -----------------------------
// The STANDALONE feed: the tool clones this bundled tutorial, writes the knob
// values into its DECLARED dict scalars, and runs choupoBatch in the browser.
// Each knob names the FILE and dict KEY it writes; the defaults ARE the
// witness's authored values, and the test suite verifies every (file, key)
// resolves UNIQUELY against the real bundled raw text -- a knob that misses
// its dict would run the engine on the wrong question (applyScalarOverride
// throws instead).

/** Bundled identifier of the witness ("<category>/<subclass>/<case>" -- batch
 *  is a sub-classed category, so the `drying` segment is part of it). */
export const DRYING_WITNESS = "batch/drying/dryer01_sucrose_tray";

const FLOWSHEET = "system/flowsheetDict";
const CONTROL = "system/controlDict";

export interface DryingKnob {
  /** Stable id -- the key of the knob-value state bag. */
  id: string;
  /** What the student reads beside the control. */
  label: string;
  /** Witness file the knob writes into. */
  file: string;
  /** The dict key as written there. */
  key: string;
  /** The witness's own authored value -- the classroom default. */
  def: number;
  min: number;
  max: number;
  step: number;
  /** The unit the dict declares.  The knob writes the NUMBER only; the unit
   *  word in the dict survives the override untouched.  "" for keys the dict
   *  declares bare (the unit then lives in the label). */
  unit: string;
  /** One line of why this knob is here -- shown as its tooltip. */
  why: string;
  /** For a knob SHOWN in another quantity than the dict declares (the tray
   *  loading, kg/m2, written as the area, m2): the dict's own unit word, the
   *  dict's authored number, and the conversion.  The conversion is a ratio of
   *  the case's own authored charge, never a prediction. */
  dictUnit?: string;
  dictDef?: number;
  toDict?: (shown: number) => number;
}

/** The dry solid charged to the tray, kg: the witness's own authored charge
 *  (its header: "a tray holding 2.0 kg of dry sucrose"; held to the engine's
 *  campaign kpis by the tests).  It converts the loading knob to the area the
 *  dict declares: area = m_s / L. */
export const TRAY_DRY_SOLID_KG = 2.0;

export const DRYING_KNOBS: readonly DryingKnob[] = [
  // Labels and tooltips name their variables as inline math, \( ... \),
  // drawn by the shared TexText; String.raw keeps the backslashes literal.
  // `T        333.15 K;` inside operation.air -- the only line-anchored `T`
  // in the flowsheetDict, so the key resolves uniquely there.
  { id: "airT", label: String.raw`air temperature \(T\)`, file: FLOWSHEET,
    key: "T",
    def: 333.15, min: 300, max: 373, step: 0.5, unit: "K",
    why: String.raw`the declared air environment's dry-bulb temperature: it `
      + String.raw`sets the wet bulb the surface is held at, hence the whole `
      + String.raw`constant-rate flux -- the engine recomputes \(T_\mathrm{wb}\) `
      + "by adiabatic saturation" },
  // `Y        0.010;` -- declared bare (kg/kg lives in the dict's comment).
  { id: "airY", label: String.raw`air humidity \(Y\) (kg/kg dry)`,
    file: FLOWSHEET, key: "Y",
    def: 0.010, min: 0.001, max: 0.02, step: 0.001, unit: "",
    why: "the air's humidity ratio: it is both ends of the drying problem -- "
      + String.raw`the mass-transfer driving force \(Y_\mathrm{sat}(T_\mathrm{wb}) - Y\) `
      + "and, through the air's water activity (its relative humidity as a fraction: the floor of the Start chapter), the GAB equilibrium moisture "
      + String.raw`\(X_\mathrm{eq}\) the tail aims at` },
  { id: "area", label: String.raw`tray loading \(L = m_s/A\)`, file: FLOWSHEET,
    key: "area",
    def: 4, min: 1, max: 20, step: 0.5, unit: "kg/m2",
    dictUnit: "m2", dictDef: 0.5, toDict: (L) => TRAY_DRY_SOLID_KG / L,
    why: String.raw`kilograms of dry solid on each square metre of exposed `
      + String.raw`surface: the page writes the area \(A = m_s/L\) into the `
      + String.raw`case.  It scales the time of the whole curve, \(t_c\) and `
      + String.raw`the tail alike, without touching the flux \(R_c\), so `
      + String.raw`\(R(X)\) does not move at all` },
  { id: "criticalMoisture", label: String.raw`critical moisture \(X_c\) (kg/kg)`,
    file: FLOWSHEET, key: "criticalMoisture",
    def: 0.12, min: 0.02, max: 0.28, step: 0.005, unit: "",
    why: "the measured break between the two periods -- drag it and watch "
      + String.raw`the corner in \(R(X)\) move to exactly where you put it, `
      + String.raw`because in this model \(X_c\) is an input, not a result` },
  // `exponent  1.0;` inside operation.dryingCurve -- the witness declares
  // its linear falling rate as the power curve f = Phi^n with n = 1, so this
  // knob bends the curve without adding a word to the dict.
  { id: "curveExponent",
    label: String.raw`drying-curve exponent \(n\) in \(f = \Phi^{n}\)`,
    file: FLOWSHEET, key: "exponent",
    def: 1, min: 0.3, max: 3, step: 0.1, unit: "",
    why: String.raw`the shape of the falling-rate period, \(f = R/R_c = \Phi^{n}\) `
      + String.raw`with \(\Phi = (X - X_\mathrm{eq})/(X_c - X_\mathrm{eq})\): `
      + String.raw`\(n = 1\) is the linear law and its exponential tail; `
      + String.raw`\(n < 1\) keeps the rate high and reaches \(X_\mathrm{eq}\) in `
      + String.raw`finite time; \(n > 1\) drops the rate early and leaves an `
      + String.raw`algebraic tail slower than the exponential.  The corner at `
      + String.raw`\(X_c\) and the whole constant-rate period do not move -- the `
      + "curve is a property of the material's internal transport, not of "
      + "the air" },
  // controlDict declares `endTime 3000;` bare (the seconds live in a comment).
  { id: "endTime", label: String.raw`run horizon \(t_\mathrm{end}\) (endTime, s)`,
    file: CONTROL, key: "endTime",
    def: 3000, min: 500, max: 20000, step: 100, unit: "",
    why: "the run's horizon.  Below the break time (~1030 s at the authored "
      + "settings) the run ends inside the constant-rate period, the engine "
      + String.raw`omits the t_critical KPI entirely, and this tool says which `
      + "absence that is instead of drawing a zero" },
];

// Candidate knobs deliberately ABSENT, each recorded BY KIND so a reason
// cannot rot into an accident.  The test suite pins every entry: a
// `resolves: false` row must make applyScalarOverride THROW against the real
// bundled raw text, and a `resolves: true` row must NOT -- the VanHeerden
// precedent, where the difference between "unreachable" and "reachable but
// declined" is itself part of the contract.
export type DryingAbsenceKind =
  /** The value is not the first token after the key: the line-anchored
   *  `key value [unit];` grammar cannot address it. */
  | "bracketDimensions"
  /** Declared inside a one-line `{ ... }` block, so the key is not at the
   *  start of its line and the anchored grammar never sees it. */
  | "inlineOneLineBlock"
  /** A WORD, not a scalar: the override replaces a NUMBER and nothing else. */
  | "word"
  /** Addressable, and deliberately not exposed -- with the reason stated. */
  | "addressableButDeclined";

export interface DryingAbsence {
  id: string;
  file: string;
  key: string;
  kind: DryingAbsenceKind;
  /** Whether the key resolves in the witness's raw text AT ALL -- pinned by
   *  the tests in both directions. */
  resolves: boolean;
  why: string;
}

export const DRYING_ABSENCES: readonly DryingAbsence[] = [
  { id: "k_Y", file: FLOWSHEET, key: "k_Y", kind: "bracketDimensions",
    resolves: false,
    why: "the witness declares the gas-film coefficient with bracket "
      + "dimensions (`k_Y [1 -2 -1 0 0]  0.05;`), so the number is not the "
      + "first token after the key and the line-anchored grammar does not "
      + "reach it -- the same gap BreakthroughTool records for its LDF "
      + "coefficient.  It would need a methodRun grammar extension, not a "
      + "workaround here." },
  { id: "initialMoisture", file: "0/internalStates/dryer", key: "water",
    kind: "inlineOneLineBlock", resolves: false,
    why: "X_0 lives in `molarComposition { sucrose 0.14924928;  water "
      + "0.85075072; }` -- an inline one-line block, so `water` is not at "
      + "the start of its line and the anchored grammar cannot address it.  "
      + "Two fractions constrained to sum to 1 are not one scalar knob "
      + "anyway (the BreakthroughTool feed-composition precedent)." },
  { id: "carrier", file: FLOWSHEET, key: "carrier", kind: "word",
    resolves: false,
    why: "`carrier  N2;` is a word.  The override replaces the number of a "
      + "declared scalar, so this key does not resolve at all -- the "
      + "VanHeerden `thermalMode adiabatic;` precedent." },
  { id: "totalMoles", file: "0/internalStates/dryer", key: "totalMoles",
    kind: "addressableButDeclined", resolves: true,
    why: "addressable, and deliberately not a knob: it scales the dry solid "
      + "and its moisture in the same proportion, so X_0 -- the quantity "
      + "both diagrams are drawn against -- does not move at all.  What it "
      + "would move is the charge, and with it the hand estimate the "
      + "witness prints in its own header; a knob that silently invalidates "
      + "the printed hand check would leave the tool teaching a case other "
      + "than the one it names." },
  { id: "deltaT", file: CONTROL, key: "deltaT",
    kind: "addressableButDeclined", resolves: true,
    why: "addressable, and deliberately not a knob: the RK4 step is a "
      + "numerics choice the case header argues for (far inside the "
      + "falling-rate stability bound).  Exposing it would let a student "
      + "move the answer without moving the question." },
];

export type DryingKnobValues = { [id: string]: number };

/** The witness's authored values -- the classroom baseline. */
export function defaultKnobValues(): DryingKnobValues {
  const out: DryingKnobValues = {};
  for (const k of DRYING_KNOBS) out[k.id] = k.def;
  return out;
}

/** Knob values -> methodRun ScalarOverrides.  Non-finite values are dropped
 *  (that knob keeps the witness's authored number) -- never written as NaN. */
export function knobOverrides(values: DryingKnobValues): ScalarOverride[] {
  const out: ScalarOverride[] = [];
  for (const k of DRYING_KNOBS) {
    const v = values[k.id];
    if (v !== undefined && Number.isFinite(v))
      out.push({ file: k.file, key: k.key, value: k.toDict ? k.toDict(v) : v });
  }
  return out;
}

// The provenance line, always visible in classroom mode.
const PROVENANCE =
  `Runs tutorials/${DRYING_WITNESS} (2.0 kg dry sucrose wet to `
  + String.raw`\(X_0 = 0.30\) kg/kg, 0.5 m² exposed, a loading of \(L = 4\) kg/m², to declared 60 C air at `
  + String.raw`\(Y = 0.010\)) with your parameters, in your browser `
  + String.raw`(choupoBatch WASM).  \(X\) and \(R\) are the dryer's own `
  + String.raw`trajectory columns; \(X_c\), \(X_\mathrm{eq}\), `
  + String.raw`\(T_\mathrm{wb}\), \(R_c\) and the break time are its KPIs.`;


// ---- Display formatting -----------------------------------------------------

function fmt(v: number | null | undefined, d = 5): string {
  return typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(d))) : "—";
}
const fmtTick = (v: number) => String(Number(v.toPrecision(4)));

// ---- Chart frame (viewBox units, the sibling tools' conventions) ------------

const FW = 640, FH = 420;
const FX0 = 82, FX1 = 606, FY0 = 18, FY1 = 372;

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const CONSTANT_COLOR = "#26c6da";   // the flat stretch: rate held at R_c
const FALLING_COLOR = "#ffb74d";    // the tail: the DECLARED linear law
const XC_COLOR = "#ef5350";         // the corner -- a declared input
const XEQ_COLOR = "#66bb6a";        // the asymptote -- an engine result
const TCRIT_COLOR = "#ba68c8";      // the observed break time

interface Frame {
  toX: (x: number) => number;
  toY: (y: number) => number;
  xDom: Domain;
  yDom: Domain;
}

function makeFrame(xDom: Domain, yDom: Domain): Frame {
  return {
    xDom, yDom,
    toX: (x) => FX0 + ((FX1 - FX0) * (x - xDom.lo)) / (xDom.hi - xDom.lo || 1),
    toY: (y) => FY1 - ((FY1 - FY0) * (y - yDom.lo)) / (yDom.hi - yDom.lo || 1),
  };
}

const ticksOf = (d: Domain) =>
  [0, 0.25, 0.5, 0.75, 1].map((f) => d.lo + f * (d.hi - d.lo));

function Axes({ frame, xLabel, yLabel }: {
  frame: Frame; xLabel: string; yLabel: string;
}): JSX.Element {
  return (
    <>
      {ticksOf(frame.xDom).map((t) => (
        <g key={`gx${t}`}>
          <line x1={frame.toX(t)} y1={FY0} x2={frame.toX(t)} y2={FY1}
            stroke={GRID} strokeWidth={0.6} />
          <text x={frame.toX(t)} y={FY1 + 16} textAnchor="middle"
            fontSize={11} fill={INK}>{fmtTick(t)}</text>
        </g>
      ))}
      {ticksOf(frame.yDom).map((t) => (
        <g key={`gy${t}`}>
          <line x1={FX0} y1={frame.toY(t)} x2={FX1} y2={frame.toY(t)}
            stroke={GRID} strokeWidth={0.6} />
          <text x={FX0 - 6} y={frame.toY(t) + 4} textAnchor="end"
            fontSize={11} fill={INK}>{fmtTick(t)}</text>
        </g>
      ))}
      <text x={(FX0 + FX1) / 2} y={FH - 6} textAnchor="middle"
        fontSize={12} fill={INK}>{xLabel}</text>
      <text x={16} y={(FY0 + FY1) / 2} textAnchor="middle" fontSize={12}
        fill={INK} transform={`rotate(-90 16 ${(FY0 + FY1) / 2})`}>
        {yLabel}
      </text>
    </>
  );
}

/** One polyline per period run.  A run that does not start at sample 0 is
 *  extended BACK by one sample so the two colours meet without a gap -- that
 *  extra point is an ENGINE sample the neighbouring run already owns, never a
 *  point this file makes up. */
function periodPolylines(
  xs: readonly number[], ys: readonly number[],
  segments: readonly PeriodSegment[], frame: Frame,
): JSX.Element[] {
  return segments.map((seg, i) => {
    const from = seg.start > 0 ? seg.start - 1 : seg.start;
    const pts: string[] = [];
    for (let j = from; j < seg.end; ++j) {
      const x = xs[j];
      const y = ys[j];
      if (x === undefined || y === undefined) continue;
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      pts.push(`${frame.toX(x).toFixed(2)},${frame.toY(y).toFixed(2)}`);
    }
    if (pts.length < 2) return <g key={`seg${i}`} />;
    return (
      <polyline key={`seg${i}`} points={pts.join(" ")} fill="none"
        strokeWidth={2}
        stroke={seg.period === "constant" ? CONSTANT_COLOR : FALLING_COLOR} />
    );
  });
}

function BusyVeil({ on }: { on: boolean }): JSX.Element | null {
  if (!on) return null;
  return (
    <Box style={{ position: "absolute", inset: 0, display: "flex",
      alignItems: "center", justifyContent: "center", zIndex: 1,
      background: "light-dark(rgba(255,255,255,0.5), rgba(0,0,0,0.35))" }}>
      <Loader size="sm" />
    </Box>
  );
}

// ---- Pane 1: X(t) -----------------------------------------------------------

interface XtInput {
  t: readonly number[];
  X: readonly number[];
  segments: readonly PeriodSegment[];
  k: DryingKpis;
  tCrit: CriticalTimeState;
  busyOverlay: boolean;
}

function XversusTSvg(
  { t, X, segments, k, tCrit, busyOverlay }: XtInput,
): JSX.Element {
  const guides = [k.X_critical, k.X_equilibrium]
    .filter((v): v is number => v !== null);
  const xDom = axisDomain([t], 0.02) ?? { lo: 0, hi: 1 };
  const yDom = axisDomain([X, guides], 0.08) ?? { lo: 0, hi: 1 };
  const frame = makeFrame(xDom, yDom);

  return (
    <Box style={{ flex: 1, minHeight: 0, position: "relative" }}>
      <BusyVeil on={busyOverlay} />
      <svg viewBox={`0 0 ${FW} ${FH}`} width="100%" height="100%"
        preserveAspectRatio="xMidYMid meet" role="img"
        aria-label="Drying curve: moisture content against time, the
          constant-rate stretch and the falling-rate tail in two colours,
          with the engine's critical and equilibrium moisture as guides">
        <Axes frame={frame}
          xLabel="time t (s)"
          yLabel="moisture X (kg water / kg dry solid)" />

        {/* The two engine-published levels the curve is read against. */}
        {k.X_critical !== null && (
          <g>
            <line x1={FX0} y1={frame.toY(k.X_critical)}
              x2={FX1} y2={frame.toY(k.X_critical)}
              stroke={XC_COLOR} strokeWidth={1.2} strokeDasharray="5 4" />
            <text x={FX0 + 6} y={frame.toY(k.X_critical) - 4} fontSize={10}
              fill={XC_COLOR}>X_c = {fmtTick(k.X_critical)} kg/kg</text>
          </g>
        )}
        {k.X_equilibrium !== null && (
          <g>
            <line x1={FX0} y1={frame.toY(k.X_equilibrium)}
              x2={FX1} y2={frame.toY(k.X_equilibrium)}
              stroke={XEQ_COLOR} strokeWidth={1.2} strokeDasharray="2 4" />
            <text x={FX0 + 6} y={frame.toY(k.X_equilibrium) - 4} fontSize={10}
              fill={XEQ_COLOR}>X_eq = {fmtTick(k.X_equilibrium)} kg/kg</text>
          </g>
        )}

        {periodPolylines(t, X, segments, frame)}

        {/* The break time -- the engine's OBSERVED crossing, drawn only when
            the engine published it.  Its absence is a SENTENCE below the
            chart, never a marker at zero. */}
        {tCrit.present && tCrit.t >= xDom.lo && tCrit.t <= xDom.hi && (
          <g>
            <line x1={frame.toX(tCrit.t)} y1={FY0}
              x2={frame.toX(tCrit.t)} y2={FY1}
              stroke={TCRIT_COLOR} strokeWidth={1.6} />
            <text x={frame.toX(tCrit.t) + 5} y={FY0 + 14} fontSize={10}
              fill={TCRIT_COLOR}>
              t_critical = {fmtTick(tCrit.t)} s
            </text>
          </g>
        )}

        <text x={FX1 - 6} y={FY0 + 14} textAnchor="end" fontSize={10}
          fill={CONSTANT_COLOR}>constant rate (X &gt; X_c)</text>
        <text x={FX1 - 6} y={FY0 + 28} textAnchor="end" fontSize={10}
          fill={FALLING_COLOR}>falling rate (X ≤ X_c)</text>
      </svg>
    </Box>
  );
}

// ---- Pane 2: R(X) -- the plot X_c is read off ------------------------------

interface RxInput {
  X: readonly number[];
  R: readonly number[];
  segments: readonly PeriodSegment[];
  k: DryingKpis;
  busyOverlay: boolean;
}

function RversusXSvg({ X, R, segments, k, busyOverlay }: RxInput): JSX.Element {
  const xGuides = [k.X_critical, k.X_equilibrium]
    .filter((v): v is number => v !== null);
  const yGuides = [0, ...(k.R_constant !== null ? [k.R_constant] : [])];
  const xDom = axisDomain([X, xGuides], 0.04) ?? { lo: 0, hi: 1 };
  const yDom = axisDomain([R, yGuides], 0.08) ?? { lo: 0, hi: 1 };
  const frame = makeFrame(xDom, yDom);

  const vGuide = (
    x: number, color: string, label: string, dy: number,
  ): JSX.Element | null => {
    if (x < xDom.lo || x > xDom.hi) return null;
    return (
      <g>
        <line x1={frame.toX(x)} y1={FY0} x2={frame.toX(x)} y2={FY1}
          stroke={color} strokeWidth={1.4} strokeDasharray="5 4" />
        <text x={frame.toX(x) + 4} y={FY0 + dy} fontSize={10} fill={color}>
          {label}
        </text>
      </g>
    );
  };

  return (
    <Box style={{ flex: 1, minHeight: 0, position: "relative" }}>
      <BusyVeil on={busyOverlay} />
      <svg viewBox={`0 0 ${FW} ${FH}`} width="100%" height="100%"
        preserveAspectRatio="xMidYMid meet" role="img"
        aria-label="Drying rate against moisture content: the flat
          constant-rate line, the corner at the engine's critical moisture,
          and the falling-rate segment heading for the equilibrium moisture">
        <Axes frame={frame}
          xLabel="moisture X (kg water / kg dry solid) — the run moves right to left"
          yLabel="drying flux R (kg / m² s)" />

        {/* R = 0: where the declared falling-rate law sends the flux, and the
            level the tail's aim at X_eq is read against. */}
        {yDom.lo <= 0 && 0 <= yDom.hi && (
          <line x1={FX0} y1={frame.toY(0)} x2={FX1} y2={frame.toY(0)}
            stroke={INK} strokeWidth={1} strokeDasharray="2 4" />
        )}

        {/* R_c: the engine's constant-rate flux -- the flat stretch's level. */}
        {k.R_constant !== null && (
          <g>
            <line x1={FX0} y1={frame.toY(k.R_constant)}
              x2={FX1} y2={frame.toY(k.R_constant)}
              stroke={CONSTANT_COLOR} strokeWidth={1} strokeDasharray="3 4" />
            <text x={FX0 + 6} y={frame.toY(k.R_constant) - 4} fontSize={10}
              fill={CONSTANT_COLOR}>
              R_c = {k.R_constant.toExponential(4)} kg/(m² s)
            </text>
          </g>
        )}

        {periodPolylines(X, R, segments, frame)}

        {k.X_critical !== null
          && vGuide(k.X_critical, XC_COLOR,
            `X_c = ${fmtTick(k.X_critical)} — the corner`, 14)}
        {k.X_equilibrium !== null
          && vGuide(k.X_equilibrium, XEQ_COLOR,
            `X_eq = ${fmtTick(k.X_equilibrium)} — R goes to 0 here`, 30)}
      </svg>
    </Box>
  );
}

// ---- The tool ---------------------------------------------------------------

export function DryingCurveTool({ recorded }: { recorded?: CurveDecisionRecord | null } = {}): JSX.Element {
  const committed = usePredictionCommit(DRYING_PREDICTIONS[0].id);
  const ready = committed !== null;
  const appResult = useStore((s) => s.runResult);

  // Source: the self-fed classroom witness (DEFAULT) vs the app's current run.
  // The toggle appears whenever the current run carries a trajectory at all;
  // the activation predicate then decides under "Current run", so a
  // non-drying batch run still reaches an empty state that explains itself.
  const hasAppTrajectory = appResult?.trajectory !== undefined;
  const [source, setSource] = useState<"classroom" | "current">("classroom");
  const src: "classroom" | "current" =
    hasAppTrajectory && source === "current" ? "current" : "classroom";

  const [knobs, setKnobs] = useState<DryingKnobValues>(defaultKnobValues);
  const setKnob = useCallback((id: string, v: number) => {
    setKnobs((s) => ({ ...s, [id]: v }));
  }, []);
  const knobsKey = useMemo(() => JSON.stringify(knobs), [knobs]);
  const overrides = useMemo(() => knobOverrides(knobs), [knobs]);
  const [pane, setPane] = useState<"Xt" | "RX">("Xt");

  const { result: classroom, err, busy } = useMethodRun(
    src === "classroom" && ready ? DRYING_WITNESS : null,
    overrides, knobsKey, "choupoBatch");

  const result = src === "current" ? appResult : classroom;
  const trajectory: TrajectoryData | undefined = result?.trajectory;
  const kpis: KpiMap | undefined = result?.kpis;

  const detection = useMemo(
    () => detectDryingCurve(
      trajectory ? Object.keys(trajectory.vars) : [], kpis),
    [trajectory, kpis]);

  const view = useMemo(() => {
    if (!trajectory || !detection.active || detection.unit === null) return null;
    const { X: xCol, R: rCol } = detection.columns;
    if (xCol === null || rCol === null) return null;
    const X = trajectory.vars[xCol];
    const R = trajectory.vars[rCol];
    if (!X || !R) return null;
    const k = extractDryingKpis(kpis?.[detection.unit]);
    // The detector already required a finite X_critical; this narrows it.
    if (k.X_critical === null) return null;
    const periods = classifyPeriods(X, k.X_critical);
    return {
      unit: detection.unit,
      t: trajectory.t, X, R, k,
      segments: periodSegments(periods),
      tCrit: criticalTimeState(k),
      notice: extractFallingRateNotice(result?.log, detection.unit),
    };
  }, [trajectory, kpis, detection, result]);

  // ---- The controls: source, view, knobs, provenance -----------------------
  const controls = (
    <>
      <OriginMark of="assumption" set={["the tray and air values below"]} note="the tray and air values you set" />
      {hasAppTrajectory && (
        <SegmentedControl size="xs" value={src} fullWidth
          onChange={(v) => setSource(v === "current" ? "current" : "classroom")}
          data={[
            { label: "Classroom", value: "classroom" },
            { label: "Current run", value: "current" },
          ]} />
      )}
      <KnobField label="plot">
        <SegmentedControl size="xs" value={pane} fullWidth
          onChange={(v) => setPane(v === "RX" ? "RX" : "Xt")}
          data={[
            { label: "X(t)", value: "Xt" },
            { label: "R(X)", value: "RX" },
          ]} />
      </KnobField>
      {src === "classroom" && (
        <>
          {busy && (
            <Group gap={6} wrap="nowrap" align="center">
              <Loader size="xs" />
              <Text size="xs" c="dimmed">
                re-integrating the tray — seconds, not instantly
              </Text>
            </Group>
          )}
          {DRYING_KNOBS.map((k) => (
            <KnobSlider key={k.id} knob={k} value={knobs[k.id] ?? k.def}
              onChange={(v) => setKnob(k.id, v)} />
          ))}
          <PanelNote><TexText text={PROVENANCE} /></PanelNote>
        </>
      )}
    </>
  );

  // The engine's message, verbatim — never rephrased, never swallowed.
  const alerts = src === "classroom" && err !== null ? (
    <Alert color="red" variant="light"
      title="The run refused or failed — the engine's message, verbatim">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
        {err}
      </Text>
    </Alert>
  ) : null;

  const k = view === null ? null : view.k;
  const engineRun: EngineRun = {
    mode: "live", case: src === "classroom" ? DRYING_WITNESS : "the run open in the workbench",
    busy: src === "classroom" && busy, responds: ["the tray and air knobs on this page"],
    runKey: knobsKey,
  };

  /* Chips: each states WHAT it claims and on whose number. */
  const chips = k === null || view === null ? null : (
    <Group gap="sm" wrap="wrap" align="center">
      <Tooltip withArrow multiline w={430}
        label={"The engine's KPI `T_wb`: the wet-bulb temperature of the "
          + "declared air, found by bisecting the adiabatic-saturation "
          + "equation at Lewis = 1 (the ratio the Chart chapter defines, step 3).  While X > X_c the model holds the "
          + "surface there — which is why the flux is flat.  The solid's "
          + "own temperature is a named gap: this model does not "
          + "integrate it."}>
        <Badge variant="light" color="teal" tt="none"
          styles={{ root: { cursor: "help" } }}>
          T_wb = {fmt(k.T_wb)} K
        </Badge>
      </Tooltip>

      <Tooltip withArrow multiline w={430}
        label={"The engine's KPI `R_constant`: the constant-rate flux it "
          + "formed as k_Y (Y_sat(T_wb) − Y), the flat level in R(X).  A "
          + "flux, not a rate — multiply by the exposed area to get kg/s."}>
        <Badge variant="light" color="cyan" tt="none"
          styles={{ root: { cursor: "help" } }}>
          R_c = {k.R_constant !== null
            ? `${k.R_constant.toExponential(4)} kg/(m² s)` : "—"}
        </Badge>
      </Tooltip>

      <Tooltip withArrow multiline w={450}
        label={"The engine's KPI `X_critical` — and it is a declared input "
          + "echoed back, not a result: the case measures it "
          + "(operation.criticalMoisture).  So the corner in R(X) sits at "
          + "X_c by construction of the declared two-period law; reading "
          + "X_c off the plot recovers what was put in.  What the run "
          + "decides is when the curve reaches it — that is t_critical."}>
        <Badge variant="light" color="red" tt="none"
          styles={{ root: { cursor: "help" } }}>
          X_c = {fmt(k.X_critical)} kg/kg (declared input)
        </Badge>
      </Tooltip>

      <Tooltip withArrow multiline w={450}
        label={"The engine's KPI `X_equilibrium` — and this one IS a "
          + "result: the GAB isotherm of the solid evaluated at the "
          + "declared air's own water activity, the floor of the Start chapter (its step 3).  The engine says so in the "
          + "log ('NOT a declared number').  It is where the falling-rate "
          + "law sends the flux to zero, so the tail aims at it and never "
          + "crosses it."}>
        <Badge variant="light" color="green" tt="none"
          styles={{ root: { cursor: "help" } }}>
          X_eq = {fmt(k.X_equilibrium)} kg/kg (GAB result)
        </Badge>
      </Tooltip>

      <Tooltip withArrow multiline w={450}
        label={"The engine's KPIs `latentDuty_kW` (the load at the "
          + "constant rate, R_c A λ(T_wb)) and `latentEnergy_kJ` (what the "
          + "whole evaporation took).  Both are the air's: the drying heat "
          + "comes from a declared environment outside the campaign "
          + "boundary, so the engine publishes them as KPIs and refuses to "
          + "ledger them as a duty.  That is also why this case's campaign "
          + "energy balance reports UNAVAILABLE rather than a number."}>
        <Badge variant="light" color="orange" tt="none"
          styles={{ root: { cursor: "help" } }}>
          latent duty = {fmt(k.latentDuty_kW)} kW
          {k.latentEnergy_kJ !== null
            ? ` (${fmt(k.latentEnergy_kJ)} kJ total)` : ""}
        </Badge>
      </Tooltip>

      {/* The honesty chip: the falling-rate law is a CHOICE, and the
          engine's own sentence is quoted rather than paraphrased. */}
      <Tooltip withArrow multiline w={470}
        label={view.notice !== null
          ? `The engine announces this every run, verbatim: "${view.notice}"`
          : "This run's log did not carry the engine's own sentence, so "
            + "there is nothing to quote here.  The falling-rate law is "
            + "still a declared modelling choice — read it in the run log "
            + "rather than from a paraphrase written here."}>
        <Badge variant="light" color="grape" tt="none"
          styles={{ root: { cursor: "help" } }}>
          falling-rate law: a MODELLING CHOICE
          {view.notice === null ? " (engine wording unavailable)" : ""}
        </Badge>
      </Tooltip>
    </Group>
  );

  const emptyState = (
    <Box style={{ display: "flex", alignItems: "center",
      justifyContent: "center", padding: 12 }}>
      {src === "classroom" && err === null
        && (busy || classroom === null) ? (
          <Group gap="sm" wrap="nowrap" align="center">
            <Loader size="sm" />
            <Text size="sm" c="dimmed">
              the engine is integrating the tray — seconds, not instantly
            </Text>
          </Group>
        ) : (
          <Text size="sm" c="dimmed" ta="center" maw={500}>
            {src === "classroom"
              ? "The classroom run finished but published no drying "
                + "surface"
              : "This run publishes no drying surface"}
            {" "}— the two diagrams activate when a choupoBatch unit
            emits the trajectory columns <b>{X_COLUMN_SUFFIX}</b> and{" "}
            <b>{R_COLUMN_SUFFIX}</b> and the matching KPIs (
            {REQUIRED_DRYING_KPIS.join(", ")}), which is what a{" "}
            <code>batchDryer</code> publishes.  A batch run of any other
            kind has no drying curve to draw — run{" "}
            <code>tutorials/{DRYING_WITNESS}</code> and return here.
          </Text>
        )}
    </Box>
  );

  const readCurve = (
    <Box>
      <Title order={5}>Now read the curve the engine integrated</Title>
      <Text size="sm" mt={4}>
        X(t) carries the two periods in two colours; R(X) is the diagram
        the corner is read off.  Every number below is an engine KPI and
        both curves are engine columns — the one thing computed here is
        which side of X_c each emitted sample falls on, using the
        engine&apos;s own comparison.  Move a knob and the tray is
        re-integrated.
      </Text>
    </Box>
  );

  const plots = view === null || k === null ? (
    <Stack gap="md">
      <Stack gap={8} style={{ maxWidth: 280 }}>{controls}</Stack>
      {emptyState}
    </Stack>
  ) : (
    <Stack gap="md">
      <OriginMark of={["engine", "assumption"]} run={engineRun} set={["the tray and air knobs"]}
        note="curves and KPIs: the tray integrated in this browser (choupoBatch); X_c is a declared input, said on its chip" />
      {chips}

      <Box style={{ display: "grid", gap: 14,
        gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
        <Stack gap={8}>{controls}</Stack>
        <Box style={{ minWidth: 0, height: 460, display: "flex" }}>
          {pane === "Xt" ? (
            <XversusTSvg t={view.t} X={view.X} segments={view.segments} k={k}
              tCrit={view.tCrit} busyOverlay={src === "classroom" && busy} />
          ) : (
            <RversusXSvg X={view.X} R={view.R} segments={view.segments} k={k}
              busyOverlay={src === "classroom" && busy} />
          )}
        </Box>
      </Box>

      {/* What this file computes, it declares (the standing Methods rule). */}
      <Box>
        {pane === "Xt" ? (
          <Text size="xs" c="dimmed">
            X(t) is the dryer&apos;s published column{" "}
            <b>{view.unit}.{X_COLUMN_SUFFIX}</b> against the driver&apos;s
            own t.  The colour split is the one thing computed here: each
            emitted sample is compared with the engine&apos;s X_c using the
            engine&apos;s own strict inequality (X &gt; X_c is constant
            rate), so a sample sitting exactly on X_c is falling-rate here
            for the same reason it is in the solver.
          </Text>
        ) : (
          <Text size="xs" c="dimmed">
            R(X) is the published column <b>{view.unit}.{R_COLUMN_SUFFIX}</b>
            {" "}plotted against <b>{view.unit}.{X_COLUMN_SUFFIX}</b> — the
            same two engine series, one against the other.  Time runs right
            to left (the tray dries).  The flat stretch sits at R_c; the
            corner is at X_c; the sloping segment heads for R = 0 at X_eq,
            which is where the declared law puts it.
          </Text>
        )}

        {/* The break time — present or absent, always a sentence. */}
        <Text size="xs" c={view.tCrit.present ? "dimmed" : "orange"} mt={2}>
          {view.tCrit.present
            ? `t_critical = ${fmt(view.tCrit.t)} s — ${view.tCrit.note}`
            : `t_critical NOT PUBLISHED — ${view.tCrit.note}`}
        </Text>

        {/* The engine's own words about the law that draws the tail. */}
        <Text size="xs" c="dimmed" mt={2}>
          {view.notice !== null
            ? `Engine, verbatim: ${view.notice}`
            : "The engine's falling-rate sentence could not be read from "
              + "this run's log — it is quoted here when present, and never "
              + "paraphrased when absent."}
        </Text>
      </Box>
    </Stack>
  );

  // ---- the chapter, as blocks -----------------------------------------------
  const bench = (node: JSX.Element): Piece => ({ kind: "bench", node });
  const waits: Piece[] = [bench(
    <Text size="sm" c="dimmed" data-waits-for-prediction="">
      This part draws once the prediction is committed.</Text>)];
  const gate = (pieces: Piece[]): Piece[] => (ready ? pieces : waits);

  const decision = recorded !== undefined ? recorded : loadCurveDecision();
  const built = decision ? buildCurveDecision(decision) : null;
  const observed = busy || view === null || k === null || k.R_constant === null
    ? null : observedPace(view.R, k.R_constant);

  //  Until the commit the page is ONE block, the question with its prediction: nothing else is
  //  announced before the student has guessed (and the chapter rule R4, at most two parts before
  //  the first numbered step, holds: tests/chapterOrder.test.ts).
  const allBlocks: LessonBlock[] = [
    { id: "tray", anchor: "question", title: "How does a wet tray dry?", pieces: [bench(
      <Text size="sm">
        A tray of wet sugar stands in warm air.  The water left in it is counted as X, kilograms of
        water per kilogram of dry solid: it starts high and the air takes it away.  You will predict
        how the water leaves, then read the curve the engine integrates for this tray.
      </Text>)] },
    { id: "predict", anchor: "act", title: "Predict first",
      pieces: [{ kind: "predict", id: DRYING_PREDICTIONS[0].id, children: null }] },
    { id: "read", anchor: "act", title: "Read the curve the engine integrated",
      pieces: gate([bench(readCurve), bench(plots)]) },
    { id: "periods", anchor: "explain", title: "Two periods, and what sets each",
      pieces: gate([
        { kind: "step", n: 1 }, { kind: "step", n: 2 }, { kind: "step", n: 3 }, { kind: "step", n: 4 },
        bench(<HotProductCard />),
      ]) },
    { id: "sizing", anchor: "diagnose", title: "Sizing on the constant rate alone",
      pieces: gate([{ kind: "step", n: 5 }]) },
    { id: "check", anchor: "check", title: "Check",
      pieces: gate([{ kind: "check", ids: ["two-periods", "break-time", "critical-moisture", "falling-rate", "size-the-time"] }]) },
    ...(src === "classroom" ? [{ id: "loading", anchor: "act" as const, title: "Load the tray less",
      pieces: gate([bench(
        <LoadingCollapseCard loading={knobs["area"] ?? 4}
          endTime={knobs["endTime"] ?? 3000}
          overridesAt={(L, T) => knobOverrides({ ...knobs, area: L, endTime: T })}
          baseKey={JSON.stringify({ ...knobs, area: 0, endTime: 0 })} />)]) }] : []),
    { id: "time", anchor: "explain", title: "What the time is proportional to, and the last percent",
      pieces: gate([
        { kind: "step", n: 6 }, { kind: "step", n: 7 },
        ...(view !== null ? [bench(
          <LastPercentCard run={{ traj: trajectory, kpis: kpis?.[view.unit] }} />)] : []),
        bench(<TrayDayCard />),
        { kind: "step", n: 8 },
        bench(<SprayChamberCard />),
      ]) },
    { id: "check2", anchor: "check", title: "Check again",
      pieces: gate([{ kind: "check", ids: ["loading", "last-percent"] }]) },
    { id: "decide", anchor: "check", title: "Decide",
      pieces: !ready ? [] : built
        ? [bench(
          <Box px="sm" py={8} data-card="stored-decision"
            style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 }}>
            <Title order={5}>One tray, one target, two changes</Title>
            <OriginMark of={["engine", "assumption"]}
              run={{ mode: "recorded", case: decision!.case, commit: decision!.engineCommit }}
              assumed="the target moisture, the deadline and the two changes" />
          </Box>), { kind: "check", ids: ["decide"] }]
        : [bench(<Text size="sm" c="dimmed" data-decision-disabled="">
            This decision waits for its recorded run, which has not been recorded yet.</Text>)] },
  ];

  const blocks: LessonBlock[] = ready ? allBlocks : [{
    ...allBlocks[0]!, pieces: [...allBlocks[0]!.pieces, ...allBlocks[1]!.pieces, ...waits],
  }];

  const doc: LessonDoc = {
    title: "The drying curve, and what decides the time",
    lead: {
      orient: "A tray of wet sugar dries in warm air.  You predict how it loses water, then read the "
        + "engine's curve and what it means for a dryer's size.",
      conclusionAt: "sizing",
    },
    question: "A tray of wet product goes into a warm air stream.  Pull it "
      + "out too soon and it is too damp to pack and spoils; leave it in and "
      + "the plant pays for hours of hot air for nothing.  The dryer is "
      + "sized from the drying time.  How long does a wet solid "
      + "take to dry, and what sets that time?  The run below is that tray "
      + "(2 kg of dry sucrose solid on 0.5 m²), integrated by the engine.",
    steps: DRYING_STEPS,
    quiz: DRYING_QUIZ,
    limits: DRYING_LIMITS,
    blocks,
    predictions: DRYING_PREDICTIONS.map((pr) => ({
      id: pr.id, q: pr.q, options: pr.options, why: pr.why, observed,
      failed: busy ? null : err ?? null,
    })),
  };
  //  Nothing of the checks (or the stored decision) is drawn before the commit.
  const shown: LessonDoc = ready ? { ...doc, quiz: built ? [...DRYING_QUIZ, built] : DRYING_QUIZ } : { ...doc, quiz: [] };
  return <LessonDocument tool="drying" doc={shown} alerts={alerts} />;
}
