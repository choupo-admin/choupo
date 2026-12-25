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
  chemicalNetworkFacts -- the numbers of the chapter `chemical-network` (BACKLOG
  C139).  THE ENGINE'S, THE RECORDS' AND EUROSTAT'S: chemicalNetworkTable.json,
  written by bin/curate/c139_network_rows.py.  THE PAGE'S: unit values, recipes,
  the walk of a price, spreads, the line of the pair, the headers of the park and
  the placements, every function marked `page`.

  ROUNDED PUBLIC FIGURES.  Eurostat rounds a total that would show one firm and
  gives the base: the true figure lies within one base on either side.  A unit
  value made of such a figure keeps two digits here, carries its band, and is
  left out when the upper end of the band is more than twice the lower.
\*---------------------------------------------------------------------------*/

import table from "./chemicalNetworkTable.json";
import type { PanelKnob } from "./knobPanel.js";

export const g = (v: number, n = 3): string => { const s = String(Number(v.toPrecision(n))); return s.replace("-", "−"); };
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
/** Rounded to tens: a result that contains a figure Eurostat rounded. */
export const tens = (v: number): string => f(Math.round(v / 10) * 10, 0);

const PUB = table.public, REC = table.records;
export const M = (c: keyof typeof REC): number => REC[c].M;
export const boils = (c: keyof typeof REC): number | null => REC[c].Tb;
export const YEAR = 2024;                       // the year of every euro of the chapter unless another stands beside it
export const HOURS = 8000;
export const FETCHED = PUB.fetched;

// ---- unit values: sold value over sold quantity -----------------------------------------------------------

export type Product = keyof typeof PUB.products;
interface Row { value: number | null; valueFlag: string | null; valueBase: number | null; sold: number | null; soldFlag: string | null; soldBase: number | null; made: number | null; madeFlag: string | null; madeBase: number | null; exports: number | null; imports: number | null }
export const row = (p: Product, y: number): Row => (PUB.products[p].years as Record<string, Row>)[String(y)]!;
const UREA_M = 60.056, N_M = 14.007;
/** kg of the reported unit in one kilogram of the product: ammonia and urea are counted by their nitrogen. */
const perUnit = (p: Product): number => p === "ammonia" ? N_M / M("ammonia") : p === "urea" ? 2 * N_M / UREA_M : 1;
export interface UnitValue { v: number; low: number; high: number; rounded: boolean }
/** page: EUR per tonne of product sold (hydrogen: per 1000 m3); null when the year has no value or the rounding band is too wide to use. */
export function unitValue(p: Product, y: number): UnitValue | null {
  const r = row(p, y); if (!r.value || !r.sold) return null;
  const k = 1000 * perUnit(p), bv = r.valueBase ?? 0, bq = r.soldBase ?? 0, rounded = r.valueFlag === "R" || r.soldFlag === "R";
  const low = k * (r.value - bv) / (r.sold + bq), high = r.sold > bq ? k * (r.value + bv) / (r.sold - bq) : Infinity;
  if (high > 2 * low) return null;
  const v = k * r.value / r.sold;
  return { v: rounded ? Number(v.toPrecision(2)) : Math.round(v), low, high, rounded };
}
export const uv = (p: Product, y: number): number => unitValue(p, y)!.v;
/** page: customs value over customs quantity of the ammonia that enters the EU, EUR/t. */
export const ammoniaImport = (y: number): number => { const r = (PUB.customs.ammonia.years as Record<string, { importValue: number; imports: number }>)[String(y)]!; return Math.round(1000 * r.importValue / r.imports); };

/** page: mean of the two half-years, EUR/MWh. */
const energyYear = (h: Record<string, number>, y: number): number => 1000 * (h[`${y}-S1`]! + h[`${y}-S2`]!) / 2;
export const electricity = (y: number): number => energyYear(PUB.energy.electricity.halves, y);
export const gas = (y: number): number => energyYear(PUB.energy.gas.halves, y);

// ---- section 1: recipes --------------------------------------------------------------------------------------

