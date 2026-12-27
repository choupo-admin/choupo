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

  The chapter "What makes a model useful?" (tool `useful-model`, BACKLOG
  C1031): the stored runs against the golden rows, the page's one function
  against the engine's shaft power, the claims of the text, and the files the
  knob writes.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { MantineProvider } from "@mantine/core";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { methodCase } from "../src/case/methodRun.js";
import * as F from "../src/ui/methods/usefulModelFacts.js";
import { BAR_MAX } from "../src/ui/methods/usefulModelFigures.js";
import { EDGE, USEFUL_PROBLEMS, USEFUL_QUIZ, USEFUL_STEPS } from "../src/ui/methods/usefulModelLesson.js";
import { CHURCHILL_AB_TEX, CHURCHILL_B_TEX, CHURCHILL_TEX, UsefulModelTool } from "../src/ui/methods/UsefulModelTool.js";

const near = (a: number, b: number, tol = 1e-4): void => { expect(Math.abs(a / b - 1), `${a} against ${b}`).toBeLessThan(tol); };
const html = (): string => renderToStaticMarkup(createElement(MantineProvider, null, createElement(UsefulModelTool)));

describe("useful-model: the engine and the page agree", () => {
  it("the line at the shipped flow is the golden of pipe01", () => {
    const text = readFileSync(`../tutorials/${F.PIPE_CASE}/expected`, "utf8");
    for (const k of ["dP_elevation", "dP_friction", "dP_fittings", "deltaP", "velocity", "reynolds", "frictionFactor"] as const)
      near(F.SHIPPED.pipe[k], Number(new RegExp(`^kpi\\s+P1\\s+${k === "frictionFactor" ? "frictionFactorDarcy" : k}\\s+(\\S+)`, "m").exec(text)![1]));
  });
  it("the central power of the page is the shaft power of the engine, and the terms add up", () => {
    for (const p of F.POINTS) {
      near(F.estimate(p).semi.mid * 1000, p.pump.W_shaft, 1e-6);
      near(p.pipe.dP_elevation + p.pipe.dP_friction + p.pipe.dP_fittings, p.pipe.deltaP, 1e-6);
      expect(F.kPa(p.pipe.deltaP)).toBeLessThan(BAR_MAX);
    }
  });
  it("the bound is below every estimate and the margin brings the power to the motor", () => {
    for (const p of F.POINTS) { const e = F.estimate(p); expect(e.law).toBeLessThan(Math.min(e.semi.low, e.rule.low)); }
    const m = F.decisionMargin(F.SHIPPED), e = F.estimate(F.SHIPPED);
    near((e.Q * (F.SHIPPED.pipe.deltaP + m.pressure)) / F.SHIPPED.pump.eta / 1000, m.motor, 1e-9);
    near((e.Q * F.SHIPPED.pipe.deltaP) / m.etaAtLimit / 1000, m.motor, 1e-9);
  });
});

describe("useful-model: what the text claims", () => {
  it("the rule and the correlations choose different motors, and at the edge flow the correlations leave two", () => {
    const e = F.estimate(F.SHIPPED), edge = F.estimate(EDGE);
    expect(e.motors.semi).toEqual([0.55]);
    expect(e.motors.rule).toEqual([0.75, 1.1]);
    expect(edge.motors.semi).toEqual([0.55, 0.75]);
    expect(F.frictionSpread(F.SHIPPED)).toBeLessThan(F.decisionMargin(F.SHIPPED).friction / 10);
    expect(F.SHIPPED.pump.eta - F.SHIPPED.pump.eta_uncertainty).toBeGreaterThan(F.decisionMargin(F.SHIPPED).etaAtLimit);
  });
  it("the numbers of the colored formula are those of the engine's source", () => {
    const src = readFileSync("../src/unitOperations/hydraulics/friction/FrictionFactorCorrelation.cpp", "utf8");
    const tex = CHURCHILL_TEX + CHURCHILL_AB_TEX + CHURCHILL_B_TEX;
    for (const [inTex, inSrc] of [["2.457", "-2.457"], ["{7}", "7.0 / c.Re"], ["0.9", ", 0.9)"], ["0.27", "0.27 * c.relRough"], ["37530", "37530.0 / c.Re"], ["{16}", "16.0"], ["{12}", "12.0"], ["3/2", "1.5)"]] as const) {
      expect(tex).toContain(inTex); expect(src).toContain(inSrc);
    }
  });
  it("the knob stays between the two flows of the pump rule and inside the velocity window", () => {
    const Q = (f: number): number => F.m3h((f / 3.6) * F.SHIPPED.pump.v_molar_liq);
    expect(Q(F.FLOW_KNOB.min)).toBeGreaterThan(F.RULE.gpmLow * F.GPM);
    expect(Q(F.FLOW_KNOB.max)).toBeLessThan(F.RULE.gpmHigh * F.GPM);
    expect(F.OUT_OF_WINDOW.nq).toBeGreaterThan(100);
  });
  it("the knob writes the pipe and the pump, and a point needs runs of one flow", () => {
    const [, col] = F.pipeOverrides(2500);
    const pipe = methodCase(F.PIPE_CASE, col!).rawFiles!;
    expect(pipe["0/feed"]).toMatch(/water\s+2500 kmol\/h;/);
    expect(pipe["system/flowsheetDict"]).toMatch(/model\s+Colebrook;/);
    const pump = methodCase(F.PUMP_CASE, F.pumpOverrides(2500, 46561.303)).rawFiles!;
    expect(pump["system/flowsheetDict"]).toMatch(/P_out\s+1\.66561303\d* bar;/);
    expect(pump["system/flowsheetDict"]).toMatch(/speed\s+1450 rpm;/);
    expect(F.livePoint(2500, [null, null, null], null)).toBeNull();
  });
});

describe("useful-model: what is drawn", () => {
  it("three figures, five steps, two problems, four questions, and the same numbers in text and figure", () => {
    const h = html(), e = F.estimate(F.SHIPPED);
    for (const id of ["line", "correlation", "motor"]) expect(h).toContain(`data-figure="${id}"`);
    expect(USEFUL_STEPS.length).toBe(5); expect(USEFUL_PROBLEMS.length).toBe(2); expect(USEFUL_QUIZ.length).toBe(4);
    for (const q of USEFUL_QUIZ) { expect(q.correct).toBeGreaterThanOrEqual(0); expect(new Set(q.options).size).toBe(q.options.length); }
    expect(h.split(`${F.p3(e.semi.low)} to ${F.p3(e.semi.high)} kW`).length).toBeGreaterThanOrEqual(3);
    expect(h).not.toMatch(/NaN|undefined|did not render/);
  });
});
