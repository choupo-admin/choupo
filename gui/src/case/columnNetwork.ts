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
  columnNetwork -- the recorded engine runs behind the "A network of columns"
  EduTool, and the page's arithmetic over them.

  ZERO PHYSICS IN TYPESCRIPT.  Every column result (purities, duties, reflux,
  the recycle's converged rate, the shortcut's N_min and R_min) is a number the
  engine printed, read from `columnNetworkRecorded.json`, which
  `bin/curate/c560_column_network_table.py` writes by running `choupoSolve` on
  scratch copies of two shipped cases, one dict scalar moved at a time.

  What this module does is ARITHMETIC the page owns, and says so:

    * the lever rule of the high-pressure column's balance,
          D2 = B2 (xB2 - x1) / (x1 - x2)
      (acetone balance D1 x1 = D2 x2 + B2 xB2 with D1 = D2 + B2);
    * sums of the two reboiler duties of column24;
    * the relative change between two recorded duties;
    * the filtering of recorded points into "converged" and "did not".

  tests/columnNetwork.test.ts holds every number the page prints to this
  record and the lever rule to a hand calculation written in that file.
\*---------------------------------------------------------------------------*/

import recorded from "./columnNetworkRecorded.json";

// ---- the record's shape ---------------------------------------------------------------

export interface TearIteration { it: number; dTear: number; F_kmolh: number }

export interface StreamRecord {
  F_kmolh: number;
  T_K: number;
  composition: Record<string, number>;
}

/** A recorded column23 run: converged fields, or `failed` with the engine's text. */
export interface C23Row {
  tag: string;
  solventSeed_kmolh: number;
  R1: number;
  feedStage: number;
  solventStage: number;
  R2?: number; N2?: number; feedStage2?: number;
  failed?: string;
  converged?: boolean;
  wegstein?: number | null;
  solvent_kmolh?: number;
  xD_ethanol?: number;
  xD_glycol?: number;
  water_in_recycle?: number;
  glycol_in_waterProduct?: number;
  Qreb_extractive_kW?: number;
  Qreb_extractive_envelope_kW?: number;
  Qreb_recovery_kW?: number;
  Qcool_solvent_kW?: number;
  T_bottom_extractive_K?: number;
}

export interface C23Base extends C23Row {
  tearHistory: TearIteration[];
  streams: Record<string, StreamRecord>;
  commit: string;
}

export interface ShortcutRow {
  refluxFactor: number;
  failed?: string;
  N_min?: number; R_min?: number; R?: number; N_theoretical?: number;
  feed_stage?: number; alpha_LK_HK?: number;
}

export interface C24Row {
  tag: string;
  P_bar: number;
  D1_kmolh: number;
  D2_kmolh: number;
  mode: string;
  balancePass?: number;
  failed?: string;
  converged?: boolean;
  wegstein?: number | null;
  x1?: number; x2?: number; xB2?: number; B2_kmolh?: number;
  x_methanol_product?: number; x_acetone_product?: number;
  Qreb_lp_kW?: number; Qreb_hp_kW?: number;
  T_bottom_hp_K?: number; T_top_hp_K?: number;
}

export interface C24Base extends C24Row {
  tearHistory: TearIteration[];
  streams: Record<string, StreamRecord>;
  commit: string;
}

export interface NetworkRecord {
  about: string;
  column23: {
    base: C23Base;
    solvent: C23Row[];
    reflux: C23Row[];
    feedStage: C23Row[];
    solventStage: C23Row[];
    shortcut: {
      lightKey: string; heavyKey: string; recoveryLK: number; recoveryHK: number;
      feed_kmolh: Record<string, number>; feed_T_K: number; rows: ShortcutRow[];
    };
    recovery: C23Row[];
  };
  column24: {
    base: C24Base;
    pressure: C24Row[];
    specification: { B2_kmolh: number; xB2: number; x1: number };
  };
}

export const RECORD = recorded as unknown as NetworkRecord;

// ---- the two cases ---------------------------------------------------------------------

export type CaseId = "column23" | "column24";

export const CASES: Record<CaseId, { label: string; folder: string }> = {
  column23: {
    label: "ethanol / water with a glycol solvent (extractive column, recovery column, solvent recycle)",
    folder: "tutorials/steady/distillation/column23_extractive_ethanol_water_glycol",
  },
  column24: {
    label: "acetone / methanol by pressure swing (two columns, one recycle)",
    folder: "tutorials/steady/distillation/column24_pressure_swing_acetone_methanol",
  },
};

