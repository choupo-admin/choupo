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

//  C657a: Plots > Second law.  Fixture = a real run of tutorials/plant/
//  acetonePlant (choupoSolve, main 2026-12-08), its reports/balances and
//  reports/laws files verbatim.  The plot computes nothing but the sort.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { secondLawSurface, secondLawBars, leastWorkBar } from "../src/case/secondLawSurface";

const files: { [k: string]: string } = JSON.parse(
  readFileSync(join(__dirname, "fixtures", "secondLaw_acetonePlant.json"), "utf8"));

describe("SecondLawPlot (C657a)", () => {
  it("draws the units largest exergy destruction first, the engine's numbers", () => {
    const bars = secondLawBars(secondLawSurface(files));
    expect(bars.slice(0, 4).map((r) => r.unit)).toEqual(["reactor", "separator", "C1", "vaporiser"]);
    expect(bars[0]!.exDestroyedKW).toBeCloseTo(182.3592, 3);
    expect(bars.every((r) => r.kind === "unit")).toBe(true);
  });
  it("a unit the engine did not judge sorts last and keeps its reason", () => {
    const bars = secondLawBars(secondLawSurface(files));
    const last = bars[bars.length - 1]!;
    expect(last.unit).toBe("absorber");
    expect(last.exDestroyedKW).toBeNull();
    expect(last.outcome).toBe("NOT_JUDGED");
    expect(last.reason).toMatch(/own thermo world/);
  });
  it("the exergetic efficiency is the engine's, blank where it names no driving exergy", () => {
    const s = secondLawSurface(files);
    const by = (u: string) => s.rows.find((r) => r.unit === u)!;
    expect(by("reactor").efficiency).toBeCloseTo(0.5779, 4);
    expect(by("C1").efficiency).toBeCloseTo(0.0870, 4);
    expect(by("M1").efficiency).toBeNull();
  });
  it("C661 B1: a file without the least-work columns draws no work bar (absence)", () => {
    const s = secondLawSurface(files);
    expect(s.rows.every((r) => r.wSepMinKW === null && r.etaII === null)).toBe(true);
    expect(leastWorkBar(s)).toBeNull();
  });
  it("C661 B1: the PLANT row's W_sep_min, residual and eta_II are the engine's", () => {
    const ent = "unit,type,S_in_W_per_K,S_out_W_per_K,sum_Q_over_T_W_per_K,S_gen_W_per_K,tolerance_W_per_K,Q_heat_kW,T_heat_received_K,T_heat_rejected_K,S_gen_without_implied_heat_W_per_K,outcome,reason,detail,heat_basis\n"
      + "u1,pump,1,1,0,5,0.1,0,,,,HOLDS,,,none\nPLANT,,1,1,0,5,0.1,0,,,,HOLDS,,,sum\n";
    const ex = "unit,type,Ex_in_kW,Ex_out_kW,W_kW,Ex_heat_kW,Ex_destroyed_kW,efficiency,outcome,reason,Ex_boundary_kW,W_sep_min_kW,Ex_residual_kW,eta_II,W_sep_min_reason\n"
      + "u1,pump,1,2,100,0,1.5,0.9,HOLDS,,,,,,\n"
      + "PLANT,,1,2,100,0,1.5,0.9,HOLDS,,98.5,40,58.5,0.4,\n";
    const s = secondLawSurface({
      "reports/balances/entropyBalance_byUnit.csv": ent,
      "reports/balances/exergyBalance_byUnit.csv": ex });
    const p = s.rows.find((r) => r.kind === "plant")!;
    expect([p.exBoundaryKW, p.wSepMinKW, p.exResidualKW, p.etaII]).toEqual([98.5, 40, 58.5, 0.4]);
    expect(s.rows[0]!.wSepMinKW).toBeNull();
    const b = leastWorkBar(s)!;
    expect(b.leastKW).toBe(40);
    expect(b.actualKW).toBeCloseTo(100, 9);
  });
  it("C661 B1: a refusal keeps its reason and draws no work bar", () => {
    const ent = "unit,type,S_in_W_per_K,S_out_W_per_K,sum_Q_over_T_W_per_K,S_gen_W_per_K,tolerance_W_per_K,Q_heat_kW,T_heat_received_K,T_heat_rejected_K,S_gen_without_implied_heat_W_per_K,outcome,reason,detail,heat_basis\n"
      + "PLANT,,1,1,0,5,0.1,0,,,,HOLDS,,,sum\n";
    const ex = "unit,type,Ex_in_kW,Ex_out_kW,W_kW,Ex_heat_kW,Ex_destroyed_kW,efficiency,outcome,reason,Ex_boundary_kW,W_sep_min_kW,Ex_residual_kW,eta_II,W_sep_min_reason\n"
      + "PLANT,,1,2,100,0,1.5,0.9,HOLDS,,98.5,,,,[R3_DAVIES] refused\n";
    const s = secondLawSurface({
      "reports/balances/entropyBalance_byUnit.csv": ent,
      "reports/balances/exergyBalance_byUnit.csv": ex });
    expect(s.rows[0]!.wSepMinReason).toMatch(/R3_DAVIES/);
    expect(leastWorkBar(s)).toBeNull();
  });
});
