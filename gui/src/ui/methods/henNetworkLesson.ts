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
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  henNetworkLesson -- the chapter `heat-exchanger-network` (tool id of the same
  name; BACKLOG C1012, slice S5; design
  docs/design/c1012-optimisation-kkt-global-networks.md section 3.3).

  THE TASK, in one sentence: see the four-stream pinch problem built as a
  network of units the engine solves, read the pinch pass's current against
  target on it, and move one match across the pinch to see the excess utility
  equal the heat that crosses.

  EVERY NUMBER is a golden row of hen01_four_stream_mer or hen02_cross_pinch
  (henNetworkFacts.ts); the counts, the CP rule and the crossing heat are the
  page's arithmetic on them.  Live since 2026-12-21.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  CASE_ONE, CASE_TWO, DT_MIN, GENERATOR, celsius, coolers, cpCold, cpHot, crossingHeat, excessCooling, excessHeating, g3, g4,
  heaters, minimumUnits, networkCase, pairOf, region, streamCount, unitCount,
} from "./henNetworkFacts.js";

export const ONE = networkCase(CASE_ONE);
export const TWO = networkCase(CASE_TWO);
const kw = (v: number): string => `${g4(v)} kW`;

export const HEN_OPENING = "The pinch pass of a flowsheet prints the least heating and cooling a set of streams can need, and the pinch that separates them.  "
  + "A network is a set of exchangers that meets those targets.  "
  + "The chapter builds one from the four streams of the classic exercise, with units the engine already solves, and reads the pass on it: the utilities equal the targets.  "
  + "A second network moves one match across the pinch, and the excess utility equals the heat that crossed.  "
  + "Every number is a golden row of the two cases; the counts and the rule checks are the page's arithmetic.";

