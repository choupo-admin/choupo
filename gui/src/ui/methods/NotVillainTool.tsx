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
  NotVillainTool -- the chapter "Distillation is not the villain" (tool id
  `column-exergy-heat-pump`; BACKLOG C759), in the handbook form
  (lessonDocument.tsx).

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The page runs nothing: column44
  contains the 13-second column of column14, so every number is read from a table
  written once from the cases' tracked files and held equal to them by a test.
  Each row says whether it is a golden row (engine), a figure of the engine's
  exergy report as the twin's README transcribes it (engine-readme), a figure the
  case cites (cited) or the page's arithmetic (page).
\*---------------------------------------------------------------------------*/

import { Box, Stack, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { NOT_VILLAIN_LIMITS, NOT_VILLAIN_OPENING, NOT_VILLAIN_QUIZ, NOT_VILLAIN_STEPS } from "./notVillainLesson.js";
import { ExergyBarsFigure, HeatPumpLoopFigure } from "./notVillainFigures.js";
import { DEFECTS, KISS_REF, NV, stepRows, type Row } from "./notVillainFacts.js";

export const NOT_VILLAIN_THEORY_LABEL = "sec:not-the-villain";

const sig = (v: number | null): string => (typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(6))) : "—");
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const TITLES: Record<number, string> = {
  1: "The conventional column's ledger", 2: "The steam's drop into the reboiler", 3: "What the loop moves",
  4: "Lift and COP", 5: "The COP against the review", 6: "Before and after", 7: "The second-law ledger of the loop",
};

function NumberCard({ n }: { n: number }): JSX.Element {
  const rows: Row[] = stepRows(n);
  return (
    <Box p="xs" style={CARD} data-card={`step${n}`}>
      <Title order={5}>{TITLES[n]}</Title>
      <OriginMark of="engine" run={{ mode: "recorded", case: NV.heatPump, commit: "stored results of column14 and column44" }}
        note="the rows marked engine are stored results; the rows marked engine report are the engine's exergy report as the case's README transcribes it" />
      <OriginMark of="page" arithmetic="a unit conversion, a sum or difference of engine numbers, a ratio, the primary-energy and exergy arithmetic with the cited factors"
        note="the rows marked page are the page's arithmetic; cited rows are figures the case cites from the review" />
      <OriginMark of="assumption" note="the boiler efficiency, the electricity efficiency, the steam temperature and the reference temperature T0, declared by the case" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table={`step${n}`}>
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th><Table.Th>case</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r, i) => (
              <Table.Tr key={i} data-number-of={r.by}>
                <Table.Td>{r.what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{sig(r.value)}</Table.Td>
                <Table.Td>{r.unit}</Table.Td><Table.Td>{r.by === "engine-readme" ? "engine report" : r.by}</Table.Td><Table.Td>{r.of}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      {n === 5 ? <Text size="xs" mt="xs" data-kiss="">Published figures: {KISS_REF}, as quoted in the README of the twin case.  Not compared: the review's other columns (utility and energy savings of Table 2) are not reproduced by the case.</Text> : null}
    </Box>
  );
}

function Defects(): JSX.Element {
  return (
    <Stack gap="sm" data-defects="">
      <OriginMark of="engine" run={{ mode: "recorded", case: NV.heatPump, commit: "the files of column44" }}
        note="the quoted sentences are the case's own, from the file named under each" />
      {DEFECTS.map((d) => (
        <Box key={d.id} p="xs" style={CARD} data-defect={d.n}>
          <Title order={5}>Defect {d.n}</Title>
          <Text size="xs" c="dimmed">{NV.heatPump.split("/").pop()}/{d.file}</Text>
          <Text size="sm" mt={4} style={{ fontStyle: "italic" }} data-defect-text="">{d.text}</Text>
          <Text size="sm" mt={4} data-defect-means="">What it means for the numbers.  {d.means}</Text>
        </Box>
      ))}
    </Stack>
  );
}

const FIGURE_OF: Record<number, React.ReactNode> = {
  3: <HeatPumpLoopFigure mark={<><OriginMark of="engine" run={{ mode: "recorded", case: NV.heatPump, commit: "stored results of column14 and column44" }} note="the duties, the work and the temperatures" />
    <OriginMark of="page" arithmetic="steam = reboiler duty less coil duty" /></>} />,
  6: <ExergyBarsFigure mark={<><OriginMark of="engine" run={{ mode: "recorded", case: NV.heatPump, commit: "stored results of column14 and column44" }} note="the duties, the work, and the engine's exergy report as the case's README transcribes it" />
    <OriginMark of="page" arithmetic="exergy of the steam = Q (1 − T0/T_steam); part that reaches the reboiler = that less the loss of the drop" /></>} />,
};

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function notVillainBlocks(): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  return NOT_VILLAIN_STEPS.map((s) => ({
    id: `step${s.n}`, title: s.title,
    pieces: [{ kind: "step", n: s.n } as Piece, ...(FIGURE_OF[s.n] ? [bench(FIGURE_OF[s.n])] : []), ...(s.n <= 7 ? [bench(<NumberCard n={s.n} />)] : s.n === 8 ? [bench(<Defects />)] : [])],
  }));
}

export function NotVillainTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "Distillation is not the villain",
    question: NOT_VILLAIN_OPENING,
    steps: NOT_VILLAIN_STEPS,
    quiz: NOT_VILLAIN_QUIZ,
    limits: NOT_VILLAIN_LIMITS,
    blocks: notVillainBlocks(),
  };
  return <LessonDocument tool="column-exergy-heat-pump" doc={doc} />;
}

export default NotVillainTool;
