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
  machineStagesChapterFacts -- what the chapter "Turbine and compressor, stage
  by stage" (tool id `machine-stages`; BACKLOG C1004, slice S2a) selects from
  the recorded table read by machineStagesFacts.ts.  NO PHYSICS.

  SELECTION.  `selectedRun` returns ONE recorded run for the knobs (machine,
  stage count, stage efficiency, intercooling).  The efficiency sweep exists at
  four stages without intercooling only; at any other position the base
  efficiency is the run.
  PAGE ARITHMETIC (marked `page`, one function each):
    workShares        stage W_shaft_kW over the chain total (the sum of the rows);
    coolingSaving     1 - W_intercooled / W_plain, two rows of the same count;
    geometricMeanBar  sqrt(P_in P_out), the pressure the optimum is read against.
  The hs line and the stations are rows of the table read as they are.
  S4 adds the steam turbine: `firstDrops` (the stage where the outlet turns wet and
  the two pressures around it), `steamWork` (the ideal work of a stage beside the
  mean of x T) and `steamProblem`, one function each.
  S2b adds `problemRows` (the quotients of the three worked problems, one function).
\*---------------------------------------------------------------------------*/

import {
  CONSTANTS, STAGE_COUNTS, chainWorkKW, etaSweepRun, intercoolingMinimum, intercoolingRows, recordedRun, type MachineKey, type RunRow, type Station,
} from "./machineStagesFacts.js";

export type Machine = "compressor" | "turbine" | "steamTurbine";
export const MACHINES: readonly Machine[] = ["compressor", "turbine", "steamTurbine"];
/** What each machine is called on the page. */
export const MACHINE_LABEL: Readonly<Record<Machine, string>> = { compressor: "compressor", turbine: "gas turbine", steamTurbine: "steam turbine" };
/** True where the fluid expands. */
export const expands = (m: Machine): boolean => m !== "compressor";
/** True for a run on steam. */
export const isSteam = (run: RunRow): boolean => run.fluid === "water";
export const COUNTS: readonly number[] = STAGE_COUNTS;
export const ETA_SWEEP: readonly number[] = CONSTANTS.eta_sweep;
export const BASE_ETA = CONSTANTS.eta_stage;
export const OVERALL_RATIO = CONSTANTS.overall_ratio;
export const SWEEP_COUNT = 4;

/** True where the efficiency sweep is recorded: four stages, no intercooling. */
export function etaIsFree(n: number, intercooled: boolean): boolean {
  return n === SWEEP_COUNT && !intercooled;
}

/** The recorded run for the knobs; null when no such run was recorded. */
export function selectedRun(machine: Machine, n: number, eta: number, intercooled: boolean): RunRow | null {
  const cooled = machine === "compressor" && intercooled;
  if (!cooled && etaIsFree(n, false) && Math.abs(eta - BASE_ETA) > 1e-9) return etaSweepRun(machine, eta);
  const key: MachineKey = machine !== "compressor" ? machine : cooled ? "compressorIntercooled" : "compressor";
  return recordedRun(key, n);
}

/** The case the run came from (for the origin mark). */
export function caseOf(machine: Machine, intercooled: boolean): string {
  return machine === "steamTurbine" ? "stages04_steam_turbine_chain" : machine === "turbine" ? "stages03_air_turbine_chain"
    : intercooled ? "stages02_air_compressor_intercooled" : "stages01_air_compressor_chain";
}

/** `page`: the share of each stage in the chain total, W_k / sum of the stage rows. */
export function workShares(run: RunRow): number[] {
  const total = chainWorkKW(run.stages);
  return run.stages.map((s) => s.W_shaft_kW / total);
}

/** `page`: the fraction of the plain chain's work that intercooling removes, at the same count. */
export function coolingSaving(n: number): number | null {
  const a = recordedRun("compressor", n), b = recordedRun("compressorIntercooled", n);
  if (!a || !b) return null;
  return 1 - b.chain.W_shaft_kW / a.chain.W_shaft_kW;
}

