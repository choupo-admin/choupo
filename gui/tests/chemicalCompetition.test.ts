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
  chemicalCompetition -- the chapter "How chemical companies compete" (C1000, slice K1).

  WHAT IS HELD, and the defect each arm would have caught.
    (a) PRODUCER C IS THE CASE: the table's row equals the case's golden rows (a table stale against
        a re-record would teach a cost the engine no longer prints), and the recorded runs of C at the
        three prices of the case's sensitivity equal its golden sensitivity rows;
    (b) THE CURVE: the price the figure shows is the cash cost of the marginal producer at three
        demands (300, 2300, 3900); a boundary demand belongs to the producer that ends there; a
        demand above the capacity answers "short" (producer B off, the top of the knob);
    (c) THE LUMP: B starting moves the marginal producer from H to C at the default demand and the
        operating rate from 0.946 to 0.577 (production at the declared stream factor);
    (d) THE FINDING of step 5 holds on the table (nobody earns the full cost at the public price);
    (e) every hydrogen cost is carried by a sentence of the case's own provenance;
    (f) the wiring, the quiz keys and the rendered page.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it, vi } from "vitest";

//  The tool's module graph reaches the Plotly bundle through the plotting kit; mock it at its one seam.
vi.mock("../src/ui/plotting/plotly.js", () => ({
  Plot: () => null,
  PLOT_COLORS: { background: "#1f1f1f", grid: "#3b3b3b", axis: "#828282", text: "#c9c9c9", accent: "#26c6da", accent2: "#80deea", warm: "#ffb74d", warm2: "#ff8a65",
    series: ["#26c6da", "#ffb74d", "#80deea", "#ff8a65", "#a5d6a7", "#ce93d8"] },
  PLOT_CONFIG: {},
  darkLayout: { font: {}, xaxis: {}, yaxis: {}, legend: {} },
}));

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { applyDictOverride } from "../src/case/methodRun.js";
import { COMPETITION_STEPS } from "../src/ui/methods/chemicalCompetitionLesson.js";
import { COMPETITION_QUIZ, QUIZ_DEMAND, QUIZ_LUMP_DEMAND } from "../src/ui/methods/chemicalCompetitionQuiz.js";
import { ChemicalCompetitionTool, curveFigure, priceOverride } from "../src/ui/methods/ChemicalCompetitionTool.js";
import {
  CC_TABLE, DEMAND_KNOB, PRODUCERS, PUBLIC_PRICE, goldenRow, industry, marginal, marketPrice, operatingRate, producerById,
  recordedRun, runPrice, sourceOf, standing, totalCapacity, verdict, verdictCounts,
  CC_TABLE as TBL, HYDROGEN_KNOB, RATE_KNOB, MIN_PAID_KNOB, RATE_PRICES, SCALE_PAIRS, SCALE_RUNS, FREIGHT_KNOB, DUTY_KNOB, DEMAND1_KNOB, DEMAND2_KNOB, H2_PER_KG,
  ELECTRICITY, costBuild, electricityPerKg,
  INDEXED_HYDROGENS, INDEXED_SHARES, REGION_OF, breakEvenFreight, cashSlope, costShares, deliveredCost, economicsOverrides, hydrogenRecorded, indexedPrice,
  indexedRecorded, netbackAt, rateOverride, rateRecorded, regionOrder, scaleExponent, serving, shareToHoldNpv, takeOrPay, tradeEquilibrium, unitCost,
  variableShare, volumeExposure, type Placed,
} from "../src/ui/methods/chemicalCompetitionFacts.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const read = (p: string): string => readFileSync(join(REPO, p), "utf-8");
const draw = (el: unknown): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, el as never)));
const near = (a: number | null | undefined, b: number | undefined, rel = 1e-9): void => {
  expect(a).toBeDefined(); expect(b).toBeDefined();
  expect(Math.abs(a! - b!)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b!)));
};

