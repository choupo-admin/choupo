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
  economicsFromZero -- the chapter "The books of a plant, from zero" (tool id
  `economics-from-zero`; BACKLOG C525).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: the steps in order, each on its rung, the homes it
        declares, no engine number or account name typed in the lesson;
    (b) the engine reading on RECORDED RUNS (fixtures/c525_economics_from_zero
        .json, bin/curate/c525_economics_runs.py): the identities the engine
        checks hold in every run, the ladder moves only what it claims, and
        the one-knob runs move the rows the prose says they move;
    (c) the knobs are the dictionaries' own keys: the default of each shared
        knob is the case's declaration, and the base results are the neighbour
        chapter's (ONE QUANTITY, ONE VALUE);
    (d) the page draws the statements: every account of the engine in the
        table, the moved rows of a change, the chart, the wiring.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { EFZ_QUIZ } from "../src/ui/methods/economicsFromZeroQuiz.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { ECON_DEFAULTS } from "../src/ui/methods/plantRunEngine.js";
import { EFZ_SECTION_IDS, EconomicsFromZeroTool, RECORDED_REFUSALS, askValue, efzBlocks, inputWord, problemSolutions, stacks } from "../src/ui/methods/EconomicsFromZeroTool.js";
import { EFZ_LIMITS, EFZ_OPENING, EFZ_QUESTIONS, EFZ_RUNG, EFZ_STEPS } from "../src/ui/methods/economicsFromZeroLesson.js";
import {
  DEFAULTS, KNOBS, RUNG_CASE, TORNADO_RUNG, appraisal, breakEvenPrice, headline, knobOverride, movedRows, noticeOf, owners, paybackOf, rowOf, rowsAtTax, rowsOf,
  taxForPayback, tornado, unmovedKeys, worseEnd, workingCapital,
} from "../src/ui/methods/economicsFromZeroFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "c525_economics_from_zero.json"), "utf-8"));
const asResult = (name: string): RunResult => ({ status: "done", log: "", convergence: [], streams: [], economics: FX.runs[name].economics, kpis: { economics: FX.runs[name].kpis } }) as unknown as RunResult;
const A = (name: string) => appraisal(asResult(name))!;

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (runs: object): string => wrap(createElement(EconomicsFromZeroTool as never, { results: runs }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const near = (a: number, b: number, rel = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));

describe("(a) the chapter as data", () => {
  it("steps in order, each on a rung; the rung changes once, r0 then r1 then r2", () => {
    expect(EFZ_STEPS.map((s) => s.n)).toEqual(EFZ_STEPS.map((_, i) => i + 1));
    for (const s of EFZ_STEPS) expect(EFZ_RUNG[s.n], `step ${s.n}`).toBeDefined();
    expect(EFZ_OPENING.trim().endsWith("?")).toBe(false);
    const rungs = EFZ_STEPS.map((s) => EFZ_RUNG[s.n]);
    expect(rungs.filter((r, i) => r !== rungs[i - 1])).toEqual(["r0", "r1", "r2"]);
  });
  it("homes the concepts of the statements and nothing of the neighbours", () => {
    const ids = EFZ_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(ids).toEqual(expect.arrayContaining(["balance-sheet", "income-statement", "ebitda", "taxable-income", "cash-flow-statement", "retained-earnings"]));
    for (const own of ["capital-cost", "operating-cost", "cash-flow", "net-present-value", "discount-rate", "break-even", "economic-potential"]) expect(ids).not.toContain(own);
  });
  it("types no engine number and no account name in the prose", () => {
    const prose = [EFZ_OPENING, ...EFZ_STEPS.map((s) => s.body + (s.note ?? "")), ...EFZ_LIMITS.map((l) => l.body)].join(" ");
    expect(prose).not.toMatch(/\d{3,}/);
    for (const r of rowsOf(A("r0"), "incomeStatement")) expect(prose.includes(`"${r.label}"`), r.label).toBe(false);
  });
});

describe("(b) the engine on the recorded runs", () => {
  const names = Object.keys(FX.runs);
  it("every run closes the identities the engine checks (Z-6)", () => {
    for (const n of names) expect(A(n).books.checks.worstError, n).toBeLessThan(1e-9);
  });
  it("the ladder: r1 moves the working capital and the capital only, r2 moves no project number", () => {
    const r0 = A("r0"), r1 = A("r1"), r2 = A("r2");
    expect(movedRows(r0, r1, "incomeStatement", 1)).toEqual([]);
    expect(movedRows(r1, r2, "incomeStatement", 1).map((r) => r.key)).toEqual(expect.arrayContaining(["interest", "tax", "profitAfterTax"]));
    expect(headline(r1).FCI).toBe(headline(r0).FCI);
    for (const k of ["NPV", "IRR", "discountedPayback"] as const) expect(headline(r2)[k]).toBe(headline(r1)[k]);
  });
  it("a shorter depreciable life moves depreciation, tax and profit, raises the cash from operations and leaves the closing cash", () => {
    const b = A("r0"), c = A("r0_depreciation5");
    const m = Object.fromEntries(movedRows(b, c, "incomeStatement", 1).map((r) => [r.key, r]));
    expect(m["depreciation"]!.delta!).toBeGreaterThan(0);
    expect(m["tax"]!.delta!).toBeLessThan(0);
    expect(m["profitAfterTax"]!.delta!).toBeLessThan(0);
    expect(Object.keys(m)).not.toContain("revenue");
    const cash = Object.fromEntries(movedRows(b, c, "cashFlowStatement", 1).map((r) => [r.key, r]));
    expect(cash["operatingCash"]!.delta!).toBeGreaterThan(0);
    const last = b.books.years.length - 1;
    near(rowOf(b, "balanceSheet", "cash")!.values[last]!, rowOf(c, "balanceSheet", "cash")!.values[last]!, 1e-9);
    expect(noticeOf(FX.runs["r0_depreciationWord"].stderr)).toMatch(/not implemented \(only straightLine\)/);
  });
  it("a higher tax rate moves the tax and everything below it, and nothing above it", () => {
    const b = A("r0"), c = A("r0_tax30");
    const keys = movedRows(b, c, "incomeStatement", 1).map((r) => r.key);
    expect(keys).toEqual(expect.arrayContaining(["tax", "profitAfterTax"]));
    for (const k of ["revenue", "ebitda", "depreciation", "ebit", "profitBeforeTax"]) expect(keys).not.toContain(k);
    expect(unmovedKeys(b, c, "incomeStatement")).toContain("ebit");
  });
  it("year 0 of the balance sheet: assets equal the share capital on the all-equity rung", () => {
    const b = A("r0");
    near(rowOf(b, "balanceSheet", "totalAssets")!.values[0]!, rowOf(b, "balanceSheet", "shareCapital")!.values[0]!);
    near(b.eco.TCI, rowOf(b, "balanceSheet", "totalAssets")!.values[0]!);
  });
});

describe("(c) the knobs and the one number", () => {
  it("the shared defaults are the case's declarations and the neighbour chapter's", () => {
    const post = read("tutorials/steady/economics/economics04_building_royalty_breakeven/system/postDict");
    const num = (k: string): number => Number(new RegExp(`^\\s*${k}\\s+([-0-9.eE]+)`, "m").exec(post)![1]);
    expect(num("depreciableLife")).toBe(DEFAULTS.depreciableLife);
    expect(num("taxRate")).toBe(DEFAULTS.taxRate);
    expect(num("discountRate")).toBe(DEFAULTS.discountRate);
    expect(DEFAULTS.taxRate).toBe(ECON_DEFAULTS.taxRate);
    expect(DEFAULTS.discountRate).toBe(ECON_DEFAULTS.discountRate);
    expect(DEFAULTS.price).toBe(ECON_DEFAULTS.price);
  });
  it("each knob's key is declared in its dictionary the stated number of times, and the loan's rate is the second", () => {
    const rung = { depreciableLife: "r0", taxRate: "r0", discountRate: "r0", receivables: "r1", rate: "r2", debtFraction: "r2" } as const;
    for (const k of Object.values(KNOBS)) {
      const d = RUNG_CASE[rung[k.id]].replace("steady/", "tutorials/steady/");
      const t = read(`${d}/${k.file}`);
      const n = [...t.matchAll(new RegExp(`^[ \\t]*${k.key}[ \\t]+[-+0-9.eE]+`, "gm"))].length;
      expect(n, k.id).toBeGreaterThanOrEqual(k.occurrence ?? 1);
      expect(k.start).toBeGreaterThanOrEqual(k.min); expect(k.start).toBeLessThanOrEqual(k.max);
      expect(knobOverride(k, k.start)).toMatchObject({ key: k.key });
    }
  });
  it("the base run is the neighbour chapter's witness run, and the appraisal is the golden's", () => {
    const g = read("tutorials/steady/economics/economics04_building_royalty_breakeven/expected");
    const a = A("r0");
    const row = (k: string): number => Number(new RegExp(`^kpi\\s+economics\\s+${k}\\s+(\\S+)`, "m").exec(g)![1]);
    near(a.eco.NPV, row("NPV"), 1e-6); near(a.eco.FCI, row("FCI"), 1e-6); near(a.eco.WC, row("WC"), 1e-6);
  });
});

describe("(d) the page", () => {
  const html = draw({ r0: asResult("r0"), depreciation: asResult("r0_depreciation5"), tax: asResult("r0_tax30") });
  it("draws every account of the engine's income statement with its sentence", () => {
    const t = text(html);
    for (const r of rowsOf(A("r0"), "incomeStatement")) { expect(t, r.label).toContain(r.label); expect(t, r.key).toContain(r.help.slice(0, 40)); }
    expect(rowsOf(A("r0"), "incomeStatement").length).toBe(16);
  });
  it("lists the rows that moved, with the base and the changed value, and none that did not", () => {
    expect(html).toContain('data-moved="depreciation"');
    expect(html).not.toContain('data-moved="revenue"');
  });
  it("one quantity, one value: the net present value of the opening is the one of the knob card", () => {
    const npv = Math.round(A("r0").eco.NPV).toLocaleString("en-US").replace(/,/g, " ");
    expect(text(html).split(npv).length - 1).toBeGreaterThanOrEqual(2);
  });
  it("the chart stacks both sides equal in every year", () => {
    for (const s of stacks(A("r0"))) near(s.owns.fixed + s.owns.working + s.owns.cash, s.funds.liabilities + s.funds.capital + s.funds.retained, 1e-9);
    expect(html).toContain('data-chart="balance"');
  });
  it("is wired: registry entry planned with a theory label, sections as the steps", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "economics-from-zero")!;
    expect(e.theory).toBe("sec:economics-from-zero");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{sec:economics-from-zero}");
    const parts = Object.fromEntries(EFZ_SECTION_IDS.map((k) => [k, null]));
    expect(efzBlocks(parts).map((b) => b.title)).toEqual(EFZ_STEPS.map((s) => s.title));
  });
});

