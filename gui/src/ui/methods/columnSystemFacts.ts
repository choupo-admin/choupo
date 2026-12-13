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
  columnSystemFacts -- what the chapter "The column as a system" reads from the
  engine, and the arithmetic of its own problems.

  THE WITNESS is steady/distillation/column36_glass_pilot, run live by the
  tool.  Every number of the worked example is either a number the engine
  printed (a kpi, a stream row, a stream of `columnParts`, the stage profile)
  or arithmetic of the page on two or more of them, which the tool marks as
  the page's.  Nothing is typed here from a run.

  ONE QUANTITY, ONE VALUE: the figure, the opening number and the tables read
  ONE `SystemFacts`, so a flow or a duty shown twice is the same number.

  The five problems are balances of the page on the numbers of their own
  statements (columnSystemLesson.SYSTEM_PROBLEM); nothing there is an engine
  result.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { deriveTraffic, readGlassColumn, trafficDerived, trafficWhyNot, type GlassColumn } from "../../case/glassColumn.js";
import { SYSTEM_PROBLEM } from "./columnSystemLesson.js";

/** The bundled witness: the pilot column, a full MESH benzene/toluene column. */
export const SYSTEM_WITNESS = "steady/distillation/column36_glass_pilot";
/** The three stream rows of the witness, by the names its flowsheetDict gives them. */
export const SYSTEM_STREAMS = { feed: "feed", distillate: "distillate", bottoms: "bottoms" } as const;

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** A pair: what the engine printed, and the page's arithmetic that should equal it. */
export interface Checked { engine: number | null; page: number | null }

export interface ComponentRow { component: string; feed: number; distillate: number; bottoms: number; residual: number }

export interface TrafficRow {
  stage: number; T: number; x: number; y: number; L: number | null; V: number | null;
  isFeed: boolean; isReboiler: boolean;
}

export interface SystemFacts {
  col: GlassColumn;
  light: string;
  /** engine: the feed, distillate and bottoms flows [kmol/h] (stream rows and kpis) */
  F: number; D: number; B: number;
  /** engine: the mole fractions of the light component in the three streams */
  z: number; xD: number; xB: number;
  R: number;
  /** PAGE: F - D - B, kmol/h */
  massResidual: number;
  /** PAGE: component balance rows, kmol/h */
  components: ComponentRow[];
  /** PAGE: D xD / (F z), fraction of the light component of the feed recovered in the distillate */
  recovery: number;
  /** condenser: (R + 1) D from the page, the overhead stream from the engine; L_0 = R D against the reflux stream */
  vapour: Checked; reflux: Checked; condensate: number | null;
  /** reboiler: the boil-up kpi, the sump liquid stream of the engine against V_N + B of the page, and the boil-up ratio */
  boilup: number; sump: Checked; boilupRatio: Checked;
  /** engine: the duties, kW; the condenser's as printed (negative) */
  Q_R: number; Q_C: number;
  /** engine: the molar enthalpy flows of the three streams, kW (null where the row has none) */
  H_F: number | null; H_D: number | null; H_B: number | null;
  /** PAGE: H_F + Q_R + Q_C - H_D - H_B (Q_C as printed, negative), kW */
  energyResidual: number | null;
  feedT: number | null; feedQ: number | null; T_top: number; T_bottom: number;
  /** the stage table: engine T, x, y; page L, V (or the engine's when it publishes them) */
  traffic: TrafficRow[] | null; trafficOrigin: "engine" | "page" | null; trafficWhyNot: string | null;
}

/** The example out of its run; null for a run that has not arrived or is not a column of the witness's kind. */
export function systemFacts(r: RunResult | null | undefined): SystemFacts | null {
  const col = readGlassColumn(r);
  if (!col || !r) return null;
  const light = col.lightKey;
  const st = (n: string) => r.streams.find((s) => s.name === n);
  const feed = col.feed.stream;
  const dist = col.parts["condensate"];
  if (!feed || !dist) return null;
  const F = feed.F_kmolh, D = col.D, B = col.B;
  const xB = col.stages[col.N - 1]!.x[light]!;
  const rows: ComponentRow[] = col.components.map((c) => {
    const f = F * (feed.composition[c] ?? 0), d = D * (dist.composition[c] ?? 0), b = B * (col.stages[col.N - 1]!.x[c] ?? 0);
    return { component: c, feed: f, distillate: d, bottoms: b, residual: f - d - b };
  });
  const z = feed.composition[light] ?? 0, xD = dist.composition[light] ?? 0;
  const overhead = col.parts["overhead"]?.F_kmolh ?? null;
  const refluxE = col.parts["reflux"]?.F_kmolh ?? null;
  const sumpE = col.parts["sumpLiquid"]?.F_kmolh ?? null;
  const H = (n: string) => fin(st(n)?.H_kW);
  const H_F = H(SYSTEM_STREAMS.feed), H_D = H(SYSTEM_STREAMS.distillate), H_B = H(SYSTEM_STREAMS.bottoms);
  const traffic = deriveTraffic(col);
  const why = trafficWhyNot(traffic);
  const rowsT: TrafficRow[] | null = !trafficDerived(traffic) ? null : col.stages.map((s, i) => ({
    stage: s.stage, T: s.T, x: s.x[light]!, y: s.y[light]!,
    L: traffic.L[i] ?? null, V: traffic.V[i] ?? null, isFeed: s.isFeed, isReboiler: s.isReboiler,
  }));
  return {
    col, light, F, D, B, z, xD, xB, R: col.R,
    massResidual: F - D - B,
    components: rows,
    recovery: (D * xD) / (F * z),
    vapour: { engine: overhead, page: (col.R + 1) * D },
    reflux: { engine: refluxE, page: col.R * D },
    condensate: col.parts["condensate"]?.F_kmolh ?? null,
    boilup: col.V_boilup_kmolh,
    sump: { engine: sumpE, page: col.V_boilup_kmolh + B },
    boilupRatio: { engine: col.boilupRatio ?? null, page: col.V_boilup_kmolh / B },
    Q_R: col.Q_reboiler_kW, Q_C: col.Q_condenser_kW,
    H_F, H_D, H_B,
    energyResidual: H_F !== null && H_D !== null && H_B !== null
      ? H_F + col.Q_reboiler_kW + col.Q_condenser_kW - H_D - H_B : null,
    feedT: fin(st(SYSTEM_STREAMS.feed)?.T), feedQ: col.feed.q ?? null,
    T_top: col.T_top, T_bottom: col.T_bottom,
    traffic: rowsT, trafficOrigin: trafficDerived(traffic) ? traffic.origin : null, trafficWhyNot: why,
  };
}

