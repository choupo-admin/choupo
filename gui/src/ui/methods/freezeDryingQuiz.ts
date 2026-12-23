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
  freezeDryingQuiz -- the questions of the chapter `freeze-drying`.  Every
  number in a question, an option or a key comes through freezeDryingFacts.ts;
  tests/freezeDrying.test.ts recomputes the keys.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import {
  CHAMBER, COIL, DUCT_KNOB, ICE_VOLUME, PRODUCT, SOURCE, areaServed, big, deg, g, iceNear, maxFlow, specificVolume,
} from "./freezeDryingFacts.js";

export function freezeDryingQuiz(): QuizQuestion[] {
  const v = specificVolume(PRODUCT.T, CHAMBER), D = DUCT_KNOB.def, m = maxFlow(CHAMBER, D), warm = iceNear(-51);
  return [
    { id: "fd-who", steps: [1, 2, 3], origins: ["engine"],
      q: "A freeze dryer is in the middle of its drying, with tight walls. Which part removes the water vapor from the stream?",
      options: ["the vacuum pump", "the coils of the condenser", "the isolation valve", "the heated shelves"], correct: 1,
      feedback: `The vapor turns to ice on the coils, whose ice at ${deg(COIL.T)} °C has a vapor pressure of ${g(COIL.P)} Pa against ${g(PRODUCT.P)} Pa of the ice in the product.  The pump removes the gas that stays a gas at the coils.`,
      hint: "Follow the water: at which place does it become ice again?", hintStep: 1 },
    { id: "fd-volume", steps: [3], origins: ["engine", "page"],
      q: `One kilogram of ice fills ${g(ICE_VOLUME * 1000)} L. About what volume does it fill as vapor at ${CHAMBER} Pa and ${deg(PRODUCT.T)} °C?`,
      options: [`${g(v / 1e4)} m³`, `${big(v / 100)} m³`, `${big(v)} m³`, `${g(v / 1e6)} m³`], correct: 2,
      feedback: `v = RT/(MP) = ${big(v)} m³/kg, the volume of a building.  A pump that took the water away would have to swallow all of it; ${g(v / 1e4)} m³ is about the volume at atmospheric pressure.`,
      hint: "The perfect gas law; the pressure is ten thousand times below atmospheric.", hintStep: 3 },
    { id: "fd-choked", steps: [4], origins: ["engine", "page"],
      q: `The duct of a dryer is choked and the chamber stays above its set point. The coils go from ${deg(warm.T)} °C to ${deg(COIL.T)} °C. What happens to the flow of vapor?`,
      options: [`it grows by the factor ${g(warm.P / COIL.P)}`, "it stays as it was", "it falls", "it doubles"], correct: 1,
      feedback: `The vapor pressure of the coils falls from ${g(warm.P)} to ${g(COIL.P)} Pa, and that change of pressure is no longer felt upstream of the section where the vapor moves at the speed of sound.  A larger duct, a higher chamber pressure or cooler shelves are the remedies.`,
      hint: "At what speed does a change of pressure travel?", hintStep: 4 },
    { id: "fd-area", steps: [5], origins: ["engine", "page", "reference"],
      q: `A duct passes at most ${g(m * 3600)} kg/h of vapor at ${CHAMBER} Pa. The product gives off ${SOURCE.rate} kg/(h m²). Which drying area can it serve if the chamber works at ${CHAMBER / 2} Pa?`,
      options: [`${g(areaServed(m))} m²`, `${g(areaServed(m) * 2)} m²`, `${g(areaServed(m) / 4)} m²`, `${g(areaServed(m) / 2)} m²`], correct: 3,
      feedback: `The choked flow is proportional to the pressure of the chamber: at half the pressure it is ${g(m * 1800)} kg/h, enough for ${g(areaServed(m) / 2)} m².  The quarter would come from half the diameter.`,
      hint: "The largest flow goes with the first power of the pressure and the square of the diameter.", hintStep: 5 },
    { id: "fd-rise", steps: [7],
      q: "The isolation valve is shut for some seconds and the pressure of the chamber rises slowly along a straight line. What does it show?",
      options: ["ice is left and the front is warm", "the coils are covered with ice", "the duct is choked", "the ice is gone and the chamber leaks"], correct: 3,
      feedback: "A leak feeds a constant flow, so the pressure rises at a constant rate.  Ice gives a fast rise that levels off at the vapor pressure of the ice.",
      hint: "Compare how the two flows into the closed chamber change as the pressure rises.", hintStep: 7 },
    { id: "fd-air", steps: [6, 8], origins: ["page"],
      q: "Some nitrogen enters with the vapor and the duct is choked. What happens to the flow of water, with the chamber pressure held?",
      options: ["it falls, since the nitrogen takes part of the flow", "it stays the same, since the total pressure is the same", "it rises, since the total mass flow rises", "it stops"], correct: 0,
      feedback: "The total mass flow rises slightly because the mixture is heavier, and the water in it falls.  At the coils the same nitrogen makes a layer through which the vapor has to diffuse.",
      hint: "The speed of sound limits the whole mixture.", hintStep: 6 },
  ];
}

export const FD_QUIZ: readonly QuizQuestion[] = freezeDryingQuiz();
