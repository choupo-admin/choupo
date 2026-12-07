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
  The PC-SAFT chapter (handbook form).  These pins hold: the corrections an
  external review caught on 2026-09-28 (each checked against PCSAFT.cpp and the
  flash20 golden), the derivation's closure from the Helmholtz surface to the
  properties, every equation parsing, the page's arithmetic against the engine's
  recorded results, the record parameters against the component records, and
  the form of the chapter (no second person, no prediction gate).
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { METHOD_TOOLS } from "../src/ui/methods/registry.js";
import { PcSaftTheoryTool } from "../src/ui/methods/PcSaftTheoryTool.js";
import {
  PCSAFT_LIMITS, PCSAFT_OPENING, PCSAFT_QUIZ, PCSAFT_STEPS,
} from "../src/ui/methods/pcSaftTheoryLesson.js";
import { texParses } from "../src/ui/methods/lessonTex.js";
import {
  RECORDED_RUN, RECORDS, aAssoc2B, crossParameters, liquidState, recordedScan,
  segmentDiameter, siteFraction2B, type FluidId,
} from "../src/case/pcSaft.js";

const url = (p: string): URL => new URL(p, import.meta.url);
const TOOL = readFileSync(url("../src/ui/methods/PcSaftTheoryTool.tsx"), "utf-8");
const LESSON = readFileSync(url("../src/ui/methods/pcSaftTheoryLesson.ts"), "utf-8");
const ARITH = readFileSync(url("../src/case/pcSaft.ts"), "utf-8");
const UNIFAC = readFileSync(url("../src/ui/methods/UnifacTheoryTool.tsx"), "utf-8");
const expected = (c: string): string =>
  readFileSync(url(`../../tutorials/${c}/expected`), "utf-8");
const FLASH20 = expected("steady/flash/flash20_ethanol_water_pcsaft");
const prose = (s: string): string => s.replace(/\s+/g, " ");
const STEP_TEXT = prose(PCSAFT_STEPS.map((s) => [s.body, s.note ?? ""].join(" ")).join(" "));
const PAGE = renderToStaticMarkup(
  createElement(MantineProvider, null, createElement(PcSaftTheoryTool)));
const text = (html: string): string => prose(html.replace(/<[^>]+>/g, " "));

describe("the registry entry", () => {
  it("is live", () => {
    expect(METHOD_TOOLS.find((m) => m.id === "pcsaft-theory")!.status).toBe("live");
  });
});

describe("the claims an external review caught, checked against the engine", () => {
  it("a supercritical component is within reach of a gamma-phi calculation with a Henry standard state", () => {
    expect(STEP_TEXT).not.toContain("cannot even express");
    expect(STEP_TEXT).toContain("Henry standard state");
  });

  it("a missing UNIFAC pair is athermal, not an ideal mixture (the UNIFAC chapter says it)", () => {
    expect(UNIFAC).not.toContain("Two models fall back to ideal");
    expect(prose(UNIFAC)).toContain("the mixture does not become ideal");
  });

  it("the flash20 comparison is the golden's, to the digits the chapter prints", () => {
    const kpi = (unit: string, key: string): number =>
      Number(FLASH20.match(new RegExp(`kpi\\s+${unit}\\s+${key}\\s+(\\S+)`))![1]);
    const fl = RECORDED_RUN.flash20;
    expect(fl.PCSAFT.V_over_F).toBeCloseTo(kpi("flashPCSAFT", "V_over_F"), 9);
    expect(fl.NRTL.V_over_F).toBeCloseTo(kpi("flashNRTL", "V_over_F"), 9);
    expect(fl.PCSAFT.K_ethanol).toBeCloseTo(kpi("flashPCSAFT", "K_ethanol"), 9);
    expect(fl.NRTL.K_ethanol).toBeCloseTo(kpi("flashNRTL", "K_ethanol"), 9);
    expect(fl.PCSAFT.K_water).toBeCloseTo(kpi("flashPCSAFT", "K_water"), 9);
    expect(fl.NRTL.K_water).toBeCloseTo(kpi("flashNRTL", "K_water"), 9);
    expect(fl.PCSAFT.V_over_F.toFixed(3)).toBe("0.649");
    expect(fl.NRTL.V_over_F.toFixed(3)).toBe("0.446");
    expect(fl.PCSAFT.K_ethanol.toFixed(2)).toBe("11.47");
    expect(fl.NRTL.K_ethanol.toFixed(3)).toBe("3.328");
    const page = text(PAGE);
    for (const s of ["0.649", "0.446", "11.47", "3.328", "0.581", "0.598"]) expect(page).toContain(s);
    expect(page).toContain("not a measurement at this state");
    expect(page).not.toContain("only a few per cent");
  });

  it("a mismatched scheme is not refused: a known scheme paired with the wrong numbers runs", () => {
    expect(STEP_TEXT).not.toContain("the engine refuses a profile whose declared scheme");
    expect(STEP_TEXT).toContain("a known scheme paired with the wrong numbers runs");
  });
});