// ---- filtering ---------------------------------------------------------------------------

/** A row that ran to a converged answer (the others carry `failed`). */
export const didConverge = <T extends { failed?: string; converged?: boolean }>(r: T): boolean =>
  r.failed === undefined && r.converged === true;

export const converged = <T extends { failed?: string; converged?: boolean }>(rows: readonly T[]): T[] =>
  rows.filter(didConverge);

export const failedRows = <T extends { failed?: string; converged?: boolean }>(rows: readonly T[]): T[] =>
  rows.filter((r) => !didConverge(r));

// ---- arithmetic the page owns --------------------------------------------------------------

/** The lever rule of the network balance of column24's high-pressure column:
 *  D2 = B2 (xB2 - x1) / (x1 - x2).  NaN when the two distillates coincide. */
export function leverRecycle(b2: number, xB2: number, x1: number, x2: number): number {
  const arm = x1 - x2;
  return arm === 0 ? Number.NaN : (b2 * (xB2 - x1)) / arm;
}

/** The recycle the network balance asks for at a recorded row's printed
 *  high-pressure distillate x2, with the bottoms (flow, purity) and the
 *  low-pressure distillate x1 held at the shipped run's values (the recorded
 *  specification).  At the shipped pressure it returns the declared recycle. */
export function leverOfRow(r: C24Row): number {
  const s = RECORD.column24.specification;
  return leverRecycle(s.B2_kmolh, s.xB2, s.x1, r.x2!);
}

/** Both reboilers of column24, kW. */
export const totalReboiler24 = (r: C24Row): number => r.Qreb_lp_kW! + r.Qreb_hp_kW!;

/** Relative change from `a` to `b`, in percent (negative: b is smaller). */
export const percentChange = (a: number, b: number): number => ((b - a) / a) * 100;

// ---- column23 readers ----------------------------------------------------------------------

/** Sweep rows ordered by the knob they vary, converged ones only. */
export const solventRows = (): C23Row[] =>
  converged(RECORD.column23.solvent).sort((a, b) => a.solventSeed_kmolh - b.solventSeed_kmolh);
export const refluxRows = (): C23Row[] =>
  converged(RECORD.column23.reflux).sort((a, b) => a.R1 - b.R1);
export const feedStageRows = (): C23Row[] =>
  converged(RECORD.column23.feedStage).sort((a, b) => a.feedStage - b.feedStage);
export const solventStageRows = (): C23Row[] =>
  converged(RECORD.column23.solventStage).sort((a, b) => a.solventStage - b.solventStage);

/** The converged circulating solvent minus the seed's glycol flow: one constant
 *  (the make-up and the seed's own water) whatever the seed, because the
 *  iteration leaves the tear's flow where the seed put it. */
export function seedGap(r: C23Row): number {
  return r.solvent_kmolh! - r.solventSeed_kmolh;
}

/** The recovery-column rows: the shipped one is R2 = 2, N2 = 20, feed 10. */
export const recoveryRows = (): C23Row[] => RECORD.column23.recovery;
export const shippedRecovery = (): C23Row =>
  RECORD.column23.recovery.find((r) => r.R2 === 2 && r.N2 === 20 && r.feedStage2 === 10)!;

/** The recovery rows that ran, cheapest reboiler first. */
export const recoveryByDuty = (): C23Row[] =>
  converged(RECORD.column23.recovery).sort((a, b) => a.Qreb_recovery_kW! - b.Qreb_recovery_kW!);

/** The engine's shortcut at a reflux factor (rows that ran). */
export const shortcutRows = (): ShortcutRow[] =>
  RECORD.column23.shortcut.rows.filter((r) => r.failed === undefined);
export const shortcutAt = (factor: number): ShortcutRow | undefined =>
  shortcutRows().find((r) => r.refluxFactor === factor);

/** The shipped recovery reflux as a multiple of the shortcut's R_min. */
export function shippedRefluxOverRmin(): number {
  const s = shortcutRows()[0]!;
  return shippedRecovery().R2! / s.R_min!;
}

// ---- column24 readers ----------------------------------------------------------------------

export const pressures = (): number[] =>
  [...new Set(RECORD.column24.pressure.map((r) => r.P_bar))].sort((a, b) => a - b);

