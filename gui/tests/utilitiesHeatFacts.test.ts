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
  utilitiesHeatFacts.test.ts -- the engine rows the chapter "Heating and
  cooling utilities" reads (C604): the table equals the case files, the
  physical shape of the rows (latent heat closing, the supercritical isobar
  continuous), and one value for a number shown twice.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FURNACE_LEVEL, HEAT_LEVEL_WITNESS, OIL_LEVEL, meanHeatTemperature,
  APPROACH_OPS, NEUTRAL_PH, STEAM_LEVELS, SUBCRITICAL_OPS, SUPERCRITICAL_OPS, latentHeat, relGap, steamRow,
  tsatAtRecordPressure,
} from "../src/ui/methods/utilitiesHeatFacts.js";
import { tsatWater } from "../src/ui/methods/utilitiesHeatMath.js";

const ROOT = resolve(__dirname, "../..");
const golden = (dir: string, op: string, key: string): number => {
  const ln = readFileSync(resolve(ROOT, dir, "expected"), "utf8").split("\n")
    .find((l) => { const p = l.trim().split(/\s+/); return p[0] === "diag" && p[1] === op && p[2] === key; });
  if (!ln) throw new Error(`no row ${op}/${key}`);
  return Number(ln.trim().split(/\s+/)[3]);
};
const STEAM = "tutorials/props/thermo/steamLevels01_utility_ladder_supercritical";

describe("the table equals the golden rows", () => {
  it("every steam level reads its own golden psat and enthalpies", () => {
    for (const l of STEAM_LEVELS) {
      expect(l.psat).toBe(golden(STEAM, l.op, "psat"));
      expect(latentHeat(l.op)).toBe(golden(STEAM, l.op, "hV") - golden(STEAM, l.op, "hL"));
    }
  });
  it("the neutral pH rows equal the golden rows of the pure-water case", () => {
    const dir = "tutorials/props/electrolyte/neutralWater01_pH_against_temperature";
    for (const r of NEUTRAL_PH) expect(r.pH).toBe(golden(dir, `pure${r.tC}`, "pH"));
  });
  it("the saturation temperatures are the three records' supply temperatures", () => {
    expect(STEAM_LEVELS.map((l) => l.T)).toEqual([400.3, 457.2, 525.0]);
    for (const l of STEAM_LEVELS) {
      const rec = readFileSync(resolve(ROOT, "data/standards/utilities", `${l.record}.dat`), "utf8");
      expect(rec).toContain(`T_in        ${l.T.toFixed(1)} K`);
    }
  });
});

describe("the boiling temperature at a steam record's pressure (C633 criterion 6)", () => {
  //  Example 3 printed the page's own inversion of the Wagner equation; it reads the engine's row now.
  it("is the golden Tsat_K of the steam-tables isobar run at the pressure the record types", () => {
    const ops: Record<string, string> = { steamLP: "tsatLP", steamMP: "tsatMP", steamHP: "tsatHP" };
    for (const l of STEAM_LEVELS) {
      expect(l.tsatAtRecordP).toBe(golden(STEAM, ops[l.record]!, "Tsat_K"));
      expect(tsatAtRecordPressure(l.record)).toBe(l.tsatAtRecordP);
      const dict = readFileSync(resolve(ROOT, STEAM, "system/propsDict"), "utf8");
      expect(dict).toMatch(new RegExp(`name\\s+${ops[l.record]};[\\s\\S]*?isobar \\{ P ${l.recordP_bar} bar;`));
    }
    expect(tsatAtRecordPressure("dowthermA")).toBeNull();
  });
  it("one quantity, one value: the header-pressure controls read the same saturation line within 1 mK of the engine's row", () => {
    //  both are the steam tables (IAPWS-IF97): the golden Tsat_K of an isobar against the recorded saturation rows
    //  read between two adjacent rows 1 K apart (gui/src/case/waterSaturation.ts)
    for (const l of STEAM_LEVELS)
      expect(Math.abs((tsatWater(l.recordP_bar! * 1e5) as number) - l.tsatAtRecordP)).toBeLessThan(1e-3);
  });
  it("the tool's Example 3 reads the engine's row and no longer the page's inversion", () => {
    const tool = readFileSync(resolve(ROOT, "gui/src/ui/methods/UtilitiesHeatQualityTool.tsx"), "utf8");
    const card = tool.slice(tool.indexOf("function SteamRecordsCard"), tool.indexOf("function LadderCard"));
    expect(card).toContain("tsatAtRecordPressure(u.name)");
    expect(card).not.toContain("tsatWater(");
  });
});

