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
  glassBed (C705, slice A1): the model of the glass adsorption column.

  The fixtures are REAL engine runs of tutorials/batch/adsorber/
  batch31_glass_bed_packings, one per packing (choupoBatch, 30 cells, Ergun).

  HAND CALCULATIONS.
    extrudate: d_v = (1.5 x 1.6^2 x 3.2)^(1/3) = (12.288)^(1/3) = 2.3076 mm;
        area = pi 1.6 3.2 + pi 1.6^2 / 2 = 16.085 + 4.021 = 20.106 mm2;
        sphericity = pi 2.3076^2 / 20.106 = 16.729 / 20.106 = 0.8320
    LUB of the reference: 0.5 (1 - 2747.3 / 3040.5) = 0.5 x 0.09643 = 0.0482 m
    reference pressure drop, Ergun by hand (design section 1.1): 206.6 Pa/m x
        0.5 m = 103.3 Pa at the inlet face; the KPI starts at the first
        cell's centre, 103.3 x 59/60 = 101.6 Pa
    interpolation: half way between (t, y) = (0, 0.1) and (10, 0.3) is 0.2
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { RunResult } from "../src/adapters/SolverAdapter.js";
import {
  GLASS_BED_LENGTH_M, GLASS_BED_UNIT, GLASS_BED_WITNESS, PACKINGS, chartMarks,
  compareBeds, cylinderEquivalent, instantAt, packingById, packingOverrides,
  readGlassBed, type PackingId,
} from "../src/case/glassBed.js";
import { applyDictOverride } from "../src/case/methodRun.js";

const CASE = new URL("../../tutorials/batch/adsorber/batch31_glass_bed_packings/", import.meta.url);
const raw = (rel: string): string => readFileSync(new URL(rel, CASE), "utf-8");

interface Fx {
  packing: string;
  kpis: { [k: string]: number };
  closures: { [k: string]: number };
  trajectory: { t: number[]; vars: { [k: string]: number[] } };
}
const fixture = (id: string): Fx =>
  JSON.parse(readFileSync(new URL(`./fixtures/c705_${id}.json`, import.meta.url), "utf-8"));

function runOf(id: PackingId): RunResult {
  const fx = fixture(id);
  return {
    status: "done", log: "", convergence: [], streams: [],
    kpis: { [GLASS_BED_UNIT]: fx.kpis }, trajectory: fx.trajectory,
  } as unknown as RunResult;
}

/** The table of design section 1.1 (t in s, dP in Pa, LUB in m, q in mol/kg),
 *  each to the digits the design prints.  The extrudate row is NOT here: the
 *  design measured it with 1.6 mm / 0.87 and replaced it in A1 (2.31 mm /
 *  0.83), see the dedicated test. */
const DESIGN: { [id: string]: { dP: number; t5: number; tst: number; t95: number; lub: number; q: number } } = {
  beads13X_2mm: { dP: 101.6, t5: 2747, tst: 3040, t95: 3386, lub: 0.048, q: 2.873 },
  beads13X_4mm: { dP: 28.5, t5: 2581, tst: 3040, t95: 3589, lub: 0.076, q: 2.873 },
  beads13X_1mm: { dP: 381.0, t5: 2791, tst: 3040, t95: 3336, lub: 0.041, q: 2.875 },
  powder13X: { dP: 8671.8, t5: 2857, tst: 3040, t95: 3372, lub: 0.030, q: 2.925 },
  beads5A_2mm: { dP: 101.6, t5: 2538, tst: 2857, t95: 3229, lub: 0.056, q: 2.468 },
  granulesCarbon_2mm: { dP: 101.6, t5: 389, tst: 432, t95: 479, lub: 0.050, q: 0.540 },
};

