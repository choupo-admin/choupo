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
  globalOptimisationFacts -- what the chapter `global-optimisation` (BACKLOG
  C1012, slice S4; design docs/design/c1012-optimisation-kkt-global-networks.md,
  decisions R1-R11 of its section 10) reads, and the arithmetic the page does.

  THREE SOURCES, KEPT APART BY ORIGIN.
    * poolingRuns.json (bin/curate/c1012_pooling_runs.py): native SQP runs of
      optim18_pooling_two_optima and optim19_pooling_two_optima_start2, parsed
      from what the engine prints.  Origin: ENGINE.  A run that stopped has no
      objective and no point here, and nothing below asks for one.
    * poolingRelaxation.json (bin/curate/c1012_pooling_relaxation.py): the
      ARITHMETIC OF THE RELAXATION of the same instance, an exact simplex on
      the numbers the case declares.  Origin: PAGE.  The engine solves no
      linear programme and prints no bound; the contract is the block
      "RELAXATION ARITHMETIC" of docs/architecture/settled-contracts.md.
    * poolingFlowRuns.json (bin/curate/c1012_pooling_flow_runs.py): native SQP
      runs of optim22_pooling_limits_in_flows, the same problem with its limits
      written as balances and no carrier (origin: ENGINE), and under `hand` the
      profit per kmol of each blend from the declared prices (origin: PAGE).

  NO PHYSICS HERE.  Every sum, difference, quotient and envelope below is the
  page's arithmetic on those rows, each in one function.
\*---------------------------------------------------------------------------*/

import flowRuns from "../../case/poolingFlowRuns.json";
import runs from "../../case/poolingRuns.json";
import relax from "../../case/poolingRelaxation.json";

export const RUNS = runs;
export const RELAX = relax;
export const RUNS_GENERATOR = "bin/curate/c1012_pooling_runs.py";
export const RELAX_GENERATOR = "bin/curate/c1012_pooling_relaxation.py";
export const CASE_ONE = runs.cases.start1;
export const CASE_TWO = runs.cases.start2;
export const DECL = runs.declared;

