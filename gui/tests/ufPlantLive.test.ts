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
  The LIVE plant room (C702 S3 + S4): the two engine cases chained.

  What is proved here and where the proof comes from.  The page runs the engine
  in the browser, and the WASM of this environment does not carry the two cases,
  so the chain is proved on the NATIVE engine: the fixtures in
  tests/fixtures/ufPlant/ are `trajectory.csv` of choupoBatch run on the case
  files that ufPlantLive.ts writes (stage 1 at C_D, then stage 2 started from the
  interpolated state of stage 1 at C_D), for C_D = 60 g/L (the second C*) and
  110.3 g/L (the shipped one).  The tests read them through the same code the page
  uses (readRows, crossing, assemblePlant) and compare with the hand check.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { UfBenchTool } from "../src/ui/methods/UfBenchTool.js";
import type { TrajectoryData } from "../src/adapters/SolverAdapter.js";
import { ENGINE_PLANT } from "../src/ui/methods/experiments/ufPlantEngine.js";
import {
  RECORDED_INPUTS, STAGE1_CASE, STAGE2_CASE, assemblePlant, crossing, declaredArea, densityStep, horizon1_s, horizon2_s,
  readRows, stage1Files, stage2Files, type LiveInputs,
} from "../src/ui/methods/experiments/ufPlantLive.js";
import { declaredCg, RUN } from "../src/ui/methods/experiments/ufBenchModel.js";
import { PROTOCOL, plantDiavolumes, timesAtArea } from "../src/ui/methods/experiments/ufPlantModel.js";

const src = (rel: string): string => readFileSync(join(__dirname, "../src/ui/methods/experiments", rel), "utf8");
const fixture = (n: string): TrajectoryData => {
  const L = readFileSync(join(__dirname, "fixtures/ufPlant", n), "utf8").trim().split("\n");
  const h = L[0]!.split(",");
  const vars: { [k: string]: number[] } = {};
  h.slice(1).forEach((k) => { vars[k] = []; });
  const t: number[] = [];
  for (const l of L.slice(1)) { const c = l.split(",").map(Number); t.push(c[0]!); h.slice(1).forEach((k, j) => vars[k]!.push(c[j + 1]!)); }
  return { t, vars };
};
const near = (a: number, b: number, rel: number): void => expect(Math.abs(a - b) / Math.abs(b)).toBeLessThan(rel);

const inputs = (CD: number): LiveInputs => ({ CD_gL: CD, csf_ppm: 20, Rs: 0.01, sievePEG: 0, area_m2: declaredArea(CD, 20, 8) });

describe("the dictionaries the page writes", () => {
  it("the shipped inputs reproduce the area of the cases (5.072 m2) by the declared sizing", () => {
    expect(RECORDED_INPUTS.area_m2).toBe(5.072);
    expect(declaredArea(declaredCg() / Math.E, 20, 8)).toBe(5.072);
  });
  it("stage 1 carries the reader's area, sieving and end time; the rest of the case is untouched", () => {
    const i = { ...inputs(60), Rs: 0.2, sievePEG: 0.05 };
    const f = stage1Files(i).rawFiles as { [k: string]: string };
    expect(f["system/flowsheetDict"]).toMatch(/area\s+5\.035;/);
    expect(f["system/flowsheetDict"]).toMatch(/sieving\s+\{ PEG20000 0\.05; NaCl 0\.8; \}/);
    expect(f["system/controlDict"]).toMatch(new RegExp(`endTime\\s+${horizon1_s(i)};`));
    expect(f["system/flowsheetDict"]).toContain("mode         concentration;");
  });
  it("stage 2 starts from the engine's state: V, moles and fractions are copies of the row, mass fractions refused nowhere", () => {
    const rows = readRows(fixture("r60_stage1.csv"));
    const c = crossing(rows, "C_gL", 60)!;
    const f = stage2Files(inputs(60), c.at.state, 9000).rawFiles as { [k: string]: string };
    const st = f["0/internalStates/retentate"]!;
    const total = c.at.state.n_water + c.at.state.n_NaCl + c.at.state.n_PEG20000;
    near(Number(/totalMoles\s+([-+0-9.eE]+)/.exec(st)![1]), total, 1e-12);
    near(Number(/V\s+([-+0-9.eE]+);/.exec(st)![1]), c.at.state.V_m3, 1e-12);
    near(Number(/PEG20000\s+([-+0-9.eE]+);/.exec(st)![1]), c.at.state.n_PEG20000 / total, 1e-12);
    expect(f["system/flowsheetDict"]).toContain("mode         constantVolume;");
  });
});

