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
  electrolyteChoiceFacts -- how far each electrolyte model reaches (BACKLOG
  C1049): seven tasks by four kinds of model.  THE ONE HOME of this
  comparison; the figure and the table of `two-electrolyte-rulers` read it and
  the other chapters of the node link there.  Each cell names a case of the
  tree, or a run stored by bin/curate/c1049_ruler_rows.py;
  tests/twoElectrolyteRulers.test.ts opens every case named here.
\*---------------------------------------------------------------------------*/

import { LIBR_WINDOW } from "./electrolyteSideBySideData.js";
import table from "./twoElectrolyteRulersTable.json";

export const REACH_MODELS = ["pitzer", "set", "enrtl", "own"] as const;
export type ReachModel = (typeof REACH_MODELS)[number];
export const REACH_NAME: Readonly<Record<ReachModel, string>> = { pitzer: "Pitzer", set: "extended UNIQUAC", enrtl: "eNRTL", own: "own formulation" };

/** held: compared with measurements in the tree.  answers: it gives numbers without that support; the text says what the run prints.
 *  stops: the run ends and names what it lacks.  one: held to measurements, for one mixture only. */
export type ReachMark = "held" | "answers" | "stops" | "one";
export const MARK_NAME: Readonly<Record<ReachMark, string>> = {
  held: "held to measurements", answers: "answers without them: read the run", stops: "stops and names what it lacks", one: "held, for its one mixture",
};
export interface ReachCell { mark: ReachMark; text: string; cases: readonly string[] }
export interface ReachRow { id: string; task: string; cells: Readonly<Record<ReachModel, ReachCell>> }

const c = (mark: ReachMark, text: string, ...cases: string[]): ReachCell => ({ mark, text, cases });
const last = table.at25.NaCl.rows.at(-1)!.m, libr = `${LIBR_WINDOW.tMin.toFixed(0)} to ${LIBR_WINDOW.tMax.toFixed(0)} K`;

export const REACH: readonly ReachRow[] = [
  { id: "in-temperature", task: "Another temperature, where data exist", cells: {
    pitzer: c("held", "Pair by pair.  NaCl from 0 to 100 °C stays close; KCl drifts away as it warms.", "archer01_nacl_cold_to_hot", "pitzer_kcl_temperature_anchor"),
    set: c("held", "The whole set together, 0 to 110 °C.", "euniquac01_nacl_thomsen1996"),
    enrtl: c("answers", "Single salts hold at 25 °C; the run announces any other temperature.  A named amine set carries its own temperatures.", "evaporator07_nacl_enrtl", "mea01_austgen1989"),
    own: c("one", `LiBr-water, ${libr}.`, "libr01_patek_absorption"),
  } },
  { id: "out-temperature", task: "A temperature beyond the data", cells: {
    pitzer: c("answers", "Announced where the record declares its span; KCl at 120 °C passes in silence."),
    set: c("answers", "Announced above 110 °C."),
    enrtl: c("answers", "Announced.", "evaporator07_nacl_enrtl"),
    own: c("stops", "LiBr-water stops outside its window and beyond its crystallization line.", "libr01_patek_absorption"),
  } },
  { id: "concentration", task: "High concentration", cells: {
    pitzer: c("held", `To about 6 mol/kg; NaCl to ${last} mol/kg.  Beyond, silence.`, "pitzer_gamma_hamer_wu"),
    set: c("held", "To 6 mol/kg.  Caustic soda beyond it goes far off, in silence.", "euniquac04_nacl_kcl_thomsen1999_garcia2006", "euniquac02_naoh_ions_thomsen1996"),
    enrtl: c("held", "To the last row that each record was fitted to.  Beyond, silence.", "electrolyteFit01_nacl"),
    own: c("one", "The reason these exist: NaOH-water past 20 mol/kg, LiBr-water to its solid.", "olsson01_naoh_high_concentration", "libr01_patek_absorption"),
  } },
  { id: "solvent", task: "A second solvent", cells: {
    pitzer: c("answers", "Keeps the numbers of pure water; the run says so.", "crystalliser12_nacl_pitzer_antisolvent"),
    set: c("stops", "Water and the ions of its tables only."),
    enrtl: c("held", "NaCl in water and ethanol.", "enrtl_mixed_nacl_ethanol_esteso"),
    own: c("answers", "A third component makes another mixture.  For LiBr-water the declared general model then answers.", "libr01_patek_absorption"),
  } },
  { id: "solids", task: "Which solids form", cells: {
    pitzer: c("held", "Two carbonates against measured solubilities; the sequence of salts of an evaporating brine.", "pb82_calcite_open_co2", "lithium03_li2co3_solubility_T", "evaporite01_major_salts"),
    set: c("stops", "A package on a set takes no solid."),
    enrtl: c("answers", "One salt at a time, from its measured solubility in water.", "crystalliser06_nacl_antisolvent"),
    own: c("one", "LiBr-water: a measured crystallization line.", "libr01_patek_absorption"),
  } },
  { id: "heat", task: "The heat of mixing, in the enthalpy", cells: {
    pitzer: c("held", "One salt with a calorimetric fit: included.  Many ions: left out, and the run prints how much.", "pitzer_lphi_silvester1978"),
    set: c("held", "Included, for any mixture of the set.", "euniquac01_nacl_thomsen1996", "euniquac03_nacl_kcl_heater"),
    enrtl: c("answers", "One salt: left out.  An amine set carries the heat of absorption.", "evaporator07_nacl_enrtl", "mea01_austgen1989"),
    own: c("one", "Part of the formulation.", "olsson01_naoh_high_concentration"),
  } },
  { id: "no-data", task: "A salt with no data", cells: {
    pitzer: c("answers", "Alone, the salt stops the run.  Among many ions its pair counts as zero, in silence."),
    set: c("stops", "The run names the ion and lists those of the set."),
    enrtl: c("stops", "The run names the pair and the file it looked for."),
    own: c("stops", "It knows its own mixture and no other."),
  } },
];
