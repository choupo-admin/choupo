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
  optimizersMinlpFacts -- what the group "Integer decisions (MINLP)" of the
  chapter `optimizers` (BACKLOG C1001, design docs/design/c1001-minlp-section.md)
  reads from the engine, and the arithmetic the page does on it.

  ONE SOURCE.  optimizersMinlpTable.json, written by
  bin/curate/c1001_minlp_runs.py: golden rows of optim06, optim07, optim13,
  optim14, optim15 and optim17, what their dictionaries declare, the number of
  ordinary columns of optim14 by the engine's admissibility rule, the recorded
  runs of copies (the whole run of optim14, the paper's design in its
  model, optim17 by both searches, a stage count of 12.5) and two sentences
  read from the source.  NO PHYSICS HERE:
  every sum, ratio, product and difference below is the PAGE's arithmetic on
  those rows (origin: page) and each lives in one function; the paper's
  numbers are origin `reference` and are declared once, in MT1_PAPER.
\*---------------------------------------------------------------------------*/

import table from "./optimizersMinlpTable.json";
import { neighbourCounts } from "./optimizersMath.js";

export const MINLP_TABLE = table;
export const MINLP_GENERATOR = "bin/curate/c1001_minlp_runs.py";
/** The engine build whose native runs the generator recorded (the recorded runs of the table). */
export const MINLP_RECORD_COMMIT = "44da41da75";
export const MINLP_CASE_DIR = "tutorials/steady/optimisation/";

/** Problem MT1 as its paper prints it: Viswanathan and Grossmann, Ind. Eng. Chem. Res. 32 (1993) 2942-2949,
 *  Tables XV and XVI (origin: reference).  The objective is the paper's form, reflux ratio plus trays. */
export const MT1_PAPER = {
  objective: 30.646, stages: 30, feedsFromBottom: [12, 19], reflux: 1.646, distillate_kmol_h: 34.97,
} as const;

const SECONDS_PER_HOUR = 3600;
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

/** H1, H3 and the golden rows of optim14 that steps 18 and 24 both read.  `objectiveEngine` is the page's
 *  sum of two golden rows (the engine counts the reboiler as a stage); the paper's form is one less. */
export function mt1Facts(): {
  nStages: number; R: number; feedStageTop: number; feedFromBottom: number;
  objectiveEngine: number; objectivePaperForm: number; paperObjectiveEngineForm: number;
  ratioToPaper: number; percentBelowPaper: number; stagesBelowPaper: number;
  feedsFromBottom: number[]; feedsFromTop: number[]; refluxMax: number;
  relaxed: { objective: number; nActive: number; R: number; largestFractionalShare: number; columnSolves: number };
  relaxedPaperForm: number; relaxedBelowBest: number;
  paperDesign: { stages: number; R: number; D_kmol_h: number; objectiveEngine: number; objectivePaperForm: number; refluxBelowPaper: number };
} {
  const g = table.golden.optim14;
  const objectiveEngine = g.R + g.nStages;
  const objectivePaperForm = objectiveEngine - 1;
  const ratioToPaper = objectivePaperForm / MT1_PAPER.objective;
  const best = table.mt1Neighbourhood.best, head = table.mt1Head, p = table.mt1PaperDesign;
  return {
    nStages: g.nStages, R: g.R, feedStageTop: g.feedStage, feedFromBottom: g.nStages - g.feedStage + 1,
    objectiveEngine, objectivePaperForm, paperObjectiveEngineForm: MT1_PAPER.objective + 1,
    ratioToPaper, percentBelowPaper: 100 * (1 - ratioToPaper), stagesBelowPaper: MT1_PAPER.stages - g.nStages,
    feedsFromBottom: best.feedsFromBottom, feedsFromTop: best.feedsFromBottom.map((b) => g.nStages - b + 1),
    refluxMax: head.variables[0]!.upper,
    //  The relaxed objective is R + nActive, so the relaxed reflux ratio is their difference.
    relaxed: { ...head.relaxed, R: head.relaxed.objective - head.relaxed.nActive },
    relaxedPaperForm: head.relaxed.objective - 1, relaxedBelowBest: objectiveEngine - head.relaxed.objective,
    paperDesign: { stages: p.stages, R: p.R, D_kmol_h: p.D_kmol_h, objectiveEngine: p.R + p.stages, objectivePaperForm: p.R + p.stages - 1,
      refluxBelowPaper: MT1_PAPER.reflux - p.R },
  };
}