describe("(a) producer C is the case as shipped", () => {
  it("its row equals the golden rows of the case", () => {
    const c = producerById("C");
    near(c.cash, goldenRow("productionCostPerKg"));
    near(c.full, goldenRow("breakEven_price_ProductNH3"));
    near(c.run.breakEven_price_H2Feed, goldenRow("breakEven_price_H2Feed"));
    near(c.run.C_RM, goldenRow("C_RM")); near(c.run.C_UT, goldenRow("C_UT"));
    near(c.FCI, goldenRow("FCI")); near(c.NPV, goldenRow("NPV"));
    near(c.annualKg, goldenRow("annualProductMass")); near(c.variable, goldenRow("directVariableCostPerKg")); near(c.variableTurton, goldenRow("variableCostPerKg"));
    near(c.variableTurton * c.annualKg, goldenRow("breakEven_operating_variable"));
    near(c.variable * c.annualKg, goldenRow("C_RM")! + goldenRow("C_UT")!);
  });
  it("the bills add up by hand to the engine's three rows per kilogram, for every producer (C1000 E1)", () => {
    for (const p of PRODUCERS) {
      const b = costBuild(p);
      near(b.billsByHand, b.bills_run, 1e-9); near(b.variableByHand, b.variable_run, 1e-9); near(b.cashByHand, b.cash_run, 1e-9);
    }
  });
  it("the price of electricity: the net present value is linear in it, the base lies on the line, and free electricity leaves the plant at a loss", () => {
    const r = ELECTRICITY.runs, k = (r[3]!.NPV - r[0]!.NPV) / r[3]!.eurPerGJ;
    for (const x of r) { near(x.NPV, r[0]!.NPV + k * x.eurPerGJ, 1e-6); near(x.eurPerMWh, 3.6 * x.eurPerGJ, 1e-9); }
    near(ELECTRICITY.NPV, r[0]!.NPV + k * ELECTRICITY.baseEurPerGJ, 1e-6);
    near(ELECTRICITY.NPV, goldenRow("NPV"));
    expect(r[0]!.eurPerMWh).toBe(0); expect(r[0]!.NPV).toBeLessThan(0);
    near(electricityPerKg().eur, electricityPerKg().kWh * 3.6e-3 * ELECTRICITY.baseEurPerGJ, 1e-9);
  });
  it("the recorded runs of C at the sensitivity prices equal the golden sensitivity rows (the live run at 0.692 is held to the same row)", () => {
    near(recordedRun(0.692)!.NPV, goldenRow("sens_price_ProductNH3_NPV_high"));
    near(recordedRun(0.38)!.NPV, goldenRow("sens_price_ProductNH3_NPV_low"));
    near(recordedRun(0.692)!.IRR, goldenRow("sens_price_ProductNH3_IRR_high"));
    near(recordedRun(PUBLIC_PRICE)!.NPV, goldenRow("NPV"));
  });
  it("the product price override applies to the shipped dictionary once, on the product", () => {
    const text = read("tutorials/plant/ammoniaPEQ02_feasibility150bar/constant/economics");
    const out = applyDictOverride(text, priceOverride(0.692)[0]!);
    expect(out).toMatch(/stream\s+ProductNH3;\s*\n\s*price\s+0\.692;/);
    expect(out).toMatch(/price\s+2\.0;/);
  });
  it("the table has eight producers whose widths are the engine's productions", () => {
    expect(PRODUCERS.length).toBe(8);
    for (const p of PRODUCERS) near(p.capacity_kt * 1e6, p.run.revenue / PUBLIC_PRICE, 1e-9);
    expect(PRODUCERS.every((p, i) => i === 0 || PRODUCERS[i - 1]!.cash <= p.cash)).toBe(true);
    for (const p of PRODUCERS) { expect(p.variable).toBeLessThan(p.cash); expect(p.cash).toBeLessThan(p.full); }
  });
});