describe("Example 5: the oil and the furnace come from a run (C604)", () => {
  const CASE = "tutorials/steady/utilities/utility04_heat_of_oil_and_furnace";
  const kpi = (unit: string, key: string): number => {
    const row = readFileSync(resolve(ROOT, CASE, "expected"), "utf8").split("\n").map((l) => l.trim().split(/\s+/)).find((r) => r[0] === "kpi" && r[1] === unit && r[2] === key);
    return Number(row![3]);
  };
  it("temperatures and duties are the golden rows of the case", () => {
    expect(`tutorials/${HEAT_LEVEL_WITNESS}`).toBe(CASE);
    expect(FURNACE_LEVEL.T_in).toBeCloseTo(kpi("burner", "T"), 3); expect(FURNACE_LEVEL.T_out).toBeCloseTo(kpi("furnace", "T_out"), 3); expect(FURNACE_LEVEL.Q_kW).toBe(kpi("furnace", "Q_kW"));
    expect(OIL_LEVEL.T_out).toBeCloseTo(kpi("oilUser", "T_out"), 3); expect(OIL_LEVEL.Q_kW).toBe(kpi("oilUser", "Q_kW"));
  });
  it("the temperature of the heat, by hand: 200000/229.55 = 871 K; the oil within 0.2 % of the logarithmic mean of its ends", () => {
    expect(meanHeatTemperature(FURNACE_LEVEL)).toBeCloseTo(871.3, 0);
    const o = OIL_LEVEL, lm = (o.T_in - o.T_out) / Math.log(o.T_in / o.T_out);
    expect(Math.abs(meanHeatTemperature(o) / lm - 1)).toBeLessThan(2e-3);
    for (const l of [OIL_LEVEL, FURNACE_LEVEL]) { expect(meanHeatTemperature(l)).toBeLessThan(l.T_in); expect(meanHeatTemperature(l)).toBeGreaterThan(l.T_out); }
  });
  it("the oil is supplied at the temperature of the catalogue's record", () => {
    const rec = readFileSync(resolve(ROOT, "data/standards/utilities/dowthermA.dat"), "utf8");
    expect(OIL_LEVEL.T_in).toBe(Number(/^T_in\s+([0-9.]+)/m.exec(rec)![1]));
  });
  it("the card types no temperature for them", () => {
    const tool = readFileSync(resolve(ROOT, "gui/src/ui/methods/UtilitiesHeatQualityTool.tsx"), "utf8");
    expect(tool).not.toMatch(/setOilC|setFireC/);
  });
});

describe("the shape of the water rows", () => {
  it("the engine's saturation pressure is within 1 % of each record's typed pressure", () => {
    for (const l of STEAM_LEVELS) expect(Math.abs(relGap(l.recordP_bar! * 1e5, l.psat))).toBeLessThan(0.01);
  });
  it("the latent heat falls and the density gap closes toward the critical point", () => {
    const ops = [...APPROACH_OPS];
    for (let i = 1; i < ops.length; i++) {
      expect(latentHeat(ops[i]!)).toBeLessThan(latentHeat(ops[i - 1]!));
      expect(steamRow(ops[i]!, "rhoL") - steamRow(ops[i]!, "rhoV")).toBeLessThan(steamRow(ops[i - 1]!, "rhoL") - steamRow(ops[i - 1]!, "rhoV"));
    }
  });
  it("the subcritical isobar jumps in density by a factor above 10; the supercritical one never by more than 3 between neighbours", () => {
    const [liq, vap] = SUBCRITICAL_OPS.ops.map((o) => steamRow(o, "rho"));
    expect(liq! / vap!).toBeGreaterThan(10);
    const rho = SUPERCRITICAL_OPS.ops.map((o) => steamRow(o, "rho"));
    for (let i = 1; i < rho.length; i++) expect(rho[i - 1]! / rho[i]!).toBeLessThan(3);
  });
  it("the heat capacity of the supercritical isobar peaks inside the isobar, not at its ends", () => {
    const cp = SUPERCRITICAL_OPS.ops.map((o) => steamRow(o, "cp"));
    const k = cp.indexOf(Math.max(...cp));
    expect(k).toBeGreaterThan(0);
    expect(k).toBeLessThan(cp.length - 1);
  });
  it("the pressure of the supercritical isobar is above the critical pressure of the water record", () => {
    const rec = readFileSync(resolve(ROOT, "data/standards/components/water.dat"), "utf8");
    expect(rec).toContain("22.064");
    expect(SUPERCRITICAL_OPS.p_MPa).toBeGreaterThan(22.064);
    expect(SUBCRITICAL_OPS.p_MPa).toBeLessThan(22.064);
  });
  it("the neutral pH falls as the temperature rises", () => {
    expect(NEUTRAL_PH[0]!.pH).toBeGreaterThan(NEUTRAL_PH[1]!.pH);
    expect(NEUTRAL_PH[1]!.pH).toBeGreaterThan(NEUTRAL_PH[2]!.pH);
    expect(NEUTRAL_PH[0]!.pH).toBeCloseTo(7, 3);
  });
});
