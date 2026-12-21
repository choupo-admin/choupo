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
  The quiz of the chapter `machine-stages` (BACKLOG C1004 slice S2b).  Every
  keyed answer is COMPUTED from the chapter's facts (machineStagesChapterFacts.ts,
  rows of the recorded table): the right option is the one the rows produce, the
  distractors are other quantities of the same kind.  No engine number is typed.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import { etaSweepRun, recordedRun } from "./machineStagesFacts.js";
import {
  BASE_ETA, SWEEP_COUNT, coolingSaving, countTrend, isentropicSumRatio, lastOverFirst, optimumPosition, overallEta,
  stageVersusMachine,
} from "./machineStagesChapterFacts.js";

/** The options with the key put at a position that does not give it away (a rotation by the question's number). */
function place(right: string, wrong: readonly string[], at: number): { options: string[]; correct: number } {
  const options = [...wrong];
  options.splice(at % (wrong.length + 1), 0, right);
  return { options, correct: options.indexOf(right) };
}
/** `page`: a fraction as a whole per cent. */
const pct = (x: number): string => `${Math.round(100 * x)} %`;
/** `page`: three-way ordering of a quotient against one. */
const vsOne = (q: number, tol = 1e-6): 0 | 1 | 2 => (q > 1 + tol ? 0 : q < 1 - tol ? 2 : 1);

export function machineQuiz(): QuizQuestion[] {
  const eta = BASE_ETA.toFixed(2);
  const sv = stageVersusMachine();
  const q1 = {
    options: ["the compressor is below the stage and the turbine above", "the compressor is above the stage and the turbine below", "both are below", "both are above", "both equal the stage"],
    correct: sv,
  };
  const turbineSum = vsOne(isentropicSumRatio(recordedRun("turbine", SWEEP_COUNT)!)!);
  const q2 = { options: ["above one", "equal to one", "below one"], correct: turbineSum };
  const cooled = recordedRun("compressorIntercooled", SWEEP_COUNT)!;
  const q3order = vsOne(lastOverFirst(cooled));
  const q3 = { options: ["the last stage takes more", "the same", "the last stage takes less"], correct: q3order };
  const q4 = { options: ["at the low end of the sweep", "at the geometric mean of the end pressures", "at the high end of the sweep"], correct: optimumPosition() };
  const q5 = { options: ["it falls", "it rises", "it does not move"], correct: countTrend() };
  const e1 = overallEta(etaSweepRun("compressor", 1)!)!;
  const q6 = place(Math.abs(e1 - 1) < 1e-5 ? "equal to one" : "not one", [e1 < 1 - 1e-5 ? "above one" : "below one", "equal to the number of stages"], 1);
  const s = coolingSaving(SWEEP_COUNT)!;
  const q7 = place(pct(s), [pct(s / 2), pct(Math.min(0.95, 2 * s)), pct(1 - s)], 2);
  return [
    { id: "ms-machine-vs-stage", steps: [3], q: `Four stages, each of efficiency ${eta}, share one overall pressure ratio.  How do the compressor and the turbine as machines compare with their stage?`, ...q1,
      feedback: "Each overall efficiency is a quotient of two rows of one run: the heat of a compressor stage makes the next stage work on hotter gas, so the machine is worse than its stage; the heat of a turbine stage is recovered by the next, so the machine is better." },
    { id: "ms-isentropic-sum", steps: [3], q: "For the four-stage turbine, how does the sum of the stage isentropic works compare with the work of the single isentropic machine over the same overall ratio?", ...q2,
      feedback: "The sum is a row quotient of the table: the stages expand over smaller drops from a state the earlier stages have left warmer, so the ideal works of the stages add to more than the ideal work of the whole." },
    { id: "ms-cooled-stage-work", steps: [4], q: "In a compressor whose gas is cooled to the feed temperature between the stages, how does the work of the last stage compare with the work of the first?", ...q3,
      feedback: "Every stage takes the same pressure ratio of the same gas at the same inlet temperature, so every stage does the same work; without the cooling each stage starts hotter and the last one costs most." },
    { id: "ms-interstage", steps: [5], q: "Two cooled compressor stages, the interstage pressure swept: where is the work of the chain least?", ...q4,
      feedback: "The sweep's least row sits where the two stages take the same ratio, the geometric mean of the end pressures; on either side one stage takes a larger ratio and the sum rises." },
    { id: "ms-count-trend", steps: [3], q: "The same compressor is split into more stages, each of the same efficiency.  What does its overall efficiency do?", ...q5,
      feedback: "More stages mean more heat fed to the gas along the chain, so the compressor's overall efficiency falls with the count in the recorded runs." },
    { id: "ms-eta-one", steps: [3], q: "Every stage is given an efficiency of one.  What is the overall efficiency of the four-stage compressor?", ...q6,
      feedback: "With no loss in any stage the chain does the ideal work of every step, and the sum of the steps equals the single isentropic machine's work: the quotient is one to the tolerance of the run." },
    { id: "ms-cooling-saving", steps: [4], q: "At four stages, what fraction of the plain chain's work does cooling between the stages take away?", ...q7,
      feedback: "The page's quotient of the two chain totals of the table (one minus the cooled over the plain): the cooling returns every stage to the first stage's work." },
  ];
}

export const MACHINE_QUIZ: readonly QuizQuestion[] = machineQuiz();
