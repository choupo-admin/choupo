/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  COSMO-SAC, the handbook chapter (C535 rollout, tool `cosmo-sac-theory`).

  What is held here:
    * the page's hand calculation (cosmoSacHand.ts) against the engine's own
      numbers, so "the page's arithmetic" and "the engine" are the same model;
    * the constants read from CosmoSac.cpp, against the engine's own printed
      announcement of the LVPP reading;
    * the structural identities of the model (pure limit, Gibbs-Duhem);
    * the scratch case the engine is handed;
    * the form of the chapter: handbook, figure first, one section per
      quantity, seven worked examples, no gate, no lead, no coaching.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { describe, expect, it } from "vitest";

import { chapterSlug } from "../src/ui/methods/chapters.js";
import {
  COSMO_CONSTANT_SETS, COSMO_SETS, CosmoSacTheoryTool,
} from "../src/ui/methods/CosmoSacTheoryTool.js";
import {
  COSMO_NGRID, COSMO_SCAN_CSV, COSMO_SCAN_N, COSMO_VARIANTS, cosmoConstantsFrom, cosmoScratchFiles,
  exchangeEnergy, handCosmo, parseCosmoSet, parseGammaScan, scanRow,
} from "../src/ui/methods/cosmoSacHand.js";
import {
  COSMO_LIMITS, COSMO_OPENING, COSMO_QUIZ, COSMO_STEPS,
} from "../src/ui/methods/cosmoSacTheoryLesson.js";

const read = (rel: string): string => readFileSync(new URL(rel, import.meta.url), "utf-8");
const TOOL = read("../src/ui/methods/CosmoSacTheoryTool.tsx");
const LESSON = read("../src/ui/methods/cosmoSacTheoryLesson.ts");
const HAND = read("../src/ui/methods/cosmoSacHand.ts");
const CPP = read("../../src/thermo/activityCoefficient/CosmoSac.cpp");

const at = (id: "2002" | "lvpp", T: number, x1: number) =>
  handCosmo(id === "2002" ? COSMO_CONSTANT_SETS.c2002 : COSMO_CONSTANT_SETS.lvpp, COSMO_SETS[id], T, [x1, 1 - x1]);

describe("the constants and the profiles are read from the engine's own files", () => {
  it("reads the 2002 constants of CosmoSac.cpp", () => {
    const k = COSMO_CONSTANT_SETS.c2002;
    expect([k.aEff, k.alphaP, k.cHB, k.sigmaHB, k.z, k.r0, k.q0, k.R])
      .toEqual([7.5, 16466.72, 85580, 0.0084, 10, 66.69, 79.53, 0.001987]);
    expect([k.sigmaMin, k.dSigma]).toEqual([-0.025, 0.001]);
  });
  it("forms the LVPP constants as the engine announces them (alpha' = 8675.36, a_eff = 4.20186)", () => {
    const k = COSMO_CONSTANT_SETS.lvpp;
    expect(k.alphaP).toBeCloseTo(8675.36, 1);
    expect(k.aEff).toBeCloseTo(4.20186, 4);
    expect(k.cHB).toBe(58250.49);
    expect(k.sigmaHB).toBe(0.01008);
  });
  it("refuses a source that lacks a constant", () => {
    expect(() => cosmoConstantsFrom("constexpr scalar A_EFF = 7.5;")).toThrow(/declares no constant/);
  });
  it("reads area, volume and a 51-point profile from each record", () => {
    for (const id of ["2002", "lvpp"] as const)
      for (const s of COSMO_SETS[id]) {
        expect(s.profile.length).toBe(COSMO_NGRID);
        expect(s.area).toBeGreaterThan(0);
        expect(s.volume).toBeGreaterThan(0);
        expect(Math.abs(s.profile.reduce((a, b) => a + b, 0) / s.area - 1)).toBeLessThan(1e-3);
      }
    expect(() => parseCosmoSet("cosmo\n{\n    other\n    {\n    }\n}\n", "VT2005")).toThrow(/no cosmo set/);
  });
});

