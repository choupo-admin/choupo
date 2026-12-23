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
  particleSizeMilling.test -- the chapter `particle-size-milling` (BACKLOG
  C1033, part 3): the stored runs against the goldens of the cases, the page's
  arithmetic against the engine, and what the reader sees.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { MantineProvider } from "@mantine/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { methodCase } from "../src/case/methodRun.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { ParticleSizeMillingTool } from "../src/ui/methods/ParticleSizeMillingTool.js";
import { decades } from "../src/ui/methods/particleSizeMillingFigures.js";
import { MILLING_PROBLEMS, MILLING_QUIZ, MILLING_STEPS } from "../src/ui/methods/particleSizeMillingLesson.js";
import * as F from "../src/ui/methods/particleSizeMillingFacts.js";

const golden = (c: string, unit: string, key: string): number => {
  const text = readFileSync(`../tutorials/steady/solids/${c}/expected`, "utf8");
  return Number(new RegExp(`^kpi\\s+${unit}\\s+${key}\\s+(\\S+)`, "m").exec(text)![1]);
};
const near = (a: number, b: number, tol = 1e-4): void => { expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(tol); };

describe("the stored runs are the goldens", () => {
  it("sizes of the blend, results of the mills and screens", () => {
    for (const q of ["d10", "d50", "d80", "d90", "d32"] as const) near(F.POWDERS.blend[`${q}_um`], golden(F.PSD_CASE, "blender", `psd_${q}_um`));
    near(F.MILL.kpis.topClassRemaining, golden(F.MILL_CASE, "mill", "topClassRemaining"));
    near(F.BOND.millPlugFlow.kpis.bond_ratio, golden(F.ENERGY_CASE, "millPlugFlow", "bond_ratio"));
    near(F.BOND.millMixed.kpis.product_d80_um, golden(F.ENERGY_CASE, "millMixed", "product_d80_um"));
    near(F.DECLARED.kpis.d50_um, golden(F.DECLARED_SCREEN_CASE, "screen", "d50_um"));
    near(F.SCREEN.kpis.screeningEfficiency, golden(F.SCREEN_CASE, "screen", "screeningEfficiency"));
  });
  it("the streams of the circuit carry the goldens of its classifier", () => {
    near(F.CIRCUIT.streams.product.d80_um, golden(F.CIRCUIT_CASE, "classifier", "fine_d80_um"));
    near(F.CIRCUIT.streams.recycle.d80_um, golden(F.CIRCUIT_CASE, "classifier", "coarse_d80_um"));
    near(F.CIRCUIT.streams.product.Sv_m2_m3, golden(F.CIRCUIT_CASE, "classifier", "fine_Sv_m2_m3"));
    near(F.circuitPower(), golden(F.CIRCUIT_CASE, "millFirstHalf", "W_shaft_kW") * 2);
  });
});

