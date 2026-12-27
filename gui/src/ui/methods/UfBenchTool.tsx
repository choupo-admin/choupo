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
import { Group, Text } from "@mantine/core";
import { OriginMark } from "./origin.js";
import { UfParts, ufBlocks } from "./experiments/UfBench.js";
import { UfKneeParts } from "./experiments/UfKnee.js";
import { UfPlantParts } from "./experiments/UfPlant.js";
import { useUfBenchRun } from "./experiments/useUfBenchRun.js";
import { declaredCg, declaredK, permeanceThroughOrigin } from "./experiments/ufBenchModel.js";

const sig = (n: number) => (v: number): string =>
  Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4);

/** The chapter's opening number: the membrane the case declares (a recorded
 *  run of the case, marked here, in the tool's own file, so the legend's
 *  claim of an engine origin is drawn where the tool is mounted). */
function UfOpeningNumber(): JSX.Element {
  const run = useUfBenchRun();
  return (
    <Group gap={8} wrap="wrap" align="center" data-opening-number="">
      <Text size="sm">
        Declared membrane of the case: L_p = {g4(permeanceThroughOrigin(run.run).Lp)} L/(m² h bar), k = {g4(declaredK(run.run))} L/(m² h),
        c_g = {g4(declaredCg(run.run))} g/L, area {g3(run.run.area_m2)} m².  The numbers of the bench are a recorded run of the case,
        not a measurement; the plant at the end of the chapter is run in the browser.
      </Text>
      <OriginMark of={["engine", "page", "reference", "assumption"]} run={run.origin}
        arithmetic="L_p is the page's least-squares slope through the origin of the case's water points"
        note="k and c_g are the values of the course's solution report (the reference), declared in the case"
        assumed="permeance, film coefficient and gel concentration are declared teaching values of the course's solution report" />
    </Group>
  );
}

export function UfBenchTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "Ultrafiltration bench: PEG and salt on a plate-and-frame module",
    question: UF_OPENING,
    openingNumber: <UfOpeningNumber />,
    steps: UF_STEPS,
    quiz: [],
    limits: UF_LIMITS,
    blocks: ufBlocks({ ...UfParts(), ...UfKneeParts(), ...UfPlantParts() }),
  };
  return <LessonDocument tool="uf-virtual-lab" doc={doc} />;
}
