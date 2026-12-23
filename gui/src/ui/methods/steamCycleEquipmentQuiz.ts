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
  The quiz of the chapter `steam-cycle-equipment` (BACKLOG C1005 slice S2).  Every
  keyed answer is COMPUTED from the chapter's facts (steamCycleEquipmentChapterFacts.ts,
  rows of the recorded table): the right option is the one the rows produce, the
  distractors are other quantities of the same kind.  No engine number is typed.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import { OWN_GAS_PER_WATER, boilerRow, condenser02Row, condenser03Row, deaeratorRow } from "./steamCycleEquipmentFacts.js";
import {
  AIR_VALUES, COOLANT_VALUES, GAS_VALUES, RESISTANCE_WORDS, SECTIONS, SHIPPED_AIR, SHIPPED_COOLANT_K, SHIPPED_STEAM_KMOL_H,
  airRatios, controllingOf, crossedRow, decade, distribution, isBoiler, productSpread, sectionShares, zoneReduction,
} from "./steamCycleEquipmentChapterFacts.js";

/** The options with the key put at a position that does not give it away (a rotation by the question's number). */
function place(right: string, wrong: readonly string[], at: number): { options: string[]; correct: number } {
  const options = [...wrong];
  options.splice(at % (wrong.length + 1), 0, right);
  return { options, correct: options.indexOf(right) };
}
/** `page`: three-way ordering of a quotient against one, with a tolerance. */
const vsOne = (q: number, tol: number): 0 | 1 | 2 => (q > 1 + tol ? 0 : q < 1 - tol ? 2 : 1);

