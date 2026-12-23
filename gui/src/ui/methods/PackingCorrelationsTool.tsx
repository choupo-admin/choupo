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
  PackingCorrelationsTool -- the chapter "Packings: what the correlations say
  against what was measured" (tool id `packing-correlations`; BACKLOG C733), in the
  handbook form (lessonDocument.tsx).

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The page runs nothing: the packing
  operation evaluates dozens of measured points and the bed of step 8 four times, so
  every number is read from tables written once from the cases' tracked files and
  from recorded native runs (packingCorrelationsFacts.ts) and held equal to them by a
  test.  Each row says whether it is the engine's, the laboratory's (a measured
  point read from a case file) or the page's arithmetic.
\*---------------------------------------------------------------------------*/

import { Box, Stack, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { LoadingAndFloodFigure } from "./packingCorrelationsFigures.js";
import { PACKING_LIMITS, PACKING_OPENING, PACKING_PROBLEMS, PACKING_QUIZ, PACKING_STEPS } from "./packingCorrelationsLesson.js";
import { PACKING_RUNS, PC, WINDOWS, lowestLoadDev, packingProblemSolutions, stepRows, valenzAreaTable, type Row } from "./packingCorrelationsFacts.js";

export const PACKING_THEORY_LABEL = "sec:packing-correlations-chapter";

const sig = (v: number | null): string => (typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(5))) : "—");
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const TITLES: Record<number, string> = {
  1: "The bed and what it returns", 2: "The record the bed reads", 3: "Two models on one random bed and one structured bed",
  4: "Effective area: the engine against measured points", 5: "Liquid film: k_L and k_L a", 6: "Gas film: k_G",
  7: "Pressure drop, holdup and flood", 8: "The same bed under four laws", 9: "The windows of the laws",
};

function NumberCard({ n, extra }: { n: number; extra?: React.ReactNode }): JSX.Element {
  const rows: Row[] = stepRows(n);
  return (
    <Box p="xs" style={CARD} data-card={`step${n}`}>
      <Title order={5}>{TITLES[n]}</Title>
      <OriginMark of="engine" run={{ mode: "recorded", case: PC.absorber, commit: "stored results of the packing cases and recorded runs" }}
        note="the rows marked engine are stored results of the case named in the last column, or a recorded run of it" />
      <OriginMark of="page" arithmetic="a ratio, a product of two engine numbers, a height divided by a count" note="the rows marked page are the page's arithmetic" />
      {rows.length > 0 && (
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table={`step${n}`}>
            <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th><Table.Th>case</Table.Th></Table.Tr></Table.Thead>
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
      )}
      {extra}
    </Box>
  );
}

const sentence = (key: string, label: string): JSX.Element => (
  <Box mt="xs" data-sentence={key}>
    <Text size="xs" c="dimmed">{label}</Text>
    <Text size="xs" style={{ fontFamily: "monospace", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{PACKING_RUNS.refusals[key] ?? "—"}</Text>
  </Box>
);

function ValenzPoints(): JSX.Element {
  const rows = valenzAreaTable();
  const dev = (e: number, m: number): string => sig(((e - m) / m) * 100);
  return (
    <Box mt="xs" style={SCROLL} data-valenz="">
      <OriginMark of="engine" run={{ mode: "recorded", case: PC.valenz, commit: "recorded run of packingAnchor01" }}
        note="the engine's area at each of the ten measured points; the measured values are read from the case file" />
      <Table withTableBorder withColumnBorders fz="xs">
        <Table.Thead><Table.Tr><Table.Th>L (m/h)</Table.Th><Table.Th>u_G (m/s)</Table.Th><Table.Th>measured a_e (m²/m³)</Table.Th><Table.Th>Rocha-Bravo-Fair</Table.Th><Table.Th>deviation %</Table.Th><Table.Th>Tsai</Table.Th><Table.Th>deviation %</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((r, i) => (
            <Table.Tr key={i}><Table.Td>{r.L}</Table.Td><Table.Td>{r.uG}</Table.Td><Table.Td>{r.meas}</Table.Td>
              <Table.Td>{sig(r.rbf)}</Table.Td><Table.Td>{dev(r.rbf, r.meas)}</Table.Td><Table.Td>{sig(r.tsai)}</Table.Td><Table.Td>{dev(r.tsai, r.meas)}</Table.Td></Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

const lowLoad = (
  <Text size="xs" mt="xs" data-lowload="">
    At the smallest liquid load of the first laboratory the fitted film law's k_L a is {sig(lowestLoadDev("valenz_TsaiWang"))} % from the
    measured fit (engine, recorded run of packingAnchor01).
  </Text>
);

const windowsList = (
  <Stack gap={2} mt="xs" data-windows="">
    {WINDOWS.map((w) => (
      <Text key={w.text} size="xs" data-window={w.label}>{w.law}: {w.text} (Theory Guide)</Text>
    ))}
  </Stack>
);

function Problems(): JSX.Element {
  const sol = packingProblemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]} assumed={<>the numbers of each statement; no property is looked up</>}
        arithmetic="the arithmetic of the sections above, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {PACKING_PROBLEMS.map((p) => (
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
export function packingBlocks(): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const extras: Record<number, React.ReactNode> = {
    2: sentence("packedAbsorber92", "The engine's own sentence, for a packing record without the constants of the model (packedAbsorber92; the run stops, no number is produced):"),
    4: <ValenzPoints />, 5: lowLoad,
    7: sentence("packedAbsorber93", "The engine's own sentence, for a bed whose gas floods it (packedAbsorber93; the run stops, no number is produced):"),
    9: windowsList,
  };
  const steps: LessonBlock[] = PACKING_STEPS.map((s) => ({
    id: `step${s.n}`, title: s.title,
    pieces: [{ kind: "step", n: s.n } as Piece, ...(s.n === 7 ? [bench(<LoadingAndFloodFigure mark={<OriginMark of="reference" note="Wang (2015), Appendix C, Table C.1: the measured points of the second laboratory, read from the file of packingHydraulics01, with the flood criterion that case declares" />} />)] : []), bench(<NumberCard n={s.n} extra={extras[s.n]} />)],
  }));
  return [...steps, { id: "problems", title: "Open problems with worked solutions", pieces: [bench(<Problems />)] }];
}

export function PackingCorrelationsTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "Packings: what the correlations say against what was measured",
    question: PACKING_OPENING,
    steps: PACKING_STEPS,
    quiz: PACKING_QUIZ,
    limits: PACKING_LIMITS,
    blocks: packingBlocks(),
  };
  return <LessonDocument tool="packing-correlations" doc={doc} />;
}

export default PackingCorrelationsTool;
