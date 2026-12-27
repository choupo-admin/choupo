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
  The LIVE plant room (C702 S3 + S4; one run since C709).

  What is proved here and where the proof comes from.  The page runs the engine
  in the browser; the WASM published before C709 does not know the recipe key
  `diafiltrateRatio`, so the run is proved on the NATIVE engine: the fixtures in
  tests/fixtures/ufPlant/ are `trajectory.csv` and the KPIs of choupoBatch run on
  the case files that ufPlantLive.ts writes, at the inputs of the case as shipped,
  at C_D = 60 g/L, and at 60 g/L with a polymer sieving of 0.01.  The tests read
  them through the code the page uses, compare with the case's own golden, and
  hold what C709 is for: ONE vessel, so nothing steps at the switch.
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
import { ENGINE_PLANT, type EnginePlantRun } from "../src/ui/methods/experiments/ufPlantEngine.js";
import {
  PLANT_CASE, RECORDED_INPUTS, assemblePlant, declaredArea, endTime_s, fallbackSentence, maxSievePEG, plantFiles, readRows,
  saltCrossing, switchTime_s, threeInstants, type LiveInputs,
} from "../src/ui/methods/experiments/ufPlantLive.js";
import { declaredCg, declaredK, RUN } from "../src/ui/methods/experiments/ufBenchModel.js";
import { PROTOCOL, plantDiavolumes, timesAtArea } from "../src/ui/methods/experiments/ufPlantModel.js";

const src = (rel: string): string => readFileSync(join(__dirname, "../src/ui/methods/experiments", rel), "utf8");
const CASE_DIR = join(__dirname, "../../tutorials/batch/membrane", PLANT_CASE);
const fixture = (n: string): { tr: TrajectoryData; k: { [key: string]: number } } => {
  const L = readFileSync(join(__dirname, "fixtures/ufPlant", `${n}.csv`), "utf8").trim().split("\n");
  const h = L[0]!.split(",");
  const vars: { [k: string]: number[] } = {};
  h.slice(1).forEach((k) => { vars[k] = []; });
  const t: number[] = [];
  for (const l of L.slice(1)) { const c = l.split(",").map(Number); t.push(c[0]!); h.slice(1).forEach((k, j) => vars[k]!.push(c[j + 1]!)); }
  return { tr: { t, vars }, k: JSON.parse(readFileSync(join(__dirname, "fixtures/ufPlant", `${n}.kpis.json`), "utf8")) as { [key: string]: number } };
};
/** The case's golden: the retentate's KPIs as recorded in `expected`. */
const GOLDEN = Object.fromEntries(readFileSync(join(CASE_DIR, "expected"), "utf8").split("\n").map((l) => l.trim().split(/\s+/))
  .filter((f) => f[0] === "kpi" && f[1] === "retentate").map((f) => [f[2]!, Number(f[3])])) as { [key: string]: number };
const near = (a: number, b: number, rel: number): void => expect(Math.abs(a - b) / Math.abs(b)).toBeLessThan(rel);
const assembled = (n: string, i: LiveInputs): EnginePlantRun => {
  const f = fixture(n), out = assemblePlant(f.tr, f.k, i, "native");
  if ("error" in out) throw new Error(out.error);
  return out.run;
};

const inputs = (CD: number): LiveInputs => ({ CD_gL: CD, csf_ppm: 20, Rs: 0.01, sievePEG: 0, area_m2: declaredArea(CD, 20, 8) });
const SIEVE: LiveInputs = { ...inputs(60), sievePEG: 0.01 };

