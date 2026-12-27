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
  The plant room of the ultrafiltration chapter (C702 slice S4): the model's
  arithmetic against hand values, the optimum concentration at the three
  degrees of washing the architect verified, the washout curve, the area and
  times of the report's route, the cost sheet's arithmetic, the problems and
  the mounted page.  No k or c_g is typed here: both come from the recorded
  run, which the other test file ties to the case's own files.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { UfBenchTool } from "../src/ui/methods/UfBenchTool.js";
import { ufPlantProblems } from "../src/ui/methods/experiments/UfPlant.js";
import { ENGINE_PLANT, engineTimes } from "../src/ui/methods/experiments/ufPlantEngine.js";
import { RUN, cgOverE, declaredCg, declaredK, optimumTotalTime } from "../src/ui/methods/experiments/ufBenchModel.js";
import {
  BLANK_COST, PROTOCOL, WHAT_IF_RS, chooseCD, costSheet, defaultInputs, meanFluxConcentrationTime, meanSaltRejection,
  plantDiavolumes, plantPlan, timesAtArea, plantProfile, polymerLoss, saltAfter, sensitivityToRs, totalTimeAtArea, carriedDiavolumes, carriedOptimum,
} from "../src/ui/methods/experiments/ufPlantModel.js";

const wrap = (n: JSX.Element): string =>
  renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, n)));
const near = (a: number, b: number, rel: number): void => expect(Math.abs(a - b) / Math.abs(b)).toBeLessThan(rel);

const REPORT = { ...defaultInputs(), Rs: 0 };   // the report's route: no salt rejection, c_g/e

describe("the optimum concentration depends on the washing and on the initial concentration", () => {
  const cg = declaredCg();
  it("c_g exp(-N/(N-1)) at N = 2, 3.9 and 10 (k 12.2, c_g 300 of the course's solution)", () => {
    expect(declaredK()).toBeCloseTo(12.2, 3);
    expect(cg).toBe(300);
    near(optimumTotalTime(cg, 2, 5), 40.6, 2e-3);
    near(optimumTotalTime(cg, 3.9, 5), 78.2, 2e-3);
    near(optimumTotalTime(cg, 10, 5), 98.7, 2e-3);
  });
  it("is the washing alone's c_g/e only as N tends to infinity, and not concentrated at all above the optimum", () => {
    near(optimumTotalTime(cg, 1e6, 5), cg / Math.E, 1e-5);
    expect(optimumTotalTime(cg, 3.9, 150)).toBe(150);
    expect(optimumTotalTime(cg, 1, 5)).toBeNaN();
  });
  it("the page's chooser reads the number of diavolumes from the two salt concentrations", () => {
    const i = { ...REPORT, cs0_ppm: 1000, csf_ppm: 1000 / Math.exp(2) };
    near(plantDiavolumes(i), 2, 1e-12);
    near(chooseCD("total", i, 0), 40.6, 2e-3);
    expect(chooseCD("typed", i, 60)).toBe(60);
  });
  it("moves with the initial polymer concentration only above the optimum", () => {
    const i = { ...REPORT, C0_gL: 120 };
    expect(chooseCD("total", i, 0)).toBe(120);
  });
});

describe("the washout curve", () => {
  it("is exp[-(1 - R_s) n]: 1000 to 20 ppm in ln 50 diavolumes at R_s = 0", () => {
    near(saltAfter(1000, 0, Math.log(50)), 20, 1e-12);
    near(plantDiavolumes(REPORT), Math.log(50), 1e-12);
    near(plantDiavolumes({ ...REPORT, Rs: 0.2 }), Math.log(50) / 0.8, 1e-12);
    near(plantDiavolumes({ ...REPORT, Rs: 0.2 }), 4.890, 1e-3);
  });
  it("the profile ends at the target and the volume is constant while washing", () => {
    const p = plantPlan(REPORT, chooseCD("cgOverE", REPORT, 0));
    const prof = plantProfile(REPORT, p.CD, p.A_req_m2);
    const last = prof[prof.length - 1]!;
    near(last.cs_ppm, REPORT.csf_ppm, 1e-9);
    near(last.t_h, p.t_total_h, 1e-5);
    near(last.V_L, p.Vr_L, 1e-12);
    expect(prof.filter((x) => x.stage === "DF").every((x) => x.V_L === p.Vr_L)).toBe(true);
    // mass of polymer is constant through the concentration stage
    for (const x of prof) near(x.V_L * x.C_gL, p.m_g, 1e-12);
  });
  it("the profile's quadrature agrees with the integral of the plan (Simpson in two different grids)", () => {
    const p = plantPlan(REPORT, chooseCD("cgOverE", REPORT, 0));
    const prof = plantProfile(REPORT, p.CD, p.A_req_m2);
    const endConc = prof.filter((x) => x.stage === "conc").pop()!;
    near(endConc.t_h, p.t_conc_h, 1e-5);
  });
});

