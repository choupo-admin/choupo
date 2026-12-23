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
  freezeDryingFacts -- what the chapter `freeze-drying` (BACKLOG C1034) says
  and draws.  THE ENGINE'S: the sublimation line of phase01_water_full and the
  record of water, in freezeDryingTable.json (written by
  bin/curate/c1034_freeze_drying_rows.py), and the heat capacities of steam and
  air recorded for the Laval nozzle (lavalNozzle.ts, ENGINE_GAS).  THE
  LITERATURE'S: `SOURCE`, each value with its place.  THE PAGE'S: every function
  marked `page`.  The choked flow is `chokedMassFlow` of lavalNozzle.ts; no
  second formula is written here.
\*---------------------------------------------------------------------------*/

import table from "./freezeDryingTable.json";
import {
  ENGINE_GAS, RECORD_MW, R_GAS, areaRatio, chokedMassFlow, criticalPressureRatio, gammaOfCp, machFromPressure,
} from "./lavalNozzle.js";

export const ICE_CASE = table.case;
export interface IceRow { T: number; P: number; P_law: number }
export const ICE_ROWS: readonly IceRow[] = table.ice;
export const TRIPLE = ICE_ROWS[ICE_ROWS.length - 1]!;
/** The recorded row nearest to a temperature in °C. */
export const iceNear = (t: number): IceRow =>
  ICE_ROWS.reduce((a, r) => (Math.abs(celsius(r.T) - t) < Math.abs(celsius(a.T) - t) ? r : a));

export const g = (v: number | null | undefined, n = 3): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
export const celsius = (T: number): number => T - 273.15;
/** A temperature in °C, one decimal, with a true minus sign. */
export const deg = (T: number): string => celsius(T).toFixed(1).replace("-", "−");
/** A whole number with thin spaces between thousands. */
export const big = (v: number, n = 3): string => Number(v.toPrecision(n)).toLocaleString("en-US", { maximumFractionDigits: 0 }).replace(/,/g, "\u202f");

/** Values read in the literature. */
export const SOURCE = {
  /** kg/(h m2): conventional maximum sublimation rate (Marchisio et al. 2018, section 3.4). */ rate: 1,
  /** m2 and number of shelves of the industrial dryer of the same section. */ area: 54, shelves: 17,
  /** Total pressure at the outlet of the condenser, Pa (same section). */ condenser: 4,
  /** Usual range of the chamber pressure, mTorr (Patel and Pikal 2011). */ chamber_mTorr: [50, 200] as const,
  /** Pilot dryer (Barresi et al. 2018, section 4.1.3 and Figure 7): usual nitrogen flow in primary drying, kg/s;
   *  and the pair that gives its water flow, a nitrogen flow of 1.2e-5 kg/s being 12 % of the sublimation. */
  bleed: 3.2e-7, bleedHigh: 1.2e-5, bleedHighShare: 0.12,
  /** Share of inert gas in the flow of the simulations with nitrogen, by mass (Marchisio et al. 2018, section 3.3). */ inertShare: 0.05,
} as const;
/** Pascals in one millitorr: 101325/760/1000. */
export const PA_PER_MTORR = 101325 / 760000;

/** The dryer followed in the chapter: two ice temperatures of the recorded line and one chamber pressure. */
export const PRODUCT = iceNear(-34);
export const COIL = iceNear(-60);
export const CHAMBER = 10;

const MW = table.MW, k = ENGINE_GAS.steam.gamma[0]!;
export const K_STEAM = k;
/** The heat-capacity ratio is the recorded one at this temperature, the lowest of that record. */
export const T_K_STEAM = 300;

/** `page`: volume of one kilogram of a perfect gas, m3/kg. */
export const specificVolume = (T: number, P: number, mw = MW): number => R_GAS * T / (mw / 1000 * P);
/** `page`: volume of one kilogram of ice, m3/kg, from the molar volume of the record. */
export const ICE_VOLUME = table.molarVolumeIce / (MW / 1000);

