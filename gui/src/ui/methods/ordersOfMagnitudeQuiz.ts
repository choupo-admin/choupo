/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE


/*---------------------------------------------------------------------------*\
  The quiz of the chapter `orders-of-magnitude` (BACKLOG C665 slice K2).  Every
  keyed answer is COMPUTED here from the facts module (no typed key): the
  right option is the one whose number the facts produce, and the distractors
  are other quantities of the same kind.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import {
  arrheniusRows, diffusionTime, dLiquid, geometricMidpoint, headNumber, overallRows, ratioRows, ratiosAtHighPressure,
} from "./ordersOfMagnitudeFacts.js";

const fmt = (x: number): string => String(Number(x.toPrecision(2)));
/** The options with the key put at a position that does not give it away (a fixed rotation by the question's number). */
function place(right: string, wrong: readonly string[], at: number): { options: string[]; correct: number } {
  const options = [...wrong];
  options.splice(at % (wrong.length + 1), 0, right);
  return { options, correct: options.indexOf(right) };
}

export function orderQuiz(): QuizQuestion[] {
  const mid = geometricMidpoint(10, 100), arith = (10 + 100) / 2;
  const q1 = place(fmt(mid), [fmt(arith), fmt(20), fmt(mid * mid / 10)], 1);
  const f10 = diffusionTime(10, dLiquid()) / diffusionTime(1, dLiquid());
  const q2 = place(fmt(f10), [fmt(10), fmt(1000), fmt(Math.sqrt(10))], 2);
  const hp = ratiosAtHighPressure(), rows = Object.fromEntries(ratioRows().map((r) => [r.id, r]));
  const changed = hp.density !== rows.density!.ratio && hp.kinematic !== rows.kinematic!.ratio;
  const q3 = place("The density ratio and the kinematic-viscosity ratio", ["Only the viscosity ratio", "Only the conductivity ratio", "All six ratios"], 3);
  const gov = overallRows()[0]!.governing;
  const q4 = place("The gas side, whose film is the larger resistance", ["The water side, whose film is the larger resistance", "Either: the two resistances are equal in series", "Neither: the wall governs"], 0);
  const ar = arrheniusRows();
  const q5 = place(`No: near this temperature the factor is about ${fmt(headNumber(ar.hot.ratio))}`, [`Yes: the factor is ${fmt(headNumber(ar.room.ratio))} here as well`, "Yes: it doubles at every temperature", "No: the rate falls"], 2);
  const q6 = place("A power law is possible, not proved: half a power of ten cannot tell a power law from a curve of mild curvature", ["A power law is proved", "A power law is disproved", "The exponent is the slope in natural units of the axes only"], 1);
  void changed; void gov;
  return [
    { id: "log-midpoint", steps: [11], q: "On a logarithmic axis, which number lies halfway between ten and one hundred?", ...q1,
      feedback: "Equal distances on the axis are equal ratios, so the midpoint is the geometric mean, the square root of the product, and not the arithmetic mean." },
    { id: "diffusion-length", steps: [3], q: "A solute must cross a length ten times larger by diffusion alone.  By what factor does the diffusion time grow?", ...q2,
      feedback: "The page's definition is the length squared over the diffusivity, so the time grows as the square of the length: ten times the length is a hundred times the time." },
    { id: "gas-pressure", steps: [2], q: "The gas is taken to a pressure ten times higher, at the same temperature.  Which of the six ratios of water over gas change?", ...q3,
      feedback: "The gas density follows the pressure, so the density ratio falls and the kinematic-viscosity ratio, which divides by the density, follows; the viscosity and conductivity hardly depend on pressure." },
    { id: "which-film", steps: [9], q: "A gas is cooled by water in the same exchanger.  Which side is worth enlarging first?", ...q4,
      feedback: "The resistances add, so the largest governs: the gas film, whose coefficient is smaller by the ratio of the conductivities.  The case's own rows name the governing resistance." },
    { id: "doubling", steps: [8], q: "Does a rate still double for every ten kelvin near six hundred kelvin, with the same activation energy?", ...q5,
      feedback: "The ratio for ten kelvin is the exponential of a quantity that shrinks as the temperature rises, so the rule is one point of a surface; the two rows of the case at the higher temperature show it." },
    { id: "three-points", steps: [11], q: "Three points fall on a straight line on log-log axes over half a power of ten.  What may be concluded?", ...q6,
      feedback: "A straight line over so short a range is consistent with a power law and with many other curves; the conclusion needs a longer range or a reason." },
  ];
}

export const ORDERS_QUIZ: readonly QuizQuestion[] = orderQuiz();