export function steamEquipmentQuiz(): QuizQuestion[] {
  const own = boilerRow(OWN_GAS_PER_WATER)!, lo = boilerRow(GAS_VALUES[0]!)!, hi = boilerRow(GAS_VALUES[GAS_VALUES.length - 1]!)!;
  const sh = sectionShares(own);
  const biggest = SECTIONS.reduce((a, b) => (sh[b] > sh[a] ? b : a));
  const q1 = { options: ["the economizer", "the evaporator section", "the superheater"], correct: SECTIONS.indexOf(biggest) };

  const extraHeating = own.sections.evaporator.Q_kW > own.sections.evaporator.Q_latent_kW;
  const q2 = place(extraHeating ? "the section also heats the water over the last kelvin below boiling" : "the section only boils the water",
    ["the gas is hottest in this section", "the drum is at a lower pressure than the economizer"], 1);

  const sameWater = SECTIONS.every((s) => Math.abs(lo.sections[s].Q_kW / hi.sections[s].Q_kW - 1) < 1e-6);
  const q3 = { options: ["they stay the same", "they rise", "they fall"], correct: sameWater ? 0 : vsOne(hi.sections.economiser.Q_kW / lo.sections.economiser.Q_kW, 1e-6) === 0 ? 1 : 2 };
  const q4 = { options: ["it rises", "it stays the same", "it falls"], correct: hi.stack_T_K > lo.stack_T_K + 1e-9 ? 0 : hi.stack_T_K < lo.stack_T_K - 1e-9 ? 2 : 1 };

  const cr = crossedRow();
  const reported = cr.laws.secondLaw === "VIOLATES" && !isBoiler(cr);
  const q5 = place(reported ? "the run finishes but reports that the second law is violated" : "every law holds although the gas leaves colder than the water enters",
    ["every law holds and no warning is given", "the run stops with a message about the temperatures"], 2);

  const c = condenser02Row(SHIPPED_COOLANT_K)!;
  const q6 = { options: (["R_film", "R_wall", "R_coolant"] as const).map((k) => RESISTANCE_WORDS[k]), correct: (["R_film", "R_wall", "R_coolant"] as const).indexOf(controllingOf(c)) };

  const warm = condenser02Row(COOLANT_VALUES[COOLANT_VALUES.length - 1]!)!;
  const q7 = { options: ["more of the feed is left uncondensed", "the same amount is left uncondensed", "less of the feed is left uncondensed"], correct: warm.vf_out > c.vf_out + 1e-9 ? 0 : warm.vf_out < c.vf_out - 1e-9 ? 2 : 1 };

  const a = condenser03Row(SHIPPED_AIR)!, red = Math.round(zoneReduction(a));
  const q8 = place(`about ${red} times`, [`about ${Math.max(2, Math.round(red / 9))} times`, "it does not change", `about ${Math.round(red * 8)} times`], 2);

  const lastAir = AIR_VALUES[AIR_VALUES.length - 1]!, firstAir = AIR_VALUES[0]!;
  const r = airRatios(lastAir, firstAir)!;
  const ventRatio = lastAir / firstAir;
  const same = Math.abs(r.steamPerAirCold - 1) < 1e-6 && Math.abs(r.hotwellO2 - 1) < 1e-3;
  const q9 = place(same && Math.abs(r.vent / ventRatio - 1) < 1e-3 ? "the vent flow grows in step with the air; the steam lost per mole of air and the oxygen per kilogram stay the same" : "the steam lost per mole of air grows with the air",
    ["the steam lost per mole of air grows with the air", "the oxygen per kilogram of the hotwell grows in step with the air", "nothing changes"], 1);

  const d = deaeratorRow(SHIPPED_STEAM_KMOL_H)!;
  const dec = decade(distribution(d, "O2"));
  const q10 = place(`about ${dec < 0 ? "one in " : ""}ten to the power ${Math.abs(dec)}`, [`about ten to the power ${Math.abs(dec) - 3}`, "about one (the same in both)", `about ten to the power ${Math.abs(dec) + 3}`], 3);

  const spread = productSpread();
  const q11 = place(spread < 0.01 ? "it is constant to within one per cent" : "it varies by more than one per cent",
    ["it rises in proportion to the steam", "it falls in proportion to the steam"], 0);

  const lawWords: Record<string, string> = { mass: "mass", elements: "the elements", energy: "energy", secondLaw: "the second law", exergy: "the exergy ledger" };
  const notJudged = Object.keys(d.laws).filter((k) => d.laws[k] === "NOT_JUDGED").map((k) => lawWords[k] ?? k);
  const q12 = place(notJudged[0] ?? "none", Object.values(lawWords).filter((w) => w !== notJudged[0]).slice(0, 3), 2);

  return [
    { id: "se-largest-section", steps: [2, 3], q: "Which section of the boiler takes the largest share of the total duty at the gas flow used here?", ...q1,
      feedback: "The evaporator section carries the latent heat of all the water, which is larger than either "
        + "sensible duty." },
    { id: "se-latent-row", steps: [2], q: "Why is the duty of the evaporator section larger than the latent heat of the water it boils?", ...q2,
      feedback: "The economizer stops a few kelvin below boiling (the approach). The evaporator section heats the water over those last kelvin as well as boiling it." },
    { id: "se-water-duties", steps: [2, 3], q: "The gas flow is raised from its lowest computed value to its highest.  What do the three water-side duties do?", ...q3,
      feedback: "The water side is fixed (pressure, feedwater and steam temperature), so the three duties are the "
        + "same at every gas flow. Only the gas temperatures change." },
    { id: "se-stack", steps: [3], q: "Over the same change of the gas flow, what does the stack temperature do?", ...q4,
      feedback: "The gas gives the same heat to the water at every flow, so with more gas each kilogram cools less "
        + "and the stack leaves hotter." },
    { id: "se-crossed", steps: [4, 11], q: "With less gas than the controls allow, the stack is colder than the feedwater.  What does the calculation report?", ...q5,
      feedback: "Mass, elements, energy and exergy still balance, but heat would have to flow from a colder gas to warmer water, so the second law is violated." },
    { id: "se-controlling", steps: [5], q: "With the coolant used here, which resistance of the surface condenser is the largest?", ...q6,
      feedback: "The largest of the three resistances controls the heat transfer." },
    { id: "se-warm-coolant", steps: [6], q: "The cooling water is warmed to the warmest temperature computed at the same bundle and pressure.  What happens to the steam leaving the bundle?", ...q7,
      feedback: "The temperature difference that drives the heat transfer shrinks, so the duty falls and more steam "
        + "leaves uncondensed. A real plant would also see the condenser pressure rise; here it is held fixed." },
    { id: "se-air-zone", steps: [7], q: "With one per cent of air in the steam, by what factor does cooling the vent in the air zone cut the steam lost per mole of air?", ...q8,
      feedback: "This compares the steam per mole of air after the main zone with that after the air-cooling zone." },
    { id: "se-air-doubling", steps: [7, 8], q: "The air in the steam is raised to the largest fraction computed.  What does the set of computed cases show?", ...q9,
      feedback: "At a fixed zone temperature and pressure the vent has the same composition. Its flow grows with the "
        + "air, so the steam per mole of air and the oxygen per kilogram do not change." },
    { id: "se-henry-ratio", steps: [9], q: "In the deaerator case, how does the oxygen fraction in the vent compare with that in the deaerated water?", ...q10,
      feedback: "This ratio of mole fractions is the distribution ratio of a dilute gas between the vent and the "
        + "water." },
    { id: "se-vent-product", steps: [10], q: "Over the steam flows computed, how does the product of the residual oxygen and the vent flow behave?", ...q11,
      feedback: "The gases leave in proportion to the vent, so their product with the vent flow hardly changes: "
        + "halving the residual costs about twice the vent." },
    { id: "se-not-judged", steps: [11], q: "For which law is no verdict given in the deaerator run?", ...q12,
      feedback: "Neither the mixer nor the flash has a heat duty, so only the energy balance of the whole case is "
        + "checked, not that of each unit." },
  ];
}

export const STEAM_EQUIPMENT_QUIZ: readonly QuizQuestion[] = steamEquipmentQuiz();
