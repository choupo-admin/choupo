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
  CASE_ONE, CASE_TWO, DT_MIN, celsius, coolers, cpCold, cpHot, crossingHeat, excessCooling, excessHeating, g3, g4,
  heaters, minimumUnits, networkCase, pairOf, region, streamCount, unitCount,
} from "./henNetworkFacts.js";
import {
  BASE, CASE_THREE, HOURS, OPT, RULE, W, atBound, cost, heating, movedBy, sizesOf, smallestApproach, totalArea,
} from "./henOptimumFacts.js";

export const ONE = networkCase(CASE_ONE);
export const TWO = networkCase(CASE_TWO);
const kw = (v: number): string => `${g4(v)} kW`;

export const HEN_OPENING = "{@heat-pinch|Pinch analysis} gives the least heating and cooling that a set of process streams needs, and the "
  + "pinch temperature that separates two regions. A heat exchanger network is a set of exchangers that "
  + "reaches those targets. This chapter builds one for the four streams of a classic exercise and "
  + "checks that the utilities equal the targets. A second network moves one exchange across the pinch, "
  + "and the extra utility equals the heat that crossed. The last part lets the cost choose the size of each exchanger.";

export const HEN_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Three numbers a network is judged against",
    body: `For the four streams of ${CASE_ONE}, with a minimum temperature approach of ${g3(DT_MIN)} K, {@heat-pinch|pinch analysis} gives ${kw(ONE.pinch.Q_H_min_kW)} `
      + `of heating and ${kw(ONE.pinch.Q_C_min_kW)} of cooling. The pinch is at ${celsius(ONE.pinch.T_pinch_hot_K)} °C on the hot side and ${celsius(ONE.pinch.T_pinch_cold_K)} °C on the cold side. `
      + "The third target is a number of units: a region with N streams, utilities included, needs at least "
      + `N - 1 units. Above the pinch there are ${streamCount(ONE, "above")} streams and below it ${streamCount(ONE, "below")}, so at least ${minimumUnits(ONE)} units are `
      + `needed. The network of the case has ${unitCount(ONE)}.`,
    formula: String.raw`U_{\min} = (N_{\mathrm{above}} - 1) + (N_{\mathrm{below}} - 1)`,
    where: [
      { sym: "U_{\\min}", means: "smallest number of heat-transfer units, exchangers and utility units together" },
      { sym: "N_{\\mathrm{above}}", means: "streams above the pinch, the hot utility included" },
      { sym: "N_{\\mathrm{below}}", means: "streams below the pinch, the cold utility included" },
    ],
    note: "The number of units is counted on this page from the inlet and outlet temperatures of the streams. "
      + "Choupo computes the heating, cooling and pinch targets, not the number of units.",
  },
  {
    n: 2,
    title: "Design above and below the pinch",
    body: "Above the pinch only a hot utility is needed, and below it only a cold utility. The two regions are "
      + "designed separately and no heat crosses the pinch. At the pinch the temperature approach is the "
      + "minimum allowed, and an exchanger must keep it as the streams move away. Above the pinch, the CP of "
      + "the hot stream must not exceed that of the cold stream. Below the pinch, it must be at least as "
      + "large. When a hot stream cannot meet this rule with any cold stream at the pinch, it is split, one "
      + `branch for each cold stream. Here the second hot stream is split in two branches (${ONE.exchangers.filter((x) => x.in[0]!.startsWith("h2")).map((x) => pairOf(x)).join(" and ")}).`,
    note: "An exchanger away from the pinch is free of this rule. The table in the next step marks "
      + "the exchangers that touch the pinch.",
  },
  {
    n: 3,
    title: "The network as a case",
    body: `${CASE_ONE} has ${ONE.exchangers.length} process exchangers, ${heaters(ONE).length} heaters and ${coolers(ONE).length} cooler, a splitter and a mixer. The exchanger `
      + "areas and the three utility duties are unknowns. Choupo solves them so that each stream leaves at "
      + "the temperature of the design by hand. Each exchanger is counter-current and is rated from its area "
      + "and {@overall-heat-transfer-coefficient|overall heat-transfer coefficient}.",
    note: "The overall coefficient U is given. The areas are computed, so they follow from the temperatures "
      + "the design asks for.",
  },
  {
    n: 4,
    title: "Current against target",
    body: "Pinch analysis counts an exchanger between two process streams as heat recovered. Only the heaters "
      + `and the cooler count as utility. On ${CASE_ONE} the heating is ${kw(ONE.pinch.Q_heat_current_kW)} against a target of ${kw(ONE.pinch.Q_H_min_kW)}, and the cooling `
      + `${kw(ONE.pinch.Q_cool_current_kW)} against ${kw(ONE.pinch.Q_C_min_kW)}. The excess is ${g3(excessHeating(ONE))} kW in heating and ${g3(excessCooling(ONE))} kW in cooling: the network reaches the `
      + "targets, to the accuracy of the solution.",
    formula: String.raw`Q_{\mathrm{H,current}} - Q_{\mathrm{H,min}} = Q_{\mathrm{C,current}} - Q_{\mathrm{C,min}} = Q_{\mathrm{cross}}`,
    where: [
      { sym: "Q_{\\mathrm{H,current}}", means: "heating the utility units supply in the network", unit: "kW" },
      { sym: "Q_{\\mathrm{H,min}}", means: "least heating of the streams at the declared approach, the target of pinch analysis", unit: "kW" },
      { sym: "Q_{\\mathrm{C,current}}", means: "cooling the utility units remove in the network", unit: "kW" },
      { sym: "Q_{\\mathrm{C,min}}", means: "least cooling of the streams at the declared approach, the target of pinch analysis", unit: "kW" },
      { sym: "Q_{\\mathrm{cross}}", means: "heat that process exchangers put across the pinch", unit: "kW" },
    ],
    note: "Heating minus cooling is fixed by the inlet and outlet temperatures of the streams, by the first "
      + "law. So the excess heating equals the excess cooling.",
  },
  {
    n: 5,
    title: "One match across the pinch",
    body: `${CASE_TWO} moves one exchanger. The first exchanger on the hot stream H1 now heats the cold end of C2. Its `
      + `hot side is above the pinch and its cold side below, so it moves ${kw(crossingHeat(TWO))} of heat across the pinch. `
      + `Heating is then ${kw(TWO.pinch.Q_heat_current_kW)} against the same target of ${kw(TWO.pinch.Q_H_min_kW)}, and cooling ${kw(TWO.pinch.Q_cool_current_kW)} against ${kw(TWO.pinch.Q_C_min_kW)}. The excess is ${g4(excessHeating(TWO))} `
      + `kW in each, equal to the heat that crossed. The network needs ${unitCount(TWO)} units where ${minimumUnits(TWO)} would do.`,
    note: "The two are equal to the accuracy of the solution.",
  },
  {
    n: 6,
    title: "Sizes chosen by cost",
    body: `The approach of ${g3(DT_MIN)} K was a rule, not a result. A small approach saves steam and needs a large exchanger. `
      + `${CASE_THREE} keeps the first network, unit by unit, and lets Choupo choose the four areas, the split and the three `
      + "utility duties. It looks for the least yearly cost, with the four outlet temperatures as conditions. The cost has two kinds of term: "
      + `each kilowatt of steam or cooling water has a price, and each square meter of exchanger has a yearly charge of ${g3(1000 * W.area)} EUR. `
      + `The chosen network uses ${g4(heating(sizesOf(BASE)))} kW of heating and ${g4(totalArea(sizesOf(BASE)))} m² where the rule gave ${g4(heating(RULE))} kW and ${g4(totalArea(RULE))} m². `
      + `It costs ${g3(cost(RULE, W.area).total - BASE.objective)} thousand EUR less each year, ${g3(100 * (1 - BASE.objective / cost(RULE, W.area).total))} %. The smallest approach is now ${g3(smallestApproach(sizesOf(BASE)))} K, and it is a result.`,
    formula: String.raw`\min\; c_1 Q_1 + c_2 Q_2 + c_w Q_w + c_A \sum_i A_i`,
    where: [
      { sym: "Q_1", means: "duty of the heater of C1", unit: "kW" },
      { sym: "Q_2", means: "duty of the heater of C2", unit: "kW" },
      { sym: "Q_w", means: "heat that the cooling water takes from H1", unit: "kW" },
      { sym: "A_i", means: "area of each exchanger between two streams", unit: "m2" },
      { sym: "c_1", means: `price of one kilowatt of medium-pressure steam during ${HOURS} hours, ${g3(W.heaterC1)}`, unit: "thousand EUR/kW" },
      { sym: "c_2", means: `price of one kilowatt of low-pressure steam, ${g4(W.heaterC2)}`, unit: "thousand EUR/kW" },
      { sym: "c_w", means: `price of one kilowatt of cooling water, ${g4(W.coolerH1)}`, unit: "thousand EUR/kW" },
      { sym: "c_A", means: `yearly charge of one square meter, ${g3(W.area)}`, unit: "thousand EUR/m2" },
    ],
    note: "The network uses less steam than the target of pinch analysis. That is possible because the target belongs to an approach of "
      + `${g3(DT_MIN)} K. A smaller approach has a lower target. The run ends with its {@kkt-conditions|optimality conditions} satisfied, which speaks for this point and the points near it. `
      + "Two other starting points reach the same network.",
  },
  {
    n: 7,
    title: "The approach follows the prices",
    body: "The same case is solved for four charges on area. Cheap area gives a network without cooling water: "
      + "all the heat of the hot streams is recovered, and more area could save nothing. As area becomes dearer, the network "
      + "becomes smaller, uses more steam, and its approach grows. "
      + `From a charge of ${g3(1000 * OPT.prices.find((p) => atBound(p).length > 0)!.areaPrice)} EUR/m² the exchanger of H1 and C2 stops at the smallest area allowed, ${g3(OPT.areaMin)} m². `
      + "The search says that this exchanger is not worth its area. It cannot take the unit out: which units exist was decided before.",
    note: "The last column solves the same problem a second way: constant heat capacities, the {@log-mean-difference|log-mean temperature "
      + "difference}, and a direct search in a script beside the page. It does not use Choupo.",
  },
  {
    n: 8,
    title: "What one degree is worth",
    body: `C1 must leave at 125 °C. One degree more is ${g3(cpCold(ONE.exchangers[0]!))} kW more from its heater, so by hand it costs `
      + `${g3(cpCold(ONE.exchangers[0]!) * W.heaterC1)} thousand EUR each year. The {@lagrange-multiplier|multiplier} of that condition says ${g4(BASE.price.c1Out)}. `
      + `Only the exchangers cool H2. If H2 may leave one degree warmer, the exchangers give up part of its heat, and the yearly cost `
      + `changes by ${g3(BASE.price.h2Out)} thousand EUR: the last degree of H2 was the dearest to recover.`,
    note: `Solved again with that outlet one degree warmer and one degree colder, the cost changes by ${g3(movedBy("h2Out").up)} and ${g3(movedBy("h2Out").down)}. `
      + `The mean, ${g3(movedBy("h2Out").mean)}, agrees with the multiplier.`,
  },
  {
    n: 9,
    title: "What the cases state",
    body: "Pinch analysis gives targets and compares a network with them. It does not design, rank or cost a "
      + "network. The design here was made by hand for the two regions. The third case chooses sizes, not structure: "
      + "the pairs of streams, the split and the order of the units stay as they were drawn. "
      + "Choosing the structure and the sizes together is a harder problem, with a yes or no for each possible exchanger. Choupo does not solve it.",
  },
];