describe("the page's arithmetic against the engine", () => {
  it("areas add: the surface and the mean surface size of the blend", () => {
    near(F.blendSurface(), F.POWDERS.blend.Sv_m2_m3, 1e-6);
    near(F.blendMeanFromSurface(), F.POWDERS.blend.d32_um, 1e-6);
    expect(F.blendMeanArithmetic()).toBeGreaterThan(F.POWDERS.blend.d32_um * 1.05);
  });
  it("the feed class decays by the two laws of the page at every stored energy", () => {
    near(F.leftPlug(F.MILL.columns.extent[F.TOP]!), F.MILL.kpis.topClassRemaining, 1e-6);
    const perKWh = F.BOND.millPlugFlow.columns.extent[F.TOP]! / F.BOND.millPlugFlow.kpis.specificEnergy_kWh_t;
    for (const r of F.SWEEP) {
      near(F.leftPlug(perKWh * r.E_kWh_t), r.plug.topClassRemaining, 1e-5);
      near(F.leftMixed(perKWh * r.E_kWh_t), r.mixed.topClassRemaining, 1e-5);
    }
  });
  it("the shares of the fragments add up to one and shrink with the size", () => {
    expect(F.SHARES.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    for (let k = 2; k < F.SHARES.length; k++) expect(F.SHARES[k]!).toBeGreaterThan(F.SHARES[k - 1]!);
  });
  it("the circulating load from sieves equals the one from flows", () => {
    near(F.loadFromSieves().load, F.circulatingLoad(), 1e-6);
    expect(F.passes()).toBeCloseTo(1 + F.circulatingLoad(), 6);
  });
  it("mass closes around the classifier and through the open pass", () => {
    const s = F.CIRCUIT.streams;
    near(s.recycle.kg_s + s.product.kg_s, s.millDischarge.kg_s, 1e-7);
    near(F.OPEN.sameD80.product.kg_s, s.fresh.kg_s, 1e-7);
    for (const r of [F.OPEN.sameD80.product, F.OPEN.samePower.product, s.product]) expect(r.massFrac.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  });
  it("the open pass has the d80 of the closed circuit, takes more power and makes more fines", () => {
    near(F.OPEN.sameD80.product.d80_um, F.CIRCUIT.streams.product.d80_um, 2e-5);
    expect(F.powerRatio()).toBeGreaterThan(2);
    expect(F.passingAt(F.OPEN.sameD80.product, F.PAN)).toBeGreaterThan(F.passingAt(F.CIRCUIT.streams.product, F.PAN));
    expect(F.OPEN.samePower.product.d80_um).toBeGreaterThan(F.CIRCUIT.streams.product.d80_um);
  });
  it("a cube has the same size on a sieve and by its surface", () => {
    const c = F.blockSizes(1, 1);
    expect(c.surfaceVolume).toBeCloseTo(c.sieve, 12);
    expect(F.longBlock().volume).toBeGreaterThan(F.longBlock().surfaceVolume);
  });
});

describe("the knob", () => {
  it("writes the energy of both mills of the case and nothing else", () => {
    const dict = (e: number): string => JSON.stringify(methodCase(F.ENERGY_CASE, F.energyOverrides(e)));
    expect(dict(4).match(/specificEnergy\s+4 kWh\/t/g)?.length).toBe(2);
    expect(dict(F.ENERGY_KNOB.def).match(/specificEnergy\s+1\.82 kWh\/t/g)?.length).toBe(2);
    expect(F.ENERGY_KNOB.min).toBe(F.SWEEP[0]!.E_kWh_t);
    expect(F.ENERGY_KNOB.max).toBe(F.SWEEP[F.SWEEP.length - 1]!.E_kWh_t);
  });
});

describe("the chapter", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(() => ParticleSizeMillingTool({ run: null }))));
  it("is live, with nine sections, four problems and seven questions whose keys are answers offered", () => {
    expect(METHOD_TOOLS.find((t) => t.id === "particle-size-milling")!.status).toBe("live");
    expect(MILLING_STEPS.length).toBe(9);
    expect(MILLING_PROBLEMS.length).toBe(4);
    expect(MILLING_QUIZ.length).toBe(7);
    for (const q of MILLING_QUIZ) {
      expect(q.correct, q.id).toBeGreaterThanOrEqual(0);
      expect(new Set(q.options).size, q.id).toBe(q.options.length);
    }
  });
  it("draws the five figures and every table, with every number finite", () => {
    for (const f of ["distribution", "mill", "breakage", "partition", "circuit"]) expect(html).toContain(`data-figure="${f}"`);
    for (const t of ["blocks", "powders", "mill", "energy", "screen", "circuit"]) expect(html).toContain(`data-table="${t}"`);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("round ticks on the logarithmic size axis", () => {
    expect(decades(10, 2000).major).toEqual([10, 100, 1000]);
    expect(decades(3, 100).minor.slice(0, 3)).toEqual([3, 4, 5]);
  });
  it("one quantity, one value: the power ratio of the text, the card and the quiz", () => {
    const v = F.g3(F.powerRatio());
    expect(MILLING_STEPS[8]!.body).toContain(`${v} times as much`);
    expect(html).toContain(`${v} times the power`);
    expect(MILLING_QUIZ[6]!.options[MILLING_QUIZ[6]!.correct]).toBe(`${v} times`);
  });
});
