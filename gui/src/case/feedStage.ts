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
  feedStage -- the recorded engine runs behind the "Feed-stage location" EduTool, and
  the page's arithmetic over them.

  ZERO PHYSICS IN TYPESCRIPT.  Every number that is a result of the column --
  the reflux and the reboiler duty at which a rigorous column (`model
  simultaneous`) meets a FIXED specification with its feed on stage N_F, the
  liquid composition on every stage, and Kirkbride's feed stage from the
  engine's shortcut column -- is a number the engine printed, read from
  `feedStageRecorded.json`, which `bin/curate/c560_feed_stage_table.py` writes
  by running `choupoSolve` (a designSpec per feed stage).  What this module
  does is ARITHMETIC the page owns and says so:

    * the excess of a duty over the least duty of its sweep (a percentage),
    * the position of the minimum over the recorded feed stages,
    * a pinched block of a recorded profile: the run of stages next to the
      feed over which the liquid composition changes by less than a tolerance
      the page states (a definition of the page, not a property of the column),
    * Kirkbride's fraction N_R/(N_R+N_S) carried onto the N-stage column.

  THE LIVE COLUMN (C535, the handbook chapter).  The chapter's first figure is
  the engine's rigorous column solved in the browser: the bundled case
  `steady/distillation/column02_simultaneous` with its stage count, reflux
  ratio and feed temperature written from the controls, once per feed stage.
  What this module does with those runs is again arithmetic, and it is named:

    * the feed flow and composition from the two products (F = D + B,
      F z = D x_D + B x_B),
    * the feed quality from the column's own traffic, q = (V' + B - R D)/F,
      with V' the engine's published boil-up,
    * the two operating lines of constant molar overflow on the engine's R, D,
      B, x_D, x_B and that q, their intersection, and the stage the
      intersection rule names,
    * the staircase, which is the engine's stage profile joined corner to
      corner: (x_j, y_j) on equilibrium, (x_j, y_{j+1}) between stages.

  The equilibrium points are the engine's; no K-value is evaluated here.

  There is no logarithm, exponential or power in this file, and
  tests/feedStage.test.ts holds every number the page prints to the record.
\*---------------------------------------------------------------------------*/

import recorded from "./feedStageRecorded.json";
import type { RunResult } from "../adapters/SolverAdapter.js";
import type { DictOverride } from "./methodRun.js";

export type SweepId = "A" | "B" | "C" | "D";

export const SWEEP_IDS: readonly SweepId[] = ["A", "B", "C", "D"];

export interface FeedPoint {
  NF: number;
  R: number;
  D_kmolh: number;
  xD: number;
  xB: number;
  Qreb_kW: number;
  /** Liquid light-key mole fraction of every stage, stage 1 at the top (sweep A only). */
  xLK_profile?: number[];
}

export interface FailedFeedPoint { NF: number; failed: true; why: string }

export interface KirkbrideRecord {
  atNF: number;
  atR: number;
  refluxFactor: number;
  R_min: number;
  N_gilliland: number;
  feed_stage: number | null;
  alpha: number;
}

export interface SweepRecord {
  system: "bt" | "ew";
  label: string;
  N: number;
  spec: { xD: number; xB: number };
  feedLK: number;
  lightKey: string;
  rows: (FeedPoint | FailedFeedPoint)[];
  kirkbride: KirkbrideRecord;
}

export interface FeedRecorded {
  /** The version the binary printed and the git commit of the tree the recorder ran in. */
  engine: { version: string | null; treeCommit: string | null };
  sweeps: Record<SweepId, SweepRecord>;
}

export const RECORD = recorded as unknown as FeedRecorded;

export function sweepRecord(id: SweepId): SweepRecord {
  return RECORD.sweeps[id];
}

/** The recorded points the designSpec CONVERGED on, in feed-stage order. */
export function feedCurve(id: SweepId): FeedPoint[] {
  return sweepRecord(id).rows
    .filter((p): p is FeedPoint => !("failed" in p))
    .sort((a, b) => a.NF - b.NF);
}

// ---- the page's own arithmetic ----------------------------------------------------

