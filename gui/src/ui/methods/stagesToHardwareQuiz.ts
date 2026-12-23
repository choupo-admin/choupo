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
  The quiz of the chapter `stages-to-hardware` (BACKLOG C755, slice A3).  Every keyed answer is COMPUTED from
  the chapter's facts (stagesToHardwareFacts.ts: golden rows of the shipped cases): the right option is the
  one the rows produce, the distractors are other quantities of the same kind.  No engine number is typed.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import { deviceRows, diameterMargin, fastReaction, golden, packedPair } from "./stagesToHardwareFacts.js";

/** The options with the key put at a position that does not give it away (rotated by the question's number). */
function place(right: string, wrong: readonly string[], at: number): { options: string[]; correct: number } {
  const options = [...wrong];
  options.splice(at % (wrong.length + 1), 0, right);
  return { options, correct: options.indexOf(right) };
}

export function stagesQuiz(): QuizQuestion[] {
  // step 3: the fewest stages (total reflux) against the stages at the operating reflux
  const nMin = golden("shortcut", "N_min"), nOp = golden("shortcut", "N_theoretical");
  const q1 = { options: ["the fewest stages, at total reflux", "the stages at the operating reflux", "the two are equal"],
    correct: nMin < nOp - 1e-9 ? 0 : nMin > nOp + 1e-9 ? 1 : 2 };

  // step 4: the diameter built against the larger required one
  const m = diameterMargin();
  const q2 = { options: ["larger than the required one, so there is margin", "equal to the required one", "smaller than the required one, so the column floods"],
    correct: m > 1e-9 ? 0 : Math.abs(m) <= 1e-9 ? 1 : 2 };

  // step 5: the passes of the outer loop of the computed efficiency
  const passes = golden("splitter", "efficiencyPasses");
  const q3 = place(String(passes), [String(passes + 4), String(Math.max(1, passes - 4)), String(passes * 5)], 2);

  // step 8: pressure drop per theoretical stage of the three devices (page quotients of one run each)
  const rows = deviceRows();
  const top = rows.reduce((a, b) => (b.dPperStage_mbar > a.dPperStage_mbar ? b : a));
  const low = rows.reduce((a, b) => (b.dPperStage_mbar < a.dPperStage_mbar ? b : a));
  const ids = ["trays", "random", "structured"];
  const names = ["sieve trays", "random packing", "structured packing"];
  const q4 = { options: names, correct: ids.indexOf(top.id) };
  const q5 = { options: names, correct: ids.indexOf(low.id) };

  // step 9: the quotient of the enhancement factor to the Hatta number in the caustic absorber
  const f = fastReaction();
  const near = Math.abs(f.ratioMin - 1) < 0.05 && Math.abs(f.ratioMax - 1) < 0.05;
  const q6 = place(near ? "the reaction is finished in the film and interfacial area is what the device must buy" : "the reaction is too slow for the film and liquid volume counts",
    near ? ["the reaction is too slow for the film and liquid volume counts", "the enhancement is far below the Hatta number"]
         : ["the reaction is finished in the film and interfacial area is what the device must buy", "the enhancement is far below the Hatta number"], 1);

  // step 10: the recovery of the three absorbers (each its own unit of recovery in the golden)
  const rec = [golden("absorber", "recovery_CO2"), golden("reactive", "recovery_CO2"), golden("stageAbsorber", "recovery_NH3")];
  const recNames = ["carbon dioxide in water under pressure", "carbon dioxide in a caustic solution at atmospheric pressure", "ammonia in water in a stage absorber"];
  const q7 = { options: recNames, correct: rec.indexOf(Math.max(...rec)) };

  // steps 11-12: the same packing, two solutes
  const [co2, nh3] = packedPair() as [ReturnType<typeof packedPair>[0], ReturnType<typeof packedPair>[0]];
  const q8 = { options: ["carbon dioxide in water", "ammonia in water", "the two are equal"],
    correct: co2.hog < nh3.hog - 1e-9 ? 0 : co2.hog > nh3.hog + 1e-9 ? 1 : 2 };
  const prod = Math.abs(co2.hog * co2.nog - co2.height) / co2.height;
  const q9 = place(prod < 1e-3 ? "the product of the height of a transfer unit and the number of transfer units" : "the number of transfer units alone",
    ["the number of theoretical stages times the pressure drop", "the liquid-to-gas ratio times the recovery"], 0);

  return [
    { id: "sh-nmin", steps: [3], q: "In the shortcut estimate of the splitter, which is the smaller number of stages?", ...q1,
      feedback: "The fewest stages are those at total reflux. Any finite reflux needs more." },
    { id: "sh-margin", steps: [4], q: "The splitter is rated at the diameter built.  How does it compare with the larger of the two diameters the sections would need?", ...q2,
      feedback: "The margin is the built diameter minus the larger required diameter. A positive margin keeps the "
        + "column below the design fraction of flooding." },
    { id: "sh-passes", steps: [5], q: "How many passes did the computed tray efficiencies need in this run?", ...q3,
      feedback: "The flows on the trays depend on the profile and the profile depends on the efficiencies, so the "
        + "column is solved again until the efficiencies stop changing." },
    { id: "sh-device-most", steps: [8], q: "Which device pays the largest pressure drop per theoretical stage in the three runs of the table?", ...q4,
      feedback: "Each value comes from one calculation. The three separate different mixtures at different "
        + "pressures, so the answer describes these cases, not which device is better." },
    { id: "sh-device-least", steps: [8], q: "Which device pays the smallest pressure drop per theoretical stage in the same table?", ...q5,
      feedback: "The same three values, in the opposite order." },
    { id: "sh-fast", steps: [9], q: "In the carbon dioxide and caustic absorber the enhancement factor is close to the Hatta number along the bed.  What does that say?", ...q6,
      feedback: "A ratio near one means the reaction is finished in the film. In that regime the interfacial area is "
        + "what counts." },
    { id: "sh-recovery", steps: [10], q: "Which of the three absorbers recovers the largest fraction of its solute?", ...q7,
      feedback: "The three cases have different beds and stage counts, so this compares the cases, not the solvents "
        + "at equal height." },
    { id: "sh-hog", steps: [11, 12], q: "On the same packing, which solute has the smaller height of a transfer unit in the two beds?", ...q8,
      feedback: "The ratio of the two heights is not the share of the liquid film, because the height of a transfer "
        + "unit also changes with the flows." },
    { id: "sh-bed-height", steps: [11], q: "In a packed absorber, what does the bed height equal?", ...q9,
      feedback: "The bed height is the height of a transfer unit times the number of transfer units." },
  ];
}

export const STAGES_QUIZ: readonly QuizQuestion[] = stagesQuiz();