export const HEN_LIMITS: readonly LessonLimit[] = [
  { id: "design-is-hand-made", title: "The network is the author's design",
    body: "The pairing of streams, the split and the order of the exchangers are chosen by hand from the pinch "
      + "design rules. The analysis only checks whether the utilities meet the targets. The cases use the "
      + "four streams of the pinch examples, with an imaginary fluid of constant heat capacity." },
  { id: "areas-follow", title: "Areas follow from the declared coefficient",
    body: "Every exchanger has the same overall coefficient, chosen as an input. In the first two cases the areas are "
      + "results and carry no cost. Pinch analysis computes no target for area or cost." },
  { id: "cost-is-declared", title: "The cost is a teaching cost",
    body: `The charge on area is proportional to the area and is an assumption, not a quotation. A real exchanger costs more for each square meter when it is small, `
      + `so a network with few units would do better than here. The heaters and the cooler pay no area. The prices of steam and water are the assumed ones of Choupo's utility records, for ${HOURS} hours a year.` },
  { id: "local-optimum", title: "The best near where it stands",
    body: "The certificate says that no small change of the sizes lowers the cost. Three starting points and a search by another "
      + "method give the same network, which is good evidence and not a proof that it is the best." },
  { id: "pinch-labels", title: "The pinch temperature appears more than once in the analysis of a network",
    body: "When the analysis is run on a network with exchangers, it splits the streams into more segments and "
      + "reports the same {@heat-pinch|pinch temperature} several times. The targets and utilities are those "
      + "of a single pinch." },
  { id: "tolerance", title: "Equal to a band",
    body: "The areas are solved until each temperature is within 1e-4 K. The utilities therefore equal the "
      + "targets to a few parts in ten thousand." },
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
    { id: "q-hen-meet", q: "What does pinch analysis report for a network whose utilities meet the targets?",
      options: ["Current heating and cooling equal to the targets", "A current heating equal to the cold total", "A current cooling of zero", "A pinch at the supply temperature of the hot utility"], correct: 0,
      feedback: "Exchangers between process streams recover heat, so only the utility units are compared with the "
        + "targets.", steps: [4], origins: ["engine"] },
    { id: "q-hen-cross", q: `In the second case the excess heating is equal to which quantity, in kW?`,
      ...q3, feedback: `The exchanger ${crossX.name} puts that heat across the pinch; both utilities exceed their targets by it.`, steps: [4, 5], origins: ["engine", "page"] },
    { id: "q-hen-units", q: "How many units does the second case contain?",
      ...q4, feedback: "Four exchangers and four utility units: the cooler of the second hot stream is the extra one.", steps: [5], origins: ["page"] },
    { id: "q-hen-cp", q: "Above the pinch, the exchanger of H1 and C1 satisfies the CP rule.  What does that mean for its numbers?",
      ...q5, feedback: "Above the pinch the hot CP is at most the cold CP, so that moving away from the pinch the approach does not shrink.", steps: [2], origins: ["page"] },
    { id: "q-hen-price", q: "The yearly charge on exchanger area doubles.  What does the cheapest network do?",
      options: ["It uses more area and less steam", "It uses less area and more steam", "It keeps its areas and costs more", "It uses less area and less steam"], correct: 1,
      feedback: "Dear area makes small exchangers, which recover less heat; the heaters supply the difference.", steps: [6, 7], origins: ["engine"] },
  ] as QuizQuestion[];
})();
