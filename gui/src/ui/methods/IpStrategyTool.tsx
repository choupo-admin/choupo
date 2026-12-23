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
  IpStrategyTool -- "Intellectual property as competitive strategy"
  (commission C140; a handbook chapter since C535).

  NO ENGINE RUN: the simulator evaluates no relation of this subject.  The
  calculations are the chapter's own calendar and unit arithmetic (the periods
  of the filing clock, each cited; the period of exclusion; the salt passage
  and unit conversions of the membrane patents), each marked as the chapter's.
  The prose, the tables and the sources are in ipStrategyLesson.ts,
  React-free and held by tests/ipStrategy.test.ts.

  NOT LEGAL ADVICE, said in the opening and again in the limits.
\*---------------------------------------------------------------------------*/

import { useState } from "react";

import {
  Alert, Anchor, Badge, Box, Group, Stack, Table, Text, TextInput, Title,
} from "@mantine/core";

import { ClaimsFigure, ClockFigure } from "./IpStrategyFigures.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  ASSUMED_LIFE_MONTHS, ASSUMED_PENDENCY_MONTHS, CONTRAST, DEADLINES,
  DECISION_QUESTIONS, EXERCISE, EXERCISE_COMPANY, IP_CHOICES, IP_LIMITS,
  IP_NOT_ADVICE, IP_OPENING, IP_QUIZ, IP_SOURCES, IP_STEPS, IP_TITLE,
  LMD_PER_GFD, MEMBRANE_RECORDS, TERM_MONTHS, addMonths, exclusionMonths,
  impliedRejectionPercent, permeatePpm, saltPassagePercent, type IpChoice,
} from "./ipStrategyLesson.js";
import { OriginMark } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";

/** The first-filing date the calculator starts from: a fixed, fictitious
 *  date, so the chapter renders the same everywhere. */
export const DEFAULT_FIRST_FILING = "2026-01-15";

