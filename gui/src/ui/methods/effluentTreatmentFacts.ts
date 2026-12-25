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
  effluentTreatmentFacts -- what the chapter `effluent-treatment` (BACKLOG
  C206) says and draws.  THE ENGINE'S: effluentTreatmentTable.json, native runs
  recorded by bin/curate/c206_effluent_rows.py.  THE PAGE'S: stoichiometry,
  balances, Kremser's equation, the steady state of the basin and the settler,
  every function marked `page`.  QUOTED: the limits of one EU decision, and the
  kinetic values of one training deck (in the table as `deck`).
\*---------------------------------------------------------------------------*/

import table from "./effluentTreatmentTable.json";

/** n significant digits, true minus sign. */
export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
/** A whole number of n significant digits with a thin space between the thousands. */
export const k = (v: number, n = 3): string => String(Math.round(Number(v.toPrecision(n)))).replace(/\B(?=(\d{3})+$)/g, "\u2009");
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
/** a × 10ⁿ. */
export const sci = (v: number, n = 2): string => { const [m, e] = v.toExponential(n - 1).split("e"); return `${m} × 10${Number(e) < 0 ? "⁻" : ""}${[...String(Math.abs(Number(e)))].map((c) => SUP[Number(c)]).join("")}`; };

// ---- the engine's rows ------------------------------------------------------------------------------

export type Family = "water" | "brine" | "gas";
export interface Boundary { case: string; stream: string; family: Family; t: number; vf: number; kmol: number; kg: number; water: number; species: Record<string, number>; unwanted: number }
export const STREAMS = table.streams as unknown as readonly Boundary[];
export const boundary = (c: string, s: string): Boundary => STREAMS.find((r) => r.case === c && r.stream === s)!;
export const ANILINE = boundary("aniline01_gas_phase", "wasteWater"), ACETONE = boundary("acetonePlant", "waterProduct"), SUGAR = boundary("ChemicalPlantTutorial", "Purge"), SEA = boundary("swro01_campoDalias", "spentBrine");
export const PRODUCT = table.aniline;

export interface Dose { dose: number; pH: number; kW: number }
export type AcidKind = "strong" | "mixed";
export const NEUTRAL: Readonly<Record<AcidKind, readonly Dose[]>> = table.neutral;
export const doseRow = (kind: AcidKind, dose: number): Dose => NEUTRAL[kind].find((r) => r.dose === dose)!;

export type StripRow = (typeof table.strip)[number];
export const STRIP: readonly StripRow[] = table.strip;
export const strip = (gas: number, stages: number): StripRow => STRIP.find((r) => r.gas === gas && r.stages === stages)!;
export const STILL = table.still, CALCITE = table.calcite, THICKENER = table.thickener;

export interface Basin { age: number; feed: number; volume: number; S: number; X: number; oxygen: number; sludge: number; days: number }
export const BASIN: readonly Basin[] = table.basin;
export const STRENGTH: readonly Basin[] = [...table.strength, ...table.basin.filter((r) => r.age === 5)].sort((a, b) => a.feed - b.feed);
export const basin = (age: number): Basin => BASIN.find((r) => r.age === age)!;
export const DECK = table.deck, KIN = table.kinetics;
/** Flow through the basin, m3/h, and its feed, mg COD/L. */
export const FLOW = table.flow, FEED = BASIN[0]!.feed;

// ---- quoted: Commission Implementing Decision (EU) 2016/902, annex, section 3.4 ----------------------------

export const LIMITS = { codLow: 30, codHigh: 100, codExtended: 300, codLoad: 10, tssLow: 5, tssHigh: 35, tssLoad: 3.5, abatement: 0.9 } as const;
/** Declared: hours of operation in a year. */
export const HOURS = 8000;

// ---- section 2: oxygen demand --------------------------------------------------------------------------------

export const M_O2 = 31.998, M_NAOH = 39.997, M_HCL = 36.458, M_WATER = 18.015, M_PROPANOL = 60.096, M_CELLS = 113.115;
/** page: grams of oxygen that one gram burns: C6H7N + 7 O2 -> 6 CO2 + 2 H2O + NH3; C3H8O + 4.5 O2 -> 3 CO2 + 4 H2O; C5H7NO2 + 5 O2 -> 5 CO2 + 2 H2O + NH3. */
export const COD_ANILINE = 7 * M_O2 / PRODUCT.mwAniline, COD_PROPANOL = 4.5 * M_O2 / M_PROPANOL, COD_CELLS = 5 * M_O2 / M_CELLS;
/** kg/m3: water at 25 °C, from the run of the thickener.  A waste water is quoted at the temperature of its sample. */
export const RHO = THICKENER.rhoL;
export interface Water { kg: number; m3: number; organic: number; load: number; cod: number }
const water = (kg: number, organic: number, ratio: number): Water => ({ kg, m3: kg / RHO, organic, load: organic * ratio, cod: 1e6 * organic * ratio / (kg / RHO) / 1000 });
/** page: the aniline water and the acetone plant's water: kg/h, m3/h, kg/h of organic, kg/h of oxygen demand, mg/L of oxygen demand. */
export const W_ANILINE = water(ANILINE.kg, ANILINE.species.aniline!, COD_ANILINE), W_ACETONE = water(ACETONE.kg, ACETONE.species.isopropanol!, COD_PROPANOL);
/** page: the part of the load that has to be removed to go from `inlet` to `limit`. */
export const needed = (inlet: number, limit: number): number => 1 - limit / inlet;
export const perYear = (kgPerHour: number): number => kgPerHour * HOURS / 1000;

