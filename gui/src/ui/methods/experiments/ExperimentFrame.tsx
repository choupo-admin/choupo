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
  ExperimentFrame -- the pieces every experiment of the page
  `thermo-experiments` shares (docs/design/c679-thermo-virtual-labs.md
  sections 3 and 4): the apparatus frame, the predict field and the strip of
  balance lines.  An experiment is these three around its own figure and its
  own controls.

  THE PREDICT FIELD holds ONE number and prints a difference.  It is never
  locked, never graded: "Show the engine's value" reveals whether or not a
  number was typed; when one was, the page prints both numbers and their
  difference, and nothing else (no score, no colour, no feedback text, no
  storage).  The typed number changes no computed value on the page.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Button, Group, NumberInput, Stack, Table, Text } from "@mantine/core";

import { OriginMark } from "../origin.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

/** The apparatus: a figure with its caption, under one origin mark of the page. */
export function ApparatusFrame({ id, caption, children }: {
  id: string; caption: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py={8} style={CARD} data-card={`apparatus-${id}`} data-figure-bench="">
      <Box style={SCROLL}>{children}</Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">{caption}</Text>
      <OriginMark of="page" note={"the schematic is drawn by the page from the numbers of the run beside it"
        + (id === "piston" ? "; the path between the end states is dashed because it is not a sequence of equilibrium states" : "")} />
    </Box>
  );
}

/** What the predict field prints once the reader asks: the two numbers and the difference. */
export function predictionLine(typed: number | null, actual: number | null, unit: string, digits = 4): string | null {
  if (actual === null || !Number.isFinite(actual)) return null;
  const p = (x: number): string => String(Number(x.toPrecision(digits)));
  if (typed === null || !Number.isFinite(typed)) return `Engine: ${p(actual)} ${unit}.`;
  return `Prediction ${p(typed)} ${unit}; the engine gives ${p(actual)} ${unit}; the difference is ${p(actual - typed)} ${unit}.`;
}

/** One question, one number field, one button.  `actual` is what the page reveals. */
export function PredictField({ id, question, unit, actual, digits = 4 }: {
  id: string; question: string; unit: string; actual: number | null; digits?: number;
}): JSX.Element {
  const [typed, setTyped] = useState<number | string>("");
  const [shown, setShown] = useState(false);
  const n = typeof typed === "number" ? typed : null;
  const line = shown ? predictionLine(n, actual, unit, digits) : null;
  return (
    <Stack gap={4} data-predict={id}>
      <Text size="sm" data-predict-question="">{question}</Text>
      <Group gap="xs" align="flex-end" wrap="wrap">
        <NumberInput size="xs" w={140} value={typed} onChange={setTyped} decimalScale={2} hideControls
          rightSection={<Text size="xs" c="dimmed" pr={4}>{unit}</Text>} rightSectionWidth={36}
          aria-label={`Prediction, ${unit}`} data-predict-input="" />
        <Button size="xs" variant="default" onClick={() => setShown(true)} data-predict-show="">
          Show the engine's value
        </Button>
      </Group>
      {line !== null && <Text size="sm" data-predict-result="">{line}</Text>}
    </Stack>
  );
}

/** One line of the balance, with its terms; a struck term is the one the apparatus makes zero. */
export interface BalanceLine {
  id: string;
  /** the general balance, as text */
  general: string;
  /** the terms that vanish for this apparatus, with the reason */
  struck: readonly { term: string; why: string }[];
  /** the surviving line, evaluated with the numbers just read */
  surviving: string;
  origin: "engine" | "page";
}

/** The balances of the trunk written for the apparatus: the general line, the terms struck out
 *  and the surviving line evaluated. */
export function BalanceStrip({ lines }: { lines: readonly BalanceLine[] }): JSX.Element {
  return (
    <Box style={SCROLL} data-balance-strip="">
      <Table withTableBorder withColumnBorders fz="xs">
        <Table.Thead><Table.Tr>
          <Table.Th>balance</Table.Th><Table.Th>terms that vanish</Table.Th><Table.Th>the line that remains, with the numbers read</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {lines.map((l) => (
            <Table.Tr key={l.id} data-balance-line={l.id}>
              <Table.Td>{l.general}</Table.Td>
              <Table.Td>
                {l.struck.map((s) => (
                  <div key={s.term}><s style={{ textDecorationThickness: "1.5px" }}>{s.term}</s>: {s.why}</div>
                ))}
              </Table.Td>
              <Table.Td data-origin-of={l.origin}>{l.surviving}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}