export const HEN_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Three numbers a network is judged against",
    body: `The pinch pass reports the least heating, the least cooling and the pinch for a declared approach of ${g3(DT_MIN)} K.  `
      + `For the four streams of ${CASE_ONE} the pass prints ${kw(ONE.pinch.Q_H_min_kW)} of heating and ${kw(ONE.pinch.Q_C_min_kW)} of cooling, and a pinch at ${celsius(ONE.pinch.T_pinch_hot_K)} °C on the hot side and ${celsius(ONE.pinch.T_pinch_cold_K)} °C on the cold side.  `
      + `The third number is a count of the design: a region with N streams, utilities included, needs at least N - 1 units.  `
      + `Above the pinch the case has ${streamCount(ONE, "above")} streams and below it ${streamCount(ONE, "below")}, so at least ${minimumUnits(ONE)} units; the network of the case contains ${unitCount(ONE)}.`,
    formula: String.raw`U_{\min} = (N_{\mathrm{above}} - 1) + (N_{\mathrm{below}} - 1)`,
    where: [
      { sym: "U_{\\min}", means: "smallest number of heat-transfer units, exchangers and utility units together" },
      { sym: "N_{\\mathrm{above}}", means: "streams above the pinch, the hot utility included" },
      { sym: "N_{\\mathrm{below}}", means: "streams below the pinch, the cold utility included" },
    ],
    note: "The count is the page's arithmetic on the streams' terminal temperatures; the engine prints the targets and the pinch (golden rows of the pinch pass), not a count of units.",
  },
  {
    n: 2,
    title: "Design above and below the pinch",
    body: "Above the pinch only a hot utility is needed and below it only a cold utility, so the two regions are designed apart and no heat crosses.  "
      + "At the pinch, the approach is the declared minimum, and a match must keep it as the streams move away: above, the hot stream's CP is at most the cold stream's; below, at least.  "
      + "When a hot stream cannot satisfy the rule against every cold stream at the pinch, it is split, one branch per cold stream.  "
      + `The case solves that: the second hot stream is split in two branches (${ONE.exchangers.filter((x) => x.in[0]!.startsWith("h2")).map((x) => pairOf(x)).join(" and ")}), and each exchanger is placed where the rule decides.`,
    note: "A match away from the pinch is not bound by the rule; the table of the next step marks which matches touch the pinch.",
  },
  {
    n: 3,
    title: "The network as a case",
    body: `${CASE_ONE} contains ${ONE.exchangers.length} exchangers, ${heaters(ONE).length} heaters and ${coolers(ONE).length} cooler, a splitter and a mixer.  `
      + "The exchanger areas and the three utility duties are results: a design specification solves them so that each stream leaves at the temperature of the hand design.  "
      + "Each exchanger is rated from the overall coefficient and the area, in counter-current flow, and each of its rows below is read from the golden.",
    note: "The coefficient U is the case's input; the areas are the specification's answers, so they follow from the temperatures the design asks for.",
  },
  {
    n: 4,
    title: "Current against target",
    body: `The pass reads an exchanger between two process streams as heat already recovered and counts the heaters and the cooler as the utility.  `
      + `On ${CASE_ONE} the current heating is ${kw(ONE.pinch.Q_heat_current_kW)} against a target of ${kw(ONE.pinch.Q_H_min_kW)}, and the current cooling is ${kw(ONE.pinch.Q_cool_current_kW)} against ${kw(ONE.pinch.Q_C_min_kW)}.  `
      + `The excess is ${g3(excessHeating(ONE))} kW in heating and ${g3(excessCooling(ONE))} kW in cooling (page): the network meets the targets, to the band of the golden.`,
    formula: String.raw`Q_{\mathrm{H,current}} - Q_{\mathrm{H,min}} = Q_{\mathrm{C,current}} - Q_{\mathrm{C,min}} = Q_{\mathrm{cross}}`,
    where: [
      { sym: "Q_{\\mathrm{H,current}}", means: "heating the utility units supply in the network", unit: "kW" },
      { sym: "Q_{\\mathrm{H,min}}", means: "least heating of the streams at the declared approach, the pass's target", unit: "kW" },
      { sym: "Q_{\\mathrm{C,current}}", means: "cooling the utility units remove in the network", unit: "kW" },
      { sym: "Q_{\\mathrm{C,min}}", means: "least cooling of the streams at the declared approach, the pass's target", unit: "kW" },
      { sym: "Q_{\\mathrm{cross}}", means: "heat that process exchangers put across the pinch", unit: "kW" },
    ],
    note: "The identity is the first law applied to the whole set of streams: heating minus cooling is fixed by the streams' own terminal temperatures, so the two excesses are equal.",
  },
  {
    n: 5,
    title: "One match across the pinch",
    body: `${CASE_TWO} moves one match: the first exchanger on the hot stream H1 puts heat into the cold end of C2.  Its hot side lies above the pinch and its cold side below: the heat it moves is ${kw(crossingHeat(TWO))}, the duty of that exchanger (page).  `
      + `The pass prints a current heating of ${kw(TWO.pinch.Q_heat_current_kW)} against the same target of ${kw(TWO.pinch.Q_H_min_kW)} and a current cooling of ${kw(TWO.pinch.Q_cool_current_kW)} against ${kw(TWO.pinch.Q_C_min_kW)}: the excess is ${g4(excessHeating(TWO))} kW in each, equal to the heat that crossed.  `
      + `The network needs ${unitCount(TWO)} units where ${minimumUnits(TWO)} are the least.`,
    note: "The equality holds to the band of the golden (the pass's targets and the exchanger's duty are separate golden rows).",
  },
  {
    n: 6,
    title: "What the cases state",
    body: "The pass states targets, a pinch and a comparison; it designs, ranks and costs nothing.  "
      + "The design here is the author's: the hand arithmetic of the two regions, written into the case as the temperatures the specification must reach.  "
      + "Areas follow from those temperatures and the declared coefficient; the optimum between area and utility is a different problem, outside these two cases.  "
      + "The page's own statements are the counts, the CP checks and the crossing heat.",
  },
];