// ---- section 4: neutralization ---------------------------------------------------------------------------------

/** kg/h of the mixed water at the full dose. */
export const NEUTRAL_KG = table.neutralKg;
/** page: mol/L of salt in the mixed water: 1 kmol/h in the measured mass at the density of water. */
export const SALT = 1 / (table.neutralKg / RHO);
/** page: the part of the dose that moves a strong acid from pH `pH` to 7: free acid (or base) over the salt. */
export const doseGap = (pH: number): number => 10 ** (pH < 7 ? -pH : pH - 14) / SALT;
export const HEAT = -doseRow("strong", 1).kW * 3.6;       // kJ per mol of water formed (kW at 1 kmol/h)
export const WARMING = HEAT * SALT / 4.18;                // K, in 1 L of water
export const REAGENT = M_NAOH / M_HCL;

// ---- section 5: stripping -------------------------------------------------------------------------------------------

export const LIQUID = 100, NH3_IN = 5;                    // kmol/h, the specification of the case
export const K_NH3 = STRIP[0]!.K;
export const factor = (gas: number, K = K_NH3, liquid = LIQUID): number => K * gas / liquid;
/** page: Kremser's equation for a clean gas: the part of the solute that stays in the liquid after N ideal stages. */
export const kremserLeft = (S: number, N: number): number => (Math.abs(S - 1) < 1e-9 ? 1 / (N + 1) : (S - 1) / (S ** (N + 1) - 1));
/** page: ideal stages that leave the part `left` in the liquid. */
export const kremserStages = (S: number, left: number): number => Math.log((S - 1) / left + 1) / Math.log(S) - 1;
export const removed = (r: StripRow): number => 1 - r.left / NH3_IN;
/** page: heat that the ammonia took from the two streams, kW: 100 kmol/h of water-like liquid and the gas, both from 330 K (75.3 and 29.1 J/(mol K)). */
export const heatOfDesorption = (r: StripRow): number => (LIQUID * 75.3 * (330 - r.tOut) + r.gas * 29.1 * (330 - r.tGas)) / 3600;
/** page: water that would leave in the gas if it left saturated, kmol/h, and the heat its evaporation takes, kW (43.3 kJ/mol near 42 °C). */
export const EVAPORATION = (() => { const r = strip(100, 6), y = STILL.kWaterGas, dry = r.gas + NH3_IN - r.left, w = dry * y / (1 - y); return { water: w, kW: w * 43.3 / 3.6 }; })();
export const NH3_CARRIED = (NH3_IN - strip(100, 6).left) * strip(100, 6).mwNH3;

/** page: open steam on the aniline water at its boiling point, at a stripping factor of 1.5.  The steam is condensed and its water layer returns to the
 *  top of the tower, so the liquid is the feed plus the steam: S = K V/(F + V).  That layer comes back saturated with aniline, as the feed is.  All the
 *  steam leaves in the end with the treated water, which holds the part STRENGTH_LEFT of the strength it had. */
export const S_STEAM = 1.5, STRENGTH_LEFT = 0.01;
export const STEAM = (() => {
  const feed = PRODUCT.waste.water + PRODUCT.waste.aniline, V = S_STEAM * feed / (STILL.kBoil - S_STEAM), kg = V * M_WATER, sat = W_ANILINE.organic / W_ANILINE.kg;
  const m3 = W_ANILINE.m3 + kg / RHO, lost = STRENGTH_LEFT * W_ANILINE.organic * m3 / W_ANILINE.m3, back = W_ANILINE.organic - lost, top = back + kg * sat / (1 - sat);
  return { feed, V, L: feed + V, kg, m3, lost, back, perKg: kg / back, sat, condensate: top / (kg + top), n1: Math.ceil(kremserStages(S_STEAM, STRENGTH_LEFT)), nLimit: Math.ceil(kremserStages(S_STEAM, LIMITS.codHigh / W_ANILINE.cod)) };
})();
/** page: moles of cold gas per mole of water for the same stripping factor at 40 °C. */
export const COLD_GAS = S_STEAM / STILL.kCold;

