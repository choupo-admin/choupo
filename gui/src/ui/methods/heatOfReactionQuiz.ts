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
  heatOfReactionQuiz -- the questions of the chapter `heat-of-reaction`.  Every
  number comes through heatOfReactionFacts.ts; tests/heatOfReaction.test.ts
  recomputes the keys.
\*---------------------------------------------------------------------------*/

import { DUTY, EXTENT, FAIL, FAILURE, GLYCOL, HYDRATION, HYDRATION_SPREAD, LIQ, ESTER_SPREAD, TANK, corrected, f } from "./heatOfReactionFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export function heatOfReactionQuiz(): QuizQuestion[] {
  const [o, w, e] = GLYCOL, at = TANK.stated;
  return [
    { id: "hor-hess", steps: [2], origins: ["engine", "page"],
      q: `Liquid ethylene oxide has an enthalpy of formation of ${f(o.s.liquid, 1)} kJ/mol, water ${f(w.s.liquid, 1)} and ethylene glycol ${f(e.s.liquid, 1)}. What is the heat of making the glycol from the other two?`,
      options: [`${f(e.s.liquid + o.s.liquid + w.s.liquid, 1)} kJ/mol`, `${f(-HYDRATION, 1)} kJ/mol`, `${f(HYDRATION, 1)} kJ/mol`, `${f(e.s.liquid, 1)} kJ/mol`], correct: 2,
      feedback: "Product less reactants.  The product lies lower than the reactants, so the heat of reaction is negative and heat is given off.",
      hint: "Take the height of the product and subtract that of the two reactants together.", hintStep: 2 },
    { id: "hor-phase", steps: [3], origins: ["page"],
      q: "Two substances react in a liquid. The products have larger heats of vaporization than the reactants. How does the heat given off in the liquid compare with that of the same reaction between gases?",
      options: ["it is larger", "it is smaller", "it is the same, since enthalpy depends on the state alone", "it depends on the pressure of the vapor"], correct: 0,
      feedback: "On becoming liquid the products go down farther than the reactants, so the drop from reactants to products grows.  In the esterification it is the other way round, and the liquid gives off less.",
      hint: "Lower both levels, each by its own heat of vaporization.", hintStep: 3 },
    { id: "hor-uncertainty", steps: [5], origins: ["engine", "page"],
      q: `Two heats come from the same kind of table: ${f(LIQ, 1)} ± ${f(ESTER_SPREAD, 1)} kJ/mol and ${f(HYDRATION, 1)} ± ${f(HYDRATION_SPREAD, 1)} kJ/mol. For which reaction should the heat be measured before a cooler is sized?`,
      options: ["the second, because its heat is larger", "both, because both carry an error of a few kJ/mol", "neither, because the tables are accurate to a fraction of a percent", "the first, because the error is as large as the heat"], correct: 3,
      feedback: `The first heat is uncertain by more than its own size, so even its sign is in doubt.  The second is known to ${f(-100 * HYDRATION_SPREAD / HYDRATION, 0)} %.`,
      hint: "Divide each uncertainty by its heat.", hintStep: 5 },
    { id: "hor-slope", steps: [6], origins: ["page"],
      q: "Why is a small heat of reaction hard to obtain from equilibrium constants measured at two temperatures?",
      options: ["the constant does not depend on temperature", "the constant hardly changes, so its errors are a large part of the change", "the reaction does not reach equilibrium", "equilibrium constants cannot be measured in liquids"], correct: 1,
      feedback: "The heat is read from the ratio of two constants.  When the ratio is close to one, an error of a few percent in it is a large part of what is being measured.",
      hint: "Example 6 changes the ratio by 5 %.", hintStep: 6 },
    { id: "hor-duty", steps: [7, 8], origins: ["engine", "page"],
      q: `In a tank ${f(EXTENT, 4)} mol react each second and the engine reports a duty of ${f(DUTY, 3)} kW. A declared heat lies ${f(-at.difference, 2)} kJ/mol below the one from the tables. What is the corrected duty?`,
      options: [`${f(DUTY, 3)} kW, since the run has not changed`, `${f(2 * DUTY - corrected(at.difference), 3)} kW`, `${f(DUTY + at.difference, 3)} kW`, `${f(corrected(at.difference), 3)} kW`], correct: 3,
      feedback: `Each mole gives off ${f(-at.difference, 2)} kJ more, and ${f(EXTENT, 4)} mol/s × ${f(-at.difference, 2)} kJ/mol = ${f(-EXTENT * at.difference, 3)} kW more heat must be removed.`,
      hint: "Multiply the difference by the extent of reaction per second.", hintStep: 8 },
    { id: "hor-declared", steps: [8], origins: ["engine"],
      q: "A user declares a measured heat for the reaction of a stirred tank held at one temperature. What does the engine do with it?",
      options: ["it replaces the enthalpies of formation", "it changes the duty and leaves the conversion", "it prints the difference from its own value and does not apply it", "it ignores the block without a word"], correct: 2,
      feedback: "The run prints the declared value, the one from the enthalpies of formation and the difference, at the declared temperature and phase.  The duty stays on the enthalpies of formation, and the result says so.",
      hint: "Look at the row of the reported duty in Example 8.", hintStep: 8 },
    { id: "hor-failure", steps: [9], origins: ["engine", "page"],
      q: `A batch at ${f(FAIL.T0, 0)} K would end at ${f(FAIL.base.T, 1)} K if its cooling failed, and its liquid boils at ${f(FAILURE.boiling, 1)} K. How much larger may the heat of reaction be before the liquid boils?`,
      options: [`about ${f(100 * (FAIL.limit - 1), 0)} %`, `about ${f(100 * FAIL.rise / FAIL.T0, 0)} %`, "about 20 %", "any amount, since the reaction has already started"], correct: 0,
      feedback: `The rise is ${f(FAIL.rise, 1)} K and ${f(FAILURE.boiling - FAIL.base.T, 1)} K are left.  The rise grows in proportion to the heat, so ${f(FAILURE.boiling - FAIL.base.T, 1)}/${f(FAIL.rise, 1)} is all the margin.`,
      hint: "Compare what is left with the rise, not with the temperature.", hintStep: 9 },
  ];
}

export const HEAT_QUIZ: readonly QuizQuestion[] = heatOfReactionQuiz();
