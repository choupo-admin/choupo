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
import { secondLawSurface, secondLawBars } from "../src/case/secondLawSurface";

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
});