describe("the report's route: C* = c_g/e, 1000 L, 8 h", () => {
  const plan = plantPlan(REPORT, chooseCD("cgOverE", REPORT, 0));
  it("holds the report's retentate volume, VCF, area and the two times to the printed digits", () => {
    near(plan.CD, 110.36, 1e-4);
    near(plan.Vr_L, 45.30, 1e-3);
    near(plan.VCF, 22.07, 1e-3);
    near(plan.A_req_m2, 5.072, 1e-3);
    near(plan.t_conc_h, 5.136, 1e-3);
    near(plan.t_DF_h, 2.864, 1e-3);
    near(plan.t_total_h, PROTOCOL.budget_h, 1e-9);
  });
  it("the margin of 20 % builds 1.2 times the required area; the time at that area is the budget over 1.2", () => {
    near(plan.A_m2, 1.2 * plan.A_req_m2, 1e-12);
    near(totalTimeAtArea(REPORT, plan.CD, plan.A_m2), PROTOCOL.budget_h / 1.2, 1e-9);
  });
  it("closes the water: permeate of the concentration plus the volume kept is the batch; the diafiltrate is N volumes", () => {
    near(plan.permeate_conc_L + plan.Vr_L, PROTOCOL.V0_L, 1e-12);
    near(plan.water_L, Math.log(50) * plan.Vr_L, 1e-12);
  });
  it("the mean-flux shortcut is shown with its own error (it is not the integral)", () => {
    const t = meanFluxConcentrationTime(REPORT, plan.CD, plan.A_req_m2);
    expect(Math.abs(t - plan.t_conc_h) / plan.t_conc_h).toBeGreaterThan(0.01);
    expect(Math.abs(t - plan.t_conc_h) / plan.t_conc_h).toBeLessThan(0.6);
  });
});

describe("the total-time optimum is the better choice at the same inputs", () => {
  it("needs less area than c_g/e for 8 h, and is the minimum of the total time at fixed area", () => {
    const i = REPORT, Cs = chooseCD("total", i, 0), Ce = chooseCD("cgOverE", i, 0);
    const pT = plantPlan(i, Cs), pE = plantPlan(i, Ce);
    expect(pT.A_req_m2).toBeLessThan(pE.A_req_m2);
    const A = pT.A_req_m2;
    for (const f of [0.6, 0.8, 0.9, 1.1, 1.3, 1.5]) expect(totalTimeAtArea(i, Cs * f, A)).toBeGreaterThan(totalTimeAtArea(i, Cs, A));
  });
  it("the sensitivity table follows the salt rejection: N, C* and the area move together", () => {
    const rows = sensitivityToRs(REPORT);
    expect(rows.map((r) => r.Rs)).toEqual([...WHAT_IF_RS]);
    for (let j = 1; j < rows.length; j++) {
      expect(rows[j]!.N).toBeGreaterThan(rows[j - 1]!.N);
      expect(rows[j]!.Cstar).toBeGreaterThan(rows[j - 1]!.Cstar);
      expect(rows[j]!.A_total_m2).toBeGreaterThan(rows[j - 1]!.A_total_m2);
    }
    for (const r of rows) expect(r.A_total_m2).toBeLessThanOrEqual(r.A_cgE_m2 * (1 + 1e-9));
  });
  it("the page's salt rejection is the engine's mean over the nine PEG points", () => {
    expect(meanSaltRejection()).toBeGreaterThan(0);
    expect(meanSaltRejection()).toBeLessThan(0.01);
    expect(defaultInputs().Rs).toBe(meanSaltRejection(RUN));
  });
});

