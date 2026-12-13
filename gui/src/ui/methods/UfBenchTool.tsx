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
  UfBenchTool -- tool id `uf-virtual-lab` (C702 slice S2): the ultrafiltration
  bench of the IST laboratory as a handbook chapter.  The chapter's parts
  (flow sheet, record tables, figures, optimum concentration, measured data,
  problems) live in experiments/UfBench.tsx; the numbers in
  experiments/ufBenchModel.ts, read from a recorded run of the case.  This
  file composes the document and returns it unwrapped (the page must scroll).
\*---------------------------------------------------------------------------*/

import { LessonDocument, type LessonDoc } from "./lessonDocument.js";
import { UF_LIMITS, UF_OPENING, UF_STEPS } from "./ufBenchLesson.js";
import { UfOpeningNumber, UfParts, ufBlocks } from "./experiments/UfBench.js";

export function UfBenchTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "Ultrafiltration bench: PEG and salt on a plate-and-frame module",
    question: UF_OPENING,
    openingNumber: <UfOpeningNumber />,
    steps: UF_STEPS,
    quiz: [],
    limits: UF_LIMITS,
    blocks: ufBlocks(UfParts()),
  };
  return <LessonDocument tool="uf-virtual-lab" doc={doc} />;
}