/** `page`: the geometric mean of the end pressures, in bar: sqrt(P_in P_out). */
export function geometricMeanBar(): number {
  return Math.sqrt(CONSTANTS.P_small_Pa * CONSTANTS.P_big_Pa) / 1e5;
}

/** The interstage pressure of least work of the recorded sweep, in bar (an engine reading). */
export function sweepOptimumBar(): number {
  return intercoolingMinimum().interstage_bar;
}

/** The stations of a run as they are: feed, between-stage points, discharge. */
export function stationsOf(run: RunRow): readonly Station[] {
  return run.stations;
}

/** Overall efficiency of the machine (null on an intercooled chain: it rejects heat the adiabatic reference does not). */
export function overallEta(run: RunRow): number | null {
  return run.overall ? run.overall.eta : null;
}
/** The sum of the stage isentropic works over the whole machine's own (the table's `overall.factor`). */
export function isentropicSumRatio(run: RunRow): number | null {
  return run.overall ? run.overall.factor : null;
}
/** The chain's isentropic total at an arbitrary run: the sum of the stage isentropic rows (kW). */
export function stageWorkRows(run: RunRow): { stage: number; W_shaft_kW: number; W_isen_kW: number; P_in: number; P_out: number }[] {
  return run.stages.map((s) => ({ stage: s.stage, W_shaft_kW: s.W_shaft_kW, W_isen_kW: s.W_isen_kW, P_in: s.P_in, P_out: s.P_out }));
}

/** `page`: Pa to bar, a unit conversion. */
export const barOf = (pa: number): number => pa / 1e5;

/** `page`: the work of the last stage over the work of the first, W_N / W_1 (both rows of one run). */
export function lastOverFirst(run: RunRow): number {
  return run.stages[run.stages.length - 1]!.W_shaft_kW / run.stages[0]!.W_shaft_kW;
}

/** Which statement of experiment 1 the rows support: 0 compressor lower and turbine higher than the stage,
 *  1 the opposite, 2 both lower, 3 both higher, 4 equal.  An ordering of two quotients of the table. */
export function stageVersusMachine(): number {
  const c = overallEta(recordedRun("compressor", SWEEP_COUNT)!)!, t = overallEta(recordedRun("turbine", SWEEP_COUNT)!)!;
  const lo = (x: number): boolean => x < BASE_ETA - 1e-9, hi = (x: number): boolean => x > BASE_ETA + 1e-9;
  if (lo(c) && hi(t)) return 0;
  if (hi(c) && lo(t)) return 1;
  if (lo(c) && lo(t)) return 2;
  if (hi(c) && hi(t)) return 3;
  return 4;
}

/** Experiment 2: 0 the compressor's overall efficiency falls with the count, 1 it rises, 2 it does not move
 *  (first against last recorded count). */
export function countTrend(): number {
  const first = overallEta(recordedRun("compressor", COUNTS[0]!)!)!, last = overallEta(recordedRun("compressor", COUNTS[COUNTS.length - 1]!)!)!;
  return last < first - 1e-9 ? 0 : last > first + 1e-9 ? 1 : 2;
}

/** Experiment 3: the last stage of the plain compressor chain against the first: 0 more work, 1 the same, 2 less. */
export function plainLastStage(): number {
  const q = lastOverFirst(recordedRun("compressor", SWEEP_COUNT)!);
  return q > 1 + 1e-6 ? 0 : q < 1 - 1e-6 ? 2 : 1;
}

/** Experiment 4: where the sweep's least work lies: 0 the low end, 1 the geometric mean (the grid point nearest to it),
 *  2 the high end. */
export function optimumPosition(): number {
  const rows = intercoolingMinimum(), g = geometricMeanBar();
  const opt = rows.interstage_bar;
  if (Math.abs(opt - g) < 1e-9) return 1;
  return opt < g ? 0 : 2;
}

// ---- the problems (slice S2b) ------------------------------------------------------------------