/** H2: the split forced by the two purities, D = F (z - x_B)/(x_D - x_B), on any feeds and limits. */
export function splitByBalance(feeds: readonly { F: number; z: number }[], xD: number, xB: number): {
  F: number; lightFed: number; z: number; D: number; B: number;
} {
  const F = sum(feeds.map((f) => f.F));
  const lightFed = sum(feeds.map((f) => f.F * f.z));
  const z = lightFed / F;
  const D = F * (z - xB) / (xD - xB);
  return { F, lightFed, z, D, B: F - D };
}

/** H2 on optim14: the case's two feeds and two purity limits against the golden D and B (kmol/h). */
export function mt1Split(): {
  feeds: { name: string; F: number; z: number }[]; xD: number; xB: number;
  byBalance: ReturnType<typeof splitByBalance>; goldenD: number; goldenB: number; goldenSum: number;
} {
  const d = table.declared.optim14;
  const feeds = Object.entries(d.feedFlows_kmol_h).map(([name, flows]) => {
    const F = sum(Object.values(flows));
    return { name, F, z: flows.benzene / F };
  });
  const g = table.golden.optim14;
  const goldenD = g.D * SECONDS_PER_HOUR, goldenB = g.B * SECONDS_PER_HOUR;
  return { feeds, xD: d.purity.distillate, xB: d.purity.bottoms,
    byBalance: splitByBalance(feeds, d.purity.distillate, d.purity.bottoms), goldenD, goldenB, goldenSum: goldenD + goldenB };
}

/** H4: the posed integer space of optim14 and the relaxation's variable count, from the case's lists.
 *  `columns` is the generator's enumeration by the engine's rule; `byFormula` is the closed sum of squares. */
export function mt1Counts(): {
  nSuperstructure: number; refluxCandidates: number; feedCandidates: number[]; declaredVariables: number;
  relaxationVariables: number; columns: number; byFormula: number; stageCountMin: number; stageCountMax: number;
} {
  const d = table.declared.optim14;
  const feedCandidates = Object.values(d.feedCandidates).map((c) => c.length);
  const m = table.space.stageCountMax - 2;
  return {
    nSuperstructure: d.nSuperstructure, refluxCandidates: d.refluxCandidates.length, feedCandidates,
    declaredVariables: d.declaredVariables.length,
    relaxationVariables: d.declaredVariables.length + d.refluxCandidates.length + sum(feedCandidates),
    columns: table.space.columns, byFormula: m * (m + 1) * (2 * m + 1) / 6,
    stageCountMin: table.space.stageCountMin, stageCountMax: table.space.stageCountMax,
  };
}

/** H5: the neighbourhood the engine builds around a relaxed count (its rule, cited as `relaxCounts` in the chapter's CITATIONS):
 *  the stage counts, three positions for each moving feed, two starts for each tuple. */
export function neighbourhood(nStar: number, movingFeeds: number): {
  counts: number[]; tuples: number; optimisations: number; lowest: number; highest: number;
} {
  const counts = neighbourCounts(nStar);
  const tuples = counts.length * 3 ** movingFeeds;
  return { counts, tuples, optimisations: 2 * tuples, lowest: counts[0]!, highest: counts[counts.length - 1]! };
}

/** One stage count of the recorded neighbourhood of optim14: how many feed positions ran, how many were feasible,
 *  the least reflux ratio among the feasible ones, how many were skipped. */
