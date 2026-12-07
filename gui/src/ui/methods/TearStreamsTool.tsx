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
  TearStreamsTool -- the chapter "Tear streams: where to cut a recycle"
  (C535, handbook form).

  THE FIGURE.  A flowsheet drawn as its units IN DECLARED ORDER, every stream
  an arc: forward above the row, backward below it.  The order is changed with
  the arrows; a click on a stream adds it to, or removes it from, the
  `tearStreams` list, and the verdict is the engine's own contract transcribed
  in tearMath (`judgeDeclaration`).  The graphs are teaching graphs of
  tearMath (origin mark "page").

  THE ENGINE.  Three runs of the bundled case process03_recycle: the tear
  declared with the default Newton solver, the same under Wegstein, and the
  declaration withdrawn.  Every line quoted in Examples 5 and 8 is lifted from
  the run's own log.

  ACCESSIBILITY.  A backward arc is dashed AND labelled AND drawn below the
  row; a forward arc is solid and above it.  The verdict for each edge is a
  word in the table, never a colour.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  ActionIcon, Alert, Badge, Box, Button, Group, Loader, SegmentedControl,
  Stack, Table, Text, Title,
} from "@mantine/core";

import {
  TEAR_LIMITS, TEAR_OPENING, TEAR_QUIZ, TEAR_STEPS,
} from "./tearLesson.js";
import {
  LessonDocument, type LessonBlock, type LessonDoc, type Piece,
} from "./lessonDocument.js";
import { useNarrowViewport } from "./methodsChrome.js";
import { PanelNote } from "./knobPanel.js";
import { useMethodRun } from "../../case/methodRun.js";
import {
  LOOP_J1, LOOP_J2, TEACH_GRAPHS, TEAR_DECLARED, TEAR_WITNESS,
  WEGSTEIN_OVERRIDES, bestOrder, cycleString, cyclesOf, eig2, isInternal,
  judgeDeclaration, judgePlan, mul2, newtonTearVariables, planAnnouncements,
  planFindings, recycleIterations, validOrder, withdrawTearOverrides,
  type StreamMark, type TeachGraph,
} from "./tearMath.js";
import { OriginMark } from "./origin.js";

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const FORWARD = "#90a4ae";
const TEAR = "#ffb74d";
const MISTAKE = "#ef9a9a";

const BOX_W = 104, BOX_H = 34, GAP = 34;
const TOP = 92, BOT = 96;

/** The flowsheet as the solver reads it: a LIST, with every stream drawn as
 *  an arc over or under it — and every stream CLICKABLE, because writing the
 *  `tearStreams ( ... );` list is the act this page is about.
 *
 *  The colour comes from `marks`, which the caller gets from
 *  `judgeDeclaration`: the engine's verdict on the reader's OWN declaration,
 *  not from whether the edge happens to point backwards.  The two differ
 *  exactly where the lesson is — a backward edge nobody declared is a
 *  MISSING TEAR, and a forward edge somebody did declare is a FORWARD TEAR,
 *  and the drawing has to be able to say both. */
