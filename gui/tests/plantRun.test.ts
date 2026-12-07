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
  plantRun.test -- "Operating cost, cash flow and break-even of a plant"
  (commission C212, item B).

  Every number is recomputed by arithmetic written out here (hand-worked
  literals for a small plant whose lines can be added up on paper), and every
  engine statement the page prints is held to the engine source it cites:
  the file must contain the quoted text AT the line the page gives.
\*---------------------------------------------------------------------------*/

import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import {
  ENGINE_ABSENCES, ENGINE_FACTS, RANGES, actualised, annuityFactor, apparentConsumption,
  breakEvenOf, cashFlowOf, cifOf, classSchedule, compareDepreciation, composedRate,
  converted, crewOf, enginePositions, groupsOf, itemise, nominalRate, npvOf,
  paybackOf, plantStart, sensitivityOf, turton, unitMargin, irrOf, type RunPlant,
} from "../src/ui/methods/plantRunMath.js";
import { PLANT_RUN_QUIZ, PLANT_RUN_STEPS } from "../src/ui/methods/plantRunLesson.js";
import {
  comdOf, elasticityFromBreakEven, npvOfRows, operatingBreakEven, simplePaybackOfRows, operatorsPerShift,
  otherCharges, paybackOfRows, readAppraisalLog, econOverrides, ECON_DEFAULTS,
} from "../src/ui/methods/plantRunEngine.js";
import { PlantRunTool } from "../src/ui/methods/PlantRunTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const REPO = new URL("../../", import.meta.url);
const read = (rel: string): string => readFileSync(new URL(rel, REPO), "utf-8");
const near = (a: number, b: number, rel = 1e-9) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));

/** A small plant whose lines add up on paper (all money in million EUR). */
function small(over: Partial<RunPlant> = {}): RunPlant {
  return {
    ...plantStart(),
    capacity: 10, load: 1, price: 2,
    rawMaterial: 8, catalystSolvent: 0, utilities: 2,
    operatorsPerShift: 1, shiftsPerDay: 1, daysPerYear: 245, hoursPerShift: 8,
    hoursPerOperatorYear: 1960, wage: 50,
    fci: 10, workingCapital: 1, salvage: 0, life: 10, deprLife: 10,
    supervision: 0.1, maintenance: 0.05, supplies: 0.1, laboratory: 0,
    overhead: 0.5, taxes: 0.02, insurance: 0.01, royalty: 0,
    admin: 0, selling: 0.1, research: 0.05, rent: 0, financing: 0,
    tax: 0.5, rate: 0.1,
    ...over,
  };
}

describe("the engine statements are held to the engine source at the line the page gives", () => {
  for (const [id, g] of Object.entries(ENGINE_FACTS)) {
    it(`${id}: ${g.file}:${g.line}`, () => {
      expect(existsSync(new URL(g.file, REPO)), g.file).toBe(true);
      const lines = read(g.file).split("\n");
      expect(lines[g.line - 1] ?? "", `line ${g.line}`).toContain(g.needle);
    });
  }
  it("the absences are stated for the two things the engine lacks (the break-even and the royalty are now facts, held to their lines above)", () => {
    expect(ENGINE_ABSENCES.map((a) => a.id).sort()).toEqual(["classes", "itemised"]);
    const src = read("src/postProcessing/EconomicsPass.cpp");
    // no function or key for an asset class (a break-even and a royalty exist since 2026-11-04)
    expect(src).not.toMatch(/assetClass/);
  });
});

describe("the factors carry a pointer to the book and no range", () => {
  it("no range is shipped: a range recalled and not checked would be falsely sourced", () => {
    for (const r of RANGES) {
      expect(r.lo, r.key).toBeNull(); expect(r.hi, r.key).toBeNull();
      expect(r.source, r.key).toMatch(/declare/);
      expect(r.source, r.key).not.toMatch(/\d+\s*(-|to)\s*\d+\s*%/);
    }
  });
  it("the factors a book tabulates point to it by edition and chapter", () => {
    const pointed = RANGES.filter((r) => r.source.includes("Peters, Timmerhaus & West (2003)"));
    expect(pointed.map((r) => r.key).sort()).toEqual(["admin", "insurance", "laboratory", "maintenance",
      "overhead", "research", "selling", "supervision", "supplies", "taxes"]);
  });
});

