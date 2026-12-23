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
  leastSquaresRun -- the witness, the knobs, READERS for the two CSVs the
  engine's own `fitParameters` operation writes, and the small arithmetic the
  chapter's worked examples do on what the run published.

  THE ENGINE'S NUMBERS ARE NOT RECOMPUTED.  Levenberg-Marquardt over a
  thermodynamic package is not a transcription anybody could check; a second
  implementation in TypeScript would be a second home for the method.
  Everything the chapter draws comes out of one run of one case:

    * `fit_history.csv`  -- the engine's own iteration log: chi2, lambda and
      every parameter, one row per LM iteration.
    * `parity.csv`       -- the engine's own parity table over the FITTED
      points: x1, P, the measured bubble temperature, the model's, and the
      residual between them.
    * the operation's `diagnostics` and `curation` objects in the result JSON
      -- chi2, the held-out AAD, the identifiability statistics, and the
      VERDICT as a word.

  What this module adds is arithmetic ON those numbers, each function marked
  as the chapter's own where it is drawn: the weighted sum of the stated
  uncertainties, the standard error recovered from the published interval,
  the finite-difference step, the band in kelvin.  The dataset the case
  declares is read from the bundled case (its stated uncertainties and its
  temperatures); nothing is typed.

  THE READERS REFUSE RATHER THAN GUESS (the thielePellet precedent).  A header
  that has drifted is named and rejected, because a reader that took columns
  positionally would draw one quantity under another one's caption.
\*---------------------------------------------------------------------------*/

import type { DictOverride } from "../../case/methodRun.js";

/** The witness: ten measured ethanol/water bubble temperatures fitted, four
 *  withheld, an acceptance band declared before the fit with its origin
 *  stated, and a verdict.  It is a `choupoProps` case and runs in the browser.
 */
export const LS_WITNESS = "props/curation/curate02_vle_heldout_ethanol_water";

/** The operation inside it whose diagnostics and verdict this page draws. */
export const LS_OP = "nrtl_etoh_water_heldout";

/** The file the three knobs write into. */
export const LS_PROPS_FILE = "system/propsDict";

/** The two CSVs the case's `output {}` block names, harvested from the run. */
export const LS_FIT_LOG = "fit_history.csv";
export const LS_PARITY = "parity.csv";

/*  The values the CASE declares, so the page opens on the shipped run and a
 *  reader who touches nothing sees exactly what a terminal would print.  Each
 *  is pinned against the witness's own dict in tests/leastSquaresRun.test.ts:
 *  a default here that drifted from the dict would mean the first render
 *  silently answered a different question from the case.  */
export const LS_BAND_DEFAULT_PCT = 0.061;
export const LS_LAMBDA0_DEFAULT_EXP = -3;
export const LS_MAXITER_DEFAULT = 80;

/** The damping knob turns an EXPONENT, not the number itself.
 *
 *  `lambda0` is useful over ten decades and a linear control cannot serve
 *  that; the knob therefore carries log10(lambda0) and this function is the
 *  one place the power is taken.  The panel prints the resulting lambda0 so
 *  that what reaches the dict is on screen, never only in the code. */
export const lambda0Of = (exponent: number): number =>
  Math.pow(10, exponent);

/** The three knobs, as dict overrides.
 *
 *  Each writes the NUMBER of a declared scalar and keeps its unit word; the
 *  acceptance band declares `percent` in the dict and the override says so, so
 *  writing a fraction into that slot refuses instead of being off by a factor
 *  of a hundred.  `maxIter` and `lambda0` are bare SI (dimensionless counts),
 *  and declaring `unit: ""` holds them to that.
 *
 *  The band is ROUNDED before it is written: a slider stepping by 0.01 reaches
 *  0.060000000000000005, and a dict carrying that reads as a number somebody
 *  measured. */
export function lsOverrides(
  bandPct: number, lambda0Exp: number, maxIter: number,
): DictOverride[] {
  return [
    { file: LS_PROPS_FILE, key: "maxAAD",
      value: Number(bandPct.toFixed(4)), unit: "percent" },
    { file: LS_PROPS_FILE, key: "lambda0",
      value: lambda0Of(lambda0Exp), unit: "" },
    { file: LS_PROPS_FILE, key: "maxIter",
      value: Math.round(maxIter), unit: "" },
  ];
}

export type Read<T> = { ok: true; read: T } | { ok: false; why: string };

// ---- fit_history.csv --------------------------------------------------------

/** One LM iteration, exactly as the engine logged it. */
export interface FitIteration {
  iter: number;
  chi2: number;
  lambda: number;
  /** One entry per fitted parameter, in the header's order. */
  params: number[];
}