export const sig = (n: number) => (v: number): string => (Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—");
export const g3 = sig(3), g4 = sig(4);
/** `page`: a number as shown: three decimals for tens, otherwise at most four significant figures. */
export const g6 = (v: number): string => (!Number.isFinite(v) ? "—" : Math.abs(v) >= 10 && Math.abs(v) < 100 ? v.toFixed(3) : g4(v));
/** `page`: a flow that closes to round-off (below 1e-6 kmol/h) is shown as zero. */
export const flowText = (v: number): string => (Math.abs(v) < 1e-6 ? "0 (closes)" : g6(v));
export const sci = (v: number, d = 2): string => v.toExponential(d);

export type StartId = "start1" | "start2";
export interface PoolRun {
  id: string; status: string; reason: string; certified: boolean; iterations: number; simulatorRuns: number; exitCode: number;
  objective: number; profitByBalance: number;
  certificate: { stationarity: number; stationarityTol: number; feasEq: number; feasIneq: number; complementarity: number; complementarityTol: number; dualFeas: number };
  multipliers: { path: string; kind: string; lambda: number; active: boolean }[];
  streams: Record<string, { F_kmolh: number; x_toluene: number }>;
}
export interface StoppedRun {
  id: string; status: string; reason: string; iterations: number; simulatorRuns: number; returnedPoint: string; start: Record<string, number>;
}

/** A converged start of the shipped cases, by id (a run that did not converge is refused by name). */
export function startRun(id: StartId): PoolRun {
  const r = (runs.starts as unknown as PoolRun[]).find((x) => x.id === id);
  if (!r || r.status !== "CONVERGED") throw new Error(`run ${id} did not converge: no objective, no certificate`);
  return r;
}
export const convergedStarts = (): readonly PoolRun[] => (runs.starts as unknown as PoolRun[]).filter((r) => r.status === "CONVERGED");
export const stoppedRuns = (): readonly StoppedRun[] => runs.stopped as unknown as StoppedRun[];
export const carrierRuns = (): readonly (PoolRun & { carrier_kmolh: number; start: string })[] => runs.carrier as unknown as (PoolRun & { carrier_kmolh: number; start: string })[];
export const CARRIER_SIZES: readonly number[] = [...new Set(carrierRuns().map((r) => r.carrier_kmolh))].sort((a, b) => b - a);
export const SHIPPED_CARRIER = DECL.carrier_kmolh.KX;

/** `page`: the engine's best converged run (the incumbent): the largest objective over the CONVERGED rows. */
export const incumbent = (): PoolRun => convergedStarts().reduce((a, b) => (b.objective > a.objective ? b : a));

/** `page`: the profit of a run by the balance, price x flow over the five priced streams (declared prices). */
export function profitByBalance(r: PoolRun): number {
  return Object.entries(DECL.prices_per_kmol).reduce((s, [n, p]) => s + p * r.streams[n]!.F_kmolh, 0);
}
export const poolQuality = (r: PoolRun): number => r.streams.P!.x_toluene;
export const activeRows = (r: PoolRun) => r.multipliers.filter((m) => m.active);
export const rowOf = (r: PoolRun, path: string) => r.multipliers.find((m) => m.path === path)!;
export const unitPerKmolh = (lambdaPerKmolS: number): number => lambdaPerKmolS / 3600;

// ---- the McCormick envelope of one product, page arithmetic ----------------------------------------------------------

export interface Box { qLo: number; qHi: number; uLo: number; uHi: number }
export interface McRow { id: "lo1" | "lo2" | "up1" | "up2"; side: "lower" | "upper"; text: string; at: (q: number, u: number) => number }

/** `page`: the four inequalities bounding w = q u on a box, each as a value at (q, u) of the bound on w. */
export function mccormick(b: Box): readonly McRow[] {
  const { qLo, qHi, uLo, uHi } = b;
  return [
    { id: "lo1", side: "lower", text: "w \\ge q_L\\,u + u_L\\,q - q_L\\,u_L", at: (q, u) => qLo * u + uLo * q - qLo * uLo },
    { id: "lo2", side: "lower", text: "w \\ge q_U\\,u + u_U\\,q - q_U\\,u_U", at: (q, u) => qHi * u + uHi * q - qHi * uHi },
    { id: "up1", side: "upper", text: "w \\le q_U\\,u + u_L\\,q - q_U\\,u_L", at: (q, u) => qHi * u + uLo * q - qHi * uLo },
    { id: "up2", side: "upper", text: "w \\le q_L\\,u + u_U\\,q - q_L\\,u_U", at: (q, u) => qLo * u + uHi * q - qLo * uHi },
  ];
}
/** `page`: the tightest lower and upper bound on w at a point (largest of the lower rows, smallest of the upper). */
export function envelopeAt(b: Box, q: number, u: number): { lower: number; upper: number } {
  const rows = mccormick(b);
  return {
    lower: Math.max(...rows.filter((r) => r.side === "lower").map((r) => r.at(q, u))),
    upper: Math.min(...rows.filter((r) => r.side === "upper").map((r) => r.at(q, u))),
  };
}
/** The rows of the generated envelope table: the box of the case's pool quality, halved, at its centre. */
export const envelopeRows = () => RELAX.envelope;
export const boxOfRow = (e: (typeof RELAX.envelope)[number]): Box => ({ qLo: e.qLo, qHi: e.qHi, uLo: 0, uHi: e.uHi });

// ---- the relaxation and its tree, read from the generated table -----------------------------------------------------

export type RelaxNode = (typeof RELAX.nodes)[number];
export const nodes = (): readonly RelaxNode[] => RELAX.nodes;
export const rootNode = (): RelaxNode => RELAX.nodes[0]!;
export const nodeBound = (n: RelaxNode): number => {
  if (n.bound === undefined) throw new Error(`node ${n.id} is infeasible: no bound`);
  return n.bound;
};
/** `page`: root bound less an engine run's objective, and the same over the run's objective. */
export function rootGap(r: PoolRun): { absolute: number; relative: number } {
  const g = nodeBound(rootNode()) - r.objective;
  return { absolute: g, relative: g / r.objective };
}
export const isClosed = (n: RelaxNode): boolean => n.verdict.startsWith("closed");
export const closedNodes = (): readonly RelaxNode[] => nodes().filter(isClosed);
export const finalBound = (): number => RELAX.final.upperBound;
/** `page`: the engine run inside a node's interval whose objective is largest, or null (a node holds no run). */
export function bestRunIn(n: RelaxNode): PoolRun | null {
  const ids = n.engineRuns as string[];
  const rs = convergedStarts().filter((r) => ids.includes(r.id));
  return rs.length ? rs.reduce((a, b) => (b.objective > a.objective ? b : a)) : null;
}
/** `page`: the interval of a node as text, in per cent of toluene. */
export const intervalText = (n: RelaxNode): string => `${g4(n.qLo * 100)} to ${g4(n.qHi * 100)} %`;

// ---- the same problem with its limits written in flows, no carrier ----------------------------------------------------

export const FLOW_CASE = flowRuns.case;
export const FLOW_HAND = flowRuns.hand;
export interface FlowRun {
  status: string; reason: string; start: Record<"A" | "B" | "C" | "sPX" | "sCX", number>; profit?: number; flows?: Record<string, number>;
}
export const FLOW_STARTS = flowRuns.starts as readonly FlowRun[];
export type FlowAnswer = "Y" | "X" | "nothing" | "stopped";
/** `page`: what a run makes, read from its product flows. */
export const answerOf = (r: FlowRun): FlowAnswer =>
  r.status !== "CONVERGED" || !r.flows ? "stopped" : r.flows.Y! > 1 ? "Y" : r.flows.X! > 1 ? "X" : "nothing";
export const flowCount = (a: FlowAnswer): number => FLOW_STARTS.filter((r) => answerOf(r) === a).length;
/** `page`: the bound of the problem without a carrier: the larger of the two halves of the pool quality, relaxed. */
export const flowBound = (): number => Math.max(RELAX.noCarrier.left, RELAX.noCarrier.right);

export interface OrderRun { product: string; order: number; profit: number; below: number; above: number; resolved: number; priceLine: number; pricePerKmol: number; flows: Record<string, number> }
/** The problem with an order that must be delivered: one equality, its printed price and the re-solved difference. */
export const ORDERS = flowRuns.equality as unknown as readonly OrderRun[];
export const orderOf = (product: "X" | "Y"): OrderRun => ORDERS.find((r) => r.product === product)!;
