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
  PumpSystemTool — the pump curve laid over the system curve, both ENGINE
  numbers, with the operating point read off their crossing.

  SELF-FEEDING (the classroom default): the tool does not wait for the user
  to run a flowsheet.  It runs the ENGINE itself, in the browser, on its own
  witness case — tutorials/steady/hydraulics/pumpSystem01_operating_point —
  through the methodRun foundation (src/case/methodRun.ts): the knob panel's
  values are written textually into the witness dicts (ScalarOverride keeps
  units and comments; it THROWS on a missing or ambiguous key) and the WASM
  choupoSolve solves the full 13-point sweep.  Drag W_shaft and the pump
  curve shifts; "close the valve" (raise L, drop D) and the system curve
  steepens — the operating point walks, every point an engine solve.  The
  sweep's flow window itself stays FIXED at the witness's 0.4..1.6 kmol/s:
  the outerDict declares `range ( 0.4 1.6 );`, a LIST, which the scalar
  override channel cannot rewrite — a v1 limitation the knob panel states
  rather than hides (pinned in tests/pumpSystemTool.test.ts).

  A source toggle "Classroom" | "Current run" appears when the app's own run
  ALSO carries a detectable sweep; the default stays Classroom, and the old
  "run such a case first" empty state survives only under "Current run".

  Feeds: a SweepDriver CSV in the run's csvFiles bag (keys are case-root-
  relative — solverWorker.js walks /case and strips the "/case/" prefix).
  The detector is GENERIC, never a case or unit name: a sweep CSV whose
  header starts "point,streams." activates the tool when its remaining
  columns carry, for some unit prefix U, BOTH "U.dP" and "U.head_m" (the
  pump publishes that pair and nothing else does) and, for some other
  prefix Y, "Y.deltaP" (the pipe train's demand).

  The plane's standing rule is ZERO physics in TypeScript, and this tool
  carries no closed-form exception at all — no head/pressure conversion, no
  friction formula, no pump law.  The one computation here is method
  GEOMETRY, derived in view and labelled so: linear interpolation of the
  crossing of two engine-published columns between the two bracketing sweep
  points.  The engine computed every point; only the straight line between
  neighbouring points is the view's.  Pa→bar and kmol/s→kmol/h on the axes
  are unit scaling, not physics.  The classroom knobs are the same posture:
  they edit declared dict scalars, the engine computes everything.

  THE HONESTY RULE (the point of the tool): the "pump curve" drawn here is
  whatever the pump MODEL published across the sweep, and it is labelled as
  exactly that.
    * When it FALLS with flow (the witness): it is the constant-shaft-power
      characteristic (fixed W_shaft, η) of the pump model — not a
      manufacturer's tested H(Q) curve.
    * When it is FLAT across the sweep (relative variation below 1e-9): the
      pump was specified by P_out / dP, so the "characteristic" is the
      specification echoed back — drawn greyed and dashed with the caveat
      spelled out; a real pump's pressure rise falls with flow.
  Neither is ever presented as a datasheet curve.

  Charts are inline SVG (the EpsilonNtuTool precedent) — the plotly bundle
  cannot load outside a browser, and the pure helpers here must stay
  importable by the node test runner (tests/pumpSystemTool.test.ts).

  Chrome (C535, docs/design/c535-handbook-chapter.md): a handbook chapter,
  "Centrifugal pump in its system".  The opening paragraph, then the figure
  and its controls drawn by the engine at once, then one section per quantity
  (system curve, friction factor, pump characteristic, operating point, NPSH,
  flow control), each with its worked example where the quantity is defined;
  problems and limits last.  The text is DATA (`pumpSystemLesson.ts`).

  A SECOND ENGINE RUN feeds Examples 4 and 6: the pump on a declared curve,
  tutorials/steady/rotating/pump04_manufacturer_curve, solved in the browser
  at the flow and the suction quantities its own controls set.  The pump of
  the figure (typed efficiency) publishes no efficiency curve and no NPSH;
  that case's pump publishes both, read off its record by the engine.

  ControlValveTool imports DEFAULT_PUMP_KNOBS, findPumpSystemSweep and
  pumpSystemOverrides from this file: their names and behaviour are fixed.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  Alert, Badge, Box, Group, Loader, SegmentedControl, Stack, Table, Text,
  Title, Tooltip,
} from "@mantine/core";

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { useMethodRun, type ScalarOverride } from "../../case/methodRun.js";
import { useStore } from "../../state/store.js";
import { KnobSlider, PanelNote } from "./knobPanel.js";
import { PUMP_LIMITS, PUMP_OPENING, PUMP_QUIZ, PUMP_STEPS } from "./pumpSystemLesson.js";
import { OriginMark, type EngineRun } from "./origin.js";

// ---- Detection: which sweep CSV feeds the tool ------------------------------

export interface PumpSystemSweep {
  /** csvFiles key of the sweep (case-root-relative, e.g. "sweep_x.csv"). */
  file: string;
  /** The swept target path, verbatim from the header (e.g. "streams.feed.F"). */
  target: string;
  /** Unit prefix publishing BOTH .dP and .head_m — the pump. */
  pumpUnit: string;
  /** Unit prefix publishing .deltaP — the pipe/system demand. */
  systemUnit: string;
  /** The swept feed flow, engine canonical basis (kmol/s). */
  F: number[];
  /** The pump's pressure RISE across the sweep, Pa ("<pumpUnit>.dP"). */
  pumpDP: number[];
  /** The system's pressure demand across the sweep, Pa ("<systemUnit>.deltaP"). */
  systemDP: number[];
  /** Every column of the CSV, verbatim, keyed by its header name — the
   *  secondary table (velocity, reynolds, dP_elevation, ...) reads these. */
  columns: { [name: string]: number[] };
}

/** Parse ONE candidate CSV against the sweep contract; null when the text is
 *  not a pump-vs-system sweep — an honest miss, never a guess. */
function parseSweepCsv(file: string, text: string): PumpSystemSweep | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  if (lines.length < 3) return null; // header + at least two sweep points
  const header = lines[0]!.split(",").map((h) => h.trim());
  if (header.length < 4) return null;
  if (header[0] !== "point" || !header[1]!.startsWith("streams.")) return null;
  const target = header[1]!;
  const rest = header.slice(2);

  const prefixOf = (name: string, suffix: string): string | null =>
    name.endsWith(suffix) && name.length > suffix.length
      ? name.slice(0, -suffix.length) : null;

  // The pump: the ONLY unit kind that publishes .dP and .head_m together.
  let pumpUnit: string | null = null;
  for (const name of rest) {
    const u = prefixOf(name, ".dP");
    if (u !== null && rest.includes(u + ".head_m")) { pumpUnit = u; break; }
  }
  if (pumpUnit === null) return null;

  // The system demand: some OTHER unit's .deltaP.
  let systemUnit: string | null = null;
  for (const name of rest) {
    const y = prefixOf(name, ".deltaP");
    if (y !== null && y !== pumpUnit) { systemUnit = y; break; }
  }
  if (systemUnit === null) return null;

  const columns: { [name: string]: number[] } = {};
  for (const h of header) columns[h] = [];
  for (const line of lines.slice(1)) {
    const f = line.split(",");
    if (f.length !== header.length) continue; // skip a malformed row, never misread it
    // The driver's `status` / `reason` columns are words, not numbers: a point
    // that did not converge is skipped (never misread), the words are not parsed.
    const si = header.indexOf("status");
    if (si >= 0 && f[si] !== "converged") continue;
    const word = (h: string) => h === "status" || h === "reason";
    const nums = f.map((x, i) => (word(header[i]!) ? 0 : Number(x)));
    if (nums.some((v) => !Number.isFinite(v))) continue;
    header.forEach((h, i) => columns[h]!.push(nums[i]!));
  }

  const F = columns[target]!;
  if (F.length < 2) return null;
  return {
    file, target, pumpUnit, systemUnit, F,
    pumpDP: columns[pumpUnit + ".dP"]!,
    systemDP: columns[systemUnit + ".deltaP"]!,
    columns,
  };
}

