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
  biorefineryReactionsFacts -- what the chapter `biorefinery-reactions` (BACKLOG
  C215) says and draws.  THE ENGINE'S: biorefineryReactionsTable.json, native runs
  recorded by bin/curate/c215_biorefinery_rows.py: heats of reaction and of
  combustion of pure species at 298.15 K, and the equilibrium of the atoms of one
  glucose with W water.  THE PAGE'S: atom and electron counts, yields, the lever
  rule, the blend of two reactions, every function marked `page`.
\*---------------------------------------------------------------------------*/

import table from "./biorefineryReactionsTable.json";
import type { PanelKnob } from "./knobPanel.js";

export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
export const pct = (v: number, d = 1): string => f(100 * v, d);

// ---- the engine's rows ------------------------------------------------------------------------------

export interface Atoms { C: number; H: number; O: number }
/** hhv: higher heating value, kJ/mol, pure species at 25 degC in the state s, l or g; M: g/mol; basis: what the record's heat of formation is. */
export interface Species extends Atoms { id: string; state: string; M: number; hhv: number; basis: string; source: string; formation?: number }
export interface MapRow { t: number; H2: number; CH4: number; CO: number; CO2: number; water: number; C: number }
export type Gas = "H2" | "CH4" | "CO" | "CO2" | "C";

export const SPECIES: readonly Species[] = table.species;
export const FORMULAS: readonly (Atoms & { id: string })[] = table.formulas;
export const FORMATION = table.formation;
/** The engine's words on the record of lactic acid, which gives a heat of formation without an entropy. */
export const NOT_LOADED = table.notLoaded;
export const BURNT = table.burnt;

const NAMES: Record<string, string> = {
  glucose: "glucose", sucrose: "sucrose", glycerol: "glycerol", aceticAcid: "acetic acid", furfural: "furfural", ethanol: "ethanol", methanol: "methanol", nButanol: "butanol",
  methylOleate: "methyl oleate", ethylene: "ethylene", propane: "propane", nHexane: "hexane", nHeptadecane: "heptadecane", nOctadecane: "octadecane", CH4: "methane", graphite: "graphite",
  CO: "CO", H2: "hydrogen", lacticAcid: "lactic acid", succinicAcid: "succinic acid", CO2: "CO₂", water: "water",
  cellulose: "cellulose", xylose: "xylose", hydroxymethylfurfural: "HMF", levulinicAcid: "levulinic acid", sorbitol: "sorbitol", triolein: "triolein", ligninUnit: "lignin", formicAcid: "formic acid",
};
export const name = (id: string): string => NAMES[id]!;
export const sp = (id: string): Species => SPECIES.find((s) => s.id === id)!;
export const reaction = (id: string): (typeof table.reactions)[number] => table.reactions.find((r) => r.id === id)!;
export const dH = (id: string): number => reaction(id).dH;
export const dG = (id: string): number => reaction(id).dG;
export const map = (water: number, carbon: boolean, bar = 1): readonly MapRow[] => table.maps.find((m) => m.water === water && m.carbon === carbon && m.bar === bar)!.rows;
export const at = (t: number, water: number, carbon: boolean, bar = 1): MapRow => map(water, carbon, bar).find((r) => r.t === t)!;

// ---- the page's arithmetic: one species ------------------------------------------------------------------

export const ATOMS: Readonly<Record<string, Atoms>> = Object.fromEntries([
  ...[...SPECIES, ...FORMULAS].map((s): [string, Atoms] => [s.id, { C: s.C, H: s.H, O: s.O }]), ["CO2", { C: 1, H: 0, O: 2 }], ["water", { C: 0, H: 2, O: 1 }]]);
