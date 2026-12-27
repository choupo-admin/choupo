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
  GlobalOptimisationTool -- the chapter "Several local optima, and a bound that
  closes the gap" (tool id `global-optimisation`; BACKLOG C1012, slice S4;
  status live since 2026-12-21), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: see two certified engine answers of one blend, the
  engine's own sentence for the starts that stop, and the bound the page
  computes by branch and bound until it meets the better answer.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The runs are rows of
  poolingRuns.json; the envelope and the tree are rows of
  poolingRelaxation.json, labelled ARITHMETIC OF THE RELAXATION, NOT AN ENGINE
  RUN.  No knob: every number is a recorded row.
\*---------------------------------------------------------------------------*/

import { Box, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import type { Prediction } from "./lessonPredict.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { McCormickFigure, ProfitFigure } from "./poolingFigures.js";
import { TwoBlendsFigure, TwoQualitiesFigure } from "./GlobalOptimisationFigures.js";
import { GLOBAL_LIMITS, GLOBAL_OPENING, GLOBAL_QUIZ, GLOBAL_STEPS, POOL_BOX } from "./globalOptimisationLesson.js";
import {
  CARRIER_SIZES, CASE_ONE, CASE_TWO, DECL, FLOW_CASE, FLOW_HAND, FLOW_STARTS, RELAX, answerOf, bestRunIn, carrierRuns, convergedStarts, envelopeAt,
  envelopeRows, flowBound, flowText, g3, g4, g6, incumbent, intervalText, mccormick, nodeBound, nodes, poolQuality, profitByBalance, rootGap, rootNode, sci,
  startRun, stoppedRuns, unitPerKmolh, type PoolRun,
} from "./globalOptimisationFacts.js";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const pc = (x: number): string => `${g4(x * 100)} %`;

const recorded = (c: string): EngineRun => ({ mode: "recorded", case: c, commit: "recorded table" });
const engineMark = (c: string, note: string): JSX.Element => <OriginMark of="engine" run={recorded(c)} note={note} />;
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} note={"worked out on this page from the computed values"} />;
const relaxMark = (): JSX.Element => <OriginMark of="page" arithmetic={"linear programs solved on this page from the data of the case"} note={"the relaxation, not a simulation"} />;

const ONE = startRun("start1"), TWO = startRun("start2"), INC = incumbent(), ROOT = rootNode();

// ---- step 1: the instance --------------------------------------------------------------------------------------------