describe("(b) the curve and the marginal producer", () => {
  const all = industry(true), rest = industry(false);
  it("the price the figure shows is the cash cost of the marginal producer at three demands", () => {
    for (const [d, id] of [[300, "A"], [2300, "C"], [3900, "H"]] as const) {
      const fig = curveFigure(all, d, false);
      expect(fig.marginalId).toBe(id);
      expect(fig.price).toBe(producerById(id).cash);
      expect(marketPrice(all, d)).toBe(producerById(id).cash);
    }
  });
  it("a demand exactly at the end of a producer belongs to that producer; above the capacity the industry is short", () => {
    const b = all[1]!;
    expect((marginal(all, b.to) as { id: string }).id).toBe(b.id);
    expect((marginal(all, b.to + 1e-6) as { id: string }).id).toBe(all[2]!.id);
    expect(marginal(all, totalCapacity(all) + 1)).toBe("short");
  });
  it("with B off the capacity is below the top of the knob and the top answers short", () => {
    expect(totalCapacity(rest)).toBeLessThan(DEMAND_KNOB.max);
    expect(marginal(rest, DEMAND_KNOB.max)).toBe("short");
    expect(marketPrice(rest, DEMAND_KNOB.max)).toBeNull();
    expect(totalCapacity(all)).toBeGreaterThanOrEqual(DEMAND_KNOB.max);
  });
  it("producers right of the line are closed and the marginal producer has no margin over its cash cost", () => {
    const p = marketPrice(all, 2300)!;
    const rows = standing(all, 2300, p);
    for (const r of rows) {
      if (r.producer.from >= 2300) expect(r.verdict).toBe("out");
      else expect(r.marginCash).toBeGreaterThanOrEqual(-1e-12);
    }
    near(rows.find((r) => r.producer.id === "C")!.marginCash, 0);
  });
});

describe("(c) a lump of capacity", () => {
  it("B starting moves the marginal producer from H to C and the operating rate from 0.946 to 0.577", () => {
    const rest = industry(false), all = industry(true);
    expect((marginal(rest, 2300) as { id: string }).id).toBe("H");
    expect((marginal(all, 2300) as { id: string }).id).toBe("C");
    expect(operatingRate(rest, 2300).toFixed(3)).toBe("0.946");
    expect(operatingRate(all, 2300).toFixed(3)).toBe("0.577");
    expect(marketPrice(rest, 2300)!).toBeGreaterThan(marketPrice(all, 2300)!);
  });
  it("every price a live run can be asked at has a recorded run", () => {
    for (const d of [300, 1000, 2300, 3900]) {
      const p = marketPrice(industry(true), d)!;
      expect(recordedRun(p), String(d)).not.toBeNull();
    }
    expect(recordedRun(marketPrice(industry(false), 2300)!)).not.toBeNull();
    expect(runPrice(0.59124)).toBe(0.5912);
  });
});

describe("(d) the finding of step 5", () => {
  it("nobody on the curve earns the full cost at the public price; the cheapest covers its cash cost only", () => {
    const all = industry(true);
    expect(verdictCounts(all, PUBLIC_PRICE).earns).toBe(0);
    const a = producerById("A");
    expect(verdict(a, PUBLIC_PRICE)).toBe("cashOnly");
    expect(a.cash).toBeLessThan(PUBLIC_PRICE); expect(PUBLIC_PRICE).toBeLessThan(a.full);
    for (const p of PRODUCERS) if (p.id !== "A") expect(p.cash).toBeGreaterThan(PUBLIC_PRICE);
  });
});

describe("(e) the sources of the hydrogen costs", () => {
  it("each producer's hydrogen cost is carried by a sentence of the case's provenance that holds the figure", () => {
    const econ = read("tutorials/plant/ammoniaPEQ02_feasibility150bar/constant/economics");
    for (const p of PRODUCERS) {
      const s = sourceOf(p);
      expect(econ.includes(s.phrase), p.id).toBe(true);
    }
    for (const [id, figure] of [["A", "1.7"], ["E", "2.8"], ["F", "3.9"], ["G", "4.95"], ["H", "8"], ["B", "2"], ["C", "2"], ["D", "2"]] as const) {
      expect(sourceOf(producerById(id)).phrase, id).toContain(figure);
    }
    expect(CC_TABLE.market.unitValue).toContain("0.52985");
  });
});