function OrderDiagram({ g, order, marks, onToggle }: {
  g: TeachGraph; order: readonly number[];
  marks: { [stream: string]: StreamMark };
  onToggle: (stream: string) => void;
}): JSX.Element {
  const pos = new Map<number, number>();
  order.forEach((u, i) => pos.set(u, i));
  const n = order.length;
  //  260 and not 120: a boundary stub's label is drawn OUTWARD into this
  //  margin, and it now carries a verdict word beside the stream name
  //  ("freshFeed  (INLET TEAR)"), which does not fit in 60 px a side.
  const w = n * BOX_W + (n - 1) * GAP + 260;
  const h = TOP + BOX_H + BOT;
  const cx = (u: number) => 130 + (pos.get(u) ?? 0) * (BOX_W + GAP) + BOX_W / 2;
  const yTop = TOP;

  //  A mark decides the ink; the arc's DIRECTION is still geometry.
  const inkOf = (name: string): string => {
    const m = marks[name] ?? "forward";
    return m === "tear" ? TEAR : m === "forward" ? FORWARD : MISTAKE;
  };
  const faultOf = (name: string): string => {
    const m = marks[name] ?? "forward";
    return m === "tear" || m === "forward" ? "" : m;
  };

  /*  A DRAWING READ AT SIZE, IN A BOX THAT PANS (2026-10-10).  The row is
   *  778 to 1054 user units wide (four to six units), and scaled to a
   *  390 px phone its 8.5-unit labels would be 3 px and its 18-unit touch
   *  paths 6 px -- unreadable and untouchable.  So the drawing keeps a floor
   *  width and the box around it scrolls sideways; on the desk the floor is
   *  below the column and nothing scrolls.  `data-pan-x` DECLARES that
   *  intent to bin/checkGui, which otherwise reports a control past the
   *  screen's right edge as a layout wider than the screen (and checks that
   *  the marked box itself fits the screen -- occlusion.mjs).  */
  const narrow = useNarrowViewport();
  let laneUp = 0, laneDown = 0;
  return (
    <Box>
      {/*  A phone shows no scrollbar until the box is touched, so the reader is
           told the row continues; otherwise the units cut off at the edge read
           as the end of the flowsheet.  */}
      {narrow && (
        <Text size="xs" c="dimmed" mb={4}>
          The row is wider than this screen; the drawing scrolls sideways.
        </Text>
      )}
      <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
        <svg viewBox={`0 0 ${w} ${h}`} width="100%"
          style={{ display: "block", minWidth: Math.min(w, 620) }}
          role="img"
          aria-label={"The flowsheet's units in declared order, with each "
            + "stream drawn as an arc above the row when it runs forward and "
            + "below it when it runs backward"}>
          {/* the units, left to right, in the order the solver walks them */}
          {order.map((u, i) => (
            <g key={u}>
              <rect x={cx(u) - BOX_W / 2} y={yTop} width={BOX_W} height={BOX_H}
                rx={4} fill="none" stroke={GRID} strokeWidth={1.5} />
              <text x={cx(u)} y={yTop + 14} textAnchor="middle" fontSize={11}
                fill="currentColor">{g.units[u]!.name}</text>
              <text x={cx(u)} y={yTop + 26} textAnchor="middle" fontSize={8.5}
                fill={INK}>{g.units[u]!.kind}</text>
              <text x={cx(u)} y={yTop - 6} textAnchor="middle" fontSize={9}
                fill={INK}>{i + 1}</text>
            </g>
          ))}
          {g.edges.map((e) => {
            //  A domain inlet or outlet: a stub, because it can never be torn.
            if (!isInternal(e)) {
              const u = (e.from ?? e.to) as number;
              const inlet = e.from === null;
              const x = cx(u) + (inlet ? -BOX_W / 2 - 26 : BOX_W / 2 + 26);
              const y = yTop + BOX_H / 2;
              const ink = inkOf(e.name);
              const fault = faultOf(e.name);
              //  WHICH WAY THE LABEL RUNS.  Outward, into the page margin,
              //  wherever there IS a margin: to the left for an inlet, to the
              //  right for the last unit's outlet.  A middle unit's outlet has
              //  only the 34 px gap before the next box, which no label fits
              //  in, so it keeps the inward anchor it has always had and sits
              //  over its own unit -- a pre-existing crowding this slice does
              //  not make worse and does not pretend to fix.
              const outward = inlet
                || (pos.get(u) ?? 0) === order.length - 1;
              const anchor = outward === inlet ? "end" : "start";
              return (
                <g key={e.name} style={{ cursor: "pointer" }}
                  onClick={() => onToggle(e.name)}
                  role="button" tabIndex={0}
                  aria-label={`declare or withdraw a tear on stream ${e.name}`}
                  onKeyDown={(ev) => {
                    if (ev.key === "Enter" || ev.key === " ") onToggle(e.name);
                  }}>
                  {/* a wide transparent hit path: an 8-point label and a
                      1.2-pixel line are not something a finger can hit */}
                  <line x1={inlet ? x - 6 : cx(u) + BOX_W / 2}
                    x2={inlet ? cx(u) - BOX_W / 2 : x + 6} y1={y} y2={y}
                    stroke="transparent" strokeWidth={18} />
                  <line x1={inlet ? x : cx(u) + BOX_W / 2}
                    x2={inlet ? cx(u) - BOX_W / 2 : x} y1={y} y2={y}
                    stroke={ink} strokeWidth={fault ? 2 : 1.2}
                    strokeDasharray={fault ? "5 3" : ""} />
                  {/*  away from the box.  An inlet's stub sits to the left of
                       its unit, so its label must be anchored at its right end
                       and run leftwards into the margin; an outlet is the
                       mirror.  Written the other way round -- which is how it
                       was -- every label ran straight across the unit it
                       belongs to, and the moment a verdict word was appended
                       the collision was unreadable.  */}
                  <text x={x} y={y - 5} textAnchor={anchor}
                    fontSize={8.5} fill={fault ? ink : INK}>{e.name}</text>
                  {/*  The verdict word goes on its own line rather than beside
                       the name.  A stub has only the page margin to write in,
                       and "freshFeed  (UNCONSUMED TEAR)" on one line is wider
                       than any margin that leaves the boxes readable.  */}
                  {fault && (
                    <text x={x} y={y + 10} textAnchor={anchor}
                      fontSize={8.5} fill={ink}>{fault}</text>
                  )}
                </g>
              );
            }
            const a = cx(e.from as number), b = cx(e.to as number);
            const back = (pos.get(e.to as number) ?? 0)
              <= (pos.get(e.from as number) ?? 0);
            const mark = marks[e.name] ?? "forward";
            const colour = inkOf(e.name);
            const fault = faultOf(e.name);
            const lane = back ? ++laneDown : ++laneUp;
            const depth = 18 + (lane % 3) * 20;
            const y0 = back ? yTop + BOX_H : yTop;
            const y1 = back ? y0 + depth : y0 - depth;
            const mid = (a + b) / 2;
            const d = `M ${a} ${y0} C ${a} ${y1}, ${b} ${y1}, ${b} ${y0}`;
            return (
              <g key={e.name} style={{ cursor: "pointer" }}
                onClick={() => onToggle(e.name)}
                role="button" tabIndex={0}
                aria-label={`declare or withdraw a tear on stream ${e.name}`}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter" || ev.key === " ") onToggle(e.name);
                }}>
                <path d={d} fill="none" stroke="transparent" strokeWidth={18} />
                <path d={d} fill="none" stroke={colour}
                  strokeWidth={mark === "forward" ? 1.2 : 2}
                  strokeDasharray={mark === "forward" ? "" : "5 3"} />
                <text x={mid} y={back ? y1 + 10 : y1 - 3} textAnchor="middle"
                  fontSize={8.5} fill={colour}>
                  {e.name}
                  {mark === "tear" ? "  (TEAR)" : fault ? `  (${fault})` : ""}
                </text>
              </g>
            );
          })}
          <text x={8} y={yTop - 24} fontSize={9} fill={INK}>forward (no cut)</text>
          <text x={8} y={yTop + BOX_H + 56} fontSize={9} fill={INK}>
            backward (needs a cut)
          </text>
        </svg>
      </Box>
    </Box>
  );
}

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example, headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap="xs" mt={4}>{children}</Stack>
    </Box>
  );
}