export interface Mt1Count { stages: number; columns: number; feasible: number; skipped: number; solves: number; leastR: number | null }
/** H5 on optim14: the neighbourhood the rule builds around the recorded relaxed count, and what the run did with it. */
export function mt1Visited(): ReturnType<typeof neighbourhood> & {
  rows: Mt1Count[]; ran: number; feasible: number; skipped: number; optimisationsRun: number; percentOfSpace: number; timesTheNeighbourhood: number;
  feasibleCounts: number[]; infeasibleCounts: number[]; skippedCounts: number[]; columnSolves: number; infeasibleSolves: number; countsAboveToPaper: number;
} {
  const c = mt1Counts(), nb = neighbourhood(table.mt1Head.relaxed.nActive, c.feedCandidates.length);
  const rows = table.mt1Neighbourhood.counts as Mt1Count[];
  const ran = sum(rows.map((r) => r.columns));
  const infeasible = rows.filter((r) => r.columns > 0 && r.feasible === 0);
  return { ...nb, rows, ran, feasible: sum(rows.map((r) => r.feasible)), skipped: sum(rows.map((r) => r.skipped)), optimisationsRun: 2 * ran,
    percentOfSpace: 100 * ran / c.columns, timesTheNeighbourhood: c.columns / ran,
    feasibleCounts: rows.filter((r) => r.feasible > 0).map((r) => r.stages), infeasibleCounts: infeasible.map((r) => r.stages),
    skippedCounts: rows.filter((r) => r.skipped > 0).map((r) => r.stages),
    columnSolves: table.mt1Neighbourhood.columnSolves, infeasibleSolves: sum(infeasible.map((r) => r.solves)),
    countsAboveToPaper: MT1_PAPER.stages - nb.highest };
}

/** optim17 by the engine's two integer searches (recorded runs), and the block of combinations around the answer. */
export interface SearchRow { stages: number; feed: number; status: string; objective: number | null }
export function integerSearchFacts(): {
  near: typeof table.integerSearch.neighbourhood; all: typeof table.integerSearch.exhaustive;
  stages: { min: number; max: number }; feeds: { min: number; max: number }; purity: number; weightVstrip: number;
  combinations: number; feedOutside: number; sameDesign: boolean; around: SearchRow[]; secondBest: SearchRow; stagesValues: number; feedValues: number;
} {
  const s = table.integerSearch, d = table.declared.optim17, v = d.variables;
  const around = s.exhaustive.around as SearchRow[];
  const others = around.filter((q) => q.objective !== null && !(q.stages === s.exhaustive.best.stages && q.feed === s.exhaustive.best.feed));
  return {
    near: s.neighbourhood, all: s.exhaustive, stages: v.nStages, feeds: v.feedStage, purity: d.purity, weightVstrip: d.weights.V_strip,
    combinations: s.neighbourhood.combinations, //  The feed must enter above the last stage: the combinations of the box with the feed on stage N or below are no column.
    feedOutside: sum(Array.from({ length: v.nStages.max - v.nStages.min + 1 }, (_, i) => Math.max(0, v.feedStage.max - (v.nStages.min + i) + 1))),
    sameDesign: s.neighbourhood.best.stages === s.exhaustive.best.stages && s.neighbourhood.best.feed === s.exhaustive.best.feed,
    around, secondBest: others.reduce((a, b) => (b.objective! < a.objective! ? b : a)),
    stagesValues: v.nStages.max - v.nStages.min + 1, feedValues: v.feedStage.max - v.feedStage.min + 1,
  };
}
/** H6: the enumeration (optim06) against one MADS run (optim07) on the same one-integer problem. */
export function enumerationAgainstMads(): { vEnumeration: number; vMads: number; ratio: number; percentAbove: number; sameStages: boolean } {
  const a = table.golden.optim06, b = table.golden.optim07;
  const ratio = b.V_strip / a.V_strip;
  return { vEnumeration: a.V_strip, vMads: b.V_strip, ratio, percentAbove: 100 * (ratio - 1), sameStages: a.nStages === b.nStages };
}

