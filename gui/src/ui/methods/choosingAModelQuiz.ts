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
  AAD_ROWS, KIJ, costDecades, costRatio, daviesOverPitzer, fewestComponentRecords, firstBeyondTenPercent, kijBoughtOnPressure, kijFactorAlpha, orderBy,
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
  const q3 = place(`Almost nothing on the pressure (${Math.abs(buys) < 0.01 ? "less than a hundredth of a percentage point" : `${buys.toFixed(2)} percentage points`}), and a factor of about ${Math.round(factor)} on the relative volatility`,
    ["A factor of ten on both", "Nothing on either", "A large gain on the pressure and none on the relative volatility"], 0);
  const m = firstBeyondTenPercent();
  const q4 = place(`At ${m} mol/kg`, ["At 0.05 mol/kg", "Never within the listed range", "At 6 mol/kg"], 3);
  const dec = Math.round(costDecades());
  const q5 = place(`About ${dec} powers of ten, with COSMO-SAC the dearest`, ["Less than one power of ten", "The same for all", "NRTL is the dearest"], 1);
  const q6 = place("The decanter: the second liquid disappears when its pair is weakened", ["The exchanger: its duty changes as much as its Nusselt number", "Neither: both results barely move", "Both, to the same degree"], 2);
  void costRatio;
  return [
    { id: "fewest-records", steps: [2], q: "Which of the families of the appetite table holds the fewest component records?", ...q1,
      feedback: "The count of component records that carry what the family asks is generated from the catalogue; the segment parameters of PC-SAFT are the scarcest." },
    { id: "order-changes", steps: [3], q: "Which model is nearest to the twelve measured points of ethanol and water, in the bubble temperature and in the vapour composition?", ...q2,
      feedback: "The order of the fitted models changes with the property, so no single column ranks them; the table names the data set and the property of each number." },
    { id: "what-kij-buys", steps: [4], q: "What does a binary parameter fitted to the bubble pressure buy on the held-out points, and what does one fitted to the relative volatility buy?", ...q3,
      feedback: "The pressure with the parameter at zero is already close, and the parameter is worth fitting to the quantity that the decision reads." },
    { id: "davies-leaves", steps: [8], q: "At which of the listed molalities does the parameter-free law first depart from the reference model by more than ten per cent?", ...q4,
      feedback: "The ratio of the two laws' coefficients is page arithmetic on two stored results at each molality." },
    { id: "cost-span", steps: [7], q: "How far apart, in powers of ten, are the cheapest and the dearest model of the cost card?", ...q5,
      feedback: "The ratios are instruction counts of one native run per model, so the span does not depend on the load of the machine." },
    { id: "feels-the-model", steps: [10], q: "Which of two decisions, the exchanger duty with the tube-side correlation changed or the decanter with its pair weakened, feels the model?", ...q6,
      feedback: "The exchanger duty moves a few per cent while the butanol-rich stream of the decanter falls to zero as its pair is scaled down: the decision is the model in one case and not in the other." },
  ];
}
export const CHOOSING_QUIZ: readonly QuizQuestion[] = choosingQuiz();

const f = (x: number | null, d = 3): string => (x === null ? "n/a" : x.toFixed(d));
export const CHOOSING_PROBLEM = { tolerance: 0.5, alpha: 1.12, brine: 4 } as const;

export function choosingProblemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const unifac = AAD_ROWS.find((r) => r.id === "unifac")!, nrtl = AAD_ROWS.find((r) => r.id === "nrtl")!;
  const d0 = (KIJ.srkAbase() ?? NaN) / 100, d1 = (KIJ.srkAfit() ?? NaN) / 100, a = CHOOSING_PROBLEM.alpha;
  const dN = (d: number): number => (Math.log(1 + d) / Math.log(a)) * 100;
  const ratio = daviesOverPitzer(CHOOSING_PROBLEM.brine);
  return {
    1: { lines: [
      `The group-contribution model lands at ${f(unifac.dT)} K on this pair and the fitted NRTL pair at ${f(nrtl.dT)} K (step three, average absolute deviation over twelve points).`,
      `Against a tolerance of ${CHOOSING_PROBLEM.tolerance} K both are inside it on average, so the model with no pair parameter serves a first design and the measurement of the pair is not what limits it.`,
      "A fitted pair is worth its cost where the tolerance is tighter than the group model's deviation, or where the maximum and not the average decides.",
    ], error: "The deviation is an average over one pair at one pressure; another pair, or a stage near the azeotrope, can be far worse, and the average hides the worst point." },
    2: { lines: [
      `Relative change of the minimum number of stages: ln(1 + d) / ln(alpha), with alpha = ${a}.`,
      `Parameter held at zero: d = ${f(d0, 4)}, so the minimum number of stages is wrong by ${f(dN(d0), 1)} %.`,
      `Parameter fitted to the relative volatility: d = ${f(d1, 4)}, wrong by ${f(dN(d1), 1)} %.`,
    ], error: "The held-out deviation is an average over twenty-seven points; the arithmetic is first order in the deviation, and the relative volatility of a real splitter at its own conditions is the one that counts." },
    3: { lines: [
      `At ${CHOOSING_PROBLEM.brine} mol/kg the coefficient of the parameter-free law is ${f(ratio)} times that of the reference model (step eight).`,
      "The law was derived for dilute solutions; at this molality the Pitzer model, which is fitted to measured tables, is the one to run, and the advisory of the speciation names the band of the Davies law.",
    ], error: "The reference model is itself a fitted model; the measured score of the Davies law is in the chapter on the electrolyte models and the ratio here is one model against another." },
  };
}