describe("loss of the polymer to the permeate", () => {
  it("1 - exp[(R-1)(ln VCF + N)] is 6.8 % at R = 0.99, VCF 22.07, N = ln 50", () => {
    near(polymerLoss(0.99, 22.07, Math.log(50)), 0.0676, 5e-3);
    expect(polymerLoss(1, 22, 4)).toBe(0);
  });
});

describe("the cost sheet is arithmetic on the student's factors", () => {
  const plan = { ...plantPlan(REPORT, chooseCD("cgOverE", REPORT, 0)), A_m2: 5.1, t_total_h: 8, water_L: 3.9 * 45 };
  const full = {
    Cref_EUR: 30000, Aref_m2: 1, n_exp: 0.6, capitalCharge_perYr: 0.1, membrane_EUR_m2: 150, membraneLife_yr: 1.5,
    Pf_bar: 4, QfOverA_LMH: 1000, eta: 0.5, elec_EUR_kWh: 0.15, water_EUR_m3: 1, labour_EUR_h: 30, labour_h_cycle: 10,
    cycles_perYr: 660,
  };
  const c = costSheet(plan, full);
  it("equipment C_ref (A/A_ref)^n, membranes price A / life, water volume x price", () => {
    near(c.perYear.equipment, 0.1 * 30000 * Math.pow(5.1, 0.6), 1e-12);
    near(30000 * Math.pow(5.1, 0.6), 79700, 2e-3);
    near(c.perYear.membranes, 510, 1e-12);
    near(c.water_m3_cycle * 660, 115.83, 1e-3);
    near(c.perYear.water, 115.83, 1e-3);
  });
  it("the pump: Q dP / (36 eta) in kW, times the run time and the price", () => {
    near(c.pumpPower_kW, (5.1 * 1) * 4 / 36 / 0.5, 1e-12);
    near(c.perYear.energy, c.pumpPower_kW * 8 * 0.15 * 660, 1e-12);
  });
  it("shares add to one, the dominant part and the cost per kilogram are consistent", () => {
    const s = Object.values(c.shares!).reduce((a, b) => a + b, 0);
    near(s, 1, 1e-12);
    expect(c.dominant).toBe("labour");
    near(c.kg_perYr, 5 * 660, 1e-12);
    near(c.perKg!, c.total_EUR_yr / c.kg_perYr, 1e-12);
  });
  it("the crossover area is where equipment equals membranes, and a missing factor leaves the total empty", () => {
    const A = c.crossover_m2!;
    near(0.1 * 30000 * Math.pow(A, 0.6), (150 * A) / 1.5, 1e-9);
    const b = costSheet(plan, { ...full, labour_EUR_h: NaN });
    expect(b.total_EUR_yr).toBeNaN();
    expect(b.perKg).toBeNull();
    expect(b.dominant).toBeNull();
    const blank = costSheet(plan, BLANK_COST);
    expect(blank.perKg).toBeNull();
    expect(blank.crossover_m2).toBeNull();
  });
});