export interface FitHistory {
  /** The dict PATHS of the fitted parameters, from the CSV header. */
  paramPaths: string[];
  rows: FitIteration[];
}

const HISTORY_LEAD = ["iter", "chi2", "lambda"];

/** Read the engine's LM iteration log.
 *
 *  The first three columns are fixed and the rest are whatever parameters the
 *  case declared, named by their dict paths -- so the reader checks the three
 *  and takes the rest as given, rather than pinning a column count that would
 *  refuse a four-parameter fit for being a three-parameter one.
 *
 *  A row whose parameter count does not match the header is SKIPPED and
 *  counted, never padded: a short row is a truncated write, and inventing a
 *  zero for the missing column would put a parameter trajectory on screen that
 *  the engine never produced. */
export function readFitHistory(csv: string): Read<FitHistory> {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2)
    return { ok: false, why: "the fit history CSV carries no rows" };
  const header = lines[0]!.split(",").map((s) => s.trim());
  for (let i = 0; i < HISTORY_LEAD.length; ++i) {
    if (header[i] !== HISTORY_LEAD[i])
      return { ok: false, why: `this CSV is not a fitParameters fit history `
        + `(its header is '${header.join(",")}'; the first three columns must `
        + `be '${HISTORY_LEAD.join(",")}', which the operation writes)` };
  }
  const paramPaths = header.slice(3);
  if (paramPaths.length === 0)
    return { ok: false, why: "the fit history names no fitted parameter" };

  const rows: FitIteration[] = [];
  for (let r = 1; r < lines.length; ++r) {
    const c = lines[r]!.split(",");
    if (c.length !== header.length) continue;
    const iter = Number(c[0]), chi2 = Number(c[1]), lambda = Number(c[2]);
    const params = paramPaths.map((_, j) => Number(c[3 + j]));
    if (![iter, chi2, lambda, ...params].every(Number.isFinite)) continue;
    rows.push({ iter, chi2, lambda, params });
  }
  if (rows.length === 0)
    return { ok: false, why: "the fit history has a header and no usable row" };
  return { ok: true, read: { paramPaths, rows } };
}

// ---- parity.csv -------------------------------------------------------------

/** One FITTED point, with the engine's own model temperature beside it. */
export interface ParityRow {
  x1: number;
  P_Pa: number;
  T_exp: number;
  T_model: number;
  residual: number;
}

const PARITY_HEADER = "x_1,P_Pa,T_exp,T_model,residual";

/** Read the engine's parity table.
 *
 *  It covers the FITTED subset only -- the held-out points are not in it,
 *  because the operation publishes their aggregate deviation and not a
 *  per-point prediction.  That absence is drawn on the page rather than
 *  filled in: the four compositions missing from this table ARE the four the
 *  fitter never saw.
 *
 *  A row whose model temperature did not converge comes through as a NaN in
 *  the engine's own output; such a row is kept, with `T_model` NaN, so the
 *  page can say the bubble point failed there instead of silently shortening
 *  the table. */
export function readParity(csv: string): Read<ParityRow[]> {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2)
    return { ok: false, why: "the parity CSV carries no rows" };
  const header = lines[0]!.split(",").map((s) => s.trim()).join(",");
  if (header !== PARITY_HEADER)
    return { ok: false, why: `this CSV is not a fitParameters parity table `
      + `(its header is '${header}'; the tool needs '${PARITY_HEADER}', which `
      + `the operation writes)` };

  const rows: ParityRow[] = [];
  for (let r = 1; r < lines.length; ++r) {
    const c = lines[r]!.split(",");
    if (c.length !== 5) continue;
    const x1 = Number(c[0]), P_Pa = Number(c[1]), T_exp = Number(c[2]);
    if (![x1, P_Pa, T_exp].every(Number.isFinite)) continue;
    rows.push({
      x1, P_Pa, T_exp,
      T_model: Number(c[3]),
      residual: Number(c[4]),
    });
  }
  if (rows.length === 0)
    return { ok: false, why: "the parity table has a header and no usable row" };
  return { ok: true, read: rows };
}

// ---- what the run said ------------------------------------------------------

/** The `[evidence]` lines the partition announces, straight out of the run log.
 *
 *  They are the engine SAYING which dataset was frozen in which role, before
 *  it fitted anything -- the page shows them verbatim rather than describing
 *  them, on the same principle as the QP tool's console block. */
export function evidenceLines(log: string | null): string[] {
  if (!log) return [];
  return log.split("\n")
    .map((l) => l.replace(/\s+$/, ""))
    .filter((l) => /\[evidence\]|^\s{6}(FIT|HELD-OUT)\s|\[independence\]/
      .test(l));
}

