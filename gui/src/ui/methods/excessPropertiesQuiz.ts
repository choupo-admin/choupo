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
  excessPropertiesQuiz -- the questions of the chapter `excess-properties`,
  each on one misconception.  Every number comes through
  excessPropertiesFacts.ts; tests/excessProperties.test.ts recomputes the keys.
\*---------------------------------------------------------------------------*/

import { BUBBLE_ONLY, COOL, HEATS, STATE, f, signed } from "./excessPropertiesFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export function excessPropertiesQuiz(): QuizQuestion[] {
  const hot = HEATS[4]!;
  return [
    { id: "exc-sign", steps: [3, 4], origins: ["page"],
      q: "Two liquids form a mixture in which both activity coefficients are above one. What does that say about the heat of mixing?",
      options: ["mixing absorbs heat", "mixing gives off heat", "the heat may have either sign", "the heat is zero"], correct: 2,
      feedback: "Coefficients above one mean gᴱ above zero.  The heat is a slope of gᴱ/T, a different quantity.  Ethanol and water at 25 °C have gᴱ above zero and give off heat.",
      hint: "One is a value of the function, the other a slope.", hintStep: 4 },
    { id: "exc-part", steps: [8], origins: ["page"],
      q: "An activity model is chosen for a mixture. Which part of the enthalpy of the mixture does it provide?",
      options: ["the whole enthalpy", "the excess part alone", "the enthalpy of the pure liquids", "the heat of vaporization"], correct: 1,
      feedback: "The enthalpies of the pure liquids come from the records of the components.  The model adds the correction hᴱ.",
      hint: "Look at what stands beside hᴱ in the equation for h.", hintStep: 8 },
    { id: "exc-slope", steps: [3], origins: ["engine", "page"],
      q: `At 25 °C and equal moles gᴱ rises with temperature while the heat of mixing is ${f(STATE.hE, 0)} J/mol. A classmate reads the slope of gᴱ against T as the heat and finds the wrong sign. What was read?`,
      options: ["the excess heat capacity", "the activity coefficient", "the excess volume", "minus the excess entropy"], correct: 3,
      feedback: "The slope of gᴱ against T is −sᴱ.  The heat is the slope of gᴱ/T against 1/T.",
      hint: "Write gᴱ = hᴱ − T sᴱ and look at what multiplies T.", hintStep: 3 },
    { id: "exc-entropy", steps: [4], origins: ["engine", "reference", "page"],
      q: `gᴱ is ${signed(STATE.gE, 0)} J/mol from an activity model, and a calorimeter gives a heat of mixing of ${f(COOL.measured, 0)} J/mol. What more must be measured to know the excess entropy?`,
      options: ["nothing: it follows by subtraction", "the heat capacity down to 0 K", "the density of the mixture", "the vapor pressure of each liquid"], correct: 0,
      feedback: `T sᴱ = hᴱ − gᴱ = ${f(COOL.measured, 0)} − ${f(STATE.gE, 0)} = ${f(COOL.measured - STATE.gE, 0)} J/mol; divide by 298.15 K.`,
      hint: "Three terms, one equation.", hintStep: 4 },
    { id: "exc-volume", steps: [6], origins: ["page"],
      q: "An activity model written in temperature and composition returns an excess volume of zero. What can be concluded about the volume of the mixture?",
      options: ["the volumes of the liquids add up", "the liquid is incompressible", "nothing: the model is silent on volume", "the mixture shrinks"], correct: 2,
      feedback: "A formula without pressure has zero slope with pressure for every mixture.  The volume must come from a density.",
      hint: "Would the answer change for another pair of liquids?", hintStep: 6 },
    { id: "exc-fit", steps: [7], origins: ["reference", "page"],
      q: `A set of parameters reproduces the boiling points of a mixture with a mean error of ${f(BUBBLE_ONLY.meanError, 2)} K. Is its heat of mixing reliable?`,
      options: ["yes, since both come from the same function", "yes, if the error is below 1 K", "only if the pressure was constant", "not for that reason: the slope was never tested"], correct: 3,
      feedback: `Boiling points fix the value of gᴱ and leave its tilt almost free.  A set with that very error gave ${signed(BUBBLE_ONLY.hE, 0)} J/mol where the calorimeter reads ${f(COOL.measured, 0)}.`,
      hint: "Ask which property the parameters were fitted to.", hintStep: 7 },
    { id: "exc-temperature", steps: [4], origins: ["engine", "reference", "page"],
      q: `Near equal moles of ethanol and water, the entropy term carries ${f(100 * COOL.share, 0)} % of gᴱ at ${f(COOL.t, 0)} °C. How much does it carry at ${f(hot.t, 0)} °C?`,
      options: [`the same ${f(100 * COOL.share, 0)} %, since it is a property of the pair`, `about ${f(100 * hot.share, 0)} %`, "all of it", "none, since the molecules move too fast"], correct: 1,
      feedback: `At ${f(hot.t, 0)} °C mixing absorbs ${f(hot.measured, 0)} J/mol, so the heat has the larger part of gᴱ.  A statement about the origin of the deviation needs its temperature.`,
      hint: "Follow the blue bars from left to right.", hintStep: 4 },
  ];
}

export const EXC_QUIZ: readonly QuizQuestion[] = excessPropertiesQuiz();