/** H7: p integer variables of `values` values each: the exhaustive product and the lattice neighbours of radius 1. */
export function integerCosts(p: number, values: number): { product: number; neighbours: number } {
  return { product: values ** p, neighbours: 3 ** p - 1 };
}
/** The number of values of optim06's integer box, from its outerDict. */
export function optim06BoxValues(): number {
  const d = table.declared.optim06;
  return d.nStagesMax - d.nStagesMin + 1;
}

/** H8: the relaxation's start on optim14: uniform reflux shares give the mean of N - k + 1 over the candidates;
 *  the objective adds the reflux ratio the run lists as its start. */
export function mt1Start(): { activeStages: number; refluxStart: number; objective: number } {
  const d = table.declared.optim14;
  const activeStages = sum(d.refluxCandidates.map((k) => d.nSuperstructure - k + 1)) / d.refluxCandidates.length;
  const refluxStart = table.mt1Head.variables[0]!.start;
  return { activeStages, refluxStart, objective: activeStages + refluxStart };
}

/** Step 21: the textbook count of one equilibrium stage (c liquid fractions, c vapour fractions, temperature and
 *  two flows against c material balances, c equilibrium relations, two summations and one enthalpy balance),
 *  for optim06's mixture.  Page arithmetic; the engine's own stage block is not read here. */
export function stageBlock(nStages: number): { components: number; perStage: number; unknowns: number } {
  const components = Object.keys(table.declared.optim06.feedFlows_kmol_h.feed).length;
  const perStage = 2 * components + 3;
  return { components, perStage, unknowns: perStage * nStages };
}

/** The recorded run of step 21: a stage count written with a fraction, and what the result carries. */
export function halfTray(): { written: number; nStages: number; feedStage: number; exitCode: number; linesNamingTheCount: number; wholePart: boolean } {
  const h = table.halfTray;
  return { written: h.written, nStages: h.nStages, feedStage: h.feedStage, exitCode: h.exitCode,
    linesNamingTheCount: h.linesNamingTheCount, wholePart: h.nStages === Math.trunc(h.written) };
}

/** Problem P2: a new two-feed column, the page's inputs (declared), solved by the balance of H2. */
export const P2_INPUT = { feeds: [{ F: 60, z: 0.20 }, { F: 40, z: 0.50 }], xD: 0.995, xB: 0.005 } as const;
export function problemSplit(): ReturnType<typeof splitByBalance> {
  return splitByBalance(P2_INPUT.feeds, P2_INPUT.xD, P2_INPUT.xB);
}

// ---- the figures of the chapter `minlp` (BACKLOG C1059, sections 7 to 9 of its design) --------------------

/** optim17: every pair of the box as the exhaustive run left it.  `outside` marks the pairs whose feed stage is the
 *  last stage or past it (the test `feedOutside` counts by): such a pair is no column. */
export interface MapCell { stages: number; feed: number; status: string; objective: number | null; outside: boolean }
export function integerMap(): { stages: number[]; feeds: number[]; cells: MapCell[] } {
  const m = table.integerSearch.exhaustive.map;
  return { stages: m.stages, feeds: m.feeds,
    cells: m.stages.flatMap((stages, i) => m.feeds.map((feed, j) => ({ stages, feed, status: m.status[i]![j]!, objective: m.objective[i]![j]!, outside: feed >= stages }))) };
}
/** The map by status; the pairs with no state split into those that are no column and the columns that gave none. */
export function mapCounts(): { pairs: number; solved: number; infeasible: number; noState: number; noColumn: number; columnNoState: number; bestObjective: number } {
  const c = integerMap().cells, n = (f: (q: MapCell) => boolean): number => c.filter(f).length;
  return { pairs: c.length, solved: n((q) => q.status === "solved"), infeasible: n((q) => q.status === "infeasible"), noState: n((q) => q.status === "failed"),
    noColumn: n((q) => q.outside), columnNoState: n((q) => q.status === "failed" && !q.outside),
    bestObjective: Math.min(...c.filter((q) => q.status === "solved").map((q) => q.objective!)) };
}

