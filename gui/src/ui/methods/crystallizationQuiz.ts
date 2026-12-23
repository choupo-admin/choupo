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
  crystallizationQuiz -- the questions of the chapter `crystallization`.  Every
  number in a question, an option or a key is worked out from golden rows
  through crystallizationFacts.ts; tests/crystallization.test.ts recomputes the
  keys from the `expected` files.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import { NACL_CURVE, ORDERS, SUCROSE_CURVE, UM, coolingShare, feedLoad, g, golden, sizeExponent } from "./crystallizationFacts.js";

const pc = (v: number): string => `${g(100 * v, 3)} %`;
const um = (v: number): string => `${g(v * UM, 3)} µm`;

export function crystallizationQuiz(): QuizQuestion[] {
  const f = feedLoad("sugar"), cs = golden("sugar", "c_sat");
  const salt = coolingShare(NACL_CURVE, 80, 20), sugar = coolingShare(SUCROSE_CURVE, 80, 20);
  const Gt = golden("msmpr", "growthRate") * golden("msmpr", "residenceTime");
  const kv = Math.PI / 6, MT = golden("sizeDependent", "magmaDensity"), m3 = golden("sizeDependent", "mu3");
  const rho = MT / (kv * m3);
  const r = ORDERS.nucleation / ORDERS.growth, x = 2 ** sizeExponent(r);
  return [
    { id: "cr-ratio", steps: [1], origins: ["engine", "page"],
      q: `A sugar solution carries ${g(f.load)} kg of sucrose per kg of water and is cooled to 20 °C, where the solubility is ${g(cs)} kg/kg. What is its supersaturation ratio before any crystal forms?`,
      options: [g(f.ratio, 3), g(f.load - cs, 3), g(1 / f.ratio, 3), g(f.ratio - 1, 3)], correct: 0,
      feedback: `S = ${g(f.load)}/${g(cs)} = ${g(f.ratio, 3)}.  The difference of the two, ${g(f.load - cs, 3)}, is the excess in kg per kg of water, and ${g(f.ratio - 1, 3)} is S − 1, the quantity that enters the rates.`,
      hint: "The ratio divides the concentration by the solubility at the same temperature.", hintStep: 1 },
    { id: "cr-yield", steps: [2], origins: ["engine", "page"],
      q: `The same solution stays at 20 °C until it reaches equilibrium. What share of its sucrose is recovered as crystals?`,
      options: [pc(1 / f.ratio), pc(f.ratio - 1), pc(1 - 1 / f.ratio), pc(f.load - cs)], correct: 2,
      feedback: `Y = 1 − c*/c = 1 − ${g(cs)}/${g(f.load)} = ${pc(1 - 1 / f.ratio)}, equal to the yield computed for the case, ${pc(golden("sugar", "yield"))}.  ${pc(1 / f.ratio)} is the share that stays dissolved.`,
      hint: "The solvent keeps c* per kilogram; the rest is crystals.", hintStep: 2 },
    { id: "cr-method", steps: [2], origins: ["engine", "page"],
      q: `Saturated at 80 °C and cooled to 20 °C, solution A gives up ${pc(sugar.share)} of its solute and solution B ${pc(salt.share)}. Which choice suits the two?`,
      options: ["cooling for A, evaporation for B", "evaporation for A, cooling for B", "cooling for both", "an antisolvent for A, cooling for B"], correct: sugar.share > salt.share ? 0 : 1,
      feedback: "A has a solubility that rises steeply with temperature, so cooling alone recovers much of it.  The solubility of B is nearly flat: its solvent has to be removed, or its solubility lowered with a second liquid.  A is sucrose and B is sodium chloride.",
      hint: "The share given up by cooling measures the slope of the solubility curve.", hintStep: 2 },
    { id: "cr-magma", steps: [5], origins: ["engine", "page"],
      q: `A suspension of sugar crystals has a third moment m₃ = ${g(m3)}. The crystals have a density of ${g(rho, 3)} kg/m³ and the volume shape factor of a sphere, π/6. What is the magma density?`,
      options: [`${g(rho * m3, 3)} kg/m³`, `${g(MT, 3)} kg/m³`, `${g(kv * MT, 3)} kg/m³`, `${g(MT / kv / kv, 3)} kg/m³`], correct: 1,
      feedback: `M_T = ρc kv m₃ = ${g(rho, 3)} × ${g(kv, 3)} × ${g(m3)} = ${g(MT, 3)} kg/m³.  ${g(rho * m3, 3)} kg/m³ leaves out the shape factor.`,
      hint: "The third moment becomes a volume with the shape factor and a mass with the density.", hintStep: 5 },
    { id: "cr-mass-mean", steps: [6], origins: ["engine", "page"],
      q: `In a stirred continuous crystallizer the growth rate is ${g(golden("msmpr", "growthRate") * 1e9, 3)} nm/s for every size and the residence time ${g(golden("msmpr", "residenceTime") / 60, 3)} min. What is the mass mean size?`,
      options: [um(Gt), um(3 * Gt), um(2 * Gt), um(4 * Gt)], correct: 3,
      feedback: `Gτ = ${um(Gt)}, and the mass mean of the exponential is m₄/m₃ = 4Gτ = ${um(4 * Gt)}.  ${um(Gt)} is the number mean and ${um(3 * Gt)} the surface mean.`,
      hint: "The mean by mass is the ratio of the fourth moment to the third.", hintStep: 6 },
    { id: "cr-closure", steps: [7, 8],
      q: "For which growth rate does the equation of each moment ask for the next higher moment, so that the list of equations never ends?",
      options: ["G the same for every size", "G proportional to L²", "G linear in L, G₀(1 + aL)", "G that changes with time through the supersaturation"], correct: 1,
      feedback: "The growth term is j ∫ L^(j−1) G n dL.  With G proportional to L² it is proportional to m₍j+1₎.  A constant G gives m₍j−1₎, the linear law gives m₍j−1₎ and mⱼ, and a G that changes only with time leaves the integral as a constant does.",
      hint: "Put each growth rate inside j ∫ L^(j−1) G n dL and read the power of L.", hintStep: 8 },
    { id: "cr-time", steps: [10], origins: ["page"],
      q: `The order of nucleation is ${r === 2 ? "twice" : `${r} times`} that of growth. The residence time is doubled at nearly constant mass of crystals. By what factor does the mean size change?`,
      options: [g(2, 3), g(Math.SQRT2, 3), g(1 / x, 3), g(x, 3)], correct: 3,
      feedback: `The exponent is (r − 1)/(r + 3) = ${g(sizeExponent(r))}, so the factor is 2^${g(sizeExponent(r))} = ${g(x, 3)}.  A factor of 2 would hold if the growth rate stayed the same; it falls, because the solution stays longer and loses supersaturation.`,
      hint: "The growth rate falls as the residence time rises; the exponent depends on the ratio of the two orders.", hintStep: 10 },
  ];
}

export const CRYST_QUIZ: readonly QuizQuestion[] = crystallizationQuiz();