/** `page`: nitrogen per kilogram of water sublimed in the pilot dryer. */
export const GAS_PER_WATER = SOURCE.bleed / (SOURCE.bleedHigh / SOURCE.bleedHighShare);
/** `page`: mole fraction of nitrogen in the gas for a mass of nitrogen per mass of water. */
export function gasMoles(w: number): number { const r = w * MW / RECORD_MW["N2"]!; return r / (1 + r); }
export const AIR_MW = ENGINE_GAS.air.MW;
/** `page`: what the pump swallows per kilogram of water with a condenser before it: the nitrogen, saturated with the vapor of the ice on the coils. */
export function pumpLoad(coil: IceRow = COIL): { pGas: number; volume: number; water: number } {
  const pGas = SOURCE.condenser - coil.P;
  return { pGas, volume: GAS_PER_WATER * specificVolume(coil.T, pGas, RECORD_MW["N2"]!), water: GAS_PER_WATER * (coil.P / pGas) * (MW / RECORD_MW["N2"]!) };
}

/** `page`: cross-section of a duct of diameter D, m2. */
export const ductArea = (D: number): number => Math.PI * D * D / 4;
/** Largest flow of vapor through a duct, kg/s: a sonic throat fed from rest at the chamber pressure and the temperature of the ice. */
export const maxFlow = (P: number, D: number, T = PRODUCT.T): number => chokedMassFlow(k, P, T, MW, ductArea(D));
/** Condenser pressure below which the duct is choked, over the chamber pressure. */
export const CRITICAL = criticalPressureRatio(k);
/** Flow at a condenser pressure, kg/s: isentropic up to the sonic throat, constant below it. */
export function flowAt(Pc: number, P: number, D: number): number {
  const r = Pc / P;
  if (r >= 1) return 0;
  return maxFlow(P, D) * (r <= CRITICAL ? 1 : 1 / areaRatio(machFromPressure(r, k), k));
}
/** `page`: drying area, m2, that a flow in kg/s serves at the conventional sublimation rate. */
export const areaServed = (flow: number): number => flow * 3600 / SOURCE.rate;
/** `page`: chamber pressure, Pa, at which a duct passes the vapor of a drying area; the flow is proportional to the pressure. */
export const pressureNeeded = (area: number, D: number): number => area * SOURCE.rate / 3600 / maxFlow(1, D);
/** `page`: diameter, m, of the duct that passes the vapor of a drying area at a chamber pressure; the flow goes with the square. */
export const diameterNeeded = (area: number, P: number): number => Math.sqrt(area * SOURCE.rate / 3600 / maxFlow(P, 1));

export const DUCT_KNOB = {
  id: "ductDiameter", label: "diameter of the duct", unit: "m", min: 0.1, max: 1.2, step: 0.05, def: 0.7,
  why: "the open section of the duct, the valve left out; the chamber pressures of the three lines stay as they are",
} as const;

/** `page`: water carried by a choked duct when a share w (by mass) of the flow is air, over that of vapor alone.
 *  The mixture has the mole-average heat capacity and molar mass of the two recorded gases. */
export function withAir(w: number, P = CHAMBER, D: number = DUCT_KNOB.def): { moles: number; total: number; water: number } {
  const air = ENGINE_GAS.air, st = ENGINE_GAS.steam;
  const na = w / air.MW, nw = (1 - w) / st.MW, y = na / (na + nw);
  const cp = y * air.cp[0]! + (1 - y) * st.cp[0]!, M = y * air.MW + (1 - y) * st.MW;
  const total = chokedMassFlow(gammaOfCp(cp), P, PRODUCT.T, M, ductArea(D)) / chokedMassFlow(gammaOfCp(st.cp[0]!), P, PRODUCT.T, st.MW, ductArea(D));
  return { moles: y, total, water: total * (1 - w) };
}

/** `page`: the logarithm of the stagnant layer at the coils, ln(gas pressure at the ice / gas pressure outside),
 *  for a mole share y of gas outside the layer at the total pressure of the condenser. */
export function layer(y: number, coil: IceRow = COIL): { bulk: number; atIce: number; log: number } {
  const bulk = y * SOURCE.condenser, atIce = SOURCE.condenser - coil.P;
  return { bulk, atIce, log: Math.log(atIce / bulk) };
}

/** `page`: rate of rise of the pressure of a closed chamber, Pa/s, for a flow in mol/s of gas into a volume V in m3. */
export const riseRate = (n: number, T: number, V: number): number => n * R_GAS * T / V;
/** `page`: mol/s of a mass flow of water in kg/h. */
export const molesOfWater = (kgh: number): number => kgh / 3600 / (MW / 1000);