describe("labour by shifts", () => {
  it("three shifts of 8 h on 330 days, 6 on duty, 1960 h paid: 7920 h, 4.0408 per post, 25 hired", () => {
    const c = crewOf(plantStart());
    expect(c.postHours).toBe(3 * 8 * 330);
    near(c.perPost, 7920 / 1960);
    expect(c.hired).toBe(25);                     // ceil(6 x 4.0408 = 24.24)
    near(c.cost, 25 * 28 * 1960 / 1e6);           // 1.372 M EUR
  });
  it("one shift of 8 h on 245 days, 1960 h paid: exactly one person per post", () => {
    const c = crewOf(small());
    expect(c.perPost).toBe(1);
    expect(c.hired).toBe(1);
    near(c.cost, 0.098);
  });
  it("one shift on 330 days needs 8 x 330/1960 = 1.347 per post: 6 on duty -> 9", () => {
    expect(crewOf({ ...plantStart(), shiftsPerDay: 1 }).hired).toBe(9);
  });
  it("round the clock is 8760/1960 = 4.469 per post, and the engine's factor is 4.5", () => {
    near(crewOf(plantStart()).roundTheClock, 8760 / 1960);
    expect(enginePositions(6)).toBe(27);
  });
});

describe("the cost of production, itemised (hand-worked small plant)", () => {
  const c = itemise(small());
  it("the direct lines", () => {
    near(c.labour, 0.098); near(c.supervision, 0.0098); near(c.maintenance, 0.5);
    near(c.supplies, 0.05); near(c.rawMaterial, 8); near(c.utilities, 2);
    near(c.directTotal, 10.6578);
  });
  it("overhead is 50 % of labour + supervision + maintenance", () => { near(c.overhead, 0.3039); });
  it("fixed lines: depreciation 1, taxes 0.2, insurance 0.1", () => {
    near(c.depreciation, 1); near(c.taxes, 0.2); near(c.insurance, 0.1); near(c.fixedTotal, 1.3);
  });
  it("selling and research are fractions of the cost itself: T = A/(1 - 0.15), A = 12.2617", () => {
    near(c.manufacturing, 10.6578 + 0.3039 + 1.3);
    near(c.total, 14.42552941176471);
    near(c.selling, 1.442552941176471); near(c.research, 0.7212764705882355);
    near(c.cash, 13.42552941176471);
    near(c.selling / c.total, 0.1); near(c.research / c.total, 0.05);
  });
  it("financing and rent add to the total, and rent is a fixed line", () => {
    near(itemise(small({ financing: 0.7 })).total, 14.42552941176471 + 0.7);
    const r = itemise(small({ rent: 0.3 }));
    near(r.fixedTotal, 1.6);
  });
  it("a royalty is a rate on sales and follows the quantity", () => {
    const r1 = itemise(small({ royalty: 0.03 }), 1), r5 = itemise(small({ royalty: 0.03 }), 0.5);
    near(r1.royalty, 0.03 * 20); near(r5.royalty, 0.03 * 10);
  });
});

describe("Choupo's three terms on the same bills", () => {
  it("COM_d = 0.180 I + 2.73 C_OL + 1.23 (C_RM + C_UT), with C_WT = 0", () => {
    const t = turton(small());
    near(t.termFci, 1.8); near(t.termLabour, 2.73 * 0.098); near(t.termVariable, 12.3);
    near(t.comD, 14.36754);
    expect(t.cWT).toBe(0);
  });
  it("the catalyst and solvent bill is part of C_RM", () => {
    near(turton(small({ catalystSolvent: 1 })).cRM, 9);
  });
  it("the four regrouped lines add up to the itemised cash cost", () => {
    const g = groupsOf(small());
    near(g.fciRelated + g.labourRelated + g.variable + g.sellingResearch, itemise(small()).cash);
    const d = groupsOf(plantStart());
    near(d.fciRelated + d.labourRelated + d.variable + d.sellingResearch, itemise(plantStart()).cash);
  });
  it("hand values of the groups on the small plant", () => {
    const g = groupsOf(small());
    near(g.variable, 10);
    near(g.fciRelated, 0.5 + 0.05 + 0.2 + 0.1 + 0.5 * 0.5);          // 1.1 with overhead on maintenance
    near(g.labourRelated, 0.098 + 0.0098 + 0.5 * (0.098 + 0.0098));
    near(g.sellingResearch, 1.442552941176471 + 0.7212764705882355);
  });
});