const A = table.aniline, B = table.hda, C = table.acetone, E = table.cell;
export { A as ANILINE, B as BENZENE, C as ACETONE };
/** page: tonnes per tonne of the product that leaves in the product stream. */
export const RECIPE = {
  aniline: { nitrobenzene: A.nitrobenzene_kg_h / A.product_kg_h, hydrogen: A.hydrogen_kg_h / A.product_kg_h, steam: A.steam_kg_h / A.product_kg_h, heat: A.feed_kW / A.product_kg_h, steamHeat: A.effluent_kW / A.product_kg_h },
  benzene: { toluene: B.toluene_kg_h / B.benzene_kg_h, hydrogen: B.hydrogen_kg_h / B.benzene_kg_h, methane: B.methane_net_kg_h / B.benzene_kg_h, heat: B.reactor_kW / B.benzene_kg_h, cooling: B.flash_kW / B.benzene_kg_h },
  acetone: { isopropanol: C.isopropanol_kg_h / C.acetone_kg_h, hydrogen: C.gas_hydrogen_kg_h / C.acetone_kg_h, lost: C.gas_acetone_kg_h / C.acetone_kg_h, heat: (C.steam_kW + C.reactor_kW) / C.acetone_kg_h },
  chlorine: { salt: E.salt / E.chlorine, water: E.water / E.chlorine, caustic: E.caustic / E.chlorine, hydrogen: E.hydrogen / E.chlorine },
};
/** page: the least that the reaction equation asks, one mole of feed for one of product. */
export const FLOOR = { nitrobenzene: M("nitrobenzene") / M("aniline"), hydrogenAniline: 3 * M("hydrogen") / M("aniline"), toluene: M("toluene") / M("benzene"), isopropanol: M("isopropanol") / M("acetone"), benzeneAniline: M("benzene") / M("aniline"), hydrogenAmmonia: 1.5 * M("hydrogen") / M("ammonia") };
export const EXCESS = RECIPE.aniline.nitrobenzene / FLOOR.nitrobenzene - 1;

// ---- section 2: the walk of a price -------------------------------------------------------------------------------

const waterLiquid = REC.water.Hf! - REC.water.HvapStandard;
/** page: gross heat of combustion, kWh/kg (water leaves liquid), from the formation enthalpies of the records. */
export const HEAT_CH4 = (REC.methane.Hf! - REC.carbonDioxide.Hf! - 2 * waterLiquid) / M("methane") / 3600;
export const HEAT_H2 = -waterLiquid / M("hydrogen") / 3600;
/** page: CH4 + 2 H2O -> CO2 + 4 H2, the feed alone: t of methane, then MWh of gas per t of hydrogen. */
export const METHANE_PER_H2 = M("methane") / (4 * M("hydrogen")), GAS_H2 = METHANE_PER_H2 * HEAT_CH4;
export const H2_NH3 = table.ammonia.hydrogenPerKg, NH3_UREA = 2 * M("ammonia") / UREA_M;
export const GAS_NH3 = GAS_H2 * H2_NH3, GAS_UREA = GAS_NH3 * NH3_UREA;
export const H2_COST = table.ammonia.hydrogenCost;
export const GAS_KNOB: PanelKnob & { def: number } = {
  id: "gasPrice", label: "price of natural gas", unit: "EUR/MWh", min: 10, max: 100, step: 1, def: Math.round(gas(YEAR)),
  why: "the largest users in the EU paid 14 in 2020 and 93 in 2022, yearly means",
};
export const AMMONIA_YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025] as const;
export const UREA_YEARS = [2019, 2020, 2021, 2022, 2023, 2024] as const;
/** page: how much a rise of the gas from 2019 to 2022 explains of the rise of the unit value. */
export const WALK = {
  gas: gas(2022) - gas(2019), ammonia: (gas(2022) - gas(2019)) * GAS_NH3, urea: (gas(2022) - gas(2019)) * GAS_UREA,
  ammoniaSeen: ammoniaImport(2022) - ammoniaImport(2019), ureaSeen: uv("urea", 2022) - uv("urea", 2019),
};

// ---- section 3: spreads ----------------------------------------------------------------------------------------------

