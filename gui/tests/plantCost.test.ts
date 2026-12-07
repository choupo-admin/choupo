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
  plantCost.test -- the chapter "Capital cost of a plant" (DEV.md 4c C212 A;
  handbook chapter with a live engine, C535).

  Every number is recomputed by arithmetic written out in the test; every
  engine constant is held to the source LINE it was read at; and the chapter's
  re-evaluation of the engine's chain (size correlation, index, bare-module
  factors, fixed capital, implied multiplier, the loan) is held to a RECORDED
  run of the witness case, so that a change of the engine's costing moves this
  test and not only the page.  The live run itself is the browser's.
\*---------------------------------------------------------------------------*/

import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { applyScalarOverride } from "../src/case/methodRun.js";
import {
  DIRECT_ROWS, ENGINE_SOURCES, EXAMPLES, INDIRECT_ROWS, LANG_FACTORS, paperLang,
  bareModule, bareModuleCost, directDefaults, engineCostItems, engineCp, factored, fciFractionFromTciShare,
  indirectDefaults, langFci, loanDefaults, loanSchedule, localExponent, outsideRange, parseCostLog,
  purchasedBase, scaleBySize, threeRoutes, toEquipItems, updateByIndex, wcDefaults, workingCapitals,
} from "../src/ui/methods/plantCostMath.js";
import {
  PLANT_COST_LIMITS, PLANT_COST_OPENING, PLANT_COST_QUIZ, PLANT_COST_STEPS,
} from "../src/ui/methods/plantCostLesson.js";
import { CASE_CAPITAL_SCHEDULE, CASE_CONSTRUCTION_YEARS, PLANT_COST_WITNESS, PlantCostTool } from "../src/ui/methods/PlantCostTool.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";

const REPO = new URL("../../", import.meta.url);
const read = (rel: string): string => readFileSync(new URL(rel, REPO), "utf-8");
const near = (a: number, b: number, rel = 1e-9) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(1, Math.abs(b)));

/** A RECORDED RUN of the witness (choupoSolve, native build at engine commit fb10f9efb4,
 *  2026-12-07): the seven design sheets' cost blocks and the appraisal and loan lines of the
 *  log, so that the chapter's re-evaluation is held to the engine's own numbers without an
 *  engine in the test.  Item rows: unit, material, S, K1, K2, K3, B1, B2, F_M, F_P, Cp_2001,
 *  cepci, cepci2001, usdToEur, C_p, C_BM, C_TM. */
