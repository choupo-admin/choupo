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

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Sections 1 to 6 are page
  arithmetic (minlpMath.ts) on declared teaching inputs; the three controls
  choose a node of a tree, the M of a limit and a step of outer approximation.
  Sections 7 to 9 show recorded runs of the engine and one published column.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, SegmentedControl, Stack, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { CertifiesCard, IntegerFamiliesCard, IntegerSearchCard, MinlpCasesCard, MinlpProblemsCard, MinlpRecallCard, Mt1NumbersCard } from "./MinlpCards.js";
import { BracketFigure, FixedChargeFigure, LatticeFigure, StaircaseFigure, TangentsFigure, TreeFigure } from "./MinlpFigures.js";
import { EndingsFigure, IntegerMapFigure, SuperstructureFigure, VisitedSpaceFigure } from "./minlpEngineFigures.js";
import { REACTORS, RECOVERY, corners, evaporatorDesigns, evaporatorBest, fixedCharge, smallestM } from "./minlpMath.js";
import {
  DEMAND, DEMAND_LOW, EFF_OA, HALL, HALL_BEST, HALL_LIST, HALL_RELAXED, HALL_ROUND, HALL_STANDS, HALL_TREE, MINLP_LIMITS, MINLP_OPENING, MINLP_QUIZ, MINLP_STEPS, MINLP_TITLE,
  M_CHOICES, PROBLEMS_TITLE, g4, limitWords, pair, verdictWords,
} from "./minlpLesson.js";
import { OriginMark } from "./origin.js";
import { Cites } from "./OptimizersRelaxationFigures.js";
import { MINLP_GENERATOR, MINLP_RECORD_COMMIT, MINLP_TABLE as TABLE, halfTray } from "./optimizersMinlpFacts.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;
const NOW = { background: "var(--mantine-color-orange-light)" } as const;

function Card({ id, title, marks, children }: { id: string; title: string; marks: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {marks !== null && <Box>{marks}</Box>}
      <Stack gap={8} mt={6}>{children}</Stack>
    </Box>
  );
}
const hand = (inputs: string, arithmetic: string): JSX.Element => <><OriginMark of="assumption" note={inputs} /><OriginMark of="page" arithmetic={arithmetic} /></>;

function Rows({ id, head, rows, now }: { id: string; head: readonly string[]; rows: readonly (readonly React.ReactNode[])[]; now?: number }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ overflowX: "auto" }}>
      <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={3} data-table={id}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>{rows.map((r, i) => (
          <Table.Tr key={i} data-now={i === now ? "" : undefined} style={i === now ? NOW : undefined}>{r.map((c, j) => <Table.Td key={j}>{c}</Table.Td>)}</Table.Tr>
        ))}</Table.Tbody>
      </Table>
    </Box>
  );
}

function Choice({ label, value, values, onChange }: { label: string; value: number; values: readonly number[]; onChange: (v: number) => void }): JSX.Element {
  return (
    <Box data-control={label}>
      <Text size="sm" fw={600} mb={4}>{label}</Text>
      <SegmentedControl size="xs" value={String(value)} onChange={(v) => onChange(Number(v))} data={values.map(String)} aria-label={label} />
    </Box>
  );
}
const upTo = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);
const HALL_INPUTS = "capacities, prices and bays of the two reactors, the demand and the hall";

// ---- sections 1 to 6 ----------------------------------------------------------------------------------------------------

const why = (q: typeof HALL_ROUND[number]): string => (q.ok ? "meets both limits" : q.bays > REACTORS.bays ? "the hall is too small" : "too little capacity");

function LatticeCard(): JSX.Element {
  return (
    <Card id="lattice" title="Example 1. Four roundings, and the best mix" marks={hand(HALL_INPUTS, "minimum of the relaxed problem at a corner of its region; every whole mix of the hall listed")}>
      <LatticeFigure />
      <Rows id="roundings" head={["large", "small", "capacity, t/day", "bays", "price, M EUR", ""]}
        rows={[...HALL_ROUND, HALL_BEST].map((q) => [q.x1, q.x2, q.capacity, q.bays, q.z, q === HALL_BEST ? "the best of all" : why(q)])} now={HALL_ROUND.length} />
      <Text size="sm">Compare the four squares with the orange dot.  Going from ({HALL_STANDS.x1}, {HALL_STANDS.x2}) to ({HALL_BEST.x1}, {HALL_BEST.x2}) trades one large reactor for one small one.  The capacity falls from {HALL_STANDS.capacity} to exactly {HALL_BEST.capacity} t/day, and the price by {HALL_STANDS.z - HALL_BEST.z} M EUR.
        The fractional answer gave no hint of it.</Text>
    </Card>
  );
}