describe("depreciation by asset class", () => {
  const cs = [
    { name: "A", cost: 6, life: 3, residual: 0 },
    { name: "B", cost: 4, life: 10, residual: 0.5 },
  ];
  it("schedule: 2 + 0.2 for three years, then 0.2 to year 10, then nothing", () => {
    const s = classSchedule(cs, 12);
    near(s[0]!, 2.2); near(s[2]!, 2.2); near(s[3]!, 0.2); near(s[9]!, 0.2); expect(s[10]).toBe(0);
  });
  it("present value of the shield at t = 0.5, i = 10 %: 3.1013 by class, 3.7908 by one 5-year line", () => {
    const r = compareDepreciation(cs, 5, 0.5, 0.1, 25);
    near(r.pvShieldClass, 3.1013087015546903, 1e-9);
    near(r.pvShieldSingle, 0.5 * 2 * annuityFactor(0.1, 5));
    near(r.pvShieldSingle, 3.7907867694084474, 1e-9);
    near(r.total, 10); near(r.bookClass, 2); near(r.bookSingle, 0);
  });
  it("when the lives and residuals coincide the two ways are the same", () => {
    const r = compareDepreciation([{ name: "X", cost: 30, life: 3, residual: 0 }], 3, 0.3, 0.08, 10);
    near(r.pvShieldClass, r.pvShieldSingle);
  });
});

describe("the cash flow, NPV, IRR and payback", () => {
  it("year j: (S - K - d)(1 - t) + d, with W and the taxed salvage back in the last year", () => {
    const p = small({ salvage: 0.1 });
    const r = cashFlowOf(p);
    const c = itemise(p);
    const C = (c.sales - c.cash - 1) * 0.5 + 1;
    near(r.cf[0]!, -(10 + 1));
    near(r.cf[1]!, C);
    near(r.cf[10]!, C + 1 + 0.1 * 10 * 0.5);
  });
  it("with the whole plant depreciated over the life the NPV is the annuity formula", () => {
    const p = small();
    const c = itemise(p);
    const C = (c.sales - c.cash - 1) * 0.5 + 1;
    const a = (1 - Math.pow(1.1, -10)) / 0.1;
    near(cashFlowOf(p).npv, -11 + C * a + 1 / Math.pow(1.1, 10));
  });
  it("the IRR is a root of the NPV", () => {
    const r = cashFlowOf(small());
    expect(r.irr).not.toBeNull();
    near(npvOf(r.cf, r.irr!), 0, 1e-7);
    expect(irrOf([-100, 60, 60])).not.toBeNull();
  });
  it("payback: [-100, 50, 50, 50] is 2.0 years simple and 2.352 discounted at 10 %", () => {
    near(paybackOf([-100, 50, 50, 50], 0)!, 2);
    near(paybackOf([-100, 50, 50, 50], 0.1)!, 2 + 13.223140495867769 / 37.565740045078884, 1e-9);
    expect(paybackOf([-100, 10, 10], 0)).toBeNull();
  });
  it("the Choupo cost route uses COM_d in place of the itemised cash cost", () => {
    const r = cashFlowOf(small(), "turton");
    near(r.cash, 14.36754);
  });
  it("the discount rate: (1.03)(1.06) - 1 = 9.18 %; with 2 % inflation (1.0918)(1.02) - 1", () => {
    near(composedRate(0.03, 0.06), 0.0918);
    near(nominalRate(0.0918, 0.02), 1.0918 * 1.02 - 1);
  });
});

describe("the break-even capacity", () => {
  // all factors zero: fixed = labour 0.098 + depreciation 1 = 1.098; variable 8 + 2 = 10; sales 20
  const z = small({ supervision: 0, maintenance: 0, supplies: 0, overhead: 0, taxes: 0, insurance: 0,
    selling: 0, research: 0, utilities: 0, workingCapital: 0 });
  it("accounting: 1.098 / (20 - 8) = 9.15 %", () => {
    const b = breakEvenOf(z);
    near(b.fixed, 1.098); near(b.variableFull, 8); near(b.salesFull, 20);
    near(b.accounting!, 1.098 / 12);
    near(b.cash!, 0.098 / 12);
  });
  it("the NPV break-even put back into the cash flow returns zero, on every route", () => {
    for (const route of ["itemised", "turton"] as const) {
      const b = breakEvenOf(plantStart(), route);
      expect(b.npv, route).not.toBeNull();
      near(cashFlowOf({ ...plantStart(), load: b.npv! }, route).npv, 0, 1e-9);
    }
  });
  it("the accounting break-even puts sales equal to the total cost", () => {
    const p = plantStart();
    const b = breakEvenOf(p);
    const c = itemise(p, b.accounting!);
    near(c.sales, c.total, 1e-9);
  });
  it("the NPV break-even is above the accounting one when capital must also be repaid", () => {
    const b = breakEvenOf(plantStart());
    expect(b.npv!).toBeGreaterThan(b.cash!);
  });
});