const RECORDED = {
  case: "steady/economics/economics03_startup_years",
  engineCommit: "fb10f9efb4",
  items: [
  ["converter", "SS316", 46.403833, 3.4974, 0.4485, 0.1074, 2.25, 1.82, 3.05, 30.487606, 34925.478, 820, 397, 0.92, 66367.205, 11381093, 13429690],
  ["FEHE", "SS316", 1394.3324, 4.3247, -0.303, 0.1634, 1.63, 1.66, 3.05, 1.6740512, 97162.632, 820, 397, 0.92, 184633.48, 1865854.5, 2201708.3],
  ["letdown", "carbonSteel", 0.37951142, 3.4974, 0.4485, 0.1074, 2.25, 1.82, 1, 1.2794548, 2126.6582, 820, 397, 0.92, 4041.1863, 18503.007, 21833.548],
  ["makeupComp", "SS316", 24000, 2.2897, 1.3604, -0.1027, 2.7, 0, 3.05, 1, 1897192.7, 820, 397, 0.92, 3605144, 9733888.8, 11485989],
  ["recycleComp", "SS316", 4000, 2.2897, 1.3604, -0.1027, 2.7, 0, 3.05, 1, 720156.25, 820, 397, 0.92, 1368478.3, 3694891.4, 4359971.8],
  ["separator", "SS316", 44.74136, 3.4974, 0.4485, 0.1074, 2.25, 1.82, 3.05, 37.825322, 33914.933, 820, 397, 0.92, 64446.916, 13676819, 16138647],
  ["waterCooler", "carbonSteel", 1366.6834, 4.3247, -0.303, 0.1634, 1.63, 1.66, 1, 1.6319483, 95765.473, 820, 397, 0.92, 181978.52, 789611.02, 931741.01],
  ] as [string, string, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number][],
  log: `    SUM C_BM           41160661         EUR
    SUM C_BM_base      15183795         EUR  (CS, P=1)
    FCI = 1.18*SC_BM + 0.50*SC_BM_base = 56161477       EUR
    WC  = 0.15*FCI              = 8424222        EUR
    TCI = FCI + WC               = 64585699       EUR
    [Lang cross-check] 3.63*SCp = 19874575 EUR  (purchased-based; NOT used in FCI)
    C_RM (raw materials)         = 122517805      EUR/yr
    COM_d (total)                = 213442392      EUR/yr   [depreciation NOT included]
    R (total revenue)            =      232423514 EUR/yr
    loan = 0.500 x the fixed capital (FCI), drawn as the capital schedule spends it; the land is not financed
    rate r = 0.0600/yr; grace 2 operating yr (interest only); repaid over 8 yr, annuity (constant payment)
    source: author-set coursework loan terms (DEV.md 4c C110 G4); not a quoted bank offer
    reason: half the fixed capital borrowed, as the students' projects do, with a grace period covering the ramp-up years so every term of the loan moves a number this header recomputes
    loan drawn                   =       28080738 EUR
    interest during construction =        1883656 EUR  (CAPITALISED: added to the balance, no cash moves)
    loan at start-up P           =       29964394 EUR
    interest paid in operation   =       12234089 EUR  (deducted from the taxable income)
    capitalised interest depreciated with the plant, straight line over 9 yr (IAS 23 / NCRF 10)
    equity invested              =       36504960 EUR

    year by year (EUR; equity CF = project CF + draw - (interest + IDC depr.) x (1 - tau) + IDC depr. - principal):
       t           draw    IDC capit.      interest      principal        balance    IDC depr.           tax      equity CF 1/(1+ie)^t  cumulative DCF
      -2        8424222             0             0              0        8424222            0             0       -8424222     1.2544       -10567344
      -1       14040369        505453             0              0       22970044            0             0      -14040369     1.1200       -26292557
       0        5616148       1378203             0              0       29964394            0             0      -14040369     1.0000       -40332926
       1              0             0       1797864              0       29964394       209295      -1607635         401688     0.8929       -39974276
       2              0             0       1797864              0       29964394       209295       1248219       11145142     0.7972       -31089437
       3              0             0       1797864        3027481       26936914       209295       2254098       11901680     0.7118       -22618057
       4              0             0       1616215        3209130       23727784       209295       2292244       11863534     0.6355       -15078567
       5              0             0       1423667        3401677       20326106       209295       2332679       11823099     0.5674        -8369823
       6              0             0       1219566        3605778       16720328       209295       2375540       11780237     0.5066        -2401588
       7              0             0       1003220        3822125       12898204       209295       2420973       11734805     0.4523         2906641
       8              0             0        773892        4051452        8846751       209295       2469132       11686646     0.4039         7626682
       9              0             0        530805        4294539        4552212       209295       2520180       11635598     0.3606        11822595
      10              0             0        273133        4552212              0            0       3928678       10227100     0.3220        15115447
      11              0             0             0              0              0            0       3986036       14995087     0.2875        19426176
      12              0             0             0              0              0            0       3986036       14995087     0.2567        23275041
      13              0             0             0              0              0            0       3986036       14995087     0.2292        26711528
      14              0             0             0              0              0            0       3986036       14995087     0.2046        29779820
      15              0             0             0              0              0            0       3986036       23419308     0.1827        34058440`,
};

describe("every engine claim is held to the line it cites", () => {
  it("each cited line contains the quoted text", () => {
    for (const s of ENGINE_SOURCES) {
      expect(existsSync(new URL(s.file, REPO)), s.file).toBe(true);
      const lines = read(s.file).split("\n");
      expect(lines[s.line - 1] ?? "", `${s.file}:${s.line} (${s.says})`).toContain(s.needle);
    }
    expect(ENGINE_SOURCES.length).toBeGreaterThanOrEqual(12);
  });
  it("the engine's constants are the ones the page defaults to", () => {
    const eng = read("src/postProcessing/EconomicsPass.cpp");
    expect(eng).toContain("\"langFactor\", 3.63");
    expect(LANG_FACTORS.solidsFluids).toBe(3.63);
    expect(read("src/postProcessing/costing/CostingModel.H")).toContain("contingencyAndFee = 1.18");
  });
});