/** page: balanced route C2H4 + 1/2 Cl2 + 1/4 O2 -> C2H3Cl + 1/2 H2O, t per t of polymer (no loss). */
export const PVC_NEEDS = { ethylene: M("ethylene") / M("vinylChloride"), chlorine: M("chlorine") / 2 / M("vinylChloride") };
export type LinkId = "benzene" | "aniline" | "pvc" | "ammonia";
export const LINKS: readonly { id: LinkId; name: string; from: string; uses: readonly Product[]; years: readonly number[]; product: (y: number) => number; feeds: (y: number) => number }[] = [
  { id: "benzene", name: "toluene to benzene", from: "recipe", uses: ["benzene", "toluene"], years: [2019, 2020, 2022, 2023, 2024], product: (y) => uv("benzene", y), feeds: (y) => RECIPE.benzene.toluene * uv("toluene", y) },
  { id: "aniline", name: "benzene to aniline", from: "floor", uses: ["aniline", "benzene"], years: [2019, 2020, 2021, 2022, 2024], product: (y) => uv("aniline", y), feeds: (y) => FLOOR.benzeneAniline * uv("benzene", y) },
  { id: "pvc", name: "ethylene and chlorine to PVC", from: "floor", uses: ["pvc", "ethylene", "chlorine"], years: [2019, 2021, 2022, 2024], product: (y) => uv("pvc", y), feeds: (y) => PVC_NEEDS.ethylene * uv("ethylene", y) + PVC_NEEDS.chlorine * uv("chlorine", y) },
  { id: "ammonia", name: "natural gas to ammonia", from: "recipe", uses: [], years: AMMONIA_YEARS, product: ammoniaImport, feeds: (y) => GAS_NH3 * gas(y) },
];
export const link = (id: LinkId): (typeof LINKS)[number] => LINKS.find((l) => l.id === id)!;
export const spread = (id: LinkId, y: number): number => link(id).product(y) - link(id).feeds(y);
/** The spread as printed: to tens when a figure in it was rounded by Eurostat. */
export const showSpread = (id: LinkId, y: number): string => link(id).uses.some((p) => unitValue(p, y)!.rounded) ? tens(spread(id, y)) : f(spread(id, y), 0);

// ---- sections 4 and 5: the pair ------------------------------------------------------------------------------------------

/** EU reference document (2014), section 3.3.4.3.4: MWh of alternating current per tonne of chlorine, membrane cells. */
export const CELL_POWER = { low: 2.3, median: 2.6, high: 3.0 }, CELL_VOLTAGE = 1.358 + 0.828;
export const VENTED = { median: 9, most: 53, plants: 64 }, ON_SITE = 94;
export const R_CAUSTIC = RECIPE.chlorine.caustic, R_H2 = RECIPE.chlorine.hydrogen;
/** page: Faraday, two electrons per molecule of chlorine, MWh/t. */
export const faraday = (volt: number): number => 2 * 96485.33 * volt / 3600 / M("chlorine");
export const REVERSIBLE = faraday(CELL_VOLTAGE);
export const PAIR_YEARS = [2019, 2021, 2022, 2024] as const;
export const powerBill = (y: number): number => CELL_POWER.median * electricity(y);
/** page: what one tonne of chlorine and its caustic bring, and what is left after the electricity, EUR. */
export const pairValue = (y: number, caustic = uv("caustic", y)): number => uv("chlorine", y) + R_CAUSTIC * caustic;
export const hydrogenFuel = (y: number): number => 1000 * R_H2 * HEAT_H2 / 1000 * gas(y);
export const pairLeft = (y: number, caustic = uv("caustic", y), burned = false): number => pairValue(y, caustic) - powerBill(y) + (burned ? hydrogenFuel(y) : 0);
/** page: the caustic price at which nothing is left. */
export const breakEven = (y: number, burned = false): number => (powerBill(y) - uv("chlorine", y) - (burned ? hydrogenFuel(y) : 0)) / R_CAUSTIC;
export const CAUSTIC_KNOB: PanelKnob & { def: number } = {
  id: "causticPrice", label: "price of caustic soda", unit: "EUR/t", min: 0, max: 800, step: 5, def: uv("caustic", YEAR),
  why: "from no buyer at all to the 777 of 2022",
};
export const CRACKER = { ethane: table.cracking.propylene / table.cracking.ethylene, naphthaLow: table.naphtha.propylene[0]! / table.naphtha.ethylene[1]!, naphthaHigh: table.naphtha.propylene[1]! / table.naphtha.ethylene[0]! };

// ---- section 6: the park -----------------------------------------------------------------------------------------------------

export const STEAM_T = table.steamBoils, APPROACH = 10;
/** page: constant heat capacities, kW/K.  Heat of the effluent hot enough to boil the water of the steam header, less what the feed needs above that
 *  temperature, less the plant's own columns: an upper bound of the steam that a well-integrated plant could send out. */