describe("(e) K2: the ten items of the row C525 are SEEN TO MOVE", () => {
  const r0 = A("r0");
  const cash = (a: ReturnType<typeof A>, k: string): number => rowOf(a, "cashFlowStatement", k)!.values[1]!;
  it("working capital: the days of credit move the capital and the net present value, not the profit", () => {
    const b = A("r1"), c = A("r1_receivables60");
    expect(c.eco.WC).toBeGreaterThan(b.eco.WC);
    expect(c.eco.NPV).toBeLessThan(b.eco.NPV);
    expect(movedRows(b, c, "incomeStatement", 1)).toEqual([]);
    expect(movedRows(b, c, "balanceSheet", 0).map((r) => r.key)).toContain("receivables");
    expect(workingCapital(b)!.lines.map((l) => l.key)).toEqual(expect.arrayContaining(["receivables", "payables", "minimumCash"]));
  });
  it("balance sheet and income statement and cash flow: rows exist, close and are drawn", () => {
    for (const s of ["incomeStatement", "balanceSheet", "cashFlowStatement"] as const) expect(rowsOf(r0, s).length).toBeGreaterThan(10);
    expect(Math.abs(cash(r0, "flowTieError"))).toBeLessThan(1e-6);
  });
  it("depreciation and tax: a shorter life lowers the tax and raises the cash; a higher rate raises the tax", () => {
    expect(cash(A("r0_depreciation5"), "operatingCash")).toBeGreaterThan(cash(r0, "operatingCash"));
    expect(rowOf(A("r0_tax30"), "incomeStatement", "tax")!.values[1]!).toBeGreaterThan(rowOf(r0, "incomeStatement", "tax")!.values[1]!);
  });
  it("net present value moves with the discount rate and no row of any statement does; the IRR does not", () => {
    const c = A("r0_discount15");
    expect(c.eco.NPV).toBeLessThan(r0.eco.NPV);
    for (const s of ["incomeStatement", "balanceSheet", "cashFlowStatement"] as const) expect(movedRows(r0, c, s, 1)).toEqual([]);
    expect(c.eco.IRR).toBe(r0.eco.IRR);
  });
  it("IRR and payback: at the discount rate = IRR the NPV is zero and the payback is the project life", () => {
    const c = A("r0_discountIrr");
    expect(Math.abs(c.eco.NPV)).toBeLessThan(1);
    near(c.eco.discountedPayback!, c.eco.projectLife, 1e-6);
    expect(r0.eco.simplePayback!).toBeLessThan(r0.eco.discountedPayback!);
  });
  it("break-even: at the break-even price the NPV is zero, the IRR is the discount rate and the profit stays positive", () => {
    const c = A("r0_priceBreakEven");
    expect(Math.abs(c.eco.NPV)).toBeLessThan(1);
    near(c.eco.IRR!, c.eco.discountRate, 1e-5);
    expect(rowOf(c, "incomeStatement", "profitAfterTax")!.values[1]!).toBeGreaterThan(0);
    near(FX.runs.r0_priceBreakEven.economics.breakEvenPrices[0].declared, breakEvenPrice(r0)!, 1);
  });
  it("sensitivity: the bars are the engine's, in its order, and no end flips the sign", () => {
    expect(TORNADO_RUNG).toBe("r1");
    const t = tornado(A("r1"))!;
    expect(t.bars.length).toBe(7);
    for (let i = 1; i < t.bars.length; i++) expect(t.bars[i - 1]!.swing).toBeGreaterThanOrEqual(t.bars[i]!.swing);
    expect(t.bars.some((b) => b.flips)).toBe(false);
    expect(t.caveat).toMatch(/NOT AN UNCERTAINTY ANALYSIS/);
  });
});

