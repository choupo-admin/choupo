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
  ProductToInvestmentTool -- the chapter "From product to investment", the entry
  chapter of branch 6 "Synthesis, design and economics of processes" (tool id
  `product-to-investment`; BACKLOG C747, design docs/design/c747-entry-chapters.md
  P9), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: state the order in which the decisions of a process
  are taken and the one quantity each fixes, and read it on one appraised plant.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  One live run (the chapter's facts
  module names it).  The stream factor, the annual quantities, the raw-material
  bill formed again, the two ratios of the economic potential, the annualised
  capital, the multiple of the capital and the net present value without the loss
  credit are the page's declared arithmetic, marked so.  No cost is estimated and
  no cash flow is evaluated here.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { METHOD_TOOLS } from "./registry.js";
import {
  P2I_LIMITS, P2I_OPENING, P2I_PROBLEMS, P2I_PROBLEM_DATA, P2I_STEPS, P2I_VARIANTS,
} from "./productToInvestmentLesson.js";
import {
  FEED, OTHER, P2I_CASE, PRODUCT, annualKg, capitalOverRaw, levels, logSentences, massGap, npvWithoutCredit, plant,
  potentialFromParts, pricedFraction, pricedYield, productRevenue, rawMaterialBill, shareOfRaw, solveCapacity, solveMoney,
  solvePotential, streamFactor, thresholdYield, theta, type Plant,
} from "./productToInvestmentFacts.js";
import { LevelsFigure, MassMoneyFigure } from "./ProductToInvestmentFigures.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";

export const P2I_THEORY_LABEL = "sec:product-to-investment";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "\u2014";
export const g3 = sig(3), g4 = sig(4), g6 = sig(6);
/** Million EUR of an amount in EUR, six significant digits: the one form every money figure of the page takes. */
export const m6 = (v: number | null | undefined): string => (typeof v === "number" && Number.isFinite(v) ? g6(v / 1e6) : "\u2014");
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

function liveRun(c: string, busy: boolean, key: string): EngineRun { return { mode: "live", case: c, busy, runKey: key }; }