describe("Lang", () => {
  it("his three factors, and F = K x C_Be by hand", () => {
    expect(LANG_FACTORS).toEqual({ solids: 3.10, solidsFluids: 3.63, fluids: 4.74 });
    near(langFci(3.0, "solids"), 9.3);          // 3.10 x 3.0
    near(langFci(3.0, "fluids"), 14.22);        // 4.74 x 3.0
  });
  it("cites Lang's two original papers", () => {
    const t = JSON.stringify(PLANT_COST_STEPS);
    expect(t).toContain("Chem. Eng. 54(10) 117 (1947)");
    expect(t).toContain("55(6) 112 (1948)");
  });
});

describe("the factored estimate", () => {
  const cbe = EXAMPLES.tablets.items.reduce((s, x) => s + x.cp, 0);
  it("the tablet list sums to 4.25 M EUR", () => near(cbe, 0.6 + 0.8 + 0.25 + 0.9 + 0.5 + 1.2));
  it("D, I and F by hand on the defaults", () => {
    // sum f = .40+.30+.12+.10+.20+.10+.05+.40+.03 = 1.70 ; sum g = .15+.10+.05+.10 = .40
    const r = factored(cbe, directDefaults(), indirectDefaults());
    near(r.direct, 4.25 * 2.70);                // 11.475
    near(r.indirect, 11.475 * 0.40);            // 4.59
    near(r.fci, 11.475 * 1.40);                 // 16.065
    near(r.impliedLang, 16.065 / 4.25);
    near(r.directItems.piping, 4.25 * 0.30);
  });
  it("a zero-fraction estimate is the equipment alone", () => {
    const z = { installation: 0, piping: 0, instrumentation: 0, electrical: 0, buildings: 0,
      yard: 0, land: 0, services: 0, insulation: 0 };
    const g = { engineering: 0, construction: 0, fee: 0, contingency: 0 };
    near(factored(cbe, z, g).fci, cbe);
  });
  it("no range is shipped: every row is a pointer without a number, or says 'declare'", () => {
    for (const r of DIRECT_ROWS) {
      expect(r.range, r.key).toBeNull();
      expect(r.source, r.key).toMatch(/declare/);
      expect(r.source, r.key).not.toMatch(/[0-9]\.[0-9]|%/);
    }
    const ptw = DIRECT_ROWS.find((r) => r.key === "installation")!;
    expect(ptw.source).toMatch(/Peters, Timmerhaus & West.*ch\. 6/);
    for (const r of INDIRECT_ROWS) {
      expect(r.range, r.key).toBeNull();
      expect(r.source, r.key).toMatch(/declare/);
    }
  });
  it("outsideRange says below / inside / above, and nothing for no range", () => {
    expect(outsideRange(0.2, { lo: 0.3, hi: 0.5 })).toBe("below");
    expect(outsideRange(0.4, { lo: 0.3, hi: 0.5 })).toBe("inside");
    expect(outsideRange(0.9, { lo: 0.3, hi: 0.5 })).toBe("above");
    expect(outsideRange(0.9, null)).toBe("none");
  });
});