export const HEN_LIMITS: readonly LessonLimit[] = [
  { id: "design-is-hand-made", title: "The network is the author's design",
    body: `The pairing of streams, the split and the sequence are chosen by hand from the pinch design rules; the pass reports whether the utilities meet the targets and designs nothing.  The cases are teaching exhibits on the four streams of the pinch tutorials, with a synthetic fluid of constant heat capacity.` },
  { id: "areas-follow", title: "Areas follow from the declared coefficient",
    body: "Every exchanger carries the same overall coefficient, a declared input of the case; the areas are the specification's answers and carry no cost.  No area or cost target is computed." },
  { id: "pinch-labels", title: "The pass labels a network pinch by repeated temperatures",
    body: "On a network the pass reads more segments than on the unintegrated problem, and its class line counts the same {@heat-pinch|pinch temperature} several times; the targets and the current utilities of the golden are those of one pinch." },
  { id: "tolerance", title: "Equal to a band",
    body: `The design specification stops when each temperature is within 1e-4 K and the case's enthalpy datum is synthetic, so the utilities equal the targets to a few parts in 10 000 (recorded rows, generated by ${GENERATOR}).` },
];

/** The options with the key put at a position the question's number chooses; distinct whatever the numbers are. */
function place(right: string, wrong: readonly string[], at: number): { options: string[]; correct: number } {
  const options: string[] = [];
  for (const w of wrong) {
    let o = w;
    for (let k = 1; o === right || options.includes(o); k++) o = String(Number(right) + k);
    options.push(o);
  }
  options.splice(at % (wrong.length + 1), 0, right);
  return { options, correct: options.indexOf(right) };
}

export const HEN_QUIZ: readonly QuizQuestion[] = (() => {
  const q1 = place(String(minimumUnits(ONE)), [String(minimumUnits(ONE) - 1), String(minimumUnits(ONE) + 1), String(minimumUnits(ONE) + 2)], 1);
  const crossX = TWO.exchangers.find((x) => region(x, TWO.pinch) === "across")!;
  const q3 = place(g4(crossingHeat(TWO)), [g4(TWO.pinch.Q_H_min_kW), g4(ONE.pinch.Q_C_min_kW), g4(TWO.pinch.Q_heat_current_kW)], 2);
  const q4 = place(String(unitCount(TWO)), [String(unitCount(ONE)), String(unitCount(TWO) + 1), String(TWO.exchangers.length)], 0);
  const h = ONE.exchangers.find((x) => pairOf(x) === "H1 - C1")!;
  const q5 = place("the hot CP, " + g3(cpHot(h)) + " kW/K, is at most the cold CP, " + g3(cpCold(h)) + " kW/K",
    ["the hot CP is larger than the cold CP", "both CPs are equal", "the rule applies only below the pinch"], 1);
  return [
    { id: "q-hen-umin", q: "How many heat-transfer units is the smallest network of the first case, utility units included?",
      ...q1, feedback: "Above the pinch the streams are counted with the hot utility, below it with the cold utility, and each region needs one unit fewer than its number of streams.", steps: [1], origins: ["page"] },
    { id: "q-hen-meet", q: "What does the pass print for a network whose utilities meet the targets?",
      options: ["Current heating and cooling equal to the targets", "A current heating equal to the cold total", "A current cooling of zero", "A pinch at the supply temperature of the hot utility"], correct: 0,
      feedback: "The exchangers between process streams count as heat already recovered, so only the utility units are compared with the targets.", steps: [4], origins: ["engine"] },
    { id: "q-hen-cross", q: `In the second case the excess heating is equal to which quantity, in kW?`,
      ...q3, feedback: `The exchanger ${crossX.name} puts that heat across the pinch; both utilities exceed their targets by it.`, steps: [4, 5], origins: ["engine", "page"] },
    { id: "q-hen-units", q: "How many units does the second case contain?",
      ...q4, feedback: "Four exchangers and four utility units: the cooler of the second hot stream is the extra one.", steps: [5], origins: ["page"] },
    { id: "q-hen-cp", q: "Above the pinch, the exchanger of H1 and C1 satisfies the CP rule.  What does that mean for its numbers?",
      ...q5, feedback: "Above the pinch the hot CP is at most the cold CP, so that moving away from the pinch the approach does not shrink.", steps: [2], origins: ["page"] },
  ] as QuizQuestion[];
})();