export const INSIDE = (() => {
  const cpHot = A.effluent_kW / (A.effluent_T[0]! - A.effluent_T[1]!), cpFeed = A.feed_sensible_kW / (A.feed_T[1]! - A.feed_T[0]!);
  const hot = cpHot * (A.effluent_T[0]! - STEAM_T - APPROACH), feed = cpFeed * (A.feed_T[1]! - STEAM_T);
  return { cpHot, cpFeed, hot, feed, columns: A.columns_kW, most: hot - feed - A.columns_kW };
})();
export const H2_HEADER = { offered: C.gas_hydrogen_kg_h, aniline: A.hydrogen_kg_h, benzene: B.hydrogen_kg_h, share: C.gas_hydrogen_kg_h / (A.hydrogen_kg_h + B.hydrogen_kg_h) };
export const PARK_YEAR = 2025, BOILER = 0.9;
/** page: million EUR per year. */
export const PARK = {
  steam: C.steam_kW / 1000 / BOILER * HOURS * gas(PARK_YEAR) / 1e6,
  fuelValue: HEAT_H2 * gas(PARK_YEAR) / 1000,
  hydrogen: (H2_COST - HEAT_H2 * gas(PARK_YEAR) / 1000) * C.gas_hydrogen_kg_h * HOURS / 1e6,
  lostAcetone: C.gas_acetone_kg_h / 1000 * HOURS * uv("acetone", YEAR) / 1e6,
  sales: C.acetone_kg_h / 1000 * HOURS * uv("acetone", YEAR) / 1e6,
};

// ---- section 7: what travels ---------------------------------------------------------------------------------------------------

/** page: exports plus imports of the EU over what the EU made, sold or not, in per cent; ammonia and sulfuric acid from the customs dataset. */
export function tradeShare(p: Product, y = YEAR): number {
  const r = row(p, y), c = (PUB.customs as Record<string, { years: Record<string, { imports: number; exports: number }> }>)[p]?.years[String(y)];
  const moved = c ? (c.imports + c.exports) * perUnit(p) : r.exports! + r.imports!;
  return 100 * moved / r.made!;
}
export const soldShare = (p: Product, y = YEAR): number => 100 * row(p, y).sold! / row(p, y).made!;
export const CARGOES: readonly { id: Product; name: string; T: number; solid?: boolean }[] = ([
  ["hydrogen", "hydrogen"], ["ethylene", "ethylene"], ["propylene", "propylene"], ["chlorine", "chlorine"], ["ammonia", "ammonia"], ["vinylChloride", "vinyl chloride"],
  ["acetone", "acetone"], ["methanol", "methanol"], ["benzene", "benzene"], ["dichloroethane", "dichloroethane"], ["toluene", "toluene"], ["aniline", "aniline"],
] as const).map(([id, name]) => ({ id, name, T: boils(id)! }));
export const FREIGHT = 40;                        // SYNTHETIC, EUR/t
export const TO_EDC = M("dichloroethane") / M("chlorine");

// ---- section 8: four placements ---------------------------------------------------------------------------------------------------

export const SAVING = 50;                         // assumed, EUR/MWh
export const PLACES: readonly { id: string; name: string; caustic: boolean; cheap: boolean }[] = [
  { id: "home", name: "beside the PVC plant", caustic: true, cheap: false }, { id: "homeAlone", name: "the same, no caustic buyer", caustic: false, cheap: false },
  { id: "away", name: "at cheap electricity", caustic: true, cheap: true }, { id: "awayAlone", name: "the same, no caustic buyer", caustic: false, cheap: true },
];
/** page: EUR per tonne of chlorine, 2024. */
export const place = (id: string): { chlorine: number; caustic: number; power: number; freight: number; left: number } => {
  const p = PLACES.find((q) => q.id === id)!, chlorine = uv("chlorine", YEAR), caustic = p.caustic ? R_CAUSTIC * uv("caustic", YEAR) : 0;
  const power = CELL_POWER.median * (electricity(YEAR) - (p.cheap ? SAVING : 0)), freight = p.cheap ? FREIGHT * TO_EDC : 0;
  return { chlorine, caustic, power, freight, left: chlorine + caustic - power - freight };
};
export const FREIGHT_LIMIT = CELL_POWER.median * SAVING / TO_EDC;
