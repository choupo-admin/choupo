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
  The quiz and the open problems of the chapter `choosing-a-model` (BACKLOG C666).
  Every keyed answer is COMPUTED from the facts module (no typed key): the right
  option is the one whose number the facts produce, and the distractors are other
  quantities of the same kind.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import {
  AAD_ROWS, costDecades, costRatio, fewestComponentRecords, firstBeyondTenPercent, kijBoughtOnPressure, kijFactorAlpha, orderBy,
} from "./choosingAModelFacts.js";

/** The options with the key put at a position that does not give it away. */
function place(right: string, wrong: readonly string[], at: number): { options: string[]; correct: number } {
  const options = [...wrong];
  options.splice(at % (wrong.length + 1), 0, right);
  return { options, correct: options.indexOf(right) };
}
const label = (id: string): string => AAD_ROWS.find((r) => r.id === id)?.label ?? id;

export function choosingQuiz(): QuizQuestion[] {
  const fewest = fewestComponentRecords();
  const q1 = place(fewest.family, ["Peng-Robinson and SRK", "UNIQUAC", "UNIFAC"].filter((x) => x !== fewest.family), 1);
  const bestT = orderBy("dT")[0]!, bestY = orderBy("dY")[0]!;
  const q2 = place(`${label(bestT)} in the bubble temperature and ${label(bestY)} in the vapour composition`,
    ["The same model in both", "The ideal liquid in both", "COSMO-SAC in both, since it asks for no pair parameter"], 2);
  const buys = kijBoughtOnPressure() ?? NaN, factor = kijFactorAlpha() ?? NaN;
  const q3 = place(`Almost nothing on the pressure (${buys.toFixed(3)} points), and a factor of about ${Math.round(factor)} on the relative volatility`,
    ["A factor of ten on both", "Nothing on either", "A large gain on the pressure and none on the relative volatility"], 0);
  const m = firstBeyondTenPercent();
  const q4 = place(`At ${m} mol/kg, the first of the listed molalities`, ["At 0.05 mol/kg", "Never within the listed range", "Only above 6 mol/kg"], 3);
  const dec = Math.round(costDecades());
  const q5 = place(`About ${dec} powers of ten, with COSMO-SAC the dearest`, ["Less than one power of ten", "The same for all", "NRTL is the dearest"], 1);
  void costRatio;
  return [
    { id: "fewest-records", steps: [2], q: "Which of the families of the appetite table holds the fewest component records?", ...q1,
      feedback: "The count of component records that carry what the family asks is generated from the catalogue; the segment parameters of PC-SAFT are the scarcest." },
    { id: "order-changes", steps: [3], q: "Which model is nearest to the twelve measured points of ethanol and water?", ...q2,
      feedback: "The order of the fitted models changes with the property, so no single column ranks them; the table names the data set and the property of each number." },
    { id: "what-kij-buys", steps: [4], q: "What does a binary parameter fitted to the bubble pressure buy on the held-out points, and what does one fitted to the relative volatility buy?", ...q3,
      feedback: "The pressure with the parameter at zero is already close, and the parameter is worth fitting to the quantity that the decision reads." },
    { id: "davies-leaves", steps: [8], q: "At which of the listed molalities does the parameter-free law first depart from the reference model by more than ten per cent?", ...q4,
      feedback: "The ratio of the two laws' coefficients is page arithmetic on two golden rows at each molality." },
    { id: "cost-span", steps: [7], q: "How far apart, in powers of ten, are the cheapest and the dearest model of the cost card?", ...q5,
      feedback: "The ratios are instruction counts of one native run per model, so the span does not depend on the load of the machine." },
  ];
}
export const CHOOSING_QUIZ: readonly QuizQuestion[] = choosingQuiz();

export function choosingProblemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  return {};
}