describe("every preset is a real override of the witness", () => {
  it("each override hits a declared key (a miss throws)", () => {
    const files: { [rel: string]: string } = {
      "system/flowsheetDict": raw("system/flowsheetDict"),
      "constant/adsorbents/zeolite13X_beads.dat": raw("constant/adsorbents/zeolite13X_beads.dat"),
    };
    for (const p of PACKINGS) {
      const copy = { ...files };
      for (const o of packingOverrides(p.id)) {
        expect(copy[o.file], `${p.id}: ${o.file}`).toBeDefined();
        copy[o.file] = applyDictOverride(copy[o.file]!, o);
      }
    }
  });

  it("the keys a card lists are the keys the overrides write", () => {
    for (const p of PACKINGS) {
      const written = packingOverrides(p.id).map((o) => ("from" in o ? "micropore" : "key" in o ? o.key : "?"));
      expect(written.sort()).toEqual([...p.keys].sort());
    }
  });

  it("an override of an absent key throws", () => {
    expect(() => applyDictOverride(raw("system/flowsheetDict"),
      { file: "system/flowsheetDict", key: "noSuchKey", value: 1 })).toThrow();
  });

  it("the preset's own numbers are the case's: reference dParticle, sphericity, eps, rho_bulk, L", () => {
    const ads = raw("constant/adsorbents/zeolite13X_beads.dat");
    const fs = raw("system/flowsheetDict");
    const ref = packingById("beads13X_2mm");
    expect(ads).toMatch(new RegExp(`dParticle\\s+${ref.dParticle_mm}(\\.0)?\\s+mm`));
    expect(ads).toMatch(new RegExp(`rho_bulk\\s+${ref.rhoBulk}\\b`));
    expect(ads).toMatch(/sphericity\s+1\.0;/);
    expect(fs).toMatch(new RegExp(`\\beps\\s+${ref.eps};`));
    expect(fs).toMatch(new RegExp(`\\bL\\s+${GLASS_BED_LENGTH_M}\\s+m;`));
    expect(raw("constant/adsorbents/zeolite5A_beads.dat")).toMatch(/rho_bulk\s+700\b/);
    expect(raw("constant/adsorbents/activatedCarbon_granules.dat")).toMatch(/rho_bulk\s+480\b/);
    expect(GLASS_BED_WITNESS).toBe("batch/adsorber/batch31_glass_bed_packings");
  });

  it("the extrudate's equivalent sphere is the arithmetic, to the two decimals authored", () => {
    const e = cylinderEquivalent(1.6, 3.2);
    expect(e.dV_mm).toBeCloseTo(2.3076, 3);
    expect(e.sphericity).toBeCloseTo(0.8320, 3);
    const p = packingById("extrudates13X");
    expect(p.dParticle_mm).toBe(Math.round(e.dV_mm * 100) / 100);
    expect(p.sphericity).toBe(Math.round(e.sphericity * 100) / 100);
  });
});

describe("the table of the design is reproduced to the digits it writes", () => {
  for (const [id, d] of Object.entries(DESIGN)) {
    it(id, () => {
      const r = readGlassBed(runOf(id as PackingId), id as PackingId).readout;
      expect(r.pressureDrop_Pa).toBeCloseTo(d.dP, d.dP > 1000 ? 0 : 1);
      expect(Math.abs(r.tBreakthrough_s - d.t5)).toBeLessThan(1);
      // the design prints t_st truncated (3040 for 3040.5): within one second
      expect(Math.abs(r.tStoichiometric_s - d.tst)).toBeLessThan(1);
      expect(Math.abs(r.t95_s - d.t95)).toBeLessThan(1);
      expect(r.lub_m).toBeCloseTo(d.lub, 3);
      // the 4 mm bed ends at 2.872 where the design prints 2.873 (-0.05 %): within 2e-3
      expect(Math.abs(fixture(id).kpis["qbar_CO2_final"]! - d.q)).toBeLessThan(2e-3);
    });
  }

  it("the extrudate differs from the design's 1.6 mm / 0.87 row, as announced", () => {
    const r = readGlassBed(runOf("extrudates13X"), "extrudates13X").readout;
    // design row (1.6 mm, 0.87, eps 0.36): dP 313.1, t5 2770; the equivalent
    // sphere has the larger particle and the smaller sphericity
    expect(r.pressureDrop_Pa).toBeGreaterThan(150);
    expect(r.pressureDrop_Pa).toBeLessThan(200);
    expect(r.tBreakthrough_s).toBeGreaterThan(2700);
    expect(r.tBreakthrough_s).toBeLessThan(2770);
  });

  it("the lesson of the table holds: 1 mm costs 13 times the pressure of 4 mm for 8 % in time", () => {
    const a = readGlassBed(runOf("beads13X_4mm"), "beads13X_4mm");
    const b = readGlassBed(runOf("beads13X_1mm"), "beads13X_1mm");
    const rows = compareBeds(a, b);
    const dP = rows.find((x) => x.quantity === "pressure drop")!;
    const t5 = rows.find((x) => x.quantity === "breakthrough time (5 %)")!;
    expect(dP.ratio).toBeCloseTo(13.4, 0);
    expect(t5.ratio).toBeCloseTo(1.081, 2);
  });
});

describe("balances the run held", () => {
  it("CO2 mass, campaign mass, element and energy closures", () => {
    for (const p of PACKINGS) {
      const fx = fixture(p.id);
      expect(Math.abs(fx.kpis["mass_closure_CO2"]!)).toBeLessThan(1e-9);
      expect(fx.closures["mass_closure_rel"]!).toBeLessThan(1e-9);
      expect(fx.closures["element_worst_closure_rel"]!).toBeLessThan(1e-9);
      expect(fx.closures["energy_closure_rel"]!).toBeLessThan(1e-9);
    }
  });
});

