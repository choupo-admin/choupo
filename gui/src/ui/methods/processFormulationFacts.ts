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
  processFormulationFacts -- what the chapter "Process formulation" reads from
  the engine, and the arithmetic of its own problems.

  THE WITNESS is steady/flowsheets/tank01_two_feeds, run live by the tool.
  Every number of the worked example is either a number the engine printed (a
  stream row, a balance report, the energy boundary) or arithmetic of the page
  on them, which the tool marks as the page's.  Nothing is typed here from a
  run.  The mass closure is the engine's report (massBalance.csv), the element
  closure its report (elementBalance.csv); the page's own sums are shown
  beside them and a test holds the two equal.
\*---------------------------------------------------------------------------*/

import type { RunResult, StreamResult } from "../../adapters/SolverAdapter.js";
import { elementBalanceSurface, type ElementBalanceRow } from "../../case/elementBalanceSurface.js";
import { FORMULATION_PROBLEM } from "./processFormulationLesson.js";

export const FORMULATION_WITNESS = "steady/flowsheets/tank01_two_feeds";
export const FORMULATION_STREAMS = { a: "feedA", b: "feedB", out: "outlet" } as const;
export const MASS_REPORT = "reports/balances/massBalance.csv";
export const ELEMENT_REPORT = "reports/balances/elementBalance.csv";
export const ELEMENT_META = "reports/balances/elementBalance.meta";

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const PER_H = 3600;

export interface StreamRow {
  name: string; F: number; T: number; P: number; mass: number | null; H_kW: number | null;
  composition: Record<string, number>;
}
export interface ComponentBalanceRow {
  component: string;
  /** PAGE: flow x mole fraction, kmol/h */
  inA: number; inB: number; out: number; moleResidual: number;
  /** PAGE: molar flow x molar mass, kg/h */
  massIn: number; massOut: number;
}
export interface MassReportRow { component: string; inKgH: number; outKgH: number; netKgH: number }

export interface FormulationFacts {
  components: string[];
  a: StreamRow; b: StreamRow; out: StreamRow;
  /** PAGE: the rows of the component balances */
  rows: ComponentBalanceRow[];
  /** PAGE: the totals, kmol/h and kg/h, and the closure of the mass, per cent */
  molesIn: number; molesOut: number; massIn: number; massOut: number; massClosurePct: number;
  /** ENGINE: the mass balance report, per component and the total closure, per cent */
  massReport: MassReportRow[]; massReportClosurePct: number | null; massReportTotalIn: number | null;
  /** ENGINE: the element balance report */
  elements: ElementBalanceRow[]; elementStatus: string;
  /** ENGINE: enthalpy flows of the boundary, kW, and the residual the engine printed */
  H_in: number | null; H_out: number | null; energyResidualEngine: number | null;
  /** PAGE: H_A + H_B - H_out, kW */
  energyResidualPage: number | null;
  /** PAGE: mole-weighted mean of the feed temperatures, K, against the outlet of the engine */
  meanFeedT: number;
  /** ENGINE: the number of inlets the unit reported, the page's count of the problem */
  nIn: number | null;
  count: Count;
  converged: boolean | null;
}

export interface Count { S: number; Nc: number; perStream: number; variables: number; equations: number; specs: number; feedNumbers: number }

/** The count of Step 5 for a tank without reaction, split or duty (the page's). */
export function countFor(S: number, Nc: number): Count {
  const perStream = Nc + 2;
  const variables = (S + 1) * perStream;
  const equations = Nc + 2;
  return { S, Nc, perStream, variables, equations, specs: variables - equations, feedNumbers: S * perStream };
}

function row(res: RunResult, name: string): StreamRow | null {
  const s: StreamResult | undefined = res.streams.find((x) => x.name === name);
  if (!s) return null;
  return {
    name, F: s.F * PER_H, T: s.T, P: s.P, mass: fin(s.F_mass) === null ? null : (s.F_mass as number) * PER_H,
    H_kW: fin(s.H_kW), composition: s.composition,
  };
}

/** The CSV of the engine's mass balance: component,in,out,net rows and the closure row. */
export function parseMassReport(csv: string | undefined): { rows: MassReportRow[]; closurePct: number | null; totalIn: number | null } {
  const rows: MassReportRow[] = [];
  let closure: number | null = null, totalIn: number | null = null;
  for (const l of (csv ?? "").split("\n").slice(1)) {
    const c = l.split(",");
    if (c.length < 4 || !c[0]) continue;
    if (c[0] === "closure_pct") { closure = fin(Number(c[3] === "" ? c[1] : c[3])); continue; }
    if (c[0] === "TOTAL") { totalIn = fin(Number(c[1])); continue; }
    const [inK, outK, net] = [Number(c[1]), Number(c[2]), Number(c[3])];
    if ([inK, outK, net].every(Number.isFinite)) rows.push({ component: c[0]!, inKgH: inK, outKgH: outK, netKgH: net });
  }
  return { rows, closurePct: closure, totalIn };
}

