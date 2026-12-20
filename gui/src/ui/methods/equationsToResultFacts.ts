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

/*---------------------------------------------------------------------------*\
  equationsToResultFacts -- what the chapter "From equations to a result"
  reads from the engine, and the arithmetic of its own problems.

  THE WITNESSES are two shipped cases, run live by the tool:
    steady/flash/bubbleT01_ethanol_water   one unknown (the bubble temperature)
    steady/flowsheets/process03_recycle    six unknowns on one tear stream, under
                                           Newton (as shipped), Wegstein and
                                           direct substitution, and with an
                                           iteration limit of one.
  The tables are the lines the engine prints under a header the parsers below
  hold; a log that prints another header yields no rows.  Every ratio, order
  and difference is the page's arithmetic, in the functions of this file.  The
  comparison of step 7 reads the anchor rows recorded in
  equationsToResultRecorded.json (a test holds them equal to the case's
  expected file).
\*---------------------------------------------------------------------------*/

import recorded from "./equationsToResultRecorded.json";
import { parseMassReport, type MassReportRow } from "./processFormulationFacts.js";
import { EQUATIONS_PROBLEM } from "./equationsToResultLesson.js";

export const BUBBLE_WITNESS = "steady/flash/bubbleT01_ethanol_water";
export const LOOP_WITNESS = "steady/flowsheets/process03_recycle";
export const MASS_REPORT = "reports/balances/massBalance.csv";
export const SCALAR_HEADER = "it       T [K]        f(T)         df/dT          ΔT";
export const NEWTON_LOOP_HEADER = "it    |r|2 (relative)  alpha";
export const FIXED_LOOP_HEADER = "it    |Δtear|2     |F_tear|";

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const NUM = String.raw`-?\d+(?:\.\d+)?(?:e[+-]?\d+)?`;
const squeeze = (s: string): string => s.trim().replace(/\s+/g, " ");

/** One row of the scalar Newton table the bubble-point routine prints. */
export interface ScalarRow { it: number; T: number; f: number; dfdT: number; dT: number }

export interface ScalarTable { rows: ScalarRow[]; iterations: number | null; finalAbs: number | null }

/** The table under "Bubble-T Newton-Raphson:", with its header held; empty rows when the log prints another. */
export function parseScalarTable(log: string | null | undefined): ScalarTable {
  const lines = (log ?? "").split("\n").map((l) => l.replace(/^\[stderr\] /, ""));
  const at = lines.findIndex((l) => l.startsWith("Bubble-T Newton-Raphson:"));
  const none: ScalarTable = { rows: [], iterations: null, finalAbs: null };
  if (at < 0 || squeeze(lines[at + 1] ?? "") !== squeeze(SCALAR_HEADER)) return none;
  const re = new RegExp(`^\\s*(\\d+)\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})\\s+(${NUM})`);
  const rows: ScalarRow[] = [];
  let iterations: number | null = null, finalAbs: number | null = null;
  for (let i = at + 2; i < lines.length; i++) {
    const m = re.exec(lines[i]!);
    if (m) { rows.push({ it: Number(m[1]), T: Number(m[2]), f: Number(m[3]), dfdT: Number(m[4]), dT: Number(m[5]) }); continue; }
    const it = /^\s*Iterations:\s+(\d+)/.exec(lines[i]!);
    if (it) iterations = Number(it[1]);
    const fa = /^\s*Final \|f\|:\s+(\S+)/.exec(lines[i]!);
    if (fa) { finalAbs = fin(Number(fa[1])); break; }
  }
  return { rows, iterations, finalAbs };
}

/** One row of the tear-loop table: iteration and the norm the engine prints. */
export interface LoopRow { it: number; norm: number }
export interface LoopTable {
  /** The solver word the engine prints in "Recycle outer loop (<solver> over". */
  solver: string | null; header: string | null; rows: LoopRow[];
  /** The verdict line: "Recycle converged in N <solver> iteration(s)  (<norm> = x)". */
  converged: { count: number; norm: number } | null;
}

const LOOP_HEADERS = [NEWTON_LOOP_HEADER, FIXED_LOOP_HEADER];

