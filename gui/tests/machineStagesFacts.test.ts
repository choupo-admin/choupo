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
  machineStagesFacts -- BACKLOG C1004 slice S1b.  What these tests hold:
    (a) the TypeScript chain total equals the generator's (the recorded
        `chain.W_shaft_kW`) on every recorded row, and the sum of the stage rows
        is the one definition;
    (b) the TypeScript equal-ratio writer equals the generator's pressures
        (`P_out_spec_Pa`) on every row, and writes nothing at the case's own ratio;
    (c) the recorded N = 4 rows equal the shipped goldens (`expected`) to 1e-9, the
        steam chain with its vapor fractions;
    (d) the physics the chapter asserts, on engine rows: preheat > 1, reheat > 1,
        overall compressor eta < stage eta < overall turbine eta;
    (e) the intercooling minimum is at 4 bar, the geometric mean of 1 and 16.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CONSTANTS, STAGE_COUNTS, chainWorkKW, equalRatioOverrides, equalRatioPressures, etaSweepRun,
  intercoolingMinimum, intercoolingRows, recordedRun, type MachineKey,
} from "../src/ui/methods/machineStagesFacts";

const ROT = resolve(__dirname, "../../tutorials/steady/rotating");
const CASES: Record<MachineKey, string> = {
  compressor: "stages01_air_compressor_chain",
  compressorIntercooled: "stages02_air_compressor_intercooled",
  turbine: "stages03_air_turbine_chain",
  steamTurbine: "stages04_steam_turbine_chain",
};
const MACHINES = Object.keys(CASES) as MachineKey[];

function golden(machine: MachineKey): Map<string, number> {
  const m = new Map<string, number>();
  for (const ln of readFileSync(resolve(ROT, CASES[machine], "expected"), "utf8").split("\n")) {
    const p = ln.trim().split(/\s+/);
    if (p.length >= 4 && (p[0] === "kpi" || p[0] === "stream")) m.set(`${p[1]}/${p[2]}`, Number(p[3]));
  }
  return m;
}
const near = (a: number, b: number, rel: number) => Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b), 1e-300);

describe("chain total (one function, two homes)", () => {
  it("equals the generator's on every recorded row", () => {
    let rows = 0;
    for (const m of MACHINES) for (const n of STAGE_COUNTS) {
      const r = recordedRun(m, n)!;
      expect(r, `${m} N=${n}`).not.toBeNull();
      expect(near(chainWorkKW(r.stages), r.chain.W_shaft_kW, 1e-12), `${m} N=${n}`).toBe(true);
      rows++;
    }
    for (const m of ["compressor", "turbine", "steamTurbine"] as const) for (const e of CONSTANTS.eta_sweep) {
      const r = etaSweepRun(m, e)!;
      expect(near(chainWorkKW(r.stages), r.chain.W_shaft_kW, 1e-12)).toBe(true);
      rows++;
    }
    expect(rows).toBe(MACHINES.length * STAGE_COUNTS.length + 3 * CONSTANTS.eta_sweep.length);
  });
  it("is the plain sum of the stage rows, and the engine's residual sits beside it", () => {
    const r = recordedRun("compressor", 4)!;
    expect(chainWorkKW([{ W_shaft_kW: 1 }, { W_shaft_kW: 2.5 }])).toBe(3.5);
    expect(Math.abs(r.chain.engine_energy_residual_pct)).toBeLessThan(0.5);
  });
});