describe("the sensitivity and the elasticity", () => {
  const p = plantStart();
  const rows = sensitivityOf(p, 0.1);
  const base = cashFlowOf(p).npv;
  it("the price moves the NPV by 2 delta S (1 - t) a: sales enter every operating year after tax", () => {
    const r = rows.find((x) => x.key === "price")!;
    const S = p.price * p.capacity * p.load;
    // royalty is zero and the selling cost does not depend on the price
    near(r.npvHigh - r.npvLow, 2 * 0.1 * S * (1 - p.tax) * annuityFactor(p.rate, p.life), 1e-9);
    near(r.elasticity!, ((r.npvHigh - r.npvLow) / base) / 0.2, 1e-12);
  });
  it("sorted by the length of the bar, longest first", () => {
    for (let k = 1; k < rows.length; k++)
      expect(Math.abs(rows[k - 1]!.npvHigh - rows[k - 1]!.npvLow))
        .toBeGreaterThanOrEqual(Math.abs(rows[k]!.npvHigh - rows[k]!.npvLow) - 1e-12);
  });
  it("cost inputs carry their share of the cash cost and the flag at 10 %", () => {
    const rm = rows.find((x) => x.key === "rawMaterial")!;
    const c = itemise(p);
    near(rm.costShare!, c.rawMaterial / c.cash);
    expect(rm.above10).toBe(true);
    expect(rows.find((x) => x.key === "catalystSolvent")!.above10).toBe(false);
    expect(rows.find((x) => x.key === "price")!.costShare).toBeNull();
  });
  it("a zero base NPV leaves the elasticity undefined, not infinite", () => {
    const q = { ...p, load: breakEvenOf(p).npv! };
    expect(sensitivityOf(q, 0.1).every((r) => r.elasticity === null)).toBe(true);
  });
});

describe("the market arithmetic", () => {
  it("price index: 10 x 500/400 = 12.5", () => { near(actualised(10, 500, 400), 12.5); });
  it("currency: 100 x 1.1 = 110", () => { near(converted(100, 1.1), 110); });
  it("apparent consumption = 120 + 80 - 30 = 170", () => { expect(apparentConsumption(120, 80, 30)).toBe(170); });
  it("CIF = 1000 x (1 + 0.08 + 0.01) = 1090", () => { near(cifOf(1000, 0.08, 0.01), 1090); });
  it("unit margin: 2.7 - 1.9 = 0.8, 29.6 % of the price", () => {
    const m = unitMargin(2.7, 1.9);
    near(m.margin, 0.8); near(m.fraction, 0.8 / 2.7);
  });
});


/** The lines of economics04's run that the chapter reads: an excerpt of the engine's log
 *  (choupoSolve, tutorials/steady/economics/economics04_building_royalty_breakeven). */