/** The recorded point of least reboiler duty: the feed stage the page calls the optimum
 *  (a grid of integer stages, not a root). */
export function optimum(id: SweepId): FeedPoint {
  return feedCurve(id).reduce((a, b) => (b.Qreb_kW < a.Qreb_kW ? b : a));
}

/** Percent by which the duty of a point exceeds the sweep's least duty. */
export function excessPercent(id: SweepId, p: FeedPoint): number {
  return (p.Qreb_kW / optimum(id).Qreb_kW - 1) * 100;
}

/** The recorded point with the feed on stage `nf`, or null where the designSpec did not converge. */
export function pointAt(id: SweepId, nf: number): FeedPoint | null {
  return feedCurve(id).find((p) => p.NF === nf) ?? null;
}

/** The optimum's place along the column: the feed stage over the stage count. */
export function optimumFraction(id: SweepId): number {
  return optimum(id).NF / sweepRecord(id).N;
}

/** The duty of the point `k` stages from the optimum, as percent above it (null if not recorded). */
export function costOfStagesOff(id: SweepId, k: number): number | null {
  const p = pointAt(id, optimum(id).NF + k);
  return p ? excessPercent(id, p) : null;
}

/** Kirkbride's N_R/(N_R+N_S): the engine's feed stage over its Gilliland stage count. */
export function kirkbrideFraction(id: SweepId): number | null {
  const k = sweepRecord(id).kirkbride;
  return k.feed_stage === null ? null : k.feed_stage / k.N_gilliland;
}

/** Kirkbride's fraction carried onto the column's own N stages, rounded to a stage. */
export function kirkbrideStage(id: SweepId): number | null {
  const fr = kirkbrideFraction(id);
  return fr === null ? null : Math.round(fr * sweepRecord(id).N);
}

/** The duty of feeding on Kirkbride's stage, percent above the optimum (null if that stage was not recorded). */
export function kirkbrideCost(id: SweepId): number | null {
  const s = kirkbrideStage(id);
  const p = s === null ? null : pointAt(id, s);
  return p ? excessPercent(id, p) : null;
}

/** The page's tolerance for a "pinched" block: successive stages whose liquid composition
 *  differs by less than this (mole fraction) count as doing no separation. */
export const PINCH_TOL = 0.005;

export interface ProfileReading {
  /** Liquid light-key mole fraction on the feed stage. */
  xFeedStage: number;
  /** The feed's own light-key mole fraction. */
  z: number;
  /** |x on the feed stage - z|: the composition gap the feed is mixed across. */
  gap: number;
  /** Stages of the longest pinched run touching the feed stage (1 = only the feed stage itself). */
  pinchedStages: number;
  /** Which side of the feed stage the run lies on ("above" = towards the top). */
  side: "above" | "below" | "none";
  /** Total change of the liquid composition across that run. */
  span: number;
}

/** Read a recorded profile at its feed stage `nf` (1-based, stage 1 at the top). */
export function readProfile(profile: readonly number[], nf: number, z: number): ProfileReading {
  const i0 = nf - 1;
  const x0 = profile[i0]!;
  let up = i0;
  while (up > 0 && Math.abs(profile[up - 1]! - profile[up]!) < PINCH_TOL) up -= 1;
  let down = i0;
  while (down < profile.length - 1 && Math.abs(profile[down + 1]! - profile[down]!) < PINCH_TOL) down += 1;
  const nUp = i0 - up + 1, nDown = down - i0 + 1;
  const nStages = Math.max(nUp, nDown);
  const lo = nUp >= nDown ? up : i0, hi = nUp >= nDown ? i0 : down;
  const seg = profile.slice(lo, hi + 1);
  return {
    xFeedStage: x0, z, gap: Math.abs(x0 - z), pinchedStages: nStages,
    side: nStages === 1 ? "none" : (nUp >= nDown ? "above" : "below"),
    span: Math.max(...seg) - Math.min(...seg),
  };
}

