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
  twoElectrolyteRulersFacts -- what the chapter `two-electrolyte-rulers`
  (BACKLOG C1049) says and draws.  THE ENGINE'S: twoElectrolyteRulersTable.json,
  native runs, shipped cases and records read by
  bin/curate/c1049_ruler_rows.py.  THE LITERATURE'S: the measured rows inside
  that file, each from the data file that its case ships.  THE PAGE'S:
  deviations in per cent, differences, ratios and conversions of units, marked
  `page`; the osmotic pressure is the function of electrolyteModels.ts that
  section 6 of `electrolyte-models` uses.  The mean deviations are the
  engine's own diagnostics.
\*---------------------------------------------------------------------------*/

import { awFromPhi, devPct, osmoticPressureBar, saltById } from "../../case/electrolyteModels.js";
import { chooseModel, type ChoiceAnswers, type ChoiceUse, type ChoiceVerdict } from "../../case/electrolyteChoice.js";
import { f } from "./calorimetryFacts.js";
import table from "./twoElectrolyteRulersTable.json";

export { f };
/** With its sign: a deviation is above the measured value or below it. */
export const signed = (v: number, d = 1): string => (v > 0 ? "+" : "") + f(v, d);
export const kJ = (v: number, d = 2): string => f(v / 1000, d);

export type Ruler = "pitzer" | "set";
export const RULERS: readonly Ruler[] = ["pitzer", "set"];
export const RULER_NAME: Readonly<Record<Ruler, string>> = { pitzer: "Pitzer", set: "extended UNIQUAC" };

// ---- 1. one salt at 25 °C ---------------------------------------------------------------------------------

interface RawRow { m: number; gamma: number; phi?: number; pitzer: number[]; set: number[] }
export interface DevRow { m: number; gamma: number; phi: number | null; pitzer: { gamma: number; phi: number | null; g: number; p: number }; set: { gamma: number; phi: number | null; g: number; p: number } }
/** page: the deviation of each model from the measured row, per cent. */
const deviate = (r: RawRow): DevRow => {
  const one = (v: number[]): DevRow["pitzer"] => ({ gamma: devPct(v[0]!, r.gamma), phi: r.phi === undefined ? null : devPct(v[1]!, r.phi), g: v[0]!, p: v[1]! });
  return { m: r.m, gamma: r.gamma, phi: r.phi ?? null, pitzer: one(r.pitzer), set: one(r.set) };
};
export const NACL25: readonly DevRow[] = table.at25.NaCl.rows.map(deviate), KCL25: readonly DevRow[] = table.at25.KCl.rows.map(deviate);
export const AAD25 = { NaCl: table.at25.NaCl.aad, KCl: table.at25.KCl.aad } as const;
export const rowOf = (rows: readonly DevRow[], m: number): DevRow => {
  const r = rows.find((x) => x.m === m);
  if (!r) throw new Error(`twoElectrolyteRulersFacts: no measured row at ${m} mol/kg`);
  return r;
};
export const ONE_MOLAL = rowOf(NACL25, 1);
/** page: a solubility is read from the activity product (gamma m)^2, so a deviation counts twice; per cent. */
export const onProduct = (pct: number): number => 100 * ((1 + pct / 100) ** 2 - 1);

// ---- 2. the numbers of a set -------------------------------------------------------------------------------

