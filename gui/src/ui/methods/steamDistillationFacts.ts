/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  steamDistillationFacts -- what the chapter "Steam distillation" reads and the
  ONE home of its page arithmetic (tool id `steam-distillation`, BACKLOG C674).

  ENGINE (golden rows of props/thermo/steamDistillation01_benzene_water, written
  once into steamDistillationTable.json by bin/curate/c674_steam_distillation_table.py):
  the phase split at the two grid values that bracket the three-phase boiling
  (phaseSplitScan), rows above the plateau, the vapour pressures of the two pure
  liquids against temperature, and the boiling temperature and vapour along the
  composition at the two pressures (propertyScan1D).
  RECORDS: the molar masses of the case's two component records; the pressure
  each scan declares; the measured boiling point the pair record quotes.
  PAGE: the sum of two vapour pressures, one linear interpolation of that sum to
  the pressure of the still, mole and mass ratios, the lever rule, differences.
\*---------------------------------------------------------------------------*/

import table from "./steamDistillationTable.json";

export const STEAMDIST_WITNESS = "props/thermo/steamDistillation01_benzene_water";

type Cells = Record<string, Record<string, Record<string, number>>>;
const csv = table.csv as unknown as Cells;

/** ENGINE: one pinned cell of one CSV of the case. */
export function cell(file: string, row: number, col: string): number {
  const v = csv[file]?.[String(row)]?.[col];
  if (v === undefined) throw new Error(`steamDistillationFacts: no cell ${file} ${row}:${col}`);
  return v;
}

/** RECORDS: molar masses of the case's component records, kg/kmol. */
export const MOLAR_MASS = table.molarMass as { water: number; benzene: number };
/** RECORDS: the measured boiling point of water + benzene the pair record quotes, with where it is written. */
export const MEASURED = table.measured as { page: number; T_C: number; water_wt_percent: number; file: string; line: number };

export interface Still {
  id: "atm" | "low";
  /** the phaseSplitScan, the fine vapour-pressure scan and the composition scan of this pressure */
  boil: string; psat: string; txy: string;
  /** row of the last grid value with two liquids only, and of the first with vapour */
  lastLL: number; firstV: number;
  /** the two neighbouring rows of the fine vapour-pressure scan between which the sum crosses the pressure */
  below: number; above: number;
}
export const STILLS: Record<"atm" | "low", Still> = {
  atm: { id: "atm", boil: "boil_atm", psat: "psat_atm", txy: "txy_atm", lastLL: 22, firstV: 23, below: 13, above: 14 },
  low: { id: "low", boil: "boil_50kPa", psat: "psat_50kPa", txy: "txy_50kPa", lastLL: 20, firstV: 21, below: 17, above: 18 },
};

/** RECORDS: the pressure the scan declares, Pa. */
export const pressure = (s: Still): number => (table.pressure_Pa as Record<string, number>)[s.boil]!;

/** ENGINE: the two grid temperatures between which the vapour appears, K. */
export const bracket = (s: Still): { lo: number; hi: number } => ({ lo: cell(s.boil, s.lastLL, "T"), hi: cell(s.boil, s.firstV, "T") });

/** ENGINE: the first row of the scan with vapour: its amount, its composition, the water-rich liquid left. */
export function firstVapour(s: Still): { T: number; V: number; yW: number; yA: number } {
  return { T: cell(s.boil, s.firstV, "T"), V: cell(s.boil, s.firstV, "V"),
    yW: cell(s.boil, s.firstV, "x_V_water"), yA: cell(s.boil, s.firstV, "x_V_benzene") };
}

/** ENGINE: boiling temperatures of the two pure liquids at the still's pressure, K (the two ends of the composition scan). */
export const pureBoiling = (s: Still): { water: number; benzene: number } =>
  ({ water: cell(s.txy, 0, "T_bubble"), benzene: cell(s.txy, 10, "T_bubble") });

/** Rows of the composition scan inside the miscibility gap that the table pins. */
export const FLAT_ROWS = [1, 5, 9] as const;
/** ENGINE: the flat three-phase line of the composition scan: the evaluator's own bisection (0.02 K wide) and its vapour. */
export const flatLine = (s: Still, row: number = FLAT_ROWS[1]): { T: number; yA: number } =>
  ({ T: cell(s.txy, row, "T_bubble"), yA: cell(s.txy, row, "y_eq_benzene") });

export interface PsatRow { T: number; water: number; benzene: number; sum: number }
/** ENGINE rows with the PAGE's sum: one row of a vapour-pressure scan. */
export function psatRow(file: string, row: number): PsatRow {
  const water = cell(file, row, "Psat_water"), benzene = cell(file, row, "Psat_benzene");
  return { T: cell(file, row, "T"), water, benzene, sum: water + benzene };
}
export const PSAT_ROWS = 17;
/** The coarse table of the first step. */
export const psatTable = (): PsatRow[] => Array.from({ length: PSAT_ROWS }, (_, i) => psatRow("psat", i));

/** PAGE: the hand rule.  Linear interpolation, between two neighbouring rows, of the sum to the still's pressure. */
export function handRule(s: Still): { T: number; water: number; benzene: number; yA: number } {
  const a = psatRow(s.psat, s.below), b = psatRow(s.psat, s.above), P = pressure(s);
  if (!(a.sum <= P && P <= b.sum)) throw new Error("steamDistillationFacts: the two rows do not bracket the pressure");
  const f = (P - a.sum) / (b.sum - a.sum);
  const water = a.water + f * (b.water - a.water), benzene = a.benzene + f * (b.benzene - a.benzene);
  return { T: a.T + f * (b.T - a.T), water, benzene, yA: benzene / P };
}

/** PAGE: kg of steam leaving with each kg of organic, from a vapour's mole fractions. */
export const steamPerKg = (yW: number, yA: number): number => (yW * MOLAR_MASS.water) / (yA * MOLAR_MASS.benzene);
/** PAGE: mass per cent of water in a vapour (or its condensate). */
export const waterMassPercent = (yW: number, yA: number): number =>
  100 * yW * MOLAR_MASS.water / (yW * MOLAR_MASS.water + yA * MOLAR_MASS.benzene);
/** PAGE: lever rule, the vapour fraction when the organic-rich liquid has just gone (water-rich liquid taken as pure water). */
export const leverVapour = (zA: number, yA: number): number => zA / yA;
/** ENGINE: mole fraction of benzene in the charge, read where the scan publishes the whole charge as one vapour. */
export const chargeBenzene = (): number => cell("boil_atm_above", 11, "x_V_benzene");
/** PAGE: kelvin to degrees Celsius and back, for the one quoted measurement. */
export const measuredT_K = (): number => MEASURED.T_C + 273.15;

/** ENGINE: rows above the plateau at atmospheric pressure (1 K grid): temperature, vapour amount, benzene in the vapour. */
export const ABOVE_ROWS = [0, 5, 10, 11] as const;
export const aboveRow = (row: number): { T: number; V: number; yA: number } => ({
  T: cell("boil_atm_above", row, "T"), V: cell("boil_atm_above", row, "V"), yA: cell("boil_atm_above", row, "x_V_benzene") });