describe("the derivation closes, from the surface to the properties", () => {
  const step = (n: number) => PCSAFT_STEPS.find((s) => s.n === n)!;

  it("defines the reduced Helmholtz energy and the NUMBER density", () => {
    expect(step(1).formula).toContain("\\frac{A^{\\mathrm{res}}}{N k T}");
    expect(STEP_TEXT).toContain("the number density");
    expect(STEP_TEXT).toContain("molecules per cubic metre");
  });

  it("writes out the diameter, the moments and the contact value", () => {
    const f = step(2).formula!;
    expect(f).toContain("1 - 0.12\\exp");
    expect(f).toContain("\\zeta_{n}");
    expect(f).toContain("g_{ii}^{\\mathrm{hs}}");
  });

  it("writes out both dispersion averages with the energy reduced by kT, and the combining rules", () => {
    const f = step(3).formula!;
    expect(f).toContain("\\overline{m^{2}\\varepsilon\\sigma^{3}}");
    expect(f).toContain("\\left(\\frac{\\varepsilon_{ij}}{kT}\\right)^{2}");
    expect(f).toContain("(1-k_{ij})");
  });

  it("closes association from X to a_assoc", () => {
    expect(step(4).formula).toContain("\\ln X^{A}_{i} - \\frac{X^{A}_{i}}{2}");
    expect(step(4).body).toContain("Wolbach-Sandler");
  });

  it("derives Z, P and ln phi, and says two roots are not an equilibrium", () => {
    const s = step(5);
    expect(s.formula).toContain("Z &= 1 + \\rho");
    expect(s.formula).toContain("P = \\rho\\,k\\,T\\,Z");
    expect(s.formula).toContain("\\ln\\varphi_{i}");
    expect(prose(s.body)).toContain("Two roots are two candidate phases");
    expect(prose(s.body)).toContain("mechanically unstable");
  });

  it("every step names PCSAFT.cpp or its source", () => {
    for (const s of PCSAFT_STEPS) expect(s.note, `step ${s.n}`).toMatch(/PCSAFT\.cpp|Gross and Sadowski|component record/);
  });
});

describe("the page's arithmetic against the engine's recorded results", () => {
  it("the record parameters are the component records' pcsaft blocks", () => {
    for (const id of Object.keys(RECORDS)) {
      const r = RECORDS[id]!;
      const dat = readFileSync(url(`../../${r.source}`), "utf-8");
      const block = dat.slice(dat.indexOf("\npcsaft")).split("}")[0]!;
      const num = (k: string): number => Number(block.match(new RegExp(`\\b${k}\\s+([-0-9.eE+]+);`))![1]);
      expect(num("m")).toBe(r.m);
      expect(num("sigma")).toBe(r.sigma_A);
      expect(num("epsilonK")).toBe(r.epsK);
      if (r.scheme) {
        expect(block).toContain(`assocScheme ${r.scheme};`);
        expect(num("epsAB_K")).toBe(r.epsAB_K);
        expect(num("kappaAB")).toBe(r.kappaAB);
      }
    }
  });

  it("the recorded liquid roots are the goldens of pcsaft01 and pcsaft03", () => {
    const g = (text: string, op: string, key: string): number =>
      Number(text.match(new RegExp(`diag\\s+${op}\\s+${key}\\s+(\\S+)`))![1]);
    const e1 = expected("props/molecular/pcsaft01_pure_nhexane");
    const e3 = expected("props/molecular/pcsaft03_association_pure");
    const rel = (a: number, b: number): number => Math.abs(a / b - 1);
    const P = RECORDED_RUN.points;
    expect(rel(P.nHexane.v_molar_liq, g(e1, "liquid_298K_1bar", "v_molar_liq"))).toBeLessThan(1e-4);
    expect(rel(P.nHexane.Z, g(e1, "liquid_298K_1bar", "Z"))).toBeLessThan(1e-4);
    expect(rel(P.water.v_molar_liq, g(e3, "water_liquid_298K", "v_molar_liq"))).toBeLessThan(1e-4);
    expect(rel(P.ethanol.v_molar_liq, g(e3, "ethanol_liquid_298K", "v_molar_liq"))).toBeLessThan(1e-4);
    expect(rel(P.ethanol.Z_liquid, g(e3, "ethanol_liquid_298K", "Z_liquid"))).toBeLessThan(1e-4);
  });

  it("the closed-form site fraction and association term equal what the engine printed", () => {
    for (const id of ["water", "ethanol"] as const) {
      const s = liquidState(id, 298.15, RECORDED_RUN.points[id].v_molar_liq);
      const e = RECORDED_RUN.assoc[id];
      expect(Math.abs(s.X / e.X_A - 1), `${id} X`).toBeLessThan(2e-5);
      expect(Math.abs(s.aAssoc / e.a_assoc - 1), `${id} a_assoc`).toBeLessThan(1e-4);
      // the engine's own liquid number density for the verification, in 1/m3
      expect(Math.abs(s.rho_A3 * 1e30 / e.rho_liq_m3 - 1), `${id} rho`).toBeLessThan(2e-4);
    }
  });

  it("the packing fraction of every liquid root lies below the engine's bound 0.74", () => {
    for (const id of Object.keys(RECORDS) as FluidId[]) {
      const s = liquidState(id, 298.15, RECORDED_RUN.points[id].v_molar_liq);
      expect(s.z3).toBeGreaterThan(0.3);
      expect(s.z3).toBeLessThan(0.74);
    }
  });

  it("the building blocks behave: d(T), the quadratic, the combining rules", () => {
    const w = RECORDS.water!;
    expect(segmentDiameter(w, 298.15)).toBeLessThan(w.sigma_A);
    const X = siteFraction2B(1e-2, 50);
    expect(1e-2 * 50 * X * X + X - 1).toBeCloseTo(0, 12);
    expect(aAssoc2B(1)).toBeCloseTo(0, 12);
    const c = crossParameters(RECORDS.nHexane!, RECORDS.ethanol!, 0);
    expect(c.sigma_A).toBeCloseTo((3.7983 + 3.1771) / 2, 12);
    expect(crossParameters(RECORDS.nHexane!, RECORDS.ethanol!, 0.1).epsK).toBeCloseTo(0.9 * c.epsK, 12);
  });

  it("the recorded scans are the vapour-root Z, below one and rising toward one at low pressure", () => {
    for (const id of Object.keys(RECORDS) as FluidId[]) {
      for (const T of RECORDED_RUN.temperatures_K) {
        const { P_bar, Z } = recordedScan(id, T);
        expect(P_bar).toHaveLength(Z.length);
        expect(Z[0]!).toBeGreaterThan(Z[Z.length - 1]!);
        expect(Z.every((z) => z > 0.9 && z < 1)).toBe(true);
      }
    }
    expect(RECORDED_RUN.engineCommit).toMatch(/^[0-9a-f]{10}$/);
    expect(RECORDED_RUN.case).toContain("PCSAFT");
  });
});

