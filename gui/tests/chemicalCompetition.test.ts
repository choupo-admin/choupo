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
  chemicalCompetition -- the chapter "How chemical companies compete" (C779, slice K1).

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
    near(c.variableTurton * c.annualKg, goldenRow("breakEven_operating_variable"));
    near(c.variable * c.annualKg, goldenRow("C_RM")! + goldenRow("C_UT")!);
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
    expect(COMPETITION_QUIZ.length).toBe(4);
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
    expect(src).not.toMatch(/\b0\.5[0-9]{3}\b|\b1\.9[0-9]{3}\b/);
  });
});