function Row({ what, value, unit, by }: { what: string; value: string; unit: string; by: string }): JSX.Element {
  return (
    <Table.Tr data-number-of={by}>
      <Table.Td>{what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{value}</Table.Td>
      <Table.Td>{unit}</Table.Td><Table.Td>{by}</Table.Td>
    </Table.Tr>
  );
}
const HEAD = (
  <Table.Thead><Table.Tr>
    <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th>
  </Table.Tr></Table.Thead>
);

function Frame({ id, title, busy, arithmetic, children }: {
  id: string; title: string; busy: boolean; arithmetic: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the case</Text></Group>}
      <OriginMark of="engine" run={liveRun(P2I_CASE, busy, id)} note="the values marked engine are results of the run" />
      <OriginMark of="page" arithmetic={arithmetic} note="every sum, product and ratio marked page is the page's arithmetic on the engine's numbers" />
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}

const Quote = ({ line, id }: { line: string | null; id: string }): JSX.Element => (
  <Table.Tr data-number-of="engine"><Table.Td colSpan={4} data-log-line={id}>
    <Text size="xs" span>The engine's own line: </Text><Text size="xs" span ff="monospace">{line ?? "\u2014"}</Text>
  </Table.Td></Table.Tr>
);

// ---- the cards -----------------------------------------------------------------------

function ProductCard({ p, log, busy }: { p: Plant | null; log: ReturnType<typeof logSentences>; busy: boolean }): JSX.Element {
  return (
    <Frame id="product" title="Example 1. The streams and the hours of the plant (engine run)" busy={busy}
      arithmetic="hours over the hours of a year; a flow times 3600 times the hours; the feed less the two streams that leave">
      <Row what={`mass flow of the feed (${FEED})`} value={g6(p?.feedKgS)} unit="kg/s" by="engine" />
      <Row what={`mass flow of the priced product (${PRODUCT})`} value={g6(p?.productKgS)} unit="kg/s" by="engine" />
      <Row what={`mass flow of the stream with no price (${OTHER})`} value={g6(p?.otherKgS)} unit="kg/s" by="engine" />
      <Row what="feed less the two streams that leave" value={p ? massGap(p).toExponential(1) : "\u2014"} unit="kg/s" by="page" />
      <Row what="hours on stream in a year" value={g6(p?.hours)} unit="h" by="engine" />
      <Row what="stream factor" value={g6(p ? streamFactor(p) : null)} unit="-" by="page" />
      <Row what="annual production of the priced product" value={g6(p ? annualKg(p, p.productKgS) / 1e6 : null)} unit="kt per year" by="page" />
      <Row what="annual feed" value={g6(p ? annualKg(p, p.feedKgS) / 1e6 : null)} unit="kt per year" by="page" />
      <Quote line={log.hours} id="hours" />
    </Frame>
  );
}

function PotentialCard({ p, log, busy }: { p: Plant | null; log: ReturnType<typeof logSentences>; busy: boolean }): JSX.Element {
  return (
    <Frame id="potential" title="Example 2. The economic potential before any equipment (engine run)" busy={busy}
      arithmetic="the flow times the price times the hours; the revenue less the raw-material bill; the mass of product per mass of feed; the ratio of the two prices">
      <Row what={`price of the feed (${FEED}), ${p?.prices[FEED]?.kind ?? ""}`} value={g6(p?.prices[FEED]?.price)} unit="EUR/kg" by="engine" />
      <Row what={`price of the product (${PRODUCT}), ${p?.prices[PRODUCT]?.kind ?? ""}`} value={g6(p?.prices[PRODUCT]?.price)} unit="EUR/kg" by="engine" />
      <Row what="revenue" value={m6(p?.revenue)} unit="million EUR per year" by="engine" />
      <Row what="revenue formed from the product flow, its price and the hours" value={m6(p ? productRevenue(p) : null)} unit="million EUR per year" by="page" />
      <Row what="cost of raw materials" value={m6(p?.rawMaterials)} unit="million EUR per year" by="engine" />
      <Row what="cost of raw materials formed from the feed flow, its price and the hours" value={m6(p ? rawMaterialBill(p) : null)} unit="million EUR per year" by="page" />
      <Row what="economic potential, revenue less raw materials" value={m6(p?.potential)} unit="million EUR per year" by="engine" />
      <Row what="revenue less raw materials, formed by the page" value={m6(p ? potentialFromParts(p) : null)} unit="million EUR per year" by="page" />
      <Row what="potential after the utility bill" value={m6(p?.potentialUtilities)} unit="million EUR per year" by="engine" />
      <Row what="mass of priced product per mass of feed" value={g6(p ? pricedYield(p) : null)} unit="-" by="page" />
      <Row what="price of the feed over the price of the product (the yield at which the potential is zero)" value={g6(p ? thresholdYield(p) : null)} unit="-" by="page" />
      <Row what="fraction of the mass leaving the boundary that carries a price" value={g6(p ? pricedFraction(p) : null)} unit="-" by="page" />
      <Quote line={log.potential} id="potential" />
      <Quote line={log.potentialUtilities} id="potential-utilities" />
    </Frame>
  );
}

function HierarchyCard({ p, busy }: { p: Plant | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="levels" title="Example 3. The annual money at each level of the hierarchy, largest first (engine run)" busy={busy}
      arithmetic="the fixed capital over the project life; each amount over the raw-material bill; the total capital over the raw-material bill">
      {(p ? levels(p) : []).flatMap((l) => [
        <Row key={`${l.id}a`} what={l.label} value={m6(l.perYear)} unit="million EUR per year" by={l.from} />,
        <Row key={`${l.id}s`} what={`${l.label}, over the raw-material bill`} value={g4(p ? shareOfRaw(p, l.perYear) : null)} unit="-" by="page" />,
      ])}
      <Row what="total capital investment over one year of raw materials" value={g4(p ? capitalOverRaw(p) : null)} unit="-" by="page" />
    </Frame>
  );
}

function CapitalCard({ p, busy }: { p: Plant | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="capital" title="Example 4. What is bought once and what is paid every year (engine run)" busy={busy}
      arithmetic="the annual cost of manufacture over the total capital investment">
      <Row what="fixed capital investment" value={m6(p?.fixedCapital)} unit="million EUR" by="engine" />
      <Row what="working capital" value={m6(p?.workingCapital)} unit="million EUR" by="engine" />
      <Row what="total capital investment" value={m6(p?.totalCapital)} unit="million EUR" by="engine" />
      <Row what="cost of manufacture, without depreciation" value={m6(p?.operating)} unit="million EUR per year" by="engine" />
      <Row what="annual cost of manufacture as a multiple of the total capital" value={g6(p ? theta(p) : null)} unit="-" by="page" />
      <Row what="class of the estimate, accuracy band" value={p ? `${p.estimateClass}, ${p.accLo} % to +${p.accHi} %` : "\u2014"} unit="-" by="engine" />
    </Frame>
  );
}

function VerdictCard({ p, log, busy }: { p: Plant | null; log: ReturnType<typeof logSentences>; busy: boolean }): JSX.Element {
  return (
    <Frame id="verdict" title="Example 5. The investment decision of the plant (engine run)" busy={busy}
      arithmetic="the net present value less the part of it that comes from the credit on the loss years">
      <Row what="net present value" value={m6(p?.npv)} unit="million EUR" by="engine" />
      <Row what="discount rate" value={g4(p?.discountRate)} unit="-" by="engine" />
      <Row what="project life" value={g4(p?.projectLife)} unit="year" by="engine" />
      <Row what="internal rate of return" value={p ? (p.irr === null ? "none" : g6(p.irr)) : "\u2014"} unit="-" by="engine" />
      <Row what="discounted payback" value={p ? (p.discountedPayback === null ? "never within the life" : g4(p.discountedPayback)) : "\u2014"} unit="year" by="engine" />
      <Row what="loss years" value={g4(p?.lossYears)} unit="year" by="engine" />
      <Row what="part of the net present value that is the credit on the loss years" value={m6(p?.creditNpv)} unit="million EUR" by="engine" />
      <Row what="net present value without that credit" value={m6(p ? npvWithoutCredit(p) : null)} unit="million EUR" by="page" />
      <Quote line={log.irr} id="irr" />
      <Quote line={log.lossCredit} id="loss-credit" />
    </Frame>
  );
}

function VariantsTable(): JSX.Element {
  const label = (id: string): string => METHOD_TOOLS.find((m) => m.id === id)?.label ?? id;
  return (
    <Box p="xs" style={CARD} data-card="variants">
      <OriginMark of="page" note="the division and the remark on each case are the page's, written from the chapter" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="variants" style={{ minWidth: 560 }}>
          <Table.Thead><Table.Tr><Table.Th>decision</Table.Th><Table.Th>what it fixes</Table.Th><Table.Th>chapter</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {P2I_VARIANTS.map((v) => (
              <Table.Tr key={v.id} data-variant={v.id}>
                <Table.Td style={{ verticalAlign: "top" }}>{v.question}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.answer}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.chapters.map((c) => label(c)).join(", ")}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the problems ---------------------------------------------------------------------

const f2 = (v: number): string => v.toFixed(2);
const f1 = (v: number): string => v.toFixed(1);
const f0 = (v: number): string => Math.round(v).toLocaleString("en-US");

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const c = solveCapacity(), q = solvePotential(), m = solveMoney();
  const R = P2I_PROBLEM_DATA;
  return {
    1: {
      lines: [
        `Hours on stream: ${R.capacity.f} \u00d7 8760 = ${f0(c.hours)} h.  Annual production: ${R.capacity.mdot} kg/s \u00d7 3600 s/h \u00d7 ${f0(c.hours)} h = ${f0(c.tonnes)} t.`,
        `Revenue: ${f0(c.tonnes * 1000)} kg \u00d7 ${R.capacity.price} EUR/kg = ${f2(c.revenue / 1e6)} million EUR per year.`,
        `Three weeks are 504 h: the hours become ${f0(c.hoursShort)} and the revenue ${f2(c.revenueShort / 1e6)} million EUR, a fall in the ratio of the hours.`,
      ],
      error: "Multiplying the flow by the hours of a year without the stream factor counts the maintenance days as production.",
    },
    2: {
      lines: [
        `Annual factor: 3600 \u00d7 ${R.potential.f} \u00d7 8760 s per year of running.  Bill of raw material: ${f2(q.bill / 1e6)} million EUR; product ${f2(q.revenueProduct / 1e6)}; by-product ${f2(q.revenueBy / 1e6)}.`,
        `Economic potential: ${f2(q.revenueProduct / 1e6)} + ${f2(q.revenueBy / 1e6)} \u2212 ${f2(q.bill / 1e6)} = ${f2(q.potential / 1e6)} million EUR per year.`,
        `Zero potential with the by-product held: (${R.potential.feed.mdot} \u00d7 ${R.potential.feed.price} \u2212 ${R.potential.by.mdot} \u00d7 ${R.potential.by.price}) / ${R.potential.product.price} = ${f2(q.zeroAt)} kg/s.  The by-product earns ${f2(q.revenueBy / 1e6)} million EUR, more than the potential: without it the route loses money, so the by-product carries the decision.`,
      ],
      error: "Leaving the by-product out of the revenue because it is not the product gives a negative potential for a route that pays.",
    },
    3: {
      lines: [
        `Total capital: ${R.money.fixed} \u00d7 (1 + ${R.money.wcFraction}) = ${f2(m.tci)} million EUR.`,
        `Multiple: ${R.money.operating} / ${f2(m.tci)} = ${f2(m.theta)}: one year of operation costs about a third of the capital.  Yearly margin ${f2(m.margin)} million EUR, repaid over ${f1(m.years)} years.`,
        "A multiple of this size puts the weight on both lists: the capital estimate matters as much as the running cost, unlike a plant whose year of operation costs hundreds of times its capital.",
      ],
      error: "Taking the working capital as part of the fixed capital, or omitting it, moves the multiple and the repayment time.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed={<>the stream factor and the prices of each statement as given</>}
        arithmetic="the annual quantity, the economic potential and the multiple of the capital, evaluated on the numbers of each statement"
        note="the problems are on plants that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {P2I_PROBLEMS.map((p) => (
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

// ---- the chapter ------------------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function p2iBlocks(parts: {
  product: React.ReactNode; potential: React.ReactNode; levels: React.ReactNode; variants: React.ReactNode;
  capital: React.ReactNode; verdict: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: P2I_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("product", 1, bench(parts.product)),
    section("potential", 2, bench(parts.potential)),
    section("hierarchy", 3, bench(parts.levels), bench(parts.variants)),
    section("capital", 4, bench(parts.capital)),
    section("verdict", 5, bench(parts.verdict)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export interface P2IRuns { plant?: RunResult | null }

export function ProductToInvestmentTool({ results }: { results?: P2IRuns } = {}): JSX.Element {
  const live = results === undefined;
  const run = useMethodRun(live ? P2I_CASE : null, [], "", "choupoSolve");
  const r = live ? run.result : results?.plant;
  const p = plant(r);
  const log = logSentences(r);
  const busy = live && run.busy;

  const doc: LessonDoc = {
    form: "handbook",
    title: "From product to investment",
    question: P2I_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          The plant read here sells {g6(p ? annualKg(p, p.productKgS) / 1e6 : null)} kt of product a year for {m6(p?.revenue)} million EUR and
          buys raw materials for {m6(p?.rawMaterials)} million EUR: an economic potential of {m6(p?.potential)} million EUR per year,
          fixed before any equipment is chosen.
        </Text>
        <OriginMark of="engine" run={liveRun(P2I_CASE, busy, `open:${p?.potential ?? "-"}`)} />
      </Group>
    ),
    steps: P2I_STEPS,
    quiz: [],
    limits: P2I_LIMITS,
    blocks: p2iBlocks({
      product: <ProductCard p={p} log={log} busy={busy} />,
      potential: <>{p && <MassMoneyFigure p={p} />}<PotentialCard p={p} log={log} busy={busy} /></>,
      levels: <>{p && <LevelsFigure p={p} />}<HierarchyCard p={p} busy={busy} /></>,
      variants: <VariantsTable />,
      capital: <CapitalCard p={p} busy={busy} />,
      verdict: <VerdictCard p={p} log={log} busy={busy} />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="product-to-investment" doc={doc} />;
}

export default ProductToInvestmentTool;
