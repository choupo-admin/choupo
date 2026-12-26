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
  vacuumSystemFacts -- what the chapter `vacuum-system` (BACKLOG C777) says and
  draws.  THE ENGINE'S: vacuumSystemTable.json, native runs recorded by
  bin/curate/c777_vacuum_rows.py from tutorials/steady/hydraulics/vacuum01 and
  vacuum02.  THE PAGE'S: the saturation formula, the choked hole, the pressure
  rise, the pressure of the water at a condenser, the barometric leg, money per
  hour; every function marked `page`.  DECLARED: the leak of 10.04 kg/h, three
  efficiencies equal in every stage, 0.40 and 0.70 for the pumps, 8000 h/year.
\*---------------------------------------------------------------------------*/

import table from "./vacuumSystemTable.json";

import { k as grouped } from "./effluentTreatmentFacts.js";
export { f, g } from "./effluentTreatmentFacts.js";
/** A number in groups of three; the space inside it does not break at the end of a line. */
export const k = (v: number, n = 3): string => grouped(v, n).replace(/\s/g, "\u202f");

// ---- the engine's rows ------------------------------------------------------------------------------

export const CASE = table.case, STREAM = table.case.streams, AIR = table.air, COST = table.cost, HAND = table.hand, PROPS = table.props, PUMP = table.pump, OFF = table.offDesign;
export type Vent = (typeof table.vent)[number];
export type Split = { p: number; steam1: number; steam2: number; total: number; kW: number | null; condensed: number | null };
export type Deep = (typeof table.deep)[number];
export type Off = (typeof table.offDesign)[number];
export type Train = { pressures: number[]; steam: number[]; total: number; share: number[]; pZero: number[]; duty: (number | null)[]; condensed: (number | null)[]; after: number };
export const VENT: readonly Vent[] = table.vent, SPLIT: readonly Split[] = table.split.cooled, BARE: readonly Split[] = table.split.bare, DEEP: readonly Deep[] = table.deep;
export const TRAINS = table.trains as Record<"one" | "twoBare" | "two" | "threeBare" | "three", Train>;
export const STEAM = table.steam, ONE_STAGE = table.oneStage, WARM = table.split.warm, SHIPPED = table.shipped;
export const vent = (t: number): Vent => VENT.find((r) => r.t === t)!;
export const split = (p: number, cooled = true): Split => (cooled ? SPLIT : BARE).find((r) => r.p === p)!;
export const deep = (...p: number[]): Deep => DEEP.find((r) => r.pressures.join() === p.join())!;
/** The leak states with the vent condenser at 303 K; `warm` is the one at 308 K. */
export const LEAKS: readonly Off[] = OFF.filter((r) => r.tVent === 303);
export const leak = (air: number): Off => LEAKS.find((r) => r.air === air)!;
export const LEAK_WARM: Off = OFF.find((r) => r.tVent === 308)!;
export const money = (key: string): (typeof table.cost.rows)[number] => COST.rows.find((r) => r.key === key)!;
export const psat = (t: 303 | 308 | 313 | 318): number => PROPS.psat[t];

// ---- constants of the page -----------------------------------------------------------------------------

export const ATM = 101325, R = 8.31446, G = 9.81, MW = AIR.waterMolarMass, P_COL = STREAM.overhead.p, P_MID = 37000;
export const BEST_SPLIT: Split = SPLIT.reduce((a, b) => (b.total < a.total ? b : a));
export const BEST_DEEP: Deep = DEEP.filter((r) => r.pressures.length === 2).reduce((a, b) => (b.total < a.total ? b : a));

// ---- page arithmetic -------------------------------------------------------------------------------------

/** page: moles of vapor carried by one mole of air that leaves saturated. */
export const carried = (ps: number, p = P_COL): number => ps / (p - ps);
/** page: volume of n kmol/h of a perfect gas, m3/h. */
export const volume = (kmol: number, t: number, p: number): number => kmol * 1000 * R * t / p;
/** page: the load of an air flow (kg/h) that leaves a condenser holding the water fraction y. */
export const loadOf = (airKg: number, y: number): { air: number; water: number; kg: number; kmol: number } => {
  const air = airKg / AIR.kg * AIR.kmol, water = air * y / (1 - y);
  return { air, water, kg: airKg + water * MW, kmol: air + water };
};
/** page: energy cost of a vent temperature, EUR/h: the steam of both stages and the cooling of the three condensers after the main one. */
export const ventCost = (r: Vent): number => (r.steam1 + r.steam2) * COST.eurPerKgSteam + r.coolEurh;
/** page: hours of a year at the declared rate. */
export const yearly = (eurh: number): number => eurh * COST.hours;
/** page: partial pressure of the water in what stage 1 delivers. */
export const waterPressure = (steam1: number, p: number, waterIn = STREAM.load.kmol * STREAM.load.water): number => { const w = waterIn + steam1 / MW; return p * w / (w + AIR.kmol); };
/** page: water (kmol/h) that the air keeps when it leaves a condenser at pressure p. */
export const kept = (ps: number, p: number): number => AIR.kmol * carried(ps, p);
/** page: kg/h of steam that a condenser at saturation pressure ps takes out behind stage 1. */
export const condensable = (steam1: number, ps: number, p: number): number => Math.max(0, STREAM.load.kmol * STREAM.load.water + steam1 / MW - kept(ps, p)) * MW;
/** page: rise of pressure in Pa/s of a closed vessel for a leak in kg/h. */
export const rise = (kgh: number, m3: number, t = HAND.t0): number => kgh / 3.6 / 1000 / HAND.airMolarMass * R * t / m3;
/** page: leak in kg/h from a rise in Pa/s. */
export const leakFrom = (paPerS: number, m3: number, t = HAND.t0): number => paPerS * m3 / (R * t) * HAND.airMolarMass * 3600;
/** page: ideal choked hole, mm2, for a leak in kg/h. */
export const hole = (kgh: number): number => kgh / HAND.kghPerMm2;
/** page: share of the choked flow that passes when the pressure inside is p (1 below the critical pressure). */
export const flowShare = (p: number): number => {
  const c = HAND.k, r = Math.max(p, HAND.criticalPa) / ATM, phi = (x: number): number => Math.sqrt(x ** (2 / c) - x ** ((c + 1) / c));
  return phi(r) / phi(HAND.criticalPa / ATM);
};
/** page: height of the water column that lets a vessel at pressure p drain to the atmosphere, m. */
export const leg = (p: number): number => (ATM - p) / PROPS.rhoWater313 / G;
/** page: equal pressure ratios in two stages. */
export const EQUAL = Math.sqrt(P_COL * ATM);
/** page: equal pressure ratios in three stages from 20 mbar. */
export const EQUAL_DEEP = 2000 * (ATM / 2000) ** (1 / 3);
/** page: kg of steam per kg of the load of the case. */
export const perLoad = (steam: number): number => steam / STREAM.load.kg;
/** page: p-xylene in place of water in the vent at 303 K. */
export const XYLENE = (() => { const n = carried(PROPS.psatXylene303), kmol = n * AIR.kmol; return { n, kmol, kg: kmol * PROPS.xyleneMolarMass }; })();
/** page: heat of the steam of the case, kW. */
export const STEAM_KW = CASE.steam * COST.steamHeatKJkg / 3600;
