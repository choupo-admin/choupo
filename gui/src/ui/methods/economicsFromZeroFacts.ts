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