export const SETS = table.sets;
export type CellKind = "fixed" | "water" | "opposite" | "same";
export interface Cell { i: string; j: string; kind: CellKind; u0: number; ut: number }
export const CELLS = table.matrix.cells as readonly Cell[];
/** The species in the order of the drawing: water, the ions of the first two salts, then the others. */
export const DRAWN = ["H2O", "Na", "Cl", "K", "SO4", "NO3", "OH", "H"] as const;
export const LABEL: Readonly<Record<string, string>> = { H2O: "H₂O", Na: "Na⁺", Cl: "Cl⁻", K: "K⁺", SO4: "SO₄²⁻", NO3: "NO₃⁻", OH: "OH⁻", H: "H⁺", Li: "Li⁺", NH3aq: "NH₃", NH4: "NH₄⁺", HSO4: "HSO₄⁻", CO2aq: "CO₂", HCO3: "HCO₃⁻", CO3: "CO₃²⁻", NH2COO: "NH₂COO⁻", Ca: "Ca²⁺", Mg: "Mg²⁺", Ba: "Ba²⁺", Sr: "Sr²⁺" };
export const cellOf = (a: string, b: string): Cell => CELLS.find((x) => (x.i === a && x.j === b) || (x.i === b && x.j === a))!;
export const countOf = (kind: CellKind): number => CELLS.filter((x) => x.kind === kind).length;
export const FITTED = CELLS.length - countOf("fixed");
/** Fitted pairs of an ion with itself; a single salt reads its own. */
export const SELF_PAIRS = CELLS.filter((x) => x.kind === "same" && x.i === x.j).length;
/** The cells a solution reads: every pair among water and its ions. */
export const cellsOf = (ions: readonly string[]): string[] => { const s = ["H2O", ...ions]; return s.flatMap((a, k) => s.slice(k).map((b) => [a, b].sort().join("|"))); };
const NACL_CELLS = new Set(cellsOf(["Na", "Cl"]));
export const readBy = (a: string, b: string): 1 | 2 | 0 => {
  const key = [a, b].sort().join("|");
  return NACL_CELLS.has(key) ? 1 : cellsOf(["Na", "Cl", "K"]).includes(key) ? 2 : 0;
};
export const SHARED = table.shared;
export const THREE_SETS = table.threeSets.rows, SPREAD_2025 = table.threeSets.spread2025;
/** The fitted pairs of dissolved CO2 that the set of 2025 fitted again, beside those of 1999. */
export const REFITTED = table.refitted.rows;

// ---- 4. temperature ------------------------------------------------------------------------------------------

export interface HotPoint { T: number; t: number; rows: readonly DevRow[]; pitzer: number; set: number }
const hot = (list: readonly { T: number; rows: RawRow[]; aad: Record<Ruler, { gamma: number }> }[]): HotPoint[] =>
  list.map((h) => ({ T: h.T, t: h.T - 273.15, rows: h.rows.map(deviate), pitzer: h.aad.pitzer.gamma, set: h.aad.set.gamma }));
export const HOT_NACL = hot(table.hot.NaCl), HOT_KCL = hot(table.hot.KCl);
/** KCl with its evaluated table at 25 °C in front of the three hot ones. */
export const KCL_T: readonly HotPoint[] = [{ T: 298.15, t: 25, rows: KCL25, pitzer: AAD25.KCl.pitzer.gamma, set: AAD25.KCl.set.gamma }, ...HOT_KCL];
export const WINDOW_T = SETS[0]!.window.map((T) => T - 273.15) as [number, number];
export const BEYOND = table.beyond;
/** page: how far apart the two stand at 120 °C and 3 mol/kg, per cent of the Pitzer value. */
export const APART = { NaCl: devPct(BEYOND.NaCl.set.gamma, BEYOND.NaCl.pitzer.gamma), KCl: devPct(BEYOND.KCl.set.gamma, BEYOND.KCl.pitzer.gamma) };
const [, , KCL_80] = HOT_KCL as [HotPoint, HotPoint, HotPoint];
export { KCL_80 };

// ---- 5. caustic soda -------------------------------------------------------------------------------------------

/** Molality, measured heat of dilution and the model's, J/mol. */
export interface HeatRow { m: number; measured: number; model: number }
const heat = (r: readonly number[]): HeatRow => ({ m: r[0]!, measured: r[1]!, model: r[2]! });
export const NAOH = { rows: table.naoh.rows.map(heat), curve: table.naoh.curve, bands: table.naoh.bands, limit: 6 } as const;
export const OLSSON = table.olsson.map(([m, L]) => ({ m: m!, L: L! }));
export const naohAt = (m: number): HeatRow => NAOH.rows.find((r) => r.m === m)!;
export const olssonAt = (m: number): number => OLSSON.find((r) => r.m === m)!.L;
export const CAUSTIC = table.caustic, LIBR = table.libr;
const M_NAOH = 0.039997;
/** page: the molality of a caustic solution of mass fraction w, mol/kg of water. */
export const naohMolality = (w: number): number => w / (1 - w) / M_NAOH;
/** page: a heat per mole of NaOH as a heat per kg, kJ/kg. */
export const perKg = (J: number): number => J / M_NAOH / 1000;

