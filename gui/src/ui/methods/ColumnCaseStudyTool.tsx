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
  butane splitter" (tool id `column-case-study`; BACKLOG C754 slices K1 and K2: steps
  1-12, four problems, a quiz), in the handbook form (lessonDocument.tsx).

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The page runs nothing: the cases
  take longer than a page waits (column14, about 13 s native), so every number is
  read from a table written once from the cases' tracked files and held equal to
  them by a test (rule K-6).  Each row says whether it is the engine's, the
  plant's or the page's arithmetic.  ONE EXCEPTION: the three damaged copies of
  step 12 run live; each stops at the specification check in a fraction of a
  second, and the engine's sentence is shown as it was printed.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Button, Group, Stack, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun } from "../../case/methodRun.js";
import { filesToCaseFiles, tutorialByName } from "../../cases/tutorials.js";
import { applyBreak, refusalOf, type CaseBreak } from "./caseAssembly.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { CirculationFigure, SensorFigure } from "./ColumnCaseStudyFigures.js";
import { OriginMark } from "./origin.js";
import { CASE_STUDY_LIMITS, CASE_STUDY_OPENING, CASE_STUDY_PROBLEMS, CASE_STUDY_QUIZ, CASE_STUDY_STEPS } from "./columnCaseStudyLesson.js";
import { CS, SHORTCUT_REFUSAL, MODEL_ACTIVITY, MODEL_VAPOUR, caseStudyProblemSolutions, stepRows, type Row } from "./columnCaseStudyFacts.js";

export const CASE_STUDY_THEORY_LABEL = "sec:column-case-study";

const sig = (v: number | null, digits = 6): string => (typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(digits))) : "—");
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

function NumberCard({ n, title, extra }: { n: number; title: string; extra?: React.ReactNode }): JSX.Element {
  const rows: Row[] = stepRows(n);
  return (
    <Box p="xs" style={CARD} data-card={`step${n}`}>
      <Title order={5}>{title}</Title>
      <OriginMark of="engine" run={{ mode: "recorded", case: CS.measured, commit: "stored results of the five cases" }} note="the rows marked engine are stored results of the cases named in the last column" />
      <OriginMark of="page" arithmetic="a unit conversion, a sum or difference of two engine numbers, a ratio, a relative difference" note="the rows marked page are the page's arithmetic" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table={`step${n}`}>
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th><Table.Th>case</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r, i) => (
              <Table.Tr key={i} data-number-of={r.by}>
                <Table.Td>{r.what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{r.by === "page" ? sig(r.value, 4) : sig(r.value)}</Table.Td>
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
  6: "Utilities and bare-module costs", 7: "Efficiency as measured and at one",
  8: "The built tray, rated", 9: "The two duties and the utilities", 10: "The temperature profile",
  11: "The load on the relief device", 12: "What the engine is told, and what it checks",
};

// ---- step 12: three damaged copies of the measured case, run live ------------------------

const CASE_NAME = CS.measured.split("/").pop()!;
interface Damage { id: string; label: string; edit: { kind: "replace"; file: string; find: string; replace: string } }
export const CASE_STUDY_BREAKS: readonly Damage[] = [
  { id: "feed-stage-80", label: "Put the feed on stage 80",
    edit: { kind: "replace", file: "system/flowsheetDict", find: "feedStage      37;                  // Table 2, from the top (A0)", replace: "feedStage      80;" } },
  { id: "feed-stage-1", label: "Put the feed on stage 1",
    edit: { kind: "replace", file: "system/flowsheetDict", find: "feedStage      37;                  // Table 2, from the top (A0)", replace: "feedStage      1;" } },
  { id: "distillate-500", label: "Ask for 500 kmol/h of distillate",
    edit: { kind: "replace", file: "system/flowsheetDict", find: "distillateRate 142.023556 kmol/h;   // 8115 kg/h / 57.13841 (4)", replace: "distillateRate 500 kmol/h;" } },
];

function DamagedRuns(): JSX.Element {
  const entry = tutorialByName(CASE_NAME);
  const raw = entry?.files.rawFiles ?? null;
  const [id, setId] = useState<string>(CASE_STUDY_BREAKS[0]!.id);
  const brk = CASE_STUDY_BREAKS.find((b) => b.id === id) ?? CASE_STUDY_BREAKS[0]!;
  const broken = useCaseFilesRun(
    raw ? () => filesToCaseFiles(CASE_NAME, applyBreak(raw, brk as unknown as CaseBreak)) : null,
    brk.id, "choupoSolve", { failure: "the damaged copy stops the engine with its message" });
  const stopText = refusalOf(broken.log);
  return (
    <Box p="xs" mt="xs" style={CARD} data-card="damaged">
      <Title order={5}>Three damaged copies of the measured case, run live</Title>
      <Group gap={6} mt="xs" wrap="wrap" data-breaks="">
        {CASE_STUDY_BREAKS.map((b) => (
          <Button key={b.id} variant={b.id === brk.id ? "filled" : "default"} size="compact-xs" data-break={b.id} aria-pressed={b.id === brk.id}
            onClick={() => setId(b.id)}>{b.label}</Button>
        ))}
      </Group>
      <OriginMark of="engine" run={{ mode: "live", case: CS.measured, busy: broken.busy, runKey: `break:${brk.id}`, responds: ["damaged copy"] }}
        note="the text below is what the engine printed on a damaged copy of the measured case" />
      <Text size="xs" ff="monospace" data-stop-text="" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
        {stopText ?? (broken.busy ? "running the damaged copy" : "the run printed no error")}
      </Text>
    </Box>
  );
}

function Problems(): JSX.Element {
  const sol = caseStudyProblemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed={<>the numbers of each statement; no property is looked up</>}
        arithmetic="the arithmetic of the sections above, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {CASE_STUDY_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {sol[p.n]!.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Where it goes wrong. {sol[p.n]!.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function caseStudyBlocks(): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const extras: Record<number, React.ReactNode> = { 2: models, 4: stopSentence, 6: costNote, 12: <DamagedRuns /> };
  const figures: Record<number, React.ReactNode> = {
    5: <CirculationFigure mark={<OriginMark of={["engine", "page"]} run={{ mode: "recorded", case: CS.sized, commit: "stored results of the five cases" }} arithmetic="vapor D (1 + R); reflux R D; boil-up = its ratio times the bottoms; liquid to the reboiler = boil-up + bottoms" />} />,
    10: <SensorFigure />,
  };
  const steps: LessonBlock[] = CASE_STUDY_STEPS.map((s) => ({
    id: `step${s.n}`, title: s.title,
    pieces: [{ kind: "step", n: s.n } as Piece, ...(figures[s.n] ? [bench(figures[s.n])] : []), bench(<NumberCard n={s.n} title={TITLES[s.n]!} extra={extras[s.n]} />)],
  }));
  return [...steps, { id: "problems", title: "Open problems with worked solutions", pieces: [bench(<Problems />)] }];
}

export function ColumnCaseStudyTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "One column, every decision: an industrial butane splitter",
    question: CASE_STUDY_OPENING,
    steps: CASE_STUDY_STEPS,
    quiz: CASE_STUDY_QUIZ,
    limits: CASE_STUDY_LIMITS,
    blocks: caseStudyBlocks(),
  };
  return <LessonDocument tool="column-case-study" doc={doc} />;
}

export default ColumnCaseStudyTool;
