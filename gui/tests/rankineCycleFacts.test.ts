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
  rankineCycleFacts -- the identities of the chapter `rankine-cycle`
  (BACKLOG C675, design docs/design/c675-rankine-chapter.md section 9) on
  FIXTURES recorded from native runs of steady/power/rankine05_condensing_cycle
  and props/steam/steam04_rankine_dome (tests/fixtures/c675_*.json, written
  by the real engine on 2026-12-14, the result block unedited).

  WHAT IS HELD.
    I1  the four duties and works sum to zero, and the engine's plant boundary says the same;
    I2  efficiency <= Carnot (mean) <= Carnot (extreme), on every recorded run;
    I3  with both efficiencies 1 the efficiency equals Carnot (mean);
    I4  every entropy generation of the ledger is non-negative;
    I5  state 1 and the two ends of the plateau lie on the saturation dome; s_4s = s_3;
    I6  the exhaust quality from the vapour fraction equals (h4 - h_f) / (h_g - h_f) with the
        saturation enthalpies of the dome at T4 (two engine routes to one number);
    the occurrence numbers of the five knobs against the case text; the one-number rule.
  NOT HELD: the 2^5 corners of the knob domain through a live binary (R3); the WASM time of one run.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { fixture } from "./rankineFixtures.js";
import { applyScalarOverride } from "../src/case/methodRun.js";
import {
  KNOBS, RANKINE_WITNESS, backWorkRatio, carnotExtreme, carnotMean, cycleBalance, cycleDevices, dome, efficiency,
  entropyAccount, exergyDestroyed, isentropicExhaust, isobar, knobOverrides, meanHeatTemperature, netWork, perKg, plateau,
  qualityFromEnthalpy, quality, parseCsv, specific, states, coolingWater, circulatingMass, condenserTemperature,
} from "../src/ui/methods/rankineCycleFacts.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const RUNS = ["base", "condenser_0p05", "condenser_0p15", "turbine_0p90", "pump_1p00", "reversible", "low_pressure", "high_pressure", "back_pressure"] as const;
const base = fixture("base"), reversible = fixture("reversible"), domeRun = fixture("dome");

describe("I1: the cycle closes", () => {
  it.each(RUNS)("%s: the four terms sum to zero and the plant boundary agrees", (name) => {
    const r = fixture(name), b = cycleBalance(r);
    expect(Math.abs(b.sum!)).toBeLessThan(1e-3);
    expect(Math.abs(b.boundaryResidual!)).toBeLessThan(1e-3);
    expect(b.boundaryHeat! + b.boundaryWork!).toBeCloseTo(0, 3);
    for (const d of Object.values(cycleDevices(r))) expect(Math.abs(d.energyResidual!)).toBeLessThan(1e-3);
  });
});

describe("I2 and I3: the efficiency and the two Carnot numbers", () => {
  it.each(RUNS)("%s: efficiency <= Carnot (mean) <= Carnot (extreme)", (name) => {
    const r = fixture(name);
    expect(efficiency(r)!).toBeGreaterThan(0);
    expect(efficiency(r)!).toBeLessThanOrEqual(carnotMean(r)! + 1e-9);
    expect(carnotMean(r)!).toBeLessThanOrEqual(carnotExtreme(r)! + 1e-9);
  });
  it("with both efficiencies 1 the cycle equals Carnot (mean) to the ledger's digits", () => {
    expect(efficiency(reversible)!).toBeCloseTo(carnotMean(reversible)!, 3);
    expect(efficiency(reversible)!).toBeGreaterThan(efficiency(base)!);
  });
  it("the mean temperature of heat addition lies between the feedwater and the steam temperature", () => {
    const Tm = meanHeatTemperature(base)!;
    expect(Tm).toBeGreaterThan(specific(base, 2).T!);
    expect(Tm).toBeLessThan(specific(base, 3).T!);
  });
});

describe("I4: no entropy is destroyed", () => {
  it.each(RUNS)("%s: every S_gen of the ledger is non-negative", (name) => {
    //  the engine's own verdict: every row HOLDS, and a generation below zero is inside the row's tolerance
    const t = parseCsv(fixture(name).reportFiles!["reports/balances/entropyBalance_byUnit.csv"]!);
    expect(t.rows.length).toBe(5);
    for (const row of t.rows) {
      expect(row["outcome"], row["unit"]).toBe("HOLDS");
      expect(Number(row["S_gen_W_per_K"])).toBeGreaterThanOrEqual(-Number(row["tolerance_W_per_K"]));
    }
    expect(entropyAccount(fixture(name)).plant.S_gen!).toBeGreaterThan(0);
  });
  it("the entropy that leaves with the condenser heat is what enters, plus the generation", () => {
    const a = entropyAccount(base), g = a.generated.reduce((s, x) => s + x.S_gen!, 0);
    expect(a.inWithHeat! + g + a.outWithHeat!).toBeCloseTo(0, 2);
  });
  it("the exergy destroyed is a row per device", () => {
    const e = exergyDestroyed(base);
    expect(e.rows.every((x) => x.destroyed !== null && x.destroyed >= -1e-3)).toBe(true);
    expect(e.T0).toBeCloseTo(298.15, 2);
  });
});

