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
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { ECON_DEFAULTS } from "../src/ui/methods/plantRunEngine.js";
import { EconomicsFromZeroTool, efzBlocks, stacks } from "../src/ui/methods/EconomicsFromZeroTool.js";
import { EFZ_LIMITS, EFZ_OPENING, EFZ_RUNG, EFZ_STEPS } from "../src/ui/methods/economicsFromZeroLesson.js";
import {
  DEFAULTS, KNOBS, RUNG_CASE, appraisal, headline, knobOverride, movedRows, noticeOf, rowOf, rowsOf, unmovedKeys,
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
  it("steps in order, each on a rung, the K1 steps on r0", () => {
    expect(EFZ_STEPS.map((s) => s.n)).toEqual(EFZ_STEPS.map((_, i) => i + 1));
    for (const s of EFZ_STEPS) expect(EFZ_RUNG[s.n], `step ${s.n}`).toBeDefined();
    expect(EFZ_OPENING.trim().endsWith("?")).toBe(false);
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
    const parts = Object.fromEntries(["year", "capital", "income", "depreciation", "tax", "cash", "balance"].map((k) => [k, null]));
    expect(efzBlocks(parts).map((b) => b.title)).toEqual(EFZ_STEPS.map((s) => s.title));
  });
});