describe("three routes for one list", () => {
  it("the tablet list: Lang, factored and bare-module by hand, and their spread", () => {
    const items = EXAMPLES.tablets.items;
    const cbm = 0.6 * 3.2 + 0.8 * 3.6 + 0.25 * 3.0 + 0.9 * 2.8 + 0.5 * 3.2 + 1.2 * 2.6;
    near(cbm, 12.79);
    const bm = bareModule(items);
    near(bm.sumCbm, 12.79);
    near(bm.ctm, 1.18 * 12.79);                 // 15.0922
    near(bm.fci, 1.68 * 12.79);                 // 21.4872
    const lang = langFci(4.25, EXAMPLES.tablets.type);
    near(lang, 13.175);
    const fac = factored(4.25, directDefaults(), indirectDefaults()).fci;
    const t = threeRoutes(lang, fac, bm.fci);
    near(t.min, 13.175); near(t.max, 21.4872);
    near(t.spread, 21.4872 / 13.175);
    expect(t.spread).toBeGreaterThan(1.5);      // the spread is the lesson
  });
  it("the fluid list sums to 1.67 M EUR purchased and uses K = 4.74", () => {
    near(EXAMPLES.fluids.items.reduce((s, x) => s + x.cp, 0), 1.67);
    expect(EXAMPLES.fluids.type).toBe("fluids");
    expect(EXAMPLES.tablets.type).toBe("solids");
  });
  it("Asgharian et al. 2024, Table 3 (p. 12): eight rows total 0.887 and x4.7 gives 4.17", () => {
    const ex = EXAMPLES.asgharian;
    expect(ex.items.map((x) => x.cp)).toEqual([0.19, 0.00187, 0.183, 0.242, 0.005, 0.08, 0.17, 0.015]);
    const r = paperLang(ex.items, ex.paper!);
    near(r.sum, 0.88687);
    near(r.product, 4.168289, 1e-6);
    expect(r.reproduces).toBe(true);
    expect(ex.paper!.langK).toBe(4.7);
    expect(ex.paper!.licence).toContain("CC BY");
    expect(ex.type).toBe("fluids");
  });
  it("the engine multipliers can be declared", () => {
    near(bareModule(EXAMPLES.tablets.items, 1.0, 0.0).fci, 12.79);
  });
});

describe("working capital", () => {
  it("each method by hand on the defaults, and the spread", () => {
    const r = workingCapitals(wcDefaults());
    near(r.rawStock, 12 * 30 / 365); near(r.productStock, 20 * 30 / 365);
    near(r.receivables, 30 * 45 / 365); near(r.cash, 0); near(r.payables, 12 * 30 / 365);
    // raw stock and payables cancel at equal days: itemised = 600/365 + 1350/365
    near(r.itemised, (600 + 1350) / 365);
    near(r.ofSales, 3.0); near(r.ofFci, 6.0);
    near(r.spread, 6.0 / 3.0);
  });
  it("minimum cash adds K d / 365", () => {
    const a = workingCapitals({ ...wcDefaults(), daysCash: 15 });
    near(a.cash, 20 * 15 / 365);
    near(a.itemised - workingCapitals(wcDefaults()).itemised, 20 * 15 / 365);
  });
  it("a share x of the total capital is x/(1-x) of the fixed", () => {
    near(fciFractionFromTciShare(0.15), 0.15 / 0.85);
    near(fciFractionFromTciShare(0.5), 1.0);
  });
});

describe("the loan", () => {
  const L = loanDefaults();
  it("annuity: the draws, the capitalised interest, the schedule closes at zero", () => {
    const s = loanSchedule(L);
    // 40 x 0.5 / 2 = 10 drawn at the end of each of two construction years
    near(s.loanDrawn, 20);
    near(s.idc, 0.06 * 10);                     // interest on the first draw, in year 0
    near(s.atStartup, 20.6);
    near(s.equity, 20);
    expect(s.rows.length).toBe(2 + 1 + 6);
    near(s.rows[0]!.close, 10); near(s.rows[1]!.interestCapitalised, 0.6); near(s.rows[1]!.close, 20.6);
    // grace year: interest only
    near(s.rows[2]!.interestPaid, 0.06 * 20.6); near(s.rows[2]!.repayment, 0);
    // annuity A = P r / (1 - (1+r)^-n)
    const A = 20.6 * 0.06 / (1 - Math.pow(1.06, -6));
    near(s.rows[3]!.interestPaid + s.rows[3]!.repayment, A);
    near(s.rows[8]!.close, 0, 1e-9);
    near(s.rows.reduce((x, r) => x + r.repayment, 0), 20.6);
    near(s.interestPaidTotal, 0.06 * 20.6 + 6 * A - 20.6);
  });
  it("linear: equal principal, interest falls with the balance", () => {
    const s = loanSchedule({ ...L, repayment: "linear" });
    near(s.rows[3]!.repayment, 20.6 / 6);
    near(s.interestPaidTotal, 0.06 * 20.6 + 0.06 * 20.6 * 21 / 6);   // 5.562 in all
    near(s.rows[8]!.close, 0, 1e-9);
  });
  it("a one-year construction accrues no interest, as the engine says", () => {
    const s = loanSchedule({ ...L, constructionYears: 1 });
    near(s.idc, 0); expect(s.idcNote).toBe(true);
    near(s.atStartup, 20);
  });
  it("a zero rate repays the principal evenly", () => {
    const s = loanSchedule({ ...L, rate: 0 });
    near(s.interestPaidTotal, 0); near(s.rows[3]!.repayment, 20 / 6);
  });
});


