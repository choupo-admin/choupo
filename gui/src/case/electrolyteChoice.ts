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
  electrolyteChoice -- the choice of an electrolyte model as ordered questions
  (BACKLOG C1049).  THE ONE HOME of the decision: the selection of the chapter
  `electrolyte-models` asks these questions, and the chapter
  `two-electrolyte-rulers` draws them as a path.  The first question answered
  with yes decides.  NO PHYSICS and no number of a run: each verdict names the
  declaration of a case and its reason.
\*---------------------------------------------------------------------------*/

export interface ChoiceAnswers {
  /** An amine solution that absorbs CO2 from a gas. */
  amine: boolean;
  /** A solvent besides water. */
  otherSolvent: boolean;
  /** Volatile weak electrolytes dissolved in water: H2S, CO2 or NH3 with their ions, and no amine. */
  acidGases: boolean;
  /** A concentrated mixture with a formulation of its own, and nothing else dissolved: LiBr-water or NaOH-water. */
  dedicatedMixture: boolean;
  /** A temperature away from 25 C, or heats among the questions. */
  temperatureOrHeat: boolean;
  /** Every ion of the solution stands in one closed set of extended UNIQUAC. */
  insideOneSet: boolean;
  /** What is asked of the solution: scaling, osmotic pressure or pH of a water, or the behavior of one concentrated salt. */
  question: "water" | "concentrated";
  /** Highest ionic strength the solution reaches, mol/kg. */
  ionicStrength: "below0.1" | "above0.1";
}

/** What the solution is for: a water near 25 C, a mixed solvent, amine gas treating, volatile weak electrolytes, a mixture with its
 *  own formulation, ions of one closed set, or a salt in water outside those uses ("record": its records decide). */
export type ChoiceUse = "waters" | "mixedSolvent" | "amine" | "volatile" | "dedicated" | "oneSet" | "record";
export type ChoiceModel = "davies" | "pitzerHMW" | "eNRTL" | "edwardsPitzer" | "dedicated" | "extendedUNIQUAC" | "byRecord";

export interface ChoiceVerdict {
  use: ChoiceUse;
  model: ChoiceModel;
  /** The word a case declares, and where. */
  declare: string;
  because: string[];
  /** EduTool that teaches the model's use further, when one exists. */
  seeTool?: string;
}

/** One question of the path: `asks` in few words, `yes` on the answers, and the use that a yes leads to. */
export interface ChoiceStep { use: ChoiceUse; asks: string; yes: (a: ChoiceAnswers) => boolean }

/** The questions in the order that decides.  First what is in the liquid besides water and ions, since it takes most models out of the
 *  field; then the one mixture with its own formulation; then temperature and heats; the waters near 25 C are what remains. */
export const CHOICE_PATH: readonly ChoiceStep[] = [
  { use: "amine", asks: "An amine that absorbs CO₂?", yes: (a) => a.amine },
  { use: "mixedSolvent", asks: "A solvent besides water?", yes: (a) => a.otherSolvent },
  { use: "volatile", asks: "NH₃, CO₂ or H₂S dissolved in the water?", yes: (a) => a.acidGases },
  { use: "dedicated", asks: "Concentrated LiBr or NaOH in water, and nothing else?", yes: (a) => a.dedicatedMixture },
  { use: "oneSet", asks: "Away from 25 °C, or heats, with every ion in one set?", yes: (a) => a.temperatureOrHeat && a.insideOneSet },
  { use: "record", asks: "Away from 25 °C, or heats, or one concentrated salt?", yes: (a) => a.temperatureOrHeat || a.question === "concentrated" },
  { use: "waters", asks: "What remains: a water near 25 °C", yes: () => true },
];

