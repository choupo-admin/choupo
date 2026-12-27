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
  kineticTheoryQuiz -- seven questions of the chapter `kinetic-theory` (BACKLOG
  C1088).  Every number in them comes from kineticTheoryFacts.ts.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import { AT25, CHECKS, N2, f, length, mixed, mu, pathN2, uPas } from "./kineticTheoryFacts.js";

const he = AT25.gases.He, eq = mixed(300, 0.5);

export const KINETIC_QUIZ: readonly QuizQuestion[] = [
  { id: "pressure-rise", steps: [1], origins: ["page"],
    q: "A closed tank of gas is heated until its absolute temperature has doubled.  Why does the pressure double?",
    options: ["Each molecule hits √2 times as hard and √2 times as often", "Each molecule hits twice as hard and as often as before", "There are twice as many molecules in the tank", "Each molecule hits as hard as before and twice as often"],
    correct: 0,
    feedback: "The speed grows by √2.  It enters once in the push of an impact and once in the number of impacts, and √2 times √2 is 2.",
    hint: "The speed enters the pressure as a square.  Where do the two factors come from?", hintStep: 1 },
  { id: "one-speed", steps: [2], origins: ["simulation", "page"],
    q: "Two hundred equal molecules start at exactly the same speed in a closed box.  What are their speeds after a few collisions each?",
    options: ["Still all equal, since energy is conserved", "Spread over a curve, with the same total energy", "Spread over a curve, and slower on the whole", "Half of them at rest and half of them fast"],
    correct: 1,
    feedback: "A collision shares the energy of two molecules in a new way and creates none.  So single speeds spread out while the total stays the same.",
    hint: "Watch the single bar of the second drawing, and ask what a collision conserves.", hintStep: 2 },
  { id: "free-path", steps: [3], origins: ["page"],
    q: `At 1 bar the mean free path of nitrogen at 300 K is ${length(N2.lambda)}.  What is it at 0.1 bar and the same temperature?`,
    options: [length(N2.lambda / 10), length(N2.lambda), length(N2.lambda * Math.sqrt(10)), length(pathN2(1e4))],
    correct: 3,
    feedback: "A tenth of the pressure leaves a tenth of the molecules in the way, so a flight is ten times longer.  The size of the molecules has not changed.",
    hint: "The free path is inversely proportional to the number of molecules in each cubic meter.", hintStep: 3 },
  { id: "same-viscosity", steps: [4, 5], origins: ["simulation", "engine"],
    q: "The pressure of a gas falls to one half at the same temperature.  Why does its viscosity hardly change?",
    options: ["The molecules fly faster in a thinner gas", "Half the carriers come from twice as far and bring twice the difference", "Viscosity belongs to the molecule and not to the gas", "The molecules become smaller at low pressure"],
    correct: 1,
    feedback: `Carriers and reach change in opposite directions and cancel.  The recorded discs give a ratio of ${f(CHECKS.viscosityTwoDensities.value, 3)} ± ${f(CHECKS.viscosityTwoDensities.se!, 3)} between the two densities.`,
    hint: "Count two things that change when half the molecules are gone.", hintStep: 5 },
  { id: "warmer", steps: [5], origins: ["engine", "reference"],
    q: "Nitrogen and liquid water are both heated from 20 to 80 °C.  What happens to their viscosities?",
    options: ["Both fall", "Both rise", "That of nitrogen rises and that of water falls", "That of nitrogen falls and that of water rises"],
    correct: 2,
    feedback: `In a gas the molecules carry momentum, and heat makes them faster: nitrogen goes from ${uPas(mu("N2", 300))} µPa s at 300 K to ${uPas(mu("N2", 400))} at 400 K.  In a liquid they hold each other, and heat loosens the hold.`,
    hint: "In a gas molecules carry.  In a liquid they cling.", hintStep: 5 },
  { id: "knudsen", steps: [6], origins: ["page"],
    q: "In which of these channels does the viscosity of nitrogen at 300 K stop having its usual meaning?",
    options: ["A pipe of 25 mm at 0.10 bar", "A pipe of 25 mm at 1 bar", "A pore of 10 nm at 1 bar", "A tube of 1 mm at 1 bar"],
    correct: 2,
    feedback: `The free path at 1 bar is ${length(N2.lambda)}, more than six times the width of the pore.  A molecule there meets the wall far more often than a neighbor.  In the pipes and the tube the path is thousands of times shorter than the width.`,
    hint: "Compare the free path with the width of each channel.", hintStep: 6 },
  { id: "prediction", steps: [9], origins: ["engine", "reference"],
    q: `The engine gives ${uPas(he.ChapmanEnskog)} µPa s for helium at 25 °C, and the reference value, computed from first principles, is ${uPas(he.reference)}.  For half helium and half argon it gives ${uPas(eq.mu.engine)}, against ${uPas(eq.mu.reference)}.  Which of the two agreements says more about the theory?`,
    options: ["The first, because the reference value is the more exact", "The second, because no mixture was used to find the constants", "Both say the same, because both are viscosities", "Neither, because both are off by more than the uncertainty of the reference"],
    correct: 1,
    feedback: "The constants of helium were fitted to viscosities of helium, so the first agreement mostly shows that the fit was good.  No mixture entered any fit, and the mixture rule had to find the value alone.",
    hint: "Ask which of the two values the constants had already seen.", hintStep: 9 },
];