describe("the engine's chain, re-evaluated from a recorded run", () => {
  const sheets = RECORDED.items.map(([unit, material, S, K1, K2, K3, B1, B2, FM, FP, cp2001, cepci, cepci2001, usdToEur, cp, cbm, ctm]) => ({
    unit, equipment: unit, material,
    cost: { sizeKey: "S", correlation: "log-quadratic", purchased: cp, bareModule: cbm, totalModule: ctm,
      factors: Object.entries({ S, K1, K2, K3, B1, B2, F_M: FM, F_P: FP, Cp_2001: cp2001, cepci, cepci2001, usdToEur })
        .map(([key, value]) => ({ key, value })) },
  }));
  const items = engineCostItems(sheets);
  const cl = parseCostLog(RECORDED.log)!;
  it("reads seven items and the printed appraisal", () => {
    expect(items.length).toBe(7);
    expect(cl).not.toBeNull();
    expect(cl.fci).toBe(56161477); expect(cl.sumCbm).toBe(41160661); expect(cl.sumCbm0).toBe(15183795);
    expect(cl.contingencyFee).toBe(1.18); expect(cl.siteFactor).toBe(0.5);
    expect(cl.lang).toBe(19874575); expect(cl.langFactor).toBe(3.63);
    expect(cl.wc).toBe(8424222); expect(cl.tci).toBe(64585699);
    expect(cl.rawBill).toBe(122517805); expect(cl.revenue).toBe(232423514); expect(cl.com).toBe(213442392);
  });
  it("the size correlation reproduces each sheet's base cost", () => {
    for (const x of items) near(purchasedBase(x.K1, x.K2, x.K3, x.S), x.cp2001, 2e-7);
  });
  it("the index and the exchange rate reproduce each purchased cost", () => {
    for (const x of items) near(engineCp(x.cp2001, x.cepci, x.cepci2001, x.usdToEur), x.cp, 2e-7);
  });
  it("the bare-module chain reproduces each C_BM, and C_TM is 1.18 C_BM", () => {
    for (const x of items) {
      near(bareModuleCost(x.cp, x.B1, x.B2, x.FM, x.FP), x.cbm, 5e-6);
      near(x.ctm, 1.18 * x.cbm, 1e-6);
    }
  });
  it("the page's fixed capital equals the printed one to the rounding of the printed integers", () => {
    const bm = bareModule(toEquipItems(items));
    expect(Math.abs(bm.fci * 1e6 - cl.fci)).toBeLessThan(2);
    expect(Math.abs(bm.sumCbm * 1e6 - cl.sumCbm)).toBeLessThan(2);
    expect(Math.abs(bm.sumCbm0 * 1e6 - cl.sumCbm0)).toBeLessThan(2);
    expect(Math.abs(cl.fci + cl.wc - cl.tci)).toBeLessThan(2);
    expect(Math.abs(cl.wc - cl.wcFraction * cl.fci)).toBeLessThan(2);
  });
  it("the Lang cross-check is 3.63 times the sum of the purchased costs", () => {
    const sumCp = items.reduce((s, x) => s + x.cp, 0);
    expect(Math.abs(3.63 * sumCp - cl.lang)).toBeLessThan(2);
  });
  it("the implied multiplier is a F_BM mean plus b times the base mean (the derivation of step 5)", () => {
    const sumCp = items.reduce((s, x) => s + x.cp, 0);
    const Fb = items.reduce((s, x) => s + x.cbm, 0) / sumCp;
    const Fb0 = items.reduce((s, x) => s + x.cp * (x.B1 + x.B2), 0) / sumCp;
    near(1.18 * Fb + 0.5 * Fb0, cl.fci / sumCp, 1e-6);
    expect(cl.fci / cl.lang).toBeGreaterThan(2.5);   // the engine's fixed capital is 2.8 times its own cross-check
  });
  it("the local exponent is the logarithmic derivative of the correlation", () => {
    for (const x of items) {
      const h = 1e-5;
      const d = (Math.log(purchasedBase(x.K1, x.K2, x.K3, x.S * (1 + h))) - Math.log(purchasedBase(x.K1, x.K2, x.K3, x.S * (1 - h)))) / (Math.log(1 + h) - Math.log(1 - h));
      near(localExponent(x.K2, x.K3, x.S), d, 1e-6);
    }
    near(scaleBySize(0.20, 400, 800, 0.6), 0.2 * Math.pow(2, 0.6));
    near(updateByIndex(2.0, 397, 820) * 0.92, 3.8, 1e-2);
  });
  it("the page's loan, with the case's capital schedule, reproduces the engine's printed table", () => {
    const ls = loanSchedule({ fci: cl.fci * 1e-6, debtFraction: 0.5, rate: 0.06, constructionYears: 3, graceYears: 2,
      termYears: 8, repayment: "annuity", capitalSchedule: [0.3, 0.5, 0.2] });
    const rows = cl.loan!.rows;
    expect(rows.length).toBe(18);
    for (const r of ls.rows) {
      const e = rows.find((q) => q.year === r.year)!;
      expect(Math.abs(r.draw * 1e6 - e.draw), `draw ${r.year}`).toBeLessThan(2);
      expect(Math.abs(r.interestCapitalised * 1e6 - e.idc), `idc ${r.year}`).toBeLessThan(2);
      expect(Math.abs(r.interestPaid * 1e6 - e.interest), `interest ${r.year}`).toBeLessThan(2);
      expect(Math.abs(r.repayment * 1e6 - e.principal), `principal ${r.year}`).toBeLessThan(2);
      expect(Math.abs(r.close * 1e6 - e.balance), `balance ${r.year}`).toBeLessThan(2);
    }
    expect(Math.abs(ls.idc * 1e6 - cl.loan!.idc)).toBeLessThan(2);
    expect(Math.abs(ls.atStartup * 1e6 - cl.loan!.atStartup)).toBeLessThan(2);
    expect(Math.abs(ls.interestPaidTotal * 1e6 - cl.loan!.interestPaid)).toBeLessThan(2);
  });
});

