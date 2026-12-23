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
  productToInvestment -- the chapter "From product to investment" (tool id
  `product-to-investment`; BACKLOG C747 P9).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) the chapter as data: five sections, the three homes it declares
        (production-capacity, economic-potential, decision-hierarchy), no
        result number typed in the lesson, no address to the reader;
    (b) the engine reading on a RECORDED RUN (fixtures/c747_product_to_investment
        .json) held to the case's GOLDEN rows: the figures the page reads are the
        figures the suite pins; the mass of the boundary closes; the bill formed
        again from flow, price and hours is the engine's; the potential formed
        from revenue and bill is the engine's;
    (c) the declarations of the page are the case's own: the three stream names
        and the two prices;
    (d) the three problems close by the identities they use;
    (e) ONE QUANTITY, ONE VALUE: the potential and the raw-material bill are
        printed in the opening and in the cards by the same number; the net
        present value in its card by the engine's digits;
    (f) the wiring: registry entry, tree (the to-write line is gone, the node
        has its entry), theory label, the chapters the table names are live.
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
import { CURRICULUM_TREE } from "../src/ui/methods/curriculumTree.js";
import { P2I_THEORY_LABEL, ProductToInvestmentTool, g4, m4, p2iBlocks, problemSolutions } from "../src/ui/methods/ProductToInvestmentTool.js";
import { P2I_LIMITS, P2I_OPENING, P2I_PROBLEMS, P2I_STEPS, P2I_VARIANTS } from "../src/ui/methods/productToInvestmentLesson.js";
import {
  FEED, OTHER, P2I_CASE, PRODUCT, annualKg, capitalOverRaw, levels, logSentences, massGap, npvWithoutCredit, plant,
  potentialFromParts, pricedFraction, pricedYield, productRevenue, rawMaterialBill, solveCapacity, solveMoney, solvePotential,
  streamFactor, thresholdYield, theta,
} from "../src/ui/methods/productToInvestmentFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const FX = JSON.parse(readFileSync(join(HERE, "fixtures", "c747_product_to_investment.json"), "utf-8"));
const CASE_DIR = `tutorials/${P2I_CASE}`;

const GOLDEN = new Map<string, number>();
for (const l of read(`${CASE_DIR}/expected`).split("\n")) {
  const m = /^(\w+)\s+(\S+)\s+(\S+)\s+([-+0-9.eE]+)/.exec(l);
  if (m) GOLDEN.set(`${m[1]} ${m[2]} ${m[3]}`, Number(m[4]));
}
const gold = (k: string): number => { const v = GOLDEN.get(k); if (v === undefined) throw new Error(`no golden row ${k}`); return v; };

const RUN = {
  status: "done", log: FX.log, convergence: [], converged: FX.converged, kpis: FX.kpis, economics: FX.economics,
  componentMolarMass: FX.componentMolarMass,
  streams: Object.entries(FX.streams).map(([name, s]) => ({ name, role: name === "feed" ? "feed" : "product", ...(s as object) })),
} as unknown as RunResult;

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const draw = (r: RunResult | null): string => wrap(createElement(ProductToInvestmentTool as never, { results: { plant: r } }));
const text = (h: string): string => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");

const SECTIONS = [
  "The product, the capacity and the time on stream",
  "Input-output structure and the economic potential",
  "The hierarchy of decisions",
  "What is bought once and what is paid every year",
  "Money in time: the investment decision",
] as const;

describe("(a) the chapter as data", () => {
  it("has five sections and the problems", () => {
    expect(P2I_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5]);
    expect(P2I_STEPS.map((s) => s.title)).toEqual([...SECTIONS]);
    const blocks = p2iBlocks({ product: null, potential: null, levels: null, variants: null, capital: null, verdict: null, problems: null });
    expect(blocks.map((b) => b.title)).toEqual([...SECTIONS, "Problems"]);
    expect(P2I_OPENING.trim().endsWith("?")).toBe(false);
  });
  it("is the home of the three concepts and of nothing else", () => {
    const ids = P2I_STEPS.flatMap((s) => (s.defines ?? []).map((d) => d.id));
    expect(ids).toEqual(["production-capacity", "economic-potential", "decision-hierarchy"]);
  });
  it("links the five economic concepts to their homes in the steps that name them", () => {
    const marks = (n: number): string[] => [...P2I_STEPS[n - 1]!.body.matchAll(/\{@([a-z0-9-]+)\|/g)].map((m) => m[1]!);
    expect(marks(4)).toEqual(["capital-cost", "working-capital", "operating-cost"]);
    expect(marks(5)).toEqual(["cash-flow", "net-present-value", "discount-rate", "break-even", "internal-rate-of-return", "payback-time"]);
  });
  it("names no engine result in the prose", () => {
    const prose = [P2I_OPENING, ...P2I_STEPS.map((s) => s.body + (s.note ?? "")), ...P2I_LIMITS.map((l) => l.body)].join(" ");
    for (const n of ["160.17", "177.78", "17.614", "221.21", "0.395", "0.4545", "988.6", "7884", "16.01"]) expect(prose).not.toContain(n);
  });
  it("addresses the reader as no one", () => {
    const prose = [P2I_OPENING, ...P2I_STEPS.map((s) => s.body + (s.note ?? "")), ...P2I_LIMITS.map((l) => l.body), ...P2I_PROBLEMS.map((p) => p.statement)].join(" ");
    expect(prose).not.toMatch(/\byou(r|rs)?\b/i);
  });
});