function InstanceCard(): JSX.Element {
  const f = DECL.feedQuality, p = DECL.prices_per_kmol, l = DECL.limits;
  return (
    <Box p="xs" style={CARD} data-card="instance">
      <Title order={5}>Example 1. The instance, as the case declares it</Title>
      {engineMark(CASE_ONE, "prices, limits, feed qualities and carrier flows of the case")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="instance">
          <Table.Thead><Table.Tr><Table.Th>stream</Table.Th><Table.Th>role</Table.Th><Table.Th>toluene fraction</Table.Th><Table.Th>price per kmol</Table.Th><Table.Th>limit on toluene</Table.Th><Table.Th>demand, kmol/h</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {(["A", "B"] as const).map((n) => <Table.Tr key={n} data-row={n}><Table.Td>{n}</Table.Td><Table.Td>pool feed (cost)</Table.Td><Table.Td>{f[n]}</Table.Td><Table.Td>{-p[n]}</Table.Td><Table.Td>—</Table.Td><Table.Td>—</Table.Td></Table.Tr>)}
            <Table.Tr data-row="C"><Table.Td>C</Table.Td><Table.Td>bypass feed (cost)</Table.Td><Table.Td>{f.C}</Table.Td><Table.Td>{-p.C}</Table.Td><Table.Td>—</Table.Td><Table.Td>—</Table.Td></Table.Tr>
            <Table.Tr data-row="X"><Table.Td>X</Table.Td><Table.Td>product</Table.Td><Table.Td>—</Table.Td><Table.Td>{p.X}</Table.Td><Table.Td>{l["X.x_toluene"]}</Table.Td><Table.Td>{l["X.F"]}</Table.Td></Table.Tr>
            <Table.Tr data-row="Y"><Table.Td>Y</Table.Td><Table.Td>product</Table.Td><Table.Td>—</Table.Td><Table.Td>{p.Y}</Table.Td><Table.Td>{l["Y.x_toluene"]}</Table.Td><Table.Td>{l["Y.F"]}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">Carrier of each blender: {DECL.carrier_kmolh.KX} kmol/h of benzene.  Seven decisions: the three feed flows and four split shares of the two splitters.</Text>
    </Box>
  );
}

// ---- step 2: the two answers -----------------------------------------------------------------------------------------

function OptimaCard(): JSX.Element {
  const runs: [string, PoolRun][] = [[CASE_ONE, ONE], [CASE_TWO, TWO]];
  const cert = (r: PoolRun) => `${sci(r.certificate.stationarity, 2)} (tol ${sci(r.certificate.stationarityTol, 0)})`;
  const rows: [string, (r: PoolRun) => string][] = [
    ["status", (r) => `${r.status}, ${r.reason}`],
    ["objective, money per hour", (r) => g6(r.objective)],
    ["profit by the balance", (r) => g6(profitByBalance(r))],
    ["feeds A, B, C, kmol/h", (r) => ["A", "B", "C"].map((n) => flowText(r.streams[n]!.F_kmolh)).join(", ")],
    ["products X, Y, kmol/h", (r) => ["X", "Y"].map((n) => flowText(r.streams[n]!.F_kmolh)).join(", ")],
    ["pool quality", (r) => pc(poolQuality(r))],
    ["active rows", (r) => r.multipliers.filter((m) => m.active).map((m) => m.path).join(", ")],
    ["multipliers of the active constraints, money per kmol/h (Y.F, X.F) or per unit fraction", (r) => r.multipliers.filter((m) => m.active).map((m) => m.path.endsWith(".F") ? g4(unitPerKmolh(m.lambda)) : g4(m.lambda)).join(", ")],
    ["stationarity", cert],
    ["iterations, simulator runs", (r) => `${r.iterations}, ${r.simulatorRuns}`],
  ];
  return (
    <Box p="xs" style={CARD} data-card="optima">
      <Title order={5}>Example 2. The two answers side by side</Title>
      {engineMark(`${CASE_ONE}, ${CASE_TWO}`, "status, objective, point, multipliers and optimality measures of the two runs")}
      {pageMark("price x flow summed over the five priced streams")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="optima">
          <Table.Thead><Table.Tr><Table.Th />{runs.map(([c]) => <Table.Th key={c}>{c}</Table.Th>)}</Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map(([label, f]) => (
            <Table.Tr key={label} data-row={label}><Table.Td>{label}</Table.Td>{runs.map(([c, r]) => <Table.Td key={c}>{f(r)}</Table.Td>)}</Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">"0 (closes)" is a flow below 10⁻⁶ kmol/h, the round-off of a closed balance.</Text>
      <Text size="sm">Each certificate is a statement about its own point.  The two profits differ by a factor of {g3(ONE.objective / TWO.objective)}.</Text>
    </Box>
  );
}

// ---- step 3: the starts that stop ------------------------------------------------------------------------------------

function StoppedCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="stopped">
      <Title order={5}>Example 3. Starts that stop</Title>
      {engineMark(CASE_ONE, "two starting points that do not converge")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="stopped">
          <Table.Thead><Table.Tr><Table.Th>start</Table.Th><Table.Th>feeds A, B, C</Table.Th><Table.Th>shares to X (pool, bypass)</Table.Th><Table.Th>status</Table.Th><Table.Th>the message</Table.Th><Table.Th>point</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{stoppedRuns().map((r) => (
            <Table.Tr key={r.id} data-row={r.id}>
              <Table.Td>{r.id}</Table.Td><Table.Td>{r.start.A}, {r.start.B}, {r.start.C}</Table.Td><Table.Td>{r.start.sPX}, {r.start.sCX}</Table.Td>
              <Table.Td>{r.status}</Table.Td><Table.Td>{r.reason}</Table.Td><Table.Td>{r.returnedPoint}</Table.Td>
            </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">Of the {convergedStarts().length + stoppedRuns().length} starts, {convergedStarts().length} converged; the best of those is {g6(INC.objective)} money per hour (the largest objective over the converged runs).</Text>
    </Box>
  );
}

// ---- step 4: the carrier ---------------------------------------------------------------------------------------------

function CarrierCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="carrier">
      <Title order={5}>Example 4. The carrier stream, three sizes</Title>
      {engineMark(`${CASE_ONE}, ${CASE_TWO}`, "both starts rerun with the carrier at three sizes")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="carrier">
          <Table.Thead><Table.Tr><Table.Th>carrier per blender, kmol/h</Table.Th><Table.Th>first start: status, objective</Table.Th><Table.Th>second start: status, objective</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{CARRIER_SIZES.map((c) => {
            const a = carrierRuns().find((r) => r.carrier_kmolh === c && r.start === "start1")!, b = carrierRuns().find((r) => r.carrier_kmolh === c && r.start === "start2")!;
            return <Table.Tr key={c} data-row={c}><Table.Td>{c}</Table.Td><Table.Td>{a.status}, {g6(a.objective)}</Table.Td><Table.Td>{b.status}, {g6(b.objective)}</Table.Td></Table.Tr>;
          })}</Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- step 5: the limits in flows, no carrier ------------------------------------------------------------------------

const MAKES: Record<ReturnType<typeof answerOf>, string> = { Y: "the blend for Y", X: "the blend for X", nothing: "nothing", stopped: "no answer: the run stopped" };

function FlowsCard(): JSX.Element {
  const h = FLOW_HAND;
  return (
    <Box p="xs" style={CARD} data-card="flows">
      <Title order={5}>Example 5. Nine starts without a carrier</Title>
      {engineMark(FLOW_CASE, "one optimization for each row")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="flows">
          <Table.Thead><Table.Tr><Table.Th>feeds A, B, C at the start, kmol/h</Table.Th><Table.Th>shares to X (pool, bypass)</Table.Th><Table.Th>what the answer makes</Table.Th><Table.Th>feeds A, B, C found, kmol/h</Table.Th><Table.Th>profit, money per hour</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{FLOW_STARTS.map((r, i) => (
            <Table.Tr key={i} data-row={i + 1}>
              <Table.Td>{r.start.A}, {r.start.B}, {r.start.C}</Table.Td><Table.Td>{r.start.sPX}, {r.start.sCX}</Table.Td><Table.Td>{MAKES[answerOf(r)]}</Table.Td>
              <Table.Td>{r.flows ? ["A", "B", "C"].map((n) => g4(r.flows![n]!)).join(", ") : "—"}</Table.Td><Table.Td>{r.profit === undefined ? "—" : g4(r.profit)}</Table.Td>
            </Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        By hand, the blend for Y is {g4(h.Y.shareB * 100)} % of B with C, and earns {g4(h.Y.margin)} per kmol on {h.demand.Y} kmol/h: {g4(h.Y.profit)}.
        The blend for X is {g4(h.X.shareA * 100)} % of A with C, and earns {g4(h.X.margin)} on {h.demand.X} kmol/h: {g4(h.X.profit)}.
      </Text>
      <Text size="sm">
        The later sections bound the profit of the problem with the carrier.  The same calculation without it gives {g4(flowBound())} as the most that any
        blend can earn, and the blend for Y reaches it.
      </Text>
    </Box>
  );
}

// ---- step 6: the envelope --------------------------------------------------------------------------------------------

function EnvelopeCard(): JSX.Element {
  const rows = envelopeRows();
  const b = POOL_BOX;
  return (
    <Box p="xs" style={CARD} data-card="envelope">
      <Title order={5}>Example 6. The envelope of one product on the declared box</Title>
      {relaxMark()}
      <Text size="sm">The box: pool quality {pc(b.qLo)} to {pc(b.qHi)}, flow of one product from the pool 0 to {g6(b.uHi)} kmol/h (declared demand less the carrier).</Text>
      <McCormickFigure />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="envelope">
          <Table.Thead><Table.Tr><Table.Th>interval of q</Table.Th><Table.Th>product q u at the center</Table.Th><Table.Th>lower bound</Table.Th><Table.Th>upper bound</Table.Th><Table.Th>width</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map((e, i) => (
            <Table.Tr key={i} data-row={i}><Table.Td>{pc(e.qLo)} to {pc(e.qHi)}</Table.Td><Table.Td>{g6(e.product)}</Table.Td><Table.Td>{g6(e.lower)}</Table.Td><Table.Td>{g6(e.upper)}</Table.Td><Table.Td>{g6(e.width)}</Table.Td></Table.Tr>))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">Halving the interval halves the width at the center ({g4(rows[0]!.width / rows[1]!.width)} between the first two widths).</Text>
    </Box>
  );
}

// ---- step 7: the relaxation of the instance ---------------------------------------------------------------------------

function RelaxationCard(): JSX.Element {
  const gap = rootGap(INC), pt = ROOT.point as Record<string, number>;
  const rows: [string, string][] = [
    ["relaxed optimum over the whole range, money per hour (upper bound)", g6(nodeBound(ROOT))],
    ["best converged run, money per hour (lower bound)", g6(INC.objective)],
    ["gap, absolute and relative to the run", `${g6(gap.absolute)}, ${g4(gap.relative * 100)} %`],
    ["pool quality of the relaxed optimum", pc(ROOT.qAtBound as number)],
    ["feeds A, B, C of the relaxed optimum, kmol/h", `${flowText(pt.a!)}, ${flowText(pt.b!)}, ${flowText(pt.c!)}`],
    ["credit in X, w less q u, kmol/h", g4(ROOT.gapX as number)],
    ["credit in Y, w less q u, kmol/h", g4(ROOT.gapY as number)],
  ];
  return (
    <Box p="xs" style={CARD} data-card="relaxation">
      <Title order={5}>Example 7. The relaxation of the instance over the whole range</Title>
      {relaxMark()}{engineMark(CASE_ONE, "the lower bound is the best converged run")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="relaxation">
          <Table.Tbody>{rows.map(([l, v]) => <Table.Tr key={l} data-row={l}><Table.Td>{l}</Table.Td><Table.Td>{v}</Table.Td></Table.Tr>)}</Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- step 8: the tree --------------------------------------------------------------------------------------------------

function TreeCard(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="tree">
      <Title order={5}>Example 8. The tree of the pool quality</Title>
      {relaxMark()}{engineMark(`${CASE_ONE}, ${CASE_TWO}`, "the run inside each interval")}
      <ProfitFigure />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="tree">
          <Table.Thead><Table.Tr><Table.Th>node</Table.Th><Table.Th>interval of q</Table.Th><Table.Th>relaxed bound</Table.Th><Table.Th>best run inside</Table.Th><Table.Th>verdict</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{nodes().map((n) => {
            const run = bestRunIn(n);
            return (
              <Table.Tr key={n.id} data-row={n.id}>
                <Table.Td>{n.id}{n.parent === null ? " (root)" : `, from ${n.parent}`}</Table.Td><Table.Td>{intervalText(n)}</Table.Td>
                <Table.Td>{n.bound === undefined ? "infeasible" : g6(n.bound)}</Table.Td>
                <Table.Td>{run ? `${run.id}: ${g6(run.objective)}` : "none"}</Table.Td><Table.Td>{n.verdict}</Table.Td>
              </Table.Tr>);
          })}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">Stopping tolerance {g3(RELAX.tolerance.relative * 100)} % of the incumbent ({g6(RELAX.tolerance.absolute)} money per hour).  Final upper bound {g6(RELAX.final.upperBound)}; gap to the incumbent {g6(RELAX.final.gapAbsolute)}.</Text>
    </Box>
  );
}

// ---- step 9: who says what ---------------------------------------------------------------------------------------------

function StatementsCard(): JSX.Element {
  const rows: { author: string; says: string }[] = [
    { author: "Choupo", says: `each of the ${convergedStarts().length} converged runs satisfies the KKT conditions: stationarity ${sci(ONE.certificate.stationarity, 1)} and ${sci(TWO.certificate.stationarity, 1)} against a tolerance of ${sci(ONE.certificate.stationarityTol, 0)}` },
    { author: "Choupo", says: `the two converged objectives are ${g6(ONE.objective)} and ${g6(TWO.objective)} money per hour` },
    { author: "this page (relaxation)", says: `no blend of the relaxed model exceeds ${g6(RELAX.final.upperBound)} by more than the tolerance` },
    { author: "this page (relaxation)", says: `the first-run side of the tree is closed with a bound equal to the incumbent to the printed digits` },
  ];
  return (
    <Box p="xs" style={CARD} data-card="statements">
      <Title order={5}>Example 9. Who states what</Title>
      {engineMark(`${CASE_ONE}, ${CASE_TWO}`, "what Choupo reports")}{relaxMark()}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="statements">
          <Table.Thead><Table.Tr><Table.Th>author</Table.Th><Table.Th>statement</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map((r, i) => <Table.Tr key={i} data-row={i}><Table.Td>{r.author}</Table.Td><Table.Td>{r.says}</Table.Td></Table.Tr>)}</Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the problems ---------------------------------------------------------------------------------------------------------

function Problems(): JSX.Element {
  const left = nodes()[(ROOT.children as number[])[0]!]!;
  const box = { qLo: left.qLo, qHi: left.qHi, uLo: 0, uHi: POOL_BOX.uHi };
  const centre = { q: (box.qLo + box.qHi) / 2, u: box.uHi / 2 };
  const rows = mccormick(box);
  const env = envelopeAt(box, centre.q, centre.u);
  const second = rootGap(TWO);
  const kids = (ROOT.children as number[]).map((i) => nodes()[i]!);
  return (
    <Box p="xs" style={CARD} data-card="problems">
      <Title order={5}>Open problems, with worked solutions</Title>
      {pageMark("the four McCormick expressions, and differences and ratios of computed values")}
      <Box mt="xs" data-problem="p1">
        <Text size="sm">Write the four inequalities for the pool quality on the half {intervalText(left)} and a flow from 0 to {g6(box.uHi)} kmol/h, and evaluate the bounds on w at the center of that box.</Text>
        <details><summary style={{ cursor: "pointer" }}>Worked solution</summary>
          <Text size="sm" mt={4}>The box has qL = {g4(box.qLo)}, qU = {g4(box.qHi)}, uL = 0, uU = {g6(box.uHi)}.  At q = {g4(centre.q)}, u = {g6(centre.u)} the four inequalities give {rows.map((r) => `${r.side} ${g6(r.at(centre.q, centre.u))}`).join(", ")}.  The tightest lower bound is {g6(env.lower)} and the tightest upper bound {g6(env.upper)}, a width of {g6(env.upper - env.lower)}; the product is {g6(centre.q * centre.u)}.</Text>
        </details>
      </Box>
      <Box mt="xs" data-problem="p2">
        <Text size="sm">Split the root interval at its midpoint.  Which run lies in each half, and does the bound of each half exceed the incumbent by more than the tolerance?</Text>
        <details><summary style={{ cursor: "pointer" }}>Worked solution</summary>
          <Text size="sm" mt={4}>The midpoint is {pc(ROOT.split as number)}.  {kids.map((k) => `The half ${intervalText(k)} holds ${bestRunIn(k)?.id ?? "no run"} and has the bound ${g6(nodeBound(k))}, ${nodeBound(k) <= INC.objective + RELAX.tolerance.absolute ? "at most" : "above"} the incumbent ${g6(INC.objective)} plus the tolerance ${g6(RELAX.tolerance.absolute)}.`).join("  ")}  Both halves close.</Text>
        </details>
      </Box>
      <Box mt="xs" data-problem="p3">
        <Text size="sm">The relaxation over the whole range reaches {g6(nodeBound(ROOT))}.  How far is the second run from it, and what does that say about using the second run alone as the answer?</Text>
        <details><summary style={{ cursor: "pointer" }}>Worked solution</summary>
          <Text size="sm" mt={4}>The second run reaches {g6(TWO.objective)}, which is {g6(second.absolute)} below the root bound, {g4(second.relative * 100)} % of the run.  A bound that far above says that a feasible blend much better than the run may exist, and the tree shows one does: the first run's side of the range.</Text>
        </details>
      </Box>
    </Box>
  );
}

// ---- the predictions and the chapter ---------------------------------------------------------------------------------------

export const PREDICTIONS: readonly Prediction[] = [
  { id: "go-a", q: "The interval of the pool quality is halved.  What happens to the width of the envelope at the center of the box?",
    options: ["it doubles", "it stays the same", "it halves"],
    observed: (() => { const r = envelopeRows(); const q = r[1]!.width / r[0]!.width; return q > 1.0001 ? 0 : q < 0.9999 ? 2 : 1; })(),
    why: "From the envelope table." },
  { id: "go-b", q: "The root is split at its midpoint.  How many of the two halves are closed at once?",
    options: ["none", "one", "both"],
    observed: (ROOT.children as number[]).filter((i) => nodes()[i]!.verdict.startsWith("closed")).length,
    why: "From the search tree." },
];

export function globalOptimisationBlocks(parts: Record<"instance" | "optima" | "stopped" | "carrier" | "flows" | "envelope" | "relaxation" | "tree" | "statements" | "problems", React.ReactNode>): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: GLOBAL_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("instance", 1, bench(parts.instance)),
    section("optima", 2, bench(parts.optima)),
    section("stopped", 3, bench(parts.stopped)),
    section("carrier", 4, bench(parts.carrier)),
    section("flows", 5, bench(parts.flows)),
    section("envelope", 6, { kind: "predict", id: "go-a", children: parts.envelope }),
    section("relaxation", 7, bench(parts.relaxation)),
    section("tree", 8, { kind: "predict", id: "go-b", children: parts.tree }),
    section("statements", 9, bench(parts.statements), bench(parts.problems)),
  ];
}

export function GlobalOptimisationTool(): JSX.Element {
  const doc: LessonDoc = {
    form: "handbook",
    title: "Several local optima, and a bound that closes the gap",
    question: GLOBAL_OPENING,
    openingNumber: (
      <Text size="sm" data-opening-number="">
        Two converged Choupo runs reach {g6(ONE.objective)} and {g6(TWO.objective)} money per hour; the relaxation's final upper bound is {g6(RELAX.final.upperBound)}.
        {" "}{engineMark(`${CASE_ONE}, ${CASE_TWO}`, "the two converged objectives")}{relaxMark()}
      </Text>
    ),
    steps: GLOBAL_STEPS,
    quiz: GLOBAL_QUIZ,
    limits: GLOBAL_LIMITS,
    predictions: PREDICTIONS,
    blocks: globalOptimisationBlocks({
      instance: <InstanceCard />, optima: <><TwoBlendsFigure mark={<>{engineMark(`${CASE_ONE}, ${CASE_TWO}`, "the streams of the two runs")}{pageMark("the share of the pool and of the bypass in each product, from its total and its toluene balance")}</>} /><OptimaCard /></>, stopped: <StoppedCard />, carrier: <CarrierCard />, flows: <FlowsCard />, envelope: <EnvelopeCard />,
      relaxation: <><RelaxationCard /><TwoQualitiesFigure mark={relaxMark()} /></>, tree: <TreeCard />, statements: <StatementsCard />, problems: <Problems />,
    }),
  };
  return <LessonDocument tool="global-optimisation" doc={doc} />;
}

export default GlobalOptimisationTool;