const LOG04 = `  -- OPEX (Turton Eq. 8.1, COM_d) ------------------------------
    0.180 x FCI                  =         735091 EUR/yr
    N_OL = sqrt(6.29 + 31.7 x P^2 + 0.23 x N_np) = sqrt(6.29 + 31.7 x 0^2 + 0.23 x 1.0) = 2.55/shift -> 11.5 operating positions
    salary/operator = 30 EUR/h x 1960 h/yr = 58800 EUR/yr
    C_OL (labour)                =         675637 EUR/yr
    2.73  x C_OL                 =        1844490 EUR/yr
    C_RM (raw materials)         =        1182632 EUR/yr
    C_UT (utilities, allocated)  =              0 EUR/yr
    C_WT (waste)  NOT COSTED     =              0 EUR/yr  (explicit zero -- effluent/solids unpriced)
    1.23  x (C_RM+C_UT+C_WT)     =        1454638 EUR/yr
    COM_d (total)                =        4034218 EUR/yr   [depreciation NOT included]

  -- ROYALTY (declared patent window) -------------------------
    rate 0.0300 of the year's sales; carried by operating years 1..6; years 7..10 do not (the patent has expired)
    a cost of manufacture: deducted before the tax like COM_d; NOT inside COM_d above; total over the project 1153484 EUR
    source: author-set teaching assumption: a licence of the process at 3 % of sales

  -- BREAK-EVEN (three answers, three questions) -------------
    (1) OPERATING: the fraction x of nameplate production at which sales = cost of production, year at full production
        FIXED    F = 0.180 FCI + 2.73 C_OL + depreciation =        3033340 EUR/yr
        VARIABLE V = 1.23 (C_RM + C_UT + C_WT) at x = 1      =        1454638 EUR/yr
        SALES    R =        6215999 EUR/yr at x = 1  (net of the royalty on sales)
        x = F / (R - V) = 0.6371  (sales at break-even 4082528 EUR/yr; margin of safety 0.3629)
        start-up cost, ramp-up, tax and the capital charge are NOT in it; the classification (fixed / variable) is the modelling choice above
    (2) NPV: the fraction s of nameplate production (capital and labour fixed) at which NPV = 0, by \`appraise\` on a copy: 0.7027  (NPV there 0 EUR)
    (3) PRICE of powder (the minimum selling price of this product): NPV = 0 at 15.4337 EUR/kg, every other price held; declared 20.0000 EUR/kg, ratio 0.7717
        found by \`appraise\` on a copy with only that price moved: the receivables, the working capital, the tax and the royalty on sales move with it exactly as at a price end of \`sensitivity {}\`.
    They differ because (2) carries the capital charge, the tax, the working capital, the ramp-up, the royalty window and discounting, and (1) is one year's operating cost against its sales.
    Both use the SAME revenue R as the NPV (the products priced in constant/economics).

  -- WORKING CAPITAL BY THREE METHODS ---------------------------
    itemised build-up            : NOT computed -- no \`workingCapital {}\` block is declared
    0.1000 x annual sales       =         640825 EUR
    0.2000 x fixed capital      =         816767 EUR
    USED IN THE APPRAISAL        =         612576 EUR  <- a fraction of the fixed capital (\`workingCapital 0.150000;\`)
    spread (max - min)           =         175943 EUR  (max / min = 1.27)
    fractions: author-set teaching assumptions (round numbers); replace with the group's own`;

/** The year-by-year table of the same run (reports/economics/cashFlow.csv), EUR. */
const ROWS04 = [
  { year: 0, investment: -4696412, revenue: 0, opex: 0, depreciation: 0, taxableIncome: 0, tax: 0, cashFlow: -4696412 },
  ...[1, 2, 3, 4, 5, 6].map((year) => ({ year, investment: 0, revenue: 6408247, opex: 4034218, depreciation: 453760, taxableIncome: 1728021, tax: 362884, cashFlow: 1818897 })),
  ...[7, 8, 9].map((year) => ({ year, investment: 0, revenue: 6408247, opex: 4034218, depreciation: 453760, taxableIncome: 1920269, tax: 403256, cashFlow: 1970772 })),
  { year: 10, investment: 0, revenue: 6408247, opex: 4034218, depreciation: 0, taxableIncome: 2374028, tax: 498546, cashFlow: 2488058 },
].map((r) => ({ ...r, afterTaxProfit: 0, discountFactor: 0, discountedCF: 0, cumulativeDCF: 0 }));