const CHOICE_WORD: Record<IpChoice, string> = {
  patent: "Patent", secret: "Keep secret", publish: "Publish",
};

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>
        {children}
      </Table>
    </Box>
  );
}

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: {
  n: number; title: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" data-example={n}
      style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const years = (months: number): string =>
  months % 12 === 0 ? `${months / 12} years` : `${months} months`;

const f1 = (x: number): string => x.toFixed(1);

// ---- the figure: the filing clock applied to a date ----------------------------

function DeadlineCalculator({ first, setFirst }: {
  first: string; setFirst: (v: string) => void;
}): JSX.Element {
  const rows = DEADLINES.map((d) => ({ ...d, date: addMonths(first, d.months) }));
  const readable = rows.every((r) => r.date !== null);
  return (
    <Box data-figure="filing-clock">
      <Title order={5}>Filing clock for a first filing</Title>
      <OriginMark of={["page", "reference", "assumption"]}
        note="the date entered plus the cited periods, added in this chapter" />
      <Group mt={6} align="flex-end">
        <TextInput label="Date of the first filing (YYYY-MM-DD)" size="xs"
          value={first} onChange={(e) => setFirst(e.currentTarget.value)}
          style={{ maxWidth: 260 }} />
      </Group>
      {!readable && (
        <Text size="xs" c="red" mt={4}>
          Accepted format: YYYY-MM-DD, for example {DEFAULT_FIRST_FILING}.
        </Text>
      )}
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>event</Table.Th>
            <Table.Th>period</Table.Th>
            <Table.Th>date</Table.Th>
            <Table.Th>source</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((r) => (
            <Table.Tr key={r.id}>
              <Table.Td>{r.label}</Table.Td>
              <Table.Td>
                {r.months % 12 === 0 && r.months >= 24
                  ? `${r.months / 12} years` : `${r.months} months`}
                {r.from === "filing" ? " from that filing" : " from the first filing"}
              </Table.Td>
              <Table.Td>{r.date ?? "—"}</Table.Td>
              <Table.Td>{r.cite}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed" mt={4}>
        Calendar arithmetic only: holidays, extensions, fee periods and lost
        rights lie outside the calculation, so the table cannot serve to keep
        a real deadline.  A day that does not exist in the later month is clamped to
        that month's last day; this convention is the chapter's.
      </Text>
    </Box>
  );
}

// ---- Example 1: the period of exclusion --------------------------------------

function ExampleExclusion({ first }: { first: string }): JSX.Element {
  const grant = addMonths(first, ASSUMED_PENDENCY_MONTHS);
  const exp = addMonths(first, TERM_MONTHS);
  const end = addMonths(first, ASSUMED_LIFE_MONTHS);
  const m = exclusionMonths(ASSUMED_PENDENCY_MONTHS, ASSUMED_LIFE_MONTHS);
  return (
    <Example n={1} title="Period of exclusion from pendency and commercial life">
      <OriginMark of={["page", "assumption"]}
        note="the chapter's arithmetic; the pendency and the commercial life are assumed, the term is EPC Art. 63(1)" />
      <Text size="sm">
        For a patent applied for on the first-filing date entered above, with a
        pendency of {years(ASSUMED_PENDENCY_MONTHS)} to the mention of grant and
        a commercial life of {years(ASSUMED_LIFE_MONTHS)} from the filing (both
        assumed), the grant falls on {grant ?? "—"}, the term ends on {exp ?? "—"}{" "}
        and the commercial life on {end ?? "—"}.  The term is the later date, so
        the commercial life bounds the exclusion:
      </Text>
      <Text size="sm" data-exclusion-result="">
        Δt<sub>excl</sub> = min({TERM_MONTHS}, {ASSUMED_LIFE_MONTHS}) − {ASSUMED_PENDENCY_MONTHS} = {m} months
        = {years(m)}.
      </Text>
      <Text size="xs" c="dimmed">
        With a commercial life at least as long as the term, the same arithmetic
        gives {TERM_MONTHS} − {ASSUMED_PENDENCY_MONTHS} = {TERM_MONTHS - ASSUMED_PENDENCY_MONTHS} months,
        the term less the pendency.
      </Text>
    </Example>
  );
}

// ---- Example 2: the five criteria on two inventions ---------------------------

function DecisionTable(): JSX.Element {
  return (
    <Example n={2} title="The five criteria applied to a catalyst recipe and a new molecule">
      <OriginMark of="assumption"
        note="two example inventions, answered by the chapter's reasoning on the facts stated" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>question</Table.Th>
            <Table.Th>points to secret if</Table.Th>
            <Table.Th>points to patent if</Table.Th>
            {CONTRAST.map((c) => <Table.Th key={c.id}>{c.name}</Table.Th>)}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {DECISION_QUESTIONS.map((d) => (
            <Table.Tr key={d.id}>
              <Table.Td>{d.q}</Table.Td>
              <Table.Td>{d.secretIf}</Table.Td>
              <Table.Td>{d.patentIf}</Table.Td>
              {CONTRAST.map((c) => <Table.Td key={c.id}>{c.answers[d.id]}</Table.Td>)}
            </Table.Tr>
          ))}
          <Table.Tr>
            <Table.Td colSpan={3}>points to</Table.Td>
            {CONTRAST.map((c) => (
              <Table.Td key={c.id}>{c.lands === "patent" ? "patent" : "secret"}</Table.Td>
            ))}
          </Table.Tr>
        </Table.Tbody>
      </PanTable>
    </Example>
  );
}

// ---- Example 3: three inventions, three routes, one rival -----------------------

function ExampleInventions(): JSX.Element {
  return (
    <Example n={3} title="Three inventions under three routes against a rival reader">
      <OriginMark of="assumption"
        note="a fictitious company; the outcomes are the chapter's reasoning on the facts stated" />
      <Text size="sm">{EXERCISE_COMPANY}  For each invention the table gives the
        rival's move and the result for Fictitia under each of three routes:
        patent, keep secret, publish.  One route is defensible by the criteria
        of the section above; the others are defensible in some cases.</Text>
      <Stack gap="sm">
        {EXERCISE.map((e) => (
          <Box key={e.id} px="sm" py={8} data-exercise-invention={e.id}
            style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 }}>
            <Group gap={6}>
              <Badge size="sm" variant="light">{e.kind}</Badge>
              <Text size="sm" fw={600}>{e.name}</Text>
            </Group>
            <Text size="sm" c="dimmed" mt={4}>{e.facts}</Text>
            <PanTable>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>route</Table.Th>
                  <Table.Th>the rival's move</Table.Th>
                  <Table.Th>result for Fictitia</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {IP_CHOICES.map((c) => (
                  <Table.Tr key={c} data-exercise-outcome={`${e.id}-${c}`}>
                    <Table.Td>{CHOICE_WORD[c]}{c === e.defended ? " (supported)" : ""}</Table.Td>
                    <Table.Td>{e.outcomes[c].rival}</Table.Td>
                    <Table.Td>{e.outcomes[c].result}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </PanTable>
            <Text size="sm" c="dimmed" mt={4}>
              Route supported, {CHOICE_WORD[e.defended].toLowerCase()}: {e.why}
            </Text>
          </Box>
        ))}
      </Stack>
    </Example>
  );
}

// ---- the membrane records and Example 4 ---------------------------------------

/** The case study's numbers, each as its source states it.  No ratio is drawn
 *  between the two membranes: the rows were measured under different conditions. */
function MembraneRecordTable(): JSX.Element {
  return (
    <Box>
      <Title order={5}>The two membranes, as their sources state them</Title>
      <OriginMark of="reference"
        note="each row as the patent or the opinion states it, with its conditions" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>membrane</Table.Th>
            <Table.Th>feed</Table.Th>
            <Table.Th>pressure</Table.Th>
            <Table.Th>water flux</Table.Th>
            <Table.Th>salt</Table.Th>
            <Table.Th>source</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {MEMBRANE_RECORDS.map((r) => (
            <Table.Tr key={r.id} data-membrane-record={r.id}>
              <Table.Td>{r.membrane}</Table.Td>
              <Table.Td>{r.feed}</Table.Td>
              <Table.Td>{r.pressure}</Table.Td>
              <Table.Td>{r.flux}</Table.Td>
              <Table.Td>{r.salt}</Table.Td>
              <Table.Td>{r.source}, {r.where}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed" mt={4}>
        Units as stated: gfd and gal/ft²·day are US gallons per square foot
        per day, and 1 gfd = {LMD_PER_GFD} l/m²·d (982 F.2d at 1552 n. 6).  The rows
        differ in feed, pressure, test cell and date, so the chapter computes
        no ratio between the two membranes.
      </Text>
    </Box>
  );
}

function ExampleSalt(): JSX.Element {
  const rec = Object.fromEntries(MEMBRANE_RECORDS.map((r) => [r.id, r]));
  const rows = [
    { id: "us344-col11", feed: 3.5, rejection: 99.3, label: "US 4,277,344, col. 11 (minimum stated)" },
    { id: "us344-ex1", feed: 3.5, rejection: 99.5, label: "US 4,277,344, Example 1, col. 17" },
  ];
  const implied = impliedRejectionPercent(5.25, 500);
  const flux = 35.4 * LMD_PER_GFD;
  return (
    <Example n={4} title="Salt passage and units from the stated rejections">
      <OriginMark of={["page", "reference"]}
        note="the chapter's arithmetic on figures read in the patents; rejection taken as one minus the ratio of the permeate to the feed concentration" />
      <Text size="sm">
        The patent states that the difference between 99 % and 98 % rejection is
        a halving of the dissolved solids of the permeate (US 4,277,344, col. 9),
        which holds when the rejection is one minus the permeate-to-feed
        concentration ratio: the passage is then 1 % against 2 %.  With that
        definition the passage is {f1(saltPassagePercent(99.3))} % at the minimum
        stated, {f1(saltPassagePercent(99.5))} % in Example 1, and the permeate of a
        feed of 3.5 % by mass holds:
      </Text>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>row</Table.Th>
            <Table.Th>rejection, %</Table.Th>
            <Table.Th>passage, %</Table.Th>
            <Table.Th>permeate, ppm by mass</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((r) => (
            <Table.Tr key={r.id} data-salt-row={r.id}>
              <Table.Td>{r.label}</Table.Td>
              <Table.Td>{r.rejection}</Table.Td>
              <Table.Td>{f1(saltPassagePercent(r.rejection))}</Table.Td>
              <Table.Td>{Math.round(permeatePpm(r.feed, r.rejection))}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        Between the two rows the passage falls from {f1(saltPassagePercent(99.3))} % to{" "}
        {f1(saltPassagePercent(99.5))} %, a fall of{" "}
        {f1((1 - saltPassagePercent(99.5) / saltPassagePercent(99.3)) * 100)} %.  The first
        membrane's patent states a product of about 500 ppm from a feed of{" "}
        {rec["ls-col2"]!.feed.split(" ")[0]} % sodium chloride, an implied
        rejection of {f1(impliedRejectionPercent(5.25, 500))} %, which is the chapter's
        derivation and not a figure the patent states.  The flux of Example 1
        converts as 35.4 gfd × {LMD_PER_GFD} = {Math.round(flux)} l/m²·d, the value the patent
        prints beside it ({rec["us344-ex1"]!.flux}).  The implied rejection of the first
        membrane, {f1(implied)} %, and the stated rejections belong to different
        feeds and pressures, so the chapter does not compare them.
      </Text>
    </Example>
  );
}

// ---- Example 5: the priority year of the European filing -----------------------

function ExamplePriority(): JSX.Element {
  const end = addMonths("1979-02-22", 12);
  return (
    <Example n={5} title="Priority year of the European membrane filing">
      <OriginMark of={["page", "reference"]}
        note="the chapter's arithmetic on dates read in US 4,277,344 and EP 0 015 149" />
      <Text size="sm">
        The US application of 22 February 1979 gives the priority date.  The
        priority year (EPC Art. 87(1)) ends twelve months later, on {end ?? "—"}.
        The European application was filed on 21 February 1980, one day inside
        that year (EP 0 015 149, which states the priority 22.02.1979 US 14164).
      </Text>
    </Example>
  );
}

// ---- sources ------------------------------------------------------------------

function Sources(): JSX.Element {
  return (
    <Box>
      <OriginMark of="reference"
        note="every legal and historical statement in the chapter is checked against one of these" />
      <PanTable>
        <Table.Tbody>
          {IP_SOURCES.map((s) => (
            <Table.Tr key={s.short}>
              <Table.Td style={{ whiteSpace: "nowrap", verticalAlign: "top" }}>
                <b>{s.short}</b>
              </Table.Td>
              <Table.Td>
                <Text size="xs">{s.cite}</Text>
                <Text size="xs" c="dimmed">Read: {s.read}.</Text>
                {s.note && <Text size="xs" c="dimmed">Note: {s.note}.</Text>}
                <Anchor href={s.url} target="_blank" rel="noopener noreferrer"
                  size="xs" style={{ overflowWrap: "anywhere" }}>
                  open the source
                </Anchor>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed" mt={4}>
        Every source was read online on 2026-10-26, and those on the Unified
        Patent Court on 2026-11-09.  Portuguese law is cited in its own
        terms; its quotations are this chapter's translations.
      </Text>
      <Text size="sm" mt={6}>
        Related chapters:{" "}
        <Anchor component="button" type="button"
          onClick={() => setActiveMethodTool("front-end-loading")}>
          Front-End Loading
        </Anchor>{" "}(the stages at which these decisions are taken) and{" "}
        <Anchor component="button" type="button"
          onClick={() => setActiveMethodTool("route-screening")}>
          Screening routes to a product
        </Anchor>{" "}(the paper filters a route must pass, legal among them).
      </Text>
    </Box>
  );
}

export function IpStrategyTool(): JSX.Element {
  const [first, setFirst] = useState(DEFAULT_FIRST_FILING);
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number): string => IP_STEPS.find((s) => s.n === n)!.title;
  const sect = (id: string, n: number, ...more: Piece[]): LessonBlock =>
    ({ id, title: titleOf(n), pieces: [{ kind: "step", n }, ...more] });

  const dated = (months: number): string => addMonths(DEFAULT_FIRST_FILING, months) ?? "—";
  const blocks: LessonBlock[] = [
    //  The figure and its controls stand before the first section's text.
    { id: "filing-dates", title: titleOf(6),
      pieces: [bench(<DeadlineCalculator first={first} setFirst={setFirst} />),
        { kind: "step", n: 6 },
        bench(<ClockFigure first={first} mark={<OriginMark of={["page", "reference", "assumption"]} note="the cited periods laid on one axis; the pendency and the commercial life are the assumptions of Example 1" />} />),
        bench(<ExampleExclusion first={first} />)] },
    sect("information", 1),
    sect("patent", 2),
    sect("trade-secret", 3),
    sect("criteria", 4),
    sect("criteria-applied", 5, bench(<DecisionTable />), bench(<ExampleInventions />)),
    sect("defensive-publication", 7),
    sect("prior-use", 8),
    sect("weapons", 9),
    sect("family", 10),
    sect("counter-moves", 11),
    sect("upc", 12),
    sect("armed-peace", 13),
    sect("employees", 14),
    sect("unlawful", 15),
    sect("insufficiency", 16),
    sect("dependent", 17, bench(<ClaimsFigure mark={<OriginMark of="page" arithmetic="a claim covers a machine that has all its features; the consents are those of the claims that cover it, the maker's own left out" />} />)),
    sect("whittle", 18),
    sect("history", 19),
    sect("ro-first", 20, bench(<MembraneRecordTable />), bench(<ExampleSalt />)),
    sect("ro-title", 21, bench(<ExamplePriority />)),
    sect("ro-remembered", 22),
    { id: "sources", title: "Sources: what was read in each, and where",
      pieces: [bench(<Sources />)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: IP_TITLE,
    question: IP_OPENING,
    openingNumber: (
      <Box data-opening-number="">
        <Group gap={8} wrap="wrap" align="center">
          <Text size="sm">
            A first filing on {DEFAULT_FIRST_FILING} gives a priority year ending {dated(12)},
            publication on {dated(18)}, national phase on {dated(30)} and, for a patent
            filed that day, expiry on {dated(TERM_MONTHS)}.
          </Text>
          <OriginMark of={["page", "reference"]}
            note="the chapter's calendar arithmetic on the periods of the cited articles" />
        </Group>
        <Alert mt="sm" color="yellow" variant="light" title="Not legal advice"
          data-not-legal-advice="">
          {IP_NOT_ADVICE}
        </Alert>
      </Box>
    ),
    steps: IP_STEPS, quiz: IP_QUIZ, limits: IP_LIMITS,
    blocks,
  };
  return <LessonDocument tool="ip-strategy" doc={doc} />;
}