// ---- section 6: a solid ------------------------------------------------------------------------------------------------

/** page: mg of calcium per kg of water, before and after, and g of calcite per kg of water. */
export const CALCIUM = { before: 1e6 * CALCITE.in * CALCITE.mwCa / CALCITE.waterKg, after: 1e6 * CALCITE.dissolved * CALCITE.mwCa / CALCITE.waterKg, solid: 1e6 * CALCITE.solid * CALCITE.mwCa / CALCITE.waterKg, calcite: CALCITE.solid * CALCITE.mw, removed: CALCITE.solid / CALCITE.in };
/** page: liters per hour of sludge that hold the calcite at the underflow strength of the thickener. */
export const SLUDGE_L = 1000 * CALCIUM.calcite / THICKENER.under;

// ---- sections 7 and 8: the basin --------------------------------------------------------------------------------------------

/** page: net growth rate of the organisms at a substrate S (mg/L), 1/d. */
export const growth = (S: number): number => KIN.muMax * S / (KIN.Ks + S) - KIN.decay;
/** page: hours in which the organisms double at S. */
export const doubling = (S: number): number => 24 * Math.LN2 / growth(S);
/** page: hours in which a stirred tank of `age` days loses half of what does not grow. */
export const halving = (age: number): number => 24 * Math.LN2 * age;
/** page: the residence time below which nothing can stay, d. */
export const washout = (feed: number): number => 1 / growth(feed);
export const T_WASHOUT = washout(FEED);
/** page: substrate left at a sludge age t (d), mg/L, and organisms at that age in a tank WITHOUT a settler. */
export const leftAt = (t: number): number => KIN.Ks * (1 + KIN.decay * t) / (t * (KIN.muMax - KIN.decay) - 1);
export const biomassAt = (t: number, feed = FEED): number => KIN.Y * (feed - leftAt(t)) / (1 + KIN.decay * t);
/** page: what arrives and what leaves, kg COD/h. */
export const arrives = (r: Basin): number => r.feed * FLOW / 1000;
export const closes = (r: Basin): number => arrives(r) - r.S * FLOW / 1000 - r.oxygen - r.sludge;
/** page: kg of oxygen and kg COD of sludge per kg of COD removed. */
export const oxygenShare = (r: Basin): number => r.oxygen / (r.oxygen + r.sludge);
/** Declared, inside the range 1500 to 3000 mg/L of the deck: organisms held in the basin by the settler, mg/L of volatile solids. */
export const X_HELD = 2500;
/** page: the settler.  The same organisms at X_HELD: kg COD, kg of volatile solids, m3, hours. */
export const settler = (r: Basin): { cod: number; vss: number; m3: number; hours: number; days: number } => {
  const cod = r.X * r.volume / 1000, vss = cod / DECK.oxygenPerVss, m3 = 1000 * vss / X_HELD; return { cod, vss, m3, hours: m3 / FLOW, days: r.volume / FLOW / 24 };
};
/** page: load of oxygen demand per day and per kg of volatile solids, 1/d. */
export const loading = (r: Basin): number => 24 * arrives(r) / settler(r).vss;

// ---- section 9: the aniline water, step by step --------------------------------------------------------------------------------

/** Read: the culture of Wang, Mao and Wu (2003) degraded aniline up to this concentration, mg/L. */
export const CULTURE = 500;
/** page: aniline and oxygen demand after the steam; the basin at a sludge age of 5 d with the rates of sewage. */
export const PATH = (() => {
  const cod = W_ANILINE.cod * STRENGTH_LEFT, load = STEAM.lost * COD_ANILINE, S = leftAt(5), taken = load * (1 - S / cod), share = oxygenShare(basin(5)), sludge = taken * (1 - share);
  return { aniline: cod / COD_ANILINE, cod, load, S, oxygen: taken * share, sludge, vss: sludge / DECK.oxygenPerVss, m3: 1000 * 24 * 5 * sludge / DECK.oxygenPerVss / X_HELD, solids: LIMITS.tssHigh * DECK.oxygenPerVss };
})();
/** page: the same basin fed with the water as it leaves the plant. */
export const RAW = (() => { const s = oxygenShare(basin(5)), taken = W_ANILINE.load; return { aniline: W_ANILINE.cod / COD_ANILINE, oxygen: taken * s, m3: 1000 * 24 * 5 * taken * (1 - s) / DECK.oxygenPerVss / X_HELD }; })();
/** page: what one kilogram of aniline costs when it is burned in a basin at 5 d: kg of oxygen and kg of dry organisms. */
export const BURNED = { oxygen: COD_ANILINE * oxygenShare(basin(5)), vss: COD_ANILINE * (1 - oxygenShare(basin(5))) / DECK.oxygenPerVss };
export const DILUTION = W_ANILINE.cod / LIMITS.codHigh;