/** Scan the run's csvFiles bag (keys sorted, so the pick is deterministic)
 *  for the first CSV satisfying the sweep contract. */
export function findPumpSystemSweep(
  csvFiles: RunResult["csvFiles"] | undefined,
): PumpSystemSweep | null {
  if (!csvFiles) return null;
  for (const file of Object.keys(csvFiles).sort()) {
    const text = csvFiles[file];
    if (typeof text !== "string") continue;
    const sweep = parseSweepCsv(file, text);
    if (sweep) return sweep;
  }
  return null;
}

// ---- The operating point (derived in view) ----------------------------------

export interface OperatingPoint {
  /** Interpolated crossing flow, engine canonical basis (kmol/s). */
  F: number;
  /** Interpolated crossing pressure (Pa). */
  dP: number;
  /** The two bracketing sweep rows (equal when the crossing sits exactly on
   *  a grid point — then the ENGINE computed the crossing itself). */
  lowerIndex: number;
  upperIndex: number;
}

/** Detect the sign change of (pumpDP − systemDP) along the sweep grid and
 *  linearly interpolate the crossing within the bracketing segment.  This is
 *  the tool's ONE derived-in-view computation: the engine computed every
 *  point, the straight line between two neighbouring points is the view's.
 *  Null when the difference never changes sign — no crossing inside the
 *  swept window, and the tool NEVER extrapolates beyond it. */
export function findOperatingPoint(
  F: number[], pumpDP: number[], systemDP: number[],
): OperatingPoint | null {
  const n = Math.min(F.length, pumpDP.length, systemDP.length);
  for (let i = 0; i < n; ++i) {
    const d0 = pumpDP[i]! - systemDP[i]!;
    if (d0 === 0) {
      // The crossing sits exactly on a sweep point — nothing to interpolate.
      return { F: F[i]!, dP: pumpDP[i]!, lowerIndex: i, upperIndex: i };
    }
    if (i + 1 >= n) break;
    const d1 = pumpDP[i + 1]! - systemDP[i + 1]!;
    if (d0 * d1 < 0) {
      const t = d0 / (d0 - d1);
      return {
        F: F[i]! + t * (F[i + 1]! - F[i]!),
        dP: pumpDP[i]! + t * (pumpDP[i + 1]! - pumpDP[i]!),
        lowerIndex: i,
        upperIndex: i + 1,
      };
    }
  }
  return null;
}

// ---- The honesty classifier -------------------------------------------------

/** Relative variation below this across the whole sweep means the pump
 *  column is FLAT — the run echoed a P_out / dP specification back. */
export const FLAT_REL_TOL = 1.0e-9;

/** What the pump column IS, so the plot can say so:
 *    "flat-by-spec"    the pump was specified by P_out / dP and the sweep
 *                      echoes that specification — not a characteristic;
 *    "constant-power"  the pump model's rise falls with flow — the
 *                      constant-shaft-power characteristic (fixed W_shaft, η),
 *                      still not a manufacturer's tested H(Q) curve. */
export function classifyPumpCharacteristic(
  pumpDP: number[],
): "flat-by-spec" | "constant-power" {
  let lo = Infinity, hi = -Infinity;
  for (const v of pumpDP) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!(hi > -Infinity)) return "flat-by-spec"; // an empty column varies by nothing
  const scale = Math.max(Math.abs(lo), Math.abs(hi));
  if (scale === 0) return "flat-by-spec";
  return (hi - lo) / scale < FLAT_REL_TOL ? "flat-by-spec" : "constant-power";
}

// ---- The standalone classroom feed (methodRun) ------------------------------

/** The witness case, by its bundled-corpus identifier: <category>/<subclass>/
 *  <shortName> (steady is a sub-classed category — the identifier carries the
 *  hydraulics/ segment; verified against tutorialByName in the tests). */
export const PUMP_WITNESS = "steady/hydraulics/pumpSystem01_operating_point";

/** The classroom knobs — each one a declared scalar of the witness's
 *  system/flowsheetDict, edited TEXTUALLY (units and comments survive; the
 *  override throws on a missing or ambiguous key).  Values are in the units
 *  the dict declares (`W_shaft <n> kW;`, lengths in m), because the override
 *  replaces only the NUMBER and the unit word stays. */
export interface PumpSystemKnobs {
  /** Pump shaft power, kW (`W_shaft` — the pump curve's level). */
  W_shaft: number;
  /** Pump efficiency, dimensionless (`eta`). */
  eta: number;
  /** Pipe internal diameter, m (`D` — drop it to "close the valve"). */
  D: number;
  /** Straight pipe length, m (`L` — raise it to "close the valve"). */
  L: number;
  /** Static rise outlet-over-inlet, m (`dz` — the elevation term). */
  dz: number;
}

/** The witness's own authored values — the tool boots on the sealed case,
 *  bit-for-bit, before the student touches anything. */
export const DEFAULT_PUMP_KNOBS: PumpSystemKnobs = {
  W_shaft: 2.0, eta: 0.65, D: 0.1, L: 50.0, dz: 2.0,
};

/** Knob → dict-scalar map.  Every key was verified UNIQUE in its file's raw
 *  text (no `occurrence` needed) — pinned against the real bundled witness in
 *  tests/pumpSystemTool.test.ts.  NOTE the sweep's `range ( 0.4 1.6 );` is a
 *  LIST, which ScalarOverride cannot rewrite — the flow window stays the
 *  witness's for v1, and the knob panel says so. */
export function pumpSystemOverrides(k: PumpSystemKnobs): ScalarOverride[] {
  return [
    { file: "system/flowsheetDict", key: "W_shaft", value: k.W_shaft },
    { file: "system/flowsheetDict", key: "eta", value: k.eta },
    { file: "system/flowsheetDict", key: "D", value: k.D },
    { file: "system/flowsheetDict", key: "L", value: k.L },
    { file: "system/flowsheetDict", key: "dz", value: k.dz },
  ];
}

/** Where the classroom numbers come from, stated verbatim in the UI. */
export const PUMP_PROVENANCE_LINE =
  "Case steady/hydraulics/pumpSystem01_operating_point (13-point sweep of the "
  + "feed flow), solved by the engine in this browser with these values.";

// ---- The second engine run: the pump on a declared curve --------------------