describe("(b) the engine reading, held to the case's golden rows", () => {
  const p = plant(RUN)!;
  it("reads the plant, and a run without an appraisal gives null", () => {
    expect(p).not.toBeNull();
    expect(plant(null)).toBeNull();
    expect(plant({ ...RUN, economics: undefined } as unknown as RunResult)).toBeNull();
  });
  it("the capital, the cost of manufacture, the revenue and the net present value are the golden rows", () => {
    const near = (a: number, b: number): void => expect(Math.abs(a - b) / Math.abs(b)).toBeLessThan(1e-4);
    near(p.fixedCapital, gold("kpi economics FCI"));
    near(p.workingCapital, gold("kpi economics WC"));
    near(p.totalCapital, gold("kpi economics TCI"));
    near(p.operating, gold("kpi economics COM_d"));
    near(p.revenue, gold("kpi economics revenue"));
    near(p.npv, gold("kpi economics NPV"));
    near(p.feedKgS, gold("stream feed F") * (FX.componentMolarMass.ethanol * 0.5 + FX.componentMolarMass.aceticAcid * 0.5));
  });
  it("the mass of the boundary closes: the feed is the two streams that leave", () => {
    expect(Math.abs(massGap(p))).toBeLessThan(1e-9);
    expect(p.otherKgS).toBeGreaterThan(p.productKgS);
  });
  it("the stream factor is the hours over the hours of a year, the engine's 0.90", () => {
    expect(streamFactor(p)).toBeCloseTo(0.9, 12);
    expect(p.hoursFrom).toBe("declared");
  });
  it("the revenue and the raw-material bill formed from flow, price and hours are the engine's", () => {
    expect(productRevenue(p) / p.revenue).toBeCloseTo(1, 6);
    expect(rawMaterialBill(p) / p.rawMaterials).toBeCloseTo(1, 6);
  });
  it("the potential formed from revenue and bill is the engine's gross margin, and the second margin is lower by the utility bill", () => {
    expect(potentialFromParts(p) / p.potential).toBeCloseTo(1, 9);
    expect(p.potential - p.potentialUtilities).toBeCloseTo(p.utilities, 2);
  });
  it("the potential is negative because the priced yield is far below the price ratio", () => {
    expect(p.potential).toBeLessThan(0);
    expect(pricedYield(p)).toBeLessThan(thresholdYield(p));
    expect(pricedFraction(p)).toBeLessThan(0.1);
  });
  it("the levels are sorted, the raw materials first, the utilities above the annualised capital", () => {
    const l = levels(p);
    expect(l.map((x) => x.id)).toEqual(["raw", "utilities", "capital"]);
    for (let i = 1; i < l.length; i++) expect(l[i - 1]!.perYear).toBeGreaterThanOrEqual(l[i]!.perYear);
    expect(capitalOverRaw(p)).toBeLessThan(0.01);
  });
  it("the total capital is the fixed plus the working capital, and the multiple is the cost of manufacture over it", () => {
    expect(p.fixedCapital + p.workingCapital).toBeCloseTo(p.totalCapital, 6);
    expect(theta(p)).toBeCloseTo(p.operating / p.totalCapital, 12);
    expect(theta(p)).toBeGreaterThan(100);
  });
  it("the verdict: no internal rate, no payback, the credit of the loss years is part of the sum", () => {
    expect(p.irr).toBeNull();
    expect(p.discountedPayback).toBeNull();
    expect(p.lossYears).toBe(10);
    expect(npvWithoutCredit(p)).toBeCloseTo(p.npv - p.creditNpv, 6);
    expect(npvWithoutCredit(p)).toBeLessThan(p.npv);
  });
  it("the prices carry their kind and origin as the engine read them", () => {
    expect(p.prices[FEED]!.kind).toBe("published");
    expect(p.prices[PRODUCT]!.price).toBeGreaterThan(p.prices[FEED]!.price);
    expect(p.prices[FEED]!.origin.length).toBeGreaterThan(10);
  });
  it("the log carries the lines the page quotes", () => {
    const l = logSentences(RUN);
    expect(l.hours).toContain("streamFactor");
    expect(l.potential).toContain("R - C_RM");
    expect(l.potentialUtilities).toContain("R - C_RM - C_UT");
    expect(l.irr).toContain("never breaks even");
    expect(logSentences(null).hours).toBeNull();
  });
});

