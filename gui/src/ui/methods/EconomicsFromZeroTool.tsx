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
  EconomicsFromZeroTool -- the chapter "The books of a plant, from zero" (tool
  id `economics-from-zero`; BACKLOG C525), in the handbook form
  (lessonDocument.tsx).

  THE TASK, in one sentence: read the three statements of one plant year by
  year and change one number at a time to see which rows move.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Every account is a row the
  engine publishes (key, label, help sentence, values); the page draws them and
  types no account name.  The difference of two runs, the discounted cash flow
  of a year and the stacks of the chart are the page's arithmetic, marked so.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";

import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { useState } from "react";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import {
  EFZ_LIMITS, EFZ_OPENING, EFZ_STEPS,
} from "./economicsFromZeroLesson.js";
import {
  KNOBS, RUNG_CASE, SHOWN_YEARS, appraisal, headline, knobOverride, movedRows, rowOf, rowsOf, yearOfRow,
  type Appraisal, type Knob, type Statement,
} from "./economicsFromZeroFacts.js";

export const EFZ_THEORY_LABEL = "sec:economics-from-zero";

const GRID = "var(--mantine-color-default-border)";
const CARD = { border: `1px solid ${GRID}`, borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

/** PAGE: a money amount in whole currency units, thousands separated by a thin gap. */
export const money = (x: number | null | undefined): string =>
  (x === null || x === undefined || !Number.isFinite(x) ? "—" : Math.round(x).toLocaleString("en-US").replace(/,/g, " "));
export const frac = (x: number | null | undefined, p = 4): string => (x === null || x === undefined || !Number.isFinite(x) ? "—" : x.toFixed(p));
const yrs = (x: number | null | undefined): string => (x === null || x === undefined ? "none" : x.toFixed(2));

const run = (c: string, busy: boolean, key: string): EngineRun => ({ mode: "live", case: c, busy, runKey: key });

function Frame({ id, title, busy, rung, arithmetic, children }: {
  id: string; title: string; busy: boolean; rung: "r0" | "r1" | "r2"; arithmetic: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id} data-rung={rung}>
      <Title order={5}>{title}</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the case</Text></Group>}
      <OriginMark of="engine" run={run(RUNG_CASE[rung], busy, id)} note="the values marked engine are the rows and results of the run" />
      <OriginMark of="page" arithmetic={arithmetic} note="every difference and sum marked page is the page's arithmetic on the engine's numbers" />
      {children}
    </Box>
  );
}