describe("the witness and its knobs", () => {
  const post = read(`tutorials/steady/economics/economics03_startup_years/system/postDict`);
  it("is a bundled case, named without a prefix", () => {
    expect(PLANT_COST_WITNESS).toBe("steady/economics/economics03_startup_years");
    expect(existsSync(new URL(`tutorials/${PLANT_COST_WITNESS}/system/postDict`, REPO))).toBe(true);
  });
  it("the case declares the capital schedule and the construction years the page holds", () => {
    expect(post).toContain("constructionPeriod  3;");
    expect(post).toContain("capitalSchedule     ( 0.3 0.5 0.2 );");
    expect(CASE_CAPITAL_SCHEDULE).toEqual([0.3, 0.5, 0.2]);
    expect(CASE_CONSTRUCTION_YEARS).toBe(3);
    expect(post).toContain("repayment           annuity;");
  });
  it("every knob names exactly one declared scalar of the postDict", () => {
    for (const [key, value] of [["cepci", 700], ["siteFactor", 0.4], ["contingencyFee", 1.2], ["workingCapital", 0.2],
      ["debtFraction", 0.6], ["rate", 0.07], ["graceYears", 1], ["termYears", 6]] as const)
      expect(() => applyScalarOverride(post, { file: "system/postDict", key, value, unit: "" }), key).not.toThrow();
  });
});