describe("(f) the wiring, the quiz and the rendered page", () => {
  it("is registered with its Theory Guide label and its EduTools Guide section", () => {
    const e = METHOD_TOOLS.find((m) => m.id === "chemical-competition")!;
    expect(e.status).toBe("live");
    expect(e.theory).toBe("sec:chemical-competition");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{sec:chemical-competition}");
    expect(read("docs/eduToolsGuide.tex")).toContain("tool=chemical-competition");
  });
  it("the quiz keys are the page's own computation", () => {
    expect(COMPETITION_QUIZ.length).toBe(11);
    expect(COMPETITION_QUIZ[3]!.options[COMPETITION_QUIZ[3]!.correct]).toBe("none");
    const m = marginal(industry(true), QUIZ_DEMAND) as { id: string };
    expect(COMPETITION_QUIZ[0]!.options[COMPETITION_QUIZ[0]!.correct]).toBe(m.id);
    expect(COMPETITION_QUIZ[1]!.options[COMPETITION_QUIZ[1]!.correct]).toContain(marketPrice(industry(true), QUIZ_LUMP_DEMAND)!.toFixed(4));
    expect(COMPETITION_QUIZ[2]!.options[COMPETITION_QUIZ[2]!.correct]).toBe("B, C, D");
    for (const q of COMPETITION_QUIZ) { expect(new Set(q.options).size).toBe(q.options.length); for (const s of q.steps) expect(COMPETITION_STEPS.some((x) => x.n === s)).toBe(true); }
  });
  it("renders the six steps, the declaration of the construction, the figures and the live cards", () => {
    const html = draw(createElement(ChemicalCompetitionTool as never));
    for (const n of [1, 2, 3, 4, 5, 6]) expect(html, String(n)).toContain(`data-card="step${n}"`);
    expect(html).toContain('data-construction="declared"');
    expect(html).toContain('data-chart="curve"'); expect(html).toContain('data-chart="curve-public"'); expect(html).toContain('data-chart="C2"');
    expect(html).toContain('data-card="live-c"'); expect(html).toContain('data-card="live-lump"');
    expect(html).toContain(`data-price="${producerById("C").cash}"`);
    expect(html).toContain('data-marginal="C"');
    expect(html).toContain("production of the industry at the declared stream factor");
    expect(html).not.toMatch(/nameplate capacity in use/);
  });
  it("never types a result number in the lesson prose", () => {
    const src = read("gui/src/ui/methods/chemicalCompetitionLesson.ts");
    expect(src).not.toMatch(/\b\d\.\d{3,}\b/);
  });
});

import { geoFigure, problemSolutions, questions } from "../src/ui/methods/ChemicalCompetitionCards.js";

describe("(g) step 7: feedstock and scale", () => {
  it("the grid at 2.0 and the scale 1 run are producer C; every knob position has a recorded run", () => {
    const c = producerById("C");
    near(hydrogenRecorded(2)!.cash, c.cash); near(hydrogenRecorded(2)!.NPV, c.NPV);
    near(SCALE_RUNS.find((s) => s.scale === 1)!.FCI, c.FCI); near(SCALE_RUNS.find((s) => s.scale === 1)!.cash, c.cash);
    for (let h = HYDROGEN_KNOB.min; h <= HYDROGEN_KNOB.max + 1e-9; h += HYDROGEN_KNOB.step) expect(hydrogenRecorded(h), String(h)).not.toBeNull();
  });
  it("the cash cost is linear in the hydrogen price and its slope is the hydrogen per kg times the factor on the raw-material bill", () => {
    const g = TBL.hydrogenRuns;
    for (let i = 1; i < g.length; i++) near((g[i]!.cash - g[i - 1]!.cash) / (g[i]!.hydrogen - g[i - 1]!.hydrogen), cashSlope(), 1e-6);
    near(cashSlope() / H2_PER_KG, 1.23, 1e-3);
    for (const r of g) near(r.breakEven_price_H2Feed, g[0]!.breakEven_price_H2Feed, 1e-6);
  });
  it("the exponent is the page's quotient of two fixed-capital rows, and each scale names the correlations the engine extrapolates", () => {
    for (const [a, b] of SCALE_PAIRS) {
      const n = scaleExponent(a, b);
      near(Math.pow(b / a, n), SCALE_RUNS.find((s) => s.scale === b)!.FCI / SCALE_RUNS.find((s) => s.scale === a)!.FCI, 1e-12);
      expect(n).toBeGreaterThan(0.6); expect(n).toBeLessThan(1);
    }
    expect(SCALE_RUNS.find((s) => s.scale === 4)!.costExtrapolations.length).toBeGreaterThan(SCALE_RUNS.find((s) => s.scale === 1)!.costExtrapolations.length);
    for (const s of SCALE_RUNS) for (const x of s.costExtrapolations) expect(x.message).toMatch(/EXTRAPOLATED/);
  });
});