describe("I5: the states lie on the saturation dome; the isentropic exhaust shares s_3", () => {
  const d = dome(domeRun);
  it("the dome runs from the triple point to the critical neighbourhood", () => {
    expect(d.length).toBe(120);
    expect(d[0]!.T).toBeCloseTo(273.16, 2);
    expect(d[d.length - 1]!.T).toBeCloseTo(647.05, 1);
  });
  it("the plateau is the dome at the isobar's saturation temperature, two engine rows", () => {
    const p = plateau(domeRun)!;
    expect(p.s_g).toBeGreaterThan(p.s_f);
    expect(p.T).toBeCloseTo(568.159, 2);
    expect(base.kpis!["boiler"]!["Tsat"]).toBeCloseTo(p.T, 3);
  });
  it("the isobar passes between the liquid and the vapour at the plateau's temperature", () => {
    const ib = isobar(domeRun), p = plateau(domeRun)!;
    const below = ib.filter((x) => x.T < p.T), above = ib.filter((x) => x.T > p.T);
    expect(below[below.length - 1]!.s).toBeLessThan(p.s_f + 1e-6);
    expect(above[0]!.s).toBeGreaterThan(p.s_g - 1e-6);
  });
  it("state 1 is saturated liquid: its entropy is the dome's s_f at its temperature, and the exhaust shares its temperature", () => {
    const s1 = specific(base, 1), s4 = specific(base, 4);
    const hi = d.findIndex((p) => p.T >= s1.T!), lo = hi - 1;
    const f = (s1.T! - d[lo]!.T) / (d[hi]!.T - d[lo]!.T);
    expect(s1.s!).toBeCloseTo(d[lo]!.s_f + f * (d[hi]!.s_f - d[lo]!.s_f), 2);
    expect(s4.T!).toBeCloseTo(s1.T!, 3);
  });
  it("s_4s equals s_3 and 4s lies below the real exhaust in enthalpy", () => {
    const iso = isentropicExhaust(base);
    expect(iso.s).toBe(specific(base, 3).s);
    expect(iso.h!).toBeLessThan(specific(base, 4).h!);
    expect(iso.eta!).toBeCloseTo((specific(base, 3).h! - specific(base, 4).h!) / iso.drop!, 6);
  });
});

describe("I6: the exhaust quality by two routes", () => {
  it("the vapour fraction is (h4 - h_f) / (h_g - h_f) of the dome at T4, to the dome's interpolation", () => {
    const d = dome(domeRun), s4 = specific(base, 4);
    const hi = d.findIndex((p) => p.T >= s4.T!), lo = hi - 1;
    const f = (s4.T! - d[lo]!.T) / (d[hi]!.T - d[lo]!.T);
    const hf = d[lo]!.h_f + f * (d[hi]!.h_f - d[lo]!.h_f), hg = d[lo]!.h_g + f * (d[hi]!.h_g - d[lo]!.h_g);
    expect(qualityFromEnthalpy(s4.h, hf, hg)!).toBeCloseTo(quality(base)!, 2);
  });
});

describe("the one-number rule and the arithmetic", () => {
  it("the efficiency is the net work over the boiler heat, and the same function serves every caller", () => {
    const b = cycleBalance(base);
    expect(efficiency(base)).toBe(netWork(base)! / b.Qboiler!);
    expect(backWorkRatio(base)!).toBeGreaterThan(0);
    expect(backWorkRatio(base)!).toBeLessThan(0.05);
  });
  it("per kg values scale by the circulating flow", () => {
    expect(perKg(circulatingMass(base)!, base)).toBeCloseTo(1, 12);
    expect(specific(base, 3).h!).toBeCloseTo(specific(base, 3).H_kW! / circulatingMass(base)!, 9);
  });
  it("a hotter, higher-pressure boiler beats a cooler, lower-pressure one", () => {
    expect(efficiency(fixture("high_pressure"))!).toBeGreaterThan(efficiency(fixture("low_pressure"))!);
  });
  it("a lower condenser pressure delivers more work per kg and a higher efficiency", () => {
    const lo = fixture("condenser_0p05"), hi = fixture("condenser_0p15");
    expect(efficiency(lo)!).toBeGreaterThan(efficiency(hi)!);
    expect(condenserTemperature(lo)!).toBeLessThan(condenserTemperature(hi)!);
  });
  it("the cooling water is allocated to the condenser duty", () => {
    const c = coolingWater(base);
    expect(c.kg_s!).toBeGreaterThan(0);
    expect(c.perKgSteam!).toBeCloseTo(c.kg_s! / circulatingMass(base)!, 9);
  });
  it("four numbered states with an entropy each", () => {
    const st = states(base);
    expect(st.map((s) => s.n)).toEqual([1, 2, 3, 4]);
    expect(st.every((s) => s.s !== null && s.h !== null)).toBe(true);
  });
});

describe("the five knobs address the right lines of the shipped case", () => {
  const raw = readFileSync(join(REPO, "tutorials", RANKINE_WITNESS, "system", "flowsheetDict"), "utf-8");
  it.each(KNOBS.map((k) => [k.id, k] as const))("%s: occurrence %#", (_id, k) => {
    const out = applyScalarOverride(raw, { file: "system/flowsheetDict", key: k.key, occurrence: k.occurrence, unit: k.unit, value: 4242 });
    const changed = out.split("\n").filter((l, i) => l !== raw.split("\n")[i]);
    expect(changed.length).toBe(1);
    expect(changed[0]).toContain("4242");
    // the declared value of the knob is the one the case carries
    const was = raw.split("\n").filter((l, i) => l !== out.split("\n")[i])[0]!;
    expect(Number(/\s([-+]?\d[0-9.eE+-]*)/.exec(was)![1])).toBe(k.declared);
  });
  it("the unit order of the case is the one the occurrence numbers assume", () => {
    const names = [...raw.matchAll(/^\s*name\s+(\w+);/gm)].map((m) => m[1]);
    expect(names).toEqual(["feedPump", "boiler", "steamTurbine", "condenser"]);
  });
  it("knobOverrides writes only the knobs given", () => {
    expect(knobOverrides({}).length).toBe(0);
    expect(knobOverrides({ turbineEta: 1, pumpEta: 1 }).map((o) => o.occurrence).sort()).toEqual([1, 2]);
  });
});
