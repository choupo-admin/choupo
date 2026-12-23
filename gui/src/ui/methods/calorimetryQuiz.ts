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
  calorimetryQuiz -- the questions of the chapter `calorimetry`.  Every number
  comes through calorimetryFacts.ts; tests/calorimetry.test.ts recomputes the
  keys.
\*---------------------------------------------------------------------------*/

import { NEUTRAL, PAULING, RINGS, T_UNITY, f, g } from "./calorimetryFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export function calorimetryQuiz(): QuizQuestion[] {
  const [three, , , six] = RINGS, strong = NEUTRAL[0]!, base = NEUTRAL[2]!;
  return [
    { id: "cal-shape", steps: [1], origins: ["page"],
      q: "A gas of three-atom molecules is cooled until its vibrations are still, and its heat capacity at constant pressure settles at 7R/2. What is the shape of the molecule?",
      options: ["bent, since it turns about three axes", "straight, since it turns about two axes", "it cannot turn at all", "the heat capacity says nothing about shape"], correct: 1,
      feedback: "Translation and expansion take 5R/2.  The remaining R is rotation about two axes, which is that of a straight molecule; a bent one would settle at 4R.",
      hint: "Subtract translation and expansion first.", hintStep: 1 },
    { id: "cal-ice", steps: [3], origins: ["reference", "page"],
      q: `Water vapor has about ${g(PAULING)} J/(mol K) more entropy than the heats measured from ice near 0 K add up to. What does the difference show?`,
      options: ["the calorimeter lost heat to its surroundings", "ice still holds molecular motion at 0 K", "the hydrogen atoms of ice froze in many different arrangements", "the third law fails for water"], correct: 2,
      feedback: "The difference is R ln(3/2), the value obtained by counting the ways in which each water molecule can point its two hydrogen atoms in the crystal.  The third law speaks of a perfect crystal with one arrangement.",
      hint: "An entropy that stays at 0 K counts arrangements.", hintStep: 3 },
    { id: "cal-ring", steps: [5], origins: ["engine", "page"],
      q: `The strain energy of cyclopropane is ${f(three!.strain)} kJ/mol and that of cyclohexane ${f(six!.strain)} kJ/mol. How much more heat does the small ring give off for each CH₂ group when both burn?`,
      options: [`about ${f(three!.strain / 3 - six!.strain / 6, 0)} kJ/mol`, `about ${f(three!.strain - six!.strain, 0)} kJ/mol`, "the same, since the products are the same", `about ${f(three!.strain / 6, 0)} kJ/mol`], correct: 0,
      feedback: `Per group the strain is ${f(three!.strain / 3)} kJ/mol in the ring of three and ${f(six!.strain / 6)} kJ/mol in the ring of six.  The products are the same, so the difference in what was stored appears as heat.`,
      hint: "Divide each strain by the number of groups in its ring.", hintStep: 5 },
    { id: "cal-solubility", steps: [6], origins: ["page"],
      q: "Which measurements give the ideal solubility of a solid at room temperature?",
      options: ["the density of the crystal and of the solvent", "the boiling point of the solvent and the melting point of the solid", "the heat of mixing of solid and solvent", "the heat of fusion and the melting temperature of the pure solid"], correct: 3,
      feedback: "The ideal solubility weighs the cost of melting against the gain of mixing, and the second depends on the mole fraction alone.  The solvent does not enter.",
      hint: "An ideal solution is the same for every solvent.", hintStep: 6 },
    { id: "cal-mixing", steps: [8], origins: ["page"],
      q: "For a liquid mixture of fixed composition, gᴱ/RT is larger at 320 K than at 300 K. What does a calorimeter show when the liquids are mixed near 310 K?",
      options: ["heat is absorbed", "heat is given off", "neither, since gᴱ is not a heat", "it depends on the pressure alone"], correct: 1,
      feedback: "The derivative of gᴱ/RT with temperature is positive, and hᴱ is minus RT² times that derivative: negative, heat given off.",
      hint: "Look at the sign in the Gibbs-Helmholtz relation.", hintStep: 8 },
    { id: "cal-base", steps: [9], origins: ["engine", "page"],
      q: `Hydrochloric acid gives off ${f(strong.heat)} kJ/mol with sodium hydroxide and ${f(base.heat)} kJ/mol with ammonia. What accounts for the difference?`,
      options: ["the chloride ion reacts with ammonia", "ammonia solutions are more dilute", "in water the ammonia is still NH₃, and turning it into NH₄⁺ and OH⁻ takes heat", "less water is present to take up the heat"], correct: 2,
      feedback: `The ${f(strong.heat - base.heat)} kJ/mol of difference is the heat of ionization of ammonia in water.  Sodium hydroxide is already split into ions, so nothing is spent there.`,
      hint: "Ask in which form each base is present before the acid arrives.", hintStep: 9 },
    { id: "cal-ammonia", steps: [10], origins: ["engine", "page"],
      q: `ΔH and TΔS of the ammonia synthesis are equal at ${f(T_UNITY, 0)} K, and both are negative. What holds at 700 K?`,
      options: ["the equilibrium constant is below one, since TΔS is the more negative", "the equilibrium constant is above one, since the reaction gives off heat", "the reaction no longer gives off heat", "the equilibrium constant is still one"], correct: 0,
      feedback: "TΔS grows in size with T while ΔH hardly moves.  ΔG = ΔH − TΔS is then positive and K is below one; the synthesis needs pressure.",
      hint: "Which of the two terms carries the factor T?", hintStep: 10 },
  ];
}

export const CAL_QUIZ: readonly QuizQuestion[] = calorimetryQuiz();
