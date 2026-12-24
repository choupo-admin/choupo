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
  twoElectrolyteRulersQuiz -- the questions of the chapter
  `two-electrolyte-rulers`, each on one misconception.  Every number comes
  through twoElectrolyteRulersFacts.ts; tests/twoElectrolyteRulers.test.ts
  recomputes the keys.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import { AAD25, KCL_80, NAOH, SHARED, WINDOW_T, f, naohAt } from "./twoElectrolyteRulersFacts.js";

export function twoElectrolyteRulersQuiz(): QuizQuestion[] {
  const top = naohAt(20), between = SHARED[1]!;
  return [
    { id: "ter-fine", steps: [1, 8], origins: ["engine", "page"],
      q: `On sodium chloride at 25 °C the mean deviation is ${f(AAD25.NaCl.pitzer.gamma, 2)} % for Pitzer and ${f(AAD25.NaCl.set.gamma, 2)} % for extended UNIQUAC. What does this decide?`,
      options: ["Pitzer is the choice for every task", "Pitzer is the closer one for this salt at this temperature", "extended UNIQUAC has an error in its parameters", "the measured table is wrong by the difference"], correct: 1,
      feedback: "The deviation measures how fine a model is on one salt.  How many salts, mixtures and temperatures it serves is another question, and the task asks both.",
      hint: "Which salts and which temperatures entered the two means?", hintStep: 1 },
    { id: "ter-born", steps: [2], origins: ["page"],
      q: "A set holds sodium, potassium, chloride and sulfate. Which of these did the authors need measurements for, and which comes without a new number?",
      options: ["every solution needed its own measurements", "nothing was measured: the salts follow from their ions", "the mixtures were measured and the single salts follow", "each salt needed measurements; any mixture of the four ions comes free"], correct: 3,
      feedback: "The number for a cation with an anion comes from data on that salt.  Once every pair is printed, any proportion of the ions can be calculated.",
      hint: "Look at the orange cells of the triangle, and at the cells marked 2.", hintStep: 2 },
    { id: "ter-merge", steps: [3], origins: ["engine"],
      q: `Two published sets share ${between.fitted} fitted pairs, and ${between.moved} of them carry other numbers. A brine needs one ion from each. What is sound?`,
      options: ["use one set that holds every ion, or measure and fit", "copy the row of the other ion from the second set", "average the shared pairs of the two", "run each half of the brine on its own set"], correct: 0,
      feedback: "The numbers of a set compensate for each other.  A borrowed row meets partners it was never fitted with.",
      hint: "What was fitted together stays together.", hintStep: 3 },
    { id: "ter-25", steps: [4], origins: ["engine", "reference"],
      q: "Someone writes that Pitzer is a model for 25 °C. Which correction is right?",
      options: ["it holds at any temperature", "it holds below 25 °C only", "its window belongs to each salt's record: sodium chloride is held to data from 0 to 100 °C", "it holds wherever the run prints a number"], correct: 2,
      feedback: `The record decides.  That of potassium chloride has slopes taken at 25 °C, and at 80 °C it stands ${f(KCL_80.pitzer, 1)} % from the measured rows; that of sodium chloride was fitted over the whole range.`,
      hint: "Compare the two blue lines of the temperature figure.", hintStep: 4 },
    { id: "ter-directions", steps: [5], origins: ["engine", "reference"],
      q: `The set of 1996 is stated from ${f(WINDOW_T[0], 0)} to ${f(WINDOW_T[1], 0)} °C. May it size an evaporator for 20 mol/kg of caustic soda at 90 °C?`,
      options: ["yes: 90 °C is inside the window", "no: the set is good at 25 °C only", "yes, if the run ends without an error", `no: for hydroxide it is stated to ${NAOH.limit} mol/kg only`], correct: 3,
      feedback: `Temperature and concentration are two directions.  At 20 mol/kg and 25 °C the set gives a heat of dilution of ${f(top.model / 1000, 1)} kJ/mol where ${f(top.measured / 1000, 1)} was measured.`,
      hint: "Check each direction by itself.", hintStep: 5 },
    { id: "ter-silence", steps: [4, 6], origins: ["engine"],
      q: "A run at 120 °C ends well and prints an activity coefficient, with a line that the temperature is outside the window. What does the line give?",
      options: ["a warning: nothing measured supports the number", "a proof that the number is wrong", "a correction already applied to the number", "a rounding error of the solver"], correct: 0,
      feedback: "The model used its slopes beyond the last measurement.  The number may be close or far; the run cannot know, and it says so.",
      hint: "An announcement measures nothing.", hintStep: 4 },
    { id: "ter-own", steps: [5, 8], origins: ["page"],
      q: "The formulation of NaOH-water follows the measured heats to very high concentration. A caustic liquor also carries sodium chloride. What becomes of the formulation?",
      options: ["it serves, since chloride is dilute", "it no longer applies: a third component makes another liquid", "it serves if the chloride is counted as hydroxide", "it becomes more precise with more ions"], correct: 1,
      feedback: "Its coefficients belong to one mixture.  With chloride in the liquor a model with ions is needed, inside its own limit, or measurements of the real liquor.",
      hint: "Ask what was fitted: two components, or a family of ions.", hintStep: 5 },
  ];
}

export const TER_QUIZ: readonly QuizQuestion[] = twoElectrolyteRulersQuiz();