function KindsCard(): JSX.Element {
  const h = halfTray();
  return (
    <Card id="staircase" title={`Example 2. A column written with ${h.written} stages`}
      marks={<><OriginMark of="page" arithmetic="equations = stages x (2c + 3), with c = 2 components" />
        <OriginMark of="engine" run={{ mode: "recorded", case: `steady/optimisation/${TABLE.halfTray.case}`, commit: MINLP_RECORD_COMMIT }} note={`recorded native run of a copy of ${TABLE.halfTray.case} (${TABLE.halfTray.edit}), by ${MINLP_GENERATOR}`} /></>}>
      <StaircaseFigure written={h.written} />
      <Text size="sm">Follow the dashed line up from {h.written}.  It passes between two columns, the one of {Math.trunc(h.written)} stages and the one of {Math.trunc(h.written) + 1}, and meets neither.  A reflux ratio would meet a sloping line instead, and a small move would give a small change.  Here only a move of one whole stage gives another column to solve.</Text>
      <Cites ids={["stageCountRead", "enumeration"]} />
    </Card>
  );
}

function BracketCard(): JSX.Element {
  return (
    <Card id="bracket" title="Example 3. A floor and a ceiling for the reactors" marks={hand(HALL_INPUTS, "floor from the relaxed problem, ceiling from the rounding that meets both limits")}>
      <BracketFigure />
      <Text size="sm">Before any search, compare what is left with what there was.  Of the {HALL_LIST.feasible.length} mixes that meet both limits, only one at {HALL_BEST.z} M EUR could still beat the one in hand.  The next section looks for it.</Text>
    </Card>
  );
}

function TreeCard(): JSX.Element {
  const nodes = HALL_TREE.nodes, [n, setN] = useState(1), q = nodes[n - 1]!, L = HALL_LIST.feasible;
  const parent = q.parent === null ? null : nodes[q.parent - 1]!;
  const says = q.verdict === "branch" ? `The answer is ${pair(q.answer!.x)}, at ${g4(q.answer!.z)}.  The number of ${q.split!.v === 1 ? "large" : "small"} reactors is fractional, so the node is split between ${q.split!.at} and ${q.split!.at + 1}.`
    : q.verdict === "empty" ? "The capacity line and the hall line leave no point here.  The node is closed."
      : q.verdict === "whole" ? `The answer is ${pair(q.answer!.x)}, at ${g4(q.answer!.z)}, and it is whole.  It becomes the best design in hand, and the node is closed.`
        : `${corners(HALL, q.bounds).length === 1 ? "One point is left, " : "The answer is "}${pair(q.answer!.x)}, at ${g4(q.answer!.z)}.  A design at ${HALL_BEST.z} is already in hand, so the node is closed.  No node is open, and the search ends.`;
  return (
    <Card id="tree" title="Example 4. The whole tree of the reactors" marks={hand(HALL_INPUTS, "one relaxed problem per node; lowest floor first; split on the fraction nearest one half")}>
      <Choice label="Node" value={n} values={upTo(nodes.length)} onChange={setN} />
      <Text size="sm" data-node-says={n}><b>Node {n}</b>, {limitWords(q)}{parent !== null && parent.added.length > 0 ? `, and still ${limitWords(parent)}` : ""}.  {says}</Text>
      <TreeFigure step={n} />
      <Rows id="nodes" head={["node", "limit added", "relaxed answer", "floor, M EUR", "what happens"]} now={n - 1}
        rows={nodes.slice(0, n).map((k) => [k.n, k.parent === null ? "none" : limitWords(k), k.answer === null ? "none" : pair(k.answer.x), k.answer === null ? "none" : g4(k.answer.z), verdictWords(k, HALL_BEST.z)])} />
      <Text size="sm" data-both-ways="">Checked both ways.  By the list: {HALL_LIST.points.length} mixes, {L.length} meet both limits, the least price is {L[0]!.z} at ({L[0]!.x1}, {L[0]!.x2}), and the next is {L[1]!.z}, at ({L[1]!.x1}, {L[1]!.x2}) and ({L[2]!.x1}, {L[2]!.x2}).
        By the tree: {HALL_TREE.best!.z} at {pair(HALL_TREE.best!.x)}, after {nodes.length} relaxed problems.</Text>
    </Card>
  );
}

function FixedChargeCard(): JSX.Element {
  const [M, setM] = useState<number>(RECOVERY.capacity);
  return (
    <Card id="fixed-charge" title="Example 5. How much of the fixed charge does the relaxed problem pay?"
      marks={hand("prices, fixed charge and capacity of the recovery unit, and the demand", "relaxed cost = (2 + 60/M) x flow; true cost = 60 + 2 x flow")}>
      <Choice label="M, kmol/h" value={M} values={M_CHOICES} onChange={setM} />
      <FixedChargeFigure M={M} />
      <Rows id="big-m" now={M_CHOICES.findIndex((v) => v === M)}
        head={["M", "relaxed cost per kmol recovered, EUR", `y at ${DEMAND} kmol/h`, `floor at ${DEMAND} kmol/h, EUR/h`, `true least cost, EUR/h`]}
        rows={M_CHOICES.map((m) => { const q = fixedCharge(DEMAND, m); return [m, g4(q.perUnit), g4(q.relaxedY), g4(q.relaxed), q.best]; })} />
      <Text size="sm">Set M to {M_CHOICES[M_CHOICES.length - 1]}, then come down.  The orange line turns upward around the origin and meets the black one sooner.  At {smallestM(DEMAND)} it meets it exactly at the demand.  The same holds at {DEMAND_LOW} kmol/h, where fresh solvent is cheaper:
        with M = {smallestM(DEMAND_LOW)} the relaxed cost is {g4(fixedCharge(DEMAND_LOW, smallestM(DEMAND_LOW)).relaxed)} EUR/h, the true least cost, and with M = {RECOVERY.capacity} it is {g4(fixedCharge(DEMAND_LOW, RECOVERY.capacity).relaxed)}.</Text>
    </Card>
  );
}

