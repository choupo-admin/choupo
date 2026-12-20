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
  The quiz and the open problems of the chapter "What a run proves and what it
  assumes".  The keys are computed from the facts module (the engine's rows and the
  page's arithmetic); the worked solutions of the problems are in
  logicAndMeasurementFacts.ts (problemSolutions).
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import { ceilingWork, etaRows, hxRatios, pairRows, workAtEta } from "./logicAndMeasurementFacts.js";

export interface LogicProblem { n: number; title: string; statement: string }

const g4 = (v: number | null): string => (v === null ? "?" : `${Number(v.toPrecision(4))} kW`);
const ceiling = ceilingWork();
const half = workAtEta(0.5);
const caseWork = etaRows().find((r) => r.eta === "0.85")!.W;
const halfCase = caseWork === null ? null : caseWork / 2;

export const LOGIC_QUIZ: readonly QuizQuestion[] = [
  { id: "halved-efficiency", steps: [1, 4],
    q: "The turbine's efficiency is halved in the steam cycle.  Which of the five verdicts of the laws file change?",
    options: ["All of them", "None: every value between zero (exclusive) and one passes every law", "Only the energy verdict", "Only the second-law verdict"],
    correct: 1,
    feedback: "The laws judge conservation and the sign of the entropy made, not the size of the efficiency.  The work falls in proportion, the entropy made grows, and every verdict stays what it was; the ladder of step 4 shows it." },
  { id: "work-at-half", steps: [4],
    q: `The turbine at efficiency one delivers ${g4(ceiling)}.  Which work does it deliver at an efficiency of one half?`,
    options: [g4(halfCase), g4(half), g4(ceiling), g4(ceiling === null ? null : 2 * ceiling)],
    correct: 1,
    feedback: "The work is the efficiency times the work of the reversible machine: half the work at efficiency one.  Half of the work of the case is the work at an efficiency of 0.425, a different machine." },
  { id: "film-coefficient", steps: [5],
    q: "A correlation changes the Nusselt number of the tube side by fourteen per cent.  How does the duty of the exchanger change, compared with fourteen per cent?",
    options: ["More", "The same", "Less: the tube film is one of several resistances and the duty depends on the coefficient through a curve of slope below one", "It cannot be told without a measurement"],
    correct: 2,
    feedback: `The two runs give a change of ${hxRatios().Q === null ? "?" : Number((100 * (1 - hxRatios().Q!)).toPrecision(2))} per cent in the duty: the attenuation of the page's arithmetic is below one.  The trick is to ask how much of the answer the uncertain number controls before asking how uncertain it is.` },
  { id: "lost-phase-closure", steps: [7],
    q: "A damaged pair makes the decanter return one liquid where the cited pair gives two.  What is the mass closure of the run that lost the second liquid?",
    options: ["Worse: the run is flagged", "Half", `The same as the run with two liquids (${pairRows()[4]!.massClosure === pairRows()[0]!.massClosure ? "equal in the table" : "?"})`, "Not defined"],
    correct: 2,
    feedback: "Mass in equals mass out whatever the parameters, so every run closes.  The balance cannot see the loss of a phase; the stability certificate proves the single liquid stable for the parameters as stored." },
  { id: "which-is-anchor", steps: [10],
    q: "Which row is an anchor row that came from a measurement?",
    options: ["The i-butane fraction of the distillate of the Klemola splitter, against the plant's reported value", "The turbine work of the steam cycle against a steam-table calculation by hand", "The mass closure of any run", "A golden row that the run printed"],
    correct: 0,
    feedback: "An anchor row compares the engine's number with a stated one; its source decides what it is.  The steam cycle's rows are a calculation by hand (a hand check); the splitter's are the plant's measurement; a golden row without the word anchor pins what the run printed." },
];

export const LOGIC_PROBLEMS: readonly LogicProblem[] = [
  { n: 1, title: "A vendor's efficiency",
    statement: "A vendor quotes an isentropic efficiency of 0.92 for the turbine of the steam cycle.  Calculate the work the cycle would deliver, say which law could refute the figure and which could not." },
  { n: 2, title: "A decanter within ten per cent",
    statement: "The butanol-rich product of the decanter must be 40 kmol/h within ten per cent.  Using the table of step 7 as a sensitivity, say how well the strength of the interaction pair must be known." },
  { n: 3, title: "A brine at four molal",
    statement: "A brine of sodium chloride at 4 mol/kg is run with the simple law for the activity of ions.  Read the two models in step 9, say what the run says about its own balances and what to do." },
];
