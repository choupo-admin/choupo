/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  tankResponseFacts -- what the chapter "The tank in time" reads from four
  engine runs, and the arithmetic the page does on them.

  THE WITNESSES (all choupoCtrl)
    imposed  tutorials/ctrl/ctrl25_tank_imposed_outflow_step  -- outlet by a pump (mode flow)
    valve    tutorials/ctrl/ctrl24_tank_two_feeds_step         -- the same tank, outlet by a valve
    tracer   tutorials/ctrl/ctrl26_tank_tracer_step            -- tracer step, constant volume
    bode     tutorials/ctrl/ctrl19_freq_response_cstr           -- the Bode tool's own witness, posed at
                                                                   omega tau = 1 by the Bode tool's own
                                                                   overrides (bodeMath), read by its reader

  NO PHYSICS HERE.  Every number is a column of an engine trajectory or a KPI.
  The sums of moles, the slopes, the covered fraction and the amplitude ratio
  are the page's arithmetic on them, and the tool marks them so.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import {
  BODE_WITNESS, WITNESS_TAU_S, bodeOverrides, bodeSweepGrid, readMeasuredPoint, toDeg,
  SAMPLING_PHASE_BIAS_RAD, firstOrderLagResponse,
} from "./bodeMath.js";

export const TANK_IMPOSED_CASE = "ctrl/ctrl25_tank_imposed_outflow_step";
export const TANK_VALVE_CASE = "ctrl/ctrl24_tank_two_feeds_step";
export const TANK_TRACER_CASE = "ctrl/ctrl26_tank_tracer_step";
export const TANK_BODE_CASE = BODE_WITNESS;
/** The step times the cases declare (held to their dictionaries by a test), s. */
export const IMPOSED_T_STEP = 600;
export const TRACER_T_STEP = 300;

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The Bode tool's point at omega tau = 1 (the middle of its 7-point grid). */
const BODE_GRID = bodeSweepGrid(WITNESS_TAU_S, 7, 0.1, 10);
export const BODE_POINT = BODE_GRID[3]!;
export const BODE_OVERRIDES = bodeOverrides(BODE_POINT, WITNESS_TAU_S);

interface Traj { t: number[]; vars: { [k: string]: number[] } }
const traj = (r: RunResult | null | undefined): Traj | null => (r?.trajectory ?? null);
/** Index of the row at time t (exact match of the written grid), or -1. */
const rowAt = (tr: Traj, t: number): number => tr.t.findIndex((x) => Math.abs(x - t) < 1e-6);
const col = (tr: Traj, name: string, t: number): number | null => {
  const i = rowAt(tr, t); const v = tr.vars[name]; return i < 0 || !v ? null : fin(v[i]);
};

export interface TankRow { t: number; n: number; level: number; fIn: number; fOut: number }

/** ENGINE columns of a tank run at the written times; PAGE: the moles held, n = n_ethanol + n_water. */
export function tankRows(r: RunResult | null | undefined, times: readonly number[]): TankRow[] | null {
  const tr = traj(r); if (!tr) return null;
  const out: TankRow[] = [];
  for (const t of times) {
    const e = col(tr, "tank.n_ethanol", t), w = col(tr, "tank.n_water", t), h = col(tr, "tank.level", t);
    const fi = col(tr, "tank.F_in", t), fo = col(tr, "tank.F_out", t);
    if (e === null || w === null || h === null || fi === null || fo === null) return null;
    out.push({ t, n: e + w, level: h, fIn: fi, fOut: fo });
  }
  return out;
}

/** ENGINE: every written row of a tank run, for the curves (a repeated last time is kept once). */
export function tankSeries(r: RunResult | null | undefined): TankRow[] | null {
  const tr = traj(r); if (!tr) return null;
  return tankRows(r, tr.t.filter((t, i) => i === 0 || t > tr.t[i - 1]! + 1e-6));
}
/** The fraction of the tracer step covered at every written time from the step on: ENGINE inventory, PAGE fraction. */
export function coveredSeries(r: RunResult | null | undefined): { t: number; covered: number }[] | null {
  const tr = traj(r), f = tracerFacts(r); if (!tr || !f) return null;
  const n = tr.vars["reactor.n_compB"]!;
  return tr.t.map((t, i) => ({ t: t - f.tStep, covered: (n[i]! - f.n0) / (f.nInf - f.n0) })).filter((p) => p.t >= 0);
}

export const IMPOSED_TIMES = [0, 600, 1200, 1800, 2400, 3000] as const;
export const VALVE_TIMES = [0, 600, 1200, 1800, 2400, 3000, 6000] as const;

/** PAGE: the slope of the moles held between two rows, kmol/s. */
export const molesSlope = (a: TankRow, b: TankRow): number => (b.n - a.n) / (b.t - a.t);

export interface TracerFacts {
  /** ENGINE: moles of carrier and tracer at t = 0, the throughput after the step, the tracer fraction in the feed after it */
  N: number; n0: number; F: number; zInFinal: number; tStep: number;
  /** PAGE: residence time N/F, s */
  tau: number;
  /** PAGE: the new steady tracer inventory, N z_in */
  nInf: number;
  /** ENGINE: the tracer held one tau after the step, and at the end */
  nAtTau: number; tAtTau: number; nEnd: number; tEnd: number;
  /** PAGE: the fraction of the step covered one tau after it, and at the end */
  coveredTau: number; coveredEnd: number;
}

export function tracerFacts(r: RunResult | null | undefined): TracerFacts | null {
  const tr = traj(r); if (!tr) return null;
  const nA0 = col(tr, "reactor.n_compA", 0), nB0 = col(tr, "reactor.n_compB", 0);
  const last = tr.t[tr.t.length - 1]!;
  const F = col(tr, "reactor.F_in", last), z = col(tr, "reactor.z_in_compB", last), nEnd = col(tr, "reactor.n_compB", last);
  if (nA0 === null || nB0 === null || F === null || z === null || nEnd === null) return null;
  const N = nA0 + nB0, tau = N / F, tAtTau = TRACER_T_STEP + tau;
  const nAtTau = col(tr, "reactor.n_compB", tAtTau);
  if (nAtTau === null) return null;
  const nInf = N * z;
  return {
    N, n0: nB0, F, zInFinal: z, tStep: TRACER_T_STEP, tau, nInf, nAtTau, tAtTau, nEnd, tEnd: last,
    coveredTau: (nAtTau - nB0) / (nInf - nB0), coveredEnd: (nEnd - nB0) / (nInf - nB0),
  };
}

export interface BodeFacts {
  wtau: number; omegaRadS: number;
  /** ENGINE (the Bode tool's reader): amplitude ratio and phase, degrees */
  ar: number; phaseDeg: number; residual: number;
  /** PAGE: the continuous first-order law at the same omega tau */
  arLaw: number; phaseLawDeg: number;
  /** PAGE: the zero-order-hold bias, degrees (a constant of the Bode tool) */
  biasDeg: number;
}

export function bodeFacts(r: RunResult | null | undefined): BodeFacts | null {
  const m = readMeasuredPoint(r?.kpis, BODE_POINT);
  if (!m) return null;
  const law = firstOrderLagResponse(WITNESS_TAU_S, m.omegaRadS);
  return {
    wtau: m.wtau, omegaRadS: m.omegaRadS, ar: m.amplitudeRatio, phaseDeg: toDeg(m.phaseRad), residual: m.residual,
    arLaw: law.mag, phaseLawDeg: toDeg(law.phaseRad), biasDeg: toDeg(SAMPLING_PHASE_BIAS_RAD),
  };
}