/** The example table: rows of text cells. */
function Rows({ head, rows }: { head: readonly string[]; rows: readonly (readonly string[])[] }): JSX.Element {
  return (
    <Box style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr>{head.map((h) => (
            <th key={h} style={{ textAlign: "right", padding: "2px 10px", fontWeight: 600 }}>{h}</th>))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => (
              <td key={j} style={{ textAlign: j === 0 ? "left" : "right", padding: "2px 10px",
                fontVariantNumeric: "tabular-nums" }}>{c}</td>))}
            </tr>))}
        </tbody>
      </table>
    </Box>
  );
}

const MONO = { whiteSpace: "pre-wrap", overflowWrap: "anywhere" } as const;
const norm = (t: string): string => t.replace(/\s+/g, " ").trim();
const graphOf = (id: string): TeachGraph => TEACH_GRAPHS.find((x) => x.id === id) as TeachGraph;
const names = (g: TeachGraph, order: readonly number[]): string =>
  order.map((u) => g.units[u]!.name).join(", ");

/** The seven refusals: the class, what triggers it, the remedy the message carries. */
const REFUSALS: readonly (readonly string[])[] = [
  ["MISSING TEAR", "backward stream on a cycle, not declared", "declare it in tearStreams and seed it in 0/"],
  ["INVALID ORDER", "backward stream on no cycle", "move the unit; a valid order is printed"],
  ["FORWARD TEAR", "declared tear consumed only after its producer", "remove it from tearStreams"],
  ["OFF-CYCLE TEAR", "declared tear that points backward on no cycle", "fix the unit order"],
  ["INLET TEAR", "declared tear with no producer, a domain inlet", "remove it from tearStreams"],
  ["UNCONSUMED TEAR", "declared tear that no unit consumes", "remove it from tearStreams"],
  ["UNKNOWN TEAR", "declared name that is no stream of the graph", "correct the spelling"],
];

