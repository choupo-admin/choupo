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
  DimensionlessGroupsTool -- the chapter "Dimensionless groups: ratios of
  mechanisms" (tool id `dimensionless-groups`; BACKLOG C721, design
  docs/design/c721-dimensionless-groups.md, slice G1a), in the handbook form
  (lessonDocument.tsx).

  THE TASK, in one sentence: read a balance as a sum of mechanisms, divide two
  of them, and know which group of transport that quotient is, what it
  compares and which property or scale it is built from.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Slice G1a is the text, the
  formulas and the homes of the concepts: the page shows no number of the
  engine and computes none, so it draws no origin mark.  The values of the
  property groups, with their marks, come with the engine keys and the
  witness case (slices G4 and G5 of the design); the registry entry declares
  the origins the page draws today (none).
\*---------------------------------------------------------------------------*/

import { LessonDocument, type LessonBlock, type LessonDoc } from "./lessonDocument.js";
import { DIMENSIONLESS_LIMITS, DIMENSIONLESS_OPENING, DIMENSIONLESS_QUIZ, DIMENSIONLESS_STEPS } from "./dimensionlessGroupsLesson.js";

/** One section per step, in the order of the steps: the step's own title heads it. */
export function dimensionlessBlocks(): LessonBlock[] {
  return DIMENSIONLESS_STEPS.map((s) => ({
    id: `step-${s.n}`, title: s.title, pieces: [{ kind: "step" as const, n: s.n }],
  }));
}

export function DimensionlessGroupsTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "Dimensionless groups: ratios of mechanisms",
    question: DIMENSIONLESS_OPENING,
    steps: DIMENSIONLESS_STEPS,
    quiz: DIMENSIONLESS_QUIZ,
    limits: DIMENSIONLESS_LIMITS,
    blocks: dimensionlessBlocks(),
  };
  return <LessonDocument tool="dimensionless-groups" doc={doc} />;
}
