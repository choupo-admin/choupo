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
  modelFittingFacts -- what the chapter `model-fitting` (BACKLOG C1081) says
  and draws.

  EVERY ROW IS RECORDED: modelFittingTable.json, written by
  bin/curate/c1081_fitting_rows.py.  Native runs: one energy of a published
  set moved by hand (evaluations, no fit), halite with the same energy moved,
  the fit of one salt and the points it left out, NaCl in ethanol and water.
  Declared arithmetic of the recorder: the synthetic liquid of two numbers
  (its fits, its steps) and the 25 measured salts held out one by one.
  Measured rows carry their table and page.
  THE PAGE'S OWN: ratios and per cents of recorded values.  No physical model
  is evaluated here; every control selects a recorded row.
\*---------------------------------------------------------------------------*/

import table from "./modelFittingTable.json";
import { referenceDensity, volume } from "./choosingAModelFacts.js";

/** Significant figures, true minus sign. */
export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "−");
/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "−");
/** A signed number with its sign always written. */
export const sg = (v: number, d = 0): string => (Math.abs(v) < 0.5 * 10 ** -d ? "" : v > 0 ? "+" : "−") + Math.abs(v).toFixed(d);
export const mean = (v: readonly number[]): number => v.reduce((s, x) => s + x, 0) / v.length;

/** The engine lines the chapter speaks about; tests/modelFitting.test.ts reads each one back. */
export const FITTING_ENGINE_SOURCES = [
  { file: "src/thermo/electrolyte/ExtendedUNIQUAC.cpp", line: 260, contains: "return v.u0 + v.ut * (T - Tref_);",
    claim: "each energy has a value at 25 °C and a slope, so the slope counts for nothing at 25 °C" },
  { file: "src/thermo/PinCheck.cpp", line: 801, contains: "shadows the catalogue record of the same name",
    claim: "a set changed in the case runs only when the case declares that it is a variation" },
  { file: "src/propertyOps/ElectrolyteFit.H", line: 34, contains: "at one temperature",
    claim: "the fitter of electrolytes takes one salt at one temperature" },
  { file: "src/propertyOps/ElectrolyteFit.H", line: 74, contains: "INTERLEAVED POINTS OF THE SAME SOURCE",
    claim: "it can leave out interleaved points of the same table and says that this is no validation" },
] as const;

// ---- one energy of a published set, moved by hand --------------------------------------------------------

export const SCAN = table.scan, SOLID = table.solid;
export type ScanRow = (typeof SCAN.u0)[number];
export const FAMILIES = [
  { key: "gamma25", name: "activity coefficient, 25 °C", unit: "%", digits: 2 },
  { key: "phi25", name: "osmotic coefficient, 25 °C", unit: "%", digits: 2 },
  { key: "heat25", name: "heat of dilution, 25 °C", unit: "J/mol", digits: 0 },
  { key: "gamma100", name: "activity coefficient, 100 °C", unit: "%", digits: 2 },
  { key: "phi100", name: "osmotic coefficient, 100 °C", unit: "%", digits: 2 },
] as const;
export type FamilyKey = (typeof FAMILIES)[number]["key"];
export type Axis = "u0" | "ut";
export const scanRows = (axis: Axis): readonly ScanRow[] => (axis === "u0" ? SCAN.u0 : SCAN.ut);
export const baseIndex = (axis: Axis): number => scanRows(axis).findIndex((r) => r.u0 === SCAN.base.u0 && r.ut === SCAN.base.ut);
export const at = (axis: Axis, value: number): ScanRow => scanRows(axis).find((r) => Math.abs(r[axis] - value) < 1e-6)!;
export const BASE = SCAN.u0[baseIndex("u0")]!;
/** The set with the energy 10 K higher, and with the slope one unit lower. */
export const TEN_UP = at("u0", SCAN.base.u0 + 10), SLOPE_DOWN = at("ut", SCAN.base.ut - 1);
/** page: the recorded value of the axis at which a family misses least. */
export const bestOf = (axis: Axis, key: FamilyKey): number => scanRows(axis).reduce((b, r) => (r[key] < b[key] ? r : b))[axis];
/** page: the change of the solubility of halite for the two steps of 10 K, per cent. */
export const SOLID_STEP = { up: 100 * (SOLID.rows[2]!.cold / SOLID.rows[1]!.cold - 1), down: 100 * (SOLID.rows[0]!.cold / SOLID.rows[1]!.cold - 1), warmUp: 100 * (SOLID.rows[2]!.warm / SOLID.rows[1]!.warm - 1) };
export const BOXES = SCAN.boxes;

// ---- one salt, points left out, a second source ------------------------------------------------------------

export const POINTS = table.points;
export const SECOND_WORST = POINTS.second.reduce((b, r) => (Math.abs(r.error) > Math.abs(b.error) ? r : b));
/** page: the largest distance between the two sources, as a multiple of the scatter that the first one states. */
export const SECOND_IN_SCATTER = Math.abs(SECOND_WORST.first - SECOND_WORST.second) / POINTS.sigmaFirst;

// ---- the liquid of two numbers -------------------------------------------------------------------------------

