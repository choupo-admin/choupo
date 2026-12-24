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
  isopiesticQuiz -- the questions of the chapter `isopiestic-method`.  Every
  number comes through isopiesticFacts.ts; tests/isopiesticMethod.test.ts
  recomputes the keys.
\*---------------------------------------------------------------------------*/

import { BELOW, DISHES, PER_HUNDREDTH, f, g, phiFromRatio, signalAt, stokesAt } from "./isopiesticFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export function isopiesticQuiz(): QuizQuestion[] {
  const r = stokesAt(1.963), phi = phiFromRatio({ nu: 2, m: r.mRef, phi: r.phiRef }, 3, r.m), d = DISHES.find((x) => x.start === 1)!;
  return [
    { id: "iso-water", steps: [1], origins: ["page"],
      q: "Why is the activity of a dissolved salt usually obtained from the vapor pressure of the water?",
      options: ["the salt evaporates together with the water", "the water passes to the vapor and the salt stays, and one thermodynamic relation ties the two", "the vapor pressure of water is the same over every solution", "the ions raise the vapor pressure in proportion to their charge"], correct: 1,
      feedback: "Only the water can be weighed or its pressure read through the vapor.  The Gibbs-Duhem relation then gives the change of the salt from the change of the water.",
      hint: "Ask which of the two is found in the vapor.", hintStep: 1 },
    { id: "iso-direction", steps: [2], origins: ["engine"],
      q: `Two dishes start at ${f(d.start, 1)} mol/kg, one with NaCl and one with CaCl₂. The water activities are ${f(d.awStart.NaCl, 3)} and ${f(d.awStart.CaCl2, 3)}. What happens in the closed vessel?`,
      options: ["nothing, since the molalities are equal", "salt moves until the molalities differ", "water moves to the NaCl dish", "water moves to the CaCl₂ dish"], correct: 3,
      feedback: "Water goes from the higher water activity to the lower.  The CaCl₂ solution gives three ions per formula, holds water more firmly and is diluted until the two activities meet.",
      hint: "Water passes from the higher vapor pressure to the lower.", hintStep: 2 },
    { id: "iso-block", steps: [1, 2], origins: ["engine", "page"],
      q: `Over a solution of NaCl of 0.1 mol/kg the vapor pressure is ${f(signalAt(0.1).pascal, 1)} Pa below that of pure water. A rise of 0.01 K raises it by ${f(PER_HUNDREDTH, 1)} Pa. What is the thick metal block for?`,
      options: ["to keep all the dishes at the same temperature", "to heat the solutions so that they boil", "to weigh the dishes without opening the vessel", "to absorb the water vapor"], correct: 0,
      feedback: `A dish warmer by 0.01 K would show ${f(100 * PER_HUNDREDTH / signalAt(0.1).pascal, 0)} % of the whole effect of the salt.  Metal conducts heat well and holds the dishes together in temperature.`,
      hint: "Compare the two pressures.", hintStep: 2 },
    { id: "iso-phi", steps: [3], origins: ["reference", "page"],
      q: `NaCl at ${r.mRef} mol/kg (osmotic coefficient ${r.phiRef}) is in isopiestic equilibrium with CaCl₂ at ${r.m} mol/kg. What is the osmotic coefficient of the CaCl₂ solution?`,
      options: [g(phi * 1.5), g(r.phiRef * r.m / r.mRef), g(phi), g(r.phiRef)], correct: 2,
      feedback: `The products ν m φ are equal: φ = 2 × ${r.mRef} × ${r.phiRef} / (3 × ${r.m}) = ${g(phi)}.`,
      hint: "Count two ions for NaCl and three for CaCl₂.", hintStep: 3 },
    { id: "iso-lower-end", steps: [4], origins: ["engine", "page"],
      q: "The osmotic coefficient of NaCl is measured from 0.1 mol/kg upward, and the integral for ln γ± is started there instead of at zero. What happens to γ± at 1 mol/kg?",
      options: ["it is unchanged, since dilute solutions are ideal", "it comes out too low", "it becomes negative", `it comes out about ${f(100 * (BELOW.without / Math.exp(BELOW.whole) - 1), 0)} % too high`], correct: 3,
      feedback: "Below 0.1 mol/kg the osmotic coefficient is less than one, so that stretch adds a negative part to ln γ±.  Leaving it out makes the coefficient too large.  The limiting law supplies the stretch.",
      hint: "Find the sign of φ − 1 in a dilute solution.", hintStep: 4 },
    { id: "iso-reference", steps: [5], origins: ["page"],
      q: "The osmotic coefficient assigned to the reference salt turns out to be 1 % too high. What happens to the osmotic coefficients measured against it?",
      options: ["the error cancels in the ratio of molalities", "they are all 1 % too high", "they are all 2 % too low", "only those of salts with three ions change"], correct: 1,
      feedback: "The unknown coefficient is the ratio of molalities times that of the reference, so a relative error passes unchanged.  The old weighings stay valid: they are multiplied by the corrected reference.",
      hint: "Look at how the reference enters the formula.", hintStep: 5 },
    { id: "iso-dilute", steps: [6], origins: ["page"],
      q: "Which measurement suits NaCl at 0.005 mol/kg best?",
      options: ["the voltage of a cell with electrodes for the two ions", "isopiestic comparison with KCl", "a manometer between the solution and pure water", "weighing the dry salt"], correct: 0,
      feedback: "The voltage follows the logarithm of the molality and stays large at any dilution.  The lowering of the vapor pressure shrinks in proportion to the molality and is lost.",
      hint: "Ask which signal survives when the molality goes to zero.", hintStep: 6 },
  ];
}

export const ISOP_QUIZ: readonly QuizQuestion[] = isopiesticQuiz();