describe("the model object", () => {
  const ref = readGlassBed(runOf("beads13X_2mm"), "beads13X_2mm");

  it("121 instants, the first at 0 and the last at the horizon", () => {
    expect(ref.instants.length).toBe(121);
    expect(ref.instants[0]!.t_s).toBe(0);
    expect(ref.instants[120]!.t_s).toBeCloseTo(4260, 6);
  });

  it("a run without profile files says absent, and every instant has the explicit null", () => {
    expect(ref.instants.every((i) => i.profile === null)).toBe(true);
    expect(ref.profileStatus).toBe("absent");
    expect(instantAt(ref, 1234.5).profile).toBeNull();
  });

  it("the loaded fraction ends at 1 for a saturated bed and starts at 0", () => {
    expect(ref.instants[0]!.loadedFraction).toBe(0);
    expect(ref.instants[120]!.loadedFraction).toBeGreaterThan(0.99);
    expect(ref.instants[120]!.loadedFraction).toBeLessThan(1.01);
    expect(ref.readout.qFeed_mol_kg).toBeCloseTo(2.8723, 3);   // the run's own q* at the feed
  });

  it("the outlet crosses 5 % at the engine's time, between two engine instants", () => {
    const tB = ref.readout.tBreakthrough_s;
    const before = instantAt(ref, tB - 60), after = instantAt(ref, tB + 60);
    expect(before.brokenThrough).toBe(false);
    expect(after.brokenThrough).toBe(true);
  });

  it("interpolation is linear between engine rows and clamped outside", () => {
    const fake = {
      ...ref,
      instants: [
        { ...ref.instants[0]!, t_s: 0, cOverCin: 0.1, yOut: 0.1, qbar_mol_kg: 0, loadedFraction: 0 },
        { ...ref.instants[0]!, t_s: 10, cOverCin: 0.3, yOut: 0.3, qbar_mol_kg: 2, loadedFraction: 1 },
      ],
    };
    expect(instantAt(fake, 5).cOverCin).toBeCloseTo(0.2, 12);
    expect(instantAt(fake, 5).loadedFraction).toBeCloseTo(0.5, 12);
    expect(instantAt(fake, -3).t_s).toBe(0);
    expect(instantAt(fake, 99).cOverCin).toBe(0.3);
  });

  it("a run without a KPI or the trajectory throws instead of guessing", () => {
    const run = runOf("beads13X_2mm");
    const noKpi = { ...run, kpis: { bed: { ...run.kpis!["bed"]! } } };
    delete noKpi.kpis.bed!["deltaP_first_to_out_Pa"];
    expect(() => readGlassBed(noKpi as RunResult, "beads13X_2mm")).toThrow(/deltaP_first_to_out_Pa/);
    expect(() => readGlassBed({ ...run, trajectory: undefined } as RunResult, "beads13X_2mm")).toThrow(/trajectory/);
  });

  it("the chart marks are the readout's four times", () => {
    const m = chartMarks(ref);
    expect(m.map((x) => x.t_s)).toEqual([
      ref.readout.tBreakthrough_s, ref.readout.t50_s, ref.readout.t95_s, ref.readout.tStoichiometric_s]);
  });

  it("every preset carries the teachingOnly word of its isotherm on its readout", () => {
    for (const p of PACKINGS)
      expect(readGlassBed(runOf(p.id), p.id).readout.isothermQuality).toBe("teachingOnly");
  });
});

describe("one quantity, one value: README, KPIs and fixtures agree", () => {
  const readme = raw("README.md");
  const rowOf = (label: string): string[] => {
    const line = readme.split("\n").find((l) => l.startsWith(`| ${label} `));
    expect(line, label).toBeDefined();
    return line!.split("|").map((c) => c.trim()).slice(1, -1);
  };
  for (const p of PACKINGS) {
    it(p.label, () => {
      const r = readGlassBed(runOf(p.id), p.id).readout;
      const cells = rowOf(p.label);
      // columns: label | dP (Pa) | t_5 (s) | t_st (s) | t_5/t_st | LUB (m) | mean q (mol/kg)
      expect(cells[1]).toBe(r.pressureDrop_Pa.toFixed(1));
      expect(cells[2]).toBe(r.tBreakthrough_s.toFixed(0));
      expect(cells[3]).toBe(r.tStoichiometric_s.toFixed(0));
      expect(cells[4]).toBe(r.capacityUsed.toFixed(3));
      expect(cells[5]).toBe(r.lub_m.toFixed(3));
      expect(cells[6]).toBe(fixture(p.id).kpis["qbar_CO2_final"]!.toFixed(3));
    });
  }
});