// ---- the problems: the page's arithmetic on the statements' numbers ------------------

const P = SYSTEM_PROBLEM;
const KW_PER_MJ_H = 1 / 3.6;

/** Problem 1: the products from the purities (binary, light component). */
export function solveProducts(): { D: number; B: number; recovery: number; lightD: number; lightB: number; wrongD: number } {
  const D = P.F * (P.z - P.xB) / (P.xD - P.xB);
  const B = P.F - D;
  return { D, B, recovery: D * P.xD / (P.F * P.z), lightD: D * P.xD, lightB: B * P.xB, wrongD: P.F * P.z / P.xD };
}

/** Problem 2: reflux, vapour, condenser duty with equal molar latent heats. */
export function solveCondenser(): { L0: number; V1: number; Qc: number; wrong: number } {
  const { D } = solveProducts();
  const L0 = P.R * D, V1 = (P.R + 1) * D;
  return { L0, V1, Qc: V1 * P.lambda * KW_PER_MJ_H, wrong: D * P.lambda * KW_PER_MJ_H };
}

/** Problem 3: the reboiler duty for a saturated liquid feed and for a saturated vapour feed. */
export function solveReboiler(): {
  Vliquid: number; Vvapour: number; QRliquid: number; QRvapour: number; Qc: number; drop: number; overall: number;
} {
  const { V1, Qc } = solveCondenser();
  const Vvapour = V1 - P.F;
  const QRliquid = V1 * P.lambda * KW_PER_MJ_H, QRvapour = Vvapour * P.lambda * KW_PER_MJ_H;
  return { Vliquid: V1, Vvapour, QRliquid, QRvapour, Qc, drop: QRliquid - QRvapour, overall: P.F * P.lambda * KW_PER_MJ_H };
}

/** Problem 4: what the three specifications would need, and what each pair gives. */
export function solveSpecification(): {
  B: number; supplied: number; demanded: number; residual: number;
  fromDxD: { B: number; xB: number }; fromDxB: { xD: number }; fromXdXb: { D: number; B: number };
} {
  const s = P.spec;
  const B = s.F - s.D;
  const demanded = s.F * s.z, supplied = s.D * s.xD + B * s.xB;
  return {
    B, supplied, demanded, residual: demanded - supplied,
    fromDxD: { B, xB: (demanded - s.D * s.xD) / B },
    fromDxB: { xD: (demanded - B * s.xB) / s.D },
    fromXdXb: { D: s.F * (s.z - s.xB) / (s.xD - s.xB), B: s.F - s.F * (s.z - s.xB) / (s.xD - s.xB) },
  };
}

/** Problem 5: the two operating lines of the column of Problem 2 for a saturated liquid feed. */
export function solveLines(): {
  slopeAbove: number; interceptAbove: number; yAbove: number;
  Lbelow: number; Vbelow: number; slopeBelow: number; interceptBelow: number; yBelow: number;
  meetAbove: number; meetBelow: number;
} {
  const { D, B } = solveProducts();
  const { L0, V1 } = solveCondenser();
  const slopeAbove = L0 / V1, interceptAbove = D * P.xD / V1;
  const Lbelow = L0 + P.F, Vbelow = V1;
  const slopeBelow = Lbelow / Vbelow, interceptBelow = B * P.xB / Vbelow;
  return {
    slopeAbove, interceptAbove, yAbove: slopeAbove * P.xAbove + interceptAbove,
    Lbelow, Vbelow, slopeBelow, interceptBelow, yBelow: slopeBelow * P.xBelow - interceptBelow,
    meetAbove: slopeAbove * P.z + interceptAbove, meetBelow: slopeBelow * P.z - interceptBelow,
  };
}
