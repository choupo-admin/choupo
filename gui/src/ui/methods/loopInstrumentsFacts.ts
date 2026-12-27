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
  loopInstrumentsFacts -- what the chapter `loop-instruments` (BACKLOG C1062)
  says and draws.  THE ENGINE'S: loopInstrumentsTable.json, closed loops with a
  small vessel between the reactor and its controller, recorded by
  bin/curate/c1062_instrument_rows.py.  THE PAGE'S: hand balances, the linear
  loop and the loop computed look by look, every function marked `page`.
  Temperatures in K, controller gains in kelvin of jacket per kelvin.
\*---------------------------------------------------------------------------*/

import table from "./loopInstrumentsTable.json";
import { FCP, HAND, f, g } from "./plantTestFacts.js";

export { FCP, HAND, f, g };

// ---- the engine's rows ---------------------------------------------------------------------------

export interface Stats { overshoot: number; seen: number; settles: number | null; iae: number; peak: number; peakSeen: number; low: number; high: number; dip: number | null }
export interface Spread { mean: number; sd: number; low: number; high: number }
export interface Noisy { T: Spread; pv: Spread; u: Spread; travel: number }

export const BASE = table.base, POCKETS = table.pockets, LINE = table.line, REMEDIES = table.remedies, WRONG = table.wrong;
export const NOISE = table.noise, FILTERS = table.filter, SAMPLING = table.sampling, SLOW_GENTLE = table.slowGentle, LIMITED = table.limits;
export const STEP = BASE.setpoint - BASE.T;

export const LAGS = [0, 5, 15, 30, 60, 120] as const;
export type Lag = (typeof LAGS)[number];
export const pocket = (tau: Lag): (typeof POCKETS)[number] => POCKETS.find((p) => p.tau === tau)!;
export const FILTER_LAGS = [0, 5, 15, 30] as const;
export type FilterLag = (typeof FILTER_LAGS)[number];
export const filterOf = (tau: FilterLag): (typeof FILTERS)[number] => FILTERS.find((p) => p.tau === tau)!;
export const REMEDY_IDS = ["tight", "gentle", "derivative"] as const;
export type RemedyId = (typeof REMEDY_IDS)[number];
export const wrongAt = (loss: number): (typeof WRONG.rows)[number] => WRONG.rows.find((r) => r.loss === loss)!;
export const samplingAt = (every: number): (typeof SAMPLING)[number] => SAMPLING.find((r) => r.every === every)!;
export const limitedAt = (high: number): (typeof LIMITED)[number] => LIMITED.find((r) => r.high === high)!;

/** page: the instants of the largest temperature and of the largest reading, s, on the record of one point every 2 s, with the reactor at the second. */
export function tops(tau: Lag): { reactor: number; reading: number; then: number } {
  const { T, pv, dt } = pocket(tau).curve, i = T.indexOf(Math.max(...T)), j = pv.indexOf(Math.max(...pv));
  return { reactor: i * dt, reading: j * dt, then: T[j]! };
}

// ---- the page's arithmetic -------------------------------------------------------------------------

/** page: first move of the jacket for the setpoint step, K. */
export const PUSH = BASE.tight * STEP;
/** page: holdup [kmol] and volume [mL] of a vessel with a residence time [s]; the reactor holds BASE.holdup in 1000 mL. */
export const holdupOf = (tau: number): number => tau * BASE.feed;
export const volumeOf = (tau: number): number => (1000 * holdupOf(tau)) / BASE.holdup;
/** page: reactor minus reading for a vessel that loses `loss` W/K to the room. */
export const readingError = (loss: number, reading = BASE.setpoint): number => (loss * (reading - WRONG.room)) / FCP;
/** page: with an integral time equal to the time constant of the reactor, controller and reactor together act as an integrator of this rate, 1/s. */
export const rate = (Kc: number): number => (BASE.K * Kc) / BASE.Ti;
/** How many times faster than the reactor by itself the loop of Example 1 may be asked to be. */
export const SPEEDS = [1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];
/** page: gain and response time of that loop; with the integral time equal to the time constant it closes the distance along one exponential. */
export const speedOf = (k: Speed): { Kc: number; lambda: number } => ({ Kc: k / BASE.K, lambda: BASE.tau / k });
/** page: the gap of the jacket that a heat loss of the pocket opens, turned into kelvin of reactor. */
export const hiddenBy = (jacket: number, before: number): number => BASE.K * (jacket - before);
const DEG = 180 / Math.PI;
/** page: angle in degrees by which n equal vessels of total residence time tau turn a wave of w rad/s; n = 0 stands for a true delay. */
export const turn = (w: number, tau: number, n: number): number => DEG * (n ? n * Math.atan((w * tau) / n) : w * tau);
/** page: amplitude ratio of the whole loop. */
export const comesBack = (w: number, Kc: number, tau: number, n: number): number => (rate(Kc) / w) * (n ? (1 + ((w * tau) / n) ** 2) ** (-n / 2) : 1);
/** page: frequency at which the instrument adds the second quarter turn; undefined when it never does. */
export const halfTurn = (tau: number, n: number): number | undefined => (n === 0 ? Math.PI / 2 / tau : n < 2 ? undefined : (n * Math.tan(Math.PI / 2 / n)) / tau);
/** page: gain that leaves a phase margin of 45 degrees with one vessel. */
export const marginGain = (tau: number): number => (Math.SQRT2 * BASE.Ti) / (BASE.K * tau);
/** page: overshoot (%) of the reading of the linear loop with one vessel: a second-order system. */
export function linearSeen(tau: number, Kc = BASE.tight): number { const z = 1 / (2 * Math.sqrt(rate(Kc) * tau)); return z >= 1 ? 0 : 100 * Math.exp((-Math.PI * z) / Math.sqrt(1 - z * z)); }
/** page: the reactor as one lag under a controller that looks every h seconds: the temperatures at the looks. */
export function looks(h: number, Kc: number, n: number): number[] {
  const a = Math.exp(-h / BASE.tau), out = [BASE.T]; let sum = 0;
  for (let k = 0; k < n; k++) {
    const T = out[k]!, e = BASE.setpoint - T, u = Math.min(BASE.jacket[1]! - BASE.feedFrom, Math.max(BASE.jacket[0]! - BASE.feedFrom, Kc * (e + sum / BASE.Ti)));
    sum += e * h; out.push(BASE.T + a * (T - BASE.T) + (1 - a) * BASE.K * u);
  }
  return out;
}
/** page: resolution of a signal of `bits` binary digits over a range. */
export const resolution = (range: number, bits = 12): number => range / (2 ** bits - 1);