describe("the chain on the native engine, second C* (60 g/L)", () => {
  const i = inputs(60);
  const r1 = readRows(fixture("r60_stage1.csv")), r2 = readRows(fixture("r60_stage2.csv"));
  const out = assemblePlant(r1, r2, i, "native");
  it("both stages cross their targets within the end times the declared arithmetic gave", () => {
    expect("run" in out).toBe(true);
    expect(r1[r1.length - 1]!.t_s).toBeGreaterThanOrEqual(horizon1_s(i) - 1.5);
  });
  const run = (out as { run: typeof ENGINE_PLANT }).run;
  it("C ends at C_D, the salt at the target, the polymer is held (sieving 0)", () => {
    near(run.points.filter((p) => p.stage === "conc").slice(-1)[0]!.C_gL, 60, 1e-9);
    near(run.points[run.points.length - 1]!.cs_ppm, 20, 1e-9);
    near(run.recovery_PEG, 1, 1e-6);
  });
  it("the wash starts from the engine's state of stage 1 (amounts of the first row of stage 2 are the hand-over)", () => {
    const c = crossing(r1, "C_gL", 60)!;
    near(r2[0]!.state.n_PEG20000, c.at.state.n_PEG20000, 1e-6);
    near(r2[0]!.state.n_NaCl, c.at.state.n_NaCl, 1e-6);
  });
  it("the hand check (quadrature) agrees with the engine: concentration 0.2 %, wash 1.5 %, total at the 8 h budget 1 %", () => {
    const p0 = run.points[0]!;
    const hand = timesAtArea({ ...PROTOCOL, V0_L: p0.V_L, C0_gL: p0.C_gL, cs0_ppm: p0.cs_ppm, csf_ppm: 20, Rs: run.R_obs_NaCl, extraN: 0 }, 60, i.area_m2, RUN);
    near(run.t_conc_s / 3600, hand.t_conc_h, 2e-3);
    near(run.t_DF_s / 3600, hand.t_DF_h, 1.5e-2);
    near((run.t_conc_s + run.t_DF_s) / 3600, 8, 1e-2);
  });
  it("N and the polymer lost are the engine's: N from the observed rejection, VCF the volume ratio", () => {
    near(run.diavolumes, plantDiavolumes({ ...PROTOCOL, csf_ppm: 20, Rs: run.R_obs_NaCl, extraN: 0 }), 5e-3);
    near(run.VCF, run.points[0]!.V_L / run.V_r_L, 1e-12);
  });
  it("the density step (C708) is shown: the volume falls at the hand-over, the concentration rises", () => {
    const s = densityStep(run)!;
    expect(s.dV_rel).toBeGreaterThan(0.004);
    expect(s.dV_rel).toBeLessThan(0.03);
    expect(s.C_start2_gL).toBeGreaterThan(s.C_end1_gL);
  });
  it("the mass balance of the chain: moles of polymer are conserved across the hand-over", () => {
    const a = r1[0]!.state.n_PEG20000, b = r2[r2.length - 1]!.state.n_PEG20000;
    near(b, a, 1e-6);
  });
});

describe("the chain at the shipped C_D agrees with the recorded run of the shipped cases", () => {
  const i = { ...inputs(110.3) };
  const r1 = readRows(fixture("r110_stage1.csv")), r2 = readRows(fixture("r110_stage2.csv"));
  const run = (assemblePlant(r1, r2, i) as { run: typeof ENGINE_PLANT }).run;
  it("stage times within 0.1 % and 0.5 % of the recorded ones (C_D 110.3 against c_g/e 110.36)", () => {
    near(run.t_conc_s, ENGINE_PLANT.t_conc_s, 1e-3);
    near(run.t_DF_s, ENGINE_PLANT.t_DF_s, 5e-3);
    near(run.diavolumes, ENGINE_PLANT.diavolumes, 5e-3);
  });
  it("the recorded run is stage-ordered and the live one too", () => {
    for (const r of [run, ENGINE_PLANT]) {
      expect(r.points[0]!.stage).toBe("conc");
      expect(r.points[r.points.length - 1]!.stage).toBe("DF");
      for (let k = 1; k < r.points.length; k++) expect(r.points[k]!.t_h).toBeGreaterThanOrEqual(r.points[k - 1]!.t_h);
    }
  });
  it("the wash horizon covers the engine's crossing", () => {
    const c = crossing(r1, "C_gL", 110.3)!;
    expect(horizon2_s(i, c.at)).toBeGreaterThan(r2.filter((r) => r.cs_ppm >= 20).slice(-1)[0]!.t_s);
  });
});