const VERDICT: Readonly<Record<ChoiceUse, (a: ChoiceAnswers) => ChoiceVerdict>> = {
  amine: () => ({
    use: "amine", model: "eNRTL",
    declare: "aqueous { activityModel { ionic eNRTL; set Zhang2011; } } (formulation electrolyteGammaPhi)",
    because: [
      "The amine is a molecule and part of the solvent, and it reacts with CO2 to ions.  eNRTL gives the molecules and the ions "
        + "one expression.",
      "A named set carries the interaction parameters with the equilibrium constants and the Henry constant they were fitted with.  "
        + "The sets of the catalogue are for monoethanolamine; the cases mea01_austgen1989 and mea03_zhang2011 declare them.",
    ],
  }),
  mixedSolvent: () => ({
    use: "mixedSolvent", model: "eNRTL",
    declare: "aqueous { activityModel { model eNRTL; } } with the second solvent among the components",
    because: [
      "In a package the second solvent enters eNRTL through the permittivity and the molar volume of the mixture and through the Born "
        + "energy of the ions.  Pitzer's virial coefficients are fitted in water.",
      "The single-salt records of the catalogue are for water at 298.15 K.  The operation enrtlMixedSolvent also takes a pair of numbers "
        + "for the salt with the alcohol, as the case enrtl_mixed_nacl_ethanol_esteso does.",
    ],
    seeTool: "two-electrolyte-rulers",
  }),
  volatile: () => ({
    use: "volatile", model: "edwardsPitzer",
    declare: "activityModel edwardsPitzer; (speciate) or model EdwardsPitzer; (aqueousProperties)",
    because: [
      "NH3, CO2 and H2S dissolve partly as neutral molecules, and a neutral solute is salted "
        + "out by the ions around it.  Davies gives a neutral species a coefficient of exactly 1 "
        + "at every ionic strength, so it cannot express that.",
      "The Edwards-Maurer-Newman-Prausnitz truncation of Pitzer's expansion carries "
        + "molecule-ion terms and was built for these volatile weak electrolytes.",
    ],
    seeTool: "sour-water",
  }),
  dedicated: () => ({
    use: "dedicated", model: "dedicated",
    declare: "LiBr-water: components ( LiBr water ); with a general model, and the engine finds the formulation.  "
      + "NaOH-water: aqueous { activityModel { model OlssonNaOH; } }",
    because: [
      "LiBr-water and NaOH-water reach concentrations at which a formulation written for that one "
        + "mixture, on its own measurements, replaces a general model.",
      "For LiBr-water the engine finds it from the exact set of components, announces it with its window and refuses a state outside.  "
        + "With a third component the set is another one, and the declared general model answers.  For NaOH-water the case names the formulation.",
    ],
    seeTool: "two-electrolyte-rulers",
  }),
  oneSet: () => ({
    use: "oneSet", model: "extendedUNIQUAC",
    declare: "aqueous { activityModel { ionic extendedUNIQUAC; set Thomsen1996; } } (formulation electrolyteGammaPhi)",
    because: [
      "Every fitted pair of a closed set carries its own temperature term, so the salts and their mixtures move together from 0 to 110 °C, "
        + "and the heat of mixing enters the enthalpy of the liquid.  The case euniquac03_nacl_kcl_heater declares it.",
      "For one salt, compare first with its Pitzer record: where the record was fitted over the temperatures of the task, as that of NaCl was, it is the closer of the two.",
      "A package on a set stops if solids are declared.  A question about scaling stays with Pitzer and with the temperatures its records hold.  "
        + "One set, Leal2025, prices five solids in a single speciate operation; in sodium chloride its gypsum lies about half above the measurements.",
    ],
    seeTool: "two-electrolyte-rulers",
  }),
  record: (a) => ({
    use: "record", model: "byRecord",
    declare: "aqueous { activityModel { model Pitzer; } } or { model eNRTL; } (formulation electrolyteGammaPhi)",
    because: [
      "A salt in water outside the waters near 25 °C is only as good as its record, and the record is read before the model is named.",
      ...(a.temperatureOrHeat ? ["Away from 25 °C, or for a heat of dilution, take the Pitzer pair if it carries temperature terms, and "
        + "stay inside the window they were fitted in.  The eNRTL records of single salts hold at 298.15 K only."] : []),
      ...(a.question === "concentrated" ? ["At 25 °C a concentrated salt may take either model.  Each holds up to the last molality of the "
        + "data it was fitted to, and the two part beyond it."] : []),
      "The run announces a temperature outside the span that a record declares.  A molality outside its range passes in silence.  A case with its own "
        + "measurements refits either model with electrolyteFit.",
    ],
    seeTool: a.temperatureOrHeat ? "electrolyte-temperature" : "electrolyte-side-by-side",
  }),
  waters: (a) => a.ionicStrength === "below0.1" ? {
    use: "waters", model: "davies",
    declare: "activityModel davies; (speciate) or model Davies; (aqueousProperties)",
    because: [
      "Below about I = 0.1 mol/kg the charge of an ion decides almost all of its "
        + "non-ideality, and Davies needs no parameter beyond the charge.",
      "Pitzer is equally valid there, and is the alternative when the solution may concentrate.",
    ],
  } : {
    use: "waters", model: "pitzerHMW",
    declare: "activityModel pitzerHMW; (speciate) or model PitzerHMW; (aqueousProperties)",
    because: [
      "Above I = 0.1 mol/kg the specific short-range interactions of each ion pair matter, and "
        + "Davies does not carry them; Pitzer's binary coefficients do.",
      "In a water with several salts the ions of one meet the ions of the other: Pitzer's mixing parameters "
        + "theta and psi carry that, and the Harvie-Moller-Weare assembly sums them with the "
        + "single-salt binaries.",
      "The parameters and the solubility constants are one set, for water near 25 °C and up to about 6 mol/kg.",
    ],
    seeTool: "electrolyte-parameter-sets",
  },
};

/** The decision: the first question of the path that is answered with yes.  Each verdict names its reason; none of them is a ranking. */
export function chooseModel(a: ChoiceAnswers): ChoiceVerdict {
  return VERDICT[CHOICE_PATH.find((s) => s.yes(a))!.use](a);
}
