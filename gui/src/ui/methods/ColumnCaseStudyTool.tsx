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
  ColumnCaseStudyTool -- the chapter "One column, every decision: an industrial
  butane splitter" (tool id `column-case-study`; BACKLOG C754 slice K1, steps
  1-6), in the handbook form (lessonDocument.tsx).  NOT LIVE until the second
  slice lands (steps 7-12, problems, quiz), so no half chapter is reachable.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The page runs nothing: the cases
  take longer than a page waits (column14, about 13 s native), so every number is
  read from a table written once from the cases' tracked files and held equal to
  them by a test (rule K-6).  Each row says whether it is the engine's, the
  plant's or the page's arithmetic.
\*---------------------------------------------------------------------------*/

import { Box, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { CASE_STUDY_LIMITS, CASE_STUDY_OPENING, CASE_STUDY_STEPS } from "./columnCaseStudyLesson.js";
import { CS, SHORTCUT_REFUSAL, MODEL_ACTIVITY, MODEL_VAPOUR, stepRows, type Row } from "./columnCaseStudyFacts.js";

export const CASE_STUDY_THEORY_LABEL = "sec:column-case-study";

const sig = (v: number | null): string => (typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(6))) : "—");
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

function NumberCard({ n, title, extra }: { n: number; title: string; extra?: React.ReactNode }): JSX.Element {
  const rows: Row[] = stepRows(n);
  return (
    <Box p="xs" style={CARD} data-card={`step${n}`}>
      <Title order={5}>{title}</Title>
      <OriginMark of="engine" run={{ mode: "recorded", case: CS.measured, commit: "goldens of the five cases" }} note="the rows marked engine are golden rows of the cases named in the last column" />
      <OriginMark of="page" arithmetic="a unit conversion, a sum or difference of two engine numbers, a ratio, a relative difference" note="the rows marked page are the page's arithmetic" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table={`step${n}`}>
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>number of</Table.Th><Table.Th>case</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r, i) => (
              <Table.Tr key={i} data-number-of={r.by}>
                <Table.Td>{r.what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{sig(r.value)}</Table.Td>
                <Table.Td>{r.unit}</Table.Td><Table.Td>{r.by}</Table.Td><Table.Td>{r.of}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      {extra}
    </Box>
  );
}

const stopSentence = (
  <Box mt="xs" data-sentence="">
    <Text size="xs" c="dimmed">The engine's own sentence, on the full feed ({CS.shortcutRefused.split("/").pop()}; the run stops, no number is produced):</Text>
    <Text size="xs" style={{ fontFamily: "monospace" }}>{SHORTCUT_REFUSAL}</Text>
  </Box>
);
const models = (
  <Text size="xs" mt="xs" data-models="">Declared by the case: liquid {MODEL_ACTIVITY}, vapour {MODEL_VAPOUR}.</Text>
);
const costNote = (
  <Text size="xs" mt="xs" data-extrapolated="">
    The engine announces the condenser cost as EXTRAPOLATED: the area is outside the range its correlation was fitted on.  Read it as an order of magnitude.
  </Text>
);

const TITLES: Record<number, string> = {
  1: "The separation, the flows and the closures", 2: "The model, the pressure and the reflux temperature",
  3: "The numbers the plant fixed", 4: "The shortcut: a stop and an estimate", 5: "The rigorous column against the plant",
  6: "Utilities and bare-module costs",
};

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function caseStudyBlocks(): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const extras: Record<number, React.ReactNode> = { 2: models, 4: stopSentence, 6: costNote };
  return CASE_STUDY_STEPS.map((s) => ({
    id: `step${s.n}`, title: s.title,
    pieces: [{ kind: "step", n: s.n } as Piece, bench(<NumberCard n={s.n} title={TITLES[s.n]!} extra={extras[s.n]} />)],
  }));
}

export function ColumnCaseStudyTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "One column, every decision: an industrial butane splitter",
    question: CASE_STUDY_OPENING,
    steps: CASE_STUDY_STEPS,
    quiz: [],
    limits: CASE_STUDY_LIMITS,
    blocks: caseStudyBlocks(),
  };
  return <LessonDocument tool="column-case-study" doc={doc} />;
}

export default ColumnCaseStudyTool;