describe("a target the engine does not reach is refused by name, never answered", () => {
  it("C_D above the stage's end, and a salt target below the wash's end", () => {
    const r1 = readRows(fixture("r60_stage1.csv")), r2 = readRows(fixture("r60_stage2.csv"));
    expect(assemblePlant(r1, r2, inputs(250))).toHaveProperty("error");
    expect(assemblePlant(r1, r2, { ...inputs(60), csf_ppm: 0.001 })).toHaveProperty("error");
  });
});

describe("no physical number of the plant room comes from ufPlantModel.ts except the marked hand check and the declared arithmetic", () => {
  const imports = (file: string): string[] => {
    const m = /import\s*\{([^}]*)\}\s*from\s*"\.\/ufPlantModel\.js"/.exec(src(file));
    return m![1]!.split(",").map((s) => s.replace(/\btype\b/g, "").trim()).filter(Boolean);
  };
  const HAND = ["plantProfile", "timesAtArea", "totalTimeAtArea", "saltAfter", "polymerLoss", "meanFluxConcentrationTime", "sensitivityToRs", "meanSaltRejection", "plantPlan"];
  const DECLARED = ["PROTOCOL", "WHAT_IF_RS", "BLANK_COST", "chooseCD", "costSheet", "defaultInputs", "plantDiavolumes", "CdReading", "CostInputs", "CostPart", "PlantInputs"];
  it("the page imports only hand-check functions and declared arithmetic", () => {
    for (const n of imports("UfPlant.tsx")) expect([...HAND, ...DECLARED]).toContain(n);
  });
  it("the live module imports only declared arithmetic and the hand law of the ideal washout", () => {
    expect(imports("ufPlantLive.ts").sort()).toEqual(["PROTOCOL", "plantDiavolumes", "plantPlan", "saltAfter"]);
  });
  it("in the engine table the ENGINE column never calls a hand-check function or a hand-check value", () => {
    const s = src("UfPlant.tsx");
    const body = s.slice(s.indexOf("const rows3"), s.indexOf("];", s.indexOf("const rows3")));
    const rows = body.split("\n").filter((l) => /^\s+\["/.test(l));
    expect(rows.length).toBeGreaterThan(10);
    for (const l of rows) {
      // split the tuple at its top-level commas: [label, engine, hand]
      const inner = l.trim().replace(/^\[/, "").replace(/\],?$/, "");
      const parts: string[] = []; let depth = 0, cur = "", q = "";
      for (const ch of inner) {
        if (q) { cur += ch; if (ch === q) q = ""; continue; }
        if (ch === '"' || ch === "`") { q = ch; cur += ch; continue; }
        if ("([{".includes(ch)) depth++;
        if (")]}".includes(ch)) depth--;
        if (ch === "," && depth === 0) { parts.push(cur); cur = ""; continue; }
        cur += ch;
      }
      parts.push(cur);
      expect(parts.length).toBe(3);
      expect(/\b(h\.|handN|handVr|design\.|polymerLoss|saltAfter|timesAtArea|plantPlan)/.test(parts[1]!)).toBe(false);
    }
  });
  it("the plots draw the engine solid and every hand-check series is labelled so", () => {
    const s = src("UfPlant.tsx");
    for (const m of s.matchAll(/key: "(V|C|J|SH|T)",\s*label: ("[^"]*"|`[^`]*`),/g)) expect(m[2]).toMatch(/hand check/);
  });
  it("the cases the page runs are the two shipped ones", () => {
    expect([STAGE1_CASE, STAGE2_CASE]).toEqual(ENGINE_PLANT.cases);
  });
});

describe("the mounted page", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(UfBenchTool))));
  it("opens on the recorded run, says so, and names the density step of the two cases", () => {
    expect(html).toContain('data-plant-status="recorded"');
    expect(html).toContain("recorded run shown");
    expect(html).toContain("data-density-step");
    expect(html).toContain("C708");
  });
  it("marks every quadrature column as a hand check", () => {
    expect(html).toContain("hand check (quadrature, same inputs)");
  });
});
