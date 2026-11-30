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
  feedStage -- the recorded engine runs behind the "Where to feed" EduTool, and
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

  There is no logarithm, exponential or power in this file, and
  tests/feedStage.test.ts holds every number the page prints to the record.
\*---------------------------------------------------------------------------*/

import recorded from "./feedStageRecorded.json";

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
