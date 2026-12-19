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
  unitOperationPrincipleFacts -- what the chapter "The principle of a unit
  operation" reads from the engine, and the arithmetic of its own problems.

  THE WITNESSES are three runs of ONE declared feed (50 + 50 kmol/h of benzene
  and toluene, 370 K, 101 325 Pa):
    flash     steady/flash/flash01_benzene_toluene, the feed made 50/50 and the
              flash pressure 101 325 Pa by the page's overrides;
    shortcut  steady/distillation/shortcut01_benzene_toluene, the feed
              temperature made 370 K by the page's override;
    column    steady/distillation/column01_benzene_toluene as shipped.
  Every number of the example is either one the engine printed (a stream row, a
  unit KPI, the energy boundary) or arithmetic of the page on them (a division,
  a ratio, a logarithm), which the tool marks as the page's.  Nothing is typed
  here from a run.
\*---------------------------------------------------------------------------*/

import type { RunResult, StreamResult } from "../../adapters/SolverAdapter.js";
import { PRINCIPLE_PROBLEM_DATA } from "./unitOperationPrincipleLesson.js";

export const PRINCIPLE_WITNESS = {
  flash: "steady/flash/flash01_benzene_toluene",
  shortcut: "steady/distillation/shortcut01_benzene_toluene",
  column: "steady/distillation/column01_benzene_toluene",
} as const;
export type PrincipleMethod = keyof typeof PRINCIPLE_WITNESS;
export type PrincipleRuns = { [K in PrincipleMethod]?: RunResult | null };

/** The unit whose KPIs each run is read from, and its two products (top, bottom). */
export const PRINCIPLE_UNIT: { [K in PrincipleMethod]: { unit: string; top: string; bottom: string; label: string } } = {
  flash: { unit: "flash01", top: "vapor", bottom: "liquid", label: "flash (one stage)" },
  shortcut: { unit: "column", top: "distillate", bottom: "bottoms", label: "shortcut design" },
  column: { unit: "column01", top: "distillate", bottom: "bottoms", label: "rigorous column" },
};
export const LIGHT = "benzene", HEAVY = "toluene";
const PER_H = 3600;

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface ProductRow {
  stream: string; F: number; T: number; x_light: number; x_heavy: number;
  /** PAGE: the flow of the light component in the product, kmol/h */
  n_light: number; n_heavy: number;
}
export interface MethodFacts {
  method: PrincipleMethod; label: string; converged: boolean | null;
  feed: { F: number; T: number; P: number; vf: number | null; z_light: number; z_heavy: number; H_kW: number | null };
  top: ProductRow; bottom: ProductRow;
  /** PAGE: purity of the light component in the top, of the heavy one in the bottom */
  purityTop: number; purityBottom: number;
  /** PAGE: recovery of the light component in the top, of the heavy one in the bottom, from the engine's flows */
  recoveryTop: number; recoveryBottom: number;
  /** PAGE: (y_L / y_H) in the top over (x_L / x_H) in the bottom */
  separationFactor: number;
  kpis: { [key: string]: number };
  Q_boundary_kW: number | null;
}

function stream(r: RunResult, name: string): StreamResult | null {
  return r.streams.find((s) => s.name === name) ?? null;
}

function product(r: RunResult, name: string): ProductRow | null {
  const s = stream(r, name);
  if (!s) return null;
  const F = s.F * PER_H;
  const xl = s.composition[LIGHT] ?? 0, xh = s.composition[HEAVY] ?? 0;
  return { stream: name, F, T: s.T, x_light: xl, x_heavy: xh, n_light: F * xl, n_heavy: F * xh };
}