/** One pressure's two recorded states: the shipped recycle kept, and the
 *  network balance's recycle (the last converged balance pass). */
export interface PressurePair { P_bar: number; shipped: C24Row | null; balance: C24Row | null;
  balanceFailed: boolean }

export function pressurePair(P: number): PressurePair {
  const rows = RECORD.column24.pressure.filter((r) => r.P_bar === P);
  const shipped = rows.find((r) => r.mode === "shipped" && didConverge(r)) ?? null;
  const bal = rows.filter((r) => r.mode === "balance").sort((a, b) => b.balancePass! - a.balancePass!);
  const balance = bal.find(didConverge) ?? null;
  return { P_bar: P, shipped, balance, balanceFailed: bal.length > 0 && balance === null };
}

export const pressurePairs = (): PressurePair[] => pressures().map(pressurePair);

/** The row of the shipped design (10.1325 bar, shipped recycle): the base run's twin. */
export const shippedRow24 = (): C24Row =>
  RECORD.column24.pressure.find((r) => r.P_bar === 10.1325 && r.mode === "shipped")!;

/** The row run with a recycle below the balance's, at the shipped pressure. */
export const belowBalanceRow = (): C24Row | undefined =>
  RECORD.column24.pressure.find((r) => r.mode === "below the balance");

// ---- tear history ----------------------------------------------------------------------------

/** True when every iteration printed the same tear flow (to 1e-6 relative):
 *  the iteration moved composition and temperature, not the flow. */
export function tearFlowConstant(h: readonly TearIteration[]): boolean {
  if (h.length === 0) return false;
  const f0 = h[0]!.F_kmolh;
  return h.every((x) => Math.abs(x.F_kmolh - f0) <= 1e-6 * Math.abs(f0));
}

// ---- sequences of simple columns (the page's arithmetic) ----------------------------------------

/** Number of sequences of N - 1 simple columns making N products by sharp
 *  splits, by the recursion S_1 = 1, S_N = sum_{j=1}^{N-1} S_j S_{N-j}
 *  (the first column cuts the ordered list after its j-th product). */
export function sequenceCount(n: number): number {
  if (!Number.isInteger(n) || n < 1) return Number.NaN;
  const s: number[] = [0, 1];
  for (let m = 2; m <= n; ++m) {
    let t = 0;
    for (let j = 1; j < m; ++j) t += s[j]! * s[m - j]!;
    s.push(t);
  }
  return s[n]!;
}

/** The closed form of the same count, [2(N-1)]! / (N! (N-1)!). */
export function sequenceCountClosed(n: number): number {
  const fact = (k: number): number => (k <= 1 ? 1 : k * fact(k - 1));
  return fact(2 * (n - 1)) / (fact(n) * fact(n - 1));
}

/** Every sequence for the ordered products given, each as its list of splits
 *  ("A/BC": A overhead, BC as bottoms), the first column first. */
export function sequencesOf(products: readonly string[]): string[][] {
  if (products.length <= 1) return [[]];
  const out: string[][] = [];
  for (let j = 1; j < products.length; ++j) {
    const top = products.slice(0, j), bot = products.slice(j);
    for (const a of sequencesOf(top)) for (const b of sequencesOf(bot))
      out.push([`${top.join("")}/${bot.join("")}`, ...a, ...b]);
  }
  return out;
}

/** Direct: every split takes one product overhead.  Indirect: every split
 *  leaves one product as bottoms.  Otherwise mixed. */
export function sequenceName(splits: readonly string[]): "direct" | "indirect" | "mixed" {
  const sides = splits.map((s) => s.split("/"));
  if (sides.every((s) => s[0]!.length === 1)) return "direct";
  if (sides.every((s) => s[1]!.length === 1)) return "indirect";
  return "mixed";
}

// ---- the two measures of a column ------------------------------------------------------------------

/** Top vapour of a column with a total condenser under constant molar
 *  overflow, V = (R + 1) D, kmol/h. */
export const topVapour = (R: number, D_kmolh: number): number => (R + 1) * D_kmolh;

/** A duty per unit of vapour, kJ/mol: Q [kW] x 3600 s/h / (V [kmol/h] x 1000 mol/kmol). */
export const dutyPerVapour = (Q_kW: number, V_kmolh: number): number => (Q_kW * 3.6) / V_kmolh;