/** The case of Examples 4 and 6, by its bundled identifier. */
export const PUMP_CURVE_WITNESS = "steady/rotating/pump04_manufacturer_curve";
/** The pump unit of that case, whose KPI row the examples read. */
export const PUMP_CURVE_UNIT = "pump04";

/** The controls of the curve run, in the units the case's files declare. */
export interface PumpCurveKnobs {
  /** Feed flow of water, kmol/h (`water` in 0/feed). */
  flow_kmolh: number;
  /** Static head of the liquid surface above the pump axis, m (`staticHead`). */
  staticHead_m: number;
  /** Head lost in the suction line, m (`lineLoss`). */
  lineLoss_m: number;
}

/** The case's own authored values. */
export const DEFAULT_PUMP_CURVE_KNOBS: PumpCurveKnobs = {
  flow_kmolh: 2490, staticHead_m: -2, lineLoss_m: 0.5,
};

/*  Ranges of the curve run's controls.  The flow stays inside the record's
 *  rows (10 to 70 m3/h of water, about 553 to 3874 kmol/h): outside them the
 *  engine refuses the run by name, and the refusal is shown verbatim. */
const CURVE_FLOW_KNOB = { id: "flow_kmolh", label: "feed flow of water", unit: "kmol/h",
  min: 600, max: 3800, step: 10 };
const CURVE_HEAD_KNOB = { id: "staticHead_m", label: "\\(z_e\\) (static head; negative is a lift)", unit: "m",
  min: -6, max: 5, step: 0.25 };
const CURVE_LOSS_KNOB = { id: "lineLoss_m", label: "\\(H_{v,s}\\) (suction-line loss)", unit: "m",
  min: 0, max: 3, step: 0.1 };

/* The per-tool fold key is GONE (2026-08-18): the knobs moved into the shared
 * EduTools setup panel (ui/methods/knobPanel.tsx), whose fold and width are ONE
 * registry entry (`PANELS.methodKnobsRail`) for all twelve tools.  There is no
 * per-tool answer left to store. */

// Slider bounds: UI affordances only — the range a classroom drag covers,
// never a physical claim.  The engine judges whatever number arrives.
const KNOB_META: {
  field: keyof PumpSystemKnobs;
  label: string; unit: string; min: number; max: number; step: number;
}[] = [
  { field: "W_shaft", label: "W_shaft (pump shaft power)", unit: "kW",
    min: 0.5, max: 6, step: 0.05 },
  { field: "eta", label: "\u03B7 (pump efficiency)", unit: "",
    min: 0.3, max: 0.9, step: 0.01 },
  { field: "D", label: "D (pipe diameter)", unit: "m",
    min: 0.06, max: 0.16, step: 0.002 },
  { field: "L", label: "L (pipe length)", unit: "m",
    min: 10, max: 200, step: 1 },
  { field: "dz", label: "dz (static rise)", unit: "m",
    min: 0, max: 10, step: 0.25 },
];

// ---- Display-unit scaling (unit scaling only — no physics) ------------------

const PA_TO_BAR = 1.0e-5;          // pressure display: Pa → bar
const KMOLPS_TO_KMOLPH = 3600;     // flow display: kmol/s → kmol/h

// ---- The curve run's overrides ----------------------------------------------

/** Control -> declared scalar; each override names its unit, so a value in
 *  another unit is refused and never written (pinned against the bundled
 *  case in tests/pumpSystemTool.test.ts). */
export function pumpCurveOverrides(k: PumpCurveKnobs): ScalarOverride[] {
  return [
    { file: "0/feed", key: "water", value: k.flow_kmolh, unit: "kmol/h" },
    { file: "system/flowsheetDict", key: "staticHead", value: k.staticHead_m, unit: "m" },
    { file: "system/flowsheetDict", key: "lineLoss", value: k.lineLoss_m, unit: "m" },
  ];
}

// ---- Chart frame (viewBox units, the EpsilonNtuTool conventions) ------------

const FW = 640, FH = 420;
const FX0 = 62, FX1 = 606, FY0 = 16, FY1 = 372;

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const PUMP_COLOR = "#26c6da";      // the kit's cool series — the pump's rise
const PUMP_FLAT_COLOR = "var(--mantine-color-dimmed)"; // greyed: spec echo
const SYSTEM_COLOR = "#ffb74d";    // warm — the system's demand
const POINT_COLOR = "#ff8a65";     // the crossing chip's marker

const fmt = (v: number, d = 4) => Number.isFinite(v) ? v.toPrecision(d) : "—";
const fmtTick = (v: number) => String(Number(v.toPrecision(4)));

/** What a sweep column is, in words with its unit; an unknown column keeps the engine's key. */
const COLUMN_WORDS: { readonly [key: string]: string } = {
  head_m: "head, m", P_out: "outlet pressure, Pa", dP_friction: "distributed friction, Pa",
  dP_elevation: "elevation term, Pa", head_loss_m: "head loss, m", velocity: "velocity, m/s",
  reynolds: "Reynolds number",
};
function sweepHeading(name: string, flowUnit?: string): string {
  const flow = /^streams\.(.+)\.F$/.exec(name);
  if (flow && flowUnit) return `flow of ${flow[1]}, ${flowUnit}`;
  const cut = name.lastIndexOf(".");
  const words = COLUMN_WORDS[name.slice(cut + 1)];
  return cut > 0 && words ? `${name.slice(0, cut)}: ${words}` : name;
}

// The honesty labels, verbatim on both the chart and the caption.
const CONSTANT_POWER_LABEL =
  "constant-shaft-power characteristic (fixed W_shaft, \u03B7) of the pump "
  + "model \u2014 not a manufacturer's tested H(Q) curve";
const FLAT_BY_SPEC_LABEL =
  "flat line: the P_out / dP specification echoed back across the sweep, "
  + "not a pump characteristic and not a manufacturer's curve \u2014 a real "
  + "pump's pressure rise falls with flow";
const DERIVED_IN_VIEW_LABEL =
  "derived in view by linear interpolation between the two bracketing sweep "
  + "points \u2014 the engine computed every point, the line between them is "
  + "the view's";


// ---- The chart (inline SVG; the engine's two columns, unit-scaled) ---------

/** The pump's published rise and the pipe train's published demand on one
 *  frame, with the crossing marked.  Everything drawn is an engine number
 *  scaled to display units; the ONLY view-derived quantity is the crossing
 *  itself, and it carries that label wherever it appears. */
