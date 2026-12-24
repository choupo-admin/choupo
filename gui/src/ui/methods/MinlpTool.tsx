/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  MinlpTool -- the chapter "Integer decisions (MINLP)" (tool id `minlp`; BACKLOG
  C1059; design docs/design/c1059-minlp-chapter.md), handbook form.
\*---------------------------------------------------------------------------*/

import { Text } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  CertifiesCard, HalfTrayCard, IntegerFamiliesCard, IntegerSearchCard, MinlpCasesCard, MinlpProblemsCard, MinlpRecallCard, Mt1StripCard, RelaxationStartCard,
} from "./MinlpCards.js";
import { OriginMark } from "./origin.js";
import { integerSearchFacts } from "./optimizersMinlpFacts.js";
import { MINLP_LIMITS, MINLP_QUIZ, MINLP_STEPS, MINLP_TITLE } from "./minlpLesson.js";

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: MINLP_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function MinlpTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: MINLP_TITLE,
    question: "Some design decisions are whole numbers: how many stages, which feed stage.  This chapter is about them.",
    openingNumber: <Text size="sm" data-opening-number="">Two whole numbers, a stage count and a feed stage, make {integerSearchFacts().combinations} columns in the case optim17. <OriginMark of={["engine", "page", "reference", "assumption"]} note="recorded runs and stored results; counts of the page; the column of 1993; the inputs of the problems" /></Text>,
    steps: MINLP_STEPS, quiz: MINLP_QUIZ, limits: MINLP_LIMITS, predictions: [],
    blocks: [
      section("what", 1, bench(<MinlpCasesCard />)),
      section("half-tray", 2, bench(<HalfTrayCard />)),
      section("relaxation", 3, bench(<RelaxationStartCard />)),
      section("search", 4, bench(<IntegerFamiliesCard />), bench(<IntegerSearchCard />)),
      section("mt1", 5, bench(<Mt1StripCard />)),
      section("certifies", 6, bench(<CertifiesCard />)),
      section("recall", 7, bench(<MinlpRecallCard />), bench(<MinlpProblemsCard />)),
    ],
  };
  return <LessonDocument tool="minlp" doc={doc} />;
}

export default MinlpTool;
