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
  fittedModelLimits: the reader of the record behind the EduTool
  "What a fitted model knows, and where it stops", and the page's own
  arithmetic.  No physics here.

  The record (fittedModelLimitsRecorded.json) has two blocks with two origins:
    measurement  a ternary fit made OUTSIDE the engine by the architect,
                 transcribed by hand with its sources (not a shipped case);
    engine       choupoProps runs, written by
                 bin/curate/c551_fitted_model_limits_table.py.

  THE ARITHMETIC (each redone by hand in tests/fittedModelLimits.test.ts):
    deviationPercent(model, measured) = 100 (model / measured - 1)
    spreadPercent(a, b)               = 100 |a - b| / min(a, b)
    outsideWindowBy(T, lo, hi)        = lo - T below, T - hi above, 0 inside
    partitionFromTrace(gAq, gOrg)     = gAq / gOrg
    traceGammaNeeded(gAq, D)          = gAq / D
\*---------------------------------------------------------------------------*/

import recorded from "./fittedModelLimitsRecorded.json";

export interface AlphaRow {
  alphaEB: number;
  fitted: number[];
  notFitted: number[];
  bubbleAAD_K: number;
  bubbleMax_K: number;
  thirdLiquid: boolean;
}
export interface PairWindow { record: string; Tmin_K: number; Tmax_K: number; alpha: number }
export type PairId = "ethanol-benzene" | "ethanol-water" | "benzene-water";
export const PAIR_IDS: readonly PairId[] = ["ethanol-benzene", "ethanol-water", "benzene-water"];

export const RECORD = recorded;
export const MEASUREMENT = recorded.measurement;
export const ENGINE = recorded.engine;

export const alphaRows = (): readonly AlphaRow[] => MEASUREMENT.withTernary;
export const alphaRow = (alpha: number): AlphaRow | null =>
  alphaRows().find((r) => Math.abs(r.alphaEB - alpha) < 1e-9) ?? null;
export const pairWindow = (id: PairId): PairWindow => ENGINE.windows[id];

/** 100 (model / measured - 1): the sign says which way the model errs. */
export const deviationPercent = (model: number, measured: number): number =>
  100 * (model / measured - 1);

/** The disagreement of two measurements of one quantity, on the smaller. */
export const spreadPercent = (a: number, b: number): number =>
  100 * Math.abs(a - b) / Math.min(a, b);

/** How far T lies outside [lo, hi], in kelvin; 0 inside. */
export const outsideWindowBy = (T: number, lo: number, hi: number): number =>
  T < lo ? lo - T : T > hi ? T - hi : 0;

/** The dilute partition of a solute between two liquids that hardly mix:
 *  its trace activity coefficient in one over that in the other. */
export const partitionFromTrace = (gammaAq: number, gammaOrg: number): number => gammaAq / gammaOrg;

/** The trace activity coefficient the organic side would need to give D. */
export const traceGammaNeeded = (gammaAq: number, D: number): number => gammaAq / D;

/** The widest absolute deviation of a [min, max] band, in percent. */
export const worst = (band: readonly number[]): number => Math.max(...band.map(Math.abs));