const SUB = "₀₁₂₃₄₅₆₇₈₉";
/** page: the formula as text, C before H before O. */
export const formula = (id: string): string => (["C", "H", "O"] as const).map((e) => { const n = ATOMS[id]![e]; return n === 0 ? "" : e + (n === 1 ? "" : String(n).replace(/\d/g, (c) => SUB[Number(c)]!)); }).join("");
/** page: electrons that one mole gives to oxygen, 4 C + H - 2 O. */
export const electrons = (a: Atoms): number => 4 * a.C + a.H - 2 * a.O;
export const el = (id: string): number => electrons(ATOMS[id]!);
/** page: electrons per carbon atom. */
export const perCarbon = (id: string): number => el(id) / ATOMS[id]!.C;
/** page: the point of a species on the plane: O/C and H/C. */
export const point = (id: string): { x: number; y: number } => { const a = ATOMS[id]!; return { x: a.O / a.C, y: a.H / a.C }; };
export const M_O = BURNT.O2 / 2;
/** page: oxygen as a share of the mass. */
export const oxygenShare = (s: Species): number => s.O * M_O / s.M;
/** page: MJ/kg. */
export const perKg = (s: Species): number => s.hhv / s.M;
/** page: kJ per mole of electrons. */
export const perElectron = (s: Species): number => s.hhv / electrons(s);
/** The species outside the band of section 3, named in the text. */
export const OUTSIDE = ["H2", "CO", "graphite"] as const;
export const ORGANIC: readonly Species[] = SPECIES.filter((s) => !(OUTSIDE as readonly string[]).includes(s.id));
export const BAND = { low: Math.min(...ORGANIC.map(perElectron)), high: Math.max(...ORGANIC.map(perElectron)) };

// ---- one glucose, or one kilogram of it ----------------------------------------------------------------------

/** One route from a feed: nF moles of feed, products kept, moles of hydrogen bought. */
export interface Route { id: string; label: string; feed: string; nF: number; keep: readonly (readonly [string, number])[]; h2: number }
export const ROUTES: readonly Route[] = [
  { id: "lactic", label: "lactic acid", feed: "glucose", nF: 1, keep: [["lacticAcid", 2]], h2: 0 },
  { id: "ethanol", label: "ethanol", feed: "glucose", nF: 1, keep: [["ethanol", 2]], h2: 0 },
  { id: "butanol", label: "butanol", feed: "glucose", nF: 1, keep: [["nButanol", 1]], h2: 0 },
  { id: "methane", label: "methane", feed: "glucose", nF: 1, keep: [["CH4", 3]], h2: 0 },
  { id: "char", label: "carbon", feed: "glucose", nF: 1, keep: [["graphite", 6]], h2: 0 },
  { id: "hexaneAlone", label: "hexane, no hydrogen bought", feed: "glucose", nF: 19, keep: [["nHexane", 12]], h2: 0 },
  { id: "hexaneBought", label: "hexane, hydrogen bought", feed: "glucose", nF: 1, keep: [["nHexane", 1]], h2: 7 },
  { id: "succinic", label: "succinic acid", feed: "glucose", nF: 7, keep: [["succinicAcid", 12]], h2: 0 },
  { id: "octadecane", label: "octadecane", feed: "methylOleate", nF: 1, keep: [["nOctadecane", 1]], h2: 4 },
  { id: "heptadecane", label: "heptadecane", feed: "methylOleate", nF: 1, keep: [["nHeptadecane", 1]], h2: 2 },
  { id: "propane", label: "propane", feed: "glycerol", nF: 1, keep: [["propane", 1]], h2: 3 },
];
export const route = (id: string): Route => ROUTES.find((r) => r.id === id)!;
const sum = (r: Route, v: (s: Species) => number): number => r.keep.reduce((t, [id, n]) => t + n * v(sp(id)), 0);
const HYDROGEN = sp("H2");
/** page: product over feed, by mass. */
export const massYield = (r: Route): number => sum(r, (s) => s.M) / (r.nF * sp(r.feed).M);
/** page: carbon of the product over carbon of the feed. */
export const carbonYield = (r: Route): number => sum(r, (s) => s.C) / (r.nF * sp(r.feed).C);
/** page: heating value of the product over that of the feed and of the hydrogen bought. */
export const energyYield = (r: Route): number => sum(r, (s) => s.hhv) / (r.nF * sp(r.feed).hhv + r.h2 * HYDROGEN.hhv);
/** page: grams of product, of hydrogen, and MJ, per kilogram of feed. */
export const gramsPerKg = (r: Route): number => 1000 * massYield(r);
export const hydrogenPerKg = (r: Route): number => 1000 * r.h2 * HYDROGEN.M / (r.nF * sp(r.feed).M);
export const megajoules = (r: Route): number => sum(r, (s) => s.hhv) / (r.nF * sp(r.feed).M);
export const hydrogenEnergy = (r: Route): number => r.h2 * HYDROGEN.hhv / (r.nF * sp(r.feed).M);
/** page: share of the product's heating value that the bought hydrogen brought in. */
export const boughtShare = (r: Route): number => r.h2 * HYDROGEN.hhv / sum(r, (s) => s.hhv);
/** page: the largest carbon yield without outside hydrogen, from the electrons per carbon. */
export const ceiling = (feed: string, product: string): number => perCarbon(feed) / perCarbon(product);
/** page: grams of CO2 that leave per kilogram of glucose, from the carbon that is not in the product. */
export const co2PerKg = (r: Route): number => 1000 * (1 - carbonYield(r)) * sp(r.feed).C * BURNT.CO2 / sp(r.feed).M;