/** `page`: the rows the three worked problems read -- every number a row of the table or one named quotient of rows. */
export interface ProblemRows {
  /** P1: the interstage sweep of two cooled stages. */
  interstage: { geometricBar: number; optimumBar: number; optimumKW: number; lowBar: number; lowKW: number; highBar: number; highKW: number;
    lowOverOptimum: number; highOverOptimum: number; ratiosAtOptimum: number[]; stageWorksEqual: boolean };
  /** P2: the chain against the isentropic machine, four stages. */
  machine: { compressorChainKW: number; compressorWholeKW: number; compressorExcessKW: number; compressorEta: number;
    turbineChainKW: number; turbineWholeKW: number; turbineShortfallKW: number; turbineEta: number };
  /** P3: what the number of stages does. */
  count: { n1: number; n2: number; compressorEta1: number; compressorEta2: number; turbineEta1: number; turbineEta2: number;
    compressorStep: number; turbineStep: number };
}

/** `page`: the quotients of the problems' rows, in one function.  Magnitudes: a turbine's rows are negative. */
export function problemRows(): ProblemRows {
  const rows = intercoolingRows(), opt = intercoolingMinimum();
  const at = (bar: number) => rows.find((r) => r.interstage_bar === bar) ?? rows[0]!;
  const low = rows[0]!, high = rows[rows.length - 1]!, best = at(opt.interstage_bar);
  const cooled2 = recordedRun("compressorIntercooled", 2)!;
  const c4 = recordedRun("compressor", SWEEP_COUNT)!, t4 = recordedRun("turbine", SWEEP_COUNT)!;
  const first = COUNTS[0]!, last = COUNTS[COUNTS.length - 1]!;
  const c1 = overallEta(recordedRun("compressor", SWEEP_COUNT)!)!, c2 = overallEta(recordedRun("compressor", last)!)!;
  const t1 = overallEta(recordedRun("turbine", SWEEP_COUNT)!)!, t2 = overallEta(recordedRun("turbine", last)!)!;
  void first;
  return {
    interstage: {
      geometricBar: geometricMeanBar(), optimumBar: opt.interstage_bar, optimumKW: opt.W_shaft_kW,
      lowBar: low.interstage_bar, lowKW: low.W_shaft_kW, highBar: high.interstage_bar, highKW: high.W_shaft_kW,
      lowOverOptimum: low.W_shaft_kW / best.W_shaft_kW, highOverOptimum: high.W_shaft_kW / best.W_shaft_kW,
      ratiosAtOptimum: best.ratios,
      stageWorksEqual: Math.abs(cooled2.stages[0]!.W_shaft_kW - cooled2.stages[1]!.W_shaft_kW) < 1e-6 * Math.abs(cooled2.stages[0]!.W_shaft_kW),
    },
    machine: {
      compressorChainKW: chainWorkKW(c4.stages), compressorWholeKW: c4.whole.W_shaft_kW,
      compressorExcessKW: chainWorkKW(c4.stages) - c4.whole.W_shaft_kW, compressorEta: c1,
      turbineChainKW: -chainWorkKW(t4.stages), turbineWholeKW: -t4.whole.W_shaft_kW,
      turbineShortfallKW: -(t4.whole.W_shaft_kW - chainWorkKW(t4.stages)), turbineEta: t1,
    },
    count: {
      n1: SWEEP_COUNT, n2: last, compressorEta1: c1, compressorEta2: c2, turbineEta1: t1, turbineEta2: t2,
      compressorStep: c1 - c2, turbineStep: t2 - t1,
    },
  };
}

// ---- the steam turbine (slice S4) ----------------------------------------------------------------

/** An outlet is wet when the engine gives it a vapor fraction below one (a comparison, no property). */
export const isWet = (vf: number): boolean => vf < 1;

/** Where the first drops appear in a run: the stage whose inlet is dry and whose outlet is wet, with the last
 *  dry and the first wet pressure around the crossing (bar).  Null when the whole path stays dry. */
export function firstDrops(run: RunRow): { stage: number; dryBar: number; wetBar: number } | null {
  const i = run.stations.findIndex((s) => isWet(s.vf));
  if (i < 1) return null;
  return { stage: i, dryBar: barOf(run.stations[i - 1]!.P), wetBar: barOf(run.stations[i]!.P) };
}