function PumpSystemChart({ sweep, op, flat, busy }: {
  sweep: PumpSystemSweep;
  op: OperatingPoint | null;
  flat: boolean;
  busy: boolean;
}): JSX.Element {
  // Display units (unit scaling only): kmol/s → kmol/h, Pa → bar.
  const Fd = sweep.F.map((v) => v * KMOLPS_TO_KMOLPH);
  const pumpBar = sweep.pumpDP.map((v) => v * PA_TO_BAR);
  const systemBar = sweep.systemDP.map((v) => v * PA_TO_BAR);

  const xLo = Math.min(...Fd), xHi = Math.max(...Fd);
  const yHi = 1.06 * Math.max(...pumpBar, ...systemBar);
  const toX = (f: number) => FX0 + ((FX1 - FX0) * (f - xLo)) / (xHi - xLo || 1);
  const toY = (p: number) => FY1 - ((FY1 - FY0) * p) / (yHi || 1);
  const line = (col: number[]) =>
    col.map((p, i) => `${toX(Fd[i]!).toFixed(2)},${toY(p).toFixed(2)}`).join(" ");

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => xLo + f * (xHi - xLo));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * yHi);

  const opX = op ? toX(op.F * KMOLPS_TO_KMOLPH) : 0;
  const opY = op ? toY(op.dP * PA_TO_BAR) : 0;
  const onGridPoint = op !== null && op.lowerIndex === op.upperIndex;

  return (
    <Box pos="relative" style={{ minWidth: 0 }}>
      <Group gap="md" wrap="wrap" py={2}>
        <Group gap={4} wrap="nowrap" align="center">
          <svg width={26} height={8} aria-hidden>
            <line x1={1} y1={4} x2={25} y2={4}
              stroke={flat ? PUMP_FLAT_COLOR : PUMP_COLOR} strokeWidth={2}
              strokeDasharray={flat ? "6 4" : undefined} />
          </svg>
          <Text size="xs" c="dimmed">
            pump ΔP ({sweep.pumpUnit}){flat
              ? " — flat by specification"
              : " — constant-power model, not a manufacturer's curve"}
          </Text>
        </Group>
        <Group gap={4} wrap="nowrap" align="center">
          <svg width={26} height={8} aria-hidden>
            <line x1={1} y1={4} x2={25} y2={4} stroke={SYSTEM_COLOR} strokeWidth={2} />
          </svg>
          <Text size="xs" c="dimmed">system demand ({sweep.systemUnit})</Text>
        </Group>
        {op && (
          <Group gap={4} wrap="nowrap" align="center">
            <svg width={12} height={12} aria-hidden>
              <circle cx={6} cy={6} r={4} fill={POINT_COLOR} />
            </svg>
            <Text size="xs" c="dimmed">
              operating point of these two model curves
              {onGridPoint ? " (on a sweep point)" : " (derived in view)"}
            </Text>
          </Group>
        )}
      </Group>

      {/* Busy overlay: a fresh classroom solve is running; the previous
          sweep stays visible underneath. */}
      {busy && (
        <Box style={{ position: "absolute", inset: 0, zIndex: 5,
          display: "flex", alignItems: "center", justifyContent: "center",
          pointerEvents: "none" }}>
          <Loader size="sm" />
        </Box>
      )}

      <Box style={{ height: 420 }}>
        <svg viewBox={`0 0 ${FW} ${FH}`} width="100%" height="100%"
          preserveAspectRatio="xMidYMid meet"
          role="img" aria-label="pump pressure rise and system pressure demand versus flow">
          {/* grid + axes */}
          {xTicks.map((f) => (
            <g key={`gx${f}`}>
              <line x1={toX(f)} y1={FY0} x2={toX(f)} y2={FY1}
                stroke={GRID} strokeWidth={0.6} />
              <text x={toX(f)} y={FY1 + 16} textAnchor="middle"
                fontSize={11} fill={INK}>{fmtTick(f)}</text>
            </g>
          ))}
          {yTicks.map((p) => (
            <g key={`gy${p}`}>
              <line x1={FX0} y1={toY(p)} x2={FX1} y2={toY(p)}
                stroke={GRID} strokeWidth={p === 0 ? 1.4 : 0.6} />
              <text x={FX0 - 6} y={toY(p) + 4} textAnchor="end"
                fontSize={11} fill={INK}>{fmtTick(p)}</text>
            </g>
          ))}
          <text x={(FX0 + FX1) / 2} y={FH - 6} textAnchor="middle"
            fontSize={12} fill={INK}>
            {sweepHeading(sweep.target, "kmol/h")}
          </text>
          <text x={14} y={(FY0 + FY1) / 2} textAnchor="middle" fontSize={12}
            fill={INK} transform={`rotate(-90 14 ${(FY0 + FY1) / 2})`}>
            ΔP (bar)
          </text>

          {/* the engine's two columns */}
          <polyline points={line(pumpBar)} fill="none"
            stroke={flat ? PUMP_FLAT_COLOR : PUMP_COLOR}
            strokeWidth={flat ? 1.4 : 2}
            strokeDasharray={flat ? "6 4" : undefined}
            opacity={flat ? 0.8 : 1} />
          <polyline points={line(systemBar)} fill="none"
            stroke={SYSTEM_COLOR} strokeWidth={2} />
          {/* the engine's actual sweep points, so nobody mistakes the
              polylines for continuous engine output */}
          {pumpBar.map((p, i) => (
            <circle key={`pp${i}`} cx={toX(Fd[i]!)} cy={toY(p)} r={2.2}
              fill={flat ? PUMP_FLAT_COLOR : PUMP_COLOR} />
          ))}
          {systemBar.map((p, i) => (
            <circle key={`sp${i}`} cx={toX(Fd[i]!)} cy={toY(p)} r={2.2}
              fill={SYSTEM_COLOR} />
          ))}

          {/* the flat-by-spec annotation rides the line itself */}
          {flat && (
            <text x={(FX0 + FX1) / 2} y={toY(pumpBar[0] ?? 0) - 8}
              textAnchor="middle" fontSize={10} fill={INK}>
              specification echoed back — not a pump characteristic
            </text>
          )}

          {/* the crossing, with guides to both axes */}
          {op && (
            <g>
              <line x1={opX} y1={opY} x2={opX} y2={FY1} stroke={POINT_COLOR}
                strokeWidth={0.8} strokeDasharray="3 3" />
              <line x1={FX0} y1={opY} x2={opX} y2={opY} stroke={POINT_COLOR}
                strokeWidth={0.8} strokeDasharray="3 3" />
              <circle cx={opX} cy={opY} r={5} fill={POINT_COLOR}
                stroke="var(--mantine-color-body)" strokeWidth={1.5} />
              <text x={opX + 24} y={opY + 1} fontSize={11} fill={POINT_COLOR}>
                F* = {fmt(op.F * KMOLPS_TO_KMOLPH)} kmol/h ·
                {" "}ΔP* = {fmt(op.dP * PA_TO_BAR)} bar
              </text>
            </g>
          )}
        </svg>
      </Box>
    </Box>
  );
}

// ---- Worked examples ---------------------------------------------------------

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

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
  v !== undefined && v !== null && Number.isFinite(v) ? v.toFixed(d) : "—";

const MONO = { size: "xs", ff: "monospace", style: { whiteSpace: "pre-wrap" } } as const;

const have = (...v: (number | undefined | null)[]): boolean =>
  v.every((x) => x !== undefined && x !== null && Number.isFinite(x));

const G_STANDARD = 9.80665;        // m/s2, the engine's (PumpSelection.H)

// ---- The workspace tool -----------------------------------------------------

