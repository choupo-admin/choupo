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
  condensingThroughAirFacts -- the numbers of the chapter `condensing-through-air`
  (BACKLOG C1062).  THE ENGINE'S: the cooling curves, the pure-steam condensers,
  the vapor pressures and the wet bulb in condensingThroughAirTable.json, and the
  diffusivity and molar volume of water vapor in air, read from the table of
  `diffusion-and-films`.  THE PAGE'S: the balance at the surface of the
  condensate, solved in bin/curate/c1062_condensing_rows.py because no unit of
  the engine has it, and every function marked `page` here.
\*---------------------------------------------------------------------------*/

import table from "./condensingThroughAirTable.json";
import { RECOMMENDED, WATER_AIR, e, f, g } from "./diffusionFilmsFacts.js";

export { e, f, g };

// ---- the rows ------------------------------------------------------------------------------------------

export type PressureId = "vacuum" | "bar";
export type FilmId = "0.3" | "1" | "3" | "10";
export type FeedId = keyof typeof table.curve.vacuum.feeds;
export interface Cell { y: number; Tdew: number; Ti: number; yi: number; q: number; ratio: number }

export const PRESSURES: readonly { id: PressureId; name: string }[] = [{ id: "vacuum", name: "0.1 bar" }, { id: "bar", name: "1 bar" }];
export const FILMS: readonly FilmId[] = ["0.3", "1", "3", "10"];
export const PURE = table.pure, CURVE = table.curve, BALANCE = table.balance, GAS = table.gas, WET = table.wetBulb, PSAT = table.psat;
export const VESSEL = table.measured.vessel, PLATE = table.measured.plate, REFUSAL = table.refusal, FEED = table.feed;
export const C = (T: number): number => T - 273.15;
/** A temperature in degrees Celsius, `d` decimals. */
export const tC = (T: number, d = 1): string => f(C(T), d);
export const pct = (v: number, d = 0): string => f(100 * v, d);

export const cells = (p: PressureId, film: FilmId): readonly Cell[] => BALANCE[p].cells[film];
export function cell(p: PressureId, film: FilmId, y: number): Cell {
  const c = cells(p, film).find((q) => Math.abs(q.y - y) < 1e-9); if (!c) throw new Error(`no recorded cell at ${y}`); return c;
}
/** The curve of a feed at one recorded temperature. */
export function cooled(p: PressureId, feed: FeedId, T: number): { condensed: number; vapor: number; steamPerAir: number | null; duty: number } {
  const c = CURVE[p], i = c.T.indexOf(T); if (i < 0) throw new Error(`no recorded row at ${T} K`);
  const q = c.feeds[feed]; return { condensed: q.condensed[i]!, vapor: q.vapor[i]!, steamPerAir: c.steamPerAir[i]!, duty: q.dutyMW[i]! };
}

// ---- vapor pressure and dew point ------------------------------------------------------------------------

/** page: vapor pressure between two recorded rows, ln p linear in 1/T, Pa. */
export function psat(T: number): number {
  const t = PSAT.T, i = Math.max(0, Math.min(t.length - 2, t.findIndex((q) => q > T) - 1)), s = (1 / T - 1 / t[i]!) / (1 / t[i + 1]! - 1 / t[i]!);
  return PSAT.p[i]! * (PSAT.p[i + 1]! / PSAT.p[i]!) ** s;
}
/** page: temperature at which the vapor pressure is p, K. */
export function boilingAt(p: number): number { let a = PSAT.T[0]!, b = PSAT.T[PSAT.T.length - 1]!; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (psat(m) < p) a = m; else b = m; } return (a + b) / 2; }
/** page: dew point of steam with a mole fraction y of air. */
export const dewPoint = (P: number, y: number): number => boilingAt((1 - y) * P);
/** page: mole fraction of air in the vapor that is left when a share s of the steam has condensed. */
export const airLeft = (y: number, s: number): number => y / (1 - (1 - y) * s);
/** page: share of the steam that is liquid when the vapor holds r moles of steam per mole of air. */
export const condensedAt = (y: number, r: number): number => 1 - (r * y) / (1 - y);

// ---- the gas film -----------------------------------------------------------------------------------------