/** optim17: the walk as its log prints it.  `block` counts the headings of one start, 0 being the start's own pair. */
export interface WalkRow { stages: number; feed: number; status: string; objective: number | null; start: number; block: number; move: string; bestSoFar: boolean }
export function walkRows(start?: number): WalkRow[] {
  const rows = table.integerSearch.neighbourhood.rows as WalkRow[];
  return start === undefined ? rows : rows.filter((r) => r.start === start);
}
/** One start of the walk: its pairs, the headings of the log it fills, its own pair and the best objective among its rows. */
export function walkStart(start: number): { start: number; pairs: number; blocks: number; from: WalkRow; best: WalkRow; marked: WalkRow[] } {
  const rows = walkRows(start), solved = rows.filter((r) => r.status === "solved");
  return { start, pairs: rows.length, blocks: Math.max(...rows.map((r) => r.block)), from: rows[0]!,
    best: solved.reduce((a, b) => (b.objective! < a.objective! ? b : a)), marked: rows.filter((r) => r.bestSoFar) };
}

/** MT1: the feed placements the posed problem holds at each stage count N: each feed on one of the stages 2 to N - 1
 *  (the last stage, the reboiler, is on no feed's list). */
export function mt1Placements(): { stages: number; columns: number }[] {
  const { stageCountMin: lo, stageCountMax: hi } = table.space, feeds = mt1Counts().feedCandidates.length;
  return Array.from({ length: hi - lo + 1 }, (_, i) => ({ stages: lo + i, columns: (lo + i - 2) ** feeds }));
}

/** MT1: a column of the superstructure as shares over its candidate stages (stage 1 at the top).  `wet` is the share of the reflux
 *  returned on a stage or above it, stage by stage: their sum is the count of active stages, sum of r_k (N_s - k + 1). */
export interface ShareColumn { id: "start" | "relaxed" | "ordinary"; reflux: Map<number, number>; feeds: { name: string; shares: Map<number, number> }[]; wet: number[]; nActive: number }
export function mt1ShareColumns(): ShareColumn[] {
  const d = table.declared.optim14, Ns = d.nSuperstructure, s = table.mt1Head.relaxedShares, best = table.mt1Neighbourhood.best;
  const names = Object.keys(d.feedCandidates) as (keyof typeof d.feedCandidates)[];
  const even = (stages: readonly number[]): Map<number, number> => new Map(stages.map((k) => [k, 1 / stages.length]));
  const read = (g: { first: number; share: number[] }): Map<number, number> => new Map(g.share.map((v, i) => [g.first + i, v]));
  const column = (id: ShareColumn["id"], reflux: Map<number, number>, feeds: ShareColumn["feeds"]): ShareColumn => {
    let above = 0;
    const wet = Array.from({ length: Ns }, (_, i) => (above += reflux.get(i + 1) ?? 0));
    return { id, reflux, feeds, wet, nActive: sum(wet) };
  };
  return [
    column("start", even(d.refluxCandidates), names.map((name) => ({ name, shares: even(d.feedCandidates[name]) }))),
    column("relaxed", read(s.reflux), names.map((name) => ({ name, shares: read(s[name]) }))),
    column("ordinary", new Map([[Ns - best.stages + 1, 1]]), names.map((name, i) => ({ name, shares: new Map([[Ns - best.feedsFromBottom[i]! + 1, 1]]) }))),
  ];
}

/** Display helpers of the group: one rounding per quantity, used by prose, cards and quiz alike. */
export const f3 = (x: number): string => x.toFixed(3);
export const thousands = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