/** One run read: null for a run that has not arrived or lacks a stream. */
export function methodFacts(method: PrincipleMethod, r: RunResult | null | undefined): MethodFacts | null {
  if (!r) return null;
  const u = PRINCIPLE_UNIT[method];
  const f = stream(r, "feed");
  const top = product(r, u.top), bottom = product(r, u.bottom);
  if (!f || !top || !bottom) return null;
  const Ff = f.F * PER_H;
  const zl = f.composition[LIGHT] ?? 0, zh = f.composition[HEAVY] ?? 0;
  const gb = r.globalEnergyBoundary as unknown as { Q_boundary_kW?: number } | undefined;
  const k = r.kpis?.[u.unit] ?? {};
  return {
    method, label: u.label, converged: typeof r.converged === "boolean" ? r.converged : null,
    feed: { F: Ff, T: f.T, P: f.P, vf: fin(f.vf), z_light: zl, z_heavy: zh, H_kW: fin(f.H_kW) },
    top, bottom,
    purityTop: top.x_light, purityBottom: bottom.x_heavy,
    recoveryTop: top.n_light / (Ff * zl), recoveryBottom: bottom.n_heavy / (Ff * zh),
    separationFactor: separationFactor(top.x_light, top.x_heavy, bottom.x_light, bottom.x_heavy),
    kpis: k, Q_boundary_kW: gb ? fin(gb.Q_boundary_kW) : null,
  };
}

/** PAGE: the separation factor of two components between two products. */
export function separationFactor(yA: number, yB: number, xA: number, xB: number): number {
  return (yA / yB) / (xA / xB);
}

/** PAGE: the minimum stages at total reflux from the separation factor and a constant relative volatility. */
export function minimumStages(S: number, alpha: number): number {
  return Math.log(S) / Math.log(alpha);
}

/** PAGE: the ratio of the engine's two K-values of the flash. */
export function relativeVolatilityOfFlash(f: MethodFacts | null): number | null {
  const kb = fin(f?.kpis["K_benzene"]), kt = fin(f?.kpis["K_toluene"]);
  return kb !== null && kt !== null ? kb / kt : null;
}

/** PAGE: the two duties and the boundary heat of the rigorous column, kW. */
export function dutyBalance(f: MethodFacts | null): { reboiler: number; condenser: number; sum: number; boundary: number | null } | null {
  const qr = fin(f?.kpis["Q_reboiler_kW"]), qc = fin(f?.kpis["Q_condenser_kW"]);
  if (qr === null || qc === null) return null;
  return { reboiler: qr, condenser: qc, sum: qr + qc, boundary: f?.Q_boundary_kW ?? null };
}

// ---- the problems: the page's arithmetic on the statements' numbers ------------------

const Q = PRINCIPLE_PROBLEM_DATA;

/** Problem 1: purity and recovery of a product, and the other product. */
export function solveRecovery(): { nA_feed: number; nA_p1: number; recovery: number; purity: number; P2: number; nA_p2: number; x2: number } {
  const nA_feed = Q.recovery.F * Q.recovery.z;
  const nA_p1 = Q.recovery.P1 * Q.recovery.y1;
  const P2 = Q.recovery.F - Q.recovery.P1, nA_p2 = nA_feed - nA_p1;
  return { nA_feed, nA_p1, recovery: nA_p1 / nA_feed, purity: Q.recovery.y1, P2, nA_p2, x2: nA_p2 / P2 };
}

/** Problem 2: separation factor and minimum stages. */
export function solveStages(): { S: number; N: number } {
  const S = (Q.stages.xD / (1 - Q.stages.xD)) / (Q.stages.xB / (1 - Q.stages.xB));
  return { S, N: minimumStages(S, Q.stages.alpha) };
}

/** Problem 3: one stage, then a second fed with the first's vapour. */
export function solveStage(): { y1: number; S1: number; y2: number; S12: number } {
  const a = Q.stage.alpha;
  const eq = (x: number): number => a * x / (1 + (a - 1) * x);
  const y1 = eq(Q.stage.x), y2 = eq(y1);
  return { y1, S1: separationFactor(y1, 1 - y1, Q.stage.x, 1 - Q.stage.x), y2, S12: separationFactor(y2, 1 - y2, Q.stage.x, 1 - Q.stage.x) };
}