describe("equal-ratio writer", () => {
  it("equals the generator's pressures on every recorded row", () => {
    for (const m of MACHINES) for (const n of STAGE_COUNTS) {
      const r = recordedRun(m, n)!;
      const steam = CONSTANTS.steam;
      const mine = m === "steamTurbine" ? equalRatioPressures(steam.P_in_Pa, steam.P_out_Pa, n) : m === "turbine"
        ? equalRatioPressures(CONSTANTS.P_big_Pa, CONSTANTS.P_small_Pa, n)
        : equalRatioPressures(CONSTANTS.P_small_Pa, CONSTANTS.P_big_Pa, n);
      expect(mine.length).toBe(r.P_out_spec_Pa.length);
      mine.forEach((p, i) => expect(near(p, r.P_out_spec_Pa[i]!, 1e-12), `${m} N=${n} stage ${i + 1}`).toBe(true));
      // and the engine's own ratio row of each stage is that rule's ratio
      r.stages.forEach((s) => expect(near(s.ratio, Math.pow(m === "steamTurbine" ? steam.overall_ratio : CONSTANTS.overall_ratio, 1 / n), 1e-9)).toBe(true));
    }
  });
  it("writes nothing at the case's own ratio and N values for another", () => {
    expect(equalRatioOverrides("system/flowsheetDict", 1e5, 16, false)).toEqual([]);
    const o = equalRatioOverrides("system/flowsheetDict", 1e5, 9, false);
    expect(o.map((x) => x.occurrence)).toEqual([1, 2, 3, 4]);
    expect(near(o[3]!.value, 9e5, 1e-12)).toBe(true);
    expect(near(o[0]!.value, 1e5 * Math.pow(9, 0.25), 1e-12)).toBe(true);
    const t = equalRatioOverrides("system/flowsheetDict", 1.6e6, 4, true);
    expect(near(t[3]!.value, 4e5, 1e-12)).toBe(true);
    expect(() => equalRatioOverrides("f", 1e5, 9, false, 3)).toThrow();
  });
});

describe("recorded N = 4 rows equal the shipped goldens", () => {
  it.each(MACHINES)("%s", (m) => {
    const g = golden(m);
    const r = recordedRun(m, 4)!;
    const keys: [string, keyof StageKeys][] = [["P_in", "P_in"], ["P_out", "P_out"], ["ratio", "ratio"], ["T_in", "T_in"],
      ["T_out", "T_out"], ["T_out_isen", "T_out_isen"], ["W_shaft_kW", "W_shaft_kW"]];
    for (const s of r.stages) for (const [gk, rk] of keys) {
      const want = g.get(`stage${s.stage}/${gk}`);
      expect(want, `stage${s.stage}/${gk}`).toBeDefined();
      expect(near(s[rk], want!, 1e-9), `${m} stage${s.stage} ${gk}: ${s[rk]} vs ${want}`).toBe(true);
    }
    expect(near(r.whole.W_shaft_kW, g.get("whole/W_shaft_kW")!, 1e-9)).toBe(true);
    expect(near(r.whole.T_out, g.get("whole/T_out")!, 1e-9)).toBe(true);
    if (m === "steamTurbine") {
      ["s1", "s2", "s3", "exhaust"].forEach((name, i) => expect(near(r.stations[i + 1]!.vf, g.get(`${name}/vf`) ?? 1, 1e-9), `${name} vf`).toBe(true));
      expect(near(r.whole.station!.vf, g.get("wholeOut/vf")!, 1e-9)).toBe(true);
    }
    r.coolers.forEach((c) => expect(near(c.Q_kW, g.get(`cooler${c.cooler}/Q_kW`)!, 1e-9)).toBe(true));
  });
});
type StageKeys = { P_in: number; P_out: number; ratio: number; T_in: number; T_out: number; T_out_isen: number; W_shaft_kW: number };