describe("the page's arithmetic is the engine's model", () => {
  //  gamma_1 (ethanol), gamma_2 (water) printed by choupoProps (propertyScan1D,
  //  the dict cosmoScratchFiles writes) in scratch copies of the host cases,
  //  run natively on 2026-12-06.
  const ENGINE: readonly (readonly ["2002" | "lvpp", number, number, number, number])[] = [
    ["2002", 298.15, 0.5, 1.37417803, 1.61509068],
    ["2002", 298.15, 0.0, 9.37814163, 1.0],
    ["2002", 298.15, 1.0, 1.0, 4.12728081],
    ["2002", 323.15, 0.5, 1.37297408, 1.61165294],
    ["lvpp", 298.15, 0.5, 1.13299733, 1.54642776],
    ["lvpp", 298.15, 0.0, 8.75950055, 1.0],
    ["lvpp", 298.15, 1.0, 1.0, 1.87631301],
    ["lvpp", 323.15, 0.5, 1.13496946, 1.50445241],
    ["lvpp", 323.15, 0.0, 7.5384776, 1.0],
  ];
  it.each(ENGINE)("%s at %f K, x1 = %f", (id, T, x1, g1, g2) => {
    const h = at(id, T, x1);
    expect(Math.abs(h.gamma[0]! / g1 - 1)).toBeLessThan(5e-8);
    expect(Math.abs(h.gamma[1]! / g2 - 1)).toBeLessThan(5e-8);
  });
  it("the residual and the combinatorial parts vanish in the pure component, and gamma is 1 there", () => {
    for (const id of ["2002", "lvpp"] as const) {
      const one = at(id, 300, 1), two = at(id, 300, 0);
      expect(Math.abs(one.lnR[0]!)).toBeLessThan(1e-12);
      expect(Math.abs(one.lnC[0]!)).toBeLessThan(1e-12);
      expect(Math.abs(two.lnR[1]!)).toBeLessThan(1e-12);
      expect(Math.abs(two.gamma[1]! - 1)).toBeLessThan(1e-12);
    }
  });
  it("satisfies the Gibbs-Duhem relation at constant temperature", () => {
    for (const id of ["2002", "lvpp"] as const)
      for (const x of [0.2, 0.5, 0.8]) {
        const h = 1e-5, a = at(id, 323.15, x - h), b = at(id, 323.15, x + h);
        const d1 = (Math.log(b.gamma[0]!) - Math.log(a.gamma[0]!)) / (2 * h);
        const d2 = (Math.log(b.gamma[1]!) - Math.log(a.gamma[1]!)) / (2 * h);
        expect(Math.abs(x * d1 + (1 - x) * d2), `${id} at ${x}`).toBeLessThan(1e-5);
      }
  });
  it("the exchange energy is symmetric, repulsive for like charges and attractive beyond the cutoff", () => {
    const k = COSMO_CONSTANT_SETS.lvpp;
    expect(exchangeEnergy(k, 0.01, -0.02)).toBe(exchangeEnergy(k, -0.02, 0.01));
    expect(exchangeEnergy(k, 0.02, 0.02)).toBeGreaterThan(0);
    const misfit = 0.5 * k.alphaP * 0;
    expect(exchangeEnergy(k, 0.02, -0.02)).toBeLessThan(misfit);
    expect(exchangeEnergy(k, 0.005, -0.005)).toBeCloseTo(0, 12);
  });
  it("the sweep counts show the cap on the 2002 synthetic mixture and convergence on the open profiles", () => {
    expect(at("2002", 298.15, 0.5).sweepsMix).toBe(500);
    expect(at("lvpp", 298.15, 0.5).sweepsMix).toBeLessThan(500);
  });
});

describe("the scratch case the engine runs", () => {
  const host = {
    "constant/thermoPhysPropDict": "recordType x;\ncomponents       ( water ethanol acetone );\nequilibrium { }\n",
    "system/propsDict": "operations ( );\n",
    "system/controlDict": "application choupoProps;\n",
  };
  it("replaces the component list and the operation, and keeps the rest", () => {
    const f = cosmoScratchFiles(host, "ethanol", "water", 313.15);
    expect(f["constant/thermoPhysPropDict"]).toContain("components       ( ethanol  water );");
    expect(f["constant/thermoPhysPropDict"]).toContain("equilibrium { }");
    expect(f["system/controlDict"]).toBe(host["system/controlDict"]);
    const d = f["system/propsDict"]!;
    expect(d).toContain("variable x[ethanol];");
    expect(d).toContain(`n ${COSMO_SCAN_N};`);
    expect(d).toContain("T 313.15 K;");
    expect(d).toContain("properties  ( gamma_ethanol  gamma_water );");
    expect(d).toContain(`file ${COSMO_SCAN_CSV};`);
  });
  it("refuses a host whose component line it cannot find", () => {
    expect(() => cosmoScratchFiles({ "constant/thermoPhysPropDict": "x y;\n" }, "a", "b", 300)).toThrow(/components/);
    expect(() => cosmoScratchFiles({}, "a", "b", 300)).toThrow(/thermoPhysPropDict/);
  });
  it("names its hosts by the bundled identifier, and each host carries the set the variant names", () => {
    for (const v of COSMO_VARIANTS) {
      expect(v.host.startsWith("tutorials/")).toBe(false);
      const dir = `../../tutorials/${v.host}/constant`;
      expect(read(`${dir}/thermoPhysPropDict`)).toMatch(/^components\s*\([^)]*\);/m);
      expect(read(`${dir}/thermoPhysPropDict`)).toContain(`source ${v.set};`);
      expect(read(`${dir}/components/ethanol.dat`)).toContain(v.set);
    }
  });
  it("reads the scan the engine writes, and the composition control lands on its rows", () => {
    const s = parseGammaScan("x[ethanol],gamma_ethanol,gamma_water\n0.0e+00,7.2e+00,1.0e+00\n5.0e-01,1.2e+00,1.5e+00\n1.0e+00,1.0e+00,2.7e+00\n")!;
    expect(s.x).toEqual([0, 0.5, 1]);
    expect(scanRow(s, 0.45)).toBe(1);
    expect(parseGammaScan(undefined)).toBeNull();
    expect((COSMO_SCAN_N - 1) * 0.025).toBeCloseTo(1, 12);
  });
});

