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
  const q1 = { options: ["the economiser", "the evaporator section", "the superheater"], correct: SECTIONS.indexOf(biggest) };

  const latentIsQ = own.sections.evaporator.Q_latent_kW === own.sections.evaporator.Q_kW;
  const q2 = place("the row Q_latent_kW", [latentIsQ ? "the row Q_sensible_kW" : "the row Q_kW", "the sum of Q_kW and Q_sensible_kW"], 1);

  const sameWater = SECTIONS.every((s) => Math.abs(lo.sections[s].Q_kW / hi.sections[s].Q_kW - 1) < 1e-6);
  const q3 = { options: ["they stay the same", "they rise", "they fall"], correct: sameWater ? 0 : vsOne(hi.sections.economiser.Q_kW / lo.sections.economiser.Q_kW, 1e-6) === 0 ? 1 : 2 };
  const q4 = { options: ["it rises", "it stays the same", "it falls"], correct: hi.stack_T_K > lo.stack_T_K + 1e-9 ? 0 : hi.stack_T_K < lo.stack_T_K - 1e-9 ? 2 : 1 };

  const cr = crossedRow();
  const reported = cr.laws.secondLaw === "VIOLATES" && !isBoiler(cr);
  const q5 = place(reported ? "the second-law line of the heat wire reads VIOLATES and the run exits 0" : "every law holds although the gas leaves colder than the water enters",
    ["every law holds and the run says nothing", "the run stops with a message that names the crossing"], 2);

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
    { id: "se-largest-section", steps: [2, 3], q: "Which section of the boiler takes the largest share of the total duty at the shipped gas flow?", ...q1,
      feedback: "The three shares are the page's quotients of the section rows of one run: the evaporator section carries the latent heat of the whole flow, which exceeds each of the sensible duties." },
    { id: "se-latent-row", steps: [2], q: "Which engine row is the latent heat of the evaporator section?", ...q2,
      feedback: "The duty of the section is larger than its latent heat by the sensible heat that the economiser's approach leaves to it, so the latent heat is the row Q_latent_kW and not the row Q_kW." },
    { id: "se-water-duties", steps: [2, 3], q: "The gas flow is raised from its lowest recorded value to its highest.  What do the three water-side duties do?", ...q3,
      feedback: "The water side is fixed by the case (pressure, feedwater and steam temperature), so the three duties are the same rows at every gas flow; only the gas-side temperatures move." },
    { id: "se-stack", steps: [3], q: "Over the same change of the gas flow, what does the stack temperature do?", ...q4,
      feedback: "The gas gives the same heat to the water at every flow, so a larger flow leaves the economiser hotter: the stack temperature is a first-law result of the run." },
    { id: "se-crossed", steps: [4, 11], q: "At the recorded gas flow below the floor the stack is colder than the feedwater.  What does the engine report?", ...q5,
      feedback: "Mass, elements, energy and exergy hold; the second-law line of the heat wire, judged at the temperatures of its two ends, reads VIOLATES, and the run still exits 0.  The page's own sentence comes from comparing the same two engine temperatures." },
    { id: "se-controlling", steps: [5], q: "At the shipped coolant coefficient and temperature, which resistance of the surface condenser is the largest?", ...q6,
      feedback: "The three resistances are rows of the run; the engine's own code for the controlling one agrees with the largest row." },
    { id: "se-warm-coolant", steps: [6], q: "The cooling water is warmed from the shipped temperature to the warmest recorded one at the same bundle and pressure.  What happens to the steam leaving the bundle?", ...q7,
      feedback: "The temperature difference that drives the duty shrinks, so the duty falls and a larger vapour fraction is left; in a plant the pressure of the condenser would rise as well, which the case does not solve." },
    { id: "se-air-zone", steps: [7], q: "With one per cent of air in the steam, by what factor does cooling the vent in the air zone cut the steam lost per mole of air?", ...q8,
      feedback: "The factor is the page's quotient of the steam per mole of air after the main zone over that after the air-cooling zone, both rows of one run; the temperature of each zone is printed beside its quotient." },
    { id: "se-air-doubling", steps: [7, 8], q: "The air in the steam is raised to the largest recorded fraction.  What does the sweep of recorded runs show?", ...q9,
      feedback: "The vent and the drain are intensive in the air: at a fixed zone temperature and pressure the vent's composition is the same, so the flow grows with the air and the steam per mole of air and the dissolved oxygen per kilogram stay where they were." },
    { id: "se-henry-ratio", steps: [9], q: "In the shipped deaerator run, how does the oxygen fraction in the vent compare with that in the deaerated water?", ...q10,
      feedback: "The quotient is y over x of two composition rows, the distribution ratio of a dilute gas between the gas phase and the water at the flash." },
    { id: "se-vent-product", steps: [10], q: "Along the recorded steam flows, how does the product of the residual oxygen and the vent flow behave?", ...q11,
      feedback: "The page's product of two rows varies by a fraction of a per cent along the sweep: the gases leave in proportion to the vent, so halving the residual costs about twice the vent." },
    { id: "se-not-judged", steps: [11], q: "Which law has the verdict NOT_JUDGED in the run of the deaerator?", ...q12,
      feedback: "Neither the mixer nor the adiabatic flash declares a duty, so the engine forms its energy verdict from the global energy boundary alone and prints NOT_JUDGED for the units." },
  ];
}

export const STEAM_EQUIPMENT_QUIZ: readonly QuizQuestion[] = steamEquipmentQuiz();