// ---- 6. another solvent, and a salt with no data --------------------------------------------------------------------

export const ESTESO = table.esteso, ETHANOL = table.ethanol, STOPS = table.stops, LITHIUM = table.lithium;

// ---- 7. the heat of mixing ------------------------------------------------------------------------------------------------

export const NACL_HEAT = { rows: table.nacl.rows.map(heat), curve: table.nacl.curve, aad: table.nacl.aad } as const;
export const HEATER = table.heater;
export const MIXING_SHARE = HEATER.mixing / HEATER.Q;

// ---- 8. the choice ----------------------------------------------------------------------------------------------------------------

const NO: ChoiceAnswers = { amine: false, otherSolvent: false, acidGases: false, dedicatedMixture: false, temperatureOrHeat: false, insideOneSet: false, question: "water", ionicStrength: "above0.1" };
/** The four solutions of the opening, each with its answers; the verdict is that of the shared path. */
export const FOUR: readonly { id: string; name: string; why: string; verdict: ChoiceVerdict }[] = ([
  ["membrane", "membrane concentrate, 25 °C", "many ions, solids that may deposit, water near 25 °C", {}],
  ["brine", "brine preheater, NaCl and KCl, 25 to 75 °C", "heats asked for, and every ion in one set", { temperatureOrHeat: true, insideOneSet: true }],
  ["caustic", "caustic evaporator, 10 to 50 % NaOH", "one mixture, very concentrated, with a formulation of its own", { dedicatedMixture: true, temperatureOrHeat: true, insideOneSet: true, question: "concentrated" }],
  ["amine", "amine absorber", "the amine is part of the solvent and reacts with the CO₂", { amine: true, temperatureOrHeat: true }],
] as const).map(([id, name, why, a]) => ({ id, name, why, verdict: chooseModel({ ...NO, ...a }) }));
/** What each exit of the path is called, and a case of the tree that writes its declaration. */
export const EXITS: Readonly<Record<ChoiceUse, { model: string; word: string; case: string }>> = {
  amine: { model: "eNRTL, amine set", word: "ionic eNRTL; set Zhang2011;", case: "mea03_zhang2011" },
  mixedSolvent: { model: "eNRTL", word: "model eNRTL;", case: "crystalliser06_nacl_antisolvent" },
  volatile: { model: "Edwards-Pitzer", word: "model EdwardsPitzer;", case: "edwards02_table7_vle" },
  dedicated: { model: "own formulation", word: "model OlssonNaOH;", case: "olsson01_naoh_high_concentration" },
  oneSet: { model: "extended UNIQUAC", word: "ionic extendedUNIQUAC; set Thomsen1996;", case: "euniquac03_nacl_kcl_heater" },
  record: { model: "read the record", word: "model Pitzer;", case: "evaporator06_nacl_pitzer" },
  waters: { model: "Pitzer", word: "activityModel pitzerHMW;", case: "pitzer_vs_davies_ro_concentrate" },
};

// ---- the problems -------------------------------------------------------------------------------------------------------------------------

/** page: osmotic pressure of NaCl at 1 mol/kg and 25 °C from each water activity and from the measured osmotic coefficient, bar. */
const SALT = saltById("NaCl");
export const OSMOTIC = {
  aw: table.water1m,
  measured: osmoticPressureBar(awFromPhi(SALT, 1, ONE_MOLAL.phi!)), pitzer: osmoticPressureBar(table.water1m.pitzer), set: osmoticPressureBar(table.water1m.set),
};
