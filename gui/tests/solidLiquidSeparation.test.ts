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
  solidLiquidSeparation.test -- the chapter `solid-liquid-separation` (BACKLOG
  C1033, part 4): the stored runs against the goldens of the cases, the page's
  arithmetic against the engine, and what the reader sees.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { MantineProvider } from "@mantine/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { methodCase } from "../src/case/methodRun.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { SolidLiquidSeparationTool } from "../src/ui/methods/SolidLiquidSeparationTool.js";
import { SEPARATION_PROBLEMS, SEPARATION_STEPS } from "../src/ui/methods/solidLiquidSeparationLesson.js";
import { SEPARATION_QUIZ } from "../src/ui/methods/solidLiquidSeparationQuiz.js";
import * as F from "../src/ui/methods/solidLiquidSeparationFacts.js";

const golden = (c: string, unit: string, key: string): number => {
  const text = readFileSync(`../tutorials/steady/solids/${c}/expected`, "utf8");
  return Number(new RegExp(`^kpi\\s+${unit}\\s+${key}\\s+(\\S+)`, "m").exec(text)![1]);
};
const near = (a: number, b: number, tol = 1e-4): void => { expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(tol); };

describe("the stored runs are the goldens", () => {
  it("thickener, bowl, disc stack and hydrocyclone", () => {
    near(F.THICK.kpis.areaTalmageFitch_m2, golden(F.THICK_CASE, "thickener", "areaTalmageFitch_m2"));
    near(F.THICK.kpis.areaCoeClevenger_m2, golden(F.THICK_CASE, "thickener", "areaCoeClevenger_m2"));
    near(F.BOWL.kpis.cutSize_d50_um, golden(F.BOWL_CASE, "bowl", "cutSize_d50_um"));
    near(F.BOWL.kpis.cutSizeHalfLayer_Dpc_um, golden(F.BOWL_CASE, "bowl", "cutSizeHalfLayer_Dpc_um"), 2e-3);
    near(F.DISC.kpis.sigma_m2, golden(F.DISC_CASE, "stack", "sigma_m2"));
    near(F.CYCLONE.kpis.d50_um, golden(F.CYCLONE_CASE, "cyclone", "d50_um"));
    near(F.CYCLONE.kpis.d50c_um, golden(F.CYCLONE_CASE, "cyclone", "d50c_um"));
  });
});

describe("the page's arithmetic against the engine", () => {
  const k = F.DISC.kpis;
  it("Stokes' law written with the engine's densities and viscosity gives the scaled velocity", () => {
    const d = 10e-6, u = (9.80665 * d * d * (k.rho_solid - k.rho_liquid)) / (18 * k.mu_liquid_Pa_s);
    near(F.fallSpeed(10), u, 1e-3);
    near(F.fallReynolds(10), (k.rho_liquid * u * d) / k.mu_liquid_Pa_s, 1e-3);
    near(F.fallReynolds(F.stokesLimit()), 1, 1e-9);
  });
  it("the flow is twice the settling velocity at the cut times Sigma, for both centrifuges", () => {
    for (const q of [F.BOWL.kpis, F.DISC.kpis]) near(2 * (q.vWall_cut_m_s / q.gForce_wall) * q.sigma_m2, q.feed_m3_s, 1e-5);
  });
  it("the scaled cut size is the one the engine gives at every stored flow, in both bowls", () => {
    for (const r of [...F.FLOWS.discStack, ...F.FLOWS.tubularBowl]) near(F.cutAt(r.sigma_m2, r.feed_m3_s), r.cutSize_d50_um, 1e-5);
    near(F.SPEEDS[1]!.cutSize_d50_um, F.BOWL.kpis.cutSize_d50_um / 2, 1e-5);
    near(F.gravityArea(k.cutSize_d50_um), k.sigma_m2, 1e-5);
  });
  it("the drawn particle of the cut size reaches the wall at the end of the bowl and the half size does not", () => {
    near(F.pathRadius(1, 1), F.BOWL.geometry.bowlRadius, 1e-12);
    expect(F.pathRadius(0.5, 1)).toBeLessThan(F.BOWL.geometry.bowlRadius * 0.95);
  });
  it("the area of a layer is the engine's, and the two methods agree on the compression layer", () => {
    F.LAYERS.forEach((l, i) => { if (l.C < 700) near(F.layerArea(l.C, l.v, 700), F.THICK.columns.coeClevengerArea_m2[i]!, 1e-6); });
    const c = F.LAYERS.find((l) => l.t === F.THICK.kpis.compressionTime_s)!;
    near(F.layerArea(c.C, c.v, 700), F.THICK.kpis.areaTalmageFitch_m2, 1e-6);
    near(F.areaRatio(F.UNDERFLOWS[0]!), 1, 1e-6);
    F.UNDERFLOWS.slice(1).forEach((r, i) => expect(F.areaRatio(r)).toBeGreaterThan(F.areaRatio(F.UNDERFLOWS[i]!)));
  });
  it("the split from three dilutions is the split of the run", () => {
    near(F.splitFromDilutions(), F.CYCLONE.kpis.solidsTo_underflow, 1e-6);
  });
  it("the measured points lie on the curve except the finest, and the pair classes sit between their two sieves", () => {
    const c = F.CYCLONE.columns;
    for (const i of [1, 2, 3, 4]) near(F.MEASURED[i]!.y, c.partition_actual[i]!, 3e-3);   // the book prints three figures
    expect(F.MEASURED[0]!.y).toBeLessThan(c.partition_actual[0]!);
    expect(F.MEASURED[5]!.x).toBeGreaterThan(c.x_um[5]!);
    expect(F.MEASURED[5]!.x).toBeLessThan(c.x_um[6]!);
  });
});

