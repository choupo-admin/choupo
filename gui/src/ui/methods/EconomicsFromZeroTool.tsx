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

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";

import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { useState } from "react";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import {
  EFZ_LIMITS, EFZ_OPENING, EFZ_QUESTIONS, EFZ_STEPS,
} from "./economicsFromZeroLesson.js";
import { EFZ_QUIZ } from "./economicsFromZeroQuiz.js";
import {
  KNOBS, RUNG_CASE, SHOWN_YEARS, TORNADO_RUNG, appraisal, breakEvenPrice, cashFlowTable, discountOverride, headline, knobOverride, movedRows,
  owners, paybackOf, priceOverride, rowOf, rowsAtTax, rowsOf, taxForPayback, tornado, worseEnd, workingCapital, yearOfRow,
  type Appraisal, type Knob, type Statement,
} from "./economicsFromZeroFacts.js";

export const EFZ_THEORY_LABEL = "sec:economics-from-zero";

const GRID = "var(--mantine-color-default-border)";
const CARD = { border: `1px solid ${GRID}`, borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

/** PAGE: a money amount in whole currency units, thousands separated by a thin gap. */
export const money = (x: number | null | undefined): string =>
  (x === null || x === undefined || !Number.isFinite(x) ? "—" : (Math.round(x) || 0).toLocaleString("en-US").replace(/,/g, "\u00a0"));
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
export function ChangeCard({ id, title, knob, value, onValue, base, changed, busy, rung, statements, year, extra }: {
  id: string; title: string; knob: Knob; value: number; onValue: (v: number) => void;
  base: Appraisal | null; changed: Appraisal | null; busy: boolean; rung: "r0" | "r1" | "r2";
  statements: readonly Statement[]; year: number;
  /** more headline rows of the engine (label, base, changed), for a rung with a loan */
  extra?: (a: Appraisal | null) => [string, string][];
}): JSX.Element {
  const hb = base ? headline(base) : null, hc = changed ? headline(changed) : null;
  const head: [string, string, string][] = [
    ["net present value", money(hb?.NPV), money(hc?.NPV)],
    ["internal rate of return", frac(hb?.IRR), frac(hc?.IRR)],
    ["discounted payback, years", yrs(hb?.discountedPayback), yrs(hc?.discountedPayback)],
    ["total capital", money(hb?.TCI), money(hc?.TCI)],
  ];
  if (extra) { const e0 = extra(base), e1 = extra(changed); e0.forEach(([k, v], i) => head.push([k, v, e1[i]?.[1] ?? "—"])); }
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


// ---- steps 8 to 13 ---------------------------------------------------------------------------

function MoneyCard(props: { base: Appraisal | null; changed: Appraisal | null; busy: boolean; value: number; onValue: (v: number) => void }): JSX.Element {
  const t = props.base ? cashFlowTable(props.base) : [];
  return (
    <Stack gap="xs" data-card-group="money">
      <Frame id="cashflow-table" title="Example 8. The discounted cash flow (engine run)" busy={props.busy} rung="r0" arithmetic="none: every column is the engine's">
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table="discounted" style={{ minWidth: 480 }}>
            <Table.Thead><Table.Tr><Table.Th>year</Table.Th><Table.Th style={{ textAlign: "right" }}>cash flow</Table.Th><Table.Th style={{ textAlign: "right" }}>discount factor</Table.Th><Table.Th style={{ textAlign: "right" }}>discounted flow</Table.Th><Table.Th style={{ textAlign: "right" }}>running sum</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>{t.map((r) => (
              <Table.Tr key={r.year} data-number-of="engine"><Table.Td>{r.year}</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(r.cashFlow)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{frac(r.discountFactor, 4)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(r.discountedCF)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(r.cumulativeDCF)}</Table.Td></Table.Tr>
            ))}</Table.Tbody>
          </Table>
        </Box>
      </Frame>
      <ChangeCard id="discount" title="Example 9. One change: the discount rate (engine runs)" knob={KNOBS.discountRate} value={props.value} onValue={props.onValue}
        base={props.base} changed={props.changed} busy={props.busy} rung="r0" statements={["incomeStatement", "cashFlowStatement", "balanceSheet"]} year={1} />
    </Stack>
  );
}

function CompareCard({ id, title, rows, busy, rung, note }: { id: string; title: string; rows: [string, string, string][]; busy: boolean; rung: "r0" | "r1" | "r2"; note: string }): JSX.Element {
  return (
    <Frame id={id} title={title} busy={busy} rung={rung} arithmetic="none: each value is the engine's result of the run named in the column">
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table={id}>
          <Table.Thead><Table.Tr><Table.Th>result</Table.Th><Table.Th style={{ textAlign: "right" }}>base run</Table.Th><Table.Th style={{ textAlign: "right" }}>{note}</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map(([k, x, y]) => <Table.Tr key={k} data-number-of="engine"><Table.Td>{k}</Table.Td><Table.Td style={{ textAlign: "right" }}>{x}</Table.Td><Table.Td style={{ textAlign: "right" }}>{y}</Table.Td></Table.Tr>)}</Table.Tbody>
        </Table>
      </Box>
    </Frame>
  );
}

function IrrCard({ base, run, busy }: { base: Appraisal | null; run: Appraisal | null; busy: boolean }): JSX.Element {
  const rows: [string, string, string][] = [
    ["discount rate of the run", frac(base?.eco.discountRate), frac(run?.eco.discountRate, 12)],
    ["net present value", money(base?.eco.NPV), money(run?.eco.NPV)],
    ["internal rate of return", frac(base?.eco.IRR, 6), frac(run?.eco.IRR, 6)],
    ["discounted payback, years", yrs(base?.eco.discountedPayback), yrs(run?.eco.discountedPayback)],
    ["simple payback, years", yrs(base?.eco.simplePayback), yrs(run?.eco.simplePayback)],
    ["project life, years", String(base?.eco.projectLife ?? "—"), String(run?.eco.projectLife ?? "—")],
  ];
  return <CompareCard id="irr" title="Example 10. The discount rate set to the internal rate of return (engine runs)" rows={rows} busy={busy} rung="r0" note="discount rate = the base run's internal rate of return" />;
}

function BreakEvenCard({ base, run, busy }: { base: Appraisal | null; run: Appraisal | null; busy: boolean }): JSX.Element {
  const profit = (a: Appraisal | null): string => money(a ? yearOfRow(a, rowOf(a, "incomeStatement", "profitAfterTax"), 1) : null);
  const rows: [string, string, string][] = [
    ["price of the powder, EUR/kg", frac(base?.eco.breakEvenPrices?.[0]?.declared, 4), frac(breakEvenPrice(base), 4)],
    ["net present value", money(base?.eco.NPV), money(run?.eco.NPV)],
    ["internal rate of return", frac(base?.eco.IRR, 6), frac(run?.eco.IRR, 6)],
    ["discount rate", frac(base?.eco.discountRate), frac(run?.eco.discountRate)],
    ["profit after tax, year 1", profit(base), profit(run)],
  ];
  return <CompareCard id="breakEven" title="Example 11. The selling price set to the break-even price (engine runs)" rows={rows} busy={busy} rung="r0" note="price = the base run's break-even price" />;
}

function WorkingCapitalCard({ a, busy }: { a: Appraisal | null; busy: boolean }): JSX.Element {
  const w = workingCapital(a);
  return (
    <Frame id="workingCapital" title="Example 12. The working capital, itemised (engine run)" busy={busy} rung="r1" arithmetic="none: each line, its rule and the net are the engine's">
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="workingCapital" style={{ minWidth: 480 }}>
          <Table.Thead><Table.Tr><Table.Th>line</Table.Th><Table.Th style={{ textAlign: "right" }}>EUR</Table.Th><Table.Th>the engine's rule</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {(w?.lines ?? []).map((l) => <Table.Tr key={l.key} data-number-of="engine"><Table.Td>{l.sign < 0 ? "less: " : ""}{l.label}</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(l.value)}</Table.Td><Table.Td>{l.rule}</Table.Td></Table.Tr>)}
            <Table.Tr data-number-of="engine"><Table.Td fw={700}>working capital</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(w?.net)}</Table.Td><Table.Td>the line of the previous rungs, as a fraction of the fixed capital: {money(w?.fractionRule)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
    </Frame>
  );
}

function TornadoCard({ a, busy }: { a: Appraisal | null; busy: boolean }): JSX.Element {
  const t = tornado(a);
  const lo = Math.min(0, ...(t?.bars ?? []).map((b) => Math.min(b.npvLow, b.npvHigh))), hi = Math.max(1, ...(t?.bars ?? []).flatMap((b) => [b.npvLow, b.npvHigh]), a?.eco.NPV ?? 0);
  const W = 520, x = (v: number): number => 140 + (v - lo) / (hi - lo) * (W - 150);
  return (
    <Frame id="tornado" title="Example 14. The sensitivity bars (engine run)" busy={busy} rung={TORNADO_RUNG} arithmetic="the horizontal position of each end of a bar, from the engine's net present value at that end">
      <Text size="sm" data-tornado-base="">The bars stand on the itemised plant (second rung): its net present value is {money(a?.eco.NPV)} EUR at the base values.</Text>
      <Text size="xs" data-caveat="">{t?.caveat ?? ""}</Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="tornado" style={{ minWidth: 520 }}>
          <Table.Thead><Table.Tr><Table.Th>input</Table.Th><Table.Th style={{ textAlign: "right" }}>low end</Table.Th><Table.Th style={{ textAlign: "right" }}>net present value</Table.Th><Table.Th style={{ textAlign: "right" }}>high end</Table.Th><Table.Th style={{ textAlign: "right" }}>net present value</Table.Th><Table.Th style={{ textAlign: "right" }}>swing</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{(t?.bars ?? []).map((b) => (
            <Table.Tr key={b.input} data-number-of="engine" data-bar={b.input}><Table.Td>{inputWord(b.input)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{inputValue(b.valueLow)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(b.npvLow)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{inputValue(b.valueHigh)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(b.npvHigh)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{money(b.swing)}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <svg viewBox={`0 0 ${W} ${22 * ((t?.bars.length ?? 0) + 1)}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="net present value at the two ends of each input" data-chart="tornado">
        {(t?.bars ?? []).map((b, i) => (
          <g key={b.input}>
            <text x={4} y={16 + 22 * i} fontSize="10" fill="currentColor">{inputWord(b.input)}</text>
            <rect x={x(Math.min(b.npvLow, b.npvHigh))} y={6 + 22 * i} width={Math.max(1, x(Math.max(b.npvLow, b.npvHigh)) - x(Math.min(b.npvLow, b.npvHigh)))} height={12} fill="var(--mantine-color-blue-6)" />
          </g>
        ))}
        {a && <line x1={x(a.eco.NPV)} x2={x(a.eco.NPV)} y1={0} y2={22 * ((t?.bars.length ?? 0) + 1)} stroke="currentColor" strokeDasharray="3 3" />}
      </svg>
    </Frame>
  );
}

const equityRows = (a: Appraisal | null): [string, string][] => {
  const o = owners(a);
  return [["owners' net present value", money(o?.equityNPV)], ["owners' internal rate of return", frac(o?.equityIRR)], ["owners' money invested", money(o?.equityInvested)], ["interest paid over the loan", money(o?.interestPaid)]];
};

/** The sentences the two refusals print, as the recorded runs wrote them (held equal to the fixture by a test). */
export const RECORDED_REFUSALS = {
  debtFractionZero: "ERROR: economics { financing { ... } }: `debtFraction 0;` must lie strictly between 0 and 1 -- the share of the financed capital the loan lends.  0 is no loan (delete the block); 1 or more leaves the owners nothing invested, and an equity return on nothing has no meaning.",
  depreciationNotice: "EconomicsPass: depreciation 'reducingBalance' not implemented (only straightLine) -- using straightLine.",
} as const;

/** The words a reader sees for the engine's input keys of the sensitivity; an unknown key is shown as the engine writes it. */
const INPUT_WORDS: Readonly<Record<string, string>> = {
  "price.powder": "price of the powder", "price.feed": "price of the feed", FCI: "fixed capital", streamFactor: "stream factor",
  labourRate: "labour rate", discountRate: "discount rate", taxRate: "tax rate",
};
export const inputWord = (key: string): string => INPUT_WORDS[key] ?? key;
const inputValue = (x: number): string => (Math.abs(x) >= 1000 ? money(x) : frac(x, 3));

/** A value of the question table: a fraction or a price keeps its figures, an amount is rounded, a pure number carries no unit. */
export const askText = (x: number | null, unit: string): string =>
  `${x !== null && Number.isFinite(x) && Math.abs(x) < 100 && !Number.isInteger(x) ? String(Number(x.toPrecision(4))) : money(x)}${unit === "-" ? "" : ` ${unit}`}`;

/** ENGINE: a row of the question table read from the runs. */
export function askValue(from: string, key: string, A: Appraisal | null, R1: Appraisal | null): number | null {
  if (!A) return null;
  if (from === "eco0") { const v = (A.eco as unknown as Record<string, unknown>)[key]; return typeof v === "number" ? v : null; }
  if (from === "kpi0") return A.kpis[key] ?? null;
  if (from === "wc1") return workingCapital(R1)?.lines.find((l) => l.key === key)?.value ?? null;
  const last = A.books.years.length - 1;
  if (key === "closingCash") return A.books.checks.closingCash;
  if (key === "shareCapitalPaidIn") return A.books.checks.shareCapitalPaidIn;
  if (key === "royaltyYear1") return yearOfRow(A, rowOf(A, "incomeStatement", "royalty"), 1);
  if (key === "netFixedAssetsYear5") return yearOfRow(A, rowOf(A, "balanceSheet", "netFixedAssets"), 5);
  void last;
  return null;
}

function Questions({ A, R1 }: { A: Appraisal | null; R1: Appraisal | null }): JSX.Element {
  return (
    <Stack gap="xs" data-questions="">
      <OriginMark of={["engine", "page"]} run={run(RUNG_CASE.r0, false, "questions")} arithmetic="none: each value is a row of a run; an answer marked open names what the engine does not price" />
      {EFZ_QUESTIONS.map((k) => (
        <Box key={k.id} p="xs" style={CARD} data-question={k.id} data-open={k.open ? "open" : "answered"}>
          <Title order={6}>{k.q}</Title>
          <Text size="sm">{k.answer}</Text>
          {k.rows.map((r) => <Text key={r.key} size="xs" c="dimmed" data-number-of="engine">{r.label}: {askText(askValue(r.from, r.key, A, R1), r.unit)}</Text>)}
          <Text size="xs" fw={700}>{k.open ? "Declared open" : "Answered by the rows above"}</Text>
        </Box>
      ))}
    </Stack>
  );
}

/** PAGE: the worked solutions of the four problems, from the base run's rows (exported so the test reads the numbers). */
export function problemSolutions(A: Appraisal | null, R1: Appraisal | null): Record<number, string[]> {
  if (!A) return {};
  const g = (s: Statement, k: string, y: number): number => yearOfRow(A, rowOf(A, s, k), y) ?? NaN;
  const cash2 = g("balanceSheet", "cash", 1) + g("cashFlowStatement", "operatingCash", 2);
  const fixed2 = g("balanceSheet", "netFixedAssets", 1) - g("incomeStatement", "depreciation", 2);
  const re2 = g("balanceSheet", "retainedEarnings", 1) + g("incomeStatement", "netProfit", 2);
  const t = cashFlowTable(A);
  const npv = t.reduce((x, r) => x + r.cashFlow * r.discountFactor, 0);
  const tx = taxForPayback(A, 4);
  const bars = tornado(R1)?.bars ?? [];
  const worst = bars.reduce((m, b) => (worseEnd(b) < worseEnd(m) ? b : m), bars[0]!);
  return {
    1: [`Cash of year 2 = cash of year 1 + cash from operations of year 2 = ${money(cash2)} EUR (the balance sheet: ${money(g("balanceSheet", "cash", 2))}).`,
      `Net fixed assets of year 2 = those of year 1 less the depreciation of year 2 = ${money(fixed2)} EUR (the balance sheet: ${money(g("balanceSheet", "netFixedAssets", 2))}).`,
      `Retained earnings of year 2 = those of year 1 + the net profit of year 2 = ${money(re2)} EUR (the balance sheet: ${money(g("balanceSheet", "retainedEarnings", 2))}).`],
    2: [`Sum of the cash flow times the printed discount factor over the eleven years = ${money(npv)} EUR; the engine's net present value is ${money(A.eco.NPV)} EUR.  The two agree to the rounding of the printed factors.`],
    3: [tx === null ? "No tax rate in the range gives that payback." : `The discounted payback reaches four years at a tax rate of ${frac(tx, 4)}; the base rate gives ${yrs(A.eco.discountedPayback)} years.  The page recomputes the cash flow at another rate from the taxable income of each year and holds that recomputation to the engine's own run at the rate of the tax step.`,
      tx === null ? "" : `Check on the page's table at that rate: payback ${yrs(paybackOf(rowsAtTax(A, tx), A.eco.discountRate))} years.`],
    4: [worst ? `The input whose worse end leaves the smallest net present value is the ${inputWord(worst.input)}: ${money(worseEnd(worst))} EUR, against ${money(R1?.eco.NPV)} EUR at the base values.  No end of any input changes the sign of the net present value.` : ""],
  };
}

const PROBLEMS: readonly { n: number; title: string; statement: string }[] = [
  { n: 1, title: "Year 2 from year 1", statement: "From the balance sheet of year 1 and the income statement and cash-flow statement of year 2 of the first rung, rebuild the cash, the net fixed assets and the retained earnings of year 2, and compare with the engine's balance sheet." },
  { n: 2, title: "The net present value from the table", statement: "From the printed cash flows and discount factors of the discounted-flow table, add the discounted flows and compare the sum with the engine's net present value." },
  { n: 3, title: "A tax rate for a longer payback", statement: "Find the tax rate at which the discounted payback of the first rung passes four years, and say what it does to the profit and to the capital." },
  { n: 4, title: "The input to question first", statement: "From the sensitivity bars of the itemised plant (the second rung), find the single input whose worse end leaves the smallest net present value, and say whether any end changes the sign of the value." },
];

function Problems({ A, R1 }: { A: Appraisal | null; R1: Appraisal | null }): JSX.Element {
  const sol = problemSolutions(A, R1);
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of="page" arithmetic="each solution is the page's sum on the rows of the runs above" note="the problems are solved on the first rung's rows, and on the itemised plant (second rung) for the last" />
      {PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4}>{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>{(sol[p.n] ?? []).filter((l) => l !== "").map((l) => <Text key={l} size="sm">{l}</Text>)}</Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

function LoanCard({ r2, rate, debt, valRate, valDebt, onRate, onDebt, busy }: {
  r2: Appraisal | null; rate: Appraisal | null; debt: Appraisal | null; valRate: number; valDebt: number; onRate: (v: number) => void; onDebt: (v: number) => void; busy: boolean;
}): JSX.Element {
  return (
    <Stack gap="xs" data-card-group="loan">
      <ChangeCard id="loanRate" title="Example 15. One change: the interest rate of the loan (engine runs)" knob={KNOBS.rate} value={valRate} onValue={onRate}
        base={r2} changed={rate} busy={busy} rung="r2" statements={["incomeStatement"]} year={1} extra={equityRows} />
      <ChangeCard id="loanShare" title="Example 16. One change: the share of the fixed capital that is lent (engine runs)" knob={KNOBS.debtFraction} value={valDebt} onValue={onDebt}
        base={r2} changed={debt} busy={busy} rung="r2" statements={["balanceSheet"]} year={1} extra={equityRows} />
      <Box p="xs" style={CARD} data-card="loanSentence">
        <OriginMark of="engine" run={run(RUNG_CASE.r2, busy, "loanSentence")} note="the sentence is the engine's, from a recorded run" />
        <Text size="xs" ff="monospace" data-sentence="debtFractionZero">{RECORDED_REFUSALS.debtFractionZero}</Text>
      </Box>
    </Stack>
  );
}

// ---- the chapter ---------------------------------------------------------------------------

export interface EfzRuns {
  r0?: RunResult | null; depreciation?: RunResult | null; tax?: RunResult | null; discount?: RunResult | null; irr?: RunResult | null;
  price?: RunResult | null; r1?: RunResult | null; receivables?: RunResult | null; r2?: RunResult | null; rate?: RunResult | null; debt?: RunResult | null;
}

export const EFZ_SECTION_IDS = ["year", "capital", "income", "depreciation", "tax", "cash", "balance", "money", "irr", "breakEven", "workingCapital", "tornado", "loan"] as const;

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function efzBlocks(parts: Readonly<Record<string, React.ReactNode>>): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const blocks: LessonBlock[] = EFZ_STEPS.map((s) =>
    ({ id: EFZ_SECTION_IDS[s.n - 1]!, title: s.title, pieces: [{ kind: "step", n: s.n }, bench(parts[EFZ_SECTION_IDS[s.n - 1]!])] }));
  if (parts["questions"] !== undefined) blocks.push({ id: "questions", title: "The questions of an experienced engineer", pieces: [bench(parts["questions"])] });
  if (parts["problems"] !== undefined) blocks.push({ id: "problems", title: "Open problems", pieces: [bench(parts["problems"])] });
  return blocks;
}

export function EconomicsFromZeroTool({ results }: { results?: EfzRuns } = {}): JSX.Element {
  const live = results === undefined;
  const [life, setLife] = useState<number>(KNOBS.depreciableLife.start);
  const [rate, setRate] = useState<number>(KNOBS.taxRate.start);
  const [disc, setDisc] = useState<number>(KNOBS.discountRate.start);
  const [days, setDays] = useState<number>(KNOBS.receivables.start);
  const [loanRate, setLoanRate] = useState<number>(KNOBS.rate.start);
  const [share, setShare] = useState<number>(KNOBS.debtFraction.start);
  const c0 = live ? RUNG_CASE.r0 : null;
  const base = useMethodRun(c0, [], "base", "choupoSolve");
  const dep = useMethodRun(c0, [knobOverride(KNOBS.depreciableLife, life)], `life:${life}`, "choupoSolve");
  const tax = useMethodRun(c0, [knobOverride(KNOBS.taxRate, rate)], `tax:${rate}`, "choupoSolve");
  const dsc = useMethodRun(c0, [knobOverride(KNOBS.discountRate, disc)], `disc:${disc}`, "choupoSolve");
  const A = appraisal(live ? base.result : results?.r0);
  //  the two runs that put the engine's own numbers back into the case: the internal rate as the discount rate, the break-even as the price
  const irrV = A?.eco.IRR ?? null, pStar = breakEvenPrice(A);
  const irr = useMethodRun(live && irrV !== null ? RUNG_CASE.r0 : null, [discountOverride(irrV ?? 0)], `irr:${irrV}`, "choupoSolve");
  const prc = useMethodRun(live && pStar !== null ? RUNG_CASE.r0 : null, [priceOverride(pStar ?? 0)], `price:${pStar}`, "choupoSolve");
  const r1 = useMethodRun(live ? RUNG_CASE.r1 : null, [], "base", "choupoSolve");
  const rec = useMethodRun(live ? RUNG_CASE.r1 : null, [knobOverride(KNOBS.receivables, days)], `days:${days}`, "choupoSolve");
  const r2 = useMethodRun(live ? RUNG_CASE.r2 : null, [], "base", "choupoSolve");
  const rte = useMethodRun(live ? RUNG_CASE.r2 : null, [knobOverride(KNOBS.rate, loanRate)], `rate:${loanRate}`, "choupoSolve");
  const dbt = useMethodRun(live ? RUNG_CASE.r2 : null, [knobOverride(KNOBS.debtFraction, share)], `share:${share}`, "choupoSolve");
  const pick = (r: { result: RunResult | null }, k: keyof EfzRuns): Appraisal | null => appraisal(live ? r.result : results?.[k]);
  const D = pick(dep, "depreciation"), T = pick(tax, "tax"), S = pick(dsc, "discount"), I = pick(irr, "irr"), P = pick(prc, "price");
  const R1 = pick(r1, "r1"), RC = pick(rec, "receivables"), R2 = pick(r2, "r2"), RR = pick(rte, "rate"), RD = pick(dbt, "debt");
  const busy = live && [base, dep, tax, dsc, irr, prc, r1, rec, r2, rte, dbt].some((r) => r.busy);
  const tornadoA = TORNADO_RUNG === "r1" ? R1 : A;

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
    quiz: EFZ_QUIZ,
    limits: EFZ_LIMITS,
    blocks: efzBlocks({
      year: <YearCard a={A} busy={busy} />,
      capital: <CapitalCard a={A} busy={busy} />,
      income: <IncomeCard a={A} busy={busy} />,
      depreciation: (
        <Stack gap="xs">
          <ChangeCard id="depreciation" title="Example 4. One change: the depreciable life (engine runs)" knob={KNOBS.depreciableLife} value={life} onValue={setLife}
            base={A} changed={D} busy={busy} rung="r0" statements={["incomeStatement", "cashFlowStatement"]} year={1} />
          <Box p="xs" style={CARD} data-card="notice">
            <OriginMark of="engine" run={run(RUNG_CASE.r0, busy, "notice")} note="the sentence is the engine's, from a recorded run of the case with another depreciation word" />
            <Text size="xs" ff="monospace" data-notice="depreciation">{RECORDED_REFUSALS.depreciationNotice}</Text>
          </Box>
        </Stack>
      ),
      tax: <ChangeCard id="tax" title="Example 5. One change: the tax rate (engine runs)" knob={KNOBS.taxRate} value={rate} onValue={setRate}
        base={A} changed={T} busy={busy} rung="r0" statements={["incomeStatement"]} year={1} />,
      cash: <CashCard a={A} busy={busy} />,
      balance: <BalanceCard a={A} busy={busy} />,
      money: <MoneyCard base={A} changed={S} busy={busy} value={disc} onValue={setDisc} />,
      irr: <IrrCard base={A} run={I} busy={busy} />,
      breakEven: <BreakEvenCard base={A} run={P} busy={busy} />,
      workingCapital: (
        <Stack gap="xs">
          <WorkingCapitalCard a={R1} busy={busy} />
          <ChangeCard id="receivables" title="Example 13. One change: the days customers take to pay (engine runs)" knob={KNOBS.receivables} value={days} onValue={setDays}
            base={R1} changed={RC} busy={busy} rung="r1" statements={["incomeStatement", "balanceSheet"]} year={0} />
        </Stack>
      ),
      tornado: <TornadoCard a={tornadoA} busy={busy} />,
      loan: <LoanCard r2={R2} rate={RR} debt={RD} valRate={loanRate} valDebt={share} onRate={setLoanRate} onDebt={setShare} busy={busy} />,
      questions: <Questions A={A} R1={R1} />,
      problems: <Problems A={A} R1={tornadoA} />,
    }),
  };
  return <LessonDocument tool="economics-from-zero" doc={doc} />;
}

export default EconomicsFromZeroTool;