describe("the dictionary the page writes", () => {
  it("at the inputs of the case it writes the case: the area, the switch at 18487 s and the end at 28850 s come out of the page's arithmetic", () => {
    expect(RECORDED_INPUTS.area_m2).toBe(5.072);
    expect(declaredArea(declaredCg() / Math.E, 20, 8)).toBe(5.072);
    const f = plantFiles(RECORDED_INPUTS).rawFiles as { [k: string]: string };
    const shipped = (rel: string): string => readFileSync(join(CASE_DIR, rel), "utf8");
    expect(f["system/controlDict"]).toBe(shipped("system/controlDict"));
    expect(f["system/flowsheetDict"]).toBe(shipped("system/flowsheetDict").replace("PEG20000 0.0;", "PEG20000 0;"));
  });
  it("other inputs change the area, the sieving, the time of the recipe line and the end time, and nothing else", () => {
    const i = { ...inputs(60), Rs: 0.2, sievePEG: 0.01 };
    const f = plantFiles(i).rawFiles as { [k: string]: string };
    const d = f["system/flowsheetDict"]!, base = plantFiles(RECORDED_INPUTS).rawFiles as { [k: string]: string };
    expect(d).toMatch(/area\s+5\.035;/);
    expect(d).toMatch(/sieving\s+\{ PEG20000 0\.01; NaCl 0\.8; \}/);
    expect(d).toMatch(new RegExp(`\\{ time ${switchTime_s(i)}; action setParameter; unit retentate; key diafiltrateRatio; value 1; \\}`));
    expect(f["system/controlDict"]).toMatch(new RegExp(`endTime\\s+${endTime_s(i)};`));
    const moved = d.split("\n").filter((l, j) => l !== base["system/flowsheetDict"]!.split("\n")[j]);
    expect(moved.length).toBe(3);
    expect(f["0/internalStates/retentate"]).toBe(base["0/internalStates/retentate"]);
  });
});

describe("the run at the shipped inputs is the golden's", () => {
  const run = assembled("shipped", RECORDED_INPUTS);
  it("every number the page shows of the recorded run is a KPI of the case's golden, or a unit of one", () => {
    const g = GOLDEN, e = ENGINE_PLANT, { start, at, end } = threeInstants(e);
    const pairs: [number, number][] = [
      [e.t_conc_s, g["arc1_tEnd_s"]!], [e.t_DF_s, g["arc2_tEnd_s"]! - g["arc2_tStart_s"]!], [e.V_r_L, g["arc1_V_final_m3"]! * 1e3],
      [e.VCF, g["concentrationFactor"]!], [e.diavolumes, g["arc2_diavolumes"]!], [e.V_DF_L, g["arc2_V_permeated_m3"]! * 1e3],
      [e.m_DF_kg, g["arc2_m_diafiltrate_kg"]!], [e.R_obs_NaCl, g["R_final_NaCl"]!], [e.recovery_PEG, g["recovery_PEG20000"]!],
      [e.recovery_NaCl, g["recovery_NaCl"]!], [e.washoutActual, g["arc2_recovery_NaCl"]!], [e.washoutIdeal, g["arc2_washoutIdeal_NaCl"]!],
      [start.V_L, g["V_initial_m3"]! * 1e3], [start.C_gL, g["c_bInitial_PEG20000"]! * e.MW.PEG20000],
      [at.V_L, g["arc2_V_initial_m3"]! * 1e3], [at.V_perm_L, g["arc1_V_permeated_m3"]! * 1e3], [at.J_LMH, g["arc2_J_w_mean_LMH"]!],
      [at.C_gL, (g["n_PEG20000_final"]! * e.MW.PEG20000) / g["arc1_V_final_m3"]!],
      [end.V_L, g["V_final_m3"]! * 1e3], [end.V_perm_L, g["V_permeated_m3"]! * 1e3], [end.J_LMH, g["J_w_final_LMH"]!],
      [end.cs_ppm, (g["n_NaCl_final"]! * e.MW.NaCl * 1e6) / (g["rho_final_kgm3"]! * g["V_final_m3"]!)],
      [at.cs_ppm, (start.V_L * 1e-3 * g["c_bInitial_NaCl"]! * g["arc1_recovery_NaCl"]! * e.MW.NaCl * 1e6)
        / (g["rho_initial_kgm3"]! * g["V_initial_m3"]! - g["arc1_m_permeated_kg"]!)],
    ];
    for (const [shown, golden] of pairs) near(shown, golden, 1e-6);
  });
  it("the live reader gives the recorded numbers from the run's own files", () => {
    for (const q of ["t_conc_s", "t_DF_s", "V_r_L", "VCF", "diavolumes", "V_DF_L", "R_obs_NaCl", "recovery_PEG", "washoutActual", "washoutIdeal"] as const)
      near(run[q], ENGINE_PLANT[q], 1e-6);
    const a = threeInstants(run), b = threeInstants(ENGINE_PLANT);
    for (const w of ["start", "at", "end"] as const) for (const q of ["V_L", "C_gL", "J_LMH", "cs_ppm"] as const) near(a[w][q], b[w][q], 1e-6);
  });
  it("the arithmetic turned the water on within a second of C_D: 110.34 g/L reached, 110.36 asked", () => {
    const { at } = threeInstants(run);
    expect(at.C_gL).toBeLessThan(RECORDED_INPUTS.CD_gL);
    near(at.C_gL, RECORDED_INPUTS.CD_gL, 3e-4);
  });
});