describe("the form of the chapter", () => {
  it("is a handbook chapter of six sections with six worked examples and its problems", () => {
    expect(PCSAFT_STEPS).toHaveLength(6);
    expect(PAGE).toContain("data-example=\"6\"");
    expect(PAGE).not.toContain("data-example=\"7\"");
    expect(PAGE).toContain("data-pcsaft-figure");
    for (const n of [1, 2, 3, 4, 5, 6]) expect(PAGE).toContain(`Example ${n}.`);
    expect(PCSAFT_QUIZ.map((q) => q.id)).toEqual(expect.arrayContaining(
      ["two-roots", "m-parameter", "association", "three-roots"]));
    for (const q of PCSAFT_QUIZ) {
      expect(q.options).toHaveLength(4);
      expect(PCSAFT_STEPS.some((s) => q.steps.includes(s.n))).toBe(true);
    }
    expect(PCSAFT_LIMITS.length).toBeGreaterThan(3);
  });

  it("carries no prediction gate, lead or check-yourself frame", () => {
    expect(PAGE).not.toContain("data-waits-for-prediction");
    expect(TOOL + LESSON).not.toMatch(/Check yourself|Check your understanding|Try it with the engine/);
    expect(TOOL).not.toMatch(/\bgate\(|lead:/);
  });

  it("never addresses the reader in a user-visible string", () => {
    const quoted = (src: string): string =>
      [...src.matchAll(/"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2]).join(" ");
    const jsx = TOOL.replace(/\/\*[\s\S]*?\*\//g, "");
    for (const s of [quoted(LESSON), quoted(TOOL), jsx.replace(/\{[^{}]*\}/g, " ")]) {
      expect(s).not.toMatch(/\b(you|your|yours|yourself)\b/i);
    }
    expect(text(PAGE)).not.toMatch(/\b(you|your|yourself)\b/i);
    expect(ARITH.match(/"[^"]*\byou\b[^"]*"/i)).toBeNull();
  });

  it("every origin mark is declared by a literal", () => {
    expect(TOOL).not.toMatch(/origin=\{[^}]*\?/);
  });

  it("opens with its summary and names the engine's evaluation", () => {
    expect(PCSAFT_OPENING).toContain("reduced residual Helmholtz energy");
    expect(PCSAFT_OPENING).toContain("candidate phases");
    expect(text(PAGE)).toContain("PC-SAFT equation of state");
  });
});

describe("mathematics", () => {
  it("every equation, gloss and inline symbol parses under the lessons' KaTeX", () => {
    const tex: string[] = [];
    for (const s of PCSAFT_STEPS) {
      if (s.formula) tex.push(s.formula);
      for (const w of s.where ?? []) tex.push(w.sym);
      for (const t of [s.body, s.note ?? "", ...(s.where ?? []).map((w) => w.means)]) {
        for (const m of t.matchAll(/\\\((.+?)\\\)/g)) tex.push(m[1]!);
      }
    }
    for (const m of TOOL.matchAll(/<M t="([^"]+)"/g)) tex.push(m[1]!.replace(/\\\\/g, "\\"));
    expect(tex.length).toBeGreaterThan(80);
    for (const t of tex) expect(texParses(t), `does not parse: ${t}`).toBe(true);
  });
});