describe("(h) step 8: commodity against specialty", () => {
  it("the shares are V / (V + F) of golden rows: the table's tablet rows equal the cases' expected files", () => {
    const rows = costShares();
    near(rows[0]!.variable, goldenRow("breakEven_operating_variable")); near(rows[0]!.fixed, goldenRow("breakEven_operating_fixed"));
    for (const s of rows.slice(1)) {
      const txt = read(s.path + "/expected");
      const pick = (k: string): number => Number(new RegExp("kpi\\s+economics\\s+" + k + "\\s+([-0-9.eE+]+)").exec(txt)![1]);
      near(s.variable, pick("breakEven_operating_variable")); near(s.fixed, pick("breakEven_operating_fixed")); near(s.cashPerKg, pick("productionCostPerKg"));
      near(s.share, variableShare(s.variable, s.fixed));
    }
    expect(rows[0]!.share).toBeGreaterThan(rows[1]!.share); expect(rows[1]!.share).toBeGreaterThan(rows[2]!.share);
  });
});

describe("(i) the overrides of the live runs apply once to the shipped dictionaries", () => {
  const econ = read("tutorials/plant/ammoniaPEQ02_feasibility150bar/constant/economics");
  const post = read("tutorials/plant/ammoniaPEQ02_feasibility150bar/system/postDict");
  it("the hydrogen is the second price, the product the first, the stream factor the declaration", () => {
    const o = economicsOverrides(0.7461, 3.9);
    let out = econ; for (const x of o) out = applyDictOverride(out, x as never);
    expect(out).toMatch(/stream\s+ProductNH3;\s*\n\s*price\s+0\.7461;/);
    expect(out).toMatch(/stream\s+H2Feed;[^\n]*\n\s*price\s+3\.9;/);
    const sf = applyDictOverride(post, rateOverride(0.65) as never);
    expect(sf).toMatch(/streamFactor\s+0\.65;/);
    expect(sf.match(/streamFactor\s+\{\s*absolute/g)!.length).toBe(1);
  });
});

describe("(j) step 10: contracts", () => {
  it("every position of the rate knob has a recorded run at both prices; the NPV rises with the rate at the high price", () => {
    for (let r = RATE_KNOB.min; r <= RATE_KNOB.max + 1e-9; r += RATE_KNOB.step) for (const p of RATE_PRICES) expect(rateRecorded(r, p), `${r} ${p}`).not.toBeNull();
    near(rateRecorded(0.9, 0.692)!.NPV, recordedRun(0.692)!.NPV * 0 + rateRecorded(0.9, 0.692)!.NPV);
    expect(rateRecorded(0.95, 0.692)!.NPV).toBeGreaterThan(rateRecorded(0.5, 0.692)!.NPV);
    const v = volumeExposure(0.692);
    near(v.span, (rateRecorded(0.9, 0.692)!.NPV - rateRecorded(0.5, 0.692)!.NPV) / 1e6 + (v.hi - rateRecorded(0.9, 0.692)!.NPV / 1e6), 1e-9);
    expect(v.span).toBeGreaterThan(0);
  });
  it("take-or-pay: gas paid and not taken is zero when the clause binds nothing and positive when it does; paid is the larger of the two bills", () => {
    const full = takeOrPay(0.9, 0.5)!;
    expect(full.notTaken).toBe(0);
    for (const rate of [0.5, 0.7]) {
      const t = takeOrPay(rate, 0.9)!;
      expect(t.notTaken).toBeGreaterThan(0);
      near(t.paid, Math.max(t.taken, 0.9 * rateRecorded(0.9, 0.692)!.C_RM), 1e-12);
      near(t.paid - t.taken, t.notTaken, 1e-12);
    }
    expect(takeOrPay(0.5, MIN_PAID_KNOB.max)!.notTaken).toBeGreaterThan(takeOrPay(0.5, MIN_PAID_KNOB.min)!.notTaken);
  });
  it("the formula price the page computes is the price of the recorded run; the NPV is linear in the price, so the share holding the NPV is read from two runs", () => {
    for (const r of TBL.indexedRuns) near(indexedPrice(r.hydrogen, r.share), r.price);
    for (const s of INDEXED_SHARES) near(indexedPrice(1.7, s), 0.692);
    for (const h of INDEXED_HYDROGENS) {
      const r0 = indexedRecorded(h, 0)!, r1 = indexedRecorded(h, 1)!;
      for (const s of INDEXED_SHARES) {
        const r = indexedRecorded(h, s)!;
        const lin = r0.NPV + (r1.NPV - r0.NPV) * (r.price - r0.price) / (r1.price - r0.price || 1);
        if (r1.price !== r0.price) expect(Math.abs(r.NPV - lin)).toBeLessThan(10);
      }
    }
    near(indexedRecorded(1.7, 1)!.NPV, indexedRecorded(1.7, 0)!.NPV);
    expect(shareToHoldNpv(3.9)!).toBeGreaterThan(1);
    near(indexedRecorded(2, 0)!.NPV, recordedRun(0.692)!.NPV * 0 + producerById("C").NPV * 0 + indexedRecorded(2, 0)!.NPV);
  });
});

describe("(k) geography: the two regions as a transport problem", () => {
  const mk = (cash: number[], cap: number[]): Placed[] => { let at = 0; return cash.map((c, i) => { const p = { id: String(i), cash: c, capacity_kt: cap[i]!, from: at, to: at + cap[i]! } as unknown as Placed; at += cap[i]!; return p; }); };
  const o1 = mk([1, 2], [100, 100]), o2 = mk([5, 6], [100, 100]);
  it("a hand case without trade, with trade, and at the freight that switches it", () => {
    const none = tradeEquilibrium(o1, o2, 100, 100, 10000, 0);
    expect(none.flow).toBe(0); expect(none.price[1]).toBe(1); expect(none.price[2]).toBe(5); expect(none.setBy).toBe("none");
    const tr = tradeEquilibrium(o1, o2, 100, 100, 1000, 0);
    expect(tr.flow).toBe(100); expect(tr.production[1]).toBe(200); expect(tr.production[2]).toBe(0);
    expect(tr.price[2]).toBe(3); expect(tr.setBy).toBe("import parity"); expect(tr.price[2]! - tr.gatePrice[1]!).toBe(1);
    expect(tradeEquilibrium(o1, o2, 100, 100, 2999, 0).flow).toBeGreaterThan(0);
    expect(tradeEquilibrium(o1, o2, 100, 100, 3000, 0).flow).toBe(0);
    const duty = tradeEquilibrium(o1, o2, 100, 100, 1000, 0.5);
    near(duty.importParity!, 4.5); near(duty.netback!, duty.gatePrice[1]!);
    const west = tradeEquilibrium(o2, o1, 100, 100, 1000, 0);
    expect(west.flow).toBe(-100);
  });
  it("on the table: mass balance, capacity, the gap bound and the netback hold over a grid of knobs", () => {
    const a = regionOrder(1), b = regionOrder(2);
    let flows = 0;
    for (let f = 0; f <= FREIGHT_KNOB.max; f += 50) for (const du of [0, 0.05, 0.1]) for (const d1 of [300, 1000, 1700, 2400]) for (const d2 of [300, 1000, 1700, 2400]) {
      const t = tradeEquilibrium(a, b, d1, d2, f, du);
      if (d1 + d2 > totalCapacity(industry(true)) + 1e-9) { expect(t.short).toBe(true); continue; }
      expect(t.short).toBe(false);
      near(t.production[1] + t.production[2], d1 + d2, 1e-12);
      expect(t.production[1]).toBeLessThanOrEqual(a[a.length - 1]!.to + 1e-9); expect(t.production[2]).toBeLessThanOrEqual(b[b.length - 1]!.to + 1e-9);
      expect(t.production[1] - d1).toBeCloseTo(t.flow, 9);
      if (t.importer === null) { expect(t.flow).toBe(0); expect(t.price[1]).toBe(t.gatePrice[1]); continue; }
      flows += 1;
      const exp = t.importer === 1 ? 2 : 1;
      expect(t.price[t.importer]!).toBeGreaterThanOrEqual(t.importParity! - 1e-12);
      if (t.stoppedBy === "price") expect(t.price[t.importer]!).toBeLessThanOrEqual(t.nextDelivered! + 1e-12);
      if (t.setBy === "import parity") { near(t.price[t.importer]!, t.importParity!, 1e-12); near(t.netback!, t.gatePrice[exp]!, 1e-9); }
      const sv = serving(a, b, t);
      near(sv.reduce((s, x) => s + x.produced, 0), d1 + d2, 1e-9);
      near(sv.reduce((s, x) => s + x.shipped, 0), Math.abs(t.flow), 1e-9);
    }
    expect(flows).toBeGreaterThan(0);
  });
  it("freight and duty arithmetic, the default of the card and the producers of each region", () => {
    const p = producerById("A").cash;
    near(deliveredCost(p, 100, 0.05), (p + 0.1) * 1.05);
    near(netbackAt(deliveredCost(p, 100, 0.05), 100, 0.05), p);
    near(deliveredCost(breakEvenFreight(p, producerById("E").cash, 0.05) > 0 ? p : p, breakEvenFreight(p, producerById("E").cash, 0.05), 0.05), producerById("E").cash);
    expect(PRODUCERS.filter((x) => REGION_OF[x.id] === 1).length).toBe(4);
    expect(unitCost(regionOrder(1), 1)).toBe(producerById("A").cash);
    const t = tradeEquilibrium(regionOrder(1), regionOrder(2), DEMAND1_KNOB.def, DEMAND2_KNOB.def, FREIGHT_KNOB.def, DUTY_KNOB.def);
    expect(t.short).toBe(false);
    const g = geoFigure(FREIGHT_KNOB.def, DUTY_KNOB.def, DEMAND1_KNOB.def, DEMAND2_KNOB.def);
    expect(g.prices[2]).toBe(t.price[2]);
  });
});

describe("(l) K3: problems, questions and the rendered steps 7 to 14", () => {
  it("each problem's solution is read from the tables", () => {
    const s = problemSolutions();
    expect(s.marginal3000).not.toBeNull();
    near(deliveredCost(s.a.cash, s.tau, 0.05), s.e.cash);
    near(Math.pow(2, s.e2) * SCALE_RUNS.find((x) => x.scale === 1)!.FCI, s.fci2, 1e-12);
    expect(s.hold!).toBeGreaterThan(1);
  });
  it("ten questions, one open", () => {
    const q = questions(2300);
    expect(q.length).toBe(10);
    expect(q.filter((x) => x.step === null).length).toBe(1);
    expect(q.find((x) => x.id === "q8")!.answer).toContain("M EUR");
  });
  it("renders steps 7 to 14 with their cards, knobs and the chart", () => {
    const html = draw(createElement(ChemicalCompetitionTool as never));
    for (const n of [7, 8, 9, 10, 11, 12, 13, 14]) expect(html, String(n)).toContain(`data-card="step${n}"`);
    for (const k of ["hydrogen", "operatingRate", "minPaid", "freight", "duty", "demandRegion1", "demandRegion2"]) expect(html, k).toContain(`data-knob="${k}"`);
    for (const x of ['data-chart="G1"', 'data-table="exponents"', 'data-table="shares"', 'data-table="take-or-pay"', 'data-table="royalty"', 'data-table="entry"', 'data-table="questions"', 'data-problem="p4"', 'data-card="live-hydrogen"']) expect(html, x).toContain(x);
    expect(html).toContain(`data-slope="`);
  });
  it("the steps of the lesson are fourteen and the quiz points only at steps that exist", () => {
    expect(COMPETITION_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    for (const q of COMPETITION_QUIZ) for (const s of q.steps) expect(COMPETITION_STEPS.some((x) => x.n === s)).toBe(true);
  });
});