describe("(f) K2: the loan, the questions, the quiz, the problems", () => {
  it("a loan moves the owners' numbers and no project number; the interest lowers the tax", () => {
    const b = A("r2"), r = A("r2_rate9"), d = A("r2_debt70");
    for (const c of [r, d]) for (const k of ["NPV", "IRR", "discountedPayback"] as const) expect(headline(c)[k]).toBe(headline(b)[k]);
    expect(owners(r)!.equityNPV).toBeLessThan(owners(b)!.equityNPV);
    expect(owners(d)!.equityIRR!).toBeGreaterThan(owners(b)!.equityIRR!);
    expect(rowOf(b, "balanceSheet", "loan")!.values[1]!).toBeGreaterThan(0);
    expect(rowOf(b, "incomeStatement", "interest")!.values[1]!).toBeGreaterThan(0);
    expect(rowOf(b, "cashFlowStatement", "loanDrawn")!.values[0]!).toBeGreaterThan(0);
    expect(owners(b)!.equityIRR!).toBeGreaterThan(A("r1").eco.IRR!);
  });
  it("the recorded sentences quoted by the page are the fixture's", () => {
    expect(FX.refusals.debtFractionZero.message).toBe(RECORDED_REFUSALS.debtFractionZero);
    expect(noticeOf(FX.runs.r0_depreciationWord.stderr)).toBe(RECORDED_REFUSALS.depreciationNotice);
    expect(FX.refusals.constructionPeriodTwo.exit).toBe(2);
  });
  it("thirteen questions, each answered by rows that resolve or declared open", () => {
    expect(EFZ_QUESTIONS.length).toBe(13);
    for (const k of EFZ_QUESTIONS) {
      expect(k.open || k.rows.length > 0, k.id).toBe(true);
      for (const r of k.rows) expect(askValue(r.from, r.key, A("r0"), A("r1")), `${k.id}/${r.key}`).not.toBeNull();
    }
  });
  it("the quiz keys are the differences the runs show", () => {
    expect(EFZ_QUIZ.length).toBe(6);
    const key = (id: string): string => { const q = EFZ_QUIZ.find((x) => x.id === id)!; return q.options[q.correct]!; };
    expect(key("life-direction")).toMatch(/^Up/);
    expect(A("r0_depreciation5").eco.NPV).toBeGreaterThan(A("r0").eco.NPV);
    expect(key("discount-rows")).toMatch(/^None/);
    expect(key("loan-npv")).toMatch(/owners/);
    expect(key("days-moves")).toMatch(/capital tied up/);
    expect(key("break-even-profit")).toMatch(/^Positive/);
    expect(key("loan-statement")).toMatch(/balance sheet/);
    for (const q of EFZ_QUIZ) expect(q.options.length).toBe(4);
  });
  it("the problems close: year 2 from year 1, the NPV from the table, the tax rate for four years", () => {
    const sol = problemSolutions(A("r0"), A("r1"));
    expect(Object.keys(sol)).toEqual(["1", "2", "3", "4"]);
    const a = A("r0");
    const sum = a.eco.cashFlow.reduce((x, r) => x + r.cashFlow * r.discountFactor, 0);
    near(sum, a.eco.NPV, 1e-6);
    const bs = (k: string, i: number): number => rowOf(a, "balanceSheet", k)!.values[i]!;
    near(bs("cash", 1) + rowOf(a, "cashFlowStatement", "operatingCash")!.values[2]!, bs("cash", 2), 1e-9);
    near(bs("retainedEarnings", 1) + rowOf(a, "incomeStatement", "netProfit")!.values[2]!, bs("retainedEarnings", 2), 1e-9);
    //  the page's recomputation at another tax rate is the engine's own run at that rate
    const at30 = A("r0_tax30");
    near(paybackOf(rowsAtTax(a, 0.30), a.eco.discountRate)!, at30.eco.discountedPayback!, 1e-6);
    near(rowsAtTax(a, 0.30).reduce((x, r, i) => x + r.cashFlow * a.eco.cashFlow[i]!.discountFactor, 0), at30.eco.NPV, 1e-6);
    const tx = taxForPayback(a, 4)!;
    near(paybackOf(rowsAtTax(a, tx), a.eco.discountRate)!, 4, 1e-6);
    const bars = tornado(A("r1"))!.bars;
    expect(sol[4]![0]).toContain(inputWord(bars.reduce((m, b) => (worseEnd(b) < worseEnd(m) ? b : m)).input));
  });
  it("the page draws all thirteen sections, the questions and the problems", () => {
    const html = draw({ r0: asResult("r0"), depreciation: asResult("r0_depreciation5"), tax: asResult("r0_tax30"), discount: asResult("r0_discount15"), irr: asResult("r0_discountIrr"),
      price: asResult("r0_priceBreakEven"), r1: asResult("r1"), receivables: asResult("r1_receivables60"), r2: asResult("r2"), rate: asResult("r2_rate9"), debt: asResult("r2_debt70") });
    for (const id of ["discount", "irr", "breakEven", "workingCapital", "receivables", "tornado", "loanRate", "loanShare"]) expect(html, id).toContain(`data-card="${id}"`);
    expect(html).toContain("data-questions");
    expect((html.match(/data-question="/g) ?? []).length).toBe(13);
    expect((html.match(/data-problem="/g) ?? []).length).toBe(4);
    expect(text(html)).toContain(RECORDED_REFUSALS.depreciationNotice);
    expect(text(html)).toContain("NOT AN UNCERTAINTY ANALYSIS");
  });
});