/** Normalised U of a sweep: (N_F/N, Q/Q_min) over the recorded points. */
export function normalisedCurve(id: SweepId): { frac: number; q: number }[] {
  const q0 = optimum(id).Qreb_kW, n = sweepRecord(id).N;
  return feedCurve(id).map((p) => ({ frac: p.NF / n, q: p.Qreb_kW / q0 }));
}

// ---- the live column: the witness, its controls, and the reading of a run ----------

/** The bundled case the chapter's live column runs (benzene / toluene, simultaneous model). */
export const FEED_WITNESS = "steady/distillation/column02_simultaneous";

/** The case the recorded sweeps were made from (copies of it, edited by the recorder). */
export const FEED_RECORDED_CASE = "steady/distillation/column21_design_curve_ethanol_water";

export interface FeedKnobValues {
  /** Equilibrium stages of the column, the reboiler included. */
  nStages: number;
  /** Reflux ratio L/D. */
  refluxRatio: number;
  /** Temperature of the feed stream [K]; the engine derives the feed quality from it. */
  feedT: number;
}

/** The values the bundled case declares, so the first run is the shipped case. */
export const FEED_KNOB_DEFAULTS: FeedKnobValues = { nStages: 15, refluxRatio: 2, feedT: 365 };

/** The dict scalars one run writes: the three controls and the feed stage. */
export function liveOverrides(k: FeedKnobValues, feedStage: number): DictOverride[] {
  return [
    { file: "system/flowsheetDict", key: "nStages", value: Math.round(k.nStages) },
    { file: "system/flowsheetDict", key: "feedStage", value: Math.round(feedStage) },
    { file: "system/flowsheetDict", key: "refluxRatio", value: k.refluxRatio },
    { file: "0/feed", key: "T", value: k.feedT, unit: "K" },
  ];
}

/** The feed stages of the live sweep: every stage from the second to the last but one. */
export function liveFeedStages(nStages: number): number[] {
  const out: number[] = [];
  for (let j = 2; j <= Math.round(nStages) - 1; ++j) out.push(j);
  return out;
}

/** One rigorous column as the engine published it, with the page's balances over it. */
export interface ColumnRun {
  unit: string;
  N: number;
  NF: number;
  R: number;
  /** Distillate, bottoms and (their sum) feed [kmol/h]. */
  D: number; B: number; F: number;
  /** Light-key mole fraction of the distillate, of the bottoms and (by balance) of the feed. */
  xD: number; xB: number; z: number;
  /** Heavy-key mole fraction of the bottoms, as the engine publishes it. */
  xB_HK: number;
  Qreb_kW: number;
  /** Boil-up V' [kmol/h], the engine's. */
  Vboil: number;
  /** Feed quality from the column's traffic: (V' + B - R D)/F. */
  q: number;
  /** The engine's own enthalpic q, where the run publishes one. */
  qPublished: number | null;
  /** Light-key mole fraction of the liquid and of the vapour leaving each stage, stage 1 at the top. */
  x: number[]; y: number[];
  lightKey: string;
}

const SECONDS_PER_HOUR = 3600;

/** Read the one rigorous column of a run, or null when the run has none (or is not finished). */
export function readColumnRun(r: RunResult | null | undefined): ColumnRun | null {
  if (!r?.kpis || !r.profiles) return null;
  for (const [unit, bag] of Object.entries(r.kpis)) {
    const need = ["nStages", "feedStage", "R", "D", "B", "x_D_LK", "x_B_HK", "Q_reboiler_kW", "V_boilup_kmol_h"];
    if (!need.every((key) => typeof bag[key] === "number")) continue;
    const prof = r.profiles.find((p) => p.unit === unit);
    if (!prof) continue;
    const xD = bag["x_D_LK"]!;
    // The light key is the component whose vapour off stage 1 is the distillate's light-key fraction.
    let lightKey = "", miss = Infinity;
    for (const name of Object.keys(prof.columns)) {
      if (!name.startsWith("y_")) continue;
      const d = Math.abs((prof.columns[name]![0] ?? NaN) - xD);
      if (d < miss) { miss = d; lightKey = name.slice(2); }
    }
    const x = prof.columns[`x_${lightKey}`], y = prof.columns[`y_${lightKey}`];
    if (!x || !y || x.length !== y.length || x.length < 3) continue;
    const D = bag["D"]! * SECONDS_PER_HOUR, B = bag["B"]! * SECONDS_PER_HOUR, F = D + B;
    const R = bag["R"]!, Vboil = bag["V_boilup_kmol_h"]!;
    const xB = 1 - bag["x_B_HK"]!;
    const qKey = Object.keys(bag).find((k) => /^feed_.*_q$/.test(k));
    return {
      unit, N: bag["nStages"]!, NF: bag["feedStage"]!, R, D, B, F,
      xD, xB, z: (D * xD + B * xB) / F, xB_HK: bag["x_B_HK"]!,
      Qreb_kW: bag["Q_reboiler_kW"]!, Vboil,
      q: (Vboil + B - R * D) / F,
      qPublished: qKey ? bag[qKey]! : null,
      x: [...x], y: [...y], lightKey,
    };
  }
  return null;
}