describe("the engine's printed lines, read by the chapter", () => {
  const lg = readAppraisalLog(LOG04);
  it("reads every term of the cost of manufacture", () => {
    expect(lg.fciTerm).toBe(735091); expect(lg.cOL).toBe(675637); expect(lg.labourTerm).toBe(1844490);
    expect(lg.cRM).toBe(1182632); expect(lg.cUT).toBe(0); expect(lg.cWT).toBe(0);
    expect(lg.variableTerm).toBe(1454638); expect(lg.comD).toBe(4034218);
  });
  it("COM_d = 0.180 I + 2.73 C_OL + 1.23 (C_RM + C_UT + C_WT) on the printed bills, to the rounding of the print", () => {
    const fci = 4083836.85251;                                  // the result's FCI
    expect(Math.abs(comdOf(fci, lg.cOL!, lg.cRM!, lg.cUT!, lg.cWT!) - lg.comD!)).toBeLessThan(5);
  });
  it("the operators: (6.29 + 31.7 P^2 + 0.23 N_np)^(1/2) = 2.55 per shift, times 4.5 positions, wage and hours: the printed labour bill", () => {
    expect(lg.P).toBe(0); expect(lg.Nnp).toBe(1); expect(lg.nPerShift).toBe(2.55);
    const n = operatorsPerShift(lg.P!, lg.Nnp!);
    near(n, Math.sqrt(6.52), 1e-12);
    expect(Math.abs(4.5 * n * lg.salary! * lg.hours! - lg.cOL!)).toBeLessThan(1);
    expect(Math.abs(n - lg.nPerShift!)).toBeLessThan(0.005);
  });
  it("the break-even: F, V and R printed, x = F/(R - V) = 0.6371", () => {
    expect(lg.F).toBe(3033340); expect(lg.V).toBe(1454638); expect(lg.R).toBe(6215999);
    near(operatingBreakEven(lg.F!, lg.R!, lg.V!)!, lg.xOperating!, 1e-4);
    expect(lg.xOperating).toBe(0.6371); expect(lg.xNpv).toBe(0.7027);
  });
  it("the royalty window and the three working-capital methods", () => {
    expect(lg.royaltyRate).toBe(0.03); expect(lg.royaltyExpiry).toBe(6); expect(lg.royaltyTotal).toBe(1153484);
    expect(lg.wcSales).toBe(640825); expect(lg.wcFraction).toBe(816767); expect(lg.wcUsed).toBe(612576);
  });
  it("a missing line is null, never a number", () => {
    const e = readAppraisalLog("");
    expect(e.comD).toBeNull(); expect(e.F).toBeNull(); expect(e.equityNpv).toBeNull();
  });
});

describe("the relations, set beside the engine's table (economics04)", () => {
  const i = 0.10;
  const rows = ROWS04.map((r) => ({ ...r, discountFactor: Math.pow(1 + i, -r.year) }));
  it("the cash flow of a year is (R - K - d)(1 - t) + d", () => {
    const r = rows[1]!;
    near((r.revenue - r.opex - otherCharges(r) - r.depreciation) * (1 - 0.21) + r.depreciation, r.cashFlow, 1e-5);
    expect(Math.abs(otherCharges(r) - 192247)).toBeLessThan(2);                        // the royalty of the window
    expect(otherCharges(rows[7]!)).toBe(0);                      // after year 6
  });
  it("the NPV is the discounted sum of the table: 6 951 107 EUR at 10 %", () => {
    expect(Math.abs(npvOfRows(rows, i) - 6951107)).toBeLessThan(5);
  });
  it("paybacks: 3.14 years discounted, 2.25 simple (undiscounted operating flows reach the fixed capital)", () => {
    expect(Math.abs(paybackOfRows(rows, i, true)! - 3.14)).toBeLessThan(0.01);
    expect(Math.abs(simplePaybackOfRows(rows, 4083836.85)! - 2.25)).toBeLessThan(0.01);
    expect(paybackOfRows([{ ...rows[0]! }, { ...rows[1]!, cashFlow: 1 }], 0, false)).toBeNull();
    expect(simplePaybackOfRows([{ ...rows[0]! }, { ...rows[1]!, cashFlow: 1 }], 10)).toBeNull();
  });
  it("the price elasticity from the break-even price: p/(p - p*), 20/(20 - 15.4337)", () => {
    near(elasticityFromBreakEven(20, 15.4337)!, 20 / (20 - 15.4337));
    expect(elasticityFromBreakEven(20, 20)).toBeNull();
  });
  it("the knobs rewrite four declared scalars, the powder price as the first price entry", () => {
    const o = econOverrides(ECON_DEFAULTS);
    expect(o.map((x) => ("key" in x ? x.key : "")).sort()).toEqual(["discountRate", "price", "projectLife", "taxRate"]);
    expect(econOverrides(ECON_DEFAULTS, 15.4337).find((x) => "key" in x && x.key === "price")).toMatchObject({ value: 15.4337, occurrence: 1 });
  });
  it("each key is declared exactly once where the override looks for it", () => {
    const post = read("tutorials/steady/economics/economics04_building_royalty_breakeven/system/postDict");
    for (const k of ["discountRate", "taxRate", "projectLife"])
      expect(post.match(new RegExp(`^\\s*${k}\\s+[0-9.]+\\s*;`, "gm"))?.length, k).toBe(1);
    const eco = read("tutorials/steady/economics/economics04_building_royalty_breakeven/constant/economics");
    const first = /price\s+([0-9.]+)\s*;/.exec(eco);
    expect(Number(first![1])).toBe(20);                          // the powder: products come before raw materials
    expect(/stream\s+powder;/.test(eco.slice(0, first!.index))).toBe(true);
  });
});