describe("one vessel: nothing steps at the switch", () => {
  for (const [n, i] of [["shipped", RECORDED_INPUTS], ["cd60", inputs(60)], ["sieve", SIEVE]] as const)
    it(`${n}: the volume, the polymer, the salt and the permeate go on from where they were`, () => {
      const run = assembled(n, i), conc = run.points.filter((p) => p.stage === "conc"), wash = run.points.filter((p) => p.stage === "DF");
      const a = conc[conc.length - 1]!, b = wash[0]!;
      for (const q of ["t_h", "V_L", "C_gL", "J_LMH", "cs_ppm", "V_perm_L"] as const) expect(b[q]).toBe(a[q]);
      //  The state of the switch lies on the engine's own curve: the last row before it, moved by its flux, arrives there.
      const p = conc[conc.length - 2]!, J = (p.J_LMH + a.J_LMH) / 2;
      near(p.V_L - i.area_m2 * J * (a.t_h - p.t_h), a.V_L, 1e-4);
      //  and the level is held from there on
      for (const w of wash) near(w.V_L, a.V_L, 1e-6);
      if (i.sievePEG === 0) {
        near(a.J_LMH, declaredK() * Math.log(declaredCg() / a.C_gL), 1e-6);            // the gel law at the volume of the switch
        for (const w of wash) near(w.C_gL, a.C_gL, 1e-6);
      }
    });
});

describe("the run at a second C_D (60 g/L)", () => {
  const i = inputs(60), run = assembled("cd60", i), { start, at, end } = threeInstants(run);
  it("reaches C_D within 0.02 %, never above it, and the salt target where the salt crosses it", () => {
    near(at.C_gL, 60, 2e-4);
    expect(at.C_gL).toBeLessThanOrEqual(60);
    near(end.cs_ppm, 20, 1e-9);
    near(run.recovery_PEG, 1, 1e-6);
  });
  it("the hand check (quadrature) agrees with the engine: concentration 0.1 %, wash 1.5 %, total at the 8 h budget 1 %", () => {
    const hand = timesAtArea({ ...PROTOCOL, V0_L: start.V_L, C0_gL: start.C_gL, cs0_ppm: start.cs_ppm, csf_ppm: 20, Rs: run.R_obs_NaCl, extraN: 0 }, 60, i.area_m2, RUN);
    near(run.t_conc_s / 3600, hand.t_conc_h, 1e-3);
    near(run.t_DF_s / 3600, hand.t_DF_h, 1.5e-2);
    near((run.t_conc_s + run.t_DF_s) / 3600, 8, 1e-2);
  });
  it("the wash water of the constant-volume stage is N volumes of the vessel, N from the observed rejection", () => {
    near(run.V_DF_L, run.diavolumes * run.V_r_L, 1e-6);
    near(run.diavolumes, plantDiavolumes({ ...PROTOCOL, cs0_ppm: at.cs_ppm, csf_ppm: 20, Rs: run.R_obs_NaCl, extraN: 0 }), 2e-3);
    near(run.VCF, start.V_L / run.V_r_L, 1e-12);
  });
  it("the run is stage-ordered in time, and so is the recorded one", () => {
    for (const r of [run, ENGINE_PLANT]) {
      expect(r.points[0]!.stage).toBe("conc");
      expect(r.points[r.points.length - 1]!.stage).toBe("DF");
      for (let j = 1; j < r.points.length; j++) expect(r.points[j]!.t_h).toBeGreaterThanOrEqual(r.points[j - 1]!.t_h);
      expect(r.points.filter((p, j) => j > 0 && p.stage === "conc" && r.points[j - 1]!.stage === "DF")).toEqual([]);
    }
  });
});