describe("problems 5 to 12 and the mounted page", () => {
  const ps = ufPlantProblems();
  it("eight open problems, numbered 5 to 12, each with a worked solution and a typical error", () => {
    expect(ps.map((p) => p.n)).toEqual([5, 6, 7, 8, 9, 10, 11, 12]);
    for (const p of ps) { expect(p.statement.length).toBeGreaterThan(40); expect(p.lines.length).toBeGreaterThan(1); expect(p.error.length).toBeGreaterThan(20); }
  });
  it("P5 quotes the 3.91 and 4.89 diavolumes, P7 the total of the plan", () => {
    expect(ps[0]!.lines.join(" ")).toContain("4.89");
    expect(ps[0]!.lines.join(" ")).toContain("3.91");
    expect(ps[2]!.lines.join(" ")).toContain("8");
  });
  it("Problem 11 places C* inside the tested concentrations and c_g/e beyond them, and names the omission that moves the area most", () => {
    const text = ps.find((p) => p.n === 11)!.lines.join(" ");
    const [, lo, hi, cStar, cgE] = text.match(/tested (\S+) to (\S+) g\/L\.  C\* = (\S+) g\/L .* c_g\/e = (\S+) g\/L beyond/)!.map(Number) as number[];
    expect(cStar!).toBeGreaterThan(lo!); expect(cStar!).toBeLessThanOrEqual(hi!); expect(cgE!).toBeGreaterThan(hi!);
    expect(text).toContain("k moves the area most");
  });
  it("the problems carry no reader address", () => {
    const text = ps.map((p) => [p.title, p.statement, ...p.lines, p.error].join(" ")).join(" ");
    expect(/\b(you|your|yours)\b/i.test(text)).toBe(false);
  });
  it("the page mounts the plant room with its origin marks and the declared-not-offered cost factors", () => {
    const html = wrap(createElement(UfBenchTool));
    expect(html).toContain("data-uf-plant");
    expect(html).toContain("data-uf-cost");
    expect(html).toContain("data-problem=\"12\"");
    expect(html).toMatch(/not the engine/);
  });
  it("the sources of the page hold no k and no c_g literal for the plant", () => {
    const src = readFileSync(join(__dirname, "../src/ui/methods/experiments/ufPlantModel.ts"), "utf8");
    expect(/12\.2|\b300\b|3\.389/.test(src.replace(/\/\*[\s\S]*?\*\//g, ""))).toBe(false);
  });
});

// ---- the engine's recorded run against the page's hand check (C702 S3/S4) ----------

describe("engine run of the plant room against the hand check", () => {
  const e = ENGINE_PLANT;
  const p0 = e.points[0]!;
  const design = { V0_L: p0.V_L, C0_gL: p0.C_gL, cs0_ppm: p0.cs_ppm, csf_ppm: 20, Rs: e.R_obs_NaCl, budget_h: 8, margin: 0.2, extraN: 0 };
  it("the concentration time of the engine equals the quadrature at the engine's inputs, 0.1 %", () => {
    const hand = timesAtArea(design, cgOverE(declaredCg(RUN)), e.area_m2, RUN);
    expect(Math.abs(hand.t_conc_h - engineTimes().t_conc_h) / hand.t_conc_h).toBeLessThan(1e-3);
  });
  it("the washing time agrees within 0.4 % (the run starts the wash at 987 ppm and ends at 19.66, the hand check at 1001 and 20)", () => {
    const hand = timesAtArea(design, cgOverE(declaredCg(RUN)), e.area_m2, RUN);
    expect(Math.abs(hand.t_DF_h - engineTimes().t_DF_h) / hand.t_DF_h).toBeLessThan(0.004);
  });
  it("the engine ends below 20 ppm and holds the polymer", () => {
    expect(e.points[e.points.length - 1]!.cs_ppm).toBeGreaterThan(19.6);
    expect(e.points[e.points.length - 1]!.cs_ppm).toBeLessThan(20);
    expect(e.recovery_PEG).toBe(1);
  });
  it("the recorded trajectory is monotone in time and stage-ordered", () => {
    for (let i = 1; i < e.points.length; i++) expect(e.points[i]!.t_h).toBeGreaterThanOrEqual(e.points[i - 1]!.t_h);
    expect(e.points[0]!.stage).toBe("conc");
    expect(e.points[e.points.length - 1]!.stage).toBe("DF");
  });
});

describe("the salt a membrane holds back during the concentration", () => {
  it("starts the washing above the feed's salt and moves the optimum back (hand numbers at R_s = 0.6)", () => {
    const j = { ...REPORT, Rs: 0.6 }, o = carriedOptimum(j);
    expect(carriedDiavolumes(j, 98.5)).toBeCloseTo((Math.log(50) + 0.6 * Math.log(98.5 / 5)) / 0.4, 9);
    expect(o.CD).toBeCloseTo(89.0, 0);
    expect(o.A_m2).toBeCloseTo(9.83, 1);
    expect(o.CD).toBeLessThan(sensitivityToRs(j, [0.6])[0]!.Cstar);
  });
  it("changes nothing when the salt passes freely", () => {
    const j = { ...REPORT, Rs: 0 };
    expect(carriedOptimum(j).A_m2).toBeCloseTo(sensitivityToRs(j, [0])[0]!.A_total_m2, 6);
  });
});
