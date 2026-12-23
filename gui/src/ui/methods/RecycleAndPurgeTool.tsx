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
  RecycleAndPurgeTool -- the EduTool `recycle-and-purge`, the first chapter of
  the node "Recycle, purge and bypass" (BACKLOG C747; the measurement of the
  empty sub-nodes is docs/reviews/2026-12-20-c747-empty-subnodes.md).

  A handbook chapter of five sections.  Three figures (C1030) and three tables: the two boundaries of
  an esterification loop, its conversion per pass and overall, and the argon
  and the mole count of an ammonia synthesis loop with a purge.  Every engine
  number is a golden row of a shipped case (recycleAndPurgeFacts); the feed
  compositions are inputs read from the cases' stream files; every ratio, sum
  and difference is the page's and is marked so.  The page runs nothing.
\*---------------------------------------------------------------------------*/

import { Box, Group, Stack, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { BoundariesFigure, ConversionFigure, PurgeFigure } from "./RecycleAndPurgeFigures.js";
import { CASE_PURGE_FRACTION, LOOP_CASE, PURGE_CASE, loopFacts, purgeFacts, purgeRuns, type LoopFacts, type PurgeFacts } from "./recycleAndPurgeFacts.js";
import { RECYCLE_LIMITS, RECYCLE_OPENING, RECYCLE_QUIZ, RECYCLE_STEPS } from "./recycleAndPurgeLesson.js";

/** The Theory Guide section the chapter opens: why a finite conversion per pass is the reason for a recycle. */
export const RECYCLE_THEORY_LABEL = "sec:conv-recycle";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "\u2014";
export const g4 = sig(4), g6 = sig(6);
/** A residual of a balance: shown with two figures, so that a zero to rounding reads as one. */
export const g2 = sig(2);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const GOLDEN = (c: string): EngineRun => ({ mode: "recorded", case: c, commit: "stored results" });

function Row({ what, value, unit, by, k }: { what: string; value: string; unit: string; by: "engine" | "page" | "assumption"; k: string }): JSX.Element {
  return (
    <Table.Tr data-number-of={by} data-row={k}>
      <Table.Td>{what}</Table.Td><Table.Td style={{ textAlign: "right" }} data-value="">{value}</Table.Td>
      <Table.Td>{unit}</Table.Td><Table.Td>{by}</Table.Td>
    </Table.Tr>
  );
}

function Frame({ id, title, run, arithmetic, assumed, children }: {
  id: string; title: string; run: string; arithmetic: string; assumed?: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      <OriginMark of="engine" run={GOLDEN(run)} note="the values marked engine are stored results of the case" />
      <OriginMark of="page" arithmetic={arithmetic} note="every flow per hour, ratio, sum and difference marked page is the page's arithmetic on the stored results" />
      {assumed && <OriginMark of="assumption" note={assumed} />}
      <Box style={{ overflowX: "auto", maxWidth: "100%" }}>
        <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{children}</Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function BoundariesCard({ f }: { f: LoopFacts }): JSX.Element {
  return (
    <Frame id="boundaries" title="Example 1. The two boundaries of an esterification loop (stored results)" run={LOOP_CASE}
      arithmetic="each stored stream flow in kmol/s times 3600; the recycle over the fresh feed and over the split stream; fresh plus recycle less mixed; fresh less the two products">
      <Row k="fresh" what="fresh feed" value={g6(f.fresh)} unit="kmol/h" by="page" />
      <Row k="recycle" what="recycle stream" value={g6(f.recycle)} unit="kmol/h" by="page" />
      <Row k="mixed" what="mixer outlet" value={g6(f.mixed)} unit="kmol/h" by="page" />
      <Row k="reactorIn" what="reactor feed, as the reactor reports it" value={g6(f.reactorIn)} unit="kmol/h" by="engine" />
      <Row k="mixerResidual" what="inner boundary: fresh plus recycle less mixer outlet" value={g2(f.mixerResidual)} unit="kmol/h" by="page" />
      <Row k="liqProd" what="liquid product" value={g6(f.liqProd)} unit="kmol/h" by="page" />
      <Row k="vapProd" what="vapour product" value={g6(f.vapProd)} unit="kmol/h" by="page" />
      <Row k="boundaryResidual" what="outer boundary: fresh feed less the two products" value={g2(f.boundaryResidual)} unit="kmol/h" by="page" />
      <Row k="recycleRatio" what="recycle ratio, recycle over fresh feed" value={g4(f.recycleRatio)} unit="-" by="page" />
      <Row k="splitFraction" what="share of the flash liquid sent back" value={g4(f.splitFraction)} unit="-" by="page" />
    </Frame>
  );
}

function ConversionCard({ f }: { f: LoopFacts }): JSX.Element {
  return (
    <Frame id="conversion" title="Example 2. Conversion per pass and overall, same loop (stored results)" run={LOOP_CASE}
      arithmetic="the extent in kmol/h; the extent over the conversion per pass (ethanol into the reactor); that less the fresh ethanol (ethanol recycled); the extent over the fresh ethanol (overall conversion)"
      assumed="the ethanol of the fresh feed is the case's specification, read from its stream file 0/freshFeed">
      <Row k="xPass" what="conversion of the limiting reactant per pass" value={g4(f.xPass)} unit="-" by="engine" />
      <Row k="xi" what="extent of reaction" value={g6(f.xi)} unit="mol/s" by="engine" />
      <Row k="xiKmolH" what="extent of reaction" value={g4(f.xiKmolH)} unit="kmol/h" by="page" />
      <Row k="ethanolFresh" what="ethanol in the fresh feed" value={g4(f.ethanolFresh)} unit="kmol/h" by="assumption" />
      <Row k="ethanolReactorIn" what="ethanol into the reactor, extent over conversion per pass" value={g4(f.ethanolReactorIn)} unit="kmol/h" by="page" />
      <Row k="ethanolRecycled" what="ethanol brought back by the recycle" value={g4(f.ethanolRecycled)} unit="kmol/h" by="page" />
      <Row k="xOverall" what="overall conversion, extent over fresh ethanol" value={g4(f.xOverall)} unit="-" by="page" />
    </Frame>
  );
}

function ArgonCard({ p }: { p: PurgeFacts }): JSX.Element {
  return (
    <Frame id="argon" title="Example 3. Argon in an ammonia synthesis loop with a purge (stored results)" run={PURGE_CASE}
      arithmetic="each stored stream flow times 3600; the purge over the split gas; the recycle over the make-up; the argon fraction of the make-up; the converter's argon fraction over it; the argon of the make-up over the purge flow"
      assumed="the argon and the total of the make-up are the case's specification, read from its stream file 0/makeup">
      <Row k="makeup" what="make-up" value={g6(p.makeup)} unit="kmol/h" by="page" />
      <Row k="recycle" what="recycle" value={g6(p.recycle)} unit="kmol/h" by="page" />
      <Row k="recycleRatio" what="recycle ratio, recycle over make-up" value={g4(p.recycleRatio)} unit="-" by="page" />
      <Row k="purge" what="purge" value={g4(p.purge)} unit="kmol/h" by="page" />
      <Row k="purgeFraction" what="purge fraction, purge over the gas that is split" value={g4(p.purgeFraction)} unit="-" by="page" />
      <Row k="argonMakeup" what="argon in the make-up" value={g4(p.argonMakeup)} unit="kmol/h" by="assumption" />
      <Row k="yArMakeup" what="argon fraction of the make-up" value={g4(p.yArMakeup)} unit="mol/mol" by="page" />
      <Row k="yAr" what="argon fraction the converter reports" value={g4(p.yAr)} unit="mol/mol" by="engine" />
      <Row k="argonFactor" what="converter argon fraction over that of the make-up" value={g4(p.argonFactor)} unit="-" by="page" />
      <Row k="yArPurgeBound" what="bound: argon of the make-up over the purge flow" value={g4(p.yArPurgeBound)} unit="mol/mol" by="page" />
    </Frame>
  );
}

function MolesCard({ p }: { p: PurgeFacts }): JSX.Element {
  return (
    <Frame id="moles" title="Example 4. The mole count of the same loop (stored results)" run={PURGE_CASE}
      arithmetic="the three exit flows summed; the make-up less that sum; the converter's molar flow in less out, in kmol/h">
      <Row k="makeup" what="make-up" value={g6(p.makeup)} unit="kmol/h" by="page" />
      <Row k="product" what="ammonia product" value={g6(p.product)} unit="kmol/h" by="page" />
      <Row k="purge" what="purge" value={g4(p.purge)} unit="kmol/h" by="page" />
      <Row k="letdownGas" what="let-down gas" value={g4(p.letdownGas)} unit="kmol/h" by="page" />
      <Row k="exits" what="the three exits together" value={g6(p.exits)} unit="kmol/h" by="page" />
      <Row k="molesLostBoundary" what="make-up less exits" value={g6(p.molesLostBoundary)} unit="kmol/h" by="page" />
      <Row k="nIn" what="molar flow into the converter" value={g6(p.nIn)} unit="mol/s" by="engine" />
      <Row k="nOut" what="molar flow out of the converter" value={g6(p.nOut)} unit="mol/s" by="engine" />
      <Row k="molesLostConverter" what="converter: in less out" value={g6(p.molesLostConverter)} unit="kmol/h" by="page" />
      <Row k="yNH3" what="ammonia fraction the converter reports" value={g4(p.yNH3)} unit="mol/mol" by="engine" />
    </Frame>
  );
}

export function recycleBlocks(parts: { boundaries: React.ReactNode; conversion: React.ReactNode; argon: React.ReactNode; moles: React.ReactNode }): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: RECYCLE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("boundaries", 1, bench(parts.boundaries)),
    section("conversion", 2, bench(parts.conversion)),
    section("purge", 3, bench(parts.argon)),
    section("moles", 4, bench(parts.moles)),
    section("bypass", 5),
  ];
}

export function RecycleAndPurgeTool(): JSX.Element {
  const f = loopFacts(), p = purgeFacts();
  const doc: LessonDoc = {
    form: "handbook",
    title: "Recycle and purge",
    question: RECYCLE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          The esterification loop converts {g4(f.xPass)} of its ethanol per pass and {g4(f.xOverall)} of the ethanol it is fed.
        </Text>
        <OriginMark of="engine" run={GOLDEN(LOOP_CASE)} note="the conversion per pass is a stored result of the case" />
        <OriginMark of="page" arithmetic="the stored extent of reaction, in kmol/h, over the ethanol of the fresh feed" />
      </Group>
    ),
    steps: RECYCLE_STEPS,
    quiz: RECYCLE_QUIZ,
    limits: RECYCLE_LIMITS,
    blocks: recycleBlocks({
      boundaries: <Stack gap="sm"><BoundariesFigure f={f} /><BoundariesCard f={f} /></Stack>,
      conversion: <Stack gap="sm"><ConversionFigure f={f} /><ConversionCard f={f} /></Stack>,
      argon: (
        <Stack gap="sm">
          <PurgeFigure runs={purgeRuns()} own={CASE_PURGE_FRACTION} />
          <OriginMark of="engine" run={GOLDEN(PURGE_CASE)} note="the flows of the three loops are recorded runs of the case, two of them with another splitter fraction" />
          <OriginMark of="page" arithmetic="the argon fraction of the recycled gas, and the argon and the hydrogen of the purge over those of the make-up" />
          <ArgonCard p={p} />
        </Stack>
      ),
      moles: <MolesCard p={p} />,
    }),
  };
  return <LessonDocument tool="recycle-and-purge" doc={doc} />;
}

export default RecycleAndPurgeTool;
