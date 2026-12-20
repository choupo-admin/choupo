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
  economicsFromZeroFacts -- what the chapter "The books of a plant, from zero"
  reads from the engine, and the page's arithmetic on it.

  THE WITNESS (three rungs of one ladder, tutorials/steady/economics)
    r0  economics04_building_royalty_breakeven  one spray dryer in a building:
        the appraisal, the three statements, three working-capital methods;
    r1  economics05_books_working_capital       r0 with ONE block changed: the
        working capital itemised;
    r2  economics05b_books_with_loan            r1 with ONE block added: a loan.
  Each run publishes `economics` (the appraisal and, in `books`, the income
  statement, the balance sheet and the cash-flow statement as rows with the
  engine's own key, label and help sentence) and `kpis.economics`.

  NO ACCOUNT NAME, ACCOUNT VALUE OR DEFINITION OF AN ACCOUNT IS TYPED HERE.  A
  statement is drawn from the engine's rows.  The page's arithmetic is two
  functions: `movedRows` (the difference of two runs, row by row) and
  `cashFlowDiscounted` (one year's discounted flow), each marked `page` where drawn.
\*---------------------------------------------------------------------------*/

import type { BooksRow, Economics, EconomicsBooks, RunResult } from "../../adapters/SolverAdapter.js";
import type { DictOverride } from "../../case/methodRun.js";

export type Rung = "r0" | "r1" | "r2";
export const RUNG_CASE: Readonly<Record<Rung, string>> = {
  r0: "steady/economics/economics04_building_royalty_breakeven",
  r1: "steady/economics/economics05_books_working_capital",
  r2: "steady/economics/economics05b_books_with_loan",
};
export const POST = "system/postDict";
export const PRICES = "constant/economics";

/** The defaults the shared knobs hold in the case (held to the dictionaries by a test, and to `ECON_DEFAULTS` of the neighbour chapter). */
export const DEFAULTS = { depreciableLife: 9, taxRate: 0.21, discountRate: 0.10, price: 20 } as const;

/** One knob: the dictionary and key it rewrites and the range the page lets it run over. */
export interface Knob {
  id: "depreciableLife" | "taxRate" | "discountRate" | "receivables" | "rate" | "debtFraction";
  label: string; unit: string; min: number; max: number; step: number; start: number;
  file: string; key: string; occurrence?: number; why: string;
}
export const KNOBS: Readonly<Record<Knob["id"], Knob>> = {
  depreciableLife: { id: "depreciableLife", label: "Depreciable life", unit: "year", min: 3, max: 9, step: 1, start: 5, file: POST, key: "depreciableLife",
    why: "the years over which the fixed capital is written off; the plant runs nine operating years after one construction year" },
  taxRate: { id: "taxRate", label: "Tax rate", unit: "fraction", min: 0, max: 0.5, step: 0.01, start: 0.30, file: POST, key: "taxRate",
    why: "the share of the taxable income paid as tax" },
  discountRate: { id: "discountRate", label: "Discount rate", unit: "fraction", min: 0.02, max: 0.25, step: 0.005, start: 0.15, file: POST, key: "discountRate",
    why: "the return the money asks elsewhere, used to bring each year's cash to year 0" },
  receivables: { id: "receivables", label: "Days of sales owed by customers", unit: "day", min: 0, max: 120, step: 5, start: 60, file: POST, key: "receivables",
    why: "the days of sales that customers owe at any time" },
  rate: { id: "rate", label: "Interest rate of the loan", unit: "fraction", min: 0.01, max: 0.15, step: 0.005, start: 0.09, file: POST, key: "rate", occurrence: 2,
    why: "the interest paid each year on the balance; the royalty's rate is the first `rate` of the dictionary, the loan's the second" },
  debtFraction: { id: "debtFraction", label: "Share of the fixed capital that is lent", unit: "fraction", min: 0.1, max: 0.9, step: 0.05, start: 0.7, file: POST, key: "debtFraction",
    why: "the engine accepts a share strictly between 0 and 1" },
};
export function knobOverride(k: Knob, v: number): DictOverride {
  return k.occurrence === undefined ? { file: k.file, key: k.key, value: v } : { file: k.file, key: k.key, value: v, occurrence: k.occurrence };
}
/** The powder's price is the FIRST `price` of constant/economics (products are listed before the raw materials). */
export const priceOverride = (v: number): DictOverride => ({ file: PRICES, key: "price", value: v, occurrence: 1 });
export const discountOverride = (v: number): DictOverride => ({ file: POST, key: "discountRate", value: v });

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** ENGINE: the appraisal of one run, with its books; null while the run is missing or lacks them. */
export interface Appraisal { eco: Economics; books: EconomicsBooks; kpis: Readonly<Record<string, number>> }
export function appraisal(r: RunResult | null | undefined): Appraisal | null {
  const eco = r?.economics;
  const books = eco?.books;
  if (!eco || !books || fin(eco.NPV) === null) return null;
  return { eco, books, kpis: (r?.kpis?.["economics"] ?? {}) as Record<string, number> };
}

export type Statement = "incomeStatement" | "balanceSheet" | "cashFlowStatement";
export const rowsOf = (a: Appraisal, s: Statement): readonly BooksRow[] => a.books[s];
export const rowOf = (a: Appraisal, s: Statement, key: string): BooksRow | null => a.books[s].find((r) => r.key === key) ?? null;
/** The value of a row in a year (the books' years run 0..n). */
export function at(row: BooksRow | null, year: number, years: readonly number[]): number | null {
  if (!row) return null;
  const i = years.indexOf(year);
  return i < 0 ? null : fin(row.values[i]);
}
export const yearOfRow = (a: Appraisal, row: BooksRow | null, year: number): number | null => at(row, year, a.books.years);

/** The years the statements are drawn for: the first operating year, the first after the royalty window, the last. */
export const SHOWN_YEARS: readonly number[] = [1, 7, 10];

/** PAGE: the rows of a statement that differ between a base run and a changed run in ANY year, with the value of the chosen year in each
 *  and the number of years in which the row differs.  A difference is judged against the row's own scale (one part in 1e9 of the largest
 *  value of the row in either run, and never below 1e-6 EUR): the engine's roundings are not changes. */
export interface Moved { key: string; label: string; help: string; base: number | null; changed: number | null; delta: number | null; years: number }
export function movedRows(base: Appraisal, changed: Appraisal, s: Statement, year: number): Moved[] {
  const out: Moved[] = [];
  for (const b of rowsOf(base, s)) {
    const c = rowOf(changed, s, b.key);
    if (!c) continue;
    const scale = Math.max(1e-6 / 1e-9, ...b.values.map(Math.abs), ...c.values.map(Math.abs));
    const tol = 1e-9 * scale;
    let n = 0;
    for (let i = 0; i < b.values.length; i++) if (Math.abs((b.values[i] ?? 0) - (c.values[i] ?? 0)) > tol) n++;
    if (n === 0) continue;
    const v0 = yearOfRow(base, b, year), v1 = yearOfRow(changed, c, year);
    out.push({ key: b.key, label: b.label, help: b.help, base: v0, changed: v1, delta: v0 !== null && v1 !== null ? v1 - v0 : null, years: n });
  }
  return out;
}
/** PAGE: the keys of the rows that did NOT move between two runs, for one statement (the complement of `movedRows`). */
export function unmovedKeys(base: Appraisal, changed: Appraisal, s: Statement): string[] {
  const m = new Set(movedRows(base, changed, s, 1).map((r) => r.key));
  return rowsOf(base, s).filter((r) => !m.has(r.key)).map((r) => r.key);
}

/** PAGE: the headline numbers of the appraisal, from the result (the same fields the neighbour chapter reads). */
export interface Headline { NPV: number; IRR: number | null; discountedPayback: number | null; simplePayback: number | null; FCI: number; WC: number; TCI: number }
export const headline = (a: Appraisal): Headline => ({
  NPV: a.eco.NPV, IRR: a.eco.IRR, discountedPayback: a.eco.discountedPayback, simplePayback: a.eco.simplePayback,
  FCI: a.eco.FCI, WC: a.eco.WC, TCI: a.eco.TCI,
});

/** PAGE: the cash flow of a year over (1 + i)^t, EUR. */
export const discounted = (cashFlow: number, rate: number, year: number): number => cashFlow / Math.pow(1 + rate, year);

/** ENGINE: the sentences of the run's stderr that the chapter quotes (the depreciation notice), verbatim. */
export const noticeOf = (stderr: readonly string[] | undefined): string | null => stderr?.find((l) => l.startsWith("EconomicsPass: depreciation")) ?? null;

/** The identities the engine checks, as it publishes them (Z-6). */
export function checks(a: Appraisal): EconomicsBooks["checks"] { return a.books.checks; }

// ---- steps 8 to 13 ---------------------------------------------------------------------------

/** The rung the tornado is read on: the sensitivity block is declared on economics05 (the design asked for it on r0; recording a
 *  block into economics04 is the architect's act, and the page reads whichever rung is named here). */
export const TORNADO_RUNG: Rung = "r1";

/** ENGINE: the cash-flow table of the appraisal, one row per year (year, cash flow, discount factor, discounted flow, running sum). */
export function cashFlowTable(a: Appraisal): { year: number; cashFlow: number; discountFactor: number; discountedCF: number; cumulativeDCF: number }[] {
  return a.eco.cashFlow.map((r) => ({ year: r.year, cashFlow: r.cashFlow, discountFactor: r.discountFactor, discountedCF: r.discountedCF, cumulativeDCF: r.cumulativeDCF }));
}

/** ENGINE: the itemised working capital of a rung that declares it: each line with the engine's own rule sentence, the liabilities and the net. */
export interface WcLine { key: string; label: string; rule: string; value: number; sign: 1 | -1 }
export interface WorkingCapital { lines: WcLine[]; gross: number; net: number; fractionRule: number; fractionUsed: number }
export function workingCapital(a: Appraisal | null): WorkingCapital | null {
  const w = (a?.eco as unknown as { workingCapital?: unknown } | undefined)?.workingCapital as unknown as { assets?: WcLine[]; liabilities?: WcLine[]; gross: number; net: number; fractionRule: number; fractionUsed: number } | undefined;
  if (!w || !w.assets) return null;
  return {
    lines: [...w.assets.map((l) => ({ ...l, sign: 1 as const })), ...(w.liabilities ?? []).map((l) => ({ ...l, sign: -1 as const }))],
    gross: w.gross, net: w.net, fractionRule: w.fractionRule, fractionUsed: w.fractionUsed,
  };
}

/** ENGINE: the sensitivity bars in the engine's order (largest swing first), with the caveat the engine prints. */
export interface Bar { input: string; unit: string; baseValue: number; valueLow: number; valueHigh: number; npvLow: number; npvHigh: number; swing: number; flips: boolean }
export function tornado(a: Appraisal | null): { caveat: string; bars: Bar[] } | null {
  const s = a?.eco.sensitivity as unknown as { caveat: string; inputs: { input: string; unit: string; baseValue: number; valueLow: number; valueHigh: number; NPV_low: number; NPV_high: number; NPVswing: number; NPVsignFlip: string }[] } | undefined;
  if (!s) return null;
  return { caveat: s.caveat, bars: s.inputs.map((i) => ({ input: i.input, unit: i.unit, baseValue: i.baseValue, valueLow: i.valueLow, valueHigh: i.valueHigh, npvLow: i.NPV_low, npvHigh: i.NPV_high, swing: i.NPVswing, flips: i.NPVsignFlip !== "" })) };
}
/** PAGE: the smaller of the two NPVs of a bar: the value at the bar's worse end. */
export const worseEnd = (b: Bar): number => Math.min(b.npvLow, b.npvHigh);

/** ENGINE: the owners' view of a loan (kpis.economics), beside the project's. */
export interface Owners { equityNPV: number; equityIRR: number | null; equityInvested: number; interestPaid: number; loanDrawn: number; equityDiscountRate: number }
export function owners(a: Appraisal | null): Owners | null {
  const f = (a?.eco as unknown as { financing?: unknown } | undefined)?.financing as unknown as { equityNPV: number; equityIRR: number | null; equityInvested: number; interestPaidTotal: number; loanDrawn: number; equityDiscountRate: number } | undefined;
  return f ? { equityNPV: f.equityNPV, equityIRR: f.equityIRR, equityInvested: f.equityInvested, interestPaid: f.interestPaidTotal, loanDrawn: f.loanDrawn, equityDiscountRate: f.equityDiscountRate } : null;
}

/** ENGINE: the break-even price of the first product, the price at which the engine's NPV is zero. */
export const breakEvenPrice = (a: Appraisal | null): number | null => a?.eco.breakEvenPrices?.[0]?.breakEven ?? null;

/** PAGE: the discounted payback of a cash-flow table at a discount rate: the year at which the running sum reaches zero, linear within the year. */
export function paybackOf(rows: readonly { year: number; cashFlow: number }[], rate: number): number | null {
  let cum = 0;
  for (const r of rows) {
    const v = r.cashFlow / Math.pow(1 + rate, r.year);
    if (cum + v >= 0 && cum < 0 && r.year >= 1) return (r.year - 1) + (-cum) / v;
    cum += v;
  }
  return null;
}
/** PAGE: the cash-flow table of the same plant at another tax rate: each operating year's cash flow moves by the tax rate's difference times the
 *  taxable income of the year (the engine's tax is the rate times the taxable income in a year of profit; held to the engine's own run at 0.30 by a test). */
export function rowsAtTax(a: Appraisal, taxRate: number): { year: number; cashFlow: number }[] {
  return a.eco.cashFlow.map((r) => ({ year: r.year, cashFlow: r.cashFlow + (a.eco.taxRate - taxRate) * (r.year >= 1 ? r.taxableIncome : 0) }));
}
/** PAGE: the tax rate at which the discounted payback reaches a target, by bisection on the page's own table (the payback lengthens as the rate grows). */
export function taxForPayback(a: Appraisal, years: number): number | null {
  const f = (t: number): number | null => paybackOf(rowsAtTax(a, t), a.eco.discountRate);
  let lo = 0, hi = 0.95;
  const flo = f(lo), fhi = f(hi);
  if (flo === null || flo > years) return null;
  if (fhi !== null && fhi < years) return null;
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2, v = f(mid); if (v !== null && v < years) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
