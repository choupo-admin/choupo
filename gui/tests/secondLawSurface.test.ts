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

//  C638: the Reports page's "Second law and exergy" section parses the
//  engine's ledger and computes nothing.  Fixture = a real run of
//  tutorials/steady/flash/adiabaticFlash01_benzene_toluene (choupoSolve, 2026-12-07).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { secondLawSurface, splitCsvLine } from "../src/case/secondLawSurface";
import { reportSections } from "../src/case/reportSections";

const files: { [k: string]: string } = JSON.parse(
  readFileSync(join(__dirname, "fixtures", "secondLaw_adiabaticFlash01.json"), "utf8"));

describe("secondLawSurface", () => {
  it("parses the unit row and the PLANT row of the example", () => {
    const s = secondLawSurface(files);
    expect(s.present).toBe(true);
    expect(s.rows.map((r) => r.unit)).toEqual(["flashAdiab", "PLANT"]);
    const u = s.rows[0]!;
    expect(u.type).toBe("adiabaticFlash");
    expect(u.kind).toBe("unit");
    expect(u.sGenWperK).toBeCloseTo(2.982915, 6);
    expect(u.toleranceWperK).toBeCloseTo(0.1400557, 7);
    expect(u.exDestroyedKW).toBeCloseTo(0.8893561, 7);
    expect(u.outcome).toBe("HOLDS");
    expect(s.rows[1]!.kind).toBe("plant");
    expect(s.rows[1]!.exDestroyedKW).toBeCloseTo(0.8893561, 7);
  });
  it("summary counts and T0 come from the engine's files", () => {
    const s = secondLawSurface(files);
    expect([s.holds, s.violates, s.notJudged]).toEqual([1, 0, 0]);
    expect(s.T0_K).toBeCloseTo(298.15, 6);
    // exergy destroyed = T0 * S_gen (Gouy-Stodola) to the printed digits
    expect(s.T0_K! * s.rows[0]!.sGenWperK / 1000).toBeCloseTo(s.rows[0]!.exDestroyedKW!, 3);
  });
  it("a VIOLATES row keeps its reason; counts fall back to the unit rows", () => {
    const csv = "unit,type,S_in_W_per_K,S_out_W_per_K,sum_Q_over_T_W_per_K,S_gen_W_per_K,tolerance_W_per_K,Q_heat_kW,T_heat_received_K,T_heat_rejected_K,S_gen_without_implied_heat_W_per_K,outcome,reason,detail,heat_basis\n"
      + 'u1,heater,1,1,0,-5.0,0.1,0,,,,VIOLATES,"negative, beyond tolerance",,none\n'
      + "PLANT,,1,1,0,-5.0,0.1,0,,,,VIOLATES,,,sum of unit rows\n";
    const s = secondLawSurface({ "reports/balances/entropyBalance_byUnit.csv": csv });
    expect(s.rows[0]!.outcome).toBe("VIOLATES");
    expect(s.rows[0]!.reason).toBe("negative, beyond tolerance");
    expect(s.rows[0]!.exDestroyedKW).toBeNull();
    expect([s.holds, s.violates, s.notJudged]).toEqual([0, 1, 0]);
  });
  it("absent files: says so, invents nothing", () => {
    const s = secondLawSurface({});
    expect(s.rows).toEqual([]);
    expect(s.absentReason).toMatch(/wrote no second-law ledger/);
  });
  it("the section is listed right after the energy balance", () => {
    const ids = reportSections({ secondLaw: true } as never).map((x) => x.id);
    expect(ids.indexOf("secondLaw")).toBe(ids.indexOf("energy") + 1);
    expect(reportSections({} as never).map((x) => x.id)).not.toContain("secondLaw");
  });
  it("splitCsvLine honours quotes", () => {
    expect(splitCsvLine('a,"b,c",d')).toEqual(["a", "b,c", "d"]);
  });
});

import { stabilityCertificateRows } from "../src/case/secondLawSurface";
describe("stabilityCertificateRows (C550 S2c KPIs)", () => {
  it("one row per unit that published all four counts; none otherwise", () => {
    const rows = stabilityCertificateRows({
      col1: { stagesProven: 18, stagesCertUnstable: 1, stagesUndecided: 0, stagesNotCertifiable: 2, reflux: 3 },
      flash1: { T: 300 },
      col2: { stagesProven: 5 },
    });
    expect(rows).toEqual([{ unit: "col1", proven: 18, certUnstable: 1, undecided: 0, notCertifiable: 2 }]);
    expect(stabilityCertificateRows(undefined)).toEqual([]);
  });
});