export const LIQUID = table.mini;
export const FOUR = LIQUID.four;
/** page: the pressure of the ideal liquid at x = 0.5. */
export const P_IDEAL = 0.5 * LIQUID.P1s + 0.5 * LIQUID.P2s;
export const HAND = LIQUID.hand;
export const COUNTS = [6, 60, 600, 6000] as const;
export type Count = (typeof COUNTS)[number];
export const fitAt = (points: number, balanced: boolean): (typeof LIQUID.fits)[number] => LIQUID.fits.find((r) => r.points === points && r.balanced === balanced)!;
export const PATHS = LIQUID.paths;
export type PathRow = (typeof PATHS.balanced.rows)[number];
export const stepOf = (rows: readonly PathRow[], n: number): PathRow => rows.find((r) => r.step === n)!;
/** page: the step at which the second number is lowest, and the step at which the heats of the plain sum are worst after their dip. */
export const TURN = PATHS.balanced.rows.reduce((b, r) => (r.q < b.q ? r : b));
export const DIP = PATHS.plain.rows.filter((r) => r.step <= 10).reduce((b, r) => (r.heat < b.heat ? r : b));
export const CLIMB = PATHS.plain.rows.filter((r) => r.step > DIP.step && r.step < 100).reduce((b, r) => (r.heat > b.heat ? r : b));
/** page: the sum of the two losses. */
export const total = (r: { lossAct: number; lossHeat: number }): number => r.lossAct + r.lossHeat;

// ---- 25 salts ------------------------------------------------------------------------------------------------

export const SALTS = table.salts;
export const CATIONS = ["Li", "Na", "K", "Rb", "Cs"] as const, ANIONS = ["Cl", "Br", "I", "NO3", "Acetate"] as const;
export const ANION_NAME: Record<string, string> = { Cl: "chloride", Br: "bromide", I: "iodide", NO3: "nitrate", Acetate: "acetate", OH: "hydroxide" };
const TAIL: Record<string, string> = { Cl: "Cl", Br: "Br", I: "I", NO3: "NO₃", Acetate: " acetate", OH: "OH" };
/** page: the name of a salt as it is written. */
export const saltName = (s: readonly string[]): string => `${s[0]}${TAIL[s[1]!]}`;
/** page: the name of a salt from the recorder's "Cs-Acetate". */
export const saltOf = (key: string): string => saltName(key.split("-"));
export const measuredGamma = (i: number, j: number): number => SALTS.gamma[i]![j]!;
export type StepId = "one" | "K0" | "K1" | "K2" | "K3";
export type FreedomStep = (typeof SALTS.steps)[number];
export const freedom = (id: string): FreedomStep => SALTS.steps.find((s) => s.id === id)!;
export const FREEDOM_NAME: Record<StepId, string> = { one: "one number for all", K0: "one number per ion", K1: "one product added", K2: "two products", K3: "three products" };
/** The prediction for salt (i, j) when it is kept out of the fit. */
export const heldOut = (id: string, i: number, j: number): { gamma: number; loose: boolean } => freedom(id).held[5 * i + j]!;
/** page: its relative error, per cent. */
export const heldError = (id: string, i: number, j: number): number => 100 * (heldOut(id, i, j).gamma / measuredGamma(i, j) - 1);
export type Square = (typeof SALTS.squares)[number];
/** page: the two known salts and the corner that a square uses. */
export const squareSalts = (s: { salt: string[]; from: string[] }): { right: string; above: string; corner: string } =>
  ({ right: saltName([s.salt[0]!, s.from[1]!]), above: saltName([s.from[0]!, s.salt[1]!]), corner: saltName(s.from) });
export const square = (name: string): Square => SALTS.squares.find((s) => saltName(s.salt) === name)!;

// ---- NaCl in water with ethanol --------------------------------------------------------------------------------

export const MIXED = table.mixed;
export const mixedAt = (w: number): (typeof MIXED.rows)[number] => MIXED.rows.find((r) => r.w === w)!;
/** page: the fall between water and 60 mass % of ethanol, per cent. */
export const fallTo60 = (key: "gamma" | "own" | "water"): number => 100 * (1 - mixedAt(60)[key] / mixedAt(0)[key]);
export const MIXED_ERRORS = MIXED.byWeight.map((r) => r.error);

/** Which kind of measurement moves which entry of the table.  DECLARED from the equations (which term holds which entry); it is no result of a fit. */
export const KINDS = ["activity in water", "activity in the mixture", "boiling of water with alcohol", "heat of dilution", "solubility in water, warm and cold", "solubility in the mixture"] as const;
export const ENTRIES: readonly { entry: string; dots: readonly (0 | 1)[] }[] = [
  { entry: "ion with water", dots: [1, 1, 0, 1, 1, 1] },
  { entry: "ion with ion", dots: [1, 1, 0, 1, 1, 1] },
  { entry: "ion with alcohol", dots: [0, 1, 0, 0, 0, 1] },
  { entry: "water with alcohol", dots: [0, 1, 1, 0, 0, 1] },
  { entry: "slopes with temperature", dots: [0, 0, 1, 1, 1, 0] },
  { entry: "constant of the crystal", dots: [0, 0, 0, 0, 1, 1] },
];

/** Liquid water at 25 °C: its own equation beside three general ones.  The rows belong to the chapter on choosing a model and are read from there. */
const WATER_STATE = "water_298K_1bar", M_WATER = 0.018015;
export const WATER_DENSITY = {
  reference: referenceDensity(WATER_STATE)!,
  /** page: kg/m3 from the molar volume of the run. */
  general: (["srk", "pr", "pcsaft"] as const).map((e) => { const v = volume(WATER_STATE, e, "v_molar_liq"); return v === null ? null : M_WATER / v; }),
};

/** Places kept for the results of a real fit.  A slot is drawn only when it has both its text and the record it comes from. */
export interface Slot { id: string; text: string | null; source: string | null }
export const SLOTS: readonly Slot[] = [
  { id: "measurements-of-the-fit", text: null, source: null },
  { id: "steps-kept", text: null, source: null },
  { id: "learning-curves", text: null, source: null },
  { id: "unseen-scores", text: null, source: null },
  { id: "antisolvent-case", text: null, source: null },
];
export const filled = (slots: readonly Slot[]): Slot[] => slots.filter((s) => !!s.text && !!s.source);
