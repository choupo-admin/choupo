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

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every number of a card is a row
  of a recorded run or of the closed list PAGE_ARITHMETIC
  (dimensionlessGroupsFacts.ts, slices G4 and G5).  The friction factor of the
  first figure is recorded runs of pipe01_water_line.  The page starts no run and
  evaluates no property.
\*---------------------------------------------------------------------------*/

import { BiotFigure, CollapseFigure, PIPE_CASE } from "./DimensionlessGroupsFigures.js";
import { BiotNote, FilmsCard, FluidsCard, GroupProblems, OpeningNumber, PecletCard, PropertyGroupsCard, ReactionCard, TubeCard } from "./DimensionlessGroupsCards.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { DIMENSIONLESS_LIMITS, DIMENSIONLESS_OPENING, DIMENSIONLESS_QUIZ, DIMENSIONLESS_STEPS } from "./dimensionlessGroupsLesson.js";

const BENCHES: Readonly<Record<number, readonly React.ReactNode[]>> = {
  1: [<FluidsCard key="fluids" />],
  2: [<CollapseFigure key="collapse" mark={<OriginMark of="engine" run={{ mode: "recorded", case: PIPE_CASE, commit: "stored results" }}
    note="eighteen runs of the case: its flow, the temperature of the water and the diameter changed, the relative roughness kept" />} />, <TubeCard key="tube" />],
  3: [<PropertyGroupsCard key="groups" />],
  4: [<PecletCard key="peclet" />],
  5: [<FilmsCard key="films" />],
  7: [<BiotFigure key="biot" />, <BiotNote key="note" />],
  8: [<ReactionCard key="reaction" />],
};

/** One section per step, in the order of the steps: the step's own title heads it, its figures and numbers follow; the problems close. */
export function dimensionlessBlocks(): LessonBlock[] {
  return [
    ...DIMENSIONLESS_STEPS.map((s): LessonBlock => ({
      id: `step-${s.n}`, title: s.title,
      pieces: [{ kind: "step", n: s.n }, ...(BENCHES[s.n] ?? []).map((node): Piece => ({ kind: "bench", node }))],
    })),
    { id: "worked-problems", title: "Worked problems", pieces: [{ kind: "bench", node: <GroupProblems /> }] },
  ];
}

export function DimensionlessGroupsTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "Dimensionless groups: ratios of mechanisms",
    question: DIMENSIONLESS_OPENING,
    openingNumber: <OpeningNumber />,
    steps: DIMENSIONLESS_STEPS,
    quiz: DIMENSIONLESS_QUIZ,
    limits: DIMENSIONLESS_LIMITS,
    blocks: dimensionlessBlocks(),
  };
  return <LessonDocument tool="dimensionless-groups" doc={doc} />;
}
