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
  The quiz of the chapter `economics-from-zero` (BACKLOG C525 slice K2).  Each
  answer is a statement about WHICH rows move, and a test holds it against the
  recorded runs (tests/economicsFromZero.test.ts): the keys are not typed from
  memory, they are the differences the engine's runs show.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";

/** The options with the key put at a position that does not give it away (a rotation by the question's number). */
function place(right: string, wrong: readonly string[], at: number): { options: string[]; correct: number } {
  const options = [...wrong];
  options.splice(at % (wrong.length + 1), 0, right);
  return { options, correct: options.indexOf(right) };
}

export const EFZ_QUIZ: readonly QuizQuestion[] = [
  { id: "loan-statement", steps: [13], q: "Which statements show a loan?",
    ...place("The balance sheet shows what is still owed and the cash-flow statement shows the money drawn and repaid", ["Only the income statement", "Only the appraisal's discount rate", "Neither: financing sits outside the books"], 1),
    feedback: "The loan is a liability of the balance sheet and a flow of the cash-flow statement; the income statement carries only its interest.  The recorded run of the third rung shows the loan rows and the interest row." },
  { id: "life-direction", steps: [4], q: "A shorter depreciable life moves the net present value which way?",
    ...place("Up: the tax is paid later in the ten years, so the cash comes earlier, while the total over the ten years is the same", ["Down: a larger cost lowers the profit and so the value", "Not at all: depreciation is no cash", "Down: the tax rises"], 2),
    feedback: "The profit falls, the tax falls with it, and the cash from operations rises by the tax saved.  The two runs of the fourth step show the net present value higher and the closing cash of the last year equal." },
  { id: "discount-rows", steps: [8], q: "Which rows of the income statement does the discount rate move?",
    ...place("None: it belongs to the appraisal, which discounts the statements' cash", ["The tax row only", "Every row below revenue", "The depreciation row"], 0),
    feedback: "The statements are written in the money of each year; the discount rate acts only when the years are brought to year 0.  The change card of the money-in-time step lists no moved row." },
  { id: "break-even-profit", steps: [10], q: "At the break-even price, is the profit after tax positive, zero or negative?",
    ...place("Positive in every operating year, while the net present value is zero", ["Zero in every year", "Negative in the first year", "Negative in every year"], 3),
    feedback: "The profit repays the capital over the life and earns the required rate; the price is where those two just balance, not where the profit vanishes." },
  { id: "days-moves", steps: [11], q: "Customers take twice as many days to pay.  What moves, the profit or the capital?",
    ...place("The capital tied up and the appraisal; the profit of each year is unchanged", ["The profit of each year only", "Both by the same proportion", "Neither"], 1),
    feedback: "Sales are charged to the year they are made.  The receivables grow, the working capital grows and the net present value falls; the income statement is the same." },
  { id: "loan-npv", steps: [13], q: "A loan moves which of the two net present values?",
    ...place("The owners' (equity) one; the project's stays", ["The project's only", "Both, by the interest paid", "Neither"], 2),
    feedback: "The project earns the same however it is paid for; the owners' stake and the interest they carry change.  The headline table of the loan step prints both." },
];
