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
  utilitiesHeatFacts -- what the chapter "Heating and cooling utilities"
  (tool id `utilities-heat-quality`, BACKLOG C604) reads from engine runs.

  ENGINE (golden rows, written once into utilitiesHeatTable.json by
  bin/curate/c604_utilities_table.py; gui/tests/utilitiesHeatFacts.test.ts
  holds the table equal to the case files):
    (S) props/thermo/steamLevels01_utility_ladder_supercritical: water on
        IAPWS-95, saturation at the three steam records' supply temperatures
        and near the critical point, a subcritical isobar (10 MPa) and a
        supercritical one (25 MPa).
    (N) props/electrolyte/neutralWater01_pH_against_temperature: the pH of pure
        water solved from electroneutrality at 25, 100 and 250 C.
  RECORDS: T_in, P and dutyPerKg of the three steam records.
  PAGE: the latent heat hV - hL, the relative gap of a record's value from the
  engine's and of its pressure, the ratio of the liquid and vapour densities.
\*---------------------------------------------------------------------------*/

import table from "./utilitiesHeatTable.json";

export const STEAM_WITNESS = "props/thermo/steamLevels01_utility_ladder_supercritical";
export const WATER_WITNESS = "props/electrolyte/neutralWater01_pH_against_temperature";

type Rows = Record<string, Record<string, number>>;
const steam = table.steam as Rows;
const neutral = table.neutralWater as Rows;
const records = table.records as Record<string, { T_in: number; P_bar: number | null; dutyPerKg: number }>;

/** ENGINE: one golden row of the steam case. */
export function steamRow(op: string, key: string): number {
  const v = steam[op]?.[key];
  if (v === undefined) throw new Error(`utilitiesHeatFacts: no row ${op}/${key}`);
  return v;
}

export interface Level { op: string; record: string; T: number; psat: number; recordP_bar: number | null; recordLatent: number;
  /** ENGINE: the boiling temperature at the record's own pressure, K (steamTables isobar, diagnostic Tsat_K; IF97). */
  tsatAtRecordP: number }

/** The three steam levels: the record's supply temperature, the engine's psat there, the record's own pressure and latent heat. */
export const STEAM_LEVELS: readonly Level[] = [
  { op: "satLP", record: "steamLP", tsat: "tsatLP" }, { op: "satMP", record: "steamMP", tsat: "tsatMP" },
  { op: "satHP", record: "steamHP", tsat: "tsatHP" },
].map((l) => ({
  op: l.op, record: l.record, T: steamRow(l.op, "T"), psat: steamRow(l.op, "psat"),
  recordP_bar: records[l.record]!.P_bar, recordLatent: records[l.record]!.dutyPerKg,
  tsatAtRecordP: steamRow(l.tsat, "Tsat_K"),
}));

/** ENGINE: the boiling temperature at the pressure a steam record types, K; null for a record the case does not run. */
export function tsatAtRecordPressure(record: string): number | null {
  return STEAM_LEVELS.find((l) => l.record === record)?.tsatAtRecordP ?? null;
}

/** PAGE: the latent heat of a saturation state, J/kg. */
export function latentHeat(op: string): number { return steamRow(op, "hV") - steamRow(op, "hL"); }

/** PAGE: relative gap of a record's value from the engine's, (record - engine)/engine. */
export function relGap(record: number, engine: number): number { return (record - engine) / engine; }

/** The saturation states from the 525 K level to the critical point, by temperature. */
export const APPROACH_OPS: readonly string[] = ["satHP", "satNear640", "satNear646"];

/** The two isobars: operation names and their pressure, MPa. */
export const SUBCRITICAL_OPS = { p_MPa: 10, ops: ["sub10MPa_T560", "sub10MPa_T600"] } as const;
export const SUPERCRITICAL_OPS = {
  p_MPa: 25,
  ops: ["super25MPa_T600", "super25MPa_T640", "super25MPa_T650", "super25MPa_T660", "super25MPa_T700", "super25MPa_T800"],
} as const;

/** ENGINE: the solved pH of pure water at 25, 100 and 250 C (operations pure25, pure100, pure250). */
export const NEUTRAL_PH = [25, 100, 250].map((tC) => ({
  tC, pH: neutral[`pure${tC}`]!.pH!, mOH: neutral[`pure${tC}`]!.m_OH!,
}));