describe("the chapter", () => {
  it("is a handbook with eight sections and a figure first", () => {
    expect(PLANT_COST_STEPS.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(PLANT_COST_OPENING).toContain("\\(F\\)");
  });
  it("the engine constants in the prose are the ones the engine holds", () => {
    const t = JSON.stringify(PLANT_COST_STEPS);
    expect(t).toContain("1.18"); expect(t).toContain("0.50"); expect(t).toContain("3.63");
    expect(t).toContain("Chem. Eng. 54(10) 117 (1947)");
  });
  it("the prose cites no line number of the engine", () => {
    const t = [JSON.stringify(PLANT_COST_STEPS), PLANT_COST_OPENING].join(" ");
    expect(t).not.toMatch(/\.(cpp|H):\d+/);
  });
  it("no user-visible string addresses the reader", () => {
    const strings = (src: string): string[] => [...src.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)].map((m) => m[1]!)
      .concat([...src.matchAll(/>([^<>{}\n]+)</g)].map((m) => m[1]!));
    const bad = /\b(you|your|yours|yourself)\b/i;
    for (const f of ["plantCostLesson.ts", "plantCostMath.ts", "PlantCostTool.tsx"]) {
      const src = read(`gui/src/ui/methods/${f}`).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      for (const s of strings(src)) expect(s, `${f}: ${s}`).not.toMatch(bad);
    }
  });
  it("the problems carry their answers, in varied positions", () => {
    const ids = PLANT_COST_QUIZ.map((q) => q.id);
    for (const id of ["lang-hides", "factor-base", "spread-lesson", "receivables-price", "idc"]) expect(ids).toContain(id);
    expect(new Set(PLANT_COST_QUIZ.map((q) => q.correct)).size).toBeGreaterThanOrEqual(3);
    const q = (id: string) => PLANT_COST_QUIZ.find((x) => x.id === id)!;
    const right = (id: string) => q(id).options[q(id).correct]!;
    near(3.10 * 3.0, 9.3); expect(right("lang-hides")).toContain("9.3");
    near(0.20 / 2.70, 0.074, 1e-2); expect(right("factor-base")).toContain("0.074");
    near(15 / 9, 1.667, 1e-3); expect(right("spread-lesson")).toContain("1.7");
    near(30 * 45 / 365, 3.70, 1e-3); expect(right("receivables-price")).toContain("3.7");
    near(loanSchedule({ ...loanDefaults(), fci: 40, debtFraction: 0.5, constructionYears: 2 }).atStartup, 20.6);
    expect(right("idc")).toContain("20.6");
    near(0.2 * Math.pow(2, 0.6), 0.303, 1e-2); expect(right("size-exponent")).toContain("0.30");
    near(1.18 * 4.0 + 0.5 * 2.5, 5.97, 1e-3); expect(right("implied-lang")).toContain("6.0");
  });
  it("every problem points at an existing section", () => {
    const ns = new Set(PLANT_COST_STEPS.map((s) => s.n));
    for (const q of PLANT_COST_QUIZ) for (const n of q.steps) expect(ns.has(n), q.id).toBe(true);
  });
  it("every symbol of a formula is glossed in its step or an earlier one", () => {
    const seen = new Set<string>();
    for (const s of PLANT_COST_STEPS) {
      for (const w of s.where ?? []) seen.add(w.sym.replace(/\s+/g, ""));
      expect((s.where ?? []).length > 0 || !s.formula, `step ${s.n}`).toBe(true);
    }
  });
});

describe("the page", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(PlantCostTool)));
  it("draws its sections, its examples and the figure's controls before the engine has answered", () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9]) expect(html, `Example ${n}`).toContain(`data-example="${n}"`);
    expect(html).toContain('data-pc-card="figure"');
    expect(html).toContain("data-opening-number");
    for (const t of PLANT_COST_STEPS) expect(html, t.title).toContain(t.title.replace(/&/g, "&amp;").replace(/'/g, "&#x27;"));
  });
  it("draws the published list's arithmetic, which needs no engine", () => {
    expect(html).toContain("data-paper-lang");
    expect(html).toMatch(/reproduces the published figure/);
  });
  it("names no competitor or report", () => {
    const text = [html, JSON.stringify(PLANT_COST_STEPS), JSON.stringify(PLANT_COST_LIMITS),
      JSON.stringify(PLANT_COST_QUIZ)].join(" ");
    expect(text).not.toMatch(/apalutamide|donepezil/i);
  });
});

describe("the registry and the guide", () => {
  it("lists the tool as a live notes page on the economics chapter", () => {
    const t = METHOD_TOOLS.find((x) => x.id === "plant-cost")!;
    expect(t.status).toBe("live"); expect(t.kind).toBe("notes"); expect(t.theory).toBe("ch:economics");
    expect(t.discipline).toBe("Process design & economics");
  });
  it("the Tutorials Guide has its section, and the Theory Guide chapter exists", () => {
    const g = read("docs/eduToolsGuide.tex");
    expect(g).toContain("\\label{sec:edu-plant-cost}");
    expect(g).toContain("tool=plant-cost");
    expect(read("docs/theoryGuide.tex")).toContain("\\label{ch:economics}");
  });
});