// ---- hexane from glucose with n moles of hydrogen ----------------------------------------------------------------

export const H2_KNOB: PanelKnob & { def: number } = {
  id: "boughtHydrogen", label: "hydrogen bought, mol per mol of glucose", min: 0, max: 7, step: 0.5, def: 7,
  why: "at 0 the sugar makes its own hydrogen; at 7 all six carbons stay; both ends are runs, and between them the two reactions are mixed",
};
export interface Blend { n: number; hexane: number; carbon: number; grams: number; h2Grams: number; bought: number; energy: number; co2: number; fromSugar: number; fromH2: number; heat: number; product: number }
/** page: the electron balance 24 + 2 n = 38 y gives y moles of hexane; the carbon balance gives the CO2. */
export function blend(n: number): Blend {
  const G = sp("glucose"), X = sp("nHexane"), y = (electrons(G) + 2 * n) / electrons(X), product = y * X.hhv, fromH2 = n * HYDROGEN.hhv;
  return { n, hexane: y, carbon: y * X.C / G.C, grams: 1000 * y * X.M / G.M, h2Grams: 1000 * n * HYDROGEN.M / G.M, bought: fromH2 / product, energy: product / (G.hhv + fromH2), co2: 1000 * (G.C - y * X.C) * BURNT.CO2 / G.M,
    fromSugar: G.hhv, fromH2, heat: G.hhv + fromH2 - product, product };
}
/** page: kg of CO2 per kg of hydrogen from CH4 + 2 H2O -> CO2 + 4 H2, by stoichiometry; then with methane burned for the heat of that reaction. */
export const CO2_PER_H2 = BURNT.CO2 / (4 * HYDROGEN.M);
export const REFORM_HEAT = dH("methaneToHydrogen");
export const CO2_PER_H2_FIRED = CO2_PER_H2 * (1 + REFORM_HEAT / sp("CH4").hhv);

// ---- equilibrium -----------------------------------------------------------------------------------------------------

export const WATERS = [0, 6, 18] as const;
/** page: heating value of the gas (H2, CO and CH4) of a row over that of glucose. */
export const gasEnergy = (r: MapRow): number => (r.H2 * HYDROGEN.hhv + r.CO * sp("CO").hhv + r.CH4 * sp("CH4").hhv) / sp("glucose").hhv;
/** page: hydrogen after all the CO is shifted and all the methane reformed. */
export const hydrogenPotential = (r: MapRow): number => r.H2 + r.CO + 4 * r.CH4;
/** page: the peak of hydrogen on a map. */
export const peak = (rows: readonly MapRow[]): MapRow => rows.reduce((a, b) => (b.H2 > a.H2 ? b : a));

// ---- a second route to one heat ------------------------------------------------------------------------------------------

/** Handbook heats of formation of liquid ethanol and CO2, kJ/mol, and the record's crystal of glucose: the hand sum of section 4. */
export const HANDBOOK = { ethanol: -277.6, CO2: -393.5 };
export const FERMENTATION_BY_HAND = 2 * HANDBOOK.ethanol + 2 * HANDBOOK.CO2 - FORMATION.glucose;