export function PumpSystemTool(): JSX.Element {
  // The app's own run — the "Current run" source, when it carries a sweep.
  const appResult = useStore((s) => s.runResult);
  const appSweep = useMemo(
    () => findPumpSystemSweep(appResult?.csvFiles), [appResult]);

  // The controls of the figure + the standalone in-browser engine run.
  const [knobs, setKnobs] = useState<PumpSystemKnobs>(DEFAULT_PUMP_KNOBS);
  const [sourceChoice, setSourceChoice] =
    useState<"classroom" | "current">("classroom");
  // The toggle exists only while the app run carries a detectable sweep.
  const source: "classroom" | "current" =
    appSweep ? sourceChoice : "classroom";
  const classroom = source === "classroom";

  const overridesKey = JSON.stringify(knobs);
  const overrides = useMemo(() => pumpSystemOverrides(knobs), [knobs]);
  const { result: methodResult, err, busy } = useMethodRun(
    classroom ? PUMP_WITNESS : null, overrides, overridesKey, "choupoSolve");

  const sweep = useMemo(
    () => classroom ? findPumpSystemSweep(methodResult?.csvFiles) : appSweep,
    [classroom, methodResult, appSweep]);
  const op = useMemo(
    () => sweep ? findOperatingPoint(sweep.F, sweep.pumpDP, sweep.systemDP) : null,
    [sweep]);
  const character = useMemo(
    () => sweep ? classifyPumpCharacteristic(sweep.pumpDP) : null,
    [sweep]);

  // The second run: the pump on its declared curve (Examples 4 and 6).
  const [curveKnobs, setCurveKnobs] = useState<PumpCurveKnobs>(DEFAULT_PUMP_CURVE_KNOBS);
  const curveKey = JSON.stringify(curveKnobs);
  const curveOverrides = useMemo(() => pumpCurveOverrides(curveKnobs), [curveKnobs]);
  const { result: curveResult, err: curveErr, busy: curveBusy } = useMethodRun(
    PUMP_CURVE_WITNESS, curveOverrides, curveKey, "choupoSolve");
  const ck = curveResult?.kpis?.[PUMP_CURVE_UNIT] ?? {};

  const run: EngineRun = {
    mode: "live", case: classroom ? PUMP_WITNESS : "the run open in the workbench",
    busy: classroom && busy, responds: ["the controls of the figure"],
    runKey: classroom ? overridesKey : `run:${sweep?.file ?? ""}`,
  };
  const curveRun: EngineRun = {
    mode: "live", case: PUMP_CURVE_WITNESS, busy: curveBusy,
    responds: ["the controls of Examples 4 and 6"], runKey: curveKey,
  };

  // ---- The control column: source, controls, provenance --------------------
  const controls = (
    <>
      {appSweep && (
        <SegmentedControl size="xs" value={source} fullWidth
          onChange={(v) =>
            setSourceChoice(v === "current" ? "current" : "classroom")}
          data={[
            { label: "Classroom", value: "classroom" },
            { label: "Current run", value: "current" },
          ]} />
      )}
      {classroom ? (
        <>
          <OriginMark of="assumption" note="the pump and the pipe values set here"
            set={["shaft power, efficiency, diameter, length and static rise"]} />
          {KNOB_META.map((m) => (
            <KnobSlider key={m.field}
              knob={{ id: m.field, label: m.label, unit: m.unit,
                min: m.min, max: m.max, step: m.step }}
              value={knobs[m.field]}
              onChange={(v) => setKnobs((k) => ({ ...k, [m.field]: v }))} />
          ))}
          <PanelNote>{PUMP_PROVENANCE_LINE}</PanelNote>
          <PanelNote>
            Each control rewrites one declared value of the case and the engine solves the
            whole sweep again.  The swept flows are fixed at the case&apos;s 0.4–1.6 kmol/s:
            the outerDict declares <code>range ( 0.4 1.6 );</code>, a list, which these
            controls do not rewrite.
          </PanelNote>
        </>
      ) : (
        <PanelNote>The sweep CSV of the run open in the workbench.</PanelNote>
      )}
    </>
  );

  // ---- Engine errors, verbatim ---------------------------------------------
  const alerts = (classroom && err) || curveErr ? (
    <>
      {classroom && err && (
        <Alert color="red" variant="light" py={6}
          title="The engine did not deliver a sweep">
          <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
            {err}
          </Text>
        </Alert>
      )}
      {curveErr && (
        <Alert color="red" variant="light" py={6}
          title="The engine's message for the run of Examples 4 and 6">
          <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
            {curveErr}
          </Text>
        </Alert>
      )}
    </>
  ) : null;

  // ---- What the engine delivered, drawn ------------------------------------
  const flat = character === "flat-by-spec";
  const onGridPoint = op !== null && op.lowerIndex === op.upperIndex;
  const xLo = sweep ? Math.min(...sweep.F) * KMOLPS_TO_KMOLPH : 0;
  const xHi = sweep ? Math.max(...sweep.F) * KMOLPS_TO_KMOLPH : 0;

  // Secondary columns: everything the engine published beyond the two curves.
  const secondaryNames = sweep
    ? Object.keys(sweep.columns).filter((n) =>
        n !== "point" && n !== "status" && n !== "reason" && n !== sweep.target
        && n !== sweep.pumpUnit + ".dP" && n !== sweep.systemUnit + ".deltaP")
    : [];

  const chips = sweep ? (
    <Group gap="sm" wrap="wrap" align="center">
      <Badge variant="light" color="gray" tt="none">
        pump {sweep.pumpUnit} · system {sweep.systemUnit} · {sweep.F.length} points
      </Badge>
      <Text size="xs" c="dimmed">
        swept: {sweep.target} ({sweep.file})
      </Text>
      {op ? (
        <Tooltip withArrow multiline w={360}
          label={onGridPoint
            ? "The crossing sits exactly on a sweep point — the engine computed it; nothing was interpolated."
            : DERIVED_IN_VIEW_LABEL}>
          <Badge color="teal" variant="light" tt="none"
            styles={{ root: { cursor: "help" } }}>
            operating point: F* = {fmt(op.F * KMOLPS_TO_KMOLPH)} kmol/h ·
            {" "}ΔP* = {fmt(op.dP * PA_TO_BAR)} bar
          </Badge>
        </Tooltip>
      ) : (
        <Badge color="orange" variant="light" tt="none">
          no crossing inside the swept window
        </Badge>
      )}
    </Group>
  ) : null;

  const honestyLine = sweep ? (
    <Text size="xs" c="dimmed">
      {flat
        ? <>The pump column is flat across the sweep: {FLAT_BY_SPEC_LABEL}.</>
        : <>The falling pump curve is the {CONSTANT_POWER_LABEL}.</>}
      {" "}Axes: feed flow in kmol/h and pressure difference in bar, conversions of the
      engine&apos;s kmol/s and Pa.
      {!op && <>
        {" "}The two curves do not cross between F ={" "}
        {fmt(xLo)} and {fmt(xHi)} kmol/h; the sweep of the case&apos;s{" "}
        outerDict sets these ends, and the figure is never extrapolated.
      </>}
    </Text>
  ) : null;

  /*  The two panes that stand in for the chart when there is nothing to draw. */
  const waitingPane = (
    <Box style={{ display: "flex", alignItems: "center",
      justifyContent: "center", padding: 24, minHeight: 200 }}>
      {!err && (
        <Stack align="center" gap={8}>
          <Loader size="sm" />
          <Text size="xs" c="dimmed">
            choupoSolve is solving the sweep of the case in this browser…
          </Text>
        </Stack>
      )}
    </Box>
  );

  // ---- "Current run" source only: no sweep, no chart.
  const noSweepPane = (
    <Box style={{ display: "flex", alignItems: "center",
      justifyContent: "center", padding: 24 }}>
      <Text size="sm" c="dimmed" ta="center" maw={520}>
        No pump-and-system sweep in this run.  The figure reads a{" "}
        <b>SweepDriver CSV</b> from an <code>outerDict</code> sweep over{" "}
        <code>streams.&lt;inlet&gt;.F</code> on a case with a pump and a pipe
        train: the header must carry the pump&apos;s <code>&lt;unit&gt;.dP</code>{" "}
        + <code>&lt;unit&gt;.head_m</code> pair and another unit&apos;s{" "}
        <code>&lt;unit&gt;.deltaP</code>.  Case{" "}
        <code>steady/hydraulics/pumpSystem01_operating_point</code>{" "}
        is one; the Classroom source runs it here.
      </Text>
    </Box>
  );

  /*  The figure and its controls: the first thing after the opening paragraph,
   *  drawn by the engine at once. */
  const benchCard = (
    <Stack gap="sm">
      <OriginMark of={["engine", "page"]} run={run}
        note="both curves are the engine's sweep, solved in this browser (choupoSolve); the crossing between two sweep points is interpolated on this page"
        arithmetic="the operating point is the linear interpolation, between the two bracketing sweep points, of the zero of (pump ΔP − system ΔP)" />
      {chips}
      <Box style={{ display: "grid", gap: 14,
        gridTemplateColumns: "minmax(200px, 240px) minmax(0, 1fr)" }}>
        <Stack gap={8}>{controls}</Stack>
        {sweep && character
          ? <PumpSystemChart sweep={sweep} op={op} flat={flat}
              busy={classroom && busy} />
          : classroom ? waitingPane : noSweepPane}
      </Box>
      {honestyLine}
      {sweep && secondaryNames.length > 0 && (
        <Box>
          <Text size="xs" fw={600} c="dimmed" py={2}>
            The other columns of the sweep, as the engine wrote them
          </Text>
          <Box style={{ maxHeight: 220, overflow: "auto" }}>
            <Table fz="xs" verticalSpacing={2} horizontalSpacing={6}
              striped withRowBorders={false} stickyHeader>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{sweepHeading(sweep.target, "kmol/s")}</Table.Th>
                  {secondaryNames.map((n) => <Table.Th key={n}>{sweepHeading(n)}</Table.Th>)}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {sweep.F.map((f, i) => (
                  <Table.Tr key={i}>
                    <Table.Td>{String(f)}</Table.Td>
                    {secondaryNames.map((n) => (
                      <Table.Td key={n}>{String(sweep.columns[n]![i])}</Table.Td>
                    ))}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Box>
        </Box>
      )}
    </Stack>
  );

  // ---- The numbers the examples read ----------------------------------------
  //  The row of the examples: the sweep point just below the crossing (the
  //  lower bracket), or the middle point when there is no crossing.
  const nPts = sweep ? sweep.F.length : 0;
  const iRow = sweep ? (op ? op.lowerIndex : Math.floor(nPts / 2)) : 0;
  const col = (unit: string | undefined, key: string): number[] | undefined =>
    sweep && unit ? sweep.columns[`${unit}.${key}`] : undefined;
  const cFric = col(sweep?.systemUnit, "dP_friction");
  const cElev = col(sweep?.systemUnit, "dP_elevation");
  const cVel = col(sweep?.systemUnit, "velocity");
  const cRe = col(sweep?.systemUnit, "reynolds");
  const cHead = col(sweep?.pumpUnit, "head_m");
  const F_i = sweep?.F[iRow], sys_i = sweep?.systemDP[iRow], pump_i = sweep?.pumpDP[iRow];
  const fric_i = cFric?.[iRow], elev_i = cElev?.[iRow];
  //  The pipe's deltaP is the sum of its three terms (Pipe.cpp): the fittings
  //  term is the remainder of the two the sweep publishes.
  const fit_i = have(sys_i, fric_i, elev_i) ? sys_i! - fric_i! - elev_i! : undefined;
  const iLast = nPts - 1;
  const expo = sweep && cFric && have(cFric[0], cFric[iLast], sweep.F[0], sweep.F[iLast])
    && cFric[0]! > 0 && sweep.F[0]! > 0 && iLast > 0
    ? Math.log(cFric[iLast]! / cFric[0]!) / Math.log(sweep.F[iLast]! / sweep.F[0]!) : undefined;
  //  η·W of the controls (classroom only): the model's constant hydraulic power, W.
  const Ph = classroom ? knobs.eta * knobs.W_shaft * 1000 : undefined;
  const Q_i = have(Ph, pump_i) && pump_i! > 0 ? Ph! / pump_i! : undefined;   // m3/s

  const pending = (
    <Text size="sm" c="dimmed" data-example-pending="">
      The numbers of this example are read from the engine&apos;s run and appear when it has finished.
    </Text>
  );
  const marks = (arithmetic: string) => (
    <>
      <OriginMark of={["engine", "assumption"]} run={run} set={["the controls of the figure"]} />
      <OriginMark of="page" arithmetic={arithmetic} />
    </>
  );
  const curveMarks = (arithmetic: string) => (
    <>
      <OriginMark of={["engine", "assumption"]} run={curveRun}
        set={["the feed flow and the suction quantities of Examples 4 and 6"]} />
      <OriginMark of="page" arithmetic={arithmetic} />
    </>
  );
  const bar = (pa: number | undefined, d = 4): string => fx(pa === undefined ? undefined : pa * PA_TO_BAR, d);
  const kmolh = (f: number | undefined): string => fx(f === undefined ? undefined : f * KMOLPS_TO_KMOLPH, 0);

  // ---- Example 1: the three terms of the system curve at one flow --------------
  const exampleSystem = (
    <Example n={1} title="Terms of the system curve at one flow">
      {marks("fittings term = ΔP_sys − friction term − elevation term (the pipe's ΔP is the sum of the three);  shares are divisions by ΔP_sys")}
      {!have(F_i, sys_i, fric_i, elev_i, fit_i) ? pending : (
        <>
          <Text size="sm">
            At the swept flow F = {kmolh(F_i)} kmol/h{op ? ", the sweep point next below the operating point," : ""} the
            pipe unit reports a pressure drop of {bar(sys_i)} bar
            {have(cVel?.[iRow], cRe?.[iRow]) && <>, a mean velocity of {fx(cVel![iRow], 3)} m/s and a Reynolds
              number of {fx(cRe![iRow], 0)}</>}.
          </Text>
          <Text {...MONO} data-example-arithmetic="">
            distributed friction  {bar(fric_i)} bar  ({fx(100 * fric_i! / sys_i!, 1)} %){"\n"}
            fittings              {bar(fit_i)} bar  ({fx(100 * fit_i! / sys_i!, 1)} %){"\n"}
            elevation             {bar(elev_i)} bar  ({fx(100 * elev_i! / sys_i!, 1)} %){"\n"}
            ΔP_sys                {bar(sys_i)} bar
          </Text>
          <Text size="sm">
            The elevation term is the same at every swept flow; it is the intercept of the system curve.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 2: how the distributed friction grows with flow -----------------
  const exampleExponent = (
    <Example n={2} title="Growth of the distributed friction with flow">
      {marks("n = ln(ΔP_f,last/ΔP_f,first) / ln(F_last/F_first), between the first and the last swept flow")}
      {!(sweep && cFric && have(expo)) ? pending : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            F = {kmolh(sweep.F[0])} kmol/h:  friction term {bar(cFric[0])} bar
            {have(cRe?.[0]) ? `,  Re = ${fx(cRe![0], 0)}` : ""}{"\n"}
            F = {kmolh(sweep.F[iLast])} kmol/h:  friction term {bar(cFric[iLast])} bar
            {have(cRe?.[iLast]) ? `,  Re = ${fx(cRe![iLast], 0)}` : ""}{"\n"}
            n = {fx(expo, 3)}
          </Text>
          <Text size="sm">
            The distributed friction is proportional to F raised to n over the swept flows.  An exponent
            below 2 is the decrease of the friction factor with the Reynolds number; a constant friction
            factor would give 2, the exponent of the fittings term.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 3: the typed-efficiency pump of the figure ----------------------
  const examplePump = (
    <Example n={3} title="Pressure rise of the typed-efficiency pump">
      {marks("ΔP·F at two swept flows;  Q = η·W/ΔP_pump with η and W the values of the controls")}
      {!(sweep && have(sweep.pumpDP[0], sweep.pumpDP[iLast], pump_i)) ? pending : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            F = {kmolh(sweep.F[0])} kmol/h:  ΔP_pump = {bar(sweep.pumpDP[0])} bar,  ΔP·F = {fx(sweep.pumpDP[0]! * sweep.F[0]!, 1)} Pa·kmol/s{"\n"}
            F = {kmolh(sweep.F[iLast])} kmol/h:  ΔP_pump = {bar(sweep.pumpDP[iLast])} bar,  ΔP·F = {fx(sweep.pumpDP[iLast]! * sweep.F[iLast]!, 1)} Pa·kmol/s
            {have(Ph, Q_i) && <>{"\n"}
              η·W = {fx(knobs.eta, 2)} × {fx(knobs.W_shaft, 2)} kW = {fx(Ph! / 1000, 3)} kW;  at F = {kmolh(F_i)} kmol/h,
              {" "}Q = η·W/ΔP_pump = {fx(Q_i! * 3600, 2)} m³/h</>}
            {have(cHead?.[iRow]) && <>{"\n"}head at F = {kmolh(F_i)} kmol/h (engine): {fx(cHead![iRow], 3)} m</>}
          </Text>
          <Text size="sm">
            {flat
              ? "The pump column is constant: this run specifies the pump by its discharge pressure or its rise, and the product grows with the flow."
              : "The product of the rise and the flow is the same at both ends of the sweep, to the variation of the liquid molar volume: the curve is the hyperbola of constant hydraulic power η·W."}
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 4: the pump on a declared curve (second engine run) -------------
  const cF = ck["F"], cV = ck["v_molar_liq"], cH = ck["head_m"], cEta = ck["eta"];
  const cW = ck["W_shaft"], cWh = ck["W_hydraulic"], cDP = ck["dP"], cPout = ck["P_out"], cPin = ck["P_in"];
  const cQ = have(cF, cV) ? cF! * 1000 * cV! : undefined;                 // m3/s
  const exampleCurve = (
    <Example n={4} title="Head, efficiency and shaft power on a declared curve">
      {curveMarks("Q = F·v (molar flow × liquid molar volume, both the engine's);  P_h = ΔP·Q;  η = P_h/W")}
      <Box style={{ display: "grid", gap: 14,
        gridTemplateColumns: "minmax(200px, 240px) minmax(0, 1fr)" }}>
        <Stack gap={8}>
          <KnobSlider knob={CURVE_FLOW_KNOB} value={curveKnobs.flow_kmolh}
            onChange={(v) => setCurveKnobs((k) => ({ ...k, flow_kmolh: v }))} />
          <PanelNote>
            Case {PUMP_CURVE_WITNESS}: water at 25 °C from an open tank through a pump on the record
            constant/experiments/illustrativeCurve.dat (an illustrative record, taken as at 2900 rpm),
            solved by the engine in this browser.
          </PanelNote>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          {!have(cQ, cH, cEta, cW, cDP) ? pending : (
            <Stack gap={6}>
              <Text {...MONO} data-example-arithmetic="">
                Q = {fx(cF! * KMOLPS_TO_KMOLPH, 0)} kmol/h × {fx(cV! * 1e6, 4)} cm³/mol = {fx(cQ! * 3600, 2)} m³/h{"\n"}
                H(Q) = {fx(cH, 2)} m        η(Q) = {fx(cEta, 4)}        (engine, off the record){"\n"}
                ΔP = ρ·g·H = {bar(cDP)} bar;   P_out = {bar(cPin)} + {bar(cDP)} = {bar(cPout)} bar{"\n"}
                P_h = ΔP·Q = {fx(cDP! * cQ! / 1000, 3)} kW   (engine W_hydraulic = {fx(cWh === undefined ? undefined : cWh / 1000, 3)} kW){"\n"}
                W = P_h/η = {fx(cDP! * cQ! / cEta! / 1000, 3)} kW   (engine W_shaft = {fx(cW! / 1000, 3)} kW)
              </Text>
              <Text size="sm">
                The head falls and the shaft power rises along the curve as the flow is increased; the
                efficiency passes through its maximum between the ends of the record.  The engine
                interpolates linearly between the rows of the record at the flow of the feed.
              </Text>
            </Stack>
          )}
        </Box>
      </Box>
    </Example>
  );

  // ---- Example 5: the operating point -----------------------------------------
  const exampleOperating = (
    <Example n={5} title="Operating point from the two swept columns">
      {marks("t = d₀/(d₀ − d₁) with d = ΔP_pump − ΔP_sys at the two bracketing flows;  F* = F₀ + t·(F₁ − F₀),  ΔP* = ΔP_pump,0 + t·(ΔP_pump,1 − ΔP_pump,0)")}
      {!sweep ? pending : !op ? (
        <Text size="sm">
          The difference ΔP_pump − ΔP_sys keeps its sign from F = {fmt(xLo)} to {fmt(xHi)} kmol/h: the
          intersection lies outside the swept flows and no operating point is reported.
        </Text>
      ) : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            F = {kmolh(sweep.F[op.lowerIndex])} kmol/h:  ΔP_pump − ΔP_sys = {bar(sweep.pumpDP[op.lowerIndex]! - sweep.systemDP[op.lowerIndex]!)} bar
            {!onGridPoint && <>{"\n"}
              F = {kmolh(sweep.F[op.upperIndex])} kmol/h:  ΔP_pump − ΔP_sys = {bar(sweep.pumpDP[op.upperIndex]! - sweep.systemDP[op.upperIndex]!)} bar</>}{"\n"}
            F* = {fmt(op.F * KMOLPS_TO_KMOLPH)} kmol/h;   ΔP* = {fmt(op.dP * PA_TO_BAR)} bar
          </Text>
          <Text size="sm">
            {onGridPoint
              ? "The difference is zero at a swept flow: the engine computed the operating point itself."
              : "The difference changes sign between two neighbouring swept flows; the operating point is the linear interpolation between them.  Below it the pump adds more pressure than the line takes, above it less."}
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 6: NPSH available against required (second engine run) ----------
  const cPv = ck["p_vapour"], cA = ck["npsha_m"], cN3 = ck["npsh3_m"], cMin = ck["npsh_min_m"];
  const cMargin = ck["npsh_margin"], cOk = ck["npsh_adequate"];
  //  ρ as the engine used it: its own ΔP over g times its own head.
  const cRho = have(cDP, cH) && cH! > 0 ? cDP! / (G_STANDARD * cH!) : undefined;
  const npshaHand = have(cPin, cPv, cRho)
    ? (cPin! - cPv!) / (cRho! * G_STANDARD) + curveKnobs.staticHead_m - curveKnobs.lineLoss_m : undefined;
  const exampleNpsh = (
    <Example n={6} title="NPSH available against NPSH required">
      {curveMarks("ρ = ΔP/(g·H) from the engine's own rise and head;  NPSH_a = (p_in − p_v)/(ρ·g) + z_e − H_v,s (inlet velocity term zero: the case declares none);  minimum = max(1.25·NPSH_3, NPSH_3 + 0.6 m)")}
      <Box style={{ display: "grid", gap: 14,
        gridTemplateColumns: "minmax(200px, 240px) minmax(0, 1fr)" }}>
        <Stack gap={8}>
          <KnobSlider knob={CURVE_HEAD_KNOB} value={curveKnobs.staticHead_m}
            onChange={(v) => setCurveKnobs((k) => ({ ...k, staticHead_m: v }))} />
          <KnobSlider knob={CURVE_LOSS_KNOB} value={curveKnobs.lineLoss_m}
            onChange={(v) => setCurveKnobs((k) => ({ ...k, lineLoss_m: v }))} />
          <PanelNote>
            The pump of Example 4 at its feed flow ({fx(curveKnobs.flow_kmolh, 0)} kmol/h); the two
            suction quantities are declared in the pump&apos;s <code>suction</code> block.
          </PanelNote>
        </Stack>
        <Box style={{ minWidth: 0 }}>
          {!have(cPin, cPv, cA, cN3, cMin, cMargin, npshaHand) ? pending : (
            <Stack gap={6}>
              <Text {...MONO} data-example-arithmetic="">
                p_in = {bar(cPin)} bar;   p_v = {bar(cPv, 5)} bar;   ρ = {fx(cRho, 1)} kg/m³{"\n"}
                NPSH_a = {fx((cPin! - cPv!) / (cRho! * G_STANDARD), 3)} + ({fx(curveKnobs.staticHead_m, 2)}) − {fx(curveKnobs.lineLoss_m, 2)} = {fx(npshaHand, 3)} m   (engine npsha_m = {fx(cA, 3)} m){"\n"}
                NPSH_3 (record, at this flow) = {fx(cN3, 3)} m{"\n"}
                minimum NPSH_a = max({fx(1.25 * cN3!, 3)}, {fx(cN3! + 0.6, 3)}) = {fx(Math.max(1.25 * cN3!, cN3! + 0.6), 3)} m   (engine npsh_min_m = {fx(cMin, 3)} m){"\n"}
                NPSH_a/NPSH_3 = {fx(cMargin, 3)}
              </Text>
              <Text size="sm">
                {cOk === 1
                  ? "The engine reports the margin adequate: the available head reaches the minimum."
                  : "The engine reports the margin below the minimum: the available head does not reach it.  The remedies are a higher liquid level or suction pressure, a smaller suction-line loss, a colder liquid, or a pump of lower NPSH required."}
                {" "}NPSH_3 rises with the flow of Example 4; the available head here changes with the two
                declared suction quantities only.
              </Text>
            </Stack>
          )}
        </Box>
      </Box>
    </Example>
  );

  // ---- Example 7: what the fittings take at the operating point ----------------
  const exampleThrottle = (
    <Example n={7} title="Pressure and power taken by the fittings">
      {marks("fittings term as in Example 1;  share of the pump's rise = ΔP_fit/ΔP_pump;  power = ΔP_fit·Q with Q = η·W/ΔP_pump;  share of the shaft power = η·ΔP_fit/ΔP_pump")}
      {!have(F_i, fit_i, pump_i) ? pending : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            F = {kmolh(F_i)} kmol/h:  fittings term {bar(fit_i)} bar;  ΔP_pump = {bar(pump_i)} bar;
            {" "}ΔP_fit/ΔP_pump = {fx(fit_i! / pump_i!, 3)}
            {have(Q_i) && <>{"\n"}
              power dissipated in the fittings = {bar(fit_i)} bar × {fx(Q_i! * 3600, 2)} m³/h = {fx(fit_i! * Q_i! / 1000, 3)} kW
              {" "}= {fx(100 * knobs.eta * fit_i! / pump_i!, 1)} % of the shaft power of {fx(knobs.W_shaft, 2)} kW</>}
          </Text>
          <Text size="sm">
            {classroom && <>The case declares two elbows and a globe valve; the valve is the larger part of
              the sum of their coefficients.{" "}</>}
            The fittings term is the pressure a throttling valve takes in order to set the flow, and the
            power is supplied by the pump.{classroom && <>{" "}Lengthening the pipe or reducing its diameter
              with the controls of the figure steepens the system curve as closing the valve would.</>}
          </Text>
        </>
      )}
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it ------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: PUMP_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "characteristics", title: PUMP_STEPS[0]!.title, pieces: [bench(benchCard), { kind: "step", n: 1 }] },
    section("system-curve", 2, bench(exampleSystem)),
    section("friction-factor", 3, bench(exampleExponent)),
    section("pump-characteristic", 4, bench(examplePump), bench(exampleCurve)),
    section("operating-point", 5, bench(exampleOperating)),
    section("npsh", 6, bench(exampleNpsh)),
    section("flow-control", 7, bench(exampleThrottle)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Centrifugal pump in its system",
    question: PUMP_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {op
            ? <>The operating point of the figure: F* = {fmt(op.F * KMOLPS_TO_KMOLPH)} kmol/h at a pressure
              rise of {fmt(op.dP * PA_TO_BAR)} bar.</>
            : sweep
              ? <>The two curves of the figure do not intersect inside the swept flows.</>
              : <>The operating point of the figure is read from the engine&apos;s sweep and appears when the
                run has finished.</>}
        </Text>
        <OriginMark of={["engine", "page"]} run={run}
          arithmetic="linear interpolation between the two bracketing sweep points" />
      </Group>
    ),
    steps: PUMP_STEPS, quiz: PUMP_QUIZ, limits: PUMP_LIMITS,
    blocks,
  };
  return <LessonDocument tool="pump-system" doc={doc} alerts={alerts} />;
}
