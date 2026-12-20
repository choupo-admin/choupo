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
  assumes" (slice L2 fills them).
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";

export interface LogicProblem { n: number; title: string; statement: string }

export const LOGIC_QUIZ: readonly QuizQuestion[] = [];
export const LOGIC_PROBLEMS: readonly LogicProblem[] = [];
