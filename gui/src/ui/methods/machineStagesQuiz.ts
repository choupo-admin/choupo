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
  const turbineSum = vsOne(isentropicSumRatio(recordedRun("steamTurbine", SWEEP_COUNT)!)!);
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
      feedback: "Each overall efficiency compares the chain with one isentropic machine. In a compressor the heat of "
        + "one stage makes the next stage work on hotter gas, so the machine is worse than its stage. In a "
        + "turbine the next stage recovers part of that heat, so the machine is better." },
    { id: "ms-isentropic-sum", steps: [3], q: "In the four-stage steam turbine every stage loses some work to friction.  How does the sum of the ideal works of the stages compare with the work of one ideal machine between the same two pressures?", ...q2,
      feedback: "The work lost to friction stays in the steam. It leaves dry steam hotter and wet steam with fewer "
        + "drops, so the next stage has a larger ideal work than in the ideal machine. The sum is therefore the "
        + "larger of the two. Their ratio is the reheat factor." },
    { id: "ms-cooled-stage-work", steps: [4], q: "In a compressor whose gas is cooled to the feed temperature between the stages, how does the work of the last stage compare with the work of the first?", ...q3,
      feedback: "With cooling, every stage takes the same pressure ratio of the same gas at the same inlet "
        + "temperature, so every stage does the same work. Without cooling, each stage starts hotter and the "
        + "last one costs most." },
    { id: "ms-interstage", steps: [5], q: "Two cooled compressor stages, the interstage pressure swept: where is the work of the chain least?", ...q4,
      feedback: "The work is least where the two stages take the same pressure ratio, the geometric mean of the end "
        + "pressures. On either side one stage takes a larger ratio and the total rises." },
    { id: "ms-count-trend", steps: [3], q: "The same compressor is split into more stages, each of the same efficiency.  What does its overall efficiency do?", ...q5,
      feedback: "More stages leave more heat in the gas along the chain, so the overall efficiency of the compressor "
        + "falls as the number of stages grows." },
    { id: "ms-eta-one", steps: [3], q: "Every stage is given an efficiency of one.  What is the overall efficiency of the four-stage compressor?", ...q6,
      feedback: "With no loss in any stage the chain does the ideal work at every step. The sum of the steps then "
        + "equals the work of one isentropic machine, so the efficiency is one." },
    { id: "ms-cooling-saving", steps: [4], q: "At four stages, what fraction of the plain chain's work does cooling between the stages take away?", ...q7,
      feedback: "The cooling returns every stage to the work of the first stage. The fraction saved is one minus the "
        + "cooled work over the uncooled work." },
  ];
}

export const MACHINE_QUIZ: readonly QuizQuestion[] = machineQuiz();