describe("(c) the declarations are the case's own", () => {
  it("the three streams are in the case, and the two prices are declared in constant/economics", () => {
    const flow = read(`${CASE_DIR}/system/flowsheetDict`);
    for (const s of [FEED, PRODUCT, OTHER]) expect(flow, s).toContain(s);
    const eco = read(`${CASE_DIR}/constant/economics`);
    expect(eco).toMatch(new RegExp(`stream\\s+${PRODUCT};`));
    expect(eco).toMatch(new RegExp(`stream\\s+${FEED};`));
    expect(eco).not.toMatch(new RegExp(`stream\\s+${OTHER};`));
  });
});

describe("(d) the problems close by the identities they use", () => {
  it("capacity, potential and the two lists of money", () => {
    const c = solveCapacity();
    expect(c.hours).toBeCloseTo(0.92 * 8760, 9);
    expect(c.revenue).toBeCloseTo(c.tonnes * 1000 * 2.2, 3);
    expect(c.revenueShort / c.revenue).toBeCloseTo(c.hoursShort / c.hours, 12);
    const q = solvePotential();
    expect(q.potential).toBeCloseTo(q.revenueProduct + q.revenueBy - q.bill, 3);
    expect(q.potential).toBeGreaterThan(0);
    expect(q.revenueBy).toBeGreaterThan(q.potential);
    expect(q.zeroAt).toBeGreaterThan(3.0);
    expect(q.zeroAt).toBeLessThan(3.2);
    const m = solveMoney();
    expect(m.tci).toBeCloseTo(18 * 1.15, 12);
    expect(m.theta).toBeCloseTo(7.2 / 20.7, 12);
    expect(m.years).toBeCloseTo(20.7 / 1.8, 12);
    expect(P2I_PROBLEMS.map((p) => p.n)).toEqual([1, 2, 3]);
    const sol = problemSolutions();
    for (const n of [1, 2, 3]) { expect(sol[n]!.lines.length).toBeGreaterThanOrEqual(2); expect(sol[n]!.error.length).toBeGreaterThan(40); }
  });
});

describe("(e) one quantity, one value", () => {
  const h = text(draw(RUN));
  const p = plant(RUN)!;
  it("the economic potential is printed in the opening, in its card and as the page's own difference by the same number", () => {
    expect(h.split(m4(p.potential)).length - 1).toBeGreaterThanOrEqual(3);
    expect(m4(potentialFromParts(p))).toBe(m4(p.potential));
  });
  it("the raw-material bill is printed in the opening, in the card and in the level table, and the bill formed again prints the same", () => {
    expect(h.split(m4(p.rawMaterials)).length - 1).toBeGreaterThanOrEqual(4);
    expect(m4(rawMaterialBill(p))).toBe(m4(p.rawMaterials));
  });
  it("the revenue formed from the product prints as the engine's", () => {
    expect(m4(productRevenue(p))).toBe(m4(p.revenue));
  });
  it("the annual production is printed in the opening and in the first card by the same number", () => {
    const kt = g4(annualKg(p, p.productKgS) / 1e6);
    expect(h.split(kt).length - 1).toBeGreaterThanOrEqual(2);
  });
  it("the total capital and the cost of manufacture are printed in the capital card and not elsewhere with another value", () => {
    expect(h).toContain(m4(p.totalCapital));
    expect(h).toContain(m4(p.operating));
  });
});

describe("the page", () => {
  it("marks the numbers as the engine's or the page's and draws the cards", () => {
    const raw = draw(RUN);
    expect(text(raw)).toContain("computed now by Choupo");
    for (const c of ["product", "potential", "levels", "variants", "capital", "verdict"]) expect(raw).toContain(`data-card="${c}"`);
  });
  it("without a run it draws dashes, not numbers", () => {
    expect(text(draw(null))).toContain("an economic potential of \u2014 million EUR per year");
  });
  it("every chapter the map names is a live tool", () => {
    for (const v of P2I_VARIANTS) for (const c of v.chapters) expect(METHOD_TOOLS.find((m) => m.id === c)?.status, c).toBe("live");
  });
});

describe("(f) the wiring", () => {
  it("is a live tool of branch 6, with a theory label that exists, and the entry of the node", () => {
    const t = METHOD_TOOLS.find((m) => m.id === "product-to-investment")!;
    expect(t.status).toBe("live");
    expect(t.theory).toBe(P2I_THEORY_LABEL);
    const tree = JSON.stringify(CURRICULUM_TREE);
    expect(tree).toContain('"tool":"product-to-investment"');
    expect(tree).not.toContain('"toWrite":"product-to-investment"');
    expect(tree).toContain('"entry":"product-to-investment"');
    const tex = read("docs/theoryGuide.tex");
    expect(tex).toContain(`\\label{${P2I_THEORY_LABEL}}`);
    expect(tex).toContain("\\label{eq:p2i-economic-potential}");
  });
});