describe("the quiz of the chapter", () => {
  it("the new quantitative problems have the answers the arithmetic gives", () => {
    const npv = -100 + 60 / 1.1 + 60 / 1.21;
    near(npv, 4.1322314, 1e-6);
    const q1 = PLANT_RUN_QUIZ.find((x) => x.id === "npv-small")!;
    expect(q1.options[q1.correct]).toBe("+4.13");
    near(3.0 / (6.2 - 1.5), 0.6383, 1e-3);
    const q2 = PLANT_RUN_QUIZ.find((x) => x.id === "break-even-fraction")!;
    expect(q2.options[q2.correct]).toContain("0.64");
    const b = (5.0 - 2.0) / (20 - 18);
    near(20 - 5.0 / b, 16.6667, 1e-4);
    near(20 / (20 - 20 + 5 / b), 6, 1e-12);
    const q3 = PLANT_RUN_QUIZ.find((x) => x.id === "price-linear")!;
    expect(q3.options[q3.correct]).toBe("16.7 EUR/kg");
  });
  it("the correct option does not always stand in the same place", () => {
    expect(new Set(PLANT_RUN_QUIZ.map((q) => q.correct)).size).toBeGreaterThanOrEqual(3);
  });
  it("every question points at a step of the chapter", () => {
    const ns = new Set(PLANT_RUN_STEPS.map((s) => s.n));
    for (const q of PLANT_RUN_QUIZ) for (const n of q.steps) expect(ns.has(n), q.id).toBe(true);
  });
});

describe("the chapter", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(PlantRunTool)));
  it("is a handbook chapter with its sections, its examples and its illustrative arithmetic", () => {
    for (const s of PLANT_RUN_STEPS) expect(html, s.title).toContain(s.title);
    for (let n = 1; n <= 14; n++) expect(html, `Example ${n}`).toContain(`data-example="${n}"`);
    for (const k of ["data-itemised", "data-turton", "data-crew", "data-depr", "data-cashflow", "data-breakeven",
      "data-sens", "data-market-index", "data-chart=\"break-even\"", "data-chart=\"tornado\""]) expect(html, k).toContain(k);
  });
  it("prints the default numbers of the illustrative plant", () => {
    const p = plantStart();
    expect(html).toContain(`<b>${crewOf(p).hired}</b>`);
    expect(html).toContain(turton(p).comD.toFixed(2));
    expect(html).toContain(itemise(p).cash.toFixed(2));
    expect(html).toContain(cashFlowOf(p).npv.toFixed(2));
  });
  it("names the file of every engine statement it relies on", () => {
    for (const g of Object.values(ENGINE_FACTS)) expect(html).toContain(g.file);
  });
  it("waits for the engine and draws no engine number before it has run", () => {
    expect(html).toContain("data-pr-waiting");
    expect(html).not.toContain("data-chart=\"cash-flow\"");
  });
  it("addresses the reader nowhere", () => {
    const text = html.replace(/<[^>]*>/g, " ");
    expect(text).not.toMatch(/\b(you|your|yours|yourself)\b/i);
  });
  //  No competitor-name test here: check_doctrine holds the ban repo-wide,
  //  and a test that spells the names is itself a site it refuses.
});

describe("the registry and the guide", () => {
  it("lists the tool as a live page on the economics chapter", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "plant-running-cost")!;
    expect(t.status).toBe("live"); expect(t.theory).toBe("ch:economics");
    expect(t.discipline).toBe("Process design & economics");
    expect(t.origins).toEqual(expect.arrayContaining(["page", "reference", "assumption"]));
  });
  it("the Theory Guide chapter and the Tutorials Guide section exist", () => {
    expect(read("docs/theoryGuide.tex")).toContain("\\label{ch:economics}");
    const g = read("docs/eduToolsGuide.tex");
    expect(g).toContain("\\label{sec:edu-plant-running-cost}");
    expect(g).toContain("tool=plant-running-cost");
  });
  it("the quiz answer to the crew question is the number the chapter computes", () => {
    const q = PLANT_RUN_QUIZ.find((x) => x.id === "crew-hired")!;
    expect(q.options[q.correct]).toContain(String(crewOf(plantStart()).hired));
  });
});