/** `page`: the liquid fraction of a station, 1 - x, as a percentage. */
export const liquidPercent = (vf: number): number => 100 * (1 - vf);

/** The gas constant, J/(mol K) (exact since the 2019 revision of the SI; the engine's Constants.H carries the same). */
const R_GAS = 8.314462618;

export interface SteamWorkRow { stage: number; workKW: number; idealKW: number; xIn: number; xOut: number; meanXT: number; perMolK: number }
/** `page`: each steam stage's work and ideal work beside the mean of x T over its two ends (K), and the ideal work
 *  per mole over that mean (J/(mol K)), to be read against R ln r (`steamLimit`).  An estimate, never a state. */
export function steamWork(run: RunRow): SteamWorkRow[] {
  const mol = run.flow_kg_per_s / run.molar_mass_kg_per_mol;
  return run.stages.map((s, i) => {
    const a = run.stations[i]!, b = run.stations[i + 1]!, meanXT = (a.vf * a.T + b.vf * b.T) / 2;
    return { stage: s.stage, workKW: -s.W_shaft_kW, idealKW: s.W_isen_kW, xIn: a.vf, xOut: b.vf, meanXT, perMolK: 1000 * s.W_isen_kW / mol / meanXT };
  });
}
/** `page`: R ln r of one stage of the run, J/(mol K). */
export const steamLimit = (run: RunRow): number => R_GAS * Math.log(run.stages[0]!.ratio);

/** Experiment 5: the index (0-based) of the stage of the four-stage steam turbine where the first drops appear;
 *  the option after the last stage stands for a machine that stays dry. */
export function firstDropsAnswer(): number {
  const run = recordedRun("steamTurbine", SWEEP_COUNT)!, f = firstDrops(run);
  return f ? f.stage - 1 : run.stages.length;
}
/** Experiment 6: how the stage works of the steam turbine run along the machine: 0 falling, 1 all the same, 2 rising, 3 neither. */
export function steamWorkOrder(): number {
  const w = steamWork(recordedRun("steamTurbine", SWEEP_COUNT)!).map((r) => r.workKW), d = w.slice(1).map((x, i) => x / w[i]! - 1);
  if (d.every((x) => Math.abs(x) < 1e-6)) return 1;
  return d.every((x) => x < 0) ? 0 : d.every((x) => x > 0) ? 2 : 3;
}

/** The power the fourth problem asks for, MW: a figure of the problem. */
export const PROBLEM_POWER_MW = 50;
/** `page`: the numbers of the fourth problem: the reheat factor from the four works, the overall efficiency by its two
 *  routes, and the steam and the water of a machine of `PROBLEM_POWER_MW`. */
export function steamProblem(): { works: number[]; ideals: number[]; sumIdeal: number; sumWork: number; wholeKW: number; reheat: number;
  etaByFactor: number; etaByWork: number; kJPerKg: number; steamKgS: number; liquidPct: number; waterKgS: number } {
  const run = recordedRun("steamTurbine", SWEEP_COUNT)!, rows = steamWork(run);
  const sumWork = -chainWorkKW(run.stages), works = rows.map((r) => r.workKW), ideals = works.map((w) => w / BASE_ETA);
  const sumIdeal = ideals.reduce((a, b) => a + b, 0), wholeKW = -run.whole.W_shaft_kW, reheat = sumIdeal / wholeKW;
  const kJPerKg = sumWork / run.flow_kg_per_s, steamKgS = 1000 * PROBLEM_POWER_MW / kJPerKg;
  const liquidPct = liquidPercent(run.stations[run.stations.length - 1]!.vf);
  return { works, ideals, sumIdeal, sumWork, wholeKW, reheat, etaByFactor: BASE_ETA * reheat, etaByWork: sumWork / wholeKW,
    kJPerKg, steamKgS, liquidPct, waterKgS: steamKgS * liquidPct / 100 };
}