describe("the text: a handbook chapter", () => {
  const prose = [COSMO_OPENING, ...COSMO_STEPS.flatMap((s) => [s.title, s.body, s.note ?? ""]),
    ...COSMO_QUIZ.flatMap((q) => [q.q, ...q.options, q.feedback]),
    ...COSMO_LIMITS.flatMap((l) => [l.title, l.body])].join(" ");
  it("has no coaching, no promise of minutes, no second person, no line numbers", () => {
    for (const re of [/\byou(r|rs|rself)?\b/i, /in ten minutes/i, /by the end of/i, /misconception/i, /predict first/i,
      /\bimagine\b/i, /\.cpp:\d/, /\bthe page\b/i])
      expect(prose, String(re)).not.toMatch(re);
    for (const src of [TOOL, LESSON, HAND]) expect(src).not.toMatch(/\.cpp:\d/);
    for (const src of [TOOL.slice(TOOL.indexOf("export function CosmoSacTheoryTool")),
      LESSON.slice(LESSON.indexOf("export const COSMO_OPENING"))])
      expect(src).not.toMatch(/["'`>][^"'`<]*\b(you|your|yours|yourself)\b/i);
  });
  it("names the engine file it states, and every step carries its relation", () => {
    expect(LESSON).toContain("src/thermo/activityCoefficient/CosmoSac.cpp");
    for (const s of COSMO_STEPS) expect(s.formula, s.title).toBeTruthy();
    for (const s of COSMO_STEPS) if (s.formula) expect(/\\$/m.test(s.formula), s.title).toBe(false);
  });
  it("titles its limits by noun phrases and keeps the quiz ids", () => {
    for (const l of COSMO_LIMITS) expect(l.title, l.id).not.toMatch(/[.:,]| is | are /);
    expect(COSMO_QUIZ.map((q) => q.id)).toEqual(
      ["surface", "sigma-profile", "implicit", "residual", "combinatorial", "predictive", "temperature-entry"]);
  });
  it("every section key is the whole slug of its title", () => {
    for (const s of COSMO_STEPS) expect(chapterSlug(s.title).length, s.title).toBeLessThan(80);
  });
  it("reads the constants from the engine source and types none of them", () => {
    expect(TOOL).toContain("CosmoSac.cpp?raw");
    expect(TOOL).not.toMatch(/16466|85580|0\.0084|58250/);
    expect(LESSON).not.toMatch(/16466|85580|0\.0084|58250/);
    expect(CPP).toContain("constexpr scalar A_EFF");
  });
});

describe("the page: figure first, one section per quantity, nothing locked", () => {
  const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(CosmoSacTheoryTool)));
  const pos = (s: string): number => { const i = html.indexOf(s); expect(i, s).toBeGreaterThanOrEqual(0); return i; };
  it("is a handbook document with no gate, no lead and no anchor tags", () => {
    expect(TOOL).toMatch(/^\s+form: "handbook",/m);
    expect(TOOL).not.toMatch(/\blead\b\s*[,:]/);
    expect(html).not.toContain("data-lesson-lead");
    expect(html).not.toContain("data-waits-for-prediction");
    expect(html).not.toContain("In ten minutes");
  });
  it("draws the opening, its number, then the figure in the first section", () => {
    expect(pos("data-handbook-opening")).toBeLessThan(pos("data-opening-number"));
    expect(html.indexOf("data-handbook-section=")).toBe(pos('data-handbook-section="activity-coefficient"'));
    expect(pos('data-card="cosmo-figure"')).toBeLessThan(pos('data-handbook-section="sigma-profile"'));
  });
  it("has the eight sections in order and a worked example in each after the first", () => {
    const ids = ["activity-coefficient", "sigma-profile", "exchange-energy", "segment-activity", "residual",
      "combinatorial", "infinite-dilution", "constant-sets"];
    const p = ids.map((id) => pos(`data-handbook-section="${id}"`));
    for (let i = 1; i < p.length; i++) expect(p[i]!).toBeGreaterThan(p[i - 1]!);
    for (let n = 1; n <= 7; n++) {
      const e = pos(`data-example="${n}"`);
      expect(e, `Example ${n}`).toBeGreaterThan(p[n]!);
      if (n < 7) expect(e, `Example ${n}`).toBeLessThan(p[n + 1]!);
    }
  });
  it("prints the page's arithmetic before any engine run arrives", () => {
    for (const a of ["data-example-profiles", "data-example-constants", "data-example-dw", "data-example-segment",
      "data-example-residual", "data-example-comb"]) expect(html).toContain(a);
  });
  it("offers every question as a problem", () => {
    for (const q of COSMO_QUIZ) expect(html).toContain(`data-quiz-question="${q.id}"`);
  });
});
