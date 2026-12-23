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

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The text and the formulas carry
  no number of the engine.  One figure does (DimensionlessGroupsFigures.tsx): the
  friction factor of recorded runs of pipe01_water_line, marked as such.  The
  values of the property groups come with the engine keys and the witness case
  (slices G4 and G5 of the design).
\*---------------------------------------------------------------------------*/

import { BiotFigure, CollapseFigure, PIPE_CASE } from "./DimensionlessGroupsFigures.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { DIMENSIONLESS_LIMITS, DIMENSIONLESS_OPENING, DIMENSIONLESS_QUIZ, DIMENSIONLESS_STEPS } from "./dimensionlessGroupsLesson.js";

const FIGURES: Readonly<Record<number, React.ReactNode>> = {
  2: <CollapseFigure mark={<OriginMark of="engine" run={{ mode: "recorded", case: PIPE_CASE, commit: "stored results" }}
    note="eighteen runs of the case: its flow, the temperature of the water and the diameter changed, the relative roughness kept" />} />,
  7: <BiotFigure />,
};

/** One section per step, in the order of the steps: the step's own title heads it; two carry a figure. */
export function dimensionlessBlocks(): LessonBlock[] {
  return DIMENSIONLESS_STEPS.map((s) => ({
    id: `step-${s.n}`, title: s.title,
    pieces: [{ kind: "step" as const, n: s.n }, ...(FIGURES[s.n] ? [{ kind: "bench", node: FIGURES[s.n] } as Piece] : [])],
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
