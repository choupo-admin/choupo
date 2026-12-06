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
  fittedModelLimits: the reader of the record behind the chapter
  "Validity of fitted activity-coefficient models" (tool fitted-model-limits),
  the readers of the two live engine runs it makes, and the page's own
  arithmetic.  No physics here.

  The record (fittedModelLimitsRecorded.json) has two blocks with two origins:
    measurement  the architect's note on the ternary fit (the values of the
                 non-randomness factor tried, the plait point), transcribed by
                 hand with its sources;
    engine       choupoProps runs with their case and engine commit, written
                 by bin/curate/c551_fitted_model_limits_table.py.

  THE ARITHMETIC (each redone by hand in tests/fittedModelLimits.test.ts):
    deviationPercent(model, measured) = 100 (model / measured - 1)
    spreadPercent(a, b)               = 100 |a - b| / min(a, b)
    outsideWindowBy(T, lo, hi)        = lo - T below, T - hi above, 0 inside
    partitionFromTrace(gAq, gOrg)     = gAq / gOrg
    traceGammaNeeded(gAq, D)          = gAq / D
    partitionOf(layers)               = x_ethanol(organic) / x_ethanol(aqueous)
    impliedExcessEnthalpy(g1,T1,g2,T2) = R ln(g1/g2) / (1/T1 - 1/T2)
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
export interface PairWindow { record: string; method: string; Tmin_K: number; Tmax_K: number; alpha: number }
export type PairId = "ethanol-benzene" | "ethanol-water" | "benzene-water";
export const PAIR_IDS: readonly PairId[] = ["ethanol-benzene", "ethanol-water", "benzene-water"];

/** One row of the consistency operation's CSV: a measured point, its two
 *  activity coefficients and the slope residual (null at the two end points). */
export interface ConsistencyPoint {
  x1: number; lnGamma1: number; lnGamma2: number; lnRatio: number; gdResidual: number | null;
}
/** The two liquids of a tie line, mole fractions in the order ethanol, water, benzene. */
export interface Layers { aqueous: number[]; organic: number[] }
export interface TieLine {
  name: string; role: string; source: string; T_K: number; measured: Layers; engine: Layers;
}

export const RECORD = recorded;
export const MEASUREMENT = recorded.measurement;
export const ENGINE = recorded.engine;

export const alphaRows = (): readonly AlphaRow[] => MEASUREMENT.withTernary;
export const alphaRow = (alpha: number): AlphaRow | null =>
  alphaRows().find((r) => Math.abs(r.alphaEB - alpha) < 1e-9) ?? null;
export const pairWindow = (id: PairId): PairWindow => ENGINE.windows[id];
export const recordedPoints = (): readonly ConsistencyPoint[] => ENGINE.consistency.points;
export const recordedTieLines = (): readonly TieLine[] => ENGINE.shippedSet.tieLines;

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

/** The partition of ethanol of a tie line: benzene-rich over water-rich, mole fractions. */
export const partitionOf = (l: Layers): number => l.organic[0]! / l.aqueous[0]!;

/** Gas constant, J/(mol K). */
export const R_GAS = 8.314462618;

/** The partial molar excess enthalpy two activity coefficients of one
 *  composition imply between two temperatures (Gibbs-Helmholtz, taken constant
 *  over the interval): R ln(g1 / g2) / (1/T1 - 1/T2), J/mol. */
export const impliedExcessEnthalpy = (g1: number, T1: number, g2: number, T2: number): number =>
  R_GAS * Math.log(g1 / g2) / (1 / T1 - 1 / T2);

// ---- readers of the two live runs (the same columns the script records) ------

const cells = (csv: string): { head: string[]; rows: string[][] } => {
  const lines = csv.trim().split(/\r?\n/);
  return { head: (lines[0] ?? "").split(","), rows: lines.slice(1).map((l) => l.split(",")) };
};

/** consistency.csv of the vleConsistency operation; null when a column is missing. */
export function parseConsistencyCsv(csv: string): ConsistencyPoint[] | null {
  const { head, rows } = cells(csv);
  const at = ["x1", "lnGamma1", "lnGamma2", "lnRatio", "gdResidual"].map((k) => head.indexOf(k));
  if (at.some((i) => i < 0) || rows.length === 0) return null;
  return rows.map((r) => {
    const v = at.map((i) => Number(r[i]));
    return { x1: v[0]!, lnGamma1: v[1]!, lnGamma2: v[2]!, lnRatio: v[3]!,
      gdResidual: Number.isFinite(v[4]!) ? v[4]! : null };
  });
}

/** The first row of a phaseSplitScan CSV of the ternary, as the two liquids:
 *  the aqueous one is the liquid richer in water.  Null unless two liquids. */
export function parseTieLineCsv(csv: string): Layers | null {
  const { head, rows } = cells(csv);
  const r = rows[0];
  if (!r) return null;
  const num = (k: string): number => Number(r[head.indexOf(k)]);
  if (num("nPhases") !== 2) return null;
  const liquid = (n: 1 | 2): number[] => ["ethanol", "water", "benzene"].map((c) => num(`x_L${n}_${c}`));
  const a = liquid(1), b = liquid(2);
  if ([...a, ...b].some((v) => !Number.isFinite(v))) return null;
  return a[1]! > b[1]! ? { aqueous: a, organic: b } : { aqueous: b, organic: a };
}
