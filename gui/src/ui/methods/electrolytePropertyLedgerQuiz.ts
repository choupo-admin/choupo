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
  electrolytePropertyLedgerQuiz -- the questions of the chapter
  `electrolyte-property-ledger`, each on one misconception.  Every number comes
  through electrolytePropertyLedgerFacts.ts;
  tests/electrolytePropertyLedger.test.ts recomputes the keys.
\*---------------------------------------------------------------------------*/

import { DUTY, L_50, L_PPM, L_STATE, STATE, X_W, f, measuredAt, signed } from "./electrolytePropertyLedgerFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export function electrolytePropertyLedgerQuiz(): QuizQuestion[] {
  return [
    { id: "epl-enthalpy", steps: [6], origins: ["engine", "page"],
      q: "The extended UNIQUAC set is chosen for a brine. Which part of the enthalpy of the brine does it give?",
      options: ["the whole enthalpy", "the enthalpy of the ions, without that of the water", "only the part that comes from the ions feeling each other", "the heat capacity, from which the enthalpy follows"], correct: 2,
      feedback: `The model gives L.  For the brine of the chapter that is about ${f(L_PPM, 0)} millionths of the enthalpy of the stream, and yet its change is ${f(100 * DUTY.model / DUTY.sum, 0)} % of the duty of a heater.`,
      hint: "Find L in the equation for H and look at what stands beside it.", hintStep: 6 },
    { id: "epl-sign", steps: [2, 4], origins: ["engine", "page"],
      q: `At 1 mol/kg the mean activity coefficient is ${f(STATE.gamma, 3)}, below one. What does this say about the heat when the brine is diluted?`,
      options: ["nothing: the heat is a slope with temperature", "dilution gives off heat", "dilution takes in heat", "the heat is zero"], correct: 0,
      feedback: `The coefficient is below one at 25 and at 50 °C, while L changes from ${f(L_STATE, 0)} to ${signed(L_50, 0)} J per kg of water.  The value of the function does not fix its slope.`,
      hint: "One is a slope with the amount of salt, the other a slope with temperature.", hintStep: 4 },
    { id: "epl-zero", steps: [2], origins: ["page"],
      q: "The UNIQUAC formula returns a value for the sodium ion. Why is it divided by its value in pure water?",
      options: ["to change from moles to kilograms", "because the ion carries a charge", "to make the liquid neutral", "because a liquid of pure sodium ions does not exist to compare with"], correct: 3,
      feedback: "An activity coefficient needs a state in which it is one.  For ethanol that is pure ethanol.  For an ion it is the ion alone in much water.",
      hint: "In which liquid is the coefficient of an ion equal to one?", hintStep: 2 },
    { id: "epl-water", steps: [2], origins: ["engine", "page"],
      q: `In the brine of the chapter ${f(100 * X_W, 1)} % of the particles are water molecules. What is the water activity?`,
      options: [`${f(X_W, 4)}, the mole fraction of water`, `${f(STATE.aw, 4)}, a little more than the mole fraction`, `${f(STATE.phi, 4)}, the osmotic coefficient`, `${f(STATE.gamma, 4)}, the coefficient of the salt`], correct: 1,
      feedback: `The water has a coefficient of its own, ${f(STATE.aw / X_W, 4)}.  It is close to one, and the osmotic coefficient is there to make the difference visible.`,
      hint: "Activity is mole fraction times a coefficient.", hintStep: 2 },
    { id: "epl-capacity", steps: [4], origins: ["engine", "page"],
      q: "The model prints no heat capacity. Does a heater on this model leave out the excess heat capacity?",
      options: ["yes, and the duty is too small", "yes, unless the user types it in", "no: the change of L between inlet and outlet contains it", "no: the excess heat capacity is zero"], correct: 2,
      feedback: `The heater takes H at the outlet less H at the inlet.  From 25 to 50 °C the change of L is ${f(L_50, 0)} − (${f(L_STATE, 0)}) = ${f(L_50 - L_STATE, 0)} J per kg of water.`,
      hint: "Write the heat as a difference of two enthalpies.", hintStep: 4 },
    { id: "epl-pairs", steps: [8], origins: ["page"],
      q: "A set holds sodium from NaCl and nitrate from KNO₃. Can it be used for NaNO₃?",
      options: ["yes: each ion brings its own parameters", "yes, if the brine is dilute", "yes, at 25 °C only", "only if the pair of sodium and nitrate was fitted too"], correct: 3,
      feedback: "The size and the surface belong to each ion.  The energies belong to pairs, and the pair of sodium and nitrate needs data on solutions that hold both.",
      hint: "Count what belongs to an ion and what belongs to a pair.", hintStep: 8 },
    { id: "epl-solid", steps: [7], origins: ["reference", "page"],
      q: `A model gives the activity coefficient of NaCl at every molality, close to the tabulated ${f(measuredAt(6).gamma, 3)} at 6 mol/kg. What more is needed to know how much salt dissolves?`,
      options: ["the solubility product of the solid", "nothing: the coefficient is one at saturation", "the osmotic coefficient", "the relative enthalpy"], correct: 0,
      feedback: "Saturation is a balance between the liquid and the crystal.  The model describes the liquid.  The crystal enters through its solubility product.",
      hint: "Which phase does the function describe?", hintStep: 7 },
  ];
}

export const EPL_QUIZ: readonly QuizQuestion[] = electrolytePropertyLedgerQuiz();