function EvaporatorCard(): JSX.Element {
  const [k, setK] = useState(1), best = evaporatorBest(), s = EFF_OA[k - 1]!, last = k === EFF_OA.length;
  return (
    <Card id="evaporator" title="Example 6. Outer approximation, one tangent at a time"
      marks={hand("water, prices and the rule of 0.8 t of water per tonne of steam and effect", "cost = 18 N + 20 S; tangent S = 25/Nk - 12.5 N/Nk²; the linear problem solved by trying its eight values")}>
      <Choice label="Step" value={k} values={upTo(EFF_OA.length)} onChange={setK} />
      <TangentsFigure step={k} />
      <Rows id="oa" now={k - 1} head={["step", "design tried", "its cost, EUR/h", "best so far", "answer of the linear problem", "floor, EUR/h"]}
        rows={EFF_OA.slice(0, k).map((q) => [q.k, `${q.design.N} effects, ${g4(q.design.S)} t/h`, g4(q.design.z), g4(q.best), `${q.master.N} effects, ${g4(q.master.S)} t/h`, g4(q.bound)])} />
      <Text size="sm">{last ? `The floor has reached the best cost in hand, ${g4(s.best)} EUR/h, so no design can be cheaper.  Three designs were evaluated.`
        : `The linear problem names ${s.master.N} effects as the next design to try.  Its real cost is not ${g4(s.bound)} but ${g4(evaporatorDesigns().find((d) => d.N === s.master.N)!.z)} EUR/h, and its tangent comes in the next step.`}</Text>
      <Rows id="effects" head={["effects", ...evaporatorDesigns().map((d) => String(d.N))]} now={-1}
        rows={[["cost, EUR/h", ...evaporatorDesigns().map((d) => (d.N === best.N ? <b key={d.N}>{g4(d.z)}</b> : g4(d.z)))]]} />
    </Card>
  );
}

// ---- the page -----------------------------------------------------------------------------------------------------------------

const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
  ({ id, title: MINLP_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

export function MinlpTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: MINLP_TITLE,
    question: MINLP_OPENING,
    openingNumber: (
      <Text size="sm" component="div" data-opening-number="">
        The first problem in three numbers: {g4(HALL_RELAXED.z)} M EUR with fractions of a reactor, {HALL_STANDS.z} for the only rounding that stands, {HALL_BEST.z} for the best whole mix. {hand(HALL_INPUTS, "relaxed problem, its four roundings, and the list of every mix")}
      </Text>
    ),
    steps: MINLP_STEPS, quiz: MINLP_QUIZ, limits: MINLP_LIMITS, predictions: [],
    blocks: [
      section("reactors", 1, bench(<LatticeCard />)),
      section("kinds", 2, bench(<KindsCard />), bench(<MinlpCasesCard />)),
      section("bound", 3, bench(<BracketCard />)),
      section("tree", 4, bench(<TreeCard />)),
      section("yes-or-no", 5, bench(<FixedChargeCard />)),
      section("evaporator", 6, bench(<EvaporatorCard />)),
      section("search", 7, bench(<Card id="map" title="Example 7. Every design of the box, and what the walk saw of it" marks={null}><IntegerMapFigure /></Card>), bench(<IntegerSearchCard />)),
      section("mt1", 8,
        bench(<Card id="superstructure" title="Example 8. How a number of stages becomes continuous" marks={null}><SuperstructureFigure /></Card>),
        bench(<Card id="visited" title="Example 9. How much of the space was visited" marks={null}><VisitedSpaceFigure /></Card>),
        bench(<><Mt1NumbersCard /><OriginMark of="reference" note="the column of the paper: Viswanathan and Grossmann (1993), Tables XV and XVI" /></>)),
      section("certifies", 9,
        bench(<Card id="endings" title="Example 10. Which part of the box does the last sentence speak for?" marks={null}><EndingsFigure /></Card>),
        bench(<CertifiesCard />), bench(<IntegerFamiliesCard />)),
      { id: "problems", title: PROBLEMS_TITLE, pieces: [bench(<MinlpRecallCard />), bench(<MinlpProblemsCard />)] },
    ],
  };
  return <LessonDocument tool="minlp" doc={doc} />;
}

export default MinlpTool;