export function TearStreamsTool(): JSX.Element {
  const narrow = useNarrowViewport();
  /*  `minmax(0, 1fr)` and not `1fr`: a bare `1fr` takes the track's min-content,
   *  here the backward-edge table whose `miw` sits inside a scrolling box, and
   *  would grow the one phone column past the screen (bin/checkGui, 2026-10-10). */
  const rail = narrow
    ? "minmax(0, 1fr)" : "minmax(190px, 240px) minmax(0, 1fr)";

  const [graphId, setGraphId] = useState(TEACH_GRAPHS[0]!.id);
  const g = graphOf(graphId);
  const [orders, setOrders] = useState<{ [id: string]: number[] }>(() =>
    Object.fromEntries(TEACH_GRAPHS.map((x) => [x.id, [...x.declaredOrder]])));
  const order = orders[g.id] ?? [...g.declaredOrder];

  /*  The declaration is per graph, opens on the tears the declared order forces,
   *  and is NOT resynchronised when a unit moves: the list written earlier goes
   *  stale exactly as a solverDict does, and the engine's MISSING TEAR appears.  */
  const [declaredBy, setDeclaredBy] = useState<{ [id: string]: string[] }>(
    () => Object.fromEntries(TEACH_GRAPHS.map(
      (x) => [x.id, judgePlan(x, x.declaredOrder).tears])));
  const declared = declaredBy[g.id] ?? [];

  const verdict = useMemo(() => judgePlan(g, order), [g, order]);
  const call = useMemo(
    () => judgeDeclaration(g, order, declared), [g, order, declared]);

  const toggleTear = (name: string): void => setDeclaredBy((d) => {
    const cur = d[g.id] ?? [];
    return { ...d, [g.id]: cur.includes(name)
      ? cur.filter((x) => x !== name)
      : g.edges.map((e) => e.name)
          .filter((n, i, a) => a.indexOf(n) === i)
          .filter((n) => n === name || cur.includes(n)) };
  });
  const best = useMemo(() => bestOrder(g), [g]);
  const cycles = useMemo(() => cyclesOf(g), [g]);

  const move = (i: number, d: -1 | 1): void => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    const tmp = next[i]!; next[i] = next[j]!; next[j] = tmp;
    setOrders((o) => ({ ...o, [g.id]: next }));
  };

  // ---- The engine: three runs of the witness, a fixed number of hooks ------
  const newton = useMethodRun(TEAR_WITNESS, [], "newton", "choupoSolve");
  const wegstein = useMethodRun(TEAR_WITNESS, WEGSTEIN_OVERRIDES, "wegstein", "choupoSolve");
  const withdrawn = useMethodRun(TEAR_WITNESS, withdrawTearOverrides(), "withdrawn", "choupoSolve",
    { failure: "the run with the tear withdrawn stops with the tear named" });
  const logOf = (r: typeof newton): string | undefined => r.result?.log ?? r.log ?? undefined;
  const findings = planFindings(logOf(withdrawn));
  const announcements = planAnnouncements(logOf(newton));
  const rsr = graphOf("rsr");
  const rsrPlan = judgePlan(rsr, rsr.declaredOrder);

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: TEAR_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });

  // ---- The figure: construction and verdict --------------------------------
  const figure = bench(
    <Stack gap="sm">
      <SegmentedControl size="xs" fullWidth value={graphId}
        orientation={narrow ? "vertical" : "horizontal"}
        onChange={setGraphId}
        data={TEACH_GRAPHS.map((x) => ({ value: x.id, label: x.label }))} />
      <Text size="sm">{g.blurb}</Text>
      <OrderDiagram g={g} order={order} marks={call.marks} onToggle={toggleTear} />
      <Box style={{ display: "grid", gap: 16, gridTemplateColumns: rail }}>
        <Stack gap={6}>
          <OriginMark of="assumption" note="the teaching graph and the order set with the arrows" />
          <Text size="xs" fw={600} tt="uppercase" c="dimmed">declaration order</Text>
          {order.map((u, i) => (
            <Group key={u} gap={4} wrap="nowrap">
              <Text size="xs" ff="monospace" c="dimmed" w={16}>{i + 1}</Text>
              <Text size="xs" style={{ flex: 1, minWidth: 0 }}>{g.units[u]!.name}</Text>
              <ActionIcon size="sm" variant="default" disabled={i === 0}
                aria-label={`move ${g.units[u]!.name} earlier`}
                onClick={() => move(i, -1)}>↑</ActionIcon>
              <ActionIcon size="sm" variant="default" disabled={i === order.length - 1}
                aria-label={`move ${g.units[u]!.name} later`}
                onClick={() => move(i, 1)}>↓</ActionIcon>
            </Group>
          ))}
          <Group gap={6} mt={4}>
            <Button size="xs" variant="default"
              onClick={() => setOrders((o) => ({ ...o, [g.id]: [...g.declaredOrder] }))}>
              declared order
            </Button>
            <Button size="xs" variant="light"
              onClick={() => setOrders((o) => ({ ...o, [g.id]: [...best.order] }))}>
              fewest-tear order
            </Button>
          </Group>
          <Text size="xs" fw={600} tt="uppercase" c="dimmed" mt={8}>tearStreams ( … );</Text>
          <Box style={{ border: `1px solid ${GRID}`, borderRadius: 4, padding: "6px 8px" }}>
            <Text size="xs" ff="monospace" style={{ wordBreak: "break-all" }}>
              tearStreams ({declared.length ? " " + declared.join(" ") + " " : " "});
            </Text>
          </Box>
          <Text size="xs" c="dimmed">
            Each stream of the drawing is a control: a click adds it to this list or removes it.  The
            list corresponds to the line of the case's system/solverDict.
          </Text>
          <Button size="xs" variant="default"
            disabled={declared.length === verdict.tears.length
              && verdict.tears.every((t) => declared.includes(t))}
            onClick={() => setDeclaredBy((d) => ({ ...d, [g.id]: verdict.tears }))}>
            tears of this order
          </Button>
          <PanelNote>
            {best.fewest === 1
              ? "One tear suffices for this flowsheet in at least one valid order."
              : `${best.fewest} tears are required, and no order needs fewer.`}{" "}
            All {best.ordersSearched} orders were searched; {best.validOrders} are valid (the others leave
            a backward stream on no cycle, an order mistake).  Several orders may reach the fewest; the
            button gives one.
          </PanelNote>
        </Stack>

        <Stack gap={10}>
          <OriginMark of="page" note="this chapter's graph arithmetic over the teaching graph (tearMath); no Choupo case is read here" />
          {call.findings.length > 0 && (
            <Alert color="red"
              title={`The engine stops on this plan: ${call.findings.length} `
                + `finding${call.findings.length === 1 ? "" : "s"}`}>
              <Stack gap={6}>
                {call.findings.map((f) => (
                  <Text size="xs" ff="monospace" key={f.kind + f.stream} style={MONO}>{f.message}</Text>
                ))}
              </Stack>
            </Alert>
          )}
          {call.ok && (
            <Alert color="teal" title="The engine would run this plan">
              <Text size="sm">
                Every backward stream is declared, every declared tear is a real cut, and the order can
                be solved.  The engine announces the cut:{" "}
                <Text span ff="monospace" size="xs">
                  [plan] material recycle: tear &apos;{call.accepted[0] ?? "-"}&apos; cuts …
                </Text>
              </Text>
            </Alert>
          )}
          <Group gap="xs" wrap="wrap">
            <Badge variant="light" color={call.ok ? "teal" : "red"}>
              {call.ok ? "valid plan" : "stopped"}
            </Badge>
            <Badge variant="light" color="orange">
              {verdict.tears.length} tear{verdict.tears.length === 1 ? "" : "s"}
              {verdict.tears.length > 0 ? `: ${verdict.tears.join(", ")}` : ""}
            </Badge>
            <Badge variant="outline">{cycles.length} cycle{cycles.length === 1 ? "" : "s"}</Badge>
            <Badge variant="outline">
              Newton: {verdict.variablesNewton} variables, {verdict.sweepsPerNewtonStep} sweeps per Jacobian
            </Badge>
            <Badge variant="outline">
              Wegstein: {verdict.variablesWegstein} variables, 1 sweep per iteration
            </Badge>
          </Group>
          <Box style={{ width: "100%", overflowX: "auto" }}>
            <Table striped withTableBorder fz="xs" miw={460}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>backward stream</Table.Th>
                  <Table.Th>producer → consumer</Table.Th>
                  <Table.Th>closes a cycle</Table.Th>
                  <Table.Th>verdict</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {verdict.backward.length === 0 ? (
                  <Table.Tr>
                    <Table.Td colSpan={4}>
                      No backward stream: the flowsheet is solved in one pass, with no tear and no iteration.
                    </Table.Td>
                  </Table.Tr>
                ) : verdict.backward.map((b) => (
                  <Table.Tr key={b.name}>
                    <Table.Td ff="monospace">{b.name}</Table.Td>
                    <Table.Td ff="monospace">{b.producer} → {b.consumer}</Table.Td>
                    <Table.Td>{b.onCycle ? "yes" : "no"}</Table.Td>
                    <Table.Td>{b.onCycle ? "tear, declaration required" : "order mistake, unit to be moved"}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Box>
          {cycles.length > 0 && (
            <Box px="sm" py={6} style={{ borderLeft: `3px solid ${GRID}` }}>
              <Text size="xs" c="dimmed" fw={700} tt="uppercase" mb={4}>cycles of this flowsheet</Text>
              {cycles.map((c, i) => {
                const cut = c.edges.find((e) => verdict.tears.includes(e));
                return (
                  <Text key={i} size="xs" ff="monospace" style={MONO}>
                    {cut ? cycleString(c, cut) : `${c.units.join(" -> ")} -- uncut`}
                  </Text>
                );
              })}
            </Box>
          )}
        </Stack>
      </Box>
    </Stack>,
  );

  // ---- Worked examples --------------------------------------------------------
  const ex1 = bench(
    <Example n={1} title="Positions and backward streams of the reactor-separator loop">
      <OriginMark of="page" note="tearMath judgePlan on the first teaching graph, declared order" />
      <Rows head={["unit", "position"]}
        rows={rsr.declaredOrder.map((u, i) => [rsr.units[u]!.name, String(i)])} />
      <Text size="sm">
        Stream recycle runs from split01 (position {rsr.declaredOrder.indexOf(3)}) to mixer01 (position{" "}
        {rsr.declaredOrder.indexOf(0)}): pos(c) = {rsr.declaredOrder.indexOf(0)} is at or before pos(p) ={" "}
        {rsr.declaredOrder.indexOf(3)}, so it is backward and, lying on the cycle, a tear.  The other
        internal streams run to a later position.  Backward streams of this order: {rsrPlan.backward.map((b) => b.name).join(", ")};
        tears: {rsrPlan.tears.join(", ")}.
      </Text>
    </Example>,
  );
  const exEngine2 = bench(
    <Example n={2} title="The tear of process03_recycle, solved by Newton on the tear residual">
      <OriginMark of="engine" note="process03_recycle with its tear declared, default Newton solver; the lines are the run's own" />
      {newton.busy && (
        <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the flowsheet…</Text></Group>
      )}
      {newton.err && (
        <Alert color="red" title="The run did not finish"><Text size="sm">{newton.err}</Text></Alert>
      )}
      {announcements.map((a, i) => (
        <Text key={i} size="xs" ff="monospace" style={MONO}>{a}</Text>
      ))}
      {(logOf(newton) ?? "").split("\n").map((l) => l.trim())
        .filter((l) => l.startsWith("Recycle converged")).map((l, i) => (
          <Text key={i} size="xs" ff="monospace" style={MONO}>{l}</Text>
        ))}
      <Group gap="xs" wrap="wrap">
        {newton.result?.streams.filter((s) => s.name === TEAR_DECLARED).map((s) => (
          <Badge key={s.name} variant="light">
            {s.name}: {s.F.toExponential(4)} kmol/s at {s.T.toFixed(2)} K
          </Badge>
        ))}
      </Group>
      <Text size="sm">
        The announced cut is the cycle of the first teaching graph, mixer01, reactor, separator and
        split01 closed by the stream recycle.  The converged tear is the assumed stream that one
        pass returns unchanged, within the recycle tolerance.
      </Text>
    </Example>,
  );
  const shared = graphOf("shared");
  const sharedPlan = judgePlan(shared, shared.declaredOrder);
  const ex3 = bench(
    <Example n={3} title="Backward streams of the graph with two loops sharing a stream">
      <OriginMark of="page" note="tearMath judgePlan on the second teaching graph, declared order" />
      <Text size="sm">
        Declared order: {names(shared, shared.declaredOrder)}.  Backward streams:{" "}
        {sharedPlan.backward.map((b) => `${b.name} (${b.producer} → ${b.consumer})`).join("; ")}.  Both lie
        on cycles, so the order forces {sharedPlan.tears.length} tears: {sharedPlan.tears.join(", ")}.
        The stream toReactor, common to both cycles, runs from mixer01 to reactor, forward in this
        order, and the engine stops on it as a tear.
      </Text>
    </Example>,
  );
  const ind = graphOf("independent");
  const indOrder = [3, 4, 5, 0, 1, 2];
  const indPlan = judgePlan(ind, indOrder);
  const indDecl = judgeDeclaration(ind, indOrder, indPlan.tears);
  const indValid = validOrder(ind, indPlan.tears, indOrder);
  const ex4 = bench(
    <Example n={4} title="A declaration-order mistake in the graph of two independent loops">
      <OriginMark of="page" note="tearMath judgePlan, judgeDeclaration and validOrder on the third teaching graph" />
      <Text size="sm">
        Declared order: {names(ind, indOrder)}.  Backward streams: {indPlan.backward.map((b) => b.name).join(", ")}.{" "}
        recycleA and recycleB close cycles and are declared.  {indPlan.orderMistakes.map((b) => b.name).join(", ")}{" "}
        runs from {indPlan.orderMistakes[0]?.producer} to {indPlan.orderMistakes[0]?.consumer}; no path
        leads back from the consumer to the producer, so it closes no cycle.  The engine stops on the plan:
      </Text>
      {indDecl.findings.map((f) => (
        <Text key={f.stream} size="xs" ff="monospace" style={MONO}>{f.message}</Text>
      ))}
      <Text size="sm">
        With the two tears removed, the units are released in the order{" "}
        <Text span ff="monospace" size="xs">{indValid ? names(ind, indValid) : "none"}</Text>, which is the
        order the engine prints for the paste.
      </Text>
    </Example>,
  );
  const mN = newtonTearVariables(logOf(newton));
  const itN = recycleIterations(logOf(newton));
  const itW = recycleIterations(logOf(wegstein));
  const nc = rsr.nComponents, nt = rsrPlan.tears.length;
  const nW = nt * (nc + 3), nN = nt * (nc + 2);
  const fmt = (v: number | null): string => (v === null ? "-" : String(v));
  const ex5 = bench(
    <Example n={5} title="Variables, iterations and sweeps of process03_recycle under Newton and Wegstein">
      <OriginMark of="engine" note="two runs of process03_recycle, recycleSolver Newton and Wegstein; the counts are read from each log" />
      {(newton.busy || wegstein.busy) && (
        <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the flowsheet…</Text></Group>
      )}
      <Rows
        head={["solver", "variables (relation)", "variables (engine)", "iterations (engine)", "sweeps per iteration (relation)"]}
        rows={[
          ["Newton", String(nN), fmt(mN), fmt(itN), `${2 * nN} for the Jacobian`],
          ["Wegstein", String(nW), "not printed", fmt(itW), "1"],
        ]} />
      <Text size="sm">
        N_c = {nc} components and N_t = {nt} torn stream give n_N = {nN} and n_W = {nW}.  The engine prints{" "}
        {fmt(mN)} variables for the Newton branch, equal to n_N.  The Wegstein branch prints no count; n_W
        follows from its packing.  Wegstein spends one sweep per iteration, {fmt(itW)} sweeps in all.
        Newton spends at most {itN === null ? "-" : `${itN} x (${2 * nN} + 1) = ${itN * (2 * nN + 1)}`} sweeps
        when every iteration builds a Jacobian; the log does not count sweeps, so this is the relation's
        bound and not a measurement.  Iteration counts of the two solvers are comparable only with the
        cost of an iteration of each.
      </Text>
    </Example>,
  );
  const ex6 = bench(
    <Example n={6} title="Fewest tears over all orders of the three teaching graphs">
      <OriginMark of="page" note="tearMath bestOrder: exhaustive search over the orders of each graph" />
      <Rows
        head={["graph", "units", "orders", "valid orders", "tears as declared", "fewest tears"]}
        rows={TEACH_GRAPHS.map((x) => {
          const b = bestOrder(x);
          return [x.label, String(x.units.length), String(b.ordersSearched), String(b.validOrders),
            String(judgePlan(x, x.declaredOrder).tears.length), String(b.fewest)];
        })} />
      <Text size="sm">
        The graph with two loops sharing a stream needs {judgePlan(shared, shared.declaredOrder).tears.length} tears as
        declared and {bestOrder(shared).fewest} in the order {names(shared, bestOrder(shared).order)}, where the
        tear is {bestOrder(shared).tears.join(", ")}.  The independent loops need two in every valid order,
        and half of the {bestOrder(ind).ordersSearched} orders are valid.
      </Text>
    </Example>,
  );
  const m21 = mul2(LOOP_J2, LOOP_J1), m12 = mul2(LOOP_J1, LOOP_J2);
  const e21 = eig2(m21), e12 = eig2(m12);
  const ex7 = bench(
    <Example n={7} title="Iteration matrix of a two-unit loop at the two cuts">
      <OriginMark of="page" note="tearMath mul2 and eig2 on J1 = [[0.6, 0.1], [0.2, 0.5]] and J2 = [[0.5, 0.3], [0.1, 0.4]]" />
      <Rows head={["cut at the inlet of", "iteration matrix", "trace", "determinant", "eigenvalues"]}
        rows={[
          ["unit 1", "J2 J1", (m21[0][0] + m21[1][1]).toFixed(4),
            (m21[0][0] * m21[1][1] - m21[0][1] * m21[1][0]).toFixed(4), `${e21[0].toFixed(4)}, ${e21[1].toFixed(4)}`],
          ["unit 2", "J1 J2", (m12[0][0] + m12[1][1]).toFixed(4),
            (m12[0][0] * m12[1][1] - m12[0][1] * m12[1][0]).toFixed(4), `${e12[0].toFixed(4)}, ${e12[1].toFixed(4)}`],
        ]} />
      <Text size="sm">
        The two matrices differ entry by entry and share trace, determinant and eigenvalues; direct
        substitution gains a factor {e21[0].toFixed(3)} per pass at either cut.
      </Text>
    </Example>,
  );
  const plain = (t: string | undefined): string => norm(t ?? "");
  const pageMsg = plain(judgeDeclaration(rsr, rsr.declaredOrder, []).findings[0]?.message);
  const engineMsg = findings.map(plain).find((f) => f.startsWith("MISSING TEAR")) ?? "";
  const ex8 = bench(
    <Example n={8} title="The engine's message on process03_recycle with its tear withdrawn">
      <OriginMark of="engine" note="process03_recycle with the tearStreams declaration withdrawn; the lines are the run's own" />
      {withdrawn.busy && (
        <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the case…</Text></Group>
      )}
      {findings.map((f, i) => (
        <Text key={i} size="xs" ff="monospace" style={MONO}>{f}</Text>
      ))}
      {!withdrawn.busy && findings.length === 0 && withdrawn.err && (
        <Alert color="red" title="The run did not finish"><Text size="sm">{withdrawn.err}</Text></Alert>
      )}
      <Text size="sm">
        The declaration is withdrawn by renaming the key {`tearStreams`} to a name the engine reads as
        another block, so the list stays in the file and is not read as the tear list.  The engine
        finds the cycle, names the units on it and the stream that closes it, quotes the declaration
        that would close it, and leaves the choice of cut to the author.  Beside it, the chapter's
        transcription of the same pass gives{" "}
        {engineMsg === "" ? "no engine line to compare" : engineMsg === pageMsg
          ? "the same sentence, character for character after whitespace is collapsed"
          : "a sentence that differs from the engine's"}.
      </Text>
      <Text size="xs" ff="monospace" style={MONO}>{pageMsg}</Text>
      <OriginMark of="page" note="the named stops as read in validateSequentialPlan" />
      <Rows head={["message", "condition", "remedy in the message"]} rows={REFUSALS} />
    </Example>,
  );

  const blocks: LessonBlock[] = [
    { id: "declared-order", title: TEAR_STEPS.find((s) => s.n === 1)!.title,
      pieces: [figure, { kind: "step", n: 1 }, ex1] },
    section("tear-fixed-point", 2, exEngine2),
    section("backward-edges", 3, ex3),
    section("cycles-and-mistakes", 4, ex4),
    section("tear-variables", 5, ex5),
    section("minimum-tears", 6, ex6),
    section("iteration-matrix", 7, ex7),
    section("plan-validation", 8, ex8),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Tear streams: where to cut a recycle",
    question: TEAR_OPENING,
    steps: TEAR_STEPS,
    quiz: TEAR_QUIZ,
    limits: TEAR_LIMITS,
    blocks,
  };
  return <LessonDocument tool="tear-streams" doc={doc} />;
}