describe("the knob", () => {
  it("writes the underflow concentration of the case, over the range of the recorded sweep", () => {
    const dict = JSON.stringify(methodCase(F.THICK_CASE, F.underflowOverrides(800)));
    expect(dict).toMatch(/underflowConcentration\s+800 kg\/m3/);
    expect(F.UNDERFLOW_KNOB.min).toBe(F.UNDERFLOWS[0]!.underflowConcentration_kg_m3);
    expect(F.UNDERFLOW_KNOB.max).toBe(F.UNDERFLOWS[F.UNDERFLOWS.length - 1]!.underflowConcentration_kg_m3);
  });
});

describe("the chapter", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(() => SolidLiquidSeparationTool({ run: null }))));
  it("is live, with seven sections, four problems and seven questions whose keys are answers offered", () => {
    expect(METHOD_TOOLS.find((t) => t.id === "solid-liquid-separation")!.status).toBe("live");
    expect(SEPARATION_STEPS.length).toBe(7);
    expect(SEPARATION_PROBLEMS.length).toBe(4);
    expect(SEPARATION_QUIZ.length).toBe(7);
    for (const q of SEPARATION_QUIZ) {
      expect(q.correct, q.id).toBeGreaterThanOrEqual(0);
      expect(new Set(q.options).size, q.id).toBe(q.options.length);
    }
  });
  it("draws the seven figures and every table, with every number finite", () => {
    for (const f of ["forces", "settling-test", "thickener", "bowl", "disc-stack", "hydrocyclone", "machines"]) expect(html).toContain(`data-figure="${f}"`);
    for (const t of ["fall", "areas", "layers", "underflow", "bowl", "sigma", "cyclone", "gravity"]) expect(html).toContain(`data-table="${t}"`);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("one quantity, one value: areas and Sigma are printed alike in the text, the figures and the tables", () => {
    const tf = F.whole(F.THICK.kpis.areaTalmageFitch_m2), cc = F.whole(F.THICK.kpis.areaCoeClevenger_m2), s = F.whole(F.DISC.kpis.sigma_m2);
    expect(SEPARATION_STEPS[2]!.body).toContain(`${tf} m²`);
    expect(SEPARATION_STEPS[2]!.body).toContain(`${cc} m²`);
    expect(SEPARATION_PROBLEMS[1]!.lines.join(" ")).toContain(`${cc} m²`);
    expect(html.split(`>${cc}<`).length - 1).toBe(3);      // two methods, layers and sweep tables
    expect(html).toContain(`>${s}<`);
    expect(SEPARATION_STEPS[4]!.body).toContain(`${s} m²`);
    expect(SEPARATION_STEPS[6]!.body).toContain(`${s} m²`);
  });
});