/** One statement, accounts down and the shown years across, each account with the engine's sentence. */
export function StatementTable({ a, s, years = SHOWN_YEARS, keys }: {
  a: Appraisal | null; s: Statement; years?: readonly number[]; keys?: readonly string[];
}): JSX.Element {
  const rows = a ? rowsOf(a, s).filter((r) => keys === undefined || keys.includes(r.key)) : [];
  return (
    <Box style={SCROLL}>
      <Table withTableBorder withColumnBorders fz="xs" data-table={s} style={{ minWidth: 520 }}>
        <Table.Thead><Table.Tr>
          <Table.Th>account (the engine's label)</Table.Th>
          {years.map((y) => <Table.Th key={y} style={{ textAlign: "right" }}>year {y}</Table.Th>)}
          <Table.Th>the engine's sentence</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((r) => (
            <Table.Tr key={r.key} data-account={r.key} data-number-of="engine">
              <Table.Td fw={r.subtotal ? 700 : undefined}>{r.label}</Table.Td>
              {years.map((y) => <Table.Td key={y} style={{ textAlign: "right" }}>{money(a ? yearOfRow(a, r, y) : null)}</Table.Td>)}
              <Table.Td style={{ minWidth: 220 }}>{r.help}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

/** Two runs of one rung that differ in one knob: the knob, the headline numbers, and every row that moved, in each statement. */
export function ChangeCard({ id, title, knob, value, onValue, base, changed, busy, rung, statements, year }: {
  id: string; title: string; knob: Knob; value: number; onValue: (v: number) => void;
  base: Appraisal | null; changed: Appraisal | null; busy: boolean; rung: "r0" | "r1" | "r2";
  statements: readonly Statement[]; year: number;
}): JSX.Element {
  const hb = base ? headline(base) : null, hc = changed ? headline(changed) : null;
  const head: [string, string, string][] = [
    ["net present value", money(hb?.NPV), money(hc?.NPV)],
    ["internal rate of return", frac(hb?.IRR), frac(hc?.IRR)],
    ["discounted payback, years", yrs(hb?.discountedPayback), yrs(hc?.discountedPayback)],
    ["total capital", money(hb?.TCI), money(hc?.TCI)],
  ];
  return (
    <Frame id={id} title={title} busy={busy} rung={rung}
      arithmetic={`the changed run's value less the base run's value of each row, in year ${year}; a row is listed when it differs in any year`}>
      <Box maw={360} my={6}><KnobSlider knob={{ id: knob.id, label: knob.label, min: knob.min, max: knob.max, step: knob.step, unit: knob.unit, why: knob.why }}
        value={value} onChange={onValue} showWhy /></Box>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table={`${id}-headline`}>
          <Table.Thead><Table.Tr><Table.Th>appraisal</Table.Th><Table.Th style={{ textAlign: "right" }}>base</Table.Th><Table.Th style={{ textAlign: "right" }}>changed</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{head.map(([k, x, y]) => (
            <Table.Tr key={k} data-number-of="engine"><Table.Td>{k}</Table.Td><Table.Td style={{ textAlign: "right" }}>{x}</Table.Td><Table.Td style={{ textAlign: "right" }}>{y}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      {statements.map((s) => {
        const mv = base && changed ? movedRows(base, changed, s, year) : [];
        return (
          <Box key={s} style={SCROLL} mt={6}>
            <Table withTableBorder withColumnBorders fz="xs" data-table={`${id}-${s}`} style={{ minWidth: 520 }}>
              <Table.Thead><Table.Tr>
                <Table.Th>rows that moved in the {s === "incomeStatement" ? "income statement" : s === "balanceSheet" ? "balance sheet" : "cash-flow statement"}</Table.Th>
                <Table.Th style={{ textAlign: "right" }}>base, year {year}</Table.Th><Table.Th style={{ textAlign: "right" }}>changed</Table.Th>
                <Table.Th style={{ textAlign: "right" }}>difference</Table.Th><Table.Th style={{ textAlign: "right" }}>years</Table.Th><Table.Th>the engine's sentence</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {mv.length === 0 && <Table.Tr><Table.Td colSpan={6} data-moved-none="">no row of this statement differs between the two runs</Table.Td></Table.Tr>}
                {mv.map((r) => (
                  <Table.Tr key={r.key} data-moved={r.key} data-number-of="page">
                    <Table.Td>{r.label}</Table.Td>
                    <Table.Td style={{ textAlign: "right" }}>{money(r.base)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(r.changed)}</Table.Td>
                    <Table.Td style={{ textAlign: "right" }}>{money(r.delta)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{r.years}</Table.Td>
                    <Table.Td style={{ minWidth: 200 }}>{r.help}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Box>
        );
      })}
    </Frame>
  );
}

// ---- the cards of the steps ------------------------------------------------------------------

function YearCard({ a, busy }: { a: Appraisal | null; busy: boolean }): JSX.Element {
  const p = a?.eco.priceOrigins ?? [];
  const bills: [string, string][] = [["raw materials", "C_RM"], ["operating labour", "C_OL"], ["utilities", "C_UT"]];
  return (
    <Frame id="year" title="Example 1. A year of operation (engine run)" busy={busy} rung="r0" arithmetic="the revenue less the raw-material bill">
      <Table withTableBorder withColumnBorders fz="xs" data-table="year">
        <Table.Tbody>
          <Table.Tr data-number-of="engine"><Table.Td>{rowOf(a ?? NONE, "incomeStatement", "revenue")?.label ?? "revenue"}</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(a?.eco.revenue)}</Table.Td><Table.Td>EUR/yr</Table.Td></Table.Tr>
          {bills.map(([k, key]) => <Table.Tr key={key} data-number-of="engine"><Table.Td>bill of {k}</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(a?.kpis[key])}</Table.Td><Table.Td>EUR/yr</Table.Td></Table.Tr>)}
          <Table.Tr data-number-of="engine"><Table.Td>revenue less raw materials, as the run prints it</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(a?.kpis["grossMargin_RM"])}</Table.Td><Table.Td>EUR/yr</Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
      <Box style={SCROLL} mt={6}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="prices" style={{ minWidth: 480 }}>
          <Table.Thead><Table.Tr><Table.Th>stream</Table.Th><Table.Th>role</Table.Th><Table.Th style={{ textAlign: "right" }}>price</Table.Th><Table.Th>unit</Table.Th><Table.Th>kind</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{p.map((o) => (
            <Table.Tr key={o.name} data-number-of="engine"><Table.Td>{o.name}</Table.Td><Table.Td>{o.role}</Table.Td><Table.Td style={{ textAlign: "right" }}>{o.price}</Table.Td><Table.Td>{o.unit}</Table.Td><Table.Td>{o.kind}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
    </Frame>
  );
}
const NONE = { eco: {}, books: { incomeStatement: [], balanceSheet: [], cashFlowStatement: [], years: [] }, kpis: {} } as unknown as Appraisal;

function CapitalCard({ a, busy }: { a: Appraisal | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="capital" title="Example 2. The capital and the first balance sheet (engine run)" busy={busy} rung="r0" arithmetic="none: the capital and each row are the engine's">
      <Table withTableBorder withColumnBorders fz="xs" data-table="capital">
        <Table.Tbody>
          {([["fixed capital", a?.eco.FCI], ["working capital", a?.eco.WC], ["total capital", a?.eco.TCI]] as const).map(([k, v]) => (
            <Table.Tr key={k} data-number-of="engine"><Table.Td>{k}</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(v)}</Table.Td><Table.Td>EUR</Table.Td></Table.Tr>))}
        </Table.Tbody>
      </Table>
      <Box mt={6}><StatementTable a={a} s="balanceSheet" years={[0]}
        keys={["fixedAssetsAtCost", "netFixedAssets", "undividedWorkingCapital", "totalAssets", "totalLiabilities", "shareCapital", "totalEquity", "totalLiabilitiesAndEquity", "difference"]} /></Box>
    </Frame>
  );
}

function IncomeCard({ a, busy }: { a: Appraisal | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="income" title="Example 3. The income statement (engine run)" busy={busy} rung="r0" arithmetic="none: every account is a row of the engine">
      <StatementTable a={a} s="incomeStatement" />
      <Text size="xs" c="dimmed" mt={4} data-row-count="">{a ? `${rowsOf(a, "incomeStatement").length} accounts, as the engine publishes them` : ""}</Text>
    </Frame>
  );
}

function CashCard({ a, busy }: { a: Appraisal | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="cash" title="Example 6. The cash-flow statement (engine run)" busy={busy} rung="r0" arithmetic="none: every account is a row of the engine">
      <StatementTable a={a} s="cashFlowStatement" />
    </Frame>
  );
}

/** PAGE: the stacks of the chart: what the plant owns (book value of the plant, working capital and land, cash) beside what funds it. */
export function stacks(a: Appraisal): { year: number; owns: { fixed: number; working: number; cash: number }; funds: { liabilities: number; capital: number; retained: number } }[] {
  const g = (k: string, i: number): number => rowOf(a, "balanceSheet", k)?.values[i] ?? 0;
  return a.books.years.map((year, i) => ({
    year,
    owns: { fixed: g("netFixedAssets", i) + g("land", i), working: g("rawMaterialStock", i) + g("processInventory", i) + g("productStock", i) + g("receivables", i) + g("operatingCashReserve", i) + g("undividedWorkingCapital", i), cash: g("cash", i) },
    funds: { liabilities: g("totalLiabilities", i), capital: g("shareCapital", i), retained: g("retainedEarnings", i) },
  }));
}

function BalanceCard({ a, busy }: { a: Appraisal | null; busy: boolean }): JSX.Element {
  const st = a ? stacks(a) : [];
  const top = Math.max(1, ...st.flatMap((s) => [s.owns.fixed + s.owns.working + s.owns.cash, s.funds.liabilities + s.funds.capital + s.funds.retained]));
  const W = 560, H = 170, bw = 20, gap = (W - 40) / Math.max(1, st.length);
  const seg = (x: number, y0: number, h: number, c: string, k: string): JSX.Element => <rect key={`${k}${x}`} x={x} y={H - 20 - (y0 + h) / top * (H - 30)} width={bw} height={Math.max(0, h) / top * (H - 30)} fill={c} />;
  const c = a?.books.checks;
  return (
    <Frame id="balance" title="Example 7. The balance sheet over the years (engine run)" busy={busy} rung="r0" arithmetic="the stacks of the chart: the book value of the plant, the working capital and the cash against the liabilities, the share capital and the retained earnings">
      <StatementTable a={a} s="balanceSheet" />
      <Box style={SCROLL} mt={6}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="stacked assets beside liabilities and equity, for each year" data-chart="balance" style={{ maxWidth: W }}>
          {st.map((s, i) => {
            const x = 30 + i * gap;
            return (
              <g key={s.year}>
                {seg(x, 0, s.owns.fixed, "var(--mantine-color-blue-6)", "f")}{seg(x, s.owns.fixed, s.owns.working, "var(--mantine-color-orange-6)", "w")}{seg(x, s.owns.fixed + s.owns.working, s.owns.cash, "var(--mantine-color-teal-6)", "c")}
                {seg(x + bw + 2, 0, s.funds.liabilities, "var(--mantine-color-red-6)", "l")}{seg(x + bw + 2, s.funds.liabilities, s.funds.capital, "var(--mantine-color-gray-6)", "k")}{seg(x + bw + 2, s.funds.liabilities + s.funds.capital, s.funds.retained, "var(--mantine-color-violet-6)", "r")}
                <text x={x + bw} y={H - 6} fontSize="9" textAnchor="middle" fill="currentColor">{s.year}</text>
              </g>
            );
          })}
        </svg>
        <Text size="xs" c="dimmed" data-chart-key="">left bar of each year: book value of the plant (blue), working capital (orange), cash (teal); right bar: liabilities (red), share capital (grey), retained earnings (violet)</Text>
      </Box>
      <Table withTableBorder withColumnBorders fz="xs" mt={6} data-table="identities">
        <Table.Tbody>
          <Table.Tr data-number-of="engine"><Table.Td>worst difference of the identities the engine checks</Table.Td><Table.Td style={{ textAlign: "right" }}>{c ? c.worstError.toExponential(1) : "—"}</Table.Td><Table.Td>{c ? `${c.worstIdentity}, year ${c.worstYear}` : ""}</Table.Td></Table.Tr>
          <Table.Tr data-number-of="engine"><Table.Td>closing cash of the last year</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(c?.closingCash)}</Table.Td><Table.Td>EUR</Table.Td></Table.Tr>
          <Table.Tr data-number-of="engine"><Table.Td>share capital paid in</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(c?.shareCapitalPaidIn)}</Table.Td><Table.Td>EUR</Table.Td></Table.Tr>
        </Table.Tbody>
      </Table>
    </Frame>
  );
}

// ---- the chapter ---------------------------------------------------------------------------

export interface EfzRuns { r0?: RunResult | null; depreciation?: RunResult | null; tax?: RunResult | null }

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function efzBlocks(parts: Readonly<Record<string, React.ReactNode>>): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number): LessonBlock =>
    ({ id, title: EFZ_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, bench(parts[id])] });
  return EFZ_STEPS.map((s) => section(["year", "capital", "income", "depreciation", "tax", "cash", "balance", "workingCapital", "money", "irr", "breakEven", "loan"][s.n - 1]!, s.n));
}

export function EconomicsFromZeroTool({ results }: { results?: EfzRuns } = {}): JSX.Element {
  const live = results === undefined;
  const [life, setLife] = useState<number>(KNOBS.depreciableLife.start);
  const [rate, setRate] = useState<number>(KNOBS.taxRate.start);
  const base = useMethodRun(live ? RUNG_CASE.r0 : null, [], "base", "choupoSolve");
  const dep = useMethodRun(live ? RUNG_CASE.r0 : null, [knobOverride(KNOBS.depreciableLife, life)], `life:${life}`, "choupoSolve");
  const tax = useMethodRun(live ? RUNG_CASE.r0 : null, [knobOverride(KNOBS.taxRate, rate)], `tax:${rate}`, "choupoSolve");
  const A = appraisal(live ? base.result : results?.r0);
  const D = appraisal(live ? dep.result : results?.depreciation);
  const T = appraisal(live ? tax.result : results?.tax);
  const busy = live && (base.busy || dep.busy || tax.busy);

  const doc: LessonDoc = {
    form: "handbook",
    title: "The books of a plant, from zero",
    question: EFZ_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          The plant earns {money(A?.eco.revenue)} EUR a year from sales and, on a total capital of {money(A?.eco.TCI)} EUR, has a net present value of {money(A?.eco.NPV)} EUR at its discount rate.
        </Text>
        <OriginMark of="engine" run={run(RUNG_CASE.r0, busy, `open:${A?.eco.NPV ?? "-"}`)} />
      </Group>
    ),
    steps: EFZ_STEPS,
    quiz: [],
    limits: EFZ_LIMITS,
    blocks: efzBlocks({
      year: <YearCard a={A} busy={busy} />,
      capital: <CapitalCard a={A} busy={busy} />,
      income: <IncomeCard a={A} busy={busy} />,
      depreciation: <ChangeCard id="depreciation" title="Example 4. One change: the depreciable life (engine runs)" knob={KNOBS.depreciableLife} value={life} onValue={setLife}
        base={A} changed={D} busy={busy} rung="r0" statements={["incomeStatement", "cashFlowStatement"]} year={1} />,
      tax: <ChangeCard id="tax" title="Example 5. One change: the tax rate (engine runs)" knob={KNOBS.taxRate} value={rate} onValue={setRate}
        base={A} changed={T} busy={busy} rung="r0" statements={["incomeStatement"]} year={1} />,
      cash: <CashCard a={A} busy={busy} />,
      balance: <BalanceCard a={A} busy={busy} />,
    }),
  };
  return <LessonDocument tool="economics-from-zero" doc={doc} />;
}

export default EconomicsFromZeroTool;
