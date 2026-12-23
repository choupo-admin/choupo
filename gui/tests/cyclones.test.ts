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

/*---------------------------------------------------------------------------*\
  cyclones.test -- the chapter `cyclones` (BACKLOG C1033, part 2): the stored
  runs against the goldens of the cases, the page's arithmetic against the
  engine, and what the reader sees.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { MantineProvider } from "@mantine/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { methodCase } from "../src/case/methodRun.js";
import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { CyclonesTool } from "../src/ui/methods/CyclonesTool.js";
import { CYCLONES_LIMITS, CYCLONES_PROBLEMS, CYCLONES_STEPS } from "../src/ui/methods/cyclonesLesson.js";
import { CYCLONES_QUIZ } from "../src/ui/methods/cyclonesQuiz.js";
import * as F from "../src/ui/methods/cyclonesFacts.js";

const dir = "../tutorials/steady/gas-solid";
const golden = (c: string, unit: string, key: string): number =>
  Number(new RegExp(`^kpi\\s+${unit}\\s+${key}\\s+(\\S+)`, "m").exec(readFileSync(`${dir}/${c}/expected`, "utf8"))![1]);
const near = (a: number, b: number, tol = 1e-4): void => { expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(tol); };
const K = F.DUST.kpis;

describe("the stored runs are the goldens", () => {
  it("cyclone01, the models of cyclone02, cyclone05 and the filter", () => {
    for (const k of ["d50_micron", "efficiency", "dP_cyclone", "inletVelocity", "Q_gas"] as const) near(K[k], golden(F.DUST_CASE, "cyclone", k));
    near(F.modelOf("Lapple").d50_micron, golden(F.DUST_CASE, "cyclone", "d50_micron"));
    near(F.modelOf("LeithLicht").d50_micron, golden("cyclone02_leith_licht", "cyclone", "d50_micron"));
    near(F.HEAVY.efficiency, golden(F.LOAD_CASE, "cyclone", "efficiency"));
    near(F.TEST.dP_cyclone, golden(F.TEST_CASE, "cyclone", "dP_cyclone"));
    near(F.FILTER.kpis.efficiency, golden(F.FILTER_CASE, "baghouse", "efficiency"));
  });
  it("the case of Dirgo and Leith carries no anchor row, which is what the limits of the page say", () => {
    expect(readFileSync(`${dir}/${F.TEST_CASE}/expected`, "utf8")).not.toMatch(/^[^#]*anchor/m);
    expect(CYCLONES_LIMITS.find((l) => l.id === "measured")!.body).toContain("stay in the paper");
  });
  it("the limit loading of the page is the one the case writes", () => {
    expect(readFileSync(`${dir}/${F.LOAD_CASE}/system/flowsheetDict`, "utf8")).toContain(`cLimit ${F.LIMIT_LOADING};`);
  });
});

describe("the page's arithmetic against the engine", () => {
  it("Lapple's law from the terms of the run gives the cut size, and the drift crosses half of the layer", () => {
    near(F.cutLaw(), K.d50_micron, 1e-6);
    near(F.driftSpeed(K.d50_micron) * F.flightTime(), F.inletWidth() / 2, 1e-6);
    expect(F.driftReynolds(2 * K.d50_micron)).toBeLessThan(1);
    expect(F.crossed(1, K.numberOfTurns)).toBe(1);
    expect(F.crossed(0.5, K.numberOfTurns)).toBeLessThan(1);
  });
  it("Lapple's curve, the sum over the classes and the pressure drop are the engine's", () => {
    F.COARSE_DUST.size.forEach((d, i) => near(F.lappleGrade(d / K.d50_micron), F.COARSE_DUST.eta[i]!, 1e-6));
    near(F.collected(F.COARSE_DUST), K.efficiency, 1e-6);
    near(F.collected(F.FINE_DUST), F.FINE.kpis.efficiency, 1e-6);
    near(F.velocityHead() * K.eulerNumber, K.dP_cyclone, 1e-6);
    near(F.headsOf(F.DESIGN.inletHeight, F.DESIGN.inletWidth, F.DESIGN.exitDiameter), K.eulerNumber, 1e-9);
  });
  it("the proportions of the section on parallel cyclones hold on every stored run", () => {
    for (const r of F.DIAMETERS) {
      near(r.dP_cyclone, K.dP_cyclone * (K.bodyDiameter / r.bodyDiameter) ** 4, 1e-6);
      near(r.d50_micron, K.d50_micron * (r.bodyDiameter / K.bodyDiameter) ** 1.5, 1e-6);
    }
    for (const r of F.PARALLEL) {
      const one = F.battery(r.single_m, 1);
      near(r.dP_cyclone, one.dP_cyclone, 1e-6);
      near(r.d50_micron, one.d50_micron * r.number ** -0.25, 1e-6);
    }
    near(F.FLOW[1]!.dP_cyclone, F.FLOW[0]!.dP_cyclone * 1.44, 1e-6);
  });
  it("above the limit loading the escaping dust is constant, below it the share is", () => {
    for (const r of F.LOADS) {
      if (r.loading > F.LIMIT_LOADING) near(r.solidsEscaped_mass, F.HEAVY.solidsEscaped_mass, 1e-6);
      else near(r.solidsEscaped_mass, F.escapeAtFixedEfficiency(r.loading), 1e-6);
    }
    near(F.escapeAtFixedEfficiency(F.LIMIT_LOADING), F.HEAVY.solidsEscaped_mass, 1e-4);
  });
  it("the filter after the cyclone receives what the cyclone lets through", () => {
    near(F.TRAIN.solidsIn_mass, K.solidsEscaped_mass, 1e-6);
    expect(F.TRAIN.solidsEscaped_mass).toBeLessThan(F.FILTER.kpis.solidsEscaped_mass);
    expect(Math.max(...F.FILTER_CURVE.grade_efficiency.map((e) => 1 - e))).toBeLessThan(0.02);   // the caption's "less than two percent"
  });
});

describe("the knob", () => {
  it("writes the body diameter of the case, over the range of the recorded sweep", () => {
    const before = methodCase(F.DUST_CASE, []).rawFiles!, after = F.bodyCase(0.65).rawFiles!;
    expect(after["system/flowsheetDict"]).toBe(before["system/flowsheetDict"]!.replace("bodyDiameter 0.5 m;", "bodyDiameter 0.65 m;"));
    expect(after["system/flowsheetDict"]).not.toBe(before["system/flowsheetDict"]);
    expect(F.BODY_KNOB.min).toBe(F.DIAMETERS[0]!.bodyDiameter);
    expect(F.BODY_KNOB.max).toBe(F.DIAMETERS[F.DIAMETERS.length - 1]!.bodyDiameter);
  });
});

describe("the chapter", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(() => CyclonesTool({ run: null }))));
  it("is live, with eight sections, four problems and seven questions whose keys are answers offered", () => {
    expect(METHOD_TOOLS.find((t) => t.id === "cyclones")!.status).toBe("live");
    expect(CYCLONES_STEPS.length).toBe(8);
    expect(CYCLONES_PROBLEMS.length).toBe(4);
    expect(CYCLONES_QUIZ.length).toBe(7);
    for (const q of CYCLONES_QUIZ) {
      expect(q.correct, q.id).toBeGreaterThanOrEqual(0);
      expect(new Set(q.options).size, q.id).toBe(q.options.length);
    }
  });
  it("draws the seven figures and every table, with every number finite", () => {
    for (const f of ["section", "flight", "grade", "dust", "loading", "trade", "train"]) expect(html).toContain(`data-figure="${f}"`);
    for (const t of ["lengths", "flight", "models", "classes", "loading", "pressure", "practice", "body", "parallel", "train", "ranges"]) expect(html).toContain(`data-table="${t}"`);
    expect((html.match(/data-curve=/g) ?? []).length).toBe(5);
    expect(html).not.toMatch(/NaN|undefined|Infinity|—</);
  });
  it("one quantity, one value: cut size, pressure drop and power are printed alike in text and tables", () => {
    const cut = F.g3(K.d50_micron), dP = F.kPa(K.dP_cyclone), P = F.g3(F.power(K.Q_gas, K.dP_cyclone));
    expect(CYCLONES_STEPS[1]!.body).toContain(`${cut} µm`);
    expect(CYCLONES_PROBLEMS[0]!.lines.join(" ")).toContain(`${cut} µm`);
    expect(CYCLONES_STEPS[5]!.body).toContain(`${dP} kPa`);
    expect(CYCLONES_STEPS[6]!.body).toContain(`${P} kW`);
    for (const v of [cut, dP, P]) expect(html.split(`>${v}<`).length - 1, v).toBeGreaterThanOrEqual(2);
  });
});