// ---- what the engine DID on an iteration -----------------------------------

/** WHAT THE ENGINE DID ON THIS ITERATION, READ OFF ITS OWN DAMPING RATIO.
 *
 *  The engine takes the accept/reject decision and does not publish it as a
 *  word, so the decision is named from the one number it does publish and
 *  that the decision moves by a fixed factor: 0.7 on an accepted step, 2.5 on
 *  a rejected one, 10 when the damped normal matrix was singular (the three
 *  factors are cited in `LS_CITATIONS`).  Re-taking the decision from whether
 *  chi2 had fallen would be a second home for it, and it misreads the last
 *  accepted step, which moves chi2 below the six digits the CSV carries.
 *
 *  Anything else is reported as the ratio itself. */
export function dampingMove(prev: number, now: number): string {
  if (!(prev > 0) || !(now > 0)) return "the damping is not a positive number";
  const ratio = now / prev;
  const near = (target: number): boolean =>
    Math.abs(ratio / target - 1) < 0.02;
  if (near(0.7)) return "step accepted, damping multiplied by 0.7";
  if (near(2.5))
    return "step rejected, damping multiplied by 2.5; the parameters are those of the row above";
  if (near(10))
    return "damped normal matrix singular, damping multiplied by 10 and the step repeated";
  return `damping multiplied by ${ratio.toPrecision(3)}, none of the three factors of the engine`;
}

// ---- the dataset the case declares ------------------------------------------

/** One measured point of the case's dataset, with the stated expanded
 *  uncertainty of its bubble temperature. */
export interface DataRow { x1: number; T: number; U: number }

/** The measured points of the bundled case's dataset, with the stated
 *  `uncertainty { T_bubble { values ( ... ) } }` of each, in file order.
 *  Null when the file does not carry both lists with the same length: no
 *  uncertainty is then taken from anywhere else. */
export function readDataset(text: string): DataRow[] | null {
  const vals = /values\s*\(([^)]*)\)/.exec(text);
  const data = /\bdata\s*\(([^)]*)\)/.exec(text);
  if (!vals || !data) return null;
  const U = vals[1]!.trim().split(/\s+/).map(Number);
  const rows = data[1]!.split(/\r?\n/).map((l) => l.trim().split(/\s+/).map(Number))
    .filter((c) => c.length >= 2 && c.every(Number.isFinite));
  if (rows.length === 0 || rows.length !== U.length || !U.every(Number.isFinite))
    return null;
  return rows.map((c, i) => ({ x1: c[0]!, T: c[1]!, U: U[i]! }));
}

/** A scalar the operation's `options` declares (fdStep, lambda0, tolerance, maxIter). */
export function declaredOption(props: string, key: string): number | null {
  const m = new RegExp(`^\\s*${key}\\s+([0-9.eE+-]+);`, "m").exec(props);
  return m ? Number(m[1]) : null;
}

// ---- the arithmetic of the worked examples ----------------------------------

/** Student-style conversion of a stated expanded uncertainty (95 % level) to a
 *  standard uncertainty needs a coverage factor; the normal one is used. */
export const COVERAGE_95 = 1.96;

/** Sum over the points of (r/sigma)^2 with sigma = U / COVERAGE_95. */
export function weightedSum(residuals: readonly number[], U: readonly number[]): number {
  let s = 0;
  residuals.forEach((r, i) => { s += Math.pow(r * COVERAGE_95 / U[i]!, 2); });
  return s;
}

/** The standard error recovered from the published 95 % half-width and t. */
export const stdErrorOf = (ci95: number, t95: number): number => ci95 / t95;

/** How much wider the interval is than the normal-quantile one. */
export const widening = (t95: number): number => t95 / COVERAGE_95 - 1;

/** The engine's finite-difference step for a parameter value. */
export const fdStepOf = (value: number, fdStep: number): number =>
  fdStep * Math.max(Math.abs(value), 1);

/** The mean measured temperature of the held-out rows (1-based) of the dataset. */
export const meanHeldOutT = (rows: readonly DataRow[], held: readonly number[]): number =>
  held.reduce((s, k) => s + (rows[k - 1]?.T ?? NaN), 0) / held.length;

/** The acceptance band in kelvin, at the mean held-out temperature. */
export const bandInKelvin = (bandPct: number, meanT: number): number =>
  bandPct / 100 * meanT;

/** The relative variation of 1/T over the data: (Tmax - Tmin) / Tmean. */
export function inverseTSpread(T: readonly number[]): number {
  const mean = T.reduce((a, b) => a + b, 0) / T.length;
  return (Math.max(...T) - Math.min(...T)) / mean;
}