/** The example out of its run; null for a run that has not arrived or is not the witness's kind. */
export function formulationFacts(r: RunResult | null | undefined): FormulationFacts | null {
  if (!r) return null;
  const a = row(r, FORMULATION_STREAMS.a), b = row(r, FORMULATION_STREAMS.b), out = row(r, FORMULATION_STREAMS.out);
  const mw = r.componentMolarMass;
  if (!a || !b || !out || !mw) return null;
  const components = Object.keys(out.composition);
  const rows: ComponentBalanceRow[] = components.map((c) => {
    const inA = a.F * (a.composition[c] ?? 0), inB = b.F * (b.composition[c] ?? 0), o = out.F * (out.composition[c] ?? 0);
    const m = mw[c] ?? 0;
    return { component: c, inA, inB, out: o, moleResidual: inA + inB - o, massIn: (inA + inB) * m, massOut: o * m };
  });
  const massIn = rows.reduce((s, x) => s + x.massIn, 0), massOut = rows.reduce((s, x) => s + x.massOut, 0);
  const rep = parseMassReport(r.reportFiles?.[MASS_REPORT]);
  const el = elementBalanceSurface(r.reportFiles?.[ELEMENT_REPORT], r.reportFiles?.[ELEMENT_META]);
  const gb = r.globalEnergyBoundary as unknown as { H_feeds_kW?: number; H_products_kW?: number; residual_kW?: number } | undefined;
  const H_in = gb ? fin(gb.H_feeds_kW) : null, H_out = gb ? fin(gb.H_products_kW) : null;
  const nIn = fin(r.kpis?.["tank"]?.["n_in"]);
  return {
    components, a, b, out, rows,
    molesIn: a.F + b.F, molesOut: out.F, massIn, massOut, massClosurePct: 100 * massOut / massIn,
    massReport: rep.rows, massReportClosurePct: rep.closurePct, massReportTotalIn: rep.totalIn,
    elements: el.rows, elementStatus: el.status,
    H_in, H_out, energyResidualEngine: gb ? fin(gb.residual_kW) : null,
    energyResidualPage: a.H_kW !== null && b.H_kW !== null && out.H_kW !== null ? a.H_kW + b.H_kW - out.H_kW : null,
    meanFeedT: (a.F * a.T + b.F * b.T) / (a.F + b.F),
    nIn,
    count: countFor(nIn ?? 2, components.length),
    converged: typeof r.converged === "boolean" ? r.converged : null,
  };
}

// ---- the problems: the page's arithmetic on the statements' numbers ------------------

const P = FORMULATION_PROBLEM;

/** Problem 1: the outlet of two feeds, and the same balance on a basis of 100 kmol of outlet. */
export function solveMix(): { F: number; light: number; x: number; scale: number; fA: number; fB: number; lightA: number; lightB: number } {
  const F = P.a.F + P.b.F;
  const lightA = P.a.F * P.a.x, lightB = P.b.F * P.b.x;
  const light = lightA + lightB;
  const scale = 100 / F;
  return { F, light, x: light / F, scale, fA: P.a.F * scale, fB: P.b.F * scale, lightA, lightB };
}

/** Problem 2: the count for the tank of the statement, and for the proposal with the outlet flow added. */
export function solveCount(): { count: Count; proposal: number; verdict: string } {
  const c = countFor(P.tank.S, P.tank.Nc);
  return { count: c, proposal: c.feedNumbers + 1,
    verdict: "The outlet flow is already fixed by the total balance of the three feeds: the extra number is redundant if it equals their sum and contradicts the balance if it does not" };
}

/** Problem 3: the closure of a report, total and per component, and the composition that would close. */
export function solveClosure(): {
  inTotal: number; outTotal: number; closureTotal: number;
  inA: number; outA: number; closureA: number; inB: number; outB: number; closureB: number; xOutCorrect: number; x1Correct: number; x2Correct: number;
} {
  const R = P.report;
  const inTotal = R.f1 + R.f2, outTotal = R.out;
  const inA = R.f1 * R.x1 + R.f2 * R.x2, outA = R.out * R.xOut;
  const inB = inTotal - inA, outB = outTotal - outA;
  return { inTotal, outTotal, closureTotal: 100 * outTotal / inTotal, inA, outA, closureA: 100 * outA / inA,
    inB, outB, closureB: 100 * outB / inB, xOutCorrect: inA / outTotal,
    x1Correct: (outA - R.f2 * R.x2) / R.f1, x2Correct: (outA - R.f1 * R.x1) / R.f2 };
}