describe("a polymer sieving above zero", () => {
  it("the switch still lands on C_D within 0.1 %, because the arithmetic lets S c_g through", () => {
    near(threeInstants(assembled("sieve", SIEVE)).at.C_gL, 60, 1e-3);
  });
  it("the polymer lost is S c_g times the permeate, the hand law of the table", () => {
    const run = assembled("sieve", SIEVE), { start } = threeInstants(run), all = fixture("sieve").k;
    near((SIEVE.sievePEG * declaredCg() * all["V_permeated_m3"]! * 1e3) / (start.C_gL * start.V_L), 1 - all["recovery_PEG20000"]!, 1e-4);
    near((SIEVE.sievePEG * declaredCg() * threeInstants(run).end.V_perm_L) / (start.C_gL * start.V_L), 1 - run.recovery_PEG, 1e-3);
  });
  it("at C_0/c_g the vessel no longer concentrates: refused with the reason, not run", () => {
    near(maxSievePEG(), 5 / 300, 1e-3);
    expect(switchTime_s({ ...SIEVE, sievePEG: 0.02 })).toBeNull();
    expect(() => plantFiles({ ...SIEVE, sievePEG: 0.02 })).toThrow(/6 g\/L, more than the 5 g\/L of the charge/);
  });
});

describe("what the page does when the engine does not answer", () => {
  it("a salt target below the end of the run is refused by name", () => {
    const f = fixture("cd60");
    expect(assemblePlant(f.tr, f.k, { ...inputs(60), csf_ppm: 0.001 })).toHaveProperty("error");
    expect(saltCrossing(readRows(f.tr), 0.001)).toBeNull();
  });
  it("a run whose recipe turned nothing on is not read as a wash", () => {
    const f = fixture("cd60"), one = Object.fromEntries(Object.entries(f.k).filter(([q]) => !q.startsWith("arc")));
    expect(assemblePlant(f.tr, one, inputs(60))).toEqual({ error: expect.stringContaining("did not turn the wash water on") });
  });
  it("an engine older than the case gives one sentence and the recorded run, whatever the reader set", () => {
    const said = fallbackSentence("choupoBatch did not finish: ERROR: BatchUnitOperation 'retentate' (type batchDiafilter): does not accept runtime parameter 'diafiltrateRatio'");
    expect(said).toContain("older than the case");
    expect(said).toContain("the recorded run is shown and it does not follow the controls");
    expect(fallbackSentence("The real solver could not be loaded (build the WASM).")).toContain("the recorded run is shown and it does not follow the controls");
    const hook = src("ufPlantLive.ts");
    expect(hook).toMatch(/if \(r\.err\) return \{ run: ENGINE_PLANT, inputs: RECORDED_INPUTS, state: "recordedOnly"/);
  });
});

describe("no physical number of the plant room comes from ufPlantModel.ts except the marked hand check and the declared arithmetic", () => {
  const imports = (file: string): string[] => {
    const m = /import\s*\{([^}]*)\}\s*from\s*"\.\/ufPlantModel\.js"/.exec(src(file));
    return m![1]!.split(",").map((s) => s.replace(/\btype\b/g, "").trim()).filter(Boolean);
  };
  const HAND = ["plantProfile", "timesAtArea", "totalTimeAtArea", "saltAfter", "polymerLoss", "meanFluxConcentrationTime", "sensitivityToRs", "meanSaltRejection", "plantPlan", "carriedOptimum"];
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
  it("the case the page runs is the one it shows recorded", () => {
    expect(PLANT_CASE).toBe(ENGINE_PLANT.case);
  });
});

describe("the mounted page", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" }, createElement(UfBenchTool))));
  it("opens on the recorded run, says so, and puts the start, the switch and the end side by side", () => {
    expect(html).toContain('data-plant-status="recorded"');
    expect(html).toContain("recorded run shown");
    expect(html).toContain("data-plant-instants");
    expect(html).toContain("switch: water on");
    expect(html).not.toContain("density step");
    expect(html).not.toContain("diafilter04");
  });
  it("marks every quadrature column as a hand check", () => {
    expect(html).toContain("hand check (quadrature, same inputs)");
  });
});