export interface Line { m: number; b: number }

export interface OperatingLines {
  /** Rectifying line y = R/(R+1) x + x_D/(R+1). */
  rect: Line;
  /** Stripping line y = (L'/V') x - (B/V') x_B, with L' = R D + q F and V' = L' - B. */
  strip: Line;
  /** Liquid flow below the feed L' and vapour flow below the feed V' [kmol/h]. */
  Lp: number; Vp: number;
  /** Where the two lines meet; the q-line passes through it and through (z, z). */
  cross: { x: number; y: number };
}

/** The two operating lines of constant molar overflow on a run's own flows and products. */
export function operatingLines(c: Pick<ColumnRun, "R" | "D" | "B" | "F" | "xD" | "xB" | "q">): OperatingLines {
  const rect = { m: c.R / (c.R + 1), b: c.xD / (c.R + 1) };
  const Lp = c.R * c.D + c.q * c.F, Vp = Lp - c.B;
  const strip = { m: Lp / Vp, b: -(c.B * c.xB) / Vp };
  const x = (strip.b - rect.b) / (rect.m - strip.m);
  return { rect, strip, Lp, Vp, cross: { x, y: rect.m * x + rect.b } };
}

/** The stage the intersection rule names: the first stage, from the top, whose liquid is at or
 *  below the intersection's abscissa (its liquid then leaves on the stripping line), kept inside
 *  the stages a feed may enter. */
export function intersectionStage(x: readonly number[], crossX: number): number {
  let j = x.findIndex((v) => v <= crossX);
  if (j < 0) j = x.length - 1;
  return Math.min(x.length - 1, Math.max(2, j + 1));
}

/** The largest distance of the engine's passing streams (x_j, y_{j+1}) from the line of their
 *  section: rectifying above the feed stage, stripping from the feed stage down. */
export function lineResidual(c: ColumnRun): number {
  const { rect, strip } = operatingLines(c);
  let worst = 0;
  for (let j = 0; j + 1 < c.x.length; ++j) {
    const line = j + 1 < c.NF ? rect : strip;
    worst = Math.max(worst, Math.abs(c.y[j + 1]! - (line.m * c.x[j]! + line.b)));
  }
  return worst;
}

/** The staircase of a run: its stage profile joined corner to corner, from (x_D, x_D) down to
 *  the bottoms on the diagonal. */
export function staircase(c: Pick<ColumnRun, "x" | "y" | "xD">): { x: number[]; y: number[] } {
  const xs = [c.xD], ys = [c.xD];
  for (let j = 0; j < c.x.length; ++j) {
    xs.push(c.x[j]!); ys.push(c.y[j]!);
    const below = j + 1 < c.x.length ? c.y[j + 1]! : c.x[j]!;
    xs.push(c.x[j]!); ys.push(below);
  }
  return { x: xs, y: ys };
}

/** The run of a sweep with the purest distillate.  At a fixed distillate rate the two product
 *  purities move together (the light-key balance ties them), so one criterion serves both. */
export function bestOfSweep(runs: readonly ColumnRun[]): ColumnRun | null {
  return runs.length === 0 ? null : runs.reduce((a, b) => (b.xD > a.xD ? b : a));
}