/** The table under "Recycle outer loop (": rows between the header and the verdict; the header held. */
export function parseLoopTable(log: string | null | undefined): LoopTable {
  const lines = (log ?? "").split("\n").map((l) => l.replace(/^\[stderr\] /, ""));
  const at = lines.findIndex((l) => l.startsWith("Recycle outer loop ("));
  const none: LoopTable = { solver: null, header: null, rows: [], converged: null };
  if (at < 0) return none;
  const solver = /^Recycle outer loop \((\w+) over/.exec(lines[at]!)?.[1] ?? null;
  const header = squeeze(lines[at + 1] ?? "");
  if (!LOOP_HEADERS.some((h) => header.startsWith(squeeze(h)))) return { ...none, solver };
  const re = new RegExp(`^\\s*(\\d+)\\s+(${NUM})(?:\\s|$)`);
  const rows: LoopRow[] = [];
  let converged: LoopTable["converged"] = null;
  for (let i = at + 2; i < lines.length; i++) {
    const v = /^Recycle converged in (\d+) .*\(\S+ = (\S+?)\)\./.exec(lines[i]!);
    if (v) { converged = { count: Number(v[1]), norm: Number(v[2]) }; break; }
    const m = re.exec(lines[i]!);
    if (m && /e[+-]\d+$/.test(m[2]!)) rows.push({ it: Number(m[1]), norm: Number(m[2]) });
  }
  return { solver, header, rows, converged };
}

// ---- the page's arithmetic on the tables ------------------------------------------------------

/** PAGE: p_k = ln(e_{k+1}/e_k) / ln(e_k/e_{k-1}) for each triple of successive positive values. */
export function orderEstimates(e: readonly number[]): number[] {
  const out: number[] = [];
  for (let k = 1; k + 1 < e.length; k++) {
    const a = e[k - 1]!, b = e[k]!, c = e[k + 1]!;
    if (a > 0 && b > 0 && c > 0 && a !== b) out.push(Math.log(c / b) / Math.log(b / a));
  }
  return out;
}

/** PAGE: e_{k+1} / e_k for successive positive values. */
export function ratios(e: readonly number[]): number[] {
  const out: number[] = [];
  for (let k = 0; k + 1 < e.length; k++) if (e[k]! > 0) out.push(e[k + 1]! / e[k]!);
  return out;
}

/** PAGE: the correction the printed slope and residual imply, -f / (df/dT), and its distance from the printed one. */
export function impliedStep(r: ScalarRow): { implied: number; printed: number; relDiff: number } {
  const implied = -r.f / r.dfdT;
  return { implied, printed: r.dT, relDiff: r.dT === 0 ? Math.abs(implied) : Math.abs(implied - r.dT) / Math.abs(r.dT) };
}

export interface AnchorRow { name: string; key: string; published: number; tolerance: number; engine: number }
export const ANCHOR_CASE = recorded.case;
export const ANCHOR_ROWS: readonly AnchorRow[] = recorded.rows;
export const ANCHOR_PICK = { name: "seawater_boron_pH82", key: "m_H3BO3" } as const;

/** PAGE: the engine against the published value, relative, and in units of the declared tolerance. */
export function judgeAnchor(r: AnchorRow): { delta: number; inTolerances: number; inside: boolean } {
  const delta = (r.engine - r.published) / r.published;
  return { delta, inTolerances: Math.abs(delta) / r.tolerance, inside: Math.abs(delta) <= r.tolerance };
}

export interface EquationsFacts {
  scalar: ScalarTable;
  newton: LoopTable; wegstein: LoopTable; direct: LoopTable;
  /** ENGINE: iterations as the verdict line states them, per solver */
  iterations: { newton: number | null; wegstein: number | null; direct: number | null };
  /** PAGE: order estimates from the f column of the scalar table */
  scalarOrders: number[];
  /** PAGE: the three norms of the Newton loop (two rows and the verdict) and the order they give */
  newtonNorms: number[]; newtonOrders: number[];
  /** PAGE: successive ratios of the direct-substitution rows after the first (the first is the seed) and the order */
  directRatios: number[]; directOrders: number[];
  /** ENGINE: the closure of the mass of the Newton run, per cent, and the declared tolerance of the loop */
  massClosurePct: number | null; massRows: MassReportRow[]; recycleTol: number | null;
  /** ENGINE: the lines of the run with an iteration limit of one */
  failedSentence: string | null;
  anchor: { row: AnchorRow; judged: ReturnType<typeof judgeAnchor> } | null;
}

export interface RunLogs {
  bubble: string | null | undefined; newton: string | null | undefined; wegstein: string | null | undefined;
  direct: string | null | undefined; failed: string | null | undefined;
  massReport: string | null | undefined; solverDict: string | null | undefined;
}

/** The declared tolerance of the loop, read from the case's own solverDict. */
export function declaredTol(solverDict: string | null | undefined): number | null {
  const m = /^\s*recycleTol\s+(\S+?);/m.exec(solverDict ?? "");
  return m ? fin(Number(m[1])) : null;
}

/** The facts of the page out of the logs of its five runs; every field null or empty where a log has not arrived. */
export function equationsFacts(L: RunLogs): EquationsFacts {
  const scalar = parseScalarTable(L.bubble);
  const newton = parseLoopTable(L.newton), wegstein = parseLoopTable(L.wegstein), direct = parseLoopTable(L.direct);
  const newtonNorms = [...newton.rows.map((r) => r.norm), ...(newton.converged ? [newton.converged.norm] : [])];
  const directNorms = direct.rows.slice(1).map((r) => r.norm);
  const rep = parseMassReport(L.massReport ?? undefined);
  const failed = (L.failed ?? "").split("\n").map((l) => l.trim()).find((l) => /did not converge/.test(l) && !l.startsWith("[")) ?? null;
  const row = ANCHOR_ROWS.find((r) => r.name === ANCHOR_PICK.name && r.key === ANCHOR_PICK.key) ?? null;
  return {
    scalar, newton, wegstein, direct,
    iterations: { newton: newton.converged?.count ?? null, wegstein: wegstein.converged?.count ?? null, direct: direct.converged?.count ?? null },
    scalarOrders: orderEstimates(scalar.rows.map((r) => Math.abs(r.f))),
    newtonNorms, newtonOrders: orderEstimates(newtonNorms),
    directRatios: ratios(directNorms), directOrders: orderEstimates(directNorms),
    massClosurePct: rep.closurePct, massRows: rep.rows, recycleTol: declaredTol(L.solverDict),
    failedSentence: failed,
    anchor: row ? { row, judged: judgeAnchor(row) } : null,
  };
}

// ---- the problems: the page's arithmetic on the statements' numbers -------------------------

const Q = EQUATIONS_PROBLEM;

/** Problem 1: Newton on x^3 - a x - b from x0; three steps and the order from the residuals. */
export function solveCubic(): { rows: { k: number; x: number; f: number; dx: number }[]; root: number; orders: number[]; errors: number[] } {
  const { a, b, x0 } = Q.cubic;
  const F = (x: number): number => x ** 3 - a * x - b;
  const D = (x: number): number => 3 * x * x - a;
  const rows: { k: number; x: number; f: number; dx: number }[] = [];
  let x = x0;
  for (let k = 0; k < 3; k++) { const dx = -F(x) / D(x); rows.push({ k, x, f: F(x), dx }); x += dx; }
  let r = x;
  for (let i = 0; i < 60; i++) r -= F(r) / D(r);
  const errors = [...rows.map((q) => Math.abs(q.x - r)), Math.abs(x - r)];
  return { rows, root: r, orders: orderEstimates(errors), errors };
}

/** Problem 2: direct substitution on x = cos x; the contraction factor at the answer, the predicted and counted iterations. */
export function solveFixed(): { root: number; factor: number; predicted: number; counted: number } {
  let r: number = Q.fixed.x0;
  for (let i = 0; i < 200; i++) r = Math.cos(r);
  const factor = Math.abs(Math.sin(r));
  let x: number = Q.fixed.x0, n = 0;
  const e0 = Math.abs(x - r);
  while (Math.abs(x - r) > Q.fixed.tol && n < 500) { x = Math.cos(x); n++; }
  return { root: r, factor, predicted: Math.ceil(Math.log(Q.fixed.tol / e0) / Math.log(factor)), counted: n };
}

/** Problem 3: the difference in units of the uncertainty, the temperature equivalent of the uncertainty, the tolerance against it. */
export function solveMeasurement(): { diff: number; z: number; uT: number; ratio: number } {
  const diff = Q.meas.Pmodel - Q.meas.Pmeas;
  const uT = Q.meas.u / Q.meas.slope;
  return { diff, z: diff / Q.meas.u, uT, ratio: uT / Q.meas.tolT };
}