/** Water vapor in air at the state used at each pressure; c D does not depend on the pressure. */
export const DIFF: Record<PressureId | "room", (typeof WATER_AIR)[number]> = { vacuum: WATER_AIR[1]!, bar: WATER_AIR[2]!, room: WATER_AIR[0]! };
export const cD = (p: PressureId | "room"): number => DIFF[p].D / DIFF[p].v;
/** page: thickness in meters of a recorded film. */
export const meters = (film: FilmId): number => Number(film) * 1e-3;
/** page: heat that arrives with the steam through the air, W/m2. */
export const brought = (p: PressureId, film: FilmId, yb: number, yi: number): number => (PURE[p].latent * cD(p) * Math.log(yi / yb)) / meters(film);
/** page: heat that the tube takes with its surface at T, W/m2. */
export const taken = (p: PressureId, T: number): number => PURE[p].U * (T - PURE[p].Tc);
/** page: largest change of the flux ratio, in points of percent, when the three omissions are put back, over the recorded cells. */
export const refinedShift = (p: PressureId): number => 100 * Math.max(...FILMS.flatMap((k) => cells(p, k).map((c, i) => Math.abs(BALANCE[p].refined[k][i]! - c.ratio))));

/** page: the recommended diffusivity of Marrero and Mason for water in air at 1 atm, as a power law through its two recorded rows. */
export function recommended(T: number): number {
  const a = RECOMMENDED["298.15"]["water-air"].D, b = RECOMMENDED["448.15"]["water-air"].D; return a * (T / 298.15) ** (Math.log(b / a) / Math.log(448.15 / 298.15));
}
/** page: deviation of the estimate from it, %. */
export const estimateOff = (p: PressureId): number => 100 * ((DIFF[p].D * DIFF[p].P) / 101325 / recommended(DIFF[p].T) - 1);

// ---- held to a measurement ----------------------------------------------------------------------------------

export const VESSEL_2 = VESSEL.filter((r) => r.P < 3), VESSEL_4 = VESSEL.filter((r) => r.P > 3);
const mean = (v: readonly number[]): number => v.reduce((s, q) => s + q, 0) / v.length;
export const FILM_2 = mean(VESSEL_2.map((r) => r.delta)), FILM_4 = mean(VESSEL_4.map((r) => r.delta));
/** page: largest deviation of the coefficient that one film per pressure gives, as a fraction. */
export const vesselOff = Math.max(...VESSEL.map((r) => Math.abs(r.predicted / r.h - 1)));
export const mm = (d: number, n = 2): string => g(1e3 * d, n);

// ---- the vent ------------------------------------------------------------------------------------------------

export const R = 8.314462618, M_WATER = 18.015;
export const VENT_T: readonly number[] = [318, 317, 316, 314, 312, 310, 308, 306, 303, 300, 298, 293];
/** page: moles of air per second in a feed of the shipped flow with 1 % of air. */
export const AIR = 0.01 * FEED;
/** page: moles, volume (m3/s, 0.1 bar) and steam (kg/s) that leave with the air through a vent at T. */
export function vent(T: number): { moles: number; volume: number; steam: number; r: number } {
  const r = cooled("vacuum", "0.01", T).steamPerAir!; return { r, moles: AIR * (1 + r), volume: (AIR * (1 + r) * R * T) / PURE.vacuum.P, steam: (AIR * r * M_WATER) / 1000 };
}

// ---- the wet bulb ----------------------------------------------------------------------------------------------

const between = (key: "latent", T: number): number => { const t = PSAT.T, i = Math.max(0, t.findIndex((q) => q > T) - 1), s = (T - t[i]!) / (t[i + 1]! - t[i]!); return PSAT[key][i]! + s * (PSAT[key][i + 1]! - PSAT[key][i]!); };
/** page: the two sides of the wet-bulb balance, each times the film thickness of the vapor, W/m. */
export const WET_BALANCE = (() => {
  const Tg = WET.T + 273.15, Tw = WET.wetBulb + 273.15, P = 101325, yg = ((WET.RH / 100) * psat(Tg)) / P, yw = psat(Tw) / P, latent = between("latent", Tw), log = Math.log((1 - yg) / (1 - yw));
  return { yg, yw, latent, log, heat: (GAS.room.k * (Tg - Tw)) / WET.Lewis ** (1 / 3), vapor: latent * cD("room") * log };
})();