describe("what the chapter asserts, on engine rows", () => {
  it("factors above one and the efficiency ordering", () => {
    for (const n of STAGE_COUNTS.filter((x) => x > 1)) {
      const c = recordedRun("compressor", n)!, t = recordedRun("turbine", n)!, s = recordedRun("steamTurbine", n)!;
      expect(s.overall!.factor, `reheat, steam N=${n}`).toBeGreaterThan(1);
      expect(s.overall!.eta).toBeGreaterThan(CONSTANTS.eta_stage);
      expect(c.overall!.factor, `preheat N=${n}`).toBeGreaterThan(1);
      expect(t.overall!.factor, `reheat N=${n}`).toBeGreaterThan(1);
      expect(c.overall!.eta).toBeLessThan(CONSTANTS.eta_stage);
      expect(t.overall!.eta).toBeGreaterThan(CONSTANTS.eta_stage);
    }
    const c1 = recordedRun("compressor", 1)!, t1 = recordedRun("turbine", 1)!;
    expect(near(c1.overall!.eta, CONSTANTS.eta_stage, 1e-9)).toBe(true);
    expect(near(t1.overall!.eta, CONSTANTS.eta_stage, 1e-9)).toBe(true);
  });
  it("the overall efficiency follows the stage efficiency and reaches one at one", () => {
    for (const m of ["compressor", "turbine", "steamTurbine"] as const) {
      const e = CONSTANTS.eta_sweep.map((x) => etaSweepRun(m, x)!.overall!.eta);
      for (let i = 1; i < e.length; i++) expect(e[i]!).toBeGreaterThan(e[i - 1]!);
      expect(near(e[e.length - 1]!, 1, 1e-5)).toBe(true);   // the engine's T(H) tolerance, about 1 J/mol per stage
    }
  });
  it("every recorded run holds its laws and each stage its second law", () => {
    for (const m of MACHINES) for (const n of STAGE_COUNTS) {
      const r = recordedRun(m, n)!;
      expect(Object.values(r.laws).every((v) => v === "HOLDS"), `${m} N=${n}`).toBe(true);
      r.stages.forEach((s) => expect(s.second_law).toBe("HOLDS"));
    }
  });
  it("intercooling: minimum work at the geometric mean, symmetric in the ratio", () => {
    const rows = intercoolingRows();
    expect(rows.map((r) => r.interstage_bar)).toEqual([2, 3, 4, 5, 6, 8]);
    expect(intercoolingMinimum().interstage_bar).toBe(4);
    const w = (b: number) => rows.find((r) => r.interstage_bar === b)!.W_shaft_kW;
    expect(near(w(2), w(8), 1e-6)).toBe(true);
    expect(w(4)).toBeLessThan(w(3));
    expect(w(4)).toBeLessThan(w(5));
    // 9.907 kW was the work per 1 mol/s (hand value of the first record); the cases carry 100 kg/s since the
    // industrial-scale slice, so the same intensive number times the molar flow 100 kg/s / M of the same run.
    const mol_per_s = 100 / recordedRun("compressorIntercooled", 4)!.molar_mass_kg_per_mol;
    expect(Math.abs(w(4) / mol_per_s - 9.907)).toBeLessThan(1e-3);
  });
  it("the industrial scale changed no efficiency: N = 4 overall efficiencies 0.8063 and 0.8830 to the fourth digit", () => {
    const c = recordedRun("compressor", 4)!, t = recordedRun("turbine", 4)!;
    expect(c.chain.W_shaft_kW).toBeGreaterThan(4e4);   // MW scale: 100 kg/s of air
    expect(Number((c.whole.W_shaft_kW / c.chain.W_shaft_kW).toFixed(4))).toBe(0.8063);
    expect(Number((Math.abs(t.chain.W_shaft_kW) / Math.abs(t.whole.W_shaft_kW)).toFixed(4))).toBe(0.883);
  });
  it("the station rows in kJ/kg run from the feed, whose enthalpy is the datum's", () => {
    const r = recordedRun("compressor", 4)!;
    expect(r.stations.length).toBe(5);
    expect(r.stations[0]!.stream).toBe("feed");
    for (let i = 1; i < r.stations.length; i++) expect(r.stations[i]!.s_kJ_per_kgK).toBeGreaterThan(r.stations[i - 1]!.s_kJ_per_kgK);
  });
});
